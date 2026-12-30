/* SPDX-License-Identifier: Apache-2.0 */
/**
 * energy-link.js — heating and cooling loads of the rooms of loaded linked models (0.16). DOM-free: node tools/bimcraft-test/energy-link-test.mjs.
 * Each link's rooms are worked out from THAT file's own walls, windows, roofs and floors, with the same code as the open model's (daylight-bim.js
 * gatherRooms → energy-bim.js gatherEnergy, uValues, loads), in the link's own coordinates (areas, volumes and exposure do not depend on where the
 * link is placed). A linked model is only read, never changed. Solar gain (0.16) is the sun where the OPEN model is (its site, time zone and true
 * north), on the link's own windows turned by its placement, shaded by the linked building only: the open model and the link do not shade each other.
 * The link's triangles and windows are kept per loaded model (the sun and the drawn shell need them) and dropped when the link is gone.
 *
 *   linkWorked(link) → the link's rooms have been read (and are kept per loaded model)
 *   workLink(link, { pause, onProgress }) → promise: reads them a room at a time, giving way between rooms
 *   linkEnergy(link, { lambdas }) → { e: { rooms, ids }, uMap, own: Map(space id → the file's inputs), cut, total }   (reads now when not kept)
 *   linkShell(link, id) → energy-shell.js shellRoom() of one of the link's rooms (kept)        pruneLinks(links) drops what is kept for links gone
 *   linkLoads(links, inputs, overrides, { lambdas, sun }) → [{ id, name, cut, total, rooms: loads() rows + { link, linkName, defaults, file, over } }]
 *        sun = { site: { lat, lon, north }, month, day, tz, g, ground, glazedShare, climate, altitudeKm } | null (daylight-bim-sky-ui.js sunSetup)
 *        links = link-source.js pickLinks(…); inputs = the project's; overrides = readOverrides() of the OPEN model
 *   readOverrides(w) → { '<link id>|<room guid>': { ti?, tiCool?, ach?, perPerson?, wLights?, wEquip? } }   (w = a ModelWriter of the OPEN model)
 *   linkOverrideOp(edits) → op (one undo step): [{ link, guid, key, value }] ('' clears the value) or { link, guid, remove: true }
 *   lostOverrides(overrides, linkIds, results) → the keys whose link is gone, or whose room is not in its link's rooms
 */
import { gatherRooms } from './daylight-bim.js';
import { solarDay } from './daylight-bim-sky.js';
import { shellContext, shellRoom } from './energy-shell.js';
import { gatherEnergy, uValues, loads, readRoomInputs, ROOM_INPUTS, ROOM_LIM } from './energy-bim.js';
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';

export const LINK_ROOMS_PSET = 'CadCraft_LinkRoomLoads';
const PROP = 'Overrides';
export const MAX_LINK_ROOMS = 2000;
const MAX_OVERRIDES = 5000, KEY = /^link-\d{1,6}\|[^|\x00-\x1f]{1,64}$/;
const err = (key) => Object.assign(new Error(key), { key });

const cache = new WeakMap();   // the link's api → Map(model id → what was read); a reloaded link is another model, so nothing goes stale
const slot = (link) => {
  let m = cache.get(link.w.api);
  if (!m) { m = new Map(); cache.set(link.w.api, m); }
  if (!m.has(link.w.mid)) { m.set(link.w.mid, { geo: null, u: null, uKey: null, job: null }); held.add({ api: link.w.api, mid: link.w.mid }); }
  return m.get(link.w.mid);
};
const held = new Set();   // what has a slot, so a link that is gone can be dropped
export function pruneLinks(links) {
  for (const h of held) if (!(links || []).some((l) => l.w.api === h.api && l.w.mid === h.mid)) { cache.get(h.api)?.delete(h.mid); held.delete(h); }
}
export const linkWorked = (link) => !!slot(link).geo;
export const linkFailed = (link) => slot(link).failed || '';

function* reading(link, spacing) {
  const { W, api, mid } = link.w;
  const total = ids(api, mid, 'IFCSPACE').length;
  const rooms = [], ids2 = new Set();
  let prods = new Map(), windows = [];
  if (total) {
    const g = gatherRooms(W, api, mid, { keep: true });
    const list = g.rooms.slice(0, MAX_LINK_ROOMS);
    prods = g.prods; windows = list;
    for (let i = 0; i < list.length; i++) {
      yield { n: i + 1, of: list.length };
      const one = gatherEnergy(W, api, mid, { rooms: [list[i]], prods: g.prods }, spacing ? { spacing } : {});
      rooms.push(...one.rooms);
      for (const id of one.ids) ids2.add(id);
    }
  }
  const own = readRoomInputs(link.w, rooms.map((r) => r.id));
  const text = (s) => String(s ?? '').slice(0, 200);   // someone else's file: bounded
  for (const r of rooms) { r.name = text(r.name); r.longName = text(r.longName); r.guid = text(r.guid).slice(0, 64); }
  const storeyName = new Map();
  for (const r of rooms) if (r.storey != null && !storeyName.has(r.storey)) storeyName.set(r.storey, text(val(api.GetLine(mid, r.storey, false)?.Name)));
  return { e: { rooms, ids: ids2 }, prods, windows, own, total, cut: Math.max(0, total - MAX_LINK_ROOMS), storeyName };
}
function readNow(link, spacing) {
  const c = slot(link);
  if (c.geo) return c.geo;
  const it = reading(link, spacing);
  let x = it.next();
  while (!x.done) x = it.next();
  c.geo = x.value;
  return c.geo;
}
export function workLink(link, { spacing = 0, pause = () => new Promise((r) => setTimeout(r, 0)), onProgress = null } = {}) {
  const c = slot(link);
  if (c.geo) return Promise.resolve(c.geo);
  if (!c.job) c.job = (async () => {
    try {
      await pause();
      const it = reading(link, spacing);
      let x = it.next();
      while (!x.done) { onProgress?.(x.value); await pause(); if (c.geo) return c.geo; x = it.next(); }
      c.geo = c.geo || x.value;
      return c.geo;
    } catch (e) { c.failed = String(e?.message || e).slice(0, 200); throw e; } finally { c.job = null; }
  })();
  return c.job;
}

export function linkEnergy(link, { lambdas = {}, spacing = 0 } = {}) {
  const c = slot(link), geo = readNow(link, spacing), uKey = JSON.stringify(lambdas);
  if (c.uKey !== uKey) { c.u = uValues(link.w.W, link.w.api, link.w.mid, [...geo.e.ids], { lambdas }); c.uKey = uKey; }
  return { ...geo, uMap: c.u };
}

export function linkShell(link, id) {
  const c = slot(link), geo = readNow(link, 0);
  if (!c.shell) c.shell = { ctx: shellContext(link.w.W, link.w.api, link.w.mid, geo.prods), rooms: new Map() };
  if (!c.shell.rooms.has(id)) { const er = geo.e.rooms.find((r) => r.id === id); c.shell.rooms.set(id, er ? shellRoom(c.shell.ctx, er) : null); }
  return c.shell.rooms.get(id);
}

/** The angle a placement turns by about the vertical (radians, anticlockwise). */
export const yawOf = (m) => (m ? Math.atan2(m[1], m[0]) : 0);
/** The link's triangles and windows turned by its placement: moving it changes nothing the sun sees, so only the angle counts. */
function turned(geo, yaw) {
  if (Math.abs(yaw) < 1e-9) return { prods: geo.prods, rooms: geo.windows };
  const c = Math.cos(yaw), s = Math.sin(yaw), pt = ([x, y, z]) => [c * x - s * y, s * x + c * y, z];
  const prods = new Map();
  for (const [id, p] of geo.prods) {
    const tr = new Float64Array(p.tr.length), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < tr.length; i += 3) {
      const q = pt([p.tr[i], p.tr[i + 1], p.tr[i + 2]]);
      for (let k = 0; k < 3; k++) { tr[i + k] = q[k]; if (q[k] < lo[k]) lo[k] = q[k]; if (q[k] > hi[k]) hi[k] = q[k]; }
    }
    prods.set(id, { cls: p.cls, tr, box: { lo, hi } });
  }
  return { prods, rooms: geo.windows.map((r) => ({ ...r, windows: r.windows.map((w) => ({ ...w, n: pt(w.n), s: pt(w.s), origin: pt(w.origin) })) })) };
}
/** The sun on the link's windows (solarDay's answer), kept until the place, the date, the glass or the angle changes. */
export function linkSun(link, sun) {
  if (!sun?.site) return null;
  const c = slot(link), geo = readNow(link, 0), yaw = yawOf(link.m), key = JSON.stringify([sun, Math.round(yaw * 1e6)]);
  if (c.sunKey !== key) {
    const t = turned(geo, yaw), { site, ...opts } = sun;
    c.sun = solarDay(t.rooms, t.prods, site, opts);
    c.sunKey = key;
  }
  return c.sun;
}

const cleanInputs = (o) => {
  const out = {};
  for (const k of Object.keys(ROOM_INPUTS)) { const x = o?.[k]; if (typeof x === 'number' && Number.isFinite(x) && x >= ROOM_LIM[k][0] && x <= ROOM_LIM[k][1]) out[k] = x; }
  return out;
};
export function readOverrides(w) {
  const out = {};
  const pj = ids(w.api, w.mid, 'IFCPROJECT')[0];
  if (pj === undefined) return out;
  let o = null;
  try { o = JSON.parse(w.readPset(pj, LINK_ROOMS_PSET)?.[PROP] || 'null'); } catch { o = null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  for (const [k, v] of Object.entries(o).slice(0, MAX_OVERRIDES)) { if (!KEY.test(k)) continue; const c = cleanInputs(v); if (Object.keys(c).length) out[k] = c; }
  return out;
}
export function linkOverrideOp(edits) {
  const list = (edits || []).map((x) => ({ key: x.link + '|' + x.guid, k: x.key, remove: !!x.remove, v: x.value === '' || x.value === null || x.value === undefined ? null : Number(x.value) }));
  for (const x of list) {
    if (!KEY.test(x.key)) throw err('energy.err.gone');
    if (x.remove) continue;
    if (!ROOM_INPUTS[x.k]) throw err('energy.err.room.key');
    if (x.v !== null && !(Number.isFinite(x.v) && x.v >= ROOM_LIM[x.k][0] && x.v <= ROOM_LIM[x.k][1])) throw err('energy.err.room.range');
  }
  return op((w) => {
    const pj = ids(w.api, w.mid, 'IFCPROJECT')[0];
    if (pj === undefined) throw err('model.err.link.noproject');
    const all = readOverrides(w);
    for (const x of list) {
      if (x.remove) { delete all[x.key]; continue; }
      const o = { ...(all[x.key] || {}) };
      if (x.v === null) delete o[x.k]; else o[x.k] = x.v;
      if (Object.keys(o).length) all[x.key] = o; else delete all[x.key];
    }
    if (Object.keys(all).length > MAX_OVERRIDES) throw err('energy.err.room.range');
    w.upsertPset(pj, LINK_ROOMS_PSET, [[PROP, 'IFCTEXT', Object.keys(all).length ? JSON.stringify(all) : '']]);
    return { id: pj, ids: [] };
  });
}

export function linkLoads(links, inputs = {}, overrides = {}, { lambdas = {}, sun = null } = {}) {
  return (links || []).map((link) => {
    const L = linkEnergy(link, { lambdas });
    const roomInputs = new Map(), over = new Map();
    for (const r of L.e.rooms) {
      const file = L.own.get(r.id) || null, mine = (r.guid && overrides[link.id + '|' + r.guid]) || null;
      if (mine) over.set(r.id, mine);
      if (file || mine) roomInputs.set(r.id, { ...file, ...mine });
    }
    const solar = linkSun(link, sun);
    const rooms = loads(L.e, L.uMap, inputs, { roomInputs, solar }).map((r) => ({ ...r, sunAt: solar ? { lat: sun.site.lat, lon: sun.site.lon } : null, link: link.id, linkName: link.name, level: L.storeyName.get(r.storey) || '',
      file: L.own.get(r.id) || {}, over: over.get(r.id) || {}, defaults: r.rows.some((p) => p.exposure !== 'adjacent' && p.source === 'default') }));
    return { id: link.id, name: link.name, cut: L.cut, total: L.total, sun: !!solar, rooms };
  });
}

export function lostOverrides(overrides, linkIds, results) {
  const known = new Set(linkIds), seen = new Map(results.map((g) => [g.id, new Set(g.rooms.map((r) => r.guid))]));
  return Object.keys(overrides).filter((k) => { const [id, guid] = k.split('|'); return !known.has(id) || (seen.has(id) && !seen.get(id).has(guid)); });
}
