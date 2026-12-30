#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. */
/** beam-system-test.mjs: beam systems (MW.1794, beam-system-layout.js + beam-system.js): both layout modes, clipping with a hole, kept ids, the IFC round trip.   node tools/bimcraft-test/beam-system-test.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire, register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
(await import(pathToFileURL(path.join(APP, 'i18n.js')).href)).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
register('data:text/javascript,' + encodeURIComponent(`import { pathToFileURL } from 'node:url';
export async function resolve(spec, ctx, next) {
  if (/^[A-Za-z]:/.test(spec)) return { url: pathToFileURL(spec).href, shortCircuit: true };
  if (spec === 'manifold-3d') return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)}, shortCircuit: true };
  if (spec === 'three') return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/three/current/three.module.js')).href)}, shortCircuit: true };
  if (spec === 'proj4') return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/proj4/current/proj4.esm.min.js')).href)}, shortCircuit: true };
  if (spec === 'delaunator') return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/delaunator/current/index.js')).href)}, shortCircuit: true };
  if (spec === 'robust-predicates') return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/robust-predicates/current/index.js')).href)}, shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
const own = path.join(APP, 'ifc/api.js');
const WebIFC = await import(fs.existsSync(own) ? own : path.join(ROOT, 'lib/ifc/api.js'));
const { IfcModel } = await import(path.join(APP, 'ifc-model.js'));
const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
const OPS = await import(path.join(APP, 'model-ops.js'));
const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
const N = await import(path.join(APP, 'new-model.js'));
const LV = await import(path.join(APP, "model-levels.js"));
const quiet = (fn) => async (...a) => { const log = console.log, warn = console.warn, err = console.error; console.log = console.warn = console.error = () => {}; try { return await fn(...a); } finally { console.log = log; console.warn = warn; console.error = err; } };

const BS = await import(path.join(APP, 'beam-system.js'));
const BL = await import(path.join(APP, 'beam-system-layout.js'));
const BM = await import(path.join(APP, 'model-beams.js'));
const FL = await import(path.join(APP, 'model-floors.js'));

let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra ? ' (' + extra + ')' : '')); } };
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
const dangling = (txt) => {
  const have = new Set(), bad = [];
  for (const m of txt.matchAll(/^#(\d+)\s*=/gm)) have.add(m[1]);
  for (const line of txt.split('\n')) { if (!/^#\d+\s*=/.test(line)) continue; for (const m of line.replace(/'(?:[^']|'')*'/g, "''").matchAll(/#(\d+)/g)) if (!have.has(m[1])) bad.push(m[1]); }
  return bad;
};

console.log('== layout');
// an L: 6000 x 6000 with the upper right 3000 x 3000 cut away; a hole 1000 x 1000
const ell = [[0, 0], [6000, 0], [6000, 3000], [3000, 3000], [3000, 6000], [0, 6000]];
const hole = [[1000, 1000], [2000, 1000], [2000, 2000], [1000, 2000]];
const d = BS.cleanRecord({});
const L = BL.systemLayout(ell, [hole], d);
ok(L.angle === 0 && L.lines === 10, 'longest edge gives 0 degrees; lines at 300, 900 … 5700', L.angle + ' ' + L.lines);
ok(L.beams.length === 11 && !L.beams.some((b) => b.a[1] > 1000 && b.a[1] < 2000 && b.a[0] < 1999 && b.b[0] > 1001), 'clipped round the hole: two pieces on the line through it', String(L.beams.length));
ok(L.beams.filter((b) => b.a[1] > 3000).every((b) => near(b.b[0], 3000)), 'the upper arm ends at the inner corner');
const c7 = BL.systemLayout(ell, [], { ...d, mode: 'count', count: 7 });
ok(c7.lines === 7 && near(c7.beams[0].a[1], 750) && near(c7.beams[6].a[1], 5250), 'count 7: evenly between the edges, none on an edge', String(c7.lines));
const e50 = BL.systemLayout(ell, [hole], { ...d, endOffset: 50 });
ok(e50.beams.length === L.beams.length && e50.beams.every((b, i) => near(b.b[0] - b.a[0], L.beams[i].b[0] - L.beams[i].a[0] - 100)), 'end offset 50 shortens every beam at both ends');
const sh = BL.systemLayout(ell, [hole], { ...d, minLen: 1500 });
ok(sh.dropped === 1 && sh.beams.length === 10, 'a piece under the minimum is dropped and counted (the 1000 mm one)', sh.dropped + ' ' + sh.beams.length);
const t30 = BL.systemLayout(ell, [], { ...d, direction: 'angle', angle: 30 });
ok(t30.beams.length > 5 && t30.beams.every((b) => near(Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]) * 180 / Math.PI, 30, 1e-6)), 'at 30 degrees');
ok(BL.systemLayout(ell, [], { ...d, start: 0 }).beams.length === 11, 'start 0 and the far edge itself: lines 0 … 6000 are cut like the others');

console.log('== in the file');
const text = N.newBuilding({ name: 'Sys', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'sys.ifc', now: new Date('2026-12-26T12:00:00Z') });
const open = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };
const ed = await open(new TextEncoder().encode(text));
const level = OPS.snapshotModel(ed).levels[0];
const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const sys = () => BS.readBeamSystems(W());
const beams = () => BM.readBeams(W());
const t0 = Date.now();
ed.modelChange(FL.placeDrawnFloor({ storey: level.guid, points: ell, thickness: 250, offset: 0, kind: 'concrete' }));
const floor = FL.readDrawnFloors(W())[0];
ed.modelChange(FL.addFloorOpening(floor.guid, hole));
ed.modelChange(BS.placeBeamSystem({ storey: level.guid, rec: { host: floor.guid, top: 'floor' } }));
let s = sys();
ok(s.length === 1 && s[0].parts.length === 11 && beams().length === 11, 'one assembly, 11 beams, none in the hole', s[0]?.parts.length + ' ' + beams().length);
ok(beams().every((b) => b.storey === s[0].storey && near(b.top, -250)), 'the parts read on the system\'s level, tops under the floor');
const contained = W().storeyOf();
ok(s[0].parts.every((p) => !contained.has(p.id)) && contained.has(s[0].id), 'the beams are parts of the assembly, not contained in the level as well');
const ids0 = new Map(s[0].parts.map((p) => [p.key, p.guid]));
ed.modelChange(BS.changeBeamSystem(s[0].guid, { mode: 'count', count: 7 }));
ok(sys()[0].parts.length === beams().length && sys()[0].parts.some((p) => ids0.get(p.key) === p.guid), 'count 7: laid again, beams on a line that is still there keep their GlobalId', String(beams().length));
const n7 = beams().length;
ed.undo();
ok(sys()[0].parts.length === 11 && beams().length === 11, 'one undo: back to the spacing layout');
ed.redo();
ok(beams().length === n7, 'redo');
ed.modelChange(BS.changeBeamSystem(s[0].guid, { direction: 'angle', angle: 30 }));
ok(beams().every((b) => near(Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]) * 180 / Math.PI, 30, 0.01)), 'turned to 30 degrees', String(beams().length));
ed.modelChange(BS.changeBeamSystem(s[0].guid, { direction: 'edge', mode: 'spacing' }));
const before = beams().length;
const FE = await import(path.join(APP, 'model-floor-edit.js'));
ed.modelChange(FL.changeDrawnFloor(floor.guid, { points: [[0, 0], [9000, 0], [9000, 3000], [3000, 3000], [3000, 9000], [0, 9000]] }));
ok(beams().length > before && beams().some((b) => near(b.b[0], 9000)), 'widening the floor lays the beams again', before + ' → ' + beams().length);
void FE;
ed.modelChange(BS.changeBeamSystem(s[0].guid, { shape: 'steel', section: 'IPE240', material: 'steel' }));
ok(beams().every((b) => b.shape === 'steel' && b.section === 'IPE240'), 'a steel section');
let refused = null;
try { ed.modelChange(BM.changeBeam(beams()[0].guid, { width: 100 })); } catch (e) { refused = e.key; }
ok(refused === 'struct.err.beamsystem.member', 'a beam of a system is not changed by itself', String(refused));
refused = null;
try { ed.modelChange(BM.removeBeams([beams()[0].guid])); } catch (e) { refused = e.key; }
ok(refused === 'struct.err.beamsystem.member', 'nor deleted by itself', String(refused));
const out = ed.save(), txt = new TextDecoder().decode(out);
ok(dangling(txt).length === 0, 'no dangling reference', dangling(txt).slice(0, 5).join());
const ed2 = await open(out);
const W2 = () => new ModelWriter(WebIFC, ed2.api, ed2.mid);
const s2 = BS.readBeamSystems(W2());
ok(s2.length === 1 && s2[0].parts.length === BM.readBeams(W2()).length && (txt.match(/=\s*IFCBEAM\(/g) || []).length === s2[0].parts.length, 'export and read back: one assembly, each beam once', s2[0]?.parts.length + ' ' + (txt.match(/=\s*IFCBEAM\(/g) || []).length);
const n2 = BM.readBeams(W2()).length;
ed2.modelChange(BS.changeBeamSystem(s2[0].guid, { spacing: 1200 }));
ok(BM.readBeams(W2()).length < n2, 'after reopening the spacing still changes', n2 + ' → ' + BM.readBeams(W2()).length);
// the floor goes: the beams stay
ed2.modelChange(FL.removeDrawnFloors([floor.guid]));
const s3 = BS.readBeamSystems(W2());
ok(s3[0].rec.host === '' && s3[0].rec.top === 'fixed' && BM.readBeams(W2()).length === s3[0].parts.length && s3[0].parts.length > 0, 'the floor deleted: the system keeps its outline and height');
ed2.modelChange(BS.removeBeamSystems([s3[0].guid]));
ok(BS.readBeamSystems(W2()).length === 0 && BM.readBeams(W2()).length === 0, 'the system deleted: assembly and beams go');
ok(dangling(new TextDecoder().decode(ed2.save())).length === 0, 'no dangling reference after delete');
// a drawn outline, no floor
ed2.modelChange(BS.placeBeamSystem({ storey: level.guid, rec: { poly: [[0, 0], [4000, 0], [4000, 3000], [0, 3000]] } }));
ok(BM.readBeams(W2()).length === 5 && BM.readBeams(W2()).every((b) => near(b.top, 3000)), 'a drawn outline: tops at the level above', String(BM.readBeams(W2()).length));
console.log('== a floor made from walls, and the assistant tool with only its id');
{
  const e3 = await open(new TextEncoder().encode(text)), W3 = () => new ModelWriter(WebIFC, e3.api, e3.mid);
  const lv = OPS.snapshotModel(e3).levels;
  const P = [[0, 0], [8000, 0], [8000, 5000], [0, 5000]];
  e3.modelChange(OPS.drawWalls({ storey: lv[0].guid, segs: P.map((p, i) => ({ a: p, b: P[(i + 1) % 4] })), typeKey: 'ext-2x6', topLevel: lv[1].guid }));
  const R = await import(path.join(APP, 'model-rooms.js')), SL = await import(path.join(APP, 'model-slabs.js'));
  const seed = R.labelPoint(OPS.loopsOf(e3, lv[0].id).outlines[0].poly);
  e3.modelChange(OPS.placeFloor({ storey: lv[0].guid, seed, mode: 'building', kind: 'wood', thickness: 300 }));
  const fl = SL.readDerived(W3()).floors[0];
  const AG = await import(path.join(APP, 'agents.js'));
  const tool = AG.modelTools({ ed: () => e3, apply: async (label, op) => e3.modelChange(op, { label }) }).find((t) => t.name === 'beam_system_add');
  const out = await tool.run({ floor: fl.guid });
  const s0 = BS.readBeamSystems(W3())[0], n0 = BM.readBeams(W3()).length;
  ok(n0 > 0 && s0?.rec.host === fl.guid && out.beams === n0, 'beam_system_add with only a floor id (a floor from walls)', JSON.stringify(out) + ' ' + n0);
  const walls = (await import(path.join(APP, 'model-walls.js'))).readWalls(W3());
  const right = walls.find((x) => Math.abs(x.a[0] - 8000) < 1 && Math.abs(x.b[0] - 8000) < 1);
  const wide = Math.max(...BM.readBeams(W3()).map((b) => Math.max(b.a[0], b.b[0])));
  e3.modelChange(OPS.changeWall(right.guid, { a: [10000, right.a[1]], b: [10000, right.b[1]] }));
  const wide2 = Math.max(...BM.readBeams(W3()).map((b) => Math.max(b.a[0], b.b[0])));
  ok(wide2 > wide + 1500, 'a wall moved: the floor grows and the beams are laid again', wide + ' → ' + wide2);
}
console.log(`beam-system-test: ${pass} passed, ${fail} failed, ${Date.now() - t0} ms`);
process.exit(fail ? 1 : 0);
