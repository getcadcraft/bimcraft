/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/fittings-catalog.js — FX.1357: a catalogue of pipe fittings with real dimensions, and the rules that say which combinations are valid.
 * DOM-free (node tools/bimcraft-test/fittings-catalog-test.mjs). Our own generic data from PUBLIC standards; no maker's catalogue.
 *
 *   Butt-welding fittings, ASME B16.9 (carbon steel, the dimensions are the same for schedule 40 and 80; inches in the table, mm out):
 *     elbow 90 long radius   A = 1.5 NPS (NPS 1 and up; below 1 in B16.9 the long radius is 1.5 NPS too)
 *     elbow 90 short radius  A = 1.0 NPS (B16.28, NPS 1-1/2 and up)
 *     elbow 45 long radius   B = 0.625 NPS (rounded as the table rounds)
 *     tee, straight and reducing run  C = M (center to end) by run size
 *     concentric / eccentric reducer  H (overall length) by the LARGER size
 *   Flanges, ASME B16.5 class 150, weld neck: outside diameter O, minimum thickness C, length through hub Y, bolt count and bolt size.
 *   Joint types by material: weld (butt), socket weld, threaded, flanged, solder / brazed (copper), press (copper, PEX), solvent (PVC), fusion (PE).
 *
 * STATUS: every number was typed in from the published tables (rounded to 1 mm, as the standards' SI columns do). The row `status` is
 * 'unchecked' until a person compares it with their copy of the standard: the panel shows this (nothing here is a quoted guarantee).
 * Minimum straight length between two fittings is a RULE OF THE SPEC, not a standard's number: DEFAULT_MIN_STRAIGHT is a drawing default
 * (the larger of 50 mm and one outside diameter) the person can change.
 *
 *   NPS_LIST · JOINTS · jointsFor(mat) → [joint]
 *   elbow(nps, { angle: 90|45, radius: 'long'|'short' }) → { A mm (center to end), angle, radius } | null
 *   tee(run, branch) → { C, M, reducing } | null           reducer(big, small) → { H, concentric, eccentric } | null
 *   flange(nps, cls = 150) → { O, C, Y, bolts, boltIn, boltCircle? } | null
 *   offer({ mat, nps, joint, kind, ... }) → [{ kind, id, ... }]   only valid combinations
 *   validate(item) → { ok, why? }                                  one choice checked against the rules
 *   checkBearings(points, { runs, wye? }) → [{ leg, angle, why: 'bearing' }] legs off the directions their system allows
 *   minStraight({ od, joint }) → mm       checkSegments(points, od, joint, fittingRadius?) → [{ leg, len, min }] legs shorter than the minimum between two fittings
 *   fittingsOfRun(points, { mat, nps, od, radius }) → [{ at, kind, angle, A }]   the elbows a run's corners need, with takeoff
 */
const IN = 25.4;
export const STATUS = 'unchecked';
export const NPS_LIST = ['1/2', '3/4', '1', '1-1/4', '1-1/2', '2', '2-1/2', '3', '3-1/2', '4', '5', '6', '8', '10', '12'];
const NUM = { '1/2': 0.5, '3/4': 0.75, '1': 1, '1-1/4': 1.25, '1-1/2': 1.5, '2': 2, '2-1/2': 2.5, '3': 3, '3-1/2': 3.5, '4': 4, '5': 5, '6': 6, '8': 8, '10': 10, '12': 12 };
export const nps = (s) => NUM[String(s)] ?? null;
const mm = (inch) => Math.round(inch * IN);

export const JOINTS = {
  steel: ['butt-weld', 'socket-weld', 'threaded', 'flanged'],
  copper: ['solder', 'press', 'flanged'],
  pvc: ['solvent', 'threaded', 'flanged'],
  pex: ['press'],
};
export const jointsFor = (mat) => (JOINTS[mat] || []).slice();
/** Joint limits by size (inches NPS): socket-weld and threaded are small bore only (ASME B16.11: to NPS 4; practice limits threaded steel to NPS 2). */
const JOINT_MAX = { 'socket-weld': 2, threaded: 2 };
const JOINT_MIN = { flanged: 0.5, 'butt-weld': 0.5 };

// ---- ASME B16.9 tables, inches ----
// tee C = M by run NPS (inches)
const TEE_M = { '1/2': 1.0, '3/4': 1.125, '1': 1.5, '1-1/4': 1.875, '1-1/2': 2.25, '2': 2.5, '2-1/2': 3.0, '3': 3.375, '3-1/2': 3.75, '4': 4.125, '5': 4.875, '6': 5.625, '8': 7.0, '10': 8.5, '12': 10.0 };
// reducer H by larger NPS (inches)
const RED_H = { '3/4': 2.0, '1': 2.0, '1-1/4': 2.0, '1-1/2': 2.5, '2': 3.0, '2-1/2': 3.5, '3': 3.5, '3-1/2': 4.0, '4': 4.0, '5': 5.0, '6': 5.5, '8': 6.0, '10': 7.0, '12': 8.0 };
// B16.5 class 150 weld neck: O (mm), C (mm), Y (mm), bolts, bolt diameter (in)
const FL150 = {
  '1/2': [89, 11.2, 48, 4, '1/2'], '3/4': [98, 12.7, 52, 4, '1/2'], '1': [108, 14.3, 56, 4, '1/2'], '1-1/4': [117, 15.7, 57, 4, '1/2'], '1-1/2': [127, 17.5, 62, 4, '1/2'],
  '2': [152, 19.1, 64, 4, '5/8'], '2-1/2': [178, 22.4, 70, 4, '5/8'], '3': [191, 23.9, 70, 4, '5/8'], '4': [229, 23.9, 76, 8, '5/8'], '5': [254, 23.9, 89, 8, '3/4'],
  '6': [279, 25.4, 89, 8, '3/4'], '8': [343, 28.4, 102, 8, '3/4'], '10': [406, 30.2, 102, 12, '7/8'], '12': [483, 31.8, 114, 12, '7/8'],
};

export function elbow(size, { angle = 90, radius = 'long' } = {}) {
  const n = nps(size);
  if (n === null) return null;
  if (angle === 90 && radius === 'long') return { A: mm(1.5 * n), angle, radius };
  if (angle === 90 && radius === 'short') return n >= 1.5 ? { A: mm(1.0 * n), angle, radius } : null;   // B16.28 starts at 1-1/2
  if (angle === 45 && radius === 'long') return { A: mm(0.625 * n), angle, radius };
  return null;
}
export function tee(run, branch = run) {
  const nr = nps(run), nb = nps(branch);
  if (nr === null || nb === null || nb > nr || !TEE_M[run]) return null;
  return { C: mm(TEE_M[run]), M: mm(TEE_M[run]), reducing: nb < nr };
}
export function reducer(big, small) {
  const nb = nps(big), ns = nps(small);
  if (nb === null || ns === null || ns >= nb || !RED_H[big]) return null;
  // B16.9 lists a reducer from a size to the sizes up to about five steps below it in the nominal list (4 in to 1-1/2 in); farther apart is two reducers
  const i = NPS_LIST.indexOf(String(big)), j = NPS_LIST.indexOf(String(small));
  if (i - j > 5) return null;
  return { H: mm(RED_H[big]), concentric: true, eccentric: true };
}
export function flange(size, cls = 150) {
  const r = FL150[String(size)];
  if (!r || cls !== 150) return null;
  return { O: r[0], C: r[1], Y: r[2], bolts: r[3], boltIn: r[4] };
}

export const DEFAULT_MIN_STRAIGHT = (od) => Math.max(50, Math.round(od));
export function minStraight({ od = 60, joint = 'butt-weld' } = {}) {
  const base = DEFAULT_MIN_STRAIGHT(od);
  return joint === 'threaded' ? Math.max(base, 75) : joint === 'flanged' ? Math.max(base, 25) : base;
}

/** One choice against the rules. item: { mat, nps, joint?, kind: 'elbow'|'tee'|'reducer'|'flange', angle?, radius?, branch?, small? } */
export function validate(item) {
  const { mat = 'steel', kind } = item, n = nps(item.nps);
  if (n === null) return { ok: false, why: 'size' };
  if (item.joint) {
    if (!(JOINTS[mat] || []).includes(item.joint)) return { ok: false, why: 'joint-material' };
    if (JOINT_MAX[item.joint] && n > JOINT_MAX[item.joint]) return { ok: false, why: 'joint-size' };
    if (JOINT_MIN[item.joint] && n < JOINT_MIN[item.joint]) return { ok: false, why: 'joint-size' };
  }
  if (kind === 'elbow') {
    if (mat !== 'steel' && item.radius === 'short') return { ok: false, why: 'radius-material' };
    if (item.radius === 'short' && item.joint && item.joint !== 'butt-weld') return { ok: false, why: 'radius-joint' };
    if (item.angle !== 90 && item.angle !== 45) return { ok: false, why: 'angle' };
    return elbow(item.nps, { angle: item.angle, radius: item.radius || 'long' }) ? { ok: true } : { ok: false, why: 'radius-size' };
  }
  if (kind === 'tee') return tee(item.nps, item.branch || item.nps) ? { ok: true } : { ok: false, why: 'branch-bigger' };
  if (kind === 'reducer') return reducer(item.nps, item.small) ? { ok: true } : { ok: false, why: 'reducer-steps' };
  if (kind === 'flange') {
    if (item.joint && item.joint !== 'flanged') return { ok: false, why: 'joint-flange' };
    return flange(item.nps) ? { ok: true } : { ok: false, why: 'flange-size' };
  }
  return { ok: false, why: 'kind' };
}

/** Everything valid for a material, size and joint: the list the panel offers (an invalid combination is never in it). */
export function offer({ mat = 'steel', nps: size, joint = null } = {}) {
  const out = [];
  const add = (item, dims) => { if (validate({ mat, nps: size, joint, ...item }).ok) out.push({ ...item, ...dims }); };
  for (const [angle, radius] of [[90, 'long'], [90, 'short'], [45, 'long']]) add({ kind: 'elbow', angle, radius, id: `elbow-${angle}-${radius}` }, elbow(size, { angle, radius }) || {});
  for (const b of NPS_LIST.slice(0, NPS_LIST.indexOf(String(size)) + 1)) add({ kind: 'tee', branch: b, id: `tee-${size}x${b}` }, tee(size, b) || {});
  for (const s of NPS_LIST.slice(0, NPS_LIST.indexOf(String(size)))) add({ kind: 'reducer', small: s, id: `reducer-${size}x${s}` }, reducer(size, s) || {});
  if (!joint || joint === 'flanged') add({ kind: 'flange', joint: 'flanged', id: `flange-${size}` }, flange(size) || {});
  return out;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The elbows a run's corners need (90 or 45 by the turn), with the takeoff A on each leg. A corner with another angle is reported as `odd`. */
export function fittingsOfRun(points, { mat = 'steel', nps: size, radius = 'long' } = {}) {
  const out = [];
  for (let i = 1; i + 1 < points.length; i++) {
    const a = sub(points[i], points[i - 1]), b = sub(points[i + 1], points[i]);
    const la = len(a), lb = len(b);
    if (la < 1e-6 || lb < 1e-6) continue;
    const c = dot(a, b) / (la * lb);
    if (c > 0.9999) continue;
    const angle = Math.abs(c) < 0.01 ? 90 : Math.abs(c - Math.SQRT1_2) < 0.01 ? 45 : null;
    if (!angle) { out.push({ at: points[i], kind: 'odd' }); continue; }
    const e = elbow(size, { angle, radius: mat === 'steel' ? radius : 'long' });
    out.push({ at: points[i], kind: 'elbow', angle, A: e ? e.A : null, takeoff: e ? e.A : null });
  }
  return out;
}
/** Legs of a hand-drawn (or routed) run whose direction in plan is more than 1 degree off what its system allows: `runs` 'grid' = along X and Y,
 *  'grid45' = also at 45 degrees. A rising or sloped leg is judged in plan; a vertical one is not judged. `wye`: the run's end legs may lean 45
 *  degrees into its drain wye. Listed, never refused. → [{ leg, angle (degrees in plan), why: 'bearing' }] */
export function checkBearings(points, { runs = 'grid', wye = false } = {}) {
  const out = [], step = runs === 'grid45' ? 45 : 90;
  const off = (a, s) => Math.abs(a - Math.round(a / s) * s);
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0], dy = points[i][1] - points[i - 1][1];
    if (Math.hypot(dx, dy) < 1) continue;
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    if (off(angle, step) <= 1) continue;
    if (wye && (i === 1 || i === points.length - 1) && off(angle, 45) <= 1) continue;
    out.push({ leg: i - 1, angle: Math.round(angle * 10) / 10, why: 'bearing' });
  }
  return out;
}
/** Legs too short for the fittings at their ends: the leg between two corners must hold both takeoffs plus the minimum straight piece. */
export function checkSegments(points, { od = 60, joint = 'butt-weld', takeoff = 0 } = {}) {
  const out = [], min = minStraight({ od, joint });
  for (let i = 1; i < points.length; i++) {
    const L = len(sub(points[i], points[i - 1]));
    const ends = (i > 1 ? 1 : 0) + (i < points.length - 1 ? 1 : 0);
    const need = ends * takeoff + min;
    if (L < need - 1e-6) out.push({ leg: i - 1, len: Math.round(L), min: Math.round(need) });
  }
  return out;
}
