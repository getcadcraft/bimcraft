#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1733: the geometry behind slope, two faces, volume and radius (measure-shapes.js) and their
 * list records (measure-list.js). node tools/bimcraft-test/measure-kinds-test.mjs */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/bimcraft/dev');
const S = await import(pathToFileURL(path.join(APP, 'measure-shapes.js')).href);
const L = await import(pathToFileURL(path.join(APP, 'measure-list.js')).href);
let good = 0, bad = 0;
const ok = (c, m, d) => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c || d === undefined ? '' : ' ' + JSON.stringify(d))); };
const near = (a, b, e = 1e-4) => Math.abs(a - b) <= e;
const D = Math.PI / 180;
// a turn about a skew axis and a move, so nothing sits on the axes
const turn = (p, a = 37 * D, b = 21 * D) => { const x = p[0] * Math.cos(a) - p[1] * Math.sin(a), y = p[0] * Math.sin(a) + p[1] * Math.cos(a), z = p[2]; return [x, y * Math.cos(b) - z * Math.sin(b) + 2, y * Math.sin(b) + z * Math.cos(b) - 3]; };
const same = (p) => p;
const soup = (tris, f = same) => Float32Array.from(tris.flatMap((t) => t.flatMap((p) => f(p))));
const quad = (a, b, c, d) => [[a, b, c], [a, c, d]];
function box(x, y, z, o = [0, 0, 0]) {
  const p = (i, j, k) => [o[0] + i * x, o[1] + j * y, o[2] + k * z];
  return [quad(p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)), quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)), quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)),
    quad(p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)), quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)), quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1))].flat();
}
function cylinder(n, r, h, ri = 0) {
  const at = (i, z, q = r) => [q * Math.cos(2 * Math.PI * i / n), q * Math.sin(2 * Math.PI * i / n), z], out = [];
  for (let i = 0; i < n; i++) {
    out.push(...quad(at(i, 0), at(i + 1, 0), at(i + 1, h), at(i, h)));
    if (ri) { out.push(...quad(at(i, 0, ri), at(i, h, ri), at(i + 1, h, ri), at(i + 1, 0, ri))); out.push(...quad(at(i, h), at(i + 1, h), at(i + 1, h, ri), at(i, h, ri)), ...quad(at(i, 0), at(i, 0, ri), at(i + 1, 0, ri), at(i + 1, 0))); }
    else out.push([[0, 0, h], at(i, h), at(i + 1, h)], [[0, 0, 0], at(i + 1, 0), at(i, 0)]);
  }
  return out;
}
function sphere(n, m, r) {
  const at = (i, j) => { const a = 2 * Math.PI * i / n, b = -Math.PI / 2 + Math.PI * j / m; return [r * Math.cos(b) * Math.cos(a), r * Math.cos(b) * Math.sin(a), r * Math.sin(b)]; };
  const out = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { if (j) out.push([at(i, j), at(i + 1, j), at(i + 1, j + 1)]); else out.push([at(0, 0), at(i + 1, 1), at(i, 1)]); if (j && j < m - 1) out.push([at(i, j), at(i + 1, j + 1), at(i, j + 1)]); }
  return out;
}

console.log('== slope');
const s30 = S.slopeOf([Math.cos(30 * D) * 4, 0, Math.sin(30 * D) * 4]);
ok(s30.kind === 'slope' && near(s30.deg, 30) && near(s30.pct, 57.735, 1e-3) && near(s30.run, Math.sqrt(3)), '30°: 57.7 %, 1 in 1.73', s30);
ok(near(S.slopeOf([3, 4, -5]).deg, 45), '3-4-5 down: 45°');
ok(S.slopeOf([0, 0, 2.7]).kind === 'vertical' && S.slopeOf([2, 1, 0]).kind === 'level' && S.slopeOf([2, 1, 0]).deg === 0, 'vertical and level');

for (const [name, f] of [['square to the axes', same], ['turned', turn]]) {
  console.log('== two faces, ' + name);
  // a wall face x = 0 (up to z = 3) and a roof plane at 30° through the eave at (0, *, 3), rising towards +x
  const wall = quad([0, 0, 0], [0, 4, 0], [0, 4, 3], [0, 0, 3]), t = Math.tan(30 * D);
  const roof = quad([-0.5, 0, 3 - 0.5 * t], [2, 0, 3 + 2 * t], [2, 4, 3 + 2 * t], [-0.5, 4, 3 - 0.5 * t]);
  const up = S.twoFaces(soup(wall, f), f([0, 2, 1]), soup(roof, f), f([1.5, 2, 3 + 1.5 * t]));
  const low = S.twoFaces(soup(wall, f), f([0, 2, 1]), soup(roof, f), f([-0.4, 2, 3 - 0.4 * t]));
  ok(up.kind === 'angle' && near(up.value, 120, 0.01), 'the roof clicked inside the eave: 120°', up.value);
  ok(low.kind === 'angle' && near(low.value, 60, 0.01), 'clicked on the overhang: 60°', low.value);
  ok(near(up.dist, Math.hypot(1.5, 2 + 1.5 * t), 1e-3), 'the straight distance between the clicks', up.dist);
  const other = quad([0.2, 0, 0], [0.2, 0, 3], [0.2, 4, 3], [0.2, 4, 0]);
  const gap = S.twoFaces(soup(wall, f), f([0, 1, 1]), soup(other, f), f([0.2, 3, 2]));
  ok(gap.kind === 'gap' && near(gap.value, 0.2, 1e-5) && near(Math.hypot(...gap.b.map((v, i) => v - gap.a[i])), 0.2, 1e-5), 'two faces 200 apart: gap 0.2, square to them', gap.value);
}

console.log('== volume');
ok(near(S.solidVolume(soup(box(5, 3, 0.2))).volume, 3, 1e-5), 'a wall 5 × 3 × 0.2 = 3 m³');
ok(near(S.solidVolume(soup(box(5, 3, 0.2), turn)).volume, 3, 1e-4), 'turned: 3 m³');
ok(!S.solidVolume(soup(box(1, 1, 1).slice(2))).closed, 'a box without its bottom: not closed');
ok(!S.solidVolume(soup(quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]))).closed, 'one open surface: not closed');
const two = quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]);
ok(!S.solidVolume(soup([...two, ...two.map(([a, b, c]) => [a, c, b])])).closed, 'a surface drawn on both sides: no volume');
// a T joint: the top of a unit box split in two, the sides beside it left whole
const bx = box(1, 1, 1), split = [...bx.slice(0, 2), ...quad([0, 0, 1], [0.5, 0, 1], [0.5, 1, 1], [0, 1, 1]), ...quad([0.5, 0, 1], [1, 0, 1], [1, 1, 1], [0.5, 1, 1]), ...bx.slice(4)];
ok(S.solidVolume(soup(split)).closed && near(S.solidVolume(soup(split)).volume, 1, 1e-5), 'a closed body with T joints is closed', S.solidVolume(soup(split)));

console.log('== radius');
for (const n of [8, 16, 64]) for (const [name, f] of [['upright', same], ['any axis', turn]]) {
  const c = S.roundFit(soup(cylinder(n, 0.2, 3), f), 0);
  ok(c?.shape === 'cylinder' && near(c.radius, 0.2, 1e-4), n + ' facets, ' + name + ': radius 200', c?.radius);
}
const pipe = S.roundFit(soup(cylinder(32, 0.055, 2, 0.05), turn), 0);
ok(pipe && near(pipe.radius * 2, 0.11, 1e-4), 'a pipe of 110: the outside face gives 110', pipe);
const ball = S.roundFit(soup(sphere(24, 12, 0.5), turn), 60);
ok(ball?.shape === 'sphere' && near(ball.radius, 0.5, 1e-3), 'a sphere of radius 500', ball);
ok(S.roundFit(soup(box(5, 3, 0.2)), 0) === null, 'a flat face of a box is refused');
ok(S.roundFit(soup(quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0])), 0) === null, 'a lone flat face is refused');
ok(S.roundFit(soup([...quad([0, 0, 0], [2, 0, 0], [2, 1, 0.18], [0, 1, 0.18]), ...quad([0, 1, 0.18], [2, 1, 0.18], [2, 2, 0], [0, 2, 0])]), 0) === null, 'a shallow ridge of two planes is refused');
const ch = [[0.5, 0.4], [0.4, 0.5], [-0.4, 0.5], [-0.5, 0.4], [-0.5, -0.4], [-0.4, -0.5], [0.4, -0.5], [0.5, -0.4]];
ok(S.roundFit(soup(ch.flatMap((p, i) => { const q = ch[(i + 1) % 8]; return quad([...p, 0], [...q, 0], [...q, 3], [...p, 3]); })), 0) === null, 'a square column with chamfered corners is refused');
const rim = S.arcFit(soup(cylinder(64, 0.2, 3), turn), turn([0.2, 0, 3]));
ok(rim && near(rim.radius, 0.2, 1e-4), 'the round edge of a cap: radius 200', rim);
ok(S.arcFit(soup(box(1, 1, 1)), [0.5, 0, 1]) === null, 'a straight edge is no arc');
const cp = S.circlePath([0, 0, 0], [0, 0, 1], [0.3, 0, 0], 8);
ok(cp.length === 9 && cp.every((p) => near(Math.hypot(...p), 0.3) && near(p[2], 0)), 'the drawn circle goes through the clicked point');

console.log('== list records');
let list = [];
list = L.add(list, { k: 'gap', name: '', v: 0.2, d: [0.2, 0, 0], p: [[0, 0, 0], [0.2, 0, 0]], ends: [] });
list = L.add(list, { k: 'angle', name: '', v: 120, dist: 2.5, p: [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 0], [0, 0, 2]], ends: [] });
list = L.add(list, { k: 'volume', name: '', v: 3, p: [[0, 0, 0]], el: 'W', ends: [], cut: false });
list = L.add(list, { k: 'radius', name: '', v: 0.2, shape: 'cylinder', p: [[0, 0, 0], [0.2, 0, 0], [0, 0, 1]], ends: [] });
list = L.add(list, { k: 'distance', name: '', v: Math.hypot(1, 1), d: [1, 0, 1], p: [[0, 0, 0], [1, 0, 1]], ends: [] });
const back = L.decodeRows(L.encodeList(list).map(([n, , v]) => [n, v]));
ok(back.map((r) => r.k).join() === 'gap,angle,volume,radius,distance', 'the four new kinds are saved and read back', back.map((r) => r.k));
ok(L.decodeRecord(L.encodeRecord({ id: 1, k: 'radius', v: 1, p: [[0, 0, 0]] })) === null, 'a radius without its circle is dropped');
const words = { head: Object.fromEntries(L.HEAD_KEYS.map((k) => [k, k])), kind: (k) => k };
const t = L.tableRows(back, 'mm', words), col = (k) => L.HEAD_KEYS.indexOf(k), cell = (i, k) => t.rows[i][col(k)];
ok(t.head[10] === 'level' && t.rows.every((r) => r.length === t.head.length), 'the old columns keep their places');
ok(cell(0, 'value') === 200 && cell(0, 'unit') === 'mm' && cell(0, 'dx') === 200, 'gap row', t.rows[0]);
ok(cell(1, 'value') === 120 && cell(1, 'unit') === '°' && cell(1, 'distance') === 2500, 'angle row', t.rows[1]);
ok(cell(2, 'value') === 3 && cell(2, 'unit') === 'm³', 'volume row', t.rows[2]);
ok(cell(3, 'value') === 200 && cell(3, 'diameter') === 400, 'radius row', t.rows[3]);
ok(cell(4, 'slope') === 45 && cell(3, 'slope') === '', 'slope column on a distance only', t.rows[4]);
const ft = L.tableRows(back, 'ftin', words);
ok(ft.rows[2][col('unit')] === 'ft³' && near(ft.rows[2][col('value')], 105.944, 1e-3) && near(ft.rows[3][col('diameter')], 1.3123, 1e-4) && ft.rows[1][col('unit')] === '°', 'feet and inches', ft.rows[2]);

console.log(`\n${good} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
