/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-weights-ui.js : the "Equipment weights" tab of the Calculations pane (MW.1241): one row per placed piece with its dry, fill, curb and
 * operating weight, what is not typed, a total per level and for the top level, and Save as CSV. The weights are typed in the piece's
 * Properties; a click on a row picks the piece. It writes nothing.
 *
 *   mountWeights({ app, redraw, doc }) → { node() }   mep-calc-ui.js mounts it the way it mounts Missing inputs
 */
import { UT } from './energy-units-strings.js';   // MW.1617: the room sensor's name
import { t } from './i18n.js';
import { getDisplayUnits, isMetric } from './model-units.js';
import { ids, val } from './ifc-util.js';
import { EQUIPMENT, readEquipment } from './mep/equipment.js';
import { weightRows, inUnit, showWeight } from './mep/equip-weights.js';
import { missingWords } from './mep/equip-ui.js';

const imperial = () => !isMetric(getDisplayUnits());
const csv = (rows) => rows.map((r) => r.map((v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !Number.isFinite(Number(s))) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n') + '\n';
/** Parts too small to be warned about one by one when nothing is typed: they are only counted. */
const SMALL = new Set(['IFCAIRTERMINAL', 'IFCPIPEFITTING', 'IFCVALVE', 'IFCFLOWMETER']);
const isSmall = (e) => SMALL.has((EQUIPMENT[e.kind].clsOf?.(e.values) || EQUIPMENT[e.kind].cls)[0]);

/** The model's levels with their names and elevations (only their order is used). */
function levelsOf(w) {
  return ids(w.api, w.mid, 'IFCBUILDINGSTOREY').map((id) => { const l = w.api.GetLine(w.mid, id, false); return { id, name: String(val(l.Name) || ''), elev: Number(val(l.Elevation)) || 0 }; });
}
/** A row says the dry weight first: without it the others say little. */
const rowMissing = (r) => (!r.missing.length ? '' : t('mep.wt.row.missing', { what: missingWords(t, r.missing.includes('dry') ? ['dry'] : r.missing) }));
const kindWord = (k) => UT('mep.eq.kind.' + k);
const cell = 'text-align:end;padding:0.1rem 0.3rem';

export function mountWeights({ app, redraw, doc }) {
  const d = doc;
  const el = (tag, attrs = {}, ...kids) => {
    const n = d.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'class') n.className = v; else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn); else if (v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : String(v)); }
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return n;
  };
  let said = '';

  function compute() {
    const w = app.w();
    return weightRows(readEquipment(w), levelsOf(w), { small: isSmall });
  }
  const unitWord = () => t(imperial() ? 'mep.wt.unit.lb' : 'mep.wt.unit.kg');
  const num = (kg) => (kg === null ? '' : showWeight(kg, imperial()));
  const totalText = (x, name) => (x.of === 0 ? t('mep.wt.total.empty', { name })
    : x.total === null ? t('mep.wt.total.none', { name, done: x.done, of: x.of })
      : t('mep.wt.total', { name, n: showWeight(x.total, imperial()), unit: unitWord(), done: x.done, of: x.of }));

  function listCsv(r) {
    const imp = imperial(), n = (kg) => (kg === null ? '' : inUnit(kg, imp)), unit = unitWord();
    const head = ['tag', 'kind', 'level', 'dry', 'fill', 'curb', 'operating', 'note'].map((k) => t('mep.wt.col.' + k) + (['dry', 'fill', 'curb', 'operating'].includes(k) ? ' (' + unit + ')' : ''));
    const rows = r.rows.map((x) => [x.tag, kindWord(x.kind), x.level, n(x.dry), n(x.fill), n(x.curb), n(x.total), rowMissing(x)]);
    const lines = [...r.levels.map((x) => totalText(x, x.name)), ...(r.top ? [totalText(r.top, t('mep.wt.top'))] : []), ...(r.notWeighed ? [t('mep.wt.notweighed', { n: r.notWeighed })] : [])];
    return csv([head, ...rows, [], ...lines.map((l) => [l])]);
  }

  function body() {
    let r;
    try { r = compute(); } catch (e) { return [el('p', { 'data-wt-say': true }, String(e.key ? t(e.key) : e.message))]; }
    if (!r.rows.length && !r.notWeighed) return [el('p', { 'data-wt-none': true }, t('mep.wt.none'))];
    const out = [];
    if (r.rows.length) {
      const head = ['tag', 'kind', 'level', 'dry', 'fill', 'curb', 'operating'].map((k, i) => el('th', { style: (i < 3 ? 'text-align:start' : 'text-align:end') + ';padding:0.1rem 0.3rem' }, t('mep.wt.col.' + k)));
      const rows = r.rows.flatMap((x) => {
        const pick = () => { const n = app.show?.([x.guid]); if (n !== 0) app.props?.(); said = n !== 0 ? '' : t('mep.wt.noshow'); redraw(); };
        const tr = el('tr', { 'data-wt-row': x.tag || x.kind, style: 'cursor:pointer', on: { click: pick } },
          el('td', {}, el('button', { type: 'button', class: 'btn-link-cc', style: 'text-align:start', 'data-wt-pick': true, on: { click: (e) => { e.stopPropagation(); pick(); } } }, x.tag || kindWord(x.kind))),
          el('td', { style: 'padding:0.1rem 0.3rem' }, kindWord(x.kind)), el('td', { style: 'padding:0.1rem 0.3rem' }, x.level), el('td', { 'data-wt': 'dry', style: cell }, num(x.dry)), el('td', { 'data-wt': 'fill', style: cell }, num(x.fill)), el('td', { 'data-wt': 'curb', style: cell }, num(x.curb)), el('td', { 'data-wt': 'operating', style: cell }, num(x.total)));
        return x.missing.length ? [tr, el('tr', { 'data-wt-missing': x.tag || x.kind }, el('td', {}), el('td', { colspan: 6, style: 'opacity:0.85' }, '⚠ ' + rowMissing(x)))] : [tr];
      });
      out.push(el('p', {}, t('mep.wt.inunit', { unit: unitWord() })));
      out.push(el('div', { style: 'overflow-x:auto' }, el('table', { 'data-wt-table': true, style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' }, el('thead', {}, el('tr', {}, ...head)), el('tbody', {}, ...rows))));
      out.push(el('ul', { 'data-wt-totals': true, style: 'padding-left:1rem' }, ...r.levels.map((x) => el('li', { 'data-wt-level': x.name }, totalText(x, x.name)))));
      if (r.top) out.push(el('p', { 'data-wt-top': true, style: 'font-weight:600' }, totalText(r.top, t('mep.wt.top'))));
    }
    if (r.notWeighed) out.push(el('p', { 'data-wt-notweighed': true }, t('mep.wt.notweighed', { n: r.notWeighed })));
    if (app.save) out.push(el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-wt-csv': true, on: { click: async () => { try { await app.save('equipment-weights.csv', listCsv(compute())); } catch (e) { said = String(e.message); redraw(); } } } }, t('mep.wt.save')));
    return out;
  }

  const node = () => el('div', { 'data-wt': 'list' }, el('p', {}, t('mep.wt.intro')), said ? el('p', { 'data-wt-say': true, role: 'status' }, said) : null, ...body());
  return { node };
}
