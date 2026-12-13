/* SPDX-License-Identifier: Apache-2.0 */
/**
 * section-box-tool.js: the Section box tool and its drawing (0.14 MW.317). Own module: tools.js and view3d.js only call it.
 *   The first click on the tool makes the box round the selection (or the whole model); each face has a handle at its middle
 *   that drags along the face normal (inferred points, or a typed distance); a handle over the top edge turns the box about
 *   the vertical; a double-click on a face handle puts that face back to the model's extent.
 *   While a drag runs the model's box is changed in place (no undo step); on release it is put back and changed once.
 */
import { t } from './i18n.js';
import { registerTool, Tool } from './tools.js';
import { add, sub, mul, dot, mmul } from './vec.js';
import { MIN_GAP, cleanBox, copyBox, sameBox, fitBox, bboxCorners, boxCorners, boxFaces, faceCentre, faceValue, dragFace, setFace, turnBox, resetFace, toLocal, toWorld } from './section-box.js';

const GRAB = 11;   // pixels

/** A box round what is selected (placements in the open context), else round the whole model; null when the model is empty. */
export function boxForSelection(model, host, turn = 0) {
  const ctx = model.context(host.path) || model.context([]);
  const pts = [];
  for (const s of host.sel || []) {
    if (s.t !== 'i') continue;
    const inst = ctx.def.insts.get(s.id), d = inst && model.defs.get(inst.def);
    const bb = d ? model.bbox(d, mmul(ctx.m, inst.m)) : null;
    if (bb) pts.push(...bboxCorners(bb));
  }
  if (!pts.length) { const bb = model.bbox(); if (bb) pts.push(...bboxCorners(bb)); }
  return pts.length ? fitBox(pts, turn, 0.02) : null;
}
export function modelPoints(model) { const bb = model.bbox(); return bb ? bboxCorners(bb) : []; }

/** Make the box (or switch it on) as one undo step; says so when a section plane is also set. Returns the box or null. */
export function makeBox(model, host, print, fit = 'selection') {
  const old = model.sectionBox;
  const box = fit === 'model' ? (model.bbox() ? fitBox(modelPoints(model), old?.turn || 0, 0.02) : null) : boxForSelection(model, host, old?.turn || 0);
  if (!box) { print?.(t('app.sbox.empty')); return null; }
  model.setSectionBox(box, t('app.undo.sbox'));
  if (model.activeSection !== null && model.sections.has(model.activeSection)) print?.(t('app.sbox.wins'));
  return box;
}

/** Where the handles are on screen: [{kind: 'face', f, s:[x,y]} | {kind: 'turn', s}]. */
export function handlesOf(box, cam, vp) {
  const out = [];
  for (let f = 0; f < 6; f++) { const s = cam.project(faceCentre(box, f), vp); if (s) out.push({ kind: 'face', f, s, p: faceCentre(box, f) }); }
  const q = box.min.map((v, i) => (v + box.max[i]) / 2); q[1] = box.max[1]; q[2] = box.max[2];
  const tp = toWorld(box, q), s = cam.project(tp, vp);
  if (s) out.push({ kind: 'turn', s, p: tp });
  return out;
}
export function handleAt(box, cam, x, y, r = GRAB) {
  const vp = cam.viewProj();
  let best = null, bd = r;
  for (const h of handlesOf(box, cam, vp)) { const d = Math.hypot(h.s[0] - x, h.s[1] - y); if (d <= bd) { bd = d; best = h; } }
  return best;
}

/** Draw the box: twelve edges, the face handles and the turn handle (when `ov.handles`); `ov.hot` = the handle under the pointer. */
export function drawSectionBox(view, g, box, vp, ov) {
  const cam = view.cam, P = boxCorners(box).map((p) => cam.project(p, vp));
  const col = view.c.section || view.c.sel;
  g.save();
  g.strokeStyle = col; g.lineWidth = 1.75; g.setLineDash(ov?.handles ? [] : [7, 4]);
  for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) {
    if (!P[a] || !P[b]) continue;
    g.beginPath(); g.moveTo(P[a][0], P[a][1]); g.lineTo(P[b][0], P[b][1]); g.stroke();
  }
  g.setLineDash([]);
  if (ov?.handles) {
    for (const h of handlesOf(box, cam, vp)) {
      const hot = ov.hot && ov.hot.kind === h.kind && ov.hot.f === h.f;
      g.fillStyle = hot ? view.c.sel : col; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
      g.beginPath();
      if (h.kind === 'turn') { g.arc(h.s[0], h.s[1], hot ? 7 : 6, 0, Math.PI * 2); } else { g.rect(h.s[0] - (hot ? 6 : 5), h.s[1] - (hot ? 6 : 5), hot ? 12 : 10, hot ? 12 : 10); }
      g.fill(); g.stroke();
    }
  }
  g.restore();
}

class SectionBoxTool extends Tool {
  constructor(...a) {
    super(...a);
    this.drag = null; this.hot = null;
    if (!this.h.model.sectionBox || !this.h.model.sectionBox.on) {
      try { makeBox(this.h.model, this.h, (m) => this.h.print(m)); this.h.changed?.(); } catch (e) { if (!e?.locked) throw e; }
    }
    this.show();
  }
  get hint() { return t('app.sbox.hint'); }
  get vcbLabel() { return t('m3d.vcb.distance'); }
  get box() { return this.h.model.sectionBox; }
  show() { this.h.overlay({ sbox: { handles: true, hot: this.hot } }); }
  hover(ev) {
    const b = this.box;
    this.hot = b && b.on ? handleAt(b, this.h.cam, ev.x, ev.y, this.T.touch ? 22 : GRAB) : null;
    this.show();
  }
  /** The distance of the face along its normal that the pointer asks for (a snapped point, else the ray's nearest point to the face's axis). */
  along(ev, hd) {
    const b = this.drag.box0, f = hd.f, fc = faceCentre(b, f), n = boxFaces(b)[f].n;
    const r = this.T.snap(ev, { free: true });
    let s = null;
    if (r && r.kind && r.p) s = dot(sub(r.p, fc), n);   // a point the inference found: where it falls along the axis
    const ray = this.h.cam.ray(ev.x, ev.y), w0 = sub(fc, ray.o), bb = dot(n, ray.d), den = 1 - bb * bb;
    const rs = den > 1e-6 ? (bb * dot(ray.d, w0) - dot(n, w0)) / den : null;
    if (rs !== null && (s === null || !this.snapNear(ev, fc, n, s))) s = rs;
    return s;
  }
  snapNear(ev, fc, n, s) {   // is the snapped point's own screen place near the pointer (a real snap), not just any inferred point?
    const q = this.h.cam.project(add(fc, mul(n, s)), this.h.cam.viewProj());
    return !!q && Math.hypot(q[0] - ev.x, q[1] - ev.y) < 14;
  }
  down(ev) {
    const b = this.box;
    if (!b || !b.on) return;
    const hd = handleAt(b, this.h.cam, ev.x, ev.y, this.T.touch ? 22 : GRAB);
    if (!hd) return;
    if (hd.kind === 'face' && ev.count >= 2) { this.apply(resetFace(b, hd.f, modelPoints(this.h.model)), t('app.undo.sbox_reset')); return; }
    this.drag = { hd, box0: copyBox(b), a0: this.turnAngle(ev, b), moved: false };
    this.busy = true;
  }
  turnAngle(ev, b) {
    const ray = this.h.cam.ray(ev.x, ev.y), c = toWorld(b, b.min.map((v, i) => (v + b.max[i]) / 2));
    if (Math.abs(ray.d[2]) < 1e-6) return null;
    const k = (b.max[2] - ray.o[2]) / ray.d[2];
    return Math.atan2(ray.o[1] + k * ray.d[1] - c[1], ray.o[0] + k * ray.d[0] - c[0]);
  }
  move(ev) {
    if (!this.drag) { this.hover(ev); return; }
    if (!ev.dragging) return;
    const d = this.drag, hd = d.hd;
    let nb;
    if (hd.kind === 'face') {
      const s = this.along(ev, hd);
      if (s === null || !Number.isFinite(s)) return;
      nb = dragFace(d.box0, hd.f, s);
      this.h.vcb(t('m3d.vcb.distance'), this.fmt(s));
    } else {
      const a = this.turnAngle(ev, d.box0);
      if (a === null || d.a0 === null) return;
      nb = turnBox(d.box0, d.box0.turn + (a - d.a0));
      this.h.vcb(t('m3d.vcb.angle'), Math.round(((nb.turn * 180) / Math.PI) * 10) / 10 + '°');
    }
    d.moved = true; d.cur = nb; this.live(nb);
  }
  live(nb) { this.h.model.sectionBox = nb; this.h.model.bumpSafe(); this.h.changed(true); this.show(); }
  up() {
    const d = this.drag;
    this.drag = null; this.busy = false;
    if (!d) return;
    if (d.moved && d.cur) { this.h.model.sectionBox = copyBox(d.box0); this.last = d; this.apply(d.cur, d.hd.kind === 'turn' ? t('app.undo.sbox_turn') : t('app.undo.sbox_face')); }
    this.h.vcb(this.vcbLabel, '');
  }
  apply(nb, label) {
    const m = this.h.model;
    if (!sameBox(nb, m.sectionBox)) m.setSectionBox(nb, label);
    m.bumpSafe(); this.h.changed?.(); this.show();
  }
  /** A typed distance: while a face is dragged (or the one last dragged) the face lands that far from where it started; else the hot face moves by it. */
  value(v) {
    if (v.kind !== 'len') return false;
    const d = this.drag || (this.hot && this.hot.kind === 'face' ? { hd: this.hot, box0: copyBox(this.box) } : this.last);
    if (!d || d.hd.kind !== 'face') { this.h.print(t('app.sbox.type_face')); return false; }
    const b0 = d.box0, f = d.hd.f;
    const nb = dragFace(b0, f, v.v);
    this.drag = null; this.busy = false;
    this.h.model.sectionBox = copyBox(b0);
    this.apply(nb, t('app.undo.sbox_face'));
    this.last = null;
    return true;
  }
  cancel() { if (this.drag) { this.h.model.sectionBox = copyBox(this.drag.box0); this.h.model.bumpSafe(); this.h.changed?.(); } this.drag = null; this.busy = false; }
}
registerTool('sectionbox', SectionBoxTool);
