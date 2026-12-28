// MW.1600: driving a vehicle in Walk, the model (walk-drive-model.js), in Node.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const M = await import(path.join(ROOT, 'public_html/assets/apps/bimcraft/dev/walk-drive-model.js'));
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const d = M.dimsOf({ L: 4.7, W: 1.82, H: 1.45, wb: 2.82, wr: 0.33 });
const flat = (extra = {}) => ({ floor: () => 0, ray: () => null, people: () => [], ...extra });
const run = (s, input, secs, world, dt = 1 / 60) => { let why = null; for (let i = 0; i < Math.round(secs / dt); i++) why = M.step(s, input, dt, world, d) || why; return why; };

// (a) straight for 2 s from rest: v = a t, d = a t² / 2
{
  const s = M.createState();
  run(s, { fwd: true }, 2, flat());
  ok(Math.abs(s.v - 4) < 1e-9, 'speed ' + s.v);
  ok(Math.abs(Math.hypot(s.x, s.z) - 4) < 1e-9, 'distance ' + Math.hypot(s.x, s.z));
  // (b) wheel turn = distance / radius
  ok(Math.abs(s.turn - 4 / 0.33) < 1e-9, 'wheel turn ' + s.turn);
  run(s, { fwd: true }, 3, flat());
  ok(s.v === 5, 'top 5');
  run(s, { fwd: true, fast: true }, 5, flat());
  ok(s.v === 10, 'top 10 with Shift');
  run(s, {}, 20, flat());
  ok(s.v === 0, 'rolls out');
  run(s, { back: true }, 3, flat());
  ok(s.v === -2, 'reverse 2');
}
// (a) full lock: radius of the rear axle = wb / tan 32°
{
  const s = M.createState();
  run(s, { fwd: true, right: true }, 2, flat());
  const pts = [];
  for (let i = 0; i < 3; i++) { run(s, { fwd: true, right: true }, 1.3, flat()); pts.push([s.x, s.z]); }
  const [[ax, az], [bx, bz], [cx, cz]] = pts;
  const a = Math.hypot(bx - cx, bz - cz), b = Math.hypot(ax - cx, az - cz), c = Math.hypot(ax - bx, az - bz);
  const R = a * b * c / (2 * Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)));
  const want = 2.82 / Math.tan(32 * Math.PI / 180);
  ok(Math.abs(R - want) / want < 0.02, 'radius ' + R + ' want ' + want);
  ok(s.h < 0, 'right turns the heading the way a drag to the right does');
  run(s, { fwd: true }, 1, flat());
  ok(s.steer === 0, 'steering comes back');
  const still = M.createState();
  run(still, { left: true }, 1, flat());
  ok(still.x === 0 && still.z === 0 && still.h === 0, 'never turns on the spot');
}
// (c) a wall ahead, at several angles: the bumper stops 0 to 0.1 m before it
for (const deg of [0, 5, 20, 40, 60, -35]) {
  const h = deg * Math.PI / 180, wallZ = -15;
  const world = flat({ ray: (from, dir, far) => { if (dir[2] >= -1e-9) return null; const t = (wallZ - from[2]) / dir[2]; return t >= 0 && t <= far ? t : null; } });
  const s = M.createState({ h });
  const why = run(s, { fwd: true, fast: true }, 8, world);
  const near = Math.min(...[-d.W / 2, d.W / 2].map((w) => M.pointOf(s, d, d.front, w)[2] - wallZ));
  ok(why === 'wall' && s.v === 0 && near >= -1e-6 && near <= 0.1, `wall ${deg}°: ${near}`);
}
// reversing into a wall stops too
{
  const world = flat({ ray: (from, dir, far) => { if (dir[2] <= 1e-9) return null; const t = (6 - from[2]) / dir[2]; return t >= 0 && t <= far ? t : null; } });
  const s = M.createState();
  run(s, { back: true }, 8, world);
  const gap = 6 - M.pointOf(s, d, -d.rear, 0)[2];
  ok(gap >= 0 && gap <= 0.1, 'reverse stop ' + gap);
}
// (d) a 10 % ramp from z = -5 on: both axles on the floor, tilt 5.7°; a 0.3 m step is not climbed; 25 % is refused
const ramp = (g) => flat({ floor: (x, z) => Math.max(0, -5 - z) * g });
{
  const s = M.createState();
  run(s, { fwd: true }, 6, ramp(0.1));
  ok(Math.abs(s.y - Math.max(0, -5 - s.z) * 0.1) < 1e-9 && Math.abs(s.yf - Math.max(0, -5 - (s.z - d.wb)) * 0.1) < 1e-9, 'axles on the floor');
  ok(s.y > 0.5 && Math.abs(Math.atan((s.yf - s.y) / d.wb) * 180 / Math.PI - 5.7106) < 0.01, 'tilt ' + Math.atan((s.yf - s.y) / d.wb) * 180 / Math.PI);
  const st = M.createState();
  const why = run(st, { fwd: true }, 6, flat({ floor: (x, z) => (z < -5 ? 0.3 : 0) }));
  ok(why === 'step' && st.y === 0 && st.yf === 0 && st.z - d.wb > -5.01, 'step not climbed ' + st.z);
  const st2 = M.createState();
  run(st2, { fwd: true }, 6, flat({ floor: (x, z) => (z < -5 ? 0.12 : 0) }));
  ok(st2.yf === 0.12, 'a 0.12 m step is taken');
  const sp = M.createState();
  run(sp, { fwd: true }, 8, ramp(0.25));
  ok(Math.abs(sp.yf - sp.y) / d.wb <= 0.203, 'no steeper than 20 %: ' + (sp.yf - sp.y) / d.wb);
}
// (e) a person on the path: stops 0.5 m or more short, and can reverse away
for (const fast of [false, true]) {
  const s = M.createState();
  const world = flat({ people: () => [[0.3, 0, -20]] });
  const why = run(s, { fwd: true, fast }, 10, world);
  const gap = M.vehicleGap(s, d, 0.3, -20);
  ok(why === 'person' && s.v === 0 && gap >= 0.5 && gap < 1, 'person gap ' + gap);
  run(s, { back: true }, 2, world);
  ok(M.vehicleGap(s, d, 0.3, -20) > gap + 1, 'reverses away');
}
// (f) getting out: the driver's (left) side, else the other, else no room
{
  const s = M.createState(), seat = M.driverSeat(s, d);
  ok(Math.abs(seat[0] + d.W / 3) < 1e-9 && Math.abs(seat[2] + (d.front - d.L / 4)) < 1e-9 && seat[1] === 1.2, 'seat ' + seat);
  ok(M.exitSpot(s, d, flat()).side === -1, 'driver side');
  const wallLeft = flat({ ray: (from, dir, far) => { if (dir[0] >= -1e-9) return null; const t = (-1.2 - from[0]) / dir[0]; return t >= 0 && t <= far ? t : null; } });
  ok(M.exitSpot(s, d, wallLeft).side === 1, 'other side');
  ok(M.exitSpot(s, d, flat({ ray: () => 0.1 })) === null, 'no room');
}
// presence: round trip, and rubbish refused
{
  const s = M.createState({ x: 1.23456, h: 0.5 });
  const r = M.readDr(M.drBody({ k: 3, driving: M.poseBody('abc', s, 7), parked: [] }));
  ok(r.d.g === 'abc' && r.d.x === 1.2346 && r.d.n === 7 && r.k === 3, 'round trip');
  ok(M.readDr({ d: { g: 'a', x: 'no' } }) === null && M.readDr(5) === null && M.readDr({ d: null, p: [] }) === null, 'refused');
}
// Keep it here: a turn about the rear axle, then a move, in the plan's millimetres (viewer z = minus plan y, 100 m origin shift)
{
  const place = ([x, y, z]) => [x / 1000 - 100, z / 1000, -y / 1000 + 7];
  const home = M.createState({ x: 3 - 100, z: -2 + 7, h: -Math.PI / 2 }), to = M.createState({ x: 8 - 100, z: -6 + 7, h: -Math.PI / 2 + 0.3, y: 0.2, yf: 0.4 });
  const k = M.keepTransform(home, to, place);
  ok(Math.abs(k.centre[0] - 3000) < 1e-6 && Math.abs(k.centre[1] - 2000) < 1e-6 && Math.abs(k.dx - 5000) < 1e-6 && Math.abs(k.dy - 4000) < 1e-6, 'centre and move ' + [k.centre, k.dx, k.dy]);
  ok(Math.abs(k.deg - 0.3 * 180 / Math.PI) < 1e-9 && Math.abs(k.dz - 300) < 1e-6, 'turn and rise ' + k.deg + ' ' + k.dz);
}
console.log(`walk-drive-test: ${n} checks passed`);
