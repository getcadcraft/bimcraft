/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elec-circuits-ui.js — the Circuits tab of the Calculations pane (0.12 FX.480, /suggest #1991; the load per room is FX.481, #1990): a panel's
 * circuits as a schedule, one circuit's breaker, cable and devices to edit, the checks (load against the breaker, voltage drop, the person's own
 * capacity table), the sizes that pass, the settings kept in the model, and the electrical load of each room (rooms of this model or its links).
 * Every change is one undo step through app.apply; the rules and the maths are elec-circuits.js and elec-wire.js.
 *
 *   mountCircuits(app) → { node() → the tab's content (drawn fresh), state }
 *     app = { w() → ModelWriter, apply(label, op) → Promise, problems (the shell's Problems), save(name, text) } as mep-calc-ui.js
 * Hooks for tests: [data-elc-panel], [data-elc-add], [data-elc-labels], [data-elc-check], [data-elc-apply], [data-elc-csv], [data-elc-table],
 * [data-elc-row=<circuit guid>], [data-elc-f=<field>], [data-elc-dev=<device guid>], [data-elc-delete], [data-elc-problems], [data-elc-set=<key>],
 * [data-elc-set-save], [data-elc-roomsfrom], [data-elc-loads], [data-elc-loadtable], [data-elc-say].
 */
import { t } from './i18n.js';
import { readDevices, isBoard } from './res-elec.js';
import { readCircuits, readElecSettings, setElecSettings, addCircuit, changeCircuit, removeCircuits, assignDevices, circuitsFromLabels, checkCircuits, applySizes, panelSchedule, scheduleCsv } from './elec-circuits.js';
import { BREAKERS_IEC, BREAKERS_US, sizeList } from './elec-wire.js';
import { loadedLinks, roomsFor } from './link-source.js';
import { loadsByRoom } from './elec-loads.js';

const f1 = (x) => (Number.isFinite(x) ? String(Math.round(x * 10) / 10) : '');
const units = () => { try { return localStorage.getItem('bimcraft.model.units') || 'mm'; } catch (e) { return 'mm'; } };

export function mountCircuits(app, redraw) {
  const d = document;
  const el = (tag, attrs = {}, ...kids) => {
    const n = d.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'class') n.className = v; else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn); else if (v !== undefined && v !== false && v !== null) n.setAttribute(k, v === true ? '' : String(v)); }
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return n;
  };
  const S = { panel: '', pick: '', said: '', check: null, loads: null, roomsFrom: 'auto', set: null };
  let src = null;
  const post = (list) => { try { src ||= app.problems?.source?.({ id: 'bimcraft.elec.circuits', kind: 'engine', label: t('elc.title') }); src?.set(list); } catch { /* the shell's Problems are not loaded */ } };
  const say = (text) => { S.said = text; };
  const run = async (label, op, done) => { try { await app.apply(label, op); S.check = null; say(done || ''); } catch (e) { say(e?.key ? t(e.key) : String(e?.message || e)); } redraw(); };
  const button = (label, fn, attr = {}) => el('button', { type: 'button', class: 'btn-line btn-sm-cc', ...attr, on: { click: async () => { try { await fn(); } catch (e) { say(e?.key ? t(e.key) : String(e?.message || e)); } redraw(); } } }, label);
  const lab = (text, input) => el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, text), input);

  function editor(c, devs, row) {
    const inp = (key, value, attrs = {}) => {
      const i = el('input', { type: 'text', class: 'form-control form-control-sm', value: value ?? '', 'data-elc-f': key, ...attrs });
      i.addEventListener('change', () => { const v = i.value.trim(); const num = ['breakerA', 'volts', 'lengthM'].includes(key); run(t('elc.verb.change'), changeCircuit(c.guid, { [key]: num ? Number(v || 0) : v }, { units: units() })); });
      return i;
    };
    const sel = (key, value, options) => {
      const s = el('select', { class: 'form-select form-select-sm', 'data-elc-f': key }, ...options.map(([v, text]) => el('option', { value: v, selected: String(v) === String(value) }, text)));
      s.addEventListener('change', () => run(t('elc.verb.change'), changeCircuit(c.guid, { [key]: key === 'poles' ? Number(s.value) : s.value }, { units: units() })));
      return s;
    };
    const dl = (id, values) => el('datalist', { id }, ...values.map((v) => el('option', { value: v })));
    const metric = units() !== 'ftin';
    const fed = new Set(c.devices), others = new Map();
    for (const x of S.all || []) for (const g of x.devices) if (x.guid !== c.guid) others.set(g, x.number);
    const devRows = devs.filter((x) => !isBoard(x.kind)).map((x) => {
      const cb = el('input', { type: 'checkbox', checked: fed.has(x.guid), 'data-elc-dev': x.guid });
      cb.addEventListener('change', () => run(t('elc.verb.assign'), assignDevices(cb.checked ? c.guid : null, [x.guid], { units: units() })));
      return el('label', { style: 'display:flex;gap:0.35rem;align-items:baseline' }, cb, el('span', {}, x.tag + ' ' + t('res.el.kind.' + x.kind) + ' · ' + Math.round(x.load || 0) + ' W' + (others.has(x.guid) ? ' · ' + t('elc.dev.on', { n: others.get(x.guid) }) : '')));   // i18n-ignore: tag, watts
    });
    return el('fieldset', { 'data-elc-edit': c.guid, style: 'border:1px solid var(--ws-line, #8884);padding:0.5rem;margin:0.5rem 0' },
      el('legend', { style: 'font-size:0.85rem;float:none;width:auto;padding:0 0.25rem' }, t('elc.edit.title', { name: c.name })),
      lab(t('elc.sch.name'), inp('name', c.name, { maxlength: 80 })), lab(t('elc.sch.number'), inp('number', c.number, { maxlength: 20 })),
      lab(t('elc.f.breaker'), inp('breakerA', c.breakerA || '', { inputmode: 'decimal', list: 'elc-breakers' })), dl('elc-breakers', metric ? BREAKERS_IEC : BREAKERS_US),
      lab(t('elc.sch.poles'), sel('poles', c.poles, [[1, '1'], [2, '2'], [3, t('elc.f.poles3')]])),
      lab(t('elc.f.phase'), inp('phase', c.phase, { maxlength: 3, placeholder: 'A' })),
      lab(t('elc.f.volts'), inp('volts', c.volts || '', { inputmode: 'decimal', placeholder: row ? String(Math.round(row.volts)) : '' })),
      lab(t('elc.f.material'), sel('material', c.material, [['cu', t('elc.f.cu')], ['al', t('elc.f.al')]])),
      lab(t('elc.f.size'), inp('size', c.size, { maxlength: 20, list: 'elc-sizes', placeholder: metric ? '2.5' : '12 AWG' })), dl('elc-sizes', sizeList(S.set?.sizes === 'awg' || (!metric && S.set?.sizes !== 'metric') ? 'awg' : 'metric').map((x) => x.label)),
      lab(t('elc.f.length'), inp('lengthM', c.lengthM || '', { inputmode: 'decimal', placeholder: row && !row.lengthTyped && row.lengthM ? t('elc.f.length.auto', { m: f1(row.lengthM) }) : '' })),
      el('p', { style: 'margin:0.5rem 0 0.25rem;font-weight:600' }, t('elc.edit.devices')), el('div', { 'data-elc-devs': true, style: 'display:grid;gap:0.15rem;max-height:14rem;overflow:auto' }, devRows.length ? devRows : el('span', {}, t('elc.edit.nodevices'))),
      el('p', { style: 'margin-top:0.5rem' }, button(t('elc.delete'), () => { S.pick = ''; return run(t('elc.verb.delete'), removeCircuits([c.guid])); }, { 'data-elc-delete': c.guid })));
  }

  function settings() {
    const cur = S.set, draft = S.draft ||= { ...cur };
    const num = (key, label) => { const i = el('input', { type: 'number', step: 'any', class: 'form-control form-control-sm', value: draft[key], 'data-elc-set': key }); i.addEventListener('change', () => { draft[key] = Number(i.value); }); return lab(label, i); };
    const sizes = el('select', { class: 'form-select form-select-sm', 'data-elc-set': 'sizes' }, el('option', { value: 'metric', selected: draft.sizes !== 'awg' }, t('elc.set.sizes.metric')), el('option', { value: 'awg', selected: draft.sizes === 'awg' }, t('elc.set.sizes.awg')));
    sizes.addEventListener('change', () => { draft.sizes = sizes.value; });
    const nm = el('input', { type: 'text', maxlength: 120, class: 'form-control form-control-sm', value: draft.ampacityName, 'data-elc-set': 'ampacityName', placeholder: t('elc.set.tablename.eg') });
    nm.addEventListener('change', () => { draft.ampacityName = nm.value; });
    const ta = el('textarea', { rows: 6, class: 'form-control form-control-sm', 'data-elc-set': 'ampacityText', placeholder: '1.5, …\n2.5, …\n4, …' }, draft.ampacityText.trim() ? draft.ampacityText : '');
    ta.addEventListener('change', () => { draft.ampacityText = ta.value; });
    return el('details', { 'data-elc-settings': true, style: 'margin:0.5rem 0' }, el('summary', {}, t('elc.set.title')),   // i18n-ignore: CSS
      el('p', { style: 'opacity:0.85' }, t('elc.set.method')),
      num('maxDropPct', t('elc.set.maxdrop')), num('tempC', t('elc.set.temp')), num('loadFactor', t('elc.set.loadfactor')), num('pf', t('elc.set.pf')), num('factor', t('elc.set.factor')), num('xMohmPerM', t('elc.set.reactance')),
      lab(t('elc.set.sizes'), sizes),
      el('p', { style: 'margin:0.5rem 0 0.25rem;font-weight:600' }, t('elc.set.table')), el('p', { style: 'opacity:0.85' }, t('elc.set.table.note')), lab(t('elc.set.tablename'), nm), lab(t('elc.set.tabletext'), ta),
      button(t('elc.set.save'), () => { const dft = S.draft; S.draft = null; return run(t('elc.verb.settings'), setElecSettings({ maxDropPct: dft.maxDropPct, tempC: dft.tempC, loadFactor: dft.loadFactor, pf: dft.pf, factor: dft.factor, xMohmPerM: dft.xMohmPerM, sizes: dft.sizes, ampacityName: dft.ampacityName, ampacityText: dft.ampacityText }), t('elc.set.saved')); }, { 'data-elc-set-save': true }));
  }

  function loads(w) {
    const links = loadedLinks();
    const sel = el('select', { class: 'form-select form-select-sm', 'data-elc-roomsfrom': true },
      ...[['auto', t('rooms.from.auto')], ['model', t('rooms.from.model')], ...(links.length ? [['links', t('rooms.from.links')]] : []), ...links.map((l) => [l.id, t('rooms.from.link', { name: l.name })])].map(([v, text]) => el('option', { value: v, selected: v === S.roomsFrom }, text)));
    sel.addEventListener('change', () => { S.roomsFrom = sel.value; S.loads = null; redraw(); });
    const go = button(t('elc.loads.run'), () => {
      const from = roomsFor(w, S.roomsFrom);
      if (!from.rooms.length) { S.loads = null; say(t(links.length ? 'rooms.none.links' : 'rooms.none')); return; }
      S.loads = { ...loadsByRoom(w, from.rooms), from }; say('');
    }, { 'data-elc-loads': true });
    const r = S.loads;
    const table = r ? el('table', { 'data-elc-loadtable': true, style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' },
      el('thead', {}, el('tr', {}, ...['room', 'area', 'devices', 'load', 'density'].map((k) => el('th', { style: 'text-align:left' }, t('elc.loads.h.' + k))))),
      el('tbody', {}, ...r.rooms.map((x) => el('tr', {}, el('td', {}, x.name + (x.link ? ' · ' + x.link : '')), el('td', {}, f1(x.areaM2)), el('td', {}, String(x.devices)), el('td', {}, String(Math.round(x.watts))), el('td', {}, f1(x.wPerM2)))),   // i18n-ignore: a room's name and its link's file name
        el('tr', {}, el('td', {}, t('elc.loads.outside')), el('td', {}, ''), el('td', {}, String(r.outside.devices)), el('td', {}, String(Math.round(r.outside.watts))), el('td', {}, '')))) : null;
    return el('details', { 'data-elc-loadsec': true, open: !!r, style: 'margin:0.5rem 0' }, el('summary', {}, t('elc.loads.title')), el('p', { style: 'opacity:0.85' }, t('elc.loads.intro')), lab(t('rooms.from'), sel), go,   // i18n-ignore: CSS
      r ? el('p', { 'data-elc-loadfrom': true }, r.from.from === 'links' ? t('rooms.used.links', { names: r.from.links.join(', ') }) : t('rooms.used.model')) : null, table);
  }

  function node() {
    let w = null;
    try { w = app.w(); } catch (e) { return el('div', { 'data-elc': true }, el('p', { 'data-elc-say': true }, String(e.message || e))); }
    const devs = readDevices(w), boards = devs.filter((x) => isBoard(x.kind));
    S.all = readCircuits(w, devs); S.set = readElecSettings(w);
    if (!boards.some((b) => b.guid === S.panel)) S.panel = boards[0]?.guid || '';
    const head = el('p', {}, t('elc.intro'));
    if (!boards.length) return el('div', { 'data-elc': true }, head, el('p', { 'data-elc-say': true }, t('elc.nopanel')), loads(w));
    const U = units();
    const chk = S.check || checkCircuits(w, { units: U });
    const sch = panelSchedule(w, S.panel, { units: U, check: chk });
    const mine = S.all.filter((c) => c.panel === S.panel);
    if (!mine.some((c) => c.guid === S.pick)) S.pick = '';
    const ps = el('select', { class: 'form-select form-select-sm', 'data-elc-panel': true }, ...boards.map((b) => el('option', { value: b.guid, selected: b.guid === S.panel }, b.tag + ' · ' + t('res.el.kind.' + b.kind))));   // i18n-ignore: tag
    ps.addEventListener('change', () => { S.panel = ps.value; S.pick = ''; redraw(); });
    const cols = [0, 1, 2, 7, 8, 9, 10, 11, 12];   // number, name, breaker, load, amps, wire, length, drop, status: the pane is narrow; the CSV has every column
    const table = el('table', { 'data-elc-table': true, style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' },
      el('thead', {}, el('tr', {}, ...cols.map((i) => el('th', { style: 'text-align:left' }, sch.head[i])))),
      el('tbody', {}, ...sch.rows.map((row, ri) => el('tr', { 'data-elc-row': sch.keys[ri], 'aria-selected': sch.keys[ri] === S.pick, tabindex: 0, style: 'cursor:pointer' + (sch.keys[ri] === S.pick ? ';outline:1px solid currentColor' : ''),
        on: { click: () => { S.pick = S.pick === sch.keys[ri] ? '' : sch.keys[ri]; redraw(); }, keydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); S.pick = sch.keys[ri]; redraw(); } } } }, ...cols.map((i) => el('td', {}, row[i])))),
        el('tr', { 'data-elc-total': true, style: 'font-weight:600' }, ...cols.map((i) => el('td', {}, i === 1 ? t('elc.total.circuits', { n: sch.rows.length }) : sch.total[i])))));
    const picked = mine.find((c) => c.guid === S.pick);
    const probs = el('ul', { 'data-elc-problems': true, style: 'padding-left:1rem' }, ...chk.problems.map((p) => el('li', {}, (p.severity === 'error' ? '⛔ ' : p.severity === 'warning' ? '⚠ ' : 'ℹ ') + p.text)));
    const notes = el('ul', { 'data-elc-notes': true, style: 'padding-left:1rem;opacity:0.85' }, ...chk.notes.map((n) => el('li', {}, t(n.key))), chk.settings.ampacityRows ? el('li', {}, t('elc.note.table', { name: chk.settings.ampacityName || t('elc.note.table.unnamed'), n: chk.settings.ampacityRows })) : null);
    const acts = [
      button(t('elc.add'), () => run(t('elc.verb.add'), addCircuit({ panel: S.panel }, { units: U })), { 'data-elc-add': true }),
      button(t('elc.labels'), () => run(t('elc.verb.labels'), circuitsFromLabels(S.panel, { units: U })), { 'data-elc-labels': true }),
      button(t('elc.check'), () => { S.check = checkCircuits(app.w(), { units: U }); post(S.check.problems); say(t('elc.checked', { n: S.check.circuits.length, bad: S.check.circuits.filter((c) => c.status === 'fail').length })); }, { 'data-elc-check': true }),
      chk.proposals.length ? button(t('elc.apply', { n: chk.proposals.length }), () => run(t('elc.verb.sizes'), applySizes(chk.proposals, { units: U }), t('elc.applied', { n: chk.proposals.length })), { 'data-elc-apply': true }) : null,
      app.save && sch.rows.length ? button(t('elc.csv'), async () => { await app.save('panel-schedule-' + (boards.find((b) => b.guid === S.panel)?.tag || 'panel') + '.csv', scheduleCsv(sch)); }, { 'data-elc-csv': true }) : null,
    ];
    return el('div', { 'data-elc': true }, head, lab(t('elc.panel'), ps), el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.25rem;margin:0.5rem 0' }, ...acts),
      el('p', { 'data-elc-say': true, style: 'white-space:pre-wrap' }, S.said), el('div', { style: 'overflow-x:auto' }, table),
      el('p', { 'data-elc-phases': true }, t('elc.phases', { a: sch.phases.A, b: sch.phases.B, c: sch.phases.C })),
      picked ? editor(picked, devs, chk.circuits.find((c) => c.guid === picked.guid)) : el('p', { style: 'opacity:0.85' }, t(sch.rows.length ? 'elc.pick' : 'elc.none')),
      probs, notes, settings(), loads(w));
  }
  return { node, state: S };
}
