/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-standard-ui.js (MW.1687): the Drawing standard row of the Pens panel (pens-ui.js mounts it), its two windows and the
 * card that offers a standard for the project's country. The store is drawing-standard.js.
 *   row [data-ds-row]: list [data-ds-std], Save as own [data-ds-saveown], Name and countries [data-ds-edit], Delete [data-ds-delete],
 *   end [data-ds-end], size [data-ds-size], Line types [data-ds-linesbtn], what it sets [data-ds-sets], views with their own pens
 *   [data-ds-ownviews]. Card [data-ds-offer] with [data-ds-use] and [data-ds-notnow]. Test hook window.bimcraftDrawStd.
 */
import { el } from './ui-util.js';
import { isMetric } from './model-units.js';
import { LINE_KINDS } from './line-kinds.js';
import { END_KINDS, END_SIZE } from './dim-ends.js';
import { PEN_SETS, FOLLOW } from './pen-sets.js';
import { BUILTINS, DASH_KINDS, COUNTRIES, applyStandard, setEnds, setLineTypes, setOwnStandards, setCountry, findStandard, isChanged, fromCurrent, offerFor, parseDash } from './drawing-standard.js';
import { dt, countryName } from './drawing-standard-words.js';

export function mountDrawStd({ A, R, readFile, refill }) {
  const t = (...a) => A.t(...a);
  const nameOf = (s) => (s.key ? dt('model.ds.b.' + s.key) : s.name);
  const pen = () => R.ps.project?.set || '';
  const penName = (id) => (!id ? dt('model.ds.pen.today') : id === FOLLOW ? t('model.ps.follow') : PEN_SETS[id] ? t('model.ps.set.' + id) : R.ps.own.find((s) => s.id === id)?.name || id);
  function commit(theOp) {
    if (!A.ed()) { A.host.status(t('model.needs.ifc'), true); return false; }
    let why = null;
    A.commit(theOp, { label: dt('model.ds.what'), verb: t('model.verb.changed'), onError: (e, w) => { why = w; } });
    if (why) { A.host.status(why, true); return false; }
    readFile(); refill(); A.host.redraw?.();
    return true;
  }
  function use(std) {
    if (!commit(applyStandard(std))) return false;
    A.host.status(dt('model.ds.used', { name: nameOf(std) }));
    return true;
  }
  /** Views that have a pen choice of their own: a pen set or palette, or their own line pens. */
  const ownViews = () => new Set([...R.ps.views.keys(), ...[...R.file].filter(([, l]) => l.length).map(([k]) => k)]).size;

  // ------------------------------------------------------------------------------------------------ the windows
  function dialog(attr, title, body, onOk) {
    const err = el('p', { className: 'bc-input-err', role: 'alert', 'data-ds-err': '' });
    const dlg = el('dialog', { className: 'bc-dialog', [attr]: '' }, el('form', { method: 'dialog' }, el('h2', { className: 'bc-h' }, title), ...body, err,
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-ds-ok': '' }, dt('model.ds.save')), el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, dt('model.ds.cancel')))));
    dlg.querySelector('form').addEventListener('submit', (e) => { if (e.submitter?.value === 'ok' && !onOk((m) => { err.textContent = m; })) e.preventDefault(); });
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg);
    dlg.showModal();
    return dlg;
  }
  function ownDialog(std) {
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-ds-name': '', maxLength: 64, value: std ? std.name : dt('model.ds.newname') });
    const have = new Set(std?.countries || (R.ds.country ? [] : []));
    const list = el('select', { className: 'select-cc', multiple: true, size: 8, 'data-ds-countries': '' },
      ...COUNTRIES.map((c) => [countryName(c), c]).sort((a, b) => a[0].localeCompare(b[0])).map(([n, c]) => el('option', { value: c }, n)));
    for (const o of list.options) o.selected = have.has(o.value);
    dialog('data-ds-dialog', dt('model.ds.label'), [
      el('label', { className: 'bc-dlg-field' }, el('span', {}, dt('model.ds.name')), nm),
      el('label', { className: 'bc-dlg-field' }, el('span', {}, dt('model.ds.countries')), list),
    ], (say) => {
      const name = nm.value.trim(), countries = [...list.selectedOptions].map((o) => o.value);
      if (!name) { say(dt('model.ds.name')); return false; }
      if (std) return commit(setOwnStandards(R.ds.own.map((s) => (s.id === std.id ? { ...s, name, countries } : s))));
      const next = fromCurrent(R.ds, R.ps, name, countries);
      return commit(setOwnStandards([...R.ds.own, next], next.id));
    });
  }
  function linesDialog() {
    const inputs = DASH_KINDS.map((k) => {
      const i = el('input', { type: 'text', className: 'bc-input', 'data-ds-dash': k, inputmode: 'decimal', placeholder: LINE_KINDS[k].dash.join(', '), 'aria-label': t('sleg.line.' + k) });
      i.value = R.ds.dashes[k] ? R.ds.dashes[k].join(', ') : '';
      return i;
    });
    dialog('data-ds-lines', dt('model.ds.lines'), [el('p', { className: 'bc-muted' }, dt('model.ds.lines.lede')),
      el('table', { className: 'bc-pt-table' }, el('tbody', {}, ...DASH_KINDS.map((k, i) => el('tr', {}, el('td', {}, t('sleg.line.' + k)), el('td', {}, inputs[i], ' mm')))))], (say) => {
      const out = {};
      for (const [i, k] of DASH_KINDS.entries()) {
        const v = parseDash(inputs[i].value);
        if (v === false) { say(dt('model.ds.lines.bad', { name: t('sleg.line.' + k) })); return false; }
        if (v) out[k] = v;
      }
      return commit(setLineTypes(out));
    });
  }

  // ------------------------------------------------------------------------------------------------ the offer
  let card = null, asked = 0;
  const closeCard = () => { card?.remove(); card = null; };
  /** The card for the project's country; tiedOnly after a standards file (only a standard tied to the country is offered). */
  function offer({ tiedOnly = false } = {}) {
    closeCard();
    readFile();
    const std = offerFor(R.ds, pen(), isMetric(A.units()), { tiedOnly });
    if (!std) return false;
    const country = R.ds.country;
    card = el('div', { className: 'bc-ds-offer', role: 'status', 'data-ds-offer': std.id },
      el('p', {}, dt('model.ds.offer', { name: nameOf(std), country: countryName(country) })),
      el('p', { className: 'bc-lib-actions' },
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ds-use': '', onClick: () => { closeCard(); use(std); } }, dt('model.ds.use')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ds-notnow': '', onClick: closeCard }, dt('model.ds.notnow'))));
    // inside an open window (Project information) the card goes in it, so it can be answered there
    (document.querySelector('dialog[open]') || document.body).append(card);
    return true;
  }

  // ------------------------------------------------------------------------------------------------ the row
  function row(host) {
    if (host.querySelector('[data-ds-row]')) return;
    const std = el('select', { className: 'bc-mb-select field-cc', 'data-ds-std': '', 'aria-label': dt('model.ds.label') });
    std.addEventListener('change', () => { const s = findStandard(R.ds, std.value); if (s) use(s); else fill(); });
    const btn = (attr, key, fn) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', onClick: fn }, dt(key));
    const own = () => R.ds.own.find((s) => s.id === R.ds.chosen);
    const end = el('select', { className: 'bc-mb-select field-cc', 'data-ds-end': '', 'aria-label': dt('model.ds.end') }, ...END_KINDS.map((k) => el('option', { value: k }, dt('model.ds.end.' + k))));
    end.addEventListener('change', () => commit(setEnds({ kind: end.value, size: END_SIZE[end.value] })));
    const size = el('input', { type: 'number', className: 'bc-input bc-num', 'data-ds-size': '', min: 0.3, max: 10, step: 0.1, 'aria-label': dt('model.ds.size'), title: dt('model.ds.size') });
    size.addEventListener('change', () => commit(setEnds({ kind: end.value, size: Number(size.value) })));
    host.prepend(el('span', { className: 'bc-sub bc-ds-row', 'data-ds-row': '' },
      el('label', {}, el('span', {}, dt('model.ds.label')), ' ', std), ' ',
      btn('data-ds-saveown', 'model.ds.saveown', () => { if (A.ed()) ownDialog(null); else A.host.status(t('model.needs.ifc'), true); }),
      btn('data-ds-edit', 'model.ds.edit', () => { const s = own(); if (s) ownDialog(s); }),
      btn('data-ds-delete', 'model.ds.delete', () => { const s = own(); if (s) commit(setOwnStandards(R.ds.own.filter((x) => x.id !== s.id), '')); }), ' ',
      el('label', {}, el('span', {}, dt('model.ds.end')), ' ', end, ' ', size), ' ', btn('data-ds-linesbtn', 'model.ds.lines', () => { if (A.ed()) linesDialog(); }),
      el('span', { className: 'bc-ds-note', 'data-ds-sets': '' }), el('span', { className: 'bc-ds-note', 'data-ds-ownviews': '' }),
      el('span', { className: 'bc-ds-note', 'data-ds-starting': '' }, dt('model.ds.starting'))));
    fill();
  }
  function fill() {
    const q = (s) => A.root.querySelector(s), std = q('[data-ds-std]');
    if (!std) return;
    const changed = isChanged(R.ds, pen()), cur = findStandard(R.ds, R.ds.chosen);
    std.replaceChildren(el('option', { value: '', disabled: !!cur }, dt('model.ds.none')),
      ...[...BUILTINS, ...R.ds.own].map((s) => el('option', { value: s.id }, s.id === R.ds.chosen && changed ? dt('model.ds.changed', { name: nameOf(s) }) : nameOf(s))));
    std.value = cur ? cur.id : '';
    // a changed standard can be chosen again: the list then shows a line that is not it
    if (cur && changed) { std.prepend(el('option', { value: '=', hidden: true }, dt('model.ds.changed', { name: nameOf(cur) }))); std.value = '='; }
    const isOwn = !!R.ds.own.find((s) => s.id === R.ds.chosen);
    q('[data-ds-edit]').disabled = !isOwn; q('[data-ds-delete]').disabled = !isOwn;
    q('[data-ds-end]').value = R.ds.ends.kind; q('[data-ds-size]').value = String(R.ds.ends.size);
    q('[data-ds-sets]').textContent = dt('model.ds.sets', { pen: penName(pen()), lines: dt(Object.keys(R.ds.dashes).length ? 'model.ds.lines.own' : 'model.ds.lines.today'), end: dt('model.ds.end.' + R.ds.ends.kind), size: R.ds.ends.size });
    const n = ownViews(), o = q('[data-ds-ownviews]');
    o.hidden = !n; o.textContent = n ? dt('model.ds.ownviews', { n }) : '';
  }
  const api = {
    row, fill, offer, use: (id) => { const s = findStandard(R.ds, id); return s ? use(s) : false; },
    state: () => R.ds, ownViews,
    // the model may still be taking in the change before this one: the card waits until the file holds the country
    setCountry: (code) => {
      if (!commit(setCountry(code))) return false;
      closeCard();
      const n = ++asked;
      const wait = (left) => { if (n !== asked) return; readFile(); if (R.ds.country === code) offer(); else if (left > 0) setTimeout(() => wait(left - 1), 200); };
      wait(50);
      return true;
    },
  };
  window.bimcraftDrawStd = api;
  return api;
}
