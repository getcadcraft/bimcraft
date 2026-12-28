/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cutters-ui.js — the Cutting solid tool (MW.375). mountCutters(modelUi) adds, as an extension (modelUi.extend, as niche-ui.js does):
 *   tool "cutter" ([data-mtool="cutter"]; command word CUTTER): an options row with the preset (free solid, round sleeve,
 *   rectangular sleeve), the shape (box, cylinder, extruded outline), typed sizes, base height and Through; a click in the plan on
 *   a wall, a floor or open ground places it, so does a click on a face in the 3D view; an outline is clicked point by point.
 *   Shape "From a solid" (MW.1424): a click on a mass or an imported solid (plan or 3D) makes that solid the cutter; its ghost is
 *   its own outline, the move and turn grips (and X, Y, Z in Properties) act on it, and the panel says when it is open or gone.
 *   The ghost: see-through in 3D, a dashed outline on plans and in the on-screen elevations and sections; never printed. Picked by
 *   clicking it (plan or 3D); grips move it, turn it and change its sizes; Delete removes it and what it cut is whole again.
 *   Properties: sizes, place, turn and two tilts, mode (masses), which elements it cuts, what it takes out of each, what failed.
 *   "Cutting solids" switch ([data-cutter-show]): shows or hides the ghosts (a setting of this browser); the cuts stay.
 * The model is cutters-model.js; the flat geometry cutters-shape.js; the walls' drawn plan loses the slice here (scene()).
 */
import { el } from './ui-util.js';
import { fmtLen, parseLen, isMetric, lenWhy } from './model-units.js';
import { ModelWriter } from './model-write.js';
import { inv4, mul4, apply4, val } from './ifc-util.js';
import { readCutters, cutterFrame, candidatesOf, touchedBy, worldPoints, worldTris, sourcesOf, frameOf, sleeveSize, SLEEVE_CLEARANCE, MODES, JOINABLE, layersOfHost } from './cutters-model.js';
import { closedProblem, featureEdges } from './cutters-solid.js';
import { prismsOf, slicesOf, outlinesOf, slice, shadow, hull, featuresOf, joinRow, changes, addedPrism, outlineOf } from './cutters-shape.js';
import { sectionLoops } from './cutters-solid.js';
import { placeCutterOp, changeCutterOp, removeCuttersOp } from './spaces-ops.js';
import { readRuns, sectionOf } from './mep-model.js';
import { wallPlanEdges } from './wall-plan-graphics.js';
import { hatchSegments } from './drafting.js';
import { patSegments, patScale } from './hatch-patterns.js';
import { pointInRing } from './geom2d.js';

const HIDE_KEY = 'bimcraft.cutters.hide';
const NONE = 'none';   // Keep inside with nothing ticked yet: a target list that names no element
const D2R = Math.PI / 180, ALONG = 100;
const EX = [1, 0, 0], EY = [0, 1, 0], EZ = [0, 0, 1];

export function mountCutters(modelUi) {
  let A = null;
  const O = { preset: 'free', shape: 'box', width: 600, depth: 300, height: 400, diameter: 150, length: 400, base: 1000, through: false, clearance: SLEEVE_CLEARANCE, mode: 'cut', pts: [], hover: null, drag: null };
  let hidden = false;
  try { hidden = localStorage.getItem(HIDE_KEY) === '1'; } catch (e) { hidden = false; }
  const t = (k, v) => A.t('cutter.' + k, v);
  const say = (m, bad = false) => A.host.status(m, bad);
  const L = (mm) => fmtLen(mm, A.units());
  const fmtVol = (m3) => (isMetric(A.units()) ? m3.toFixed(4) + ' m³' : (m3 * 35.3146667).toFixed(3) + ' ft³');
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);

  // ---- the model, read once per change ----
  let memo = null;
  function list() {
    const ed = A?.ed();
    if (!ed) return [];
    const file = ed.api.file ? ed.api.file(ed.mid) : null, version = file?.version;
    if (memo && memo.ed === ed && memo.file === file && version !== undefined && memo.version === version) return memo.out;
    let out = [];
    try { out = readCutters(W()).filter((c) => !c.ofSolid); } catch (e) { console.error(e); }   // MW.1658: a free Solid's cut is changed through the solid
    memo = { ed, file, version, out };
    return out;
  }
  const byKey = (key) => list().find((c) => A.kb() + c.id === key) || null;
  const picked = () => { const keys = A.selectedKeys(); const c = keys.length === 1 ? byKey(keys[0]) : null; return c?.derived ? null : c; };   // MW.1647: a family's cut is changed through the family
  const level = () => A.S.data?.levels.find((l) => l.id === A.S.level) || null;
  /** The solid's frame in the axes of the level shown (mm). */
  const frameHere = (w, c) => mul4(inv4(w.storeyWorld(A.S.level)), cutterFrame(w, c));
  const onLevel = (prisms) => { const zs = prisms.flatMap((p) => [...p.bottom, ...p.top].map((q) => q[2])), h = level()?.height || 3000; return Math.min(...zs) < h - 1 && Math.max(...zs) > 1; };

  // ---- show and hide ----
  function setHidden(h) {
    hidden = !!h;
    try { localStorage.setItem(HIDE_KEY, hidden ? '1' : '0'); } catch (e) { /* this visit only */ }
    syncButton();
    if (A.S.on) { A.buildScene(); A.renderProps(); }
    draw3d();
    window.bimcraftElevEdit?.draw?.();
    say(t(hidden ? 'hidden' : 'shown'));
  }
  function syncButton() {
    for (const b of A.root.querySelectorAll('[data-cutter-show]')) {
      b.hidden = !list().length;
      b.setAttribute('aria-pressed', hidden ? 'false' : 'true');
    }
  }

  // ---- what a new one would be ----
  const round = () => A.round();
  const snap = (v) => Math.round(v / round()) * round();
  function wallAt(p) {
    const tol = A.pv().pxToMm(14);
    let best = null;
    for (const w of A.wallsHere()) {
      if (w.bulge) continue;
      const u = [(w.b[0] - w.a[0]) / w.len, (w.b[1] - w.a[1]) / w.len], n = [-u[1], u[0]];
      const rx = p[0] - w.a[0], ry = p[1] - w.a[1], s = rx * u[0] + ry * u[1], d = rx * n[0] + ry * n[1];
      if (s < -tol || s > w.len + tol) continue;
      const score = Math.max(0, Math.abs(d) - w.t / 2);
      if (score <= tol && (!best || score < best.score)) best = { w, u, n, s, d, score };
    }
    return best;
  }
  /** The floor of the level under p: { top, thickness } (mm, the level's axes), or null. */
  function floorAt(p) {
    const w = W(), I = inv4(w.storeyWorld(A.S.level));
    let best = null;
    for (const e of candidatesOf(w)) {
      if (e.kind !== 'floor' && e.kind !== 'drawnfloor') continue;
      const pts = worldPoints(w, e.id).map((q) => apply4(I, q[0], q[1], q[2]));
      if (!pts.length) continue;
      const zs = pts.map((q) => q[2]), top = Math.max(...zs), bottom = Math.min(...zs);
      if (Math.abs(top) > 600) continue;   // a floor of this level
      const ring = hull(pts);
      if (ring.length >= 3 && pointInRing(p[0], p[1], ring) && (!best || top > best.top)) best = { top, thickness: top - bottom };
    }
    return best;
  }
  const sizes = () => ({ shape: O.shape, width: O.width, depth: O.depth, diameter: O.diameter });
  /** The spec a click at plan point p makes (the level's axes); h.z = the height of a point clicked on a face in 3D. */
  function specAt(p, h = {}) {
    const storey = level()?.guid, mode = O.mode, hit = h.wall ? h.wall : h.z === undefined ? wallAt(p) : null;
    const base = { ...sizes(), storey, mode };
    if (O.shape === 'outline') return null;
    if (hit) {
      const { w, u, n, s, d } = hit, side = d >= 0 ? 1 : -1, ang = Math.atan2(u[1], u[0]) / D2R;
      const off = O.through ? 0 : side * w.t / 2, sn = snap(s), c = [w.a[0] + u[0] * sn + n[0] * off, w.a[1] + u[1] * sn + n[1] * off];
      const tall = O.shape === 'cylinder' ? O.diameter : O.height;
      const z = h.z !== undefined ? h.z - tall / 2 : (w.baseOffset || 0) + O.base;
      if (O.shape === 'cylinder') {   // lying across the wall
        const len = O.through ? w.t + 2 * ALONG : O.length;
        return { ...base, height: len, origin: [c[0] - n[0] * len / 2, c[1] - n[1] * len / 2, z + O.diameter / 2], angles: [-90, 0, ang], at: c, wallT: w.t };
      }
      return { ...base, depth: O.through ? w.t + 2 * ALONG : O.depth, height: O.height, origin: [c[0], c[1], z], angles: [0, 0, ang], at: c, wallT: w.t };
    }
    const q = [snap(p[0]), snap(p[1])], tall = O.shape === 'cylinder' ? O.length : O.height;
    if (O.through) {
      const f = floorAt(p);
      if (!f) return { error: 'nothrough' };
      return { ...base, height: f.thickness + 2 * ALONG, origin: [q[0], q[1], f.top - f.thickness - ALONG], angles: [0, 0, 0], at: q };
    }
    const z = h.z !== undefined ? h.z - tall / 2 : O.base;
    return { ...base, height: tall, origin: [q[0], q[1], z], angles: [0, 0, 0], at: q };
  }
  function place(spec) {
    if (!spec) return;
    if (spec.error) { say(t(spec.error), true); return; }
    const { at: _a, wallT: _w, ...s } = spec;
    const before = new Set(list().map((c) => c.guid));
    A.commit(placeCutterOp(s), { label: t('name'), verb: A.t('model.verb.placed') });
    const c = list().find((x) => !before.has(x.guid));
    if (c) report(c);
  }
  function report(c) {
    const n = new Set(c.openings.map((o) => o.element)).size + c.massChanges.length;
    if (c.failed.length) say(t('failed', { n: c.failed.length }), true);
    else say(n ? t('cuts', { n }) : t('cutsnone'), !n);
  }
  function finishOutline() {
    const pts = O.pts.slice();
    O.pts = [];
    if (pts.length < 3) { A.drawOverlay(); return; }
    const x0 = pts[0][0], y0 = pts[0][1];
    let z = O.base, h = O.height;
    if (O.through) {
      const f = floorAt([pts.reduce((s, q) => s + q[0], 0) / pts.length, pts.reduce((s, q) => s + q[1], 0) / pts.length]);
      if (f) { z = f.top - f.thickness - ALONG; h = f.thickness + 2 * ALONG; }
    }
    place({ shape: 'outline', points: pts.map((q) => [q[0] - x0, q[1] - y0]), height: h, storey: level()?.guid, origin: [x0, y0, z], angles: [0, 0, 0], mode: O.mode });
  }

  // ---- the options row ----
  function makeRow() {
    const bar = A.root.querySelector('[data-mopts="wall"]')?.parentElement;
    if (!bar || bar.querySelector('[data-mopts="cutter"]')) return;
    const len = (key, attr, label, { zero = false, any = false } = {}) => {
      const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 7, [attr]: '' });
      i.addEventListener('change', () => {
        const mm = parseLen(i.value, A.units());
        if (Number.isFinite(mm) && (any || (zero ? mm >= 0 : mm > 0))) O[key] = mm; else say(lenWhy(A.t), true);
        syncRow();
      });
      return el('label', { className: 'bc-mb-field', 'data-cutter-f': key }, el('span', {}, label + ' '), i);
    };
    const sel = (attr, label, options, onPick) => {
      const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '' }, ...options.map(([v, l]) => el('option', { value: v }, l)));
      s.addEventListener('change', () => { onPick(s.value); syncRow(); });
      return el('label', { className: 'bc-mb-field' }, el('span', {}, label + ' '), s);
    };
    const through = el('input', { type: 'checkbox', 'data-cutter-through': '' });
    through.addEventListener('change', () => { O.through = through.checked; syncRow(); });
    bar.append(el('div', { className: 'bc-modelbar-row', 'data-mopts': 'cutter', hidden: true },
      sel('data-cutter-preset', t('preset'), [['free', t('preset.free')], ['round', t('preset.round')], ['rect', t('preset.rect')]], (v) => {
        O.preset = v; O.pts = [];
        if (v === 'free') O.through = false;
        else { O.through = true; O.shape = v === 'round' ? 'cylinder' : 'box'; O.mode = 'cut'; if (v === 'rect') { O.width = 400; O.depth = 300; O.height = 300; } }
      }),
      sel('data-cutter-shape', t('shape'), [['box', t('shape.box')], ['cylinder', t('shape.cylinder')], ['outline', t('shape.outline')], ['solid', t('shape.solid')]], (v) => { O.shape = v; O.preset = 'free'; O.pts = []; if (v === 'solid') { O.through = false; O.hover = null; } noteSolid(''); syncHint(); }),
      len('width', 'data-cutter-width', t('width')), len('depth', 'data-cutter-depth', t('depth')), len('height', 'data-cutter-height', t('height')),
      len('diameter', 'data-cutter-diameter', t('diameter')), len('length', 'data-cutter-length', t('length')), len('base', 'data-cutter-base', t('base'), { any: true }),
      len('clearance', 'data-cutter-clearance', t('clearance'), { zero: true }),
      el('label', { className: 'bc-mb-field', 'data-cutter-throughf': '' }, through, el('span', {}, ' ' + t('through'))),
      el('span', { className: 'bc-mb-field bc-err', role: 'status', 'data-cutter-solidmsg': '', hidden: true })));
    syncRow();
  }
  function syncRow() {
    const row = A.root.querySelector('[data-mopts="cutter"]');
    if (!row) return;
    const s = O.shape, sleeve = O.preset !== 'free';
    const show = { width: s === 'box', depth: s === 'box', height: (s === 'box' || s === 'outline') && !(O.through && s === 'outline'), diameter: s === 'cylinder', length: s === 'cylinder' && !O.through, base: s !== 'solid', clearance: sleeve };
    const tf = row.querySelector('[data-cutter-throughf]');
    if (tf) tf.hidden = s === 'solid';
    for (const f of row.querySelectorAll('[data-cutter-f]')) {
      const k = f.dataset.cutterF, i = f.querySelector('input');
      f.hidden = !show[k];
      if (document.activeElement !== i) i.value = L(O[k]);
    }
    row.querySelector('[data-cutter-preset]').value = O.preset;
    row.querySelector('[data-cutter-shape]').value = O.shape;
    row.querySelector('[data-cutter-through]').checked = O.through;
  }
  /** The sleeve for a picked pipe or duct: its own size plus the clearance all round. */
  function fromPicked() {
    const keys = new Set(A.selectedKeys());
    if (!keys.size) return;
    let w, run;
    try { w = W(); run = readRuns(w).find((r) => keys.has(A.kb() + r.id) || r.parts.some((p) => keys.has(A.kb() + p))); } catch (e) { return; }
    const sec = run && sectionOf(run);
    if (!sec) return;
    if (sec.round) Object.assign(O, { preset: 'round', shape: 'cylinder', through: true, mode: 'cut' }, sleeveSize({ shape: 'cylinder', diameter: sec.w }, O.clearance));
    else Object.assign(O, { preset: 'rect', shape: 'box', through: true, mode: 'cut' }, (({ width, depth }) => ({ width, height: depth, depth }))(sleeveSize({ shape: 'box', width: sec.w, depth: sec.h }, O.clearance)));
    say(t('frompipe', { size: sec.label, gap: L(O.clearance) }));
  }

  // ---- the ghost ----
  const ringLines = (ring) => ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return [p[0], p[1], q[0], q[1]]; });
  const planRings = (prisms) => prisms.map((pr) => shadow(pr, EX, EY)).filter((r) => r.length >= 3);
  /** The plan lines of a cutter's ghost: its footprint, or for a solid's mesh the edges where its surface turns. */
  function ghostLines(prisms) {
    const out = [];
    for (const pr of prisms) {
      if (!pr.solid) { const r = shadow(pr, EX, EY); if (r.length >= 3) out.push(...ringLines(r)); continue; }
      const edges = featureEdges(pr.tris);
      if (edges.length > 4000) { const r = shadow(pr, EX, EY); if (r.length >= 3) out.push(...ringLines(r)); continue; }
      for (const [a, b] of edges) if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1) out.push([a[0], a[1], b[0], b[1]]);
    }
    return out;
  }
  function ghostSymbol(c, prisms) {
    const rings = planRings(prisms);
    if (!rings.length) return null;
    const all = hull(rings.flat());
    return { key: A.kb() + c.id, guid: c.guid, ghost: true, lines: [], dashed: ghostLines(prisms), poly: all };
  }

  /** The hint line follows the shape picked in the bar. */
  function syncHint() {
    const n = A.root.querySelector('[data-model-hint]');
    if (n && A.S.tool === 'cutter') n.textContent = A.t(ext.hint());
  }

  // ---- a solid as the cutter ----
  let solidNote = '';
  function noteSolid(msg) {
    solidNote = msg;
    const n = A.root.querySelector('[data-cutter-solidmsg]');
    if (n) { n.textContent = msg; n.hidden = !msg; }
  }
  /** The mass or imported solid under plan point p: the smallest footprint that holds it. */
  function sourceAt(p) {
    const w = W(), I = inv4(w.storeyWorld(A.S.level));
    let best = null;
    for (const src of sourcesOf(w)) {
      const ring = hull(worldPoints(w, src.id).map((q) => apply4(I, q[0], q[1], q[2])));
      if (ring.length < 3 || !pointInRing(p[0], p[1], ring)) continue;
      const size = Math.abs(ring.reduce((s, q, i) => { const r = ring[(i + 1) % ring.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0));
      if (!best || size < best.size) best = { ...src, size };
    }
    return best;
  }
  function placeSolid(src) {
    noteSolid('');
    if (!src) { say(t('solid.none'), true); return; }
    if (list().some((c) => c.shape === 'solid' && c.source === src.guid)) { say(t('solid.already'), true); return; }
    if (closedProblem(worldTris(W(), src.id))) { noteSolid(t('solid.open')); say(t('solid.open'), true); return; }
    place({ shape: 'solid', source: src.guid, name: t('solid.named', { name: src.name || t('solid.unnamed') }), storey: level()?.guid, origin: [0, 0, 0], angles: [0, 0, 0], height: 0, mode: O.mode });
  }
  /** The walls' drawn pieces, layers and layer lines as the solids change them at the plan's cut height: added material joined to
   *  its layer, then trimmed by Keep inside, then less every cut. */
  function cutWalls(scene, w) {
    const prismsBy = new Map(), I = inv4(w.storeyWorld(A.S.level));
    const put = (host, items) => { const k = A.kb() + host; if (!prismsBy.has(k)) prismsBy.set(k, []); prismsBy.get(k).push(...items); };
    for (const c of list()) {
      if (!c.openings.length) continue;
      for (const o of c.openings) if (o.added) { const pr = addedPrism(w, o, I); if (pr) put(o.host, [pr]); }
      if (c.openings.every((o) => o.added)) continue;
      const prisms = prismsOf(c, frameHere(w, c)).map((p) => ({ ...p, mode: c.mode === 'keep' ? 'keep' : 'cut', group: c.guid }));
      for (const o of c.openings) if (!o.added) put(o.host, prisms);
    }
    if (!prismsBy.size) return;
    const hatch = (p, l) => (l.patternLines ? patSegments(p, [], l.patternLines, patScale(l.patternLines, scene.scale || 50)) : ['diagonal', 'crosshatch'].includes(l.fill) ? hatchSegments(p, [], l.fill === 'crosshatch' ? 'cross' : 'diagonal', (scene.scale || 50) / 75) : []);
    let changed = false;
    scene.walls = scene.walls.map((row) => {
      const prisms = prismsBy.get(row.key);
      if (!prisms || !row.pieces) return row;
      const f = featuresOf(prisms, [0, 0, scene.cutZ], EZ, EX, EY);
      if (!changes(f)) return row;
      changed = true;
      return joinRow(row, 'pieces', f, hatch);
    });
    if (changed) scene.wallEdges = wallPlanEdges(scene.walls);   // one outline round wall and added material: no seam
  }

  /** The floors of this level: the edge of a hole or recess, the outline of one trimmed by Keep inside and of what is added to one.
   *  The plan draws no floor surface, so these outlines are drawn (plain lines that print, unlike the ghost). */
  function floorEdges(scene, w) {
    const I = inv4(w.storeyWorld(A.S.level)), meshes = new Map();
    const trisOf = (id) => {
      if (!meshes.has(id)) meshes.set(id, worldTris(w, id).map((t) => t.map((q) => apply4(I, q[0], q[1], q[2]))));
      return meshes.get(id);
    };
    const topOf = (id) => { let top = null; for (const t of trisOf(id)) for (const q of t) if (top === null || q[2] > top) top = q[2]; return top; };
    const floors = new Set(candidatesOf(w).filter((e) => e.kind === 'floor' || e.kind === 'drawnfloor').map((e) => e.id));
    for (const c of list()) {
      const lines = [];
      for (const o of c.openings) {
        if (!floors.has(o.host)) continue;
        const top = topOf(o.host);
        if (top === null || Math.abs(top) > 600) continue;
        if (o.added) {   // the added solid where it is widest to a level cut: through its middle height
          const tris = trisOf(o.id), zs = tris.flat().map((q) => q[2]);
          if (zs.length) for (const ring of sectionLoops(tris, [0, 0, (Math.min(...zs) + Math.max(...zs)) / 2], EZ, EX, EY)) lines.push(...ringLines(ring));
        } else if (c.mode === 'keep') {   // the floor's own outline gives way to what is left of it
          const rings = sectionLoops(trisOf(o.host), [0, 0, top - 1], EZ, EX, EY), left = rings.flatMap(ringLines);
          const own = scene.symbols.filter((q) => q.key === A.kb() + o.host && q.poly);
          if (own.length && rings.length) {
            scene.symbols = scene.symbols.filter((q) => !own.includes(q));
            scene.symbols.push({ ...own[0], lines: left, thin: [], dashed: [], poly: rings[0], cutEdge: c.guid });
          } else lines.push(...left);
        }
        else for (const pr of prismsOf(c, frameHere(w, c))) for (const ring of outlinesOf(pr, [0, 0, top - 1], EZ, EX, EY)) lines.push(...ringLines(ring));
      }
      if (lines.length) scene.symbols.push({ key: null, cutEdge: c.guid, lines });
    }
  }

  // ---- 3D ----
  const toViewer = (C, p) => apply4(C, p[0] / 1000, p[2] / 1000, -p[1] / 1000);
  let shapes3d = [];
  function draw3d() {
    const v = A?.host.viewer?.(), ed = A?.ed();
    if (!v?.setOverlay) return;
    hook3d(v);
    const all = !hidden && ed ? list() : [];
    shapes3d = [];
    const faces = [], lines = [], selF = [], selL = [];
    if (all.length) {
      const w = W(), C = ed.api.GetCoordinationMatrix(ed.mid), sel = new Set(A.selectedKeys());
      for (const c of all) {
        let M;
        try { M = cutterFrame(w, c); } catch (e) { continue; }
        const tris = [], isSel = sel.has(A.kb() + c.id), F = isSel ? selF : faces, E = isSel ? selL : lines;
        const n = c.shape === 'solid' ? [] : outlineOf(c), at = (q, z) => toViewer(C, apply4(M, q[0], q[1], z));
        for (const pr of prismsOf(c, M)) {
          if (pr.solid) {
            for (const tri of pr.tris) tris.push(tri.map((p) => toViewer(C, p)));
            for (const [a, b] of featureEdges(pr.tris)) E.push([toViewer(C, a), toViewer(C, b)]);
            continue;
          }
          const b = pr.bottom.map((p) => toViewer(C, p)), tp = pr.top.map((p) => toViewer(C, p));
          for (let i = 1; i + 1 < b.length; i++) tris.push([b[0], b[i + 1], b[i]], [tp[0], tp[i], tp[i + 1]]);
        }
        n.forEach((q, i) => {
          const r = n[(i + 1) % n.length], a = at(q, 0), b = at(r, 0), a1 = at(q, c.height), b1 = at(r, c.height);
          tris.push([a, b, b1], [a, b1, a1]);
          E.push([a, b], [a1, b1]);
          if (c.shape !== 'cylinder' || i % 8 === 0) E.push([a, a1]);
        });
        F.push(new Float32Array(tris.flat(2)));
        shapes3d.push({ key: A.kb() + c.id, tris, source: c.shape === 'solid' && c.solid.id !== null ? A.kb() + c.solid.id : null });
      }
    }
    v.setOverlay('cutters', faces.length ? { faces, lines, opacity: 0.14 } : null);
    v.setOverlay('cutters-picked', selF.length ? { faces: selF, lines: selL, opacity: 0.35, onTop: true } : null);
  }
  /** Is the page point over a ghost? → its key. */
  function ghostAt(v, x, y) {
    const under = v.hitAt?.(x, y)?.id;
    for (const s of shapes3d) {
      if (s.source && s.source === under) continue;   // a click on the source itself picks the source
      for (const tri of s.tris) {
        const P = tri.map((p) => v.project(p));
        if (P.some((p) => !p)) continue;
        if (pointInRing(x, y, P.map((p) => [p.x, p.y]))) return s.key;
      }
    }
    return null;
  }
  let hooked = null;
  function hook3d(v) {
    if (hooked === v.canvas || !v.canvas) return;
    hooked = v.canvas;
    let down = null;
    v.canvas.addEventListener('pointerdown', (e) => { down = e.button === 0 ? [e.clientX, e.clientY] : null; });
    v.canvas.addEventListener('pointerup', (e) => {
      const d = down; down = null;
      if (!d || e.button !== 0 || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 4 || e.ctrlKey || e.metaKey || e.shiftKey || v.walk || v.walkPick || v.measuring || v.placing) return;
      if (A.S.on && A.S.tool === 'cutter') { click3d(v, e); return; }
      if (A.S.on && A.S.tool !== 'select') return;
      const key = ghostAt(v, e.clientX, e.clientY);
      if (key !== null) { A.host.select([key]); A.renderProps(); draw3d(); if (A.S.on) A.drawOverlay(); }
    });
  }
  function click3d(v, e) {
    if (O.shape === 'outline') { say(t('outlineplan'), true); return; }
    const hit = v.hitAt(e.clientX, e.clientY), ed = A.ed();
    if (!hit || !level()) return;
    if (O.shape === 'solid') { placeSolid(sourcesOf(W()).find((x) => A.kb() + x.id === hit.id)); return; }
    const w = W(), Ci = inv4(ed.api.GetCoordinationMatrix(ed.mid)), q = apply4(Ci, hit.point[0], hit.point[1], hit.point[2]);
    const world = [q[0] * 1000, -q[2] * 1000, q[1] * 1000], p = apply4(inv4(w.storeyWorld(A.S.level)), world[0], world[1], world[2]);
    const wall = A.wallsHere().find((x) => A.kb() + x.id === hit.id && !x.bulge);
    let h = { z: p[2] };
    if (wall) {
      const u = [(wall.b[0] - wall.a[0]) / wall.len, (wall.b[1] - wall.a[1]) / wall.len], n = [-u[1], u[0]], rx = p[0] - wall.a[0], ry = p[1] - wall.a[1];
      h = { z: p[2], wall: { w: wall, u, n, s: rx * u[0] + ry * u[1], d: rx * n[0] + ry * n[1] } };
    }
    place(specAt([p[0], p[1]], h));
  }

  // ---- grips ----
  /** The grips of the picked one in the plan: { kind, p (level plan), axis (world-of-level unit vector) }. */
  function grips(c) {
    if (c.shape === 'solid') {
      if (c.solid.id === null) return [];
      const pts = prismsOf(c, frameHere(W(), c)).flatMap((p) => p.bottom);
      if (!pts.length) return [];
      const k = (i) => [Math.min(...pts.map((q) => q[i])), Math.max(...pts.map((q) => q[i]))], x = k(0), y = k(1), z = k(2);
      const centre = [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2];
      return [{ kind: 'move', p: centre }, { kind: 'turn', p: [x[1] + A.pv().pxToMm(34), centre[1], centre[2]], centre }];
    }
    const M = frameHere(W(), c), h = c.height;
    const at = (x, y, z) => apply4(M, x, y, z);
    const axis = (k) => { const a = [M[k * 4], M[k * 4 + 1], M[k * 4 + 2]]; return a; };
    const centre = at(0, 0, h / 2), out = [{ kind: 'move', p: centre }];
    const seen = (a) => Math.hypot(a[0], a[1]) > 0.3;
    if (c.shape === 'box') {
      if (seen(axis(0))) out.push({ kind: 'width', p: at(c.width / 2, 0, h / 2), axis: axis(0) });
      if (seen(axis(1))) out.push({ kind: 'depth', p: at(0, c.depth / 2, h / 2), axis: axis(1) });
    } else if (c.shape === 'cylinder') {
      const k = seen(axis(0)) ? 0 : 1;
      out.push({ kind: 'diameter', p: at(k === 0 ? c.diameter / 2 : 0, k === 1 ? c.diameter / 2 : 0, h / 2), axis: axis(k) });
    }
    if (seen(axis(2))) out.push({ kind: 'height', p: at(0, 0, h), axis: axis(2) });
    const x = axis(0), r = (c.shape === 'box' ? c.width / 2 : c.shape === 'cylinder' ? c.diameter / 2 : 0) + A.pv().pxToMm(34), len = Math.hypot(x[0], x[1]) || 1;
    out.push({ kind: 'turn', p: [centre[0] + x[0] / len * r, centre[1] + x[1] / len * r, centre[2]], centre });
    return out;
  }
  /** What a drag to plan point p changes. */
  function dragged(d, p) {
    const c = d.c, g = d.grip, centre = d.centre;
    if (g.kind === 'move') {
      let dx = p[0] - d.from[0], dy = p[1] - d.from[1];
      // on a wall: along it, unless pulled well away
      const hit = wallAt([centre[0], centre[1]]);
      if (hit) {
        const along = dx * hit.u[0] + dy * hit.u[1], across = dx * hit.n[0] + dy * hit.n[1];
        if (Math.abs(across) < Math.max(200, hit.w.t)) { dx = hit.u[0] * snap(along); dy = hit.u[1] * snap(along); }
      } else { dx = snap(dx); dy = snap(dy); }
      const w = W(), T = mul4(inv4(w.storeyWorld(c.storey)), w.storeyWorld(A.S.level));
      if (c.shape === 'solid') return { moveBy: [T[0] * dx + T[4] * dy, T[1] * dx + T[5] * dy, 0] };
      return { origin: [c.origin[0] + T[0] * dx + T[4] * dy, c.origin[1] + T[1] * dx + T[5] * dy, c.origin[2]] };
    }
    if (g.kind === 'turn' && c.shape === 'solid') return { turnBy: Math.round(Math.atan2(p[1] - centre[1], p[0] - centre[0]) / D2R / 5) * 5 };
    if (g.kind === 'turn') {
      const a = Math.atan2(p[1] - centre[1], p[0] - centre[0]) / D2R;
      const turn = Math.round(a / 5) * 5 - c.angles[2];
      return { angles: [c.angles[0], c.angles[1], Math.round(a / 5) * 5], origin: turnedOrigin(c, { angles: [c.angles[0], c.angles[1], c.angles[2] + turn] }) };
    }
    const u = [g.axis[0], g.axis[1]], k = u[0] * u[0] + u[1] * u[1] || 1;
    const along = ((p[0] - centre[0]) * u[0] + (p[1] - centre[1]) * u[1]) / k;   // in the solid's own length along that axis
    if (g.kind === 'height') {   // the far end moves, the near one stays
      const near = ((centre[0] - (g.axis[0] * c.height) / 2) * u[0] + (centre[1] - (g.axis[1] * c.height) / 2) * u[1]) / k;
      const far = (p[0] * u[0] + p[1] * u[1]) / k;
      return { height: Math.max(round(), snap(far - near)) };
    }
    return { [g.kind]: Math.max(round(), snap(2 * Math.abs(along))) };
  }
  /** The origin that keeps the middle of the solid where it is when its angles or height change. */
  function turnedOrigin(c, ch) {
    const mid = (o, a, h) => { const z = [0, 0, h / 2], [ax, ay, az] = a.map((v) => v * D2R); let [x, y, zz] = z;
      [y, zz] = [y * Math.cos(ax) - zz * Math.sin(ax), y * Math.sin(ax) + zz * Math.cos(ax)];
      [x, zz] = [x * Math.cos(ay) + zz * Math.sin(ay), -x * Math.sin(ay) + zz * Math.cos(ay)];
      [x, y] = [x * Math.cos(az) - y * Math.sin(az), x * Math.sin(az) + y * Math.cos(az)];
      return [o[0] + x, o[1] + y, o[2] + zz]; };
    const was = mid(c.origin, c.angles, c.height), now = mid(c.origin, ch.angles || c.angles, ch.height ?? c.height);
    return [0, 1, 2].map((k) => c.origin[k] + was[k] - now[k]);
  }
  const meta = (verb, keys) => ({ label: t('name'), verb: A.t('model.verb.' + verb), ...(keys ? { select: keys } : {}) });
  let keep = null;   // the ghost has no mesh, so the reload after a change does not keep it picked: settled() does
  function change(guid, ch, verb = 'changed') {
    keep = A.selectedKeys();
    A.commit(changeCutterOp(guid, ch), meta(verb, A.selectedKeys()));
    const c = list().find((x) => x.guid === guid);
    if (c?.failed.length) say(t('failed', { n: c.failed.length }), true);
  }

  // ---- what an element is called ----
  function nameOf(w, e) {
    const line = w.api.GetLine(w.mid, e.id, false);
    return t('el.' + (e.kind === 'drawnfloor' ? 'floor' : e.kind)) + (val(line?.Name) ? ' · ' + val(line.Name) : '');
  }

  /** Properties of a cutter made from a solid: its source, what is wrong with it, and move and turn (they act on the source). */
  /** Add: the layers of the element the added material can belong to (the first wall or floor the solid is on). */
  function layerRow(w, c, touches, names, { field, select }, run) {
    const host = touches.find((e) => e.kind !== 'mass' && JOINABLE.includes(e.kind) && !e.curved && (c.targets === 'all' || c.targets.includes(e.guid)));
    if (!host) return;
    let info = null;
    try { info = layersOfHost(w, host.id); } catch (err) { console.error(err); }
    const list = info?.layers.filter((l) => l.materialId !== null && l.t > 0) || [];
    if (!list.length) return;
    const now = c.layer !== null && list.some((l) => l.index === c.layer) ? c.layer : info.dflt;
    field(t('material'), select(list.map((l) => [String(l.index), t('material.layer', { name: l.name, t: L(l.t) })]), String(now), 'data-mp-clayer', (v) => run({ layer: Number(v) })));
  }
  function solidProps(c, { field, lenInput, rows }, run) {
    const problem = c.solid.problem;
    field(t('solid.source'), el('span', { 'data-mp-csource': '' }, problem === 'missing' ? t('solid.gone') : c.solid.name || t('solid.unnamed')));
    if (problem) rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-err', 'data-mp-csolidmsg': '' }, t(problem === 'missing' ? 'solid.missing' : 'solid.open')));
    if (problem === 'missing') return;
    const pts = c.mesh.flat(), low = (i) => Math.min(...pts.map((q) => q[i])), high = (i) => Math.max(...pts.map((q) => q[i]));
    const at = [(low(0) + high(0)) / 2, (low(1) + high(1)) / 2, low(2)];
    for (const [k, i, key] of [['x', 0, 'cx'], ['y', 1, 'cy'], ['base', 2, 'cz']]) {
      field(t(k), lenInput(at[i], 'data-mp-' + key, (mm) => { const by = [0, 0, 0]; by[i] = mm - at[i]; run({ moveBy: by }); }, { any: true }));
    }
    const inp = el('input', { type: 'text', className: 'bc-input bc-num', size: 6, value: '0', 'data-mp-cturn': '', 'aria-label': t('solid.turnby') });
    inp.addEventListener('change', () => { const v = parseFloat(String(inp.value).replace(',', '.')); if (!Number.isFinite(v) || !v) { inp.value = '0'; return; } run({ turnBy: v }); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
    field(t('solid.turnby'), inp);
    rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub' }, t('solid.note')));
  }

  const ext = {
    tools: ['cutter'],
    hint: () => (O.shape === 'outline' ? 'cutter.hint.outline' : O.shape === 'solid' ? 'cutter.hint.solid' : 'cutter.hint'),
    typed: () => false,
    toolChanged(name) {
      O.hover = null; O.pts = []; O.drag = null;
      if (name === 'cutter') { makeRow(); fromPicked(); syncRow(); }
    },
    settled() { if (!keep) return; const keys = keep; keep = null; if (keys.length === 1 && byKey(keys[0])) { A.host.select(keys); A.renderProps(); A.drawOverlay(); draw3d(); } },
    refresh() { syncButton(); if (A.S.tool === 'cutter') syncRow(); draw3d(); },
    warm() { syncButton(); draw3d(); },
    picked() { draw3d(); },
    move(p) { if (A.S.tool === 'cutter' && A.pv()) { O.hover = p; A.drawOverlay(); } },
    click(p) {
      if (A.S.tool !== 'cutter' || !level()) return;
      { const f = document.activeElement; if (f && f !== document.body && f.closest?.('[data-mopts]')) f.blur(); }
      if (O.shape === 'solid') { placeSolid(sourceAt(p)); return; }
      if (O.shape !== 'outline') { place(specAt(p)); return; }
      const q = [snap(p[0]), snap(p[1])];
      if (O.pts.length >= 3 && Math.hypot(q[0] - O.pts[0][0], q[1] - O.pts[0][1]) <= A.pv().pxToMm(10)) finishOutline();
      else if (!O.pts.length || Math.hypot(q[0] - O.pts.at(-1)[0], q[1] - O.pts.at(-1)[1]) > 1) O.pts.push(q);
      A.drawOverlay();
    },
    dbl() { if (A.S.tool === 'cutter' && O.shape === 'outline') finishOutline(); },
    key(e) {
      if (A.S.tool !== 'cutter' || O.shape !== 'outline' || !O.pts.length) return false;
      if (e.key === 'Enter') { finishOutline(); return true; }
      if (e.key === 'Backspace') { O.pts.pop(); A.drawOverlay(); return true; }
      return false;
    },
    escape() { const had = O.pts.length > 0; O.pts = []; O.hover = null; O.drag = null; return had; },
    scene(scene) {
      syncButton();
      const all = list();
      if (all.length) {
        let w;
        try { w = W(); cutWalls(scene, w); if (!scene.draftingView) floorEdges(scene, w); } catch (e) { console.error(e); }
        if (w && !hidden && !scene.full && !scene.draftingView) {
          for (const c of all) {
            if (O.drag && O.drag.c.guid === c.guid) continue;
            try {
              const prisms = prismsOf(c, frameHere(w, c));
              if (c.storey === level()?.guid || onLevel(prisms)) { const s = ghostSymbol(c, prisms); if (s) scene.symbols.push(s); }
            } catch (e) { console.error(e); }
          }
        }
      }
      draw3d();
    },
    ownKeys() { /* the walls it cuts are drawn from their parameters; the ghost is no mesh */ },
    classes: /^IfcGroup$/,
    pick(key) { const c = byKey(key); return c ? { kind: 'cutter', guid: c.guid, label: t('name'), c } : null; },
    overlay(o) {
      if (A.S.tool === 'cutter' && A.pv()) {
        if (O.shape === 'outline') {
          const pts = O.hover ? [...O.pts, [snap(O.hover[0]), snap(O.hover[1])]] : O.pts;
          for (let i = 0; i + 1 < pts.length; i++) o.lines.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
          for (const q of O.pts) o.points.push(q);
        } else if (O.hover && level() && O.shape !== 'solid') {
          const spec = O.through && !wallAt(O.hover) ? null : specAt(O.hover);
          if (spec && !spec.error) {
            const rings = planRings(prismsOf(spec, frameOf(spec.origin, spec.angles)));
            (o.symbols ||= []).push({ lines: [], dashed: rings.flatMap(ringLines) });
            o.hud = { p: spec.at, text: spec.shape === 'cylinder' ? t('hud.round', { d: L(spec.diameter), l: L(spec.height) }) : t('hud.box', { w: L(spec.width), d: L(spec.depth), h: L(spec.height) }) };
          }
        }
        return;
      }
      const c = !hidden && A.S.tool === 'select' && A.pv() ? picked() : null;
      if (!c) return;
      for (const g of grips(c)) (o.grips ||= []).push({ p: [g.p[0], g.p[1]], kind: g.kind === 'move' ? 'mid' : 'end' });
      if (O.drag?.c.guid === c.guid && O.drag.ch && c.shape === 'solid') {
        const { moveBy = [0, 0, 0], turnBy = 0 } = O.drag.ch, mid = O.drag.centre, ca = Math.cos(turnBy * D2R), sa = Math.sin(turnBy * D2R);
        const to = (x, y) => [mid[0] + (x - mid[0]) * ca - (y - mid[1]) * sa + moveBy[0], mid[1] + (x - mid[0]) * sa + (y - mid[1]) * ca + moveBy[1]];
        (o.symbols ||= []).push({ lines: [], dashed: ghostLines(prismsOf(c, frameHere(W(), c))).map(([a, b, d, e]) => [...to(a, b), ...to(d, e)]) });
      } else if (O.drag?.c.guid === c.guid && O.drag.ch) {
        const w = W(), next = { ...c, ...O.drag.ch };
        const rings = planRings(prismsOf(next, frameHere(w, next)));
        (o.symbols ||= []).push({ lines: [], dashed: rings.flatMap(ringLines) });
      }
    },
    down(p) {
      if (hidden || A.S.tool !== 'select' || !A.pv()) return false;
      const c = picked();
      if (!c) return false;
      const all = grips(c), reach = A.pv().pxToMm(9);
      const far = (g) => Math.hypot(p[0] - g.p[0], p[1] - g.p[1]);
      const grip = all.filter((g) => far(g) <= reach).sort((a, b) => far(a) - far(b))[0];   // the nearest; in the middle the move grip
      if (!grip) return false;
      O.drag = { c, grip, centre: all[0].p, from: p, ch: null };
      return true;
    },
    drag(p) { if (O.drag) O.drag.ch = dragged(O.drag, p); },
    up(p, e, { moved, cancel }) {
      const d = O.drag;
      O.drag = null;
      if (!d || cancel || moved <= 4 || !d.ch) { if (d && A.S.on) A.buildScene(); return; }
      change(d.c.guid, d.ch, d.grip.kind === 'move' || d.grip.kind === 'turn' ? 'moved' : 'changed');
    },
    props(items, kit) {
      if (items.length !== 1 || items[0].kind !== 'cutter') return null;
      const c = list().find((x) => x.guid === items[0].guid);
      if (!c) return null;
      const { field, lenInput, select, button, rows } = kit;
      const run = (ch) => change(c.guid, ch);
      const keep = (ch) => run({ ...ch, origin: turnedOrigin(c, ch) });
      field(t('shape'), el('span', { 'data-mp-cshape': '' }, t('shape.' + c.shape)));
      if (c.shape === 'solid') solidProps(c, kit, run);
      else {
      if (c.shape === 'box') { field(t('width'), lenInput(c.width, 'data-mp-cwidth', (mm) => run({ width: mm }))); field(t('depth'), lenInput(c.depth, 'data-mp-cdepth', (mm) => run({ depth: mm }))); }
      if (c.shape === 'cylinder') field(t('diameter'), lenInput(c.diameter, 'data-mp-cdiameter', (mm) => run({ diameter: mm })));
      field(t(c.shape === 'cylinder' ? 'length' : 'height'), lenInput(c.height, 'data-mp-cheight', (mm) => run({ height: mm })));
      field(t('x'), lenInput(c.origin[0], 'data-mp-cx', (mm) => run({ origin: [mm, c.origin[1], c.origin[2]] }), { any: true }));
      field(t('y'), lenInput(c.origin[1], 'data-mp-cy', (mm) => run({ origin: [c.origin[0], mm, c.origin[2]] }), { any: true }));
      const lying = c.shape === 'cylinder' && Math.abs(Math.cos(c.angles[0] * D2R) * Math.cos(c.angles[1] * D2R)) < 0.5;   // its height is that of its axis
      field(t(lying ? 'axisz' : 'base'), lenInput(c.origin[2], 'data-mp-cz', (mm) => run({ origin: [c.origin[0], c.origin[1], mm] }), { any: true }));
      for (const [k, i] of [['turn', 2], ['tiltx', 0], ['tilty', 1]]) {
        const inp = el('input', { type: 'text', className: 'bc-input bc-num', size: 6, value: String(Math.round(c.angles[i] * 100) / 100), ['data-mp-c' + k]: '', 'aria-label': t(k) });
        inp.addEventListener('change', () => { const v = parseFloat(String(inp.value).replace(',', '.')); if (!Number.isFinite(v)) { inp.value = inp.defaultValue; return; } const angles = c.angles.slice(); angles[i] = v; keep({ angles }); });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
        field(t(k), inp);
      }
      }
      let w = null, touches = [], names = new Map();
      try {
        w = W();
        touches = touchedBy(w, { ...c, targets: 'all' });
        const cands = candidatesOf(w);
        for (const e of cands) if (!names.has(e.guid)) names.set(e.guid, nameOf(w, e));
      } catch (e) { console.error(e); }
      // MW.1522: the modes for masses, walls and floors; a roof or ceiling takes Cut only and the note says so
      const joins = (e) => JOINABLE.includes(e.kind) && !e.curved, keeping = c.mode === 'keep';
      if (c.mode !== 'cut' || touches.some(joins) || c.massChanges.length) {
        field(t('mode.label'), select(MODES.map((m) => [m, t('mode.' + m)]), c.mode, 'data-mp-cmode', (v) => {
          if (v !== 'keep' || c.targets !== 'all') { run({ mode: v }); return; }
          // Keep inside trims what is ticked and nothing else: masses stay ticked, a wall or floor waits for its tick
          const masses = [...new Set(touches.filter((e) => e.kind === 'mass').map((e) => e.guid))];
          run({ mode: v, targets: masses.length ? masses : [NONE] });
        }));
      }
      if (c.mode !== 'cut' || touches.length) rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-cmodenote': '' }, t('mode.note.all')));
      if (c.mode === 'add') layerRow(w, c, touches, names, { field, select }, run);
      const targetsList = select([['all', t('targets.all')], ['picked', t('targets.picked')]], c.targets === 'all' ? 'all' : 'picked', 'data-mp-ctargets', (v) => {
        const guids = [...new Set(touches.map((e) => e.guid))];
        if (v === 'all') run({ targets: 'all' });
        else if (guids.length) run({ targets: guids });
        else say(t('cutsnone'), true);
      });
      if (keeping && touches.some((e) => e.kind !== 'mass')) { targetsList.disabled = true; targetsList.value = 'picked'; }
      field(t('targets'), targetsList);
      if (targetsList.disabled) rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-ckeepwhy': '' }, t('targets.keepwhy')));
      // one row for every element it touches (a roof once): tick = it may be cut; what it takes out
      const took = new Map(), change1 = new Map(c.massChanges.map((m) => [m.guid, m.delta]));
      const hostGuid = new Map(touches.map((e) => [e.id, e.guid]));
      for (const o of c.openings) { const g = hostGuid.get(o.host) || o.element; took.set(g, (took.get(g) || 0) + o.volume); }
      const guids = [...new Set([...touches.map((e) => e.guid), ...took.keys(), ...change1.keys(), ...c.openings.map((o) => o.element)])].filter(Boolean);
      const ul = el('ul', { className: 'bc-mp-list', 'data-mp-ccut': '' }, ...guids.map((g) => {
        const cb = el('input', { type: 'checkbox', checked: c.targets === 'all' || c.targets.includes(g), 'data-mp-ctarget': g });
        cb.addEventListener('change', () => {
          const now = new Set(c.targets === 'all' ? guids : c.targets);
          now.delete(NONE);
          if (cb.checked) now.add(g); else now.delete(g);
          if (!now.size && keeping) now.add(NONE);
          if (!now.size) { say(t('targets.one'), true); cb.checked = true; return; }
          run({ targets: [...now] });
        });
        const e = touches.find((x) => x.guid === g);
        const why = !c.failed.includes(g) || !e ? '' : e.curved && c.mode !== 'cut' ? t('refuse.curved') : c.mode !== 'cut' && !JOINABLE.includes(e.kind) ? t(e.kind === 'roof' ? 'refuse.roof' : 'refuse.ceiling') : keeping && e.kind !== 'mass' ? t('refuse.outside') : '';
        const grows = c.openings.filter((o) => o.added && (hostGuid.get(o.host) || o.element) === g).reduce((s, o) => s + o.volume, 0);
        const what = why || (c.failed.includes(g) ? t('el.failed') : grows > 0 ? t('adds', { v: fmtVol(grows) }) : change1.has(g) ? t(change1.get(g) < 0 ? 'takes' : 'adds', { v: fmtVol(Math.abs(change1.get(g))) }) : took.has(g) ? t('takes', { v: fmtVol(took.get(g)) }) : t('el.not'));
        if (keeping && c.targets === 'all' && e?.kind !== 'mass') cb.checked = false;   // "everything it touches" trims no wall or floor
        return el('li', {}, el('label', {}, cb, ' ' + (names.get(g) || g) + ':'), ' ', el('span', { 'data-mp-cvol': g }, what));
      }));
      rows.push(el('dt', { className: 'bc-mp-wide' }, t('elements')), el('dd', { className: 'bc-mp-wide' }, guids.length ? ul : el('span', { 'data-mp-cnone': '' }, t('cutsnone'))));
      if (c.failed.length) rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-err', 'data-mp-cfailed': '' }, t('failed', { n: c.failed.length })));
      rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide' }, button(t(hidden ? 'show' : 'hide'), 'data-mp-cshow', () => setHidden(!hidden))));
      return { title: t('name') };
    },
    remove(items) { return removeCuttersOp(items.filter((x) => x.kind === 'cutter').map((x) => x.guid)); },
  };
  A = modelUi.extend(ext);
  makeRow();
  for (const b of A.root.querySelectorAll('[data-cutter-show]')) b.addEventListener('click', () => setHidden(!hidden));
  const EV = typeof window !== 'undefined' ? window.bimcraftElevEdit : null;
  if (EV) elevationGhosts(EV);
  /** The dashed outline in the on-screen elevations and sections (elev-edit-ui.js); sheets and prints never draw it. */
  function elevationGhosts(E) {
    const NS = 'http://www.w3.org/2000/svg';
    const K = E.plug({
      draw({ g, Y }) {
        const F = K.R.F;
        if (hidden || !F || !F.right || F.storey === null || F.storey === undefined) return;
        const w = W(), I = inv4(w.storeyWorld(F.storey)), ex = [F.right[0], F.right[1], 0];
        for (const c of list()) {
          const prisms = prismsOf(c, mul4(I, cutterFrame(w, c)));
          const add = (pts, close) => {
            const path = document.createElementNS(NS, 'path');
            path.setAttribute('d', 'M' + pts.map(([x, z]) => x + ' ' + Y(z)).join('L') + (close ? 'Z' : ''));
            path.setAttribute('data-ev-cutter', c.guid);
            path.setAttribute('style', 'fill:none;stroke:var(--action);stroke-width:1;stroke-dasharray:6 4;vector-effect:non-scaling-stroke;pointer-events:none');
            g.append(path);
          };
          for (const pr of prisms) {
            let ring = [];
            if (pr.solid) {   // the cut's outlines on a section, its edges beyond and in elevations
              const cutRings = F.kind === 'section' ? outlinesOf(pr, [F.o[0], F.o[1], 0], [F.dir[0], F.dir[1], 0], ex, EZ) : [];
              for (const r of cutRings) add(r, true);
              if (cutRings.length) continue;
              if (F.kind === 'section') {
                const d = pr.bottom.map((q) => (q[0] - F.o[0]) * F.dir[0] + (q[1] - F.o[1]) * F.dir[1]);
                if (!(Math.max(...d) >= 0 && (!(F.depth > 0) || Math.min(...d) <= F.depth))) continue;
              } else if (F.kind !== 'elevation') continue;
              const lines = featureEdges(pr.tris);
              if (lines.length > 4000) add(shadow(pr, ex, EZ), true);
              else for (const [a, b] of lines) add([a, b].map((q) => [q[0] * ex[0] + q[1] * ex[1], q[2]]), false);
              continue;
            }
            if (F.kind === 'section') {
              const n = [F.dir[0], F.dir[1], 0], o = [F.o[0], F.o[1], 0];
              ring = slice(pr, o, n, ex, EZ);
              if (!ring.length) {   // beyond the cut, within the view's depth
                const d = [...pr.bottom, ...pr.top].map((q) => (q[0] - F.o[0]) * F.dir[0] + (q[1] - F.o[1]) * F.dir[1]);
                if (Math.max(...d) >= 0 && (!(F.depth > 0) || Math.min(...d) <= F.depth)) ring = shadow(pr, ex, EZ);
              }
            } else if (F.kind === 'elevation') ring = shadow(pr, ex, EZ);
            if (ring.length >= 3) add(ring, true);
          }
        }
      },
    });
  }
  if (typeof window !== 'undefined') window.bimcraftCutters = { state: O, api: A, list, draw3d, ghostAt, setHidden, hidden: () => hidden };   // for tests
  return { ext };
}
