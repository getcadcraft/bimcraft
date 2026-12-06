/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tempdims-ui.js — click-and-type dimensions on the plan (0.12.2 FX.729, FX.732; lane imtaar).
 *
 * Select one wall and its temporary dimensions appear: the distance to the nearest parallel wall on each side (and its length when the
 * plan's own length figures are switched off). A wall's length figure that the plan already shows is clickable too. Click a figure: a white
 * field opens on it, in the plan; type a length in the drawing's units, Enter sets it exactly (one undo step), Esc or a click elsewhere
 * leaves it. Nothing here edits by itself: each figure carries the call that does the work, so the numbers come from the same code as
 * the Properties fields (wall-square.js setLengthGrow / squareMove, model-grids.js gridSpacingMove), pins and locks refuse the same way.
 *
 * Other modules add figures: registerTempDims(fn), fn(A) -> [{ id, a, b, off, text, value, apply(mm) }] (plan mm; `off` is how far from
 * a-b the line is drawn, along the left of a to b, in mm). The picked grid line does it (model-grids-ui.js).
 */
import { el } from './ui-util.js';
import { fmtLen, parseLen } from './model-units.js';
import { changeWallsBy } from './model-ops.js';
import { setLengthGrow, squareMove, lengthFrom, MEASURE_FROM } from './wall-square.js';

const providers = [];
/** Another module's temporary dimensions (see the header). */
export const registerTempDims = (fn) => { if (!providers.includes(fn)) providers.push(fn); };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const unit = (v) => { const l = Math.hypot(v[0], v[1]); return l > 0 ? [v[0] / l, v[1] / l] : [1, 0]; };
const PARALLEL = Math.sin(1 * Math.PI / 180);

export function mountTempDims(modelUi) {
  let A = null;
  const R = { input: null, items: [] };
  const L = (mm) => fmtLen(mm, A.units());
  const t = (k, v) => A.t('tdim.' + k, v);
  const fromOf = () => (MEASURE_FROM.includes(A.S.wallFrom) ? A.S.wallFrom : 'center');

  /** The pinned / locked refusal comes from the operation itself (model layer): this only sends it. */
  const run = (op, key) => A.commit(op, { label: A.t('model.wall'), verb: A.t('model.verb.moved'), select: key ? [key] : undefined });

  /** The picked wall's temporary dimensions: the nearest parallel wall each side, and the length when the plan does not show it. */
  function wallItems() {
    if (A.S.tool !== 'select' || A.S.drag || !A.S.on || A.S.kind === 'rcp' || A.ask('elevationKey')) return [];
    const w = A.gripWall?.();
    if (!w || w.bulge || !(w.len > 1)) return [];
    const all = A.wallsHere(), from = fromOf(), u = unit(sub(w.b, w.a)), n = [-u[1], u[0]], Lw = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const out = [], key = A.kb() + w.id, px = A.pv().pxToMm(1);
    if (!A.S.dims) {
      const side = w.extSide === 'right' ? -1 : 1, len = lengthFrom(all, w, from);
      out.push({ id: 'len', a: w.a, b: w.b, off: side * (w.t / 2 + 18 * px), text: L(len), value: len, min: 10, apply: (mm) => run(changeWallsBy(w.guid, (ws) => setLengthGrow(ws, w.guid, mm, from, 'start')), key) });
    }
    for (const s of [1, -1]) {
      let best = null;
      for (const x of all) {
        if (x.guid === w.guid || x.bulge || !(x.len > 1)) continue;
        const e = unit(sub(x.b, x.a));
        if (Math.abs(cross(u, e)) > PARALLEL) continue;
        const gap = s * dot(sub(x.a, w.a), n);
        if (gap <= 1) continue;
        const s0 = dot(sub(x.a, w.a), u), s1 = dot(sub(x.b, w.a), u), lo = Math.max(0, Math.min(s0, s1)), hi = Math.min(Lw, Math.max(s0, s1));
        if (hi - lo < 1) continue;
        if (!best || gap < best.gap) best = { x, gap, lo, hi };
      }
      if (!best) continue;
      const half = (w.t + best.x.t) / 2, value = from === 'inside' ? best.gap - half : from === 'outside' ? best.gap + half : best.gap;
      if (!(value > 0)) continue;
      const m = (best.lo + best.hi) / 2, start = [w.a[0] + u[0] * m + n[0] * s * (from === 'inside' ? w.t / 2 : from === 'outside' ? -w.t / 2 : 0), w.a[1] + u[1] * m + n[1] * s * (from === 'inside' ? w.t / 2 : from === 'outside' ? -w.t / 2 : 0)];
      const end = [start[0] + n[0] * s * value, start[1] + n[1] * s * value];
      out.push({ id: 'side' + s, a: start, b: end, off: 0, text: L(value), value, min: 1, apply: (mm) => run(changeWallsBy(w.guid, (ws) => squareMove(ws, w.guid, -s * (mm - value))), key) });
    }
    return out;
  }
  /** The length figures the plan already draws (view.dims): the whole-wall one of each wall is clickable. */
  function shownItems() {
    const pv = A.pv();
    if (!pv || A.S.tool !== 'select' || !A.S.on || A.S.kind === 'rcp' || A.ask('elevationKey')) return [];
    const out = [], all = A.wallsHere();
    for (const d of pv.scene?.dims || []) {
      if (!d.overall || !d.wall || d.offPx === undefined) continue;
      const w = all.find((x) => x.guid === d.wall);
      if (!w || w.bulge) continue;
      const value = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]), from = d.from || fromOf(), key = A.kb() + w.id;
      out.push({ id: 'shown:' + w.guid, a: d.a, b: d.b, off: d.offPx / pv.scale, text: d.text, value, min: 10, apply: (mm) => run(changeWallsBy(w.guid, (ws) => setLengthGrow(ws, w.guid, mm, from, 'start')), key), shown: true });
    }
    return out;
  }
  const extra = () => { const out = []; for (const fn of providers) { try { out.push(...(fn(A) || [])); } catch (e) { /* a provider that cannot answer shows nothing */ } } return out; };
  const items = () => { R.items = [...wallItems(), ...extra(), ...shownItems()]; return R.items; };

  /** Where the figure's text sits, in canvas pixels. */
  function labelAt(d) {
    const pv = A.pv(), len = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) || 1, nn = [-(d.b[1] - d.a[1]) / len, (d.b[0] - d.a[0]) / len];
    return pv.toScreen([(d.a[0] + d.b[0]) / 2 + nn[0] * d.off, (d.a[1] + d.b[1]) / 2 + nn[1] * d.off]);
  }
  const canvasRect = () => A.pv().canvas.getBoundingClientRect();
  /** A click on a figure: inside a band along its line (the text's length, 11 px each side), so a click on the wall beside it still picks the wall. */
  function hit(e) {
    if (!e || e.clientX === undefined || e.ctrlKey || e.metaKey || e.shiftKey) return null;
    const r = canvasRect(), pv = A.pv();
    let best = null;
    for (const d of items()) {
      const c = labelAt(d), a = pv.toScreen(d.a), b = pv.toScreen(d.b), len = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      const dx = e.clientX - r.left - c.x, dy = e.clientY - r.top - c.y, along = Math.abs(dx * ux + dy * uy), across = Math.abs(-dx * uy + dy * ux);
      if (along <= d.text.length * 3.6 + 6 && across <= 11 && (!best || along + across < best.dist)) best = { d, dist: along + across, c };
    }
    return best;
  }

  function close() { const i = R.input; R.input = null; if (i) { i.dataset.done = '1'; i.remove(); } }
  function open(d) {
    close();
    const pv = A.pv(), r = canvasRect(), c = labelAt(d);
    const input = el('input', { type: 'text', className: 'bc-input bc-num', value: d.text, 'data-tdim-input': d.id, 'aria-label': t('aria'), autocomplete: 'off', spellcheck: false });
    Object.assign(input.style, { position: 'fixed', zIndex: '60', width: '7.5rem', background: '#fff', color: '#111', border: '2px solid #1d4ed8', borderRadius: '3px', padding: '2px 6px', font: '600 13px system-ui, sans-serif', textAlign: 'center', boxShadow: '0 2px 8px rgba(0,0,0,.25)' });
    const W = 120, H = 28;
    input.style.left = Math.max(4, Math.min(window.innerWidth - W - 4, r.left + c.x - W / 2)) + 'px';
    input.style.top = Math.max(4, Math.min(window.innerHeight - H - 4, r.top + c.y - H / 2)) + 'px';
    const apply = () => {
      const mm = parseLen(input.value, A.units());
      if (!Number.isFinite(mm)) { A.host.status(A.t('model.err.length'), true); input.select(); return; }
      if (!(mm >= d.min)) { A.host.status(t('toosmall', { min: L(d.min) }), true); input.select(); return; }
      close();
      if (Math.abs(mm - d.value) < 0.05) return;   // the same figure: nothing to do
      d.apply(mm);
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); apply(); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); A.drawOverlay(); }
    });
    input.addEventListener('blur', () => { if (!input.dataset.done) setTimeout(close, 0); });
    document.body.append(input);
    R.input = input;
    input.focus(); input.select();
    A.host.status(t('hint'));
  }

  A = modelUi.extend({
    overlay(o) { for (const d of wallItems().concat(extra())) o.dims.push({ a: d.a, b: d.b, off: d.off, text: d.text }); },
    selectClick(p, e) {
      if (!A.S.on || R.input) return false;
      const k = e && e.clientX !== undefined ? A.pv()?.hit(e.clientX, e.clientY) : null;
      if (typeof k === 'string' && k.startsWith('elevmark:')) return false;   // an elevation's mark opens its view (elev-edit-ui.js), even where a figure lies over it
      const h = hit(e);
      if (!h) return false;
      open(h.d);
      return true;
    },
    toolChanged() { close(); },
  });
  // for the tests: what is clickable now, with its place on screen
  if (typeof window !== 'undefined') window.bimcraftTempDims = { list: () => items().map((d) => { const c = labelAt(d), r = canvasRect(); return { id: d.id, text: d.text, value: d.value, x: r.left + c.x, y: r.top + c.y }; }), open: (id) => { const d = items().find((x) => x.id === id); if (d) open(d); return !!d; }, close };
  return { items, close };
}
