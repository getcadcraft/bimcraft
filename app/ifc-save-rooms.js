/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-save-rooms.js: what Save as IFC warns about before it writes. DOM-free; it only reads.
 *   roomWarnings(api, mid, W) → [{ kind: 'area-open' | 'room-outside' | 'room-open', id, name, storey }]
 *     .capped  only the first MAX_SPACES spaces were checked    .skipped  spaces with nothing to judge (no shape, no placement)
 *   area-open     an area whose boundary does not close (CadCraft_Area.Enclosed false)
 *   room-outside  a space from another program with no wall of its level around it
 *   room-open     such a space among the walls, but in no closed ring of them
 * Rooms BimCraft made are not listed: one is removed when its walls stop closing round it.
 * A level's walls are the walls standing at the space's height, taken in plan from their shapes (any program's walls).
 */
import { ids, val, inv4, mul4 } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { readAreas, AREA_PSET, ROOM_PSET } from './room-bounds.js';
import { planLoops, loopAt, inPoly } from './model-rooms.js';

export const MAX_SPACES = 2000;
const list = (w, cls, inherited = false) => { try { return ids(w.api, w.mid, cls, inherited); } catch (e) { return []; } };
const line = (w, id) => w.api.GetLine(w.mid, id, false);

/** The corners and triangles of a product's shape in the file's world, mm, Z up (null: it has none). */
function meshMm(w, id, unC) {
  const api = w.api;
  let flat;
  try { flat = api.GetFlatMesh(w.mid, id); } catch (e) { return null; }
  const pts = [], tris = [];
  for (let k = 0; k < flat.geometries.size(); k++) {
    const g = flat.geometries.get(k), M = mul4(unC, g.flatTransformation);
    const geo = api.GetGeometry(w.mid, g.geometryExpressID);
    const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize()), ix = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize());
    const at = pts.length;
    for (let i = 0; i + 5 < v.length; i += 6) {
      const x = M[0] * v[i] + M[4] * v[i + 1] + M[8] * v[i + 2] + M[12];
      const y = M[1] * v[i] + M[5] * v[i + 1] + M[9] * v[i + 2] + M[13];
      const z = M[2] * v[i] + M[6] * v[i + 1] + M[10] * v[i + 2] + M[14];
      pts.push([x * 1000, -z * 1000, y * 1000]);   // web-ifc's Y-up meters → IFC's Z-up mm
    }
    for (let i = 0; i + 2 < ix.length; i += 3) tris.push([at + ix[i], at + ix[i + 1], at + ix[i + 2]]);
    geo.delete?.();
  }
  flat.delete?.();
  return pts.length ? { pts, tris } : null;
}
const bbox = (pts) => pts.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.min(b[2], p[2]), Math.max(b[3], p[0]), Math.max(b[4], p[1]), Math.max(b[5], p[2])], [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
const area2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** A point inside a shape's footprint: the middle of its box, or the middle of its widest flat triangle when the box's middle is outside (an L). */
function footPoint(m) {
  const b = bbox(m.pts), c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2];
  let widest = null, size = 0;
  for (const t of m.tris) {
    const [p, q, r] = t.map((i) => m.pts[i]), A = area2(p, q, r);
    if (Math.abs(A) < 1) continue;
    const s = Math.sign(A);
    if (area2(p, q, c) * s >= 0 && area2(q, r, c) * s >= 0 && area2(r, p, c) * s >= 0) return c;
    if (Math.abs(A) > size) { size = Math.abs(A); widest = [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3]; }
  }
  return widest || c;
}
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const half = (src) => { const h = []; for (const q of src) { while (h.length > 1 && area2(h[h.length - 2], h[h.length - 1], q) <= 1e-6) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half([...p].reverse())];
}
const polyArea = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0)) / 2;

/** One wall in plan: its hull when the wall fills it (a straight wall), else the lines its upright faces make (curved, bent). */
function wallPlan(m) {
  const poly = hull(m.pts.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]));
  let flat = 0;
  const lines = [];
  for (const t of m.tris) {
    const [a, b, c] = t.map((i) => m.pts[i]), A = area2(a, b, c);
    const len = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1]));
    if (Math.abs(A) > len) { if (A > 0) flat += A / 2; continue; }
    const ends = [[a, b], [b, c], [c, a]].sort((x, y) => Math.hypot(y[1][0] - y[0][0], y[1][1] - y[0][1]) - Math.hypot(x[1][0] - x[0][0], x[1][1] - x[0][1]))[0];
    if (len > 1) lines.push(ends.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]));
  }
  const box = bbox(m.pts);
  return { z0: box[2], z1: box[5], ...(poly.length >= 3 && flat >= 0.8 * polyArea(poly) ? { poly, lines: [] } : { poly: null, lines }) };
}

export function roomWarnings(api, mid, W) {
  const w = new ModelWriter(W, api, mid);
  const out = [];
  out.capped = false; out.skipped = 0;
  const under = new Map();
  for (const rid of list(w, 'IFCRELAGGREGATES')) { const r = line(w, rid); for (const h of r.RelatedObjects || []) under.set(h.value, r.RelatingObject?.value); }
  let held = null;
  const levelOf = (id) => under.get(id) ?? (held ||= w.storeyOf()).get(id) ?? null;
  const levelName = (st) => (st === null || st === undefined ? '' : String(val(line(w, st)?.Name) || ''));
  const nameOf = (l) => String(val(l?.LongName) || val(l?.Name) || '');

  const areas = new Set();
  for (const a of readAreas(w)) {
    areas.add(a.id);
    // level and at (its point, plan mm): where Show looks, an open area having no shape
    if (!a.enclosed) out.push({ kind: 'area-open', id: a.id, name: a.name || a.number || '#' + a.id, storey: levelName(a.storey), level: a.storey, at: a.seed });
  }
  let spaces = list(w, 'IFCSPACE').filter((id) => !areas.has(id) && !w.readPset(id, ROOM_PSET) && !w.readPset(id, AREA_PSET));
  if (!spaces.length) return out;
  if (spaces.length > MAX_SPACES) { spaces = spaces.slice(0, MAX_SPACES); out.capped = true; }

  const unC = inv4(api.GetCoordinationMatrix(mid));
  const walls = [...list(w, 'IFCWALL', true), ...list(w, 'IFCCURTAINWALL')];
  // a curtain wall's shape is in its parts
  const parts = new Map();
  for (const rid of list(w, 'IFCRELAGGREGATES')) { const r = line(w, rid); parts.set(r.RelatingObject?.value, (r.RelatedObjects || []).map((h) => h.value)); }
  let plans = null;
  const wallPlans = () => plans ||= walls.flatMap((id) => (parts.get(id) || [id]).map((x) => meshMm(w, x, unC)).filter(Boolean).map(wallPlan));
  const rings = new Map();   // the walls at one height → their closed rings and the outline round them all
  const ringsAt = (z) => {
    const here = wallPlans().filter((p) => p.z0 <= z && p.z1 >= z);
    const key = here.map((p) => wallPlans().indexOf(p)).join(',');
    if (!rings.has(key)) {
      const loops = here.length ? planLoops(here.filter((p) => p.poly).map((p) => p.poly), { lines: here.flatMap((p) => p.lines) }) : null;
      rings.set(key, loops && { rooms: loops.rooms, all: hull(here.flatMap((p) => (p.poly || p.lines.flat()))) });
    }
    return rings.get(key);
  };
  for (const id of spaces) {
    const l = line(w, id), level = levelOf(id);
    const m = meshMm(w, id, unC);
    let at = null, z = 0;
    if (m) { const b = bbox(m.pts); at = footPoint(m); z = Math.min((b[2] + b[5]) / 2, b[2] + 1100); }
    else if (l.ObjectPlacement) { const M = api.GetWorldTransformMatrix(mid, l.ObjectPlacement.value); at = [M[12] * w.unitMm, M[13] * w.unitMm]; z = M[14] * w.unitMm + 1100; }
    if (!at) { out.skipped++; continue; }
    const r = ringsAt(z);
    if (!r || loopAt(r.rooms, at)) continue;   // no walls here: nothing to judge
    out.push({ kind: inPoly(at[0], at[1], r.all) ? 'room-open' : 'room-outside', id, name: nameOf(l) || '#' + id, storey: levelName(level) });
  }
  return out;
}
