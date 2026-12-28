/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/equip-ui.js — MEP equipment on the plan and the Connections check (0.7 LC.9 items 2–3, session `mep-07`), through
 * model-ui.js `extend()`; mep-ui.js mounts it.
 *   Equipment  [data-mtool="equip"]  pick a kind and type its sizes in the bar ([data-eq-kind], [data-eq-fields], [data-eq-z],
 *              [data-eq-tag]); its footprint follows the pointer, R turns it 90°, a click places it (one undo step). Generic
 *              shapes sized by typed values, no maker's data: "a drafting and coordination aid, sized by an engineer".
 *              Fill a room [data-eq-fill] (MW.1283, ceiling kinds): click a room, say how, OK places a grid in one step.
 *   On the plan: each piece's footprint, its ports as small circles (an open port drawn in the warning colour); pick it to see
 *   and change its sizes, place, turn and tag in Properties; Delete removes it (runs fixed to it stay, the check lists them).
 *   Check connections  [data-mep-check]  the list ([data-mep-issues]): open ports and run ends, size, kind and system
 *              mismatches, runs with no source, ends fixed to a port that is gone; a line selects what it names.
 * Pipe and Duct (mep-ui.js) snap to these ports: portSnap(p, kind, tol) below.
 */
import * as CU from '../mep-calc-units.js';   // MW.1247
import { EQUIPMENT, OPTIONAL_VALUES, EQUIPMENT_KINDS, equipmentDefaults, equipmentValues, buildEquipment, portsAt, readEquipment, placeEquipment, placeEquipmentMany, changeEquipment, removeEquipment, npsOd } from './equipment.js';
import { checkConnections } from './connections.js';
import { roomFill } from '../room-fill-ui.js';   // MW.1283
import { statesOutdoorAir, outdoorOverScheduled } from './unit-air.js';   // MW.1562
import { outdoorAirNow } from '../energy-bim-ui.js';
import { SECTION_FIELDS, sectionsOf } from './unit-sections.js';   // MW.1615
import { UT } from '../energy-units-strings.js';
import { sensorProblems } from './problems-mep.js';
import { setSensorUnit } from './room-sensor.js';   // MW.1617: a room sensor and the unit it controls
import { readUnitModel, unitsForEnergy, sensorFindings, readSensors, unitName } from '../energy-ep-units.js';
import { gatherRooms } from '../daylight-bim.js';
import { operating, parseWeight, inUnit, showWeight, WEIGHT_KEYS } from './equip-weights.js';   // MW.1241
import { materialChoices } from './port-material.js';   // FX.1078
import { fanPorts, hitFan, tickOf } from './port-fan.js';   // FX.1078: ports on one spot are drawn apart on the plan
import { specOfMaterial, isSpecMaterial } from './pipe-specs.js';
import { removeLoose } from './loose-fittings.js';   // MW.533
import { unitFrame, overRun, inlineOnRun, turnRound } from './place-inline.js';   // MW.1701: a unit held over a run cuts it
import { IT } from './inline-unit-strings.js';
import { OUTPUT_KINDS, SOURCE_OUTPUT_KINDS, readOutputs, setOutputs } from './hydronic-model.js';   // MW.1587
import { DROP_DEFAULTS } from './hydronic.js';
import { HT } from './hydronic-strings.js';
import { radiatorsFor, generatorsFor, planManifold, connectManifold } from './manifold.js';
import { readPorts } from './ports.js';
import { PIPE_SYSTEMS, DUCT_SYSTEMS, systemLabel, takeMepNotes } from '../mep-model.js';
import { STEEL } from './tables.js';
import { ModelWriter } from '../model-write.js';
import { fmtLen, parseLen, isMetric, lenWhy } from '../model-units.js';
import { el } from '../ui-util.js';
import { ACR_MM } from './tables-acr.js';   // 0.8 SU.888 (sx-mep): refrigerant ports are ACR tube, named by OD
import { modelFamilies, familyById } from './oem-families.js';   // 0.9.1 #1499: a manufacturer's family placed as equipment (mep/equip-more.js kind 'oem')
import { describePlaced, describeFamily, compareSides } from '../swap-check.js';   // 0.12 SU.1813: Replace with a real product

const D2R = Math.PI / 180;

/** "dry weight, fill and curb": what is not typed, in words. */
export function missingWords(t, missing) {
  const w = missing.map((k) => t('mep.wt.miss.' + k));
  if (w.length < 2) return w.join('');
  return t('mep.wt.and', { first: w.slice(0, -1).join(', '), last: w[w.length - 1] });
}

export function mountEquipment(modelUi, { underfloor: UFH = null, fmtSlope = null, runs = () => [], commitMep = null } = {}) {   // MW.1240: fmtSlope (mep-ui.js) writes a fall the way Properties does
  const Q = { eqs: [], free: new Set(), kind: 'pump', values: {}, z: 0, tag: '', rot: 0, hover: null, issues: null };
  Q.values = equipmentDefaults(Q.kind);
  let A = null;
  const F = roomFill();   // MW.1283: Fill a room
  /** Kinds that hang on a ceiling: the ones placed high by default. */
  const onCeiling = (k) => (EQUIPMENT[k].z ?? (['diffuser', 'grille'].includes(k) ? 2700 : 0)) >= 2400;
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const levelGuid = () => A.S.data.levels.find((l) => l.id === A.S.level)?.guid;
  const levelGuidOf = (id) => A.S.data.levels.find((l) => l.id === id)?.guid || levelGuid();
  const kindName = (k) => UT('mep.eq.kind.' + k);   // MW.1617: UT falls back to the English of a kind the catalogues do not have yet
  const matName = (m) => { const sp = specOfMaterial(m); return sp ? t('mep.spec.mat', { name: sp.name }) : isSpecMaterial(m) ? t('mep.spec.gone') : t('mep.mat.' + m); };
  const portName = (n) => { const k = 'mep.eq.port.' + n, s = t(k); return s === k ? n : s; };

  function read() {
    Q.eqs = []; Q.free = new Set();
    if (!A.ed()) return;
    try {
      const w = W();
      Q.eqs = readEquipment(w).map((e) => ({ ...e, ports: portsAt(e), built: buildEquipment(e.kind, e.values).built }));
      for (const p of readPorts(w)) if (p.role === 'equipment' && !p.connectedTo) Q.free.add(p.owner + '#' + p.portName);
    } catch (e) { console.error(e); Q.eqs = []; }
  }
  const here = () => Q.eqs.filter((e) => e.storey === A.S.level);
  const turn = (q, rot, x, y) => { const a = rot * D2R, c = Math.cos(a), s = Math.sin(a); return [x + q[0] * c - q[1] * s, y + q[0] * s + q[1] * c]; };
  /** A footprint's plan lines and circles at a place (for the plan and the ghost). */
  function outline(built, x, y, rot) {
    const lines = [], arcs = [];
    for (const e of built.plan) {
      if (e.type === 'circle') { arcs.push({ c: turn([e.x, e.y], rot, x, y), r: e.r, a0: 0, a1: Math.PI * 2 }); continue; }
      const P = e.pts.map((q) => turn(q, rot, x, y));
      for (let i = 0; i + 1 < P.length + (e.closed ? 1 : 0); i++) { const a = P[i], b = P[(i + 1) % P.length]; lines.push([a[0], a[1], b[0], b[1]]); }
    }
    return { lines, arcs };
  }

  const radiusOf = (q) => Math.max(30, Math.min(120, (q.size || 50) / 2));
  /** FX.1078: the plan's mark of every port of the level: where it is drawn (fanned apart when ports of one piece share a spot, at any zoom: a mark is at least 7 px wide). Map('<eq id>#<port>' → { at, true, z, fanned, order }). */
  let fanUnit = 0;   // the mark's half width (mm) when the plan was last drawn: the marks and what answers the pointer stay together while the view is zoomed
  const pxMm = () => { try { return A.pv()?.pxToMm(7) || 0; } catch { return 0; } };
  function fan(fresh = false) {
    if (fresh || !fanUnit) fanUnit = Math.max(40, pxMm());
    const items = [];
    for (const e of here()) for (const q of e.ports) items.push({ id: e.id + '#' + q.name, owner: e.id, at: q.at, z: q.at[2] });
    return fanPorts(items, fanUnit);
  }
  /** The nearest port of this kind (pipe | duct) on the level within tol of p: { eq, port, mark } or null. A fanned port answers to its mark, not to its true place. Used by mep-ui.js. */
  function portSnap(p, kind, tol) {
    let best = null;
    const F = fan();
    for (const e of here()) for (const q of e.ports) {
      if (kind && q.kind !== kind) continue;
      const f = F.get(e.id + '#' + q.name), at = f ? f.at : q.at;
      const d = Math.hypot(at[0] - p[0], at[1] - p[1]);
      if (d <= tol && (!best || d < best.d)) best = { d, eq: e, port: q, mark: at };
    }
    return best;
  }
  /** Where the mark of a port is drawn (the plan), and the tag's words for it: name, system, size, height above the level. */
  const markOf = (e, q) => fan().get(e.id + '#' + q.name)?.at || q.at;
  function portWords(q) {
    const size = q.kind === 'pipe' ? (q.nominal ? (!isMetric(A.units()) ? q.nominal + '"' : 'DN' + Math.round(q.size)) : L(q.size)) : q.shape === 'round' ? 'Ø' + L(q.size) : L(q.size) + ' × ' + L(q.h || q.size);   // i18n-ignore: size marks
    return t('mep.p3.portinfo', { name: portName(q.name), sys: systemLabel(q.kind, q.system), size, z: L(q.at[2]) });
  }

  function scene(sc) {
    const k = A.kb();
    let first = true;   // the first piece of this drawing takes the zoom's mark size
    for (const e of here()) {
      const key = k + e.id, o = outline(e.built, e.x, e.y, e.rot);
      const sym = { key, lines: o.lines, thin: [], dashed: [], arcs: o.arcs, color: '--ink' };
      const xs = o.lines.flatMap((l) => [l[0], l[2]]).concat(o.arcs.flatMap((a) => [a.c[0] - a.r, a.c[0] + a.r])), ys = o.lines.flatMap((l) => [l[1], l[3]]).concat(o.arcs.flatMap((a) => [a.c[1] - a.r, a.c[1] + a.r]));
      if (xs.length) { const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); sym.poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; sym.box = [x0, y0, x1, y1]; }
      sc.symbols.push(sym);
      const F = fan(first);
      first = false;
      for (const q of e.ports) {
        const open = Q.free.has(e.id + '#' + q.name), r0 = radiusOf(q), f = F.get(e.id + '#' + q.name), c = f ? f.at : q.at;
        const r = f?.fanned ? Math.max(fanUnit * 0.8, 30) : r0;   // a fanned mark is at least ~6 px wide at this zoom; a tick joins it to its true point
        sc.symbols.push({ key, lines: [], thin: [[c[0], c[1], c[0] + q.axis[0] * r * 1.8, c[1] + q.axis[1] * r * 1.8], ...(f?.fanned ? [tickOf(f)] : [])], dashed: [], arcs: [{ c: [c[0], c[1]], r, a0: 0, a1: Math.PI * 2 }], color: open ? '--layer-orange' : '--ink-2' });
      }
      (sc.rooms ||= []).push({ key, label: [e.tag ? e.tag : kindName(e.kind)], at: [e.x, e.y] });
    }
  }

  // ---- the option row ----
  function bindRow() {
    const q = (s) => A.root.querySelector(s);
    const kSel = q('[data-eq-kind]');
    if (!kSel) return;
    if (!kSel.dataset.bound) {
      kSel.dataset.bound = '1';
      kSel.replaceChildren(...EQUIPMENT_KINDS.map((k) => el('option', { value: k }, kindName(k))));
      kSel.addEventListener('change', () => { F.close(); Q.kind = kSel.value; Q.values = equipmentDefaults(Q.kind); Q.tag = ''; Q.z = EQUIPMENT[Q.kind].z ?? (['diffuser', 'grille'].includes(Q.kind) ? 2700 : 0); bindRow(); A.drawOverlay(); });
      const z = q('[data-eq-z]');
      z?.addEventListener('change', () => { const mm = parseLen(z.value, A.units()); if (Number.isFinite(mm)) Q.z = mm; else A.host.status(lenWhy(t), true); bindRow(); });
      const tag = q('[data-eq-tag]');
      tag?.addEventListener('change', () => { Q.tag = tag.value.trim().slice(0, 40); });
    }
    if (document.activeElement !== kSel) kSel.value = Q.kind;
    const box = q('[data-eq-fields]');
    if (box && box.dataset.kind !== Q.kind) {
      box.dataset.kind = Q.kind;
      box.replaceChildren(...EQUIPMENT[Q.kind].fields.map(([key, type]) => {
        const label = t('mep.eq.f.' + key.toLowerCase());
        let input;
        if (type === 'len') {
          input = el('input', { type: 'text', className: 'bc-input bc-num', size: 5, value: L(Q.values[key]), 'data-eq-f': key, 'aria-label': label });
          input.addEventListener('change', () => { const mm = parseLen(input.value, A.units()); if (Number.isFinite(mm) && mm >= 10) Q.values[key] = mm; else A.host.status(lenWhy(t), true); input.value = L(Q.values[key]); A.drawOverlay(); });
        } else {
          input = el('select', { className: 'bc-mb-select field-cc', 'data-eq-f': key, 'aria-label': label }, ...optionsFor(type, key).map(([v, l]) => el('option', { value: v }, l)));
          input.value = Q.values[key];
          input.addEventListener('change', () => { Q.values[key] = input.value; A.drawOverlay(); });
        }
        return el('label', {}, el('span', {}, label), ' ', input);
      }));
    }
    const set = (sel, v) => { const i = q(sel); if (i && document.activeElement !== i) i.value = v; };
    set('[data-eq-z]', L(Q.z)); set('[data-eq-tag]', Q.tag);
    let fill = q('[data-eq-fill]');   // MW.1283: added in place, after the tag
    if (!fill) {
      fill = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eq-fill': '', 'aria-pressed': 'false' }, t('spaces.fill.btn'));
      fill.addEventListener('click', () => { if (F.armed) F.close(); else armFill(); bindRow(); });
      kSel.closest('[data-mopts]')?.append(fill);
    }
    fill.hidden = !onCeiling(Q.kind);
    fill.setAttribute('aria-pressed', String(!!F.armed));
  }
  function armFill() {
    let vals;
    try { vals = equipmentValues(Q.kind, Q.values); buildEquipment(Q.kind, vals); } catch (e) { A.host.status(t(e.key || 'mep.eq.err.fit', { what: t('mep.eq.f.' + String(e.fill?.what || '').toLowerCase()) }), true); return; }
    const kind = Q.kind, rot = Q.rot, name = kindName(kind);
    F.arm({
      name, mount: Q.z,
      run(points, height, storey) {
        // the tag's number goes on from piece to piece, as with single clicks
        const m = /^(.*?)(\d+)$/.exec(Q.tag);
        const specs = points.map((p, i) => ({ storey, kind, values: vals, x: p[0], y: p[1], z: height, rot, tag: m ? m[1] + (Number(m[2]) + i) : Q.tag, name }));
        A.commit(placeEquipmentMany(specs), { label: name, verb: t('model.verb.placed') });
        if (m) Q.tag = m[1] + (Number(m[2]) + points.length);
        bindRow();
        return null;
      },
    });
    A.host.status(t('spaces.fill.pick'));
  }
  function optionsFor(type, key) {
    if (key === 'filter') return type.slice(7).split(',').map((c) => [c, t('mep.eq.cf.' + c)]);   // MW.1121: a filter depth in mm (mep.eq.c.25 is "25 kW")
    if (key === 'outlets') return type.slice(7).split(',').map((c) => [c, c]);   // a count of outlet pairs, not a size (mep.eq.c.3 is "3 in")
    if (type === 'nps') return Object.keys(STEEL).map((s) => [s, A.units() === 'mm' ? 'DN' + STEEL[s][3] : s + '"']);   // i18n-ignore: size marks
    if (type === 'sys:pipe') return Object.keys(PIPE_SYSTEMS).map((k) => [k, systemLabel('pipe', k)]);
    if (type === 'sys:duct') return Object.keys(DUCT_SYSTEMS).map((k) => [k, systemLabel('duct', k)]);
    if (type.startsWith('choice:')) return type.slice(7).split(',').map((c) => [c, t('mep.eq.c.' + c)]);
    if (type === 'fam') return [['', t('mep.oem.choose')], ...modelFamilies().filter((f) => f.role === 'equipment').map((f) => [f.id, f.name])];   // 0.9.1
    return [];
  }
  /** What the bar would place now, or null with the reason on the status line. */
  function ghost() {
    try { return buildEquipment(Q.kind, Q.values).built; } catch (e) { return null; }
  }
  // ---- MW.1701: a unit with two connections in line, held over a run, cuts it (Alt: placed freely) ----
  const runTol = () => Math.max(150, pxMm() * 2.5);
  function onRun(raw, vals) {
    const here = runs().filter((r) => r.storey === A.S.level);
    return overRun({ runs: here, eqs: Q.eqs, p: raw, kind: Q.kind, values: vals, tol: runTol(), units: A.units() });
  }
  function place(p, raw = null, alt = false) {
    let vals;
    try { vals = equipmentValues(Q.kind, Q.values); } catch (e) { A.host.status(t(e.key || 'mep.eq.err.value', { what: t('mep.eq.f.' + String(e.fill?.what || '').toLowerCase()) }), true); return; }
    try { buildEquipment(Q.kind, vals); } catch (e) { A.host.status(t(e.key || 'mep.eq.err.fit'), true); return; }
    const name = Q.kind === 'oem' ? modelFamilies().find((f) => f.id === vals.family)?.name || kindName(Q.kind) : kindName(Q.kind);   // 0.9.1: a family is placed under its own name
    const hit = raw && !alt ? onRun(raw, vals) : null;
    if (hit?.error) { A.host.status(IT(hit.error.key, hit.error.fill) + ' ' + IT('mep.eq.altfree'), true); return; }
    if (hit) {
      let made;
      try { made = inlineOnRun(W(), { run: hit.run, s: hit.s, kind: Q.kind, values: vals, units: A.units(), name, tag: Q.tag }); }
      catch (e) { A.host.status(IT(e.key || 'model.err.failed', { ...(e.fill || {}), why: e.message }), true); return; }
      (commitMep || A.commit)(made.op, { label: name, verb: t('model.verb.placed') });
      read();
      if (!Q.eqs.some((e) => e.guid === made.unit)) return;   // refused by the layout: the reason is on the status line
      setTimeout(() => A.host.status(IT('mep.eq.done.inline', { name })), 0);
    } else A.commit(placeEquipment({ storey: levelGuid(), kind: Q.kind, values: vals, x: p[0], y: p[1], z: Q.z, rot: Q.rot, tag: Q.tag, name }), { label: name, verb: t('model.verb.placed') });
    // the next one gets the next number when the tag ends in one (AHU-1 → AHU-2)
    const m = /^(.*?)(\d+)$/.exec(Q.tag);
    if (m) Q.tag = m[1] + (Number(m[2]) + 1);
    bindRow();
  }

  // MW.1562: the heat its outdoor air needs, and a note when it states more outdoor air than all the air it moves
  function outdoorAirRows(e, kit) {
    const over = outdoorOverScheduled(e.values), imp = !isMetric(A.units()), q = (lps) => CU.field('airflow', lps, imp) + ' ' + CU.mark('airflow', imp);
    const row = statesOutdoorAir(e.values) ? outdoorAirNow(A.host)?.rows.find((r) => r.key === e.id) : null;
    const line = (cls, attr, text) => kit.rows.push(el('dt', {}, ''), el('dd', { className: cls, [attr]: '' }, text));
    if (row) {
      line('', 'data-mp-eqoa', t('mep.eq.oaheat', { kw: (row.watts / 1000).toFixed(1) }));
      line('bc-sub', 'data-mp-eqoa-designer', t('energy.oa.designer'));
    }
    for (const o of over) line('bc-input-err', 'data-mp-eqoa-over', '⚠ ' + t('mep.eq.' + o.key.toLowerCase() + 'over', { oa: q(o.lps), sched: q(e.values.scheduledFlow) }));
  }

  // ---- MW.1615: the sections of an air handler: what the energy simulation file writes. An empty number takes the default.
  function sectionRows(e, kit, run) {
    if (e.kind !== 'ahu') return;
    const imp = !isMetric(A.units()), v = Object.fromEntries(SECTION_FIELDS.map((f) => [f.key, e.values[f.key] ?? f.d]));
    kit.rows.push(el('dt', { className: 'bc-mp-wide bc-mp-head', 'data-mp-eqsec-head': '' }, UT('epu.sec.title')), el('dd', { className: 'bc-mp-wide' }, ''));
    for (const f of SECTION_FIELDS) {
      if (f.when && !f.when(v)) continue;
      const attr = 'data-mp-eqsec-' + f.key.toLowerCase();
      let label = UT('epu.sec.f.' + f.key.toLowerCase());
      if (f.choices) { kit.field(label, kit.select(f.choices.map((c) => [c, UT('epu.ch.' + f.key.toLowerCase() + '.' + c)]), v[f.key], attr, (x) => run({ values: { [f.key]: x } }))); continue; }
      const pa = /Pa$/.test(f.key), shown = e.values[f.key] === undefined ? '' : pa ? CU.field('airpressure', e.values[f.key], imp) : String(e.values[f.key]);
      if (pa) label = label.replace('(Pa)', '(' + CU.mark('airpressure', imp) + ')');
      const hint = pa ? CU.field('airpressure', f.d, imp) : String(f.d);
      const input = el('input', { type: 'text', inputMode: 'decimal', className: 'bc-input bc-num', size: 8, value: shown, placeholder: hint, [attr]: '', 'aria-label': label });
      input.addEventListener('change', () => {
        const text = input.value.trim().replace(',', '.'), n = text === '' ? '' : pa ? CU.read('airpressure', text, imp) : Number(text);
        if (text !== '' && !(Number.isFinite(n) && n >= f.lo - 1e-9 && n <= f.hi + 1e-9)) { A.host.status(t('mep.err.number'), true); input.value = shown; return; }
        run({ values: { [f.key]: n } });
      });
      kit.field(label, input);
    }
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-eqsec-hint': '' }, UT('epu.sec.hint') + (sectionsOf(e.values).assumed ? ' ' + UT('epu.note.assumed', { unit: e.tag || kindName(e.kind) }) : '')));
  }

  // ---- MW.1587: what a piece gives or takes on a water system: typed outputs (empty: from the room) and pressure drops
  function waterRows(e, kit, meta) {
    const unit = OUTPUT_KINDS.includes(e.kind) && e.kind !== 'manifold', boiler = SOURCE_OUTPUT_KINDS.includes(e.kind);
    if (!unit && !boiler && e.kind !== 'manifold') return;
    const water = e.ports.filter((q) => q.kind === 'pipe').map((q) => q.system);
    if (!water.some((s) => s === 'hhw' || s === 'chw')) return;
    const typed = readOutputs(W(), e.id);
    const box = (key, label, hint) => {
      const shown = typed[key] === null ? '' : String(typed[key]);
      const input = el('input', { type: 'text', inputMode: 'decimal', className: 'bc-input bc-num', size: 8, value: shown, placeholder: hint, 'data-mp-eqwater': key, 'aria-label': label });
      input.addEventListener('change', () => {
        const text = input.value.trim().replace(',', '.'), v = text === '' ? null : Number(text);
        if (v !== null && !(Number.isFinite(v) && v >= 0 && v < 1e8)) { A.host.status(t('mep.err.number'), true); input.value = shown; return; }
        A.commit(setOutputs(e.guid, { [key]: v }), { ...meta, label: HT('hyd.output.label') });
      });
      kit.field(label, input);
    };
    const heats = water.includes('hhw'), cools = water.includes('chw') && e.kind !== 'radiator' && e.kind !== 'convector';
    if (boiler) { if (heats) box('heatW', HT('hyd.output.boiler'), ''); }
    else if (unit) {
      if (heats) box('heatW', HT('hyd.output.heat'), HT('hyd.output.fromroom'));
      if (cools) box('coolW', HT('hyd.output.cool'), HT('hyd.output.fromroom'));
    }
    const d = DROP_DEFAULTS[boiler ? 'source' : e.kind] || DROP_DEFAULTS.other;
    box('dpKpa', HT('hyd.output.drop'), String(d[0]));
    if (e.kind === 'radiator' || e.kind === 'convector') box('valveKpa', HT('hyd.output.valve'), String(d[1]));
    kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub' }, HT('hyd.designer')));
  }

  // ---- MW.1617: room sensors: which room each is in, which rooms each unit serves (read again only when the model has changed) ----
  let SV = null;
  function sensorView() {
    const ed = A.ed();
    if (!ed) return null;
    const stamp = [ed, ed.changes?.length, ed.changes?.[ed.changes.length - 1]];
    if (SV && stamp.every((x, i) => x === SV.stamp[i])) return SV;
    SV = { stamp, sensors: [], findings: [], roomName: new Map() };
    if (!Q.eqs.some((e) => e.kind === 'sensor' || e.kind === 'ahu')) return SV;
    try {
      const g = gatherRooms(ed.W, ed.api, ed.mid, { keep: true }) || {};
      const rooms = { rooms: g.rooms || [], prods: g.prods || new Map() };
      SV.sensors = readSensors(ed.W, ed.api, ed.mid, rooms);
      SV.roomName = new Map(rooms.rooms.map((r) => [r.id, r.name || String(r.id)]));
      const model = readUnitModel(ed.W, ed.api, ed.mid, rooms);
      SV.findings = sensorFindings(model, unitsForEnergy(model));
    } catch (e) { console.error(e); }
    return SV;
  }
  let problemSource = null, problemTimer = null;
  function sensorProblemsSoon() {
    clearTimeout(problemTimer);
    problemTimer = setTimeout(() => {
      try {
        const P = globalThis.ccProblems;
        const any = Q.eqs.some((e) => e.kind === 'sensor' || e.kind === 'ahu');
        if (!P?.source || (!any && !problemSource)) return;
        problemSource ||= P.source({ id: 'bimcraft.mep.sensors', kind: 'check', label: UT('mep.eq.kind.sensor') });
        const guidOf = new Map(Q.eqs.map((e) => [e.id, e.guid]));
        const view = any ? sensorView() : null;
        problemSource.set(sensorProblems(view?.findings || [], { words: UT, guidOf: (id) => guidOf.get(id) }));
      } catch (e) { console.warn('sensor problems', e); }
    }, 500);
  }
  function sensorRows(e, kit) {
    if (e.kind !== 'sensor' && e.kind !== 'ahu') return;
    const view = sensorView(), roomOf = (s) => (s.room === null ? UT('mep.sensor.noroom') : view.roomName.get(s.room));
    const line = (label, attr, text) => kit.rows.push(el('dt', {}, label), el('dd', { [attr]: '' }, text));
    if (e.kind === 'sensor') {
      const s = view?.sensors.find((x) => x.guid === e.guid);
      const units = Q.eqs.filter((x) => x.kind === 'ahu').map((x) => [x.guid, unitName(x)]);
      const meta = { label: kindName(e.kind), verb: t('model.verb.changed'), reselect: () => { read(); const x = Q.eqs.find((y) => y.guid === e.guid); return x ? [A.kb() + x.id] : []; } };
      const now = units.some(([g]) => g === s?.unit) ? s.unit : '';
      kit.field(UT('mep.sensor.controls'), kit.select([['', UT('mep.sensor.none')], ...units], now, 'data-mp-eqsensor-controls', (v) => A.commit(setSensorUnit(e.guid, v || null), meta)));
      if (s) line(UT('mep.sensor.room'), 'data-mp-eqsensor-room', roomOf(s));
      kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub' }, UT('mep.sensor.hint')));
    } else {
      const mine = view?.sensors.filter((x) => x.unit === e.guid) || [];
      line(UT('mep.sensor.onunit'), 'data-mp-eqsensor', mine.length ? mine.map((x) => UT('mep.sensor.onunit.val', { sensor: x.name, room: roomOf(x) })).join('; ') : UT('mep.sensor.onunit.none'));
    }
  }

  // ---- Properties ----
  function props(items, kit) {
    const F = kit.len || L;   // 0.13 MU.3: the picked element's own units
    if (items.length !== 1) return null;
    const e = Q.eqs.find((x) => x.guid === items[0].guid);
    if (!e) return null;
    const meta = { label: kindName(e.kind), verb: t('model.verb.changed'), reselect: () => { read(); const x = Q.eqs.find((y) => y.guid === e.guid); return x ? [A.kb() + x.id] : []; } };
    const run = (ch) => A.commit(changeEquipment(e.guid, ch), meta);
    for (const [key, type] of EQUIPMENT[e.kind].fields) {
      const label = t('mep.eq.f.' + key.toLowerCase());
      if (type === 'len') kit.field(label, kit.lenInput(e.values[key], 'data-mp-eq-' + key, (mm) => run({ values: { [key]: mm } }), { min: 10 }));
      else kit.field(label, kit.select(optionsFor(type, key), e.values[key], 'data-mp-eq-' + key, (v) => run({ values: { [key]: v } })));
    }
    // MW.1247: a unit's scheduled airflow, a diffuser's or grille's own pressure; typed in the model's units, kept in L/s and Pa; empty takes it away
    for (const [key] of OPTIONAL_VALUES[e.kind] || []) {
      const kind = key === 'terminalPa' ? 'airpressure' : 'airflow', min = key === 'terminalPa' || key.startsWith('outdoorAir') ? 0 : 0.001, imp = !isMetric(A.units()), shown = e.values[key] === undefined ? '' : CU.field(kind, e.values[key], imp);
      const label = t('mep.eq.f.' + key.toLowerCase(), { unit: CU.mark(kind, imp) });
      const input = el('input', { type: 'text', inputMode: 'decimal', className: 'bc-input bc-num', size: 8, value: shown, 'data-mp-eqopt': key, 'aria-label': label });
      input.addEventListener('change', () => {
        const text = input.value.trim(), v = text === '' ? '' : CU.read(kind, text, imp);
        if (text !== '' && !(Number.isFinite(v) && v >= min)) { A.host.status(t('mep.err.number'), true); input.value = shown; return; }
        run({ values: { [key]: v } });
      });
      kit.field(label, input);
    }
    sensorRows(e, kit);
    outdoorAirRows(e, kit);
    sectionRows(e, kit, run);
    waterRows(e, kit, meta);
    const tag = el('input', { type: 'text', className: 'bc-input', value: e.tag, 'data-mp-eqtag': '', size: 10 });
    tag.addEventListener('change', () => run({ tag: tag.value.trim().slice(0, 40) }));
    kit.field(t('mep.eq.tag'), tag);
    kit.field('X', kit.lenInput(e.x, 'data-mp-eqx', (mm) => run({ x: mm }), { any: true }));   // i18n-ignore: axis letter
    kit.field('Y', kit.lenInput(e.y, 'data-mp-eqy', (mm) => run({ y: mm }), { any: true }));   // i18n-ignore: axis letter
    kit.field(t('mep.z'), kit.lenInput(e.z, 'data-mp-eqz', (mm) => run({ z: mm }), { any: true }));
    kit.field(t('mep.eq.rot'), kit.button(t('mep.eq.turn'), 'data-mp-eqturn', () => run({ rot: ((e.rot || 0) + 90) % 360 })), el('span', { className: 'bc-sub' }, Math.round(e.rot || 0) + '°'));
    if (unitFrame(e.kind, e.values).ok) {   // MW.1701
      const swap = kit.button(IT('mep.eq.turnround'), 'data-mp-eqswap', () => {
        const op = turnRound(e.guid);
        (commitMep || A.commit)(op, { ...meta, onError: (err, why) => A.host.status(IT(err?.key || 'model.err.failed', { ...(err?.fill || {}), why }), true) });
      });
      swap.title = IT('mep.eq.turnround.hint');
      kit.field(IT('mep.eq.turnround'), swap);
    }
    weightFields(e, kit, run);
    for (const q of e.ports) {
      const open = Q.free.has(e.id + '#' + q.name);
      const size = e.kind === 'oem' ? (q.nominal || (q.shape === 'round' ? 'Ø' + F(q.size) : F(q.size) + ' × ' + F(q.h))) : q.kind === 'pipe' && (q.system === 'refl' || q.system === 'refg') && ACR_MM[q.nominal] ? 'Ø' + ACR_MM[q.nominal] + ' (' + q.nominal + '")' : q.kind === 'pipe' ? (A.units() === 'mm' ? 'DN' + (STEEL[q.nominal]?.[3] ?? '') : q.nominal + '"') : q.shape === 'round' ? 'Ø' + F(q.size) : F(q.size) + ' × ' + F(q.h);   // i18n-ignore: size marks (0.8 SU.888 sx-mep: + the ACR mark)
      kit.rows.push(el('dt', {}, portName(q.name)), el('dd', { className: open ? 'bc-input-err' : 'bc-muted', 'data-mp-eqport': q.name },
        t(open ? 'mep.eq.port.open' : 'mep.eq.port.joined', { size, sys: systemLabel(q.kind, q.system), dir: t('mep.eq.dir.' + q.direction) })));
      // FX.1078: the connection point may name the pipe a run started on it is made of (optional; else the system's usual material)
      if (q.kind === 'pipe' && e.kind !== 'oem') kit.field(portName(q.name) + ' · ' + t('mep.port.mat'), kit.select(materialChoices(t, matName), e.portMats?.[q.name] || '', 'data-mp-eqportmat-' + q.name, (v) => run({ portMats: { ...(e.portMats || {}), [q.name]: v } })));
    }
    kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub' }, t(e.kind === 'oem' ? 'mep.oem.asplaced' : 'mep.eq.generic')));
    const pi = e.kind !== 'oem' ? EQUIPMENT[e.kind].info?.(e.values) : null;   // FX.614: chillers and the heat pump say their typical input and the clearances to keep
    if (pi) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub', 'data-mp-eqplant': '' }, t('mep.eq.plantinfo', { input: pi.inputKw, sides: F(pi.clear.sides), ends: F(pi.clear.ends), top: F(pi.clear.top) })));
    if (e.kind === 'manifold') { zoneRows(e, kit, meta); UFH?.manifoldRows(e, kit, meta); }   // FX.889: underfloor heating (mep/ufh-ui.js)
    replaceRows(e, kit, meta);
    return { title: (e.tag ? e.tag + ' ' : '') + kindName(e.kind) };
  }

  // ---- MW.1241: dry, fill and curb weight, and the operating weight under them (kg in the file; lb at the field in an inch model) ----
  function weightFields(e, kit, run) {
    const imp = !isMetric(A.units()), unit = t(imp ? 'mep.wt.unit.lb' : 'mep.wt.unit.kg'), o = operating(e);
    for (const k of WEIGHT_KEYS) {
      const label = t('mep.wt.f.' + k, { unit });
      const shown = o[k] === null ? '' : String(inUnit(o[k], imp));
      const input = el('input', { type: 'text', inputMode: 'decimal', className: 'bc-input bc-num', size: 8, value: shown, 'data-mp-eqwt': k, 'aria-label': label });
      input.addEventListener('change', () => {
        const kg = parseWeight(input.value, imp);
        if (kg === undefined) { A.host.status(t('mep.wt.bad', { unit }), true); input.value = shown; return; }
        if (kg !== o[k]) run({ weights: { [k]: kg } });
      });
      kit.field(label, input);
    }
    const words = o.total === null ? t('mep.wt.op.missing', { what: missingWords(t, o.missing) }) : t('mep.wt.op', { n: showWeight(o.total, imp), unit });
    kit.rows.push(el('dt', {}, ''), el('dd', { className: o.total === null ? 'bc-sub' : '', 'data-mp-eqwtop': '' }, words));
  }

  // ---- 0.14: the manifold's zone (mep/manifold.js): the generator to its inlet pair, one flow and one return to each radiator ----
  function zoneRows(e, kit, meta) {
    let rads = [], gens = [];
    try { rads = radiatorsFor(W(), e.guid); gens = generatorsFor(W(), e.guid); } catch (err) { console.error(err); return; }
    const name = (x) => (x.tag ? x.tag + ' ' : '') + kindName(x.kind) + ' (' + L(x.x) + ', ' + L(x.y) + ')';   // i18n-ignore: a place
    kit.rows.push(el('dt', {}, t('mep.mf.title')), el('dd', { className: 'bc-sub' }, t(rads.length || gens.length ? 'mep.mf.note' : 'mep.mf.none')));
    if (!rads.length && !gens.length) return;
    const gen = el('select', { className: 'bc-input', 'data-mp-mfgen': '' }, el('option', { value: '' }, t('mep.mf.nogen')), ...gens.map((x, i) => el('option', { value: x.guid, selected: i === 0 }, name(x))));
    kit.field(t('mep.mf.gen'), gen);
    const boxes = rads.map((x) => { const cb = el('input', { type: 'checkbox', value: x.guid, 'data-mp-mfrad': '' }); cb.checked = true; return cb; });
    rads.forEach((x, i) => kit.rows.push(el('dt', {}, i ? '' : t('mep.mf.rads')), el('dd', {}, el('label', {}, boxes[i], ' ', name(x)))));
    let z = 40;
    kit.field(t('mep.mf.z'), kit.lenInput(z, 'data-mp-mfz', (mm) => { z = mm; }, { any: true }));
    const out = el('p', { className: 'bc-input-err', role: 'alert', 'data-mp-mferr': '' });
    const go = kit.button(t('mep.mf.go'), 'data-mp-mfgo', () => {
      out.textContent = '';
      let plan;
      try { plan = planManifold(W(), { manifold: e.guid, storeyGuid: levelGuidOf(e.storey), radiators: boxes.filter((b) => b.checked).map((b) => b.value), generator: gen.value || null, z }); }
      catch (err) { out.textContent = t(err.key || 'model.err.failed', { ...(err.fill || {}), why: err.message }); return; }
      if (!plan.specs.length) { out.textContent = t('mep.mf.err.nothing'); return; }
      A.commit(connectManifold(plan, e.guid), { ...meta, label: t('mep.mf.title') });
      A.host.status(t('mep.mf.done', { n: plan.pairs.length, mains: plan.mains, outlets: plan.outlets }) + (plan.failed.length ? ' ' + t('mep.mf.failed', { n: plan.failed.length }) : ''), !!plan.failed.length);
    });
    kit.rows.push(el('dt', {}, ''), el('dd', {}, go, out));
  }

  // ---- 0.12 SU.1813: Replace with a manufacturer's family (a real product), compared first ----
  /** What differs between this piece as placed and a family: swap-check.js compareSides | null. */
  function compareWith(e, fam) {
    try {
      const w = W(), k = w.unitMm, eq = { ...(w.readPset(e.id, 'CadCraft_Equipment') || {}) };
      for (const n of ['Width', 'Depth', 'Height']) if (Number(eq[n]) > 0) eq[n] = Number(eq[n]) * k;
      const cls = String(A.ed().api.GetNameFromTypeCode(A.ed().api.GetLine(A.ed().mid, e.id, false).type) || '');
      return compareSides(describePlaced({ cls, equipment: eq, ports: readPorts(w).filter((q) => q.owner === e.id) }), describeFamily(fam));
    } catch (err) { console.error(err); return null; }
  }
  function replaceRows(e, kit, meta) {
    const fams = modelFamilies().filter((f) => f.role === 'equipment' && !(e.kind === 'oem' && e.values?.family === f.id));
    const sel = el('select', { className: 'bc-input', 'data-mp-eqreplace': '' }, el('option', { value: '' }, t(fams.length ? 'mep.replace.pick' : 'mep.replace.none')),
      ...fams.map((f) => el('option', { value: f.id, selected: Q.replacePick === f.id && Q.replaceFor === e.guid }, f.name + (f.maker ? ' (' + f.maker + ')' : ''))));
    sel.disabled = !fams.length;
    const out = el('div', { 'data-mp-eqcompare': '' });
    const go = kit.button(t('mep.replace.go'), 'data-mp-eqreplacego', () => {
      const fam = familyById(sel.value);
      if (!fam) return;
      Q.replacePick = ''; Q.replaceFor = '';
      A.commit(changeEquipment(e.guid, { kind: 'oem', values: { family: fam.id }, name: fam.name }), { ...meta, label: t('mep.replace.title') });
      A.host.status(t('mep.replace.done', { from: (e.tag ? e.tag + ' ' : '') + kindName(e.kind), to: fam.name }));
    });
    go.disabled = true;
    const show = () => {
      Q.replacePick = sel.value; Q.replaceFor = e.guid;
      const fam = familyById(sel.value);
      go.disabled = !fam;
      if (!fam) { out.replaceChildren(); return; }
      const chk = compareWith(e, fam);
      const fill = (d) => ({ ...d.fill, ...(d.fill.dim ? { dim: t('swapcheck.dim.' + d.fill.dim) } : {}), ...(d.fill.group ? { name: t('swapcheck.' + d.fill.group) + ' ' + d.fill.name } : {}) });
      out.replaceChildren(!chk ? null : chk.ok ? el('p', { className: 'bc-muted', 'data-lib-swapcheck': 'same' }, t('swapcheck.same', { name: kindName(e.kind) }))
        : el('div', { 'data-lib-swapcheck': chk.stop ? 'stop' : 'check' }, el('ul', { className: 'bc-lib-swapcheck-list' }, chk.diffs.map((d) => el('li', { className: d.level === 'stop' ? 'bc-input-err' : '', 'data-swapcheck': d.what }, t(d.key, fill(d))))),
          chk.stop ? el('p', { className: 'bc-input-err', role: 'alert' }, t('swapcheck.stop')) : null));
    };
    sel.addEventListener('change', show);
    kit.field(t('mep.replace.title'), sel, go);
    kit.rows.push(el('dt', {}, ''), el('dd', {}, out));
    if (sel.value) show();
  }

  // ---- the Connections check ----
  function check() {
    if (!A.ed()) return;
    const res = checkConnections(W());
    Q.issues = res;
    showIssues();
  }
  function issueText(i) {
    const f = { ...i.fill };
    if (f.kind && EQUIPMENT[f.kind]) { f.kind = kindName(f.kind); f.name = i.fill.tag ? f.kind + ' ' + i.fill.tag : f.kind; }
    else if (f.kind === 'pipe' || f.kind === 'duct') f.kind = t(f.kind === 'pipe' ? 'mep.run.pipe' : 'mep.run.duct');
    if (i.code === 'system') { const k = i.fill.kind || (PIPE_SYSTEMS[f.a] ? 'pipe' : 'duct'); f.a = systemLabel(k, f.a); f.b = systemLabel(k, f.b); }
    if (i.code === 'kind') { f.a = t('mep.kind.' + f.a); f.b = t('mep.kind.' + f.b); }
    if (f.system) f.system = systemLabel(i.fill.kind === 'duct' ? 'duct' : 'pipe', f.system);
    if (f.port) f.port = portName(f.port);
    if (i.code === 'spec-fitting' || i.code === 'spec-length') f.what = t('mep.fit.' + i.fill.what);   // 0.9.1
    if (f.end) f.end = t('mep.chk.end.' + f.end);
    if (i.code === 'loose') f.kinds = looseKinds(i.fill.kinds);
    if (i.code === 'mat-change') { f.a = plainMatName(f.a); f.b = plainMatName(f.b); }   // MW.1240
    if (i.code === 'design-fall') { f.slope = fmtSlope(f.slope, A.units()); f.design = fmtSlope(f.design, A.units()); if (f.min != null) f.min = fmtSlope(f.min, A.units()); }
    if (i.code === 'flex-long') { f.len = fmtLen(f.len, A.units()); f.max = fmtLen(f.max, A.units()); }
    return t(i.key, f);
  }
  const plainMatName = (m) => { const sp = specOfMaterial(m); return sp ? sp.name : isSpecMaterial(m) ? t('mep.spec.gone') : t('mep.mat.' + m); };   // MW.1240
  const looseKinds = (k) => Object.entries(k || {}).map(([n, c]) => t('mep.loose.kind.' + n.toLowerCase()) + ' ×' + c).join(', ');
  function showIssues() {
    const box = A.root.querySelector('[data-mep-issues]');
    if (!box) return;
    const res = Q.issues;
    if (!res) { box.hidden = true; return; }
    const levelName = (st) => A.S.data.levels.find((l) => l.id === st)?.name || '';
    const list = el('ol', { className: 'bc-mep-issues' }, ...res.issues.slice(0, 200).map((i) => {
      const b = el('button', { type: 'button', className: 'btn-link-cc', 'data-mep-issue': i.code }, issueText(i));
      b.addEventListener('click', () => { if (i.storey && i.storey !== A.S.level) A.host.status(t('mep.chk.onlevel', { level: levelName(i.storey) })); A.host.select((i.ids || []).filter((x) => x != null).map((x) => A.kb() + x)); });
      return el('li', { className: i.level === 'error' ? 'bc-input-err' : '' }, b);
    }));
    const close = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mep-issues-close': '' }, t('mep.chk.close'));
    close.addEventListener('click', () => { Q.issues = null; showIssues(); });
    const lo = res.issues.find((i) => i.code === 'loose');
    let ask = null;
    if (lo) {
      if (Q.looseAsk) {
        const ok = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mep-loose-ok': '' }, t('mep.loose.ok'));
        const no = el('button', { type: 'button', className: 'btn-link-cc', 'data-mep-loose-cancel': '' }, t('mep.loose.cancel'));
        no.addEventListener('click', () => { Q.looseAsk = false; showIssues(); });
        ok.addEventListener('click', () => {
          Q.looseAsk = false;
          A.commit(removeLoose(lo.ids.slice()), { label: t('mep.loose.title'), verb: t('mep.loose.verb') });
          A.host.status(t('mep.loose.done', { n: lo.fill.n }));
        });
        ask = el('span', { 'data-mep-loose-ask': '' }, t('mep.loose.ask', { n: lo.fill.n, kinds: looseKinds(lo.fill.kinds) }) + ' ', ok, no);
      } else {
        const rm = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mep-loose-remove': '' }, t('mep.loose.title'));
        rm.addEventListener('click', () => { Q.looseAsk = true; showIssues(); });
        ask = rm;
      }
    }
    box.replaceChildren(el('span', { className: 'bc-sub', 'data-mep-issues-sum': '' }, res.issues.length ? t('mep.chk.sum', { e: res.counts.error, w: res.counts.warn, c: res.connections }) : t('mep.chk.none', { c: res.connections })), list, ...(res.matChanges ? [el('span', { className: 'bc-sub', 'data-mep-matchanges': '' }, t('mep.chk.matchanges', { n: res.matChanges }))] : []), ...(res.indirect ? [el('span', { className: 'bc-sub', 'data-mep-indirect': '' }, t('mep.chk.indirect', { n: res.indirect }))] : []), ...(ask ? [ask] : []), close, el('span', { className: 'bc-sub' }, t('mep.chk.aid')));
    box.hidden = false;
  }

  A = modelUi.extend({
    tools: ['equip'],
    hint: () => 'mep.hint.equip',
    typed: () => false,
    classes: /^Ifc(UnitaryEquipment|Fan|Pump|Boiler|Chiller|AirTerminalBox|AirTerminal|Tank|SpaceHeater|EnergyConversionDevice|FlowMovingDevice|FlowStorageDevice|FlowTerminal|Sensor|DistributionControlElement)$/,
    move(p, e) { if (A.S.tool === 'equip') { Q.hover = A.snapFrom(p, e, null).p; Q.raw = p; Q.alt = !!e?.altKey; } },
    click(p, e) { if (A.S.tool === 'equip' && !F.click(A, p)) place(A.snapFrom(p, e, null).p, p, !!e?.altKey); },
    key(e, low) { if (A.S.tool === 'equip' && low === 'r') { Q.rot = (Q.rot + 90) % 360; A.drawOverlay(); return true; } return false; },
    escape() { if (!F.armed) return false; F.close(); bindRow(); return true; },
    toolChanged(name) { Q.hover = null; if (name !== 'equip') F.close(); bindRow(); },
    refresh() { read(); bindRow(); if (Q.issues) check(); sensorProblemsSoon(); },
    settled() { for (const n of takeMepNotes()) A.host.status(t(n.key, n.fill), n.key === 'mep.move.open'); },   // FX.813: what a move of equipment did to its ducts
    ownKeys(set, k) { for (const e of Q.eqs) set.add(k + e.id); },
    snapCtx(ctx) { ctx.points = [...(ctx.points || []), ...here().flatMap((e) => e.ports.map((q) => [q.at[0], q.at[1]]))]; },
    scene,
    overlay(o) {
      if (A.S.tool === 'equip' && F.armed) { F.overlay(o); return; }
      if (A.S.tool !== 'equip' || !Q.hover) return;
      let b = ghost();
      if (!b) { o.hud = { p: Q.hover, text: t('mep.eq.err.fit') }; return; }
      // MW.1701: over a run the ghost snaps onto it, turned along the leg, with the two cuts marked
      const hit = !Q.alt && Q.raw ? onRun(Q.raw, Q.values) : null;
      let x = Q.hover[0], y = Q.hover[1], rot = Q.rot, note = '';
      if (hit?.plan) {
        ({ x, y, rot } = hit.plan.unit);
        b = buildEquipment(Q.kind, hit.plan.unit.values).built;
        const [c1, c2] = hit.plan.gap, l = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) || 1, n = [-(c2[1] - c1[1]) / l, (c2[0] - c1[0]) / l], k = Math.max(150, pxMm());
        for (const c of [c1, c2]) o.lines.push([c[0] - n[0] * k, c[1] - n[1] * k, c[0] + n[0] * k, c[1] + n[1] * k]);
        note = IT('mep.eq.hud.inline', { name: kindName(Q.kind) });
      } else if (hit?.error) note = IT(hit.error.key, hit.error.fill);
      const g = outline(b, x, y, rot);
      o.lines.push(...g.lines);
      for (const a of g.arcs) for (let i = 0; i < 24; i++) { const a0 = 2 * Math.PI * i / 24, a1 = 2 * Math.PI * (i + 1) / 24; o.lines.push([a.c[0] + a.r * Math.cos(a0), a.c[1] + a.r * Math.sin(a0), a.c[0] + a.r * Math.cos(a1), a.c[1] + a.r * Math.sin(a1)]); }
      for (const q of b.ports) o.points.push(turn(q.at, rot, x, y));
      o.hud = { p: Q.hover, text: note || kindName(Q.kind) + '\n' + t('mep.hud.z', { z: L(Q.z) }) + ' · ' + Math.round(Q.rot) + '°' };
    },
    pick(key) { const e = Q.eqs.find((x) => A.kb() + x.id === key); return e ? { kind: 'mepeq', guid: e.guid, label: kindName(e.kind) } : null; },
    props,
    remove(items) { return removeEquipment([...new Set(items.map((x) => x.guid))]); },
  });
  const btn = A.root.querySelector('[data-mep-check]');
  if (btn && !btn.dataset.bound) { btn.dataset.bound = '1'; btn.addEventListener('click', () => { const m = btn.closest('details'); if (m) m.open = false; check(); }); }
  read(); bindRow(); sensorProblemsSoon();
  /** FX.1078: every port of this kind on the level, free or not: [{ eq, port, free }] (the 3D pipe tool snaps to them). */
  const ports3d = (kind) => here().flatMap((e) => e.ports.filter((q) => !kind || q.kind === kind).map((q) => ({ eq: e, port: q, free: Q.free.has(e.id + '#' + q.name) })));
  const api = { state: Q, portSnap, ports3d, fan, markOf, portWords, check, read, npsOd };
  if (typeof window !== 'undefined') window.bimcraftMepEq = { ...api, api: A };   // for tests
  return api;
}
