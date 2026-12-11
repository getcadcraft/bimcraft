/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * citygml-read.js — a CityGML city model (OGC CityGML 2.0 / 3.0, .gml / .citygml) read into solids for BimCraft (0.14 CVT.3 lane D).
 * Written from the OGC encoding (GML 3 geometry: every city object is a core:cityObjectMember / cityObjectMember holding a feature such as
 * Building, Road, WaterBody, Bridge, CityFurniture, SolitaryVegetationObject, LandUse or a relief TIN, whose geometry is gml:Polygon rings
 * of gml:posList numbers, collected under lod0…lod4 properties). Each feature becomes one mesh element named after it; where a feature has several
 * levels of detail the highest one is used (a footprint only when nothing better exists).
 * Coordinates: a geographic CRS (EPSG 4326, 6697, 4979, … as latitude, longitude, height) is turned into local metres with a flat-earth
 * projection around the model's center; a projected CRS is shifted to the model's center. Heights are kept (lowest point at 0).
 * Not carried over: appearance (textures, colors), attributes (names kept, other generic attributes not), holes in polygons (interior rings),
 * city object groups, implicit geometry (templates), CRS other than as above.
 *   citygmlToSolids(text) → { solids, facts: { objects, polygons, crs, center }, issues: [{ key, n }] }
 */
import { parseXml } from './interop/xml.js';
import { polygon3, mesh } from './industry-geom.js';

const local = (t) => String(t).replace(/^[^:]+:/, '');
const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
const GEOGRAPHIC = /(?:epsg[:/0-9]*?[:/])?(4326|4979|6697|6668|4612|6667|4258|4937|4269|4326|7912|9057)\b|crs84/i;

export function citygmlToSolids(text) {
  let root;
  try { root = parseXml(text); } catch (e) { fail('citygml.err.xml', { why: e && e.message }); }
  if (local(root.tag) !== 'CityModel') fail('citygml.err.root');
  const issues = new Map();
  const issue = (k) => issues.set(k, (issues.get(k) || 0) + 1);
  let srs = '';
  const env = (function find(n) { if (local(n.tag) === 'Envelope') return n; for (const c of n.children) { const r = find(c); if (r) return r; } return null; })(root);
  if (env && env.attrs.srsName) srs = env.attrs.srsName;
  const members = [];
  const findMembers = (n, depth) => {
    for (const c of n.children) {
      const t = local(c.tag);
      if (t === 'cityObjectMember' || t === 'featureMember' || t === 'appearanceMember') { if (t !== 'appearanceMember') for (const f of c.children) members.push(f); } else if (depth < 2) findMembers(c, depth + 1);
    }
  };
  findMembers(root, 0);
  if (!members.length) fail('citygml.err.empty');

  // polygons per feature per lod
  const feats = [];
  const ringOf = (lr, dim) => {
    const pl = lr.children.find((c) => local(c.tag) === 'posList');
    let nums = [];
    if (pl) nums = pl.text.trim().split(/\s+/).map(Number);
    else {
      const poss = lr.children.filter((c) => local(c.tag) === 'pos');
      if (poss.length) { dim = 3; for (const p of poss) nums.push(...p.text.trim().split(/\s+/).map(Number)); }
      else { const co = lr.children.find((c) => local(c.tag) === 'coordinates'); if (co) { dim = 3; nums = co.text.trim().split(/[\s,]+/).map(Number); } }
    }
    const d = parseInt(pl && pl.attrs.srsDimension, 10) || dim;
    const pts = [];
    for (let i = 0; i + d <= nums.length; i += d) { const p = d === 2 ? [nums[i], nums[i + 1], 0] : [nums[i], nums[i + 1], nums[i + 2]]; if (p.every(Number.isFinite)) pts.push(p); }
    return pts;
  };
  const collect = (n, lod, out, dim) => {
    const t = local(n.tag);
    const m = /^lod(\d)/.exec(t);
    if (m) lod = +m[1];
    if (t === 'Polygon' || t === 'Triangle') {
      const ext = n.children.find((c) => local(c.tag) === 'exterior');
      const lr = ext && ext.children.find((c) => local(c.tag) === 'LinearRing');
      if (lr) { const r = ringOf(lr, dim); if (r.length >= 3) { const k = lod === null ? -1 : lod; (out.get(k) || out.set(k, []).get(k)).push(r); } }
      if (n.children.some((c) => local(c.tag) === 'interior')) issue('holes');
      return;
    }
    if (t === 'ImplicitGeometry' || t === 'implicitRepresentation') { issue('implicit'); return; }
    for (const c of n.children) collect(c, lod, out, dim);
  };
  const srsDim = env && parseInt(env.attrs.srsDimension, 10) || 3;
  for (const f of members) {
    const out = new Map();
    collect(f, null, out, srsDim);
    if (!out.size) continue;
    const lods = [...out.keys()].sort((a, b) => b - a);
    let use = lods.find((k) => k > 0);
    if (use === undefined) use = lods[0];
    const nameEl = f.children.find((c) => local(c.tag) === 'name');
    feats.push({ type: local(f.tag), name: (nameEl && nameEl.text.trim()) || f.attrs['gml:id'] || '', rings: out.get(use), lod: use });
  }
  if (!feats.length) fail('citygml.err.nogeom');

  // coordinates
  const all = feats.flatMap((f) => f.rings.flat());
  const geo = GEOGRAPHIC.test(srs) || (!srs && all.every((p) => Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180));
  const lonFirst = /crs84/i.test(srs);
  let cx = 0, cy = 0, z0 = Infinity;
  for (const p of all) z0 = Math.min(z0, p[2]);
  if (geo) {
    let a = 0, b = 0; for (const p of all) { a += lonFirst ? p[1] : p[0]; b += lonFirst ? p[0] : p[1]; }
    cx = b / all.length; cy = a / all.length;   // cx = longitude, cy = latitude
  } else {
    let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity;
    for (const p of all) { mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mny = Math.min(mny, p[1]); mxy = Math.max(mxy, p[1]); }
    cx = (mnx + mxx) / 2; cy = (mny + mxy) / 2;
  }
  const kLat = 110574, kLon = 111320 * Math.cos(cy * Math.PI / 180);
  const to = (p) => {
    if (geo) { const lat = lonFirst ? p[1] : p[0], lon = lonFirst ? p[0] : p[1]; return [(lon - cx) * kLon * 1000, (lat - cy) * kLat * 1000, (p[2] - z0) * 1000]; }
    return [(p[0] - cx) * 1000, (p[1] - cy) * 1000, (p[2] - z0) * 1000];
  };
  const seen = new Map();
  const solids = [];
  let polygons = 0;
  for (const f of feats) {
    const m = mesh();
    for (const r of f.rings) { const g = polygon3(r.map(to)); if (g) { m.add(g.positions, g.indices); polygons++; } }
    if (m.empty) continue;
    const label = f.type + (f.name ? ' ' + f.name : '');
    const n = (seen.get(label) || 0) + 1; seen.set(label, n);
    solids.push(m.solid(n > 1 ? label + ' (' + n + ')' : label));
  }
  if (!solids.length) fail('citygml.err.nogeom');
  const types = {};
  for (const f of feats) types[f.type] = (types[f.type] || 0) + 1;
  return { solids, facts: { objects: solids.length, polygons, crs: srs ? srs.replace(/^.*\//, '') : 'none', types: Object.entries(types).map(([k, v]) => v + ' ' + k).join(', '), geo }, issues: [...issues].map(([key, n]) => ({ key, n })) };
}
