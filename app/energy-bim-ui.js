/* SPDX-License-Identifier: Apache-2.0 */
/**
 * energy-bim-ui.js — the Heating and cooling section of BimCraft's Daylight tab (0.7 LC.20 item 7, session bim-ops): each
 * room's heat loss, a degree-day year and a cooling peak (energy-bim.js), every input shown and changeable, every element's
 * area, U-value, R-value (with the layer-by-layer working and heat-flow case where layers give it) and where the U came from,
 * and the same as a CSV. A design aid, not a compliance calculation: the section says so.
 * Inputs and typed conductivities are this browser's (localStorage `bimcraft.energy`); a typed U-value (or R-value, as U = 1 / R) is written into the
 * IFC (Pset_<Class>Common.ThermalTransmittance, one undo step) — only when the host passes afterEdit (else read-only, said).
 *
 *   energySection(host, ctx) → element      ctx = the Daylight tab's: { gathered(), render(), busy(on) }
 *   ENERGY — { inputs, lambdas, e, u, rooms, room, open, how }
 */
import { el } from './ui-util.js';
import { getDisplayUnits, localizeQuantities, fmtM2, areaMark, isMetric } from './model-units.js';   // GH.3-A: results in the picked unit
const Q = (s) => localizeQuantities(s, getDisplayUnits());
import { t } from './i18n.js';
import { UT } from './energy-units-strings.js';   // MW.1616
import { INPUTS, gatherEnergy, uValues, loads, uOp, uOps, readRoomInputs, roomInputsOp, uFromR, R_IP, R_LIMITS, elementsCsv, degreeDaysCsv } from './energy-bim.js';
import { siteOf } from './daylight-bim-sky.js';
import { gatherRooms } from './daylight-bim.js';
import { val } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { SKY, autoSun, sunSetup } from './daylight-bim-sky-ui.js';
import { shellContext, shellRoom } from './energy-shell.js';   // 0.16: the drawn energy shell
import { shellSwitch, setShellSource, pickShellRoom, onShellPick, SHELL } from './energy-shell-ui.js';
import { linkShell, linkEnergy } from './energy-link.js';
import { scaleBy } from './scale-color.js';
import { hvacFlowSection } from './hvac-flow-ui.js';   // FX.1354
import { linkedNow, linkSection } from './energy-link-ui.js';
import { linkWorked } from './energy-link.js';   // 0.16: the loads of linked models' rooms
import { pickLinks } from './link-source.js';
import { roomCheck, roomCheckBlock } from './room-check-ui.js';   // MW.1473
import { ids } from './ifc-util.js';
import { readEquipment } from './mep/equipment.js';   // MW.1562
import { outdoorAirHeat, statesOutdoorAir, UNIT_KINDS } from './mep/unit-air.js';

const KEY = 'bimcraft.energy';
const LIM = { ti: [5, 35], te: [-50, 25], tg: [-10, 25], ach: [0, 20], dd: [0, 15000], teSummer: [10, 55], tiCool: [15, 35], perPerson: [0, 500], wPerson: [0, 300], wLights: [0, 50], wEquip: [0, 200], lightsToCeiling: [0, 0.5] };
const WORD = { ti: 'ti', te: 'te', tg: 'tg', ach: 'ach', dd: 'dd', teSummer: 'te-summer', tiCool: 'ti-cool', perPerson: 'per-person', wPerson: 'w-person', wLights: 'w-lights', wEquip: 'w-equip', lightsToCeiling: 'lights-ceiling' };
export const ENERGY = { includeLinked: true, own: null, inputs: null, lambdas: {}, e: null, u: null, rooms: null, room: null, open: false, from: null, how: new Set() };
function load() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { o = null; }
  const I = {};
  for (const k of Object.keys(LIM)) { const x = Number(o?.inputs?.[k]); I[k] = Number.isFinite(x) && x >= LIM[k][0] && x <= LIM[k][1] ? x : INPUTS[k]; }
  const lam = {};
  for (const [k, v] of Object.entries(o?.lambdas || {})) if (Number(v) > 0 && Number(v) < 500 && k.length < 120) lam[k] = Number(v);
  return { I, lam, from: typeof o?.from === 'string' ? o.from.slice(0, 300) : '', linked: o?.linked !== false };
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ inputs: ENERGY.inputs, lambdas: ENERGY.lambdas, from: ENERGY.inputsFrom || '', linked: ENERGY.includeLinked })); } catch { /* private window */ } };
const W0 = (x) => Math.round(x).toLocaleString('en-US').replace(/,/g, ' ');   // whole watts, thin grouping (i18n-ignore: a number format)

const ensureInputs = () => { if (!ENERGY.inputs) { const l = load(); ENERGY.inputs = l.I; ENERGY.lambdas = l.lam; ENERGY.inputsFrom = l.from; ENERGY.includeLinked = l.linked; } };
/** MW.1562: the units' outdoor air in the open model, at the design temperatures the loads use (mep/unit-air.js outdoorAirHeat), or null when no unit states any. */
export function outdoorAirNow(host) {
  const e = host.editor();
  if (!e) return null;
  try {
    ensureInputs();
    const w = new ModelWriter(host.W, e.api, e.mid);
    const units = readEquipment(w).filter((x) => UNIT_KINDS.includes(x.kind) && statesOutdoorAir(x.values)).map((x) => ({ key: x.id, storey: x.storey, ...x.values }));
    if (!units.length) return null;
    const P = { ...INPUTS, ...ENERGY.inputs }, spaces = ids(e.api, e.mid, 'IFCSPACE');
    const own = spaces.length ? readRoomInputs(w, spaces) : new Map(), level = w.storeyOf();   // contained …
    for (const rid of ids(e.api, e.mid, 'IFCRELAGGREGATES')) { const r = e.api.GetLine(e.mid, rid, false); for (const h of r.RelatedObjects || []) if (!level.has(h.value)) level.set(h.value, r.RelatingObject?.value ?? null); }   // … and, for spaces, aggregated
    const rooms = spaces.map((id) => ({ storey: level.get(id) ?? null, ti: own.get(id)?.ti ?? P.ti, ach: own.get(id)?.ach ?? P.ach }));
    return outdoorAirHeat({ units, rooms, ti: P.ti, te: P.te });
  } catch (x) { console.error(x); return null; }
}
/** MW.1562: the building's heating with the outdoor air at units: the line, the plant total, the double counting note and the sentence on values. */
function outdoorAirBlock(host, roomHeat) {
  const oa = outdoorAirNow(host);
  if (!oa) return [];
  return [el('p', { 'data-energy-oa': '' }, t('energy.oa.line', { w: W0(oa.total), kw: (oa.total / 1000).toFixed(1) })),
    el('p', { 'data-energy-plant': '' }, t('energy.oa.plant', { w: W0(roomHeat + oa.total), kw: ((roomHeat + oa.total) / 1000).toFixed(1) })),
    ...(oa.doubleCount ? [el('p', { className: 'bc-input-err', 'data-energy-oa-twice': '' }, '⚠ ' + t('energy.oa.twice'))] : []),
    el('p', { className: 'bc-muted', 'data-energy-oa-designer': '' }, t('energy.oa.designer'))];
}
/** 0.16: the linked models' rooms with their loads, from the project inputs and this model's own overrides (energy-link-ui.js). */
export function linkedLoadsNow(host) { ensureInputs(); return linkedNow(host, { inputs: ENERGY.inputs, lambdas: ENERGY.lambdas, include: ENERGY.includeLinked, sun: sunSetup(host, ENERGY.glazed) }); }
/** 0.16: what "Show the shell" draws: the open model's rooms as last worked out, and the linked rooms read so far. */
function shellSource(host) {
  const north = () => { const e = host.editor(); try { const site = e && siteOf(e.api, e.mid); return site?.north ? Math.atan2(-site.north[0], site.north[1]) * 180 / Math.PI : 0; } catch { return 0; } };
  const ownNow = () => { const e = host.editor(); if (e) dropStale(e); return !!(e && ENERGY.e && ENERGY.rooms && ENERGY.prods); };
  const sign = () => {
    const e = host.editor();
    if (!e) return '';
    const own = ownNow(), links = ENERGY.includeLinked ? pickLinks('links') : [];
    if (!own && !links.length) return '';
    return JSON.stringify([e.mid, own ? e.changes.length + ':' + ENERGY.rooms.length + ':' + ENERGY.shellRun : '', links.map((l) => [l.id, l.w.mid, l.m, linkWorked(l)])]);
  };
  const groups = () => {
    const e = host.editor(), out = [];
    if (!e) return out;
    const northDeg = north();
    if (ownNow()) {
      let c = ENERGY.shell;
      if (!c || c.e !== ENERGY.e) c = ENERGY.shell = { e: ENERGY.e, ctx: shellContext(host.W, e.api, e.mid, ENERGY.prods), rooms: new Map() };
      out.push({ key: '', name: '', m: null, api: e.api, mid: e.mid, northDeg, rooms: ENERGY.rooms, uOf: (id) => ENERGY.u?.get(id)?.u ?? null,
        shell: (id) => { if (!c.rooms.has(id)) { const er = c.e.rooms.find((r) => r.id === id); c.rooms.set(id, er ? shellRoom(c.ctx, er) : null); } return c.rooms.get(id); } });
    }
    if (ENERGY.includeLinked) for (const link of pickLinks('links')) {
      if (!linkWorked(link)) continue;
      try {
        const L = linkEnergy(link, { lambdas: ENERGY.lambdas });
        out.push({ key: link.id, name: link.name, m: link.m, api: link.w.api, mid: link.w.mid, northDeg, rooms: L.e.rooms, uOf: (id) => L.uMap.get(id)?.u ?? null, shell: (id) => linkShell(link, id) });
      } catch (err) { console.error(err); }
    }
    return out;
  };
  setShellSource(host, sign, groups);
  // a surface clicked: its room's row is selected, and only its surfaces are drawn
  onShellPick((key, id) => {
    if (!(SHELL.pick && SHELL.pick.key === key && SHELL.pick.id === id)) pickShellRoom(key, id);
    if (!key) { ENERGY.room = id; host.shellRender?.(); }
    markRows();
  });
}
/** The linked rows of the picked room are marked (the open model's by ENERGY.room). */
function markRows() {
  for (const tr of document.querySelectorAll('[data-energy-link-row]')) tr.classList.toggle('is-on', !!SHELL.pick && tr.dataset.shellRow === SHELL.pick.key + ':' + SHELL.pick.id);
}
/** Loads worked out for a model that is no longer the open one are dropped. */
function dropStale(e) {
  if (!ENERGY.rooms?.length || ENERGY.rooms.every((r) => { try { return val(e.api.GetLine(e.mid, r.id, false)?.GlobalId) === r.guid; } catch { return false; } })) return false;
  ENERGY.own = null; ENERGY.from = null; ENERGY.e = null; ENERGY.rooms = null; ENERGY.room = null;
  return true;
}
/**
 * Inputs handed in by something that knows the place (0.11 WX.5: the Weather files add-on): any of te, teSummer, dd, tg, each kept only when it is
 * inside the same limits the boxes have. `from` = the words the section shows under the boxes (the station and where its figures come from);
 * typing in a box afterwards keeps the typed value and the line stays, since the other figures are still the station's. → the keys taken.
 */
export function setEnergyInputs(values, from = '') {
  ensureInputs();
  const took = [];
  for (const k of Object.keys(LIM)) { const x = Number(values?.[k]); if (values?.[k] !== undefined && values[k] !== null && Number.isFinite(x) && x >= LIM[k][0] && x <= LIM[k][1]) { ENERGY.inputs[k] = k === 'lightsToCeiling' ? Math.round(x * 100) / 100 : Math.round(x * 10) / 10; took.push(k); } }
  if (took.length) { ENERGY.inputsFrom = String(from || '').slice(0, 300); save(); if (ENERGY.e && ENERGY.u) ENERGY.rooms = loads(ENERGY.e, ENERGY.u, ENERGY.inputs, { solar: SKY.sun, roomInputs: ENERGY.roomIn }); globalThis.dispatchEvent?.(new Event('cc-bimcraft-energy-inputs')); }
  return took;
}

/**
 * MW.1587: the rooms' design loads (heating and cooling, W) for sizing the water pipes, each with `has(pointMm)`: the loads last calculated here
 * when they are of this model (with solar gain), else worked out now from the model with the project's inputs and no solar gain.
 */
export function designLoads(w) {
  ensureInputs();
  const { W, api, mid } = w;
  const gg = gatherRooms(W, api, mid, { keep: true });
  if (!gg.rooms.length) return [];
  let rooms = ENERGY.rooms;
  if (!rooms || !rooms.length || !gg.rooms.every((r) => rooms.some((x) => x.guid === r.guid))) {
    const e = gatherEnergy(W, api, mid, gg), u = uValues(W, api, mid, [...e.ids], { lambdas: ENERGY.lambdas });
    let own = null;
    try { own = readRoomInputs(w, e.rooms.map((r) => r.id)); } catch { own = null; }
    rooms = loads(e, u, ENERGY.inputs, { roomInputs: own });
  }
  return rooms.map((r) => {
    const sp = gg.prods.get(r.id);
    const over = (p, up) => {
      if (!sp) return false;
      const x = p[0] / 1000, y = p[1] / 1000, z = p[2] / 1000, tr = sp.tr;
      if (z < sp.box.lo[2] - 0.3 || z > sp.box.hi[2] + up) return false;
      for (let i = 0; i + 8 < tr.length; i += 9) {   // over a floor or ceiling triangle of the space (seen from above)
        const ax = tr[i], ay = tr[i + 1], bx = tr[i + 3], by = tr[i + 4], cx = tr[i + 6], cy = tr[i + 7];
        const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
        if (Math.abs(d) < 1e-9) continue;
        const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
        if (a >= -1e-6 && b >= -1e-6 && a + b <= 1 + 1e-6) return true;
      }
      return false;
    };
    // `above`: a unit in the ceiling void over the room (a fan coil); used only when no room holds the point itself
    return { guid: r.guid, name: [r.name, r.longName].filter(Boolean).join(' '), heatW: r.heat.total, coolW: r.cool.total, has: (p) => over(p, 0.3), above: (p) => over(p, 1.2) };
  });
}
globalThis.bimcraftDesignLoads = designLoads;   // MW.1587: the assistant's pipe sizing reads the same loads
/** 0.14 MW.326: the loads again from the model as it is now (after a typed U-value, an undo, or the Schedules panel asking). */
export function recomputeEnergy(host) {
  const e = host.editor();
  if (!ENERGY.e || !e || !ENERGY.inputs) return false;
  ENERGY.u = uValues(host.W, e.api, e.mid, [...ENERGY.e.ids], { lambdas: ENERGY.lambdas });
  try { ENERGY.roomIn = readRoomInputs(new ModelWriter(e.W, e.api, e.mid), ENERGY.e.rooms.map((r) => r.id)); } catch { ENERGY.roomIn = null; }   // 0.15 MW.617: each room's own inputs
  ENERGY.rooms = loads(ENERGY.e, ENERGY.u, ENERGY.inputs, { solar: SKY.sun, roomInputs: ENERGY.roomIn }); ENERGY.sun = SKY.sun;
  return true;
}
/** 0.14 MW.326: what the Envelope schedule reads: { rooms (loads()'s own), northDeg, levelName(storeyId) }, or null before the loads were worked out. */
export function envelopeInput(host) {
  if (!ENERGY.e) return null;
  const e = host.editor();
  if (!e) return null;
  recomputeEnergy(host);
  let northDeg = 0;
  try { const site = siteOf(e.api, e.mid); if (site?.north) northDeg = Math.atan2(-site.north[0], site.north[1]) * 180 / Math.PI; } catch { northDeg = 0; }
  const levelName = (id) => { try { return id == null ? '' : String(val(e.api.GetLine(e.mid, id, false)?.Name) ?? ''); } catch { return ''; } };
  return { rooms: ENERGY.rooms, northDeg, levelName };
}
/** 0.14 MW.326: a U-value typed (or cleared, '') in the Envelope schedule: written into the element's thermal-transmittance property, one undo step; the loads follow. */
export function setEnvelopeU(host, id, text) {
  const ed = host.editor(), guid = ed?.api.GetLine(ed.mid, id, false)?.GlobalId?.value;
  if (!ed || !guid) return false;
  if (typeof host.afterEdit !== 'function') { host.status(t('energy.u.readonly'), true); return false; }
  try { ed.modelChange(uOp(guid, String(text).trim()), { label: t('energy.u.label') }); host.afterEdit(); recomputeEnergy(host); const u = ENERGY.u?.get(id); host.status(u?.shared > 1 ? t('energy.u.shared', { n: u.shared }) : t('energy.u.saved')); return true; }
  catch (err) { host.status(err.key ? t(err.key) : String(err.message || err), true); return false; }
}
/**
 * 0.15 MW.617: U-values pasted into the Envelope schedule (one per line, down from the cell pasted on): ONE undo step for the whole paste; the loads follow.
 * list = [{ id (the element's express id), text }]. → true | false (said in the status line).
 */
export function setEnvelopeUs(host, list) {
  const ed = host.editor();
  if (!ed || !list.length) return false;
  if (typeof host.afterEdit !== 'function') { host.status(t('energy.u.readonly'), true); return false; }
  const edits = list.map((x) => ({ guid: ed.api.GetLine(ed.mid, x.id, false)?.GlobalId?.value, value: String(x.text).trim() })).filter((x) => x.guid);
  if (!edits.length) return false;
  try { ed.modelChange(uOps(edits), { label: t('energy.u.pasted', { n: edits.length }) }); host.afterEdit(); recomputeEnergy(host); host.status(t('energy.u.pasted.done', { n: edits.length })); return true; }
  catch (err) { host.status(err.key ? t(err.key) : String(err.message || err), true); return false; }
}
/** 0.14 MW.326: ask the Schedules panel to open the Envelope schedule (all of it, or one room's rows). */
export const showEnvelope = (room = '') => globalThis.dispatchEvent?.(new CustomEvent('cc-bimcraft-envelope', { detail: { room } }));

/**
 * 0.15 MW.617: room inputs typed (or pasted, or cleared with '') in the Room loads schedule: written into each room's CadCraft_RoomLoads set, ONE undo step
 * for the whole paste; the loads follow. edits = [{ guid, key, value }]. → true | false (said in the status line).
 */
export function setRoomInputs(host, edits) {
  const ed = host.editor();
  if (!ed || !edits.length) return false;
  if (typeof host.afterEdit !== 'function') { host.status(t('energy.u.readonly'), true); return false; }
  try {
    ed.modelChange(roomInputsOp(edits), { label: t('rl.label', { n: edits.length }) });
    host.afterEdit(); recomputeEnergy(host);
    host.status(t('rl.saved', { n: edits.length }));
    return true;
  } catch (err) { host.status(err.key ? t(err.key) : String(err.message || err), true); return false; }
}
/** 0.15 MW.617: what the Room loads schedule reads: { rooms (loads()'s own), levelName } or null before the loads were worked out. */
export function roomLoadsInput(host) {
  const e = host.editor();
  if (!e) return null;
  ensureInputs(); dropStale(e);
  if (!ENERGY.e || !ENERGY.rooms) {   // the loads as last worked out (a typed input or an undo works them out again)
    // 0.16: a model with no room of its own has nothing to work out here: its linked rooms are listed as they are read
    if (!(pickLinks('links').length && !ids(e.api, e.mid, 'IFCSPACE').length)) return null;
    return { rooms: [], levelName: () => '', project: ENERGY.inputs };
  }
  const levelName = (id) => { try { return id == null ? '' : String(val(e.api.GetLine(e.mid, id, false)?.Name) ?? ''); } catch { return ''; } };
  return { rooms: ENERGY.rooms, levelName, project: ENERGY.inputs };
}
/** 0.15 MW.617: ask the Schedules panel to open the Room loads schedule. */
export const showRoomLoads = () => globalThis.dispatchEvent?.(new CustomEvent('cc-bimcraft-roomloads'));

// ---- MW.350: the loads as a number scale on the plan and in 3D (scale-color.js; the Color tab's legend shows it) ----
const SHOW = { what: '', per: false, palette: 'sequential' };
const SHOW_KINDS = { heat: (r) => r.heat.total, year: (r) => r.annual, cool: (r) => r.cool.total };
/** An add-on adds one more entry to Show on the model: globalThis.bimcraftLoadsShow.register({ id, label, unit, unitPer, valueOf(guid, per) → number | null }); unregister(id) when it goes off. */
const EXTRA = new Map();
if (typeof globalThis !== 'undefined' && !globalThis.bimcraftLoadsShow) globalThis.bimcraftLoadsShow = {
  register(k) { if (k && k.id) { EXTRA.set(k.id, k); globalThis.dispatchEvent?.(new Event('bimcraft-loads-kinds')); } },
  unregister(id) { if (EXTRA.delete(id)) { if (SHOW.what === id) showLoads('', false); globalThis.dispatchEvent?.(new Event('bimcraft-loads-kinds')); } },
};
const showUnit = (what, per) => EXTRA.has(what) ? (per ? EXTRA.get(what).unitPer : EXTRA.get(what).unit) : t('energy.show.unit.' + (what === 'year' ? (per ? 'kwhm2' : 'kwh') : (per ? 'wm2' : 'w')));
let CARD = null;
function hideCard() { CARD?.remove(); CARD = null; }
/** Rooms coloured by one load; '' = off. Rooms with no result (not worked out) are grey. */
export function showLoads(what, per) {
  const C = globalThis.bimcraftColor, m = C?.model?.();
  SHOW.what = what; SHOW.per = !!per;
  hideCard();
  if (!what) { if (C?.legend?.()?.kind === 'scale') C.off(); return false; }
  if (!C || !m || !ENERGY.rooms) return false;
  const values = new Map(), keys = [];
  for (const [id, cls] of m.classOf) if (cls === 'IfcSpace') { values.set(m.keyBase + id, NaN); keys.push(m.keyBase + id); }
  let n = 0;
  for (const r of ENERGY.rooms) {
    const k = m.keyBase + r.id;
    if (!values.has(k)) keys.push(k);
    const x = EXTRA.get(what);
    const v = x ? (x.valueOf(r.guid, !!per) ?? NaN) : SHOW_KINDS[what](r) / (per ? (r.floorArea > 0 ? r.floorArea : NaN) : 1);
    values.set(k, v); if (Number.isFinite(v)) n++;
  }
  const unit = showUnit(what, per);
  const fmt = (v) => (per ? String(Math.round(v * 10) / 10) : W0(v));
  const sc = scaleBy(values, { steps: 5, unit, fmt, palette: SHOW.palette });
  C.applyScale(sc, { rooms: keys, what: (EXTRA.get(what)?.label || t('energy.show.' + what)) + (per ? ' (' + t('energy.show.perm2') + ')' : '') });
  globalThis.dispatchEvent?.(new Event('bimcraft-look'));
  return n;
}
function cardFor(host, ev) {
  const C = globalThis.bimcraftColor, m = C?.model?.(), v = host.viewer?.();
  if (!m || !v || C.legend?.()?.kind !== 'scale') { hideCard(); return; }
  const h = v.hitAt(ev.clientX, ev.clientY), r = h && ENERGY.rooms?.find((x) => m.keyBase + x.id === h.id);
  if (!r) { hideCard(); return; }
  showCard(r, ev);
}
function showCard(r, ev) {
  if (!CARD) { CARD = el('div', { className: 'bc-scale-card', 'data-scale-card': '', role: 'status', style: 'position:fixed;z-index:60;pointer-events:none;max-width:22rem;padding:.4rem .6rem;background:var(--sheet,#fff);color:var(--ink,#111);border:1px solid var(--line,#999);border-radius:4px;font-size:.85rem' }); document.body.append(CARD); }
  CARD.textContent = t('energy.card', { name: [r.name, r.longName].filter(Boolean).join(' '), heat: W0(r.heat.total), year: W0(r.annual), cool: W0(r.cool.total) });
  CARD.style.left = Math.min(ev.clientX + 14, innerWidth - 360) + 'px'; CARD.style.top = ev.clientY + 14 + 'px';
}
/** MW.350: the same card when pointing at a room filled on the plan (the page listens once; the plan view finds the room under the pointer). */
let PLAN_ON = false;
const inRing = (x, y, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
function planCard() {
  if (PLAN_ON || typeof document === 'undefined') return;
  PLAN_ON = true;
  let last = 0;
  document.addEventListener('pointermove', (ev) => {
    const pv = globalThis.bimcraftPlan?.view;
    if (!pv || ev.target !== pv.canvas || ev.buttons || globalThis.bimcraftColor?.legend?.()?.kind !== 'scale') { if (CARD && ev.target === pv?.canvas) hideCard(); return; }
    const now = performance.now(); if (now - last < 60) return; last = now;
    const m = globalThis.bimcraftColor.model?.(), [x, y] = pv.toPlan(ev.clientX, ev.clientY);
    const room = (pv.scene?.rooms || []).find((q) => q.poly?.length && inRing(x, y, q.poly));
    const r = room && m && ENERGY.rooms?.find((q) => m.keyBase + q.id === room.key);
    if (!r) { hideCard(); return; }
    showCard(r, ev);
  }, true);
}
let CARD_ON = null;
/** An add-on came or went: the open list gets its entries again (and the plain line about the add-on) without a new calculation. */
function refreshKinds() {
  const pick = document.querySelector('[data-energy-show-what]'); if (!pick) return;
  for (const o of [...pick.options]) if (!['', 'heat', 'year', 'cool'].includes(o.value)) o.remove();
  for (const k of EXTRA.values()) pick.append(el('option', { value: k.id }, k.label));
  pick.value = [...pick.options].some((o) => o.value === SHOW.what) ? SHOW.what : '';
  const note = document.querySelector('[data-energy-show-addon]'); if (note) note.textContent = EXTRA.size ? '' : t('energy.show.addon.off');
}
if (typeof globalThis.addEventListener === 'function') globalThis.addEventListener('bimcraft-loads-kinds', refreshKinds);
function showSection(host) {
  planCard();
  const wrap = el('div', { 'data-energy-show': '' });
  const pick = el('select', { className: 'select-cc', 'data-energy-show-what': '', onchange: (ev) => { SHOW.what = ev.target.value; apply(); } },
    el('option', { value: '' }, t('energy.show.off')), ...['heat', 'year', 'cool'].map((k) => el('option', { value: k }, t('energy.show.' + k))), ...[...EXTRA.values()].map((k) => el('option', { value: k.id }, k.label)));
  pick.value = SHOW.what;
  const pal = el('select', { className: 'select-cc', 'data-energy-show-palette': '', onchange: (ev) => { SHOW.palette = ev.target.value; if (SHOW.what) apply(); } },
    el('option', { value: 'sequential' }, t('energy.show.pal.seq')), el('option', { value: 'diverging' }, t('energy.show.pal.div')));
  pal.value = SHOW.palette;
  const note = el('p', { className: 'bc-muted', 'data-energy-show-addon': '' }, EXTRA.size ? '' : t('energy.show.addon.off'));
  const how = el('select', { className: 'select-cc', 'data-energy-show-how': '', onchange: (ev) => { SHOW.per = ev.target.value === 'per'; apply(); } },
    el('option', { value: 'total' }, t('energy.show.total')), el('option', { value: 'per' }, t('energy.show.perm2')));
  how.value = SHOW.per ? 'per' : 'total';
  const apply = () => { const n = showLoads(SHOW.what, SHOW.per); if (SHOW.what) host.status(t('energy.show.on', { what: EXTRA.get(SHOW.what)?.label || t('energy.show.' + SHOW.what), n: n || 0 })); };
  if (!CARD_ON) {   // the card follows the pointer over the 3D view while a scale is on
    const cv = host.viewer?.()?.canvas;
    if (cv) { let last = 0; cv.addEventListener('pointermove', (ev) => { const now = performance.now(); if (now - last < 80 || ev.buttons) return; last = now; cardFor(host, ev); }); cv.addEventListener('pointerleave', hideCard); CARD_ON = cv; }
  }
  wrap.append(el('h4', { className: 'bc-h fa-h3' }, t('energy.show.h')),
    el('div', { className: 'as-form' }, el('label', { className: 'fa-field' }, el('span', {}, t('energy.show.what')), pick), el('label', { className: 'fa-field' }, el('span', {}, t('energy.show.how')), how), el('label', { className: 'fa-field' }, el('span', {}, t('energy.show.pal')), pal)),
    el('p', { className: 'bc-muted' }, t('energy.show.hint')), note);
  return wrap;
}

/** R is held in m²K/W; shown in h·ft²·°F/Btu when the display unit is an inch or foot one (MW.213). */
function rUnit() {
  const ip = !isMetric(getDisplayUnits());
  const f = ip ? R_IP : 1;
  return { f, mark: t(ip ? 'energy.r.unit.ip' : 'energy.r.unit.si'), text: (r) => (r * f).toFixed(3),
    thick: (m) => (ip ? Number((m / 0.0254).toFixed(3)) + ' in' : Number((m * 1000).toFixed(1)) + ' mm') };   // i18n-ignore: unit symbols
}
const areaHead = () => t('energy.col.area').replace('m²', areaMark(getDisplayUnits()));
function downloadCsv(host) {
  const U = rUnit();
  const head = [t('day.col.room'), t('energy.col.part'), t('energy.csv.exposure'), areaHead(), t('energy.col.u'), t('energy.col.r', { unit: U.mark }), t('energy.csv.source'), t('energy.csv.flow'), t('energy.col.ua')];
  const text = elementsCsv(ENERGY.rooms, { head, rFactor: U.f, areaText: (a) => String(fmtM2(a, getDisplayUnits(), false)), partName: (p) => p.name || t('energy.opening'),
    exposureName: (x) => t('energy.exp.' + x), sourceName: (x) => t('energy.src.' + x), flowName: (x) => t('energy.flow.' + x) });
  host.download(String(host.fileName() || 'model').replace(/\.ifc$/i, '') + ' loads.csv', text, 'text/csv');
}
/** The working of a U-value that comes from layers: surfaces, each layer, the total and the heat-flow case. */
function working(p, U) {
  const w = p.work;
  const line = (name, thick, lambda, r, attr) => el('tr', { 'data-energy-how-line': attr }, el('td', {}, name), el('td', {}, thick), el('td', {}, lambda), el('td', {}, U.text(r)));
  return el('details', { 'data-energy-how': String(p.id), open: ENERGY.how.has(p.id), ontoggle: (ev) => { if (ev.target.open) ENERGY.how.add(p.id); else ENERGY.how.delete(p.id); } },
    el('summary', {}, t('energy.layers.how')),
    el('p', { 'data-energy-flow': w.flow }, t('energy.layers.case', { flow: t('energy.flow.' + w.flow), rsi: U.text(w.rsi), rse: U.text(w.rse), unit: U.mark })),
    el('table', { className: 'bc-qto-table fa-table' },
      el('thead', {}, el('tr', {}, el('th', {}, t('energy.layers.part')), el('th', {}, t('energy.layers.thick')), el('th', {}, t('energy.layers.lambda')), el('th', {}, t('energy.col.r', { unit: U.mark })))),
      el('tbody', {}, line(t('energy.layers.in'), '', '', w.rsi, 'in'),
        ...w.layers.map((l) => line(l.name, U.thick(l.d), String(l.lambda), l.r, 'layer')),
        line(t('energy.layers.out'), '', '', w.rse, 'out'),
        line(t('energy.layers.total'), '', '', w.rTotal, 'total'))));
}

/** FX.1184: the note under an empty Room loads / Envelope schedule: a button that opens Daylight > Heating and cooling, ready for Calculate. */
export function loadsGoButton() {
  return el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-loads-go': '', onclick: () => {
    document.getElementById('bc-tab-daylight')?.click();
    setTimeout(() => { const d = document.querySelector('[data-energy]'); if (d) { d.open = true; ENERGY.open = true; d.scrollIntoView({ block: 'start' }); } }, 120);
  } }, t('rl.btn.go'));
}

export function energySection(host, ctx) {
  ensureInputs();
  const I = ENERGY.inputs, e = host.editor();
  if (!e) return null;
  dropStale(e);
  ENERGY.glazed = ctx.inputs?.().glazedShare;
  host.shellRender = () => ctx.render();
  shellSource(host);
  // FX.1184: the fold shows before Daylight has been run: Calculate gathers the rooms itself (ENERGY.own) when the tab has none
  const g = ctx.gathered() || ENERGY.own;
  if (ENERGY.from !== g && !(g === null && ENERGY.from === null)) { ENERGY.from = g; ENERGY.e = null; ENERGY.rooms = null; ENERGY.room = null; }   // a new Calculate: the old loads go
  const recompute = () => { recomputeEnergy(host); };
  if (ENERGY.e && ENERGY.sun !== SKY.sun) recompute();   // the sun worked out again (or cleared): the cooling peak follows
  const run = async () => {
    ctx.busy(true);
    try {
      let gg = ctx.gathered();
      if (!gg) {   // FX.1184: no Daylight run yet: the rooms are read here (a fresh read each time, so the loads follow the model)
        host.status(t('day.working'));
        await new Promise((r) => setTimeout(r, 30));
        gg = ENERGY.own = gatherRooms(host.W, e.api, e.mid, { keep: true });
        ENERGY.from = gg; ENERGY.e = null; ENERGY.rooms = null; ENERGY.room = null;
      }
      if (!gg.rooms.length && !(ENERGY.includeLinked && pickLinks('links').length)) { host.status(t('day.no-rooms'), true); ctx.busy(false); ctx.render(); return; }
      const rooms = [], ids2 = new Set();
      for (let i = 0; i < gg.rooms.length; i++) {
        host.status(t('energy.working', { n: i + 1, of: gg.rooms.length }));
        await new Promise((r) => setTimeout(r, 0));
        const one = gatherEnergy(host.W, e.api, e.mid, { rooms: [gg.rooms[i]], prods: gg.prods });
        rooms.push(...one.rooms); for (const id of one.ids) ids2.add(id);
      }
      ENERGY.e = { rooms, ids: ids2 };
      ENERGY.prods = gg.prods; ENERGY.shell = null; ENERGY.shellRun = (ENERGY.shellRun || 0) + 1;
      if (!SKY.sun && rooms.length) { host.status(t('energy.sun.working')); await new Promise((r) => setTimeout(r, 0)); try { autoSun(host, ctx); } catch { /* no sun: the line under the cooling inputs says so */ } }   // T24.6
      recompute();
      host.status(t('energy.done', { n: rooms.length }));
    } catch (err) { host.status(t('day.failed', { why: String(err.message || err) }), true); }
    ctx.busy(false); ctx.render();
  };
  const box = (k, step) => el('label', { className: 'fa-field' }, el('span', {}, k === 'lightsToCeiling' ? UT('epu.in.lightsceiling') : t('energy.in.' + WORD[k])),
    el('input', { type: 'number', step, className: 'bc-input fa-input', value: String(I[k]), 'data-energy-in': k,
      onchange: (ev) => { const x = Number(ev.target.value); if (ev.target.value.trim() !== '' && Number.isFinite(x) && x >= LIM[k][0] && x <= LIM[k][1]) { I[k] = x; save(); recompute(); ctx.render(); } else ev.target.value = String(I[k]); } }));
  const out = el('details', { className: 'as-cobie', 'data-energy': '', open: ENERGY.open || !!ENERGY.rooms, ontoggle: (ev) => { const was = ENERGY.open; ENERGY.open = ev.target.open; if (!was && ENERGY.open && !ENERGY.rooms && pickLinks('links').length) ctx.render(); } },
    el('summary', {}, t('energy.h')),
    el('p', { className: 'bc-muted' }, t('energy.intro')),
    el('p', { className: 'bc-muted day-not', 'data-energy-not': '' }, t('energy.not')),
    el('h4', { className: 'bc-h fa-h3' }, t('energy.h.heat')),
    el('div', { className: 'as-form' }, box('ti', '0.5'), box('te', '0.5'), box('tg', '0.5'), box('ach', '0.1'), box('dd', '10')),
    el('div', { className: 'fa-head' }, el('label', { className: 'btn-line btn-sm-cc' }, t('energy.btn.dd'),
      el('input', { type: 'file', accept: '.csv,.txt,text/csv', hidden: true, 'data-energy-dd': '', onchange: async (ev) => {
        const f = ev.target.files?.[0]; ev.target.value = '';
        if (!f) return;
        try { if (f.size > 5e6) throw Object.assign(new Error('big'), { key: 'energy.err.dd-big' }); const d = degreeDaysCsv(await f.text()); if (d.total > LIM.dd[1]) throw Object.assign(new Error('big'), { key: 'energy.err.dd-big' }); I.dd = Math.round(d.total * 10) / 10; save(); recompute(); host.status(t('energy.dd.read', { dd: I.dd, n: d.rows })); }
        catch (err) { host.status(err.key ? t(err.key) : String(err.message || err), true); }
        ctx.render();
      } }))),
    ENERGY.inputsFrom ? el('p', { 'data-energy-from': '' }, t('energy.from', { from: ENERGY.inputsFrom })) : el('p', { className: 'bc-muted', 'data-energy-nofrom': '' }, t('energy.from.none')),
    el('p', { className: 'bc-muted' }, t('energy.dd.note')),
    el('h4', { className: 'bc-h fa-h3' }, t('energy.h.cool')),
    el('div', { className: 'as-form' }, box('teSummer', '0.5'), box('tiCool', '0.5'), box('perPerson', '1'), box('wPerson', '5'), box('wLights', '1'), box('wEquip', '1'), box('lightsToCeiling', '0.05')),
    el('p', { className: 'bc-muted', 'data-energy-sun': '' }, SKY.sun ? (SKY.sun.auto ? t('energy.sun.auto', { date: SKY.sun.date || '', g: SKY.sun.g }) : t('energy.sun.from', { date: SKY.sun.date || '' })) : ENERGY.rooms ? t('energy.sun.none') : t('energy.sun.later')),
    el('div', { className: 'fa-head' }, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-energy-run': '', onclick: run }, t('energy.btn.run'))));
  // 0.16: the linked models' rooms, read once the section is looked at
  const now = ENERGY.open || ENERGY.rooms ? linkedLoadsNow(host) : null;
  const linkedRooms = now ? now.groups.flatMap((g) => g.rooms) : [];
  const own = ENERGY.rooms || [];
  if (own.length) {
    out.append(el('div', { className: 'fa-wrap' }, el('table', { className: 'bc-qto-table fa-table', 'data-energy-table': '' },
      el('thead', {}, el('tr', {}, el('th', {}, t('day.col.room')), el('th', {}, t('energy.col.heat')), el('th', {}, t('energy.col.year')), el('th', {}, t('energy.col.cool')))),
      el('tbody', {}, ...ENERGY.rooms.map((r) => el('tr', { className: r.id === ENERGY.room ? 'is-on' : '', 'data-energy-row': r.guid, tabindex: '0', onclick: () => { if (SHELL.on) { const on = pickShellRoom('', r.id); ENERGY.room = on ? r.id : null; } else ENERGY.room = r.id; ctx.render(); } },
        el('td', {}, [r.name, r.longName].filter(Boolean).join(' ')), el('td', {}, W0(r.heat.total) + ' W'), el('td', {}, W0(r.annual)), el('td', {}, W0(r.cool.total) + ' W')))))));
  }
  if (own.length) out.append(shellSwitch());
  if (now) out.append(...linkSection(host, ctx, now, { include: ENERGY.includeLinked, onInclude: (on) => { ENERGY.includeLinked = on; save(); ctx.render(); globalThis.dispatchEvent?.(new Event('cc-bimcraft-links')); } }));
  if (own.length || linkedRooms.length) {
    const sum = (rows) => rows.reduce((a, r) => ({ heat: a.heat + r.heat.total, year: a.year + r.annual, cool: a.cool + r.cool.total }), { heat: 0, year: 0, cool: 0 });
    const tot = sum([...own, ...linkedRooms]), lk = sum(linkedRooms);
    out.append(el('p', { 'data-energy-total': '' }, t('energy.total', { heat: W0(tot.heat), year: W0(tot.year), cool: W0(tot.cool) }),
      linkedRooms.length ? ' ' + t('energy.total.linked', { heat: W0(lk.heat), year: W0(lk.year), cool: W0(lk.cool) }) : ''));
    out.append(...outdoorAirBlock(host, tot.heat));   // MW.1562
  }
  if (!own.length && linkedRooms.length) out.append(el('div', { className: 'fa-head' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-energy-roomloads': '', onclick: () => showRoomLoads() }, t('rl.btn.open'))));
  // MW.1473: the checked mark of the loads (the same line as under the Room loads schedule)
  if (own.length || roomCheck(host).view(null).marked) out.append(roomCheckBlock(host, own.length ? ENERGY.rooms : null, () => ctx.render()));
  if (own.length) {
    out.append(el('div', { className: 'fa-head' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-energy-csv': '', onclick: () => downloadCsv(host) }, t('energy.btn.csv')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-energy-envelope': '', onclick: () => showEnvelope('') }, t('env.btn.open')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-energy-roomloads': '', onclick: () => showRoomLoads() }, t('rl.btn.open'))));   // MW.326; MW.617
    out.append(showSection(host));   // MW.350
    { const hv = hvacFlowSection(host, ctx, ENERGY); if (hv) out.append(hv); }   // FX.1354: zones, heating system, Modelica
    const r = ENERGY.rooms.find((x) => x.id === ENERGY.room);
    if (r) out.append(roomDetail(r, host, ctx, recompute));
    out.append(lambdaBlock(ctx, recompute));
  }
  markRows();
  setTimeout(markRows, 0);
  return out;
}

function roomDetail(r, host, ctx, recompute) {
  const canEdit = typeof host.afterEdit === 'function';
  const srcName = (s) => t('energy.src.' + s);
  const U = rUnit();
  const write = (p, u, value) => {
    const ed = host.editor(), guid = ed?.api.GetLine(ed.mid, p.id, false)?.GlobalId?.value;
    if (!ed || !guid) return;
    try { const v = value(); ed.modelChange(uOp(guid, v.u), { label: t(v.label) }); host.afterEdit(); recompute(); host.status(u.shared > 1 ? t('energy.u.shared', { n: u.shared }) : t('energy.u.saved')); }
    catch (err) { host.status(err.key === 'energy.err.r' ? t(err.key, { min: Number((R_LIMITS[0] * U.f).toFixed(3)), max: Number((R_LIMITS[1] * U.f).toFixed(3)), unit: U.mark }) : err.key ? t(err.key) : String(err.message || err), true); }
    ctx.render();
  };
  const rows = r.rows.flatMap((p) => {
    const u = ENERGY.u.get(p.id), edit = canEdit && u?.set;
    const ue = edit ? el('input', { type: 'number', step: '0.01', min: '0.01', className: 'bc-input fa-input', value: String(Math.round(p.u * 1000) / 1000), 'data-energy-u': p.id, 'aria-label': t('energy.u.edit', { name: p.name }),
      onchange: (ev) => write(p, u, () => ({ u: ev.target.value.trim(), label: 'energy.u.label' })) }) : String(Math.round(p.u * 1000) / 1000);
    const re = edit ? el('input', { type: 'number', step: 'any', className: 'bc-input fa-input', value: U.text(p.work.rTotal), 'data-energy-r': p.id, 'aria-label': t('energy.r.edit', { name: p.name }),
      onchange: (ev) => write(p, u, () => ({ u: uFromR(ev.target.value, U.f), label: 'energy.r.label' })) }) : U.text(p.work.rTotal);
    const tr = el('tr', { 'data-energy-part': String(p.id) },
      el('td', {}, p.name || t('energy.opening'), el('span', { className: 'bc-muted' }, ' ' + t('energy.exp.' + p.exposure))),
      el('td', {}, fmtM2(p.area, getDisplayUnits(), false)), el('td', {}, ue, el('span', { className: 'bc-muted' }, ' ' + srcName(p.source))), el('td', { 'data-energy-rcell': '' }, re), el('td', {}, p.exposure === 'adjacent' ? '—' : p.ua.toFixed(2)));   // i18n-ignore: a dash for not counted
    return p.work.layers ? [tr, el('tr', { className: 'energy-how-row' }, el('td', { colSpan: 5 }, working(p, U)))] : [tr];
  });
  const H = r.H, I = r.inputs;
  return el('section', { className: 'as-detail', 'data-energy-detail': r.guid },
    el('h3', { className: 'bc-h fa-h3' }, [r.name, r.longName].filter(Boolean).join(' ')),
    el('div', { className: 'fa-head' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-energy-envelope-room': String(r.id), onclick: () => showEnvelope(String(r.id)) }, t('env.btn.room'))),   // MW.326
    el('p', {}, Q(t('energy.room.size', { floor: r.floorArea.toFixed(1), volume: r.volume.toFixed(1) }))),
    el('div', { className: 'fa-wrap' }, el('table', { className: 'bc-qto-table fa-table', 'data-energy-parts': '' },
      el('thead', {}, el('tr', {}, el('th', {}, t('energy.col.part')), el('th', {}, areaHead()), el('th', {}, t('energy.col.u')), el('th', { 'data-energy-rhead': '' }, t('energy.col.r', { unit: U.mark })), el('th', {}, t('energy.col.ua')))),
      el('tbody', {}, ...rows))),
    canEdit ? null : el('p', { className: 'bc-muted' }, t('energy.u.readonly')),
    r.open > 0.01 ? el('p', { className: 'fa-warn', 'data-energy-open': '' }, Q(t('energy.open', { a: r.open.toFixed(2) }))) : null,
    el('p', { 'data-energy-h': '' }, t('energy.room.h', { out: H.out.toFixed(2), ground: H.ground.toFixed(2), vent: H.vent.toFixed(2), ach: I.ach, v: r.volume.toFixed(1) })),
    el('p', { 'data-energy-heat': '' }, t('energy.room.heat', { fabric: W0(r.heat.fabric), ground: W0(r.heat.ground), vent: W0(r.heat.vent), total: W0(r.heat.total), ti: I.ti, te: I.te, tg: I.tg })),
    el('p', { 'data-energy-year': '' }, t('energy.room.year', { year: W0(r.annual), dd: I.dd })),
    el('p', { 'data-energy-cool': '' }, t('energy.room.cool', { fabric: W0(r.cool.fabric), vent: W0(r.cool.vent), people: W0(r.cool.people), lights: W0(r.cool.lights), equip: W0(r.cool.equip), solar: W0(r.cool.solar), total: W0(r.cool.total) })),
    el('p', { className: 'bc-muted' }, t('energy.room.formula')));
}

/** The materials of layered elements, each with its λ (typical or typed); typing one works the U-values out again. */
function lambdaBlock(ctx, recompute) {
  const mats = new Map();
  for (const u of ENERGY.u.values()) for (const ly of u.layers || []) { const k = ly.name.trim().toLowerCase(); if (k && !mats.has(k)) mats.set(k, ly); }
  if (!mats.size) return el('p', { className: 'bc-muted' }, t('energy.lambda.none'));
  return el('div', { 'data-energy-lambdas': '' }, el('h4', { className: 'bc-h fa-h3' }, t('energy.lambda.h')), el('p', { className: 'bc-muted' }, t('energy.lambda.intro')),
    el('div', { className: 'as-form' }, ...[...mats].map(([k, ly]) => el('label', { className: 'fa-field' }, el('span', {}, ly.name + (ly.known ? '' : ' ' + t('energy.lambda.unknown'))),
      el('input', { type: 'number', step: '0.001', min: '0.001', className: 'bc-input fa-input', value: ENERGY.lambdas[k] ?? (ly.lambda ?? ''), placeholder: 'λ', 'data-energy-lambda': k,
        onchange: (ev) => { const x = Number(ev.target.value); if (x > 0 && x < 500) ENERGY.lambdas[k] = x; else delete ENERGY.lambdas[k]; save(); recompute(); ctx.render(); } })))));
}
