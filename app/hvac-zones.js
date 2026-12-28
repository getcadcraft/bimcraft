/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer-facing identifiers and Modelica names only; the words a person reads come from t() in hvac-flow-ui.js */
/**
 * hvac-zones.js — thermal and HVAC zones made from the IFC rooms and their envelope (0.16 FX.1354 part 1). DOM-free (node tools/bimcraft-test/hvac-flow-test.mjs).
 *
 * Input: the rooms as energy-bim.js loads() gives them (each with its bounding parts, H, heat, cool, inputs, floorArea, volume, storey). Nothing is read from the
 * model again, so the zone figures are the very numbers of the Heating and cooling section: the sum over the zones of heat.total equals the sum over the rooms.
 *
 *   useOf(name) → 'sleep' | 'living' | 'work' | 'wet' | 'circulation' | 'other'           the room's use, from its name (words in English, German, Spanish, Portuguese, French)
 *   facingOfRoom(room, { northDeg }) → 'N' … 'NW' | ''                                   the compass side that loses the most through its outside walls and windows ('' = no outside face)
 *   makeZones(rooms, { by: ['storey','use','facing'] or ['ifczone'], northDeg, mass, terminal, ifcZones: Map(guid → name) }) → { zones, byRoom: Map(roomId → zone id), by }
 *       zone = { id, name, key, storey, use, facing, rooms: [{ id, guid, name, area }], area (m²), volume (m³), ti, tiCool, UA (W/K, outside + ground), Hvent (W/K),
 *                heat (W), cool (W), annual (kWh), C (J/K, air + construction), terminal: 'radiator' | 'fancoil', windowShare }
 *   zoneTotals(zones) → { area, volume, heat, cool, annual, rooms }
 */
import { facingOf, kindOf } from './energy-bim.js';

/** Construction heat capacity per m² of floor, J/(m²K): the five classes of EN ISO 13790 table 12 (80, 110, 165, 260, 370 kJ/m²K). */
export const MASS = Object.freeze({ 'very-light': 80000, light: 110000, medium: 165000, heavy: 260000, 'very-heavy': 370000 });
export const AIR_C = 1.2 * 1005;   // J/(m³K)

const USE = [
  ['wet', /\b(bath|wc|toilet|shower|laundry|wasch|bad|ba[nñ]o|banheiro|lavabo|sanit|salle de bain)\w*/i],
  ['sleep', /\b(bed|sleep|dorm|schlaf|quarto|chambre|habitaci)\w*/i],
  ['work', /\b(office|study|work|b[uü]ro|oficina|escrit|bureau|meeting|class|lab)\w*/i],
  ['circulation', /\b(hall|corridor|stair|lobby|entry|flur|pasillo|corredor|couloir|vestib|treppe|landing)\w*/i],
  ['living', /\b(living|lounge|kitchen|dining|family|wohn|k[uü]che|sala|cocina|cozinha|salon|cuisine|room)\w*/i],
];
export function useOf(name) {
  const s = String(name || '');
  for (const [k, re] of USE) if (re.test(s)) return k;
  return 'other';
}
/** Which uses share a zone: services and circulation are heated by the neighbours' system, sleeping and living differ in schedule. */
const GROUP = { sleep: 'night', living: 'day', work: 'day', wet: 'day', circulation: 'day', other: 'day' };

export function facingOfRoom(room, { northDeg = 0 } = {}) {
  const loss = new Map();
  for (const p of room.rows || []) {
    if (p.exposure !== 'outside') continue;
    const k = kindOf(p.cls, '');
    if (k !== 'wall' && k !== 'window' && k !== 'door') continue;
    const f = facingOf(p.n, northDeg);
    if (f) loss.set(f, (loss.get(f) || 0) + (p.ua || 0));
  }
  let best = '', top = 0;
  for (const [f, v] of loss) if (v > top + 1e-9) { top = v; best = f; }
  return best;
}
/** Eight compass points fall into four sides so that one zone is not made per diagonal. */
const SIDE = { N: 'N', NE: 'N', E: 'E', SE: 'S', S: 'S', SW: 'S', W: 'W', NW: 'N' };

export function makeZones(rooms, { by = ['storey', 'use', 'facing'], northDeg = 0, mass = 'medium', terminal = 'radiator', ifcZones = null } = {}) {
  const cap = MASS[mass] ?? MASS.medium;
  const groups = new Map();
  for (const r of rooms) {
    const name = [r.name, r.longName].filter(Boolean).join(' ');
    const use = useOf(name), facing = facingOfRoom(r, { northDeg }), side = facing ? SIDE[facing] : '';
    // 'ifczone': the model's own IfcZone wins; a room in none is grouped by level, use and side
    const own = by.includes('ifczone') ? ifcZones?.get(r.guid) : null;
    const by2 = own ? [] : by.includes('ifczone') ? ['storey', 'use', 'facing'] : by;
    const parts = own ? ['zone:' + own] : [];
    if (by2.includes('storey')) parts.push('L' + (r.storey ?? '0'));
    if (by2.includes('use')) parts.push(GROUP[use]);
    if (by2.includes('facing')) parts.push(side || 'int');
    const key = parts.join('|') || 'all';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ r, name, use, facing, side, own });
  }
  const zones = [], byRoom = new Map();
  let n = 0;
  for (const [key, list] of [...groups].sort((a, b) => String(a[0]).localeCompare(String(b[0])))) {
    n++;
    const id = 'Z' + n;
    const area = sum(list, (x) => x.r.floorArea), vol = sum(list, (x) => x.r.volume);
    const w = (f) => (area > 0 ? sum(list, (x) => f(x.r) * x.r.floorArea) / area : 0);
    const glaz = sum(list, (x) => sum((x.r.rows || []).filter((p) => p.exposure === 'outside' && kindOf(p.cls, '') === 'window'), (p) => p.area));
    const wall = sum(list, (x) => sum((x.r.rows || []).filter((p) => p.exposure === 'outside' && kindOf(p.cls, '') === 'wall'), (p) => p.area));
    const use = list.every((x) => GROUP[x.use] === GROUP[list[0].use]) ? list[0].use : 'mixed';
    const facing = mode(list.map((x) => x.side).filter(Boolean));
    const z = {
      id, key, storey: list[0].r.storey ?? null, use, facing,
      name: list[0].own || [id, list[0].name, list.length > 1 ? '+' + (list.length - 1) : ''].filter(Boolean).join(' '),
      ifcZone: list[0].own || null,
      rooms: list.map((x) => ({ id: x.r.id, guid: x.r.guid, name: x.name, area: x.r.floorArea })),
      area, volume: vol, ti: w((r) => r.inputs.ti), tiCool: w((r) => r.inputs.tiCool),
      UA: sum(list, (x) => x.r.H.out + x.r.H.ground), Hvent: sum(list, (x) => x.r.H.vent),
      heat: sum(list, (x) => x.r.heat.total), cool: sum(list, (x) => x.r.cool.total), annual: sum(list, (x) => x.r.annual),
      C: vol * AIR_C + area * cap, terminal, windowShare: glaz + wall > 0 ? glaz / (glaz + wall) : 0,
      te: list[0].r.inputs.te, teSummer: list[0].r.inputs.teSummer,
    };
    zones.push(z);
    for (const x of list) byRoom.set(x.r.id, id);
  }
  return { zones, byRoom, by };
}
export function zoneTotals(zones) {
  return { area: sum(zones, (z) => z.area), volume: sum(zones, (z) => z.volume), heat: sum(zones, (z) => z.heat), cool: sum(zones, (z) => z.cool), annual: sum(zones, (z) => z.annual), rooms: sum(zones, (z) => z.rooms.length) };
}
function sum(a, f) { let s = 0; for (const x of a) s += f(x) || 0; return s; }
function mode(a) { const c = new Map(); for (const x of a) c.set(x, (c.get(x) || 0) + 1); let b = '', n = 0; for (const [k, v] of c) if (v > n) { n = v; b = k; } return b; }
