/* SPDX-License-Identifier: Apache-2.0 */
/**
 * schedule-cells-ui.js — typing and pasting in the Schedules table (MW.203). What can be typed in and what it writes is
 * schedule-cells.js; this is the keyboard and the clipboard: double-click or F2 (or Enter) starts, Enter saves, Escape leaves, Tab and
 * Shift+Tab go to the next cell that can be typed in, the arrow keys move when not typing, paste fills down and right from the cell.
 *
 *   mountScheduleCells({ api: () → the plan's API, status }) → { decorate(box, { laid, table, source, w }) }
 */
import { el } from './ui-util.js';
import { cellsOf, editOf, planPaste, writeCells } from './schedule-cells.js';
import { modelCells, planModel } from './schedule-model-cells.js';   // MW.860: materials and sizes

export function mountScheduleCells({ api, status = () => {} }) {
  const S = { cur: null, back: null, ctx: null, box: null, input: null, editing: null };
  const t = (k, v) => api().t(k, v);
  const opts = () => ({ units: api().units(), yes: t('sched.yes'), no: t('sched.no') });

  const cellKey = (c) => c.id + '|' + c.colId;
  const tds = () => [...(S.box?.querySelectorAll('td[data-cell]') || [])];
  const editable = () => tds().filter((td) => td.dataset.edit);
  function focus(td) {
    if (!td) return;
    for (const x of tds()) x.tabIndex = -1;
    td.tabIndex = 0;
    td.focus({ preventScroll: false });
    S.cur = td.dataset.cell;
  }
  const find = (key) => tds().find((td) => td.dataset.cell === key) || null;

  /** The element lines as they are shown, for the arrow keys and for paste. */
  const grid = () => [...S.box.querySelectorAll('tbody tr[data-msched-row]')].map((tr) => [...tr.children]);

  const reasonText = (k) => (String(k).includes('.') ? t(k) : t('propsheet.why.' + k));

  /** MW.860: before materials and sizes are written, say how many elements change. → 'type' | 'element' | null (cancel). */
  function ask({ n, others, column }) {
    return new Promise((done) => {
      let answer = null;
      const button = (attr, cls, text, v) => el('button', { type: 'button', className: cls + ' btn-sm-cc', [attr]: '', onClick: () => { answer = v; dlg.close(); } }, text);
      const dlg = el('dialog', { className: 'bc-dialog bc-dlg-parts', 'data-sched-ask': '', 'aria-label': t('sched.model.ask.title') },
        el('div', { className: 'dlg-head-cc' }, el('h2', { className: 'bc-h' }, t('sched.model.ask.title'))),
        el('div', { className: 'dlg-body-cc' }, el('p', {}, others ? t('sched.model.ask.shared', { column, n, total: n + others, others }) : t('sched.model.ask.row', { column, n }))),
        el('div', { className: 'dlg-foot-cc' },
          button('data-sched-ask-type', 'btn-plot', t('sched.model.ask.change', { n: n + others }), 'type'),
          others ? button('data-sched-ask-element', 'btn-line', t('sched.model.ask.only', { n }), 'element') : null,
          button('data-sched-ask-cancel', 'btn-line', t('findtable.ask.cancel'), null)));
      dlg.addEventListener('close', () => { dlg.remove(); done(answer); });
      dlg.addEventListener('keydown', (e) => e.stopPropagation());
      document.body.append(dlg);
      dlg.showModal();
    });
  }

  function commit(edits, opts_ = {}) {
    const model = edits.filter((e) => e.kind === 'model');
    if (!model.length) { write(edits, opts_); return; }
    const key = S.cur, rest = edits.filter((e) => e.kind !== 'model');
    let plan;
    try { plan = planModel(api().ed(), model, { units: api().units() }); } catch (e) { console.error(e); status(e.key ? t(e.key) : t('model.err.failed', { why: e.message || e }), true); return; }
    const back = () => { S.cur = key; S.back = { key, until: Date.now() + 5000 }; restore(); };
    if (!plan.changes) {
      if (plan.skipped.length) status(t('sched.cell.pasted.none', { why: [...new Set(plan.skipped.map((x) => reasonText(x.reason)))].join(', ') }), true);
      if (rest.length) write(rest, opts_); else back();
      return;
    }
    const go = (scope) => write(edits, { ...opts_, scope });
    if (plan.n <= 1 && !plan.others) { go('type'); return; }
    const columns = [...new Set(model.map((e) => S.ctx.laid.head[S.ctx.laid.colIds.indexOf(e.colId)]))].join(', ');
    ask({ n: plan.n, others: plan.others, column: columns }).then((scope) => { if (scope) { S.cur = key; go(scope); } else back(); });
  }

  function write(edits, { label, single = false, skipped = {}, scope = null } = {}) {
    const A = api(), key = S.cur;
    S.back = { key, until: Date.now() + 15000 };
    const why = (list) => Object.entries(list).map(([k, n]) => t('sched.cell.skip.' + k, { n })).join(', ');
    const done = ({ changed, failed }) => {
      const all = { ...skipped };
      if (failed.length) all.refused = (all.refused || 0) + failed.length;
      if (failed.length && single && edits[0].kind === 'model') { setTimeout(() => status(t('sched.model.some', { n: changed, why: [...new Set(failed.map((f) => reasonText(f.key)))].join(', ') }), true), 0); return; }
      const n = Object.values(all).reduce((a, b) => a + b, 0);
      setTimeout(() => {
        if (single && !n) return;
        status(n ? t('sched.cell.pasted.some', { n: changed, m: n, why: why(all) }) : t('sched.cell.pasted', { n: changed }), !!failed.length);
      }, 0);
    };
    const onError = (e) => { status(/^(model|sched|ifcedit)\./.test(e.key || '') ? t(e.key) : t('model.err.failed', { why: e.message || e }), true); S.back = { key, until: Date.now() + 5000 }; };
    A.commit(writeCells(edits, { merge: A.mergeJournals, done, units: A.units(), scope }), { label, verb: t('model.verb.changed'), select: A.selectedKeys(), onError });
  }

  function start(td, first = null) {
    if (S.input || !td?.dataset.edit) return;
    const [li, j] = td.dataset.fig.split(':').map(Number);
    const cell = S.ctx.cells(li, j);
    if (!cell.ok) return;
    const shown = td.dataset.shown;
    const input = el('input', { type: 'text', className: 'bc-input bc-cell-input', 'data-cell-input': '', value: first ?? shown, maxLength: 255, 'aria-label': S.ctx.laid.head[j], autocomplete: 'off', size: Math.max(4, shown.length + 2) });
    S.input = input;
    S.editing = td.dataset.cell;
    let over = false;
    const end = (save, move = 0, to = null) => {
      if (over) return;
      over = true;
      const value = input.value;
      S.input = null;
      td.replaceChildren(shown);
      const list = editable(), at = list.indexOf(td);
      const next = move ? list[at + move] || null : null;
      if (move && next) S.cur = next.dataset.cell;
      else if (to) S.cur = to;   // another cell was clicked: the focus goes there after the redraw
      if (save) {
        const e = editOf(cell, value, { ...opts(), shown });
        if (e.error) { status(t(e.error), true); focus(td); return; }
        if (e.edit) {
          commit([e.edit], { label: t('sched.cell.undo', { column: S.ctx.laid.head[j] }), single: true });
          if (move && next && e.edit.kind !== 'model') { S.back = { key: next.dataset.cell, until: Date.now() + 15000, edit: true }; restore(); }   // a model cell may ask first
          return;
        }
      }
      if (move && next) { focus(next); start(next); } else if (move !== null) focus(td);
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } else if (e.key === 'Tab') { e.preventDefault(); end(true, e.shiftKey ? -1 : 1); }
    });
    // a click elsewhere saves. A redraw of the table also blurs the box while it is still in the page: a moment later it is not, and
    // decorate() has put the typed words back in a new box
    input.addEventListener('blur', (e) => { const to = e.relatedTarget?.dataset?.cell || null; queueMicrotask(() => { if (!over && input.isConnected && document.activeElement !== input) end(true, null, to); }); });
    for (const ev of ['click', 'dblclick', 'paste']) input.addEventListener(ev, (e) => e.stopPropagation());
    td.replaceChildren(input);
    input.focus();
    if (first === null) input.select();
  }

  /** After a change the table is drawn again (more than once while the model reloads): the focus goes back to its cell. */
  function restore() {
    const b = S.back;
    if (!b || Date.now() > b.until || S.input) return;
    const a = document.activeElement;
    if (a && a !== document.body && !S.box.contains(a)) return;
    const td = find(b.key);
    if (!td) return;
    focus(td);
    if (b.edit) start(td);
  }

  function keys(e, td) {
    if (S.input) return;
    // preventDefault also tells the app's own key handlers (tools, Delete, commands) that this key is taken
    const take = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.ctrlKey || e.metaKey) { if (e.key.toLowerCase() === 'v' || e.key.toLowerCase() === 'c') e.stopPropagation(); return; }   // the cell's own paste, not the model's
    if (e.altKey) return;
    const g = grid(), r = g.findIndex((row) => row.includes(td)), c = r >= 0 ? g[r].indexOf(td) : -1;
    const go = (x) => { take(); if (x) focus(x); };
    if (e.key === 'ArrowUp') go(g[r - 1]?.[c]); else if (e.key === 'ArrowDown') go(g[r + 1]?.[c]);
    else if (e.key === 'ArrowLeft') go(g[r]?.[c - 1]); else if (e.key === 'ArrowRight') go(g[r]?.[c + 1]);
    else if (e.key === 'F2' || e.key === 'Enter') { take(); S.back = null; start(td); }
    else if (e.key === 'Tab') {
      const list = editable(), all = tds(), here = all.indexOf(td);
      const next = e.shiftKey ? [...list].reverse().find((x) => all.indexOf(x) < here) : list.find((x) => all.indexOf(x) > here);
      if (next) go(next);   // past the last one, Tab leaves the table as usual
    } else if (e.key === 'Delete' || e.key === 'Backspace' || e.key.length === 1) take();   // never the elements behind the cell, never a tool
  }
  // on the window, before the plan's and the ribbon's own key handlers, which all leave a key alone once it is taken
  window.addEventListener('keydown', (e) => { const td = e.target?.closest?.('td[data-cell]'); if (td && td === e.target && S.box?.contains(td)) keys(e, td); }, true);

  function paste(e, td) {
    if (S.input) return;
    e.preventDefault();
    e.stopPropagation();
    const text = e.clipboardData?.getData('text/plain') || '';
    if (!text) return;
    const g = grid(), r = g.findIndex((row) => row.includes(td));
    if (r < 0) return;
    const shaped = g.map((row) => row.map((x) => { const [li, j] = x.dataset.fig.split(':').map(Number); return { cell: S.ctx.cells(li, j), shown: x.dataset.shown }; }));
    const p = planPaste(shaped, [r, g[r].indexOf(td)], text, opts());
    if (!p.edits.length) {
      const why = Object.entries(p.skipped).map(([k, n]) => t('sched.cell.skip.' + k, { n })).join(', ');
      status(why ? t('sched.cell.pasted.none', { why }) : t('sched.cell.pasted', { n: 0 }), !!why);
      return;
    }
    S.cur = td.dataset.cell;
    commit(p.edits, { label: t('sched.cell.undo.paste'), skipped: p.skipped });
  }

  function decorate(box, ctx) {
    const open = S.input ? { key: S.editing, value: S.input.value } : null;   // the model reloaded while a cell was being typed
    S.box = box;
    S.input = null;
    const table = box.querySelector('[data-sched-laid]');
    if (!table) return;
    let model = null;
    try { if (api().ed()) model = modelCells(api().ed(), ctx.laid.lines.flatMap((l) => (l.kind === 'row' ? l.ids || [] : []))); } catch (e) { console.error(e); }
    const cells = cellsOf({ source: ctx.source, table: ctx.table, laid: ctx.laid, snap: api().S.data, w: ctx.w, model });
    S.ctx = { ...ctx, cells };
    let first = null;
    for (const th of table.querySelectorAll('tbody tr.bc-sch-group th')) th.title = t('sched.cell.why.line');
    for (const td of table.querySelectorAll('td[data-fig]')) {
      const [li, j] = td.dataset.fig.split(':').map(Number), line = ctx.laid.lines[li];
      const c = cells(li, j);
      if (line.kind !== 'row') { td.title = t('sched.cell.why.line'); td.dataset.why = 'line'; continue; }
      td.dataset.shown = td.textContent;
      td.dataset.cell = (line.ids || []).join(',') + '|' + ctx.laid.colIds[j];
      td.tabIndex = -1;
      if (c.ok) {
        td.dataset.edit = c.kind;
        td.classList.add('bc-cell-edit');
        if (c.fromType) { td.title = t('sched.cell.fromtype'); td.dataset.fromtype = ''; }
        if (c.kind === 'model' && c.n > 1) { td.title = t('sched.model.several', { n: c.n }); td.dataset.several = String(c.n); }
        first = first || td;
      } else { td.title = c.detail ? t('findtable.why.' + c.detail) : t('sched.cell.why.' + c.why); td.dataset.why = c.detail || c.why; td.classList.add('bc-ft-gray'); }
      td.addEventListener('click', () => focus(td));
      td.addEventListener('dblclick', (e) => { e.preventDefault(); e.stopPropagation(); S.back = null; start(td); });
      td.addEventListener('paste', (e) => paste(e, td));
    }
    const was = S.cur && find(S.cur);
    const stop = was || first || tds()[0];
    if (stop) stop.tabIndex = 0;
    const a = document.activeElement, at = open && find(open.key);
    if (at && (!a || a === document.body || box.contains(a))) { focus(at); start(at, open.value); } else restore();
  }

  return { decorate };
}
