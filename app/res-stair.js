/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-stair.js — stairs (0.5 part 4, RC.3): straight, L (a landing at the turn), U (a landing between two flights) and L
 * with winders; risers and treads worked out from the floor-to-floor height and the code limits (labelled defaults);
 * handrails with balusters on the open sides; the stairwell cut in the floor above. No DOM: bin/test-bimcraft.mjs --res.
 *
 *   STAIR_KINDS · STAIR_LIMITS · stairLayout(spec) → { n, riser, tread, run, pieces, outline, sides, walk, checks }
 *   readStairs(w) · placeStair({ level, start, angle, kind, turn, width, … }) → op · changeStair(guid, ch) → op · changeStairIn(w, guid, ch) ·
 *   removeStairs([guid]) → op · syncStairs(w, storey) (res-follow.js: a level's height or the floor above changed)
 *
 * spec: { kind: 'straight'|'l'|'u'|'winder', turn: 'left'|'right', start: [x, y] (the middle of the bottom step's front edge,
 * plan mm), angle (deg, the way up), width, height (floor to floor), riserMax, tread, split (0–1: where the turn falls), gap
 * (between a U's flights), railings: 'both'|'left'|'right'|'none' (seen walking up), railHeight }.
 * Risers: n = ⌈height / riserMax⌉, each height / n; treads n − 1 (the floor above is the last step), each `tread` deep. A
 * landing counts as one tread at its height; winders are three treads fanned round the inside corner.
 * Labelled defaults after the usual residential code: riser at most 7¾", tread at least 10", 36" wide, 6'-8" headroom,
 * handrails 34"–38" above the nosings (36"). The checks say which are met; a designer or the building official decides.
 *
 * Written as IfcStair (.STRAIGHT_RUN_STAIR. / .QUARTER_TURN_STAIR. / .HALF_TURN_STAIR. / .QUARTER_WINDING_STAIR.) contained
 * in the bottom level, aggregating an IfcStairFlight per flight (NumberOfRisers, NumberOfTreads, RiserHeight, TreadLength;
 * each step a block one riser deep), an IfcSlab .LANDING. per landing, an IfcStairFlight .WINDER. for winders and an
 * IfcRailing .HANDRAIL. per railed side; Pset_StairCommon; CadCraft_Stair (the spec, TopLevel, ShapeKey); the stairwell:
 * an IfcOpeningElement voiding each floor slab of the level above (CadCraft_StairWell Stair = the stair's GlobalId).
 */
import { ModelWriter, round } from './model-write.js';
import { readLevels } from './model-levels.js';
import { planLoops } from './model-rooms.js';
import { railingParts, railingItems } from './res-railing.js';
import { ids, val } from './ifc-util.js';
import { pinGuardGuid } from './pin-core.js';
import { cleanShowOn, cleanShowAs, showOnText } from './through-show.js';   // MW.711: which other plans show a stair, and how
import { syncCut, floorsAbove } from './headroom-cut.js';
import { t as tr } from './i18n.js';
import { FLOOR, CEIL, stairAdvice, spiralAdvice, advise } from './draw-advice.js';   // 0.10 BK.73: unusual sizes are advised, not refused
import { ringArea as area } from './geom2d.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { groundLookup, readTerrain } from './res-terrain.js';   // 0.16 MW.1182: a stair whose foot ends on the ground
import { addGroundFollower } from './ground-followers.js';

const IN = 25.4;
export const STAIR_PSET = 'CadCraft_Stair', WELL_PSET = 'CadCraft_StairWell';
export const STAIR_KINDS = ['straight', 'l', 'u', 'winder', 'spiral', 'curved'];   // curved: 0.14 MW.523   // spiral: 0.6 round 2 (bim-comforts_PART_2)
/** 0.14 MW.523 "Built as": solid steps (as before), one folded plate (tread and riser of one thickness, the underside follows the steps), or treads
 *  standing out of a wall (open risers, no waist). The thickness left at 0 takes the labelled default of the mode; `embed` is how far a tread goes into
 *  the wall for the drawing. A spiral stair is always solid. */
export const BUILT_AS = ['solid', 'folded', 'cantilever', 'stringers'];
export const BUILT_DEFAULT = { folded: 150, cantilever: 60, stringers: 50 };
/** MW.877 "Stringers": a board along each side of a flight (thickness = `plate`, depth `sdepth` below the treads), loose treads of TREAD_BOARD on
 *  them and, unless `open`, a riser board of RISER_BOARD at each tread's front. A landing is framed by a band of the same depth. */
export const STRINGER_DEPTH = 250, TREAD_BOARD = 40, RISER_BOARD = 20;
export const U_TURNS = ['landing', 'winders'];
export const STAIR_LIMITS = { riserMax: 7.75 * IN, treadMin: 10 * IN, widthMin: 36 * IN, headroom: 80 * IN, railMin: 34 * IN, railMax: 38 * IN };
/**
 * 0.8 REG.1: the limits the checks use come from the active regulation pack (regs/active.js calls useStairLimits). Until a pack
 * is chosen they are STAIR_LIMITS, which the United States pack (regs/packs/us-irc-2021.json) repeats exactly. A limit the pack
 * leaves out is null and that check is skipped; the stairwell cut still needs a headroom, so it keeps STAIR_LIMITS' own.
 */
let LIM = STAIR_LIMITS;
export function useStairLimits(limits) { LIM = limits ? { riserMax: null, treadMin: null, widthMin: null, headroom: null, railMin: null, railMax: null, ...limits } : STAIR_LIMITS; }
export const stairLimits = () => LIM;
export const STAIR_DEFAULTS = { kind: 'straight', turn: 'left', width: 36 * IN, riserMax: 7.75 * IN, tread: 10 * IN, split: 0.5, gap: 2 * IN, railings: 'both', railHeight: 36 * IN, well: true, top: 'level', rise: 0, built: 'solid', plate: 0, wallSide: 'left', embed: 100, sdepth: 0, open: false, uturn: 'landing' };   // top: 'level' (to the level above) | 'rise' (up `rise`; 0.12.1 DOME.13)
const IFC_TYPE = { u_winders: 'HALF_WINDING_STAIR', straight: 'STRAIGHT_RUN_STAIR', l: 'QUARTER_TURN_STAIR', u: 'HALF_TURN_STAIR', winder: 'QUARTER_WINDING_STAIR', spiral: 'SPIRAL_STAIR', curved: 'CURVED_RUN_STAIR' };
/**
 * Spiral stairs (0.6 round 2, session bim-comforts_PART_2): wedge treads round a centre post, turning left (anticlockwise going
 * up) or right; `start` is the post's centre, `angle` the direction of the bottom tread's front edge, `width` the tread from the
 * post to the outside, `tread` its depth on the walk line 12" out from the post, `post` the post's diameter. Labelled defaults
 * after the usual residential rule for spiral stairs: 26" clear width, treads at least 6¾" on the walk line, risers at most 9½",
 * handrail 34"–38" on the outside. The post runs from the floor to the handrail's height above the top.
 */
export const SPIRAL_LIMITS = { riserMax: 9.5 * IN, treadMin: 6.75 * IN, widthMin: 26 * IN, walk: 12 * IN, railMin: 34 * IN, railMax: 38 * IN };
export const SPIRAL_DEFAULTS = { riserMax: 9.5 * IN, tread: 7.5 * IN, width: 30 * IN, post: 4.5 * IN };

// ------------------------------------------------------------------------------------------------------------ layout
export function stairLayout(spec0) {
  const L = stairLayoutBase(spec0);
  const built = spec0.kind === 'spiral' || L.error ? 'solid' : BUILT_AS.includes(spec0.built) ? spec0.built : 'solid';
  if (built !== 'solid') L.built = builtSolids(L, built, spec0);
  if (!L.error && spec0.baseOffset) raiseLayout(L, spec0.baseOffset);   // MW.1182: a foot on the ground starts below (or above) the level
  return L;
}
/** Every height of a layout moved by `dz`, so plans, sections, the stairwell and the file read them from the stair's level. */
function raiseLayout(L, dz) {
  for (const pc of L.pieces) {
    if (pc.kind === 'post') { pc.z0 += dz; pc.z1 += dz; continue; }
    for (const e of pc.kind === 'landing' ? [pc] : pc.treads || []) { e.z += dz; if (e.solids) e.solids = e.solids.map((b) => ({ ...b, z0: b.z0 + dz })); }
  }
  L.sides = L.sides.map((side) => side.map((q) => [q[0], q[1], q[2] + dz]));
  L.base = dz;
}
function stairLayoutBase(spec0) {
  const s = { ...STAIR_DEFAULTS, ...(spec0.kind === 'spiral' ? SPIRAL_DEFAULTS : {}), ...spec0 };
  const H = s.height, w = s.width, d = s.tread;
  const n = Math.max(2, Math.ceil(H / s.riserMax - 1e-9), s.minRisers || 0), r = H / n, T = n - 1;   // minRisers: MW.1182, the count the ground foot search settled on
  const a0 = (s.angle || 0) * Math.PI / 180, u = [Math.cos(a0), Math.sin(a0)], nl = [-u[1], u[0]];
  const tSide = s.turn === 'right' ? -1 : 1;   // the turn's side, in the stair's own t (left = +t)
  const P = (si, ti) => [s.start[0] + u[0] * si + nl[0] * ti, s.start[1] + u[1] * si + nl[1] * ti];
  const rect = (s0, s1, t0, t1) => [P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)];
  const ccw = (poly) => (area(poly) < 0 ? poly.slice().reverse() : poly);
  const pieces = [], sides = [], walk = [];
  const flight = (treads, meta) => pieces.push({ kind: 'flight', treads, ...meta });
  const checks = { riser: r <= s.riserMax + 1e-6 && (LIM.riserMax === null || r <= LIM.riserMax + 1e-6), tread: LIM.treadMin === null || d >= LIM.treadMin - 1e-6, width: LIM.widthMin === null || w >= LIM.widthMin - 1e-6, rail: s.railings === 'none' || ((LIM.railMin === null || s.railHeight >= LIM.railMin - 1e-6) && (LIM.railMax === null || s.railHeight <= LIM.railMax + 1e-6)) };
  // the rails' inset from the stair's edge (half a post)
  const ins = 2 * IN;
  const railL = s.railings === 'both' || s.railings === 'left', railR = s.railings === 'both' || s.railings === 'right';
  const nosingSide = (sA, sB, t, zA, zB) => [[...P(sA, t), zA], [...P(sB, t), zB]];
  if (s.kind === 'curved') return curvedLayout(s, { n, r, T, w, ins, pieces, sides, walk, flight });
  if (s.kind === 'spiral') return spiralLayout(s, { n, r, T, d, w, a0, ins, pieces, sides, walk, flight });
  if (s.kind === 'straight') {
    const treads = [];
    for (let i = 0; i < T; i++) treads.push({ poly: ccw(rect(i * d, (i + 1) * d, -w / 2, w / 2)), z: (i + 1) * r, i });
    flight(treads, { risers: n, n: T });
    if (railL) sides.push(nosingSide(0, (T - 1) * d + d, w / 2 - ins, r, T * r + r));
    if (railR) sides.push(nosingSide(0, (T - 1) * d + d, -w / 2 + ins, r, T * r + r));
    walk.push(P(-0, 0), P(T * d, 0));
  } else {
    const uw = s.kind === 'u' && s.uturn === 'winders';   // MW.877: a U stair turned by two quarter turns of three winders
    const turnTreads = uw ? 6 : s.kind === 'winder' ? 3 : 1;
    // MW.1182: with the foot on the ground the flight above the turn keeps its treads (keepAfter), so the top end does not move
    const before = s.keepAfter > 0 ? T - turnTreads - s.keepAfter : Math.max(1, Math.min(T - turnTreads - 1, Math.round((T - turnTreads) * s.split)));
    if (before < 1) return { error: 'res.err.stairshort', n, riser: r, tread: d };
    const after = T - before - turnTreads;
    if (after < 1) return { error: 'res.err.stairshort', n, riser: r, tread: d };
    const S0 = before * d;
    // flight 1
    const f1 = [];
    for (let i = 0; i < before; i++) f1.push({ poly: ccw(rect(i * d, (i + 1) * d, -w / 2, w / 2)), z: (i + 1) * r, i });
    flight(f1, { risers: before + 1, n: before });
    const tIn = tSide * w / 2, tOut = -tSide * w / 2;   // inside / outside edge of flight 1 (t)
    if (uw) uWinders(s, { P, rect, ccw, pieces, sides, walk, flight, before, after, S0, w, d, r, tSide, tIn, tOut, ins, railL, railR, f1 });
    else if (s.kind === 'u') {
      const gap = s.gap, wide = 2 * w + gap;
      const t0 = Math.min(tOut, tOut + tSide * wide), t1 = Math.max(tOut, tOut + tSide * wide);
      const zL = (before + 1) * r;
      pieces.push({ kind: 'landing', poly: ccw(rect(S0, S0 + w, t0, t1)), z: zL });
      // flight 2 back down the other side: centre at t = tSide·(w + gap)
      const c2 = tSide * (w + gap), f2 = [];
      for (let j = 0; j < after; j++) f2.push({ poly: ccw(rect(S0 - (j + 1) * d, S0 - j * d, c2 - w / 2, c2 + w / 2)), z: zL + (j + 1) * r, i: before + 1 + j });
      flight(f2, { risers: after + 1, n: after });
      // rails: flight 1 and flight 2 outer sides, the landing's far edge (and the inner sides when 'both')
      const out1 = tOut - Math.sign(tOut) * ins, out2 = c2 + tSide * (w / 2 - ins), in1 = tIn - Math.sign(tIn) * ins, in2 = c2 - tSide * (w / 2 - ins);
      const z1 = (before) * r + r;
      const outer = s.turn === 'right' ? railL : railR, inner = s.turn === 'right' ? railR : railL;
      if (outer) {
        sides.push([[...P(0, out1), r], [...P(S0, out1), z1], [...P(S0 + w - ins, out1), zL], [...P(S0 + w - ins, out2), zL], [...P(S0, out2), zL + r], [...P(S0 - after * d, out2), zL + (after + 1) * r]]);
      }
      if (inner) { sides.push(nosingSide(0, S0, in1, r, z1)); sides.push([[...P(S0, in2), zL + r], [...P(S0 - after * d, in2), zL + (after + 1) * r]]); }
      walk.push(P(0, 0), P(S0 + w / 2, 0), P(S0 + w / 2, c2), P(S0 - after * d, c2));
    } else {
      // L: a landing square, or three winders fanned from the inside corner
      const zT = (k) => (before + 1 + k) * r;
      const sq = { s0: S0, s1: S0 + w, t0: -w / 2, t1: w / 2 };
      if (s.kind === 'l') pieces.push({ kind: 'landing', poly: ccw(rect(sq.s0, sq.s1, sq.t0, sq.t1)), z: zT(0) });
      else {
        const c = P(S0, tIn);
        // the outer path: flight 1's outer side at the turn → the outer corner → flight 2's outer side
        const path = [P(S0, tOut), P(S0 + w, tOut), P(S0 + w, tIn)];
        const at = (len) => (len <= w ? [path[0][0] + (path[1][0] - path[0][0]) * len / w, path[0][1] + (path[1][1] - path[0][1]) * len / w] : [path[1][0] + (path[2][0] - path[1][0]) * (len - w) / w, path[1][1] + (path[2][1] - path[1][1]) * (len - w) / w]);
        const wt = [];
        for (let k = 0; k < 3; k++) {
          const l0 = 2 * w * k / 3, l1 = 2 * w * (k + 1) / 3;
          const poly = [c, at(l0), ...(l0 < w && l1 > w ? [path[1]] : []), at(l1)];
          wt.push({ poly: ccw(poly), z: zT(k), i: before + k });
        }
        pieces.push({ kind: 'winders', treads: wt });
      }
      // flight 2 from the square's turn side, away along tSide
      const f2 = [], base = before + turnTreads;
      for (let j = 0; j < after; j++) {
        const t0 = tIn + tSide * j * d, t1 = tIn + tSide * (j + 1) * d;
        f2.push({ poly: ccw(rect(S0, S0 + w, Math.min(t0, t1), Math.max(t0, t1))), z: (base + 1 + j) * r, i: base + j });
      }
      flight(f2, { risers: after + 1, n: after });
      const zEnd = (base + after) * r + r, zLand = zT(0);
      const outer = s.turn === 'right' ? railL : railR, inner = s.turn === 'right' ? railR : railL;
      const sOut = S0 + w - ins, tO = tOut - Math.sign(tOut) * ins;
      if (outer) {
        const zMid = s.kind === 'l' ? zLand : zT(1);
        sides.push([[...P(0, tO), r], [...P(S0, tO), before * r + r], [...P(sOut, tO), zMid], [...P(sOut, tIn), s.kind === 'l' ? zLand : zT(2)], [...P(sOut, tIn + tSide * after * d), zEnd]]);
      }
      if (inner) {
        const tI = tIn - Math.sign(tIn) * ins, sI = S0 + ins;
        sides.push([[...P(0, tI), r], [...P(S0, tI), before * r + r], [...P(sI, tIn), (base + 1) * r], [...P(sI, tIn + tSide * after * d), zEnd]]);
      }
      walk.push(P(0, 0), P(S0 + w / 2, 0), P(S0 + w / 2, tIn + tSide * after * d));
    }
  }
  // the outline: every tread and landing joined
  const polys = [];
  for (const pc of pieces) { if (pc.kind === 'landing') polys.push(pc.poly); else for (const t of pc.treads) polys.push(t.poly); }
  const outline = planLoops(polys, { snap: 0.5 }).outlines.map((o) => o.poly);
  const run = s.kind === 'straight' ? T * d : null;
  const wl = pieces.filter((pc) => pc.kind === 'winders');
  const winders = wl.length ? winderFigures(wl, s) : null;
  if (winders) { checks.winderGoing = LIM.treadMin === null || winders.going >= LIM.treadMin - 1e-6; checks.winderNarrow = winders.narrow >= WINDER_NARROW - 1e-6; }
  return { n, riser: r, tread: d, treads: T, run, pieces, outline, sides, walk, checks, spec: s, ...(winders ? { winders } : {}) };
}
// ------------------------------------------------------------------------------------------------------------ winders on a U (MW.877)
/** Narrow end of a winder: at least 6" (the usual residential rule, a labelled default); the going on the walk line (12" from the narrow end) is checked against the tread limit. */
export const WINDER_NARROW = 6 * IN, WINDER_WALK = 12 * IN;
/**
 * A U stair turned by winders: flight 1, a quarter turn of three winders, a short straight of `gap` (kept in the third winder), a second quarter turn of three winders
 * and flight 2 coming back. Each quarter turn is fanned between the outer corner and a square core q = 9" (⅓ of the width at most) at the inside, so the narrow ends
 * are 2q/3 = 6" and the inside is open (the well between the flights). Heights: tread i is at (i + 1) · riser like every other tread.
 */
function uWinders(s, c) {
  const { P, ccw, pieces, sides, walk, flight, before, after, S0, w, d, r, tSide, tIn, ins, railL, railR } = c;
  const q = Math.min(9 * IN, w / 3), te = tIn + tSide * Math.max(0, s.gap || 0);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
  // a quarter turn: corner c0 (inside, on the entry edge), A = c0 → outer end of the entry edge, B = c0 → end of the exit edge (both w long); `fill` = extra strip on the last tread
  const turn = (c0, A, B, k0, fill) => {
    const uA = mul(A, 1 / w), uB = mul(B, 1 / w);
    const out = [add(c0, A), add(add(c0, A), B), add(c0, B)], inn = [add(c0, mul(uA, q)), add(c0, add(mul(uA, q), mul(uB, q))), add(c0, mul(uB, q))];
    const at = (pth, L1, len) => (len <= L1 ? add(pth[0], mul(sub(pth[1], pth[0]), len / L1)) : add(pth[1], mul(sub(pth[2], pth[1]), (len - L1) / L1)));
    const tr = [];
    for (let k = 0; k < 3; k++) {
      const f0 = k / 3, f1 = (k + 1) / 3, o0 = at(out, w, 2 * w * f0), o1 = at(out, w, 2 * w * f1), i0 = at(inn, q, 2 * q * f0), i1 = at(inn, q, 2 * q * f1);
      const poly = [i0, o0, ...(f0 < 0.5 - 1e-9 && f1 > 0.5 + 1e-9 ? [out[1]] : []), o1, ...(k === 2 && fill ? fill : []), i1, ...(f0 < 0.5 - 1e-9 && f1 > 0.5 + 1e-9 ? [inn[1]] : [])];
      tr.push({ poly: ccw(poly), z: (before + k0 + k + 1) * r, i: before + k0 + k, winder: { inner: [i0, i1], outer: [o0, o1], narrow: 2 * q * (f1 - f0), mid: f0 < 0.5 - 1e-9 && f1 > 0.5 + 1e-9 ? [at(inn, q, q), at(out, w, w)] : null } });
    }
    return tr;
  };
  const stP = (si, ti) => P(si, ti);
  const c1 = stP(S0, tIn), c2 = stP(S0, te);
  const fill = Math.max(0, s.gap || 0) > 1 ? [stP(S0 + w, te), stP(S0, te)] : null;   // the gap strip belongs to the last winder of the first turn (its exit edge moves out by `gap`)
  const A1 = sub(stP(S0, tIn - tSide * w), c1), B1 = sub(stP(S0 + w, tIn), c1);
  const A2 = sub(stP(S0 + w, te), c2), B2 = sub(stP(S0, te + tSide * w), c2);
  const t1 = turn(c1, A1, B1, 0, null), t2 = turn(c2, A2, B2, 3, null);
  if (fill) {   // widen the third winder of the first turn by the gap strip (same edge, so the shape stays one simple polygon)
    const last = t1[2], p = last.poly;
    const ex = stP(S0 + w, tIn);
    const k = p.findIndex((v) => Math.hypot(v[0] - ex[0], v[1] - ex[1]) < 0.5);
    if (k >= 0) { const np = p.slice(); np.splice(k + 1, 0, stP(S0 + w, te), stP(S0, te), c1); last.poly = ccw(np); }
  }
  pieces.push({ kind: 'winders', treads: t1 }, { kind: 'winders', treads: t2 });
  // flight 2 back along −s from the second turn's exit edge
  const c2t = te + tSide * w / 2, f2 = [];
  for (let j = 0; j < after; j++) f2.push({ poly: ccw([stP(S0 - (j + 1) * d, c2t - w / 2), stP(S0 - j * d, c2t - w / 2), stP(S0 - j * d, c2t + w / 2), stP(S0 - (j + 1) * d, c2t + w / 2)]), z: (before + 7 + j) * r, i: before + 6 + j });
  flight(f2, { risers: after + 1, n: after });
  const zW = (k) => (before + 1 + k) * r, z1 = before * r + r, zEnd = (before + 6 + after) * r + r;
  const outer = tSide > 0 ? railR : railL, inner = tSide > 0 ? railL : railR;   // outer = the side away from the turn
  const out1 = tIn - tSide * w + tSide * ins, sOut = S0 + w - ins, out2 = te + tSide * (w - ins);
  if (outer) sides.push([[...stP(0, out1), r], [...stP(S0, out1), z1], [...stP(sOut, out1), zW(1)], [...stP(sOut, tIn), zW(2)], [...stP(sOut, te), zW(3)], [...stP(sOut, out2), zW(4)], [...stP(S0, out2), zW(5)], [...stP(S0 - after * d, out2), zEnd]]);
  if (inner) {
    const in1 = tIn - tSide * ins, in2 = te + tSide * ins;
    sides.push([[...stP(0, in1), r], [...stP(S0, in1), z1], [...stP(S0, tIn - tSide * q), zW(0)], [...stP(S0 + q, tIn - tSide * q), zW(1)], [...stP(S0 + q, tIn), zW(2)], [...stP(S0 + q, te), zW(3)], [...stP(S0 + q, te + tSide * q), zW(4)], [...stP(S0, te + tSide * q), zW(5)], [...stP(S0, in2), zW(5)], [...stP(S0 - after * d, in2), zEnd]]);
  }
  walk.push(P(0, 0), P(S0 + w / 2, 0), P(S0 + w / 2, te + tSide * w / 2 - 0), P(S0 - after * d, c2t));
}
/** The going on the walk line and the narrow end of the winders: smallest over all of them → { going, narrow, goingMin, narrowMin, treads }. */
function winderFigures(pieces, s) {
  let going = Infinity, narrow = Infinity, n = 0;
  for (const pc of pieces) for (const t of pc.treads) {
    const wd = t.winder;
    if (!wd) { continue; }
    n++;
    const [i0, i1] = wd.inner, [o0, o1] = wd.outer;
    narrow = Math.min(narrow, wd.narrow);
    const pt = (i, o) => { const L1 = Math.hypot(o[0] - i[0], o[1] - i[1]) || 1, k = Math.min(1, WINDER_WALK / L1); return [i[0] + (o[0] - i[0]) * k, i[1] + (o[1] - i[1]) * k]; };
    const a = pt(i0, o0), b = pt(i1, o1);
    const m = wd.mid ? pt(wd.mid[0], wd.mid[1]) : null, dist = (u, v) => Math.hypot(v[0] - u[0], v[1] - u[1]);
    going = Math.min(going, m ? dist(a, m) + dist(m, b) : dist(a, b));   // along the walk line (through the corner for the tread that holds it)
  }
  return n ? { going, narrow, goingMin: LIM.treadMin, narrowMin: WINDER_NARROW, treads: n } : null;
}
// ------------------------------------------------------------------------------------------------------------ built as (0.14 MW.523)
export const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, k = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0; return Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy); };
const meanOf = (poly) => [poly.reduce((q, v) => q + v[0], 0) / poly.length, poly.reduce((q, v) => q + v[1], 0) / poly.length];
/** The edge a step is entered by: the longest edge it shares with the step before (the first step: the edge nearest the foot of the walk line) → { a, b, n (unit, into the step) }. */
export function frontEdge(poly, prev, foot) {
  const c = meanOf(poly);
  let best = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1) continue;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const shared = prev && [a, b].every((v) => prev.some((q, j) => segDist(v, q, prev[(j + 1) % prev.length]) < 1.5));
    const score = prev ? (shared ? 1e6 + len : -Math.hypot(m[0] - meanOf(prev)[0], m[1] - meanOf(prev)[1])) : -Math.hypot(m[0] - foot[0], m[1] - foot[1]);
    if (!best || score > best.score) best = { a, b, len, score };
  }
  const e = [(best.b[0] - best.a[0]) / best.len, (best.b[1] - best.a[1]) / best.len];
  let n = [-e[1], e[0]];
  const m = [(best.a[0] + best.b[0]) / 2, (best.a[1] + best.b[1]) / 2];
  if ((c[0] - m[0]) * n[0] + (c[1] - m[1]) * n[1] < 0) n = [-n[0], -n[1]];
  return { a: best.a, b: best.b, n };
}
/**
 * The solids of a folded-plate or cantilevered-tread stair: puts `solids` ([{ poly, z0, h }]) on every step and landing of the layout and
 * returns { mode, plate, gap (the clear height between one tread's top and the next one's underside, open risers only), side, embed, wall
 * (a point on each step's wall side, plan mm) }. Folded: each step is a slab t thick under its top plus a strip t deep at its front edge hanging down
 * to the step before (so the section is a zigzag t thick everywhere and nothing overlaps). Cantilevered: a slab t thick, pushed `embed` into the wall
 * on the wall side (left or right, seen walking up), no risers.
 */
function builtSolids(L, mode, s) {
  const t = s.plate > 0 ? s.plate : BUILT_DEFAULT[mode], r = L.riser, embed = s.embed > 0 ? s.embed : 100, side = s.wallSide === 'right' ? -1 : 1;
  const seq = [];
  for (const pc of L.pieces) { if (pc.kind === 'landing') seq.push({ o: pc, poly: pc.poly, z: pc.z }); else for (const tr of pc.treads || []) seq.push({ o: tr, poly: tr.poly, z: tr.z }); }
  const foot = L.walk[0] || meanOf(seq[0].poly), wall = [];
  const sd = s.sdepth > 0 ? s.sdepth : STRINGER_DEPTH, tb = TREAD_BOARD, rb = RISER_BOARD, open = !!s.open;
  seq.forEach((e, i) => {
    const prev = i ? seq[i - 1] : null, F = frontEdge(e.poly, prev?.poly || null, foot);
    const solids = [];
    if (mode === 'stringers') {
      const landing = e.o.kind === 'landing';
      solids.push({ poly: e.poly, z0: e.z - tb, h: tb });   // the tread board
      const z0 = e.z - tb - sd;
      if (landing) {
        // a landing: a band of the stringer's depth round its edges (the long ones whole, the short ones between them)
        const c = meanOf(e.poly), n = e.poly.length;
        for (let k = 0; k < n; k++) {
          const a = e.poly[k], b = e.poly[(k + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (len < 2 * t + 1) continue;
          let nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
          if ((c[0] - a[0]) * nx + (c[1] - a[1]) * ny < 0) { nx = -nx; ny = -ny; }
          const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, cut = k % 2 ? t : 0;
          const p = [a[0] + ux * cut, a[1] + uy * cut], q = [b[0] - ux * cut, b[1] - uy * cut];
          solids.push({ poly: [p, q, [q[0] + nx * t, q[1] + ny * t], [p[0] + nx * t, p[1] + ny * t]], z0, h: sd });
        }
      } else {
        const ex = F.b[0] - F.a[0], ey = F.b[1] - F.a[1], el = Math.hypot(ex, ey) || 1, ux = ex / el, uy = ey / el;
        const D = Math.max(...e.poly.map((v) => (v[0] - F.a[0]) * F.n[0] + (v[1] - F.a[1]) * F.n[1]));
        const side = (a, dir) => { const b = [a[0] + F.n[0] * D, a[1] + F.n[1] * D], c = [b[0] + dir * ux * t, b[1] + dir * uy * t], d = [a[0] + dir * ux * t, a[1] + dir * uy * t]; return [a, b, c, d]; };
        if (el > 2 * t + 1) {
          solids.push({ poly: side(F.a, 1), z0, h: sd }, { poly: side(F.b, -1), z0, h: sd });
          if (!open && e.z - tb - (e.z - L.riser) > 1) {
            const p = [F.a[0] + ux * t, F.a[1] + uy * t], q = [F.b[0] - ux * t, F.b[1] - uy * t], dd = Math.min(rb, D);
            solids.push({ poly: [p, q, [q[0] + F.n[0] * dd, q[1] + F.n[1] * dd], [p[0] + F.n[0] * dd, p[1] + F.n[1] * dd]], z0: e.z - L.riser, h: L.riser - tb });
          }
        }
      }
    } else if (mode === 'folded') {
      const depth = Math.max(...e.poly.map((v) => (v[0] - F.a[0]) * F.n[0] + (v[1] - F.a[1]) * F.n[1])), tt = Math.min(t, depth);
      solids.push({ poly: e.poly, z0: e.z - t, h: t });
      const z0 = prev ? prev.z - t : 0, h = e.z - t - z0;
      if (h > 0.5) solids.push({ poly: [F.a, F.b, [F.b[0] + F.n[0] * tt, F.b[1] + F.n[1] * tt], [F.a[0] + F.n[0] * tt, F.a[1] + F.n[1] * tt]], z0, h });
    } else {
      const nl = [-F.n[1] * side, F.n[0] * side], c = meanOf(e.poly), at = [];
      const poly = e.poly.map((v) => { if ((v[0] - c[0]) * nl[0] + (v[1] - c[1]) * nl[1] > 1) { at.push(v); return [v[0] + nl[0] * embed, v[1] + nl[1] * embed]; } return v; });
      wall.push(at.length ? meanOf(at) : null);
      solids.push({ poly, z0: e.z - t, h: t });
    }
    e.o.solids = solids;
  });
  return { mode, plate: t, ...(mode === 'stringers' ? { depth: sd, open } : {}), gap: mode === 'cantilever' ? r - t : null, side: side > 0 ? 'left' : 'right', embed, wall };
}
/** A spiral stair's treads (wedges round the post), its post, the outside handrail, the walk line, the outline (0.6 round 2). */
function spiralLayout(s, { n, r, T, d, w, a0, ins, pieces, sides, walk, flight }) {
  const rp = (s.post > 0 ? s.post : SPIRAL_DEFAULTS.post) / 2, Ro = rp + w, walkR = rp + SPIRAL_LIMITS.walk;
  const dA = d / walkR, dir = s.turn === 'right' ? -1 : 1, c = s.start;
  const pt = (rad, a) => [c[0] + rad * Math.cos(a), c[1] + rad * Math.sin(a)];
  const arc = (rad, from, to) => { const k = Math.max(2, Math.ceil(Math.abs(to - from) / (6 * Math.PI / 180))); const out = []; for (let j = 0; j <= k; j++) out.push(pt(rad, from + (to - from) * j / k)); return out; };
  const ccw = (poly) => (area(poly) < 0 ? poly.slice().reverse() : poly);
  const treads = [];
  for (let i = 0; i < T; i++) {
    const b0 = a0 + dir * i * dA, b1 = b0 + dir * dA;
    treads.push({ poly: ccw([...arc(rp, b0, b1), ...arc(Ro, b1, b0)]), z: (i + 1) * r, i });
  }
  flight(treads, { risers: n, n: T, spiral: true });
  pieces.push({ kind: 'post', c, r: rp, z0: 0, z1: s.height + (s.railings === 'none' ? 0 : s.railHeight) });
  // the handrail on the outside, rising with the nosings (two points a tread, so it reads as a curve)
  if (s.railings !== 'none') {
    const side = [];
    for (let j = 0; j <= 2 * T; j++) side.push([...pt(Ro - ins, a0 + dir * j * dA / 2), r + j * r / 2]);
    sides.push(side);
  }
  for (let j = 0; j <= T; j++) walk.push(pt(walkR, a0 + dir * j * dA));
  const sweep = T * dA;
  const circle = (rad) => arc(rad, 0, 2 * Math.PI).slice(0, -1);
  const outline = [sweep >= 2 * Math.PI - 1e-6 ? ccw(circle(Ro)) : ccw([...arc(rp, a0, a0 + dir * sweep), ...arc(Ro, a0 + dir * sweep, a0)]), ccw(circle(rp))];
  const checks = { riser: r <= s.riserMax + 1e-6 && r <= SPIRAL_LIMITS.riserMax + 1e-6, tread: d >= SPIRAL_LIMITS.treadMin - 1e-6, width: w >= SPIRAL_LIMITS.widthMin - 1e-6, rail: s.railings === 'none' || (s.railHeight >= SPIRAL_LIMITS.railMin - 1e-6 && s.railHeight <= SPIRAL_LIMITS.railMax + 1e-6) };
  return { n, riser: r, tread: d, treads: T, run: null, pieces, outline, sides, walk, checks, spec: s, spiral: { post: rp * 2, outer: Ro, walk: walkR, angle: dA * 180 / Math.PI, sweep: sweep * 180 / Math.PI } };
}

/**
 * 0.14 MW.523: a curved flight along an arc that is not a spiral. `start`, `through` (a point on the walk line) and `end` fix a circle
 * and the stretch of it walked; the walk line is where the going is measured, WALK = 12" out from the narrow (inner) edge, the spiral's
 * own rule (SPIRAL_LIMITS.walk). The steps are equal sectors of the walk line (going = arc length / sectors), so they taper toward the
 * inner edge. The least going at the narrow end is checked against the spiral's labelled figure; the going on the walk line against
 * the active rule set's tread (no figure when the pack gives none). `land` = risers before an optional level landing sector (two
 * sectors wide; 0 = none).
 */
function curvedLayout(s, { n, r, T, w, ins, pieces, sides, walk, flight }) {
  const [A, B, C] = [s.start, s.through, s.end];
  if (!A || !B || !C) return { error: 'res.err.curvedpts', n, riser: r, tread: s.tread };
  const D = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
  if (Math.abs(D) < 1e-6) return { error: 'res.err.curvedline', n, riser: r, tread: s.tread };
  const a2 = A[0] ** 2 + A[1] ** 2, b2 = B[0] ** 2 + B[1] ** 2, c2 = C[0] ** 2 + C[1] ** 2;
  const c = [(a2 * (B[1] - C[1]) + b2 * (C[1] - A[1]) + c2 * (A[1] - B[1])) / D, (a2 * (C[0] - B[0]) + b2 * (A[0] - C[0]) + c2 * (B[0] - A[0])) / D];
  const Rw = Math.hypot(A[0] - c[0], A[1] - c[1]);
  const dir = ((B[0] - A[0]) * (C[1] - B[1]) - (B[1] - A[1]) * (C[0] - B[0])) > 0 ? 1 : -1;   // anticlockwise going up = turns left
  const a0 = Math.atan2(A[1] - c[1], A[0] - c[0]);
  const wrap = (x) => { let y = x % (2 * Math.PI); if (y < 0) y += 2 * Math.PI; return y; };
  const sweep = wrap(dir * (Math.atan2(C[1] - c[1], C[0] - c[0]) - a0));
  const Ri = Rw - SPIRAL_LIMITS.walk, Ro = Ri + w;
  if (!(Ri > 1)) return { error: 'res.err.curvedtight', n, riser: r, tread: s.tread };
  const land = Number.isInteger(s.land) && s.land >= 1 && s.land <= T - 1 ? s.land : 0;
  const S = T + (land ? 1 : 0), dA = sweep / S, d = Rw * dA;
  const pt = (rad, a) => [c[0] + rad * Math.cos(a), c[1] + rad * Math.sin(a)];
  const arc = (rad, from, to) => { const k = Math.max(1, Math.ceil(Math.abs(to - from) / (6 * Math.PI / 180))); const out = []; for (let j = 0; j <= k; j++) out.push(pt(rad, from + (to - from) * j / k)); return out; };
  const ccw = (poly) => (area(poly) < 0 ? poly.slice().reverse() : poly);
  const sector = (b0, b1) => ccw([...arc(Ri, b0, b1), ...arc(Ro, b1, b0)]);
  const at = (k) => a0 + dir * k * dA;
  let cur = [], sec = 0;
  const close = () => { if (cur.length) pieces.push({ kind: 'flight', treads: cur, risers: cur.length + 1, n: cur.length, curved: true }); cur = []; };
  for (let i = 0; i < T; i++) {
    if (land && i === land - 1) { close(); pieces.push({ kind: 'landing', poly: sector(at(sec), at(sec + 2)), z: (i + 1) * r }); sec += 2; continue; }
    cur.push({ poly: sector(at(sec), at(sec + 1)), z: (i + 1) * r, i });
    sec++;
  }
  close();
  if (!land) pieces[0].risers = n;
  // the steps' own rails: the inner and outer edge, rising with the nosings (two points a step so they read as curves)
  const railL = s.railings === 'both' || s.railings === 'left', railR = s.railings === 'both' || s.railings === 'right';
  const hz = (k) => (!land || k <= land - 1 ? (1 + k) * r : k >= land + 1 ? k * r : land * r);   // the rail's height at k steps along: flat over the landing
  const edge = (rad) => { const out = []; for (let j = 0; j <= 2 * S; j++) { const k = j / 2; out.push([...pt(rad, a0 + dir * k * dA), hz(k)]); } return out; };
  const inner = dir > 0 ? railL : railR, outer = dir > 0 ? railR : railL;
  if (inner) sides.push(edge(Ri + ins));
  if (outer) sides.push(edge(Ro - ins));
  for (let k = 0; k <= S; k++) walk.push(pt(Rw, at(k)));
  const outline = [ccw([...arc(Ri, a0, a0 + dir * sweep), ...arc(Ro, a0 + dir * sweep, a0)])];
  const narrow = Ri * dA;
  const checks = { riser: r <= s.riserMax + 1e-6 && (LIM.riserMax === null || r <= LIM.riserMax + 1e-6), tread: LIM.treadMin === null || d >= LIM.treadMin - 1e-6, narrow: narrow >= SPIRAL_LIMITS.treadMin - 1e-6, width: LIM.widthMin === null || w >= LIM.widthMin - 1e-6, rail: s.railings === 'none' || ((LIM.railMin === null || s.railHeight >= LIM.railMin - 1e-6) && (LIM.railMax === null || s.railHeight <= LIM.railMax + 1e-6)) };
  return { n, riser: r, tread: d, treads: T, run: null, pieces, outline, sides, walk, checks, spec: s, curved: { center: c, walk: Rw, inner: Ri, outer: Ro, narrow, angle: dA * 180 / Math.PI, sweep: sweep * 180 / Math.PI, dir, land } };
}

// ------------------------------------------------------------------------------------------------------------ reading
const isTrue = (v) => v === true || /^(\.?T\.?|true)$/i.test(String(v ?? ''));
const NUM = ['StartX', 'StartY', 'Width', 'Height', 'RiserMax', 'Tread', 'Gap', 'RailHeight', 'Post', 'Plate', 'Embed', 'SDepth'];
export function readStairs(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCSTAIR'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, STAIR_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false);
    const num = (k) => Number(ps[k] || 0) * w.unitMm;
    out.push({
      id, guid: val(l.GlobalId), storey: so.get(id) ?? null, topLevel: ps.TopLevel || '', kind: STAIR_KINDS.includes(ps.Kind) ? ps.Kind : 'straight', turn: ps.Turn === 'right' ? 'right' : 'left',
      start: [num('StartX'), num('StartY')], angle: Number(ps.Angle || 0), width: num('Width'), fixedHeight: num('Height'), riserMax: num('RiserMax'), tread: num('Tread'), split: Number(ps.Split ?? 0.5), gap: num('Gap'),
      railings: ['both', 'left', 'right', 'none'].includes(ps.Railings) ? ps.Railings : 'both', railHeight: num('RailHeight'), post: num('Post') || SPIRAL_DEFAULTS.post, through: ps.ThroughX !== undefined ? [num('ThroughX'), num('ThroughY')] : null, end: ps.EndX !== undefined ? [num('EndX'), num('EndY')] : null, land: Number(ps.Land || 0), well: ps.Well === true || /^(\.?T\.?|true)$/i.test(String(ps.Well ?? '')), key: ps.ShapeKey || '', parts: partsOf(w, id), built: BUILT_AS.includes(ps.Built) ? ps.Built : 'solid', plate: num('Plate'), wallSide: ps.WallSide === 'right' ? 'right' : 'left', embed: num('Embed') || STAIR_DEFAULTS.embed, sdepth: num('SDepth'), open: ps.Open === true || /^(\.?T\.?|true)$/i.test(String(ps.Open ?? '')), uturn: ps.UTurn === 'winders' ? 'winders' : 'landing',
      top: ps.Top === 'rise' ? 'rise' : 'level', rise: num('Rise'),   // 0.12.1 DOME.13: 'rise' = up a typed height, not to the level above
      ...(ps.ShowOn || ps.ShowAs ? { showOn: cleanShowOn(ps.ShowOn), showAs: cleanShowAs(ps.ShowAs) } : {}),   // MW.711
      ...(isTrue(ps.GroundFoot) ? { groundFoot: true, levelStart: [num('LevelStartX'), num('LevelStartY')], baseOffset: num('BaseOffset'), minRisers: Number(ps.FootRisers || 0), keepAfter: Number(ps.FootAfter || 0), footState: String(ps.FootState || '') }
        : ps.GroundFoot !== undefined ? { hadFoot: true } : {}),   // MW.1182
    });
  }
  return out;
}
function partsOf(w, id) {
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value === id) return (r.RelatedObjects || []).map((h) => h.value); }
  return [];
}
/** Floor to floor: the bottom level to the level above it (else the stair's own height). */
export function stairHeight(w, st, levels = readLevels(w)) {
  if (st.top === 'rise' && st.rise > 0) return { height: st.rise - (st.groundFoot ? st.baseOffset || 0 : 0), top: null };   // 0.12.1 DOME.13: up a rise: no level above to follow, no stairwell
  const i = levels.findIndex((l) => l.id === st.storey);
  const top = st.topLevel ? levels.find((l) => l.guid === st.topLevel) : levels[i + 1];
  const off = st.groundFoot ? st.baseOffset || 0 : 0;
  if (i >= 0 && top && top.elevation > levels[i].elevation + 100) return { height: top.elevation - levels[i].elevation - off, top };
  return { height: (st.fixedHeight > 0 ? st.fixedHeight : (levels[i]?.height || 2743)) - off, top: null };
}
function wellsOf(w, guid) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCOPENINGELEMENT'); } catch (e) { return out; }
  for (const id of list) { const ps = w.readPset(id, WELL_PSET); if (ps && ps.Stair === guid) out.push(id); }
  return out;
}
function shapeKey(...parts) {
  const s = JSON.stringify(parts, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36) + s.length.toString(36);
}
/** Floor slabs (CadCraft_Floor) of a level, with their thickness and their outline (plan of that level). */
function floorsOf(w, storey) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCSLAB'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    if (so.get(id) !== storey) continue;
    const ps = w.readPset(id, 'CadCraft_Floor');
    if (!ps) continue;
    out.push({ id, thickness: Number(ps.Thickness) * w.unitMm, offset: Number(ps.Offset || 0) * w.unitMm });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------ the foot on the ground (MW.1182)
/** A spiral or curved stair has no straight foot to move. */
export const canFootOnGround = (kind) => kind !== 'spiral' && kind !== 'curved';
const RISER_LEAST = 100;   // mm: a buried stair keeps its fewest steps, each at least this high
const turnTreadsOf = (s) => (s.kind === 'u' && s.uturn === 'winders' ? 6 : s.kind === 'winder' ? 3 : 1);
/** The stair as it would be with its bottom at the level: the same settings, the start it had there, no foot figures. */
function atLevel(st) {
  return { ...st, groundFoot: false, start: st.levelStart || st.start, baseOffset: 0, minRisers: 0, keepAfter: 0 };
}
/**
 * The foot of a stair that ends on the ground. The top stays where the stair at the level has it; going down from it, one more step is
 * added until the ground under the front of the bottom tread is at or above that tread's height less one riser. → { start, baseOffset,
 * minRisers, keepAfter, footState: 'ok' | 'buried' | 'noground' } or null (the ground cannot be read now, or the stair cannot be laid
 * out: keep what it has). `ground(x, y)` = height from the stair's level, or null outside the ground; topHeight = level to the top.
 */
export function findStairFoot(spec, topHeight, ground) {
  const s = { ...STAIR_DEFAULTS, ...atLevel(spec) };
  const lv = stairLayout({ ...s, height: topHeight });
  if (lv.error) return null;
  const none = { start: s.start.slice(), baseOffset: 0, minRisers: 0, keepAfter: 0, footState: 'noground' };
  const straight = s.kind === 'straight', tt = straight ? 0 : turnTreadsOf(s);
  const before = straight ? lv.treads : lv.pieces.find((pc) => pc.kind === 'flight').treads.length;
  const after = straight ? 0 : lv.treads - before - tt;
  const a = (s.angle || 0) * Math.PI / 180, u = [Math.cos(a), Math.sin(a)];
  const anchor = [s.start[0] + u[0] * before * s.tread, s.start[1] + u[1] * before * s.tread];
  const least = straight ? 2 : tt + after + 2;
  for (let n = least; n <= 400; n++) {
    const b = straight ? n - 1 : n - 1 - tt - after;
    const start = [anchor[0] - u[0] * b * s.tread, anchor[1] - u[1] * b * s.tread];
    const g = ground(start[0], start[1]);
    if (g === null || !Number.isFinite(g)) return none;
    let height = topHeight - g;
    if (height > n * s.riserMax + 1e-6) continue;
    const buried = n === least && height <= (least - 1) * s.riserMax + 1e-6;
    height = Math.max(height, n * RISER_LEAST);
    return { start, baseOffset: Math.round((topHeight - height) * 100) / 100, minRisers: n, keepAfter: after, footState: buried ? 'buried' : 'ok' };
  }
  return none;
}
function fitFoot(w, st, levels) {
  const base = atLevel(st);
  const ground = groundLookup(w, st.storey);
  if (!ground) {
    let has = false;
    try { has = !!readTerrain(w); } catch (e) { has = false; }
    if (has) return null;   // there is ground but it cannot be read on this page yet
    return { start: base.start.slice(), baseOffset: 0, minRisers: 0, keepAfter: 0, footState: 'noground' };
  }
  return findStairFoot(st, stairHeight(w, base, levels).height, ground);
}

// ------------------------------------------------------------------------------------------------------------ writing
function footRows(w, s) {
  const L = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v || 0))];
  return [['GroundFoot', 'IFCBOOLEAN', true], L('LevelStartX', s.levelStart[0]), L('LevelStartY', s.levelStart[1]), L('BaseOffset', s.baseOffset || 0), ['FootRisers', 'IFCINTEGER', s.minRisers || 0], ['FootAfter', 'IFCINTEGER', s.keepAfter || 0], ['FootState', 'IFCLABEL', s.footState || 'ok']];
}
function writeStair(w, st0, ctx = {}) {
  const levels = ctx.levels || readLevels(w);
  let st = st0;
  if (st.groundFoot) {
    const fit = fitFoot(w, st, levels);
    if (fit) {
      const same = Math.hypot(fit.start[0] - st.start[0], fit.start[1] - st.start[1]) < 0.01 && Math.abs(fit.baseOffset - (st.baseOffset || 0)) < 0.01 && fit.minRisers === (st.minRisers || 0) && fit.keepAfter === (st.keepAfter || 0) && fit.footState === st.footState;
      st = { ...st, ...fit };
      if (!same) w.upsertPset(st.id, STAIR_PSET, [['StartX', 'IFCLENGTHMEASURE', round(w.u(st.start[0]))], ['StartY', 'IFCLENGTHMEASURE', round(w.u(st.start[1]))], ...footRows(w, st)]);
    }
  }
  const { height, top } = stairHeight(w, st, levels);
  const floors = top ? floorsOf(w, top.id) : [];
  const L = stairLayout({ ...st, height });
  if (L.error) return false;
  const key = shapeKey(st.kind, st.turn, st.start, st.angle, st.width, height, st.riserMax, st.tread, st.split, st.gap, st.railings, st.railHeight, st.well, floors.map((f) => [f.id, f.thickness, f.offset]), ...(st.kind === 'spiral' ? [st.post] : []), ...(st.kind === 'curved' ? [st.through, st.end, st.land] : []), ...(st.built && st.built !== 'solid' && st.kind !== 'spiral' ? [st.built, st.plate, st.wallSide, st.embed, ...(st.built === 'stringers' ? [st.sdepth, !!st.open] : [])] : []), ...(st.kind === 'u' && st.uturn === 'winders' ? ['winders'] : []), ...(st.groundFoot ? ['foot', st.baseOffset, st.minRisers, st.keepAfter] : []));
  if (st.key === key && st.parts.length) return false;
  if (st.parts.length) w.dropProduct(st.parts);
  const stLine = w.api.GetLine(w.mid, st.storey, false);
  const place = () => w.placeAt(stLine.ObjectPlacement.value, 0, 0, 0, 0);
  const wood = w.surfaceStyle(tr('res.style.stair'), [0.72, 0.58, 0.42], 0);
  const parts = [];
  // the standard quantity set, so a schedule or a quantity take-off lists each flight's and landing's volume (the solids it is drawn from)
  const volume = (id, set, solids) => { const v = solids.reduce((a, b) => a + Math.abs(area(b.poly)) * b.h, 0); w.upsertQto(id, set, [['GrossVolume', 'volume', v], ['NetVolume', 'volume', v]]); };
  const blocks = (treads) => treads.flatMap((t) => (t.solids || [{ poly: t.poly, z0: t.z - L.riser, h: L.riser }]).map((b) => { const it = w.extrude(w.profile(b.poly), b.z0, b.h); w.styleItem(it, wood); return it; }));
  let fi = 0;
  for (const pc of L.pieces) {
    if (pc.kind === 'post') {
      // a spiral stair's centre post: a steel tube drawn as a solid round column (IfcMember .POST.)
      const nm = w.L(tr('comforts.st.post'));
      const id = w.make('IFCMEMBER', w.guid(), w.ownerHistory(), nm, null, nm, w.H(place()), null, null, ...(w.v4 ? ['POST'] : []));
      const ring = []; for (let j = 0; j < 24; j++) { const a = j / 24 * 2 * Math.PI; ring.push([pc.c[0] + pc.r * Math.cos(a), pc.c[1] + pc.r * Math.sin(a)]); }
      const it = w.extrude(w.profile(ring), pc.z0, pc.z1 - pc.z0);
      w.styleItem(it, w.surfaceStyle(tr('res.style.rail'), [0.95, 0.95, 0.93], 0));
      w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [it])]);
      parts.push(id);
      continue;
    }
    if (pc.kind === 'landing') {
      const nm = w.L(tr('res.st.landing'));
      const id = w.make('IFCSLAB', w.guid(), w.ownerHistory(), nm, null, nm, w.H(place()), null, null, ...(w.v4 ? ['LANDING'] : ['LANDING']));
      const solids = pc.solids || [{ poly: pc.poly, z0: pc.z - Math.max(L.riser, 150), h: Math.max(L.riser, 150) }];
      const its = solids.map((b) => { const it = w.extrude(w.profile(b.poly), b.z0, b.h); w.styleItem(it, wood); return it; });
      w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', its)]);
      volume(id, 'Qto_SlabBaseQuantities', solids);
      parts.push(id);
      continue;
    }
    const winder = pc.kind === 'winders', nm = w.L(tr(winder ? 'res.st.winders' : 'res.st.flight', { n: ++fi }));
    const nT = pc.treads.length;
    const extra = w.v4 ? [nT + 1, nT, round(w.u(L.riser)), round(w.u(L.tread)), winder ? 'WINDER' : pc.spiral ? 'SPIRAL' : pc.curved ? 'CURVED' : 'STRAIGHT'] : [nT + 1, nT, round(w.u(L.riser)), round(w.u(L.tread))];
    const id = w.make('IFCSTAIRFLIGHT', w.guid(), w.ownerHistory(), nm, null, nm, w.H(place()), null, null, ...extra);
    w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', blocks(pc.treads))]);
    volume(id, 'Qto_StairFlightBaseQuantities', pc.treads.flatMap((t) => t.solids || [{ poly: t.poly, h: L.riser }]));
    parts.push(id);
  }
  // handrails
  const steel = w.surfaceStyle(tr('res.style.rail'), [0.95, 0.95, 0.93], 0);
  let railLen = 0, balusters = 0;
  for (const side of L.sides) {
    const rp = railingParts(side, { height: st.railHeight });
    railLen += rp.length; balusters += rp.balusters.length;
    const items = railingItems(w, rp);
    if (!items.length) continue;
    for (const it of items) w.styleItem(it, steel);
    const nm = w.L(tr('res.rail.handrail'));
    const id = w.make('IFCRAILING', w.guid(), w.ownerHistory(), nm, null, nm, w.H(place()), null, null, ...(w.v4 ? ['HANDRAIL'] : ['NOTDEFINED']));
    w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', items)]);
    parts.push(id);
  }
  let rel = null;
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const x = w.api.GetLine(w.mid, rid, false); if (x.RelatingObject?.value === st.id) { rel = rid; break; } }
  if (rel) { const x = w.touch(rel); x.RelatedObjects = parts.map((p) => w.H(p)); w.write(x); }
  else if (parts.length) w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(st.id), parts.map((p) => w.H(p)));
  // the stairwell: where a floor above leaves less than the headroom over the steps (headroom-cut.js, 0.12.1 DOME.20: both kinds of floor)
  cutStair(w, st, L, top, levels, floorsAbove(w, levels));
  w.upsertPset(st.id, 'Pset_StairCommon', [['NumberOfRiser', 'IFCCOUNTMEASURE', L.n], ['NumberOfTreads', 'IFCCOUNTMEASURE', L.treads], ['RiserHeight', 'IFCPOSITIVELENGTHMEASURE', round(w.u(L.riser))], ['TreadLength', 'IFCPOSITIVELENGTHMEASURE', round(w.u(L.tread))], ['RequiredHeadroom', 'IFCPOSITIVELENGTHMEASURE', round(w.u(STAIR_LIMITS.headroom))]]);
  const failed = Object.entries(L.checks).filter(([, ok]) => !ok).map(([k]) => k);
  w.upsertPset(st.id, STAIR_PSET, [['ShapeKey', 'IFCIDENTIFIER', key], ['Risers', 'IFCINTEGER', L.n], ['RiserUsed', 'IFCPOSITIVELENGTHMEASURE', round(w.u(L.riser))], ['Checks', 'IFCLABEL', failed.length ? failed.join(',') : 'ok'], ['RailLength', 'IFCLENGTHMEASURE', round(w.u(railLen))], ['Balusters', 'IFCINTEGER', balusters]]);
  if (w.v4) { const l = w.touch(st.id); l.PredefinedType = IFC_TYPE[st.kind === 'u' && st.uturn === 'winders' ? 'u_winders' : st.kind]; w.write(l); }
  return true;
}
/** The stair's openings in the floors of the level it arrives at, made, kept or taken away (0.12.1 DOME.20). */
export function cutStair(w, st, L, top, levels, floors, known = null) {
  const headroom = LIM.headroom ?? STAIR_LIMITS.headroom;
  const surface = (zMin) => {
    const polys = [];
    for (const pc of L.pieces) for (const t of (pc.kind === 'landing' ? [{ poly: pc.poly, z: pc.z }] : pc.treads || [])) if (t.z > zMin) polys.push(t.poly);   // a spiral's post: none
    return polys.length ? planLoops(polys, { snap: 0.5 }).outlines.map((o) => o.poly) : [];
  };
  return syncCut(w, { owner: st.guid, set: WELL_PSET, prop: 'Stair', name: tr('res.st.well'), storey: st.storey, levels, targets: st.well && top ? [top] : [], headroom, surface, floors, known });
}
/** 0.12.1 DOME.13: "too few steps for a turn" says what to change: the floors farther apart, or (up a rise) a taller rise. */
export const stairErrorKey = (error, top) => (error === 'res.err.stairshort' && top === 'rise' ? 'res.err.stairshort.rise' : error);
const op = (fn) => (ed) => new ModelWriter(ed.W, ed.api, ed.mid).run(fn);
const fail = (key) => { throw Object.assign(new Error(key), { key }); };
function rowsOf(w, s) {
  const L = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v || 0))];
  return [['Kind', 'IFCLABEL', s.kind], ['Turn', 'IFCLABEL', s.turn], L('StartX', s.start[0]), L('StartY', s.start[1]), ['Angle', 'IFCREAL', round(s.angle || 0, 6)], L('Width', s.width), L('Height', s.fixedHeight || 0),
    L('RiserMax', s.riserMax), L('Tread', s.tread), ['Split', 'IFCREAL', round(s.split, 4)], L('Gap', s.gap), ['Railings', 'IFCLABEL', s.railings], L('RailHeight', s.railHeight), ['Well', 'IFCBOOLEAN', !!s.well], ['TopLevel', 'IFCIDENTIFIER', s.topLevel || ''],
    ...(s.kind === 'spiral' ? [L('Post', s.post || SPIRAL_DEFAULTS.post)] : []),
    ...(s.kind === 'curved' ? [L('ThroughX', s.through[0]), L('ThroughY', s.through[1]), L('EndX', s.end[0]), L('EndY', s.end[1]), ['Land', 'IFCINTEGER', s.land || 0]] : []),
    ['Built', 'IFCLABEL', s.kind !== 'spiral' && BUILT_AS.includes(s.built) ? s.built : 'solid'], ...(s.built && s.built !== 'solid' ? [L('Plate', s.plate), ['WallSide', 'IFCLABEL', s.wallSide === 'right' ? 'right' : 'left'], L('Embed', s.embed)] : []),
    ...(s.built === 'stringers' ? [L('SDepth', s.sdepth || 0), ['Open', 'IFCBOOLEAN', !!s.open]] : []), ['UTurn', 'IFCLABEL', s.kind === 'u' && s.uturn === 'winders' ? 'winders' : 'landing'],
    ...(s.showOn !== undefined ? [['ShowOn', 'IFCTEXT', showOnText(s.showOn)]] : []), ...(s.showAs !== undefined ? [['ShowAs', 'IFCLABEL', cleanShowAs(s.showAs)]] : []),   // MW.711
    ...(s.groundFoot ? footRows(w, { ...s, levelStart: s.levelStart || s.start }) : s.hadFoot ? [['GroundFoot', 'IFCBOOLEAN', false]] : []),   // MW.1182: not written for a stair that never had it
    ['Top', 'IFCLABEL', s.top === 'rise' ? 'rise' : 'level'], ...(s.top === 'rise' ? [L('Rise', s.rise)] : [])];   // written always: a set is updated by name, so "level" must replace "rise"
}
function check(s) {
  if (!STAIR_KINDS.includes(s.kind)) fail('res.err.stairkind');
  if (s.built === 'stringers' && (s.kind === 'winder' || s.kind === 'spiral' || s.kind === 'curved' || (s.kind === 'u' && s.uturn === 'winders'))) fail('res.err.stringers.kind');   // MW.877: stringers are for straight, L and U (landing) stairs
  if (s.kind === 'u' && s.uturn === 'winders' && !(s.width >= 400)) fail('res.err.stairwidth');
  // 0.10 BK.73: only what cannot be built is refused (no width, a riser or tread under 10 mm); a stair outside the usual sizes
  // (500 mm to 5 m wide, risers 100 to 300, treads 150 to 600) is made as asked, with a warning in Problems (draw-advice.js)
  if (!(s.width >= FLOOR && s.width <= CEIL)) fail('res.err.stairwidth');
  if (!(s.riserMax >= FLOOR && s.riserMax <= CEIL) || !(s.tread >= FLOOR && s.tread <= CEIL)) fail('res.err.stairsize');
  advise('stair', stairAdvice(s), s.guid ? { id: s.guid, label: 'Stair' } : null);   // i18n-ignore: an IFC name
  if (!(s.split > 0 && s.split < 1)) fail('res.err.stairsize');
  if (s.top === 'rise') { if (!(s.rise > 0)) fail('res.err.stairrise'); if (s.rise < 100) fail('res.err.stairrise.small'); }   // 0.12.1 DOME.13
  if (s.kind === 'curved' && !(Array.isArray(s.through) && Array.isArray(s.end) && s.through.every(Number.isFinite) && s.end.every(Number.isFinite))) fail('res.err.curvedpts');
  if (s.kind === 'spiral' && !(s.post >= FLOOR && s.post <= CEIL)) fail('comforts.err.spiral');   // 0.10 BK.73: a post 40 to 400 mm and treads 100 mm are advice; the wedges are valid for any post
  if (s.kind === 'spiral') advise('spiral', spiralAdvice(s), s.guid ? { id: s.guid, label: 'Stair' } : null);   // i18n-ignore: an IFC name
}
export function placeStair(spec) {
  return op((w) => writeStairNew(w, spec));
}
/** The writer-level body of placeStair (0.12.1 DOME.13: an add-on writes its steps inside its own model.write). */
export function writeStairNew(w, spec) {
  // a spiral stair takes its own labelled defaults for what the spec leaves out (taller risers, shallower treads, 30" wide)
  const s = { ...STAIR_DEFAULTS, ...(spec.kind === 'spiral' ? SPIRAL_DEFAULTS : {}), angle: 0, fixedHeight: 0, topLevel: '', top: 'level', rise: 0, ...spec, start: [spec.start[0], spec.start[1]] };
  {
    check(s);
    if (!s.guid) s.guid = val(w.guid());
    const storey = w.byGuid(s.level);
    if (!storey) fail('model.err.nolevel');
    const st = { ...s, storey, id: null, key: '', parts: [] };
    const levels = readLevels(w);
    if (s.groundFoot) { if (!canFootOnGround(s.kind)) fail('res.err.groundfoot.kind'); s.levelStart = st.levelStart = (s.levelStart || s.start).slice(); }
    const L = stairLayout({ ...s, height: stairHeight(w, st, levels).height });
    if (L.error) fail(stairErrorKey(L.error, s.top));
    const sl = w.api.GetLine(w.mid, storey, false);
    const nm = w.L(tr('res.stair'));
    const id = w.make('IFCSTAIR', s.guid, w.ownerHistory(), nm, null, nm, w.H(w.placeAt(sl.ObjectPlacement.value, 0, 0, 0, 0)), null, null, ...(w.v4 ? [IFC_TYPE[s.kind === 'u' && s.uturn === 'winders' ? 'u_winders' : s.kind]] : ['NOTDEFINED']));
    w.noteGuid(s.guid, id);
    w.contain(id, storey);
    w.upsertPset(id, STAIR_PSET, rowsOf(w, s));
    writeStair(w, { ...st, id }, { levels });
    return { id, ids: [id], made: new Map([[s.guid, id]]) };
  }
}
/** The arc a stair turned into a curved one starts as: walk-line radius 1.8 m, 120°, leaving along the stair's angle on its turn side. */
export function defaultArc(st) {
  const a = (st.angle || 0) * Math.PI / 180, dir = st.turn === 'right' ? -1 : 1, R = 1800;
  const c = [st.start[0] - Math.sin(a) * dir * R, st.start[1] + Math.cos(a) * dir * R], a0 = Math.atan2(st.start[1] - c[1], st.start[0] - c[0]);
  const pt = (k) => [Math.round(c[0] + R * Math.cos(a0 + dir * k * Math.PI / 3)), Math.round(c[1] + R * Math.sin(a0 + dir * k * Math.PI / 3))];
  return { through: pt(1), end: pt(2) };
}
/** MW.711: Show on levels / Drawn there as of picked stairs. Only these two values are written: the stair is not made again. */
export function setStairShow(guids, ch) {
  return op((w) => {
    const list = readStairs(w).filter((x) => guids.includes(x.guid));
    if (!list.length) fail('model.err.gone');
    for (const st of list) w.upsertPset(st.id, STAIR_PSET, [...(ch.showOn !== undefined ? [['ShowOn', 'IFCTEXT', showOnText(ch.showOn)]] : []), ...(ch.showAs !== undefined ? [['ShowAs', 'IFCLABEL', cleanShowAs(ch.showAs)]] : [])]);
    return { id: list[0].id, ids: list.map((st) => st.id) };
  });
}
export function changeStair(guid, ch) {
  return op((w) => changeStairIn(w, guid, ch));
}
/** The writer-level body of changeStair (0.14 MW.219: several stairs refitted inside one model.write, one undo step). */
export function changeStairIn(w, guid, ch) {
  pinGuardGuid(w, guid);
  const st = readStairs(w).find((x) => x.guid === guid);
  if (!st) fail('model.err.gone');
  const nx = { ...st };
  for (const k of ['kind', 'turn', 'railings']) if (ch[k]) nx[k] = ch[k];
  if (ch.kind === 'spiral' && st.kind !== 'spiral') Object.assign(nx, SPIRAL_DEFAULTS);   // 0.6 round 2: a stair turned into a spiral takes its defaults
  else if (ch.kind && ch.kind !== 'spiral' && st.kind === 'spiral') Object.assign(nx, { riserMax: STAIR_DEFAULTS.riserMax, tread: STAIR_DEFAULTS.tread, width: STAIR_DEFAULTS.width });
  for (const k of ['width', 'riserMax', 'tread', 'split', 'gap', 'railHeight', 'angle', 'post']) if (Number.isFinite(ch[k])) nx[k] = ch[k];
  if (Array.isArray(ch.start)) nx.start = ch.start.slice();
  if (Array.isArray(ch.through)) nx.through = ch.through.slice();
  if (Array.isArray(ch.end)) nx.end = ch.end.slice();
  if (Number.isFinite(ch.land)) nx.land = Math.max(0, Math.round(ch.land));
  if (BUILT_AS.includes(ch.built)) { nx.built = ch.built; if (!(ch.plate > 0) && ch.built !== st.built) nx.plate = 0; }   // a new mode takes its own thickness unless one is given
  if (ch.wallSide === 'left' || ch.wallSide === 'right') nx.wallSide = ch.wallSide;
  if (Number.isFinite(ch.plate) && ch.plate >= 0) nx.plate = ch.plate;
  if (Number.isFinite(ch.embed) && ch.embed >= 0) nx.embed = ch.embed;
  if (Number.isFinite(ch.sdepth) && ch.sdepth >= 0) nx.sdepth = ch.sdepth;
  if (typeof ch.open === 'boolean') nx.open = ch.open;
  if (U_TURNS.includes(ch.uturn)) nx.uturn = ch.uturn;
  if (nx.kind === 'spiral') nx.built = 'solid';
  if (typeof ch.well === 'boolean') nx.well = ch.well;
  if (ch.top === 'level' || ch.top === 'rise') nx.top = ch.top;   // 0.12.1 DOME.13
  if (Number.isFinite(ch.rise)) nx.rise = ch.rise;
  if (typeof ch.topLevel === 'string') nx.topLevel = ch.topLevel;   // MW.515: the level a stair runs up to (a drag in an elevation or a section)
  if (nx.kind === 'curved' && !(nx.through && nx.end)) Object.assign(nx, defaultArc(nx));   // a stair turned into a curved one starts as a 120° arc along its own direction
  if (st.groundFoot) {   // MW.1182: the start at the level goes where the stair is moved or turned
    if (Array.isArray(ch.start)) nx.levelStart = [st.levelStart[0] + ch.start[0] - st.start[0], st.levelStart[1] + ch.start[1] - st.start[1]];
    if (Number.isFinite(ch.angle)) {
      const a0 = (st.angle || 0) * Math.PI / 180, a1 = ch.angle * Math.PI / 180, s0 = nx.start, dx = nx.levelStart[0] - s0[0], dy = nx.levelStart[1] - s0[1], k = dx * Math.cos(a0) + dy * Math.sin(a0);
      nx.levelStart = [s0[0] + k * Math.cos(a1), s0[1] + k * Math.sin(a1)];
    }
  }
  const off = ch.groundFoot === false || (ch.groundFoot !== true && ch.kind && !canFootOnGround(nx.kind));
  if (st.groundFoot && off) Object.assign(nx, { start: nx.levelStart, groundFoot: false, baseOffset: 0, minRisers: 0, keepAfter: 0, hadFoot: true });
  if (ch.groundFoot === true && !st.groundFoot) {
    if (!canFootOnGround(nx.kind)) fail('res.err.groundfoot.kind');
    Object.assign(nx, { groundFoot: true, levelStart: nx.start.slice(), baseOffset: 0, minRisers: 0, keepAfter: 0, footState: '' });
  }
  check(nx);
  const L = stairLayout({ ...(nx.groundFoot ? atLevel(nx) : nx), height: stairHeight(w, nx.groundFoot ? atLevel(nx) : nx).height });
  if (L.error) fail(stairErrorKey(L.error, nx.top));
  w.upsertPset(st.id, STAIR_PSET, rowsOf(w, nx));
  writeStair(w, { ...nx, key: '' });
  return { id: st.id, ids: [st.id] };
}
/** Turn or mirror a stair (f = xform.js), or make a turned / mirrored copy under newGuid (model-xform.js). A mirrored stair goes up the
 *  mirrored way: its turn and its railing side swap. → { id, guid } */
export function xformStairIn(w, guid, f, newGuid = null) {
  const st = readStairs(w).find((x) => x.guid === guid);
  if (!st) fail('model.err.gone');
  const nx = { ...st, ...(st.groundFoot ? { levelStart: f.pt(st.levelStart) } : {}), start: f.pt(st.start), angle: f.ang(st.angle || 0), ...(st.kind === 'curved' ? { through: f.pt(st.through), end: f.pt(st.end) } : {}) };
  if (f.flip) { nx.wallSide = st.wallSide === 'right' ? 'left' : 'right'; nx.turn = st.turn === 'right' ? 'left' : 'right'; nx.railings = st.railings === 'left' ? 'right' : st.railings === 'right' ? 'left' : st.railings; }
  if (newGuid) {
    const spec = { level: w.guidOf(st.storey), guid: newGuid };
    for (const k of ['kind', 'turn', 'start', 'angle', 'width', 'riserMax', 'tread', 'split', 'gap', 'railings', 'railHeight', 'well', 'fixedHeight', 'topLevel', 'top', 'rise', 'post', 'through', 'end', 'land', 'built', 'plate', 'wallSide', 'embed', 'sdepth', 'open', 'uturn', 'showOn', 'showAs', 'groundFoot', 'levelStart']) spec[k] = nx[k];
    const r = writeStairNew(w, spec);
    return { id: r.id, guid: newGuid };
  }
  w.upsertPset(st.id, STAIR_PSET, rowsOf(w, nx));
  writeStair(w, { ...nx, key: '' });
  return { id: st.id, guid };
}
/** Move a stair by (dx, dy) in its level's plan, inside a writer that is already running (model-modify.js): start point shifts, geometry is made again. */
export function moveStairIn(w, guid, dx, dy) {
  const st = readStairs(w).find((x) => x.guid === guid);
  if (!st) fail('model.err.gone');
  const nx = { ...st, start: [st.start[0] + dx, st.start[1] + dy], ...(st.groundFoot ? { levelStart: [st.levelStart[0] + dx, st.levelStart[1] + dy] } : {}), ...(st.kind === 'curved' ? { through: [st.through[0] + dx, st.through[1] + dy], end: [st.end[0] + dx, st.end[1] + dy] } : {}) };
  w.upsertPset(st.id, STAIR_PSET, rowsOf(w, nx));
  writeStair(w, { ...nx, key: '' });
  return st.id;
}
export function removeStairs(guids) {
  return op((w) => {
    const list = readStairs(w).filter((x) => guids.includes(x.guid));
    const wells = list.flatMap((x) => wellsOf(w, x.guid));
    if (list.length) w.dropProduct([...list.flatMap((x) => [x.id, ...x.parts]), ...wells]);
    return { id: null, ids: [] };
  });
}
/** MW.1182: stairs whose foot is on the ground are fitted again after the ground or a pad changed (res-terrain.js, same undo step). */
export function rebuildStairsOnGround(w) {
  let n = 0;
  let list = [];
  try { list = readStairs(w).filter((x) => x.groundFoot); } catch (e) { return 0; }
  if (!list.length) return 0;
  const levels = readLevels(w);
  for (const st of list) if (writeStair(w, st, { levels })) n++;
  return n;
}
addGroundFollower(rebuildStairsOnGround);
/** Stairs starting on this level or arriving at it: made again when the floor-to-floor height or the floor above changed. */
export function syncStairs(w, storey, ctx = {}) {
  let n = 0;
  const levels = ctx.levels || readLevels(w);
  for (const st of readStairs(w)) {
    const i = levels.findIndex((l) => l.id === st.storey);
    const top = st.top === 'rise' ? null : st.topLevel ? levels.find((l) => l.guid === st.topLevel) : levels[i + 1];   // 0.12.1 DOME.13: up a rise follows no level
    if (st.storey !== storey && top?.id !== storey) continue;
    if (writeStair(w, st, { levels })) n++;
  }
  return n;
}
