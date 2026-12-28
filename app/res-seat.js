/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-seat.js — MW.1482: any placed part seated on the walls of ONE chosen linked model, in one undo step. No DOM
 * (bin/test-bimcraft.mjs --linkrooms runs it in Node). Wall devices go through res-elec.js planSeat unchanged; here are the
 * other kinds and the one write for all of them.
 *
 *   seatables(w) → [{ guid, kind, ids, type }]   what can be seated: kind = 'device' | 'ceiling' | 'radiator' | 'terminal' |
 *        'equipment' | 'fixture' | 'furniture' | 'part' | 'pipe' | 'duct'; ids = the express ids a click in a view picks
 *   planSeatParts(w, guids, { link, reach, gap, clearance: { pipe, duct }, wallsOf }) → { writes, seated, left }   nothing written
 *        seated [{ guid, kind, moved_mm, turned_deg, wall }] · left [{ guid, kind, why }]
 *        why: 'reach' | 'angle' (a run not along a wall) | 'bent' (a run with corners) | 'pinned' | 'hosted' | 'tear' | 'level' | 'gone'
 *   seatParts(guids, opts) → op   the plan written in one change; its result carries `seated` and `left`
 *   syncSeatedParts(wallsOf) → op · seatedPartsOff(w, wallsOf)   seated parts follow the link when it is reloaded or placed elsewhere
 *
 * The rules. A PART has a footprint in plan (a box in its own axes). Its back is the side its kind defines (a library item: +Y,
 * the insertion point's side; a radiator, a convector, a wall-hung boiler and other equipment drawn from a wall face: -Y at y = 0);
 * a kind with none is turned by the smallest angle that puts a side along the wall. The back goes on the wall face, or `gap` off
 * it; height and level stay. A straight RUN within 5 degrees of a wall face is made parallel and moved until its outside
 * (insulation included) is `clearance` off the face. Runs joined to it keep their own line and get longer or shorter; when
 * that cannot be done the run is left ('tear'). A riser is seated like a part.
 *
 * A seated part keeps CadCraft_LinkSeat: the link, its wall, and where it stands from that wall. One moved by hand since is
 * no longer where the set says and is left alone when the link moves.
 */
import { round } from './model-write.js';
import { op } from './model-ops.js';
import { val, inv4, apply4 } from './ifc-util.js';
import { pinGuard } from './pin-core.js';
import { trianglesMm } from './link-source.js';
import { DEVICES, ELEC_PSET, SEAT_REACH, readDevices, planSeat, writeSeatedDevicesIn, moveDeviceIn } from './res-elec.js';
import { placedItems, moveItemsIn } from './model-move.js';
import { readEquipment, changeEquipmentIn, buildEquipment, portsAt } from './mep/equipment.js';
import { readRuns, regenMep, setRunIn, sectionOf, planLayout, readFixturePorts } from './mep-model.js';
import { follow } from './mep/follow.js';

export const SEAT_PSET = 'CadCraft_LinkSeat';
export const SEAT_GAP = { min: 0, max: 1000, start: 0 };
export const SEAT_CLEARANCE = { min: 0, max: 1000, pipe: 25, duct: 50 };
const PARALLEL = 5;   // degrees
const D2R = Math.PI / 180;
const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, lo, hi, dflt) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, Number(v))) : dflt);
const okWall = (h) => !!h && typeof h.guid === 'string' && h.guid !== '' && [h.a, h.b].every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) && h.t > 0;
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const turn = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

// ------------------------------------------------------------------------------------------------------------ what can be seated
const ITEM_KIND = (cls) => (/SANITARYTERMINAL/i.test(cls) ? 'fixture' : /FURNITURE|FURNISHING/i.test(cls) ? 'furniture' : /SPACEHEATER/i.test(cls) ? 'radiator' : /AIRTERMINAL/i.test(cls) ? 'terminal' : 'part');
const eqKind = (k) => (k === 'radiator' || k === 'convector' ? 'radiator' : /^(diffuser|grille|terminal)/.test(k) ? 'terminal' : 'equipment');
/** Every part of the model the command takes. Read once for a selection. */
export function seatables(w) {
  const out = [], seen = new Set();
  const add = (x) => { if (x.guid && !seen.has(x.guid)) { seen.add(x.guid); out.push(x); } };
  for (const d of readDevices(w)) add({ guid: d.guid, kind: DEVICES[d.kind].mount === 'wall' ? 'device' : 'ceiling', type: 'device', ids: [d.id], o: d });
  for (const e of readEquipment(w)) add({ guid: e.guid, kind: eqKind(e.kind), type: 'equipment', ids: [e.id], o: e });
  for (const it of placedItems(w)) add({ guid: it.guid, kind: ITEM_KIND(w.api.GetLine(w.mid, it.id, false).constructor?.name || ''), type: 'item', ids: [it.id], o: it });
  for (const r of readRuns(w)) add({ guid: r.guid, kind: r.kind, type: 'run', ids: [r.id, ...(r.parts || [])], o: r });
  return out;
}

// ------------------------------------------------------------------------------------------------------------ parts with a footprint
/** A wall in the frame used here: its start, its direction u, its normal n, its length. */
const frame = (h) => { const L = d2(h.a, h.b), u = [(h.b[0] - h.a[0]) / (L || 1), (h.b[1] - h.a[1]) / (L || 1)]; return { ...h, L, u, n: [-u[1], u[0]] }; };
const rotate = (p, deg) => { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; };
const corners = (b) => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];

/** A part's footprint in its own axes [x0, y0, x1, y1] (mm), where its back is (degrees of the outward normal, or null) and where it stands. */
function shapeOf(w, s) {
  const o = s.o;
  if (s.type === 'device') { const b = DEVICES[o.kind].body; return { at: o.at, rot: turn(o.angle / D2R - 90), box: [-b.w / 2, -b.d / 2, b.w / 2, b.d / 2], back: null }; }
  if (s.type === 'equipment') {
    const pts = [];
    for (const e of buildEquipment(o.kind, o.values).built.plan) {
      if (e.type === 'circle') pts.push([e.x - e.r, e.y - e.r], [e.x + e.r, e.y + e.r]);
      else for (const p of e.pts || []) pts.push(Array.isArray(p) ? p : [p.x, p.y]);
    }
    const box = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    // drawn from the wall face out: all of it on the +y side of the insertion point
    if (box[1] >= -0.5) { box[1] = 0; return { at: [o.x, o.y], rot: o.rot || 0, box, back: -90 }; }
    return { at: [o.x, o.y], rot: o.rot || 0, box, back: null };
  }
  // a library item: its footprint from its shape, in its own axes; its back is +y (libitem.js)
  const P = trianglesMm(w, s.ids[0]).positions, Mi = inv4(w.storeyWorld(o.storey));
  let box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) {
    const q = apply4(Mi, P[i], P[i + 1], P[i + 2]), l = rotate([q[0] - o.x, q[1] - o.y], -o.rot);
    box = [Math.min(box[0], l[0]), Math.min(box[1], l[1]), Math.max(box[2], l[0]), Math.max(box[3], l[1])];
  }
  if (!Number.isFinite(box[0])) box = [0, 0, 0, 0];
  return { at: [o.x, o.y], rot: o.rot, box, back: 90 };
}
/** Where a part goes on the nearest wall face within reach: { at, rot, wall, side, along, dist } or null. */
export function seatSpot(walls, sh, { reach, gap }) {
  const c = rotate([(sh.box[0] + sh.box[2]) / 2, (sh.box[1] + sh.box[3]) / 2], sh.rot), centre = [sh.at[0] + c[0], sh.at[1] + c[1]];
  const now = corners(sh.box).map((p) => { const q = rotate(p, sh.rot); return [sh.at[0] + q[0], sh.at[1] + q[1]]; });
  let best = null;
  for (const h of walls) {
    const f = frame(h);
    if (f.L < 1) continue;
    const rel = (p) => [(p[0] - f.a[0]) * f.u[0] + (p[1] - f.a[1]) * f.u[1], (p[0] - f.a[0]) * f.n[0] + (p[1] - f.a[1]) * f.n[1]];
    const side = rel(centre)[1] >= 0 ? 1 : -1, R = now.map(rel);
    const lo = Math.min(...R.map((p) => p[0])), hi = Math.max(...R.map((p) => p[0]));
    if (hi <= -f.t / 2 || lo >= f.L + f.t / 2) continue;   // not alongside this wall
    const dist = Math.min(...R.map((p) => side * p[1])) - f.t / 2;
    if (Math.abs(dist) > reach + 1e-6) continue;
    if (!best || Math.abs(dist) < Math.abs(best.dist)) best = { f, side, dist, u: rel(centre)[0] };
  }
  if (!best) return null;
  const { f, side } = best, out = [f.n[0] * side, f.n[1] * side], face = Math.atan2(out[1], out[0]) / D2R;
  // the back to the wall; a kind with no back turns by the smallest angle that puts a side along it
  let rot;
  if (sh.back !== null) rot = face + 180 - sh.back;
  else rot = sh.rot + ((((face - sh.rot) % 90) + 135) % 90) - 45;
  rot = turn(rot);
  if (Math.abs(rot - Math.round(rot)) < 1e-6) rot = Math.round(rot);
  const R = corners(sh.box).map((p) => rotate(p, rot));
  const depth = Math.min(...R.map((p) => p[0] * out[0] + p[1] * out[1]));
  const mid = rotate([(sh.box[0] + sh.box[2]) / 2, (sh.box[1] + sh.box[3]) / 2], rot);
  const along = best.u - (mid[0] * f.u[0] + mid[1] * f.u[1]), off = f.t / 2 + gap - depth;   // of the insertion point
  const at = [r3(f.a[0] + f.u[0] * along + out[0] * off), r3(f.a[1] + f.u[1] * along + out[1] * off)];
  return { at, rot: r3(rot), wall: f.guid, side, along: r3(along), dist: r3(off - f.t / 2), turn: r3(turn(rot - face)) };
}

// ------------------------------------------------------------------------------------------------------------ runs
const halfOf = (r) => { const s = sectionOf(r); return (s ? (s.round ? s.od : s.w) / 2 : 0) + (Number(r.insulation) || 0); };
const planLen = (pts) => Math.max(0, ...pts.map((p) => d2(p, pts[0])));
export const isRiser = (r) => planLen(r.points) < 2;
/** A straight run in plan: its two far points (the ends), or null when it has corners. */
function straight(r) {
  const P = r.points, A = P[0], B = P[P.length - 1], L = d2(A, B);
  if (L < 100) return null;
  const u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
  let last = -1;
  for (const p of P) {
    const s = (p[0] - A[0]) * u[0] + (p[1] - A[1]) * u[1], off = Math.abs((p[0] - A[0]) * -u[1] + (p[1] - A[1]) * u[0]);
    if (off > 2 || s < last - 2) return null;
    last = s;
  }
  return { A, B, L, u };
}
/** The wall a straight run goes along and the line it moves to: { wall, side, o, u } | { why }. */
function runLine(walls, r, { reach, clearance }) {
  const g = straight(r);
  if (!g) return { why: 'bent' };
  const half = halfOf(r), M = [(g.A[0] + g.B[0]) / 2, (g.A[1] + g.B[1]) / 2];
  let best = null, near = false;
  for (const h of walls) {
    const f = frame(h);
    if (f.L < 1) continue;
    const s = (p) => (p[0] - f.a[0]) * f.u[0] + (p[1] - f.a[1]) * f.u[1], off = (M[0] - f.a[0]) * f.n[0] + (M[1] - f.a[1]) * f.n[1];
    const lo = Math.min(s(g.A), s(g.B)), hi = Math.max(s(g.A), s(g.B));
    if (hi < -f.t || lo > f.L + f.t) continue;   // not alongside this wall
    const dist = Math.abs(off) - f.t / 2 - half;
    if (Math.abs(dist) > reach + 1e-6) continue;
    near = true;
    const c = Math.abs(g.u[0] * f.u[0] + g.u[1] * f.u[1]);
    if (c < Math.cos(PARALLEL * D2R) - 1e-9 || Math.min(hi, f.L) - Math.max(lo, 0) < Math.min(200, g.L / 2)) continue;
    if (!best || Math.abs(dist) < Math.abs(best.dist)) best = { f, dist, side: off >= 0 ? 1 : -1 };
  }
  if (!best) return { why: near ? 'angle' : 'reach' };
  const { f, side } = best, k = f.t / 2 + clearance + half, sign = g.u[0] * f.u[0] + g.u[1] * f.u[1] >= 0 ? 1 : -1;
  return { f, side, wall: f.guid, off: k, u: [f.u[0] * sign, f.u[1] * sign], o: [f.a[0] + f.n[0] * side * k, f.a[1] + f.n[1] * side * k] };
}
const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0];
/** Where the line (o, u) crosses the line of the leg p→q in plan; null when they are nearly parallel. */
function crossing(o, u, p, q) {
  const L = d2(p, q);
  if (L < 1) return null;
  const v = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], k = cross2(u, v);
  if (Math.abs(k) < Math.sin(20 * D2R)) return null;
  const t = cross2([p[0] - o[0], p[1] - o[1]], v) / k;
  return [o[0] + u[0] * t, o[1] + u[1] * t];
}
/** Is point q on the leg a→b, away from its ends? (a sloped run is stored level: its fall is added when drawn) */
function onLeg(a, b, q, sloped, ends = 1) {
  const L = d2(a, b);
  if (L < 1) return false;
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s = (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1];
  if (!(s > ends && s < L - ends) || Math.abs(cross2([q[0] - a[0], q[1] - a[1]], u)) > 3) return false;
  const z = a[2] + (b[2] - a[2]) * s / L;
  return Math.abs((q[2] || 0) - z) <= (sloped ? 300 : 3);
}
const same = (p, q, sloped) => d2(p, q) <= 3 && Math.abs((p[2] || 0) - (q[2] || 0)) <= (sloped ? 300 : 3);

/**
 * The points run R (and what is joined to it) takes when R goes to `target` = a function of each of its points. `set` = every run
 * of the level, with the points planned so far. → Map(run → new points) | null (something would come apart).
 * A joined run keeps its own line: its end slides along it to where that line crosses R's new one.
 */
function follows(set, R, line, ports) {
  const project = (p) => { const s = (p[0] - line.o[0]) * line.u[0] + (p[1] - line.o[1]) * line.u[1]; return [r3(line.o[0] + line.u[0] * s), r3(line.o[1] + line.u[1] * s), p[2] || 0]; };
  const next = new Map(), P = R.points, n = P.length, out = P.map(project);
  const others = set.filter((x) => x !== R && x.kind === R.kind && x.storey === R.storey);
  const pts = (x) => next.get(x) || x.points;
  const end = (x, k) => (k ? x.points.length - 1 : 0);
  const moved = (a, b) => d2(a, b) > 0.5;
  const sloped = (x) => x.slope > 0 || R.slope > 0;
  /** end k of x slides along its own last leg to q */
  const slide = (x, k, q) => {
    const Q = x.points, i = end(x, k), j = k ? i - 1 : 1;
    if (x.ends[k]) return false;
    const old = Q[i], keep = Q[j];
    if (d2(old, keep) < 1) {   // a vertical last leg: only a run that is all riser, held by nothing else, is carried along
      if (!isRiser(x) || x.ends[1 - k] || others.some((o) => o !== x && [0, 1].some((e) => same(o.points[end(o, e)], Q[end(x, 1 - k)], sloped(o))))) return false;
      next.set(x, Q.map((p) => [q[0], q[1], p[2] || 0]));
      return true;
    }
    if ((q[0] - keep[0]) * (old[0] - keep[0]) + (q[1] - keep[1]) * (old[1] - keep[1]) <= 0 || d2(q, keep) < 50) return false;
    const M = pts(x).slice();
    M[i] = [r3(q[0]), r3(q[1]), old[2] || 0];
    // nothing that stands on the leg may be left behind
    for (const o of others) if (o !== x) for (const e of [0, 1]) { const p = o.points[end(o, e)]; if (onLeg(keep, old, p, sloped(x)) && !onLeg(keep, M[i], p, sloped(x), 0)) return false; }
    next.set(x, M);
    return true;
  };
  for (const k of [0, 1]) {
    const i = k ? n - 1 : 0, E = P[i];
    const joints = [];
    for (const x of others) {
      for (const e of [0, 1]) if (same(x.points[end(x, e)], E, sloped(x))) { const Q = x.points, a = Q[end(x, e)], b = Q[e ? Q.length - 2 : 1]; joints.push({ x, e, leg: [b, a], host: false }); }
      for (let j = 0; j < x.points.length - 1; j++) if (onLeg(x.points[j], x.points[j + 1], E, sloped(x))) joints.push({ x, leg: [x.points[j], x.points[j + 1]], host: true });
    }
    for (const c of joints) {
      let q;
      if (d2(c.leg[0], c.leg[1]) < 1) {   // joined by a vertical leg
        q = project(E);
        if (moved(q, E) && (c.host || !slide(c.x, c.e, q))) return null;
      } else {
        q = crossing(line.o, line.u, c.leg[0], c.leg[1]);
        if (!q) { q = project(E); if (moved(q, E)) return null; }
        if (c.host) { if (!onLeg(c.leg[0], c.leg[1], [q[0], q[1], E[2] || 0], sloped(c.x), 50) && moved(q, E)) return null; } else if (moved(q, E) && !slide(c.x, c.e, q)) return null;
      }
      if (joints.length > 1 && c !== joints[0] && d2(q, out[i]) > 1) return null;
      out[i] = [r3(q[0]), r3(q[1]), E[2] || 0];
    }
    if (moved(out[i], E) && (R.ends[k] || ports.some((p) => p.storey === R.storey && d2(p.p, E) <= 3))) return null;
  }
  // branches that end on a leg of R slide along their own line to R's new one
  for (const x of others) for (const e of [0, 1]) {
    const q0 = x.points[end(x, e)];
    let leg = -1;
    for (let j = 0; j < n - 1; j++) if (onLeg(P[j], P[j + 1], q0, sloped(x))) leg = j;
    if (leg < 0) continue;
    const Q = x.points, inner = Q[e ? Q.length - 2 : 1];
    const q = d2(inner, q0) < 1 ? project(q0) : crossing(line.o, line.u, inner, q0);
    if (!q) return null;
    if (moved(q, q0) && !slide(x, e, q)) return null;
    if (!onLeg(out[0], out[n - 1], [q[0], q[1], q0[2] || 0], true, 20)) return null;
  }
  if (d2(out[0], out[n - 1]) < 100 || (out[n - 1][0] - out[0][0]) * (P[n - 1][0] - P[0][0]) + (out[n - 1][1] - out[0][1]) * (P[n - 1][1] - P[0][1]) <= 0) return null;
  next.set(R, out);
  return next;
}
/** A riser moved as a whole: the runs joined to its ends must be able to reach it along their own line. */
function followsRiser(set, R, at, ports) {
  const d = [at[0] - R.points[0][0], at[1] - R.points[0][1]], next = new Map([[R, R.points.map((p) => [r3(p[0] + d[0]), r3(p[1] + d[1]), p[2] || 0])]]);
  if (Math.hypot(...d) <= 0.5) return next;
  if (R.ends[0] || R.ends[1]) return null;
  for (const E of [R.points[0], R.points[R.points.length - 1]]) {
    if (ports.some((p) => p.storey === R.storey && d2(p.p, E) <= 3)) return null;
    for (const x of set) {
      if (x === R || x.kind !== R.kind || x.storey !== R.storey) continue;
      for (let j = 0; j < x.points.length - 1; j++) if (onLeg(x.points[j], x.points[j + 1], E, x.slope > 0)) return null;
      for (const e of [0, 1]) {
        const i = e ? x.points.length - 1 : 0, q0 = x.points[i];
        if (!same(q0, E, x.slope > 0)) continue;
        const inner = x.points[e ? i - 1 : 1], q = [q0[0] + d[0], q0[1] + d[1], q0[2] || 0];
        const L = d2(inner, q0);
        if (x.ends[e] || L < 1 || Math.abs(cross2([q[0] - q0[0], q[1] - q0[1]], [(q0[0] - inner[0]) / L, (q0[1] - inner[1]) / L])) > 1 || (q[0] - inner[0]) * (q0[0] - inner[0]) + (q[1] - inner[1]) * (q0[1] - inner[1]) <= 0) return null;
        const M = (next.get(x) || x.points).slice(); M[i] = q; next.set(x, M);
      }
    }
  }
  return next;
}
/** Would the level still lay out with these points? (a leg too short for its fittings refuses) */
function lays(set, storey, next) {
  try { planLayout(set.filter((x) => x.storey === storey).map((x) => ({ ...x, points: (next.get(x) || x.points).map((p) => p.slice()) }))); return true; } catch (e) { return false; }
}
/** Would the runs fixed to this piece of equipment still reach it at its new place? */
function canFollow(runs, eq, spot) {
  const list = runs.filter((r) => r.storey === eq.storey);
  if (!list.some((r) => r.ends.some((f) => f?.eq === eq.guid))) return true;
  const at = new Map(portsAt({ ...eq, x: spot.at[0], y: spot.at[1], rot: spot.rot }).map((p) => [p.name, p.at]));
  const copy = list.map((r) => ({ ...r, points: r.points.map((p) => p.slice()) })), moves = [];
  for (const r of copy) r.ends.forEach((f, k) => { if (f?.eq === eq.guid && at.has(f.port)) moves.push({ run: r, end: k, to: at.get(f.port).map((v) => r3(v)) }); });
  try { return !!follow(copy, moves, { check: (rs) => { try { planLayout(rs.map((r) => ({ ...r, points: r.points.map((p) => p.slice()) }))); return null; } catch (e) { return rs[0]?.guid; } } }); } catch (e) { return false; }
}

// ------------------------------------------------------------------------------------------------------------ the plan
export function planSeatParts(w, guids, { link, reach, gap, clearance = {}, wallsOf }) {
  const far = clamp(reach, SEAT_REACH.min, SEAT_REACH.max, SEAT_REACH.start), g = clamp(gap, SEAT_GAP.min, SEAT_GAP.max, SEAT_GAP.start);
  const clear = { pipe: clamp(clearance.pipe, SEAT_CLEARANCE.min, SEAT_CLEARANCE.max, SEAT_CLEARANCE.pipe), duct: clamp(clearance.duct, SEAT_CLEARANCE.min, SEAT_CLEARANCE.max, SEAT_CLEARANCE.duct) };
  const all = new Map(seatables(w).map((s) => [s.guid, s])), want = [...new Set(guids)];
  const per = new Map();
  const wallsAt = (storey) => { if (!per.has(storey)) per.set(storey, (wallsOf(storey, link) || []).filter((x) => okWall(x) && x.link === link)); return per.get(storey); };
  const seated = [], left = [], writes = { devices: [], parts: [], runs: new Map() };
  const leave = (s, guid, why) => left.push({ guid, kind: s?.kind || '', why });
  const pinned = (id) => { try { if (id !== null && id !== undefined) pinGuard(w, id); return false; } catch (e) { return true; } };

  const wallDevices = want.filter((x) => all.get(x)?.kind === 'device');
  if (wallDevices.length) {
    const plan = planSeat(w, wallDevices, { link, reach: far, wallsOf });
    writes.devices = plan.writes;
    seated.push(...plan.seated.map((x) => ({ guid: x.guid, kind: 'device', moved_mm: x.moved_mm, turned_deg: 0, wall: x.wall })));
    left.push(...plan.left.map((x) => ({ guid: x.guid, kind: 'device', why: x.why })));
  }
  const runs = readRuns(w);
  let ports = null;
  const connected = () => (ports ||= readFixturePorts(w).filter((p) => p.connected));
  // the runs: one at a time, each on the points planned before it
  const set = runs.map((r) => ({ ...r, points: r.points.map((p) => p.slice()) }));
  for (const guid of want) {
    const s = all.get(guid);
    if (!s) { leave(null, guid, 'gone'); continue; }
    if (s.kind === 'device') continue;
    if (!s.o.storey) { leave(s, guid, 'level'); continue; }
    const walls = wallsAt(s.o.storey);
    if (s.type === 'run') {
      const R = set.find((x) => x.guid === guid);
      let next = null, wall = null, side = 1, frameOf = null, turned = 0;
      if (isRiser(R)) {
        const half = halfOf(R), spot = seatSpot(walls, { at: R.points[0], rot: 0, box: [-half, -half, half, half], back: null }, { reach: far, gap: g });
        if (!spot) { leave(s, guid, 'reach'); continue; }
        // a round thing has no turn: the place is from the face alone
        const f = frame(walls.find((x) => x.guid === spot.wall)), u = (R.points[0][0] - f.a[0]) * f.u[0] + (R.points[0][1] - f.a[1]) * f.u[1], k = spot.side * (f.t / 2 + g + half);
        const at = [f.a[0] + f.u[0] * u + f.n[0] * k, f.a[1] + f.u[1] * u + f.n[1] * k];
        next = followsRiser(set, R, at, connected()); wall = spot.wall; side = spot.side; frameOf = f;
      } else {
        const line = runLine(walls, R, { reach: far, clearance: clear[R.kind] });
        if (line.why) { leave(s, guid, line.why); continue; }
        const before = straight(R);
        next = follows(set, R, line, connected()); wall = line.wall; side = line.side; frameOf = line.f;
        turned = Math.acos(Math.min(1, Math.abs(before.u[0] * line.u[0] + before.u[1] * line.u[1]))) / D2R;
      }
      const changes = next && [...next].filter(([x, P]) => P.some((p, i) => d2(p, x.points[i]) > 0.05));
      if (changes?.some(([x]) => pinned(x.id))) { leave(s, guid, 'pinned'); continue; }
      if (!next || (changes.length && !lays(set, R.storey, next))) { leave(s, guid, 'tear'); continue; }
      const mid = (P) => [(P[0][0] + P[P.length - 1][0]) / 2, (P[0][1] + P[P.length - 1][1]) / 2];
      const moved = d2(mid(R.points), mid(next.get(R)));
      for (const [x, P] of changes) { x.points = P; writes.runs.set(x.guid, { ...(writes.runs.get(x.guid) || {}), id: x.id, storey: x.storey, points: P }); }
      writes.runs.set(guid, { id: R.id, storey: R.storey, points: R.points, seat: { wall, side, f: frameOf } });
      seated.push({ guid, kind: s.kind, moved_mm: round(moved, 1), turned_deg: round(turned, 2), wall });
      continue;
    }
    if (s.type === 'item' && s.o.tilted) { leave(s, guid, 'hosted'); continue; }
    const sh = shapeOf(w, s), spot = seatSpot(walls, sh, { reach: far, gap: g });
    if (!spot) { leave(s, guid, 'reach'); continue; }
    const moved = d2(spot.at, sh.at), turned = turn(spot.rot - sh.rot), changes = moved > 0.5 || Math.abs(turned) > 0.01;
    if (changes && pinned(s.ids[0])) { leave(s, guid, 'pinned'); continue; }
    if (changes && s.type === 'item' && connected().some((p) => p.owner === s.ids[0])) { leave(s, guid, 'tear'); continue; }
    if (changes && s.type === 'equipment' && !canFollow(runs, s.o, spot)) { leave(s, guid, 'tear'); continue; }
    writes.parts.push({ s, spot, changes });
    seated.push({ guid, kind: s.kind, moved_mm: round(changes ? moved : 0, 1), turned_deg: round(changes ? turned : 0, 2), wall: spot.wall });
  }
  return { writes, seated, left };
}

// ------------------------------------------------------------------------------------------------------------ writing
const L = (w, k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v))];
function markPart(w, id, link, spot, at, rot) {
  w.upsertPset(id, SEAT_PSET, [['Link', 'IFCIDENTIFIER', String(link)], ['Wall', 'IFCIDENTIFIER', spot.wall], ['Side', 'IFCINTEGER', spot.side], L(w, 'Along', spot.along), L(w, 'Dist', spot.dist), ['Turn', 'IFCREAL', round(spot.turn, 6)], L(w, 'X', at[0]), L(w, 'Y', at[1]), ['Rot', 'IFCREAL', round(rot, 6)]]);
}
/** A run's record: each point from the wall, and the points as they are now. */
function markRun(w, id, link, { wall, side, f }, points) {
  const rel = points.map((p) => [r3((p[0] - f.a[0]) * f.u[0] + (p[1] - f.a[1]) * f.u[1]), r3(side * ((p[0] - f.a[0]) * f.n[0] + (p[1] - f.a[1]) * f.n[1]) - f.t / 2)]);
  w.upsertPset(id, SEAT_PSET, [['Link', 'IFCIDENTIFIER', String(link)], ['Wall', 'IFCIDENTIFIER', wall], ['Side', 'IFCINTEGER', side], ['FromWallMm', 'IFCTEXT', JSON.stringify(rel)], ['PointsMm', 'IFCTEXT', JSON.stringify(points.map((p) => [r3(p[0]), r3(p[1])]))]]);
}
/** One part moved to a spot inside a running writer. */
function putPart(w, s, at, rot) {
  if (s.type === 'item') moveItemsIn(w, [{ guid: s.guid, x: at[0], y: at[1], rot }]);
  else if (s.type === 'equipment') changeEquipmentIn(w, s.guid, { x: at[0], y: at[1], rot });
  else {
    const d = s.o;
    w.upsertPset(d.id, ELEC_PSET, [['Angle', 'IFCREAL', round(turn(rot + 90), 4)]]);
    moveDeviceIn(w, s.guid, at[0] - d.at[0], at[1] - d.at[1]);
  }
}
function writeRuns(w, list) {
  const now = new Map(readRuns(w).map((r) => [r.guid, r])), storeys = new Set();
  for (const [guid, c] of list) { const r = now.get(guid); if (!r) continue; setRunIn(w, { ...r, points: c.points }); storeys.add(r.storey); }
  for (const st of storeys) regenMep(w, st);
}
export function seatParts(guids, opts) {
  return op((w) => {
    const { writes, seated, left } = planSeatParts(w, guids, opts), ids = [];
    ids.push(...writeSeatedDevicesIn(w, writes.devices, opts.link));
    for (const { s, spot, changes } of writes.parts) {
      if (changes) putPart(w, s, spot.at, spot.rot);
      markPart(w, s.ids[0], opts.link, spot, spot.at, spot.rot);
      ids.push(s.ids[0]);
    }
    writeRuns(w, writes.runs);
    for (const c of writes.runs.values()) if (c.seat) { markRun(w, c.id, opts.link, c.seat, c.points); ids.push(c.id); }
    return { id: ids[0] ?? null, ids, seated, left };
  });
}

// ------------------------------------------------------------------------------------------------------------ following the link
function offParts(w, wallsOf) {
  const per = new Map(), parts = [], runs = new Map();
  const wallFor = (storey, link, guid) => {
    const k = storey + '|' + link;
    if (!per.has(k)) per.set(k, (wallsOf(storey, link) || []).filter(okWall));
    const h = per.get(k).find((x) => x.guid === guid);
    return h ? frame(h) : null;
  };
  let set = null, ports = null;
  for (const s of seatables(w)) {
    if (s.kind === 'device' || !s.o.storey) continue;
    const ps = w.readPset(s.ids[0], SEAT_PSET);
    if (!ps?.Link || !ps.Wall) continue;
    const link = String(ps.Link), side = Number(ps.Side) < 0 ? -1 : 1, mm = (v) => (Number(v) || 0) * w.unitMm;
    const f = wallFor(s.o.storey, link, String(ps.Wall));
    if (!f) continue;
    if (s.type === 'run') {
      let rel, was;
      try { rel = JSON.parse(String(ps.FromWallMm)); was = JSON.parse(String(ps.PointsMm)); } catch (e) { continue; }
      set ||= readRuns(w).map((r) => ({ ...r, points: r.points.map((p) => p.slice()) }));
      ports ||= readFixturePorts(w).filter((p) => p.connected);
      const R = set.find((x) => x.guid === s.guid);
      if (!R || !Array.isArray(rel) || rel.length !== R.points.length || !Array.isArray(was) || was.length !== R.points.length || R.points.some((p, i) => d2(p, was[i]) > 1)) continue;   // changed by hand since
      const to = rel.map(([u, d]) => [f.a[0] + f.u[0] * u + f.n[0] * side * (f.t / 2 + d), f.a[1] + f.u[1] * u + f.n[1] * side * (f.t / 2 + d)]);
      if (to.every((p, i) => d2(p, R.points[i]) < 0.5)) continue;
      let next;
      if (isRiser(R)) next = followsRiser(set, R, to[0], ports);
      else { const len = d2(to[0], to[to.length - 1]); if (len < 100) continue; next = follows(set, R, { o: to[0], u: [(to[to.length - 1][0] - to[0][0]) / len, (to[to.length - 1][1] - to[0][1]) / len] }, ports); }
      if (!next || !lays(set, R.storey, next)) continue;
      let changed = false;
      for (const [x, P] of next) if (P.some((p, i) => d2(p, x.points[i]) > 0.5)) { x.points = P; runs.set(x.guid, { ...(runs.get(x.guid) || {}), id: x.id, points: P }); changed = true; }
      if (changed) runs.set(s.guid, { id: R.id, points: R.points, link, seat: { wall: f.guid, side, f } });
      continue;
    }
    const at = s.type === 'device' ? s.o.at : [s.o.x, s.o.y], rot = s.type === 'device' ? turn(s.o.angle / D2R - 90) : s.o.rot || 0;
    if (d2(at, [mm(ps.X), mm(ps.Y)]) > 1 || Math.abs(turn(rot - (Number(ps.Rot) || 0))) > 0.5) continue;   // moved by hand since
    const out = [f.n[0] * side, f.n[1] * side], spot = { wall: f.guid, side, along: mm(ps.Along), dist: mm(ps.Dist), turn: Number(ps.Turn) || 0 };
    const to = [r3(f.a[0] + f.u[0] * spot.along + out[0] * (f.t / 2 + spot.dist)), r3(f.a[1] + f.u[1] * spot.along + out[1] * (f.t / 2 + spot.dist))];
    const r = r3(turn(Math.atan2(out[1], out[0]) / D2R + spot.turn));
    if (d2(to, at) < 0.5 && Math.abs(turn(r - rot)) < 0.01) continue;
    try { pinGuard(w, s.ids[0]); } catch (e) { continue; }
    parts.push({ s, spot, link, at: to, rot: r });
  }
  return { parts, runs };
}
/** How many seated parts no longer stand where their linked wall is (a read). */
export function seatedPartsOff(w, wallsOf) { const x = offParts(w, wallsOf); return x.parts.length + [...x.runs.values()].filter((r) => r.seat).length; }
export function syncSeatedParts(wallsOf) {
  return op((w) => {
    const { parts, runs } = offParts(w, wallsOf), ids = [];
    for (const p of parts) { putPart(w, p.s, p.at, p.rot); markPart(w, p.s.ids[0], p.link, p.spot, p.at, p.rot); ids.push(p.s.ids[0]); }
    writeRuns(w, runs);
    for (const c of runs.values()) if (c.seat) { markRun(w, c.id, c.link, c.seat, c.points); ids.push(c.id); }
    return { id: ids[0] ?? null, ids, moved: ids.length };
  });
}
