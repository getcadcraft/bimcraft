/* SPDX-License-Identifier: Apache-2.0 */
/**
 * find-table-ui.js — the Table panel of Find (MW.610): what was found, one row each, columns chosen from the property index, cells
 * typed in. The work is find-table.js (and the property sheet's writer under it); this is the grid: double click or F2 or Enter types,
 * Enter saves, Escape leaves, Tab and Shift+Tab go to the next cell that can be typed in, arrows move, Shift+Down picks a run of cells,
 * Ctrl+D fills the first value of the run down it, paste fills a block. Every edit batch is one undo step.
 * Replace (the bar's button) finds and replaces plain text in the text columns of the rows that pass the filters, as one Undo.
 * MW.558: Material cells suggest the project's materials; a value that belongs to a shared type asks once (all of the type, or only the
 * elements edited) before anything is written.
 *
 *   mountFindTable(host) → { open({ keys, name, run }), update(keys, run), picked(), changed(), close() }
 *   host = { root, editor() → IfcEditor | null, model() → loaded model | null, selection() → [keys], select(keys) (pick and zoom), status(text, isError),
 *            download(name, data, type), fileName(), applied(guids, ids) → Promise (redraw), t(key, vars), readSets() }
 */
import { el } from './ui-util.js';
import { KEY_SPAN } from './ifc-model.js';
import { tableToCsv, tableToXlsx } from './props-sheet.js';
import { parquetTable } from './parquet-write.js';
import { buildTable, pickColumns, cellState, sortRows, filterRows, fillDown, pasteEdits, applyEdits, exportTable, readColumns, withColumns, COLUMNS_KEY, replaceEdits, checkEdits, textColumns } from './find-table.js';
import { readMaterials } from './project-materials.js';
import { ModelWriter } from './model-write.js';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const SHOWN = 1000;
const ASK_OVER = 2000;   // Replace all of more cells than this asks first

export function mountFindTable(host) {
  const t = (k, v) => host.t(k, v);
  const S = { items: [], table: null, cols: [], filters: {}, sort: null, name: '', run: null, cur: null, sel: null, input: null, foreign: 0, chooser: false, query: '' };
  const panel = el('section', { className: 'bc-ft', 'data-ftb-panel': '', 'data-phone': 'keep', hidden: true, 'aria-label': t('findtable.title') });
  host.root.append(panel);

  const colLabel = (id) => { const c = S.table?.cols.find((x) => x.id === id); return c?.fixed ? t('findtable.col.' + id.toLowerCase()) : id; };
  const rows = () => filterRows(sortRows(S.table.rows, S.sort?.col, S.sort?.dir || 1), S.filters, S.table.units);
  const keyOf = (guid) => S.items.find((i) => i.guid === guid)?.key;

  /** Keys → { key, guid } of the open model; the keys of other models are counted. */
  function resolve(keys) {
    const e = host.editor(), m = host.model();
    S.items = []; S.foreign = 0; S.others = new Map();
    if (!e || !m) return;
    const kb = m.keyBase || 0, models = host.models ? host.models() : [];
    for (const k of keys) {
      if (k < kb || k >= kb + KEY_SPAN) {
        const o = models.find((x) => x.model && x.editor && k >= (x.model.keyBase || 0) && k < (x.model.keyBase || 0) + KEY_SPAN);
        let g = '';
        try { g = o ? o.editor.api.GetLine(o.editor.mid, k - (o.model.keyBase || 0), false)?.GlobalId?.value : ''; } catch (err) { g = ''; }
        if (!o || !g) { S.foreign++; continue; }
        if (!S.others.has(o)) S.others.set(o, []);
        S.others.get(o).push({ key: k, guid: String(g) });
        S.items.push({ key: k, guid: 'm:' + (o.name || '') + ':' + g });
        continue;
      }
      let g = '';
      try { g = e.api.GetLine(e.mid, k - kb, false)?.GlobalId?.value; } catch (err) { g = ''; }
      if (g) S.items.push({ key: k, guid: String(g) });
    }
  }
  function load() {
    const e = host.editor();
    S.ed = e;
    const own = S.items.filter((i) => !i.guid.startsWith('m:')).map((i) => i.guid);
    const foreign = [...(S.others || new Map())].map(([o, list]) => ({ ed: o.editor, guids: list.map((i) => i.guid), name: o.name || '', linked: !!o.link }));
    S.table = e ? buildTable(e, own, { foreign }) : { cols: [], rows: [], count: 0 };
    const gone = new Set(S.table.rows.map((r) => r.guid));
    S.items = S.items.filter((i) => gone.has(i.guid));   // an element deleted since: its row goes
    const mem = S.name ? readColumns(localStorage.getItem(COLUMNS_KEY) || '{}')[S.name] : null;
    S.cols = pickColumns(S.table, S.cols.length && !mem ? S.cols : mem);
    S.filters = Object.fromEntries(Object.entries(S.filters).filter(([id]) => S.cols.includes(id)));
    if (S.sort && !S.cols.includes(S.sort.col)) S.sort = null;
  }
  const remember = () => { if (!S.name) return; try { localStorage.setItem(COLUMNS_KEY, JSON.stringify(withColumns(localStorage.getItem(COLUMNS_KEY) || '{}', S.name, S.cols))); } catch (e) { /* this tab only */ } };

  const say = (text, isError = false) => { const p = panel.querySelector('[data-ftb-line]'); if (p) { p.textContent = text; p.classList.toggle('bc-err', !!isError); } host.status(text, isError); };

  function render() {
    if (panel.hidden || !S.table) return;
    const list = rows(), picked = new Set(host.selection());
    const head = el('tr', {}, el('th', { scope: 'col', className: 'bc-ft-n' }, '#'), S.cols.map((id) => {
      const on = S.sort?.col === id, state = cellState(S.table, id);
      return el('th', { scope: 'col', 'aria-sort': on ? (S.sort.dir > 0 ? 'ascending' : 'descending') : 'none', title: state.ok ? '' : t('findtable.why.readonly') },
        el('button', { type: 'button', className: 'bc-linkbtn', 'data-ftb-sort': id, onClick: () => { S.sort = on && S.sort.dir < 0 ? null : { col: id, dir: on ? -1 : 1 }; render(); } }, colLabel(id), on ? (S.sort.dir > 0 ? ' ▲' : ' ▼') : ''));
    }));
    const filt = el('tr', { className: 'bc-ft-filter' }, el('td', {}), S.cols.map((id) => {
      const inp = el('input', { type: 'text', className: 'bc-input', 'data-ftb-filter': id, value: S.filters[id] || '', 'aria-label': t('findtable.filter.of', { column: colLabel(id) }), placeholder: t('findtable.filter') });
      inp.addEventListener('input', () => { S.filters[id] = inp.value; clearTimeout(S.ft); S.ft = setTimeout(() => { render(); panel.querySelector('[data-ftb-filter="' + CSS.escape(id) + '"]')?.focus(); }, 250); });
      return el('td', {}, inp);
    }));
    const body = list.slice(0, SHOWN).map((r, ri) => {
      const key = keyOf(r.guid);
      const tr = el('tr', { 'data-ftb-row': r.guid, className: picked.has(key) ? 'is-picked' : '' }, el('th', { scope: 'row', className: 'bc-ft-n', title: r.pinned ? t('findtable.pinned') : r.lock ? t('findtable.why.' + r.lock, { model: r.modelName }) : '' }, String(ri + 1), r.pinned ? el('i', { className: 'bi bi-pin-angle-fill', 'aria-hidden': 'true', 'data-ftb-pin': '' }) : null));
      S.cols.forEach((id, ci) => {
        const st = cellState(S.table, id, r), v = r.v[id];
        const shown = v === true ? t('prop.yes') : v === false ? t('prop.no') : String(v ?? '');
        const td = el('td', { 'data-ftb-cell': ri + ':' + ci, tabIndex: -1, className: st.ok ? 'bc-cell-edit' : 'bc-ft-gray', title: st.ok ? '' : t('findtable.why.' + st.why, r.lock ? { model: r.modelName } : undefined) }, shown);
        if (st.ok) td.dataset.edit = '1';
        td.dataset.shown = shown;
        td.addEventListener('click', (e) => { if (!S.input) { S.cur = [ri, ci]; S.sel = { c: ci, a: ri, b: e.shiftKey && S.sel ? ri : ri }; focus(td); if (key !== undefined && !e.shiftKey) host.select([key]); if (!st.ok && (id === 'Material' || r.mm && id in r.mm)) say(td.title); } });
        td.addEventListener('dblclick', (e) => { e.preventDefault(); start(td); });
        td.addEventListener('paste', (e) => paste(e, ri, ci));
        td.addEventListener('keydown', (e) => keys(e, td, ri, ci));
        tr.append(td);
      });
      return tr;
    });
    const table = el('table', { className: 'bc-ft-table', 'data-ftb-grid': '', role: 'grid' }, el('thead', {}, head, filt), el('tbody', {}, body));
    const wrap = panel.querySelector('[data-ftb-wrap]');
    const top = wrap?.scrollTop || 0;
    S.list = list;
    panel.querySelector('[data-ftb-wrap]').replaceChildren(table);
    panel.querySelector('[data-ftb-wrap]').scrollTop = top;
    const more = list.length > SHOWN ? ' ' + t('findtable.more', { n: list.length - SHOWN }) : '';
    panel.querySelector('[data-ftb-count]').textContent = t('findtable.count', { n: list.length, m: S.table.rows.length }) + (S.foreign ? ' ' + t('findtable.foreign', { n: S.foreign }) : '') + more;
    if (S.cur) { const td = cellAt(S.cur[0], S.cur[1]); if (td) { td.tabIndex = 0; if (S.refocus) { S.refocus = false; td.focus({ preventScroll: true }); } } }
    markRange();
    if (rbox() && !rbox().hidden) { replaceColumns(); recount(); }
  }
  const cellAt = (r, c) => panel.querySelector('[data-ftb-cell="' + r + ':' + c + '"]');
  function focus(td) { if (!td) return; for (const x of panel.querySelectorAll('td[tabindex="0"]')) x.tabIndex = -1; td.tabIndex = 0; td.focus({ preventScroll: false }); const [r, c] = td.dataset.ftbCell.split(':').map(Number); S.cur = [r, c]; }
  function markRange() {
    for (const x of panel.querySelectorAll('.is-range')) x.classList.remove('is-range');
    if (!S.sel) return;
    for (let r = Math.min(S.sel.a, S.sel.b); r <= Math.max(S.sel.a, S.sel.b); r++) cellAt(r, S.sel.c)?.classList.add('is-range');
  }

  /** A value of a type that other elements share: all of them, or only the edited ones? → 'type' | 'element' | null (cancel). */
  function askScope({ n, what }) {
    return new Promise((done) => {
      let answer = null;
      const pick = (v) => () => { answer = v; dlg.close(); };
      const button = (attr, cls, key, v) => el('button', { type: 'button', className: cls + ' btn-sm-cc', [attr]: '', onClick: pick(v) }, t(key, { n }));
      const dlg = el('dialog', { className: 'bc-dialog bc-dlg-parts', 'data-ftb-ask': '', 'aria-label': t('findtable.ask.title') },
        el('div', { className: 'dlg-head-cc' }, el('h2', { className: 'bc-h' }, t('findtable.ask.title'))),
        el('div', { className: 'dlg-body-cc' }, el('p', {}, t('findtable.ask.' + what, { n }))),
        el('div', { className: 'dlg-foot-cc' }, button('data-ftb-ask-type', 'btn-plot', 'findtable.ask.type', 'type'),
          button('data-ftb-ask-element', 'btn-line', 'findtable.ask.element', 'element'), button('data-ftb-ask-cancel', 'btn-line', 'findtable.ask.cancel', null)));
      dlg.addEventListener('close', () => { dlg.remove(); done(answer); });
      dlg.addEventListener('keydown', (e) => e.stopPropagation());
      document.body.append(dlg);
      dlg.showModal();
    });
  }
  const MINE = new Set(['readonly', 'linked', 'model']);
  const reason = (k, fill) => (MINE.has(k) ? t('findtable.skipwhy.' + k) : String(k).includes('.') ? t(k, fill) : t('propsheet.why.' + k));
  async function commit(edits, label, before = []) {
    const e = host.editor();
    if (!e || (!edits.length && !before.length)) { say(t('findtable.changed', { n: 0 })); return; }
    if (S.busy) return;
    let r;
    S.busy = true;
    try {
      const opts = { label, verb: t('model.verb.changed') };
      r = applyEdits(e, S.table, edits, opts);
      if (r.ask) {
        const scope = await askScope(r.ask);
        if (!scope) { say(t('findtable.changed', { n: 0 })); S.refocus = true; render(); return; }
        r = applyEdits(e, S.table, edits, { ...opts, scope });
      }
    } catch (err) { say(err.key ? t(err.key) : String(err.message || err), true); return; } finally { S.busy = false; }
    if (r.changed) { try { await host.applied(r.guids, r.ids); } catch (err) { console.error(err); } }
    resolve(S.items.map((i) => i.key));
    S.refocus = true;
    load(); render();
    const why = new Map();
    const fills = new Map();
    for (const s of r.skipped) { why.set(s.reason, (why.get(s.reason) || 0) + 1); fills.set(s.reason, s.fill); }
    for (const s of before) why.set(s.why, (why.get(s.why) || 0) + s.n);
    const tail = [...why].map(([k, n]) => t('findtable.skip', { n, why: reason(k, fills.get(k)) })).join(', ');
    say(t('findtable.changed', { n: r.changed }) + (r.same ? ' ' + t('findtable.same', { n: r.same }) : '') + (tail ? ' ' + tail : ''), !!(r.skipped.length || before.length));
  }

  // ---- find and replace in the text cells of the rows that pass the filters
  const rbox = () => panel.querySelector('[data-ftb-replace]');
  const R = () => ({ find: rbox().querySelector('[data-ftr-find]').value, replace: rbox().querySelector('[data-ftr-with]').value, col: rbox().querySelector('[data-ftr-col]').value, matchCase: rbox().querySelector('[data-ftr-case]').checked, whole: rbox().querySelector('[data-ftr-whole]').checked });
  /** What Replace all would do now: the cells and elements that change, and the cells left out, by reason. */
  function plan() {
    const q = R(), e = host.editor();
    const found = replaceEdits(S.table, rows(), S.cols, { ...q, colIds: q.col ? [q.col] : null });
    const chk = e ? checkEdits(e, S.table, found.edits) : { cells: 0, elements: 0, skipped: [] };
    const why = new Map(found.skipped.map((s) => [s.why, s.n]));
    for (const s of chk.skipped) why.set(s.reason, (why.get(s.reason) || 0) + 1);
    return { q, found, chk, why };
  }
  /** The column list follows the columns shown; the count line follows what is typed. */
  function replaceColumns() {
    const sel = rbox().querySelector('[data-ftr-col]'), was = sel.value;
    const ids = textColumns(S.table, S.cols);
    sel.replaceChildren(el('option', { value: '' }, t('findtable.replace.every')), ...ids.map((id) => el('option', { value: id }, colLabel(id))));
    sel.value = ids.includes(was) ? was : '';
  }
  function count() {
    if (!rbox() || rbox().hidden || !S.table) return;
    const line = rbox().querySelector('[data-ftr-count]'), all = rbox().querySelector('[data-ftr-all]');
    let text = '', can = false;
    if (R().find) {
      try {
        const { chk, why } = plan();
        can = chk.cells > 0;
        const parts = [can ? t('findtable.replace.will', { cells: t('findtable.replace.cells', { n: chk.cells }), elements: t('findtable.replace.elements', { n: chk.elements }) }) : t('findtable.replace.none')];
        for (const [k, n] of why) parts.push(t('findtable.replace.cannot', { n, why: reason(k) }));
        text = parts.join(' · ');
      } catch (err) { text = err.key ? t(err.key) : String(err.message || err); }
    }
    if (line.textContent !== text) line.textContent = text;
    all.disabled = !can;
  }
  const recount = () => { clearTimeout(S.rt); S.rt = setTimeout(count, 200); };
  function askMany(n) {
    return new Promise((done) => {
      let yes = false;
      const dlg = el('dialog', { className: 'bc-dialog bc-dlg-parts', 'data-ftr-ask': '', 'aria-label': t('findtable.replace.ask.title') },
        el('div', { className: 'dlg-head-cc' }, el('h2', { className: 'bc-h' }, t('findtable.replace.ask.title'))),
        el('div', { className: 'dlg-body-cc' }, el('p', {}, t('findtable.replace.ask', { n }))),
        el('div', { className: 'dlg-foot-cc' }, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ftr-ask-yes': '', onClick: () => { yes = true; dlg.close(); } }, t('findtable.replace.all')),
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ftr-ask-no': '', onClick: () => dlg.close() }, t('findtable.ask.cancel'))));
      dlg.addEventListener('close', () => { dlg.remove(); done(yes); });
      dlg.addEventListener('keydown', (e) => e.stopPropagation());
      document.body.append(dlg);
      dlg.showModal();
    });
  }
  async function replaceAll() {
    if (S.busy || !host.editor() || !R().find) return;
    resolve(S.items.map((i) => i.key)); load(); render();   // the model as it is now, not as the table last read it
    const { q, found, chk } = plan();
    if (chk.cells > (S.askOver ?? ASK_OVER) && !(await askMany(chk.cells))) return;
    const column = q.col ? colLabel(q.col) : t('findtable.replace.every.undo');
    await commit(found.edits, t('findtable.replace.undo', { column }), found.skipped);
    count();
  }
  function showReplace(on) {
    const box = rbox(), b = panel.querySelector('[data-ftb-replace-btn]');
    box.hidden = !on;
    b.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) { replaceColumns(); count(); box.querySelector('[data-ftr-find]').focus(); }
  }
  function replaceRow() {
    const field = (attr, key) => { const i = el('input', { type: 'text', className: 'bc-input', [attr]: '', maxLength: 255, autocomplete: 'off', spellcheck: false }); i.addEventListener('input', recount); return el('label', {}, t(key), ' ', i); };
    const check = (attr, key) => { const i = el('input', { type: 'checkbox', [attr]: '' }); i.addEventListener('change', count); return el('label', {}, i, ' ', t(key)); };
    const col = el('select', { className: 'bc-input', 'data-ftr-col': '' });
    col.addEventListener('change', count);
    const box = el('div', { className: 'bc-ft-replace', 'data-ftb-replace': '', role: 'group', 'aria-label': t('findtable.replace.open'), hidden: true },
      field('data-ftr-find', 'findtable.replace.find'), field('data-ftr-with', 'findtable.replace.with'),
      el('label', {}, t('findtable.replace.column'), ' ', col), check('data-ftr-case', 'findtable.replace.case'), check('data-ftr-whole', 'findtable.replace.whole'),
      el('span', { className: 'bc-muted', 'data-ftr-count': '', role: 'status', 'aria-live': 'polite' }),
      el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ftr-all': '', disabled: true, onClick: () => replaceAll() }, t('findtable.replace.all')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ftr-close': '', onClick: () => { showReplace(false); panel.querySelector('[data-ftb-replace-btn]').focus(); } }, t('findtable.replace.close')));
    box.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); showReplace(false); panel.querySelector('[data-ftb-replace-btn]').focus(); } else if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault();   // only the button replaces
    });
    return box;
  }

  function start(td, first = null) {
    if (S.input || !td?.dataset.edit) return;
    const [ri, ci] = td.dataset.ftbCell.split(':').map(Number), shown = td.dataset.shown;
    const input = el('input', { type: 'text', className: 'bc-input bc-cell-input', 'data-ftb-input': '', value: first ?? shown, maxLength: 255, 'aria-label': colLabel(S.cols[ci]), autocomplete: 'off', size: Math.max(6, shown.length + 2) });
    S.input = input;
    if (S.cols[ci] === 'Material') suggest(input);
    let over = false;
    const end = (save, move = 0) => {
      if (over) return;
      over = true;
      S.input = null;
      const value = input.value;
      td.replaceChildren(shown);
      const next = move ? nextEditable(ri, ci, move) : null;
      if (save && value.trim() !== shown.trim()) {
        if (next) S.cur = next;
        S.refocus = true;
        commit([{ guid: S.list[ri].guid, colId: S.cols[ci], value }], t('findtable.undo', { column: colLabel(S.cols[ci]) })).then(() => { if (next) start(cellAt(next[0], next[1])); });
        return;
      }
      if (next) { const n = cellAt(next[0], next[1]); focus(n); start(n); } else focus(td);
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } else if (e.key === 'Tab') { e.preventDefault(); end(true, e.shiftKey ? -1 : 1); }
    });
    input.addEventListener('blur', () => queueMicrotask(() => { if (!over && input.isConnected && document.activeElement !== input) end(true); }));
    for (const ev of ['click', 'dblclick', 'paste']) input.addEventListener(ev, (e) => e.stopPropagation());
    td.replaceChildren(input);
    input.focus();
    if (first === null) input.select();
  }
  /** The project's materials under the value box. */
  function suggest(input) {
    let names = [];
    try { const e = host.editor(); names = readMaterials(new ModelWriter(e.W, e.api, e.mid)).filter((m) => m.category !== 'Membrane').map((m) => m.name); } catch (err) { names = []; }
    let list = panel.querySelector('[data-ftb-materials]');
    if (!list) { list = el('datalist', { id: 'bc-ft-materials', 'data-ftb-materials': '' }); panel.append(list); }
    list.replaceChildren(...names.map((n) => el('option', { value: n })));
    input.setAttribute('list', list.id);
    input.classList.add('bc-ft-mat');
  }
  /** The next cell (in reading order) that can be typed in. */
  function nextEditable(ri, ci, step) {
    const n = S.cols.length, total = (S.list || []).length;
    let i = ri * n + ci + step;
    for (; i >= 0 && i < total * n; i += step) { const c = i % n; if (cellState(S.table, S.cols[c], (S.list || [])[Math.floor(i / n)]).ok) return [Math.floor(i / n), c]; }
    return null;
  }

  function keys(e, td, ri, ci) {
    if (S.input) return;
    const take = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() === 'd') { take(); fill(ri, ci); } else if (['v', 'c'].includes(e.key.toLowerCase())) e.stopPropagation();
      return;
    }
    if (e.altKey) return;
    const go = (r, c, extend = false) => { take(); const x = cellAt(r, c); if (!x) return; if (extend && S.sel && S.sel.c === c) { S.sel.b = r; S.cur = [r, c]; focus(x); markRange(); } else { S.sel = { c, a: r, b: r }; focus(x); markRange(); } };
    if (e.key === 'ArrowUp') go(ri - 1, ci, e.shiftKey); else if (e.key === 'ArrowDown') go(ri + 1, ci, e.shiftKey);
    else if (e.key === 'ArrowLeft') go(ri, ci - 1); else if (e.key === 'ArrowRight') go(ri, ci + 1);
    else if (e.key === 'F2' || e.key === 'Enter') { take(); start(td); }
    else if (e.key === 'Tab') { const n = nextEditable(ri, ci, e.shiftKey ? -1 : 1); if (n) { take(); S.sel = { c: n[1], a: n[0], b: n[0] }; focus(cellAt(n[0], n[1])); markRange(); } }
    else if (e.key === 'Delete' || e.key === 'Backspace') take();   // never the elements behind the cell
    else if (e.key.length === 1) { take(); start(td, e.key); }
    if ((e.key === 'F2' || e.key === 'Enter' || e.key.length === 1) && !td.dataset.edit) say(td.title);
  }
  function fill(ri, ci) {
    const sel = S.sel && S.sel.c === ci ? S.sel : { c: ci, a: ri, b: ri };
    const from = Math.min(sel.a, sel.b), to = Math.max(sel.a, sel.b);
    if (to <= from) { say(t('findtable.fill.pick'), true); return; }
    commit(fillDown(S.list, S.cols[ci], from, to), t('findtable.undo.fill', { column: colLabel(S.cols[ci]), n: to - from }));
  }
  function paste(e, ri, ci) {
    if (S.input) return;
    e.preventDefault(); e.stopPropagation();
    const text = e.clipboardData?.getData('text/plain') || '';
    if (!text) return;
    commit(pasteEdits(S.list, S.cols, [ri, ci], text), t('findtable.undo.paste'));
  }

  // ---- the head: columns chooser, files
  function chooser() {
    const box = panel.querySelector('[data-ftb-chooser]');
    box.hidden = !S.chooser;
    if (!S.chooser) { box.replaceChildren(); return; }
    const q = S.query.trim().toLowerCase();
    const search = el('input', { type: 'search', className: 'bc-input', 'data-ftb-colsearch': '', value: S.query, placeholder: t('findtable.cols.search'), 'aria-label': t('findtable.cols.search') });
    search.addEventListener('input', () => { S.query = search.value; chooser(); box.querySelector('[data-ftb-colsearch]').focus(); });
    const list = S.table.cols.filter((c) => !q || colLabel(c.id).toLowerCase().includes(q));
    box.replaceChildren(search, el('ul', { className: 'bc-ft-cols' }, list.slice(0, 300).map((c) => {
      const cb = el('input', { type: 'checkbox', 'data-ftb-col': c.id, checked: S.cols.includes(c.id) });
      cb.addEventListener('change', () => {
        S.cols = cb.checked ? [...S.cols, c.id] : S.cols.filter((x) => x !== c.id);
        remember(); render();
      });
      return el('li', {}, el('label', {}, cb, ' ', colLabel(c.id), c.ro ? el('span', { className: 'bc-sub' }, ' ' + t('findtable.cols.ro')) : null));
    })));
  }
  async function download(kind) {
    if (!S.table) return;
    const ex = exportTable(S.table, rows(), S.cols), stem = String(host.fileName() || 'model').replace(/\.(ifc|ifczip|ifcxml)$/i, '');
    const name = stem + ' found.' + kind;   // i18n-ignore: the saved file's name
    try {
      const type = kind === 'xlsx' ? XLSX_TYPE : kind === 'parquet' ? 'application/vnd.apache.parquet' : 'text/csv';
      const bytes = kind === 'xlsx' ? await tableToXlsx(ex) : kind === 'parquet' ? parquetTable(ex.head, ex.rows, { textColumns: [0] }) : tableToCsv(ex);
      await host.download(name, new Blob([bytes], { type: kind === 'csv' ? 'text/csv;charset=utf-8' : type }), type);
      say(t('findtable.saved', { file: name, rows: ex.rows.length }));
    } catch (err) { say(String(err.message || err), true); }
  }
  const btn = (attr, key, onClick, icon) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', onClick }, icon ? el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }) : null, icon ? ' ' : '', t(key));
  panel.append(
    el('div', { className: 'bc-ft-head' },
      el('h2', { className: 'bc-h', 'data-ftb-title': '' }, t('findtable.title')),
      el('span', { className: 'bc-muted', 'data-ftb-count': '' }),
      btn('data-ftb-cols', 'findtable.cols', () => { S.chooser = !S.chooser; chooser(); }, 'bi-columns-gap'),
      btn('data-ftb-xlsx', 'findtable.xlsx', () => download('xlsx'), 'bi-file-earmark-excel'),
      btn('data-ftb-csv', 'findtable.csv', () => download('csv'), 'bi-filetype-csv'),
      btn('data-ftb-parquet', 'findtable.parquet', () => download('parquet'), 'bi-file-earmark-binary'),
      btn('data-ftb-refresh', 'findtable.refresh', () => refresh(), 'bi-arrow-clockwise'),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ftb-replace-btn': '', 'aria-expanded': 'false', onClick: () => showReplace(rbox().hidden) }, el('i', { className: 'bi bi-input-cursor-text', 'aria-hidden': 'true' }), ' ', t('findtable.replace.open')),
      el('button', { type: 'button', className: 'btn-icon-cc', 'data-ftb-close': '', 'aria-label': t('findtable.close'), title: t('findtable.close'), onClick: () => close() }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }))),
    el('div', { className: 'bc-ft-chooser', 'data-ftb-chooser': '', hidden: true }),
    replaceRow(),
    el('div', { className: 'bc-ft-wrap', 'data-ftb-wrap': '' }),
    el('p', { className: 'bc-muted', role: 'status', 'data-ftb-line': '' }, t('findtable.hint')));

  function refresh() { if (S.run) { resolve(S.run()); load(); render(); } }
  function open({ keys, name = '', run = null }) {
    S.name = name; S.run = run; S.filters = {}; S.sort = null; S.cols = []; S.cur = null; S.sel = null; S.chooser = false;
    resolve(keys); load();
    panel.hidden = false;
    showReplace(false);
    for (const i of rbox().querySelectorAll('input')) { if (i.type === 'checkbox') i.checked = false; else i.value = ''; }
    panel.querySelector('[data-ftb-title]').textContent = name ? t('findtable.title.set', { name }) : t('findtable.title');
    chooser(); render();
    say(t('findtable.hint'));
    panel.querySelector('td[data-edit]')?.setAttribute('tabindex', '0');
  }
  /** Find was run again: the table follows it. */
  function update(keys, run = null) { if (panel.hidden) return; if (run) S.run = run; panel.querySelector('[data-ftb-title]').textContent = t('findtable.title'); resolve(keys); load(); render(); }
  function picked() {
    if (panel.hidden) return;
    const sel = new Set(host.selection());
    for (const tr of panel.querySelectorAll('tr[data-ftb-row]')) tr.classList.toggle('is-picked', sel.has(keyOf(tr.dataset.ftbRow)));
  }
  function close() { panel.hidden = true; S.input = null; }
  // the toolbar's unit was changed: the sizes are shown (and read) in it at once
  document.addEventListener('change', (e) => { if (e.target?.matches?.('[data-model-units]') && !panel.hidden) setTimeout(refresh, 0); });
  /** A set was saved: the columns last chosen in the table are kept for it. */
  function keepColumns(name) { if (S.cols.length) { S.name = name; remember(); } }
  /** The model was edited (an Undo, Redo or another tool): the same rows are read again. Not while a cell is being typed. */
  function changed() {
    if (panel.hidden) return;
    clearTimeout(S.ct);
    S.ct = setTimeout(() => { if (panel.hidden || S.input || S.busy || !S.ed || host.editor() !== S.ed) return; resolve(S.items.map((i) => i.key)); load(); render(); }, 0);
  }
  return { open, update, picked, close, refresh, changed, keepColumns, askOver: (n) => { S.askOver = n; } };   // askOver: for tests
}
