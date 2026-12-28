#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-figures-test.mjs (MW.1599): the maths of walking with other people (walk-hands.js): the arm's reach, the leg swing by
 * distance, the easing between samples, the handle point of a door with and without hardware, the hand at a door, and `wk`.
 *
 *   node tools/bimcraft-test/walk-figures-test.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/bimcraft/dev');
const H = await import(pathToFileURL(path.join(DEV, 'walk-hands.js')).href);
const D = await import(pathToFileURL(path.join(DEV, 'walk-doors.js')).href);
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}${!c && x !== undefined ? ' — ' + JSON.stringify(x) : ''}`); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (a, b, e = 1e-6) => dist(a, b) < e;

// the arm
const sh = [0.23, 1.38, 0];
let q = H.armPose(sh, [0.3, 1.0, -0.35]);
ok(near(q.hand, [0.3, 1.0, -0.35]), 'arm: a point in reach is where the hand is', q);
ok(Math.abs(dist(sh, q.elbow) - H.BODY.upper) < 1e-6 && Math.abs(dist(q.elbow, q.hand) - H.BODY.fore) < 1e-6, 'arm: both pieces keep their length');
ok(q.elbow[1] < (sh[1] + q.hand[1]) / 2 + 1e-6, 'arm: the elbow bends down');
q = H.armPose(sh, [0.23, 1.38, -3]);
ok(Math.abs(dist(sh, q.hand) - H.ARM) < 1e-6 && near(q.hand, [0.23, 1.38, -H.ARM]), 'arm: out of reach it is stretched straight at the point', q);
ok([[5, 5, 5], [0.23, 1.38, 0], [0.24, 1.37, 0], [-2, 0, 1]].every((p) => dist(sh, H.armPose(sh, p).hand) <= H.ARM + 1e-9), 'arm: never longer than the arm');
q = H.armPose(sh, [0.3, 1.0, -0.35], H.BODY.upper, H.BODY.fore, 0, [0.23, 1.38 - H.ARM, 0]);
ok(near(q.hand, [0.23, 1.38 - H.ARM, 0]), 'arm: w = 0 hangs at rest', q);

// legs
let s = null, angles = [];
for (let i = 0; i < 60; i++) { s = H.legSwing(s, 1.4 / 60, 1.4, 1 / 60); angles.push(s.angle); }
ok(Math.max(...angles) > 0.3 && Math.min(...angles) < -0.3, 'legs: they swing both ways as the walker moves', [Math.min(...angles), Math.max(...angles)]);
const half = H.legSwing({ phase: 0, amp: 0.55, angle: 0 }, H.STRIDE, 1.4, 0);
ok(Math.abs(half.phase - Math.PI) < 1e-9, 'legs: one stride is half a turn of the swing (by distance, not time)');
for (let i = 0; i < 90; i++) s = H.legSwing(s, 0, 0, 1 / 60);
ok(s.angle === 0 && s.amp === 0, 'legs: they rest at speed zero', s);

// easing between samples
const at = (t, x, h, u = null) => ({ t, f: [x, 0, 0], h, s: 1.4, e: 1.6, u });
const list = [at(1000, 0, 3.1), at(1100, 1, -3.1, { d: 1, p: [1, 1, 1], st: 'reach', w: 1 })];
let p = H.sampleAt(list, 1050);
ok(Math.abs(p.f[0] - 0.5) < 1e-9, 'easing: half way between two samples is half way between them', p);
ok(Math.abs(Math.abs(p.h) - Math.PI) < 0.01, 'easing: the heading turns the short way', p.h);
ok(Math.abs(p.u.w - 0.5) < 1e-9, 'easing: a hand that starts comes in over the gap', p.u);
ok(H.sampleAt(list, 900) === list[0] && H.sampleAt(list, 5000) === list[1] && H.sampleAt([], 1) === null, 'easing: the ends are held');

// the handle of a door: 1 m wide, 0.05 m thick, along x, at the floor y = 3, hinged at its start (hand a), opening to its left
const door = { key: 7, cx: 2, cz: 5, ux: 1, uz: 0, len: 1, thick: 0.05, y0: 3, y1: 5.1, op: 'SINGLE_SWING_LEFT', face: 'left', hand: 'a', locked: false };
const M = D.doorMotion(door);
const left = [door.uz, -door.ux];   // (0, -1): the door's left is -z
let hp = H.handlePoint(door, M, 1, 0, 0);
ok(Math.abs(hp[1] - 4) < 1e-9 && Math.abs(hp[0] - (2 + 0.5 - 0.08)) < 1e-9, 'handle: without hardware 1.0 m above the floor, on the free edge', hp);
ok((hp[2] - door.cz) * left[1] > 0, 'handle: on the walker\'s side (its left)', hp);
ok((H.handlePoint(door, M, -1, 0, 0)[2] - door.cz) * left[1] < 0, 'handle: on the other side from the other room');
const open = H.handlePoint(door, M, 1, 0, 1), hinge = [M.leaves[0].hx, M.leaves[0].hz];
ok(Math.abs(Math.hypot(open[0] - hinge[0], open[2] - hinge[1]) - Math.hypot(hp[0] - hinge[0], hp[2] - hinge[1])) < 1e-9 && dist(open, hp) > 0.8, 'handle: it rides the swinging leaf about the hinge', [hp, open]);
const slide = { ...door, op: 'SLIDING_TO_LEFT' };
const SM = D.doorMotion(slide), a = H.handlePoint(slide, SM, 1, 0, 0), b = H.handlePoint(slide, SM, 1, 0, 1);
ok(Math.abs(b[0] - a[0] - SM.slide.dx) < 1e-9 && Math.sign(a[0] - slide.cx) === -Math.sign(SM.slide.dx), 'handle: a sliding door carries it, at its leading edge', [a, b]);
const dbl = { ...door, op: 'DOUBLE_DOOR_SINGLE_SWING', len: 1.8, hand: null };
const DM = D.doorMotion(dbl);
ok(H.handlePoint(dbl, DM, 1, -0.3, 0)[0] < 2 && H.handlePoint(dbl, DM, 1, 0.3, 0)[0] > 2, 'handle: a double door gives the leaf nearer the walker, at the middle');

// hardware on the mesh: a leaf (corners only) and a small knob at 1.05 m near the free edge on the left side
const box = (u0, u1, y0, y1, v0, v1) => { const out = []; for (const u of [u0, u1]) for (const y of [y0, y1]) for (const v of [v0, v1]) out.push(door.cx + u, y, door.cz + left[1] * v); return out; };
const leaf = box(-0.45, 0.45, 3, 5, -0.025, 0.025), knob = box(0.36, 0.4, 4.03, 4.07, 0.025, 0.08);
let hw = H.handleOnMesh(door, [...leaf, ...knob], 1);
ok(hw && Math.abs(hw[0] - 2.38) < 1e-6 && Math.abs(hw[1] - 4.05) < 1e-6 && Math.abs(hw[2] - (5 - 0.08)) < 1e-6, 'handle: a knob modeled on the door is found', hw);
ok(H.handleOnMesh(door, leaf, 1) === null, 'handle: a plain leaf has none');
ok(H.handleOnMesh(door, [...leaf, ...box(-0.45, 0.45, 3.95, 4.05, -0.03, 0.03)], 1) === null, 'handle: a rail across the leaf is not a handle');
ok(H.handleOnMesh(door, [...leaf, ...knob], -1) === null, 'handle: a knob on one face is not on the other');
ok(near(H.handlePoint(door, M, 1, 0, 0, hw), hw), 'handle: the hardware point is used when there is one');

// the hand at a door
const run = (hand, d, x, z, n, dt = 0.05) => { const seen = []; for (let i = 0; i < n; i++) { H.stepHand(hand, dt, d, x, z); seen.push(hand.st); } return seen; };
let h = H.createHand(); door.s = { p: 0, want: true };
H.useDoor(h, door, 2.3, 4.5, false);
ok(h.st === 'reach', 'hand: F starts a reach');
run(h, door, 2.3, 4.5, 4);
ok(h.st === 'hold' && h.w === 1, 'hand: then it holds the handle', h.st);
door.s.p = 0.6; run(h, door, 2.3, 4.5, 3);
ok(h.st === 'hold', 'hand: it holds while the leaf swings');
door.s.p = 1; run(h, door, 2.3, 4.5, 8);
ok(h.st === null && h.w === 0, 'hand: it lets go when the leaf is open', h.st);
ok(!H.useDoor(h, door, 2.3, 4.5, false), 'hand: nothing to take on an open door');
door.s.p = 0.2; H.useDoor(h, door, 2.3, 4.5, false); run(h, door, 2.3, 4.5, 4); run(h, door, 2.3, 5.4, 8);
ok(h.st === null, 'hand: it lets go when the walker is past the door', h.st);
door.s = { p: 0, want: false }; h = H.createHand();
H.useDoor(h, door, 2.3, 4.5, true);
const seen = run(h, door, 2.3, 4.5, 20);
ok(seen.includes('tried') && seen.includes('back') && h.st === null, 'hand: at a locked door it goes to the handle and comes back', seen);

// wk
const body = H.wkBody({ k: 5, feet: [1.23456, 0, -2], yaw: 0.5, speed: 1.4, eye: 1.6, use: { key: 123456789, point: [1, 1, 1], st: 'hold', w: 1 } });
const size = JSON.stringify(body).length;
ok(size < 200, `wk: ${size} bytes of JSON with a hand (the server's frames allow megabytes)`, body);
ok(JSON.stringify(H.readWk(body)) === JSON.stringify(body), 'wk: read back as sent');
ok(H.readWk(null) === null && H.readWk({}) === null && H.readWk({ f: [1, 2], h: 0, e: 1.6 }) === null && H.readWk({ f: [1, 2, NaN], h: 0, e: 1.6 }) === null && H.readWk({ f: [0, 0, 0], h: 0, e: 1e9 }) === null, 'wk: nonsense from the network is dropped');
ok(H.readWk({ f: [0, 0, 0], h: 0, e: 1.6, u: { p: [1], w: 9 } }).u === null, 'wk: a bad hand is dropped, the walker kept');

console.log(`\nwalk-figures-test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
