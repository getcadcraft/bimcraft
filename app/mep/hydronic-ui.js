/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/hydronic-ui.js — the "Heating and chilled water" section of the Pipes form in the MEP calculations pane (MW.1587).
 *
 *   hydronicSection({ el, app, button, redraw }) → element     (mep-calc-ui.js draws it; its state lives here)
 */
import { calcHydronic, applyHydronic, hydronicCsv, LAST } from './hydronic-model.js';
import { HYDRONIC_SYSTEMS, HYDRONIC_DEFAULTS, cleanSettings } from './hydronic.js';
import { designLoads } from '../energy-bim-ui.js';
import { changeRun } from '../mep-model.js';
import { t, has } from '../i18n.js';
import { HT } from './hydronic-strings.js';

const KEY = 'bimcraft.hydronic';
const FIELDS = ['supply', 'ret', 'vSmall', 'vBig', 'rate', 'margin'];
const S = { open: false, system: 'hhw', settings: null, res: null, said: '', stamp: null };
const f = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '—');

function settings() {
  if (S.settings) return S.settings;
  let o = null;
  try { o = JSON.parse(globalThis.localStorage?.getItem(KEY) || 'null'); } catch { o = null; }
  return (S.settings = Object.fromEntries(HYDRONIC_SYSTEMS.map((k) => [k, cleanSettings(k, o?.[k])])));
}
const save = () => { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(S.settings)); } catch { /* private window */ } };
const nameOf = (k) => (has('mep.eq.kind.' + k) ? t('mep.eq.kind.' + k) : k);

/** The rooms' design loads as the calculation wants them: a point test per room. */
function roomList(app) {
  try { return designLoads(app.w()); } catch (e) { console.warn('hydronic: room loads', e); return []; }
}

export function hydronicSection({ el, app, button, redraw }) {
  const st = settings();
  const stale = !!(S.res && S.stamp && (app.stamp?.() || []).some((x, i) => x !== S.stamp[i]));
  const calc = () => {
    const rooms = roomList(app);
    const res = calcHydronic(app.w(), { system: S.system, settings: st[S.system], rooms, names: nameOf });
    S.res = res; S.said = ''; S.stamp = app.stamp?.() || [];
    if (res.ok) LAST[S.system] = { res, stamp: S.stamp }; else delete LAST[S.system];
  };
  const sel = el('select', { class: 'form-select form-select-sm', 'data-hyd-system': true }, ...HYDRONIC_SYSTEMS.map((k) => el('option', { value: k, selected: k === S.system }, t('mep.sys.' + k))));
  sel.addEventListener('change', () => { S.system = sel.value; S.res = null; S.said = ''; redraw(); });
  const num = (k) => {
    const i = el('input', { type: 'number', step: 'any', class: 'form-control form-control-sm', value: st[S.system][k], 'data-hyd-field': k });
    i.addEventListener('change', () => {
      st[S.system][k] = i.value === '' ? HYDRONIC_DEFAULTS[S.system][k] : Number(i.value);
      st[S.system] = cleanSettings(S.system, st[S.system]); i.value = st[S.system][k]; save();
    });
    return el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, HT('hyd.' + k)), i);
  };
  const box = el('details', { 'data-hyd': true, style: 'margin-top:0.75rem', open: S.open }, el('summary', {}, HT('hyd.title')),
    el('p', { style: 'opacity:0.85' }, HT('hyd.intro')), el('p', { 'data-hyd-designer': true }, HT('hyd.designer')),
    el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, HT('hyd.system')), sel), ...FIELDS.map(num),
    button(HT('hyd.calc'), calc, { 'data-hyd-calc': true }),
    el('p', { style: 'opacity:0.7' }, HT('hyd.roomsun')));
  box.addEventListener('toggle', () => { S.open = box.open; });
  if (S.said) box.append(el('p', { 'data-hyd-say': true }, S.said));
  const r = S.res;
  if (!r) return box;
  if (stale) box.append(el('p', { 'data-hyd-stale': true }, HT('hyd.stale')));
  const show = (guids) => { app.show?.(guids); };
  if (r.undecided.length) {
    box.append(el('p', {}, HT('hyd.undecided')), el('ul', { 'data-hyd-undecided': true }, ...r.undecided.map((u) => {
      const set = (leg) => button(HT('hyd.set.' + leg), async () => { await app.apply(HT('hyd.set.label'), changeRun(u.id, { leg })); calc(); }, { ['data-hyd-set-' + leg]: u.id });
      return el('li', {}, HT('hyd.undecided.' + u.why, { label: u.label }) + ' ', button(HT('hyd.show'), () => show(u.guids), { 'data-hyd-showrun': u.id }), set('flow'), set('return'));
    })));
  }
  const words = (n) => {
    const v = { ...(n.vars || {}) };
    if (v.leg) v.leg = HT('hyd.leg.' + v.leg).toLowerCase();
    return has(n.key) ? t(n.key, v) : n.key === 'calc.inlinenoloss' ? t('mepc.note.inlinenoloss', v) : HT(n.key, v);
  };
  if (!r.ok) {
    const v = r.ring ? { leg: HT('hyd.leg.' + r.ring.leg).toLowerCase(), names: r.ring.names.join(', ') } : r.leg ? { leg: HT('hyd.leg.' + r.leg).toLowerCase() } : {};
    box.append(el('p', { 'data-hyd-error': r.key }, '⚠ ' + HT(r.key === 'calc.norun' ? 'hyd.err.norun' : r.key, v)));
    if (r.ring) box.append(button(HT('hyd.show'), () => show(r.ring.guids), { 'data-hyd-showring': true }));
    box.append(el('ul', { 'data-hyd-notes': true }, ...r.notes.map((n) => el('li', {}, words(n)))));
    return box;
  }
  const table = (attr, head, rows) => el('div', { style: 'overflow-x:auto' }, el('table', { [attr]: true, style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' },
    el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { style: 'text-align:left' }, HT(h))))), el('tbody', {}, ...rows)));
  box.append(el('h5', {}, HT('hyd.pipes')), table('data-hyd-pipes', ['hyd.col.leg', 'hyd.col.flow', 'hyd.col.size', 'hyd.col.proposed', 'hyd.col.v', 'hyd.col.rate'],
    r.pipes.map((p) => el('tr', { 'data-hyd-pipe': p.guid }, el('td', {}, HT('hyd.leg.' + p.leg)), el('td', {}, f(p.flowLps, 3)), el('td', {}, p.size), el('td', {}, p.carries ? p.proposed || '—' : '—'), el('td', {}, f(p.V)), el('td', {}, f(p.rate, 0))))));
  const rows = r.circuits.map((c) => {
    const tr = el('tr', { 'data-hyd-circuit': c.name, 'data-index': c.index ? '1' : false, tabindex: '0', style: 'cursor:pointer' + (c.index ? ';font-weight:600' : '') },
      el('td', {}, c.name), el('td', {}, Math.round(c.outputW) + ' (' + HT('hyd.from.' + c.from) + ')'), el('td', {}, f(c.lps, 3)), el('td', {}, f(c.totalKpa)), el('td', {}, f(c.surplusKpa)), el('td', {}, c.index ? HT('hyd.yes') : ''));
    tr.addEventListener('click', () => show(c.guids));
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') show(c.guids); });
    return tr;
  });
  box.append(el('h5', {}, HT('hyd.circuits')), table('data-hyd-circuits', ['hyd.col.circuit', 'hyd.col.output', 'hyd.col.flow', 'hyd.col.total', 'hyd.col.surplus', 'hyd.col.index'], rows));
  const P = r.pump;
  box.append(el('p', { 'data-hyd-pump': true }, HT('hyd.pump', { lps: f(P.lps, 3), head: f(P.headKpa, 1), m: f(P.headM, 2), index: f(P.indexKpa, 1), margin: P.margin })),
    el('p', {}, HT('hyd.load', { kw: (P.loadW / 1000).toFixed(1), src: P.sourceW > 0 ? (P.sourceW / 1000).toFixed(1) + ' kW' : HT('hyd.load.unknown') })));
  if (r.balancing.length) box.append(el('p', {}, HT('hyd.balancing')), el('ul', { 'data-hyd-balancing': true }, ...r.balancing.map((b) => el('li', {}, HT('hyd.balancing.row', { name: b.name, kpa: f(b.surplusKpa) })))));
  box.append(el('p', { style: 'opacity:0.8' }, HT('hyd.proposed.basis')), el('ul', { 'data-hyd-notes': true, style: 'padding-left:1rem;opacity:0.85' }, ...r.notes.map((n) => el('li', {}, words(n)))));
  if (r.apply.length) box.append(button(HT('hyd.apply'), async () => { const n = r.proposals.length; await app.apply(HT('hyd.apply.label'), applyHydronic(r)); calc(); S.said = HT('hyd.applied', { n }); }, { 'data-hyd-apply': true, disabled: stale }));
  if (app.save) box.append(button(HT('hyd.csv'), async () => { await app.save((S.system === 'chw' ? 'chilled' : 'heating') + '-water.csv', hydronicCsv(r, HT)); }, { 'data-hyd-csv': true }));
  return box;
}
