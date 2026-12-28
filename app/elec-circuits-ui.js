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
 * MW.498 (the cable makeup): [data-elc-makeup] (the circuit's makeup pick; '' = own values), [data-elc-f=sets|kind|phaseCount|neutralSize|neutralMaterial|earthSize|earthMaterial],
 * [data-elc-mk-list] (the Makeups… block), [data-elc-mk=<index>] with [data-elc-mkf=<field>], [data-elc-mk-add], [data-elc-mk-del=<index>], [data-elc-mk-save],
 * [data-elc-sel=<circuit guid>] (tick in the schedule), [data-elc-mk-pick], [data-elc-mk-set] (Set makeup on the ticked circuits).
 */
import { t } from './i18n.js';
import { checkPanelSpaces, spaceProblems } from './elec-panel-space.js';
import { SETTINGS_DEFAULTS, SPACE_FIGURES } from './elec-circuits.js';
import { fmtLen, parseLen, getDisplayUnits, boxReader } from './model-units.js';
import { readDevices, isBoard } from './res-elec.js';
import { readCircuits, readElecSettings, setElecSettings, addCircuit, changeCircuit, removeCircuits, assignDevices, circuitsFromLabels, readMakeups, setMakeups, setMakeup, checkCircuits, applySizes, panelSchedule, scheduleCsv } from './elec-circuits.js';
import { BREAKERS_IEC, BREAKERS_US, sizeList } from './elec-wire.js';
import { loadedLinks, roomsFor } from './link-source.js';
import { loadsByRoom } from './elec-loads.js';
import { readOutage, outage, emergencyGaps, roomName, outageCsv } from './elec-outage.js';   // MW.1299: what goes dark
import { isMetric } from './display-units.js';   // MW.269: cable lengths in feet in an inch project (stored in meters)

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
  const S = { off: new Set(), whole: false, outOpen: false, shown: '', sel: new Set(), mk: null, mkPick: '', panel: '', pick: '', said: '', check: null, loads: null, roomsFrom: 'auto', set: null };
  let src = null, spaceSeen = null;
  /** The check of the space around the panels, worked out once per state of the model (it reads every element's shape). */
  const spaceCheck = (devs) => {
    const key = app.stamp?.() || [];
    if (!spaceSeen || !key.length || key.some((k, i) => k !== spaceSeen.key[i])) spaceSeen = { key, result: checkPanelSpaces(app.w(), devs ? { devices: devs } : {}) };
    return spaceSeen.result;
  };
  // MW.1299: emergency loads on circuits with no standby supply, as notes in Problems, each pointing at its device
  let noteSrc = null;
  const postGaps = (gaps) => {
    try {
      noteSrc ||= (app.problems || globalThis.window?.ccProblems)?.source?.({ id: 'bimcraft.elec.emergency', kind: 'check', label: t('elc.out.gaps.title') });
      noteSrc?.set(gaps.map((g) => ({ code: 'elec.emergency.standby', severity: 'note', text: t('elc.out.p', { tag: g.tag, panel: g.panel, n: g.number }), about: [{ kind: 'element', id: g.guid, label: g.tag }] })));
    } catch { /* the shell's Problems are not loaded */ }
  };
  const modelChanged = () => {
    if (!noteSrc) return;
    let gaps = [];
    try { const w = app.w(), o = readOutage(w); gaps = emergencyGaps(o.circuits, o.devices).gaps; } catch (e) { /* not an IFC model any more */ }
    postGaps(gaps);
  };
  const post = (list) => { try { src ||= app.problems?.source?.({ id: 'bimcraft.elec.circuits', kind: 'engine', label: t('elc.title') }); src?.set(list); } catch { /* the shell's Problems are not loaded */ } };
  const say = (text) => { S.said = text; };
  const msg = (e) => (e?.key ? t(e.key, e.params) : String(e?.message || e));
  const run = async (label, op, done) => { try { await app.apply(label, op); S.check = null; say(done || ''); } catch (e) { say(msg(e)); } redraw(); };
  const button = (label, fn, attr = {}) => el('button', { type: 'button', class: 'btn-line btn-sm-cc', ...attr, on: { click: async () => { try { await fn(); } catch (e) { say(msg(e)); } redraw(); } } }, label);
  const lab = (text, input) => el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, text), input);

  function editor(c, devs, row) {
    const inp = (key, value, attrs = {}) => {
      const i = el('input', { type: 'text', class: 'form-control form-control-sm', value: value ?? '', 'data-elc-f': key, ...attrs });
      i.addEventListener('change', () => {
        let v = i.value.trim(); const num = ['breakerA', 'volts', 'lengthM'].includes(key);
        // MW.1780: the cable length reads a typed unit and a sum (a bare number is metres, or feet where the label says ft)
        if (key === 'lengthM' && v !== '') { const r = boxReader(t)(v, isMetric(units()) ? 'm' : 'ft'); if (!r.ok) { say(r.why); redraw(); return; } v = String(r.value); }
        run(t('elc.verb.change'), changeCircuit(c.guid, { [key]: num ? Number(v || 0) * (key === 'lengthM' && !isMetric(units()) ? 0.3048 : 1) : v }, { units: units() }));
      });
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
      makeupBlock(c, inp, sel, dl, metric),
      lab(t('elc.f.material'), sel('material', c.material, [['cu', t('elc.f.cu')], ['al', t('elc.f.al')]])),
      lab(t('elc.f.size'), inp('size', c.size, { maxlength: 20, list: 'elc-sizes', placeholder: metric ? '2.5' : '12 AWG' })), dl('elc-sizes', sizeList(S.set?.sizes === 'awg' || (!metric && S.set?.sizes !== 'metric') ? 'awg' : 'metric').map((x) => x.label)),
      lab(t(isMetric(units()) ? 'elc.f.length' : 'elc.f.length.ft'), inp('lengthM', c.lengthM ? (isMetric(units()) ? c.lengthM : Number((c.lengthM / 0.3048).toPrecision(6))) : '', { inputmode: 'decimal', placeholder: row && !row.lengthTyped && row.lengthM ? (isMetric(units()) ? t('elc.f.length.auto', { m: f1(row.lengthM) }) : t('elc.f.length.auto.ft', { ft: f1(row.lengthM / 0.3048) })) : '' })),
      el('p', { style: 'margin:0.5rem 0 0.25rem;font-weight:600' }, t('elc.edit.devices')), el('div', { 'data-elc-devs': true, style: 'display:grid;gap:0.15rem;max-height:14rem;overflow:auto' }, devRows.length ? devRows : el('span', {}, t('elc.edit.nodevices'))),
      standbyFields(c.standby, c.standbyKind, 'data-elc-standby', (ch) => run(t('elc.verb.standby'), changeCircuit(c.guid, ch, { units: units() }))),
      el('p', { style: 'margin-top:0.5rem' }, button(t('elc.delete'), () => { S.pick = ''; return run(t('elc.verb.delete'), removeCircuits([c.guid])); }, { 'data-elc-delete': c.guid })));
  }

  /** MW.1299: the Standby supply tick with what it is (a battery, a generator). */
  function standbyFields(on, kind, hook, apply) {
    const cb = el('input', { type: 'checkbox', checked: on, [hook]: true });
    cb.addEventListener('change', () => apply(cb.checked && !kind ? { standby: true, standbyKind: t('elc.out.battery') } : { standby: cb.checked }));
    const i = el('input', { type: 'text', class: 'form-control form-control-sm', maxlength: 60, value: kind || '', [hook + '-kind']: true, 'aria-label': t('elc.out.standby.kind'), placeholder: t('elc.out.battery') });
    i.addEventListener('change', () => apply({ standbyKind: i.value }));
    return el('div', { style: 'margin-top:0.35rem' }, el('label', { style: 'display:flex;gap:0.35rem;align-items:center' }, cb, el('span', {}, t('elc.out.standby'))), lab(t('elc.out.standby.kind'), i));
  }

  /** MW.1299: breakers (or the whole panel) off: what is cut, which rooms have no lighting, which emergency loads have no standby. Reads only. */
  function outageSection(w, mine) {
    const from = roomsFor(w, 'auto'), o = readOutage(w, from.rooms);
    for (const g of [...S.off]) if (!mine.some((c) => c.guid === g)) S.off.delete(g);   // only the panel shown
    const chosen = S.whole || S.off.size > 0;
    const res = chosen ? outage(o.circuits, o.devices, o.rooms, S.whole ? { panel: S.panel } : { off: [...S.off] }) : null;
    const gaps = emergencyGaps(o.circuits, o.devices);
    postGaps(gaps.gaps);
    // highlight the devices cut in the views, only when the choice changed
    const key = res ? res.devices.map((r) => r.guid).join() : '';
    if (key !== S.shown) { const was = S.shown; S.shown = key; queueMicrotask(() => { if (key) (app.highlight || app.show)?.(res.devices.map((r) => r.guid)); else if (was) app.unshow?.(); }); }
    const what = (r) => r.tag + ' ' + t('res.el.kind.' + r.kind);   // i18n-ignore: tag and name
    const supply = (r) => (r.standby ? t('elc.out.onstandby', { kind: r.standbyKind || t('elc.out.standby') }) : t('elc.out.cut'));
    const link = (r, text) => el('button', { type: 'button', class: 'btn btn-link p-0 text-start align-baseline', style: 'font-size:inherit', on: { click: () => app.show?.([r.guid]) } }, text);
    const items = (hook, title, list, text) => el('div', { [hook]: true }, el('p', { style: 'margin:0.5rem 0 0.15rem;font-weight:600' }, title),
      list.length ? el('ul', { style: 'padding-left:1rem;margin:0' }, ...list.map((r) => el('li', { 'data-elc-out-item': r.guid }, link(r, text(r))))) : el('p', { style: 'margin:0;opacity:0.85' }, t('elc.out.none')));
    const panelTick = (g, checked, text, hook, disabled, fn) => {
      const cb = el('input', { type: 'checkbox', checked, disabled, [hook]: g });
      cb.addEventListener('change', () => { fn(cb.checked); redraw(); });
      return el('label', { style: 'display:flex;gap:0.35rem;align-items:center' }, cb, el('span', {}, text));
    };
    const rooms = (i) => roomName(o.rooms, i) || t('elc.out.noroom');
    const table = res?.devices.length ? el('table', { 'data-elc-out-table': true, style: 'width:100%;border-collapse:collapse;margin:0.35rem 0' },
      el('thead', {}, el('tr', {}, ...['room', 'device', 'watts', 'supply'].map((k) => el('th', { style: 'text-align:left' }, t('elc.out.h.' + k))))),
      el('tbody', {}, ...res.devices.map((r) => el('tr', { 'data-elc-out-row': r.guid }, el('td', {}, rooms(r.room)), el('td', {}, link(r, what(r))), el('td', {}, String(Math.round(r.watts))), el('td', {}, supply(r)))))) : null;
    const result = res ? el('div', { 'data-elc-out-result': true },
      table || el('p', {}, t('elc.out.nothing')),
      el('p', { 'data-elc-out-dark': true }, res.rooms_dark.length ? t('elc.out.dark', { names: res.rooms_dark.map(rooms).join(', ') }) : t(o.rooms.length ? 'elc.out.dark.none' : 'elc.out.norooms')),
      el('p', { 'data-elc-out-total': true }, t('elc.out.total', { n: Math.round(res.watts) })),
      items('data-elc-out-nostandby', t('elc.out.nostandby'), res.emergency_without_standby, what),
      items('data-elc-out-onstandby', t('elc.out.standbylist'), res.emergency_on_standby, (r) => what(r) + ' · ' + supply(r)),
      res.unassigned.length ? el('p', { 'data-elc-out-unassigned': true }, t('elc.out.unassigned', { names: res.unassigned.map((d) => d.tag).join(', ') })) : null) : null;
    return el('details', { 'data-elc-outage': true, style: 'margin:0.5rem 0', open: S.outOpen, on: { toggle: (e) => { S.outOpen = e.target.open; } } }, el('summary', {}, t('elc.out.title')),   // i18n-ignore: CSS
      el('p', { style: 'opacity:0.85' }, t('elc.out.intro')),
      panelTick('panel', S.whole, t('elc.out.whole'), 'data-elc-out-panel', false, (on) => { S.whole = on; }),
      S.whole ? el('p', { 'data-elc-out-fed': true, style: 'opacity:0.85' }, t('elc.out.fed')) : null,
      el('div', { style: 'margin:0.25rem 0 0.25rem 1rem' }, ...mine.map((c) => panelTick(c.guid, S.whole || S.off.has(c.guid), t('elc.out.breaker', { n: c.number, name: c.name }), 'data-elc-out', S.whole, (on) => { if (on) S.off.add(c.guid); else S.off.delete(c.guid); }))),
      result,
      items('data-elc-gaps', t('elc.out.gaps.title'), gaps.gaps, (r) => what(r) + ' · ' + t('elc.out.breaker.at', { panel: r.panel, n: r.number })),
      gaps.unassigned.length ? el('p', { 'data-elc-gaps-unassigned': true }, t('elc.out.gaps.unassigned', { names: gaps.unassigned.map((d) => d.tag).join(', ') })) : null,
      app.save ? el('p', { style: 'margin-top:0.5rem' }, button(t('elc.out.csv'), () => app.save('outage.csv', outageCsv(res, gaps, { t, rooms: o.rooms })), { 'data-elc-out-csv': true })) : null);
  }

  /** MW.498: the circuit's makeup: one from the project's list, or own values (sets, kind, phase conductors, neutral, earth). */
  function makeupBlock(c, inp, sel, dl, metric) {
    const list = S.makeups || [], known = list.some((m) => m.name === c.makeup);
    const pick = el('select', { class: 'form-select form-select-sm', 'data-elc-makeup': true }, el('option', { value: '', selected: !known }, t('elc.mk.own')), ...list.map((m) => el('option', { value: m.name, selected: m.name === c.makeup }, m.name)));   // i18n-ignore: a makeup's name
    pick.addEventListener('change', () => run(t('elc.verb.makeup'), changeCircuit(c.guid, { makeup: pick.value }, { units: units() })));
    const sizes = dl('elc-mk-sizes', sizeList(S.set?.sizes === 'awg' || (!metric && S.set?.sizes !== 'metric') ? 'awg' : 'metric').map((x) => x.label));
    const mat = (key, cur) => sel(key, cur, [['cu', t('elc.f.cu')], ['al', t('elc.f.al')]]);
    const own = !known;
    const detail = own ? el('div', { 'data-elc-mk-own': true, style: 'display:grid;gap:0.1rem' },
      lab(t('elc.mk.sets'), inp('sets', c.sets, { inputmode: 'numeric' })), lab(t('elc.mk.kind'), sel('kind', c.kind, [['cable', t('elc.mk.kind.cable')], ['conduit', t('elc.mk.kind.conduit')]])),
      lab(t('elc.mk.count'), sel('phaseCount', c.phaseCount, [[1, '1'], [2, '2'], [3, '3']])),
      lab(t('elc.mk.neutral'), inp('neutralSize', c.neutral?.size || '', { maxlength: 20, list: 'elc-mk-sizes', placeholder: t('elc.mk.none') })), lab(t('elc.mk.neutral.metal'), mat('neutralMaterial', c.neutral?.material || c.material)),
      lab(t('elc.mk.earth'), inp('earthSize', c.earth?.size || '', { maxlength: 20, list: 'elc-mk-sizes', placeholder: t('elc.mk.none') })), lab(t('elc.mk.earth.metal'), mat('earthMaterial', c.earth?.material || c.material)), sizes) : null;
    return el('div', { 'data-elc-mk-block': true, style: 'border-top:1px dashed var(--ws-line, #8884);margin:0.35rem 0;padding-top:0.25rem' }, lab(t('elc.mk.title'), pick), detail);
  }

  /** The Makeups… list: a draft of the project's list; Save writes it whole (a makeup in use cannot be removed). */
  function makeups() {
    const draft = S.mk ||= S.makeups.map((m) => ({ was: m.name, ...structuredClone(m), neutral: m.neutral || { size: '', material: m.phase.material }, earth: m.earth || { size: '', material: m.phase.material } }));
    const metric = units() !== 'ftin';
    const field = (i, key, cls, attrs = {}, get, put) => { const inpt = el('input', { type: 'text', class: 'form-control form-control-sm', style: 'min-width:4rem', 'data-elc-mkf': key, value: get(draft[i]) ?? '', ...attrs }); inpt.addEventListener('change', () => put(draft[i], inpt.value)); return inpt; };
    const pickEl = (i, key, options, get, put) => { const s2 = el('select', { class: 'form-select form-select-sm', 'data-elc-mkf': key }, ...options.map(([v, text]) => el('option', { value: v, selected: String(v) === String(get(draft[i])) }, text))); s2.addEventListener('change', () => put(draft[i], s2.value)); return s2; };
    const metals = [['cu', t('elc.f.cu')], ['al', t('elc.f.al')]];
    const rows = draft.map((m, i) => el('fieldset', { 'data-elc-mk': i, style: 'border:1px solid var(--ws-line, #8884);padding:0.4rem;margin:0.35rem 0' },
      lab(t('elc.mk.name'), field(i, 'name', '', { maxlength: 80 }, (x) => x.name, (x, v) => { x.name = v; })),
      lab(t('elc.mk.kind'), pickEl(i, 'kind', [['cable', t('elc.mk.kind.cable')], ['conduit', t('elc.mk.kind.conduit')]], (x) => x.kind, (x, v) => { x.kind = v; })),
      lab(t('elc.mk.sets'), field(i, 'sets', '', { inputmode: 'numeric' }, (x) => x.sets, (x, v) => { x.sets = Number(v); })),
      lab(t('elc.mk.count'), pickEl(i, 'count', [[1, '1'], [2, '2'], [3, '3']], (x) => x.phase.count, (x, v) => { x.phase.count = Number(v); })),
      lab(t('elc.mk.phase'), field(i, 'psize', '', { list: 'elc-mk-sizes2', placeholder: metric ? '4' : '12 AWG' }, (x) => x.phase.size, (x, v) => { x.phase.size = v; })), lab(t('elc.mk.phase.metal'), pickEl(i, 'pmat', metals, (x) => x.phase.material, (x, v) => { x.phase.material = v; })),
      lab(t('elc.mk.neutral'), field(i, 'nsize', '', { list: 'elc-mk-sizes2', placeholder: t('elc.mk.none') }, (x) => x.neutral.size, (x, v) => { x.neutral.size = v; })), lab(t('elc.mk.neutral.metal'), pickEl(i, 'nmat', metals, (x) => x.neutral.material, (x, v) => { x.neutral.material = v; })),
      lab(t('elc.mk.earth'), field(i, 'esize', '', { list: 'elc-mk-sizes2', placeholder: t('elc.mk.none') }, (x) => x.earth.size, (x, v) => { x.earth.size = v; })), lab(t('elc.mk.earth.metal'), pickEl(i, 'emat', metals, (x) => x.earth.material, (x, v) => { x.earth.material = v; })),
      button(t('elc.mk.remove'), () => { draft.splice(i, 1); }, { 'data-elc-mk-del': i })));
    const save = async () => {
      const renames = {}, out = draft.map((m) => { const o = { name: m.name, kind: m.kind, sets: m.sets, phase: m.phase, neutral: m.neutral?.size?.trim() ? m.neutral : null, earth: m.earth?.size?.trim() ? m.earth : null }; if (m.was && m.was !== String(m.name).trim()) renames[m.was] = String(m.name).trim(); return o; });
      await app.apply(t('elc.verb.makeups'), setMakeups(out, { renames, units: units() }));   // a failure (a name in use, a makeup the circuits need) keeps the draft and says why
      S.mk = null; S.check = null; say(t('elc.mk.saved'));
    };
    return el('details', { 'data-elc-mk-list': true, open: !!S.mkOpen, style: 'margin:0.5rem 0' }, el('summary', { on: { click: () => { S.mkOpen = !S.mkOpen; } } }, t('elc.mk.list')),   // i18n-ignore: CSS
      el('p', { style: 'opacity:0.85' }, t('elc.mk.note')), dl2(metric), ...rows, rows.length ? null : el('p', {}, t('elc.mk.empty')),
      el('div', { style: 'display:flex;gap:0.25rem' },
        button(t('elc.mk.add'), () => { S.mkOpen = true; draft.push({ was: '', name: t('elc.mk.newname', { n: draft.length + 1 }), kind: 'cable', sets: 1, phase: { count: 3, size: metric ? '4' : '12 AWG', material: 'cu' }, neutral: { size: '', material: 'cu' }, earth: { size: '', material: 'cu' } }); }, { 'data-elc-mk-add': true }),
        button(t('elc.mk.save'), save, { 'data-elc-mk-save': true })));
  }
  const dl2 = (metric) => el('datalist', { id: 'elc-mk-sizes2' }, ...sizeList(S.set?.sizes === 'awg' || (!metric && S.set?.sizes !== 'metric') ? 'awg' : 'metric').map((x) => el('option', { value: x.label })));

  function settings() {
    const cur = S.set, draft = S.draft ||= { ...cur };
    const num = (key, label) => { const i = el('input', { type: 'number', step: 'any', class: 'form-control form-control-sm', value: draft[key], 'data-elc-set': key }); i.addEventListener('change', () => { draft[key] = Number(i.value); }); return lab(label, i); };
    const sizes = el('select', { class: 'form-select form-select-sm', 'data-elc-set': 'sizes' }, el('option', { value: 'metric', selected: draft.sizes !== 'awg' }, t('elc.set.sizes.metric')), el('option', { value: 'awg', selected: draft.sizes === 'awg' }, t('elc.set.sizes.awg')));
    sizes.addEventListener('change', () => { draft.sizes = sizes.value; });
    const nm = el('input', { type: 'text', maxlength: 120, class: 'form-control form-control-sm', value: draft.ampacityName, 'data-elc-set': 'ampacityName', placeholder: t('elc.set.tablename.eg') });
    nm.addEventListener('change', () => { draft.ampacityName = nm.value; });
    const ta = el('textarea', { rows: 6, class: 'form-control form-control-sm', 'data-elc-set': 'ampacityText', placeholder: '1.5, …\n2.5, …\n4, …' }, draft.ampacityText.trim() ? draft.ampacityText : '');
    ta.addEventListener('change', () => { draft.ampacityText = ta.value; });
    // the space around a panel: the project's figures, typed in the project's lengths
    const U = getDisplayUnits(), len = (mm) => fmtLen(mm, U);
    const spaceInput = (key, label) => {
      const i = el('input', { type: 'text', class: 'form-control form-control-sm', value: len(draft[key]), 'data-elc-set': key });
      i.addEventListener('change', () => {
        const mm = parseLen(i.value.trim(), U), [, lo, hi] = SPACE_FIGURES[key];
        if (mm >= lo && mm <= hi) { draft[key] = mm; i.value = len(mm); } else { i.value = len(draft[key]); S.said = t('eps.err.figure', { min: len(lo), max: len(hi) }); redraw(); }
      });
      return lab(label, i);
    };
    const on = el('input', { type: 'checkbox', 'data-elc-set': 'panelSpaces' });
    on.checked = draft.panelSpaces;
    on.addEventListener('change', () => { draft.panelSpaces = on.checked; });
    const spaceBlock = [el('p', { style: 'margin:0.5rem 0 0.25rem;font-weight:600' }, t('eps.set.title')), el('p', { style: 'opacity:0.85' }, t('eps.set.note')),
      el('label', { style: 'display:flex;gap:0.4rem;align-items:center' }, on, el('span', {}, t('eps.set.on'))),
      spaceInput('workDepth', t('eps.set.depth')), spaceInput('workWidthMin', t('eps.set.width')), spaceInput('workHeight', t('eps.set.height')), spaceInput('dedicatedAbove', t('eps.set.above')),
      button(t('eps.set.reset'), () => { for (const k of Object.keys(SPACE_FIGURES)) draft[k] = SETTINGS_DEFAULTS[k]; draft.panelSpaces = true; }, { 'data-elc-set-spacereset': true })];
    return el('details', { 'data-elc-settings': true, style: 'margin:0.5rem 0', open: !!S.setOpen, on: { toggle: (e) => { S.setOpen = e.target.open; } } }, el('summary', {}, t('elc.set.title')),   // i18n-ignore: CSS
      el('p', { style: 'opacity:0.85' }, t('elc.set.method')),
      ...spaceBlock,
      num('maxDropPct', t('elc.set.maxdrop')), num('tempC', t('elc.set.temp')), num('loadFactor', t('elc.set.loadfactor')), num('pf', t('elc.set.pf')), num('factor', t('elc.set.factor')), num('xMohmPerM', t('elc.set.reactance')),
      lab(t('elc.set.sizes'), sizes),
      el('p', { style: 'margin:0.5rem 0 0.25rem;font-weight:600' }, t('elc.set.table')), el('p', { style: 'opacity:0.85' }, t('elc.set.table.note')), lab(t('elc.set.tablename'), nm), lab(t('elc.set.tabletext'), ta),
      button(t('elc.set.save'), () => { const dft = S.draft; S.draft = null; return run(t('elc.verb.settings'), setElecSettings({ maxDropPct: dft.maxDropPct, tempC: dft.tempC, loadFactor: dft.loadFactor, pf: dft.pf, factor: dft.factor, xMohmPerM: dft.xMohmPerM, sizes: dft.sizes, ampacityName: dft.ampacityName, ampacityText: dft.ampacityText, panelSpaces: dft.panelSpaces, ...Object.fromEntries(Object.keys(SPACE_FIGURES).map((k) => [k, dft[k]])) }), t('elc.set.saved')); }, { 'data-elc-set-save': true }));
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
    S.all = readCircuits(w, devs); S.set = readElecSettings(w); S.makeups = readMakeups(w);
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
    const tick = (g) => { const cb = el('input', { type: 'checkbox', checked: S.sel.has(g), 'data-elc-sel': g, 'aria-label': t('elc.mk.select') }); cb.addEventListener('change', () => { if (cb.checked) S.sel.add(g); else S.sel.delete(g); redraw(); }); return cb; };
    const cols = [0, 1, 2, 7, 8, 9, 10, 11, 12];   // number, name, breaker, load, amps, wire, length, drop, status: the pane is narrow; the CSV has every column
    const table = el('table', { 'data-elc-table': true, style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' },
      el('thead', {}, el('tr', {}, el('th', {}), ...cols.map((i) => el('th', { style: 'text-align:left' }, sch.head[i])))),
      el('tbody', {}, ...sch.rows.map((row, ri) => el('tr', { 'data-elc-row': sch.keys[ri], 'aria-selected': sch.keys[ri] === S.pick, tabindex: 0, style: 'cursor:pointer' + (sch.keys[ri] === S.pick ? ';outline:1px solid currentColor' : ''),
        on: { click: () => { S.pick = S.pick === sch.keys[ri] ? '' : sch.keys[ri]; redraw(); }, keydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); S.pick = sch.keys[ri]; redraw(); } } } },
        el('td', { on: { click: (e) => e.stopPropagation() } }, tick(sch.keys[ri])), ...cols.map((i) => el('td', {}, row[i])))),
        el('tr', { 'data-elc-total': true, style: 'font-weight:600' }, el('td', {}), ...cols.map((i) => el('td', {}, i === 1 ? t('elc.total.circuits', { n: sch.rows.length }) : sch.total[i])))));
    const picked = mine.find((c) => c.guid === S.pick);
    for (const g of [...S.sel]) if (!mine.some((c) => c.guid === g)) S.sel.delete(g);   // a tick only counts on the panel shown
    const spaceList = spaceProblems(spaceCheck(devs));
    const mark = (p) => (p.severity === 'error' ? '⛔ ' : p.severity === 'warning' ? '⚠ ' : 'ℹ ');
    const probs = el('ul', { 'data-elc-problems': true, style: 'padding-left:1rem' }, ...chk.problems.map((p) => el('li', {}, mark(p) + p.text)),
      ...spaceList.map((p) => el('li', { 'data-elc-space': p.code }, mark(p), el('button', { type: 'button', class: 'btn btn-link p-0 text-start align-baseline', style: 'font-size:inherit', on: { click: () => app.show?.(p.about.map((a) => a.id)) } }, p.text))));
    const notes = el('ul', { 'data-elc-notes': true, style: 'padding-left:1rem;opacity:0.85' }, ...chk.notes.map((n) => el('li', {}, t(n.key))), chk.settings.ampacityRows ? el('li', {}, t('elc.note.table', { name: chk.settings.ampacityName || t('elc.note.table.unnamed'), n: chk.settings.ampacityRows })) : null);
    const acts = [
      button(t('elc.add'), () => run(t('elc.verb.add'), addCircuit({ panel: S.panel }, { units: U })), { 'data-elc-add': true }),
      button(t('elc.labels'), () => run(t('elc.verb.labels'), circuitsFromLabels(S.panel, { units: U })), { 'data-elc-labels': true }),
      button(t('elc.check'), () => { S.check = checkCircuits(app.w(), { units: U }); post([...S.check.problems, ...spaceProblems(spaceCheck())]); say(t('elc.checked', { n: S.check.circuits.length, bad: S.check.circuits.filter((c) => c.status === 'fail').length })); }, { 'data-elc-check': true }),
      chk.proposals.length ? button(t('elc.apply', { n: chk.proposals.length }), () => run(t('elc.verb.sizes'), applySizes(chk.proposals, { units: U }), t('elc.applied', { n: chk.proposals.length })), { 'data-elc-apply': true }) : null,
      app.save && sch.rows.length ? button(t('elc.csv'), async () => { await app.save('panel-schedule-' + (boards.find((b) => b.guid === S.panel)?.tag || 'panel') + '.csv', scheduleCsv(sch)); }, { 'data-elc-csv': true }) : null,
    ];
    const mkSet = S.makeups.length || S.sel.size ? el('div', { 'data-elc-mk-setrow': true, style: 'display:flex;flex-wrap:wrap;gap:0.25rem;align-items:center;margin:0.25rem 0' },
      el('select', { class: 'form-select form-select-sm', style: 'width:auto', 'data-elc-mk-pick': true, on: { change: (e) => { S.mkPick = e.target.value; } } }, el('option', { value: '', selected: !S.mkPick }, t('elc.mk.own')), ...S.makeups.map((m) => el('option', { value: m.name, selected: m.name === S.mkPick }, m.name))),   // i18n-ignore: a makeup's name
      button(t('elc.mk.set', { n: S.sel.size }), () => { if (!S.sel.size) { say(t('elc.mk.nosel')); return; } return run(t('elc.verb.makeup'), setMakeup([...S.sel], S.mkPick, { units: U }), t('elc.mk.setdone', { n: S.sel.size })); }, { 'data-elc-mk-set': true })) : null;
    return el('div', { 'data-elc': true }, head, lab(t('elc.panel'), ps), el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.25rem;margin:0.5rem 0' }, ...acts),
      el('p', { 'data-elc-say': true, style: 'white-space:pre-wrap' }, S.said), el('div', { style: 'overflow-x:auto' }, table), mkSet,
      el('p', { 'data-elc-phases': true }, t('elc.phases', { a: sch.phases.A, b: sch.phases.B, c: sch.phases.C })),
      picked ? editor(picked, devs, chk.circuits.find((c) => c.guid === picked.guid)) : el('p', { style: 'opacity:0.85' }, t(sch.rows.length ? 'elc.pick' : 'elc.none')),
      probs, notes, makeups(), settings(), loads(w), outageSection(w, mine));
  }
  return { node, state: S, modelChanged };
}
