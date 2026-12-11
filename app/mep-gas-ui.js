/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-gas-ui.js — the Gas tab of the Calculations pane (MW.452): loads, source and regulators typed in, the longest-run sizing run on the open model, a
 * table per zone, the pressure left at every appliance, sizes written as ONE undo step, CSV, and the pipes coloured by pressure zone. mep-calc-ui.js owns the
 * pane and hands over its small helpers; the engine is mep/gas.js (the equations and where they come from are in its header and in the help).
 *   gasForm(c) → node · gasResult(c, r) → node · paintZones(c, r) / clearZones(c)
 *   c = { el, button, run, S, draw, app, imperial, post }
 */
import { t, has } from './i18n.js';
import * as U from './mep-calc-units.js';
import { calcGas, gasInventory, gasSettings, gasZoneAt, setLoad, applyProposals } from './mep-calc.js';
import { setRegulatorKpa, readRuns, sectionOf, runVertices, along, planLayout, mepLayout } from './mep-model.js';
import { TYPICAL, GAS_PRESETS } from './mep/gas.js';
import { gasPipeTable, gasAppTable, gasCsv, gasPressure } from './mep/gas-table.js';
import { fmtLen, getDisplayUnits } from './model-units.js';

export const ZONE_COLORS = ['#e69f00', '#0072b2', '#009e73', '#cc79a7', '#d55e00', '#56b4e9', '#f0e442'];   // i18n-ignore: CSS colours; one per zone, then again
export const zoneColor = (i) => ZONE_COLORS[i % ZONE_COLORS.length];

export function gasForm(c) {
  const { el, S } = c, G = gasSettings, imp = c.imperial();
  S.gas = G;
  let inv = { appliances: [], sources: [], regulators: [] };
  try { inv = gasInventory(c.app.w()); } catch (e) { /* no model open: the check says so */ }
  // a number box in a quantity of mep-calc-units.js: what is typed is read to SI and handed on; nothing is written until the value changes
  const box = (kind, si, onSi, attrs = {}) => {
    const i = el('input', { type: 'text', inputmode: 'decimal', class: 'form-control form-control-sm', value: U.field(kind, si, imp), style: 'min-width:4.5rem', ...attrs });
    i.addEventListener('change', async () => { const v = U.read(kind, i.value, imp); if (Number.isFinite(v)) await onSi(v); });
    return i;
  };
  const setting = (label, key, kind) => el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, label), box(kind, G[key], (v) => { G[key] = v; }, { 'data-mepc-field': 'gas.' + key }));
  const write = async (label, op, said = '') => { try { await c.app.apply(label, op); c.S.last = null; c.S.said = said; } catch (e) { c.S.said = String(e.key ? t(e.key) : e.message); } c.draw(); };
  const gasSel = el('select', { class: 'form-select form-select-sm', 'data-mepc-field': 'gas.gas' }, ...['natural', 'propane', 'custom'].map((k) => el('option', { value: k, selected: G.gas === k }, t('mepc.gas.kind.' + k))));
  gasSel.addEventListener('change', () => { G.gas = gasSel.value; if (GAS_PRESETS[G.gas]) { G.rd = GAS_PRESETS[G.gas].rd; G.hv = GAS_PRESETS[G.gas].hv; } c.draw(); });
  const rdBox = el('input', { type: 'number', step: 'any', class: 'form-control form-control-sm', value: G.rd, 'data-mepc-field': 'gas.rd' });
  rdBox.addEventListener('change', () => { G.rd = Number(rdBox.value) || G.rd; G.gas = 'custom'; });
  const rows = [];
  const none = el('td', {}, '');
  for (const s of inv.sources) rows.push(el('tr', { 'data-mepc-gas-source': s.guid }, el('td', {}, s.label), el('td', {}, t('mepc.gas.source')), el('td', {}, box('pressure', s.kpa, (v) => write(t('mepc.gas.set'), setLoad(s.guid, { deliveryKpa: v })), { 'data-mepc-gas': 'delivery' })), none.cloneNode(), none.cloneNode()));
  for (const r of inv.regulators) rows.push(el('tr', { 'data-mepc-gas-reg': r.run + ':' + r.index }, el('td', {}, r.label), el('td', {}, t('mepc.gas.regulator')), el('td', {}, box('pressure', r.kpa, (v) => write(t('mepc.gas.set'), setRegulatorKpa(r.run, r.index, v)), { 'data-mepc-gas': 'outlet' })), none.cloneNode(), none.cloneNode()));
  for (const a of inv.appliances) {
    const typ = el('select', { class: 'form-select form-select-sm', 'data-mepc-gas': 'typical' }, el('option', { value: '' }, t('mepc.gas.typical')), ...TYPICAL.map((x) => el('option', { value: x.key }, t('mepc.gas.typ.' + x.key))));
    typ.addEventListener('change', () => { const x = TYPICAL.find((y) => y.key === typ.value); if (x) write(t('mepc.gas.set'), setLoad(a.guid, { gasInputKw: x.kw, minInletKpa: x.minKpa }), t('mepc.gas.typicalset', { name: a.label })); });
    rows.push(el('tr', { 'data-mepc-gas-app': a.guid }, el('td', {}, a.label), el('td', {}, t('mepc.gas.appliance')), el('td', {}, box('heatinput', a.kw, (v) => write(t('mepc.gas.set'), setLoad(a.guid, { gasInputKw: v })), { 'data-mepc-gas': 'input' })),
      el('td', {}, box('gaspressure', a.minKpa, (v) => write(t('mepc.gas.set'), setLoad(a.guid, { minInletKpa: v })), { 'data-mepc-gas': 'least' })), el('td', {}, typ)));
  }
  const head = t('mepc.gas.head.inv').split('|');
  const invTable = rows.length ? el('table', { 'data-mepc-gas-inv': true, style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' }, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { style: 'text-align:left' }, h)))), el('tbody', {}, ...rows)) : el('p', { 'data-mepc-gas-none': true }, t('mepc.gas.noinv'));
  return el('div', {}, el('p', { style: 'opacity:0.8' }, t('mepc.gas.intro')), invTable,
    el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, t('mepc.gas.gas')), gasSel),
    el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, t('mepc.gas.rd')), rdBox),
    setting(t(imp ? 'mepc.gas.hv.imp' : 'mepc.gas.hv'), 'hv', 'heatvalue'), setting(t(imp ? 'mepc.gas.srcpressure.imp' : 'mepc.gas.srcpressure'), 'sourceKpa', 'pressure'),
    el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, t('mepc.gas.fit')), (() => { const i = el('input', { type: 'number', step: 'any', class: 'form-control form-control-sm', value: G.fitPct, 'data-mepc-field': 'gas.fitPct' }); i.addEventListener('change', () => { G.fitPct = Math.max(0, Number(i.value) || 0); }); return i; })()),
    setting(t(imp ? 'mepc.gas.lowdrop.imp' : 'mepc.gas.lowdrop'), 'lowDropKpa', 'gaspressure'),
    el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, t('mepc.gas.highdrop')), (() => { const i = el('input', { type: 'number', step: 'any', class: 'form-control form-control-sm', value: G.highDropPct, 'data-mepc-field': 'gas.highDropPct' }); i.addEventListener('change', () => { G.highDropPct = Math.max(0.1, Number(i.value) || 10); }); return i; })()),
    c.button(t('mepc.gas.check'), c.run(() => calcGas(c.app.w(), { sourceKpa: G.sourceKpa, gas: G.gas === 'custom' ? { rd: G.rd, hv: G.hv } : { key: G.gas, rd: G.rd, hv: G.hv }, fitPct: G.fitPct, lowDropKpa: G.lowDropKpa, highDropPct: G.highDropPct, imperial: imp, words: (k, v) => t(k, v || {}) })), { 'data-mepc-check': 'gas' }));
}

export function gasResult(c, r) {
  const { el } = c, imp = c.imperial(), words = (k, v) => t(k, v || {});
  const len = (m) => (imp ? fmtLen(m * 1000, getDisplayUnits()) : String(Math.round(m * 100) / 100) + ' m');   // i18n-ignore: unit mark
  const pt = gasPipeTable(r.res, { imperial: imp, words, len }), at = gasAppTable(r.res, { imperial: imp, words });
  const tbl = (tb, key) => el('table', { 'data-mepc-table': key, style: 'width:100%;border-collapse:collapse;margin:0.25rem 0' }, el('thead', {}, el('tr', {}, ...tb.head.map((h) => el('th', { style: 'text-align:left' }, h)))), el('tbody', {}, ...tb.rows.map((row) => el('tr', {}, ...row.map((x) => el('td', {}, x))))));
  const zones = pt.zones.map((z) => el('p', { 'data-mepc-gas-zone': z.id + 1, style: 'margin:0.5rem 0 0' }, el('span', { style: 'display:inline-block;width:0.8rem;height:0.8rem;margin-right:0.3rem;vertical-align:middle;background:' + zoneColor(z.id) }), z.text));   // i18n-ignore: CSS
  const probs = el('ul', { 'data-mepc-problems': true, style: 'padding-left:1rem' }, ...(r.problems || []).map((p) => el('li', {}, (p.severity === 'error' ? '⛔ ' : p.severity === 'warning' ? '⚠ ' : 'ℹ ') + p.text)));
  const notes = (r.notes || []).length ? el('ul', { 'data-mepc-notes': true, style: 'padding-left:1rem;opacity:0.85' }, ...r.notes.map((n) => { const k = 'mepc.note.' + String(n.key).replace(/^calc\./, ''); return el('li', {}, t(has(k) ? k : n.key, n.vars || {})); })) : null;
  const p = r.res.params;
  const card = el('p', { 'data-mepc-gas-card': true, style: 'opacity:0.85' }, t('mepc.gas.card', { rd: p.rd, hv: imp ? U.show('heatvalue', p.hv, true) + ' Btu/ft³' : p.hv + ' MJ/m³', cr: Math.round(p.cr * 10000) / 10000, fit: p.fitPct }));   // i18n-ignore: unit marks
  const acts = [];
  if (r.proposals?.length) acts.push(c.button(t('mepc.apply', { n: r.proposals.length }), async () => { await c.app.apply(t('mepc.apply.label'), applyProposals(r.proposals)); c.S.last = null; c.S.said = t('mepc.applied', { n: r.proposals.length }); }, { 'data-mepc-apply': true }));
  const settings = () => [[t('mepc.report.setting'), t('mepc.report.value'), t('mepc.report.unit')], [t('mepc.gas.gas'), t('mepc.gas.kind.' + (r.inputs?.gas || 'custom')), ''], [t('mepc.gas.rd'), p.rd, ''], [t('mepc.gas.hv'), p.hv, 'MJ/m³'], [t('mepc.gas.fit'), p.fitPct, '%'], [t('mepc.gas.lowdrop'), p.lowDropKpa, 'kPa']];   // i18n-ignore: unit marks
  if (c.app.save) acts.push(c.button(t('mepc.save.report'), async () => { await c.app.save('gas-report.csv', gasCsv([settings(), [pt.head, ...pt.rows].map((x) => x), [at.head, ...at.rows]])); }, { 'data-mepc-report': true }));
  acts.push(c.button(t('mepc.gas.color'), async () => { paintZones(c, r); c.S.said = t('mepc.gas.colored', { n: r.res.zones.length }); }, { 'data-mepc-gas-color': true }), c.button(t('mepc.gas.uncolor'), async () => { clearZones(c); c.S.said = ''; }, { 'data-mepc-gas-uncolor': true }));
  return el('div', {}, ...zones, tbl(pt, 'gas'), el('h4', { style: 'font-size:0.85rem;margin:0.5rem 0 0' }, t('mepc.gas.apps')), tbl(at, 'gas-apps'), card, notes, probs, ...acts);
}

/** Paint every part of every gas run in its zone's colour (3D and plan). A run that crosses a regulator is painted in two. */
export function paintZones(c, r) {
  if (!c.app.paint) return;
  const w = c.app.w(), map = new Map();
  const runs = readRuns(w).filter((x) => x.kind === 'pipe' && x.system === 'gas').map((x) => ({ ...x, sec: sectionOf(x), verts: runVertices(x) }));
  for (const st of new Set(runs.map((x) => x.storey))) {
    const list = runs.filter((x) => x.storey === st); let lay; try { lay = planLayout(list); } catch (e) { lay = mepLayout(list); }
    for (const run of list) {
      const parts = lay.runs.get(run.guid)?.parts || [];
      run.parts.forEach((id, i) => {
        const pt = parts[i] || {}, a = pt.a || pt.p0 || pt.at, b = pt.b || pt.p1 || pt.at;
        let s = 0;
        if (a && b) { const hit = along(run, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ((a[2] || 0) + (b[2] || 0)) / 2]); s = hit ? hit.s : 0; }
        const z = gasZoneAt(r, run.guid, s);
        if (z != null) map.set(id, zoneColor(z));
      });
    }
  }
  c.app.paint(map);
}
export function clearZones(c) { c.app.paint?.(null); }
