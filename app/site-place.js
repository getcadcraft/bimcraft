/* SPDX-License-Identifier: Apache-2.0 */
/**
 * site-place.js — the site's place on the earth, picked on a map, and the buildings round it as masses (0.15 MW.695). DOM-free: tools/bimcraft-test/siteplace-test.mjs runs it in Node.
 * The place is IfcSite RefLatitude / RefLongitude (the point the site's own origin stands on); the context's TrueNorth turns the model. Metres east / north come from
 * site-context.js (toLocal / fromLocal, the same flat approximation the site file uses); the map is web Mercator (basemap.js).
 *
 *   viewRes(z) · pixelToLonLat(view, w, h, px, py) · lonLatToPixel(view, w, h, lon, lat) · mapTransform(view, w, h)      view = { lon, lat, z }
 *   parseLatLon(text) → { lat, lon } | null                 parseHeight(tag) → metres | null
 *   readPlace(w) → { lat, lon (null without a place), north [x, y], origin [x, y, z] world mm, mapConversion }
 *   setPlaceOp({ lat, lon }) → op                           one undo step: the site's latitude and longitude
 *   worldToEnu(place, [x, y]) → [e, n] m · enuToWorld(place, e, n) → [x, y] mm
 *   outlineOf(w, place) → { walls: [[[e, n], [e, n]]…], site: [[e, n]…] }   what the model draws, metres from the site's origin
 *   buildingItems(geojson) → items for site-context.js buildContext
 *   simplifyRing(ring, min) · footprintKey(origin, ring) · knownKeys(w) → Set
 *   neighbourOp(accepted, { origin, source }) → op          one undo step: a mass (IfcBuildingElementProxy, CadCraft_SiteMass, Neighbor) on the site for each
 */
import { op } from './model-ops.js';
import { ensureSite, readSite } from './model-site.js';
import { readLevels } from './model-levels.js';
import { readWalls } from './model-walls.js';
import { scaleT, round } from './model-write.js';
import { ids, val, apply4 } from './ifc-util.js';
import { compound } from './ifc-geo.js';
import { lonLatToMerc, mercToLonLat, HALF_MERC } from './basemap.js';
import { fromLocal } from './site-context.js';
import { ringArea as area } from './geom2d.js';
import { MASS_PSET, readMasses } from './model-site-mass.js';
import { t as tr } from './i18n.js';

export const MAX_ZOOM = 21, MIN_ZOOM = 1, STOREY_M = 3, MAX_FLOORS = 60;
const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

// ---- the map view ----
/** Web Mercator metres per CSS pixel at zoom z (256 px tiles). */
export const viewRes = (z) => (2 * HALF_MERC) / 256 / 2 ** z;
export function pixelToLonLat(view, w, h, px, py) {
  const [cx, cy] = lonLatToMerc(view.lon, view.lat), r = viewRes(view.z);
  const [lon, lat] = mercToLonLat(cx + (px - w / 2) * r, cy - (py - h / 2) * r);
  return [wrapLon(lon), lat];
}
export function lonLatToPixel(view, w, h, lon, lat) {
  const [cx, cy] = lonLatToMerc(view.lon, view.lat), [x, y] = lonLatToMerc(lon, lat), r = viewRes(view.z);
  return [(x - cx) / r + w / 2, h / 2 - (y - cy) / r];
}
/** Mercator metres → CSS px, as maplayers.js paint() takes it. */
export function mapTransform(view, w, h) {
  const [cx, cy] = lonLatToMerc(view.lon, view.lat), k = 1 / viewRes(view.z);
  return [k, 0, 0, -k, w / 2 - k * cx, h / 2 + k * cy];
}

export function parseLatLon(text) {
  const m = /^\s*([+-]?\d+(?:\.\d+)?)\s*(?:[,;]\s*|\s+)([+-]?\d+(?:\.\d+)?)\s*$/.exec(String(text || ''));
  if (!m) return null;
  const lat = Number(m[1]), lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
/** A map's height tag ("12", "12.5 m", "40 ft", "40'") in metres. */
export function parseHeight(v) {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(m|metres?|meters?|ft|feet|')?\s*$/i.exec(String(v ?? ''));
  if (!m) return null;
  const n = Number(m[1]) * (/^(ft|feet|')$/i.test(m[2] || '') ? 0.3048 : 1);
  return n > 0 && n < 2000 ? n : null;
}

// ---- the site's place ----
const worldMm = (w, lp) => (lp ? scaleT(w.api.GetWorldTransformMatrix(w.mid, lp), w.unitMm) : I4);
export function readPlace(w) {
  const site = readSite(w);
  const sid = site ? site.id : ids(w.api, w.mid, 'IFCSITE')[0];
  let lat = null, lon = null, origin = [0, 0, 0], north = [0, 1];
  if (sid !== undefined && sid !== null) {
    const s = w.api.GetLine(w.mid, sid, false);
    const a = compound(s.RefLatitude), o = compound(s.RefLongitude);
    if (a !== null && o !== null && Math.abs(a) <= 90 && Math.abs(o) <= 180) { lat = a; lon = o; }
    const M = worldMm(w, s.ObjectPlacement?.value);
    origin = [M[12], M[13], M[14]];
  }
  for (const id of ids(w.api, w.mid, 'IFCGEOMETRICREPRESENTATIONCONTEXT')) {
    const c = w.api.GetLine(w.mid, id, true);
    const r = c.TrueNorth?.DirectionRatios?.map((x) => Number(val(x)));
    if (r && r.length >= 2 && Math.hypot(r[0], r[1]) > 1e-9) { const l = Math.hypot(r[0], r[1]); north = [r[0] / l, r[1] / l]; break; }
  }
  return { lat, lon, north, origin, mapConversion: ids(w.api, w.mid, 'IFCMAPCONVERSION').length > 0 };
}
/** IfcCompoundPlaneAngleMeasure: degrees, minutes, seconds, millionths of a second, all with the sign. */
export function dms(deg) {
  const sg = deg < 0 ? -1 : 1;
  let u = Math.round(Math.abs(deg) * 3600e6);
  const d = Math.floor(u / 3600e6); u -= d * 3600e6;
  const m = Math.floor(u / 60e6); u -= m * 60e6;
  const s = Math.floor(u / 1e6); u -= s * 1e6;
  return [d, m, s, u].map((x) => (x ? sg * x : 0));
}
export function setPlaceOp({ lat, lon }) {
  return op((w) => {
    if (!(Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) refuse('sitemap.err.latlon');
    const sid = ensureSite(w);
    const s = w.touch(sid);
    s.RefLatitude = dms(lat); s.RefLongitude = dms(lon);
    w.write(s);
    return { id: sid, ids: [sid] };
  });
}

// north (nx, ny) in the model; east is that turned a quarter turn clockwise
export const worldToEnu = (p, q) => { const dx = (q[0] - p.origin[0]) / 1000, dy = (q[1] - p.origin[1]) / 1000, [nx, ny] = p.north; return [dx * ny - dy * nx, dx * nx + dy * ny]; };
export const enuToWorld = (p, e, n) => { const [nx, ny] = p.north; return [p.origin[0] + (e * ny + n * nx) * 1000, p.origin[1] + (n * ny - e * nx) * 1000]; };

export function outlineOf(w, place) {
  const walls = [];
  const M = new Map();
  for (const x of readWalls(w)) {
    if (!M.has(x.storey)) M.set(x.storey, w.storeyWorld(x.storey));
    const at = (q) => { const r = apply4(M.get(x.storey), q[0], q[1], 0); return worldToEnu(place, [r[0], r[1]]); };
    walls.push([at(x.a), at(x.b)]);
  }
  let site = [];
  const s = readSite(w);
  if (s?.points.length) {
    const Ms = worldMm(w, w.api.GetLine(w.mid, s.id, false).ObjectPlacement?.value);
    site = s.points.map((q) => { const r = apply4(Ms, q[0], q[1], 0); return worldToEnu(place, [r[0], r[1]]); });
  }
  return { walls, site };
}

// ---- the buildings round the place ----
export function buildingItems(geojson) {
  const j = JSON.parse(geojson), out = [];
  for (const f of Array.isArray(j?.features) ? j.features : []) {
    if (f?.geometry?.type !== 'Polygon') continue;
    const p = f.properties || {}, levels = Number(p['building:levels']);
    out.push({ kind: 'building', rings: [f.geometry.coordinates[0]], name: p.name || '', height: parseHeight(p.height), levels: Number.isFinite(levels) && levels > 0 ? levels : null });
  }
  return out;
}
/** Drop corners closer than `min` to the one before and corners on a straight line (within 3 cm): tiny sides make walls that cannot join. */
export function simplifyRing(ring, min = 0.3) {
  let P = ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) >= min; });
  for (let i = 0; P.length > 3 && i < P.length;) {
    const a = P[(i + P.length - 1) % P.length], b = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const d = L > 0 ? Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / L : 0;
    if (d < 0.03) P.splice(i, 1); else i++;
  }
  return P;
}
/** Where a footprint stands, so the same building is not offered twice: its corners' middle to about a metre. ring in metres from `origin`. */
export function footprintKey(origin, ring) {
  const e = ring.reduce((s, p) => s + p[0], 0) / ring.length, n = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const [lon, lat] = fromLocal(origin, e, n);
  return lat.toFixed(5) + ',' + lon.toFixed(5);
}
/** The keys of the neighbour buildings already in the model (masses, and the buildings developed from them). */
export function knownKeys(w) {
  const out = new Set();
  for (const m of readMasses(w)) if (m.key) out.add(m.key);
  for (const id of ids(w.api, w.mid, 'IFCBUILDING')) { const k = w.readPset(id, MASS_PSET)?.Key; if (k) out.add(String(k)); }
  return out;
}

export function neighbourOp(accepted, { origin, source = '' } = {}) {
  return op((w) => {
    const sid = ensureSite(w);
    const place = readPlace(w);
    if (place.lat === null) refuse('sitemap.err.noplace');
    // the fetch was round `origin` (the place then): the masses are put where that point is now
    const z = readLevels(w)[0]?.elevation ?? place.origin[2];
    const have = readMasses(w).filter((m) => m.neighbor).length;
    const made = [];
    let n = have;
    for (const p of accepted) {
      if (p.kind !== 'building' || !p.ring) continue;
      const ring = simplifyRing(p.ring);
      if (ring.length < 3 || Math.abs(area(ring)) < 1) continue;
      let pts = ring.map((q) => enuToWorld(place, q[0], q[1]).map((v) => Math.round(v)));
      if (area(pts) < 0) pts = pts.reverse();
      const H = Math.max(2, p.height);
      const floors = Math.min(MAX_FLOORS, Math.max(1, Math.round(H / STOREY_M))), fh = (H * 1000) / floors;
      const name = tr('nearby.massname', { n: ++n }) + (p.name ? ' (' + p.name + ')' : '');
      const id = w.make('IFCBUILDINGELEMENTPROXY', w.guid(), w.ownerHistory(), w.L(name), w.L('Building mass'), null, w.H(w.placeAt(null, 0, 0, z, 0)), null, null, w.v4 ? 'NOTDEFINED' : null);   // i18n-ignore: IFC file data
      const solid = w.extrude(w.profile(pts), 0, H * 1000);
      w.styleItem(solid, w.surfaceStyle(tr('nearby.style'), [0.68, 0.71, 0.76], 0));
      w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [solid])]);
      w.contain(id, sid);
      const fp = Math.abs(area(pts)) / 1e6;
      w.upsertPset(id, MASS_PSET, [['MassId', 'IFCLABEL', 'n' + n], ['Floors', 'IFCINTEGER', floors], ['FloorHeight', 'IFCLENGTHMEASURE', round(w.u(fh))], ['Height', 'IFCLENGTHMEASURE', round(w.u(H * 1000))],
        ['FootprintArea', 'IFCAREAMEASURE', round(fp)], ['GrossFloorArea', 'IFCAREAMEASURE', round(fp * floors)], ['Neighbor', 'IFCLABEL', 'yes'], ['HeightFrom', 'IFCLABEL', p.assumed === 'default' ? 'assumed' : p.assumed === 'levels' ? 'levels' : 'source'],
        ['Source', 'IFCLABEL', source], ['Key', 'IFCLABEL', footprintKey(origin, p.ring)]]);
      made.push(id);
    }
    if (!made.length) refuse('nearby.err.none');
    return { id: made[made.length - 1], ids: made, n: made.length };
  });
}
