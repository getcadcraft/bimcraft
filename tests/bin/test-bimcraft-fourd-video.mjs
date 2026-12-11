#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-bimcraft-fourd-video.mjs: the Save video frame plan (fourd-video-plan.js), pure. node bin/test-bimcraft-fourd-video.mjs */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = await import(pathToFileURL(path.join(ROOT, 'public_html/assets/apps/bimcraft/dev/fourd-video-plan.js')).href);
let n = 0; const ok = (name, fn) => { fn(); n++; };
ok('seconds', () => { assert.equal(P.clampSeconds(1), 5); assert.equal(P.clampSeconds(500), 120); assert.equal(P.clampSeconds('x'), 20); assert.equal(P.clampSeconds(10), 10); });
ok('frames', () => { assert.equal(P.frameCount(10, 25), 250); assert.equal(P.frameCount(2, 1), 2); });
ok('days', () => {
  assert.equal(P.dayAtFrame(100, 200, 0, 250), 100); assert.equal(P.dayAtFrame(100, 200, 249, 250), 200);
  const d = Array.from({ length: 250 }, (_, f) => P.dayAtFrame(100, 200, f, 250));
  for (let i = 1; i < d.length; i++) assert.ok(d[i] >= d[i - 1]);
  assert.equal(P.dayAtFrame(5, 5, 3, 10), 5);
});
ok('groups', () => {
  assert.equal(P.groupOfClass('IfcFooting'), 0); assert.equal(P.groupOfClass('IfcWallStandardCase'), 1); assert.equal(P.groupOfClass('IfcSlab'), 2);
  assert.equal(P.groupOfClass('IfcDoor'), 3); assert.equal(P.groupOfClass('IfcStair'), 4); assert.equal(P.groupOfClass('IfcPipeSegment'), 5); assert.equal(P.groupOfClass('IfcFurnishingElement'), 6);
});
ok('build-up', () => {
  const els = [{ key: 1, level: 3, cls: 'IfcWall' }, { key: 2, level: 0, cls: 'IfcDoor' }, { key: 3, level: 0, cls: 'IfcSlab' }, { key: 4, level: 0, cls: 'IfcColumn' }, { key: 5, level: 3, cls: 'IfcSlab' }, { key: 6, level: null, cls: 'IfcFooting' }];
  const s = P.buildUpSteps(els);
  assert.deepEqual(s.map((x) => [x.level, x.group]), [[-Infinity, 0], [0, 0], [0, 2], [0, 3], [3, 1], [3, 2]]);
  assert.deepEqual(P.buildUpAt(s, 0, 100), []);
  assert.deepEqual(P.buildUpAt(s, 99, 100).sort(), [1, 2, 3, 4, 5, 6]);
  const mid = P.buildUpAt(s, 50, 101); assert.deepEqual(mid, [6, 4, 3]);
  let prev = 0; for (let f = 0; f < 100; f++) { const c = P.buildUpAt(s, f, 100).length; assert.ok(c >= prev); prev = c; }
  assert.deepEqual(P.buildUpSteps([]), []);
});
ok('turn', () => {
  assert.equal(P.turnAngle('none', 5, 10), 0); assert.equal(P.turnAngle('quarter', 0, 10), 0);
  assert.ok(Math.abs(P.turnAngle('quarter', 9, 10) - Math.PI / 2) < 1e-12); assert.ok(Math.abs(P.turnAngle('full', 9, 10) - 2 * Math.PI) < 1e-12);
});
ok('caption', () => { assert.deepEqual(P.captionTasks([{ name: 'a', start: 1, finish: 5 }, { name: 'b', start: 6, finish: 9 }, { name: 'c', start: 1, finish: 9 }], 3, 3), ['a', 'c']); assert.equal(P.captionTasks(Array.from({ length: 9 }, (_, i) => ({ name: 'x' + i, start: 0, finish: 9 })), 1).length, 3); });
console.log(`fourd-video: ${n} groups ok`);
