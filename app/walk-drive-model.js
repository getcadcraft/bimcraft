/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-drive-model.js (MW.1600): driving a vehicle in Walk. The maths, with no DOM and no three.js
 * (tools/bimcraft-test/walk-drive-test.mjs runs it in Node). walk-drive.js draws it.
 *
 * Viewer coordinates, metres: y up, plan = x, z. Heading h as in Walk: forward = (-sin h, -cos h), right = (cos h, -sin h).
 * A vehicle's state is kept at the middle of its REAR axle: { x, z, y (floor under the rear axle), yf (floor under the front
 * axle), h, v (m/s, negative = reversing), steer (radians, positive = to the right), turn (wheel roll, radians) }.
 * In the vehicle's own measures u runs forward from the rear axle and w to the right.
 *
 *   dimsOf(o)                              → { L, W, H, wb, wr, rear, front }
 *   createState(o) · step(s, input, dt, world, dims) → null | 'wall' | 'step' | 'person' (why it stopped)
 *   driverSeat(s, dims) · exitSpot(s, dims, world) · vehicleGap(s, dims, x, z)
 *   drBody(o) / readDr(any)                 what a driver sends in presence, checked both ways
 *
 * world: { ray(from [x,y,z], dir [x,y,z] unit, far) → distance | null, floor(x, z, fromY) → y | null, people() → [[x, y, z]] (feet) }
 */
export const DRIVE = {
  accel: 2, brake: 6, coast: 1.2, fwd: 5, fast: 10, back: 2,
  steerMax: 32 * Math.PI / 180, steerRate: 60 * Math.PI / 180, steerBack: 90 * Math.PI / 180,
  climb: 0.2, step: 0.15, person: 0.5, stopShort: 0.05, inset: 0.35, bumper: 0.45, outAt: 0.5, eye: 1.2,
};

export const forward = (h) => [-Math.sin(h), -Math.cos(h)];
export const right = (h) => [Math.cos(h), -Math.sin(h)];

export function dimsOf({ L, W, H = 1.5, wb = L * 0.6, wr = Math.min(0.45, Math.max(0.2, H * 0.23)) }) {
  const rear = (L - wb) / 2;
  return { L, W, H, wb, wr, rear, front: wb + rear };
}

export function createState({ x = 0, z = 0, y = 0, yf = y, h = 0, v = 0, steer = 0, turn = 0 } = {}) {
  return { x, z, y, yf, h, v, steer, turn };
}

/** A point of the vehicle in the world: u forward of the rear axle, w to the right, `up` over the floor there. */
export function pointOf(s, d, u, w, up = 0) {
  const f = forward(s.h), r = right(s.h);
  return [s.x + f[0] * u + r[0] * w, s.y + (s.yf - s.y) * (u / d.wb) + up, s.z + f[1] * u + r[1] * w];
}

/** Where the vehicle's plan rectangle is from a point (0 inside it). */
export function vehicleGap(s, d, x, z) {
  const f = forward(s.h), r = right(s.h), dx = x - s.x, dz = z - s.z;
  const u = dx * f[0] + dz * f[1], w = dx * r[0] + dz * r[1];
  return Math.hypot(Math.max(0, -d.rear - u, u - d.front), Math.max(0, Math.abs(w) - d.W / 2));
}

/** The pose after `ds` metres with the wheel held: the rear axle runs on a circle of radius wb / tan(steer). */
export function advance(s, d, ds) {
  const k = -Math.tan(s.steer) / d.wb, h = s.h + k * ds, p = { ...s, h };
  if (Math.abs(k) < 1e-9) { const f = forward(s.h); p.x += f[0] * ds; p.z += f[1] * ds; }
  else { p.x += (Math.cos(h) - Math.cos(s.h)) / k; p.z -= (Math.sin(h) - Math.sin(s.h)) / k; }
  return p;
}

const toward = (a, b, by) => (a < b ? Math.min(b, a + by) : Math.max(b, a - by));

/** The new speed after `dt` and the distance covered (exact while the speed changes at a constant rate, then holds). */
function speedStep(v, input, dt) {
  let target = 0, rate = DRIVE.coast;
  if (input.fwd && !input.back) {
    if (v < 0) { target = 0; rate = DRIVE.brake; }
    else { target = input.fast ? DRIVE.fast : DRIVE.fwd; rate = v > target ? DRIVE.coast : DRIVE.accel; }
  } else if (input.back && !input.fwd) {
    if (v > 0) { target = 0; rate = DRIVE.brake; }
    else { target = -DRIVE.back; rate = DRIVE.accel; }
  }
  if (input.brake) { target = 0; rate = DRIVE.brake; }
  const need = Math.abs(target - v) / rate, t = Math.min(dt, need), end = toward(v, target, rate * dt);
  const mid = need <= dt ? target : end;
  return { v: end, ds: (v + mid) / 2 * t + mid * (dt - t) };
}

/** Floors under both axles of a pose → the pose with y, yf, or null where the vehicle cannot go. */
function onFloor(from, p, d, world) {
  const f = forward(p.h);
  const y = world.floor(p.x, p.z, from.y + 0.6), yf = world.floor(p.x + f[0] * d.wb, p.z + f[1] * d.wb, from.yf + 0.6);
  if (y === null || yf === null) return null;
  if (Math.abs(y - from.y) > DRIVE.step || Math.abs(yf - from.yf) > DRIVE.step) return null;
  const tilt = Math.abs(yf - y) / d.wb, was = Math.abs(from.yf - from.y) / d.wb;
  if (tilt > DRIVE.climb + 0.002 && tilt > was + 1e-9) return null;
  return { ...p, y, yf };
}

/** The share (0…1) of the move from `a` to `b` that the leading end can make before it would hit something. */
function clearShare(a, b, d, dirSign, world) {
  const u = dirSign >= 0 ? d.front : -d.rear;
  let share = 1;
  for (const w of [-d.W / 2, -d.W / 4, 0, d.W / 4, d.W / 2]) {
    for (const up of [DRIVE.bumper, Math.max(DRIVE.bumper + 0.2, d.H - 0.08)]) {
      const p = pointOf(a, d, u, w, up), q = pointOf(b, d, u, w, up);
      const m = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], len = Math.hypot(...m);
      if (len < 1e-7) continue;
      const n = m.map((x) => x / len);
      const from = [p[0] - n[0] * DRIVE.inset, p[1] - n[1] * DRIVE.inset, p[2] - n[2] * DRIVE.inset];
      const hit = world.ray(from, n, DRIVE.inset + len + DRIVE.stopShort);
      if (hit !== null && hit !== undefined) share = Math.min(share, Math.max(0, hit - DRIVE.inset - DRIVE.stopShort) / len);
    }
  }
  return share;
}

/** Would moving from `a` to `b` bring the vehicle within reach of a person it was moving toward? */
function nearPerson(a, b, d, people) {
  for (const p of people) {
    if (Math.abs(p[1] - a.y) > 2) continue;
    const gap = vehicleGap(b, d, p[0], p[2]);
    if (gap < DRIVE.person && gap < vehicleGap(a, d, p[0], p[2]) - 1e-9) return true;
  }
  return false;
}

/**
 * One frame. input { fwd, back, left, right, fast }. Changes `s` in place.
 * → null, or why it could not go on: 'wall' (something solid ahead), 'step' (a floor it cannot take), 'person'.
 */
export function step(s, input, dt, world, d) {
  let why = null;
  const people = world.people ? world.people() : [];
  for (let left = dt; left > 1e-9;) {
    const h = Math.min(left, 1 / 60);
    left -= h;
    const steerTo = (input.right ? DRIVE.steerMax : 0) - (input.left ? DRIVE.steerMax : 0);
    s.steer = toward(s.steer, steerTo, (steerTo ? DRIVE.steerRate : DRIVE.steerBack) * h);
    let go = speedStep(s.v, input, h);
    // someone within the distance it takes to stop: brake now
    const sign = Math.sign(go.ds) || Math.sign(s.v);
    if (sign && people.length) {
      const ahead = advance(s, d, sign * (Math.abs(go.ds) + go.v * go.v / (2 * DRIVE.brake) + 0.05));
      if (nearPerson(s, ahead, d, people)) { go = speedStep(s.v, { brake: true }, h); why = 'person'; }
    }
    s.v = go.v;
    let ds = go.ds;
    if (Math.abs(ds) < 1e-9) continue;
    let p = advance(s, d, ds);
    if (nearPerson(s, p, d, people)) { s.v = 0; why = 'person'; continue; }
    let to = onFloor(s, p, d, world);
    if (!to) { s.v = 0; why = 'step'; continue; }
    const share = clearShare(s, to, d, ds, world);
    if (share < 1) {
      why = 'wall';
      ds *= share;
      to = Math.abs(ds) > 1e-6 ? onFloor(s, advance(s, d, ds), d, world) : null;
      s.v = 0;
      if (!to) continue;
    }
    s.x = to.x; s.z = to.z; s.y = to.y; s.yf = to.yf; s.h = to.h;
    s.turn += ds / d.wr;
  }
  return why;
}

/** The driver's place: a third of the width left of the middle, a quarter of the length behind the front, 1.2 m up. */
export function driverSeat(s, d) {
  return pointOf(s, d, d.front - d.L / 4, -d.W / 3, DRIVE.eye);
}

/** Where the driver stands after getting out: beside their side, else the other; null when neither has room. → { point: feet, side } */
export function exitSpot(s, d, world, radius = 0.25) {
  const u = d.front - d.L / 4, people = world.people ? world.people() : [];
  for (const side of [-1, 1]) {
    const w = side * (d.W / 2 + radius + 0.2);
    const p = pointOf(s, d, u, w);
    const y = world.floor(p[0], p[2], p[1] + 0.6);
    if (y === null || Math.abs(y - p[1]) > 0.5) continue;
    if (people.some((q) => Math.abs(q[1] - y) < 2 && Math.hypot(q[0] - p[0], q[2] - p[2]) < 2 * radius)) continue;
    let free = true;
    for (const up of [0.45, 1.5]) {
      // from the door to the spot, and round the spot
      const a = pointOf(s, d, u, side * d.W / 2 * 0.98, up), dx = p[0] - a[0], dz = p[2] - a[2], l = Math.hypot(dx, dz);
      if (world.ray([a[0], y + up, a[2]], [dx / l, 0, dz / l], l + radius) !== null) free = false;
      const f = forward(s.h);
      for (const dir of [[f[0], 0, f[1]], [-f[0], 0, -f[1]]]) if (world.ray([p[0], y + up, p[2]], dir, radius) !== null) free = false;
    }
    if (free) return { point: [p[0], y, p[2]], side };
  }
  return null;
}

// ---- keeping a moved vehicle --------------------------------------------------------------------------------------------
/**
 * The plan transform that takes a vehicle from where the file has it (`home`) to where it was left (`to`).
 * place([x, y, z] mm, z up, model plan) → viewer [x, y, z]. A turn of `deg` about `centre` (the rear axle), then a move by
 * [dx, dy] (a placed item takes the two apart). → { pt([x, y]) (the whole of it), deg, centre, dx, dy, dz (mm) }
 */
export function keepTransform(home, to, place) {
  const o = place([0, 0, 0]), ex = place([1000, 0, 0]), ey = place([0, 1000, 0]), ez = place([0, 0, 1000]);
  const a = [(ex[0] - o[0]) / 1000, (ex[2] - o[2]) / 1000], b = [(ey[0] - o[0]) / 1000, (ey[2] - o[2]) / 1000];
  const det = a[0] * b[1] - a[1] * b[0];
  const toPlan = (x, z) => [(x * b[1] - z * b[0]) / det, (a[0] * z - a[1] * x) / det];
  const dh = to.h - home.h, c = Math.cos(dh), sn = Math.sin(dh), turn = (x, z) => [x * c + z * sn, -x * sn + z * c];
  const pt = (p) => {
    const q = turn(o[0] + a[0] * p[0] + b[0] * p[1] - home.x, o[2] + a[1] * p[0] + b[1] * p[1] - home.z);
    return toPlan(q[0] + to.x - o[0], q[1] + to.z - o[2]);
  };
  const dir = toPlan(...turn(a[0], a[1]));
  let deg = Math.atan2(dir[1], dir[0]) * 180 / Math.PI;
  if (Math.abs(deg) < 0.01) deg = 0;
  const up = (ez[1] - o[1]) / 1000;
  const dz = ((to.y + to.yf) - (home.y + home.yf)) / 2 / up;
  const centre = toPlan(home.x - o[0], home.z - o[2]), at = pt(centre);
  return { pt, deg, centre, dx: at[0] - centre[0], dy: at[1] - centre[1], dz: Math.abs(dz) < 5 ? 0 : dz };
}
export const movedFrom = (home, s) => Math.hypot(s.x - home.x, s.z - home.z) > 0.01 || Math.abs(s.h - home.h) > 0.002;

// ---- presence ----------------------------------------------------------------------------------------------------------
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const KEYS = ['x', 'y', 'yf', 'z', 'h', 'v', 'steer', 'turn'];
export function poseBody(g, s, n = 0) {
  const o = { g, n };
  for (const k of KEYS) o[k] = r4(s[k]);
  return o;
}
function readPose(p) {
  if (!p || typeof p !== 'object' || typeof p.g !== 'string' || !p.g || p.g.length > 64 || !KEYS.every((k) => fin(p[k]) && Math.abs(p[k]) < 1e7)) return null;
  const o = { g: p.g, n: fin(p.n) ? p.n : 0 };
  for (const k of KEYS) o[k] = p[k];
  return o;
}
/** { k sequence, d: the vehicle being driven or null, p: vehicles left away from their place } */
export function drBody({ k = 0, driving = null, parked = [] }) { return { k, d: driving, p: parked.slice(0, 16) }; }
export function readDr(dr) {
  if (!dr || typeof dr !== 'object') return null;
  const d = readPose(dr.d), p = Array.isArray(dr.p) ? dr.p.slice(0, 16).map(readPose).filter(Boolean) : [];
  return d || p.length ? { k: fin(dr.k) ? dr.k : 0, d, p } : null;
}
