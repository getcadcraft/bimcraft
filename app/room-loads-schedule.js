/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-loads-schedule.js — the Room loads schedule (0.15 MW.617): every room with the inputs its heating and cooling are worked out from (inside temperatures
 * for heating and cooling, air changes, area per person, lighting and equipment per area) and next to them the heat loss and the cooling peak those give
 * (read only). DOM-free (node bin/test-bimcraft.mjs --roomloads). It reads loads()'s own rows, so the figures are the ones the Heating and cooling section shows.
 * A room with no value of its own uses the project's (`own` says which; the screen shows those greyed).
 *
 *   roomLoadsSchedule(rooms, { t, fmtArea, levelName }) → a schedule { key, title, head, rows, total, ids, nums, data, inputCols, note }
 *     rooms = loads() output; inputCols = [{ key, col, unit, step }] the columns that can be typed; data per row: { id, guid, name, area, own: [keys], inputs, heat, cool }
 *   INPUT_COLS — the six inputs in column order
 *   roomLoadsDetail(rooms, { t, levelName }) → the schedule `roomloadsdetail` (MW.1288): what each room's heat loss and cooling peak are made of, in watts, one line
 *        per room of this model (linked rooms have no loads here) and a total line; DETAIL_HEAT / DETAIL_COOL are the parts, in column order; hourText(h) → '14:00'
 *   cToF / fToC — the two temperature boxes show degrees Fahrenheit when the project units are imperial (`fahrenheit`); the values stay Celsius in the file
 *   { linked } — rooms of the loaded linked models: [{ name, level, areaMm2, own: { key: value }, linkName, live?, linkId, guid, over?, loads?, pending? }]; their rows
 *        are listed after the project's own, their six inputs shown as they are in the linked file (the project's grayed). Without `live` they are read only and the
 *        loads are a dash. With it (0.16) `loads: { heat, cool }` are their figures (energy-link.js), counted in the totals, and `over` holds the values typed here
 */
import { ROOM_INPUTS, ROOM_LIM } from './energy-bim.js';

export const INPUT_COLS = Object.freeze([
  { key: 'ti', unit: 'c', step: 0.5, temp: true }, { key: 'tiCool', unit: 'c', step: 0.5, temp: true }, { key: 'ach', unit: 'ach', step: 0.1 },
  { key: 'perPerson', unit: 'm2', step: 1 }, { key: 'wLights', unit: 'wm2', step: 1 }, { key: 'wEquip', unit: 'wm2', step: 1 },
]);
export const cToF = (c) => Math.round((c * 9 / 5 + 32) * 10) / 10;
export const fToC = (f) => Math.round((f - 32) * 5 / 9 * 100) / 100;
const FIRST = 3;   // room, level, area come first

export const DETAIL_HEAT = Object.freeze(['fabric', 'ground', 'vent', 'total']);
export const DETAIL_COOL = Object.freeze(['fabric', 'vent', 'people', 'lights', 'equip', 'solar', 'total']);
/** The hour of the peak (a decimal hour of the day) as a clock time; '' when no sun has been worked out. */
export function hourText(h) {
  if (!Number.isFinite(h)) return '';
  const m = Math.round(h * 60);
  return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

export function roomLoadsDetail(rooms, { t, levelName = () => '' } = {}) {
  const W0 = (x) => String(Math.round(x));
  const figures = (r) => [...DETAIL_HEAT.map((k) => r.heat[k]), ...DETAIL_COOL.map((k) => r.cool[k])];
  const head = [t('rl.col.room'), t('rl.col.level'), t('rl.d.heat.fabric'), t('rl.d.heat.ground'), t('rl.d.heat.vent'), t('rl.col.heat'),
    t('rl.d.cool.fabric'), t('rl.d.cool.vent'), t('rl.d.cool.people'), t('rl.d.cool.lights'), t('rl.d.cool.equip'), t('rl.d.cool.solar'), t('rl.col.cool'), t('rl.d.cool.at')];
  const rows = [], ids = [], nums = [], sums = new Array(DETAIL_HEAT.length + DETAIL_COOL.length).fill(0);
  for (const r of rooms) {
    const v = figures(r);
    v.forEach((x, i) => { sums[i] += x; });
    rows.push([[r.name, r.longName].filter(Boolean).join(' '), String(levelName(r.storey) || ''), ...v.map(W0), hourText(r.cool.at)]);
    ids.push([r.id]);
    nums.push([...v, r.cool.at ?? null]);
  }
  const total = [t('rl.total'), '', ...sums.map(W0), ''];
  return { key: 'roomloadsdetail', title: t('rl.detail.title'), head, rows, total, ids, nums, sums, note: t('rl.detail.note') };
}

export function roomLoadsSchedule(rooms, { t, fmtArea, levelName = () => '', fahrenheit = false, linked = [], project = {} } = {}) {
  const W0 = (x) => String(Math.round(x));
  const show = (c, v) => String(Math.round((fahrenheit && c.temp ? cToF(v) : v) * 100) / 100);
  const head = [t('rl.col.room'), t('rl.col.level'), t('rl.col.area'), ...INPUT_COLS.map((c) => t('rl.col.' + c.key + (fahrenheit && c.temp ? '.f' : ''))), t('rl.col.heat'), t('rl.col.cool')];
  const rows = [], data = [], ids = [], nums = [];
  for (const r of rooms) {
    const own = [...(r.own || [])].filter((k) => ROOM_INPUTS[k]);
    data.push({ id: r.id, guid: r.guid, name: [r.name, r.longName].filter(Boolean).join(' '), area: r.floorArea, own, inputs: Object.fromEntries(INPUT_COLS.map((c) => [c.key, r.inputs[c.key]])), heat: r.heat.total, cool: r.cool.total });
    rows.push([data.at(-1).name, String(levelName(r.storey) || ''), fmtArea(r.floorArea * 1e6), ...INPUT_COLS.map((c) => show(c, r.inputs[c.key])), W0(r.heat.total), W0(r.cool.total)]);
    ids.push([r.id]);
    nums.push([r.floorArea, ...INPUT_COLS.map((c) => r.inputs[c.key]), r.heat.total, r.cool.total]);
  }
  const inc = { heat: 0, cool: 0, area: 0, n: 0 };   // 0.16: what the rooms of linked models add to the totals
  let worked = false;
  for (const l of linked) {   // rooms of a linked model, after the project's own; with `loads` (0.16, energy-link.js) their figures are listed and inputs can be typed
    const over = l.over || {};
    const inputs = Object.fromEntries(INPUT_COLS.map((c) => [c.key, over[c.key] ?? l.own?.[c.key] ?? project[c.key]]));
    const name = l.name + ' (' + l.linkName + ')';
    const L = l.loads || null;
    if (l.live) worked = true;
    if (L) { inc.heat += L.heat; inc.cool += L.cool; inc.area += l.areaMm2 / 1e6; inc.n++; }
    data.push({ id: null, guid: null, link: l.linkName, ...(l.live ? { live: true, linkId: l.linkId, lguid: l.guid, over: Object.keys(over) } : {}), name, area: l.areaMm2 / 1e6,
      own: Object.keys(l.own || {}).filter((k) => ROOM_INPUTS[k]), inputs, heat: L ? L.heat : null, cool: L ? L.cool : null });
    const wait = l.pending ? '…' : '-';
    rows.push([name, String(l.level || ''), fmtArea(l.areaMm2), ...INPUT_COLS.map((c) => (Number.isFinite(inputs[c.key]) ? show(c, inputs[c.key]) : '')), L ? W0(L.heat) : wait, L ? W0(L.cool) : wait]);
    ids.push(null);
    nums.push([l.areaMm2 / 1e6, ...INPUT_COLS.map((c) => inputs[c.key] ?? null), L ? L.heat : null, L ? L.cool : null]);
  }
  const heat = rooms.reduce((s, r) => s + r.heat.total, 0) + inc.heat, cool = rooms.reduce((s, r) => s + r.cool.total, 0) + inc.cool, area = rooms.reduce((s, r) => s + r.floorArea, 0) + inc.area;
  const total = [inc.n ? t('rl.total.linked', { heat: W0(inc.heat), cool: W0(inc.cool) }) : t('rl.total'), '', fmtArea(area * 1e6), ...INPUT_COLS.map(() => ''), W0(heat), W0(cool)];
  return { key: 'roomloads', title: t('rl.title'), head, rows, total, ids, nums, data, inputCols: INPUT_COLS.map((c, i) => (fahrenheit && c.temp
    ? { ...c, unit: 'f', step: 1, col: FIRST + i, lim: ROOM_LIM[c.key].map(cToF), toBox: cToF, fromBox: fToC }
    : { ...c, col: FIRST + i, lim: ROOM_LIM[c.key], toBox: (x) => x, fromBox: (x) => x })), fahrenheit, note: t('rl.note') + (linked.length ? ' ' + t(worked ? 'rl.note.link.loads' : 'rl.note.link') : '') };
}
