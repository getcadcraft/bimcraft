#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1283: room-grid-fill.js (no DOM). */
import { fillGrid, longestAngle } from '../../public_html/assets/apps/bimcraft/dev/room-grid-fill.js';
import { inRings } from '../../public_html/assets/apps/bimcraft/dev/room-tag-place.js';
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) pass++; else { fail++; console.log('FAIL ' + m, d ?? ''); } };
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const room = [rect(0, 0, 6000, 4000)];
const o = { spacing: 1800, wallGap: 600, itemGap: 600, cap: 50 };

let r = fillGrid(room, o);
ok(r.points.length === 6 && r.left.wall + r.left.item + r.left.cap === 0, '6 × 4 m at 1.8 m: six points', r);
ok(r.points.every(([x, y]) => x >= 600 && x <= 5400 && y >= 600 && y <= 3400), 'all clear of the walls');
ok(JSON.stringify(r.points[0]) === '[1200,1100]' && JSON.stringify(r.points[5]) === '[4800,2900]', 'centred', r.points);
r = fillGrid(room, o, [[3100, 1150]]);
ok(r.points.length === 5 && r.left.item === 1, 'a point near the light is left out and counted', r);
r = fillGrid(room, { ...o, cap: 4 });
ok(r.points.length === 4 && r.left.cap === 2, 'cut to the cap', r);
r = fillGrid(room, { ...o, spacing: undefined, count: 6 });
ok(r.points.length === 6 && JSON.stringify(r.points.map((p) => p[0]).slice(0, 3)) === '[1000,3000,5000]', 'count: an even 3 × 2', r);
r = fillGrid(room, { ...o, spacing: undefined, count: 80, cap: 10 });
ok(r.points.length === 10 && r.left.cap === 70, 'a count over the cap is cut and said', r.left);

r = fillGrid(room, { ...o, spacing: undefined, count: 30, cap: 4 }, [[1500, 1000]]);
ok(r.points.length === 4 && r.left.cap === 26 && r.points.every(([x, y]) => Math.hypot(x - 1500, y - 1000) >= 600), 'a count over the cap still fills the cap beside a light', r);

const L = [[[0, 0], [6000, 0], [6000, 2500], [2500, 2500], [2500, 6000], [0, 6000]]];
r = fillGrid(L, o);
ok(r.points.length > 3 && r.points.every(([x, y]) => inRings(x, y, L) && !(x > 1900 && y > 1900)), 'the L: nothing outside or too near the inner walls', r);
r = fillGrid(L, { ...o, spacing: undefined, count: 7 });
ok(r.points.length === 7 && r.points.every(([x, y]) => inRings(x, y, L)), 'count in the L', r);
const shaft = [rect(0, 0, 6000, 4000), rect(2500, 1500, 3500, 2500).reverse()];
r = fillGrid(shaft, { ...o, spacing: 1200 });
ok(r.points.length === 14 && r.points.every(([x, y]) => !(x > 1900 && x < 4100 && y > 900 && y < 3100)), 'a shaft hole: no point in it or too near it', r);
r = fillGrid(shaft, { ...o, spacing: 1200, wallGap: 750 });
ok(r.left.wall > 0 && r.points.every(([x, y]) => inRings(x, y, shaft)), 'points too near the shaft are counted as wall', r);

const turned = [rect(0, 0, 6000, 4000).map(([x, y]) => [x * Math.cos(0.3) - y * Math.sin(0.3), x * Math.sin(0.3) + y * Math.cos(0.3)])];
ok(Math.abs(longestAngle(turned[0]) - 0.3) < 1e-9, 'lines up with the longest wall');
ok(fillGrid(turned, o).points.length === 6, 'a turned room fills like a straight one');

const tile = { u: 600, v: 600, ox: 0, oy: 0, angle: 0 };
r = fillGrid(room, { ...o, tileSpec: tile });
const mid = (v) => Math.abs(((v % 600) + 600) % 600 - 300) < 0.01;
ok(r.points.length >= 6 && r.points.every(([x, y]) => mid(x) && mid(y) && x >= 600 && y >= 600 && x <= 5400 && y <= 3400), 'tiles: every point in the middle of a tile', r.points);
r = fillGrid(room, { ...o, spacing: undefined, count: 6, tileSpec: tile });
ok(r.points.length === 6 && r.points.every(([x, y]) => mid(x) && mid(y)), 'count on tiles', r.points);
ok(fillGrid([rect(0, 0, 900, 900)], o).points.length === 0, 'a room narrower than the gaps gets nothing');
ok(fillGrid([], o).points.length === 0, 'no room, nothing');

console.log(`room-grid-fill: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
