/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cloud-crop-ui.js — the crop box of a point cloud in BimCraft's 3D view (0.14; the maths is cloud-crop.js, the cut is pointcloud-three.js
 * setCrop). The box is drawn as edges with a grip on each face (drag it along its axis) and a ring on the ground (drag it to turn the
 * box about the vertical); the panel has the numbers, On / Off, Hide inside, Fit to the cloud, Fit to selection, Undo and Reset.
 * Every drag, typed number or button is one undo step (the Undo button, or Ctrl+Z in the panel). Imported by cloud-ui.js on the first box.
 *
 *   const cb = mountCrop({ viewer(), layer(), frameC(), t, status, changed(crop), cloudBounds() })
 *   cb.el                the panel row (`[data-crop]`)         cb.get() → crop | null       cb.set(crop | null)  (a saved view's box; null = none)
 *   cb.refresh()         the cloud, its placement or the model moved: draw and cut again    cb.dispose()
 *   cb.fitCloud() · cb.fitSelection() · cb.undo() · cb.reset()
 * Model space = the first model's IFC coordinates (metres, Z up); the viewer's is that through the coordination matrix and Z up → Y up.
 */
import * as THREE from 'three';
import { M4 } from './pointcloud-three.js';
import { normalizeCrop, boxToModel, modelToBox, fitBounds, unionBounds, moveFace, sameCrop, cropKey } from './cloud-crop.js';
import { getDisplayUnits, lenMark, parseLen } from './model-units.js';

const I16 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const HIST = 50;

export function mountCrop(o) {
  const { t } = o;
  let crop = null, hist = [], drag = null, group = null, handles = [];
  const mk = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== false && v !== null && v !== undefined) n.setAttribute(k, v === true ? '' : String(v));
    n.append(...kids);
    return n;
  };
  const btn = (key, data, extra = {}) => mk('button', { type: 'button', class: 'btn-line btn-sm-cc', ['data-crop-' + data]: '', ...extra }, t('pc.crop.' + key));
  const chk = (key, data) => { const i = mk('input', { type: 'checkbox', ['data-crop-' + data]: '' }); return { i, label: mk('label', {}, i, ' ', t('pc.crop.' + key)) }; };
  const num = (key, data, tag = 'bc-input bc-num') => { const i = mk('input', { type: 'text', class: tag, inputmode: 'decimal', style: 'width:6.5em', ['data-crop-' + data]: '' }); return { i, label: mk('label', {}, t('pc.crop.' + key), ' ', i) }; };
  const on = chk('on', 'on'), hide = chk('hide', 'hide');
  const size = ['x', 'y', 'z'].map((a) => num('size.' + a, 'size-' + a)), mid = ['x', 'y', 'z'].map((a) => num('mid.' + a, 'mid-' + a));
  const angle = mk('input', { type: 'number', class: 'bc-input bc-num', step: '1', style: 'width:5.5em', 'data-crop-angle': '' });
  const b = { fitCloud: btn('fitcloud', 'fitcloud'), fitSel: btn('fitsel', 'fitsel'), undo: btn('undo', 'undo'), reset: btn('reset', 'reset') };
  const makeBtn = mk('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-crop-toggle': '', 'aria-pressed': 'false', title: t('pc.crop.title') }, t('pc.crop'));
  const fields = mk('span', { class: 'bc-cloud-slicectl', 'data-crop-fields': '', hidden: true, style: 'display:inline-flex;flex-wrap:wrap;gap:.4rem;align-items:center' },
    on.label, hide.label, b.fitCloud, b.fitSel,
    mk('details', { 'data-crop-more': '', style: 'display:inline-block' }, mk('summary', { class: 'btn-line btn-sm-cc' }, t('pc.crop.numbers')),
      mk('span', { style: 'display:inline-flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin-top:.3rem' },
        ...size.map((s) => s.label), ...mid.map((s) => s.label), mk('label', {}, t('pc.crop.angle'), ' ', angle, ' °'))),
    b.undo, b.reset);
  const el = mk('span', { class: 'bc-cloud-crop', 'data-crop': '', style: 'display:inline-flex;flex-wrap:wrap;gap:.4rem;align-items:center' }, makeBtn, fields);

  // ---- space ----
  const toViewer = () => M4.mul(o.frameC() || I16, [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1]);   // model (Z up) → viewer (Y up)
  const boxToViewer = (c) => M4.mul(toViewer(), boxToModel(c));
  const viewerToBox = (c) => M4.mul(modelToBox(c), M4.inv(toViewer()));
  const toModel = (p) => M4.apply(M4.inv(toViewer()), p);

  // ---- cut ----
  function cut() {
    const L = o.layer();
    if (!L) return;
    if (!crop || !crop.on) { L.setCrop(null); return; }
    L.setCrop({ toBox: viewerToBox(crop), half: crop.size.map((s) => s / 2), hide: crop.hideInside });
  }

  // ---- drawn box ----
  function clearDrawn() {
    if (group) { group.removeFromParent(); group.traverse((n) => { n.geometry?.dispose?.(); n.material?.dispose?.(); }); group = null; handles = []; }
  }
  const mat = (color) => new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true });
  function draw() {
    clearDrawn();
    const v = o.viewer();
    if (!v || !crop || !crop.on || !o.layer()) { v?.render(); return; }
    group = new THREE.Group();
    group.matrixAutoUpdate = false;
    group.matrix.fromArray(boxToViewer(crop));
    group.renderOrder = 50;
    const [sx, sy, sz] = crop.size, hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sx, sy, sz)), mat(0xf59e0b));
    edges.renderOrder = 50; edges.userData.crop = 'edges';
    group.add(edges);
    const g = Math.max(0.05, Math.min(0.5, Math.max(sx, sy, sz) * 0.025));   // a grip's size
    for (let a = 0; a < 3; a++) for (const side of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(g * 2, g * 2, g * 2), new THREE.MeshBasicMaterial({ color: 0xf59e0b, depthTest: false, transparent: true }));
      m.position.set(...AX[a].map((x, k) => x * side * crop.size[k] / 2));
      m.renderOrder = 51; m.userData.crop = { type: 'face', axis: a, side };
      group.add(m); handles.push(m);
    }
    const R = Math.hypot(hx, hy) * 1.12 + g, ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, i) => new THREE.Vector3(Math.cos(i / 96 * 2 * Math.PI) * R, Math.sin(i / 96 * 2 * Math.PI) * R, -hz))), mat(0x0ea5e9));
    ring.renderOrder = 50;
    group.add(ring);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(g * 1.4, 12, 8), new THREE.MeshBasicMaterial({ color: 0x0ea5e9, depthTest: false, transparent: true }));
    knob.position.set(R, 0, -hz); knob.renderOrder = 51; knob.userData.crop = { type: 'ring' };
    group.add(knob); handles.push(knob);
    v.root.add(group);
    v.render();
  }

  // ---- panel ----
  const fmt = (m) => lenMark(m * 1000, getDisplayUnits());
  const parse = (s) => { const mm = parseLen(String(s).replace(',', '.'), getDisplayUnits()); return Number.isFinite(mm) ? mm / 1000 : NaN; };
  function show() {
    const has = !!crop;
    makeBtn.setAttribute('aria-pressed', has && crop.on ? 'true' : 'false');
    fields.hidden = !has;
    if (!has) return;
    on.i.checked = crop.on; hide.i.checked = crop.hideInside;
    crop.size.forEach((s, k) => { if (document.activeElement !== size[k].i) size[k].i.value = fmt(s); });
    crop.center.forEach((s, k) => { if (document.activeElement !== mid[k].i) mid[k].i.value = fmt(s); });
    if (document.activeElement !== angle) angle.value = String(crop.angle);
    b.undo.disabled = !hist.length;
  }
  function apply(next, { push = true, quiet = false } = {}) {
    const n = next ? normalizeCrop(next) : null;
    if (push && (crop ? !n || !sameCrop(crop, n) : !!n)) { hist.push(crop ? { ...crop } : null); if (hist.length > HIST) hist.shift(); }
    crop = n;
    cut(); draw(); show();
    if (!quiet) o.changed?.(crop);
  }
  const edit = (fn) => { if (crop) apply(fn(crop)); };

  makeBtn.addEventListener('click', () => {
    if (!crop) { const f = fitCloud(true); if (!f) o.status(t('pc.crop.nocloud'), true); return; }
    apply({ ...crop, on: !crop.on });
  });
  on.i.addEventListener('change', () => edit((c) => ({ ...c, on: on.i.checked })));
  hide.i.addEventListener('change', () => { edit((c) => ({ ...c, hideInside: hide.i.checked })); o.status(t(hide.i.checked ? 'pc.crop.hide.on' : 'pc.crop.hide.off'), false, true); });
  const field = (inp, set, min) => inp.addEventListener('change', () => {
    const v = parse(inp.value);
    if (!(Number.isFinite(v) && v >= min)) { o.status(t('pc.crop.bad'), true); show(); return; }
    edit((c) => set(c, v));
  });
  size.forEach((s, k) => field(s.i, (c, v) => ({ ...c, size: c.size.map((x, j) => (j === k ? v : x)) }), 0.01));
  mid.forEach((s, k) => field(s.i, (c, v) => ({ ...c, center: c.center.map((x, j) => (j === k ? v : x)) }), -1e9));
  angle.addEventListener('change', () => edit((c) => ({ ...c, angle: Number(String(angle.value).replace(',', '.')) || 0 })));
  function fitCloud(first = false) {
    const bb = o.cloudBounds();
    if (!bb) return false;
    const cs = [];
    for (let i = 0; i < 8; i++) cs.push(toModel([i & 1 ? bb.max[0] : bb.min[0], i & 2 ? bb.max[1] : bb.min[1], i & 4 ? bb.max[2] : bb.min[2]]));
    const u = unionBounds([{ min: [0, 1, 2].map((k) => Math.min(...cs.map((p) => p[k]))), max: [0, 1, 2].map((k) => Math.max(...cs.map((p) => p[k]))) }]);
    const f = fitBounds(u.min, u.max, 0.05);
    apply(first && crop ? crop : { ...f, hideInside: crop?.hideInside || false });
    return true;
  }
  function fitSelection() {
    const v = o.viewer(), keys = v ? [...v.selection] : [];
    const bb = keys.length ? v.keyBounds(keys) : null;
    if (!bb) { o.status(t('pc.crop.nosel'), true); return false; }
    const cs = [];
    for (let i = 0; i < 8; i++) cs.push(toModel([i & 1 ? bb.max[0] : bb.min[0], i & 2 ? bb.max[1] : bb.min[1], i & 4 ? bb.max[2] : bb.min[2]]));
    const u = unionBounds([{ min: [0, 1, 2].map((k) => Math.min(...cs.map((p) => p[k]))), max: [0, 1, 2].map((k) => Math.max(...cs.map((p) => p[k]))) }]);
    apply({ ...fitBounds(u.min, u.max, 0.3), hideInside: crop?.hideInside || false });   // the picked elements plus a margin
    o.status(t('pc.crop.fitsel.done', { n: keys.length }), false, true);
    return true;
  }
  function undo() {
    if (!hist.length) return;
    const prev = hist.pop();
    apply(prev, { push: false });
  }
  function reset() { if (crop) { hist.push({ ...crop }); crop = null; cut(); draw(); show(); o.changed?.(null); } }
  b.fitCloud.addEventListener('click', () => fitCloud());
  b.fitSel.addEventListener('click', () => fitSelection());
  b.undo.addEventListener('click', undo);
  b.reset.addEventListener('click', reset);
  el.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && e.target.tagName !== 'INPUT') { e.preventDefault(); undo(); } });

  // ---- dragging the grips and the ring ----
  const ray = (e) => {
    const v = o.viewer(), r = v.canvas.getBoundingClientRect(), rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), v.camera);
    return rc;
  };
  /** The ray in the box's own axes of the box the drag started from. */
  const localRay = (rc, inv) => {
    const O = M4.apply(inv, rc.ray.origin.toArray()), P = M4.apply(inv, rc.ray.origin.clone().add(rc.ray.direction).toArray());
    return { o: O, d: [P[0] - O[0], P[1] - O[1], P[2] - O[2]] };
  };
  /** Where the ray passes closest to the axis line through the middle: the position along the axis. */
  function alongAxis(r, axis) {
    const a = AX[axis], d = r.d, w = r.o;   // line 1: o + s d; line 2: 0 + u a
    const dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, da = d[0] * a[0] + d[1] * a[1] + d[2] * a[2], wd = w[0] * d[0] + w[1] * d[1] + w[2] * d[2], wa = w[0] * a[0] + w[1] * a[1] + w[2] * a[2];
    const den = dd - da * da;
    if (Math.abs(den) < 1e-12) return null;
    return wa + ((da * wa - wd) / den) * da;
  }
  const canvasParent = () => o.viewer()?.canvas.parentElement;
  function down(e) {
    if (!group || e.button !== 0 || !handles.length) return;
    const hit = ray(e).intersectObjects(handles, false)[0];
    if (!hit) return;
    e.stopPropagation(); e.preventDefault();
    const v = o.viewer(), start = normalizeCrop(crop);
    drag = { info: hit.object.userData.crop, start, inv: viewerToBox(start), moved: false };
    if (drag.info.type === 'ring') {
      const m = boxToViewer(start), y = M4.apply(m, [0, 0, -start.size[2] / 2])[1], rc = ray(e);
      const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p = new THREE.Vector3();
      if (rc.ray.intersectPlane(pl, p)) { const c = M4.apply(m, [0, 0, 0]); drag.y = y; drag.a0 = Math.atan2(-(p.z - c[2]), p.x - c[0]); }
    }
    drag.ctl = v.controls.enabled; v.controls.enabled = false;
    try { v.canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
    drag.id = e.pointerId;
  }
  function move(e) {
    if (!drag) return;
    e.stopPropagation(); e.preventDefault();
    const s = drag.start;
    let next = null;
    if (drag.info.type === 'face') {
      const u = alongAxis(localRay(ray(e), drag.inv), drag.info.axis);
      if (u !== null && Number.isFinite(u)) next = moveFace(s, drag.info.axis, drag.info.side, u);
    } else if (drag.y !== undefined) {
      const rc = ray(e), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -drag.y), p = new THREE.Vector3();
      if (rc.ray.intersectPlane(pl, p)) {
        const c = M4.apply(boxToViewer(s), [0, 0, 0]), a = Math.atan2(-(p.z - c[2]), p.x - c[0]);
        next = { ...s, angle: s.angle + (a - drag.a0) * 180 / Math.PI };
      }
    }
    if (!next) return;
    next = normalizeCrop(next);
    if (!drag.moved) { if (sameCrop(next, crop)) return; drag.moved = true; hist.push({ ...s }); if (hist.length > HIST) hist.shift(); }   // one undo step per drag
    crop = next; cut(); draw(); show();
  }
  function up(e) {
    if (!drag) return;
    const d = drag; drag = null;
    o.viewer().controls.enabled = d.ctl;
    try { o.viewer().canvas.releasePointerCapture(d.id); } catch (err) { /* none */ }
    if (d.moved) { e.stopPropagation(); o.changed?.(crop); o.status(t('pc.crop.dragged'), false, true); }
  }
  let wired = null;
  function wire() {
    const p = canvasParent();
    if (!p || wired === p) return;
    unwire();
    p.addEventListener('pointerdown', down, true); p.addEventListener('pointermove', move, true); p.addEventListener('pointerup', up, true); p.addEventListener('pointercancel', up, true);
    wired = p;
  }
  function unwire() { if (!wired) return; for (const [n, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]) wired.removeEventListener(n, f, true); wired = null; }

  const api = {
    el,
    get: () => (crop ? { ...crop, center: [...crop.center], size: [...crop.size] } : null),
    set(c) { hist = []; apply(c, { push: false, quiet: true }); },
    /** 0.15 MW.627: draw the cloud cut by another box (a saved view's, for its picture on a sheet) without changing the working box; → a function that puts the working box back. */
    preview(c) {
      const L = o.layer();
      if (!L) return null;
      if (!c || !c.on) L.setCrop(null); else L.setCrop({ toBox: viewerToBox(c), half: c.size.map((s) => s / 2), hide: c.hideInside });
      return () => cut();
    },
    refresh() { wire(); cut(); draw(); show(); },
    fitCloud: () => fitCloud(), fitSelection, undo, reset,
    key: () => (crop ? cropKey(crop) : ''),
    /** For tests: where the grips and the ring's knob are on the screen (client pixels), and a point in the box's own axes → the screen. */
    project(local) {
      const v = o.viewer(), r = v.canvas.getBoundingClientRect(), p = new THREE.Vector3(...M4.apply(boxToViewer(crop), local)).project(v.camera);
      return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height];
    },
    handles() { return handles.map((h) => ({ ...h.userData.crop, at: api.project(h.position.toArray()) })); },
    dispose() { unwire(); clearDrawn(); o.layer()?.setCrop(null); o.viewer()?.render(); },
  };
  return api;
}
