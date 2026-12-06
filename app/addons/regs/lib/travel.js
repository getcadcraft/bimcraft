/* SPDX-License-Identifier: Apache-2.0 */
/**
 * travel.js — escape travel distance from the model (0.13 FX.722, UK packs; the `regs` add-on). No DOM: tools/bimcraft-test/regs-test.mjs runs it in Node.
 *
 *   travelRows(snap, loops, stairs, profile, { levelName }) → rows   (rules fire.travel.direct.max and fire.travel.route.max)
 *
 * For every named room, the distance from the FARTHEST point of the room to the nearest exit on the same storey:
 *   direct  the straight line from that point to the nearest exit point (an exterior door, or the foot of a stair on the storey);
 *   route   the way out: straight inside each room to a door, through the door, straight across the next room to the next door, on to an
 *           exit. Doors are the nodes of a graph (a door joins the two rooms it opens between, found as routeGraph in route.js finds them);
 *           the shortest way out of each door is worked out once (Dijkstra) and each corner of the room adds its straight leg to its best door.
 * The farthest point of a room is taken among the corners of its outline (for a room that is convex the farthest point is always a corner).
 *
 * What it does NOT know, said in the Help and in the pack notes:
 *   - Straight legs ignore furniture, partitions that are not rooms, and a room outline that is not convex (an L-shaped room's leg may cut the corner).
 *   - Which exits are protected: a stair counts as an exit by its foot only when it stands on that storey, and the model does not say whether it is
 *     a protected stair. A room on a storey with no exit (the arrival of a stair from below is not modelled) is "not worked out", never failed.
 *   - Whether escape is possible in one direction or more than one: the pack's single limit is applied.
 * A guide only: the registered professional and the local authority decide.
 */
import { loopAt } from '../../../model-rooms.js';
import { routeGraph } from './route.js';
import { row } from './rows.js';

const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Rooms of the model with their outline: [{ id, label, storey, poly, ref }] (same ids as routeGraph). */
function roomsOf(snap, loops) {
  const seen = new Set(), out = [];
  for (const sp of snap.derived?.spaces || []) {
    const L = loops.get(sp.storey), loop = L && loopAt(L.rooms, sp.seed);
    if (!loop || !(loop.area > 0) || seen.has(loop)) continue;
    seen.add(loop);
    const id = sp.guid || String(sp.id ?? '');
    out.push({ id, label: [sp.number, sp.name].filter(Boolean).join(' ') || id, storey: sp.storey, poly: loop.poly || [], loop });
  }
  return out;
}

/** Distances: { direct, route } per room id (mm, or null where not worked out), plus the exits found. */
export function travelDistances(snap, loops, stairs = []) {
  const rooms = roomsOf(snap, loops), graph = routeGraph(snap, loops);
  const roomIds = new Set(rooms.map((r) => r.id));
  const res = new Map();
  const storeys = [...new Set(rooms.map((r) => r.storey))];
  for (const sy of storeys) {
    const inS = rooms.filter((r) => r.storey === sy);
    const ids = new Set(inS.map((r) => r.id));
    // nodes: every door that touches a room of this storey; exits: an exterior door, or the foot of a stair that stands on this storey
    const nodes = graph.doors.filter((d) => (d.a && ids.has(d.a)) || (d.b && ids.has(d.b))).map((d) => ({ at: [d.at[0], d.at[1]], a: d.a && ids.has(d.a) ? d.a : null, b: d.b && ids.has(d.b) ? d.b : null, exit: d.b === null && d.a !== null, dist: Infinity }));
    const exits = nodes.filter((n) => n.exit).map((n) => n.at);
    const L = loops.get(sy);
    for (const st of stairs || []) {
      if (st.storey !== sy || !Array.isArray(st.start) || !L) continue;
      const lp = loopAt(L.rooms, st.start), host = lp && inS.find((r) => r.loop === lp);
      if (!host) continue;
      exits.push([st.start[0], st.start[1]]);
      nodes.push({ at: [st.start[0], st.start[1]], a: host.id, b: null, exit: true, dist: Infinity });
    }
    for (const n of nodes) if (n.exit) n.dist = 0;
    // Dijkstra over the nodes: two nodes that open onto the same room are a straight leg apart
    const done = new Set();
    for (;;) {
      let best = null;
      for (const n of nodes) if (!done.has(n) && n.dist < Infinity && (!best || n.dist < best.dist)) best = n;
      if (!best) break;
      done.add(best);
      for (const m of nodes) {
        if (done.has(m) || m === best) continue;
        const shared = [best.a, best.b].some((x) => x && (x === m.a || x === m.b));
        if (shared) m.dist = Math.min(m.dist, best.dist + d2(best.at, m.at));
      }
    }
    for (const r of inS) {
      if (!r.poly.length || !exits.length) { res.set(r.id, { direct: null, route: null }); continue; }
      const mine = nodes.filter((n) => n.a === r.id || n.b === r.id);
      let direct = 0, route = 0, routeOk = mine.some((n) => n.dist < Infinity);
      for (const v of r.poly) {
        direct = Math.max(direct, Math.min(...exits.map((e) => d2(v, e))));
        if (routeOk) route = Math.max(route, Math.min(...mine.filter((n) => n.dist < Infinity).map((n) => d2(v, n.at) + n.dist)));
      }
      res.set(r.id, { direct, route: routeOk ? route : null });
    }
  }
  for (const r of rooms) if (!res.has(r.id)) res.set(r.id, { direct: null, route: null });
  return { rooms, res, graph, roomIds };
}

export function travelRows(snap, loops, stairs, profile, { levelName = () => '' } = {}) {
  if (!profile || !snap) return [];
  const rd = profile.rule('fire.travel.direct.max'), rr = profile.rule('fire.travel.route.max');
  if (!rd && !rr) return [];
  const { rooms, res } = travelDistances(snap, loops, stairs);
  const out = [];
  for (const r of rooms) {
    const v = res.get(r.id) || {}, where = [r.label, levelName(r.storey)].filter(Boolean).join(' ');
    if (rd) out.push(row('room', where, rd, v.direct ?? null, r.id));
    if (rr) out.push(row('room', where, rr, v.route ?? null, r.id));
  }
  return out;
}
