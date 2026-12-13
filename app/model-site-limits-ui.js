/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-site-limits-ui.js (MW.577): the "Flood and utilities…" dialog of the site panel [data-sl-dialog]: two lists, the flood records
 * and the utility connections, each with Add, Edit and Delete; every change is one undo step (A.commit). The records and checks are in
 * model-site-limits.js. Heights are typed in the units shown, in the same datum as the Levels list. Nothing is fetched or built in.
 *   openLimits(A, ctx)   A = the model UI's extend() handle, ctx = { W, L, read, t }
 *   limitSymbols(items)  the plan symbols of the utility connections
 */
import { readLimits, utilityProblems, addFlood, changeFlood, addUtility, changeUtility, removeLimits, UTILITY_KINDS, UTILITY_UNITS } from './model-site-limits.js';
import { fmtLen, parseLen } from './model-units.js';
import { el } from './ui-util.js';
import { modelTotals } from './model-site-totals.js';

const num = (s) => Number(String(s ?? '').replace(',', '.'));

export function openLimits(A, { W, t }) {
  const w0 = W();
  if (!w0) return;
  const u = A.units(), L = (mm) => fmtLen(mm, u);
  const field = (label, input) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), input);
  const inp = (attr, size = 10, value = '') => el('input', { type: 'text', className: 'bc-input bc-num', [attr]: '', size, value });
  const err = el('p', { className: 'bc-input-err', role: 'alert' });
  const fl = el('ul', { className: 'bc-list', 'data-sl-floods': '' }), ul = el('ul', { className: 'bc-list', 'data-sl-utils': '' });
  let editing = null;   // { list: 'floods'|'utilities', guid }

  // flood form
  const f = { name: inp('data-sl-fname', 14), level: inp('data-sl-flevel', 9), free: inp('data-sl-ffree', 9, L(0)), ref: inp('data-sl-fref', 10), x0: inp('data-sl-fx0', 7), y0: inp('data-sl-fy0', 7), x1: inp('data-sl-fx1', 7), y1: inp('data-sl-fy1', 7) };
  // utility form
  const kindSel = el('select', { className: 'bc-mb-select field-cc', 'data-sl-ukind': '' }, ...UTILITY_KINDS.map((k) => el('option', { value: k }, t('site.sl.kind.' + k))));
  const unitSel = el('select', { className: 'bc-mb-select field-cc', 'data-sl-uunit': '' });
  const x = { name: inp('data-sl-uname', 14), cap: inp('data-sl-ucap', 8), ref: inp('data-sl-uref', 10), ax: inp('data-sl-uax', 8), ay: inp('data-sl-uay', 8), note: inp('data-sl-unote', 20) };
  const fillUnits = () => { unitSel.replaceChildren(...UTILITY_UNITS[kindSel.value].map((k) => el('option', { value: k }, k))); unitSel.disabled = !UTILITY_UNITS[kindSel.value].length; x.cap.disabled = unitSel.disabled; };
  kindSel.addEventListener('change', fillUnits); fillUnits();

  const siteU = (mm) => String(Math.round(mm * 1000) / 1000);
  function render() {
    let d; try { d = readLimits(W()); } catch (e) { d = { floods: [], utilities: [] }; }
    let rows = []; try { rows = utilityProblems(W(), { totals: modelTotals(W(), t), t, all: d }).rows; } catch (e) { /* no status */ }
    const num3 = (v, unit) => String(Math.round(v * 1000) / 1000) + ' ' + unit;
    const status = (kind) => { const r = rows.find((x) => x.kind === kind); return !r ? '' : ' [' + (r.status === 'nototal' ? t('site.sl.nototal') : t('site.sl.' + r.status, { demand: num3(r.demand, r.unit), figure: r.figure })) + ']'; };
    const btn = (label, attr, fn) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '' }, label); b.addEventListener('click', fn); return b; };
    fl.replaceChildren(...(d.floods.length ? d.floods.map((it) => el('li', { 'data-sl-frow': it.guid },
      el('span', {}, (it.name || t('site.sl.flood')) + ': ' + t('site.sl.row.flood', { level: L(it.level), free: L(it.freeboard), area: it.pts ? t('site.sl.area.some') : t('site.sl.area.all') }) + (it.reference ? ' (' + it.reference + ')' : '') + ' '),
      btn(t('site.sl.edit'), 'data-sl-fedit', () => { editing = { list: 'floods', guid: it.guid }; f.name.value = it.name; f.level.value = L(it.level); f.free.value = L(it.freeboard); f.ref.value = it.reference; const p = it.pts; if (p) { f.x0.value = siteU(Math.min(...p.map((q) => q[0]))); f.y0.value = siteU(Math.min(...p.map((q) => q[1]))); f.x1.value = siteU(Math.max(...p.map((q) => q[0]))); f.y1.value = siteU(Math.max(...p.map((q) => q[1]))); } else for (const k of ['x0', 'y0', 'x1', 'y1']) f[k].value = ''; fok.textContent = t('site.sl.save'); }),
      btn(t('site.sl.del'), 'data-sl-fdel', () => go(removeLimits([it.guid]), t('site.sl.flood'), t('model.verb.deleted')))))
      : [el('li', { className: 'bc-muted' }, t('site.sl.none'))]));
    ul.replaceChildren(...(d.utilities.length ? d.utilities.map((it) => el('li', { 'data-sl-urow': it.guid },
      el('span', {}, (it.name ? it.name + ': ' : '') + t('site.sl.kind.' + it.kind) + (it.capacity > 0 ? ' ' + it.capacity + ' ' + it.unit : '') + (it.at ? ' @ ' + siteU(it.at[0]) + ', ' + siteU(it.at[1]) : '') + (it.reference ? ' (' + it.reference + ')' : '') + status(it.kind) + ' '),
      btn(t('site.sl.edit'), 'data-sl-uedit', () => { editing = { list: 'utilities', guid: it.guid }; kindSel.value = it.kind; fillUnits(); unitSel.value = it.unit || UTILITY_UNITS[it.kind][0] || ''; x.name.value = it.name; x.cap.value = it.capacity || ''; x.ref.value = it.reference; x.ax.value = it.at ? siteU(it.at[0]) : ''; x.ay.value = it.at ? siteU(it.at[1]) : ''; x.note.value = it.note; uok.textContent = t('site.sl.save'); }),
      btn(t('site.sl.del'), 'data-sl-udel', () => go(removeLimits([it.guid]), t('site.sl.utility'), t('model.verb.deleted')))))
      : [el('li', { className: 'bc-muted' }, t('site.sl.none'))]));
  }
  /** One change = one undo step; the lists are drawn again when the model is back. */
  function go(op, label, verb) {
    err.textContent = '';
    A.commit(op, { label, verb });
    editing = null; fok.textContent = t('site.sl.add'); uok.textContent = t('site.sl.add');
    for (const i of [...Object.values(f), ...Object.values(x)]) if (i !== f.free) i.value = ''; f.free.value = L(0);
    const wait = (n) => setTimeout(() => { if ((A.S.busy || A.S.reloading || A.S.queue?.length) && n < 600) wait(n + 1); else render(); }, 50);
    wait(0);
  }
  const fok = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-sl-fok': '' }, t('site.sl.add'));
  fok.addEventListener('click', () => {
    const level = parseLen(f.level.value, u), free = parseLen(f.free.value || '0', u);
    if (!Number.isFinite(level) || !Number.isFinite(free) || free < 0) { err.textContent = t('model.err.sl.level'); return; }
    let pts = null;
    if ([f.x0, f.y0, f.x1, f.y1].some((i) => i.value.trim() !== '')) {
      const v = [f.x0, f.y0, f.x1, f.y1].map((i) => num(i.value)), [x0, y0, x1, y1] = v;
      if (!v.every(Number.isFinite) || x0 === x1 || y0 === y1) { err.textContent = t('model.err.sl.area'); return; }
      pts = [[Math.min(x0, x1), Math.min(y0, y1)], [Math.max(x0, x1), Math.min(y0, y1)], [Math.max(x0, x1), Math.max(y0, y1)], [Math.min(x0, x1), Math.max(y0, y1)]];
    }
    const spec = { level, freeboard: free, pts, name: f.name.value, reference: f.ref.value };
    if (editing?.list === 'floods') go(changeFlood(editing.guid, spec), t('site.sl.flood'), t('model.verb.changed'));
    else go(addFlood(spec), t('site.sl.flood'), t('model.verb.added'));
  });
  const uok = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-sl-uok': '' }, t('site.sl.add'));
  uok.addEventListener('click', () => {
    const kind = kindSel.value, none = !UTILITY_UNITS[kind].length;
    const cap = none ? 0 : num(x.cap.value || '0');
    if (!none && !(cap >= 0)) { err.textContent = t('model.err.sl.capacity'); return; }
    const hasAt = x.ax.value.trim() !== '' || x.ay.value.trim() !== '', at = hasAt ? [num(x.ax.value), num(x.ay.value)] : null;
    if (at && !at.every(Number.isFinite)) { err.textContent = t('model.err.sl.area'); return; }
    const spec = { kind, capacity: cap, unit: none ? '' : unitSel.value, at, name: x.name.value, reference: x.ref.value, note: x.note.value };
    if (editing?.list === 'utilities') go(changeUtility(editing.guid, spec), t('site.sl.utility'), t('model.verb.changed'));
    else go(addUtility(spec), t('site.sl.utility'), t('model.verb.added'));
  });

  const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-sl-h', 'data-sl-dialog': '' },
    el('form', { method: 'dialog' },
      el('h2', { className: 'bc-h', id: 'bc-sl-h' }, t('site.sl.title')),
      el('p', { className: 'bc-muted' }, t('site.sl.lead')),
      el('h3', { className: 'bc-h' }, t('site.sl.floods')), fl,
      field(t('site.sl.f.name'), f.name), field(t('site.sl.f.level', { unit: u }), f.level), field(t('site.sl.f.free'), f.free),
      el('p', { className: 'bc-muted' }, t('site.sl.f.area')),
      field(t('site.sl.f.min'), el('span', {}, f.x0, ' ', f.y0)), field(t('site.sl.f.max'), el('span', {}, f.x1, ' ', f.y1)),
      field(t('site.sc.ref'), f.ref), el('p', {}, fok),
      el('h3', { className: 'bc-h' }, t('site.sl.utils')), ul,
      field(t('site.sc.kind'), kindSel), field(t('site.sl.u.cap'), el('span', {}, x.cap, ' ', unitSel)), field(t('site.sl.u.at'), el('span', {}, x.ax, ' ', x.ay)),
      field(t('site.sc.name'), x.name), field(t('site.sc.ref'), x.ref), field(t('site.sl.u.note'), x.note), el('p', {}, uok),
      err,
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'close', 'data-sl-close': '' }, t('site.sl.close')))));
  dlg.addEventListener('close', () => dlg.remove());
  A.root.append(dlg);
  render();
  dlg.showModal();
}

/** Plan symbols for the connections: a ring with a cross at the point, its kind and capacity beside it. */
export function limitSymbols(utilities, toPlan, label) {
  const out = [];
  for (const it of utilities) {
    const p = it.at && toPlan([it.at])[0];
    if (!p) continue;
    const r = 300;
    out.push({ key: -1, lines: [[p[0] - r, p[1], p[0] + r, p[1]], [p[0], p[1] - r, p[0], p[1] + r]], arcs: [{ c: p, r, a0: 0, a1: Math.PI * 2 }], texts: [{ p: [p[0] + r * 1.4, p[1]], h: 250, rot: 0, text: label(it) }], color: '--layer-blue' });
  }
  return out;
}
