/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hvac-flow-ui.js — the "HVAC workflow" fold under the loads in the Heating and cooling section (0.16 FX.1354): the zones made from the rooms, the heating system of the
 * model with its supply and return temperatures, the Modelica text for it (Buildings, IBPSA or AixLib), a quick check run by our own solver whose results go on the model
 * through "Show on the model", and a side-by-side table of alternatives. Everything is worked out from the loads already shown; nothing is written to the model.
 *
 *   hvacFlowSection(host, ctx, ENERGY) → element | null      (null before the loads were worked out)
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { makeZones, zoneTotals } from './hvac-zones.js';
import { readIfcZones } from './hvac-ifczones.js';
import { buildSystem, toModelica, simulate, compare, best, sweepSupply, LIBRARIES } from './hvac-modelica.js';
import { readEquipment } from './mep/equipment.js';
import { readRuns } from './mep-model.js';
import { hvacAirSection } from './hvac-air-ui.js';
import { LAST as HYD_LAST } from './mep/hydronic-model.js';   // MW.1587
import { HT } from './mep/hydronic-strings.js';

const HV = { open: false, by: 'storey,use,facing', mass: 'medium', supply: 70, ret: 55, lib: 'buildings', alt: { supply: 45, ret: 35, cop: 3.5 }, sweep: { from: 35, to: 70, copk: 0 }, prices: { energy: '', sourcePerKw: '', pipePerM: '', radiatorPerKw: '' }, text: null, sim: null, simZones: null, showText: false };
const W0 = (x) => String(Math.round(x));
const num = (v) => { const x = Number(v); return v !== '' && Number.isFinite(x) ? x : NaN; };

function modelPieces(host) {
  const e = host.editor();
  if (!e) return { equipment: [], runs: [] };
  try { const w = new ModelWriter(e.W, e.api, e.mid); return { equipment: readEquipment(w), runs: readRuns(w) }; } catch { return { equipment: [], runs: [] }; }
}

function modelZones(host) {
  const e = host.editor();
  if (!e) return new Map();
  try { return readIfcZones(new ModelWriter(e.W, e.api, e.mid)); } catch { return new Map(); }
}

export function hvacFlowSection(host, ctx, ENERGY) {
  if (!ENERGY.rooms || !ENERGY.rooms.length) return null;
  const northDeg = 0;
  const ifcZones = modelZones(host);
  if (HV.by === 'ifczone' && !ifcZones.size) HV.by = 'storey,use,facing';
  const Z = makeZones(ENERGY.rooms, { by: HV.by ? HV.by.split(',') : [], northDeg, mass: HV.mass, ifcZones });
  const tot = zoneTotals(Z.zones);
  const re = () => ctx.render();
  const mk = () => { const p = modelPieces(host); return { p, sys: buildSystem({ zones: Z.zones, equipment: p.equipment, runs: p.runs, supplyT: HV.supply, returnT: HV.ret }) }; };
  const field = (label, input) => el('label', { className: 'fa-field' }, el('span', {}, label), input);
  const sel = (key, opts, attr) => el('select', { className: 'select-cc', 'data-hvac': attr, onchange: (ev) => { HV[key] = ev.target.value; HV.text = null; HV.sim = null; re(); } },
    ...opts.map(([v, l]) => el('option', { value: v, selected: HV[key] === v }, l)));
  const numIn = (obj, key, attr, step = 1) => el('input', { type: 'number', step: String(step), className: 'bc-input fa-input', value: String(obj[key]), 'data-hvac': attr,
    onchange: (ev) => { const x = num(ev.target.value); if (Number.isFinite(x)) { obj[key] = x; HV.text = null; HV.sim = null; re(); } } });
  const priceIn = (key) => el('input', { type: 'number', step: 'any', min: '0', className: 'bc-input fa-input', value: String(HV.prices[key]), 'data-hvac-price': key, placeholder: '-',
    onchange: (ev) => { HV.prices[key] = ev.target.value === '' ? '' : num(ev.target.value); re(); } });

  const out = el('details', { className: 'as-cobie', 'data-hvac-flow': '', open: HV.open, ontoggle: (ev) => { HV.open = ev.target.open; } }, el('summary', {}, t('hvac.h')), el('p', { className: 'bc-muted' }, t('hvac.intro')));
  // 1. zones
  out.append(el('h4', { className: 'bc-h fa-h3' }, t('hvac.zones.h')),
    el('div', { className: 'fa-head' },
      field(t('hvac.by'), sel('by', [...(ifcZones.size ? [['ifczone', t('hvac.by.ifc')]] : []), ['storey,use,facing', t('hvac.by.suf')], ['storey,use', t('hvac.by.su')], ['storey', t('hvac.by.s')], ['', t('hvac.by.none')]], 'by')),
      field(t('hvac.mass'), sel('mass', [['light', t('hvac.mass.light')], ['medium', t('hvac.mass.medium')], ['heavy', t('hvac.mass.heavy')]], 'mass'))),
    el('div', { className: 'fa-wrap' }, el('table', { className: 'bc-qto-table fa-table', 'data-hvac-zones': '' },
      el('thead', {}, el('tr', {}, ...['zone', 'rooms', 'area', 'heat', 'cool', 'result'].map((k) => el('th', {}, t('hvac.col.' + k))))),
      el('tbody', {}, ...Z.zones.map((z) => {
        const r = HV.simZones?.find((s) => s.id === z.id);
        return el('tr', { 'data-hvac-zone': z.id }, el('td', {}, z.name), el('td', {}, String(z.rooms.length)), el('td', {}, z.area.toFixed(1) + ' m\u00b2'), el('td', {}, W0(z.heat) + ' W'), el('td', {}, W0(z.cool) + ' W'),
          el('td', { 'data-hvac-result': z.id }, r ? t('hvac.result', { T: r.Tend.toFixed(1), Q: W0(r.avgQ) }) : '-'));
      })))),
    el('p', { 'data-hvac-total': '' }, t('hvac.zones.total', { n: Z.zones.length, rooms: tot.rooms, heat: W0(tot.heat), cool: W0(tot.cool) })));
  // 2. system and Modelica
  out.append(el('h4', { className: 'bc-h fa-h3' }, t('hvac.sys.h')),
    el('div', { className: 'fa-head' }, field(t('hvac.supply'), numIn(HV, 'supply', 'supply')), field(t('hvac.return'), numIn(HV, 'ret', 'return')),
      field(t('hvac.lib'), sel('lib', Object.values(LIBRARIES).map((l) => [l.id, l.pkg]), 'lib'))),
    el('div', { className: 'fa-head' },
      el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-hvac-modelica': '', onclick: () => {
        try { const { sys } = mk(); HV.sys = sys; HV.text = toModelica(sys, { library: HV.lib, name: 'HvacFromBim' }); HV.showText = true; host.status(t('hvac.made', { n: sys.branches.length })); } catch (err) { host.status(String(err.message || err), true); }
        re(); } }, t('hvac.btn.modelica')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-hvac-run': '', onclick: () => {
        try { const { sys } = mk(); const r = simulate(sys, { hours: 24 }); HV.sim = r;
          HV.simZones = r.zones.map((z) => ({ id: z.id, Tend: z.Tend, avgQ: z.Q.reduce((a, b) => a + b, 0) / Math.max(1, z.Q.length) }));
          registerShow(Z, HV.simZones); host.status(t('hvac.ran', { kwh: W0(r.energy.heat) })); } catch (err) { host.status(String(err.message || err), true); }
        re(); } }, t('hvac.btn.run'))));
  if (HV.text) {
    const bad = HV.text.problems.filter((p) => p.severity === 'error');
    out.append(el('p', { className: bad.length ? 'fa-warn' : 'bc-muted', 'data-hvac-status': '' }, bad.length ? t('hvac.text.bad', { n: bad.length }) : t('hvac.text.ok', { lib: LIBRARIES[HV.lib].pkg, lines: HV.text.text.split('\n').length })),
      ...HV.text.problems.filter((p) => p.severity === 'info').slice(0, 1).map((p) => el('p', { className: 'bc-muted' }, p.text)),
      el('textarea', { className: 'bc-input fa-input', readOnly: true, rows: '10', style: 'width:100%;font-family:monospace;font-size:.8rem', 'data-hvac-text': '' }, HV.text.text),   // i18n-ignore: CSS
      el('div', { className: 'fa-head' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-hvac-download': '', onclick: () => host.download(String(host.fileName() || 'model').replace(/\.ifc$/i, '') + ' hvac.mo', HV.text.text, 'text/plain') }, t('hvac.btn.download'))),
      el('p', { className: 'bc-muted', 'data-hvac-notrun': '' }, t('hvac.notrun')));
  }
  if (HV.sim) out.append(el('p', { 'data-hvac-sim': '' }, t('hvac.sim', { kwh: W0(HV.sim.energy.heat), peak: W0(HV.sim.energy.peak) })), el('p', { className: 'bc-muted' }, t('hvac.sim.note')));
  // the air side and cooling (hvac-air.js)
  out.append(hvacAirSection({ host, zones: Z.zones, pieces: modelPieces(host), lib: HV.lib, re }));
  // MW.1587: which pump figure is which: the drawn network's when it has been calculated, else the estimate from the total length
  const drawn = HYD_LAST.hhw?.res;
  out.append(el('p', { className: 'bc-muted', 'data-hvac-pump': drawn?.pump ? 'drawn' : 'guess' }, drawn?.pump ? HT('hyd.pumpdrawn', { lps: drawn.pump.lps.toFixed(3), head: drawn.pump.headKpa.toFixed(1) }) : HT('hyd.pumpguess')));
  // 3. alternatives
  out.append(el('h4', { className: 'bc-h fa-h3' }, t('hvac.alt.h')),
    el('div', { className: 'fa-head' }, field(t('hvac.alt.supply'), numIn(HV.alt, 'supply', 'alt-supply')), field(t('hvac.alt.return'), numIn(HV.alt, 'ret', 'alt-return')), field(t('hvac.alt.cop'), numIn(HV.alt, 'cop', 'alt-cop', 0.1))),
    el('div', { className: 'fa-head' }, field(t('hvac.price.energy'), priceIn('energy')), field(t('hvac.price.source'), priceIn('sourcePerKw')), field(t('hvac.price.pipe'), priceIn('pipePerM')), field(t('hvac.price.rad'), priceIn('radiatorPerKw'))));
  try {
    const { p } = mk();
    const a = buildSystem({ zones: Z.zones, equipment: p.equipment, runs: p.runs, supplyT: HV.supply, returnT: HV.ret });
    const b = HV.alt.supply > HV.alt.ret ? buildSystem({ zones: Z.zones, equipment: p.equipment, runs: p.runs, supplyT: HV.alt.supply, returnT: HV.alt.ret }) : null;
    const prices = Object.fromEntries(Object.entries(HV.prices).map(([k, v]) => [k, v === '' ? NaN : v]));
    const rows = compare([{ name: HV.supply + '/' + HV.ret, system: a }, ...(b ? [{ name: HV.alt.supply + '/' + HV.alt.ret, system: b, cop: HV.alt.cop }] : [])], { annualHeat: tot.annual, prices });
    const win = best(rows);
    out.append(el('div', { className: 'fa-wrap' }, el('table', { className: 'bc-qto-table fa-table', 'data-hvac-alts': '' },
      el('thead', {}, el('tr', {}, ...['name', 'kw', 'flow', 'dp', 'dn', 'size', 'year', 'cost'].map((k) => el('th', {}, t('hvac.alt.col.' + k))))),
      el('tbody', {}, ...rows.map((r) => el('tr', { 'data-hvac-alt': r.name, className: win === r ? 'is-on' : '' }, el('td', {}, r.name), el('td', {}, r.kw.toFixed(1)), el('td', {}, r.flow.toFixed(2)), el('td', {}, r.dpKpa.toFixed(1)),
        el('td', {}, 'DN ' + r.mainsDn), el('td', {}, r.sizeFactor ? '\u00d7' + r.sizeFactor.toFixed(2) : '-'), el('td', {}, W0(r.yearly)), el('td', {}, r.cost === null ? '-' : W0(r.cost))))))),
      el('p', { className: 'bc-muted' }, win ? t('hvac.alt.best', { name: win.name }) : t('hvac.alt.noprice')),
      el('p', { className: 'bc-muted' }, t('hvac.alt.note')));
    // many supply temperatures at once
    out.append(el('h4', { className: 'bc-h fa-h3' }, t('hvac.sweep.h')),
      el('div', { className: 'fa-head' }, field(t('hvac.sweep.from'), numIn(HV.sweep, 'from', 'sweep-from')), field(t('hvac.sweep.to'), numIn(HV.sweep, 'to', 'sweep-to')), field(t('hvac.sweep.copk'), numIn(HV.sweep, 'copk', 'sweep-copk', 0.01))));
    const sw = sweepSupply((s, r) => buildSystem({ zones: Z.zones, equipment: p.equipment, runs: p.runs, supplyT: s, returnT: r }), { from: HV.sweep.from, to: HV.sweep.to, base: a, spread: HV.supply - HV.ret, cop: HV.alt.cop, copAt: HV.alt.supply, copPerK: HV.sweep.copk, annualHeat: tot.annual, prices });
    const low = best(sw);
    if (low) out.append(el('div', { className: 'fa-wrap' }, el('table', { className: 'bc-qto-table fa-table', 'data-hvac-sweep': '' },
      el('thead', {}, el('tr', {}, ...['name', 'size', 'year', 'cost'].map((k) => el('th', {}, t('hvac.alt.col.' + k))))),
      el('tbody', {}, ...sw.map((r) => el('tr', { 'data-hvac-sweeprow': r.name, className: low === r ? 'is-on' : '' }, el('td', {}, r.name), el('td', {}, r.sizeFactor ? '\u00d7' + r.sizeFactor.toFixed(2) : '-'), el('td', {}, W0(r.yearly)), el('td', {}, W0(r.cost))))))),
      el('p', { className: 'bc-muted', 'data-hvac-sweepbest': '' }, t('hvac.sweep.best', { name: low.name })));
    else out.append(el('p', { className: 'bc-muted' }, t('hvac.alt.noprice')));
  } catch (err) { out.append(el('p', { className: 'fa-warn' }, String(err.message || err))); }
  return out;
}

/** The quick check's result as one more entry of "Show on the model": the heat each room's zone gives to its emitters. */
function registerShow(Z, simZones) {
  const reg = globalThis.bimcraftLoadsShow;
  if (!reg?.register) return;
  const byGuid = new Map();
  for (const z of Z.zones) { const r = simZones.find((s) => s.id === z.id); if (!r) continue; for (const rm of z.rooms) byGuid.set(rm.guid, { Q: r.avgQ, share: z.area > 0 ? rm.area / z.area : 0, area: rm.area, zoneArea: z.area }); }
  reg.register({ id: 'hvac-q', label: t('hvac.show'), unit: 'W', unitPer: 'W/m\u00b2', valueOf(guid, per) { const x = byGuid.get(guid); if (!x) return null; return per ? x.Q / x.zoneArea : x.Q * x.share; } });
}
