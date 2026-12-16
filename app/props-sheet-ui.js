/* SPDX-License-Identifier: Apache-2.0 */
/**
 * props-sheet-ui.js — "Properties to spreadsheet" and "Properties from spreadsheet" (MW.218), a bar at the top of the Properties
 * panel (so it is there with nothing, one element or many picked). The work is props-sheet.js; here are the two dialogs.
 *
 *   mountPropsSheet(host) → { changed(), exportDialog(), importFile(file) } | null without the panel
 *   host = { root, editor() → IfcEditor | null, model() → loaded model | null, selection() → [keys], status(text, isError),
 *            download(name, data, type), fileName(), applied(guids, ids) → Promise (redraw and select what changed) }
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { KEY_SPAN } from './ifc-model.js';
import { tableCsv } from './ifc-qto.js';
import { LIMITS } from './interop/tabular.js';
import { kindsOf, propsTable, tableToCsv, tableToXlsx, readPropsTable, planChanges, applyChanges, MAX_ELEMENTS } from './props-sheet.js';

const SHOWN = 500;
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const KINDS = ['IfcDoor', 'IfcWindow', 'IfcWall', 'IfcSpace', 'IfcSlab', 'IfcRoof', 'IfcColumn', 'IfcBeam', 'IfcStair', 'IfcRailing', 'IfcFurniture'];
const kindLabel = (cls) => (KINDS.includes(cls) ? t('propsheet.kind.' + cls.slice(3).toLowerCase()) : cls.replace(/^Ifc/, ''));

export function mountPropsSheet(host) {
  const props = host.root?.querySelector('[data-props]');
  if (!props) return null;
  const file = el('input', { type: 'file', accept: '.csv,.xlsx,.tsv,.txt', hidden: true, 'data-propsheet-file': '' });
  const button = (attr, icon, key, onClick) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', title: t(key + '.title'), onClick },
    el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }), ' ', t(key));
  const bar = el('p', { className: 'bc-copy-all', 'data-propsheet-bar': '', hidden: true },
    button('data-propsheet-out', 'bi-file-earmark-arrow-down', 'propsheet.out', () => exportDialog()),
    button('data-propsheet-in', 'bi-file-earmark-arrow-up', 'propsheet.in', () => file.click()),
    file);
  props.before(bar);
  file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f) importFile(f); });

  function dialog(title, body, actions, closeLabel) {
    const dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide bc-propsheet bc-dlg-parts', 'aria-label': title },
      el('div', { className: 'dlg-head-cc' }, el('h2', { className: 'bc-h' }, title), el('button', { type: 'button', className: 'btn-icon-cc', 'aria-label': closeLabel, title: closeLabel, onClick: () => dlg.close() }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }))),
      el('div', { className: 'dlg-body-cc' }, body),
      el('div', { className: 'dlg-foot-cc' }, ...actions, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-propsheet-close': '', onClick: () => dlg.close() }, closeLabel)));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    return dlg;
  }
  const action = (attr, label, onClick, cls = 'btn-plot') => el('button', { type: 'button', className: cls + ' btn-sm-cc', [attr]: '', onClick }, label);
  const stem = () => String(host.fileName() || 'model').replace(/\.(ifc|ifczip|ifcxml)$/i, '');

  /** The picked elements of the open model, as GlobalIds. */
  function selectedGuids() {
    const e = host.editor(), m = host.model(), out = [];
    if (!e || !m) return out;
    const kb = m.keyBase || 0;
    for (const k of host.selection()) {
      if (k < kb || k >= kb + KEY_SPAN) continue;
      try { const g = e.api.GetLine(e.mid, k - kb, false)?.GlobalId?.value; if (g) out.push(String(g)); } catch (err) { /* not a line */ }
    }
    return out;
  }

  function exportDialog() {
    const e = host.editor();
    if (!e) { host.status(t('propsheet.nomodel'), true); return; }
    const picked = selectedGuids();
    const kinds = picked.length ? [] : kindsOf(e);
    if (!picked.length && !kinds.length) { host.status(t('propsheet.out.none'), true); return; }
    const kind = picked.length ? null : el('select', { className: 'select-cc', 'data-propsheet-kind': '' },
      kinds.map((k, i) => el('option', { value: String(i) }, t('propsheet.out.kindn', { kind: kindLabel(k.cls), n: k.guids.length }))));
    const format = el('select', { className: 'select-cc', 'data-propsheet-format': '' },
      el('option', { value: 'xlsx' }, t('propsheet.out.xlsx')), el('option', { value: 'csv' }, t('propsheet.out.csv')));
    const note = el('p', { className: 'bc-muted', role: 'status', 'data-propsheet-left': '' });
    const guids = () => (picked.length ? picked : kinds[Number(kind.value)].guids);
    // said before the download: how many rows, and the columns past the limit, by name
    const say = () => {
      const table = propsTable(e, guids());
      const parts = [t('propsheet.out.size', { rows: table.count, cols: table.head.length })];
      if (guids().length > MAX_ELEMENTS) parts.push(t('propsheet.out.rowlimit', { n: MAX_ELEMENTS }));
      if (table.left.length) parts.push(t('propsheet.out.left', { n: table.left.length, list: table.left.join(', ') }));
      note.textContent = parts.join(' ');
      return table;
    };
    let table = null;
    const body = el('div', {},
      picked.length ? el('p', { 'data-propsheet-picked': String(picked.length) }, t('propsheet.out.picked', { n: picked.length }))
        : el('p', {}, el('label', { className: 'bc-dlg-field' }, t('propsheet.out.kind'), ' ', kind)),
      el('p', {}, el('label', { className: 'bc-dlg-field' }, t('propsheet.out.format'), ' ', format)),
      note,
      el('p', { className: 'bc-muted' }, t('propsheet.out.hint')));
    const dlg = dialog(t('propsheet.out'), body, [action('data-propsheet-download', t('propsheet.out.download'), async () => {
      try {
        const xlsx = format.value === 'xlsx';
        const name = stem() + ' properties.' + format.value;   // i18n-ignore: the saved file's name
        const data = xlsx ? new Blob([await tableToXlsx(table)], { type: XLSX_TYPE }) : new Blob([tableToCsv(table)], { type: 'text/csv;charset=utf-8' });
        await host.download(name, data, xlsx ? XLSX_TYPE : 'text/csv');
        dlg.close();
        host.status(t('propsheet.out.done', { file: name, rows: table.count }));
      } catch (err) { console.error(err); host.status(String(err.message || err), true); }
    })], t('propsheet.cancel'));
    table = say();
    kind?.addEventListener('change', () => { table = say(); });
  }

  const shown = (v) => (v === null || v === undefined || v === '' ? t('prop.empty') : v === true ? t('prop.yes') : v === false ? t('prop.no') : String(v));
  const reason = (s) => (s.reason === 'tag' && s.why ? t(s.why.key, s.why.fill || {}) : t('propsheet.why.' + s.reason));

  function reportCsv(plan) {
    // i18n-ignore-start: CSV headers are file content (as the other CSVs here)
    return '﻿' + tableCsv(['Result', 'Element', 'GlobalId', 'Property', 'Old', 'New', 'Reason'], [
      ...plan.changes.map((c) => ['change', c.name, c.guid, c.column, c.old ?? '', c.value, c.note === 'type' ? t('propsheet.note.type') : c.note === 'added' ? t('propsheet.note.added') : '']),
      ...plan.skipped.map((s) => ['skipped', s.name, s.guid, s.column, '', s.value, reason(s)]),
    ]);
    // i18n-ignore-end
  }

  function report(plan, fileName) {
    const count = (attr, label, n) => el('span', { [attr]: String(n) }, el('strong', {}, String(n)), ' ', label);
    const groups = new Map();
    for (const s of plan.skipped) { const k = reason(s); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
    const what = (s) => [s.name || s.guid, s.column, s.value && s.value.length > 60 ? s.value.slice(0, 57) + '…' : s.value].filter(Boolean).join(' · ') + (s.reason === 'nomodel' && s.name ? ' (' + s.guid + ')' : '');
    const body = el('div', {},
      el('p', { className: 'bc-muted' }, fileName),
      el('p', { className: 'bc-propsheet-counts', 'data-propsheet-counts': '' },
        count('data-will', t('propsheet.rep.will'), plan.changes.length), count('data-same', t('propsheet.rep.same'), plan.same), count('data-skipped', t('propsheet.rep.skipped'), plan.skipped.length)),
      el('p', { className: 'bc-muted' }, t('propsheet.rep.hint')),
      plan.changes.length ? el('div', { className: 'bc-propsheet-scroll' }, el('table', { className: 'bc-propsheet-table', 'data-propsheet-changes': '' },
        el('thead', {}, el('tr', {}, ['element', 'property', 'old', 'new'].map((k) => el('th', { scope: 'col' }, t('propsheet.rep.' + k))))),
        el('tbody', {}, plan.changes.slice(0, SHOWN).map((c) => el('tr', {},
          el('td', {}, c.name),
          el('td', {}, c.column, c.note ? el('span', { className: 'bc-sub' }, t('propsheet.note.' + c.note)) : null),
          el('td', {}, shown(c.old)),
          el('td', {}, shown(c.value))))))) : el('p', { 'data-propsheet-nothing': '' }, t('propsheet.rep.nothing')),
      plan.changes.length > SHOWN ? el('p', { className: 'bc-muted' }, t('propsheet.rep.more', { n: plan.changes.length - SHOWN })) : null,
      groups.size ? el('div', { className: 'bc-propsheet-scroll', 'data-propsheet-skips': '' }, [...groups].map(([why, list]) => el('div', {},
        el('p', { className: 'bc-h' }, why + ' (' + list.length + ')'),
        el('ul', { className: 'bc-counts' }, list.slice(0, 50).map((s) => el('li', {}, what(s)))),
        list.length > 50 ? el('p', { className: 'bc-muted' }, t('propsheet.rep.more', { n: list.length - 50 })) : null))) : null);
    const apply = action('data-propsheet-apply', t('propsheet.rep.apply'), async () => {
      apply.disabled = true;
      const e = host.editor();
      if (!e) { dlg.close(); return; }
      try {
        const r = applyChanges(e, plan, { label: t('propsheet.label', { n: plan.changes.length }), verb: t('propsheet.verb') });
        dlg.close();
        await host.applied(r.guids, r.ids);
        // MW.558: a material or size the model refused at the last moment is named
        const lost = [...new Set((r.failed || []).map((f) => (f.name ? f.name + ': ' : '') + (f.reason.includes('.') ? t(f.reason, f.fill) : t('propsheet.why.' + f.reason))))].slice(0, 5);
        host.status(t('propsheet.done', { n: r.values, m: r.elements }) + (lost.length ? ' ' + lost.join('; ') : ''), lost.length > 0);
      } catch (err) { console.error(err); dlg.close(); host.status(String(err.message || err), true); }
    });
    apply.disabled = !plan.changes.length;
    const dlg = dialog(t('propsheet.in'), body, [apply, action('data-propsheet-report', t('propsheet.rep.save'), () => {
      host.download(stem() + ' import report.csv', new Blob([reportCsv(plan)], { type: 'text/csv;charset=utf-8' }), 'text/csv');   // i18n-ignore: the saved file's name
    }, 'btn-line')], t('propsheet.cancel'));
  }

  async function importFile(f) {
    if (!host.editor()) { host.status(t('propsheet.nomodel'), true); return; }
    if (f.size > LIMITS.bytes) { host.status(t('propsheet.in.toobig'), true); return; }
    let plan;
    try {
      const table = await readPropsTable(new Uint8Array(await f.arrayBuffer()), f.name);
      plan = planChanges(host.editor(), table);
    } catch (err) {
      console.warn('properties from spreadsheet:', err);   // i18n-ignore: a console note
      host.status(err.code === 'noguid' ? t('propsheet.in.noguid') : t('propsheet.in.unread', { why: String(err.message || err) }), true);
      return;
    }
    report(plan, f.name);
  }

  const changed = () => { bar.hidden = !host.editor(); };
  changed();
  return { changed, exportDialog, importFile };
}
