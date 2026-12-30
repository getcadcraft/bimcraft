/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-edit-kinds-ui.js — MW.515: floors, roofs, beams, columns and stairs picked and changed in an elevation or a section, as a plug-in of elev-edit-ui.js.
 * The pick list and the changes are elev-edit.js (kindItems, moveSlabInView, roofInView, moveBeamInView, columnEndsInView, stairTopInView, removeKindInView,
 * catchHeight); nothing here writes geometry.
 *
 * Select and move: a press picks the smallest thing under the pointer (walls, doors and windows count in that order of size, so a door on a wall wins; a
 * second press on the same spot picks the next larger one). The picked one shows square grips [data-ev-grip=<name>]:
 *   floor   mid, top      up or down (its Offset from its level; ends level with a level's line when it is dropped on it)
 *   roof    mid, eave     the eave (the plate height) up or down
 *   beam    mid           up or down, and along the view while the beam lies in the view's plane (10°)
 *           a, b          one end along the view (the beam gets longer or shorter; only in the plane)
 *   column  top, base     the column's top or base; mid moves both
 *   stair   top           the stair's top: a level's line it catches, or a height the stair's rules accept
 * While a grip is dragged a height catches a level's line first, then an edge of what the view shows, within 8 px; the hint line names what was caught.
 * Alt switches catching off (10 mm steps). Delete removes the picked one. A pinned one refuses with the pin's message. Each change is one undo step.
 * MW.1811: ceilings (mid), curtain walls (top, base, mid, and a, b while in the view's plane), ramps (top, base) and footings (mid, depth) too (elev-build.js).
 * MW.1720: placed objects and families, equipment, devices, railings and pipe / duct / tray runs too (elev-place.js). A run has grips at its ends and
 * middle, a railing at its base, top and middle; the status line gives heights above the level; Shift holds a drag to one direction.
 *
 * Test hook: window.bimcraftElevKinds = { items() → the kinds' items now, grips() }.
 */
import { viewItemsOf, readKinds, moveSlabInView, roofInView, moveBeamInView, columnEndsInView, stairTopInView, removeKindInView, catchHeight } from './elev-edit.js';
import { ceilingLoop } from './model-rooms.js';
import { readBuild, buildInView, inPoly, ceilingInView, curtainInView, rampInView, footingInView, removeBuildInView, BUILD_KINDS } from './elev-build.js';   // MW.1811
import { readPlaced, placedInView, distToRun, movePlacedInView, railingInView, runInView, removePlacedInView, PLACED_KINDS, LIST_OF } from './elev-place.js';   // MW.1720

const NS = 'http://www.w3.org/2000/svg';
const KINDS = ['floor', 'roof', 'beam', 'column', 'stair', ...PLACED_KINDS, ...BUILD_KINDS];
const isPlaced = (k) => PLACED_KINDS.includes(k);
const isBuild = (k) => BUILD_KINDS.includes(k);
const CSS = `.bc-ev-stage .ev-grip { fill: #fff; stroke: var(--action); stroke-width: 2; vector-effect: non-scaling-stroke; cursor: grab; }
.bc-ev-stage .ev-grip:hover { fill: var(--action); }
.bc-ev-stage .ev-ksel { fill: color-mix(in srgb, var(--action) 14%, transparent); stroke: var(--action); stroke-width: 2; vector-effect: non-scaling-stroke; pointer-events: none; }
.bc-ev-stage .ev-ksel-run { fill: none; stroke: var(--action); stroke-opacity: .45; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
.bc-ev-stage .ev-ghost-run { fill: none; }
.bc-ev-stage .ev-kcatch { stroke: var(--action); stroke-width: 2; vector-effect: non-scaling-stroke; pointer-events: none; }`;
const S = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); return n; };

export function mountElevKinds(EV) {
  if (!EV?.plug) return null;
  if (typeof document !== 'undefined' && !document.getElementById('bc-evk-css')) { const st = document.createElement('style'); st.id = 'bc-evk-css'; st.textContent = CSS; document.head.append(st); }
  let K = null;
  const state = { d: null, last: null, items: null };
  const t = (...a) => K.A.t(...a);
  const isView = (R) => R.dlg && R.F && !R.F.items && /^(elevation|section):/.test(R.key || '');

  /** The items of the view now: walls, openings, levels and the five kinds. Floors and roofs reach as far along the view as their room loops do. */
  function gather() {
    const R = K.R, snap = K.A.S.data, w = K.writer();
    if (!isView(R) || !snap || !w) return null;
    const F = R.F, spans = {}, loopsOf = (st) => K.A.loopsOf(st);
    const span = (poly, pad = 0) => {
      if (F.kind === 'section' && !poly.some((p) => (p[0] - F.o[0]) * F.dir[0] + (p[1] - F.o[1]) * F.dir[1] >= 0)) return null;   // all of it behind the viewer
      const xs = poly.map((p) => p[0] * F.right[0] + p[1] * F.right[1]);
      return [Math.min(...xs) - pad, Math.max(...xs) + pad];
    };
    for (const f of snap.derived?.floors || []) {
      try { const lp = ceilingLoop(f, loopsOf(f.storey)); const s = lp?.poly?.length ? span(lp.poly) : null; if (s) spans[f.guid] = s; } catch (e) { /* no outline: not offered */ }
    }
    for (const r of snap.derived?.roofs || []) {
      try {
        const wl = snap.levels.find((l) => l.guid === r.walls);
        const lp = wl ? ceilingLoop({ mode: 'building', seed: r.seed }, loopsOf(wl.id)) : null;
        const s = lp?.poly?.length ? span(lp.poly, r.overhang || 0) : null;
        if (s) spans[r.guid] = s;
      } catch (e) { /* none */ }
    }
    // MW.1720 / MW.1811: placed things, runs and building parts are read once a model change (their drawn bounds cost a tessellation)
    if (state.placedOf !== snap) { state.placed = readPlaced(w); state.build = readBuild(w); state.placedOf = snap; }
    return { ...viewItemsOf(F, { ...snap, ...readKinds(w), spans }), ...placedInView(F, snap, state.placed), ...buildInView(F, snap, state.build, loopsOf) };
  }
  /** Every box under the point, smallest first: [{ kind, guid, it, area }] (the walls, doors and windows too, so the smallest wins). */
  function under(items, p) {
    const out = [], pad = 20, thin = Math.max(pad, 5 / (K.R.dlg?.querySelector('[data-ev-svg]')?.getScreenCTM()?.a || 1));   // a ceiling is a line: 5 px of reach
    const add = (kind, list) => { for (const it of list || []) if (p[0] >= it.x0 - pad && p[0] <= it.x1 + pad && p[1] >= it.y0 - pad && p[1] <= it.y1 + pad) out.push({ kind, guid: it.guid, it, area: Math.max(1, it.x1 - it.x0) * Math.max(1, it.y1 - it.y0) }); };
    add('wall', items.walls); add('opening', items.openings);
    add('column', items.columns); add('beam', items.beams); add('stair', items.stairs);
    for (const s of items.slabs || []) add(s.kind, [s]);
    add('object', items.objects); add('equipment', items.equipment); add('device', items.devices); add('railing', items.railings);
    add('curtain', items.curtains); add('footing', items.footings);
    for (const it of items.ceilings || []) if (inPoly(it, p, thin)) out.push({ kind: 'ceiling', guid: it.guid, it, area: Math.max(1, it.x1 - it.x0) * Math.max(1, it.y1 - it.y0) });
    for (const it of items.ramps || []) {   // MW.1811: a ramp seen from the side is picked on its sloped outline
      if (!inPoly(it, p, pad)) continue;
      out.push({ kind: 'ramp', guid: it.guid, it, area: Math.max(1, it.x1 - it.x0) * Math.max(1, it.poly ? Math.abs(it.poly[0][1] - it.poly[it.poly.length - 1][1]) : it.y1 - it.y0) });
    }
    for (const it of items.runs || []) {   // MW.1720: a run is picked on its drawn body, not on its box
      if (distToRun(it, p) > Math.max(it.half, 60) + pad) continue;
      const len = it.pts.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - it.pts[i][0], q[1] - it.pts[i][1]), 0);
      out.push({ kind: 'run', guid: it.guid, it, area: Math.max(1, len, 2 * it.half) * 2 * Math.max(it.half, 40) });
    }
    const order = { device: 0, opening: 0, object: 1, equipment: 1, run: 1, column: 1, ceiling: 1, railing: 2, beam: 2, stair: 3, ramp: 3, curtain: 3, floor: 4, footing: 4, roof: 5, wall: 6 };   // equal boxes: what stands in front
    return out.sort((a, b) => a.area - b.area || order[a.kind] - order[b.kind]);
  }
  const selected = () => { const s = K.R.sel; if (!s) return null; for (const k of KINDS) if (s[k]) return { kind: k, guid: s[k] }; return null; };
  const itemOf = (items, kind, guid) => (kind === 'floor' || kind === 'roof' ? items.slabs.find((x) => x.guid === guid) : (items[isPlaced(kind) ? LIST_OF[kind] : kind + 's'] || []).find((x) => x.guid === guid)) || null;
  const gripsOf = (kind, it) => {
    const xc = (it.x0 + it.x1) / 2, ym = (it.y0 + it.y1) / 2;
    if (kind === 'ceiling') return [['mid', xc, ym]];
    if (kind === 'curtain') return [...(it.inPlane ? [['a', it.xa, ym], ['b', it.xb, ym]] : []), ['top', xc, it.y1], ['base', xc, it.y0], ['mid', xc, ym]];
    if (kind === 'ramp') return [['top', it.head[0], it.head[1]], ['base', it.foot[0], it.foot[1]]];
    if (kind === 'footing') return [['mid', xc, ym], ['depth', xc, it.y0]];
    if (kind === 'floor') return [['mid', xc, ym], ['top', it.x0 + (it.x1 - it.x0) * 0.8, it.y1]];
    if (kind === 'roof') return [['mid', xc, ym], ['eave', it.x0, it.y0]];
    if (kind === 'beam') return [['mid', xc, ym], ...(it.inPlane ? [['a', it.xa, ym], ['b', it.xb, ym]] : [])];
    if (kind === 'column') return [['mid', xc, ym], ['top', xc, it.y1], ['base', xc, it.y0]];
    if (kind === 'stair') return [['top', it.x1, it.y1]];
    if (kind === 'object' || kind === 'equipment' || kind === 'device') return [['mid', xc, ym]];
    if (kind === 'railing') return [['mid', xc, ym], ['top', xc, it.y1], ['base', xc, it.y0]];
    if (kind === 'run') {
      const a = it.pts[0], b = it.pts[it.pts.length - 1];
      return [...(Math.hypot(a[0] - b[0], a[1] - b[1]) > 1 ? [['a', a[0], a[1]], ['b', b[0], b[1]]] : []), ['mid', it.mid[0], it.mid[1]]];   // the middle grip last: on top where they crowd
    }
    return [];
  };
  /** The height a grip stands at, and how it may move. */
  const refY = (kind, grip, it) => (kind === 'ceiling' ? it.y0 : kind === 'curtain' ? (grip === 'top' ? it.y1 : it.y0) : kind === 'ramp' ? (grip === 'top' ? it.head[1] : it.foot[1])
    : kind === 'footing' ? (grip === 'depth' ? it.y0 : it.y1) : kind === 'run' ? (grip === 'a' ? it.pts[0][1] : grip === 'b' ? it.pts[it.pts.length - 1][1] : it.mid[1])
    : kind === 'railing' ? (grip === 'top' ? it.y1 : it.y0) : isPlaced(kind) ? it.y0 : kind === 'floor' ? it.y1 : kind === 'roof' ? it.y0 : kind === 'beam' ? it.y1 : kind === 'column' ? (grip === 'top' ? it.y1 : it.y0) : it.y1);

  function pick(p, e) {
    const R = K.R, items = gather();
    if (!items) return false;
    state.items = items;
    const list = under(items, p);
    if (!list.length) return false;
    const same = state.last && Math.hypot(state.last.p[0] - p[0], state.last.p[1] - p[1]) < 30 && state.last.n === list.length;
    const i = same ? (state.last.i + 1) % list.length : 0;
    state.last = { p, i, n: list.length };
    const hit = list[i];
    if (hit.kind === 'wall' || hit.kind === 'opening') {
      if (i === 0) return false;   // the view's own pick and drag
      R.sel = hit.kind === 'wall' ? { wall: hit.guid } : { opening: hit.guid };
      R.drag = { from: p, at: p };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      K.draw();
      return true;
    }
    R.sel = { [hit.kind]: hit.guid };
    if (hit.kind !== 'stair' && hit.kind !== 'ramp') state.d = { kind: hit.kind, guid: hit.guid, grip: 'mid', from: p, at: p, moved: false };
    K.draw();
    if (state.d) e.currentTarget.setPointerCapture?.(e.pointerId);
    return true;
  }

  /** What a drag of the grip comes to at the pointer: { dz, dx, y, caught }. */
  function target(d, p, e) {
    const items = state.items || gather(), it = itemOf(items, d.kind, d.guid), svg = K.R.dlg.querySelector('[data-ev-svg]'), px = svg?.getScreenCTM()?.a || 1;
    if (!it) return null;
    const along = (d.kind === 'beam' || d.kind === 'curtain') && (d.grip === 'a' || d.grip === 'b');
    const ref = refY(d.kind, d.grip, it), raw = ref + (p[1] - d.from[1]);
    let y = K.snap10(raw), caught = null;
    if (!along && !e.altKey && Math.abs(raw - ref) * px >= 8) {
      caught = catchHeight(items, raw, 8 / px, d.guid);
      if (caught) y = caught.y;
      // MW.1720: a duct or a tray catches with its underside too
      if (d.kind === 'run' && (it.run === 'duct')) {
        const u = catchHeight(items, raw - it.half, 8 / px, d.guid);
        if (u && (!caught || Math.abs(u.y - raw + it.half) < Math.abs(caught.y - raw))) { caught = u; y = u.y + it.half; }
      }
    }
    let dz = along ? 0 : y - ref;
    let dx = 0;
    if (isPlaced(d.kind)) {
      // MW.1720: a small wobble is no move; Shift holds the drag to one direction
      const mx = p[0] - d.from[0], my = p[1] - d.from[1];
      const wobble = (a, other) => Math.abs(a) * px < 6 && Math.abs(a) < Math.abs(other);   // the smaller movement, a few pixels: not meant
      if (d.grip === 'mid') dx = wobble(mx, my) ? 0 : K.snap10(mx);
      if (d.grip === 'mid' && wobble(my, mx)) { dz = 0; y = ref; caught = null; }
      if (e.shiftKey && d.grip === 'mid') { if (Math.abs(mx) > Math.abs(my)) { dz = 0; y = ref; caught = null; } else dx = 0; }
    }
    if (along || (d.kind === 'beam' && it.inPlane && d.grip === 'mid')) dx = K.snap10(p[0] - d.from[0]);
    return { it, ref, y, dz, dx, caught };
  }
  function ghost(d, tg) {
    const gh = K.R.dlg?.querySelector('[data-ev-ghost]');
    if (!gh) return;
    const it = tg.it, parts = [];
    let x0 = it.x0, x1 = it.x1, y0 = it.y0, y1 = it.y1;
    if (d.kind === 'curtain' && d.grip === 'top') y1 = tg.y;
    else if (d.kind === 'curtain' && d.grip === 'base') y0 = tg.y;
    else if (d.kind === 'footing' && d.grip === 'depth') y0 = tg.y;
    else if (d.kind === 'column' && d.grip === 'top') y1 = tg.y;
    else if (d.kind === 'column' && d.grip === 'base') y0 = tg.y;
    else if (d.kind === 'stair') y1 = tg.y;
    else if (d.kind === 'railing' && d.grip === 'top') y1 = tg.y;
    else if (d.kind === 'railing' && d.grip === 'base') y0 = tg.y;
    else if ((d.kind === 'beam' || d.kind === 'curtain') && d.grip === 'a') { const e = it.xa <= it.xb ? 'x0' : 'x1'; if (e === 'x0') x0 += tg.dx; else x1 += tg.dx; }
    else if ((d.kind === 'beam' || d.kind === 'curtain') && d.grip === 'b') { const e = it.xb < it.xa ? 'x0' : 'x1'; if (e === 'x0') x0 += tg.dx; else x1 += tg.dx; }
    else { y0 += tg.dz; y1 += tg.dz; x0 += tg.dx; x1 += tg.dx; }
    if (d.kind === 'ramp') {
      const ends = [d.grip === 'base' ? [it.foot[0], tg.y] : it.foot, d.grip === 'top' ? [it.head[0], tg.y] : it.head];
      parts.push(S('polyline', { class: 'ev-ghost ev-ghost-run', points: ends.map((q) => q[0] + ',' + -q[1]).join(' ') }));
    } else if (d.kind === 'run') {
      const n = it.pts.length - 1;
      const pts = it.pts.map((q, i) => (d.grip === 'mid' ? [q[0] + tg.dx, q[1] + tg.dz] : i === (d.grip === 'a' ? 0 : n) ? [q[0], q[1] + tg.dz] : q));
      parts.push(S('polyline', { class: 'ev-ghost ev-ghost-run', points: pts.map((q) => q[0] + ',' + -q[1]).join(' ') }));
    } else parts.push(S('rect', { class: 'ev-ghost', x: x0, y: -y1, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) }));
    if (tg.caught) parts.push(S('line', { class: 'ev-kcatch', x1: K.R.vb[0], x2: K.R.vb[0] + K.R.vb[2], y1: -tg.y, y2: -tg.y }));
    gh.replaceChildren(...parts);
  }
  const name = (of) => t('model.ev.kind.' + of);
  function words(d, tg) {
    const L = K.L, base = K.R.F.base, it = tg.it;
    let line;
    if (d.kind === 'floor') line = t('model.ev.k.floor', { v: L((it.offset || 0) + tg.dz) });
    else if (d.kind === 'roof') line = t('model.ev.k.roof', { v: L(tg.y + base) });
    else if (d.kind === 'beam') line = d.grip === 'a' || d.grip === 'b' ? t('model.ev.k.beamend', { v: L(tg.dx) }) : t('model.ev.k.beam', { v: L(it.y1 + tg.dz + base), dx: L(tg.dx) });
    else if (d.kind === 'column') line = d.grip === 'top' ? t('model.ev.k.coltop', { v: L(tg.y + base) }) : d.grip === 'base' ? t('model.ev.k.colbase', { v: L(tg.y + base) }) : t('model.ev.k.colmove', { v: L(tg.dz) });
    else if (isPlaced(d.kind)) line = placedWords(d.kind, d.grip, it, tg.dz, tg.dx);
    else if (isBuild(d.kind)) line = buildWords(d.kind, d.grip, it, tg.dz, tg.dx);
    else line = t('model.ev.k.stair', { v: L(tg.y + base) });
    const c = tg.caught ? '  ' + (tg.caught.what === 'level' ? t('model.ev.caught.level', { name: tg.caught.name }) : t('model.ev.caught.edge', { of: name(tg.caught.of) })) : '';
    return line + c;
  }

  /** MW.1720: the heights of a placed thing above its own level, moved by dz (and how far along the view). */
  function placedWords(kind, grip, it, dz, dx) {
    const L = K.L, along = dx ? ' ' + t('model.ev.k.along', { v: L(dx) }) : '';
    if (kind === 'run') {
      const n = it.pts.length - 1, y = (grip === 'a' ? it.pts[0][1] : grip === 'b' ? it.pts[n][1] : it.mid[1]) + dz - it.level;
      let line = t('model.ev.k.run', { v: L(y) });
      if (it.run === 'duct') line += ' ' + t('model.ev.k.under', { v: L(y - it.half) });
      if (grip !== 'mid') {
        const a = it.pts[0], b = it.pts[n], flat = Math.abs(b[0] - a[0]);
        const fall = (a[1] + (grip === 'a' ? dz : 0)) - (b[1] + (grip === 'b' ? dz : 0));
        if (flat > 1 && it.square && it.pts.length === 2) line += ' ' + t('model.ev.k.slope', { v: (100 * fall / flat).toFixed(2) });
      }
      return line + along;
    }
    if (kind === 'railing') {
      const base = it.y0 - it.level + (grip === 'top' ? 0 : dz), top = it.y1 - it.level + (grip === 'base' ? 0 : dz);
      return (it.stair ? t('model.ev.k.stairrail', { v: L(it.height + (grip === 'top' ? dz : 0)) }) : t('model.ev.k.railing', { v: L(base), top: L(top) })) + along;
    }
    return t('model.ev.k.object', { v: L(it.y0 - it.level + dz) }) + along;
  }

  /** MW.1811: the heights of a ceiling, curtain wall, ramp or footing above its own level, moved by dz. */
  function buildWords(kind, grip, it, dz, dx) {
    const L = K.L, lv = it.level;
    if (kind === 'ceiling') return t('model.ev.k.ceiling', { v: L(it.y0 - lv + dz) });
    if (kind === 'footing') return t('model.ev.k.footing', { v: L(it.y1 - lv + (grip === 'mid' ? dz : 0)), d: L(it.y1 - it.y0 - (grip === 'depth' ? dz : 0)) });
    if (kind === 'ramp') return t('model.ev.k.ramp', { v: L(it.foot[1] - lv + (grip === 'base' ? dz : 0)), top: L(it.head[1] - lv + (grip === 'top' ? dz : 0)) });
    if (grip === 'a' || grip === 'b') return t('model.ev.k.cwend', { v: L(dx) });
    return t('model.ev.k.curtain', { v: L(it.y0 - lv + (grip === 'top' ? 0 : dz)), top: L(it.y1 - lv + (grip === 'base' ? 0 : dz)) });
  }

  function apply(d, tg) {
    const F = K.R.F, base = F.base, c = tg.caught;
    const lvl = c?.what === 'level' ? c.guid : null;
    if (d.kind === 'floor') return moveSlabInView(d.guid, tg.dz, { level: lvl });
    if (d.kind === 'roof') return roofInView(d.guid, { eave: tg.y + base });
    if (d.kind === 'beam') return d.grip === 'a' || d.grip === 'b' ? moveBeamInView(F, d.guid, tg.dx, 0, d.grip) : moveBeamInView(F, d.guid, tg.dx, tg.dz);
    if (d.kind === 'column') {
      const it = tg.it;
      if (d.grip === 'top') return columnEndsInView(d.guid, { top: tg.y + base });
      if (d.grip === 'base') return columnEndsInView(d.guid, { base: tg.y + base });
      return columnEndsInView(d.guid, { base: it.base + tg.dz, top: it.top + tg.dz });
    }
    if (d.kind === 'ceiling') return ceilingInView(d.guid, { y: tg.y + base });
    if (d.kind === 'curtain') return curtainInView(F, d.guid, d.grip, { y: tg.y + base, dz: tg.dz, dx: tg.dx });
    if (d.kind === 'ramp') return rampInView(d.guid, { [d.grip]: tg.y + base }, { fmt: K.L });
    if (d.kind === 'footing') return footingInView(d.guid, d.grip === 'depth' ? { underside: tg.y + base } : { top: tg.y + base });
    if (d.kind === 'run') return runInView(F, d.guid, d.grip, { dx: tg.dx, dz: tg.dz });
    if (d.kind === 'railing') {
      if (d.grip === 'top') return railingInView(F, d.guid, { top: tg.y + base });
      if (d.grip === 'base') return railingInView(F, d.guid, { base: tg.y + base });
      return railingInView(F, d.guid, { dx: tg.dx, ...(tg.dz ? { base: tg.it.y0 + tg.dz + base, top: tg.it.y1 + tg.dz + base } : {}) });
    }
    if (isPlaced(d.kind)) return movePlacedInView(F, d.kind, d.guid, { dx: tg.dx, dz: tg.dz });
    return stairTopInView(d.guid, tg.dz, { level: lvl });
  }

  K = EV.plug({
    // MW.1720: what is picked says its height on the status line
    hint: (tool) => {
      const sel = tool === 'select' ? selected() : null;
      if (!sel || !(isPlaced(sel.kind) || isBuild(sel.kind))) return null;
      const items = state.items, it = items && itemOf(items, sel.kind, sel.guid);
      return it ? (isBuild(sel.kind) ? buildWords : placedWords)(sel.kind, 'mid', it, 0, 0) : null;
    },
    down: (p, e) => {
      const R = K.R;
      if (R.tool !== 'select' || e.button !== 0 || !isView(R) || R.dlg.querySelector('[data-ev-svg]')?.dataset.evAo) return false;
      const grip = e.target.closest?.('[data-ev-grip]')?.dataset.evGrip, sel = selected();
      if (grip && sel) {
        state.d = { kind: sel.kind, guid: sel.guid, grip, from: p, at: p, moved: false };
        state.items = gather();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        return true;
      }
      if (e.target.closest?.('[data-ev-note], [data-ev-dim]')) return false;   // CSS selector
      return pick(p, e);
    },
    move: (p, e) => {
      const d = state.d;
      if (!d) return false;
      d.at = p;
      const px = K.R.dlg.querySelector('[data-ev-svg]')?.getScreenCTM()?.a || 1;
      if (!d.moved && Math.hypot(p[0] - d.from[0], p[1] - d.from[1]) * px < 4) return true;
      d.moved = true;
      const tg = target(d, p, e);
      if (!tg) return true;
      ghost(d, tg);
      K.hintText(words(d, tg));
      return true;
    },
    up: (e) => {
      const d = state.d;
      if (!d) return false;
      state.d = null;
      if (!d.moved) return true;
      const tg = target(d, d.at, e);
      K.R.dlg?.querySelector('[data-ev-ghost]')?.replaceChildren();
      if (!tg || (!tg.dz && !tg.dx)) { K.draw(); return true; }
      if (K.commit(apply(d, tg), t('model.ev.what.' + d.kind))) K.draw();   // a refusal keeps its words on the hint line
      return true;
    },
    draw: ({ g, vb }) => {
      const sel = selected(), R = K.R;
      if (!sel || !isView(R)) return;
      const items = gather();
      state.items = items;
      const it = items && itemOf(items, sel.kind, sel.guid);
      if (!it) return;
      const sz = vb[2] / 90;
      if (sel.kind === 'run') g.append(S('polyline', { class: 'ev-ksel-run', 'data-ev-ksel': 'run', points: it.pts.map((q) => q[0] + ',' + -q[1]).join(' '), 'stroke-width': Math.max(2 * it.half, sz / 3) }));
      else if (it.poly) g.append(S('polygon', { class: 'ev-ksel', 'data-ev-ksel': sel.kind, points: it.poly.map((q) => q[0] + ',' + -q[1]).join(' ') }));   // a ramp: its slope
      else g.append(S('rect', { class: 'ev-ksel', 'data-ev-ksel': sel.kind, x: it.x0, y: -it.y1, width: Math.max(1, it.x1 - it.x0), height: Math.max(1, it.y1 - it.y0) }));
      for (const [name0, x, y] of gripsOf(sel.kind, it)) g.append(S('rect', { class: 'ev-grip', 'data-ev-grip': name0, x: x - sz / 2, y: -y - sz / 2, width: sz, height: sz }));
    },
    remove: () => {
      const sel = selected();
      if (!sel) return false;
      const R = K.R;
      R.sel = null;
      K.commit(isBuild(sel.kind) ? removeBuildInView(sel.kind, sel.guid) : isPlaced(sel.kind) ? removePlacedInView(sel.kind, sel.guid) : removeKindInView(sel.kind, sel.guid), t('model.ev.what.' + sel.kind));
      return true;
    },
  });
  window.bimcraftElevKinds = {
    items: () => gather(),
    grips: () => [...(K.R.dlg?.querySelectorAll('[data-ev-grip]') || [])].map((n) => { const r = n.getBoundingClientRect(); return { name: n.dataset.evGrip, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }),
  };
  return K;
}
