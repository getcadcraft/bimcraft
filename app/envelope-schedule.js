/* SPDX-License-Identifier: Apache-2.0 */
/**
 * envelope-schedule.js — the Envelope schedule (0.14 MW.326): every wall, roof, floor, window and door that bounds a heated room, with its
 * area, facing and U-value, as one table. DOM-free (node bin/test-bimcraft.mjs --ops --only energy). It builds nothing of its own: the rows
 * are energy-bim.js envelopeRows(), which reads loads()'s own rows, so the heat loss the loads show is the sum of the UA of these rows.
 *
 *   envelopeSchedule(rooms, { t, fmtArea, levelName, northDeg, filter, showUa }) → a schedule { title, head, rows, nums, total, ids, note, key,
 *       missing, line (the missing-value line or ''), byFacing / byRoom ([{ key, label, area, ua, u, share }]), options (what the filters offer) }
 *     rooms = loads() output; filter = { level, kind, facing, room } (each '' or a value); showUa adds the UA column (hidden by default);
 *     fmtArea(mm²) → text; levelName(storeyId) → text. nums per row: gross mm², net mm², tilt °, U, UA (W/K).
 *   kindWord(kind, t) · sourceWord(source, t)    the words of a row's kind and of where its U-value came from
 */
import { envelopeRows, envelopeTotals, FACINGS } from './energy-bim.js';

export const KINDS = Object.freeze(['wall', 'roof', 'floor', 'ground', 'window', 'door', 'other']);
export const kindWord = (k, t) => t('env.kind.' + k);
/** 'ifc' = a ThermalTransmittance on the element (typed here or brought in with the file); 'default' = none anywhere, the loads use a typical value. */
export const sourceWord = (s, t) => t('env.src.' + s);
const mm2 = (m2) => m2 * 1e6;

export function envelopeSchedule(rooms, { t, fmtArea, levelName = () => '', northDeg = 0, filter = {}, showUa = false } = {}) {
  const X = envelopeRows(rooms, { northDeg });
  const all = X.rows.map((r) => ({ ...r, level: r.storey == null ? '' : String(levelName(r.storey) || '') }));
  const opts = { levels: [...new Set(all.map((r) => r.level).filter(Boolean))], kinds: KINDS.filter((k) => all.some((r) => r.kind === k)), facings: FACINGS.filter((f) => all.some((r) => r.facing === f)),
    rooms: [...new Map(all.map((r) => [r.roomId, r.room])).entries()].map(([id, name]) => ({ id, name })) };
  const f = filter || {};
  const rows = all.filter((r) => (!f.level || r.level === f.level) && (!f.kind || r.kind === f.kind) && (!f.facing || r.facing === f.facing) && (f.room == null || f.room === '' || String(r.roomId) === String(f.room)));
  const T = envelopeTotals(rows), missing = rows.filter((r) => r.missing).length;
  const head = [t('env.col.element'), t('env.col.kind'), t('env.col.room'), t('env.col.level'), t('env.col.bounds'), t('env.col.gross'), t('env.col.net'), t('env.col.facing'), t('env.col.tilt'), t('env.col.u'), t('env.col.source'), ...(showUa ? [t('env.col.ua')] : [])];
  const cells = rows.map((r) => [r.name || t('energy.opening'), kindWord(r.kind, t), r.room, r.level, t('energy.exp.' + r.exposure), fmtArea(mm2(r.gross)), fmtArea(mm2(r.net)), r.facing, r.tilt == null ? '' : String(r.tilt),
    (Math.round(r.u * 1000) / 1000).toFixed(3), r.missing ? t('env.src.missing') : sourceWord(r.source, t), ...(showUa ? [r.ua.toFixed(2)] : [])]);
  const B = T.building;
  const total = [t('env.total'), '', '', '', '', fmtArea(mm2(rows.reduce((s, r) => s + r.gross, 0))), fmtArea(mm2(B.area)), '', '', B.u.toFixed(3), '', ...(showUa ? [B.ua.toFixed(2)] : [])];
  const roomName = new Map(opts.rooms.map((r) => [String(r.id), r.name]));
  const line = (k) => ({ key: k, label: '', area: 0, ua: 0, u: 0, share: 0 });
  const byFacing = FACINGS.filter((fc) => T.byFacing[fc]).map((fc) => ({ ...line(fc), label: fc, area: T.byFacing[fc].area, ua: T.byFacing[fc].ua, u: T.byFacing[fc].u, share: T.byFacing[fc].windowShare }));
  const byRoom = Object.entries(T.byRoom).map(([id, v]) => ({ ...line(id), label: roomName.get(String(id)) || '', area: v.area, ua: v.ua, u: v.u, share: v.windowShare }));
  return { key: 'envelope', title: t('env.title'), head, rows: cells, total, ids: rows.map((r) => [r.id]), missing, byFacing, byRoom, options: opts, building: B,
    nums: rows.map((r) => [mm2(r.gross), mm2(r.net), r.tilt ?? 0, r.u, r.ua]), data: rows,
    line: missing ? t('env.missing', { n: missing }) : '', note: t('env.note') };
}
