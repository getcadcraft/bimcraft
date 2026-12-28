/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rsu-stairs.js: res-ui.js's 14 bindings for this topic, moved out of mountRes() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountRsuStairs(ctx) is called once by mountRes(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountRes() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { rules } from './rules-hook.js';
import { steelPreview } from './steelstair-bim.js';
import { canFootOnGround, stairLayout, changeStair, STAIR_KINDS, stairErrorKey, BUILT_AS, BUILT_DEFAULT, STRINGER_DEPTH, U_TURNS } from './res-stair.js';
import { libraryTypes, typeFromItem as fenceTypeFromItem } from './fence/index.js';
import { placeFenceParts, pathPieces, radiusThrough } from './fence-bim.js';
import { bulgeThrough } from './model-arcs.js';
import { placeRailing, changeRailing, railingParts, readRailingTypes, specOfRailing, RAIL_DEFAULTS } from './res-railing.js';
import { cleanSpec, typedRailingParts, planSymbol, railingTypeFromItem, INFILLS, FRAMES, FILLS } from './rail-types.js';   // 0.15 MW.683: railing types
import { publicTypes, myTypes, localTypes, keepType, libraryToken } from './rail-type-list.js';
import { placeHalfWall } from './half-walls.js';   // 0.12.1 DOME.21
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { memberProfiles } from './struct-types.js';   // MW.624: a drawn profile as the rail's section
import { stairDetailFor, stairPlanGraphics } from './stair-plan-graphics.js';   // MW.81: a stair drawn to suit the view
import { stairLook } from './through-show.js';   // MW.711: Show on levels

export function mountRsuStairs(ctx) {
  const { R, t, stairKindName, L, levelGuid, snap } = ctx;

  function stairSpecAt(p, e) {
    const st = R.stair;
    if (!st.start) return null;
    const q = snap(p, e, [st.mid ? st.mid : st.start]).p;
    if (st.kind === 'curved') {   // 0.14 MW.523: start, a point on the walk line, end
      if (!st.mid || Math.hypot(q[0] - st.mid[0], q[1] - st.mid[1]) < 50) return null;
      const lv2 = ctx.A.level(), ab2 = ctx.A.levelAbove(), up2 = st.top === 'rise';
      return { kind: 'curved', turn: st.turn, width: st.width, railings: st.railings, start: st.start, through: st.mid, end: q, angle: 0, height: up2 ? st.rise : ab2 ? ab2.elevation - lv2.elevation : lv2.height, top: up2 ? 'rise' : 'level', rise: up2 ? st.rise : 0, ...packStair('curved') };
    }
    const dx = q[0] - st.start[0], dy = q[1] - st.start[1];
    if (Math.hypot(dx, dy) < 50) return null;
    const lv = ctx.A.level(), above = ctx.A.levelAbove();
    const up = st.top === 'rise' && st.kind !== 'steel';   // 0.12.1 DOME.13: up a typed rise: no level involved
    const height = up ? st.rise : above ? above.elevation - lv.elevation : lv.height;
    return { kind: st.kind, turn: st.turn, width: st.width, railings: st.railings, start: st.start, angle: Math.atan2(dy, dx) * 180 / Math.PI, height, top: up ? 'rise' : 'level', rise: up ? st.rise : 0, ...packStair(st.kind) };
  }
  /** 0.8 REG.1: a new stair starts from the riser and tread the regulations add-on gives (a spiral keeps its own labelled defaults; none without an add-on). */
  function packStair(kind) {
    return kind === 'spiral' ? {} : (rules()?.stairStart?.(kind) || {});
  }
  function stairSymbols(L, onTop, k, key) {
    const dashed = [], thin = [], lines = [];
    for (const pc of L.pieces) for (const tr2 of (pc.kind === 'landing' ? [{ poly: pc.poly, z: pc.z }] : pc.treads || [])) (onTop || tr2.z <= ctx.CUT ? thin : dashed).push(...ctx.pp(tr2.poly));   // a spiral's post has no treads
    for (const o of L.outline) lines.push(...ctx.pp(o));
    // the walk line with an arrow at its end (up on the bottom level, down from the top)
    const W = onTop ? L.walk.slice().reverse() : L.walk;
    for (let i = 0; i + 1 < W.length; i++) thin.push([W[i][0], W[i][1], W[i + 1][0], W[i + 1][1]]);
    const b = W[W.length - 1], a = W[W.length - 2] || W[0], dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / dl, uy = (b[1] - a[1]) / dl, hs = 200;
    thin.push([b[0], b[1], b[0] - ux * hs - uy * hs / 2, b[1] - uy * hs + ux * hs / 2], [b[0], b[1], b[0] - ux * hs + uy * hs / 2, b[1] - uy * hs - ux * hs / 2]);
    return { key, lines, thin, dashed, poly: L.outline[0] };
  }
  /**
   * MW.81: the stair as the view's stairs setting asks (outline, simple, full; scene.stairs and scene.scale). By scale at the drawing scale
   * (and a view with no setting) is stairSymbols above, exactly as before. Heavy lines = the footprint and the cut, thin = below, dashed = above the cut.
   */
  function stairSymbolsFor(scene, st, onTop, k) {
    const mode = stairDetailFor({ stairs: scene.stairs, scale: scene.scale });
    if (mode === 'scale-now') return stairSymbols(st.layout, onTop, k, k + st.id);
    const layout = onTop ? { ...st.layout, walk: st.layout.walk.slice().reverse() } : st.layout;
    const g = stairPlanGraphics({ layout }, { detail: mode, cutZ: onTop ? Infinity : scene.cutZ, upText: t('model.stair.up'), show: scene.stairs });
    const take = (kind) => g.rows.filter((r) => r.kind === kind).flatMap((r) => { const o = []; for (let i = 0; i + 3 < r.segs.length; i += 4) o.push([r.segs[i], r.segs[i + 1], r.segs[i + 2], r.segs[i + 3]]); return o; });
    scene.labels = [...(scene.labels || []), ...g.labels.map((l) => ({ p: l.p, text: l.text, rot: l.rot, along: l.along }))];   // plan PDF, sheets and DXF; the screen draws the symbol's texts
    return { key: k + st.id, lines: take('cut'), thin: take('below'), dashed: take('above'), poly: layout.outline[0], stairDetail: mode, ...(g.labels.length ? { texts: g.labels.map((l) => ({ p: l.p, text: l.text, h: l.h, rot: l.rot, along: l.along })) } : {}) };
  }
  function stairScene(scene) {
    const k = ctx.A.kb(), levels = ctx.A.S.data?.levels || [];
    for (const st of R.stairs) {
      if (!st.layout) continue;
      const i = levels.findIndex((l) => l.id === st.storey), top = st.top === 'rise' ? null : st.topLevel ? levels.find((l) => l.guid === st.topLevel) : levels[i + 1];   // 0.12.1 DOME.13: up a rise arrives on no level
      if (st.storey === ctx.A.S.level) { scene.symbols.push(stairSymbolsFor(scene, st, false, k)); continue; }
      // MW.711: other levels. Nothing set = as before (the level it arrives at); else the stair's Show on levels / Drawn there as
      const here = ctx.A.S.level, look = stairLook(st, here, levels, st.layout.spec.height, top?.id ?? null), onTop = !!top && top.id === here;
      if (!look) continue;
      if (look === 'standard') { scene.symbols.push(stairSymbolsFor(scene, st, true, k)); continue; }
      const vr = ctx.A.viewRange();
      if (vr.hiddenClasses?.has('IfcStair') || vr.hiddenGuids?.has(st.guid)) continue;
      if (look === 'cut') { scene.symbols.push({ ...stairSymbolsFor(scene, st, onTop, k), homeLevel: st.storey }); continue; }
      if (look === 'lighter') { scene.symbols.push({ ...stairSymbolsFor(scene, st, onTop, k), pale: true, noPick: true }); continue; }
      scene.symbols.push({ key: k + st.id, lines: st.layout.outline.flatMap((o) => ctx.pp(o)), thin: [], dashed: [], poly: st.layout.outline[0], noPick: true });
    }
    for (const r of R.rails) {
      if (r.storey !== ctx.A.S.level || r.points.length < 2) continue;
      let lines = [];
      if (r.spec) lines = planSymbol(r.points, { ...r.spec, height: r.height });   // MW.683: posts, panels, balusters, brackets
      else for (let i = 0; i + 1 < r.points.length; i++) lines.push([r.points[i][0], r.points[i][1], r.points[i + 1][0], r.points[i + 1][1]]);
      scene.symbols.push({ key: k + r.id, lines, poly: bandOf(r.points, 60) });
    }
  }
  /** A thin polygon round a path (for picking a railing on the plan). */
  function bandOf(P, h) {
    const left = [], right = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
      left.push([P[i][0] + n[0] * h, P[i][1] + n[1] * h]); right.push([P[i][0] - n[0] * h, P[i][1] - n[1] * h]);
    }
    return [...left, ...right.reverse()];
  }
  function stairOverlay(o) {
    if (ctx.A.S.tool === 'stair') {
      const st = R.stair;
      if (st.at) o.snap = st.at;
      if (!st.start) { if (st.at) o.hud = { p: st.at.p, text: t('res.st.hud.start') }; return; }
      o.points.push(st.start);
      if (st.kind === 'curved' && st.mid) o.points.push(st.mid);
      if (st.kind === 'curved' && !st.mid) { if (st.at) { o.lines.push([st.start[0], st.start[1], st.at.p[0], st.at.p[1]]); o.hud = { p: st.at.p, text: t('res.st.hud.through') }; } return; }
      const spec = st.spec;
      if (!spec) return;
      if (spec.kind === 'steel') {   // 0.11 SU.1814c: the generator's outline and its risers
        const pv = steelPreview(spec);
        if (pv.error) { o.hud = { p: st.at?.p || st.start, text: t(pv.error) }; return; }
        const q = pv.outline;
        for (let i = 0; i < 4; i++) o.lines.push([q[i][0], q[i][1], q[(i + 1) % 4][0], q[(i + 1) % 4][1]]);
        o.hud = { p: st.at?.p || st.start, text: t('steel.hud', { n: pv.n, r: L(pv.riser), d: L(pv.going), f: pv.flights }) };
        return;
      }
      if (spec.top === 'rise' && !(spec.rise >= 100)) { o.hud = { p: st.at?.p || st.start, text: t(spec.rise > 0 ? 'res.err.stairrise.small' : 'res.err.stairrise') }; return; }
      const L2 = stairLayout(spec);
      if (L2.error) { o.hud = { p: st.at?.p || st.start, text: t(stairErrorKey(L2.error, spec.top)) }; return; }
      const sym = stairSymbols(L2, false, 0, null);
      o.symbols.push({ lines: sym.lines, thin: [...sym.thin, ...sym.dashed] });
      for (const side of L2.sides) for (let i = 0; i + 1 < side.length; i++) o.dashed.push([side[i][0], side[i][1], side[i + 1][0], side[i + 1][1]]);
      o.hud = { p: st.at?.p || st.start, text: t('res.st.hud', { n: L2.n, r: L(L2.riser), m: L2.treads, d: L(L2.tread) }) };
    }
    if (ctx.A.S.tool === 'railing') {
      const rl = R.rail;
      if (rl.at) o.snap = rl.at;
      const pts = rl.pts || [];
      for (const q of pts) o.points.push(q);
      const all = rl.end ? [...pts, rl.end] : rl.at ? [...pts, rl.at.p] : pts;   // MW.377: rl.end = the end of an arc of a typed radius, waiting for its side
      const fa = rl.kind === 'fence' && rl.path !== 'line' && all.length > 1;   // MW.377: arcs and a smooth curve are drawn as the library lays them
      if (fa) {
        const bl = [...(rl.bulges || [])].slice(0, pts.length - 1);
        if (rl.path === 'arc' && rl.at && pts.length) {
          const a = pts[pts.length - 1], r = rl.radius || rl.fixed, mid = r ? radiusThrough(a, all[all.length - 1], r, rl.end ? rl.side || rl.at.p : rl.at.p) : rl.through;
          bl[pts.length - 1] = mid ? bulgeThrough(a, mid, all[all.length - 1]) : 0;
        }
        for (const pc of pathPieces(all, rl.path === 'curve' ? null : Array.from({ length: all.length - 1 }, (_, i) => bl[i] || 0), rl.path === 'curve') || []) for (let i = 0; i + 1 < pc.poly.length; i++) o.lines.push([pc.poly[i][0], pc.poly[i][1], pc.poly[i + 1][0], pc.poly[i + 1][1]]);
        if (rl.through) o.points.push(rl.through);
      } else for (let i = 0; i + 1 < all.length; i++) o.lines.push([all[i][0], all[i][1], all[i + 1][0], all[i + 1][1]]);
      if ((rl.kind === 'guard' || rl.kind === 'handrail') && rl.type && all.length > 1) for (const q of planSymbol(all, { ...rl.type, height: rl.height })) o.dashed.push(q);   // MW.683
      if (rl.kind === 'halfwall' && all.length > 1) { const band = bandOf(all, rl.thickness / 2); for (let i = 0; i < band.length; i++) { const a = band[i], b = band[(i + 1) % band.length]; o.dashed.push([a[0], a[1], b[0], b[1]]); } }
      if (rl.at) o.hud = { p: rl.at.p, text: pts.length ? L(all.slice(1).reduce((s2, q, i) => s2 + Math.hypot(q[0] - all[i][0], q[1] - all[i][1]), 0)) : t('res.rl.hud.start') };
    }
  }
  /** The Library's fence types into the Fence kind's picker (none in the Library, or offline: only "No Library type" and "From a file"). */
  async function fillFenceTypes() {
    R.rail.types = [];
    const ft = ctx.A.root.querySelector('[data-res-fltype]');
    const rows = await libraryTypes();
    R.rail.types = rows;
    if (!ft) return;
    const opt = (value, text) => Object.assign(document.createElement('option'), { value, textContent: text });
    ft.replaceChildren(opt('', t('fence.type.none')), ...rows.map((r) => opt('u:' + r.uuid, r.name)), opt('#file', t('fence.type.file')));
    if (!rows.length) ft.title = t('fence.type.empty');
  }
  /** A fence type chosen: its style shows in the style picker; its height is the type's (the height field is not used while a type is chosen). */
  function useFenceType(it, fromFile = false) {
    R.rail.item = it;
    const ft = ctx.A.root.querySelector('[data-res-fltype]');
    if (ft && fromFile) { const v = 'x:' + (it.uuid || ''); if (![...ft.options].some((o) => o.value === v)) ft.insertBefore(Object.assign(document.createElement('option'), { value: v, textContent: it.name || t('fence.type.file') }), ft.lastElementChild); ft.value = v; }
    const st = fenceTypeFromItem(it, 'm')?.style, fs = ctx.A.root.querySelector('[data-res-flstyle]');   // a Barriers fence type or an older fence-type file
    if (['panel', 'rails', 'pickets'].includes(st)) { R.rail.style = st; if (fs) fs.value = st; }
    ctx.A.host.status(t('fence.type.used', { name: it.name || '' }));
  }
  // ---- 0.15 MW.683: railing types (guard and handrail) ----
  let listed = null;   // the Library, My objects and this browser, as last asked
  const writerNow = () => { try { const ed = ctx.A.ed(); return ed && ed.mid != null ? new ModelWriter(ed.W, ed.api, ed.mid) : null; } catch (e) { return null; } };
  const fileTypes = () => { const w = writerNow(); return w ? readRailingTypes(w).map((x) => ({ key: 'f:' + x.guid, name: x.spec.name, spec: x.spec, id: x.id })) : []; };
  async function listTypes(again = false) {
    if (listed && !again) return listed;
    const [library, mine] = await Promise.all([publicTypes(), myTypes()]);
    listed = { library, mine, local: localTypes() };
    R.rail.typeRows = listed;
    return listed;
  }
  const typeGroups = () => [['res.rt.group.file', fileTypes()], ['res.rt.group.mine', listed?.mine || []], ['res.rt.group.browser', listed?.local || []], ['res.rt.group.library', listed?.library || []]];
  const opt = (value, text) => Object.assign(document.createElement('option'), { value, textContent: text });
  /** The options of a type picker; `current` = the chosen key. extra = [value, label] rows at the end. */
  function fillTypeSelect(sel, current, extra = []) {
    const nodes = [opt('', t('res.rt.none'))];
    for (const [key, rows] of typeGroups()) {
      if (!rows.length) continue;
      const g = Object.assign(document.createElement('optgroup'), { label: t(key) });
      g.append(...rows.map((r) => opt(r.key, r.name)));
      nodes.push(g);
    }
    if (current && !nodes.some((n) => n.value === current || [...(n.children || [])].some((c) => c.value === current))) nodes.push(opt(current, R.rail.type?.name || t('res.rt.unnamed')));
    sel.replaceChildren(...nodes, ...extra.map(([v, l]) => opt(v, l)));
    sel.value = current || '';
  }
  const rowByKey = (key) => typeGroups().flatMap(([, rows]) => rows).find((r) => r.key === key) || null;
  /** The type picker of the Railing tool's options row (asks the Library and My objects again each time the tool is taken). */
  async function fillRailTypes() {
    const sel = () => ctx.A.root.querySelector('[data-res-rltype]');
    const paint = () => { const s2 = sel(); if (s2) fillTypeSelect(s2, R.rail.typeKey || '', [['#file', t('res.rt.file')]]); };
    paint();
    await listTypes(true);
    paint();
  }
  /** A type chosen for the next railing: the kind and the height follow it (the height can still be typed). null = square posts and balusters. */
  function useRailType(spec, key = '') {
    R.rail.type = spec || null;
    R.rail.typeKey = spec ? key : '';
    const root = ctx.A.root, ks = root.querySelector('[data-res-rlkind]'), rh = root.querySelector('[data-res-rlheight]'), s2 = root.querySelector('[data-res-rltype]');
    if (spec) {
      R.rail.kind = spec.kind; R.rail.height = spec.height;
      if (ks) ks.value = spec.kind;
      if (rh) rh.value = L(spec.height);
      ctx.A.host.status(t('res.rt.used', { name: spec.name || t('res.rt.unnamed') }));
    }
    if (s2) fillTypeSelect(s2, R.rail.typeKey, [['#file', t('res.rt.file')]]);
    if (spec) R.rail.heightFromPack = false; else applyRailPack();   // MW.1084: a type's height is its own; no type = the guard starts from the packs again
    ctx.A.drawOverlay();
  }
  /** A Library item file read in the Railing row: its spec, or null. */
  function railTypeFromFile(text) {
    try { return railingTypeFromItem(JSON.parse(String(text).replace(/^\uFEFF/, ''))); } catch (e) { return null; }
  }
  const pickRailType = (key) => useRailType(rowByKey(key)?.spec || null, key);
  async function saveAsType(r, name) {
    const spec = specOfRailing(r, name);
    ctx.A.commit(changeRailing(r.guid, { saveAs: name }), { label: t('res.rt.save'), verb: t('model.verb.placed') });
    const got = await keepType(spec, name);
    await listTypes(true);
    const s2 = ctx.A.root.querySelector('[data-res-rltype]');
    if (s2) fillTypeSelect(s2, R.rail.typeKey || '', [['#file', t('res.rt.file')]]);
    ctx.A.host.status(got.where === 'mine' ? t('res.rt.saved.mine', { name }) : got.where === 'browser' ? t('res.rt.saved.browser.' + (got.why || 'refused'), { name, why: got.message }) : t('res.rt.saved.file', { name }), got.why === 'refused');
  }
  function finishRailing() {
    const pts = R.rail.pts;
    R.rail.pts = null;
    if (!pts || pts.length < 2) { ctx.A.host.status(t('res.err.rail'), true); return; }
    if (R.rail.kind === 'halfwall') {   // 0.12.1 DOME.21: real walls of a typed height and thickness along the path
      ctx.A.commit(placeHalfWall({ level: levelGuid(), points: pts, height: R.rail.height, thickness: R.rail.thickness, cap: R.rail.cap, bounds: R.rail.bounds }), { label: t('model.hw'), verb: t('model.verb.placed') });
      return;
    }
    const fb = R.rail.kind === 'fence' ? Array.from({ length: pts.length - 1 }, (_, i) => (R.rail.bulges || [])[i] || 0) : null, sm = R.rail.kind === 'fence' && R.rail.path === 'curve' && pts.length >= 3;   // MW.377
    R.rail.bulges = null; R.rail.through = null; R.rail.radius = null; R.rail.end = null;
    ctx.A.commit(R.rail.kind === 'fence' ? placeFenceParts({ level: levelGuid(), points: pts, height: R.rail.item ? undefined : R.rail.height, style: R.rail.style, terrain: R.rail.terrain, bulges: fb, smooth: sm, item: R.rail.item }) : placeRailing({ level: levelGuid(), points: pts, height: R.rail.height, kind: R.rail.kind, ...(R.rail.type ? { type: R.rail.type } : R.rail.gap > 0 ? { gap: R.rail.gap } : {}) }), { label: t(R.rail.kind === 'fence' ? 'res.rl.fence' : R.rail.kind === 'handrail' ? 'res.rail.handrail' : 'res.rail.guard'), verb: t('model.verb.placed') });
  }
  const fmtRule = (v, unit) => (unit === 'pct' ? (Math.round(v * 10) / 10) + ' %' : L(v));
  /** What the regulations add-on says about this stair's checks, in its words; null without one (the labelled-defaults line is used). */
  function regsStairLine(st, Lt) {
    return rules()?.stairLine?.(st, Lt, fmtRule) || null;
  }
  /** The stair options row says where the limits come from (the add-on's words; empty without one). */
  /** MW.1084: a NEW guard starts from the ticked packs' height and largest opening (railStart); a handrail, a typed railing and a value typed this session are left alone, a railing already placed is never touched. */
  function applyRailPack() {
    const rl = R.rail, st = rules()?.railStart?.() || {}, guard = rl.kind === 'guard' && !rl.type;
    if (guard && !rl.typedHeight) {
      if (st.height > 0) { rl.height = st.height; rl.heightFromPack = true; }
      else if (rl.heightFromPack) { rl.height = RAIL_DEFAULTS.height; rl.heightFromPack = false; }
      const rh = ctx.A?.root.querySelector('[data-res-rlheight]'); if (rh && document.activeElement !== rh) rh.value = L(rl.height);
    }
    rl.gap = guard && st.gap > 0 ? Math.min(RAIL_DEFAULTS.gap, st.gap) : null;
    const from = ctx.A?.root.querySelector('[data-res-rail-from]');
    if (from) { const txt = guard && (st.height > 0 || st.gap > 0) ? rules()?.startTag?.('rail') || '' : ''; from.textContent = txt; from.hidden = !txt; }
  }
  function regsTag() {
    applyRailPack();
    const el2 = ctx.A?.root.querySelector('[data-res-rules-tag]');
    if (!el2) return;
    el2.textContent = rules()?.tag?.() || '';
    // 0.14 MW.219: the add-on's list of every stair (Check stairs), from the Stair tool's own options row
    const check = rules()?.stairCheck;
    let b = el2.parentElement?.querySelector('[data-res-checkstairs]');
    if (!check) { b?.remove(); return; }
    if (!b) { b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-res-checkstairs': '' }); b.addEventListener('click', () => rules()?.stairCheck?.open()); el2.after(b); }
    b.textContent = check.label();
  }
  function stairProps(items, kit) {
    const len = kit.len || L;   // 0.13 MU.3: the picked element's own units
    if (items.length !== 1) return null;
    const st = R.stairs.find((x) => x.guid === items[0].guid);
    if (!st) return null;
    const run = (ch) => ctx.A.commit(changeStair(st.guid, ch), { ...kit.one(t('res.stair')), reselect: ctx.again(() => R.stairs, st.guid) });
    const Lt0 = st.layout?.spec;
    kit.field(t('res.st.kind'), kit.select(STAIR_KINDS.map((x) => [x, stairKindName(x)]), st.kind, 'data-mp-stkind', (v) => run({ kind: v })));
    if (st.kind !== 'straight') kit.field(t('res.st.turn'), kit.select([['left', t('res.st.turn.left')], ['right', t('res.st.turn.right')]], st.turn, 'data-mp-stturn', (v) => run({ turn: v })));
    kit.field(t('res.st.width'), kit.lenInput(st.width, 'data-mp-stwidth', (mm) => run({ width: mm }), { min: 500 }));
    // 0.12.1 DOME.13: Top and Rise as the Ramp's Properties have them (to the level above | up a rise)
    kit.field(t('model.ramp.top'), kit.select([['level', t('model.ramp.top.level')], ['rise', t('model.ramp.top.rise')]], st.top === 'rise' ? 'rise' : 'level', 'data-mp-sttop', (v) => run(v === 'rise' ? { top: 'rise', rise: Lt0?.height || st.rise || 610 } : { top: 'level' })));
    if (st.top === 'rise') kit.field(t('model.ramp.rise'), kit.lenInput(st.rise, 'data-mp-strise', (mm) => run({ top: 'rise', rise: mm }), { min: 100 }));
    // MW.1182 Bottom: at the level, or on the site's ground (the top stays where it is)
    {
      const can = canFootOnGround(st.kind);
      const sel = kit.select([['level', t('res.st.bottom.level')], ['ground', t('res.st.bottom.ground')]], st.groundFoot ? 'ground' : 'level', 'data-mp-stbottom', (v) => run({ groundFoot: v === 'ground' }));
      if (!can) sel.disabled = true;
      kit.field(t('res.st.bottom'), sel);
      if (!can) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub', 'data-mp-stbottomwhy': '' }, t('res.err.groundfoot.kind')));
      else if (st.groundFoot && st.footState !== 'ok') kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-input-err', 'data-mp-stfootstate': st.footState }, t('advice.stair.' + (st.footState === 'buried' ? 'buried' : 'noground'))));
    }
    kit.field(t('res.st.risermax'), kit.lenInput(st.riserMax, 'data-mp-strisermax', (mm) => run({ riserMax: mm }), { min: 100 }));
    kit.field(t('res.st.tread'), kit.lenInput(st.tread, 'data-mp-sttread', (mm) => run({ tread: mm }), { min: st.kind === 'spiral' ? 100 : 150 }), st.kind === 'spiral' ? el('span', { className: 'bc-sub' }, ' ' + t('comforts.st.onwalk')) : null);
    if (st.kind === 'curved') {
      const li = el('input', { type: 'number', min: '0', step: '1', value: String(st.land || 0), className: 'bc-input bc-num', 'data-mp-stland': '' });
      li.addEventListener('change', () => run({ land: Math.max(0, Math.round(Number(li.value) || 0)) }));
      kit.field(t('res.st.land'), li);
    }
    // MW.877: a U stair turns on a landing or on two quarter turns of winders
    if (st.kind === 'u') kit.field(t('res.st.uturn'), kit.select(U_TURNS.map((x) => [x, t('res.st.uturn.' + x)]), st.uturn === 'winders' ? 'winders' : 'landing', 'data-mp-stuturn', (v) => run(v === 'winders' && st.built === 'stringers' ? { uturn: v, built: 'solid' } : { uturn: v })));
    // 0.14 MW.523 Built as: solid steps, one folded plate, or treads standing out of a wall (not for a spiral)
    if (st.kind !== 'spiral') {
      const built = st.built || 'solid';
      kit.field(t('res.st.built'), kit.select(BUILT_AS.filter((x) => x !== 'stringers' || !(st.kind === 'winder' || st.kind === 'curved' || (st.kind === 'u' && st.uturn === 'winders'))).map((x) => [x, t('res.st.built.' + x)]), built, 'data-mp-stbuilt', (v) => run({ built: v })));
      if (built !== 'solid') {
        kit.field(t(built === 'folded' ? 'res.st.plate' : built === 'stringers' ? 'res.st.sthick' : 'res.st.tt'), kit.lenInput(st.plate > 0 ? st.plate : BUILT_DEFAULT[built], 'data-mp-stplate', (mm) => run({ plate: mm }), { min: 10 }));
        kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub' }, t(built === 'folded' ? 'res.st.built.note.folded' : built === 'stringers' ? 'res.st.built.note.stringers' : 'res.st.built.note.cantilever')));
      }
      if (built === 'stringers') {
        kit.field(t('res.st.sdepth'), kit.lenInput(st.sdepth > 0 ? st.sdepth : STRINGER_DEPTH, 'data-mp-stsdepth', (mm) => run({ sdepth: mm }), { min: 50 }));
        const op = el('input', { type: 'checkbox', checked: !!st.open, 'data-mp-stopen': '' });
        op.addEventListener('change', () => run({ open: op.checked }));
        kit.field(t('res.st.openrisers'), el('label', {}, op, ' ' + t('res.st.openrisers.on')));
      }
      if (built === 'cantilever') {
        kit.field(t('res.st.wallside'), kit.select([['left', t('res.st.wallside.left')], ['right', t('res.st.wallside.right')]], st.wallSide === 'right' ? 'right' : 'left', 'data-mp-stwallside', (v) => run({ wallSide: v })));
        kit.field(t('res.st.embed'), kit.lenInput(st.embed > 0 ? st.embed : 100, 'data-mp-stembed', (mm) => run({ embed: mm }), { min: 0 }));
      }
    }
    if (st.kind === 'spiral') kit.field(t('comforts.st.post'), kit.lenInput(st.post, 'data-mp-stpost', (mm) => run({ post: mm }), { min: 40 }));
    kit.field(t('res.st.railings'), kit.select(['both', 'left', 'right', 'none'].map((x) => [x, t('res.st.rail.' + x)]), st.railings, 'data-mp-strail', (v) => run({ railings: v })));
    if (st.railings !== 'none') kit.field(t('res.st.railheight'), kit.lenInput(st.railHeight, 'data-mp-strailh', (mm) => run({ railHeight: mm }), { min: 300 }));
    const wl = el('input', { type: 'checkbox', checked: !!st.well, 'data-mp-stwell': '' });
    wl.addEventListener('change', () => run({ well: wl.checked }));
    kit.field(t('res.st.well'), el('label', {}, wl, ' ' + t('res.st.well.on')));
    const Lt = st.layout;
    if (Lt) {
      kit.rows.push(el('dt', {}, t('res.st.risers')), el('dd', { 'data-mp-strisers': '' }, t('res.st.risers.v', { n: Lt.n, r: len(Lt.riser) })), el('dt', {}, t('res.st.treads')), el('dd', {}, t('res.st.risers.v', { n: Lt.treads, r: len(Lt.tread) })));
      if (Lt.built?.gap != null) kit.rows.push(el('dt', {}, t('res.st.opengap')), el('dd', { 'data-mp-stopengap': '' }, len(Lt.built.gap)));   // 0.14 MW.523: the clear gap between open treads
      if (Lt.winders) kit.rows.push(el('dt', {}, t('res.st.w.going')), el('dd', { 'data-mp-stwgoing': '' }, len(Lt.winders.going)), el('dt', {}, t('res.st.w.narrow')), el('dd', { 'data-mp-stwnarrow': '' }, len(Lt.winders.narrow)));   // MW.877: the winders' going on the walk line and narrow end
      if (st.kind === 'curved' && Lt.curved) kit.rows.push(el('dt', {}, t('res.st.curved.going')), el('dd', { 'data-mp-stgoing': '' }, len(Lt.tread)), el('dt', {}, t('res.st.curved.narrow')), el('dd', { 'data-mp-stnarrow': '' }, len(Lt.curved.narrow)), el('dt', {}, t('res.st.curved.inner')), el('dd', { 'data-mp-stinner': '' }, len(Lt.curved.inner)));
      const sp = st.kind === 'spiral';   // 0.6 round 2: a spiral stair's labelled defaults are its own
      const bad = Object.entries(Lt.checks).filter(([, ok]) => !ok).map(([k2]) => t((sp ? 'comforts.st.check.' : 'res.st.check.') + k2));
      const packLine = sp ? null : regsStairLine(st, Lt);   // 0.8 REG.1: worded from the active pack's own numbers
      kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-stchecks': '' }, packLine || (bad.length ? t('res.st.checks.bad', { list: bad.join(', ') }) : t(sp ? 'comforts.st.checks.ok' : 'res.st.checks.ok'))));
    }
    return { title: t('res.stair') };
  }
  function railProps(items, kit) {
    const len = kit.len || L;   // 0.13 MU.3: the picked element's own units
    if (items.length !== 1) return null;
    const r = R.rails.find((x) => x.guid === items[0].guid);
    if (!r) return null;
    const run = (ch) => ctx.A.commit(changeRailing(r.guid, ch), kit.one(t('res.rail.guard')));
    const spec = r.spec;
    // MW.683: the railing's type (Library, My objects, this browser, or one already in the file)
    const current = () => { const f = fileTypes().find((x) => x.id === r.typeId); return f ? f.key : ''; };
    const sel = el('select', { className: 'bc-input', 'data-mp-rltype': '' });
    fillTypeSelect(sel, current());
    sel.addEventListener('change', () => { const row = rowByKey(sel.value); if (!sel.value) run({ type: null }); else if (row) run({ type: row.spec }); });
    if (!listed) listTypes().then(() => { if (sel.isConnected) fillTypeSelect(sel, current()); });
    kit.field(t('res.rt.type'), sel);
    if (!spec) kit.field(t('res.rl.kind'), kit.select([['guard', t('res.rail.guard')], ['handrail', t('res.rail.handrail')]], r.kind, 'data-mp-rlkind', (v) => run({ kind: v })));
    kit.field(t('res.rl.height'), kit.lenInput(r.height, 'data-mp-rlheight', (mm) => run({ height: mm }), { min: 300 }));
    kit.field(t('res.rl.base'), kit.lenInput(r.base, 'data-mp-rlbase', (mm) => run({ base: mm }), { any: true }));
    // MW.624: the rail's section: the plain square, or a profile drawn in the Profile view (the rail follows the profile's edits)
    let profs = [];
    try { const ed = ctx.A.ed(); profs = ed && ed.mid != null ? memberProfiles(new ModelWriter(ed.W, ed.api, ed.mid)) : []; } catch (e) { profs = []; }
    kit.field(t('res.rl.section'), kit.select([['', t(spec ? 'res.rt.ofthetype' : 'res.rl.square')], ...profs.map((p) => [p.id, p.name])], r.profileId || '', 'data-mp-rlprofile', (v) => run({ profileId: v })));
    if (spec) typeFields(r, spec, kit, (ch) => run({ spec: ch }));
    const path = r.points.map(([x, y]) => [x, y, r.base]);
    const typed = spec ? typedRailingParts(path, { ...spec, height: r.height }) : null;
    const parts = typed || railingParts(path, { height: r.height });
    kit.rows.push(el('dt', {}, t('res.rl.length')), el('dd', {}, len(parts.length)));
    if (typed) {
      const c = typed.counts;
      for (const [key, n, attr] of [['res.rt.posts', c.posts, 'data-mp-rlposts'], ['res.rl.balusters', c.balusters, 'data-mp-rlbal'], ['res.rt.panels', c.panels, 'data-mp-rlpanels'], ['res.rt.infillrails', c.infillRails, 'data-mp-rlbars'], ['res.rt.brackets', c.brackets, 'data-mp-rlbrackets']]) {
        if (n || (key === 'res.rl.balusters' && spec.infill === 'balusters')) kit.rows.push(el('dt', {}, t(key)), el('dd', { [attr]: '' }, String(n)));
      }
    } else kit.rows.push(el('dt', {}, t('res.rl.balusters')), el('dd', { 'data-mp-rlbal': '' }, String(parts.balusters.length)));
    // Save as type: these settings, under a name, into the file and My objects
    const nameBox = el('input', { type: 'text', className: 'bc-input', maxLength: 120, 'data-mp-rtname': '', value: spec?.name || '', 'aria-label': t('res.rt.name'), placeholder: t('res.rt.name') });
    const save = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mp-rtsave': '' }, t('res.rt.save'));
    save.addEventListener('click', () => { const name = nameBox.value.trim(); if (!name) { ctx.A.host.status(t('res.rt.err.name'), true); nameBox.focus(); return; } saveAsType(r, name); });
    kit.field(t('res.rt.name'), nameBox, el('span', {}, ' ', save));
    kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub', 'data-mp-rtnote': '' }, t(libraryToken() ? 'res.rt.note.signedin' : 'res.rt.note.signedout')));
    return { title: t(r.kind === 'handrail' ? 'res.rail.handrail' : 'res.rail.guard') };
  }
  /** MW.683: this railing's own settings (a change keeps its type; Save as type makes a new one of them). */
  function typeFields(r, spec, kit, set) {
    const choose = (label, key, list, prefix, attr) => kit.field(t(label), kit.select(list.map((v) => [v, t(prefix + v)]), spec[key], attr, (v) => set({ [key]: v })));
    const size = (label, key, attr, min) => kit.field(t(label), kit.lenInput(spec[key], attr, (mm) => set({ [key]: mm }), { min }));
    size('res.rt.toprail', 'railSize', 'data-mp-rtrail', 5);
    choose('res.rt.topshape', 'topProfile', ['rect', 'round'], 'res.rt.shape.', 'data-mp-rtshape');
    choose('res.rt.frame', 'frame', FRAMES, 'res.rt.mat.', 'data-mp-rtframe');
    if (spec.sub === 'handrail') {
      size('res.rt.bracketspacing', 'bracketSpacing', 'data-mp-rtbracket', 100);
      size('res.rt.wallgap', 'wallGap', 'data-mp-rtwallgap', 0);
      choose('res.rt.wallside', 'wallSide', ['left', 'right'], 'res.st.wallside.', 'data-mp-rtwallside');
      return;
    }
    // another infill starts at that infill's usual size and material
    kit.field(t('res.rt.infill'), kit.select(INFILLS.map((v) => [v, t('res.rt.infill.' + v)]), spec.infill, 'data-mp-rtinfill', (v) => set({ infill: v, infillSize: undefined, fill: undefined, bottomRail: undefined })));
    size('res.rt.infillsize', 'infillSize', 'data-mp-rtisize', 1);
    if (spec.infill === 'panel' || spec.infill === 'mesh') choose('res.rt.fill', 'fill', FILLS, 'res.rt.mat.', 'data-mp-rtfill');
    else size('res.rt.infillgap', 'infillGap', 'data-mp-rtgap', 5);
    size('res.rt.postsize', 'postSize', 'data-mp-rtpost', 10);
    kit.field(t('res.rt.postspacing'), kit.lenInput(spec.postSpacing, 'data-mp-rtspacing', (mm) => set({ postSpacing: mm }), { min: 0 }), el('span', { className: 'bc-sub' }, ' ' + t('res.rt.postspacing.zero')));
  }

  return { stairSpecAt, packStair, stairScene, bandOf, stairOverlay, fillFenceTypes, useFenceType, finishRailing, regsTag, stairProps, railProps, fillRailTypes, useRailType, pickRailType, railTypeFromFile };
}
