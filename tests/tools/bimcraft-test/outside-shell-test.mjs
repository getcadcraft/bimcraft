/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outside-shell-test.mjs — Design checks, Outside the shell (0.16 MW.1586): node tools/bimcraft-test/outside-shell-test.mjs
 * Real models made by the app's own operations. A 10 by 8 m storey of 200 mm walls, centre lines on [0, 10000] x [0, 8000], so the
 * outside face is at x = 10100. Every expected number is worked out beside it.
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const mod = (f) => import(pathToFileURL(path.join(APP, f)).href);
let bad = 0, good = 0;
const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + JSON.stringify(detail).slice(0, 900) + ')' : '')); };
const near = (a, b, e = 2) => Math.abs(a - b) <= e;

const S = await mod('outside-shell.js');

console.log('== geometry');
const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const region = (loops, holes = []) => ({ inside: (p) => loops.some((r) => S.inRing(p, r)) && !holes.some((h) => S.inRing(p, h)), rings: [...loops, ...holes], list: [{ loops, holes }] });
const box = region([sq(0, 0, 10000, 8000)]);
let o = S.outsidePart([{ outer: sq(9000, 3000, 10400, 3200) }], box);
ok(near(o.reach, 400) && near(o.area, 400 * 200, 100), 'a 200 wide strip 400 past the outline: reach 400, area 0.08 m2', o);
o = S.outsidePart([{ outer: sq(-1000, -1000, 11000, 9000) }], box);
ok(near(o.area, 120e6 - 80e6, 1000) && near(o.reach, Math.hypot(1000, 1000)), 'a sheet over the whole storey and 1000 past: 40 m2 outside, reach the corner diagonal', o);
const ell = region([[[0, 0], [10000, 0], [10000, 4000], [5000, 4000], [5000, 8000], [0, 8000]]]);
o = S.outsidePart([{ outer: sq(7000, 5000, 9000, 5200) }], ell);
ok(near(o.total - o.area, 0, 1) && near(o.reach, 1200), 'in the notch of an L: wholly outside, 1200 from the outline', o);
const yard = region([sq(0, 0, 10000, 8000)], [sq(3000, 3000, 7000, 5000)]);
o = S.outsidePart([{ outer: sq(2000, 3900, 8000, 4100) }], yard);
ok(near(o.area, 4000 * 200, 100) && near(o.reach, 1000, 20), 'a beam across a 4 x 2 m courtyard: 4 m of it outside, 1000 from any face', o);
ok(near(S.outsideLength([[2000, 4000], [8000, 4000]], yard), 4000), 'and its length outside is 4000');
const roof = [[0, 0, 3000, 4000, 0, 5000, 0, 8000, 3000], [4000, 0, 5000, 4000, 8000, 5000, 0, 8000, 3000]];
ok(near(S.roofZ(roof, [2000, 4000]), 4000) && S.roofZ(roof, [9000, 1000]) === null, 'the roof surface at a point; none where no roof covers it');
ok(S.meantByName('Roof EAVE beam') && S.meantByName('', 'Cantilever 2') && !S.meantByName('Beam (Level 1)'), 'names that mean it, without case');

// ---------------------------------------------------------------------------------------------- real models
const require = createRequire(path.join(ROOT, 'package.json'));
const WebIFC = await mod('ifc/api.js');
const { IfcModel } = await mod('ifc-model.js');
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
const { IfcEditor } = await mod('ifc-edit.js'), N = await mod('new-model.js');
const { ModelWriter } = await mod('model-write.js');
const DC = await mod('design-checks.js'), DR = await mod('design-read.js'), OPS = await mod('model-ops.js'), MW = await mod('model-walls.js'), MF = await mod('model-floors.js'), MS = await mod('model-slabs.js'), MB = await mod('model-beams.js'), OR = await mod('outside-shell-read.js');
const I18 = await mod('i18n.js');
I18.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const boot = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };
const fresh = (n) => boot(new TextEncoder().encode(N.newBuilding({ name: 'Shell', levels: N.stackLevels(n, 3000, (i) => 'Level ' + (i + 1)), fileName: 'a.ifc', now: new Date('2026-12-24T12:00:00Z') })));
const edit = (ed, fn) => { let v; ed.modelChange((e) => new ModelWriter(e.W, e.api, e.mid).run((w) => { v = fn(w); return { ids: [] }; }), { label: 'x', verb: '' }); return v; };
const doOp = (ed, o2) => ed.modelChange(o2, { label: 'x', verb: '' });
const lv = (ed, i = 0) => OPS.snapshotModel(ed).levels[i];
const walls = (ed, pts, extra = {}) => pts.map((a, i) => edit(ed, (w) => MW.addWall(w, { storey: lv(ed).id, a, b: pts[(i + 1) % pts.length], typeKey: 'ext-2x6', height: 2700, ...extra }).guid));
const beam = (ed, a, b, extra = {}) => { const before = new Set(MB.readBeams(new ModelWriter(WebIFC, ed.api, ed.mid)).map((x) => x.guid)); doOp(ed, MB.placeBeams({ storey: lv(ed).guid, segs: [{ a, b }], width: 100, depth: 200, height: 2700, ...extra })); return MB.readBeams(new ModelWriter(WebIFC, ed.api, ed.mid)).find((x) => !before.has(x.guid)).guid; };
const run = (ed, limits) => DC.runDesignChecks(DR.readDesignInput(ed, { t: I18.t }), limits).findings.filter((f) => f.group === 'outsideshell');
const fig = (f, id) => f?.figures.find((x) => x.id === id)?.value;
const of = (list, guid, kind) => list.find((f) => f.guids.includes(guid) && (!kind || f.kind === kind));
const T = DC.DESIGN_START.shellTol;

console.log('== a 10 x 8 m storey');
let ed = await fresh(1);
walls(ed, sq(0, 0, 10000, 8000));
const face = (() => { const w = new ModelWriter(WebIFC, ed.api, ed.mid); const all = MW.readWalls(w); return Math.max(...MW.buildingOutlines(all).flatMap((l) => l.poly.map((p) => p[0]))); })();
ok(T === 20 && face > 10000 && face < 10200, 'tolerance 20; the outside face is half a wall past 10000', face);
const b300 = beam(ed, [8000, 2000], [face + 300, 2000]);
const b10 = beam(ed, [8000, 3000], [face + 10, 3000]);
const bin = beam(ed, [2000, 4000], [6000, 4000]);
let r = run(ed);
let f = of(r, b300);
ok(f && f.kind === 'shellpast' && f.level === 'act' && near(fig(f, 'past'), 300, 6) && near(fig(f, 'outlen'), 300, 3) && /wall/.test(f.vars.wall), 'a beam 300 past the wall: found with 300, its length outside and the wall', r);
ok(!of(r, b10) && !of(r, bin), 'one 10 past is not (tolerance); one inside is not');
ok(of(run(ed, { shellTol: 5 }), b10), 'with 5 mm typed it is');
doOp(ed, OR.setMeant([b300], true));
ok(!of(run(ed), b300), 'marked Meant to stick out: not found');
ed.undo();
ok(of(run(ed), b300), 'undo brings it back');
doOp(ed, OR.setMeant([b300], true)); doOp(ed, OR.setMeant([b300], false));
ok(of(run(ed), b300), 'and so does clearing the mark');
doOp(ed, MB.changeBeam(b300, { b: [face - 200, 2000] }));
ok(!of(run(ed), b300), 'shortened: the finding goes');
// the mark is in the file and survives the beam being made again
doOp(ed, OR.setMeant([b10], true)); doOp(ed, MB.changeBeam(b10, { b: [face + 500, 3000] }));
ok(!of(run(ed), b10), 'a marked beam stays marked after it is changed');
const again = await boot(new Uint8Array(ed.save()));
ok(!of(run(again), b10) && OR.isMeant(new ModelWriter(WebIFC, again.api, again.mid), new ModelWriter(WebIFC, again.api, again.mid).productByGuid(b10)), 'saved and opened again: still marked');

console.log('== floors and ceilings');
ed = await fresh(1);
walls(ed, sq(0, 0, 10000, 8000));
const floor = (use, pts) => { doOp(ed, MF.placeDrawnFloor({ storey: lv(ed).guid, points: pts, kind: 'concrete', use, thickness: 150, offset: 0 })); return MF.readDrawnFloors(new ModelWriter(WebIFC, ed.api, ed.mid)).at(-1).guid; };
const bal = floor('balcony', sq(face, 1000, face + 1500, 3000));
const porch = floor('floor', sq(face, 5000, face + 1500, 7000));
const ceil = edit(ed, (w) => { const res = MS.addCeiling(w, { storey: lv(ed).id, mode: 'outline', points: sq(7000, 2000, face + 100, 6000), height: 2500, thickness: 13 }); return res.guid; });
r = run(ed);
ok(!of(r, bal), 'a floor with the use Balcony outside the wall is not reported', r);
f = of(r, porch);
ok(f && f.kind === 'shellout' && f.level === 'look' && near(fig(f, 'outarea'), 3, 0.05), 'a floor wholly outside is "outside the building", look at, 3 m2', r);
f = of(r, ceil);
ok(f && f.kind === 'shellpast' && near(fig(f, 'past'), 100, 3) && near(fig(f, 'outarea'), 0.4, 0.01), 'a ceiling 100 through the wall is found with its area (0.4 m2)', r);
doOp(ed, OR.setMeant([ceil], true));
ok(!of(run(ed), ceil), 'the ceiling marked: gone');

console.log('== an imported beam (no property set of ours), a courtyard');
const imp = edit(ed, (w) => {
  const st = w.api.GetLine(w.mid, lv(ed).id, false), g = w.gid();
  const id = w.make('IFCBEAM', g, w.ownerHistory(), w.L('Imported'), null, null, w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, 'BEAM');
  w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(w.profile(sq(9000, 7000, face + 250, 7100)), 2300, 200)])]);
  w.contain(id, lv(ed).id);
  return g;
});
r = run(ed);
f = of(r, imp);
ok(f && f.kind === 'shellpast' && near(fig(f, 'past'), 250, 3), 'an imported IfcBeam without our set is found, 250', r);

console.log('== an L-shaped storey');
ed = await fresh(1);
walls(ed, [[0, 0], [10000, 0], [10000, 4000], [5000, 4000], [5000, 8000], [0, 8000]]);
const notch = beam(ed, [6500, 6000], [8500, 6000]);
r = run(ed);
ok(of(r, notch)?.kind === 'shellout', 'a beam inside the notch of the L is outside the building', r);

console.log('== a gable roof');
ed = await fresh(2);
walls(ed, sq(0, 0, 10000, 8000));
edit(ed, (w) => MS.addRoof(w, { storey: lv(ed).id, seed: [5000, 4000], pitch: 30, gables: [1, 3] }));
const inpt = DR.readDesignInput(ed, { t: I18.t });
ok(inpt.shell.roof.length >= 4, 'the roof faces are read', inpt.shell.roof.length);
// near the south eave the outer surface at y = 300, over the walls' top (2700)
const zEave = S.roofZ(inpt.shell.roof, [5000, 300]) - 2700, zMid = S.roofZ(inpt.shell.roof, [5000, 4000]) - 2700;
ok(zEave > 100 && zMid > zEave + 1500, 'outer surface: low by the eave, high at the ridge', [zEave, zMid]);
// a joist on the wall top whose top is 300 over the roof by the eave, and one below it
const jUp = beam(ed, [5000, 300], [5000, 2000], { height: 2700 + Math.round(zEave) + 300, depth: 200 });
const jLow = beam(ed, [6000, 300], [6000, 2000], { height: 2700 + Math.round(zEave) - 50, depth: 100 });
r = run(ed);
f = of(r, jUp, 'shellroof');
ok(f && near(fig(f, 'above'), 300, 3) && !of(r, jLow), 'a joist through the roof near the eave: its height above; one below is not', r);
ok(!r.some((x) => x.kind !== 'shellroof'), 'the roof and its overhang, gable walls, fascia and soffit are left alone', r.map((x) => [x.kind, x.vars.name]));

console.log('== a storey with no outside walls');
ed = await fresh(1);
const lone = beam(ed, [0, 0], [3000, 0]);
r = run(ed);
ok(r.length === 1 && r[0].kind === 'shellnone' && r[0].guids.includes(lone) && r[0].vars.level === 'Level 1', 'one note: not checked on this level', r);

console.log(`\noutside the shell: ${good} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
