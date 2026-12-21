/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-crop-ui.js (MW.1043): the crop frame of an open elevation or section, a plug-in of elev-edit-ui.js. The model is elev-crop.js.
 *   Crop [data-ev-crop]              the view is drawn whole, a dashed frame with eight handles [data-ev-crop-h=l|r|t|b|tl|tr|bl|br] lies on its crop, the outside veiled
 *   drag a handle                    one undo step on release (setProjectedView(key, { crop })); Esc in the drag drops it, Esc again turns Crop off
 *   Clear crop [data-ev-crop-clear]  the view's own crop goes
 *   Use a crop of its own [data-ev-crop-own]  a view that follows a scope box: the box's crop becomes its own, the box let go, in one step
 *   Looks this far [data-ev-depth]   a section's far depth (0 = no limit), as Properties writes it
 * All maths in view mm (y up); y is flipped only where an attribute is written. Test hook: window.bimcraftElevCrop = { state, owner }.
 */
import { el } from './ui-util.js';
import { op } from './model-ops.js';
import { parseLen } from './model-units.js';
import { dragEdge, startFrame, cropOwner, HANDLES } from './elev-crop.js';
import { setProjectedView, setProjectedIn } from './projected-views.js';
import { viewContext, viewSettings, followedBox } from './scope-views.js';
import { setShowInIn } from './scope-boxes.js';
import { readSectionLines, changeSectionLine } from './res-sheets.js';
import { followed, sets } from './kind-template-store.js';
import { saveCopy } from './view-copies.js';

const NS = 'http://www.w3.org/2000/svg';
const CSS = `.bc-ev-stage .ev-crop-frame { fill: none; stroke: var(--ink-2, #666); stroke-dasharray: 8 4; vector-effect: non-scaling-stroke; stroke-width: 1.25; pointer-events: none; }
.bc-ev-stage .ev-crop-veil { fill: var(--sheet, #fff); fill-opacity: .62; stroke: none; pointer-events: none; }
.bc-ev-stage .ev-crop-h { fill: var(--sheet, #fff); stroke: var(--action, #06c); vector-effect: non-scaling-stroke; stroke-width: 1.5; }
.bc-ev-stage .ev-crop-h[data-ev-crop-h="l"], .bc-ev-stage .ev-crop-h[data-ev-crop-h="r"] { cursor: ew-resize; }
.bc-ev-stage .ev-crop-h[data-ev-crop-h="t"], .bc-ev-stage .ev-crop-h[data-ev-crop-h="b"] { cursor: ns-resize; }
.bc-ev-stage .ev-crop-h[data-ev-crop-h="tl"], .bc-ev-stage .ev-crop-h[data-ev-crop-h="br"] { cursor: nwse-resize; }
.bc-ev-stage .ev-crop-h[data-ev-crop-h="tr"], .bc-ev-stage .ev-crop-h[data-ev-crop-h="bl"] { cursor: nesw-resize; }`;

export function mountElevCrop(EV) {
  if (!EV?.plug) return null;
  if (!document.getElementById('bc-evcrop-css')) { const st = document.createElement('style'); st.id = 'bc-evcrop-css'; st.textContent = CSS; document.head.append(st); }
  const C = { on: false, drag: null, strip: null, toggle: null, dyn: null, sig: '' };
  let K = null;
  const R = () => K.R, A = () => K.A;
  const t = (k, v) => A().t(k, v);
  const S = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); return n; };
  const mine = (key) => /^(elevation|section):/.test(String(key || ''));
  const ok = () => !!R().dlg && mine(R().key) && !!R().F;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /** Who decides the crop of the open view, and the crop in force: { owner, settings, crop, box }. */
  function state() {
    const w = K.writer();
    if (!w) return null;
    const key = R().key;
    let ctx = null, settings = null;
    try { ctx = viewContext(w); settings = viewSettings(w, key, ctx); } catch (e) { return null; }
    const tpl = followed(w, key), copy = String(key).startsWith('callout:') ? ctx.copies.find((c) => c.id === key.slice(8)) : null;
    const box = followedBox(ctx, key);
    const owner = cropOwner({ ...settings, box: settings.box, boxName: box?.name || '' }, key, { template: tpl && sets(tpl, 'crop') ? tpl : null, copy });
    return { w, key, settings, owner, copy };
  }
  /** The whole drawing's bounds (the view is drawn uncropped while Crop is on). */
  const whole = () => R().view?.bounds || null;
  function frameNow(st) {
    const b = whole();
    let c = st.settings.crop;
    if (c && st.owner.kind === 'box' && b) c = [clamp(c[0], b.x0, b.x1), clamp(c[1], b.y0, b.y1), clamp(c[2], b.x0, b.x1), clamp(c[3], b.y0, b.y1)];
    if (c && !(c[2] > c[0] && c[3] > c[1])) c = null;
    return startFrame(c, b);
  }
  const editable = (st) => st.owner.kind === 'own' || st.owner.kind === 'dependent';

  function commitCrop(st, crop) {
    if (st.copy) return K.commit(saveCopy(st.copy.id, { range: { crop } }), t('model.ev.crop.what'));
    return K.commit(setProjectedView(st.key, { crop }), t('model.ev.crop.what'));
  }
  /** A view that follows a scope box takes the box's crop as its own and lets the box go: one op, one undo step. */
  function useOwn(st) {
    const crop = frameNow(st);
    if (!crop) return;
    const key = st.key;
    K.commit(op((w) => { setShowInIn(w, [['crop:' + key, '']]); return setProjectedIn(w, key, { crop }); }), t('model.ev.crop.own'));
  }

  function setOn(on) {
    C.on = !!on; C.drag = null;
    C.toggle?.setAttribute('aria-pressed', C.on ? 'true' : 'false');
    K.draw();
  }
  const sizeOf = (c) => ({ w: K.L(c[2] - c[0]), h: K.L(c[3] - c[1]) });

  /** The strip under the toolbar: Crop, then what the owner allows, then (a section) the depth. */
  function dynamic(st) {
    const kids = [];
    if (C.on && st) {
      if (st.owner.kind === 'own' && st.settings.crop) kids.push(el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-crop-clear': '', onClick: () => { C.drag = null; commitCrop(st, null); } }, t('model.ev.crop.clear')));
      if (st.owner.kind === 'box') kids.push(el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-crop-own': '', onClick: () => useOwn(st) }, t('model.ev.crop.own')));
    }
    const sl = st && String(st.key).startsWith('section:') ? readSectionLines(st.w).find((s) => s.guid === st.key.slice(8)) : null;
    if (sl) {
      const inp = el('input', { type: 'text', className: 'bc-input field-cc', size: 9, 'data-ev-depth': '', value: L0(sl.depth), 'aria-label': t('model.ev.depth') });
      const put = () => {
        const mm = parseLen(inp.value, A().units());
        if (!Number.isFinite(mm) || mm < 0) { K.hintText(t('model.err.length')); inp.value = L0(sl.depth); return; }
        if (mm !== sl.depth) K.commit(changeSectionLine(sl.guid, { depth: mm }), t('model.ev.depth'));
        inp.value = L0(mm);
      };
      inp.addEventListener('change', put);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); put(); } });
      kids.push(el('label', { className: 'bc-ev-hand' }, el('span', {}, t('model.ev.depth')), ' ', inp, el('span', { className: 'bc-sub' }, ' ' + t('model.ev.depth.note'))));
    }
    return kids;
  }
  const L0 = (mm) => (mm > 0 ? K.L(mm) : '0');
  function syncStrip(st) {
    if (!C.dyn) return;
    const sig = [C.on ? 1 : 0, st?.key, st?.owner.kind, st?.settings.crop ? 1 : 0, st && String(st.key).startsWith('section:') ? readSectionLines(st.w).find((s) => s.guid === st.key.slice(8))?.depth : ''].join('|');
    if (sig === C.sig && C.dyn.isConnected) return;
    C.sig = sig;
    C.dyn.replaceChildren(...dynamic(st));
  }

  function draw({ g, vb, Y }) {
    if (!ok()) return;
    const st = state();
    syncStrip(st);
    if (!st || !C.on) return;
    const f = C.drag ? C.drag.frame : frameNow(st);
    if (!f) return;
    const svg = R().dlg.querySelector('[data-ev-svg]'), r = svg?.getBoundingClientRect(), px = r && r.width ? Math.max(vb[2] / r.width, vb[3] / r.height) : vb[2] / 800;
    g.append(S('path', { class: 'ev-crop-veil', 'data-ev-crop-veil': '', 'fill-rule': 'evenodd', d: `M${vb[0] - 1} ${vb[1] - 1}h${vb[2] + 2}v${vb[3] + 2}h${-vb[2] - 2}ZM${f[0]} ${Y(f[3])}h${f[2] - f[0]}v${f[3] - f[1]}h${f[0] - f[2]}Z` }));
    g.append(S('rect', { class: 'ev-crop-frame', 'data-ev-crop-frame': f.map((v) => Math.round(v)).join(','), x: f[0], y: Y(f[3]), width: f[2] - f[0], height: f[3] - f[1] }));
    if (!editable(st)) return;
    const hs = 4.5 * px, xs = { l: f[0], r: f[2] }, ys = { t: Y(f[3]), b: Y(f[1]) }, mx = (f[0] + f[2]) / 2, my = (Y(f[3]) + Y(f[1])) / 2;
    for (const h of HANDLES) {
      const cx = h.includes('l') ? xs.l : h.includes('r') ? xs.r : mx, cy = h.includes('t') ? ys.t : h.includes('b') ? ys.b : my;
      g.append(S('rect', { class: 'ev-crop-h', 'data-ev-crop-h': h, x: cx - hs, y: cy - hs, width: 2 * hs, height: 2 * hs }));
    }
  }
  function down(p, e) {
    if (!C.on || !ok()) return false;
    const h = e.target?.closest?.('[data-ev-crop-h]')?.dataset.evCropH;
    if (!h) return false;
    const st = state();
    if (!st || !editable(st)) return false;
    const from = frameNow(st);
    if (!from) return false;
    e.preventDefault();
    C.drag = { handle: h, from, frame: from, st };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    return true;
  }
  function move(p) {
    if (!C.drag) return false;
    const f = dragEdge(C.drag.from, C.drag.handle, p);
    C.drag.frame = f;
    R().dlg.querySelector('[data-ev-ghost]')?.replaceChildren(S('rect', { class: 'ev-ghost', 'data-ev-crop-ghost': f.join(','), x: f[0], y: -f[3], width: f[2] - f[0], height: f[3] - f[1] }));
    K.hintText(t('model.ev.crop.size', sizeOf(f)));
    return true;
  }
  function up(e) {
    if (!C.drag) return false;
    const d = C.drag; C.drag = null;
    try { e?.currentTarget?.releasePointerCapture?.(e.pointerId); } catch (x) { /* none */ }
    R().dlg?.querySelector('[data-ev-ghost]')?.replaceChildren();
    const same = d.frame.every((v, i) => v === d.from[i]);
    if (!same) commitCrop(d.st, d.frame);
    K.draw();
    return true;
  }
  function escape() {
    if (C.drag) { C.drag = null; R().dlg?.querySelector('[data-ev-ghost]')?.replaceChildren(); K.draw(); return true; }
    if (C.on) { setOn(false); return true; }
    return false;
  }
  function hint() {
    if (!C.on || !ok()) return null;
    const st = state();
    if (!st) return null;
    const o = st.owner;
    if (o.kind === 'box') return t('model.ev.crop.box', { name: o.name });
    if (o.kind === 'template') return t('model.ev.crop.template', { name: o.name });
    if (o.kind === 'linked') return t('model.ev.crop.linked');
    return t('model.ev.crop.drag');
  }
  K = EV.plug({
    buttons: () => {   // in the view's own bar, with the tools
      C.on = false; C.drag = null; C.sig = '';
      if (!mine(EV.state.key)) { C.toggle = C.dyn = null; return []; }
      C.toggle = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-crop': '', 'aria-pressed': 'false', onClick: () => setOn(!C.on) }, el('i', { className: 'bi bi-crop', 'aria-hidden': 'true' }), ' ' + K.A.t('model.ev.crop'));
      C.dyn = el('span', { className: 'bc-ev-hand', 'data-ev-crop-strip': '' });
      return [C.toggle, C.dyn];
    },
    uncropped: (key) => C.on && mine(key),
    bounds: (b) => {
      if (!C.on || !ok()) return;
      const st = state(), f = st && frameNow(st);
      if (!f) return;
      b.x0 = Math.min(b.x0, f[0]); b.x1 = Math.max(b.x1, f[2]); b.y0 = Math.min(b.y0, f[1]); b.y1 = Math.max(b.y1, f[3]);
    },
    annotation: true, draw, down, move, up, escape, hint,
  });
  window.bimcraftElevCrop = { state: C, owner: () => state()?.owner || null };
  return K;
}
