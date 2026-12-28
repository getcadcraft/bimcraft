/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/vrf-ui.js — the VRF parts of "Route other systems automatically" (0.17 MEP.5, suggestion #1559), mounted by
 * route-systems-ui.js in its split / VRF section. Two things:
 *   extras()     what a VRF system needs beyond MEP.4: more outdoor modules and their header, each indoor unit's selector box or
 *                header, the typed combination limits, condensate traps and pumps ([data-rs-…])
 *   selection()  indoor and outdoor unit sizes from the rooms' heating and cooling loads (Daylight tab › Heating and cooling, at the
 *                outdoor design temperatures typed there) and the maker's correction factors typed here; "Place these units" puts the
 *                indoor units in their rooms (one undo step) and ticks them for routing ([data-vrf-…])
 * No maker data: sizes are the generic list or what the person types; limits left empty are not checked.
 */
import { readEquipment } from './equipment.js';
import { placeNetwork, obstaclesFrom, toPlanOf } from './autoroute.js';
import { parseSizes, selectUnits, selectOutdoor } from './vrf.js';
import { CAPACITIES, HVAC } from './hvac.js';
import { ids, val } from '../ifc-util.js';

export const INDOOR_SIZES = '2.0; 2.5; 3.5; 5.0; 7.1';
export const OUTDOOR_SIZES = '22.4; 28.0; 33.5; 40.0; 45.0; 50.0; 56.0; 61.5; 68.0';
const num = (s) => { const v = Number(String(s ?? '').trim().replace(',', '.')); return String(s ?? '').trim() !== '' && Number.isFinite(v) ? v : NaN; };

export function mountVrf({ ctx, S, T, writer, input, select, eqLabel }) {
  const el = ctx.el;
  S.hub = {}; S.mods = new Set(); S.sel = null;
  const choices = (kind, key) => String((HVAC[kind].fields.find((f) => f[0] === key) || [])[1] || '').replace(/^choice:/, '').split(',').map(Number);
  /** The unit size (a field choice) for a capacity: the smallest offered at least as big, else the largest. */
  const fieldSize = (kind, kw) => { const list = choices(kind, 'capacity'), v = list.find((c) => c >= kw - 1e-9) ?? list[list.length - 1]; return CAPACITIES.find((c) => Number(c) === v); };

  /** The combination limits the person typed. */
  function combination() {
    const out = {};
    for (const [k, f] of [['minRatio', 'r1'], ['maxRatio', 'r2'], ['maxUnits', 'r3'], ['minUnit', 'r4'], ['maxUnit', 'r5'], ['maxModules', 'r6']]) { const v = num(S.f[f]); if (Number.isFinite(v)) out[k] = v; }
    return out;
  }
  /** The indoor units ticked, split into those fed straight and those behind a box or header. → { indoors, hubs } */
  function feeds(picked) {
    const by = new Map(), direct = [];
    for (const u of picked) { const h = S.hub[u.eq]; if (!h) direct.push(u); else (by.get(h) || by.set(h, []).get(h)).push(u); }
    return { indoors: direct, hubs: [...by].map(([eq, units]) => ({ eq, units })) };
  }

  function hubSelect(unit, hubs) {
    if (!hubs.length) return null;
    const s = el('select', { className: 'select-cc', 'data-rs-hub': unit, 'aria-label': T('mep.rs.ref.through') }, el('option', { value: '' }, T('mep.rs.ref.straight')), ...hubs.map((h) => el('option', { value: h.guid }, eqLabel(h))));
    if (!hubs.some((h) => h.guid === S.hub[unit])) S.hub[unit] = '';
    s.value = S.hub[unit]; s.addEventListener('change', () => { S.hub[unit] = s.value; });
    return s;
  }

  function extras(eqs) {
    const kids = [];
    const others = eqs.filter((e) => e.kind === 'vrf-outdoor' && e.guid !== S.f.out), headers = eqs.filter((e) => e.kind === 'ref-header');
    if (others.length) {
      kids.push(el('p', { className: 'bc-muted' }, T('mep.rs.ref.modules')));
      for (const e of others) {
        const b = el('input', { type: 'checkbox', 'data-rs-mod': e.guid }); b.checked = S.mods.has(e.guid); b.addEventListener('change', () => { if (b.checked) S.mods.add(e.guid); else S.mods.delete(e.guid); ctx.rerender(); });
        kids.push(el('label', {}, b, ' ', eqLabel(e)));
      }
      if (others.some((e) => S.mods.has(e.guid))) kids.push(headers.length ? select('mh', 'data-rs-mheader', T('mep.rs.ref.mheader'), headers.map((h) => ({ key: h.guid, label: eqLabel(h) }))) : el('p', { className: 'bc-muted' }, T('mep.rs.err.header')));
    }
    kids.push(el('p', { className: 'bc-muted' }, T('mep.rs.ref.combo')));
    kids.push(input('r1', 'data-rs-r1', T('mep.rs.ref.r1')), input('r2', 'data-rs-r2', T('mep.rs.ref.r2')), input('r3', 'data-rs-r3', T('mep.rs.ref.r3')), input('r4', 'data-rs-r4', T('mep.rs.ref.r4')), input('r5', 'data-rs-r5', T('mep.rs.ref.r5')), input('r6', 'data-rs-r6', T('mep.rs.ref.r6')));
    return kids;
  }
  const condensateExtras = () => [select('acc', 'data-rs-acc', T('mep.rs.ref.acc'), ['none', 'trap', 'pump', 'auto'].map((k) => ({ key: k, label: T('mep.rs.ref.acc.' + k) }))), input('rise', 'data-rs-rise', T('mep.rs.ref.rise'))];

  /** The rooms with their box in the axes of their storey: Map(space id → { storey, min, max }). */
  function roomBoxes(w, ent, spaceIds) {
    const coord = ent.ifc.api.GetCoordinationMatrix(ent.model.modelID), kb = ent.model.keyBase || 0;
    const storeys = ids(w.api, w.mid, 'IFCBUILDINGSTOREY').map((id) => ({ id, z: w.storeyWorld(id)[14] })).sort((a, b) => a.z - b.z);
    if (!storeys.length) return new Map();
    const boxes = (s) => new Map(obstaclesFrom(ent.model.batches, ent.model.classOf, toPlanOf(coord, w.storeyWorld(s.id)), { classes: ['IfcSpace'] }).map((b) => [b.id - kb, b]));
    const ref = boxes(storeys[0]), per = new Map(), out = new Map();
    for (const id of spaceIds) {
      const b = ref.get(id);
      if (!b) continue;
      const floor = b.min[2] + storeys[0].z, st = [...storeys].reverse().find((s) => s.z <= floor + 200) || storeys[0];
      if (!per.has(st.id)) per.set(st.id, boxes(st));
      const c = per.get(st.id).get(id);
      if (c) out.set(id, { storey: val(w.api.GetLine(w.mid, st.id, false).GlobalId), min: c.min, max: c.max });
    }
    return out;
  }

  async function choose() {
    const { ENERGY } = await import('../energy-bim-ui.js');
    const sizes = parseSizes(S.f.isizes ?? INDOOR_SIZES), osizes = parseSizes(S.f.osizes ?? OUTDOOR_SIZES);
    S.sel = null;
    if (!ENERGY.rooms?.length) S.selMsg = T('mep.rs.sel.noloads');
    else if (!sizes || !osizes) S.selMsg = T('mep.rs.sel.badsizes');
    else {
      const factors = { cool: num(S.f.fc), heat: num(S.f.fh) };
      const r = selectUnits({ rooms: ENERGY.rooms.map((x) => ({ id: x.id, name: [x.name, x.longName].filter(Boolean).join(' '), cool: x.cool.total, heat: x.heat.total })), sizes, factors });
      const limits = combination();
      const out = selectOutdoor({ indoorKw: r.indoorKw, blockCool: r.blockCool, blockHeat: r.blockHeat, sizes: osizes, factors, limits });
      S.sel = { ...r, out, te: ENERGY.inputs.te, teSummer: ENERGY.inputs.teSummer };
      S.selMsg = '';
    }
    ctx.rerender();
  }

  async function place() {
    const ent = ctx.host(), w = writer();
    if (!ent || !w || !S.sel) return;
    const kind = S.f.ikind || 'split-cassette';
    const boxes = roomBoxes(w, ent, S.sel.rooms.map((r) => r.id));
    const have = readEquipment(w).length;
    const equipment = [], made = [];
    let n = 0, missed = 0;
    for (const r of S.sel.rooms) {
      const b = boxes.get(r.id);
      if (!b) { missed++; continue; }
      for (let i = 0; i < r.units; i++) {
        const guid = val(w.guid()), capacity = fieldSize(kind, r.cool);
        equipment.push({ kind, guid, storey: b.storey, values: { capacity }, x: Math.round(b.min[0] + (b.max[0] - b.min[0]) * (i + 1) / (r.units + 1)), y: Math.round((b.min[1] + b.max[1]) / 2), z: Math.round(b.max[2] - 400), rot: 0, tag: 'IU' + (have + (++n)) });
        made.push({ guid, kw: r.cool });
      }
    }
    if (!equipment.length) { S.selMsg = T('mep.rs.sel.noroom'); ctx.rerender(); return; }
    try {
      await ctx.apply(placeNetwork([], [], equipment), T('mep.rs.sel.undo'));
      for (const m of made) { S.picked.add(m.guid); S.cap[m.guid] = String(m.kw); }
      S.selMsg = T('mep.rs.sel.placed', { n: equipment.length }) + (missed ? ' ' + T('mep.rs.sel.missed', { n: missed }) : '');
    } catch (e) { S.selMsg = T(e.key || 'mep.rs.err.fail'); if (!e.key) ctx.status(String(e.message || e), true); }
    ctx.rerender();
  }

  function selection() {
    if (S.f.isizes === undefined) S.f.isizes = INDOOR_SIZES;
    if (S.f.osizes === undefined) S.f.osizes = OUTDOOR_SIZES;
    const kids = [el('h4', { className: 'bc-sub' }, T('mep.rs.sel.title')), el('p', { className: 'bc-muted' }, T('mep.rs.sel.intro'))];
    kids.push(input('isizes', 'data-vrf-isizes', T('mep.rs.sel.isizes'), 24), input('osizes', 'data-vrf-osizes', T('mep.rs.sel.osizes'), 24), input('fc', 'data-vrf-fc', T('mep.rs.sel.fc')), input('fh', 'data-vrf-fh', T('mep.rs.sel.fh')),
      select('ikind', 'data-vrf-kind', T('mep.rs.sel.kind'), ['split-cassette', 'split-ducted', 'split-wall'].map((k) => ({ key: k, label: T('mep.eq.kind.' + k) }))));
    const btn = (attr, label, fn) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', onClick: () => { fn(); } }, label);
    kids.push(el('div', { className: 'bc-find-row' }, btn('data-vrf-choose', T('mep.rs.sel.choose'), choose), S.sel && S.sel.rooms.length ? btn('data-vrf-place', T('mep.rs.sel.place'), place) : null));
    if (S.sel) {
      kids.push(el('p', { className: 'bc-muted', 'data-vrf-design': '' }, T('mep.rs.sel.design', { w: S.sel.te, s: S.sel.teSummer })));
      for (const r of S.sel.rooms) kids.push(el('p', { className: 'bc-muted', 'data-vrf-room': r.id }, T('mep.rs.sel.room', { room: r.name, c: r.needCool, h: r.needHeat, n: r.units, kw: r.cool }) + (r.short ? ' ' + T('mep.rs.sel.short.' + r.short) : '')));
      const o = S.sel.out;
      kids.push(el('p', { className: 'bc-muted', 'data-vrf-outdoor': '' }, o ? T('mep.rs.sel.out', { n: o.modules, kw: o.cool, r: o.ratio, c: S.sel.blockCool, h: S.sel.blockHeat }) : T('mep.rs.sel.noout')));
    }
    if (S.selMsg) kids.push(el('p', { className: 'bc-muted', 'data-vrf-msg': '' }, S.selMsg));
    return kids;
  }
  return { combination, feeds, hubSelect, extras, condensateExtras, selection, choose, place };
}
