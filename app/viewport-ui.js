/* SPDX-License-Identifier: Apache-2.0 */
/**
 * viewport-ui.js: MW.1529, the sheet editor's parts for a placed view's viewport type and crop (views-ui.js openSheet).
 *   mountViewportUi(ctx) → { bits(v, me) → [elements for the selected view's row], overlay(ov, me) }
 * ctx: D (the draft sheet), el, t, icon, field, dialog, btn, W (), run (op, meta) → why | null, status (text, error),
 * paper () → [w, h] mm, sel () → index, draw (), activate (i).
 */
import { BUILTIN_TYPES, dragCrop, uncrop, TYPE_NAME } from './viewport-types.js';
import { readViewportTypes, saveViewportType, deleteViewportType } from './views-model.js';
import { turnPt } from './plan-turn.js';

const NS = 'http://www.w3.org/2000/svg';
const HANDLES = [['nw', -1, 1], ['n', 0, 1], ['ne', 1, 1], ['e', 1, 0], ['se', 1, -1], ['s', 0, -1], ['sw', -1, -1], ['w', -1, 0]];
const hasCrop = (v) => v.kind !== 'schedule' && v.kind !== 'view3d';
const r2 = (x) => Math.round(x * 100) / 100;

export function mountViewportUi(ctx) {
  const { D, el, t, icon, field, dialog, btn } = ctx;
  let cropping = null;   // the placed view (the record itself) whose crop handles show
  const own = () => { try { return readViewportTypes(ctx.W()); } catch (e) { return []; } };
  const builtinName = (b) => t('model.vp.type.' + b.key);

  function bits(v, me) {
    const sel = el('select', { className: 'select-cc', 'data-sh-vptype': '' }, ...BUILTIN_TYPES.map((b) => el('option', { value: b.name }, builtinName(b))), ...own().map((x) => el('option', { value: x.name }, x.name)));
    sel.value = v.type || '';
    if (sel.value !== (v.type || '')) sel.value = '';
    sel.addEventListener('change', () => { if (sel.value) v.type = sel.value; else delete v.type; ctx.draw(); });
    const edit = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-vptypes': '', title: t('model.vp.edit.tip') }, t('model.vp.edit'));
    edit.addEventListener('click', openTypes);
    const out = [field(t('model.vp.type'), sel), edit];
    if (hasCrop(v)) {
      const on = cropping === v;
      const crop = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-crop': '', 'aria-pressed': on ? 'true' : 'false', title: t('model.vp.crop.tip') }, icon('bi-crop'), ' ' + t('model.vp.crop'));
      crop.addEventListener('click', () => { cropping = on ? null : v; if (cropping) ctx.status(t('model.vp.crop.on')); ctx.draw(); });
      out.push(crop);
      if (v.crop && me?.full) {
        const reset = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-cropreset': '' }, t('model.vp.crop.reset'));
        reset.addEventListener('click', () => { const at = uncrop({ bb: me.bb, full: me.full, ratio: me.ratio, turn: me.turn, at: [v.x, v.y] }); v.x = r2(at[0]); v.y = r2(at[1]); delete v.crop; cropping = null; ctx.draw(); });
        out.push(reset);
      }
    }
    const act = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-activate': '', title: t('model.vp.activate.tip') }, icon('bi-pencil-square'), ' ' + t('model.vp.activate'));
    act.addEventListener('click', () => ctx.activate(ctx.sel()));
    out.push(act);
    return out;
  }

  /** The crop handles of the view being cropped, on the sheet's overlay (ov, already in the page). */
  function overlay(ov, views) {
    const v = D.views[ctx.sel()], me = v && views.find((o) => o.i === ctx.sel());
    if (!v || cropping !== v || !me?.bb) { if (cropping && cropping !== v) cropping = null; return; }
    const [pw, ph] = ctx.paper(), px = pw / (ov.getBoundingClientRect().width || pw), size = 11 * px;
    const make = (name, attrs) => { const n = document.createElementNS(NS, name); for (const [k, x] of Object.entries(attrs)) n.setAttribute(k, x); ov.append(n); return n; };
    // where a handle of the box `bb` (middle at `at` on the sheet) is, in sheet mm
    const spot = (bb, at, sx, sy) => { const q = turnPt([sx * (bb.x1 - bb.x0) / 2 / me.ratio, sy * (bb.y1 - bb.y0) / 2 / me.ratio], me.turn || 0); return [at[0] + q[0], at[1] + q[1]]; };
    const corners = (bb, at) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = spot(bb, at, a, b); return p[0] + ',' + (ph - p[1]); }).join(' ');
    const line = make('polygon', { points: corners(me.bb, [v.x, v.y]), fill: 'none', 'data-sh-cropline': '', 'pointer-events': 'none' });
    const marks = HANDLES.map(([h, sx, sy]) => {
      const p = spot(me.bb, [v.x, v.y], sx, sy), r = make('rect', { x: p[0] - size / 2, y: ph - p[1] - size / 2, width: size, height: size, 'data-sh-crophandle': h });
      r.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        const box = ov.getBoundingClientRect(), at = [v.x, v.y];
        let got = null;
        r.setPointerCapture?.(e.pointerId);
        const move = (ev) => {
          const point = [(ev.clientX - box.left) * pw / box.width, ph - (ev.clientY - box.top) * ph / box.height];
          got = dragCrop({ bb: me.bb, full: me.full, ratio: me.ratio, turn: me.turn, at, handle: h, point });
          const c = got.crop, bb = c ? { x0: c[0], y0: c[1], x1: c[2], y1: c[3] } : me.full;
          line.setAttribute('points', corners(bb, got.at));
          for (const m of marks) { const q = spot(bb, got.at, m.sx, m.sy); m.r.setAttribute('x', q[0] - size / 2); m.r.setAttribute('y', ph - q[1] - size / 2); }
        };
        const up = (ev) => {
          r.removeEventListener('pointermove', move); r.removeEventListener('pointerup', up); r.removeEventListener('pointercancel', up);
          if (!got || ev.type !== 'pointerup') { if (got) ctx.draw(); return; }
          if (got.crop) v.crop = got.crop; else delete v.crop;
          v.x = r2(got.at[0]); v.y = r2(got.at[1]);
          if (!v.ratio) v.ratio = me.ratio;   // cropping keeps the scale the view had
          ctx.draw();
        };
        r.addEventListener('pointermove', move); r.addEventListener('pointerup', up); r.addEventListener('pointercancel', up);
      });
      return { r, sx, sy };
    });
  }

  function openTypes() {
    const list = el('div', { 'data-vp-list': '' });
    const said = el('p', { className: 'bc-input-err', role: 'alert', 'data-vp-said': '' });
    const verb = (k) => t('model.verb.' + k);
    const row = (old) => {
      const name = el('input', { type: 'text', className: 'bc-input', 'data-vp-name': '', value: old?.name || '', maxLength: TYPE_NAME, placeholder: old ? '' : t('model.vp.newname'), 'aria-label': t('model.vp.name') });
      const boxes = ['title', 'line', 'scale', 'frame'].map((k) => { const c = el('input', { type: 'checkbox', ['data-vp-' + k]: '' }); c.checked = old ? old[k] : k !== 'frame'; return [k, c]; });
      const take = () => {
        const type = { name: name.value.trim(), ...Object.fromEntries(boxes.map(([k, c]) => [k, c.checked])) };
        const taken = BUILTIN_TYPES.some((b) => [b.name, builtinName(b)].some((n) => n && n.toLowerCase() === type.name.toLowerCase()));
        if (!type.name || taken) { said.textContent = t('model.err.vp.name'); return; }
        const why = ctx.run(saveViewportType(type, old?.name || null), { label: type.name, verb: verb(old ? 'changed' : 'made') });
        said.textContent = why || '';
        if (why) return;
        if (old) for (const v of D.views) if (v.type === old.name) v.type = type.name;
        paint(); ctx.draw();
      };
      const save = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-vp-save': '' }, old ? t('model.vp.apply') : t('model.vp.add'));
      save.addEventListener('click', take);
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); take(); } });
      const del = old ? el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-vp-delete': '' }, t('model.vp.delete')) : null;
      del?.addEventListener('click', () => {
        const why = D.views.some((v) => v.type === old.name) ? t('model.err.vp.used') : ctx.run(deleteViewportType(old.name), { label: old.name, verb: verb('deleted') });
        said.textContent = why || '';
        if (!why) { paint(); ctx.draw(); }
      });
      return el('div', { className: 'bc-sh-sel', 'data-vp-row': old?.name || '' }, field(t('model.vp.name'), name), ...boxes.map(([k, c]) => el('label', {}, c, ' ' + t('model.vp.part.' + k))), save, del || '');
    };
    const paint = () => list.replaceChildren(...own().map(row), row(null));
    paint();
    dialog({ 'data-vp-dialog': '' }, t('model.vp.edit.title'), [el('p', { className: 'bc-muted' }, t('model.vp.edit.note')), list, said], [btn('cancel', t('model.sh.close'))], () => null);
  }
  return { bits, overlay, stop() { cropping = null; } };
}
