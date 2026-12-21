/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * cityjson-read.js — a CityJSON city model (OGC CityJSON 1.x / 2.0: a JSON file with "CityObjects", shared "vertices" and an optional integer
 * "transform") read into solids for BimCraft (0.14 CVT.3 wave 2). Written from the public CityJSON encoding. Each city object that has geometry becomes one
 * mesh element named after its type and id (a Building and its BuildingParts stay separate); where an object has several levels of detail the highest
 * is used. Geometry types MultiSurface, CompositeSurface, Solid, MultiSolid and CompositeSolid are read (outer ring of every surface; interior rings are
 * not cut out). Coordinates: a projected CRS is shifted to the model's center (lowest point at 0); a geographic CRS (EPSG 4326, 6697 ... as latitude, longitude, height)
 * becomes local metres around the center.
 * Buildings with a readable footprint do not come in as meshes but as building masses with their attributes (MW.966, cityjson-mass.js).
 * Not carried over: appearance (materials, textures), templates (GeometryInstance), points and lines.
 *   cityjsonFrame(d) → { P(i) → mm, geo }   the model's own coordinates, shared with the masses
 *   cityjsonToSolids(text, { skip }) → { solids, facts: { objects, surfaces, crs }, issues: [{ key, n }] }   skip = ids taken as masses
 */
import { polygon3, mesh } from './industry-geom.js';
import { cityjsonClass, surfaceClass, cityRows } from './cityjson-classes.js';

const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
const GEOGRAPHIC = /(4326|4979|6697|6668|4612|6667|4258|4937|4269|7912|9057)\b|crs84/i;
const SURFACE_DEPTH = { MultiSurface: 0, CompositeSurface: 0, Solid: 1, MultiSolid: 2, CompositeSolid: 2 };

/** Every surface (an array of rings, ring = vertex indices) in a boundaries array of the given nesting depth (0 = list of surfaces). */
function surfaces(b, depth, out) {
  if (depth > 0) { for (const x of b) surfaces(x, depth - 1, out); return; }
  for (const s of b) if (Array.isArray(s) && Array.isArray(s[0])) out.push(s);
}

export function cityjsonParse(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { fail('cityjson.err.json'); }
  if (!d || d.type !== 'CityJSON' || !d.CityObjects || !Array.isArray(d.vertices)) fail('cityjson.err.notcityjson');
  return d;
}

export function cityjsonFrame(d) {
  const sc = (d.transform && d.transform.scale) || [1, 1, 1], tr = (d.transform && d.transform.translate) || [0, 0, 0];
  const V = d.vertices, n = V.length;
  const X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n);
  for (let i = 0; i < n; i++) { const v = V[i]; X[i] = v[0] * sc[0] + tr[0]; Y[i] = v[1] * sc[1] + tr[1]; Z[i] = v[2] * sc[2] + tr[2]; }
  const crs = String((d.metadata && d.metadata.referenceSystem) || '');
  const geo = GEOGRAPHIC.test(crs);
  // bounds → center
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity;
  for (let i = 0; i < n; i++) { if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i]; if (Y[i] < y0) y0 = Y[i]; if (Y[i] > y1) y1 = Y[i]; if (Z[i] < z0) z0 = Z[i]; }
  if (!n) fail('cityjson.err.empty');
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const kE = 111320 * Math.cos(cx * Math.PI / 180);   // geographic: vertex = (latitude, longitude, height): metres per degree east at the center latitude
  const P = geo ? (i) => [(Y[i] - cy) * kE * 1000, (X[i] - cx) * 110540 * 1000, (Z[i] - z0) * 1000] : (i) => [(X[i] - cx) * 1000, (Y[i] - cy) * 1000, (Z[i] - z0) * 1000];
  return { P, geo, crs: crs.replace(/^.*\/(\d+)$/, 'EPSG:$1') || 'none' };
}

/** Surfaces of a boundaries array with the semantic kind and material index of each (any nesting depth). */
function tagged(b, sem, mat, depth, types, out) {
  const at = (x, i) => (Array.isArray(x) ? x[i] : x);
  if (depth > 0) { b.forEach((x, i) => tagged(x, at(sem, i), at(mat, i), depth - 1, types, out)); return; }
  b.forEach((s, i) => {
    if (!Array.isArray(s) || !Array.isArray(s[0])) return;
    const k = at(sem, i), m = at(mat, i);
    out.push({ ring: s[0], kind: Number.isInteger(k) ? types[k]?.type || '' : '', mat: Number.isInteger(m) ? m : (Number.isInteger(mat) ? mat : -1) });
  });
}
const area3 = (P) => { let x = 0, y = 0, z = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); } return Math.hypot(x, y, z) / 2; };
/** The color of a material of appearance.materials: diffuse color and transparency, or null. */
function materialColor(d, i) {
  const m = d.appearance?.materials?.[i]; if (!m) return null;
  const c = Array.isArray(m.diffuseColor) ? m.diffuseColor : Array.isArray(m.ambientColor) ? m.ambientColor : null;
  if (!c || c.length < 3 || !c.slice(0, 3).every((v) => Number.isFinite(+v))) return null;
  const t = Number(m.transparency);
  return { color: c.slice(0, 3).map((v) => Math.min(1, Math.max(0, +v))), transparency: Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0 };
}

/** classes = { surfaces: bool } switches on the MW.1063 reading: IFC class, attributes and colors on every element, and (surfaces) buildings as their semantic surfaces. */
export function cityjsonToSolids(text, { skip = null, classes = null } = {}) {
  const d = typeof text === 'string' ? cityjsonParse(text) : text;
  const issues = new Map(), issue = (k, n = 1) => issues.set(k, (issues.get(k) || 0) + n);
  const { P, crs } = cityjsonFrame(d);
  const solids = [], facts = { objects: 0, surfaces: 0, crs };
  const unknown = new Set();
  let groups_out = null;
  const themeOf = (g) => { const t = g.material && Object.keys(g.material)[0]; return t ? g.material[t] : null; };
  for (const [id, o] of Object.entries(d.CityObjects)) {
    if (!o.geometry || !o.geometry.length || skip?.has(id)) continue;
    let best = null;
    for (const g of o.geometry) { const lod = parseFloat(g.lod); if (!(g.type in SURFACE_DEPTH)) { issue('kinds'); continue; } if (!best || lod > parseFloat(best.lod)) best = g; }
    if (!best) continue;
    if (!classes) {
      const surf = []; surfaces(best.boundaries, SURFACE_DEPTH[best.type], surf);
      const m = mesh();
      for (const s of surf) {
        const ring = s[0]; if (!ring || ring.length < 3) continue;
        const pts = ring.map(P);
        const poly = polygon3(pts); if (!poly) { issue('degenerate'); continue; }
        m.add(poly.positions, poly.indices); facts.surfaces++;
      }
      if (m.empty) continue;
      solids.push(m.solid(o.type + ' ' + id));
      facts.objects++;
      continue;
    }
    const cls = cityjsonClass(o.type);
    if (!cls.known) { unknown.add(cls.otype || '?'); issue('unknowntypes'); }
    const th = themeOf(best);
    const list = []; tagged(best.boundaries, best.semantics?.values ?? null, th ? (th.values ?? th.value ?? null) : null, SURFACE_DEPTH[best.type], best.semantics?.surfaces || [], list);
    // meshes by group: one per semantic kind for a building read as surfaces, else one for the whole object
    const split = /^Building(Part)?$/.test(o.type) && best.semantics && list.some((s) => s.kind);
    const groups = new Map();
    for (const s of list) {
      if (!s.ring || s.ring.length < 3) continue;
      const poly = polygon3(s.ring.map(P)); if (!poly) { issue('degenerate'); continue; }
      const key = split ? s.kind || '' : '';
      let g = groups.get(key); if (!g) groups.set(key, g = { m: mesh(), area: new Map() });
      g.m.add(poly.positions, poly.indices); facts.surfaces++;
      g.area.set(s.mat, (g.area.get(s.mat) || 0) + area3(s.ring.map(P)));
    }
    if (!groups.size) continue;
    const props = cityRows(id, o.attributes, o.type);
    let asm = -1;
    if (split) { asm = (groups_out ||= []).length; groups_out.push({ name: o.type + ' ' + id }); }
    for (const [key, g] of groups) {
      if (g.m.empty) continue;
      const sc = split ? surfaceClass(key) : { ...cls, word: '' };
      const sol = g.m.solid(o.type + ' ' + id + (split ? ' ' + sc.word : ''));
      sol.ifc = sc.ifc; sol.predef = sc.predef; sol.otype = split ? (sc.ifc === 'IFCBUILDINGELEMENTPROXY' ? sc.word : null) : cls.otype; sol.props = props;
      if (split) sol.group = asm;
      // the color of the largest area; two colors inside one element are counted
      let top = -1, topA = -1; const seen = new Set();
      for (const [mi, a] of g.area) { const c = materialColor(d, mi); if (!c) continue; seen.add(c.color.join() + c.transparency); if (a > topA) { topA = a; top = mi; } }
      if (top >= 0) { const c = materialColor(d, top); sol.parts = [{ indices: sol.indices, color: c.color, transparency: c.transparency }]; facts.colored = (facts.colored || 0) + 1; if (seen.size > 1) issue('mixedcolors'); }
      solids.push(sol);
      (facts.classes ||= {})[sol.ifc] = (facts.classes[sol.ifc] || 0) + 1;
    }
    facts.objects++;
  }
  if (!solids.length && !skip?.size) fail('cityjson.err.empty');
  const out = { solids, groups: groups_out || [], facts, issues: [...issues].map(([key, c]) => ({ key, n: c, ...(key === 'unknowntypes' ? { names: [...unknown].join(', ') } : {}) })) };
  return out;
}
