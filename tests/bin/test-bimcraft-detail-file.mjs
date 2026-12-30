#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-detail-file.mjs — a callout's elements written to their own IFC file (FX.854, detail-file.js), on a real model: a
 * room of two levels with a floor, a roof, a door and a window, cut down to one of its corners.
 *
 *   node bin/test-bimcraft-detail-file.mjs [--verbose]     (npm test; or node tests/bin/test-bimcraft-detail-file.mjs from the clone)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');   // in .cc-test (npm test), or straight from the clone (tests/bin)
const VERBOSE = process.argv.includes('--verbose');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });

let pass = 0, fail = 0;
const ok = (c, m, detail = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (detail ? ' (' + detail + ')' : '')); } };

const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const { IfcFile } = await imp('ifc/model.js');
const OPS = await imp('model-ops.js');
const N = await imp('new-model.js');
const D = await imp('detail-file.js');
const U = await imp('detail-file-ui.js');
const { storedCrop, viewCrop } = await imp('plan-turn.js');
// the callout keeps its rectangle in plan axes (centre and size as seen on the turned page)
const viewRect = (planRect, turn) => storedCrop(viewCrop(planRect, turn), turn);
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
const open = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };

/* ---- the whole building ---- */
const ed = await open(new TextEncoder().encode(N.newBuilding({ name: 'P', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'p.ifc', now: new Date('2026-12-26T12:00:00Z') })));
const [L1, L2] = OPS.snapshotModel(ed).levels.map((l) => l.guid);
const draw = (op) => ed.modelChange(op, { label: 'x' });
const corners = [[0, 0], [6000, 0], [6000, 5000], [0, 5000]];
const walls = corners.map((a, i) => draw(OPS.drawWalls({ storey: L1, segs: [{ a, b: corners[(i + 1) % 4] }], typeKey: 'ext-2x6', height: 3000 })).id);
const snap = OPS.snapshotModel(ed);
const wallGuid = (id) => String(ed.api.GetLine(ed.mid, id, false).GlobalId.value);
const door = draw(OPS.placeOpening({ wall: wallGuid(walls[0]), typeKey: 'door-single', offset: 1000 })).id;   // the wall from the corner at (0, 0)
const farWindow = draw(OPS.placeOpening({ wall: wallGuid(walls[1]), typeKey: 'win-single-hung', offset: 2000 })).id;
const floor = draw(OPS.placeFloor({ storey: L1, seed: [3000, 2500], typeKey: 'floor-concrete-screed' })).id;
const roof = draw(OPS.placeRoof({ storey: L1, seed: [3000, 2500], pitch: 2, overhang: 0, typeKey: 'roof-concrete-flat' })).id;
const whole = ed.save();
ok(snap.walls.length === 4, 'four walls drawn');

console.log('== the elements in a rectangle');
{
  const tri = (key, cls, x, y, z) => ({ key, cls, tris: Float64Array.from([x, y, z, x + 100, y, z, x, y + 100, z + 100]) });
  const list = [tri(1, 'IFCWALL', 0, 0, 0), tri(2, 'IFCWALL', 5000, 0, 0), tri(3, 'IFCSLAB', 0, 0, 9000), tri(4, 'IFCSPACE', 0, 0, 0), tri(5, 'IFCWALL', 1000, 0, 0), tri(6, 'IFCSITE', 0, 0, 0)];
  ok(D.elementsInBox(list, { crop: [-50, -50, 1000, 1000], z0: -500, z1: 3500 }).join() === '1', 'inside the rectangle and the heights; not far off, not above, not a room or the site, not what only touches the edge');
}

console.log('== one corner written to its own file');
{
  const out = D.extractDetail(whole, [walls[0], walls[3], floor, roof]);
  const f = IfcFile.open(out.bytes), names = (t) => f.ofType(t, true);
  const has = (id) => f.has(id);
  ok([walls[0], walls[3], floor, roof].every(has), 'the two walls, the floor and the roof are in it');
  ok(!has(walls[1]) && !has(walls[2]) && !has(farWindow), 'the other walls and their window are not');
  ok(has(door) && out.ids.includes(door), 'the door of a kept wall comes along');
  ok(out.count === out.ids.length && out.ids.includes(walls[0]) && !out.ids.includes(walls[1]), 'the count is of the elements written', out.count + ': ' + out.ids.map((i) => f.type(i)).join());
  let dangling = 0;
  const walk = (v) => { if (!v || typeof v !== 'object') return; if (Array.isArray(v)) return v.forEach(walk); if (v.ref !== undefined) { if (!f.has(v.ref)) dangling++; } else if (v.typed !== undefined) walk(v.value); };
  for (const id of f.ids()) walk(f.params(id) || (f.complex(id) || []).map((q) => q.params));
  ok(dangling === 0, 'no line names a line that is gone', String(dangling));
  ok(names('IFCPROJECT').length === 1 && names('IFCBUILDING').length === 1 && names('IFCBUILDINGSTOREY').length >= 1, 'the project, building and level are there');
  ok(out.bytes.length < whole.length, 'it is smaller than the whole model', out.bytes.length + ' of ' + whole.length);

  const d = await open(out.bytes), back = OPS.snapshotModel(d);
  ok(back.walls.length === 2 && back.walls.map((w) => w.id ?? w.expressId).length === 2, 'BimCraft opens it and finds two walls', back.walls.length);
  ok(back.openings.length === 1, 'and the one door', back.openings.length);
  const guidOf = (e, id) => String(e.api.GetLine(e.mid, id, false).GlobalId.value);
  ok([walls[0], walls[3], floor, roof].every((id) => guidOf(d, id) === guidOf(ed, id)), 'elements keep their GlobalIds');
  const matsOf = (x) => x.ofType('IFCMATERIALLAYERSET').map((id) => x.attr(id, 'MaterialLayers').length).sort().join();
  ok(f.ofType('IFCMATERIALLAYERSET').length >= 3 && matsOf(f) !== '', 'the layer sets of the wall, floor and roof types are in it', matsOf(f));
  ok(guidOf(ed, walls[1]) !== undefined && ed.api.GetLine(ed.mid, walls[1], false) !== null, 'the model itself is unchanged');
}

console.log('== lines that describe other lines');
{
  const w = IfcFile.open(whole);
  const itemOf = (id) => w.attr(w.attr(w.attr(id, 'Representation').ref, 'Representations')[0].ref, 'Items')[0].ref;
  const mine = itemOf(walls[0]), other = itemOf(walls[2]);
  const extra = [
    "#900001=IFCCOLOURRGB($,1.,0.,0.);", "#900002=IFCSURFACESTYLESHADING(#900001,0.);", "#900003=IFCSURFACESTYLE($,.BOTH.,(#900002));",
    "#900004=IFCSTYLEDITEM(#" + mine + ",(#900003),$);", "#900005=IFCSTYLEDITEM(#" + other + ",(#900003),$);",
    "#900006=IFCPRESENTATIONLAYERASSIGNMENT('L',$,(#" + mine + ",#" + other + "),$);",
  ].join('\n');
  const text = new TextDecoder('latin1').decode(whole), at = text.lastIndexOf('ENDSEC;');
  const styled = Uint8Array.from(Buffer.from(text.slice(0, at) + extra + '\n' + text.slice(at), 'latin1'));
  const f = IfcFile.open(D.extractDetail(styled, [walls[0]]).bytes);
  ok([900001, 900002, 900003, 900004].every((id) => f.has(id)), 'the colour of a kept wall comes along');
  ok(!f.has(900005) && !f.has(other), 'the colour of a wall left out does not bring its shape back');
  ok(f.has(900006) && f.attr(900006, 'AssignedItems').map((x) => x.ref).join() === String(mine), 'a layer keeps only the shapes that are in the detail');
}

console.log('== the button: a callout on a level');
{
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  const model = await quiet((b) => eng.load(b, () => {}, { worker: false }))(whole);   // what the viewer holds: batches, classOf, modelID
  const e = new IfcEditor(WebIFC, eng);
  const levels = OPS.snapshotModel(e).levels;
  const world = (id) => { const w = e.placer(), st = w.api.GetLine(w.mid, id, false), M = [...w.api.GetWorldTransformMatrix(w.mid, st.ObjectPlacement.value)]; for (const i of [12, 13, 14]) M[i] *= w.unitMm; return M; };
  const A = { ed: () => e, host: { model: () => model, ifc: () => eng, fileName: () => 'House.ifc' }, storeyMatrix: world, S: { data: { levels } } };
  const corner = { name: 'Corner: south/west', crop: [-500, -500, 800, 800] };
  const d = U.calloutDetail(A, corner, levels[0]), f = IfcFile.open(d.bytes);
  ok([walls[0], walls[3], floor, roof].every((id) => f.has(id)) && !f.has(walls[1]) && !f.has(walls[2]), 'the two walls that reach into the corner, the floor and the roof; not the other two', d.count);
  ok(d.name === 'House - Corner  south west detail.ifc', 'the file is named after the model and the callout, without characters a file name cannot have', d.name);
  const T = U.calloutDetail(A, { name: 'Turned', crop: viewRect([-500, -500, 800, 800], 90) }, levels[0], 90), g = IfcFile.open(T.bytes);
  ok([walls[0], walls[3]].every((id) => g.has(id)) && !g.has(walls[1]) && !g.has(walls[2]), 'a view turned on the page takes the same corner');
  let key = '';
  try { U.calloutDetail(A, { name: 'Empty', crop: [20000, 20000, 21000, 21000] }, levels[0]); } catch (x) { key = x.key; }
  ok(key === 'detailfile.err.none', 'a callout with nothing in it says so', key);
}

console.log('== nothing to write');
{
  let key = '';
  try { D.extractDetail(whole, []); } catch (e) { key = e.key; }
  ok(key === 'detailfile.err.none', 'no elements: it says so', key);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
