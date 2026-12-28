/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stages/changes-ui.js: the "Change orders" part of the Project stages section (MW.1564): the contract and the totals, the list with
 * Approve, Reject and Reopen by name, the form to make and edit an order, and the log as CSV. The rules are in changes.js.
 *
 *   changesView(ui, c) → [nodes]     ui = stages-ui.js's own controls and helpers; c = its cached read of the model
 *   draftFromInstruction(ui, c, record)   opens the form filled from a site instruction
 */
import { el } from '../ui-util.js';
import { readCostSettings } from '../cost5d.js';
import * as CO from './changes.js';
import * as RC from './records.js';

const NAME_KEY = 'bimcraft.co.by';
const lastName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } };
const keepName = (v) => { try { localStorage.setItem(NAME_KEY, v); } catch (e) { /* storage off: the box starts empty */ } };
const money = (v) => (v === null || v === undefined ? '' : v.toLocaleString('en-US', { maximumFractionDigits: 2 }));
const STATE_CHIP = { proposed: 'open', approved: 'approved', rejected: 'revise' };

export function draftFromInstruction(ui, c, record) {
  ui.S.coEdit = null;
  ui.S.coDraft = CO.fromInstruction(record, c.extras);
  ui.S.open.co = true;
  ui.render();
  ui.body.querySelector('[data-st-co-form]')?.scrollIntoView({ block: 'nearest' });
}

export function changesView(ui, c) {
  const { S, T, body, btn, input, select, field, chip, table } = ui;
  const orders = CO.readChanges(c.history, c.extras), contract = CO.readContract(c.w);
  const priced = (() => { try { return readCostSettings(c.w).currency || ''; } catch (e) { return ''; } })();
  const currency = priced || contract.currency;
  const cur = (v) => money(v) + (currency ? ' ' + currency : '');
  const q = (a) => body.querySelector('[' + a + ']');
  const totals = CO.changeTotals(orders, contract), kids = [];

  if (orders.length || contract.sum !== null || contract.end) {
    const lines = [
      ['approved', T('co.sum.approved', { n: totals.approved.n, cost: cur(totals.approved.cost), days: totals.approved.days })],
      ['pending', T('co.sum.pending', { n: totals.pending.n, cost: cur(totals.pending.cost), days: totals.pending.days })],
      ['rejected', T('co.sum.rejected', { n: totals.rejected })],
      totals.revisedSum !== null ? ['revised-sum', T('co.sum.revised', { sum: cur(totals.revisedSum), contract: cur(contract.sum) })] : null,
      totals.revisedEnd ? ['revised-end', T('co.sum.end', { date: totals.revisedEnd, end: contract.end, days: totals.approved.days })] : null,
      totals.uncosted ? ['uncosted', T('co.sum.uncosted', { n: totals.uncosted })] : null,
    ].filter(Boolean);
    kids.push(el('div', { 'data-st-co-totals': true }, lines.map(([k, text]) => el('div', { 'data-st-co-total': k }, text))), el('p', { className: 'bc-muted' }, T('co.confirm.values')));
  }

  if (orders.length) {
    const rows = [];
    for (const o of orders) {
      const locked = o.state !== 'proposed';
      const tr = el('tr', { 'data-st-co': o.id, 'data-st-status': o.state, className: 'st-click', title: T('co.row.title') },
        el('td', {}, o.ref),
        el('td', {}, el('button', { type: 'button', className: 'st-link', 'data-st-select': true }, o.title), el('div', { className: 'bc-muted' }, [o.date, o.by, o.cause ? T('si.cause.' + o.cause) : '', o.co.from.length ? T('co.from', { list: o.co.from.join(', ') }) : '', o.elements.length ? T('co.elements', { n: o.elements.length }) : ''].filter(Boolean).join(', '))),
        el('td', { className: 'st-n', 'data-label': T('co.h.cost') }, o.co.cost === null ? '–' : cur(o.co.cost)), el('td', { className: 'st-n', 'data-label': T('co.h.days') }, o.co.days === null ? '–' : String(o.co.days)),
        el('td', {}, chip(STATE_CHIP[o.state], T('co.state.' + o.state))),
        el('td', { 'data-label': o.decided ? T('co.h.by') : false }, o.decided ? el('div', {}, o.decided.by, el('div', { className: 'bc-muted' }, o.decided.on + (o.decided.note ? ': ' + o.decided.note : ''))) : ''),
        el('td', {}, locked ? btn(T('co.act.reopen'), 'data-st-co-reopen', () => ask(o, 'proposed'))
          : [btn(T('co.act.approve'), 'data-st-co-approve', () => ask(o, 'approved')), ' ', btn(T('co.act.reject'), 'data-st-co-reject', () => ask(o, 'rejected'))],
        ' ', btn(T('co.act.edit'), 'data-st-co-edit', () => { S.coEdit = o.id; S.coDraft = null; S.coAsk = null; ui.render(); q('data-st-co-form')?.scrollIntoView({ block: 'nearest' }); }),
        ' ', btn('×', 'data-st-record-remove', () => {
          if (globalThis.confirm && !globalThis.confirm(T('co.confirm.remove', { ref: o.ref }))) return;
          if (ui.commit(RC.removeRecordOp(o.id), T('co.undo.remove', { ref: o.ref }))) ui.say(T('co.removed', { ref: o.ref }));
        }, 'st-x')));
      // a click anywhere on the row (but its other buttons) selects the order's elements
      tr.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.hasAttribute('data-st-select')) ui.selectElements(o.elements); });
      rows.push(tr);
      if (S.coAsk?.id === o.id) rows.push(el('tr', { 'data-st-co-ask': S.coAsk.state }, el('td', { colSpan: 7 }, el('div', { className: 'st-form' },
        el('div', { className: 'st-grid' }, field(T('co.f.name'), input('data-st-co-ask-by', lastName(), 'text', { maxlength: 120 })), field(T(S.coAsk.state === 'proposed' ? 'co.f.note.reopen' : 'co.f.note'), input('data-st-co-ask-note', '', 'text', { maxlength: 1000 }))),
        btn(T('co.ask.' + S.coAsk.state), 'data-st-co-ask-go', () => {
          const by = q('data-st-co-ask-by').value.trim(), note = q('data-st-co-ask-note').value, state = S.coAsk.state, asked = S.coAsk;
          S.coAsk = null;   // the commit draws the list again
          const res = change(() => CO.setChangeStatusOp(o.id, state, { by, on: ui.today(), note }), T('co.undo.' + state, { ref: o.ref }));
          if (res) { keepName(by); ui.say(T('co.done.' + state, { ref: o.ref })); } else S.coAsk = asked;
        }), ' ', btn(T('stages.cancel'), 'data-st-co-ask-cancel', () => { S.coAsk = null; ui.render(); })))));
    }
    kids.push(el('div', { className: 'st-scroll' }, table([T('co.h.ref'), T('co.h.title'), T('co.h.cost') + (currency ? ' (' + currency + ')' : ''), T('co.h.days'), T('co.h.state'), T('co.h.by'), ''], rows, 'data-st-co-table')));
    kids.push(btn(T('co.log.save'), 'data-st-co-csv', () => {
      const csv = CO.changeCsv(CO.changeLogRows(orders, { t: T, currency, contract }));
      ui.download((ui.fileName() || 'model').replace(/\.ifc$/i, '') + '-change-orders.csv', String.fromCharCode(0xfeff) + csv, 'text/csv');
      ui.say(T('co.log.saved', { n: orders.length }));
    }));
  } else kids.push(el('p', { className: 'bc-muted', 'data-st-co-none': true }, T('co.none')));

  // make the operation (it refuses bad input at once) and run it as one undo step
  function change(make, label) {
    let made;
    try { made = make(); } catch (err) { ui.say(err.key ? T(err.key, err.fill) : String(err.message || err), true); return null; }
    const r = ui.commit(made, label);
    if (!r) ui.message();
    return r;
  }
  function ask(o, state) { S.coAsk = { id: o.id, state }; ui.render(); q('data-st-co-ask-by')?.focus(); }

  // ---- the order form ----
  const old = S.coEdit ? orders.find((o) => o.id === S.coEdit) : null;
  if (S.coEdit && !old) S.coEdit = null;
  const d = old ? { title: old.title, cause: old.cause, note: old.note, from: old.co.from, cost: old.co.cost, days: old.co.days, elements: old.elements, by: old.by, date: old.date } : S.coDraft || {};
  const locked = !!old && old.state !== 'proposed';
  const fixedEls = old || S.coDraft ? d.elements || [] : null;
  const amount = (attr, v, was) => [input(attr, v === null || v === undefined ? '' : String(v), 'text', { inputmode: 'decimal', maxlength: 24, disabled: locked }), was ? el('span', { className: 'bc-muted', 'data-st-co-was': true }, T('co.was', { v: was })) : null];
  kids.push(el('h5', {}, old ? T('co.form.edit', { ref: old.ref }) : T('co.form.new')), el('div', { className: 'st-form', 'data-st-co-form': true },
    el('div', { className: 'st-grid' }, field(T('co.f.title'), input('data-st-c-title', d.title || '', 'text', { maxlength: 200 })), field(T('si.f.cause'), select('data-st-c-cause', [['', '–'], ...RC.CAUSES.map((k) => [k, T('si.cause.' + k)])], d.cause || '')),
      field(T('co.f.by'), input('data-st-c-by', d.by ?? lastName(), 'text', { maxlength: 120 })), field(T('si.f.date'), input('data-st-c-date', d.date || ui.today(), 'date')),
      el('label', { className: 'st-field' }, el('span', { className: 'bc-muted' }, T('co.f.cost') + (currency ? ' (' + currency + ')' : '')), amount('data-st-c-cost', d.cost, d.oldCost)),
      el('label', { className: 'st-field' }, el('span', { className: 'bc-muted' }, T('co.f.days')), amount('data-st-c-days', d.days, d.oldTime))),
    field(T('co.f.from'), input('data-st-c-from', (d.from || []).join(', '), 'text', { maxlength: 400, placeholder: T('co.f.from.ph') })),
    field(T('co.f.what'), input('data-st-c-note', d.note || '', 'text', { maxlength: 2000 })),
    locked ? el('p', { className: 'bc-muted', 'data-st-co-locked': true }, T('co.locked')) : null,
    el('p', { className: 'bc-muted', 'data-st-co-els': true }, fixedEls ? T('co.form.els', { n: fixedEls.length }) : T('shop.f.elements', { n: ui.selected().length })),
    old ? [btn(T('co.form.take'), 'data-st-co-take', () => { const n = ui.selected(); if (change(() => CO.editChangeOp(old.id, { elements: n }), T('co.undo.edit', { ref: old.ref }))) ui.say(T('co.saved', { ref: old.ref })); }), ' '] : null,
    btn(T(old ? 'co.form.save' : 'co.form.add'), 'data-st-co-save', () => {
      const v = (a) => q(a).value;
      const spec = { title: v('data-st-c-title'), cause: v('data-st-c-cause'), by: v('data-st-c-by'), date: v('data-st-c-date'), from: v('data-st-c-from'), note: v('data-st-c-note') };
      if (!locked) { spec.cost = v('data-st-c-cost'); spec.days = v('data-st-c-days'); }
      const run = () => (old ? CO.editChangeOp(old.id, spec) : CO.recordChangeOp({ ...spec, elements: fixedEls || ui.selected(), sheets: S.coDraft?.sheets || [], issue: c.history.issues.at(-1)?.id || '' }));
      const draft = S.coDraft, editing = S.coEdit;
      let made;
      try { made = run(); } catch (err) { ui.say(err.key ? T(err.key, err.fill) : String(err.message || err), true); return; }
      S.coEdit = null; S.coDraft = null;   // the commit draws the form again, empty
      const r = ui.commit(made, old ? T('co.undo.edit', { ref: old.ref }) : T('co.undo.add'));
      if (r) ui.say(T(old ? 'co.saved' : 'co.added', { ref: r.ref })); else { S.coEdit = editing; S.coDraft = draft; ui.message(); }
    }),
    old || S.coDraft ? [' ', btn(T('stages.cancel'), 'data-st-co-cancel', () => { S.coEdit = null; S.coDraft = null; ui.render(); })] : null));

  // ---- the contract ----
  kids.push(el('h5', {}, T('co.contract')), el('div', { className: 'st-form', 'data-st-co-contract': true },
    el('div', { className: 'st-grid' }, field(T('co.contract.sum') + (currency ? ' (' + currency + ')' : ''), input('data-st-k-sum', contract.sum === null ? '' : String(contract.sum), 'text', { inputmode: 'decimal', maxlength: 24 })),
      field(T('co.contract.end'), input('data-st-k-end', contract.end, 'date')),
      priced ? null : field(T('co.contract.currency'), input('data-st-k-currency', contract.currency, 'text', { maxlength: 3, placeholder: 'EUR' }))),
    el('p', { className: 'bc-muted' }, priced ? T('co.contract.priced', { code: priced }) : T('co.contract.help')),
    btn(T('co.contract.save'), 'data-st-k-save', () => {
      const spec = { sum: q('data-st-k-sum').value, end: q('data-st-k-end').value, currency: priced ? contract.currency : q('data-st-k-currency').value };
      if (change(() => CO.setContractOp(spec), T('co.undo.contract'))) ui.say(T('co.contract.saved'));
    })));
  return kids;
}
