#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-bimcraft-shared-params.mjs (MW.1339): the shared parameter text file, read and written, used by a family parameter and by a schedule.
 *    node bin/test-bimcraft-shared-params.mjs [--out file]   (--out writes the sample file, for the browser test) */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === 'manifold-3d') return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)}, shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
(await import(pathToFileURL(path.join(APP, 'i18n.js')).href)).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const S = await imp('shared-params-file.js'), P = await imp('own-psets.js'), F = await imp('own-psets-file.js');
const FE = await imp('family-edit.js'), FM = await imp('family-model.js');

let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && d !== '' ? ' (' + JSON.stringify(d).slice(0, 500) + ')' : '')); };
const G = (n) => '0000000' + n + '-1111-4222-8333-444444444444';
const COLS = ['GUID', 'NAME', 'DATATYPE', 'DATACATEGORY', 'GROUP', 'VISIBLE', 'DESCRIPTION', 'USERMODIFIABLE', 'HIDEWHENNOVALUE'];
const line = (...c) => c.join('\t');
export const SAMPLE = [
  '# This is a shared parameter file.',
  line('*META', 'VERSION', 'MINVERSION'), line('META', '2', '1'),
  line('*GROUP', 'ID', 'NAME'), line('GROUP', '1', 'Door data'), line('GROUP', '2', 'Handover'),
  line('*PARAM', ...COLS),
  line('PARAM', G(1), 'Fire label', 'TEXT', '', '1', '1', 'Label on the leaf', '1', '0'),
  line('PARAM', G(2), 'Leaf count', 'INTEGER', '', '1', '1', '', '1', '0'),
  line('PARAM', G(3), 'Clear width', 'LENGTH', '', '1', '1', 'Passage', '0', '1'),
  line('PARAM', G(4), 'Acoustic', 'YESNO', '', '1', '0', '', '1', '0'),
  line('PARAM', G(5), 'Glazed area', 'AREA', '-2000023', '1', '1', '', '1', '0'),
  line('PARAM', G(6), 'Installer', 'TEXT', '', '2', '1', '', '1', '0'),
  line('PARAM', G(7), 'Load class', 'FORCE_PER_LENGTH', '', '2', '1', 'A word this app does not hold', '1', '0'),
].join('\r\n') + '\r\n';
const out = process.argv.indexOf('--out');
if (out > 0) fs.writeFileSync(process.argv[out + 1], S.encodeUtf16(SAMPLE));

console.log('== reading');
const bytes = S.encodeUtf16(SAMPLE);
ok(bytes[0] === 0xff && bytes[1] === 0xfe, 'UTF-16 LE with a byte order mark');
const r = S.readShared(bytes);
ok(r.ok && r.groups.length === 2 && r.params.length === 7 && !r.skipped.length, '2 groups, 7 parameters', r);
ok(S.readShared(new TextEncoder().encode(SAMPLE)).params.length === 7 && S.readShared(new TextEncoder().encode('\ufeff' + SAMPLE)).params.length === 7, 'UTF-8, with and without a mark, reads the same');
const be = Uint8Array.from(bytes); for (let i = 0; i + 1 < be.length; i += 2) [be[i], be[i + 1]] = [be[i + 1], be[i]];
ok(S.readShared(be).params.length === 7, 'UTF-16 BE reads the same');
const fl = r.params[2];
ok(fl.description === 'Passage' && fl.userModifiable === false && fl.hideWhenNoValue === true && r.params[0].category === '' && r.params[4].category === '-2000023' && r.params[3].visible === false && r.params[3].description === '', 'empty columns stay where they are; flags read');
ok(S.kindOfType('INTEGER') === 'number' && S.kindOfType('AREA') === 'text' && S.kindOfType('YESNO') === 'yesno' && S.familyKindOfType('AREA') === 'number' && S.familyKindOfType('FORCE_PER_LENGTH') === 'text', 'datatype words to kinds');
const old = [line('*META', 'VERSION', 'MINVERSION'), line('META', '2', '1'), line('*GROUP', 'ID', 'NAME'), line('GROUP', '1', 'Old'), line('*PARAM', 'GUID', 'NAME', 'DATATYPE', 'DATACATEGORY', 'GROUP', 'VISIBLE'), line('PARAM', G(8), 'Old one', 'SOMETHING_NEW', '', '1', '1')].join('\n');
const ro = S.parseShared(old);
ok(ro.ok && ro.params[0].type === 'SOMETHING_NEW' && ro.params[0].description === '' && ro.params[0].userModifiable === true && ro.params[0].hideWhenNoValue === false, 'fewer columns and an unknown word both read', ro);
ok(S.parseShared('Name,Width\r\nA,1\r\n').error === 'notshared' && S.readShared(new Uint8Array([0xff, 0x00, 0x81, 0x00, 0x9d])).ok === false && S.parseShared('{"a":1}').error === 'notshared' && S.parseShared('').error === 'notshared', 'another text is refused');
ok(S.parseShared(SAMPLE.replace('META\t2\t1', 'META\t4\t3')).error === 'newer', 'a newer layout is refused');
ok(S.parseShared(SAMPLE.replace(G(2), 'x').replace('Leaf count', 'Fire label')).skipped[0]?.why === 'twice', 'a repeated name in a group is left out and counted');

console.log('== into sets');
const plan = S.planShared(P.emptyProject(), r);
const all = { groups: new Set(plan.map((g) => g.key)), params: new Set(plan.flatMap((g) => g.params.map((x) => x.key))) };
const b = S.bringShared(P.emptyProject(), r, all);
ok(b.ok && b.added === 7 && b.project.sets.map((s) => s.name).join() === 'Door data,Handover' && b.project.sets[0].fields.map((f) => f.kind).join() === 'text,number,length,yesno,text', 'each group a set, each parameter a field', b);
const area = b.project.sets[0].fields[4];
ok(area.shared.guid === G(5) && area.shared.type === 'AREA' && area.shared.category === '-2000023', 'the id, the word and the category are kept on the field', area);
const has = P.addSet(P.emptyProject(), 'Handover', [{ name: 'installer', kind: 'number', start: 3 }]).project;
const holders = [{ guid: 'd', sets: { Handover: { installer: 3 } } }];
const p2 = S.planShared(has, r);
ok(p2[1].there && p2[1].params[0].clash.kind === 'number' && !p2[1].params[0].clash.sameKind && !p2[0].there, 'a same-named field is named in the plan');
const keep = S.bringShared(has, r, all, holders);
ok(keep.kept === 1 && keep.project.sets[0].fields[0].kind === 'number' && !keep.project.sets[0].fields[0].shared, 'keep mine leaves it');
const take = S.bringShared(has, r, { ...all, clash: new Map([[p2[1].params[0].key, 'file']]) }, holders);
const after = P.applyToHolders(holders, take.changes);
ok(take.replaced === 1 && take.project.sets[0].fields[0].name === 'Installer' && take.project.sets[0].fields[0].kind === 'text' && after[0].sets.Handover.Installer === '3', "take the file's: its name and kind, values follow", after);
const only = S.bringShared(P.emptyProject(), r, { groups: new Set([plan[1].key]), params: new Set([plan[1].params[1].key]) });
ok(only.added === 1 && only.project.sets.length === 1 && only.project.sets[0].fields[0].name === 'Load class', 'ticks choose groups and parameters');

console.log('== written back');
let n = 0;
const w = S.writeShared(b.project, null, () => G(9).replace('0000', 'aaa' + n++));
const back = S.parseShared(w.text), strip = (x) => x.params.map((p) => [p.guid, p.name, p.type, p.group, p.category, p.description, p.visible, p.userModifiable, p.hideWhenNoValue].join('|'));
ok(back.ok && JSON.stringify(strip(back)) === JSON.stringify(strip(r)) && JSON.stringify(back.groups) === JSON.stringify(r.groups) && w.fresh === 0, 'same ids, names, groups, datatype words and flags', [strip(back), strip(r)]);
const dataRows = (t) => t.split('\r\n').filter((l) => /^(GROUP|PARAM)\t/.test(l)).join('\n');
ok(dataRows(w.text) === dataRows(SAMPLE), 'a text compare of the GROUP and PARAM lines is equal', [dataRows(w.text), dataRows(SAMPLE)]);
ok(w.text.split('\r\n').every((l) => !l.includes('\n')) && w.text.startsWith('# '), 'CRLF lines, a comment first');
const withNew = P.addField(b.project, 'Handover', { name: 'Own one', kind: 'length' }).project;
const w1 = S.writeShared(withNew, null), w2 = S.writeShared(w1.project, null);
ok(w1.fresh === 1 && w2.fresh === 0 && w1.text === w2.text && /\tOwn one\tLENGTH\t/.test(w1.text), 'a new field gets an id that the next write keeps');
ok(S.writeShared(b.project, ['Handover']).params === 2, 'only the named sets');
const rt = F.readSets(F.writeSets(b.project));
ok(rt.ok && rt.sets[0].fields[4].shared.guid === G(5), "the app's own sets file keeps the ids too", rt);

console.log('== a family parameter from it');
const list = S.sharedFields(b.project);
ok(list.length === 7 && list.find((f) => f.name === 'Glazed area').kind === 'number', 'the fields read are offered');
const starters = await imp('family-starters.js');
let fam = FM.readFamily(starters.starterRecipe('fam-table')).family;
for (const name of ['Fire label', 'Clear width', 'Acoustic']) { const a = FE.addSharedParam(fam, list.find((f) => f.name === name)); if (!a.ok) { ok(false, 'add ' + name, a); break; } fam = a.fam; }
const added = fam.params.slice(-3);
ok(added.map((p) => p.key + ':' + p.kind + ':' + p.label).join() === 'Fire_label:text:Fire label,Clear_width:length:Clear width,Acoustic:yesno:Acoustic' && added[0].shared.guid === G(1), 'name, kind and id taken', added);
ok(!FE.addSharedParam(fam, list[0]).ok, 'the same one twice is refused');
const again = FM.readFamily(JSON.parse(JSON.stringify(fam)));
ok(again.ok && again.family.params.slice(-3)[1].shared.guid === G(3), 'the id is kept when the family is read back from its file', again.errors);

console.log('== a schedule column');
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js'), { IfcEditor } = await imp('ifc-edit.js'), { ModelWriter } = await imp('model-write.js');
const OPS = await imp('model-ops.js'), N = await imp('new-model.js'), FO = await imp('family-ops.js'), IO = await imp('own-psets-ifc.js'), SL = await imp('schedule-layouts.js');
const quiet = (fn) => async (...a) => { const l = console.log, wn = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = wn; } };
const text = N.newBuilding({ name: 'SP', levels: N.stackLevels(1, 3000, () => 'Ground'), fileName: 's.ifc', now: new Date('2026-12-22T12:00:00Z') });
const eng = await quiet(IfcModel.create)(WebIFC, null);
await quiet((x) => eng.load(x))(new TextEncoder().encode(text));
const ed = new IfcEditor(WebIFC, eng), L1 = OPS.snapshotModel(ed).levels[0].guid;
const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
ed.modelChange(FO.placeFamily({ storey: L1, family: 'fam-table', x: 0, y: 0 }), { label: 'Table' });
const guid = IO.readScopes(W()).categories[0].guids[0];
const put = P.putSet(b.project, 'Handover', [guid]);
const fill = P.setValue(b.project, 'Handover', 'Installer', 'Ana', [guid], P.applyToHolders([], put.changes));
ed.modelChange((x) => new ModelWriter(x.W, x.api, x.mid).run((wr) => { IO.writeList(wr, b.project); IO.applyChanges(wr, [...put.changes, ...fill.changes]); }), { label: 'sets' });
ok(IO.readList(W()).sets[0].fields[4].shared.guid === G(5), 'the ids are stored in the project');
const id = W().productByGuid(guid), read = SL.propReader(W());
ok(read(id, 'Installer')?.value === 'Ana' && read(id, 'Installer')?.set === 'Handover', 'a schedule column reads the field as any own property', read(id, 'Installer'));
const t = SL.withProps({ head: [], cols: [], ids: [[id]], rows: [[]] }, [{ name: 'Installer' }], W());
ok(JSON.stringify(t.table).includes('Ana'), 'and the column carries the value', t.table);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
