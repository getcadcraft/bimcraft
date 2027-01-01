#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-paste-redo.mjs — Redo of an element paste makes the copies with the same GlobalIds. The building tools name
 * elements by GlobalId, so with new ones a change of a copy, undone together with its paste, could not be redone: Redo stopped
 * ("no wall") at that step and nothing after it came back.
 *   node bin/test-bimcraft-paste-redo.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const VENDOR = path.join(ROOT, 'public_html/assets/vendor');
const VERBOSE = process.argv.includes('--verbose');
const MAP = {
  'manifold-3d': 'manifold-3d/current/manifold.js', proj4: 'proj4/current/proj4.esm.min.js', three: 'three/current/three.module.js',
  delaunator: 'delaunator/current/index.js', 'robust-predicates': 'robust-predicates/current/index.js',
};
const urls = Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, pathToFileURL(path.join(VENDOR, v)).href]));
register('data:text/javascript,' + encodeURIComponent(`const map = ${JSON.stringify(urls)};
export async function resolve(spec, ctx, next) { return Object.hasOwn(map, spec) ? { url: map[spec], shortCircuit: true } : next(spec, ctx); }`), import.meta.url);

const app = (f) => import(pathToFileURL(path.join(APP, f)).href);
const EN = JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8'));
(await app('i18n.js')).init({ strings: EN });
const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js');
const { IfcEditor } = await app('ifc-edit.js');
const { ModelWriter } = await app('model-write.js');
const N = await app('new-model.js'), OPS = await app('model-ops.js');
const { setPinned } = await app('pin.js'), { isPinned } = await app('pin-core.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** The references of the saved file to lines it does not have. */
function missingRefs(ed) {
  const lines = [...new TextDecoder().decode(ed.save()).matchAll(/^#(\d+)\s*=(.*);\s*$/gm)];
  const have = new Set(lines.map((m) => m[1]));
  return lines.flatMap((m) => [...m[2].replace(/'(?:[^']|'')*'/g, "''").matchAll(/#(\d+)/g)].filter((r) => !have.has(r[1])).map((r) => '#' + m[1] + ' → #' + r[1]));
}

/** A new building with one drawn wall on its one level. */
async function drawn() {
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(new TextEncoder().encode(N.newBuilding({ name: 'N', levels: N.stackLevels(1, 3000, () => 'L1'), fileName: 'n.ifc', now: new Date('2026-12-09T12:00:00Z') })));
  const ed = new IfcEditor(WebIFC, engine);
  const storey = OPS.snapshotModel(ed).levels[0].guid;
  ed.modelChange(OPS.drawWalls({ storey, segs: [{ a: [0, 0], b: [6000, 0] }], typeKey: 'int-2x4', height: 2700 }));
  return { ed, wall: walls(ed)[0] };
}
const snap = (ed) => OPS.snapshotModel(ed);
const walls = (ed) => snap(ed).walls;
const wallBy = (ed, guid) => walls(ed).find((x) => x.guid === guid);
const writer = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);
const guidsOf = (ed, list) => { const w = writer(ed); return list.map((id) => w.guidOf(id)); };
/** The element paste → the GlobalIds of everything it pasted, openings included. */
const paste = (ed, snapshot, opts = { dy: 2000 }) => guidsOf(ed, ed.pasteElements(snapshot, opts).all);
const undoAll = (ed, n) => { for (let i = 0; i < n; i++) ed.undo(); };
/** Redo until the list is empty. → the message of the step that would not, else ''. */
function redoAll(ed) {
  try { while (ed.undone.length) ed.redo(); } catch (e) { return String(e?.message || e); }
  return '';
}

await section('a pasted wall changed, both undone, then redone', async () => {
  const { ed, wall } = await drawn();
  const [copy] = paste(ed, ed.snapshot([wall.id]));
  ed.modelChange(OPS.changeWall(copy, { height: 3300 }));
  for (const round of ['first', 'second']) {
    undoAll(ed, 2);
    ok(walls(ed).length === 1, round + ' Undo: the copy is gone', walls(ed).length);
    const stopped = redoAll(ed);
    ok(!stopped, round + ' Redo brings both back', stopped);
    ok(wallBy(ed, copy)?.fixedHeight === 3300, round + ' Redo: the same copy, at its new height', walls(ed).map((x) => [x.guid === copy, x.fixedHeight]));
    ok(wallBy(ed, wall.guid)?.fixedHeight === 2700, round + ' Redo: the original as it was', wallBy(ed, wall.guid)?.fixedHeight);
  }
});

await section('a pasted door changed: the parts of a paste too', async () => {
  const { ed, wall } = await drawn();
  ed.modelChange(OPS.placeOpening({ wall: wall.guid, typeKey: 'door-single', offset: 1000 }));
  const door = snap(ed).openings[0];
  const pasted = paste(ed, ed.snapshot([walls(ed)[0].id, door.id]));
  const copy = snap(ed).openings.find((x) => x.guid !== door.guid);
  ok(pasted.includes(copy?.guid), 'the door was pasted with its wall', [pasted, copy?.guid]);
  ed.modelChange(OPS.changeOpening(copy.guid, { offset: 3000 }));
  undoAll(ed, 2);
  const stopped = redoAll(ed);
  ok(!stopped, 'Redo brings both back', stopped);
  ok(snap(ed).openings.find((x) => x.guid === copy.guid)?.offset === 3000, 'the same door, moved', snap(ed).openings.map((x) => x.offset));
});

await section('two pastes of one copy: each keeps its own GlobalIds', async () => {
  const { ed, wall } = await drawn();
  const snapshot = ed.snapshot([wall.id]);
  const [a] = paste(ed, snapshot);
  ed.modelChange(OPS.changeWall(a, { height: 3100 }));
  const [b] = paste(ed, snapshot, { dy: 4000 });
  ed.modelChange(OPS.changeWall(b, { height: 3200 }));
  ok(a !== b, 'two copies, two GlobalIds');
  undoAll(ed, 4);
  const stopped = redoAll(ed);
  ok(!stopped, 'Redo brings all four back', stopped);
  ok(same([wallBy(ed, a)?.fixedHeight, wallBy(ed, b)?.fixedHeight], [3100, 3200]), 'each copy has its own height', walls(ed).map((x) => x.fixedHeight));
});

await section('cut, pasted back and changed: all undone and redone', async () => {
  const { ed, wall } = await drawn();
  const snapshot = ed.snapshot([wall.id]);
  ed.removeElements([wall.id]);
  const [back] = paste(ed, snapshot, { keepNumbers: true });
  ed.modelChange(OPS.changeWall(back, { height: 3100 }));
  undoAll(ed, 3);
  const stopped = redoAll(ed);
  ok(!stopped, 'Redo brings all three back', stopped);
  ok(walls(ed).length === 1 && wallBy(ed, back)?.fixedHeight === 3100, 'the pasted wall alone, at its new height', walls(ed).map((x) => x.fixedHeight));
});

// The second paste's snapshot names the property sets and shape of the first copy, and Redo makes those anew.
await section('a changed copy copied and pasted: Redo takes its sets and shape as they are again', async () => {
  const { ed, wall } = await drawn();
  const [a] = paste(ed, ed.snapshot([wall.id]));
  ed.modelChange(OPS.changeWall(a, { height: 3100 }));
  const [b] = paste(ed, ed.snapshot([writer(ed).productByGuid(a)]), { dy: 4000 });
  for (const round of ['first', 'second']) {
    undoAll(ed, 3);
    const stopped = redoAll(ed);
    ok(!stopped, round + ' Redo brings all three back', stopped);
    ok(same([wallBy(ed, a)?.fixedHeight, wallBy(ed, b)?.fixedHeight], [3100, 3100]), round + ' Redo: both copies, at the new height', walls(ed).map((x) => x.fixedHeight));
    ok(!missingRefs(ed).length, round + ' Redo: no reference to a missing line', missingRefs(ed).slice(0, 4));
  }
});

await section('a wall changed, then copied and pasted: both undone and redone', async () => {
  const { ed, wall } = await drawn();
  ed.modelChange(OPS.changeWall(wall.guid, { height: 3000 }));
  const [a] = paste(ed, ed.snapshot([walls(ed)[0].id]));
  undoAll(ed, 2);
  const stopped = redoAll(ed);
  ok(!stopped && wallBy(ed, a)?.fixedHeight === 3000, 'the copy is back, at the changed height', stopped || walls(ed).map((x) => x.fixedHeight));
  ok(!missingRefs(ed).length, 'no reference to a missing line', missingRefs(ed).slice(0, 4));
});

// The copy the second paste was made of is cut again before that Redo: its sets come from what the cut kept.
await section('a copy cut and pasted back: Redo brings it back', async () => {
  const { ed, wall } = await drawn();
  const [a] = paste(ed, ed.snapshot([wall.id]));
  const id = writer(ed).productByGuid(a), snapshot = ed.snapshot([id]);
  ed.removeElements([id]);
  const [b] = paste(ed, snapshot, { keepNumbers: true });
  undoAll(ed, 3);
  const stopped = redoAll(ed);
  ok(!stopped && walls(ed).length === 2 && wallBy(ed, b)?.typeKey === wallBy(ed, wall.guid).typeKey, 'the wall pasted back is there', stopped || walls(ed).length);
  ok(!missingRefs(ed).length, 'no reference to a missing line', missingRefs(ed).slice(0, 4));
});

// Nothing to read the shape from: the wall is drawn again, with a new one, and cut again before that Redo.
await section('a drawn wall cut and pasted back: Redo stops at that paste, and the file stays whole', async () => {
  const { ed, wall } = await drawn();
  const snapshot = ed.snapshot([wall.id]);
  ed.removeElements([wall.id]);
  paste(ed, snapshot, { keepNumbers: true });
  undoAll(ed, 3);
  const stopped = redoAll(ed);
  ok(stopped === EN['ifcedit.err.repaste'], 'Redo says why it stops', stopped);
  ok(ed.undone.length === 1 && walls(ed).length === 0, 'the drawing and the cut are done again', walls(ed).length);
  ok(!missingRefs(ed).length, 'no reference to a missing line', missingRefs(ed).slice(0, 4));
});

/** Another program's file: one plain wall, which the element paste copies; Pin names it by GlobalId. */
const OTHERS = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('','',(''),(''),'','','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCPROJECT('0YvCtVUKr0kugbFTf50001',$,'P',$,$,$,$,(#3),#2);
#2=IFCUNITASSIGNMENT((#4));
#3=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#5,$);
#4=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#5=IFCAXIS2PLACEMENT3D(#6,$,$);
#6=IFCCARTESIANPOINT((0.,0.,0.));
#7=IFCWALL('0YvCtVUKr0kugbFTf50007',$,'A',$,$,#21,$,$,$);
#9=IFCBUILDINGSTOREY('0YvCtVUKr0kugbFTf50009',$,'S',$,$,#20,$,$,.ELEMENT.,0.);
#14=IFCRELCONTAINEDINSPATIALSTRUCTURE('0YvCtVUKr0kugbFTf50014',$,$,$,(#7),#9);
#15=IFCRELAGGREGATES('0YvCtVUKr0kugbFTf50015',$,$,$,#1,(#9));
#20=IFCLOCALPLACEMENT($,#5);
#21=IFCLOCALPLACEMENT(#20,#5);
ENDSEC;
END-ISO-10303-21;
`;
await section('a pasted wall of another program’s file, pinned', async () => {
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(new TextEncoder().encode(OTHERS));
  const ed = new IfcEditor(WebIFC, engine);
  const [copy] = paste(ed, ed.snapshot([7]), { dx: 1000 });
  ed.modelChange(setPinned([copy], true));
  undoAll(ed, 2);
  const stopped = redoAll(ed);
  ok(!stopped, 'Redo brings both back', stopped);
  const w = writer(ed), id = w.productByGuid(copy);
  ok(!!id && isPinned(w, id), 'the same copy, pinned', [id, copy]);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
