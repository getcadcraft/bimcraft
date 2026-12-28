#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** view3d-lines-test.mjs — MW.1631: the line drawing of a saved 3D view (view3d-lines.js). node tools/bimcraft-test/view3d-lines-test.mjs */
import { view3dLines, joinLines, PEN } from '../../public_html/assets/apps/bimcraft/dev/view3d-lines.js';

let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else { fail++; console.log('  FAIL ' + m + (d ? ' - ' + JSON.stringify(d).slice(0, 600) : '')); } };
const boxPart = (x0, y0, z0, x1, y1, z1, key = 1, pale = false, flip = false) => {
  const pos = [];
  for (let k = 0; k < 8; k++) pos.push(k & 1 ? x1 : x0, k & 2 ? y1 : y0, k & 4 ? z1 : z0);
  const q = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const index = [];
  for (const [a, b, c, d] of q) index.push(a, b, c, a, c, d);
  if (flip) index.splice(0, 3, index[0], index[2], index[1]);   // one triangle wound the wrong way
  return { pos: new Float32Array(pos), index, ids: new Array(12).fill(key), nSolid: pale ? 0 : 12, matrix: null };
};
const cylinder = (r, h, n = 12) => {
  const pos = [], index = [];
  for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; pos.push(r * Math.cos(a), 0, r * Math.sin(a), r * Math.cos(a), h, r * Math.sin(a)); }
  pos.push(0, 0, 0, 0, h, 0);
  for (let i = 0; i < n; i++) { const a = 2 * i, b = 2 * ((i + 1) % n); index.push(a, b, b + 1, a, b + 1, a + 1, 2 * n, b, a, 2 * n + 1, a + 1, b + 1); }
  return { pos: new Float32Array(pos), index, ids: new Array(index.length / 3).fill(7), nSolid: index.length / 3, matrix: null };
};
const len = (l) => Math.hypot(l[2] - l[0], l[3] - l[1]);
const near = (a, b, t = 0.25) => Math.abs(a - b) <= t;
const has = (lines, x0, y0, x1, y1, t = 0.3) => lines.some((l) => (near(l[0], x0, t) && near(l[1], y0, t) && near(l[2], x1, t) && near(l[3], y1, t)) || (near(l[2], x0, t) && near(l[3], y0, t) && near(l[0], x1, t) && near(l[1], y1, t)));
const cam = (eye, dir, fov = 60) => ({ eye, dir, fov });
const W = 200, H = 100, F = (H / 2) / Math.tan(Math.PI / 6);   // 86.6 mm at 1 m ahead

// a box straight ahead: front face a square at 4 m, the back hidden
{
  const r = view3dLines({ parts: [boxPart(-1, -1, -6, 1, 1, -4)], camera: cam([0, 0, 0], [0, 0, -1]), w: W, h: H });
  const s = F / 4;
  ok(r.lines.length === 4, 'head on: four edges only', r.lines);
  ok(has(r.lines, -s, -s, s, -s) && has(r.lines, -s, s, s, s) && has(r.lines, -s, -s, -s, s) && has(r.lines, s, -s, s, s), 'at the computed places', r.lines);
  ok(r.lines.every((l) => l[4] === PEN.outline), 'all outlines');
}
// seen from the side and above: nine edges visible, three hidden, whatever one triangle's winding is
for (const flip of [false, true]) {
  const r = view3dLines({ parts: [boxPart(-1, -1, -1, 1, 1, 1, 1, false, flip)], camera: cam([4, 3, 5], [-4, -3, -5], 40), w: W, h: H });
  ok(r.lines.filter((l) => l[4] === PEN.outline).length === 6 && r.lines.filter((l) => l[4] === PEN.crease).length === 3, 'corner view: 6 outline and 3 crease edges' + (flip ? ' (a triangle wound backwards)' : ''), r.lines);
}
// a wall hides what is behind it; a pale one does not
{
  const wall = (pale) => boxPart(-3, -3, -3.1, 3, 3, -3, 2, pale);
  const behind = boxPart(-0.5, -0.5, -7, 0.5, 0.5, -6, 3);
  const c = cam([0, 0, 0], [0, 0, -1]);
  const solid = view3dLines({ parts: [wall(false), behind], camera: c, w: W, h: H });
  const inner = (r) => r.lines.filter((l) => l[4] !== PEN.pale && Math.max(Math.abs(l[0]), Math.abs(l[2])) < 20 && Math.max(Math.abs(l[1]), Math.abs(l[3])) < 20);
  ok(inner(solid).length === 0, 'nothing shows through a wall', inner(solid));
  const ghost = view3dLines({ parts: [wall(true), behind], camera: c, w: W, h: H });
  ok(inner(ghost).length === 4 && ghost.lines.some((l) => l[4] === PEN.pale), 'a pale wall is drawn light and hides nothing', ghost.lines);
}
// a round column of 12 faces: two outline lines down its sides, no facet lines
{
  const r = view3dLines({ parts: [cylinder(0.3, 3)], camera: cam([0, 1.5, 6], [0, 0, -1]), w: W, h: H });
  const up = r.lines.filter((l) => Math.abs(l[0] - l[2]) < 1 && len(l) > 20);
  ok(up.length === 2 && up.every((l) => l[4] === PEN.outline), 'two outline lines, no facet lines', up);
}
// the camera inside a room: every line inside the frame, nothing from behind the eye
{
  const r = view3dLines({ parts: [boxPart(-3, 0, -4, 3, 3, 4)], camera: cam([0, 1.6, 2], [0.2, 0, -1], 75), w: W, h: H });
  ok(r.lines.length >= 3 && r.lines.every((l) => Math.abs(l[0]) <= 100.001 && Math.abs(l[2]) <= 100.001 && Math.abs(l[1]) <= 50.001 && Math.abs(l[3]) <= 50.001), 'inside a room: lines stay in the frame', r.lines);
  ok(r.lines.length <= 12, 'no stray lines', r.lines.length);
}
// near clipping: an edge running past the eye is cut at the near plane, not turned inside out
{
  const r = view3dLines({ parts: [boxPart(1, -0.5, -5, 2, 0.5, 5)], camera: cam([0, 0, 0], [0, 0, -1]), w: W, h: H });
  ok(r.lines.length && r.lines.every((l) => l[0] > 0 && l[2] > 0), 'a box passing the eye stays on its own side', r.lines);
}
// a section: the cut outline and fill; a union of two cells draws no line where they overlap
{
  const P = (n, c) => ({ n, c });
  const cell = (x0, x1) => [P([1, 0, 0], -x0), P([-1, 0, 0], x1), P([0, 0, -1], 0)];   // x0 ≤ x ≤ x1, z ≤ 0
  const c = cam([0, 0, 8], [0, 0, -1]);
  const one = view3dLines({ parts: [boxPart(-2, -1, -1, 2, 1, 1)], camera: c, w: W, h: H, planes: cell(-1, 1) });
  const s = F / 8;
  ok(one.fills.length >= 1 && has(one.lines, -s, -s, -s, s) && has(one.lines, s, -s, s, s) && has(one.lines, -s, s, s, s), 'the cut face has its outline and a fill', one);
  const two = view3dLines({ parts: [boxPart(-2, -1, -1, 2, 1, 1)], camera: c, w: W, h: H, planes: [...cell(-1.5, 0.3), ...cell(-0.3, 1.5)], groups: [[0, 1, 2], [3, 4, 5]] });
  const t = F / 8, inner = two.lines.filter((l) => Math.abs(l[0] - l[2]) < 0.1 && Math.abs(l[0]) < 1.2 * t && len(l) > 5);
  ok(!inner.length, 'no line where two cells overlap', inner);
  ok(has(two.lines, -1.5 * s, -s, 1.5 * s, -s) && has(two.lines, -1.5 * s, -s, -1.5 * s, s), 'the union outline runs from end to end', two.lines);
}
// joining
ok(joinLines([[0, 0, 5, 0, 0], [4, 0, 10, 0, 0], [20, 0, 30, 0, 0], [2, 0, 3, 0, 1]]).length === 4, 'pieces on one line are joined and the light one is cut where a heavy one covers it');

console.log(`view3d-lines: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
