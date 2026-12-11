/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * l3d-read.js — luminaire geometry for BimCraft (0.14 CVT.3 wave 2): L3D (.l3d, the open luminaire-geometry format: a zip with structure.xml and one
 * OBJ per part) and GLDF (.gldf, the open luminaire-data container: a zip with product.xml whose geometry is an .l3d inside it). Written from the sample files
 * and the formats' public descriptions. structure.xml nests Geometry (partName, Position in the format's units, Rotation in degrees about x, y, z, GeometryReference
 * to a GeometryFileDefinition with its own units) inside Joints / Geometries; LightEmittingObjects (Circle / Rectangle) sit on a part. Z is up; luminaires that hang have
 * their body below z = 0. Each referenced OBJ becomes one solid per part; each light-emitting object a thin plate.
 * Not carried over: materials / colors, joints' axes (the default pose is drawn), face assignments, photometry (the GLDF's .ies / .ldt), variants and options.
 *   l3dToSolids(fileOrBytes) → { solids, facts: { parts, emitters, name }, issues }      gldfToSolids(file) → same + { product }
 */
import { ZipIndex } from './bundle/read.js';
import { parseXml } from './interop/xml.js';
import { readObj } from './obj-ifc.js';
import { prism } from './industry-geom.js';

const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
const num = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
const kids = (n, name) => (n && n.children ? n.children.filter((c) => c.tag === name) : []);
const kid = (n, name) => kids(n, name)[0] || null;
const UNITS = { m: 1000, mm: 1, cm: 10, in: 25.4, ft: 304.8 };

function rot(rx, ry, rz) {   // degrees, R = Rz * Ry * Rx
  const a = rx * Math.PI / 180, b = ry * Math.PI / 180, c = rz * Math.PI / 180;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return [[cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa], [sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa], [-sb, cb * sa, cb * ca]];
}
const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const app = (T, p) => [T.R[0][0] * p[0] + T.R[0][1] * p[1] + T.R[0][2] * p[2] + T.t[0], T.R[1][0] * p[0] + T.R[1][1] * p[1] + T.R[1][2] * p[2] + T.t[1], T.R[2][0] * p[0] + T.R[2][1] * p[1] + T.R[2][2] * p[2] + T.t[2]];
const place = (parent, node, k) => {   // child's Position is in the parent's frame, scaled to mm by the structure's unit k
  const P = kid(node, 'Position'), Rn = kid(node, 'Rotation');
  const R = rot(num(Rn && Rn.attrs.x), num(Rn && Rn.attrs.y), num(Rn && Rn.attrs.z)), t = [num(P && P.attrs.x) * k, num(P && P.attrs.y) * k, num(P && P.attrs.z) * k];
  return { R: mul(parent.R, R), t: app(parent, t) };
};

export async function l3dToSolids(input) {
  let zip;
  try { zip = await ZipIndex.open(input); } catch (e) { fail('l3d.err.zip'); }
  if (!zip.has('structure.xml')) fail('l3d.err.nostructure');
  let root;
  try { root = parseXml((await zip.text('structure.xml', { max: 16 * 1024 * 1024 })).replace(/<!DOCTYPE[^>]*>/, '')); } catch (e) { fail('l3d.err.xml'); }
  if (root.tag !== 'Luminaire') fail('l3d.err.notl3d');
  const issues = new Map(), issue = (k) => issues.set(k, (issues.get(k) || 0) + 1);
  const header = kid(root, 'Header'), name = (kid(header, 'Name') || { text: '' }).text || 'Luminaire';
  const defs = new Map();
  for (const d of kids(kid(root, 'GeometryDefinitions'), 'GeometryFileDefinition')) defs.set(d.attrs.id, { file: d.attrs.filename, k: UNITS[String(d.attrs.units || 'm').toLowerCase()] || 1000 });
  const unit = 1000;   // structure positions are in meters (the format's rule)
  const solids = [], facts = { parts: 0, emitters: 0, name };
  const cache = new Map();
  const objOf = async (id) => {
    if (cache.has(id)) return cache.get(id);
    const d = defs.get(id); if (!d) { issue('missing'); cache.set(id, null); return null; }
    const entry = zip.names().find((n) => n === d.file || n.endsWith('/' + d.file));
    if (!entry) { issue('missing'); cache.set(id, null); return null; }
    let r; try { r = readObj(await zip.text(entry, { max: 64 * 1024 * 1024 }), { unit: Object.keys(UNITS).find((u) => UNITS[u] === d.k) || 'm', yUp: false }); } catch (e) { issue('badobj'); cache.set(id, null); return null; }
    cache.set(id, r); return r;
  };
  const walk = async (geo, parent) => {
    const T = place(parent, geo, unit);
    const ref = kid(geo, 'GeometryReference');
    if (ref) {
      const r = await objOf(ref.attrs.geometryId);
      if (r) {
        const positions = [], indices = [];
        for (const o of r.solids) { const base = positions.length / 3; for (let i = 0; i < o.positions.length; i += 3) positions.push(...app(T, [o.positions[i], o.positions[i + 1], o.positions[i + 2]])); for (const ix of o.indices) indices.push(ix + base); }
        if (indices.length) { solids.push({ name: 'Part: ' + (geo.attrs.partName || ref.attrs.geometryId), positions, indices }); facts.parts++; }
      }
    }
    for (const leo of kids(kid(geo, 'LightEmittingObjects'), 'LightEmittingObject')) {
      const L = place(T, leo, unit), c = kid(leo, 'Circle'), rc = kid(leo, 'Rectangle');
      let poly = null;
      if (c) { const r = num(c.attrs.diameter) * 500; poly = Array.from({ length: 24 }, (_, i) => [r * Math.cos(i * Math.PI / 12), r * Math.sin(i * Math.PI / 12)]); }
      else if (rc) { const w = num(rc.attrs.sizeX) * 500, h = num(rc.attrs.sizeY) * 500; poly = [[-w, -h], [w, -h], [w, h], [-w, h]]; }
      if (!poly) { issue('emitter'); continue; }
      const p = prism(poly, -1, 1), positions = [];
      for (let i = 0; i < p.positions.length; i += 3) positions.push(...app(L, [p.positions[i], p.positions[i + 1], p.positions[i + 2]]));
      solids.push({ name: 'Light emitting: ' + (leo.attrs.partName || 'LEO'), positions, indices: p.indices }); facts.emitters++;
    }
    for (const j of kids(kid(geo, 'Joints'), 'Joint')) {
      const JT = place(T, j, unit);
      for (const g of kids(kid(j, 'Geometries'), 'Geometry')) await walk(g, JT);
    }
  };
  const I = { R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] };
  const top = kid(root, 'Structure');
  for (const g of kids(top, 'Geometry')) await walk(g, I);
  if (!solids.length) fail('l3d.err.empty');
  return { solids, facts, issues: [...issues].map(([key, n]) => ({ key, n })) };
}

export async function gldfToSolids(file) {
  let zip;
  try { zip = await ZipIndex.open(file); } catch (e) { fail('l3d.err.zip'); }
  if (!zip.has('product.xml')) fail('gldf.err.noproduct');
  const prod = await zip.text('product.xml', { max: 16 * 1024 * 1024 });
  const nm = /<ProductMetaData>[\s\S]*?<Name>\s*<Locale[^>]*>([^<]*)<\/Locale>/.exec(prod);
  const geo = zip.names().find((n) => /\.l3d$/i.test(n));
  let r;
  if (geo) r = await l3dToSolids(await zip.read(geo, { max: 128 * 1024 * 1024 }));
  else {   // no L3D: GLDF's own simple geometry (a cuboid, millimeters), drawn as a box with its top face at z = 0
    const cu = /<Cuboid>\s*<Width>([\d.]+)<\/Width>\s*<Length>([\d.]+)<\/Length>\s*<Height>([\d.]+)<\/Height>/.exec(prod);
    const cy = /<Cylinder>\s*<Diameter>([\d.]+)<\/Diameter>\s*<Height>([\d.]+)<\/Height>/.exec(prod);
    if (!cu && !cy) fail('gldf.err.nogeometry');
    const g = cu ? prism([[-cu[1] / 2, -cu[2] / 2], [cu[1] / 2, -cu[2] / 2], [cu[1] / 2, cu[2] / 2], [-cu[1] / 2, cu[2] / 2]], -cu[3], 0) : prism(Array.from({ length: 32 }, (_, i) => [cy[1] / 2 * Math.cos(i * Math.PI / 16), cy[1] / 2 * Math.sin(i * Math.PI / 16)]), -cy[2], 0);
    r = { solids: [{ name: 'Body (simple geometry)', positions: g.positions, indices: g.indices }], facts: { parts: 1, emitters: 0, name: 'Luminaire' }, issues: [] };
  }
  r.facts.product = nm ? nm[1] : r.facts.name;
  r.facts.photometry = zip.names().filter((n) => /\.(ies|ldt)$/i.test(n)).length;
  return r;
}
