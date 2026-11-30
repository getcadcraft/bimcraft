/* SPDX-License-Identifier: Apache-2.0 */
/**
 * space-boundaries.js — a room's height under its ceiling and its IfcRelSpaceBoundary lines (0.12, #1987). No DOM:
 * tools/bimcraft-test/export-tidy-test.mjs runs it in Node. model-slabs.js calls it each time a room (IfcSpace) is written.
 *
 *   spaceHeight(lv, loop, L, ceilings) → { h, full, ceiling }
 *     full = the level's height (to the level above); h = the height of the lowest ceiling drawn in that room (a ceiling by room whose
 *     seed is in it, or a ceiling by building whose outline holds it) when it is lower, else full. The IfcSpace is swept up by h, and
 *     its Height and NetVolume are measured with it, so a room under a 2550 mm ceiling on a 3300 mm level is 2550 mm tall.
 *   writeBoundaries(w, spaceId, loop, { L, h, floor, ceiling, old }) → how many written (old = the space's boundaries now: dropped first)
 *     One IfcRelSpaceBoundary (Name "1stLevel", PHYSICAL) per run of the room's outline along one wall: its ConnectionGeometry the wall
 *     face, an IfcSurfaceOfLinearExtrusion of that run (an open polyline in the space's axes) swept up by h; INTERNAL, or EXTERNAL when
 *     the wall is on the building's outline. The room's own floor (by room or building) and its ceiling: an IfcCurveBoundedPlane of the
 *     room's outline (with its holes) at 0 and at h, NOTDEFINED. Doors and windows are not cut out of the wall faces (1st level).
 *   boundaryIndex(w) → Map(space id → [IfcRelSpaceBoundary ids])
 * L is storeyLoops(w, storey) (model-slabs.js): its walls, wallPolys (wall GlobalId → plan outline), rooms and outlines.
 */
import { ids, val, deleteLine } from './ifc-util.js';
import { loopAt, labelPoint, ceilingLoop } from './model-rooms.js';
import { round } from './model-write.js';

const TOL = 1;   // mm: a room edge lies on a wall face
function onSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const u = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(a[0] + u * dx - p[0], a[1] + u * dy - p[1]) <= TOL;
}
const onRing = (p, ring) => ring.some((a, i) => onSeg(p, a, ring[(i + 1) % ring.length]));
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** Is the room `loop` inside building outline `o` (of the same level)? */
const inOutline = (L, o, loop) => !!o && loopAt([o], labelPoint(loop.poly)) === o;
const covers = (L, x, loop) => (x.mode === 'outline' ? !!ceilingLoop(x, L) && loopAt([ceilingLoop(x, L)], labelPoint(loop.poly)) !== null : x.mode === 'building' ? inOutline(L, loopAt(L.outlines, x.seed), loop) : loopAt(L.rooms, x.seed) === loop);

export function spaceHeight(lv, loop, L, ceilings = []) {
  const full = lv.above ? lv.above.elevation - lv.level.elevation : lv.level.height;
  let best = null;
  for (const c of ceilings) if (c.height > 0 && c.height < full && covers(L, c, loop) && (!best || c.height < best.height)) best = c;
  return { h: best ? best.height : full, full, ceiling: best };
}
/** The room's own floor slab among the level's floors (model-slabs.js readDerived), or null. */
export const floorOf = (L, loop, floors = []) => floors.find((f) => covers(L, f, loop)) || null;

export function boundaryIndex(w) {
  const m = new Map();
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCRELSPACEBOUNDARY', true); } catch (e) { return m; }
  for (const rid of list) {
    const s = w.api.GetLine(w.mid, rid, false)?.RelatingSpace?.value;
    if (s) { if (!m.has(s)) m.set(s, []); m.get(s).push(rid); }
  }
  return m;
}

function dropBoundaries(w, rels) {
  for (const rid of rels) {
    const l = w.api.GetLine(w.mid, rid, false);
    if (!l) continue;
    const cg = l.ConnectionGeometry?.value;
    w.touch(rid); deleteLine(w.api, w.mid, rid);
    if (cg) w.dropTree(cg);
  }
}

export function writeBoundaries(w, spaceId, loop, { L, h, floor = null, ceiling = null, old = [] }) {
  dropBoundaries(w, old);
  if (!(h > 0)) return 0;
  const idOf = new Map((L.walls || []).map((x) => [x.guid, x.id]));
  const polys = L.wallPolys || new Map();
  const ext = new Map();
  const isExt = (g) => {
    if (!ext.has(g)) { const poly = polys.get(g); ext.set(g, !!poly && (L.outlines || []).some((o) => o.poly.some((a, i) => onRing(mid(a, o.poly[(i + 1) % o.poly.length]), poly)))); }
    return ext.get(g);
  };
  const wallAt = (a, b) => { const p = mid(a, b); for (const [g, poly] of polys) if (idOf.has(g) && onRing(p, poly)) return g; return null; };
  const rel = (el, surf, io) => w.make('IFCRELSPACEBOUNDARY', w.guid(), w.ownerHistory(), w.L('1stLevel'), null, w.H(spaceId), w.H(el),
    w.H(w.make('IFCCONNECTIONSURFACEGEOMETRY', w.H(surf), null)), 'PHYSICAL', io);
  let n = 0;
  for (const ring of [loop.poly, ...(loop.holes || [])]) {
    const N = ring.length;
    if (N < 3) continue;
    const tags = ring.map((a, i) => wallAt(a, ring[(i + 1) % N]));
    let start = tags.findIndex((g, i) => g !== tags[(i - 1 + N) % N]);
    if (start < 0) start = 0;   // the whole ring along one wall (or none)
    for (let k = 0; k < N;) {
      const i = (start + k) % N, g = tags[i];
      let len = 1;
      while (k + len < N && tags[(start + k + len) % N] === g) len++;
      if (g) {
        const pts = [];
        for (let j = 0; j <= len; j++) pts.push(ring[(i + j) % N]);
        const prof = w.make('IFCARBITRARYOPENPROFILEDEF', 'CURVE', null, w.H(w.polyline2(pts)));
        const surf = w.make('IFCSURFACEOFLINEAREXTRUSION', w.H(prof), w.H(w.axis3(0, 0, 0, 0)), w.H(w.dir(0, 0, 1)), round(w.u(h)));
        rel(idOf.get(g), surf, isExt(g) ? 'EXTERNAL' : 'INTERNAL');
        n++;
      }
      k += len;
    }
  }
  const flat = (z) => w.make('IFCCURVEBOUNDEDPLANE', w.H(w.make('IFCPLANE', w.H(w.axis3(0, 0, z, 0)))), w.H(w.polyline2(loop.poly, true)), (loop.holes || []).map((x) => w.H(w.polyline2(x, true))));
  if (floor?.id && w.api.GetLine(w.mid, floor.id, false)) { rel(floor.id, flat(0), 'NOTDEFINED'); n++; }
  if (ceiling?.id && w.api.GetLine(w.mid, ceiling.id, false)) { rel(ceiling.id, flat(h), 'NOTDEFINED'); n++; }
  return n;
}

/** For tests: a boundary's element GlobalId and its INTERNAL / EXTERNAL. */
export function readBoundaries(w, spaceId) {
  return (boundaryIndex(w).get(spaceId) || []).map((rid) => {
    const l = w.api.GetLine(w.mid, rid, false);
    return { id: rid, element: l.RelatedBuildingElement?.value, guid: val(w.api.GetLine(w.mid, l.RelatedBuildingElement?.value, false)?.GlobalId), io: val(l.InternalOrExternalBoundary), geometry: l.ConnectionGeometry?.value ?? null };
  });
}
