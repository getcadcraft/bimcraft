/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-calc-ui.js — the Calculations pane for the MEP engines of 0.8 round 2 (EG.1, EG.2, EG.4; session `mep_PART_2`): pipes, ducts, cables (tray and
 * conduit fill) and lighting. One pane, four small forms; each Check runs mep-calc.js on the open model, lists the result, posts the Problems to the
 * shell's ⚠ panel (source `bimcraft.mep.calc`, kind engine) and offers the sizes that fix them as ONE undo step. Defaults are labelled on screen.
 *
 *   mountMepCalc(pane, app) → { show(kind) }
 *     app = { w() → ModelWriter (read), apply(label, op) → Promise (one undo step), problems?: window.ccProblems, save?(name, text) }
 * bimcraft.js mounts it as a right-panel tab (the mount line is in docs/0.8-sessions/mep_PART_2.md). Test: bin/test-bimcraft.mjs --eg (a stand-in DOM).
 */
import { t, has } from './i18n.js';
import { getDisplayUnits, localizeQuantities, isMetric, fmtLen, parseLen } from './model-units.js';   // GH.3-A: results in the picked unit
import * as U from './mep-calc-units.js';   // MW.269: an inch project reads and types cfm, gpm, ft/min, psi and inches
const Q = (s) => localizeQuantities(s, getDisplayUnits());
import { roomsOf } from './mep-calc.js';
import { calcPipes, calcDucts, calcCarriers, calcLighting, applyProposals } from './mep-calc.js';
import { parseCablesCsv, scheduleCsv as cableCsv, FILL_DEFAULTS } from './mep/carrier.js';
import { heatCells, lightingReportCsv } from './mep/photometry.js';
import { parseCurveText } from './mep/flow.js';   // #1992: Hunter's published curve 1, the example, or the code's table typed
import { DEFAULT_LLF } from './mep/photometry.js';
import { mountCircuits } from './elec-circuits-ui.js';   // 0.12 FX.480 (/suggest #1991): the Circuits tab
import { gasForm, gasResult, clearZones } from './mep-gas-ui.js';   // MW.452: the Gas tab
import { attachFan, fanFolds, fanReportRows } from './mep-fan-ui.js';   // FX.1215: fan working point, balancing and duct heat folds under the duct result
import * as VM from './ventilation-model.js';   // MW.574: the Ventilation tab
import { loadedLinks, roomsFor } from './link-source.js';   // 0.12 FX.481 (/suggest #1990): rooms from the loaded linked models

const KINDS = ['pipes', 'ducts', 'vent', 'gas', 'cables', 'lighting', 'circuits'];
const f1 = (x) => (Number.isFinite(x) ? String(Math.round(x * 10) / 10) : '—');
const f2 = (x) => (Number.isFinite(x) ? String(Math.round(x * 100) / 100) : '—');
const imperial = () => !isMetric(getDisplayUnits());   // as mep-ui.js decides it
const unitKey = (key) => t(imperial() ? key + '.imp' : key);
const csv = (rows) => rows.map((r) => r.map((v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !Number.isFinite(Number(s))) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n') + '\n';

export function mountMepCalc(pane, app) {
  const d = pane.ownerDocument;
  const el = (tag, attrs = {}, ...kids) => {
    const n = d.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'class') n.className = v; else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn); else if (v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : String(v)); }
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return n;
  };
  const S = { kind: 'pipes', pipes: { system: 'cw', vmax: 2.4, availKpa: 400, minKpa: 100, curve: 'hunter-1940-valves', table: '', unit: 'gpm' }, ducts: { system: 'supply', method: 'friction', rate: 0.8, vmax: 7.5, equip: 0 },
    cables: { csv: 'tag,circuit,type,size,od,n,from,to\n', pct: FILL_DEFAULTS.tray, one: FILL_DEFAULTS.conduit.one, two: FILL_DEFAULTS.conduit.two, many: FILL_DEFAULTS.conduit.many },
    lighting: { avg: 0, min: 0, uni: 0, lpd: 0, spacing: 500, height: 800, llf: DEFAULT_LLF.value, site: '', from: 'auto', used: null }, last: null, said: '', vent: { settings: null, limits: {} } };
  let src = null, circuitsUi = null, ventSrc = null;
  const postVent = (list) => { try { ventSrc ||= (app.problems || globalThis.window?.ccProblems)?.source?.({ id: 'bimcraft.mep.ventilation', kind: 'check', label: t('mepc.tab.vent') }); ventSrc?.set(list); } catch { /* the shell's Problems are not loaded */ } };   // MW.574: its own source
  const post = (list) => { try { src ||= app.problems?.source?.({ id: 'bimcraft.mep.calc', kind: 'engine', label: t('mepc.title') }); src?.set(list); } catch { /* the shell's Problems are not loaded */ } };

  function draw() {
    pane.replaceChildren();
    const tabs = el('div', { role: 'tablist', style: 'display:flex;gap:0.25rem;margin-bottom:0.5rem' }, ...KINDS.map((k) => el('button', { type: 'button', role: 'tab', 'data-mepc-tab': k, 'aria-selected': S.kind === k, class: 'btn-line btn-sm-cc', on: { click: () => { S.kind = k; S.vent.settings = null; S.last = null; S.rerun = null; S.said = ''; draw(); } } }, t('mepc.tab.' + k))));
    if (S.kind === 'circuits') { circuitsUi ||= mountCircuits(app, () => { try { draw(); } catch (e) { /* the pane went */ } }); pane.append(el('div', { class: 'mepc', style: 'padding:0.5rem;font-size:0.8rem' }, tabs, circuitsUi.node())); return; }   // FX.480
    pane.append(el('div', { class: 'mepc', style: 'padding:0.5rem;font-size:0.8rem' }, el('p', {}, t('mepc.intro')), tabs, form(), el('p', { 'data-mepc-say': true, style: 'white-space:pre-wrap' }, S.said), result()));
  }
  // `kind`: a quantity of mep-calc-units.js, or 'len' (a length in the project's unit); S keeps SI whatever is typed
  const field = (label, key, group, type = 'number', kind = null) => {
    const len = kind === 'len' && imperial(), q = kind && kind !== 'len' ? kind : null;
    const value = len ? fmtLen(S[group][key], getDisplayUnits()) : q ? U.field(q, S[group][key], imperial()) : S[group][key];
    const i = el('input', { type: len ? 'text' : type, step: 'any', value, class: 'form-control form-control-sm', 'data-mepc-field': group + '.' + key });
    i.addEventListener('change', () => {
      if (len) { const mm = parseLen(i.value, getDisplayUnits()); if (Number.isFinite(mm)) S[group][key] = mm; }
      else if (q) { const si = U.read(q, i.value, imperial()); S[group][key] = Number.isFinite(si) ? si : 0; }
      else S[group][key] = type === 'number' ? Number(i.value) : i.value;
    });
    return el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, label), i);
  };
  const button = (label, fn, attr) => el('button', { type: 'button', class: 'btn-line btn-sm-cc', ...attr, on: { click: async () => { try { await fn(); } catch (e) { S.said = String(e.key ? t(e.key) : e.message); } draw(); } } }, label);

  function form() {
    // FX.481: the lighting check says where its rooms came from, and what to do when there is none anywhere
    const runLight = (fn) => () => { run(fn)(); const u = S.lighting.used; if (!S.last) { if (u && !u.rooms.length && S.said === t('mepc.err.noroom')) S.said = t(loadedLinks().length ? 'rooms.none.links' : 'rooms.none'); } else if (u?.from === 'links') S.said = t('rooms.used.links', { names: u.links.join(', ') }); };
    const run = (fn) => () => { S.rerun = run(fn); const r = fn(); if (!r.ok) { S.last = null; S.said = t('mepc.err.' + String(r.key || 'failed').replace('calc.', ''), { line: r.line ?? '' }); post([]); return; } r.inputs = { ...S[S.kind] }; S.last = r; S.said = ''; post(r.problems || []); };
    if (S.kind === 'vent') { try { return ventForm(); } catch (e) { return el('p', { 'data-vent-none': true }, String(e.key ? t(e.key) : e.message)); } }   // MW.574
    if (S.kind === 'gas') return gasForm({ el, S, draw, app, imperial, button, run });   // MW.452
    if (S.kind === 'pipes') return el('div', {}, field(t('mepc.system'), 'system', 'pipes', 'text'), field(unitKey('mepc.vmax.water'), 'vmax', 'pipes', 'number', 'waterspeed'), field(unitKey('mepc.availkpa'), 'availKpa', 'pipes', 'number', 'pressure'), field(unitKey('mepc.minkpa'), 'minKpa', 'pipes', 'number', 'pressure'),
      curvePick(), button(t('mepc.check'), run(() => {
        let curve = S.pipes.curve;
        if (curve === 'typed') { curve = parseCurveText(S.pipes.table, S.pipes.unit, t('mepc.curve.typed')); if (curve.error) return { ok: false, key: curve.error, line: curve.line }; }
        return calcPipes(app.w(), { system: S.pipes.system, curve, imperial: imperial(), opts: { vmax: S.pipes.vmax, availKpa: S.pipes.availKpa, minKpa: S.pipes.minKpa } });
      }), { 'data-mepc-check': 'pipes' }));
    if (S.kind === 'ducts') return el('div', {}, field(t('mepc.system'), 'system', 'ducts', 'text'), field(unitKey('mepc.rate'), 'rate', 'ducts', 'number', 'friction'), field(unitKey('mepc.vmax.air'), 'vmax', 'ducts', 'number', 'airspeed'), field(unitKey('mepc.equip'), 'equip', 'ducts', 'number', 'airpressure'),
      button(t('mepc.check'), run(() => { const d = calcDucts(app.w(), { system: S.ducts.system, imperial: imperial(), opts: { method: S.ducts.method, rate: S.ducts.rate, vmax: S.ducts.vmax, equipDp: S.ducts.equip } }); if (d.ok) attachFan(S, d, app, imperial(), U); return d; }), { 'data-mepc-check': 'ducts' }));
    if (S.kind === 'cables') {
      const ta = el('textarea', { rows: 6, class: 'form-control form-control-sm', 'data-mepc-field': 'cables.csv' }, S.cables.csv);
      ta.addEventListener('change', () => { S.cables.csv = ta.value; });
      return el('div', {}, el('label', {}, el('span', {}, t('mepc.cables.csv')), ta), el('p', { style: 'opacity:0.8' }, FILL_DEFAULTS.label), field(t('mepc.pct.one'), 'one', 'cables'), field(t('mepc.pct.two'), 'two', 'cables'), field(t('mepc.pct.many'), 'many', 'cables'), field(t('mepc.pct.tray'), 'pct', 'cables'),
        button(t('mepc.check'), run(() => { const p = parseCablesCsv(S.cables.csv); if (!p.cables.length) return { ok: false, key: 'calc.nocables' }; return calcCarriers(app.w(), { cables: p.cables, limits: { one: S.cables.one, two: S.cables.two, many: S.cables.many }, trayPct: S.cables.pct }); }), { 'data-mepc-check': 'cables' }));
    }
    return el('div', {}, field(t('mepc.light.avg'), 'avg', 'lighting'), field(t('mepc.light.min'), 'min', 'lighting'), field(t('mepc.light.uni'), 'uni', 'lighting'), field(t('mepc.light.lpd'), 'lpd', 'lighting'), field(unitKey('mepc.light.spacing'), 'spacing', 'lighting', 'number', 'len'), field(unitKey('mepc.light.height'), 'height', 'lighting', 'number', 'len'), field(t('mepc.light.llf'), 'llf', 'lighting'),
      (() => {   // FX.481: where the rooms come from: this model, or the rooms and spaces of the loaded linked models
        const links = loadedLinks();
        const sel = el('select', { class: 'form-select form-select-sm', 'data-mepc-field': 'lighting.from' }, ...[['auto', t('rooms.from.auto')], ['model', t('rooms.from.model')], ...(links.length ? [['links', t('rooms.from.links')]] : []), ...links.map((l) => [l.id, t('rooms.from.link', { name: l.name })])].map(([v, text]) => el('option', { value: v, selected: v === S.lighting.from }, text)));
        sel.addEventListener('change', () => { S.lighting.from = sel.value; });
        return el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, t('rooms.from')), sel);
      })(),
      (() => { const ta = el('textarea', { rows: 3, class: 'form-control form-control-sm', 'data-mepc-field': 'lighting.site', placeholder: imperial() ? '0, 0\n60\', 0\n60\', 30\'\n0, 30\'' : '0, 0\n20000, 0\n20000, 10000\n0, 10000' }, S.lighting.site); ta.addEventListener('change', () => { S.lighting.site = ta.value; }); return el('label', {}, el('span', {}, unitKey('mepc.light.site')), ta); })(),
      el('p', { style: 'opacity:0.8' }, DEFAULT_LLF.label), button(t('mepc.check'), runLight(() => calcLighting(app.w(), { rooms: siteRooms(), targets: { avgLux: S.lighting.avg, minLux: S.lighting.min, uniformity: S.lighting.uni, lpd: S.lighting.lpd }, spacing: S.lighting.spacing, height: S.lighting.height, llf: S.lighting.llf })), { 'data-mepc-check': 'lighting' }));
  }


  // ---- MW.574: the Ventilation tab. The rates table and the duct limits are typed here and kept in the model; the sums are ventilation-need.js's.
  const vnum = (key, group, k, kind) => {   // a number box on the settings
    const i = el('input', { type: 'number', step: 'any', min: '0', class: 'form-control form-control-sm', value: kind ? U.field(kind, ventSettings()[group][k] || 0, imperial()) : ventSettings()[group][k], 'data-vent-field': group + '.' + k, 'aria-label': key });
    i.addEventListener('change', () => { const v = kind ? U.read(kind, i.value, imperial()) : Number(i.value); ventSettings()[group][k] = Number.isFinite(v) && v > 0 ? v : 0; });
    return i;
  };
  function ventSettings() { if (!S.vent.settings) S.vent.settings = VM.readSettings(app.w()); return S.vent.settings; }
  function ventForm() {
    const st = ventSettings(), imp = imperial();
    const rows = Object.entries(st.rules).map(([use, r]) => {
      const mode = el('select', { class: 'form-select form-select-sm', 'data-vent-mode': use }, ...['ach', 'people'].map((m) => el('option', { value: m, selected: r.mode === m }, t('vent.mode.' + m))));
      mode.addEventListener('change', () => { r.mode = mode.value; draw(); });
      const num = (k, kind) => { const i = el('input', { type: 'number', step: 'any', min: '0', class: 'form-control form-control-sm', value: kind ? U.field(kind, r[k] || 0, imp) : r[k] || 0, 'data-vent-rate': use + '.' + k, 'aria-label': t('vent.rate.' + ({ perPersonLps: 'perperson', perM2Lps: 'perarea', areaPerPersonM2: 'areaperperson', ach: 'ach' })[k]) }); i.addEventListener('change', () => { const v = kind ? U.read(kind, i.value, imp) : Number(i.value); r[k] = Number.isFinite(v) && v > 0 ? v : 0; }); return i; };
      const cells = r.mode === 'ach' ? [num('ach')] : [num('perPersonLps', 'airflow'), num('perM2Lps', 'airflow'), num('areaPerPersonM2')];
      const del = use === 'all' ? null : button(t('vent.row.del'), () => { delete st.rules[use]; }, { 'data-vent-del': use });
      return el('tr', {}, el('td', {}, use === 'all' ? t('vent.use.all') : use), el('td', {}, mode), el('td', {}, ...cells.map((c) => el('div', {}, c))), el('td', {}, del));
    });
    const nameBox = el('input', { type: 'text', class: 'form-control form-control-sm', 'data-vent-newuse': true, placeholder: t('vent.use.new') });
    const lim = SYS_LIMITS.map((k) => el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, t('vent.limit.' + k) + ' (' + U.mark('airspeed', imp) + ')'), vnum(k, 'limits', k, 'airspeed')));
    return el('div', {}, el('p', {}, t('vent.intro')), el('table', { 'data-vent-rates': true, style: 'width:100%;border-collapse:collapse' }, el('thead', {}, el('tr', {}, ...t('vent.head.rates').split('|').map((h) => el('th', { style: 'text-align:left' }, h)))), el('tbody', {}, ...rows)),
      el('div', { style: 'display:flex;gap:0.25rem;margin:0.25rem 0' }, nameBox, button(t('vent.row.add'), () => { const n = nameBox.value.trim(); if (n && !st.rules[n]) st.rules[n] = { mode: 'people', ach: 0, perPersonLps: 0, perM2Lps: 0, areaPerPersonM2: 0 }; }, { 'data-vent-add': true })),
      el('p', {}, t('vent.limits')), ...lim, el('p', { style: 'opacity:0.8' }, t('vent.side')), button(t('vent.check'), ventRun, { 'data-mepc-check': 'vent' }));
  }
  const SYS_LIMITS = ['supply', 'return', 'exhaust', 'outside'];
  async function ventRun() {
    const st = ventSettings(), compute = () => { const v = VM.ventilation(app.w(), st, { imperial: imperial() }); return { ok: true, vent: v, problems: VM.problemsOf(v, t, imperial()) }; };
    await app.apply(t('vent.apply.label'), VM.settingsOp(st));   // the rates, limits and people are kept in the model: ONE undo step
    S.rerun = () => { S.last = compute(); postVent(S.last.problems); };
    S.last = compute(); S.said = ''; postVent(S.last.problems);
  }
  function ventResult(r) {
    const v = r.vent, imp = imperial(), st = S.vent.settings, f = (k, x) => (x == null ? '—' : U.show(k, x, imp));
    const people = (row) => { const i = el('input', { type: 'number', step: 'any', min: '0', class: 'form-control form-control-sm', style: 'width:4.5rem', value: Math.round(row.people * 10) / 10, 'data-vent-people': row.key, 'aria-label': t('vent.col.people') + ' ' + row.name }); i.addEventListener('change', () => { const n = Number(i.value); const key = row.key.slice(0, row.key.lastIndexOf('#')); if (n > 0) st.people[key] = n; else delete st.people[key]; ventRun().then(draw); }); return i; };
    const head = (h) => el('thead', {}, el('tr', {}, ...h.split('|').map((x) => el('th', { style: 'text-align:left' }, x))));
    const rooms = el('table', { 'data-vent-table': 'rooms', style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' }, head(t('vent.head.rooms')), el('tbody', {}, ...v.rows.map((x) => el('tr', { 'data-vent-room': x.name, 'data-vent-meets': x.meets ? 'yes' : 'no' }, el('td', {}, x.name), el('td', {}, x.levelName), el('td', {}, x.use === 'all' ? t('vent.use.all') : x.use), el('td', {}, f1(x.areaM2)), el('td', {}, f1(x.volumeM3)), el('td', {}, people(x)), el('td', {}, f('airflow', x.needLps)), el('td', {}, f('airflow', x.supplyLps)), el('td', {}, f('airflow', x.exhaustLps)), el('td', {}, x.achReached == null ? '—' : f1(x.achReached)), el('td', {}, x.meets ? t('vent.meets') : t('vent.short', { n: f('airflow', x.shortLps) }))))),
      el('tfoot', {}, el('tr', {}, el('td', {}, t('vent.total')), ...[1, 2, 3, 4, 5].map(() => el('td')), el('td', {}, f('airflow', v.totals.need)), el('td', {}, f('airflow', v.totals.supply)), el('td', {}, f('airflow', v.totals.exhaust)), el('td'), el('td', {}, t('vent.short.count', { n: v.totals.short })))),
      ...Object.entries(v.totals.levels).map(([lv, o]) => el('tfoot', { 'data-vent-level': lv }, el('tr', {}, el('td', {}, t('vent.level.total')), el('td', {}, v.rows.find((x) => String(x.level ?? '') === lv)?.levelName || ''), ...[1, 2, 3, 4].map(() => el('td')), el('td', {}, f('airflow', o.need)), el('td', {}, f('airflow', o.supply)), el('td', {}, f('airflow', o.exhaust)), el('td'), el('td')))));
    const ducts = el('table', { 'data-vent-table': 'ducts', style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' }, head(t('vent.head.ducts')), el('tbody', {}, ...v.ducts.map((d) => el('tr', { 'data-vent-duct': d.status }, el('td', {}, d.size), el('td', {}, t('vent.sys.' + d.system)), el('td', {}, f('airflow', d.flowLps)), el('td', {}, f('airspeed', d.V)), el('td', {}, d.limit ? f('airspeed', d.limit) : '—'), el('td', {}, t('vent.duct.' + d.status))))));
    const out = v.outsideTerminals.length ? el('p', { 'data-vent-outside': true }, t('vent.outside', { n: v.outsideTerminals.length })) : null;
    const save = app.save ? button(t('mepc.save.report'), async () => { await app.save('ventilation-schedule.csv', VM.scheduleCsv(v, imp, t)); }, { 'data-vent-csv': true }) : null;
    return el('div', {}, rooms, out, ducts, el('ul', { 'data-mepc-problems': true, style: 'padding-left:1rem' }, ...(r.problems || []).map((p) => el('li', {}, '⚠ ' + p.text))), save);
  }

  /** #1992: which demand curve (fixture units → flow): Hunter's own curve 1 (NBS BMS65, public domain), the example, or the table of the
   *  code in force typed or pasted (one "units, flow" pair a line). Code books' tables are not built in: their licences do not let us. */
  function curvePick() {
    const sel = el('select', { class: 'form-select form-select-sm', 'data-mepc-field': 'pipes.curve' }, ...['hunter-1940-valves', 'example', 'typed'].map((k) => el('option', { value: k, selected: S.pipes.curve === k }, t('mepc.curve.' + k))));
    sel.addEventListener('change', () => { S.pipes.curve = sel.value; draw(); });
    const kids = [el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, t('mepc.curve')), sel)];
    if (S.pipes.curve === 'typed') {
      const ta = el('textarea', { rows: 6, class: 'form-control form-control-sm', 'data-mepc-field': 'pipes.table', placeholder: '1, 3\n10, 14\n100, 44' }, S.pipes.table);
      ta.addEventListener('change', () => { S.pipes.table = ta.value; });
      const u = el('select', { class: 'form-select form-select-sm', 'data-mepc-field': 'pipes.unit' }, el('option', { value: 'gpm', selected: S.pipes.unit === 'gpm' }, t('mepc.curve.gpm')), el('option', { value: 'lps', selected: S.pipes.unit === 'lps' }, t('mepc.curve.lps')));
      u.addEventListener('change', () => { S.pipes.unit = u.value; });
      kids.push(el('label', {}, el('span', {}, t('mepc.curve.table')), ta), el('label', {}, el('span', {}, t('mepc.curve.unit')), u));
    }
    kids.push(el('p', { style: 'opacity:0.8', 'data-mepc-curve-note': true }, t('mepc.curve.note.' + S.pipes.curve)));
    return el('div', {}, ...kids);
  }

  /** The model's rooms plus the site area typed as corners (x, y in mm per line), if any: an outdoor area is lit by every luminaire. */
  const siteRooms = () => {
    // MW.269: an inch project's corners are lengths (20' 6", or bare inches), one "x, y" pair a line
    const pair = (l) => (imperial() ? (l.includes(',') ? l.split(',') : l.split(/\s+/)).map((x) => parseLen(x.trim(), getDisplayUnits())) : l.split(/[\s,]+/).map(Number));
    const poly = String(S.lighting.site || '').split(/\n|;/).map((l) => pair(l.trim())).filter((p) => p.length >= 2 && p.every(Number.isFinite)).map((p) => [p[0], p[1]]);
    // a host that hands its own rooms (tests); else this model's rooms or, as chosen, the rooms of the loaded linked models (FX.481, link-source.js)
    const from = app.rooms ? { rooms: app.rooms() || [], from: 'model', links: [] } : (app.w ? roomsFor(app.w(), S.lighting.from) : { rooms: [], from: 'model', links: [] });
    S.lighting.used = poly.length < 3 ? from : null;
    if (poly.length < 3) return from.rooms;
    return [...from.rooms, { storey: null, name: t('mepc.light.site.name'), poly, z: 0 }];
  };

  function result() {
    const r = S.last;
    if (!r) return el('div', {});
    if (S.kind === 'vent') return ventResult(r);   // MW.574
    if (S.kind === 'gas') return gasResult({ el, S, draw, app, imperial, button, run: null }, r);   // MW.452
    const rows = [], imp = imperial();
    if (S.kind === 'pipes') for (const s of r.res.segs) rows.push([s.size, U.show('waterflow', s.flow * 1000, imp), U.show('waterspeed', s.V, imp), U.show('pressure', s.dp / 1000, imp), s.status]);
    else if (S.kind === 'ducts') for (const s of r.res.segs) rows.push([s.size, U.show('airflow', s.flow * 1000, imp), U.show('airspeed', s.V, imp), U.show('friction', s.rate, imp), s.status]);
    else if (S.kind === 'cables') for (const f of r.fills) rows.push([f.label, f.cables.join(' '), f1(f.fill.pct) + ' %', f.fill.limitPct + ' %', f.fill.ok ? 'ok' : 'over']);
    else for (const a of r.areas) rows.push([a.name, f1(a.res.stats.min), f1(a.res.stats.avg), f1(a.res.stats.max), f2(a.res.stats.minAvg)]);
    const head = t('mepc.head.' + S.kind + (imp && (S.kind === 'pipes' || S.kind === 'ducts') ? '.imp' : '')).split('|');
    const table = el('table', { 'data-mepc-table': S.kind, style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' }, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { style: 'text-align:left' }, h)))), el('tbody', {}, ...rows.map((row) => el('tr', {}, ...row.map((c) => el('td', {}, c))))));
    const extra = S.kind === 'ducts' ? el('p', { 'data-mepc-fan': true }, imp ? t('mepc.fan.imp', { v: U.show('airpressure', r.res.fanPa, true) }) : t('mepc.fan', { pa: f1(r.res.fanPa) })) : null;
    const probs = el('ul', { 'data-mepc-problems': true, style: 'padding-left:1rem' }, ...(r.problems || []).map((p) => el('li', {}, (p.severity === 'error' ? '⛔ ' : p.severity === 'warning' ? '⚠ ' : 'ℹ ') + Q(p.text))));
    const acts = [];
    if (r.proposals?.length) acts.push(button(t('mepc.apply', { n: r.proposals.length }), async () => { await app.apply(t('mepc.apply.label'), applyProposals(r.proposals)); S.last = null; S.said = t('mepc.applied', { n: r.proposals.length }); }, { 'data-mepc-apply': true }));
    // MW.269: the cable lengths of the saved schedule are in feet in an inch project (the diameters stay in mm, as the list gives them)
    const cableText = () => (imp && r.rows ? cableCsv(r.rows.map((x) => ({ ...x, lengthM: Math.round(x.lengthM / 0.3048 * 10) / 10 }))).replace(',lengthM,', ',lengthFt,') : r.csv);
    if (S.kind === 'cables' && r.csv && app.save) acts.push(button(t('mepc.save.csv'), async () => { await app.save('cable-schedule.csv', cableText()); }, { 'data-mepc-csv': true }));
    if ((S.kind === 'pipes' || S.kind === 'ducts') && app.save) acts.push(button(t('mepc.save.report'), async () => { await app.save(S.kind === 'pipes' ? 'pipe-report.csv' : 'duct-report.csv', report(r, head, rows, imp)); }, { 'data-mepc-report': true }));
    // the lighting result as colour (0.8 EG.4): one map per area, blue at no light to red at the area's brightest point, each cell titled with its lux
    const maps = S.kind === 'lighting' ? r.areas.map((a) => {
      const h = heatCells(a.res);
      if (!h) return null;
      if (h.cells.length > 4000) return el('p', { 'data-mepc-map': a.name, style: 'opacity:0.8' }, t('mepc.light.map.fine', { name: a.name, n: h.cells.length }));
      return el('figure', { 'data-mepc-map': a.name, style: 'margin:0.5rem 0' }, // i18n-ignore: CSS
        el('div', { style: 'position:relative;width:100%;background:#222;aspect-ratio:' + h.aspect.toFixed(3) },
          ...h.cells.map((c) => el('div', { title: f1(c.lux) + ' lx', style: 'position:absolute;left:' + c.left.toFixed(2) + '%;top:' + c.top.toFixed(2) + '%;width:' + c.w.toFixed(2) + '%;height:' + c.h.toFixed(2) + '%;background:' + c.color }))),
        el('figcaption', { style: 'font-size:0.75rem' }, t('mepc.light.map', { name: a.name, max: f1(h.max) })));
    }) : [];
    if (S.kind === 'lighting' && app.save) acts.push(button(t('mepc.save.lightcsv'), async () => { await app.save('lighting-report.csv', lightingReportCsv(r.areas)); }, { 'data-mepc-csv': true }));
    // #1992: the calculation's notes in words (which source it started from, terminals with no airflow, the curve used, …)
    const notes = (r.notes || []).length ? el('ul', { 'data-mepc-notes': true, style: 'padding-left:1rem;opacity:0.85' }, ...r.notes.map((n) => { const k = 'mepc.note.' + String(n.key).replace(/^calc\./, ''); return el('li', {}, t(has(k) ? k : n.key, n.vars || {})); })) : null;
    const curveUsed = S.kind === 'pipes' && r.res?.curve ? el('p', { 'data-mepc-curve-used': true, style: 'opacity:0.8' }, t('mepc.curve.used', { label: r.res.curve.key ? t('mepc.curve.' + r.res.curve.key) : r.res.curve.label })) : null;
    return el('div', {}, table, extra, S.kind === 'ducts' && r.fanx ? fanFolds({ el, S, draw, app, imperial, button, t, U }, r) : null, curveUsed, ...maps, notes, probs, ...acts);
  }
  /** MW.269: the pipe or duct check as CSV, in the project's units: what was typed, then the table. */
  function report(r, head, rows, imp) {
    const q = (label, kind, si) => [t(label), U.field(kind, si, imp), U.mark(kind, imp)];
    const v = r.inputs || S[S.kind];
    const set = [[t('mepc.report.setting'), t('mepc.report.value'), t('mepc.report.unit')], [t('mepc.report.system'), v.system, '']];
    if (S.kind === 'pipes') set.push(q('mepc.report.vmax', 'waterspeed', v.vmax), q('mepc.report.avail', 'pressure', v.availKpa), q('mepc.report.minp', 'pressure', v.minKpa), [t('mepc.report.curve'), r.res.curve?.key ? t('mepc.curve.' + r.res.curve.key) : r.res.curve?.label || '', '']);
    else set.push(q('mepc.report.rate', 'friction', v.rate), q('mepc.report.vmax', 'airspeed', v.vmax), q('mepc.report.equip', 'airpressure', v.equip), [t('mepc.report.fan'), U.show('airpressure', r.res.fanPa, imp), U.mark('airpressure', imp)]);
    return csv([...set, [], head, ...rows, ...(S.kind === 'ducts' && r.fanx ? fanReportRows(r, imp, t, U) : [])]);   // FX.1215: the three folds' results in the same file
  }
  draw();
  if (typeof window !== 'undefined') window.addEventListener('bimcraft-units', () => { try { if (S.last && S.rerun) S.rerun(); draw(); } catch (e) { /* GH.3-A: the tab has nothing to show yet */ } });   // results follow the display unit
  return { show: (k) => { if (KINDS.includes(k)) { S.kind = k; S.last = null; S.rerun = null; S.said = ''; draw(); } }, state: S, redraw: draw };
}
