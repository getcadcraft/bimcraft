/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/equip-ui.js — MEP equipment on the plan and the Connections check (0.7 LC.9 items 2–3, session `mep-07`), through
 * model-ui.js `extend()`; mep-ui.js mounts it.
 *   Equipment  [data-mtool="equip"]  pick a kind and type its sizes in the bar ([data-eq-kind], [data-eq-fields], [data-eq-z],
 *              [data-eq-tag]); its footprint follows the pointer, R turns it 90°, a click places it (one undo step). Generic
 *              shapes sized by typed values, no maker's data: "a drafting and coordination aid, sized by an engineer".
 *   On the plan: each piece's footprint, its ports as small circles (an open port drawn in the warning colour); pick it to see
 *   and change its sizes, place, turn and tag in Properties; Delete removes it (runs fixed to it stay, the check lists them).
 *   Check connections  [data-mep-check]  the list ([data-mep-issues]): open ports and run ends, size, kind and system
 *              mismatches, runs with no source, ends fixed to a port that is gone; a line selects what it names.
 * Pipe and Duct (mep-ui.js) snap to these ports: portSnap(p, kind, tol) below.
 */
import { EQUIPMENT, EQUIPMENT_KINDS, equipmentDefaults, equipmentValues, buildEquipment, portsAt, readEquipment, placeEquipment, changeEquipment, removeEquipment, npsOd } from './equipment.js';
import { checkConnections } from './connections.js';
import { materialChoices } from './port-material.js';   // FX.1078
import { fanPorts, hitFan, tickOf } from './port-fan.js';   // FX.1078: ports on one spot are drawn apart on the plan
import { specOfMaterial, isSpecMaterial } from './pipe-specs.js';
import { removeLoose } from './loose-fittings.js';   // MW.533
import { radiatorsFor, generatorsFor, planManifold, connectManifold } from './manifold.js';
import { readPorts } from './ports.js';
import { PIPE_SYSTEMS, DUCT_SYSTEMS, systemLabel, takeMepNotes } from '../mep-model.js';
import { STEEL } from './tables.js';
import { ModelWriter } from '../model-write.js';
import { fmtLen, parseLen, isMetric } from '../model-units.js';
import { el } from '../ui-util.js';
import { ACR_MM } from './tables-acr.js';   // 0.8 SU.888 (sx-mep): refrigerant ports are ACR tube, named by OD
import { modelFamilies, familyById } from './oem-families.js';   // 0.9.1 #1499: a manufacturer's family placed as equipment (mep/equip-more.js kind 'oem')
import { describePlaced, describeFamily, compareSides } from '../swap-check.js';   // 0.12 SU.1813: Replace with a real product

const D2R = Math.PI / 180;

export function mountEquipment(modelUi, { underfloor: UFH = null } = {}) {
  const Q = { eqs: [], free: new Set(), kind: 'pump', values: {}, z: 0, tag: '', rot: 0, hover: null, issues: null };
  Q.values = equipmentDefaults(Q.kind);
  let A = null;
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const levelGuid = () => A.S.data.levels.find((l) => l.id === A.S.level)?.guid;
  const levelGuidOf = (id) => A.S.data.levels.find((l) => l.id === id)?.guid || levelGuid();
  const kindName = (k) => t('mep.eq.kind.' + k);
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
      kSel.addEventListener('change', () => { Q.kind = kSel.value; Q.values = equipmentDefaults(Q.kind); Q.tag = ''; Q.z = EQUIPMENT[Q.kind].z ?? (['diffuser', 'grille'].includes(Q.kind) ? 2700 : 0); bindRow(); A.drawOverlay(); });
      const z = q('[data-eq-z]');
      z?.addEventListener('change', () => { const mm = parseLen(z.value, A.units()); if (Number.isFinite(mm)) Q.z = mm; else A.host.status(t('model.err.length'), true); bindRow(); });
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
          input.addEventListener('change', () => { const mm = parseLen(input.value, A.units()); if (Number.isFinite(mm) && mm >= 10) Q.values[key] = mm; else A.host.status(t('model.err.length'), true); input.value = L(Q.values[key]); A.drawOverlay(); });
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
  function place(p) {
    let vals;
    try { vals = equipmentValues(Q.kind, Q.values); } catch (e) { A.host.status(t(e.key || 'mep.eq.err.value', { what: t('mep.eq.f.' + String(e.fill?.what || '').toLowerCase()) }), true); return; }
    try { buildEquipment(Q.kind, vals); } catch (e) { A.host.status(t(e.key || 'mep.eq.err.fit'), true); return; }
    const name = Q.kind === 'oem' ? modelFamilies().find((f) => f.id === vals.family)?.name || kindName(Q.kind) : kindName(Q.kind);   // 0.9.1: a family is placed under its own name
    A.commit(placeEquipment({ storey: levelGuid(), kind: Q.kind, values: vals, x: p[0], y: p[1], z: Q.z, rot: Q.rot, tag: Q.tag, name }), { label: name, verb: t('model.verb.placed') });
    // the next one gets the next number when the tag ends in one (AHU-1 → AHU-2)
    const m = /^(.*?)(\d+)$/.exec(Q.tag);
    if (m) Q.tag = m[1] + (Number(m[2]) + 1);
    bindRow();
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
    const tag = el('input', { type: 'text', className: 'bc-input', value: e.tag, 'data-mp-eqtag': '', size: 10 });
    tag.addEventListener('change', () => run({ tag: tag.value.trim().slice(0, 40) }));
    kit.field(t('mep.eq.tag'), tag);
    kit.field('X', kit.lenInput(e.x, 'data-mp-eqx', (mm) => run({ x: mm }), { any: true }));   // i18n-ignore: axis letter
    kit.field('Y', kit.lenInput(e.y, 'data-mp-eqy', (mm) => run({ y: mm }), { any: true }));   // i18n-ignore: axis letter
    kit.field(t('mep.z'), kit.lenInput(e.z, 'data-mp-eqz', (mm) => run({ z: mm }), { any: true }));
    kit.field(t('mep.eq.rot'), kit.button(t('mep.eq.turn'), 'data-mp-eqturn', () => run({ rot: ((e.rot || 0) + 90) % 360 })), el('span', { className: 'bc-sub' }, Math.round(e.rot || 0) + '°'));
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
    if (i.code === 'flex-long') { f.len = fmtLen(f.len, A.units()); f.max = fmtLen(f.max, A.units()); }
    return t(i.key, f);
  }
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
    box.replaceChildren(el('span', { className: 'bc-sub', 'data-mep-issues-sum': '' }, res.issues.length ? t('mep.chk.sum', { e: res.counts.error, w: res.counts.warn, c: res.connections }) : t('mep.chk.none', { c: res.connections })), list, ...(ask ? [ask] : []), close, el('span', { className: 'bc-sub' }, t('mep.chk.aid')));
    box.hidden = false;
  }

  A = modelUi.extend({
    tools: ['equip'],
    hint: () => 'mep.hint.equip',
    typed: () => false,
    classes: /^Ifc(UnitaryEquipment|Fan|Pump|Boiler|Chiller|AirTerminalBox|AirTerminal|Tank|SpaceHeater|EnergyConversionDevice|FlowMovingDevice|FlowStorageDevice|FlowTerminal)$/,
    move(p, e) { if (A.S.tool === 'equip') Q.hover = A.snapFrom(p, e, null).p; },
    click(p, e) { if (A.S.tool === 'equip') place(A.snapFrom(p, e, null).p); },
    key(e, low) { if (A.S.tool === 'equip' && low === 'r') { Q.rot = (Q.rot + 90) % 360; A.drawOverlay(); return true; } return false; },
    escape() { return false; },
    toolChanged() { Q.hover = null; bindRow(); },
    refresh() { read(); bindRow(); if (Q.issues) check(); },
    settled() { for (const n of takeMepNotes()) A.host.status(t(n.key, n.fill), n.key === 'mep.move.open'); },   // FX.813: what a move of equipment did to its ducts
    ownKeys(set, k) { for (const e of Q.eqs) set.add(k + e.id); },
    snapCtx(ctx) { ctx.points = [...(ctx.points || []), ...here().flatMap((e) => e.ports.map((q) => [q.at[0], q.at[1]]))]; },
    scene,
    overlay(o) {
      if (A.S.tool !== 'equip' || !Q.hover) return;
      const b = ghost();
      if (!b) { o.hud = { p: Q.hover, text: t('mep.eq.err.fit') }; return; }
      const g = outline(b, Q.hover[0], Q.hover[1], Q.rot);
      o.lines.push(...g.lines);
      for (const a of g.arcs) for (let i = 0; i < 24; i++) { const a0 = 2 * Math.PI * i / 24, a1 = 2 * Math.PI * (i + 1) / 24; o.lines.push([a.c[0] + a.r * Math.cos(a0), a.c[1] + a.r * Math.sin(a0), a.c[0] + a.r * Math.cos(a1), a.c[1] + a.r * Math.sin(a1)]); }
      for (const q of b.ports) o.points.push(turn(q.at, Q.rot, Q.hover[0], Q.hover[1]));
      o.hud = { p: Q.hover, text: kindName(Q.kind) + '\n' + t('mep.hud.z', { z: L(Q.z) }) + ' · ' + Math.round(Q.rot) + '°' };
    },
    pick(key) { const e = Q.eqs.find((x) => A.kb() + x.id === key); return e ? { kind: 'mepeq', guid: e.guid, label: kindName(e.kind) } : null; },
    props,
    remove(items) { return removeEquipment([...new Set(items.map((x) => x.guid))]); },
  });
  const btn = A.root.querySelector('[data-mep-check]');
  if (btn && !btn.dataset.bound) { btn.dataset.bound = '1'; btn.addEventListener('click', () => { const m = btn.closest('details'); if (m) m.open = false; check(); }); }
  read(); bindRow();
  /** FX.1078: every port of this kind on the level, free or not: [{ eq, port, free }] (the 3D pipe tool snaps to them). */
  const ports3d = (kind) => here().flatMap((e) => e.ports.filter((q) => !kind || q.kind === kind).map((q) => ({ eq: e, port: q, free: Q.free.has(e.id + '#' + q.name) })));
  const api = { state: Q, portSnap, ports3d, fan, markOf, portWords, check, read, npsOd };
  if (typeof window !== 'undefined') window.bimcraftMepEq = { ...api, api: A };   // for tests
  return api;
}
