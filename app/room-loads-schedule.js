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
 *   cToF / fToC — the two temperature boxes show degrees Fahrenheit when the project units are imperial (`fahrenheit`); the values stay Celsius in the file
 *   { linked } — rooms of the loaded linked models, read only: [{ name, level, areaMm2, own: { key: value }, linkName }]; their rows are listed after the project's own,
 *        their six inputs shown as they are in the linked file (the project's grayed), the loads left to that model ('-')
 */
import { ROOM_INPUTS, ROOM_LIM } from './energy-bim.js';

export const INPUT_COLS = Object.freeze([
  { key: 'ti', unit: 'c', step: 0.5, temp: true }, { key: 'tiCool', unit: 'c', step: 0.5, temp: true }, { key: 'ach', unit: 'ach', step: 0.1 },
  { key: 'perPerson', unit: 'm2', step: 1 }, { key: 'wLights', unit: 'wm2', step: 1 }, { key: 'wEquip', unit: 'wm2', step: 1 },
]);
export const cToF = (c) => Math.round((c * 9 / 5 + 32) * 10) / 10;
export const fToC = (f) => Math.round((f - 32) * 5 / 9 * 100) / 100;
const FIRST = 3;   // room, level, area come first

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
  for (const l of linked) {   // rooms of a linked model: read only, after the project's own
    const inputs = Object.fromEntries(INPUT_COLS.map((c) => [c.key, l.own?.[c.key] ?? project[c.key]]));
    const name = l.name + ' (' + l.linkName + ')';
    data.push({ id: null, guid: null, link: l.linkName, name, area: l.areaMm2 / 1e6, own: Object.keys(l.own || {}).filter((k) => ROOM_INPUTS[k]), inputs, heat: null, cool: null });
    rows.push([name, String(l.level || ''), fmtArea(l.areaMm2), ...INPUT_COLS.map((c) => (Number.isFinite(inputs[c.key]) ? show(c, inputs[c.key]) : '')), '-', '-']);
    ids.push(null);
    nums.push([l.areaMm2 / 1e6, ...INPUT_COLS.map((c) => inputs[c.key] ?? null), null, null]);
  }
  const heat = rooms.reduce((s, r) => s + r.heat.total, 0), cool = rooms.reduce((s, r) => s + r.cool.total, 0), area = rooms.reduce((s, r) => s + r.floorArea, 0);
  const total = [t('rl.total'), '', fmtArea(area * 1e6), ...INPUT_COLS.map(() => ''), W0(heat), W0(cool)];
  return { key: 'roomloads', title: t('rl.title'), head, rows, total, ids, nums, data, inputCols: INPUT_COLS.map((c, i) => (fahrenheit && c.temp
    ? { ...c, unit: 'f', step: 1, col: FIRST + i, lim: ROOM_LIM[c.key].map(cToF), toBox: cToF, fromBox: fToC }
    : { ...c, col: FIRST + i, lim: ROOM_LIM[c.key], toBox: (x) => x, fromBox: (x) => x })), fahrenheit, note: t('rl.note') + (linked.length ? ' ' + t('rl.note.link') : '') };
}
