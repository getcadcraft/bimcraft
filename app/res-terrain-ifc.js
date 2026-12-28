/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-terrain-ifc.js: the ground out of an IFC file (0.13 FX.720, SITE-SPEC 2.4 last paragraph): CivilCraft's IFC ground (IFC4X3
 * IfcTriangulatedIrregularNetwork, IFC4 IfcTriangulatedFaceSet) or another BimCraft model's terrain, as the surface the Terrain tool
 * offers beside a LandXML file's. No DOM; the file is opened in a second model id of the page's engine and closed again.
 *
 *   surfacesFromModel(api, mid) → { unit: 'mm', surfaces: [{ name, pts: [{ x, y, z }] (mm, placed), faces: [[i, j, k]], guid, source }], notes: [] }
 *       every IfcGeographicElement .TERRAIN. with a triangulated body; a closed body (BimCraft's own: top, sides, bottom) gives its
 *       upward faces, which are the ground; a surface wound the other way is turned over
 *   readIfcSurfaces(api, bytes) → the same, opening the bytes as a second model and closing it (also when it fails)
 *   ifcTerrainSpec(surface, extra) → { points, faces, source: 'ifc', … }   what placeTerrain / replaceTerrainSurface take
 */
import { ids, val, apply4 } from './ifc-util.js';
import { lengthUnitMm } from './ifc-util.js';
import { t as tr } from './i18n.js';

const MAX_POINTS = 2000000;
const list = (v) => (Array.isArray(v) ? v : []);
function faceSetOf(api, mid, id) {
  // the product's Body items that are triangulated: IfcTriangulatedFaceSet or the IFC4X3 network (the same attributes)
  const l = api.GetLine(mid, id, false);
  const out = [];
  if (!l?.Representation) return out;
  let pds;
  try { pds = api.GetLine(mid, l.Representation.value, false); } catch (e) { return out; }
  for (const r of list(pds?.Representations)) {
    let rep; try { rep = api.GetLine(mid, r.value, false); } catch (e) { continue; }
    for (const it of list(rep?.Items)) {
      let item; try { item = api.GetLine(mid, it.value, false); } catch (e) { continue; }
      if (item?.Coordinates && item?.CoordIndex) out.push(item);
    }
  }
  return out;
}
/** The upward triangles with no other upward triangle above their middle (found through a grid of cells). */
function uppermost(tris) {
  const ups = tris.filter((t) => t[3]);
  if (!ups.length) return tris;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of ups) for (let k = 0; k < 3; k++) { x0 = Math.min(x0, t[k].x); x1 = Math.max(x1, t[k].x); y0 = Math.min(y0, t[k].y); y1 = Math.max(y1, t[k].y); }
  const cell = Math.max(1, Math.sqrt((x1 - x0) * (y1 - y0) / ups.length) * 2), grid = new Map();
  const at = (v, o) => Math.floor((v - o) / cell);
  for (const t of ups) for (let i = at(Math.min(t[0].x, t[1].x, t[2].x), x0); i <= at(Math.max(t[0].x, t[1].x, t[2].x), x0); i++) for (let j = at(Math.min(t[0].y, t[1].y, t[2].y), y0); j <= at(Math.max(t[0].y, t[1].y, t[2].y), y0); j++) { const key = i + ',' + j; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(t); }
  return ups.filter((t) => {
    const x = (t[0].x + t[1].x + t[2].x) / 3, y = (t[0].y + t[1].y + t[2].y) / 3, z = (t[0].z + t[1].z + t[2].z) / 3;
    return !(grid.get(at(x, x0) + ',' + at(y, y0)) || []).some((u) => {
      if (u === t) return false;
      const [a, b, c] = u, d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
      const l1 = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / d, l2 = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / d, l3 = 1 - l1 - l2;
      return l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9 && l1 * a.z + l2 * b.z + l3 * c.z > z + 0.5;
    });
  });
}
export function surfacesFromModel(api, mid) {
  const notes = [], surfaces = [];
  const unitMm = lengthUnitMm(api, mid);
  let els = [];
  try { els = ids(api, mid, 'IFCGEOGRAPHICELEMENT').concat(ids(api, mid, 'IFCSLAB')); } catch (e) { els = []; }
  let n = 0;
  for (const id of els) {
    const l = api.GetLine(mid, id, false);
    // MW.1535: a BimCraft ground saved as a slab is a ground too
    if (val(l.PredefinedType) !== 'TERRAIN' && !(val(l.ObjectType) === 'Terrain' && val(l.PredefinedType) === 'USERDEFINED')) continue;
    n++;
    const name = val(l.Name) || tr('res.lx.surface', { n });
    const sets = faceSetOf(api, mid, id);
    if (!sets.length) { notes.push(tr('res.ifc.nobody', { name })); continue; }
    let M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    try { if (l.ObjectPlacement) { M = [...api.GetWorldTransformMatrix(mid, l.ObjectPlacement.value)]; M[12] *= unitMm; M[13] *= unitMm; M[14] *= unitMm; } } catch (e) { /* no placement: identity */ }
    const pts = [], key = new Map(), faces = [];
    let up = 0, down = 0;
    const tris = [];
    for (const set of sets) {
      let cl; try { cl = api.GetLine(mid, set.Coordinates.value, false); } catch (e) { continue; }
      const P = list(cl?.CoordList).map((p) => { const [x, y, z] = list(p).map((c) => Number(val(c))); const q = apply4(M, x * unitMm, y * unitMm, (z || 0) * unitMm); return { x: q[0], y: q[1], z: q[2] }; });
      const pn = list(set.PnIndex).map((v) => Number(val(v)) - 1), at = (k) => P[pn.length ? pn[k - 1] : k - 1];
      for (const t3 of list(set.CoordIndex)) {
        const a = at(Number(val(t3[0]))), b = at(Number(val(t3[1]))), c = at(Number(val(t3[2])));
        if (!a || !b || !c) continue;
        const nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        if (Math.abs(nz) < 1e-9) continue;   // a vertical wall (a closed body's sides) or a sliver
        if (nz > 0) up++; else down++;
        tris.push([a, b, c, nz > 0]);
      }
    }
    const top = sets.length > 1 ? uppermost(tris) : tris;   // MW.1535: a layered ground is one solid per layer: only what lies on top is the ground
    const wantUp = up > 0;   // closed bodies: the top; a network wound the other way: its only faces, turned over
    const idx = (p) => { const k = Math.round(p.x) + ',' + Math.round(p.y) + ',' + Math.round(p.z); let i = key.get(k); if (i === undefined) { i = pts.length; key.set(k, i); pts.push({ x: p.x, y: p.y, z: p.z }); } return i; };
    for (const [a, b, c, isUp] of top) {
      if (isUp !== wantUp) continue;
      const i = idx(a), j = idx(b), k = idx(c);
      if (i === j || j === k || i === k) continue;
      faces.push(wantUp ? [i, j, k] : [i, k, j]);
    }
    if (pts.length < 3 || !faces.length) { notes.push(tr('res.lx.empty', { name })); continue; }
    if (pts.length > MAX_POINTS) { notes.push(tr('res.ifc.big', { name, n: pts.length.toLocaleString('en-US') })); continue; }
    surfaces.push({ name, pts, faces, guid: val(l.GlobalId), source: 'ifc' });
  }

  return { unit: 'mm', surfaces, notes };
}
export function readIfcSurfaces(api, bytes) {
  const mid = api.OpenModel(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), { COORDINATE_TO_ORIGIN: false });
  try { return surfacesFromModel(api, mid); } finally { try { api.CloseModel(mid); } catch (e) { /* already closed */ } }
}
export function ifcTerrainSpec(surface, extra = {}) { return { points: surface.pts, faces: surface.faces, source: 'ifc', ...extra }; }
