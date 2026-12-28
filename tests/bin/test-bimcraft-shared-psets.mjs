#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-shared-psets.mjs — deleting a wall must not delete property data something else still uses: a set that
 * one relation gives to several elements, a property line, unit or enumeration two sets share, a set a type lists in
 * HasPropertySets. ModelWriter.dropProduct (model-write.js) deleted all of them with the element. What nothing else
 * uses is still removed.
 *   node bin/test-bimcraft-shared-psets.mjs [--verbose] [--write <dir>]   (--write keeps the made files, to open by hand)
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const VENDOR = path.join(ROOT, 'public_html/assets/vendor');
const VERBOSE = process.argv.includes('--verbose');
const WRITE = process.argv.includes('--write') ? process.argv[process.argv.indexOf('--write') + 1] : null;
const MAP = {
  'manifold-3d': 'manifold-3d/current/manifold.js', proj4: 'proj4/current/proj4.esm.min.js', three: 'three/current/three.module.js',
  delaunator: 'delaunator/current/index.js', 'robust-predicates': 'robust-predicates/current/index.js',
};
const urls = Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, pathToFileURL(path.join(VENDOR, v)).href]));
register('data:text/javascript,' + encodeURIComponent(`const map = ${JSON.stringify(urls)};
export async function resolve(spec, ctx, next) { return Object.hasOwn(map, spec) ? { url: map[spec], shortCircuit: true } : next(spec, ctx); }`), import.meta.url);

const app = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await app('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js');
const { IfcEditor } = await app('ifc-edit.js');
const { newBuilding, stackLevels } = await app('new-model.js');
const { drawWalls, removeElements } = await app('model-ops.js');
const { writeProperty } = await app('schedule-cells.js');
const { ModelWriter } = await app('model-write.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 300))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); } };

const enc = (s) => new TextEncoder().encode(s), dec = (b) => new TextDecoder().decode(b);
const open = async (text) => {
  const log = console.log, warn = console.warn;
  console.log = console.warn = () => {};   // the engine's load report
  try { const engine = await IfcModel.create(WebIFC, null); await engine.load(enc(text)); return new IfcEditor(WebIFC, engine); } finally { console.log = log; console.warn = warn; }
};
const lines = (step) => new Map([...step.matchAll(/^#(\d+)\s*=\s*(.*);\r?$/gm)].map((m) => [Number(m[1]), m[2]]));
/** Every "#n" a line names that the file does not hold. */
const dangling = (step) => { const L = lines(step), out = []; for (const [id, body] of L) for (const m of body.replace(/'(?:[^']|'')*'/g, "''").matchAll(/#(\d+)/g)) if (!L.has(Number(m[1]))) out.push('#' + id + ' → #' + m[1]); return out; };

// two walls drawn with the tools, in a new building
const START = newBuilding({ name: 'Shared', levels: stackLevels(1, 3000, () => 'Level 1'), fileName: 'shared.ifc', now: new Date('2026-12-26T12:00:00Z') });
const made = await open(START);
const storey = made.api.GetLine(made.mid, made.api.GetLineIDsWithType(made.mid, WebIFC.IFCBUILDINGSTOREY).get(0)).GlobalId.value;
made.modelChange(drawWalls({ storey, segs: [{ a: [0, 0], b: [4000, 0] }, { a: [0, 2000], b: [4000, 2000] }], typeKey: 'ext-2x6' }));
const TWO = dec(made.save());
const walls = [...lines(TWO)].filter(([, b]) => /^IFCWALL(STANDARDCASE)?\(/.test(b)).map(([id, b]) => ({ id, guid: b.match(/'([^']{22})'/)[1] }));
const [A, B] = walls;

/** What another program may add to such a file. A's sets: #9001 (also B's), #9010, #9030 (also the type's), #9040 (A's alone). */
const EXTRA = `
#9001=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53S01',$,'Pset_Shared',$,(#9002,#9003));
#9002=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('R60'),$);
#9003=IFCPROPERTYSINGLEVALUE('Reference',$,IFCIDENTIFIER('W-1'),$);
#9004=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53S04',$,$,$,(#${A.id},#${B.id}),#9001);
#9010=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53S10',$,'Pset_OfA',$,(#9011,#9012,#9014));
#9011=IFCPROPERTYSINGLEVALUE('SharedLine',$,IFCLABEL('both'),$);
#9012=IFCPROPERTYSINGLEVALUE('WidthA',$,IFCLENGTHMEASURE(1.),#9013);
#9013=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);
#9014=IFCPROPERTYENUMERATEDVALUE('StatusA',$,(IFCLABEL('NEW')),#9015);
#9015=IFCPROPERTYENUMERATION('PEnum_Status',(IFCLABEL('NEW'),IFCLABEL('OLD')),$);
#9016=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53S16',$,$,$,(#${A.id}),#9010);
#9020=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53S20',$,'Pset_OfB',$,(#9011,#9021,#9022));
#9021=IFCPROPERTYSINGLEVALUE('WidthB',$,IFCLENGTHMEASURE(2.),#9013);
#9022=IFCPROPERTYENUMERATEDVALUE('StatusB',$,(IFCLABEL('OLD')),#9015);
#9026=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53S26',$,$,$,(#${B.id}),#9020);
#9030=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53S30',$,'Pset_OfType',$,(#9031));
#9031=IFCPROPERTYSINGLEVALUE('TypeValue',$,IFCLABEL('type'),$);
#9032=IFCWALLTYPE('0YvCtVUKr0kugbFTf53S32',$,'Spare type',$,$,(#9030),$,$,$,.NOTDEFINED.);
#9036=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53S36',$,$,$,(#${A.id}),#9030);
#9040=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53S40',$,'Pset_OnlyA',$,(#9041));
#9041=IFCPROPERTYSINGLEVALUE('OnlyA',$,IFCLENGTHMEASURE(3.),#9042);
#9042=IFCSIUNIT(*,.LENGTHUNIT.,.CENTI.,.METRE.);
#9046=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53S46',$,$,$,(#${A.id}),#9040);
`.trim();
const FILE = TWO.replace(/ENDSEC;\s*END-ISO-10303-21;\s*$/, EXTRA + '\nENDSEC;\nEND-ISO-10303-21;\n');
if (WRITE) fs.writeFileSync(path.join(WRITE, 'two-walls-shared-sets.ifc'), FILE);

const has = (step, ...ids) => ids.filter((id) => !lines(step).has(id));   // the ids that are missing
const gone = (step, ...ids) => ids.filter((id) => lines(step).has(id));    // the ids that are still there

await section('the file', async () => {
  ok(walls.length === 2 && FILE.includes('#9046='), 'two walls and the added lines', walls);
  ok(!dangling(FILE).length, 'it names nothing it does not hold', dangling(FILE));
});

await section('Delete on one wall, then save and reopen', async () => {
  const ed = await open(FILE);
  const before = lines(dec(ed.save()));
  ed.modelChange(removeElements({ walls: [A.guid] }));   // what Delete does for a wall the tools can edit (mui-keys.js)
  const step = dec(ed.save());
  ok(!lines(step).has(A.id) && lines(step).has(B.id), 'wall A is gone, wall B is not');
  ok(!has(step, 9001, 9002, 9003).length, 'the set both walls were given is kept', has(step, 9001, 9002, 9003));
  ok(!has(step, 9011, 9013, 9015, 9020, 9021, 9022).length, 'the property line, unit and enumeration B’s set shares are kept', has(step, 9011, 9013, 9015, 9020, 9021, 9022));
  ok(!has(step, 9030, 9031, 9032).length, 'the set the type lists is kept', has(step, 9030, 9031, 9032));
  ok(!gone(step, 9010, 9012, 9014, 9040, 9041, 9042).length, 'what only wall A used is removed', gone(step, 9010, 9012, 9014, 9040, 9041, 9042));
  ok(!dangling(step).length, 'the saved file names nothing it does not hold', dangling(step));
  const again = await open(step);
  const w = new ModelWriter(again.W, again.api, again.mid);
  const shared = w.readPset(B.id, 'Pset_Shared'), mine = w.readPset(B.id, 'Pset_OfB');
  ok(shared?.FireRating === 'R60' && shared?.Reference === 'W-1' && mine?.SharedLine === 'both', 'reopened, wall B still has its values', { shared, mine });

  ed.undo();
  const undone = lines(dec(ed.save()));
  const lost = [...before].filter(([id, body]) => undone.get(id) !== body).map(([id]) => id);
  ok(!lost.length, 'Undo puts every line back as it was', lost);
  ed.redo();
  ok(!has(dec(ed.save()), 9001, 9011, 9013, 9015, 9030).length && !dangling(dec(ed.save())).length, 'and Redo keeps the shared lines again');
});

await section('both walls deleted at once', async () => {
  const ed = await open(FILE);
  ed.modelChange(removeElements({ walls: [A.guid, B.guid] }));
  const step = dec(ed.save());
  ok(!gone(step, 9001, 9002, 9003, 9010, 9011, 9012, 9013, 9014, 9015, 9020, 9021, 9022, 9040, 9041, 9042).length, 'sets no element is left to use are removed', gone(step, 9001, 9002, 9003, 9010, 9011, 9012, 9013, 9014, 9015, 9020, 9021, 9022, 9040, 9041, 9042));
  ok(!has(step, 9030, 9031, 9032).length, 'the type keeps its set', has(step, 9030, 9031, 9032));
  ok(!dangling(step).length, 'the saved file names nothing it does not hold', dangling(step));
});

await section('a wall given its own copy of a shared set by the schedule, then deleted', async () => {
  const ed = await open(FILE);
  // the schedule copies the shared set for wall A; the copy names the same property lines as the original
  ed.modelChange(() => new ModelWriter(ed.W, ed.api, ed.mid).run((w) => { writeProperty(w, A.id, { name: 'Pset_Shared.FireRating', value: 'R90' }); }));
  ed.modelChange(removeElements({ walls: [A.guid] }));
  const step = dec(ed.save());
  const w = new ModelWriter(ed.W, ed.api, ed.mid), shared = w.readPset(B.id, 'Pset_Shared');
  ok(shared?.FireRating === 'R60' && shared?.Reference === 'W-1', 'wall B still has both values', shared);
  ok(!dangling(step).length, 'the saved file names nothing it does not hold', dangling(step));
});

await section('an engine without line-level access (as web-ifc)', async () => {
  const ed = await open(FILE);
  // the same engine with its file() hidden
  const bare = new Proxy(ed.api, { get: (o, k) => (k === 'file' ? undefined : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) });
  ed.modelChange(() => new ModelWriter(ed.W, bare, ed.mid).run((w) => { w.dropProduct([A.id]); }));
  const step = dec(ed.save());
  ok(!lines(step).has(A.id) && !has(step, 9001, 9002, 9003, 9011, 9013, 9015, 9030, 9031).length, 'what is still used is kept', has(step, 9001, 9002, 9003, 9011, 9013, 9015, 9030, 9031));
  ok(!gone(step, 9010, 9012, 9014, 9040, 9041, 9042).length, 'what only wall A used is removed', gone(step, 9010, 9012, 9014, 9040, 9041, 9042));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
