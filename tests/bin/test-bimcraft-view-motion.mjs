#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// MW.963: while the 3D view moves, repeated elements a few pixels large are left out of the frame; they are back when it rests.
import fs from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const VEN = pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/three/current') + path.sep).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === 'three') return { url: ${JSON.stringify(VEN)} + 'three.module.js', shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: ${JSON.stringify(VEN)} + 'addons/' + spec.slice(13), shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const THREE = await import('three');
const { drawnPlacements, watchMotion, setSkipPixels, skipPixels, MIN_PIXELS, REST_MS, EVERY_MS } = await imp('view-motion.js');
const { buildCopies, refreshCopy, thinCopy } = await imp('viewer-instances.js');
const { SOLID, GHOST } = await imp('ifc-vis.js');
const { Viewer3D } = await imp('viewer3d.js');

const atStart = skipPixels();   // read before any check changes it
let passed = 0, failed = 0;
const ok = (cond, label, detail) => { if (cond) passed++; else failed++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (cond || detail === undefined ? '' : '  -> ' + JSON.stringify(detail))); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// a unit cube; the camera 10 units back, looking down -Z, in a view 800 pixels high
const corners = [-0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5];
const shape = { sid: 1, pos: Float32Array.from(corners), nrm: Float32Array.from(corners),
  idx: Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]) };
const sphere = { center: { x: 0, y: 0, z: 0 }, radius: Math.sqrt(3) / 2 };
const camera = new THREE.PerspectiveCamera(45, 4 / 3, 0.1, 10000);
const eyeAt = (z) => { camera.position.set(0, 0, z); camera.updateMatrixWorld(); };
eyeAt(10);
const place = (x, z, s = 1) => new THREE.Matrix4().makeTranslation(x, 0, z).scale(new THREE.Vector3(s, s, s)).elements;
const world = new THREE.Matrix4().elements;
// near, far, near, far, behind the eye, far but five times the size
// (the second far one lies well off to the side: outside whatever bounds the drawn ones)
const PLACES = [[0, 0, 1], [50, -990, 1], [2, -90, 1], [-3000, -990, 1], [0, 30, 1], [100, -990, 5]];
const m = Float32Array.from(PLACES.flatMap(([x, z, s]) => place(x, z, s)));
const IDS = [11, 12, 13, 14, 15, 16];

console.log('== which placements are drawn');
const at = (moving, list = m, w = world, height = 800) => [...drawnPlacements(moving, { m: list, n: list.length / 16, sphere, world: w }, camera, height)];
ok(same(at(false), [1, 1, 1, 1, 1, 1]), 'at rest every placement is drawn', at(false));
ok(same(at(true), [1, 0, 1, 0, 1, 1]), 'moving, only the tiny ones are left out: not the near ones, the one behind the eye or the large far one', at(true));
// 0.866 radius shows 4 pixels across at 418 units from the eye
const edge = Float32Array.from([...place(0, -400), ...place(0, -420)]);   // 410 and 430 from the eye
ok(same(at(true, edge), [1, 0]), 'the line is at about 4 pixels', at(true, edge));
ok(same(at(true, edge, world, 1600), [1, 1]), 'a taller view shows them larger, so both are drawn', at(true, edge, world, 1600));
const mm = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001).elements;
const inMm = Float32Array.from([...new THREE.Matrix4().makeTranslation(0, 0, -90000).elements, ...new THREE.Matrix4().makeTranslation(0, 0, -990000).elements]);
const big = { center: { x: 0, y: 0, z: 0 }, radius: 866 };
ok(same([...drawnPlacements(true, { m: inMm, n: 2, sphere: big, world: mm }, camera, 800)], [1, 0]), 'the model\'s own scale is applied (a file in millimeters)');
ok(same(at(true, m, world, 0), [1, 1, 1, 1, 1, 1]), 'a view with no height leaves nothing out');
const p310 = Float32Array.from(place(0, -300));   // 310 from the eye: 5.4 pixels across
ok(same([at(true, p310), [...drawnPlacements(true, { m: p310, n: 1, sphere, world }, camera, 800, 8)]], [[1], [0]]), 'a higher limit leaves more out');

console.log('== one frame of a moving view');
const viewer = { clipped: (mat) => mat, vis: { plain: true, state: () => SOLID }, colors: { edge: new THREE.Color(0, 0, 0) }, edgesShown: true, ghostOpacity: 0.15 };
const layer = () => ({ group: new THREE.Group(), storeyGroups: new Map(), box: new THREE.Box3() });
const batch = () => ({ inst: { n: 6, shapes: [shape], shape: new Int32Array(6), ids: Uint32Array.from(IDS), m: m.slice() }, color: [0.5, 0.5, 0.5, 1], storey: 0, elems: { ids: [] } });
const L = layer(), [copy] = buildCopies(viewer, L, [batch()], true);
const lines = copy.userData.lines, keys = copy.userData.keys;
for (let i = 0; i < 6; i++) copy.setColorAt(i, new THREE.Color().setRGB(i / 8, 0, 0));
/** key → its placement's x and z and its color, for all of a copy's lists */
const lists = () => Object.fromEntries(Array.from({ length: 6 }, (_, i) => [keys[i], [copy.instanceMatrix.array[i * 16 + 12], copy.instanceMatrix.array[i * 16 + 14], copy.instanceColor.array[i * 3]]]));
const before = lists();
const ray = (x) => new THREE.Raycaster(new THREE.Vector3(x, 0, 10), new THREE.Vector3(0, 0, -1)).intersectObject(copy, false).map((h) => keys[h.instanceId]);
let undo = thinCopy(copy, camera, 800, { now: 1000 });
ok(copy.count === 4 && lines.count === 4 && undo.left, 'the copy and its edge lines draw four of six', [copy.count, lines.count, undo.left]);
ok(same([...keys].slice(0, 4).sort(), [11, 13, 15, 16]), 'the four drawn are the large ones', [...keys]);
ok(same(lists(), before), 'each element keeps its own placement and color', lists());
ray(50);   // whatever measures the copy during the frame must measure all of it
undo();
ok(copy.count === 6 && lines.count === 6, 'after the frame all six are there again, with their lines', [copy.count, lines.count]);
ok(ray(50).includes(12) && ray(-3000).includes(14), 'and a ray hits them, wherever they lie', [ray(50), ray(-3000)]);
eyeAt(2000);   // from here every one is tiny
undo = thinCopy(copy, camera, 800, { now: 1000 + EVERY_MS - 1 });
ok(copy.count === 4, 'a frame soon after goes by the same judgement', copy.count);
undo();
undo = thinCopy(copy, camera, 800, { now: 1000 + EVERY_MS });
ok(copy.count === 0 && lines.count === 0, 'a later one judges again', [copy.count, lines.count]);
undo();
eyeAt(10);

// see-through copies, and the lists written again (hide, isolate)
viewer.vis = { plain: false, state: (id) => (id === 12 || id === 13 ? GHOST : SOLID) };
refreshCopy(viewer, L, copy);
const ghost = copy.userData.ghost;
undo = thinCopy(copy, camera, 800, { now: 1001 + EVERY_MS });
ok(ghost.count === 1 && copy.count === 3, 'see-through copies are thinned too, and new lists are judged at once', [ghost.count, copy.count]);
undo();
ok(ghost.count === 2 && copy.count === 4, 'and both are whole after the frame', [ghost.count, copy.count]);
viewer.vis = { plain: true, state: () => SOLID };
refreshCopy(viewer, L, copy);

console.log('== the viewer\'s frames');
const stencil = new THREE.InstancedMesh(copy.geometry, new THREE.MeshBasicMaterial(), copy.count);
stencil.instanceMatrix = copy.instanceMatrix;
stencil.userData.copy = copy;
const seen = [];
let painted = 0, repaints = 0;
const fake = { motion: { moving: false, painting: () => { painted++; } }, render: () => { repaints++; }, look: 'shaded', syncShadows() {}, withoutTiny: Viewer3D.prototype.withoutTiny, drawFrame: Viewer3D.prototype.drawFrame, drawScene: Viewer3D.prototype.drawScene, syncAtmosphere() {}, triangles: Viewer3D.prototype.triangles,
  _copies: [copy], _meshes: [], caps: [stencil, new THREE.Mesh()], camera, scene: new THREE.Scene(), canvas: { clientHeight: 800 },
  renderer: { render: () => seen.push([copy.count, lines.count, stencil.count]) } };
const frame = (force) => { seen.length = 0; Viewer3D.prototype.draw.call(fake, force); return seen[0]; };
/** → how often coming to rest would draw the view again after the last frame */
const rested = () => { repaints = 0; Viewer3D.prototype.rested.call(fake); return repaints; };
ok(same(frame(false), [6, 6, 6]) && rested() === 0, 'at rest a frame has them all, and resting draws nothing again', seen);
fake.motion.moving = true;
ok(same(frame(false), [6, 6, 6]) && rested() === 0, 'off until turned on: a moving frame has them all', seen);
setSkipPixels(MIN_PIXELS);
ok(same(frame(false), [4, 4, 4]), 'a moving frame draws the large ones, and the section cap stencils follow', seen);
ok(rested() === 1, 'coming to rest then draws the view again');
ok(copy.count === 6 && lines.count === 6 && stencil.count === 6, 'between frames all are there, for picking or another render of the scene', [copy.count, lines.count, stencil.count]);
ok(Viewer3D.prototype.triangles.call(fake) === 6 * 12, 'and the triangle count is the model\'s', Viewer3D.prototype.triangles.call(fake));
setSkipPixels(0);
ok(same(frame(false), [6, 6, 6]) && rested() === 0, 'with the setting off a moving frame has them all, with nothing to draw again', seen);
setSkipPixels(0.001);
ok(same(frame(false), [6, 6, 6]) && rested() === 0, 'nor is there when nothing is that small', seen);
setSkipPixels(20);
ok(same(frame(false), [2, 2, 2]), 'a new limit counts from the next frame', seen);
setSkipPixels(MIN_PIXELS);
// a lamp's shadow map is kept once drawn, so the frame that draws it has everything
const lamp = { castShadow: true, shadow: { needsUpdate: true } };
fake.lampPool = { points: [lamp], spots: [] };
fake.renderer.shadowMap = { enabled: true };
ok(same(frame(false), [6, 6, 6]), 'a frame that draws a kept lamp shadow has them all', seen);
lamp.shadow.needsUpdate = false;
ok(same(frame(false), [4, 4, 4]), 'the next one is thinned', seen);
delete fake.lampPool;
fake.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
ok(same(frame(false), [6, 6, 6]), 'a parallel view is not judged by the perspective size', seen);
fake.camera = camera;
painted = 0;
ok(same(frame(true), [6, 6, 6]) && painted === 0 && rested() === 0, 'a picture has them all, moving or not, and is not a frame of the view', [seen, painted]);
frame(false);
ok(painted === 1, 'every other frame is told to the watcher', painted);
const lost = fake.renderer.render;
fake.renderer.render = () => { throw new Error('lost'); };
let threw = false;
try { Viewer3D.prototype.draw.call(fake); } catch { threw = true; }
ok(threw && copy.count === 6 && lines.count === 6 && stencil.count === 6, 'a frame that fails still leaves them all', [copy.count, lines.count, stencil.count]);
fake.renderer.render = lost;

console.log('== the setting');
const inc = fs.readFileSync(path.join(APP, 'settings.inc'), 'utf8'), en = JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8'));
const words = [...new Set([...inc.matchAll(/Lang::e\('(set\.skiptiny\.[a-z0-9]+)'\)/g)].map((x) => x[1]))];
ok(words.length === 6 && words.every((k) => en[k] && en['@context'][k]), 'the Settings box has its words in the language file', words);
ok(['0', '4', '8'].every((v) => inc.includes(`name="bcSkipTiny" value="${v}"`)), 'and three choices: off, 4 and 8 pixels');
globalThis.window ||= {};
const { mountSettingsWire } = await imp('settings-wire.js');
const start = (stored) => {
  globalThis.localStorage = { getItem: () => JSON.stringify(stored), setItem() {} };
  const settings = { skipPixels: 0, assistants: {} };
  mountSettingsWire({ okMargin: () => false, okGeoCrs: () => false, readAssist() {}, settings });
  return [settings.skipPixels, skipPixels()];
};
ok(same(start({ skipPixels: 0 }), [0, 0]), 'a stored off is in force from the start');
ok(same(start({ skipPixels: 8 }), [8, 8]), 'and a stored choice');
const main = fs.readFileSync(path.join(APP, 'bimcraft.js'), 'utf8');
ok(atStart === 0 && /const SET_DEFAULTS = \{[^\n]*skipPixels: 0\b/.test(main), 'the setting is off by default', atStart);
ok(main.includes('setSkipPixels(SET_DEFAULTS.skipPixels)') && !/setSkipPixels\(\d/.test(main), 'Reset settings goes back to the default');
ok(same(start({ skipPixels: 5 }), [0, 0]), 'a value that is not a choice is left aside');

console.log('== moving and resting');
let now = 0;
const timers = [], rests = [], frames = [];
const run = (to) => { for (;;) { const due = timers.filter((x) => !x.dead && x.at <= to).sort((a, b) => a.at - b.at)[0]; if (!due) break; due.dead = true; now = due.at; due.f(); } now = to; };
const watch = watchMotion({ rest: () => rests.push(now), now: () => now, frame: (f) => frames.push(f),
  later: (f, ms) => { const x = { f, at: now + ms }; timers.push(x); return x; }, cancel: (x) => { x.dead = true; } });
const show = () => { for (const f of frames.splice(0)) f(); };   // the next animation frame: what was painted is on the screen
const paint = () => { watch.painting(); show(); };               // a quick frame
run(1000); watch.moved(); paint(); run(2000);
ok(!watch.moving && !rests.length, 'one jump of the camera leaves nothing out');
watch.moved(); watch.moved(); paint();
ok(!watch.moving, 'two changes before a frame (a preset and back) are one jump');
run(2016); watch.moved();
ok(watch.moving, 'a move soon after the last one was seen: the view is moving');
paint(); run(2032); watch.moved(); paint(); run(2032 + REST_MS - 1);
ok(watch.moving && !rests.length, 'still moving a moment after the last one', rests);
run(3000);
ok(!watch.moving && same(rests, [2032 + REST_MS]), 'standing still ends it, and says so once', rests);
paint(); watch.moved();   // the frame drawn at rest, then a jump
ok(!watch.moving, 'a jump after resting leaves nothing out either');

// a model whose frames take long
paint(); run(4000); watch.moved(); watch.painting(); now = 4400; watch.moved();
ok(watch.moving, 'a slow frame: the change waiting behind it counts');
show(); watch.painting(); run(5000);
ok(watch.moving && rests.length === 1, 'not at rest before the next frame is on the screen', rests);
show(); run(5000 + REST_MS);
ok(!watch.moving && rests[1] === 5000 + REST_MS, 'standing still counts from the frame, not from the change', rests);
run(6000); watch.moved(); watch.painting(); now = 6400; show(); now = 6500; watch.moved();
ok(watch.moving, 'a change soon after a slow frame appears counts, however long ago the one before it');
run(7000);
ok(watch.moving && rests.length === 2, 'nor is it at rest while that change waits to be painted', rests);
paint(); run(7000 + REST_MS);
ok(!watch.moving && rests.length === 3, 'it rests once that frame has stood', rests);
run(9000); watch.painting(); show(); watch.moved();   // a highlight repaints, then the camera jumps
ok(!watch.moving, 'a repaint for something else does not make the next jump a move');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
