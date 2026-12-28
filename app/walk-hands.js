/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-hands.js (MW.1599): the maths of walking with other people in Walk. No DOM and no three.js, so Node tests it
 * (tools/bimcraft-test/walk-figures-test.mjs). walk-figures.js draws what it says; viewer3d.js runs the hand at a door.
 *
 *   armPose(shoulder, target, upper, fore, w, rest)  → { elbow, hand }  two pieces; the hand on a target in reach, stretched at one out of it
 *   legSwing(state, moved, speed, dt)                → { phase, amp, angle }  legs and arms swing by the distance covered, rest at speed 0
 *   sampleAt(samples, t)                             → the pose between two samples (eased playback, about 150 ms behind)
 *   handleOnMesh(door, vertices, side)               → [x, y, z] | null  handle hardware found in the door's own triangles
 *   handleClosed(door, motion, side, along, hw)      → { point, leaf }  where the hand goes on the shut door
 *   handlePoint(door, motion, side, along, open, hw) → [x, y, z]  the same point carried by the swinging (or sliding) leaf
 *   createHand() · useDoor(h, door, x, z, locked) · stepHand(h, dt, door, x, z)   the reach / hold / tried state of one walker
 *   wkBody(o) / readWk(any)                          the small `wk` a walker sends in presence, checked both ways
 *
 * Coordinates are the viewer's (Y up, plan = x, z); a door is walk-doors.js's record.
 */
import { doorMotion, leafMatrix } from './walk-doors.js';

/** A figure at eye height 1.6 m, in meters; walk-figures.js scales it by eye / 1.6. */
export const BODY = { eye: 1.6, head: 0.11, hip: 0.88, shoulder: 1.38, shoulderX: 0.23, hipX: 0.1, upper: 0.31, fore: 0.34 };
export const ARM = BODY.upper + BODY.fore;
export const REACH_NEAR = 0.75, HANDLE_HIGH = 1.0, DELAY = 150, STALE = 3000, HEARTBEAT = 1000, SEND_EVERY = 120, SEND_USING = 60;
export const REACH_TIME = 0.15, TRIED_HOLD = 0.25, BACK_TIME = 0.2, STRIDE = 0.7, SWING = 0.55;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return l > 1e-9 ? mul(a, 1 / l) : [0, -1, 0]; };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/**
 * The arm from `shoulder` toward `target`: hand on it when |target − shoulder| ≤ upper + fore, else the arm straight at it.
 * w (0…1) eases from `rest` (where the hand hangs) to the target. The elbow bends downwards. Never longer than the arm.
 */
export function armPose(shoulder, target, upper = BODY.upper, fore = BODY.fore, w = 1, rest = null) {
  const down = add(shoulder, [0, -(upper + fore), 0]);
  const want = target ? mix(rest || down, target, Math.max(0, Math.min(1, w))) : rest || down;
  const dir = unit(sub(want, shoulder));
  const d = Math.max(Math.abs(upper - fore) + 1e-6, Math.min(upper + fore, len(sub(want, shoulder))));
  const hand = add(shoulder, mul(dir, d));
  // law of cosines: the elbow sits `a` along the line to the hand and `h` off it
  const a = (upper * upper - fore * fore + d * d) / (2 * d), h = Math.sqrt(Math.max(0, upper * upper - a * a));
  let off = sub([0, -1, 0], mul(dir, -dir[1]));   // straight down, made square to the arm
  if (len(off) < 1e-6) off = sub([0, 0, 1], mul(dir, dir[2]));
  return { elbow: add(add(shoulder, mul(dir, a)), mul(unit(off), h)), hand };
}

/** Legs by distance covered: phase advances half a turn per stride; the swing fades out when the walker stands. */
export function legSwing(state, moved, speed, dt) {
  const s = state || { phase: 0, amp: 0, angle: 0 };
  const walking = speed > 0.05;
  if (walking) s.phase = (s.phase + Math.max(0, Math.min(2, moved)) * Math.PI / STRIDE) % (Math.PI * 2);
  const to = walking ? SWING : 0;
  s.amp += (to - s.amp) * (1 - Math.exp(-Math.max(0, dt) / 0.12));
  if (!walking && s.amp < 0.005) { s.amp = 0; s.phase = 0; }
  s.angle = Math.sin(s.phase) * s.amp;
  return s;
}

const turn = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
/** samples: [{ t (ms), f, h, s, e, u }] oldest first → the pose at time t: between the two round it, the ends held. */
export function sampleAt(samples, t) {
  const n = samples.length;
  if (!n) return null;
  if (t <= samples[0].t) return samples[0];
  if (t >= samples[n - 1].t) return samples[n - 1];
  let i = n - 2;
  while (i > 0 && samples[i].t > t) i--;
  const a = samples[i], b = samples[i + 1], k = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
  let u = null;
  if (a.u && b.u) u = { ...b.u, p: mix(a.u.p, b.u.p, k), w: a.u.w + (b.u.w - a.u.w) * k };
  else if (a.u) u = { ...a.u, w: a.u.w * (1 - k) };
  else if (b.u) u = { ...b.u, w: b.u.w * k };
  return { t, f: mix(a.f, b.f, k), h: turn(a.h, b.h, k), s: a.s + (b.s - a.s) * k, e: a.e + (b.e - a.e) * k, u };
}

const left = (d) => [d.uz, -d.ux];
/** Which face of the door (x, z) is on: +1 = its left, −1 = its right. */
export const sideOf = (door, x, z) => { const n = left(door); return (x - door.cx) * n[0] + (z - door.cz) * n[1] >= 0 ? 1 : -1; };
export const alongOf = (door, x, z) => (x - door.cx) * door.ux + (z - door.cz) * door.uz;
export const acrossOf = (door, x, z) => { const n = left(door); return (x - door.cx) * n[0] + (z - door.cz) * n[1]; };

/**
 * A handle modeled on the door: a small group of vertices at hand height (0.8 to 1.2 m over the foot of the door), inside the
 * width, standing on the walker's side of the middle plane. A rail or a panel line that runs across the leaf is not one, so the
 * group has to be short along the width and in height. `vertices` = flat [x, y, z, …] of the door as the file has it.
 */
export function handleOnMesh(door, vertices, side) {
  const n = left(door), h = door.len / 2, hit = [];
  for (let i = 0; i + 2 < vertices.length; i += 3) {
    const x = vertices[i], y = vertices[i + 1], z = vertices[i + 2], up = y - door.y0;
    if (up < 0.8 || up > 1.2) continue;
    const u = (x - door.cx) * door.ux + (z - door.cz) * door.uz, v = ((x - door.cx) * n[0] + (z - door.cz) * n[1]) * side;
    if (Math.abs(u) > h - 0.02 || v <= 0.005) continue;
    hit.push([u, v, up]);
  }
  if (hit.length < 3) return null;
  const range = (k) => hit.reduce((r, p) => [Math.min(r[0], p[k]), Math.max(r[1], p[k])], [Infinity, -Infinity]);
  const [u0, u1] = range(0), [y0, y1] = range(2), v1 = range(1)[1], mu = (u0 + u1) / 2;
  if (u1 - u0 > 0.3 || y1 - y0 > 0.3 || h - Math.abs(mu) > 0.3) return null;   // not a small thing near an edge
  const my = (y0 + y1) / 2;
  return [door.cx + door.ux * mu + n[0] * side * v1, door.y0 + my, door.cz + door.uz * mu + n[1] * side * v1];
}

/** The point on the shut door the hand goes to, and the leaf it rides on. `along` = where the walker is along the width. */
export function handleClosed(door, motion, side, along = 0, hw = null) {
  const h = door.len / 2, inset = Math.min(0.08, door.len / 6), n = left(door);
  let u = h - inset, leaf = 0;
  if (motion.kind === 'swing' && motion.leaves[0]) {
    const e = Math.sign(alongOf(door, motion.leaves[0].hx, motion.leaves[0].hz)) || -1;   // the hinge's end
    u = -e * (h - inset);
  } else if (motion.kind === 'double') { leaf = along > 0 ? 1 : 0; u = leaf ? inset * 0.75 : -inset * 0.75; }
  else if (motion.kind === 'slide') u = -(Math.sign(motion.slide.dx * door.ux + motion.slide.dz * door.uz) || 1) * (h - inset);
  if (hw) {
    if (motion.kind === 'double') leaf = alongOf(door, hw[0], hw[2]) > 0 ? 1 : 0;
    return { point: hw.slice(), leaf };
  }
  const v = side * (Math.min(door.thick / 2, 0.1) + 0.03);
  return { point: [door.cx + door.ux * u + n[0] * v, door.y0 + HANDLE_HIGH, door.cz + door.uz * u + n[1] * v], leaf };
}

export function handlePoint(door, motion, side, along, open, hw = null) {
  const { point: p, leaf } = handleClosed(door, motion, side, along, hw);
  if (motion.kind === 'fade' || !(open > 0)) return p;
  const m = leafMatrix(door, motion, leaf, open);
  return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
}
export const motionOf = (door) => doorMotion(door, door.s?.side);

// ---- the hand at a door: reach → hold (while the leaf swings) → back; a locked door: reach → tried → back -------------------
export const createHand = () => ({ key: null, st: null, w: 0, t: 0, side: 1, along: 0, done: new Set() });
export function useDoor(hand, door, x, z, locked) {
  if (!locked && (door.s?.p ?? 0) >= 1) return false;   // already open: nothing to take hold of
  if (hand.key === door.key && hand.st && hand.st !== 'back') return false;
  Object.assign(hand, { key: door.key, st: 'reach', t: 0, locked: !!locked, side: sideOf(door, x, z), along: alongOf(door, x, z) });
  if (hand.w >= 1) hand.w = 0;
  hand.done.add(door.key);
  return true;
}
/** One frame. door = the record of hand.key (null: gone). → true while the arm is out. */
export function stepHand(hand, dt, door, x, z) {
  if (!hand.st) return false;
  hand.t += dt;
  const past = door && acrossOf(door, x, z) * hand.side < -0.1;
  const gone = !door || Math.hypot(x - door.cx, z - door.cz) > 2.2;
  if (hand.st === 'reach') {
    hand.w = Math.min(1, hand.w + dt / REACH_TIME);
    if (gone || (!hand.locked && past)) hand.st = 'back';
    else if (hand.w >= 1) { hand.st = hand.locked ? 'tried' : 'hold'; hand.t = 0; }
  } else if (hand.st === 'hold') {
    const s = door?.s;
    if (gone || past || !s || s.p >= 1 || (!s.want && hand.t > 0.3)) hand.st = 'back';
  } else if (hand.st === 'tried') {
    if (gone || hand.t >= TRIED_HOLD) hand.st = 'back';
  } else {
    hand.w -= dt / BACK_TIME;
    if (hand.w <= 0) { hand.w = 0; hand.st = null; hand.key = null; }
  }
  return !!hand.st;
}

// ---- wk: what a walker sends -----------------------------------------------------------------------------------------
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const r3 = (v) => Math.round(v * 1000) / 1000;
const p3 = (p) => (Array.isArray(p) && p.length === 3 && p.every(fin) ? p.map(r3) : null);
export function wkBody({ k = 0, feet, yaw = 0, speed = 0, eye = 1.6, use = null }) {
  const u = use && p3(use.point) ? { d: use.key, p: p3(use.point), st: use.st, w: r3(use.w) } : null;
  return { k, f: p3(feet), h: r3(yaw), s: r3(speed), e: r3(eye), u };
}
/** Someone else's wk (it comes over the network) → the same shape, or null. */
export function readWk(w) {
  if (!w || typeof w !== 'object') return null;
  const f = p3(w.f);
  if (!f || !fin(w.h) || !fin(w.e) || !(w.e > 0.2 && w.e < 10)) return null;
  let u = null;
  if (w.u && typeof w.u === 'object' && p3(w.u.p)) u = { d: Number(w.u.d) || 0, p: p3(w.u.p), st: ['reach', 'hold', 'tried', 'back'].includes(w.u.st) ? w.u.st : 'reach', w: fin(w.u.w) ? Math.max(0, Math.min(1, w.u.w)) : 1 };
  return { k: fin(w.k) ? w.k : 0, f, h: w.h, s: fin(w.s) ? Math.max(0, Math.min(50, w.s)) : 0, e: w.e, u };
}
