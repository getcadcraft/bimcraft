#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// s-3357: service clearances (dev/mep/clearance.js). node bin/test-bimcraft-clearance.mjs
import assert from 'node:assert/strict';
const C = await import('../public_html/assets/apps/bimcraft/dev/mep/clearance.js');

/** The 12 triangles of a box in viewer space. */
function box(x0, y0, z0, x1, y1, z1) {
  const p = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  const F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  const tris = new Float32Array(F.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flatMap(p)));
  return { tris, box: [x0, y0, z0, x1, y1, z1] };
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} != ${b}`);
const F = C.headingOf([1, 0, 0]);   // front = viewer +z (local -Y of the file)
const unit = box(0, 0, -0.6, 0.9, 1.5, 0);
const at = C.boxOf(unit.tris, F);
const run = (obstacles, values) => C.checkSides({ box: at, F, values, obstacles });

// a wall 650 mm in front: 800 required, 650 available, 150 missing
let [r] = run([{ key: 'wall', ...box(-1, 0, 0.65, 2, 3, 0.85) }], { front: 0.8 });
assert.equal(r.by, 'wall'); near(r.have, 0.65); near(r.missing, 0.15);
// the floor it stands on and a wall flush behind are not inside the side clearances
const floor = { key: 'floor', ...box(-3, -0.2, -3, 3, 0, 3) }, back = { key: 'back', ...box(-3, 0, -0.8, 3, 3, -0.6) };
for (const s of run([floor, back], { front: 0.8, left: 0.1, right: 0.1, top: 0.3 })) { near(s.missing, 0); assert.equal(s.by, null); }
// a clearance toward the flush wall is blocked from the first millimeter
[r] = run([back], { back: 0.1 }); near(r.have, 0);
// something beside the zone, not in it
[r] = run([{ key: 'far', ...box(1.2, 0, 0.3, 1.5, 1, 0.5) }], { front: 0.8 }); near(r.missing, 0);
// the nearest of two obstacles counts; a slab face larger than the zone with no corner inside is found (clipping)
[r] = run([{ key: 'a', ...box(-5, 2.0, -5, 5, 2.2, 5) }, { key: 'b', ...box(-5, 1.7, -5, 5, 1.8, 5) }], { top: 1 }); assert.equal(r.by, 'b'); near(r.have, 0.2);
// left and right are told apart
let [l, rr] = run([{ key: 'l', ...box(-0.3, 0, -0.5, -0.05, 1, -0.1) }], { left: 0.2, right: 0.2 }); near(l.have, 0.05); near(rr.missing, 0);
// a skipped (connected) part is left out
[r] = C.checkSides({ box: at, F, values: { front: 0.8 }, obstacles: [{ key: 'own', ...box(0.2, 0.2, 0.1, 0.3, 0.3, 0.4) }], skip: new Set(['own']) }); near(r.missing, 0);
// turned a quarter turn the front turns with it (local +X = viewer -z, so front = viewer +x)
const G = C.headingOf([0, 0, -1]), turned = box(-0.6, 0, -0.9, 0, 1.5, 0);
[r] = C.checkSides({ box: C.boxOf(turned.tris, G), F: G, values: { front: 0.8 }, obstacles: [{ key: 'w', ...box(0.5, 0, -2, 0.7, 3, 1) }] }); near(r.have, 0.5);
const zc = C.zoneCorners(C.boxOf(turned.tris, G), G, 'front', 0.8); near(Math.max(...zc.map((p) => p[0])), 0.8); near(Math.min(...zc.map((p) => p[0])), 0);
console.log('test-bimcraft-clearance: all passed');
