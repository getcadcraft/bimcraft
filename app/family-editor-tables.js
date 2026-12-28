/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-editor-tables.js — the family editor's size tables (family-editor.js), built from the editor's own helpers `c`:
 *   tablesPanel(c)          Tables [data-fe-tab="tables"]: the family's tables, New table, the grid (column names and kinds, cells,
 *                           rows), Paste, Open CSV, Save CSV, Delete and Make types from this table
 *   lookupButton(c, p)      beside a parameter's formula box: From a table
 *   lookupRows(c, p, ev)    under the parameter: the lookup's choices, and why no row was found
 *   noteText(c, note)       a failed lookup in words
 * The table and lookup logic is family-tables.js and family-edit.js (no DOM).
 */
import * as FE from './family-edit.js';
import { sizeParams, sizeValues, sizeKey, defaultSizeName, isWordKind, isDriven } from './family-model.js';
import { findTable, findColumn, tableKeys, tableFromText, tableToCsv, typesFromTable, mergeTypes, COLUMN_KINDS, MATCHES, TABLE_LIMITS } from './family-tables.js';
import { CSV_LIMITS } from './family-csv.js';
import { formatNumber } from './expr.js';

/** How many rows of a long table are shown in the grid (Save CSV gives them all). */
const SHOWN = 200;

/** A length to a thousandth of the unit shown (a table's 48.3 mm is not 48). */
export function fineLen(c, mm) {
  const u = c.units();
  return u === 'ftin' ? c.L(mm) : formatNumber(Math.round((mm / (c.parseLen('1', u) || 1)) * 1000) / 1000);
}
const cellText = (c, kind, v) => (v === null || v === undefined ? '' : kind === 'length' ? fineLen(c, v) : kind === 'number' ? formatNumber(v) : String(v));

export function noteText(c, note) {
  const { t, E } = c;
  const label = (key) => E.fam.params.find((p) => p.key === key)?.label || key;
  const what = (note.keys || []).map((k) => k.col + ' ' + (k.kind === 'words' ? k.value : cellText(c, k.kind, k.value))).join(', ');   // i18n-ignore: the columns are the person's own names
  return t(note.key, { ...note.fill, what, name: label(note.fill.name), column: note.fill.column || '' });
}

/** How well a parameter fits a column as its key: the same name, else the same kind (a number column a number, a length a length). */
const fit = (q, col) => (q.key.toLowerCase() === col.key.toLowerCase() || (q.label || '').toLowerCase() === col.key.toLowerCase() ? 3 : col.kind === 'words' || (col.kind === 'length') === (q.kind === 'length') ? 2 : 1);
/** The best key parameter for a column (not `p` itself, not driven, a word for words), or null. */
function keyParam(fam, p, col) {
  const can = fam.params.filter((q) => q !== p && !isDriven(q) && isWordKind(q.kind) === (col.kind === 'words'));
  return can.length ? can.reduce((best, q) => (fit(q, col) > fit(best, col) ? q : best)) : null;
}

/** The choices a new lookup starts with: the table's first column that a parameter fits is the key, the read column one with the parameter's name. */
function defaultLookup(fam, p, table) {
  const words = isWordKind(p.kind), cols = table.columns;
  const fits = (col) => (col.kind === 'words') === words;
  const key = cols.findIndex((col) => keyParam(fam, p, col));
  if (key < 0) return null;
  const read = cols.find((col) => fits(col) && col.key.toLowerCase() === p.key.toLowerCase()) || cols.find((col, i) => fits(col) && i !== key) || cols.find(fits);
  if (!read) return null;
  return { table: table.name, read: read.key, keys: [{ col: cols[key].key, param: keyParam(fam, p, cols[key]).key }], match: 'exact' };
}

/** Can this parameter be read from a table at all? (not a material or a fill, not a door's own width and height) */
export const canLookUp = (fam, p) => p.kind !== 'material' && p.kind !== 'fill' && !(fam.host === 'wall' && (p.key === 'Width' || p.key === 'Height'));

export function lookupButton(c, p) {
  const { E, t, btn, change, say } = c;
  if (!canLookUp(E.fam, p)) return null;
  const b = btn({ 'data-fe-plook': p.key, title: t('fam.ed.look.from'), 'aria-label': t('fam.ed.look.from'), 'aria-pressed': p.lookup ? 'true' : 'false' }, '', () => {
    if (p.lookup) { E.lookShut = E.lookShut === p.key ? null : p.key; c.render(); return; }
    const tables = E.fam.tables || [];
    if (!tables.length) { say(t('fam.ed.look.notable')); return; }
    for (const table of tables) {
      const l = defaultLookup(E.fam, p, table);
      if (l) { E.lookShut = null; change(FE.setLookup(E.fam, p.key, l)); return; }
    }
    say(t('fam.ed.look.nofit', { name: p.label || p.key }));
  }, 'bi-table');
  return b;
}

export function lookupRows(c, p, ev) {
  const { E, t, el, select, btn, change, say } = c;
  const note = ev.ok ? ev.notes.find((n) => n.param === p.key && !n.part) : null;
  const why = note ? el('tr', { 'data-fe-looknote': p.key }, el('td', { colSpan: 6, className: 'bc-input-err', role: 'status' }, noteText(c, note))) : null;
  if (!p.lookup) return why ? [why] : [];   // a formula with lookup() that found no row
  if (E.lookShut === p.key) return why ? [why] : [];
  const l = p.lookup, table = findTable(E.fam.tables, l.table);
  if (!table) return [];
  const set = (next) => { if (!next) { say(t('fam.ed.look.nofit', { name: p.label || p.key })); c.render(); return; } change(FE.setLookup(E.fam, p.key, next)); };
  const field = (label, node) => el('label', {}, el('span', {}, label), node);
  const colOpts = (test) => table.columns.filter(test).map((col) => [col.key, col.key]);
  const paramsFor = (col) => E.fam.params.filter((q) => q !== p && !isDriven(q) && isWordKind(q.kind) === (col.kind === 'words')).map((q) => [q.key, q.label || q.key]);
  const lastWords = table.columns[findColumn(table, l.keys[l.keys.length - 1].col)].kind === 'words';
  const fields = [
    field(t('fam.ed.look.table'), select({ 'data-fe-looktable': p.key }, (E.fam.tables || []).map((x) => [x.name, x.name]), l.table, (v) => set(defaultLookup(E.fam, p, findTable(E.fam.tables, v))))),
    field(t('fam.ed.look.read'), select({ 'data-fe-lookread': p.key }, colOpts((col) => (col.kind === 'words') === isWordKind(p.kind)), l.read, (v) => set({ ...l, read: v }))),
  ];
  l.keys.forEach((k, i) => {
    const col = table.columns[findColumn(table, k.col)];
    const withKey = (patch) => ({ ...l, keys: l.keys.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
    fields.push(
      field(t('fam.ed.look.keycol', { n: i + 1 }), select({ 'data-fe-lookcol': p.key + ':' + i }, colOpts(() => true), k.col, (v) => {
        const next = table.columns[findColumn(table, v)];
        const keep = paramsFor(next).some(([x]) => x === k.param);
        const param = keep ? k.param : keyParam(E.fam, p, next)?.key;
        const n = param ? withKey({ col: v, param }) : null;
        if (n && i === l.keys.length - 1 && next.kind === 'words') n.match = 'exact';
        set(n);
      })),
      field(t('fam.ed.look.keyparam'), select({ 'data-fe-lookparam': p.key + ':' + i }, paramsFor(col), k.param, (v) => set(withKey({ param: v })))));
  });
  fields.push(field(t('fam.ed.look.match'), select({ 'data-fe-lookmatch': p.key }, (lastWords ? ['exact'] : MATCHES).map((m) => [m, t('fam.ed.look.match.' + m)]), l.match, (v) => set({ ...l, match: v }))));
  const acts = [];
  if (l.keys.length < TABLE_LIMITS.keys) acts.push(btn({ 'data-fe-lookaddkey': p.key }, t('fam.ed.look.addkey'), () => {
    const used = new Set([...l.keys.map((k) => k.col), l.read]);
    // the column whose parameter fits it best: the same name, then words with a word parameter
    const score = (x) => { const q = keyParam(E.fam, p, x); return !q ? 0 : fit(q, x) === 3 ? 4 : x.kind === 'words' ? 3 : fit(q, x); };
    const col = table.columns.filter((x) => !used.has(x.key) && score(x)).sort((a, b) => score(b) - score(a))[0];
    if (!col) { say(t('fam.ed.look.nokey')); return; }
    // the new key goes before, so the key that may be taken lower, higher or between stays the last
    set({ ...l, keys: [{ col: col.key, param: keyParam(E.fam, p, col).key }, ...l.keys] });
  }, 'bi-plus-lg'));
  if (l.keys.length > 1) acts.push(btn({ 'data-fe-lookrmkey': p.key }, t('fam.ed.look.rmkey'), () => set({ ...l, keys: l.keys.slice(1) }), 'bi-dash-lg'));
  acts.push(btn({ 'data-fe-lookoff': p.key }, t('fam.ed.look.off'), () => change(FE.setLookup(E.fam, p.key, null)), 'bi-x-lg'));
  return [el('tr', { 'data-fe-lookrow': p.key }, el('td', { colSpan: 6 }, el('div', { className: 'bc-fe-fields' }, ...fields), el('p', { className: 'bc-fe-row' }, ...acts))), ...(why ? [why] : [])];
}

/** Make parameters, its small step: which columns pick the row. Words columns come first, so the last key can be a size. */
function keyStep(c, table) {
  const { E, t, el, btn, change } = c;
  const on = E.tableKeys.on;
  const order = () => [...table.columns.filter((x) => x.kind === 'words'), ...table.columns.filter((x) => x.kind !== 'words')].map((x) => x.key).filter((k) => on.has(k));
  const boxes = table.columns.map((col, j) => {
    const box = el('input', { type: 'checkbox', 'data-fe-keycol': String(j) });
    box.checked = on.has(col.key);
    box.addEventListener('change', () => { if (box.checked) on.add(col.key); else on.delete(col.key); c.render(); });
    return el('label', {}, box, el('span', {}, ' ' + col.key));
  });
  return el('div', { 'data-fe-keystep': '' },
    el('p', { className: 'bc-muted' }, t('fam.ed.table.keys.ask')),
    el('p', { className: 'bc-fe-row' }, ...boxes),
    el('p', { className: 'bc-muted', 'data-fe-keyorder': '' }, order().length ? t('fam.ed.table.keys.order', { keys: order().join(', ') }) : t('fam.ed.table.keys.none')),
    el('p', { className: 'bc-fe-row' }, btn({ 'data-fe-keygo': '' }, t('fam.ed.table.keys.go'), () => {
      if (!order().length) return;
      const r = FE.makeParams(E.fam, table.name, order());
      if (!change(r)) return;
      E.tableKeys = null;
      const names = (list) => list.map((x) => x.column).join(', ');
      E.tableNote = [r.made.length ? t('fam.ed.table.params.made', { n: r.made.length, names: names(r.made) }) : t('fam.ed.table.params.nothing'),
        ...['full'].map((why) => { const l = (r.left || []).filter((x) => x.why === why); return l.length ? t('fam.ed.table.params.left.' + why, { n: l.length, names: names(l) }) : ''; }),
        r.left?.length ? '' : t('fam.ed.table.params.leftnone')].filter(Boolean).join(' ');
      c.render();
    }, 'bi-check-lg')));
}

/** The text of a file the person picks (null when too large). */
function pickText(accept, onText, onBig) {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = accept;
  i.setAttribute('data-fe-tablefile', ''); i.hidden = true;
  i.addEventListener('change', async () => {
    const f = i.files?.[0];
    i.remove();
    if (!f) return;
    if (f.size > CSV_LIMITS.bytes) { onBig(); return; }
    onText(await f.text(), f.name);
  });
  return i;
}

export function tablesPanel(c) {
  const { E, t, el, btn, input, select, change, say, units, download } = c;
  const tables = E.fam.tables || [];
  if (!findTable(tables, E.table)) E.table = tables[0]?.name ?? null;
  const table = findTable(tables, E.table);
  const note = (text) => { E.tableNote = text; c.render(); };
  const done = (r, name = E.table) => { const was = E.table; E.table = name; if (!change(r)) { E.table = was; return false; } return true; };
  const list = el('p', { className: 'bc-fe-row', 'data-fe-tables': '' }, ...tables.map((x) => btn({ 'data-fe-table': x.name, 'aria-pressed': x.name === E.table ? 'true' : 'false' }, x.name, () => { E.table = x.name; E.tableNote = ''; E.tablePaste = false; c.render(); })),
    btn({ 'data-fe-tablenew': '' }, t('fam.ed.table.new'), () => {
      const name = FE.freeTableName(E.fam, t('fam.ed.table.name1'));
      done(FE.putTable(E.fam, { name, columns: [{ key: t('fam.ed.table.col1'), kind: 'words' }], rows: [] }), name);
    }, 'bi-plus-lg'));
  const out = [el('p', { className: 'bc-muted' }, t('fam.ed.table.note')), list];
  if (!table) { out.push(el('p', { className: 'bc-muted', 'data-fe-tablesnone': '' }, t('fam.ed.table.none'))); return out; }

  const put = (text, how) => {
    const r = tableFromText(text, { units: units(), params: E.fam.params, name: table.name });
    if (!r.ok) { say(r.errors.slice(0, 3).map((e) => t(e.key, e.fill)).join(' ')); return false; }
    E.tablePaste = false;
    if (!done(FE.putTable(E.fam, r.table, table.name))) return false;
    note(t(how, { n: r.table.rows.length }));
    return true;
  };
  const paste = (text) => put(text, 'fam.ed.table.pasted');
  const file = pickText('.csv,.tsv,.txt', (text) => put(text, 'fam.ed.table.opened'), () => say(t('fam.err.pastebig', { n: Math.round(CSV_LIMITS.bytes / 1024) })));
  const nameIn = input({ 'data-fe-tablename': '', 'aria-label': t('fam.ed.table.rename') }, table.name, (v, i) => {
    const next = v.replace(/\s+/g, ' ').trim().slice(0, TABLE_LIMITS.name);
    if (next === table.name) return;
    if (!done(FE.renameTable(E.fam, table.name, next), next)) i.value = table.name;
  }, 16);
  const acts = el('p', { className: 'bc-fe-row' },
    btn({ 'data-fe-tablepaste': '' }, t('fam.ed.table.paste'), async () => {
      let text = null;
      try { text = await navigator.clipboard.readText(); } catch (e) { text = null; }
      if (text) paste(text); else { E.tablePaste = true; c.render(); c.root().querySelector('[data-fe-tablepastebox]')?.focus(); }
    }, 'bi-clipboard'),
    btn({ 'data-fe-tableopen': '' }, t('fam.ed.table.open'), () => file.click(), 'bi-folder2-open'), file,
    btn({ 'data-fe-tablesave': '' }, t('fam.ed.table.save'), () => download(table.name.replace(/[^\p{L}\p{N} _-]+/gu, '_') + '.csv', new TextEncoder().encode(tableToCsv(table)), 'text/csv'), 'bi-download'),
    btn({ 'data-fe-tabletypes': '' }, t('fam.ed.table.types'), () => {
      const params = sizeParams(E.fam), made = typesFromTable(E.fam, table, params);
      if (!made.length || !made.some((m) => Object.keys(m.values).length)) { say(t('fam.ed.table.typesnone')); return; }
      const fmt = (mm) => c.L(mm);
      const r = mergeTypes(E.sizes, made, sizeValues(E.fam, E.values), { key: (v) => sizeKey(E.fam, v), auto: (z) => !z.name || z.name === defaultSizeName(E.fam, z.values, fmt) || z.name === defaultSizeName(E.fam, z.values) });
      if (r.sizes.length > CSV_LIMITS.rows) { say(t('fam.err.csvrows', { n: CSV_LIMITS.rows })); return; }
      if (change({ ok: true, fam: E.fam }, { sizes: r.sizes })) note([t('fam.ed.table.made', { added: r.added, updated: r.updated }), r.twice.length ? t('fam.ed.table.twice', { names: r.twice.slice(0, 5).join(', ') }) : ''].join(' ').trim());
    }, 'bi-collection'),
    btn({ 'data-fe-tableparams': '', 'aria-expanded': E.tableKeys?.table === table.name ? 'true' : 'false' }, t('fam.ed.table.params'), () => {
      E.tableKeys = E.tableKeys?.table === table.name ? null : { table: table.name, on: new Set(tableKeys(E.fam, table) || [table.columns[0].key]) };
      E.tableNote = ''; c.render();
    }, 'bi-input-cursor-text'),
    btn({ 'data-fe-tablerm': '' }, t('fam.ed.table.remove'), () => done(FE.removeTable(E.fam, table.name), null), 'bi-trash'));
  out.push(el('p', { className: 'bc-fe-row' }, el('label', {}, el('span', {}, t('fam.name') + ' '), nameIn)), acts);
  if (E.tableKeys?.table === table.name) out.push(keyStep(c, table));
  if (E.tablePaste) {
    const box = el('textarea', { className: 'bc-input', rows: 5, 'data-fe-tablepastebox': '', 'aria-label': t('fam.ed.table.pastebox'), placeholder: t('fam.ed.table.pastebox') });
    out.push(box, el('p', { className: 'bc-fe-row' }, btn({ 'data-fe-tablepasteput': '' }, t('fam.ed.types.pasteput'), () => paste(box.value), 'bi-check-lg')));
  }
  if (E.tableNote) out.push(el('p', { className: 'bc-muted', role: 'status', 'data-fe-tablenote': '' }, E.tableNote));

  const head = table.columns.map((col, j) => el('th', {},
    input({ 'data-fe-colname': String(j), 'aria-label': t('fam.ed.table.colname', { n: j + 1 }) }, col.key, (v, i) => { if (!done(FE.renameColumn(E.fam, table.name, col.key, v))) i.value = col.key; }, 7),
    el('div', { className: 'bc-fe-row' },
      select({ 'data-fe-colkind': String(j), 'aria-label': t('fam.ed.table.colkind', { column: col.key }) }, COLUMN_KINDS.map((k) => [k, t('fam.ed.table.kind.' + k)]), col.kind, (v) => { if (!done(FE.setColumnKind(E.fam, table.name, col.key, v, units()))) c.render(); }),
      table.columns.length > 1 ? btn({ 'data-fe-colrm': String(j), title: t('fam.ed.table.colrm'), 'aria-label': t('fam.ed.table.colrm') }, '', () => done(FE.removeColumn(E.fam, table.name, col.key)), 'bi-x-lg') : null)));
  const rows = table.rows.slice(0, SHOWN).map((r, i) => el('tr', { 'data-fe-trow': String(i) },
    ...table.columns.map((col, j) => el('td', {}, input({ 'data-fe-tcell': i + ':' + j, 'aria-label': t('fam.ed.types.cell', { column: col.key, n: i + 1 }) }, cellText(c, col.kind, r[j]), (v, box) => {
      const s = v.trim();
      let value = s;
      if (col.kind !== 'words') {
        value = s === '' ? null : col.kind === 'length' ? c.parseLen(s, units()) : Number(s.replace(',', '.'));
        if (value !== null && !Number.isFinite(value)) { box.value = cellText(c, col.kind, r[j]); say(t('fam.err.cell', { column: col.key, n: i + 1 })); return; }
      }
      done(FE.setCell(E.fam, table.name, i, j, value));
    }, 6))),
    el('td', {}, btn({ 'data-fe-trowrm': String(i), title: t('fam.ed.types.remove'), 'aria-label': t('fam.ed.types.remove') }, '', () => done(FE.removeRow(E.fam, table.name, i)), 'bi-x-lg'))));
  const grid = el('table', { 'data-fe-grid': table.name }, el('thead', {}, el('tr', {}, ...head, el('th', {}, ''))), el('tbody', {}, ...rows));
  // Ctrl+V in a cell: several cells replace the table; one value goes into the box as usual
  grid.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text/plain') || '';
    if (!/[\t\n]/.test(text.replace(/[\r\n]+$/, ''))) return;
    e.preventDefault();
    paste(text);
  });
  out.push(grid);
  if (table.rows.length > SHOWN) out.push(el('p', { className: 'bc-muted' }, t('fam.ed.table.shown', { shown: SHOWN, n: table.rows.length })));
  out.push(el('p', { className: 'bc-fe-row' },
    btn({ 'data-fe-rowadd': '' }, t('fam.ed.table.rowadd'), () => done(FE.addRow(E.fam, table.name)), 'bi-plus-lg'),
    btn({ 'data-fe-coladd': '' }, t('fam.ed.table.coladd'), () => done(FE.addColumn(E.fam, table.name, t('fam.ed.table.colnew'))), 'bi-plus-lg')));
  return out;
}
