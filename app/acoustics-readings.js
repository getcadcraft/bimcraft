/* SPDX-License-Identifier: Apache-2.0 */
/**
 * acoustics-readings.js — reverberation times the person measured in a room and typed, band by band, kept in the model (0.16 MW.1315). No DOM.
 * A typed time is compared as T30 (a meter's "RT60" is closest to it); nothing else of the measures is typed.
 *
 *   cleanReadings(raw) → { ok: true, set: { id, date, note, t: [seconds|null per band] } } | { ok: false, why: 'number'|'range'|'empty' }
 *        raw = { id?, date?, note?, t: [text or number per band; '' = not given] }
 *   toMeasured(set) → { bands: [{ f, t30 }] }            the shape metrics.js compare() takes; an empty band is null and is skipped there
 *   roomSets(ed, rooms, room) → [set]                     the sets kept for this room
 *   saveSetsOp(rooms, room, sets) → ed.modelChange op     replaces this room's sets (one undo step)
 *
 * In the file: the property CadCraft_RoomReadings.Readings on IfcProject, JSON { format, version: 1, rooms: [{ level, at: [x, y], sets }] }.
 * A room is named by its level's GlobalId and a point inside it (plan mm), not by its number in the list, which changes when rooms are added.
 * Another program, and an earlier BimCraft, reads it as an ordinary property and leaves it alone.
 */
import { BANDS } from './acoustics.js';
import { ModelWriter } from './model-write.js';
import { ids } from './ifc-util.js';

export const PSET = 'CadCraft_RoomReadings';
export const FORMAT = 'bimcraft-room-readings';
export const MAX_SETS = 30;
export const MAX_SECONDS = 30;
const NUMBER = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;

export function cleanReadings(raw) {
  const t = [];
  for (let i = 0; i < BANDS.length; i++) {
    const v = raw?.t?.[i], text = v === null || v === undefined ? '' : String(v).trim();
    if (!text) { t.push(null); continue; }
    if (!NUMBER.test(text)) return { ok: false, why: 'number' };
    const n = Number(text.replace(',', '.'));
    if (!(n > 0 && n <= MAX_SECONDS)) return { ok: false, why: 'range' };
    t.push(n);
  }
  if (t.every((v) => v === null)) return { ok: false, why: 'empty' };
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date ?? '')) ? String(raw.date) : '';
  const id = String(raw.id ?? '').slice(0, 40) || 'r' + Math.random().toString(36).slice(2, 9);
  return { ok: true, set: { id, date, note: String(raw.note ?? '').trim().slice(0, 80), t } };
}

export const toMeasured = (set) => ({ bands: BANDS.map((f, i) => ({ f, t30: set.t[i] ?? null })) });

const inPoly = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** The room a point of a level lies in: the smallest one (a room may stand inside another). */
const owner = (rooms, level, at) => rooms.filter((r) => r.level === level && inPoly(r.poly, at[0], at[1])).sort((a, b) => a.area_m2 - b.area_m2)[0] || null;

/** A point that belongs to this room and no other: its middle, else the middle of a stretch of a horizontal line across it. */
export function seedFor(rooms, room) {
  const mine = (p) => owner(rooms, room.level, p)?.id === room.id;
  if (room.at && mine(room.at)) return room.at.slice();
  const ys = room.poly.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  for (let k = 1; k < 64; k++) {
    const y = y0 + ((y1 - y0) * k) / 64, xs = [];
    room.poly.forEach((a, i) => { const b = room.poly[(i + 1) % room.poly.length]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])); });
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) { const p = [Math.round((xs[i] + xs[i + 1]) / 2), Math.round(y)]; if (mine(p)) return p; }
  }
  return null;
}

export function cleanRecords(json) {
  let j = json;
  if (typeof j === 'string') { try { j = JSON.parse(j); } catch (e) { return []; } }
  if (!j || j.format !== FORMAT || j.version !== 1 || !Array.isArray(j.rooms)) return [];
  return j.rooms.map((r) => {
    if (!r || typeof r.level !== 'string' || !Array.isArray(r.at) || !r.at.every(Number.isFinite)) return null;
    const sets = (Array.isArray(r.sets) ? r.sets : []).map((s) => cleanReadings(s)).filter((c) => c.ok).map((c) => c.set);
    return sets.length ? { level: r.level, at: [r.at[0], r.at[1]], sets } : null;
  }).filter(Boolean);
}

/** The records and one room's new sets → the records to keep. Records of other rooms (or of rooms no longer there) stay as they are. */
export function withRoomSets(records, rooms, room, sets) {
  const rest = records.filter((r) => owner(rooms, r.level, r.at)?.id !== room.id);
  if (!sets.length) return rest;
  const old = records.find((r) => owner(rooms, r.level, r.at)?.id === room.id);
  const at = old ? old.at : seedFor(rooms, room);
  if (!at) throw Object.assign(new Error('eg49.m.typed.noroom'), { key: 'eg49.m.typed.noroom' });
  return [...rest, { level: room.level, at, sets: sets.slice(0, MAX_SETS) }];
}
export const setsOf = (records, rooms, room) => records.filter((r) => owner(rooms, r.level, r.at)?.id === room.id).flatMap((r) => r.sets);

const projectOf = (w) => { try { return ids(w.api, w.mid, 'IFCPROJECT')[0] || null; } catch (e) { return null; } };
export function readRecords(ed) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid), p = projectOf(w);
  return p ? cleanRecords(w.readPset(p, PSET)?.Readings || null) : [];
}
export const roomSets = (ed, rooms, room) => setsOf(readRecords(ed), rooms, room);

export function saveSetsOp(rooms, room, sets) {
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const p = projectOf(w);
      if (!p) throw Object.assign(new Error('sched.err.noproject'), { key: 'sched.err.noproject' });
      const next = withRoomSets(cleanRecords(w.readPset(p, PSET)?.Readings || null), rooms, room, sets);
      w.upsertPset(p, PSET, [['Readings', 'IFCTEXT', JSON.stringify({ format: FORMAT, version: 1, rooms: next })]]);
      return { id: p, ids: [p], made: new Map() };
    });
  };
}
