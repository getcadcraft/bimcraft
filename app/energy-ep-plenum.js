/* SPDX-License-Identifier: Apache-2.0 */
/**
 * energy-ep-plenum.js — return air through the ceiling space in the EnergyPlus file (MW.1616). DOM-free. energy-ep.js writes the zones and
 * energy-ep-units.js the air loops; this module finds each room's ceiling, cuts the room's shell at it and reads back what a run reports.
 *
 *   planPlenums(W, api, mid, { g, uMap, units, zones }) → { rooms: Map(room id → { h, roomTop, plenum, cid, layers }), notes: [{ key, vars }] }
 *       only the rooms of a unit whose Return is "through the ceiling space"; a room that keeps a ducted return is listed with its reason
 *   findCeiling(W, api, mid, g, roomId, list) → { ok: true, h, cid, share } | { ok: false, why: 'none' | 'cover' | 'low' }
 *   ceilingElements(W, api, mid, g)   → the suspended ceilings of the model (IfcCovering CEILING)
 *   cutShell(tr, h)                   → { lower, upper, loop: [[x,y,z]…] | null }   loop = the room's outline at height h
 *   upperVolume(tr, h)                → m³ of the upper part
 *   returnFromEso(text, list)         → Map(UNIT NAME → { riseMean, riseMax, spaceMean, spaceMax })
 */
import { ModelWriter } from './model-write.js';
import { CEILING_PSET } from './model-slabs.js';

export const MIN_COVER = 0.9;    // a ceiling over less of the floor keeps the return ducted
export const MIN_SPACE_M = 0.1;  // as does less than this above it
export const TILE = Object.freeze({ name: 'Light ceiling tile', d: 0.015, lambda: 0.06, density: 350, cp: 840 });

/** The share typed with the energy inputs (kept by energy-bim-ui.js in this browser), 0 when none is. */
export function typedShare() {
  if (!globalThis.document) return 0;
  try { const x = Number(JSON.parse(globalThis.localStorage?.getItem('bimcraft.energy') || 'null')?.inputs?.lightsToCeiling); return x > 0 && x <= 0.5 ? x : 0; } catch { return 0; }
}
const clean = (s) => String(s ?? '').replace(/[,;!\n\r]/g, ' ').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- ceilings
export function ceilingElements(W, api, mid, g) {
  const w = new ModelWriter(W, api, mid), out = [];
  for (const [id, p] of g.prods) {
    if (p.cls !== 'IFCCOVERING') continue;
    let ceiling = false;
    try { ceiling = String(api.GetLine(mid, id, false)?.PredefinedType?.value || '') === 'CEILING' || !!w.readPset(id, CEILING_PSET); } catch (e) { /* not a ceiling */ }
    if (ceiling) out.push({ id, box: p.box, tr: p.tr });
  }
  return out;
}

/** The triangles of a shell that face down (-1) or up (+1), judged from the shell's middle: a list of [[x,y]…] in plan and their height. */
function faces(tr, box, side) {
  const out = [], mid = (box.lo[2] + box.hi[2]) / 2;
  for (let i = 0; i + 8 < tr.length; i += 9) {
    const ux = tr[i + 3] - tr[i], uy = tr[i + 4] - tr[i + 1], uz = tr[i + 5] - tr[i + 2], vx = tr[i + 6] - tr[i], vy = tr[i + 7] - tr[i + 1], vz = tr[i + 8] - tr[i + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l < 1e-9 || Math.abs(nz / l) <= 0.7) continue;
    const z = (tr[i + 2] + tr[i + 5] + tr[i + 8]) / 3;
    if ((z - mid) * side < 0) continue;
    out.push({ t: [[tr[i], tr[i + 1]], [tr[i + 3], tr[i + 4]], [tr[i + 6], tr[i + 7]]], z, zMin: Math.min(tr[i + 2], tr[i + 5], tr[i + 8]) });
  }
  return out;
}
const inTri = (t, x, y) => {
  const [[ax, ay], [bx, by], [cx, cy]] = t, d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (Math.abs(d) < 1e-12) return false;
  const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
  return a >= -1e-9 && b >= -1e-9 && a + b <= 1 + 1e-9;
};

export function findCeiling(W, api, mid, g, roomId, list = ceilingElements(W, api, mid, g)) {
  const room = g.prods.get(roomId);
  if (!room) return { ok: false, why: 'none' };
  const floor = faces(room.tr, room.box, -1), top = faces(room.tr, room.box, 1);
  const z0 = room.box.lo[2], zTop = top.length ? Math.min(...top.map((f) => f.zMin)) : room.box.hi[2];
  // the floor in points on a grid (their count over a ceiling is the share of the floor it covers)
  const pts = [], N = 80, dx = (room.box.hi[0] - room.box.lo[0]) / N, dy = (room.box.hi[1] - room.box.lo[1]) / N;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = room.box.lo[0] + (i + 0.5) * dx, y = room.box.lo[1] + (j + 0.5) * dy; if (floor.some((f) => inTri(f.t, x, y))) pts.push([x, y]); }
  if (!pts.length) return { ok: false, why: 'none' };
  // the ceilings of this room by their underside (to 10 mm): one that hangs above the floor and not above the room
  const levels = new Map();
  for (const c of list) {
    const u = c.box.lo[2];
    if (u < z0 + 1.5 || u > room.box.hi[2] + 0.05) continue;
    if (c.box.hi[0] <= room.box.lo[0] || c.box.lo[0] >= room.box.hi[0] || c.box.hi[1] <= room.box.lo[1] || c.box.lo[1] >= room.box.hi[1]) continue;
    const key = Math.round(u * 100);
    if (!levels.has(key)) levels.set(key, []);
    levels.get(key).push({ c, under: faces(c.tr, c.box, -1) });
  }
  let best = null;
  for (const members of levels.values()) {
    let hit = 0;
    const per = members.map(() => 0);
    for (const [x, y] of pts) { const k = members.findIndex((m) => m.under.some((f) => inTri(f.t, x, y))); if (k >= 0) { hit++; per[k]++; } }
    if (!hit) continue;
    const share = hit / pts.length, main = members[per.indexOf(Math.max(...per))].c;
    if (!best || share > best.share) best = { share, h: main.box.lo[2], cid: main.id };
  }
  if (!best) return { ok: false, why: 'none' };
  if (best.share < MIN_COVER) return { ok: false, why: 'cover', share: best.share };
  if (zTop - best.h < MIN_SPACE_M - 1e-6) return { ok: false, why: 'low' };
  return { ok: true, ...best };
}

// ---------------------------------------------------------------- the cut
/** A triangle's part on one side of the level plane z = h (side -1 below, +1 above), as triangles with the same turn. */
function clip(P, h, side, cut) {
  const out = [];
  for (let i = 0; i < 3; i++) {
    const a = P[i], b = P[(i + 1) % 3], da = (a[2] - h) * side, db = (b[2] - h) * side;
    if (da >= 0) out.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      // from the lower point to the upper one, so two triangles sharing the edge get the very same point
      const [lo, hi] = a[2] < b[2] ? [a, b] : [b, a], t = (h - lo[2]) / (hi[2] - lo[2]);
      const q = [lo[0] + (hi[0] - lo[0]) * t, lo[1] + (hi[1] - lo[1]) * t, h];
      out.push(q); cut?.push(q);
    }
  }
  return out.length < 3 ? [] : out.slice(1, -1).map((p, i) => [out[0], p, out[i + 2]]);
}
export function cutShell(tr, h) {
  const lower = [], upper = [], segs = [];
  for (let i = 0; i + 8 < tr.length; i += 9) {
    const P = [[tr[i], tr[i + 1], tr[i + 2]], [tr[i + 3], tr[i + 4], tr[i + 5]], [tr[i + 6], tr[i + 7], tr[i + 8]]], cut = [];
    for (const t of clip(P, h, -1, cut)) lower.push(...t.flat());
    for (const t of clip(P, h, 1)) upper.push(...t.flat());
    if (cut.length === 2) segs.push(cut);
  }
  return { lower, upper, loop: chain(segs) };
}
/** The one closed outline the cut segments make, without points on a straight line; null for none or more than one. */
function chain(segs) {
  const k = (p) => Math.round(p[0] * 10000) + ',' + Math.round(p[1] * 10000);
  const at = new Map();
  for (const [a, b] of segs) { if (k(a) === k(b)) continue; for (const [p, q] of [[a, b], [b, a]]) { if (!at.has(k(p))) at.set(k(p), { p, to: new Set() }); at.get(k(p)).to.add(k(q)); } }
  if (at.size < 3 || [...at.values()].some((n) => n.to.size !== 2)) return null;
  const start = at.keys().next().value, out = [];
  let prev = null, cur = start;
  do { out.push(at.get(cur).p); const next = [...at.get(cur).to].find((x) => x !== prev); prev = cur; cur = next; } while (cur !== start && out.length <= at.size);
  if (out.length !== at.size) return null;
  return out.filter((p, i) => { const a = out[(i + out.length - 1) % out.length], b = out[(i + 1) % out.length]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-9; });
}

// ---------------------------------------------------------------- which rooms
export function planPlenums(W, api, mid, { g, uMap, units = [] }) {
  const rooms = new Map(), notes = [];
  const wanted = units.filter((u) => u.sections?.returnPath === 'ceiling');
  if (!wanted.length) return { rooms, notes };
  const list = ceilingElements(W, api, mid, g), byRoom = new Map(g.rooms.map((r) => [r.id, r]));
  const levelNo = new Map();
  for (const u of wanted) {
    const names = new Map();   // level → the name of this unit's ceiling space there
    for (const r of u.rooms) {
      const room = byRoom.get(r.id), sp = g.prods.get(r.id);
      if (!room || !sp) continue;
      const found = findCeiling(W, api, mid, g, r.id, list);
      if (!found.ok) { notes.push({ key: 'epp.note.' + found.why, vars: { room: r.name, unit: u.name, pct: Math.round((found.share || 0) * 100) } }); continue; }
      if (!cutShell(sp.tr, found.h).loop) { notes.push({ key: 'epp.note.shape', vars: { room: r.name, unit: u.name } }); continue; }
      const level = room.storey ?? 'z' + Math.round(sp.box.lo[2]);
      if (!names.has(level)) { if (!levelNo.has(level)) levelNo.set(level, levelNo.size + 1); names.set(level, clean(u.name) + ' ceiling space ' + levelNo.get(level)); }
      const layers = uMap?.get(found.cid)?.layers;
      const known = layers?.length && layers.every((x) => x.known && x.d > 0) ? layers : null;
      rooms.set(r.id, { h: found.h, plenum: names.get(level), cid: found.cid, layers: known, unit: u.name, floorZ: sp.box.lo[2] });
      notes.push({ key: 'epp.note.split', vars: { room: r.name, unit: u.name, h: Math.round((found.h - sp.box.lo[2]) * 100) / 100 } });
      notes.push({ key: known ? 'epp.note.layers' : 'epp.note.tile', vars: { room: r.name } });
    }
  }
  return { rooms, notes };
}

// ---------------------------------------------------------------- reading a run
/**
 * The hourly records of a run → per unit the rise of the return air at the unit over the rooms it comes from (weighted by their supply airflow)
 * and the temperature of its ceiling spaces, each as mean and peak. list = idfFromModel().returns. A design-day run is read for the cooling
 * design day, a weather-file run over its whole period.
 */
export function returnFromEso(text, list, { designDay = 'COOLING DESIGN DAY' } = {}) {
  const out = new Map();
  if (!list?.length || !text) return out;
  const dict = new Map(), envs = [];
  let data = false, rec = null, env = null;
  for (const line of String(text).split(/\r?\n/)) {
    if (!line) continue;
    if (/^End of Data Dictionary/i.test(line)) { data = true; continue; }
    if (/^End of Data$/i.test(line)) break;
    const x = line.split(',');
    if (!data) {
      const m = /^(\d+),\d+,([^,]*),(.*?)\s*\[[^\]]*\]\s*!Hourly/i.exec(line);
      if (m && Number(m[1]) > 5) dict.set(Number(m[1]), m[2].trim().toUpperCase() + '|' + m[3].trim().toUpperCase());
      continue;
    }
    const id = Number(x[0]);
    if (id === 1) { env = { name: String(x[1]).trim().toUpperCase(), hours: [] }; envs.push(env); rec = null; continue; }
    if (id === 2) { rec = new Map(); env?.hours.push(rec); continue; }
    if (id >= 3 && id <= 5) { rec = null; continue; }
    if (rec && dict.has(id)) rec.set(dict.get(id), Number(x[1]));
  }
  const design = envs.filter((e) => e.name === designDay);
  const hours = (design.length ? design : envs).flatMap((e) => e.hours);
  const T = (rec, key) => rec.get(key.toUpperCase() + '|ZONE MEAN AIR TEMPERATURE');
  for (const u of list) {
    let n = 0, sum = 0, max = -Infinity, sn = 0, ssum = 0, smax = -Infinity;
    for (const h of hours) {
      const back = h.get(u.node.toUpperCase() + '|SYSTEM NODE TEMPERATURE');
      let t = 0, share = 0;
      for (const r of u.rooms) { const v = T(h, r.zone); if (Number.isFinite(v)) { t += v * r.share; share += r.share; } }
      if (Number.isFinite(back) && share > 0) { const rise = back - t / share; n++; sum += rise; if (rise > max) max = rise; }
      for (const z of u.spaces) { const v = T(h, z); if (Number.isFinite(v)) { sn++; ssum += v; if (v > smax) smax = v; } }
    }
    if (n && sn) out.set(u.name.toUpperCase(), { riseMean: sum / n, riseMax: max, spaceMean: ssum / sn, spaceMax: smax });
  }
  return out;
}

/** The volume between the plane z = h and the faces of the upper part that face up or down (m³). */
export function upperVolume(tr, h) {
  let v = 0;
  for (let i = 0; i + 8 < tr.length; i += 9) {
    const a = ((tr[i + 3] - tr[i]) * (tr[i + 7] - tr[i + 1]) - (tr[i + 4] - tr[i + 1]) * (tr[i + 6] - tr[i])) / 2;
    v += a * ((tr[i + 2] + tr[i + 5] + tr[i + 8]) / 3 - h);
  }
  return Math.abs(v);
}
