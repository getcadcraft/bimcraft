/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cutters-ui.js — the Cutting solid tool (MW.375). mountCutters(modelUi) adds, as an extension (modelUi.extend, as niche-ui.js does):
 *   tool "cutter" ([data-mtool="cutter"]; command word CUTTER): an options row with the preset (free solid, round sleeve,
 *   rectangular sleeve), the shape (box, cylinder, extruded outline), typed sizes, base height and Through; a click in the plan on
 *   a wall, a floor or open ground places it, so does a click on a face in the 3D view; an outline is clicked point by point.
 *   The ghost: see-through in 3D, a dashed outline on plans and in the on-screen elevations and sections; never printed. Picked by
 *   clicking it (plan or 3D); grips move it, turn it and change its sizes; Delete removes it and what it cut is whole again.
 *   Properties: sizes, place, turn and two tilts, mode (masses), which elements it cuts, what it takes out of each, what failed.
 *   "Cutting solids" switch ([data-cutter-show]): shows or hides the ghosts (a setting of this browser); the cuts stay.
 * The model is cutters-model.js; the flat geometry cutters-shape.js; the walls' drawn plan loses the slice here (scene()).
 */
import { el } from './ui-util.js';
import { fmtLen, parseLen, isMetric } from './model-units.js';
import { ModelWriter } from './model-write.js';
import { inv4, mul4, apply4, val } from './ifc-util.js';
import { readCutters, cutterFrame, candidatesOf, touchedBy, worldPoints, frameOf, sleeveSize, SLEEVE_CLEARANCE, MODES } from './cutters-model.js';
import { prismsOf, slice, shadow, hull, cutFlat, cutPaths, outlineOf } from './cutters-shape.js';
import { placeCutterOp, changeCutterOp, removeCuttersOp } from './spaces-ops.js';
import { readRuns, sectionOf } from './mep-model.js';
import { wallPlanEdges } from './wall-plan-graphics.js';
import { hatchSegments } from './drafting.js';
import { patSegments, patScale } from './hatch-patterns.js';
import { pointInRing } from './geom2d.js';

const HIDE_KEY = 'bimcraft.cutters.hide';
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
    try { out = readCutters(W()); } catch (e) { console.error(e); }
    memo = { ed, file, version, out };
    return out;
  }
  const byKey = (key) => list().find((c) => A.kb() + c.id === key) || null;
  const picked = () => { const keys = A.selectedKeys(); return keys.length === 1 ? byKey(keys[0]) : null; };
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
        if (Number.isFinite(mm) && (any || (zero ? mm >= 0 : mm > 0))) O[key] = mm; else say(A.t('model.err.length'), true);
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
      sel('data-cutter-shape', t('shape'), [['box', t('shape.box')], ['cylinder', t('shape.cylinder')], ['outline', t('shape.outline')]], (v) => { O.shape = v; O.preset = 'free'; O.pts = []; }),
      len('width', 'data-cutter-width', t('width')), len('depth', 'data-cutter-depth', t('depth')), len('height', 'data-cutter-height', t('height')),
      len('diameter', 'data-cutter-diameter', t('diameter')), len('length', 'data-cutter-length', t('length')), len('base', 'data-cutter-base', t('base'), { any: true }),
      len('clearance', 'data-cutter-clearance', t('clearance'), { zero: true }),
      el('label', { className: 'bc-mb-field' }, through, el('span', {}, ' ' + t('through')))));
    syncRow();
  }
  function syncRow() {
    const row = A.root.querySelector('[data-mopts="cutter"]');
    if (!row) return;
    const s = O.shape, sleeve = O.preset !== 'free';
    const show = { width: s === 'box', depth: s === 'box', height: (s === 'box' || s === 'outline') && !(O.through && s === 'outline'), diameter: s === 'cylinder', length: s === 'cylinder' && !O.through, base: true, clearance: sleeve };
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
  function ghostSymbol(c, prisms) {
    const rings = planRings(prisms);
    if (!rings.length) return null;
    const all = hull(rings.flat());
    return { key: A.kb() + c.id, guid: c.guid, ghost: true, lines: [], dashed: rings.flatMap(ringLines), poly: all };
  }
  /** The walls' drawn pieces, layers and layer lines less the slice of every solid that cuts them at the plan's cut height. */
  function cutWalls(scene, w) {
    const holesOf = new Map();
    for (const c of list()) {
      if (!c.openings.length) continue;
      const holes = prismsOf(c, frameHere(w, c)).map((pr) => slice(pr, [0, 0, scene.cutZ], EZ, EX, EY)).filter((r) => r.length >= 3);
      if (!holes.length) continue;
      for (const o of c.openings) { const k = A.kb() + o.host; if (!holesOf.has(k)) holesOf.set(k, []); holesOf.get(k).push(...holes); }
    }
    if (!holesOf.size) return;
    const hatch = (p, l) => (l.patternLines ? patSegments(p, [], l.patternLines, patScale(l.patternLines, scene.scale || 50)) : ['diagonal', 'crosshatch'].includes(l.fill) ? hatchSegments(p, [], l.fill === 'crosshatch' ? 'cross' : 'diagonal', (scene.scale || 50) / 75) : []);
    let changed = false;
    scene.walls = scene.walls.map((row) => {
      const holes = holesOf.get(row.key);
      if (!holes || !row.pieces) return row;
      changed = true;
      const out = { ...row, pieces: cutFlat(row.pieces, holes) };
      if (row.layers) {
        out.layers = row.layers.map((l) => { const polys = cutFlat(l.polys, holes); return { ...l, polys, hatch: l.hatch?.length ? polys.flatMap((p) => hatch(p, l)) : [] }; });
        out.boundaries = (row.boundaries || []).map((b) => ({ ...b, paths: cutPaths(b.paths || [], holes) }));
      }
      return out;
    });
    if (changed && scene.wallEdges) scene.wallEdges = wallPlanEdges(scene.walls);
  }

  /** The edge of a hole or recess in a floor of this level: the plan draws no floor surface, so the cut's own outline is drawn
   *  (a plain line that prints, unlike the ghost). */
  function floorEdges(scene, w) {
    const I = inv4(w.storeyWorld(A.S.level)), tops = new Map();
    const topOf = (id) => {
      if (!tops.has(id)) { const zs = worldPoints(w, id).map((q) => apply4(I, q[0], q[1], q[2])[2]); tops.set(id, zs.length ? Math.max(...zs) : null); }
      return tops.get(id);
    };
    const floors = new Set(candidatesOf(w).filter((e) => e.kind === 'floor' || e.kind === 'drawnfloor').map((e) => e.id));
    for (const c of list()) {
      const lines = [];
      for (const host of new Set(c.openings.map((o) => o.host))) {
        if (!floors.has(host)) continue;
        const top = topOf(host);
        if (top === null || Math.abs(top) > 600) continue;
        for (const pr of prismsOf(c, frameHere(w, c))) { const ring = slice(pr, [0, 0, top - 1], EZ, EX, EY); if (ring.length >= 3) lines.push(...ringLines(ring)); }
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
        const n = outlineOf(c), at = (q, z) => toViewer(C, apply4(M, q[0], q[1], z));
        for (const pr of prismsOf(c, M)) {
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
        shapes3d.push({ key: A.kb() + c.id, tris });
      }
    }
    v.setOverlay('cutters', faces.length ? { faces, lines, opacity: 0.14 } : null);
    v.setOverlay('cutters-picked', selF.length ? { faces: selF, lines: selL, opacity: 0.35, onTop: true } : null);
  }
  /** Is the page point over a ghost? → its key. */
  function ghostAt(v, x, y) {
    for (const s of shapes3d) {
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
      return { origin: [c.origin[0] + T[0] * dx + T[4] * dy, c.origin[1] + T[1] * dx + T[5] * dy, c.origin[2]] };
    }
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

  const ext = {
    tools: ['cutter'],
    hint: () => (O.shape === 'outline' ? 'cutter.hint.outline' : 'cutter.hint'),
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
        } else if (O.hover && level()) {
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
      if (O.drag?.c.guid === c.guid && O.drag.ch) {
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
      let w = null, touches = [], names = new Map();
      try {
        w = W();
        touches = touchedBy(w, { ...c, targets: 'all' });
        const cands = candidatesOf(w);
        for (const e of cands) if (!names.has(e.guid)) names.set(e.guid, nameOf(w, e));
      } catch (e) { console.error(e); }
      if (c.mode !== 'cut' || touches.some((e) => e.kind === 'mass') || c.massChanges.length) {
        field(t('mode'), select(MODES.map((m) => [m, t('mode.' + m)]), c.mode, 'data-mp-cmode', (v) => run({ mode: v })));
        rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub' }, t('mode.note')));
      }
      field(t('targets'), select([['all', t('targets.all')], ['picked', t('targets.picked')]], c.targets === 'all' ? 'all' : 'picked', 'data-mp-ctargets', (v) => {
        const guids = [...new Set(touches.map((e) => e.guid))];
        if (v === 'all') run({ targets: 'all' });
        else if (guids.length) run({ targets: guids });
        else say(t('cutsnone'), true);
      }));
      // one row for every element it touches (a roof once): tick = it may be cut; what it takes out
      const took = new Map(), change1 = new Map(c.massChanges.map((m) => [m.guid, m.delta]));
      const hostGuid = new Map(touches.map((e) => [e.id, e.guid]));
      for (const o of c.openings) { const g = hostGuid.get(o.host) || o.element; took.set(g, (took.get(g) || 0) + o.volume); }
      const guids = [...new Set([...touches.map((e) => e.guid), ...took.keys(), ...change1.keys()])];
      const ul = el('ul', { className: 'bc-mp-list', 'data-mp-ccut': '' }, ...guids.map((g) => {
        const cb = el('input', { type: 'checkbox', checked: c.targets === 'all' || c.targets.includes(g), 'data-mp-ctarget': g });
        cb.addEventListener('change', () => {
          const now = new Set(c.targets === 'all' ? guids : c.targets);
          if (cb.checked) now.add(g); else now.delete(g);
          if (!now.size) { say(t('targets.one'), true); cb.checked = true; return; }
          run({ targets: [...now] });
        });
        const what = c.failed.includes(g) ? t('el.failed') : change1.has(g) ? t(change1.get(g) < 0 ? 'takes' : 'adds', { v: fmtVol(Math.abs(change1.get(g))) }) : took.has(g) ? t('takes', { v: fmtVol(took.get(g)) }) : t('el.not');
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
          for (const pr of prisms) {
            let ring = [];
            if (F.kind === 'section') {
              const n = [F.dir[0], F.dir[1], 0], o = [F.o[0], F.o[1], 0];
              ring = slice(pr, o, n, ex, EZ);
              if (!ring.length) {   // beyond the cut, within the view's depth
                const d = [...pr.bottom, ...pr.top].map((q) => (q[0] - F.o[0]) * F.dir[0] + (q[1] - F.o[1]) * F.dir[1]);
                if (Math.max(...d) >= 0 && (!(F.depth > 0) || Math.min(...d) <= F.depth)) ring = shadow(pr, ex, EZ);
              }
            } else if (F.kind === 'elevation') ring = shadow(pr, ex, EZ);
            if (ring.length < 3) continue;
            const path = document.createElementNS(NS, 'path');
            path.setAttribute('d', 'M' + ring.map(([x, z]) => x + ' ' + Y(z)).join('L') + 'Z');
            path.setAttribute('data-ev-cutter', c.guid);
            path.setAttribute('style', 'fill:none;stroke:var(--action);stroke-width:1;stroke-dasharray:6 4;vector-effect:non-scaling-stroke;pointer-events:none');
            g.append(path);
          }
        }
      },
    });
  }
  if (typeof window !== 'undefined') window.bimcraftCutters = { state: O, api: A, list, draw3d, ghostAt, setHidden, hidden: () => hidden };   // for tests
  return { ext };
}
