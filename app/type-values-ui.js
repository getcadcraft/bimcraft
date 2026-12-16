/* SPDX-License-Identifier: Apache-2.0 */
/**
 * type-values-ui.js: the "Type values" part of Properties for one door, window or wall (MW.809): the values its type keeps, each
 * worked out for this element, and the two boxes to add or change one [data-tv]. A thin adapter over type-values.js; one undo step a change.
 *
 *   mountTypeValues({ modelUi, t, status }) → { values(kind, key) }
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, fmtArea, fmtVolMm3, isMetric } from './model-units.js';
import { literalUnit, formulaWords } from './schedule-layouts.js';
import { readTypeValues, saveTypeValues, withValue, withoutValue, workOut, typeValueId, VALUE_FIELDS, MAX_VALUES } from './type-values.js';

export function mountTypeValues({ modelUi, t, status }) {
  let A = null;
  const T = (k, v) => t('typeval.' + k, v);
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const values = (kind, key) => { const w = W(); return w ? readTypeValues(w).get(typeValueId(kind, key)) || [] : []; };
  const words = () => ({ units: t('sched.fx.cell.units'), zero: t('sched.fx.cell.zero'), value: t('sched.fx.cell.value'), error: t('sched.fx.cell.error'), yes: t('sched.yes'), no: t('sched.no') });
  const why = (e) => {
    if (['noname', 'badname', 'reserved', 'manyv', 'used', 'loop'].includes(e.code)) return T('err.' + e.code, { name: e.name || '', label: e.label || '', max: MAX_VALUES });
    const s = formulaWords(e, t);
    return e.label ? T('err.line', { label: e.label, why: s }) : s;
  };
  function shown(c) {
    const U = A.units();
    if (c.n !== null && c.kind === 'length') return fmtLen(c.n, U);
    if (c.n !== null && c.kind === 'area') return fmtArea(c.n, U);
    if (c.n !== null && c.kind === 'volume') return fmtVolMm3(c.n, isMetric(U) ? 'm' : 'ftin');
    if (c.n !== null && c.kind !== 'text') return String(Number(c.n.toPrecision(12)));
    return c.text || '–';
  }
  /** kind, the type's key, this element's sizes (mm), and how many elements of the model have this type. */
  function section(kind, key, dims, count, rows) {
    const list = values(kind, key);
    const error = el('p', { className: 'bc-muted bc-fx-err', 'data-tv-error': '', role: 'alert', hidden: true });
    const fail = (e) => { error.textContent = why(e); error.hidden = false; };
    const name = el('input', { type: 'text', className: 'bc-input', maxLength: 80, placeholder: T('name.ph'), 'aria-label': T('name'), 'data-tv-name': '', autocomplete: 'off' });
    const expr = el('input', { type: 'text', className: 'bc-input', maxLength: 500, placeholder: T('expr.' + (kind === 'wall' ? 'wall' : 'opening')), 'aria-label': T('expr'), 'data-tv-expr': '', autocomplete: 'off', spellcheck: false, title: T('fields', { fields: VALUE_FIELDS[kind].join(', ') }) });
    const save = (next) => {
      let failed = null;
      A.commit(saveTypeValues(kind, key, next), { label: T('undo'), verb: t('model.verb.changed'), onError: (e, text) => { failed = text || e.message; } });
      if (failed) { error.textContent = failed; error.hidden = false; }
      return !failed;
    };
    const add = () => {
      const r = withValue(kind, values(kind, key), { name: name.value, expr: expr.value, unit: literalUnit(A.units()) });
      if (r.error) { fail(r.error); return; }
      const said = name.value.trim();
      if (save(r.values)) status(T('saved', { name: said }));
    };
    for (const i of [name, expr]) i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); add(); } });
    const results = workOut(kind, list, dims, { words: words() });
    const items = results.map((c) => {
      const use = el('button', { type: 'button', className: 'bc-fx-use btn-link-cc', title: T('change'), 'data-tv-use': c.name }, c.name + ' = ' + c.expr);
      use.addEventListener('click', () => { name.value = c.name; expr.value = c.expr; error.hidden = true; expr.focus(); });
      const gone = el('button', { type: 'button', className: 'bc-fx-x btn-icon-cc', title: T('remove', { name: c.name }), 'aria-label': T('remove', { name: c.name }), 'data-tv-remove': c.name }, '×');
      gone.addEventListener('click', () => { const r = withoutValue(kind, values(kind, key), c.name); if (r.error) fail(r.error); else save(r.values); });
      return el('div', {}, el('div', { className: 'bc-fx-item' }, use, gone), el('div', { 'data-tv-result': c.name }, shown(c)));
    });
    const add1 = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-tv-add': '' }, T('add'));
    add1.addEventListener('click', add);
    rows.push(el('dt', {}, T('h')), el('dd', { 'data-tv': kind }, ...items, name, expr, add1, error, el('span', { className: 'bc-sub', 'data-tv-note': '' }, T('note.' + kind, { n: count }))));
  }
  A = modelUi.extend({
    wallProps(x, kit) {
      if (!x.typeKey) return;
      const count = (A.S.data?.walls || []).filter((y) => y.typeKey === x.typeKey).length;
      section('wall', x.typeKey, { length: x.len, height: x.height, thickness: x.t }, count, kit.rows);
    },
    openingProps(o, kit) {
      const key = o.family || o.typeKey;
      if (!key) return;
      const count = (A.S.data?.openings || []).filter((y) => y.kind === o.kind && (y.family || y.typeKey) === key).length;
      section(o.kind, key, { width: o.width, height: o.height, sill: o.sill }, count, kit.rows);
    },
  });
  return { values };
}
