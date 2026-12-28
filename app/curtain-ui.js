/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtain-ui.js — curtain systems in the page (session bk-tools-b-10), through model-ui.js `extend()`. A thin adapter: the
 * layout is curtain/layout.js (lib/curtain), the IFC is model-curtain.js, a face is read by workplane-ui.js.
 *
 * Build menu (made here, before extend() wires every [data-mtool]):
 *   Curtain System [data-mtool="curtain"]      two clicks in the plan, like a wall. Its row: top (the level above | a height)
 *                  [data-cw-top] [data-cw-height], base [data-cw-base], arc rise [data-cw-rise] (FX.1112; empty = straight), a line every [data-cw-su] along and [data-cw-sv] up
 *                  (empty = none), mullions [data-cw-mull], profile [data-cw-profile]
 *   Curtain Grid   [data-mtool="curtaingrid"]  click a system: lines [data-cg-dir] (upright | level), what [data-cg-act] (add |
 *                  move | remove | by spacing), at [data-cg-at] (a level line's height; typed instead of the click for an
 *                  upright one), every [data-cg-every]
 *   Mullion        [data-mtool="mullion"]      click a system: on [data-mu-dir] (the upright line clicked | the level line at
 *                  [data-mu-at] | the border | every line), [data-mu-on] (place | remove), profile [data-mu-profile]
 *   By Face        [data-mtool="byface"]       click a flat face in the 3D view: makes [data-bf-make] a curtain system on it (any
 *                  flat face of any element, upright, sloping or level) or a wall along its foot (an upright face only)
 * A picked system has it all in Properties (every grid line with its place, its mullion and a remove button; spacing; border;
 * profile; pane thickness; panes, glass and mullion length). Schedules › Curtain systems lists them.
 * Test hook: window.bimcraftCurtain = { state, api }.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen, fmtArea, unitMark, lenWhy } from './model-units.js';
import { lenFor } from './object-units.js';   // 0.13 MU.3: units per object
import { inv4, apply4 } from './ifc-util.js';
import { drawWalls } from './model-ops.js';
import { wallType, typeThickness } from './model-walls.js';
import * as P from './workplane/plane.js';
import { layoutCurtain, nearestLine } from './curtain/layout.js';
import { curveOf } from './curtain-arc.js';   // FX.1112: a system along an arc
import { CURTAIN_DEFAULTS, MULLION_PROFILES, wallCurtain, readCurtains, placeCurtain, changeCurtain, removeCurtains, gridChange, mullionChange, attachCurtainTop, curtainMaterials, curtainInfill, removeCurtainItems, setCurtainTopProfile, curtainPaneType, curtainPane, panesAtU, paneTypeAt, curtainCorners, curtainCorner, followNo, baseOffsetOf } from './model-curtain.js';
import { allTypes, glazed, panelTypes } from './curtain-panes.js';   // MW.1634: a type for each pane
import { PW } from './curtain-pane-words.js';
import { CORNER_SECTIONS, CORNER_JOINT_MAX } from './curtain-corner.js';   // MW.1675: the corner's settings
import { topLevelChoices } from './model-walls.js';
import { mountCurtainGrips } from './curtain-grips-ui.js';   // MW.1675: a grip at each end
import { topEligible, topProblem, sliceTop } from './curtain-top.js';   // MW.1408: a top profile of your own
import { INFILL_DOORS, INFILL_WINDOWS, FRAME_MIN, FRAME_MAX, standing } from './curtain-infill.js';   // MW.1475: a door or a window in a pane
import { openingType, openingTypeName, handKind } from './opening-types.js';
import { openingSymbol } from './model-openings.js';
import { readMaterials } from './project-materials.js';   // MW.1027: the project's materials for the three lists
import { attachChoices } from './wall-shape.js';   // MW.494: the roofs a top can be attached to

const TOOLS = ['curtain', 'curtaingrid', 'mullion', 'byface'];
const PLACE = 'cwinfill';   // the next click on a pane sets a door or a window (from Properties: it has no button in the menu)
// MW.1634: kind 'pane' of the same pending click gives panes a type, and stays on until Escape
const CUT = 1200;   // a plan click takes, for a window, the pane this far above the system's base (where the plan is cut)
const ICON = { curtain: ['curtainsystem', 'bi-grid-1x2'], curtaingrid: ['curtaingrid', 'bi-grid-3x3'], mullion: ['mullion', 'bi-distribute-vertical'], byface: ['byface', 'bi-box'] };

export function mountCurtain(modelUi, wpUi) {
  const R = {
    list: [], start: null, hover: null, grab: null,
    opts: { top: 'level', height: CURTAIN_DEFAULTS.height, base: 0, su: CURTAIN_DEFAULTS.spacingU, sv: 0, rise: 0, mullions: true, profile: MULLION_PROFILES[0].key, thickness: CURTAIN_DEFAULTS.panel.thickness },
    grid: { dir: 'u', act: 'add', at: null, every: 1500 },
    mull: { dir: 'u', at: null, on: true, profile: MULLION_PROFILES[0].key },
    face: { make: 'curtain' },
    place: null, paneType: 'solid', kinds: { door: INFILL_DOORS[0], window: INFILL_WINDOWS[0] },
  };
  let A = null;
  const t = (k, f) => A.t('curtain.' + k, f);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const say = (text, bad) => A.host.status(text, !!bad);
  const hint = (key) => { const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t(key); };
  const mine = () => TOOLS.includes(A.S.tool) || A.S.tool === PLACE;
  const Sm = (id = A.S.level) => A.storeyMatrix(id) || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const mmOfPlan = (p, z = 0) => apply4(Sm(), p[0], p[1], z);
  const planOfMm = (q) => apply4(inv4(Sm()), q[0], q[1], q[2]);
  const profile = (key) => MULLION_PROFILES.find((p) => p.key === key) || MULLION_PROFILES[0];
  const at = (p, e) => A.snapFrom(p, e, R.start).p;

  function read() {
    if (!A.ed()) { R.list = []; return; }
    const before = new Map(R.list.filter((c) => c.topLevel).map((c) => [c.guid, c.topLevel]));
    try { R.list = readCurtains(W()); } catch (e) { console.error(e); R.list = []; }
    // MW.1675: a level a top followed was deleted: the system keeps its height and says so
    const levels = A.S.data?.levels || [];
    if (levels.length && R.list.some((c) => before.has(c.guid) && !c.topLevel && !levels.some((l) => l.guid === before.get(c.guid)))) say(PW('curtain.top.gone'), true);
  }
  /** MW.1675: keep the system picked after a change. It has no body of its own, so it is picked again by a part of it, which has a new id. */
  const again = (c) => ({ reselect: () => { read(); const x = R.list.find((y) => y.guid === c.guid); return x?.parts.length ? [A.kb() + x.parts[0]] : null; } });
  /** A change whose refusal is told in words (with what it names). */
  const tried = (run, meta) => { A.commit(run, { ...meta, onError: (e, text) => say(text || e.message, true) }); };
  const heightNow = () => { const above = A.levelAbove(), me = A.level(); return R.opts.top === 'level' && above && me ? above.elevation - me.elevation - R.opts.base : R.opts.height; };
  function specFor(a, b) {
    const A0 = mmOfPlan(a, R.opts.base), B0 = mmOfPlan(b, R.opts.base), wc = wallCurtain({ a: A0, b: B0, z: A0[2], height: heightNow() });
    // FX.1112: an arc rise (how far the middle stands off the straight line; + to the right of the way it is drawn) makes it a curved system
    const chord = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]), bulge = R.opts.rise ? Math.max(-1, Math.min(1, 2 * R.opts.rise / chord)) : 0;
    const wcb = bulge ? wallCurtain({ a: A0, b: B0, z: A0[2], height: heightNow(), bulge }) : wc;
    // MW.1675: "the level above" is followed, not only measured once
    const above = R.opts.top === 'level' ? A.levelAbove() : null, follow = above?.guid ? { topLevel: above.guid } : {};
    return wcb && { storey: A.level()?.guid, ...wcb, ...follow, ...(R.opts.base ? { baseOffset: R.opts.base } : {}), source: 'line', spacingU: R.opts.su, spacingV: R.opts.sv, mullions: R.opts.mullions, border: R.opts.mullions, mullion: { width: profile(R.opts.profile).width, depth: profile(R.opts.profile).depth }, panel: { thickness: R.opts.thickness } };
  }
  /** A system's footprint in the plan shown: its line (an upright one) or its outline (a sloping or level one). */
  function footprint(c) {
    const tt = c.totals, F = c.frame, up = P.isUpright(F);
    let pl = (u, v, w = 0) => { const q = planOfMm(P.fromPlane(F, u, v, w)); return [q[0], q[1]]; };
    if (up && c.bulge) {   // FX.1112: along its arc: u is the length along it, w is across it (square to the arc)
      const cv = curveOf(tt.uMax - tt.uMin, c.bulge), at = (u, v, w) => { const q = cv.at(u - tt.uMin), t = cv.tan(u - tt.uMin), r = planOfMm(P.fromPlane(F, q[0] - t[1] * w, v, q[1] + t[0] * w)); return [r[0], r[1]]; };
      const d = Math.max(c.panel.thickness, c.mullion.depth, 60) / 2, N = 24, us = Array.from({ length: N + 1 }, (_, i) => tt.uMin + (tt.uMax - tt.uMin) * i / N);
      const path = us.map((u) => at(u, tt.vMin, 0));
      return { up, curved: true, a: path[0], b: path[N], path, us, pl: at, poly: [...us.map((u) => at(u, tt.vMin, -d)), ...us.slice().reverse().map((u) => at(u, tt.vMin, d))] };
    }
    if (up) { const d = Math.max(c.panel.thickness, c.mullion.depth, 60) / 2; return { up, a: pl(tt.uMin, tt.vMin), b: pl(tt.uMax, tt.vMin), poly: [pl(tt.uMin, tt.vMin, -d), pl(tt.uMax, tt.vMin, -d), pl(tt.uMax, tt.vMin, d), pl(tt.uMin, tt.vMin, d)], pl }; }
    return { up, poly: c.outline.map((q) => pl(q[0], q[1])), pl };
  }
  const here = () => R.list.filter((c) => c.storey === A.S.level);
  const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, k = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k); };
  /** The system under a plan point, and where along it (its own u, v at the click). */
  function systemAt(p) {
    let best = null, bd = A.pv().pxToMm(12);
    for (const c of here()) {
      const f = footprint(c);
      const d = f.curved ? Math.min(...f.path.slice(1).map((q, i) => segDist(p, f.path[i], q))) : f.up ? segDist(p, f.a, f.b) : (P.inPolygon(f.poly, p) ? 0 : Math.min(...f.poly.map((q, i) => segDist(p, q, f.poly[(i + 1) % f.poly.length]))));
      if (d < bd) { bd = d; best = c; }
    }
    if (!best) return null;
    const F = best.frame, m = mmOfPlan(p, 0);
    let uv;
    if (best.bulge && P.isUpright(F)) {   // along its arc: the nearest of the samples that draw it
      const f = footprint(best); let bi = 0, bd2 = Infinity;
      f.path.forEach((q, i) => { const dd = Math.hypot(q[0] - p[0], q[1] - p[1]); if (dd < bd2) { bd2 = dd; bi = i; } });
      uv = [f.us[bi], null];
    } else if (P.isUpright(F)) uv = [P.dot(P.sub([m[0], m[1], F.o[2]], F.o), F.x), null];
    else { const k = P.dot(P.sub(F.o, m), F.n) / F.n[2], c = P.toPlane(F, [m[0], m[1], m[2] + k]); uv = [c[0], c[1]]; }
    return { c: best, u: uv[0], v: uv[1] };
  }

  // ---- plan symbols ----
  function scene(sc) {
    const k = A.kb();
    for (const c of here()) {
      const f = footprint(c), Ly = layoutCurtain(c), lines = [], thin = [], solid = [];
      if (f.up) {
        const g = c.panel.thickness / 2, md = c.mullion.depth / 2, mw = c.mullion.width / 2, tt = c.totals;
        // MW.1634: a corner post at an end (MW.1675: or a mitre { c, k }: each glass line runs to where it is cut)
        const m0 = c.ends?.[0] && typeof c.ends[0] === 'object' ? c.ends[0] : null, m1 = c.ends?.[1] && typeof c.ends[1] === 'object' ? c.ends[1] : null;
        const e0 = m0 ? m0.c : c.ends?.[0] ?? null, e1 = m1 ? m1.c : c.ends?.[1] ?? null;
        const from = tt.uMin + (e0 ?? 0), to = tt.uMax - (e1 ?? 0);
        const ln = (u0, u1, w) => { const a = f.pl(m0 && u0 === from ? u0 + m0.k * w : u0, tt.vMin, w), b = f.pl(m1 && u1 === to ? u1 - m1.k * w : u1, tt.vMin, w); return [a[0], a[1], b[0], b[1]]; };
        if (f.curved) for (const w of [-g, g]) f.us.slice(1).forEach((u, i) => { const a = f.pl(f.us[i], tt.vMin, w), b = f.pl(u, tt.vMin, w); lines.push([a[0], a[1], b[0], b[1]]); });
        else {   // the glass, broken where a door or a window stands
          // MW.1634: in each column the pane at the plan's cut (and the one below it): a solid panel is drawn filled, an empty pane is a gap
          const gaps = c.placed.filter((x) => x.id !== null).map((r) => [r.rect.u0, r.rect.u1]);
          if (c.panes?.length && !Ly.error) {
            const kinds = panelTypes(c, Ly, Ly.panels), cut = tt.vMin + Math.min(CUT, (tt.vMax - tt.vMin) / 2), cols = new Map();
            Ly.panels.forEach((q, i) => { const vs = q.cell.map((x) => x[1]), col = cols.get(q.i) || {}; if (Math.min(...vs) <= tt.vMin + 1) col.low = i; if (cut >= Math.min(...vs) && cut < Math.max(...vs)) col.cut = i; cols.set(q.i, col); });
            for (const col of cols.values()) {
              const i = col.cut ?? col.low;
              if (i === undefined) continue;
              const q = Ly.panels[i], us = q.glass.map((x) => x[0]), a = Math.min(...us), b = Math.max(...us), k = kinds[i];
              if (k?.kind === 'empty') { gaps.push([a, b]); continue; }
              const solidOne = [k, kinds[col.low]].find((x) => x && x.kind !== 'empty' && !glazed(x));
              if (!solidOne || c.placed.some((r) => r.id !== null && r.rect.u0 < b - 1 && r.rect.u1 > a + 1)) continue;
              const h = (solidOne.thickness || c.panel.thickness) / 2;
              solid.push([f.pl(a, tt.vMin, -h), f.pl(b, tt.vMin, -h), f.pl(b, tt.vMin, h), f.pl(a, tt.vMin, h)]);
            }
          }
          let u = from;
          for (const [a, b] of gaps.sort((x, y) => x[0] - y[0])) { if (a > u) lines.push(ln(u, a, -g), ln(u, a, g)); u = Math.max(u, b); }
          if (to > u) lines.push(ln(u, to, -g), ln(u, to, g));
        }
        const box = (u) => solid.push([f.pl(u - mw, tt.vMin, -md), f.pl(u + mw, tt.vMin, -md), f.pl(u + mw, tt.vMin, md), f.pl(u - mw, tt.vMin, md)]);
        for (const l of Ly.linesU) { if ((e0 !== null && l.at < from) || (e1 !== null && l.at > to)) continue; if (l.m && c.mullion.width > 0) box(l.at); else { const a = f.pl(l.at, tt.vMin, -g * 2.5), b = f.pl(l.at, tt.vMin, g * 2.5); thin.push([a[0], a[1], b[0], b[1]]); } }
        if (c.border && c.mullion.width > 0) { if (e0 === null) box(tt.uMin + mw); if (e1 === null) box(tt.uMax - mw); }
        for (const post of c.corner?.p || []) solid.push(post.q.map((q) => { const r = planOfMm([q[0], q[1], post.z]); return [r[0], r[1]]; }));
      } else {
        f.poly.forEach((q, i) => { const n = f.poly[(i + 1) % f.poly.length]; lines.push([q[0], q[1], n[0], n[1]]); });
        for (const m of Ly.mullions) { const a = f.pl(m.a[0], m.a[1]), b = f.pl(m.b[0], m.b[1]); thin.push([a[0], a[1], b[0], b[1]]); }
        for (const l of Ly.linesU.filter((x) => !x.m)) for (const [a, b] of P.clipSegment(Ly.outline, [l.at, c.totals.vMin - 1], [l.at, c.totals.vMax + 1])) { const p = f.pl(a[0], a[1]), q = f.pl(b[0], b[1]); thin.push([p[0], p[1], q[0], q[1]]); }
        for (const l of Ly.linesV.filter((x) => !x.m)) for (const [a, b] of P.clipSegment(Ly.outline, [c.totals.uMin - 1, l.at], [c.totals.uMax + 1, l.at])) { const p = f.pl(a[0], a[1]), q = f.pl(b[0], b[1]); thin.push([p[0], p[1], q[0], q[1]]); }
      }
      sc.symbols.push({ key: k + c.id, lines, thin, solid, poly: f.poly, color: '--layer-cyan', roof: !f.up });
      if (!f.up || f.curved) continue;
      // MW.1475: each door and window as a wall's is drawn, the system's line standing in for the wall
      const stand = { a: f.a, b: f.b, t: Math.max(c.mullion.depth, c.panel.thickness, 50) };
      for (const r of c.placed) {
        if (r.id === null) continue;
        const e = r.entry, sym = openingSymbol({ kind: e.kind, typeKey: e.typeKey, hand: e.hand, face: e.face, offset: r.rect.u0 - c.totals.uMin, width: r.rect.u1 - r.rect.u0, height: r.rect.v1 - r.rect.v0, sill: r.rect.v0 - c.totals.vMin }, stand);
        sc.symbols.push({ key: k + r.id, guid: e.guid, opening: e.kind, ...sym });
      }
    }
  }

  // ---- the tools ----
  function hintNow() {
    const k = A.S.tool;
    if (k === 'curtain') hint(R.start ? 'hint.draw2' : 'hint.draw');
    else if (k === 'curtaingrid') hint(R.grab ? 'hint.grid.move2' : 'hint.grid.' + R.grid.act);
    else if (k === 'mullion') hint('hint.mullion');
    else if (k === 'byface') hint('hint.byface');
    else if (k === PLACE) placeHint();
  }
  function placeHint() {
    if (R.place?.kind !== 'pane') { hint('infill.hint'); return; }
    const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = PW('curtain.pane.hint');
  }
  const typeName = (ty) => (ty.id === 'glass' ? PW('curtain.pane.glass') : ty.id === 'solid' ? PW('curtain.pane.solid') : ty.id === 'empty' ? PW('curtain.pane.empty') : ty.name);
  /** MW.1634: the pending type into the pane that holds (u, v), one undo step; the tool stays for the next pane. */
  function applyPane(c, u, v) {
    const want = R.place;
    if (paneTypeAt(c, [u, v]) === (want.type === 'glass' ? '' : want.type)) return;
    A.commit(curtainPane(c.guid, { at: [u, v], type: want.type }), { label: PW('curtain.pane.undo'), verb: A.t('model.verb.changed') });
  }
  /** A plan click: panes above each other there ask which row. */
  function planPane(c, u) {
    const rows = panesAtU(c, u);
    if (!rows.length) { say(A.t('model.err.cw.in.nopane'), true); return; }
    if (rows.length === 1) { applyPane(c, rows[0].u, rows[0].v); return; }
    A.root.querySelector('[data-cw-rows]')?.remove();
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-label': PW('curtain.pane.which'), 'data-cw-rows': '' }, el('h2', {}, PW('curtain.pane.which')));
    const lo = Math.min(...c.outline.map((q) => q[1]));
    rows.slice().reverse().forEach((r) => {
      const n = rows.indexOf(r) + 1;
      dlg.append(el('p', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cw-row': String(n), onClick: () => { dlg.close(); applyPane(c, r.u, r.v); } }, PW('curtain.pane.row', { n, from: L(r.v0 - lo), to: L(r.v1 - lo) }))));
    });
    dlg.append(el('p', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cw-rowcancel': '', onClick: () => dlg.close() }, A.t('dimension.close'))));
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg); dlg.showModal();
  }
  /** MW.1475: a door or a window into the pane that holds (u, v) of the system Properties asked for, one undo step. */
  function placeAtPane(c, u, v) {
    const want = R.place;
    if (!want) return;
    A.commit(curtainInfill(c.guid, { at: [u, v], kind: want.kind, typeKey: want.typeKey }), { label: t(want.kind === 'door' ? 'infill.door' : 'infill.window'), verb: A.t('model.verb.placed') });
    R.place = null; A.setTool('select');
  }
  function placeClick(p) {
    const hit = systemAt(p);
    if (!hit || hit.c.guid !== R.place?.guid) { say(A.t('model.err.cw.in.nopane'), true); return; }
    const c = hit.c;
    if (R.place.kind === 'pane') { if (hit.v !== null) applyPane(c, hit.u, hit.v); else planPane(c, hit.u); return; }
    if (hit.v !== null) { placeAtPane(c, hit.u, hit.v); return; }
    placeAtPane(c, hit.u, c.totals.vMin + (R.place.kind === 'door' ? 1 : Math.min(CUT, (c.totals.vMax - c.totals.vMin) / 2)));
  }
  function placeClick3d(x, y) {
    const v = A.host.viewer?.();
    if (!v || v.measuring || v.placing || v.walk || A.S.tool !== PLACE) return;
    const f = wpUi?.planeFromFace(x, y), c = R.list.find((q) => q.guid === R.place?.guid);
    if (!f || !c) { say(A.t('model.err.cw.in.nopane'), true); return; }
    const uv = P.toPlane(c.frame, f.frame.o);
    if (Math.abs(uv[2]) > Math.max(c.mullion.depth, c.panel.thickness, 100, ...c.paneTypes.map((p) => p.thickness))) { say(A.t('model.err.cw.in.nopane'), true); return; }
    if (R.place.kind === 'pane') applyPane(c, uv[0], uv[1]);
    else placeAtPane(c, uv[0], uv[1]);
  }
  function gridClick(p) {
    const hit = systemAt(p), G = R.grid;
    if (!hit) { say(t('err.nosystem'), true); return; }
    const c = hit.c, dir = G.dir, lines = dir === 'v' ? c.linesV : c.linesU, lo = dir === 'v' ? c.totals.vMin : c.totals.uMin;
    // where: an upright line from the click (or the typed place), a level line from the typed height (or the click on a sloping system)
    const typed = Number.isFinite(G.at) ? lo + G.at : null, clicked = dir === 'v' ? hit.v : hit.u;
    const where = typed ?? (clicked === null ? null : Math.round(clicked));
    const meta = { label: t('grid'), verb: A.t('model.verb.changed') };
    if (G.act === 'spacing') { if (!(G.every > 0)) { say(t('err.every'), true); return; } A.commit(gridChange(c.guid, { dir, spacing: G.every }), meta); return; }
    if (where === null) { say(t('err.typeat'), true); return; }
    if (G.act === 'add') { A.commit(gridChange(c.guid, { dir, add: where }), meta); return; }
    if (!lines.length) { say(t('err.nolines'), true); return; }
    if (G.act === 'remove') { A.commit(gridChange(c.guid, { dir, remove: nearestLine(lines, where) }), meta); return; }
    if (!R.grab || R.grab.guid !== c.guid || R.grab.dir !== dir) { R.grab = { guid: c.guid, dir, i: nearestLine(lines, where), at: lines[nearestLine(lines, where)].at }; hintNow(); say(t('grid.grabbed', { at: L(R.grab.at - lo) })); return; }
    const g = R.grab; R.grab = null; hintNow();
    A.commit(gridChange(c.guid, { dir, move: [g.i, where] }), meta);
  }
  function mullionClick(p) {
    const hit = systemAt(p), M = R.mull;
    if (!hit) { say(t('err.nosystem'), true); return; }
    const c = hit.c, pr = profile(M.profile), meta = { label: t('mullion'), verb: A.t('model.verb.changed') };
    const size = M.on ? { width: pr.width, depth: pr.depth } : {};
    if (M.dir === 'all' || M.dir === 'border') { A.commit(mullionChange(c.guid, { dir: M.dir, on: M.on, ...size }), meta); return; }
    const lines = M.dir === 'v' ? c.linesV : c.linesU, lo = M.dir === 'v' ? c.totals.vMin : c.totals.uMin;
    if (!lines.length) { say(t('err.nolines'), true); return; }
    const where = M.dir === 'v' ? (Number.isFinite(M.at) ? lo + M.at : hit.v) : hit.u;
    if (where === null || where === undefined) { say(t('err.typeat'), true); return; }
    A.commit(mullionChange(c.guid, { dir: M.dir, line: nearestLine(lines, where), on: M.on, ...size }), meta);
  }
  /** By Face: a click in the 3D view. */
  function faceClick(x, y) {
    const v = A.host.viewer?.();
    if (!v || v.measuring || v.placing || v.walk || A.S.tool !== 'byface') return;
    const f = wpUi?.planeFromFace(x, y);
    if (!f) { say(t('err.noface'), true); return; }
    const fo = P.faceOutline(f.frame, f.tris, 1);
    if (!fo || fo.area < 1) { say(t('err.noface'), true); return; }
    // measured from the face's own lower left corner
    const u0 = Math.min(...fo.outline.map((q) => q[0])), v0 = Math.min(...fo.outline.map((q) => q[1]));
    const F = { ...f.frame, o: P.fromPlane(f.frame, u0, v0) }, outline = fo.outline.map((q) => [Math.round((q[0] - u0) * 100) / 100, Math.round((q[1] - v0) * 100) / 100]);
    const zs = outline.map((q) => P.fromPlane(F, q[0], q[1])[2]), zMin = Math.min(...zs), levels = A.S.data?.levels || [];
    const elev = (l) => apply4(Sm(l.id), 0, 0, 0)[2];
    const lv = levels.filter((l) => elev(l) <= zMin + 0.5).sort((a, b) => elev(b) - elev(a))[0] || levels.slice().sort((a, b) => elev(a) - elev(b))[0];
    if (!lv) { say(A.t('model.err.nolevel'), true); return; }
    if (R.face.make === 'wall') {
      if (!P.isUpright(F)) { say(t('err.wallface'), true); return; }
      const tk = typeThickness(wallType(modelUi.wallDefault?.()) || wallType('ext-2x6')), Wd = Math.max(...outline.map((q) => q[0])), H = Math.max(...outline.map((q) => q[1]));
      const Si = inv4(Sm(lv.id)), pl = (u) => { const q = P.fromPlane(F, u, 0, -tk / 2), r = apply4(Si, q[0], q[1], q[2]); return [r[0], r[1]]; };
      A.commit(drawWalls({ storey: lv.guid, segs: [{ a: pl(0), b: pl(Wd) }], typeKey: modelUi.wallDefault?.() || 'ext-2x6', baseOffset: zMin - elev(lv), height: H }), { label: A.t('model.wall'), verb: A.t('model.verb.drew') });
      if (fo.holes) say(t('face.holes'));
      return;
    }
    const pr = profile(R.opts.profile);
    A.commit(placeCurtain({ storey: lv.guid, frame: F, outline, source: 'face', host: f.guid, spacingU: R.opts.su, spacingV: R.opts.sv, mullions: R.opts.mullions, border: R.opts.mullions, mullion: { width: pr.width, depth: pr.depth }, panel: { thickness: R.opts.thickness } }),
      { label: t('system'), verb: A.t('model.verb.placed') });
    say(t(fo.holes ? 'face.made.holes' : 'face.made', { area: fmtArea(fo.area, A.units()), kind: f.cls.replace(/^Ifc/, '') || t('face.element') }));
  }
  const wired = new WeakSet();
  function wire3d() {
    const v = A.host.viewer?.();
    if (!v?.canvas || wired.has(v.canvas)) return;
    wired.add(v.canvas);
    let down = null;
    v.canvas.addEventListener('pointerdown', (e) => { down = e.button === 0 ? [e.clientX, e.clientY] : null; });
    v.canvas.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) { down = null; return; } down = null; if (A.S.tool === 'byface') setTimeout(() => faceClick(e.clientX, e.clientY), 0); else if (A.S.tool === PLACE) setTimeout(() => placeClick3d(e.clientX, e.clientY), 0); });
  }

  // ---- the buttons and their option rows (before extend()) ----
  const menu = document.querySelector('[data-res-tools] .bc-mb-menu');
  if (menu && !menu.querySelector('[data-mtool="curtain"]')) for (const name of TOOLS) menu.append(el('button', { type: 'button', className: 'bc-tool', 'data-mtool': name, 'aria-pressed': 'false' }, el('i', { className: 'bi ' + ICON[name][1], 'aria-hidden': 'true', 'data-ccic': ICON[name][0] }), el('span', {}, '')));
  function syncRows() {   // document, not the app's root: a layout may move a tool's row out of it (the docked layout's Tool options bar)
    const root = document, O = R.opts, set = (sel, v) => { const i = root.querySelector(sel); if (i && document.activeElement !== i) { if (i.type === 'checkbox') i.checked = !!v; else i.value = v; } };
    for (const pre of ['cw', 'bf']) {
      // i18n-ignore: CSS, selector, class name or search keywords: no words a person reads (words-11)
      set(`[data-${pre}-su]`, O.su > 0 ? L(O.su) : ''); set(`[data-${pre}-sv]`, O.sv > 0 ? L(O.sv) : ''); set(`[data-${pre}-mull]`, O.mullions); set(`[data-${pre}-profile]`, O.profile);
    }
    set('[data-cw-top]', O.top); set('[data-cw-height]', L(O.height)); set('[data-cw-base]', L(O.base)); set('[data-cw-rise]', O.rise ? L(O.rise) : '');
    const hl = root.querySelector('[data-cw-height]')?.closest('label'); if (hl) hl.hidden = O.top === 'level' && !!A.levelAbove();
    set('[data-cg-dir]', R.grid.dir); set('[data-cg-act]', R.grid.act); set('[data-cg-at]', Number.isFinite(R.grid.at) ? L(R.grid.at) : ''); set('[data-cg-every]', L(R.grid.every));
    const ev = root.querySelector('[data-cg-every]')?.closest('label'); if (ev) ev.hidden = R.grid.act !== 'spacing';
    const ga = root.querySelector('[data-cg-at]')?.closest('label'); if (ga) ga.hidden = R.grid.act === 'spacing';
    set('[data-mu-dir]', R.mull.dir); set('[data-mu-on]', R.mull.on ? '1' : '0'); set('[data-mu-profile]', R.mull.profile); set('[data-mu-at]', Number.isFinite(R.mull.at) ? L(R.mull.at) : '');
    const ma = root.querySelector('[data-mu-at]')?.closest('label'); if (ma) ma.hidden = R.mull.dir !== 'v';
    set('[data-bf-make]', R.face.make);
  }
  function makeRows() {
    const bar = A.root.querySelector('[data-mopts="wall"]')?.parentElement;
    if (!bar || bar.querySelector('[data-mopts="curtain"]')) return;
    const row = (name, ...kids) => el('div', { className: 'bc-modelbar-row', 'data-mopts': name, hidden: true }, ...kids);
    const lab = (text, input) => el('label', { className: 'bc-mb-field' }, el('span', {}, text + ' '), input);
    /** A length field; an empty one means "none" where that is allowed. */
    const len = (attr, put, { empty = false, any = false } = {}) => {
      const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 7, [attr]: '' });
      i.addEventListener('change', () => {
        if (!i.value.trim() && empty) { put(null); syncRows(); return; }
        const mm = parseLen(i.value, A.units());
        if (Number.isFinite(mm) && (any || mm > 0)) put(mm); else say(lenWhy(A.t), true);
        syncRows();
      });
      return i;
    };
    const sel = (attr, options, put) => { const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '' }, ...options.map(([v, text]) => el('option', { value: v }, text))); s.addEventListener('change', () => { put(s.value); syncRows(); hintNow(); }); return s; };
    const chk = (attr, text, put) => { const i = el('input', { type: 'checkbox', [attr]: '' }); i.addEventListener('change', () => { put(i.checked); syncRows(); }); return el('label', { className: 'bc-mb-field' }, i, ' ' + text); };
    const profiles = MULLION_PROFILES.map((p) => [p.key, t('profile.name', { w: p.width, d: p.depth })]);
    const O = R.opts;
    const gridOpts = (pre) => [lab(t('row.su'), len(`data-${pre}-su`, (mm) => { O.su = mm || 0; }, { empty: true })), lab(t('row.sv'), len(`data-${pre}-sv`, (mm) => { O.sv = mm || 0; }, { empty: true })), // i18n-ignore: data- attribute name
      chk(`data-${pre}-mull`, t('row.mullions'), (on) => { O.mullions = on; }), lab(t('row.profile'), sel(`data-${pre}-profile`, profiles, (v) => { O.profile = v; }))]; // i18n-ignore: data- attribute name
    bar.append(
      row('curtain', lab(t('row.top'), sel('data-cw-top', [['level', A.t('model.ramp.top.level')], ['fixed', t('row.top.fixed')]], (v) => { O.top = v; })), lab(t('row.height'), len('data-cw-height', (mm) => { O.height = mm; })),
        lab(t('row.base'), len('data-cw-base', (mm) => { O.base = mm; }, { any: true })), lab(t('row.rise'), len('data-cw-rise', (mm) => { O.rise = mm || 0; }, { empty: true, any: true })), ...gridOpts('cw')),
      row('curtaingrid', lab(t('row.lines'), sel('data-cg-dir', [['u', t('dir.u')], ['v', t('dir.v')]], (v) => { R.grid.dir = v; R.grab = null; })),
        lab(t('row.act'), sel('data-cg-act', [['add', t('act.add')], ['move', t('act.move')], ['remove', t('act.remove')], ['spacing', t('act.spacing')]], (v) => { R.grid.act = v; R.grab = null; })),
        lab(t('row.at'), len('data-cg-at', (mm) => { R.grid.at = mm; }, { empty: true, any: true })), lab(t('row.every'), len('data-cg-every', (mm) => { R.grid.every = mm; }))),
      row('mullion', lab(t('row.on'), sel('data-mu-dir', [['u', t('mdir.u')], ['v', t('mdir.v')], ['border', t('mdir.border')], ['all', t('mdir.all')]], (v) => { R.mull.dir = v; })),
        lab(t('row.at'), len('data-mu-at', (mm) => { R.mull.at = mm; }, { empty: true, any: true })),
        lab(t('row.do'), sel('data-mu-on', [['1', t('do.place')], ['0', t('do.remove')]], (v) => { R.mull.on = v === '1'; })), lab(t('row.profile'), sel('data-mu-profile', profiles, (v) => { R.mull.profile = v; }))),
      row('byface', lab(t('row.make'), sel('data-bf-make', [['curtain', t('system')], ['wall', A.t('model.wall')]], (v) => { R.face.make = v; })), ...gridOpts('bf')));
  }

  // ---- the schedule ----
  function schedule() {
    const snap = A.S.data, U = A.units();
    if (!snap || !R.list.length) return null;
    const levelName = (id) => snap.levels.find((l) => l.id === id)?.name || '';
    const H = (s) => (unitMark(U) ? s + ' (' + unitMark(U) + ')' : s);
    const rows = [], nums = [], ids = [], lenOf = lenFor(snap.ownUnits, U, L);   // MU.3: each curtain wall in its own units
    // MW.1634: a column per pane type in use (by name, across systems), appended last; none when no pane has a type
    const kinds = new Map();
    for (const c of R.list) for (const ty of [...allTypes(c.paneTypes), { id: 'empty' }]) if (c.totals.byType[ty.id]) { const name = typeName(ty); if (!kinds.has(name)) kinds.set(name, new Map()); kinds.get(name).set(c.id, (kinds.get(name).get(c.id) || 0) + c.totals.byType[ty.id]); }
    const counts = (c) => [...kinds.values()].map((m) => m.get(c.id) || 0);
    R.list.forEach((c, i) => {
      const tt = c.totals, F = lenOf([c.id]);
      rows.push([String(i + 1), levelName(c.storey), t(c.source === 'face' ? 'sch.face' : 'sch.line'), F(tt.uMax - tt.uMin), F(tt.vMax - tt.vMin), String(tt.panels), fmtArea(tt.area, U), fmtArea(tt.glass, U), String(tt.mullions), F(tt.mullionLength), String(tt.doors), String(tt.windows), ...counts(c).map(String)]);
      nums.push([tt.uMax - tt.uMin, tt.vMax - tt.vMin, tt.panels, tt.area, tt.glass, tt.mullions, tt.mullionLength, tt.doors, tt.windows, ...counts(c)]);
      ids.push(c.id);
    });
    const sum = (k) => R.list.reduce((s, c) => s + c.totals[k], 0);
    return { title: t('sch.title'), head: [t('sch.no'), A.t('model.level'), t('sch.made'), H(t('sch.length')), H(t('sch.height')), t('sch.panes'), t('sch.gross'), t('sch.glass'), t('sch.pieces'), H(t('sch.mlen')), t('sch.doors'), t('sch.windows'), ...[...kinds.keys()].map((name) => PW('curtain.pane.col', { name }))], rows, nums, ids,
      total: [A.t('model.sch.count', { n: R.list.length }), '', '', '', '', String(sum('panels')), fmtArea(sum('area'), U), fmtArea(sum('glass'), U), String(sum('mullions')), lenOf(R.list.map((c) => c.id))(sum('mullionLength')), String(sum('doors')), String(sum('windows')), ...[...kinds.values()].map((m) => String([...m.values()].reduce((a, b) => a + b, 0)))], note: t('sch.note') };
  }

  A = modelUi.extend({
    tools: [...TOOLS, PLACE],
    hint: (name) => (name === PLACE ? 'curtain.infill.hint' : 'curtain.hint.' + ({ curtain: 'draw', curtaingrid: 'grid.add', mullion: 'mullion', byface: 'byface' })[name]),
    typed: () => false,
    classes: /^Ifc(CurtainWall|Plate|Member)$/,
    move(p, e) { if (mine()) R.hover = A.S.tool === 'curtain' ? at(p, e) : p; },
    click(p, e) {
      const k = A.S.tool;
      if (k === 'curtain') {
        const q = at(p, e);
        if (!R.start) { R.start = q; hintNow(); return; }
        const s = R.start; R.start = null; hintNow();
        if (Math.hypot(q[0] - s[0], q[1] - s[1]) < 1) return;
        const spec = specFor(s, q);
        if (!spec || !(heightNow() > 0)) { say(A.t('model.err.cw.outline'), true); return; }
        A.commit(placeCurtain(spec), { label: t('system'), verb: A.t('model.verb.drew') });
      } else if (k === PLACE) placeClick(p);
      else if (k === 'curtaingrid') gridClick(p);
      else if (k === 'mullion') mullionClick(p);
      else if (k === 'byface') { modelUi.ensure3d?.(); say(t('hint.byface')); }
    },
    escape() {
      if (A.S.tool === PLACE) { R.place = null; A.setTool('select'); return true; }
      if (mine() && (R.start || R.grab)) { R.start = null; R.grab = null; hintNow(); return true; } return false;
    },
    toolChanged(name) {
      R.start = null; R.hover = null; R.grab = null;
      wire3d();
      if (name === PLACE) { hintNow(); if (R.place) say(R.place.kind === 'pane' ? PW('curtain.pane.hint') : t('infill.hint')); return; }
      R.place = null;
      if (!TOOLS.includes(name)) return;
      const m = A.root.querySelector('[data-res-tools]'); if (m?.open) m.open = false;
      syncRows(); hintNow();
      if (name === 'byface') { modelUi.ensure3d?.(); say(t('hint.byface')); }
    },
    refresh() {
      read(); makeRows(); syncRows(); wire3d();
      const sel = A.root.querySelector('[data-msched-kind]'), has = sel?.querySelector('option[value="curtain"]');
      if (sel && R.list.length && !has) sel.append(el('option', { value: 'curtain', 'data-curtain': '' }, t('sch.title')));
    },
    ownKeys(set, k) { for (const c of R.list) { set.add(k + c.id); for (const p of c.parts) set.add(k + p); } },
    scene,
    overlay(o) {
      if (!mine() || !R.hover) return;
      const k = A.S.tool;
      if (k === 'curtain') {
        o.snap = { p: R.hover, kind: 'free' };
        if (!R.start) return;
        const spec = specFor(R.start, R.hover);
        if (spec?.bulge) { const cv = curveOf(spec.outline[1][0], spec.bulge), F0 = spec.frame; let prev = null; for (let i = 0; i <= 24; i++) { const q = cv.at(cv.len * i / 24), r = planOfMm(P.fromPlane(F0, q[0], 0, q[1])); if (prev) o.lines.push([prev[0], prev[1], r[0], r[1]]); prev = r; } }
        else o.lines.push([R.start[0], R.start[1], R.hover[0], R.hover[1]]);
        if (spec) { const Ly = layoutCurtain({ ...spec, linesU: undefined, linesV: undefined, ...gridOf(spec) }); for (const l of Ly.linesU) { const q = planOfMm(spec.bulge ? (() => { const cv = curveOf(spec.outline[1][0], spec.bulge), c = cv.at(l.at); return P.fromPlane(spec.frame, c[0], 0, c[1]); })() : P.fromPlane(spec.frame, l.at, 0)); o.points.push([q[0], q[1]]); } o.hud = { p: R.hover, text: L(Math.hypot(R.hover[0] - R.start[0], R.hover[1] - R.start[1])) + '\n' + t('hud.panes', { n: Ly.totals.panels }) }; }
        return;
      }
      if (k === 'curtaingrid' || k === 'mullion') {
        const hit = systemAt(R.hover); if (!hit) return;
        const f = footprint(hit.c);
        if (f.up) { for (const l of hit.c.linesU) { const q = f.pl(l.at, hit.c.totals.vMin); o.points.push(q); } if (hit.u !== null) o.snap = { p: f.pl(Math.max(hit.c.totals.uMin, Math.min(hit.c.totals.uMax, hit.u)), hit.c.totals.vMin), kind: 'free' }; }
        o.walls.push(f.poly);
      }
    },
    pick(key) {
      const k = A.kb();
      for (const q of R.list) for (const r of q.placed) if (r.id !== null && k + r.id === key) return { kind: 'cwinfill', guid: r.entry.guid, cw: q.guid, label: openingTypeName(openingType(r.entry.typeKey)) };
      const c = R.list.find((x) => k + x.id === key || x.parts.some((p) => k + p === key));
      return c ? { kind: 'curtain', guid: c.guid, label: t('system') } : null;
    },
    props(items, kit) {
      const F = kit.len || L;   // 0.13 MU.3: the system's own units
      if (items.length === 1 && items[0].kind === 'cwinfill') {
        const c = R.list.find((x) => x.guid === items[0].cw), r = c?.placed.find((x) => x.entry.guid === items[0].guid);
        if (!r || r.id === null) return null;
        kit.rows.push(el('dt', {}, t('infill.in')), el('dd', { 'data-mp-cwin': '' }, t('infill.system', { n: R.list.indexOf(c) + 1 })));
        kit.rows.push(el('dt', {}, t('prop.size')), el('dd', { 'data-mp-cwinsize': '' }, F(r.rect.u1 - r.rect.u0) + ' x ' + F(r.rect.v1 - r.rect.v0)));
        kit.rows.push(el('dt', {}, 'GlobalId'), el('dd', { 'data-mp-cwinguid': '' }, r.entry.guid));
        infillFields(kit, c, r.entry);
        return { title: t('infill.' + r.entry.kind + '.title') };
      }
      if (!items.length || !items.every((x) => x.kind === 'curtain')) return null;
      if (items.length > 1) {   // MW.1027: several systems picked: the three material lists change them together, one undo step
        const sel = items.map((x) => R.list.find((c) => c.guid === x.guid)).filter(Boolean);
        if (!sel.length) return null;
        materialFields(kit, sel, kit.one(t('system')));
        return { title: t('prop.many', { n: sel.length }) };
      }
      const c = R.list.find((x) => x.guid === items[0].guid); if (!c) return null;
      const one = kit.one(t('system')), tt = c.totals;
      const grid = (g) => A.commit(gridChange(c.guid, g), one), mull = (m) => A.commit(mullionChange(c.guid, m), one);
      const ro = (label, text, attr) => kit.rows.push(el('dt', {}, label), el('dd', { [attr]: '' }, text));
      ro(t('prop.size'), F(tt.uMax - tt.uMin) + ' x ' + F(tt.vMax - tt.vMin) + (c.source === 'face' ? ' (' + t('sch.face') + ')' : ''), 'data-mp-cwsize');
      if (c.source === 'line') {
        // MW.1408: the typed Height (with a profile it is the level Reset returns to), over the system's own stretch along the line
        const us = c.outline.map((q) => q[0]), vs = c.outline.map((q) => q[1]), u0 = Math.min(...us), u1 = Math.max(...us), h = c.topProfile ? Math.max(...vs) - Math.min(...vs) : tt.vMax - tt.vMin;
        const set = (ch) => tried(changeCurtain(c.guid, ch), { ...one, ...again(c) });
        if (!followNo(c)) {   // MW.1675: the top follows a level, or is a typed height
          const above = topLevelChoices(A.S.data?.levels || [], c.storey);
          const list = c.topLevel && !above.some((l) => l.guid === c.topLevel) ? [...above, ...(A.S.data?.levels || []).filter((l) => l.guid === c.topLevel)] : above;
          kit.field(PW('curtain.top.follow'), kit.select([['', PW('curtain.top.height')], ...list.map((l) => [l.guid, l.name])], c.topLevel, 'data-mp-cwtoplevel', (v) => set({ topLevel: v })));
        }
        if (c.topLevel) {
          ro(t('row.height'), F(h), 'data-mp-cwheight');
          kit.field(PW('curtain.top.offset'), kit.lenInput(c.topOffset, 'data-mp-cwtopoffset', (mm) => set({ topOffset: mm, hadTopOffset: true }), { any: true }));
        } else kit.field(t('row.height'), kit.lenInput(h, 'data-mp-cwheight', (mm) => A.commit(changeCurtain(c.guid, { outline: [[u0, 0], [u1, 0], [u1, mm], [u0, mm]] }), one)));
        kit.field(PW('curtain.base.offset'), kit.lenInput(Math.round(baseOffsetOf(W(), c) * 1000) / 1000, 'data-mp-cwbaseoffset', (mm) => set({ baseOffset: mm }), { any: true }));
        if (c.topProfile) kit.field('', el('span', { className: 'bc-muted', 'data-mp-cwheightnote': '' }, t('top.heightnote')));
      }
      topRow(kit, c, one);
      for (const dir of ['u', 'v']) {
        const lines = dir === 'u' ? c.linesU : c.linesV, lo = dir === 'u' ? tt.uMin : tt.vMin, sp = dir === 'u' ? c.spacingU : c.spacingV;
        kit.field(t('prop.every.' + dir), kit.lenInput(sp > 0 ? sp : NaN, 'data-mp-cwevery' + dir, (mm) => grid({ dir, spacing: mm }), { allowZero: true }));
        const box = el('div', { className: 'bc-cw-lines', ['data-mp-cwlines' + dir]: '' });
        lines.slice(0, 40).forEach((l, i) => {
          const chk = el('input', { type: 'checkbox', checked: !!l.m, title: t('prop.line.mullion'), 'aria-label': t('prop.line.mullion'), 'data-mp-cwlinem': dir + i });
          chk.addEventListener('change', () => mull({ dir, line: i, on: chk.checked }));
          const rm = el('button', { type: 'button', className: 'shell-x', title: t('prop.line.remove'), 'aria-label': t('prop.line.remove'), 'data-mp-cwlinex': dir + i }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }));
          rm.addEventListener('click', () => grid({ dir, remove: i }));
          box.append(el('div', { className: 'bc-cw-line' }, kit.lenInput(l.at - lo, 'data-mp-cwline', (mm) => grid({ dir, move: [i, lo + mm] }), { any: true }), ' ', chk, ' ', rm));
        });
        if (lines.length > 40) box.append(el('p', { className: 'bc-muted' }, t('prop.more', { n: lines.length - 40 })));
        const add = kit.lenInput(NaN, 'data-mp-cwadd' + dir, (mm) => grid({ dir, add: lo + mm }), { any: true });
        add.placeholder = t('prop.add.ph');
        box.append(el('div', { className: 'bc-cw-line' }, add));
        kit.field(t('prop.lines.' + dir, { n: lines.length }), box);
      }
      const bd = el('input', { type: 'checkbox', checked: !!c.border, 'data-mp-cwborder': '' });
      bd.addEventListener('change', () => mull({ dir: 'border', on: bd.checked }));
      kit.field(t('prop.border'), bd);
      if (c.source === 'line') {   // MW.1634: one post where two systems meet
        const cp = el('input', { type: 'checkbox', checked: !!c.cornerPost, 'data-mp-cwcorner': '' });
        cp.addEventListener('change', () => A.commit(changeCurtain(c.guid, { cornerPost: cp.checked, hadCorner: true }), one));
        kit.field(PW('curtain.corner'), el('div', {}, cp, el('div', { className: 'bc-muted' }, PW('curtain.corner.note'))));
        cornerFields(kit, c, one);
      }
      const key = MULLION_PROFILES.find((p) => p.width === c.mullion.width && p.depth === c.mullion.depth)?.key || '';
      kit.field(t('row.profile'), kit.select([...(key ? [] : [['', t('profile.name', { w: Math.round(c.mullion.width), d: Math.round(c.mullion.depth) })]]), ...MULLION_PROFILES.map((p) => [p.key, t('profile.name', { w: p.width, d: p.depth })])], key, 'data-mp-cwprofile', (v) => { const p = profile(v); if (v) mull({ width: p.width, depth: p.depth }); }));
      kit.field(t('prop.mwidth'), kit.lenInput(c.mullion.width, 'data-mp-cwmw', (mm) => mull({ width: mm })));
      kit.field(t('prop.mdepth'), kit.lenInput(c.mullion.depth, 'data-mp-cwmd', (mm) => mull({ depth: mm })));
      kit.field(t('prop.thickness'), kit.lenInput(c.panel.thickness, 'data-mp-cwthick', (mm) => A.commit(changeCurtain(c.guid, { panel: { thickness: mm } }), one)));
      if (c.source === 'line') {   // MW.494: Attach top / Detach top, the way a wall's Properties has it
        const roofs = (() => { try { return attachChoices(W(), null).filter((x) => x.kind === 'roof'); } catch (e) { return []; } })();
        kit.field(t('attachtop'), kit.select([['', t('attach.own')], ...roofs.map((x) => [x.guid, x.label])], c.attachTop, 'data-mp-cwattach', (v) => A.commit(attachCurtainTop([c.guid], v), kit.one(t(v ? 'attachtop' : 'detachtop')))));
        if (c.cut && c.attachTop) ro(t('attach.note'), t('attach.cut', { heads: c.cut.heads }), 'data-mp-cwcut');
      }
      materialFields(kit, [c], one);
      infillSection(kit, c);
      paneSection(kit, c, one);
      ro(t('sch.panes'), String(tt.panels), 'data-mp-cwpanes');
      ro(t('sch.glass'), fmtArea(tt.glass, A.units()) + ' / ' + fmtArea(tt.area, A.units()), 'data-mp-cwglass');
      ro(t('sch.mlen'), F(tt.mullionLength) + ' (' + tt.mullions + ')', 'data-mp-cwmlen');
      return { title: t('system') };
    },
    remove(items) {
      const sys = items.filter((x) => x.kind === 'curtain').map((x) => x.guid), inf = items.filter((x) => x.kind === 'cwinfill').map((x) => x.guid);
      return inf.length ? removeCurtainItems(sys, inf) : removeCurtains(sys);
    },
    schedules() { const s = schedule(); return s ? { curtain: s } : {}; },
    scheduleKeys(kind, i) { if (kind !== 'curtain') return []; const c = R.list[i], k = A.kb(); return c ? [k + c.id, ...c.parts.map((p) => k + p)] : []; },
    /** For Set Work Plane: the upright systems of this plan as lines a click can take a plane from. */
    curtainTraces() { return here().map((c) => ({ c, f: footprint(c) })).filter((x) => x.f.up && !x.f.curved).map((x) => ({ a: x.f.a, b: x.f.b, label: t('system'), ref: x.c.guid })); },
  });
  /** MW.1675: the corner at each end where this system meets another: what stands there and its sizes. */
  function cornerFields(kit, c, one) {
    let ends = null;
    try { ends = curtainCorners(W()).get(c.id); } catch (e) { console.error(e); }
    if (!ends) return;
    const depthOf = (id) => { const x = R.list.find((y) => y.id === id); return x ? Math.max(x.mullion.depth, x.panel.thickness, 1) : 0; };
    ends.forEach((at, i) => {
      if (!at) return;
      const set = at.set, change = (patch) => tried(curtainCorner(c.guid, i, patch), { ...kit.one(PW('curtain.corner.undo')), ...again(c) });
      const D1 = depthOf(at.owner), D2 = depthOf(at.other), post = R.list.find((x) => x.id === at.owner);
      kit.rows.push(el('dt', { 'data-mp-cwcorner-head': String(i) }, el('strong', {}, PW(i ? 'curtain.corner.end' : 'curtain.corner.start'))), el('dd', {}));
      kit.field(PW('curtain.corner.kind'), kit.select([['mullion', PW('curtain.corner.mullion')], ['none', PW('curtain.corner.none')]], set.kind, 'data-mp-cwckind' + i, (v) => change({ kind: v })));
      if (set.kind === 'none') {
        kit.field(PW('curtain.corner.joint'), kit.lenInput(set.joint, 'data-mp-cwcjoint' + i, (mm) => { if (mm > CORNER_JOINT_MAX) say(lenWhy(A.t), true); else change({ joint: mm }); }, { allowZero: true }));
        return;
      }
      kit.field(PW('curtain.corner.section'), kit.select(CORNER_SECTIONS.map((k) => [k, PW('curtain.corner.' + k)]), set.section, 'data-mp-cwcsection' + i, (v) => change({ section: v, width: 0, depth: 0 })));
      // the size it has when none is typed
      const sp = post?.corner?.p?.[0];
      let auto = Math.max(D1, D2);
      if (set.section === 'block') auto = D2;
      else if (set.section === 'angle' && sp?.q.length === 6) { const e = c.ends?.[i]; if (typeof e === 'number') auto = e; }
      kit.field(PW('curtain.corner.width'), kit.lenInput(Math.round(set.width || auto), 'data-mp-cwcwidth' + i, (mm) => change({ width: mm })));
      if (set.section === 'block') kit.field(PW('curtain.corner.depth'), kit.lenInput(Math.round(set.depth || D1), 'data-mp-cwcdepth' + i, (mm) => change({ depth: mm })));
      const names = readMaterials(W()).map((m) => m.name);
      if (set.material && !names.includes(set.material)) names.push(set.material);
      kit.field(PW('curtain.corner.material'), kit.select([['', PW('curtain.corner.mat.frame')], ...names.map((n) => [n, n])], set.material, 'data-mp-cwcmat' + i, (v) => change({ material: v })));
    });
  }
  mountCurtainGrips(modelUi, { list: () => R.list, footprint, tried });
  /** MW.1408: the Top profile row: Edit and Reset; disabled, with the reason, on a system that takes none. */
  function topRow(kit, c, one) {
    const no = topEligible(c);
    const edit = kit.button(t('top.edit'), 'data-mp-cwtopedit', () => topDialog(c, one));
    const reset = kit.button(t('top.reset'), 'data-mp-cwtopreset', () => A.commit(setCurtainTopProfile(c.guid, null), one));
    edit.disabled = !!no;
    reset.disabled = !!no || !c.topProfile;
    const state = no ? t('top.no.' + no) : c.topProfile ? t('top.set', { n: c.topProfile.length }) : '';
    kit.field(t('top'), el('div', { 'data-mp-cwtop': no || (c.topProfile ? 'set' : 'level') }, edit, ' ', reset, state ? el('div', { className: 'bc-muted' }, state) : null));
  }
  /** The points of the top in a table: distance along the system and height above its base. OK is one undo step. */
  function topDialog(c, one) {
    const us = c.outline.map((q) => q[0]), vs = c.outline.map((q) => q[1]), len = Math.max(...us) - Math.min(...us), h = Math.max(...vs) - Math.min(...vs);
    const body = el('tbody', {});
    const cell = (attr, mm, label) => { const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 9, value: L(mm), [attr]: '', 'aria-label': label }); i.dataset.shown = i.value; i.dataset.mm = String(mm); return el('td', {}, i); };
    const addRow = (s, z) => {
      const tr = el('tr', { 'data-cw-trow': '' }, cell('data-cw-ts', s, t('top.along')), cell('data-cw-tz', z, t('top.height')));
      tr.append(el('td', {}, el('button', { type: 'button', className: 'shell-x', title: t('top.rowremove'), 'aria-label': t('top.rowremove'), 'data-cw-tx': '', onClick: () => tr.remove() }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))));
      body.append(tr);
    };
    for (const [s, z] of c.topProfile ? sliceTop(c.topProfile, 0, len) : [[0, h], [len, h]]) addRow(s, z);
    const say = el('p', { role: 'status', 'data-cw-tsay': '' });
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-label': t('top'), 'data-cw-tdialog': '' }, el('h2', {}, t('top')), el('p', { 'data-cw-tlede': '' }, t('top.lede', { len: L(len) })),
      el('table', { className: 'bc-ws-ptable' }, el('thead', {}, el('tr', {}, el('th', {}, t('top.along')), el('th', {}, t('top.height')), el('th', {}))), body),
      el('p', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cw-tadd': '', onClick: () => addRow(len, h) }, t('top.rowadd'))), say);
    const ok = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-cw-tok': '' }, t('top.ok'));
    ok.addEventListener('click', () => {
      // a box left as shown keeps its exact value
      const exact = (i) => (i.dataset.shown === i.value ? Number(i.dataset.mm) : parseLen(i.value, A.units()));
      const line = [...body.querySelectorAll('[data-cw-trow]')].map((tr) => [exact(tr.querySelector('[data-cw-ts]')), exact(tr.querySelector('[data-cw-tz]'))]).sort((a, b) => a[0] - b[0]);
      const bad = topProblem(line, len);
      if (bad) { say.textContent = A.t(bad); return; }
      dlg.close(); A.commit(setCurtainTopProfile(c.guid, line), one);
    });
    dlg.append(el('p', {}, ok, ' ', el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cw-tcancel': '', onClick: () => dlg.close() }, A.t('dimension.close'))));
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg); dlg.showModal();
  }
  /** MW.1475: one entry's settings (hinge side, swing side, kind, frame width) and Remove. */
  function infillFields(kit, c, e) {
    const door = e.kind === 'door', one = kit.one(t(door ? 'infill.door' : 'infill.window'));
    const set = (ch) => A.commit(curtainInfill(c.guid, { set: e.guid, ...ch }), one);
    kit.field(t(door ? 'infill.doorkind' : 'infill.windowkind'), kit.select((door ? INFILL_DOORS : INFILL_WINDOWS).map((k) => [k, openingTypeName(openingType(k))]), e.typeKey, 'data-mp-cwinkind', (v) => set({ typeKey: v })));
    if (handKind(openingType(e.typeKey)) === 'hinges') kit.field(t('infill.hand'), kit.select([['a', t('infill.hand.a')], ['b', t('infill.hand.b')]], e.hand, 'data-mp-cwinhand', (v) => set({ hand: v })));
    kit.field(t(door ? 'infill.face' : 'infill.face.win'), kit.select([['left', t('infill.face.left')], ['right', t('infill.face.right')]], e.face, 'data-mp-cwinface', (v) => set({ face: v })));
    kit.field(t('infill.frame'), kit.lenInput(e.frame, 'data-mp-cwinframe', (mm) => set({ frame: Math.max(FRAME_MIN, Math.min(FRAME_MAX, mm)) })));
    kit.field('', kit.button(t('infill.remove'), 'data-mp-cwinremove', () => A.commit(curtainInfill(c.guid, { remove: e.guid }), one)));
  }
  /** MW.1475: Doors and windows in the Properties of a picked system: the two Set buttons and the list. */
  function infillSection(kit, c) {
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, el('strong', {}, t('infill.title'))), el('dd', { className: 'bc-mp-wide' }, ''));
    for (const [kind, list] of [['door', INFILL_DOORS], ['window', INFILL_WINDOWS]]) {
      kit.field(t('infill.' + kind + 'kind'), kit.select(list.map((k) => [k, openingTypeName(openingType(k))]), R.kinds[kind], 'data-mp-cwinpick' + kind, (v) => { R.kinds[kind] = v; }));
      kit.field('', kit.button(t('infill.' + kind), 'data-mp-cwin' + kind, () => {
        const bad = standing(c);
        if (bad) { say(A.t('model.err.cw.in.' + bad), true); return; }   // an arc or a sloping system: say why at once
        A.setTool(PLACE); R.place = { guid: c.guid, kind, typeKey: R.kinds[kind] };
        hintNow(); say(t('infill.hint'));
      }));
    }
    if (!c.placed.length) kit.field('', el('span', { className: 'bc-muted', 'data-mp-cwinnone': '' }, t('infill.none')));
    c.placed.forEach((r, i) => {
      const e = r.entry, name = openingTypeName(openingType(e.typeKey));
      const text = r.why ? t('infill.notplaced', { kind: name, why: A.t('model.err.cw.in.' + r.why) }) : t('infill.entry', { kind: name, w: L(r.rect.u1 - r.rect.u0), h: L(r.rect.v1 - r.rect.v0) });
      kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide', 'data-mp-cwinentry': String(i), 'data-why': r.why }, el('strong', {}, text)));
      infillFields(kit, c, e);
    });
  }
  /** MW.1634: the pane types of a picked system: the one to apply, then the system's own types to edit, and a box for a new one. */
  function paneSection(kit, c, one) {
    let lib = [];
    try { lib = readMaterials(W()).map((m) => m.name); } catch (e) { lib = []; }
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, el('strong', {}, PW('curtain.pane.title'))), el('dd', { className: 'bc-mp-wide' }, ''));
    const types = [...allTypes(c.paneTypes), { id: 'empty' }];
    if (!types.some((x) => x.id === R.paneType)) R.paneType = 'solid';
    kit.field(PW('curtain.pane.pick'), kit.select(types.map((x) => [x.id, typeName(x)]), R.paneType, 'data-mp-cwpanepick', (v) => { R.paneType = v; if (A.S.tool === PLACE && R.place?.kind === 'pane') R.place.type = v; }));
    kit.field('', kit.button(PW('curtain.pane.apply'), 'data-mp-cwpaneapply', () => {
      A.setTool(PLACE); R.place = { guid: c.guid, kind: 'pane', type: R.paneType };
      hintNow(); say(PW('curtain.pane.hint'));
    }));
    const text = (value, attr, label, put) => { const i = el('input', { type: 'text', className: 'bc-input', size: 14, value, maxLength: 60, 'aria-label': label, [attr]: '' }); i.addEventListener('change', () => put(i.value.trim())); return i; };
    const change = (ch) => A.commit(curtainPaneType(c.guid, ch), one);
    for (const ty of c.paneTypes) {
      const set = (x) => change({ set: ty.id, ...x });
      kit.field(PW('curtain.pane.name'), text(ty.name, 'data-mp-cwtname', PW('curtain.pane.name'), (v) => { if (!v) { say(PW('curtain.pane.noname'), true); return; } set({ name: v }); }));
      kit.field(PW('curtain.pane.kind'), kit.select([['solid', PW('curtain.pane.solid')], ['glass', PW('curtain.pane.glass')]], glazed(ty) ? 'glass' : 'solid', 'data-mp-cwtkind', (v) => set({ kind: v })));
      kit.field(PW('curtain.pane.thickness'), kit.lenInput(ty.thickness > 0 ? ty.thickness : c.panel.thickness, 'data-mp-cwtthick', (mm) => set({ thickness: mm })));
      const dflt = PW(glazed(ty) ? 'curtain.pane.mat.glass' : 'curtain.pane.mat.aluminium');
      const opts = [['', dflt], ...lib.map((n) => [n, n]), ...(ty.material && !lib.includes(ty.material) ? [[ty.material, t('mat.missing', { name: ty.material })]] : [])];
      kit.field(PW('curtain.pane.material'), kit.select(opts, ty.material, 'data-mp-cwtmat', (v) => set({ material: v })));
      const used = c.totals.byType[ty.id] || 0;
      const rm = kit.button(PW('curtain.pane.remove'), 'data-mp-cwtremove', () => change({ remove: ty.id }));
      rm.disabled = used > 0;
      kit.field('', el('div', {}, rm, used ? el('div', { className: 'bc-muted' }, PW('curtain.pane.used', { n: used })) : null));
    }
    const add = text('', 'data-mp-cwtadd', PW('curtain.pane.add'), (v) => { if (v) change({ add: { name: v, kind: 'solid' } }); });
    add.placeholder = PW('curtain.pane.add.ph');
    kit.field(PW('curtain.pane.add'), add);
  }
  /** MW.1027: Mullion material, Frame material, Pane material: lists of the project's materials; a name the project lacks stays, marked. Text nodes only. */
  function materialFields(kit, sel, one) {
    let lib = [];
    try { lib = readMaterials(W()).map((m) => m.name); } catch (e) { lib = []; }
    const defs = { mullion: t('mat.default.mullion'), frame: t('mat.default.frame'), panel: t('mat.default.panel') }, labels = { mullion: t('prop.mat.mullion'), frame: t('prop.mat.frame'), panel: t('prop.mat.panel') };
    for (const k of ['mullion', 'frame', 'panel']) {
      const vals = new Set(sel.map((c) => c.materials[k])), cur = vals.size === 1 ? [...vals][0] : '__mixed';
      const extra = [...vals].filter((v) => v && !lib.includes(v)).map((v) => [v, t('mat.missing', { name: v })]);
      const opts = [['', defs[k]], ...lib.map((n) => [n, n]), ...extra, ...(cur === '__mixed' ? [['__mixed', t('mat.mixed')]] : [])];
      kit.field(labels[k], kit.select(opts, cur, 'data-mp-cwmat-' + k, (v) => { if (v !== '__mixed') A.commit(curtainMaterials(sel.map((c) => c.guid), { [k]: v }), one); }));
    }
  }
  /** The grid a spec would get (its spacings as lines), for the preview. */
  function gridOf(spec) {
    const us = spec.outline.map((q) => q[0]), vs = spec.outline.map((q) => q[1]), out = { linesU: [], linesV: [] };
    if (spec.spacingU > 1) for (let u = Math.min(...us) + spec.spacingU; u < Math.max(...us) - 1; u += spec.spacingU) out.linesU.push({ at: u, m: spec.mullions });
    if (spec.spacingV > 1) for (let v = Math.min(...vs) + spec.spacingV; v < Math.max(...vs) - 1; v += spec.spacingV) out.linesV.push({ at: v, m: spec.mullions });
    return out;
  }
  for (const name of TOOLS) { const b = A.root.querySelector(`[data-mtool="${name}"]`); if (b) { b.title = t('tool.' + name + '.title'); b.querySelector('span').textContent = t('tool.' + name); } }
  const icons = () => { const set = globalThis.ccIconSet; if (!set?.node) return; for (const name of TOOLS) { const i = A.root.querySelector(`[data-mtool="${name}"] [data-ccic]`); const n = i && set.node(i.dataset.ccic); if (n) { n.dataset.ccic = i.dataset.ccic; i.replaceWith(n); } } };
  icons(); globalThis.addEventListener?.('cc-icon-set', icons);
  if (typeof window !== 'undefined') window.bimcraftCurtain = { state: R, api: { read, systemAt, footprint, faceClick, schedule, list: () => R.list } };
  return { state: R };
}
