/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: no words a person reads; the panel (flood-openings-ui.js) words every code. */
/**
 * flood-openings.js — MW.1515: the doors and windows near the ground of ANY open IFC model, checked against the Swiss surface runoff and flood area maps
 * (the add-on site-ch-flood; its classAt is handed in). No DOM, so tools/bimcraft-test/flood-openings-test.mjs runs it in Node.
 *
 *   readAnyOpenings(api, mid) → [{ id, guid, kind, name, storey: { id, name, z } | null, bottom, centre: [x, y], outer: [x, y], approx }]
 *        file units, Z up, the file's own coordinates; bottom = the lowest point of the opening element (else of the door or window); outer = a point
 *        0.3 m outside the wall face that faces away from the middle of the building
 *   modelGround(api, mid) → (x, y) → z | null              the top of the model's terrain (IfcGeographicElement .TERRAIN.) under a point
 *   placeOf(georef, p) → { e, n } | { lat, lon } | null    a file point as the map service takes it (Swiss grid direct; else the site's latitude / longitude)
 *   runScreen(api, mid, { rule, classAt, fetchFn, heights, onProgress }) → screen
 *        screen = { rows: [row], skipped, requests, asked, rule, noPlace }
 *        row = { guid, id, kind, name, storey, sill (m above ground, or null), ground: 'terrain'|'service'|'storey'|'none', map: {state, class, label, depth?}, result: 'look'|'clear'|'unknown', sig }
 *   judge(row, rule) → 'look' | 'clear' | 'unknown'
 *   saveScreenOp(screen) → ed.modelChange op · readScreen(ed) → screen | null · isStale(screen, ed) → boolean
 */
import { ids, val, lengthUnitMm, productTriangles, inv4 } from './ifc-util.js';
import { readGeoref, fileToMap, siteLonLat } from './ifc-geo.js';
import { ModelWriter } from './model-write.js';

export const PSET = 'CadCraft_FloodOpenings';
export const DEFAULT_RULE = { minClass: 1, height: 0.5, margin: 0.25 };
export const NEAR_GROUND_M = 3, OUTSIDE_M = 0.3, MAX_HEIGHT_GAP_M = 30, MIN_MAP_HEIGHT_M = 150;   // nowhere in Switzerland is lower: a model below this has no map heights, so the service is not asked
export const URL_PROFILE = 'https://api3.geo.admin.ch/rest/services/profile.json';

export function cleanRule(r) {
  const n = (v, d, lo, hi) => { const x = Number(String(v ?? '').replace(',', '.')); return String(v ?? '').trim() !== '' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
  return { minClass: Math.round(n(r?.minClass, DEFAULT_RULE.minClass, 1, 5)), height: n(r?.height, DEFAULT_RULE.height, 0, NEAR_GROUND_M), margin: n(r?.margin, DEFAULT_RULE.margin, 0, 2) };
}

/** WGS 84 → Swiss grid (swisstopo's approximate formulas, about 1 m), for a model placed by latitude and longitude. */
function swissGrid(lat, lon) {
  const p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000;
  return [2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l * l * l, 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p * p * p];
}
const coordInverse = (api, mid) => { try { const c = api.GetCoordinationMatrix(mid); return c ? inv4(c) : null; } catch (e) { return null; } };
function mesh(api, mid, id, unitMm, Ci) {
  if (id === undefined || id === null) return null;
  try { const m = productTriangles(api, mid, id, unitMm, Ci); return m.positions.length ? m : null; } catch (e) { return null; }
}
function boundsOf(pos) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { if (pos[i + k] < lo[k]) lo[k] = pos[i + k]; if (pos[i + k] > hi[k]) hi[k] = pos[i + k]; }
  return { lo, hi };
}
/** The main horizontal direction of a mesh (the long way of a wall). */
function alongOf(pos) {
  let mx = 0, my = 0; const n = pos.length / 3;
  for (let i = 0; i < pos.length; i += 3) { mx += pos[i]; my += pos[i + 1]; }
  mx /= n; my /= n;
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i] - mx, y = pos[i + 1] - my; xx += x * x; yy += y * y; xy += x * y; }
  const a = 0.5 * Math.atan2(2 * xy, xx - yy);
  return [Math.cos(a), Math.sin(a)];
}
const ref = (v) => (v && typeof v === 'object' ? v.value : v);
const all = (api, mid, ...classes) => [...new Set(classes.flatMap((c) => { try { return ids(api, mid, c); } catch (e) { return []; } }))];
const line = (api, mid, id) => api.GetLine(mid, id, false);

function relations(api, mid) {
  const opening = new Map(), host = new Map(), inStorey = new Map();
  for (const id of all(api, mid, 'IFCRELFILLSELEMENT')) { const r = line(api, mid, id); opening.set(ref(r.RelatedBuildingElement), ref(r.RelatingOpeningElement)); }
  for (const id of all(api, mid, 'IFCRELVOIDSELEMENT')) { const r = line(api, mid, id); host.set(ref(r.RelatedOpeningElement), ref(r.RelatingBuildingElement)); }
  for (const id of all(api, mid, 'IFCRELCONTAINEDINSPATIALSTRUCTURE')) { const r = line(api, mid, id), s = ref(r.RelatingStructure); for (const e of r.RelatedElements || []) inStorey.set(ref(e), s); }
  return { opening, host, inStorey };
}

export function readAnyOpenings(api, mid) {
  const unitMm = lengthUnitMm(api, mid), m = 1000 / unitMm, Ci = coordInverse(api, mid);
  const rel = relations(api, mid), storeys = new Map();
  for (const id of all(api, mid, 'IFCBUILDINGSTOREY')) {
    const s = line(api, mid, id);
    let z = null;
    try { z = api.GetWorldTransformMatrix(mid, ref(s.ObjectPlacement))[14]; } catch (e) { z = null; }
    if (!Number.isFinite(z)) z = Number(val(s.Elevation)) || 0;
    storeys.set(id, { id, name: val(s.Name) || '', z });
  }
  const walls = new Map(), wallMesh = (id) => { if (!walls.has(id)) walls.set(id, mesh(api, mid, id, unitMm, Ci)); return walls.get(id); };
  const found = [];
  const lists = [['door', all(api, mid, 'IFCDOOR', 'IFCDOORSTANDARDCASE')], ['window', all(api, mid, 'IFCWINDOW', 'IFCWINDOWSTANDARDCASE')]];
  for (const [kind, list] of lists) for (const id of list) {
    const l = line(api, mid, id), op = rel.opening.get(id), wall = op === undefined ? undefined : rel.host.get(op);
    const body = mesh(api, mid, op, unitMm, Ci) || mesh(api, mid, id, unitMm, Ci);
    let box, approx = false;
    if (body) box = boundsOf(body.positions);
    else {
      try { const w = api.GetWorldTransformMatrix(mid, ref(l.ObjectPlacement)); box = { lo: [w[12], w[13], w[14]], hi: [w[12], w[13], w[14]] }; approx = true; } catch (e) { continue; }   // no shape and no place: not an opening that can be judged
    }
    const s = storeys.get(rel.inStorey.get(id)) || storeys.get(rel.inStorey.get(wall)) || null;
    found.push({ id, guid: val(l.GlobalId), kind, name: val(l.Name) || val(l.ObjectType) || val(l.Tag) || '', storey: s, bottom: box.lo[2], centre: [(box.lo[0] + box.hi[0]) / 2, (box.lo[1] + box.hi[1]) / 2], body, wall, approx });
  }
  // the middle of the building: the middle of the box round the walls that hold openings (else round the openings)
  const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity], grow = (x, y) => { lo[0] = Math.min(lo[0], x); lo[1] = Math.min(lo[1], y); hi[0] = Math.max(hi[0], x); hi[1] = Math.max(hi[1], y); };
  for (const id of all(api, mid, 'IFCWALL', 'IFCWALLSTANDARDCASE', 'IFCCURTAINWALL')) { const w = wallMesh(id); if (w) { const b = boundsOf(w.positions); grow(b.lo[0], b.lo[1]); grow(b.hi[0], b.hi[1]); } }
  for (const o of found) grow(o.centre[0], o.centre[1]);
  const mid2 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
  return found.map(({ body, wall, ...o }) => {
    let outer = o.centre;
    const wm = wall !== undefined ? wallMesh(wall) : null, shape = wm || body;
    if (shape) {
      const u = alongOf(shape.positions), n = [-u[1], u[0]];
      let half = 0;
      if (body) for (let i = 0; i < body.positions.length; i += 3) half = Math.max(half, Math.abs((body.positions[i] - o.centre[0]) * n[0] + (body.positions[i + 1] - o.centre[1]) * n[1]));
      const d = half + OUTSIDE_M * m, a = [o.centre[0] + n[0] * d, o.centre[1] + n[1] * d], b = [o.centre[0] - n[0] * d, o.centre[1] - n[1] * d];
      outer = Math.hypot(a[0] - mid2[0], a[1] - mid2[1]) >= Math.hypot(b[0] - mid2[0], b[1] - mid2[1]) ? a : b;
    }
    return { ...o, outer };
  }).sort((a, b) => a.bottom - b.bottom || a.id - b.id);
}

export function modelGround(api, mid) {
  const unitMm = lengthUnitMm(api, mid), Ci = coordInverse(api, mid), tris = [];
  for (const id of all(api, mid, 'IFCGEOGRAPHICELEMENT')) {
    if (String(val(line(api, mid, id).PredefinedType) || '').replace(/\./g, '') !== 'TERRAIN') continue;
    const t = mesh(api, mid, id, unitMm, Ci);
    if (t) tris.push(t);
  }
  if (!tris.length) return () => null;
  return (x, y) => {
    let z = null;
    for (const { positions: p, indices: ix } of tris) for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
      const d = (p[b + 1] - p[c + 1]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 1] - p[c + 1]);
      if (Math.abs(d) < 1e-9) continue;   // a side face, seen edge on from above
      const u = ((p[b + 1] - p[c + 1]) * (x - p[c]) + (p[c] - p[b]) * (y - p[c + 1])) / d, v = ((p[c + 1] - p[a + 1]) * (x - p[c]) + (p[a] - p[c]) * (y - p[c + 1])) / d, w = 1 - u - v;
      if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
      const h = u * p[a + 2] + v * p[b + 2] + w * p[c + 2];
      if (z === null || h > z) z = h;
    }
    return z;
  };
}

/** A file point [x, y, z] as the map service takes it. Swiss grid (LV95, and LV03 shifted to it) direct; a site with latitude and longitude only, from those. */
export function placeOf(g, p) {
  if (!g) return null;
  if (g.kind === 'site') { const [lon, lat] = siteLonLat(g, p); return { lat, lon }; }
  const [e, n] = fileToMap(g, p);
  if (g.crs?.code === 2056) return { e, n };
  if (g.crs?.code === 21781) return { e: e + 2000000, n: n + 1000000 };
  if (e >= 2480000 && e <= 2840000 && n >= 1070000 && n <= 1300000 && !g.crs?.code) return { e, n };
  return null;
}
/** The map height (m) of a file point, when the model says one. */
const heightOf = (g, p) => (!g ? null : g.kind === 'site' ? siteLonLat(g, p)[2] : fileToMap(g, p)[2]);

/** The heights of the ground at these grid points from the federal height profile service: one request for all of them, or all null. */
export async function profileHeights(points, fetchFn) {
  const coords = points.map((p) => [Number(p[0].toFixed(1)), Number(p[1].toFixed(1))]);
  if (coords.length === 1) coords.push([coords[0][0] + 1, coords[0][1]]);
  try {
    const r = await fetchFn(URL_PROFILE, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ geom: JSON.stringify({ type: 'LineString', coordinates: coords }), sr: '2056', nb_points: '2', distinct_points: 'True' }).toString(), credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' });
    if (!r.ok) return points.map(() => null);
    const j = await r.json();
    const at = new Map(j.map((s) => [Number(s.easting).toFixed(1) + ',' + Number(s.northing).toFixed(1), Number(s.alts?.COMB)]));
    return points.map((p) => { const h = at.get(p[0].toFixed(1) + ',' + p[1].toFixed(1)); return Number.isFinite(h) && h > 100 && h < 5000 ? h : null; });
  } catch (e) { return points.map(() => null); }
}

export function judge(row, rule) {
  const m = row.map;
  if (!m || (m.state !== 'mapped' && m.state !== 'none')) return 'unknown';
  if (m.state === 'none' || !(m.class >= rule.minClass)) return 'clear';
  if (!Number.isFinite(row.sill)) return 'unknown';
  const limit = Number.isFinite(m.depth) ? m.depth + rule.margin : rule.height;
  return row.sill < limit - 1e-6 ? 'look' : 'clear';
}

const cm = (v, m) => Math.round((v / m) * 100);
const sigOf = (o, z, m) => [cm(o.outer[0], m), cm(o.outer[1], m), cm(o.bottom, m), z === null ? null : cm(z, m)].join(',');

/** Openings with their ground, and those above the first 3 m left out. `heights` (async, Swiss grid points → map heights) is the Ground add-on, or null. */
export async function groundOpenings(api, mid, { heights = null } = {}) {
  const m = 1000 / lengthUnitMm(api, mid), g = (() => { try { return readGeoref(api, mid); } catch (e) { return null; } })();
  const list = readAnyOpenings(api, mid), terrain = modelGround(api, mid);
  const rows = list.map((o) => ({ o, z: terrain(o.outer[0], o.outer[1]), from: 'terrain' }));
  const bare = rows.filter((r) => r.z === null);
  if (bare.length && heights) {
    const own0 = (r) => heightOf(g, [r.o.outer[0], r.o.outer[1], r.o.bottom]);
    const at = bare.map((r) => { const p = placeOf(g, [r.o.outer[0], r.o.outer[1], r.o.bottom]); if (!p || !(own0(r) >= MIN_MAP_HEIGHT_M)) return null; if (Number.isFinite(p.e)) return p; const [e, n] = swissGrid(p.lat, p.lon); return { e, n }; });
    const ok = bare.filter((r, i) => at[i]);
    const pts = at.filter(Boolean).map((p) => [p.e, p.n]);
    const hs = pts.length ? await heights(pts) : [];
    ok.forEach((r, i) => {
      const own = heightOf(g, [r.o.outer[0], r.o.outer[1], r.o.bottom]);
      if (hs[i] === null || hs[i] === undefined || own === null || Math.abs(own - hs[i]) > MAX_HEIGHT_GAP_M) return;   // the model's heights are not map heights
      r.z = r.o.bottom - (own - hs[i]) * m; r.from = 'service';
    });
  }
  // no terrain, no service: the storey's level, but only from the ground floor up (under it the storey's level is not the ground)
  const levels = [...new Set(list.map((o) => o.storey?.z).filter(Number.isFinite))];
  const floor = levels.length ? levels.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a)) : null;
  for (const r of rows) if (r.z === null) {
    const s = r.o.storey;
    if (s && s.z >= floor - 1e-6) { r.z = s.z; r.from = 'storey'; } else r.from = 'none';
  }
  const grounds = rows.map((r) => r.z).filter(Number.isFinite), lowest = grounds.length ? Math.min(...grounds) : null;
  const near = lowest === null ? rows : rows.filter((r) => (r.o.bottom - lowest) / m <= NEAR_GROUND_M + 1e-6);
  return { rows: near.map((r) => ({ o: r.o, z: r.z, from: r.from, sig: sigOf(r.o, r.from === 'terrain' ? r.z : null, m) })), skipped: rows.length - near.length, georef: g, perM: m };
}

export async function runScreen(api, mid, { rule, classAt, fetchFn = globalThis.fetch?.bind(globalThis), useHeights = false, onProgress = () => {}, now = () => new Date() } = {}) {
  const R = cleanRule(rule);
  let requests = 0;
  const counted = (url, init) => { requests++; return fetchFn(url, init); };
  const G = await groundOpenings(api, mid, { heights: useHeights ? (pts) => profileHeights(pts, counted) : null });
  const points = G.rows.map((r) => placeOf(G.georef, [r.o.outer[0], r.o.outer[1], r.o.bottom]));
  const asked = points.filter(Boolean);
  const answers = asked.length ? await classAt(asked, { fetchFn: counted, onProgress }) : [];
  let k = 0;
  const rows = G.rows.map((r, i) => {
    const a = points[i] ? answers[k++] : null;
    const row = { guid: r.o.guid, id: r.o.id, kind: r.o.kind, name: r.o.name, storey: r.o.storey?.name || '', sill: r.z === null ? null : Math.round(((r.o.bottom - r.z) / G.perM) * 1000) / 1000, ground: r.from, sig: r.sig,
      map: a ? { state: a.state, class: a.class, label: a.label, ...(Number.isFinite(a.depth) ? { depth: a.depth } : {}) } : { state: 'noplace', class: null, label: '' } };
    row.result = judge(row, R);
    return row;
  });
  return { rows, skipped: G.skipped, requests, asked: now().toISOString().slice(0, 10), source: answers[0]?.source || '', rule: R, noPlace: !G.georef };
}

/** The same screen under another rule: nothing is asked again. */
export function rejudge(screen, rule) {
  const R = cleanRule(rule);
  return { ...screen, rule: R, rows: screen.rows.map((r) => ({ ...r, result: judge(r, R) })) };
}

const projectId = (api, mid) => all(api, mid, 'IFCPROJECT')[0];
export function saveScreenOp(screen) {
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const p = projectId(ed.api, ed.mid);
      if (p === undefined) throw Object.assign(new Error('sched.err.noproject'), { key: 'sched.err.noproject' });
      const keep = { ...screen, rows: screen.rows.map(({ id, ...r }) => r) };   // express ids change on a save; the GlobalId names the element
      w.upsertPset(p, PSET, [['Date', 'IFCLABEL', screen.asked], ['Results', 'IFCTEXT', JSON.stringify({ version: 1, ...keep })]]);
      return { id: p, ids: [p], made: new Map() };
    });
  };
}
export function readScreen(ed) {
  const { api, mid } = ed;
  try {
    const p = projectId(api, mid);
    if (p === undefined) return null;
    const j = JSON.parse(new ModelWriter(ed.W, api, mid).readPset(p, PSET)?.Results || 'null');
    if (!j || j.version !== 1 || !Array.isArray(j.rows)) return null;
    const byGuid = new Map([...all(api, mid, 'IFCDOOR', 'IFCDOORSTANDARDCASE', 'IFCWINDOW', 'IFCWINDOWSTANDARDCASE')].map((id) => [val(line(api, mid, id).GlobalId), id]));
    return { ...j, rows: j.rows.map((r) => ({ ...r, id: byGuid.get(r.guid) ?? null })) };
  } catch (e) { return null; }
}
/** Has an opening or the model's ground changed since the screen was kept? Nothing is asked of any server. */
export async function isStale(screen, ed) {
  const G = await groundOpenings(ed.api, ed.mid);
  const now = new Map(G.rows.map((r) => [r.o.guid, r.sig]));
  return now.size !== screen.rows.length || screen.rows.some((r) => now.get(r.guid) !== r.sig);
}
