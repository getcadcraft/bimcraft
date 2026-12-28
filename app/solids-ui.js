/* SPDX-License-Identifier: Apache-2.0 */
/**
 * solids-ui.js — the Solid tool (MW.1658). mountSolids(modelUi) adds, as an extension (modelUi.extend, as cutters-ui.js does):
 *   tool "solid" ([data-mtool="solid"]; command word SOLID). Its options row draws an outline on the open plan (at a typed height
 *   above the level) or on the work plane (the square-on viewer); an open section or elevation has the same controls under its
 *   toolbar (window.bimcraftElevEdit.plug), with the distance of the drawing plane behind the section line (or the front of the
 *   building). Line, polyline, rectangle, circle, arc; then Extrude, or Turn and two clicks for the axis.
 *   A picked solid: Properties (depths, taper, angle, up to a face, category, material, cut, volume, Edit the outline), grips for
 *   the depths where the plan or a view sees them from the side and in 3D, and a move grip.
 *   Edit the outline: click a corner to pick it up, click where it goes; drawing a new closed outline replaces it.
 * The model is solids-model.js, the geometry solids-shape.js, the clicks solids-sketch.js.
 */
import { el } from './ui-util.js';
import { fmtLen, parseLen, isMetric, lenWhy } from './model-units.js';
import { ModelWriter } from './model-write.js';
import { inv4, apply4 } from './ifc-util.js';
import { toViewer, fromViewer } from './ifc-place.js';
import { readMaterials } from './project-materials.js';
import { readLevels } from './model-levels.js';
import { readSolids, toWorld, toLocal, faceAt, faceAlong, CATEGORIES, SOLID_PSET } from './solids-model.js';
import { candidatesOf, readCutters, worldTris } from './cutters-model.js';
import { trimHatch, hatchLoops, cutLoops } from './trim-section.js';
import { outlineRing, offsetRing, outlineProblem } from './solids-shape.js';
import { newSketch, sketchClick, sketchClose, sketchBack, sketchPreview, TOOLS } from './solids-sketch.js';
import { solidWords } from './solids-words.js';
import { placeSolidOp, changeSolidOp, moveSolidOp, removeSolidsOp } from './solids-ops.js';

const NS = 'http://www.w3.org/2000/svg';
const D2R = Math.PI / 180;

export function mountSolids(modelUi) {
  solidWords();
  // the button, beside Cutting solid in the Build menu (made here: the page's server strings do not carry these words yet)
  const after = document.querySelector('[data-mtool="cutter"]');
  if (after && !document.querySelector('[data-mtool="solid"]')) after.after(el('button', { type: 'button', className: 'bc-tool', 'data-mtool': 'solid', 'aria-pressed': 'false' }, el('i', { className: 'bi bi-box', 'aria-hidden': 'true' }), el('span', {}, 'Solid')));
  let A = null, EV = null, hooked3d = null, keep = null;
  const O = {
    where: 'plan', tool: 'polyline', base: 0, d1: 1000, d2: 0, taper: 0, angle: 360, cut: false, category: 'generic', material: '',
    offset: null, sk: newSketch(), outline: null, phase: 'draw', axis: [], hover: null, limit: null,
    ctx: null,       // { where: 'plan' | 'wp' | 'view', frame, storey } of what is being drawn
    edit: null,      // { guid, outline, held: index | null }
    face: null,      // { guid | null }: the next click picks a face (guid = the solid it is for)
    drag: null, viewOn: false,
  };
  const t = (k, v) => A.t('solid.' + k, v);
  const say = (m, bad = false) => A.host.status(m, bad);
  const L = (mm) => fmtLen(mm, A.units());
  const fmtVol = (m3) => (isMetric(A.units()) ? m3.toFixed(3) + ' m³' : (m3 * 35.3146667).toFixed(2) + ' ft³');
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const level = () => A.S.data?.levels.find((l) => l.id === A.S.level) || null;

  // ---- the solids, read once per change ----
  let memo = null, sched = null;
  function list() {
    const ed = A?.ed();
    if (!ed) return [];
    const file = ed.api.file ? ed.api.file(ed.mid) : null, version = file?.version;
    if (memo && memo.ed === ed && memo.file === file && version !== undefined && memo.version === version) return memo.out;
    let out = [];
    try { out = readSolids(W()); } catch (e) { console.error(e); }
    memo = { ed, file, version, out };
    return out;
  }
  const byKey = (key) => list().find((s) => A.kb() + s.id === key) || null;
  const picked = () => { const k = A.selectedKeys(); return k.length === 1 ? byKey(k[0]) : null; };
  const meta = (verb, extra = {}) => ({ label: t('name'), verb: A.t('model.verb.' + verb), ...extra });
  function commit(o, verb, extra) {
    let ok = true;
    A.commit(o, meta(verb, { ...extra, onError: (e, words) => { ok = false; say(e?.key ? A.t(e.key, e.fill) : words, true); } }));
    return ok;
  }
  function change(guid, ch, verb = 'changed') {
    keep = A.selectedKeys();
    const ok = commit(changeSolidOp(guid, ch), verb, { select: keep });
    if (ok) warnCut(guid);
    refreshAll();
    return ok;
  }
  /** A cut that met something it cannot cut (a curved wall) says so. */
  function warnCut(guid) {
    try {
      const c = readCutters(W()).find((x) => x.ofSolid === guid);
      if (!c?.failed.length) return;
      const cands = candidatesOf(W());
      say(t(cands.some((e) => e.curved && c.failed.includes(e.guid)) ? 'cut.curved' : 'cut.failed'), true);
    } catch (e) { console.error(e); }
  }

  // ---- what is being drawn ----
  function reset(keepTool = true) {
    O.sk = newSketch(keepTool ? O.tool : 'polyline'); O.outline = null; O.phase = 'draw'; O.axis = []; O.hover = null; O.ctx = null; O.face = null; O.limit = null;
  }
  function planContext() {
    const lv = level();
    if (!lv) return null;
    const M = W().storeyWorld(lv.id);
    return { where: 'plan', storey: lv.guid, levelId: lv.id, frame: { o: apply4(M, 0, 0, O.base), x: [M[0], M[1], M[2]], y: [M[4], M[5], M[6]], n: [M[8], M[9], M[10]] } };
  }
  const storeyGuidFor = (z) => { const lv = readLevels(W()); let best = lv[0]; for (const l of lv) if (l.elevation <= z + 0.5 && l.elevation >= best.elevation) best = l; return best?.guid; };
  const stageWords = () => {
    if (O.face) return t('hint.face');
    if (O.edit) return t(O.edit.held === null ? 'hint.edit' : 'hint.edit2');
    if (O.phase === 'closed') return t('hint.closed');
    if (O.phase === 'axis') return t(O.axis.length ? 'hint.axis2' : 'hint.axis');
    return t('hint.' + O.tool);
  };
  const hint = () => { say(stageWords()); refreshAll(); };
  /** One click at (u, v) of the plane in O.ctx. */
  function uvClick(uv, tol) {
    if (O.edit) return editClick(uv, tol);
    if (O.phase === 'axis') {
      O.axis.push(uv);
      if (O.axis.length === 2) create('turn'); else hint();
      return;
    }
    if (O.phase === 'closed') { O.phase = 'draw'; O.outline = null; }
    const done = sketchClick(O.sk, uv, tol);
    if (done) {
      if (outlineProblem(done)) { say(A.t(outlineProblem(done) === 'cross' ? 'model.err.solid.cross' : 'model.err.solid.outline'), true); O.sk = newSketch(O.tool); }
      else { O.outline = done; O.phase = 'closed'; hint(); }
    } else hint();
    refreshAll();
  }
  function finish() {
    const done = sketchClose(O.sk);
    if (!done) return false;
    if (O.edit) return replaceOutline(done);
    O.outline = done; O.phase = 'closed'; hint();
    return true;
  }
  function extrude() {
    if (!O.outline && !finish()) { say(t('need.outline'), true); return; }
    create('extrude');
  }
  function turn() {
    if (!O.outline && !finish()) { say(t('need.outline'), true); return; }
    O.phase = 'axis'; O.axis = []; hint();
  }
  /** Write the solid: the outline is measured from its first point, which becomes the element's origin. */
  function create(kind) {
    const c = O.ctx;
    if (!c || !O.outline) return;
    const [u0, v0] = O.outline[0], o = toWorld(c.frame, u0, v0);
    const outline = O.outline.map((p) => (p[2] ? [p[0] - u0, p[1] - v0, p[2]] : [p[0] - u0, p[1] - v0]));
    const spec = { kind, outline, storey: c.storey || storeyGuidFor(o[2]), frame: { o, x: c.frame.x, n: c.frame.n }, category: O.category, material: O.material, cut: O.cut };
    if (kind === 'extrude') Object.assign(spec, { d1: O.d1, d2: O.d2, taper: O.taper, limit: O.limit });
    else Object.assign(spec, { axis: [O.axis[0][0] - u0, O.axis[0][1] - v0, O.axis[1][0] - u0, O.axis[1][1] - v0], angle: O.angle });
    const before = new Set(list().map((s) => s.guid));
    if (!commit(placeSolidOp(spec), 'placed')) { O.phase = 'closed'; O.axis = []; refreshAll(); return; }
    const made = list().find((s) => !before.has(s.guid));
    const ctx = c;
    reset(); O.ctx = null;
    if (made) { say(t('made', { v: fmtVol(made.volume) })); warnCut(made.guid); }
    if (ctx.where === 'wp') window.bimcraftWorkPlane?.api.closeViewer?.();
    refreshAll();
  }

  // ---- edit the outline ----
  function startEdit(s) {
    reset();
    O.edit = { guid: s.guid, outline: s.rec.outline.map((p) => p.slice()), held: null };
    const flat = Math.abs(s.frame.n[2]) > 0.999;
    if (flat) {
      const lv = readLevels(W()).find((l) => l.guid === s.storey);
      if (lv) A.goLevel(lv.id);
      EV?.close?.();
      O.ctx = { where: 'plan', levelId: lv?.id, frame: s.frame };
      A.setTool('solid');
    } else openPlane(s.frame);
    hint();
  }
  const planeUv = (p) => [p[0], p[1]];
  function editClick(uv, tol) {
    const E = O.edit;
    if (O.sk.chain.length || O.sk.pend.length) { const d = sketchClick(O.sk, uv, tol); if (d) replaceOutline(d); else refreshAll(); return; }
    if (E.held === null) {
      let best = null;
      E.outline.forEach((p, i) => { const d = Math.hypot(p[0] - uv[0], p[1] - uv[1]); if (d <= tol * 1.5 && (!best || d < best.d)) best = { i, d }; });
      if (best) E.held = best.i;
      else { const d = sketchClick(O.sk, uv, tol); if (d) return void replaceOutline(d); }
      hint();
      return;
    }
    const next = E.outline.map((p, i) => (i === E.held ? (p[2] ? [...planeUv(uv), p[2]] : planeUv(uv)) : p));
    E.held = null;
    replaceOutline(next);
  }
  function replaceOutline(outline) {
    const E = O.edit;
    if (!change(E.guid, { outline })) { O.sk = newSketch(O.tool); refreshAll(); return false; }
    E.outline = outline.map((p) => p.slice()); O.sk = newSketch(O.tool);
    hint();
    return true;
  }
  function endEdit() { O.edit = null; reset(); window.bimcraftWorkPlane?.api.closeViewer?.(); A.setTool('select'); refreshAll(); }

  // ---- up to a face ----
  function startFace(guid = null) {
    O.face = { guid };
    if (A.S.tool !== 'solid') { const k = keep = A.selectedKeys(); A.setTool('solid'); O.face = { guid }; if (k.length) A.host.select(k); }
    hint();
  }
  /** A face for the solid (or the outline being drawn): from = a point of its plane, n = its normal. point = a 3D pick. */
  function takeFace(hostGuid, point) {
    const f = O.face, s = f?.guid ? list().find((x) => x.guid === f.guid) : null;
    let from, n;
    if (s) { const r = outlineRing(s.rec.outline); from = toWorld(s.frame, r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length); n = s.frame.n; }
    else if (O.ctx && O.outline) { const r = outlineRing(O.outline); from = toWorld(O.ctx.frame, r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length); n = O.ctx.frame.n; }
    else { say(t('need.outline'), true); O.face = null; return; }
    const w = W();
    let hit = null, guid = hostGuid;
    if (hostGuid && point) hit = faceAt(w, hostGuid, point);
    if (!hit) {
      const guids = hostGuid ? [hostGuid] : [...new Set(candidatesOf(w).filter((e) => !s || e.own !== s.guid).map((e) => e.own))];
      let best = null;
      for (const g of guids) for (const dir of [n, n.map((v) => -v)]) {
        const h = faceAlong(w, g, from, dir, { near: !!hostGuid });
        if (!h) continue;
        const d = Math.abs(h.point.reduce((a, v, k) => a + (v - from[k]) * n[k], 0)) + (dir === n ? 0 : 1e7);
        if (!best || d < best.d) best = { d, g, h };
      }
      if (best) { hit = best.h; guid = best.g; }
    }
    if (!hit) { say(A.t('model.err.solid.face'), true); return; }
    const side = hit.point.reduce((a, v, k) => a + (v - from[k]) * n[k], 0) < 0 ? -1 : 1;
    const limit = { guid, point: hit.point, normal: hit.normal, side };
    O.face = null;
    if (s) { A.setTool('select'); change(s.guid, { limit }); }
    else { O.limit = limit; say(t('face.taken')); create('extrude'); }
  }
  const guidOfKey = (key) => {
    const id = Number(key) - A.kb();   // a picked key is the model's number base plus the element's id
    try { const w = W(); return Number.isFinite(id) ? w.guidOf(id) : null; } catch (e) { return null; }
  };

  // ---- the controls (the options row, a view's row, the work plane viewer's row) ----
  const rows = new Set();
  function controls(where) {
    const num = (key, attr, label, { angle = false, any = false, zero = false } = {}) => {
      const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 6, [attr]: '', 'data-sk': key });
      i.addEventListener('change', () => {
        const v = angle ? parseFloat(String(i.value).replace(',', '.')) : parseLen(i.value, A.units());
        if (Number.isFinite(v) && (any || angle || (zero ? v >= 0 : v > 0))) O[key] = v; else say(lenWhy(A.t), true);
        if ((key === 'offset' || key === 'base') && O.ctx && !O.sk.chain.length && !O.outline) O.ctx = null;
        refreshAll();
      });
      return el('label', { className: 'bc-mb-field', 'data-sf': key }, el('span', {}, label + ' '), i);
    };
    const sel = (key, attr, label, options) => {
      const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '', 'data-sk': key, 'aria-label': label }, ...options.map(([v, l]) => el('option', { value: v }, l)));
      s.addEventListener('change', () => { O[key] = s.value; if (key === 'tool') { O.sk = newSketch(O.tool); O.outline = null; if (O.phase !== 'draw') O.phase = 'draw'; hint(); } if (key === 'where' && s.value === 'wp') { reset(); openPlane(); } refreshAll(); });
      return el('label', { className: 'bc-mb-field', 'data-sf': key }, el('span', {}, label + ' '), s);
    };
    const btn = (attr, label, fn) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', onClick: fn }, label);
    const cut = el('input', { type: 'checkbox', 'data-solid-cut': '', 'data-sk': 'cut' });
    cut.addEventListener('change', () => { O.cut = cut.checked; refreshAll(); });
    let mats = [];
    try { mats = readMaterials(W()); } catch (e) { mats = []; }
    const row = el('div', { className: where === 'plan' ? 'bc-modelbar-row' : 'bc-ev-bar', 'data-solid-row': where, ...(where === 'plan' ? { 'data-mopts': 'solid', hidden: true } : {}) },
      where === 'plan' ? sel('where', 'data-solid-where', t('where'), [['plan', t('where.plan')], ['wp', t('where.wp')]]) : null,
      sel('tool', 'data-solid-tool', t('draw'), TOOLS.map((k) => [k, t('draw.' + k)])),
      where === 'plan' ? num('base', 'data-solid-base', t('base'), { any: true }) : null,
      where === 'view' ? num('offset', 'data-solid-offset', t('offset'), { any: true }) : null,
      num('d1', 'data-solid-d1', t('d1'), { zero: true }), num('d2', 'data-solid-d2', t('d2'), { zero: true }),
      num('taper', 'data-solid-taper', t('taper'), { angle: true }), num('angle', 'data-solid-angle', t('angle'), { angle: true }),
      el('label', { className: 'bc-mb-field' }, cut, el('span', {}, ' ' + t('cut'))),
      sel('category', 'data-solid-category', t('category'), Object.keys(CATEGORIES).map((k) => [k, t('cat.' + k)])),
      sel('material', 'data-solid-material', t('material'), [['', t('material.none')], ...mats.map((m) => [m.id, m.name])]),
      btn('data-solid-face', t('face'), () => { if (!O.outline) finish(); if (!O.outline) { say(t('need.outline'), true); return; } startFace(null); }),
      btn('data-solid-extrude', t('extrude'), extrude), btn('data-solid-turn', t('turn'), turn),
      btn('data-solid-done', t('edit.done'), endEdit),
      where !== 'plan' ? el('span', { className: 'bc-muted', 'data-solid-hint': '', 'aria-live': 'polite' }) : null);
    rows.add(row);
    syncRow(row);
    return row;
  }
  function syncRow(row) {
    const val = { offset: O.offset === null ? '' : L(O.offset), base: L(O.base), d1: L(O.d1), d2: L(O.d2), taper: String(O.taper), angle: String(O.angle) };
    for (const i of row.querySelectorAll('[data-sk]')) {
      const k = i.dataset.sk;
      if (i.type === 'checkbox') i.checked = O.cut;
      else if (document.activeElement !== i) i.value = k in val ? val[k] : O[k];
    }
    const done = row.querySelector('[data-solid-done]'); if (done) done.hidden = !O.edit;
    for (const a of ['data-solid-extrude', 'data-solid-turn', 'data-solid-face']) { const b = row.querySelector('[' + a + ']'); if (b) b.hidden = !!O.edit; }
    const h = row.querySelector('[data-solid-hint]'); if (h) h.textContent = stageWords();
  }
  let refreshing = false;
  function refreshAll() {
    if (refreshing || !A) return;
    refreshing = true;
    try {
      for (const r of rows) { if (!r.isConnected && r.dataset.solidRow !== 'view') rows.delete(r); else syncRow(r); }
      if (A.S.on && A.pv()) A.drawOverlay();
      EV?.draw?.();
      draw3d();
    } finally { refreshing = false; }
  }
  function makeRow() {
    const bar = A.root.querySelector('[data-mopts="wall"]')?.parentElement;
    if (!bar) return;
    bar.querySelector('[data-mopts="solid"]')?.remove();
    const row = controls('plan');
    row.hidden = false;   // the tool's rows were shown before this one was made
    bar.append(row);
  }

  // ---- the work plane viewer ----
  function openPlane(frame = null) {
    const wp = window.bimcraftWorkPlane?.api;
    if (!wp?.sketch) return;
    const F = frame || wp.plane()?.frame || { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] };
    O.ctx = { where: 'wp', frame: F };
    const row = controls('wp');
    wp.sketch({
      frame: F, panel: row,
      click: (uv) => { O.ctx ||= { where: 'wp', frame: F }; uvClick(uv, 120); },
      hover: (uv) => { O.hover = uv; },
      enter: () => finish(),
      draw: (g, path, vb) => {
        const add = (pts, attr) => { if (pts.length < 2) return; const n = document.createElementNS(NS, 'path'); n.setAttribute('class', 'wv-ghost'); n.setAttribute(attr, ''); n.setAttribute('d', path(pts, false)); g.append(n); };
        const dot = (p, held) => { const n = document.createElementNS(NS, 'circle'); n.setAttribute('class', 'wv-ghost'); n.setAttribute('data-solid-vertex', held ? 'held' : ''); n.setAttribute('cx', p[0]); n.setAttribute('cy', -p[1]); n.setAttribute('r', vb[2] / (held ? 110 : 200)); g.append(n); };
        for (const s of sketches()) add(s, 'data-solid-sketch');
        if (O.edit) O.edit.outline.forEach((p, i) => dot(p, i === O.edit.held));
      },
      closed: () => { if (O.ctx?.where === 'wp') { O.edit = null; reset(); } rows.delete(row); refreshAll(); },
    });
    hint();
  }
  /** The lines being drawn, in plane coordinates: the outline (or the one edited), the sketch and the axis. */
  function sketches() {
    const out = [];
    const ring = (o) => { const r = outlineRing(o); return [...r, r[0]]; };
    if (O.edit) out.push(ring(O.edit.held === null || !O.hover ? O.edit.outline : O.edit.outline.map((p, i) => (i === O.edit.held ? [O.hover[0], O.hover[1], p[2] || 0] : p))));
    if (O.outline) out.push(ring(O.outline));
    const pv = sketchPreview(O.sk, O.hover);
    if (pv.length > 1) out.push(pv);
    if (O.phase === 'axis' && O.axis.length) out.push([O.axis[0], O.hover || O.axis[0]]);
    return out;
  }

  // ---- sections and elevations ----
  const vdot = (a, b) => a[0] * b[0] + a[1] * b[1];
  function viewFrame(F) {
    if (O.offset === null) O.offset = 0;
    if (F.kind === 'elevation' && !O.offsetSet) {
      let front = Infinity;
      for (const w of A.S.data?.walls || []) for (const q of [w.a, w.b]) front = Math.min(front, vdot(q, F.dir) - (w.t || 0) / 2);
      O.offset = Number.isFinite(front) ? Math.round(front) : 0; O.offsetSet = true;
    }
    const k = F.kind === 'elevation' ? 0 : 1;
    const o = [F.o[0] * k + F.dir[0] * O.offset, F.o[1] * k + F.dir[1] * O.offset, F.base];
    return { o, x: [F.right[0], F.right[1], 0], y: [0, 0, 1], n: [-F.dir[0], -F.dir[1], 0] };
  }
  /** View coordinates (x along the view, y above its base) ↔ the drawing plane's (u, v). */
  const uvOfView = (F, f, p) => [p[0] - vdot(f.o, F.right), p[1]];
  const viewOfWorld = (F, q) => [vdot(q, F.right), q[2] - F.base];
  function viewSnap(F, p) {
    const tol = 120, xs = [], ys = [];
    const it = EV.R.items;
    for (const w of it?.walls || []) { xs.push(w.x0, w.x1); ys.push(w.y0, w.y1); }
    for (const l of it?.levels || []) ys.push(l.y);
    const near = (v, list0) => { let b = null; for (const c of list0) if (Math.abs(c - v) <= tol && (b === null || Math.abs(c - v) < Math.abs(b - v))) b = c; return b ?? Math.round(v / 10) * 10; };
    return [near(p[0], xs), near(p[1], ys)];
  }
  function plugView() {
    const E = window.bimcraftElevEdit;
    if (!E?.plug || EV) return;
    let panel = null;
    const K = E.plug({
      buttons: ({ setTool, icon }) => [el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-tool': 'solid', 'aria-pressed': 'false', onClick: () => { O.viewOn = !O.viewOn; O.offsetSet = false; O.offset = null; reset(); setTool(O.viewOn ? 'solid' : 'select'); if (panel) panel.hidden = !O.viewOn; if (O.viewOn) hint(); } }, icon('bi-box'), ' ' + t('name'))],
      panel: () => { O.viewOn = false; O.offsetSet = false; O.offset = null; for (const r of rows) if (r.dataset.solidRow === 'view') rows.delete(r); panel = controls('view'); panel.hidden = true; return panel; },
      tool: () => {},
      down(p) {
        const F = K.R.F;
        if (!F?.right || !F.dir) return false;
        if (K.R.tool === 'solid' && O.viewOn) {
          const f = viewFrame(F);
          if (O.face) { say(t('face.use3d'), true); return true; }
          O.ctx = { where: 'view', frame: f };
          uvClick(uvOfView(F, f, viewSnap(F, p)), 150);
          return true;
        }
        if (K.R.tool !== 'select') return false;
        const s = picked();
        if (s) {
          const g = viewGrips(F, s).find((x) => Math.hypot(x.p[0] - p[0], x.p[1] - p[1]) <= 150);
          if (g) { O.drag = { s, g, from: p, at: p, view: F }; return true; }
        }
        const hit = [...list()].reverse().find((x) => inside(p, viewHull(F, x)));
        if (!hit) return false;
        A.host.select([A.kb() + hit.id]); A.renderProps(); E.draw();
        return true;
      },
      move(p) {
        const F = K.R.F;
        if (O.drag?.view) { O.drag.at = p; E.draw(); return true; }
        if (K.R.tool === 'solid' && O.viewOn && F && (O.sk.chain.length || O.sk.pend.length || O.phase === 'axis')) { O.hover = uvOfView(F, viewFrame(F), viewSnap(F, p)); E.draw(); return true; }
        return false;
      },
      up() {
        const d = O.drag;
        if (!d?.view) return false;
        O.drag = null;
        dropGrip(d, [d.at[0] - d.from[0], d.at[1] - d.from[1]], d.view);
        return true;
      },
      dblclick() { return K.R.tool === 'solid' && finish(); },
      escape() { if (K.R.tool !== 'solid') return false; if (O.sk.chain.length || O.sk.pend.length || O.outline) { reset(); refreshAll(); return true; } O.viewOn = false; if (panel) panel.hidden = true; return false; },
      draw({ g, Y }) {
        const F = K.R.F;
        if (!F?.right || !F.dir) return;
        if (panel && K.R.tool !== 'solid' && O.viewOn) { O.viewOn = false; panel.hidden = true; }
        const path = (pts, attr, style) => { if (pts.length < 2) return; const n = document.createElementNS(NS, 'path'); n.setAttribute('d', 'M' + pts.map(([x, y]) => x + ' ' + Y(y)).join('L')); n.setAttribute(attr, ''); n.setAttribute('style', 'fill:none;stroke:var(--action);stroke-width:' + (style || 1.5) + ';vector-effect:non-scaling-stroke;pointer-events:none'); g.append(n); };
        if (O.viewOn) {
          const f = viewFrame(F), dx = vdot(f.o, F.right);
          for (const s of sketches()) path(s.map((q) => [q[0] + dx, q[1]]), 'data-solid-sketch');
        }
        const s = picked();
        if (!s) return;
        path([...viewHull(F, s), viewHull(F, s)[0]], 'data-solid-evsel', 2);
        for (const gr of viewGrips(F, s)) {
          const moved = O.drag?.g.kind === gr.kind ? [gr.p[0] + O.drag.at[0] - O.drag.from[0], gr.p[1] + O.drag.at[1] - O.drag.from[1]] : gr.p;
          const c = document.createElementNS(NS, 'circle');
          c.setAttribute('cx', moved[0]); c.setAttribute('cy', Y(moved[1])); c.setAttribute('r', 90); c.setAttribute('data-solid-evgrip', gr.kind);
          c.setAttribute('style', 'fill:var(--action);stroke:none;pointer-events:none');
          g.append(c);
        }
      },
    });
    EV = { R: K.R, draw: () => { if (K.R.dlg) K.draw(); }, close: () => E.close() };
  }
  /** The solid's points in the world: its outline at both ends (or at the steps of the turn). */
  function cage(s) {
    const r = outlineRing(s.rec.outline), rings = [];
    if (s.rec.kind === 'extrude') {
      const k = Math.tan((s.rec.taper || 0) * D2R);
      for (const z of s.rec.taper && s.rec.d1 > 0 && s.rec.d2 > 0 ? [-s.rec.d2, 0, s.rec.d1] : [-s.rec.d2, s.rec.d1]) rings.push((offsetRing(r, Math.abs(z) * k) || r).map((p) => toWorld(s.frame, p[0], p[1], z)));
    } else {
      const [u0, v0, u1, v1] = s.rec.axis, L0 = Math.hypot(u1 - u0, v1 - v0), ax = [(u1 - u0) / L0, (v1 - v0) / L0], steps = Math.max(2, Math.ceil(s.rec.angle / 15));
      for (let i = 0; i <= steps; i++) {
        const a = s.rec.angle * D2R * i / steps, c = Math.cos(a), sn = Math.sin(a);
        rings.push(r.map((p) => { const d = [p[0] - u0, p[1] - v0], along = d[0] * ax[0] + d[1] * ax[1], off = ax[0] * d[1] - ax[1] * d[0]; return toWorld(s.frame, u0 + ax[0] * along - ax[1] * off * c, v0 + ax[1] * along + ax[0] * off * c, off * sn); }));
      }
    }
    return rings;
  }
  const hullOf = (pts) => {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (l) => { const h = []; for (const q of l) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (q[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (q[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
    return p.length < 3 ? p : [...half(p), ...half(p.slice().reverse())];
  };
  const viewHull = (F, s) => hullOf(cage(s).flat().map((q) => viewOfWorld(F, q)));
  const inside = (p, ring) => { let in0 = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) in0 = !in0; } return in0; };
  const centreOf = (s, z) => { const r = outlineRing(s.rec.outline); return toWorld(s.frame, r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length, z); };
  const ends = (s) => (s.rec.kind === 'extrude' ? [['d1', centreOf(s, s.rec.d1)], ['d2', centreOf(s, -s.rec.d2)]] : []);
  function viewGrips(F, s) {
    const square = Math.abs(vdot(s.frame.n, F.dir)) < 0.1;   // the view sees the depth from the side
    const pts = cage(s).flat().map((q) => viewOfWorld(F, q)), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const out = [{ kind: 'move', p: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] }];
    if (square) for (const [kind, q] of ends(s)) out.push({ kind, p: viewOfWorld(F, q) });
    return out;
  }
  function dropGrip(d, delta, F) {
    if (Math.hypot(...delta) < 5) { EV.draw(); return; }
    const world = [F.right[0] * delta[0], F.right[1] * delta[0], delta[1]];
    if (d.g.kind === 'move') { keep = A.selectedKeys(); commit(moveSolidOp(d.s.guid, world.map((v) => Math.round(v))), 'moved', { select: keep }); warnCut(d.s.guid); refreshAll(); return; }
    depthBy(d.s, d.g.kind, world.reduce((a, v, k) => a + v * d.s.frame.n[k], 0));
  }
  function depthBy(s, kind, along) {
    const v = Math.max(0, Math.round((s.rec[kind] + (kind === 'd1' ? along : -along)) / 10) * 10);
    change(s.guid, { [kind]: v });
  }

  // ---- the plan ----
  const planOfWorld = (q) => { const p = apply4(inv4(W().storeyWorld(A.S.level)), q[0], q[1], q[2]); return [p[0], p[1]]; };
  const uvOfPlan = (frame, p) => { const M = W().storeyWorld(A.S.level), q = apply4(M, p[0], p[1], 0), r = toLocal(frame, [q[0], q[1], frame.o[2]]); return [r[0], r[1]]; };
  const planGrips = (s) => {
    const all = cage(s).flat().map(planOfWorld), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    const out = [{ kind: 'move', p: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] }];
    if (Math.abs(s.frame.n[2]) < 0.1) for (const [kind, q] of ends(s)) out.push({ kind, p: planOfWorld(q) });
    return out;
  };
  /** A solid with a material that the plan's cut height passes through: its cut face hatched by that material (a wall gets this from its layers). */
  function hatchPlan(sc) {
    if (!sc || !A.ed()) return;
    const range = A.viewRange?.(), shown = list().filter((s) => !s.rec.cut && s.rec.material);
    if (!range || !shown.length || [...(range.hiddenClasses || [])].some((c) => /^ifcbuildingelementproxy$/i.test(c))) return;
    const w = W(), z = w.storeyWorld(A.S.level)[14] + range.cut, names = new Map(readMaterials(w).map((m) => [m.id, m.name]));
    const items = [];
    for (const s of shown) {
      const loops = cutLoops(worldTris(w, s.id), z).map((l) => l.map(planOfWorld));
      if (!loops.length) continue;
      const h = trimHatch(names.get(s.rec.material) || s.rec.material, 'solid');
      items.push({ key: A.kb() + s.id, kind: 'hatch', noEdge: true, rings: loops, segs: hatchLoops(loops, h.pattern, (range.scale || 50) / h.per) });
    }
    if (items.length) sc.drafting = [...(sc.drafting || []), ...items];
  }
  const snapP = (p, e) => { const prev = O.sk.chain.at(-1); const from = prev && O.ctx?.where === 'plan' ? planOfWorld(toWorld(O.ctx.frame, prev[0], prev[1])) : null; const q = A.snapFrom(p, e, from); return q?.p || q || p; };

  // ---- 3D ----
  function draw3d() {
    const v = A?.host.viewer?.(), ed = A?.ed();
    if (!v?.setOverlay) return;
    hook3d(v);
    if (!ed) { v.setOverlay('solids', null); return; }
    const C = ed.api.GetCoordinationMatrix(ed.mid), V = (q) => toViewer(C, q), lines = [], faces = [];
    const loop = (pts, close = true) => { for (let i = 0; i + (close ? 0 : 1) < pts.length; i++) lines.push([V(pts[i]), V(pts[(i + 1) % pts.length])]); };
    const cageLines = (s) => { const rings = cage(s); for (const r of rings) loop(r); for (let i = 0; i < rings[0].length; i += Math.max(1, Math.floor(rings[0].length / 12))) loop(rings.map((r) => r[i]), false); };
    if (O.ctx && (O.outline || O.sk.chain.length)) {
      if (O.outline) { const rec = { kind: 'extrude', outline: O.outline, d1: O.d1, d2: O.d2, taper: O.taper }; try { cageLines({ frame: O.ctx.frame, rec }); } catch (e) { /* a taper too large: the outline alone */ loop(outlineRing(O.outline).map((p) => toWorld(O.ctx.frame, p[0], p[1]))); } }
      else loop(sketchPreview(O.sk, null).map((p) => toWorld(O.ctx.frame, p[0], p[1])), false);
    }
    const s = picked();
    if (s) {
      cageLines(s);
      for (const [, q] of ends(s)) {
        const k = 90, P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((d) => V(q.map((x, i) => x + d[i] * k)));
        const tri = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
        faces.push(new Float32Array(tri.flatMap((f) => f.flatMap((i) => P[i]))));
      }
    }
    v.setOverlay('solids', lines.length ? { lines, faces, opacity: 0.85, onTop: true } : null);
  }
  function hook3d(v) {
    if (hooked3d === v.canvas || !v.canvas) return;
    hooked3d = v.canvas;
    let down = null, grip = null;
    const C = () => A.ed().api.GetCoordinationMatrix(A.ed().mid);
    const screen = (q) => v.project(toViewer(C(), q));
    v.canvas.addEventListener('pointerdown', (e) => {
      down = e.button === 0 ? [e.clientX, e.clientY] : null;
      const s = A?.ed() && e.button === 0 ? picked() : null;
      if (!s || A.S.tool !== 'select') return;
      for (const [kind, q] of ends(s)) {
        const a = screen(q), b = screen(q.map((x, i) => x + s.frame.n[i] * 1000));
        if (!a || !b || Math.hypot(a.x - e.clientX, a.y - e.clientY) > 12) continue;
        grip = { s, kind, dir: [b.x - a.x, b.y - a.y], from: [e.clientX, e.clientY] };
        e.stopImmediatePropagation(); e.preventDefault();
        v.canvas.setPointerCapture?.(e.pointerId);
        return;
      }
    }, true);
    v.canvas.addEventListener('pointerup', (e) => {
      if (grip) {
        const g = grip; grip = null; down = null;
        e.stopImmediatePropagation();
        const len2 = g.dir[0] ** 2 + g.dir[1] ** 2;
        if (len2 > 4) depthBy(g.s, g.kind, ((e.clientX - g.from[0]) * g.dir[0] + (e.clientY - g.from[1]) * g.dir[1]) / len2 * 1000);
        return;
      }
      const d = down; down = null;
      if (!d || e.button !== 0 || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 4 || !O.face || !A.ed()) return;
      const hit = v.hitAt(e.clientX, e.clientY);
      if (!hit) return;
      takeFace(guidOfKey(hit.id), fromViewer(C(), hit.point));
    }, true);
  }

  // ---- the extension ----
  const lenField = (kit, s, key, attr, opts) => kit.field(t(key), kit.lenInput(s.rec[key], attr, (mm) => change(s.guid, { [key]: mm }), opts));
  const ext = {
    tools: ['solid'],
    hint: () => 'solid.hint.' + O.tool,
    typed: () => false,
    toolChanged(name) {
      if (name === 'solid') {
        const edit = O.edit, face = O.face, ctx = O.ctx;
        if (!edit && !face) reset();
        O.ctx = ctx && edit ? ctx : O.ctx;
        O.where = 'plan';
        plugView(); makeRow();
      } else if (!keep && O.ctx?.where !== 'wp') { O.edit = null; O.sk = newSketch(O.tool); O.outline = null; O.phase = 'draw'; O.face = null; O.ctx = null; }
    },
    settled() { if (!keep) return; const k = keep; keep = null; if (k.length === 1 && byKey(k[0])) { A.host.select(k); A.renderProps(); A.drawOverlay(); } draw3d(); },
    refresh() {
      plugView(); memo = null; draw3d(); for (const r of rows) if (r.isConnected) syncRow(r);
      const sel = A.root.querySelector('[data-msched-kind]');   // the schedule's entry shows once there is a solid
      if (sel && list().length && !sel.querySelector('option[value="solids"]')) sel.append(el('option', { value: 'solids', 'data-solid-sched': '' }, t('sch.title')));
    },
    schedules() {
      const all = list();
      if (!all.length) return {};
      let mats = [];
      try { mats = readMaterials(W()); } catch (e) { mats = []; }
      sched = all.slice().sort((a, b) => a.level.localeCompare(b.level) || a.name.localeCompare(b.name));
      const vol = (m3) => (isMetric(A.units()) ? m3.toFixed(3) : (m3 * 35.3146667).toFixed(2));
      const rows0 = sched.map((s) => [s.name, t('cat.' + s.rec.category), mats.find((m) => m.id === s.rec.material)?.name || '', vol(s.volume), s.level, s.rec.cut ? t('sch.yes') : '']);
      const total = sched.filter((s) => !s.rec.cut).reduce((a, s) => a + s.volume, 0);
      return { solids: { title: t('sch.title'), head: [t('sch.name'), t('sch.category'), t('sch.material'), isMetric(A.units()) ? t('sch.volume') : 'Volume (ft³)', t('sch.level'), t('sch.cut')], rows: rows0, total: [A.t('model.sch.count', { n: rows0.length }), '', '', vol(total), '', ''] } };
    },
    scheduleKeys(kind, i) { return kind === 'solids' && sched?.[i] ? [A.kb() + sched[i].id] : []; },
    warm() { plugView(); draw3d(); },
    picked() { draw3d(); EV?.draw?.(); },
    move(p, e) {
      if (A.S.tool !== 'solid' || !A.pv()) return;
      if (O.ctx?.where !== 'plan') { O.hover = null; return; }
      O.hover = uvOfPlan(O.ctx.frame, snapP(p, e)); A.drawOverlay();
    },
    click(p, e) {
      if (A.S.tool !== 'solid') return;
      { const f = document.activeElement; if (f && f !== document.body && f.closest?.('[data-mopts]')) f.blur(); }
      if (O.face) {
        const key = e && e.clientX !== undefined ? A.pv()?.hit(e.clientX, e.clientY) : null;
        const own = O.face.guid;
        let guid = key !== null && key !== undefined ? guidOfKey(key) : null;
        if (guid === own) guid = null;
        takeFace(guid, null);
        return;
      }
      if (O.where === 'wp') { openPlane(); return; }
      if (!O.ctx || O.ctx.where !== 'plan' || (!O.edit && !O.sk.chain.length && !O.sk.pend.length && O.phase === 'draw')) O.ctx = planContext();
      if (!O.ctx) return;
      uvClick(uvOfPlan(O.ctx.frame, snapP(p, e)), A.pv().pxToMm(10));
    },
    dbl() { if (A.S.tool === 'solid') finish(); },
    key(e) {
      if (A.S.tool !== 'solid') return false;
      if (e.key === 'Enter') { if (O.edit && !O.sk.chain.length) { endEdit(); return true; } return !!finish(); }
      if (e.key === 'Backspace' && (O.sk.chain.length || O.sk.pend.length)) { sketchBack(O.sk); refreshAll(); return true; }
      return false;
    },
    escape() {
      const had = O.sk.chain.length || O.sk.pend.length || O.outline || O.face || O.edit;
      if (had) { O.edit = null; reset(); refreshAll(); }
      return !!had;
    },
    scene(sc) { draw3d(); try { hatchPlan(sc); } catch (e) { /* the plan without the hatch */ } },
    ownKeys() { /* a solid is drawn from its mesh, cut like any element */ },
    classes: /^Ifc(BuildingElementProxy|Furniture|FurnishingElement|Column|Beam|Member|Plate|Footing)$/,
    pick(key) { const s = byKey(key); return s ? { kind: 'solid', guid: s.guid, label: s.name || t('name') } : null; },
    overlay(o) {
      if (A.S.tool === 'solid' && A.pv() && O.ctx?.where === 'plan') {
        for (const s of sketches()) { const pts = s.map((q) => planOfWorld(toWorld(O.ctx.frame, q[0], q[1]))); for (let i = 0; i + 1 < pts.length; i++) o.lines.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]); }
        for (const q of [...O.sk.chain, ...O.sk.pend, ...(O.edit?.outline || [])]) o.points.push(planOfWorld(toWorld(O.ctx.frame, q[0], q[1])));
        return;
      }
      const s = A.S.tool === 'select' && A.pv() ? picked() : null;
      if (!s) return;
      for (const g of planGrips(s)) {
        const moved = O.drag && !O.drag.view && O.drag.g.kind === g.kind ? [g.p[0] + O.drag.at[0] - O.drag.from[0], g.p[1] + O.drag.at[1] - O.drag.from[1]] : g.p;
        (o.grips ||= []).push({ p: moved, kind: g.kind === 'move' ? 'mid' : 'end' });
      }
    },
    down(p) {
      if (A.S.tool !== 'select' || !A.pv()) return false;
      const s = picked();
      if (!s) return false;
      const reach = A.pv().pxToMm(9), g = planGrips(s).reverse().find((x) => Math.hypot(p[0] - x.p[0], p[1] - x.p[1]) <= reach);
      if (!g) return false;
      O.drag = { s, g, from: p, at: p };
      return true;
    },
    drag(p) { if (O.drag) O.drag.at = p; },
    up(p, e, { moved, cancel }) {
      const d = O.drag;
      O.drag = null;
      if (!d || cancel || moved <= 4) return;
      const M = W().storeyWorld(A.S.level), dx = p[0] - d.from[0], dy = p[1] - d.from[1];
      const world = [M[0] * dx + M[4] * dy, M[1] * dx + M[5] * dy, M[2] * dx + M[6] * dy];
      if (d.g.kind === 'move') { keep = A.selectedKeys(); commit(moveSolidOp(d.s.guid, world.map((v) => Math.round(v))), 'moved', { select: keep }); warnCut(d.s.guid); }
      else depthBy(d.s, d.g.kind, world.reduce((a, v, k) => a + v * d.s.frame.n[k], 0));
    },
    props(items, kit) {
      if (items.length !== 1 || items[0].kind !== 'solid') return null;
      const s = list().find((x) => x.guid === items[0].guid);
      if (!s) return null;
      const { field, select, button, rows: dl } = kit;
      const wide = (text, attr, cls = 'bc-sub') => dl.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide ' + cls, [attr]: '' }, text));
      const nm = el('input', { type: 'text', className: 'bc-input', value: s.name, 'data-mp-sname': '' });
      nm.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nm.blur(); } });
      nm.addEventListener('change', () => { if (nm.value.trim() && nm.value.trim() !== s.name) change(s.guid, { name: nm.value.trim() }); else nm.value = s.name; });
      field(t('prop.name'), nm);
      field(t('kind'), el('span', { 'data-mp-skind': '' }, t('kind.' + s.rec.kind)));
      const degrees = (key, attr) => {
        const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 6, value: String(s.rec[key]), [attr]: '' });
        i.addEventListener('change', () => { const v = parseFloat(String(i.value).replace(',', '.')); if (!Number.isFinite(v) || !change(s.guid, { [key]: v })) i.value = i.defaultValue; });
        i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } });
        field(t(key), i);
      };
      if (s.rec.kind === 'extrude') {
        lenField(kit, s, 'd1', 'data-mp-sd1', { allowZero: true });
        lenField(kit, s, 'd2', 'data-mp-sd2', { allowZero: true });
        degrees('taper', 'data-mp-staper');
        const lim = s.rec.limit;
        if (lim) wide(s.limitState ? t('limit.' + s.limitState) : t('limit.on'), 'data-mp-slimit', s.limitState ? 'bc-err' : 'bc-sub');
        field(t('face'), button(t(lim ? 'face.again' : 'face.pick'), 'data-mp-sface', () => startFace(s.guid)), lim ? button(t('face.off'), 'data-mp-sfaceoff', () => change(s.guid, { limit: null })) : null);
      } else degrees('angle', 'data-mp-sangle');
      field(t('category'), select(Object.keys(CATEGORIES).map((k) => [k, t('cat.' + k)]), s.rec.category, 'data-mp-scat', (v) => change(s.guid, { category: v })));
      let mats = [];
      try { mats = readMaterials(W()); } catch (e) { mats = []; }
      field(t('material'), select([['', t('material.none')], ...mats.map((m) => [m.id, m.name])], s.rec.material, 'data-mp-smat', (v) => change(s.guid, { material: v })));
      const cb = el('input', { type: 'checkbox', checked: s.rec.cut, 'data-mp-scut': '' });
      cb.addEventListener('change', () => change(s.guid, { cut: cb.checked }));
      field(t('cut'), cb);
      wide(t('cut.note'), 'data-mp-scutnote');
      if (s.rec.cut) {
        let c = null;
        try { c = readCutters(W()).find((x) => x.ofSolid === s.guid); } catch (e) { c = null; }
        if (c) { const took = c.openings.reduce((a, x) => a + x.volume, 0); wide(c.failed.length ? t('cut.failed') : t('cut.takes', { n: c.openings.length, v: fmtVol(took) }), 'data-mp-scuts', c.failed.length ? 'bc-err' : 'bc-sub'); }
      }
      field(t('volume'), el('span', { 'data-mp-svol': '' }, fmtVol(s.volume)));
      field(t('level'), el('span', {}, s.level));
      wide('', 'data-mp-ssep');
      field(t('outline'), button(t('edit'), 'data-mp-sedit', () => startEdit(s)));
      return { title: t('name') };
    },
    remove(items) { return removeSolidsOp(items.filter((x) => x.kind === 'solid').map((x) => x.guid)); },
  };
  A = modelUi.extend(ext);
  plugView();
  const btn = A.root.querySelector('[data-mtool="solid"]');
  if (btn) { btn.title = t('tool.title'); btn.querySelector('span').textContent = t('name'); }
  if (typeof window !== 'undefined') window.bimcraftSolids = { state: O, api: A, list, extrude, turn, finish, cage, draw3d, openPlane, startFace, takeFace, startEdit, endEdit };   // for tests
  return { ext, SOLID_PSET };
}
