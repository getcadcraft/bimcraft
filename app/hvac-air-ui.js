/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hvac-air-ui.js — the "Air side and cooling" part of the HVAC workflow fold (0.16 FX.1354): the air handler, fan and ducts sized from the zones' cooling loads,
 * a Modelica model of them, a quick check, and the supply air of each room on the model through "Show on the model". Nothing is written to the model.
 *
 *   hvacAirSection({ host, zones, pieces, lib, re }) → element
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { buildAirSystem, toModelicaAir, simulateAir } from './hvac-air.js';

const AR = { supply: 13, room: 24, rh: 50, out: 32, outRh: 40, fresh: 1, cop: 3, text: null, sim: null };
const W0 = (x) => String(Math.round(x));

export function hvacAirSection({ host, zones, pieces, lib, re }) {
  const box = el('div', { 'data-hvac-air': '' }, el('h4', { className: 'bc-h fa-h3' }, t('hvac.air.h')), el('p', { className: 'bc-muted' }, t('hvac.air.intro')));
  const numIn = (key, attr, step = 1) => el('label', { className: 'fa-field' }, el('span', {}, t('hvac.air.' + attr)), el('input', { type: 'number', step: String(step), className: 'bc-input fa-input', value: String(AR[key]), 'data-hvac-air-in': attr,
    onchange: (ev) => { const x = Number(ev.target.value); if (ev.target.value !== '' && Number.isFinite(x)) { AR[key] = x; AR.text = null; AR.sim = null; re(); } } }));
  box.append(el('div', { className: 'fa-head' }, numIn('supply', 'supply'), numIn('room', 'room'), numIn('rh', 'rh')),
    el('div', { className: 'fa-head' }, numIn('out', 'out'), numIn('outRh', 'outrh'), numIn('fresh', 'fresh', 0.1), numIn('cop', 'cop', 0.1)));
  let sys;
  try {
    sys = buildAirSystem({ zones, equipment: pieces.equipment, runs: pieces.runs, supplyT: AR.supply, roomT: AR.room, roomRh: AR.rh / 100, outdoorT: AR.out, outdoorRh: AR.outRh / 100, freshLps: AR.fresh });
  } catch { box.append(el('p', { className: 'fa-warn' }, t('hvac.air.cold'))); return box; }
  if (!sys.branches.length) { box.append(el('p', { className: 'bc-muted' }, t('hvac.air.none'))); return box; }
  const a = sys.ahu;
  box.append(el('div', { className: 'fa-wrap' }, el('table', { className: 'bc-qto-table fa-table', 'data-hvac-air-zones': '' },
    el('thead', {}, el('tr', {}, ...['zone', 'cool', 'flow', 'duct', 'result'].map((k) => el('th', {}, t('hvac.air.col.' + k))))),
    el('tbody', {}, ...sys.branches.map((b) => {
      const r = AR.sim?.zones.find((z) => z.id === b.zone);
      return el('tr', { 'data-hvac-air-zone': b.zone }, el('td', {}, b.name), el('td', {}, W0(b.cool) + ' W'), el('td', {}, W0(b.V * 1000) + ' L/s'), el('td', {}, '\u00d8 ' + b.mm + ' mm'),
        el('td', {}, r ? t('hvac.air.result', { T: r.Tend.toFixed(1), Q: W0(r.flow * 1000) }) : '-'));
    })))),
    el('p', { 'data-hvac-air-ahu': '' }, t('hvac.air.ahu', { tag: a.tag, flow: W0(a.V * 1000), fresh: W0(a.fresh * 1000), total: (a.total / 1000).toFixed(1), sens: (a.sensible / 1000).toFixed(1), water: a.water.toFixed(1) })),
    el('p', { 'data-hvac-air-fan': '' }, t('hvac.air.fan', { mm: sys.mains.mm, len: W0(sys.mains.length), dp: W0(sys.fan.dp), fan: (sys.fan.power / 1000).toFixed(2), chiller: (a.total / AR.cop / 1000).toFixed(1) })),
    el('p', { className: 'bc-muted' }, t('hvac.air.assume')),
    el('div', { className: 'fa-head' },
      el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-hvac-air-modelica': '', onclick: () => { AR.text = toModelicaAir(sys, { library: lib }); host.status(t('hvac.made', { n: sys.branches.length })); re(); } }, t('hvac.air.btn.modelica')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-hvac-air-run': '', onclick: () => {
        AR.sim = simulateAir(sys, { hours: 24, cop: AR.cop > 0 ? AR.cop : 3 }); registerShow(zones, sys); host.status(t('hvac.air.ran', { kwh: W0(AR.sim.energy.cooling) })); re(); } }, t('hvac.air.btn.run'))));
  if (AR.text) {
    box.append(el('p', { className: AR.text.ok ? 'bc-muted' : 'fa-warn', 'data-hvac-air-status': '' }, AR.text.ok ? t('hvac.text.ok', { lib: AR.text.library, lines: AR.text.text.split('\n').length }) : t('hvac.text.bad', { n: AR.text.problems.length })),
      el('textarea', { className: 'bc-input fa-input', readOnly: true, rows: '8', style: 'width:100%;font-family:monospace;font-size:.8rem', 'data-hvac-air-text': '' }, AR.text.text),   // i18n-ignore: CSS
      el('div', { className: 'fa-head' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-hvac-air-download': '', onclick: () => host.download(String(host.fileName() || 'model').replace(/\.ifc$/i, '') + ' air side.mo', AR.text.text, 'text/plain') }, t('hvac.btn.download'))),
      el('p', { className: 'bc-muted' }, t('hvac.notrun')));
  }
  if (AR.sim) box.append(el('p', { 'data-hvac-air-sim': '' }, t('hvac.air.sim', { kwh: W0(AR.sim.energy.cooling), el: W0(AR.sim.energy.electric), peak: (AR.sim.energy.peak / 1000).toFixed(1) })), el('p', { className: 'bc-muted' }, t('hvac.air.sim.note')));
  return box;
}

/** Supply air of each room (its share of the zone's flow by floor area) as one more entry of "Show on the model". */
function registerShow(zones, sys) {
  const reg = globalThis.bimcraftLoadsShow;
  if (!reg?.register) return;
  const byGuid = new Map();
  for (const z of zones) { const b = sys.branches.find((x) => x.zone === z.id); if (b) for (const rm of z.rooms) byGuid.set(rm.guid, { flow: b.V * 1000, share: rm.area / z.area, zoneArea: z.area }); }
  reg.register({ id: 'hvac-air', label: t('hvac.air.show'), unit: 'L/s', unitPer: 'L/s\u00b7m\u00b2', valueOf(guid, per) { const x = byGuid.get(guid); if (!x) return null; return per ? x.flow / x.zoneArea : x.flow * x.share; } });
}
