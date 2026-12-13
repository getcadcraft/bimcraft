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
 */
import { ROOM_INPUTS, ROOM_LIM } from './energy-bim.js';

export const INPUT_COLS = Object.freeze([
  { key: 'ti', unit: 'c', step: 0.5 }, { key: 'tiCool', unit: 'c', step: 0.5 }, { key: 'ach', unit: 'ach', step: 0.1 },
  { key: 'perPerson', unit: 'm2', step: 1 }, { key: 'wLights', unit: 'wm2', step: 1 }, { key: 'wEquip', unit: 'wm2', step: 1 },
]);
const FIRST = 3;   // room, level, area come first

export function roomLoadsSchedule(rooms, { t, fmtArea, levelName = () => '' } = {}) {
  const W0 = (x) => String(Math.round(x));
  const head = [t('rl.col.room'), t('rl.col.level'), t('rl.col.area'), ...INPUT_COLS.map((c) => t('rl.col.' + c.key)), t('rl.col.heat'), t('rl.col.cool')];
  const rows = [], data = [], ids = [], nums = [];
  for (const r of rooms) {
    const own = [...(r.own || [])].filter((k) => ROOM_INPUTS[k]);
    data.push({ id: r.id, guid: r.guid, name: [r.name, r.longName].filter(Boolean).join(' '), area: r.floorArea, own, inputs: Object.fromEntries(INPUT_COLS.map((c) => [c.key, r.inputs[c.key]])), heat: r.heat.total, cool: r.cool.total });
    rows.push([data.at(-1).name, String(levelName(r.storey) || ''), fmtArea(r.floorArea * 1e6), ...INPUT_COLS.map((c) => String(Math.round(r.inputs[c.key] * 100) / 100)), W0(r.heat.total), W0(r.cool.total)]);
    ids.push([r.id]);
    nums.push([r.floorArea, ...INPUT_COLS.map((c) => r.inputs[c.key]), r.heat.total, r.cool.total]);
  }
  const heat = rooms.reduce((s, r) => s + r.heat.total, 0), cool = rooms.reduce((s, r) => s + r.cool.total, 0), area = rooms.reduce((s, r) => s + r.floorArea, 0);
  const total = [t('rl.total'), '', fmtArea(area * 1e6), ...INPUT_COLS.map(() => ''), W0(heat), W0(cool)];
  return { key: 'roomloads', title: t('rl.title'), head, rows, total, ids, nums, data, inputCols: INPUT_COLS.map((c, i) => ({ ...c, col: FIRST + i, lim: ROOM_LIM[c.key] })), note: t('rl.note') };
}
