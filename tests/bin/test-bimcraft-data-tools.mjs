#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-data-tools.mjs — FX.1407, first part: the assistant tools property_add, documents_list, document_add and
 * document_remove (app/data-agents.js), driven through app/host.js's dispatcher and the headless core, on the showcase
 * house (IFC4) and a small IFC2X3 file written here, with what other programs may put in a file. Also what they rely on:
 * a link redone keeps its GlobalId and removing one takes only its own lines (assets-bim.js), a refused value says why
 * (ifc-edit.js), and an IfcBinary value survives a copy (ifc/api.js).
 *   node bin/test-bimcraft-data-tools.mjs [--verbose]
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
(await app('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js');
const { IfcEditor } = await app('ifc-edit.js');
const { ModelWriter } = await app('model-write.js');
const { ids, val } = await app('ifc-util.js');
const { createDispatcher } = await app('host.js');
const { modelTools, productIds } = await app('agents.js');
const { withUnverified } = await app('trust-agents.js');
const A = await app('assets-bim.js');
const { checkTool } = await import(pathToFileURL(path.join(ROOT, 'tools/mcp/contract.mjs')).href);

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e?.message || e).split('\n').slice(0, 3).join(' | ')); } };

const enc = (s) => new TextEncoder().encode(s);
const open = async (bytes) => {
  const engine = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => engine.load(b))(bytes);
  return new IfcEditor(WebIFC, engine);
};
const text = (ed) => new TextDecoder().decode(ed.save());
/** Does a document reference still hold `s`? The lab's step journal (CadCraft_StepJournal) keeps each assistant step's words apart. */
const linked = (ed, s) => text(ed).split('\n').some((l) => l.includes('=IFCDOCUMENTREFERENCE(') && l.includes(s));
/** Line references that name no line (strings left out): a broken file. */
const dangling = (step) => {
  const s = step.replace(/'(?:[^']|'')*'/g, "''"), have = new Set([...s.matchAll(/^#(\d+)=/gm)].map((m) => m[1]));
  return [...new Set([...s.matchAll(/#(\d+)/g)].map((m) => m[1]).filter((n) => !have.has(n)))];
};
const setsOf = (ed, id) => new ModelWriter(ed.W, ed.api, ed.mid).defs(id).map((d) => {
  const l = ed.api.GetLine(ed.mid, d.def, false);
  return { id: d.def, name: val(l.Name), props: (l.HasProperties || []).map((h) => { const p = ed.api.GetLine(ed.mid, h.value, false); return { id: h.value, name: val(p.Name), type: p.NominalValue?.name ?? null, value: val(p.NominalValue) }; }) };
});
const setNamed = (ed, id, name) => setsOf(ed, id).find((s) => s.name === name) || null;
const flat = (s) => (s ? s.props.map((p) => [p.name, p.type, p.value]) : null);
/** A change the test itself makes (the other programs' data the tools meet). */
const setup = (ed, fn) => ed.modelChange((e) => { const w = new ModelWriter(e.W, e.api, e.mid); return w.run(() => fn(w) || {}); }, { label: 'setup' });
const typeIdOf = (ed, id) => { for (const r of ids(ed.api, ed.mid, 'IFCRELDEFINESBYTYPE')) { const l = ed.api.GetLine(ed.mid, r, false); if (l.RelatedObjects.some((h) => h.value === id)) return l.RelatingType.value; } return null; };

/** The tools as a window or the headless core hands them over: modelTools on the open model, previews rolled back. */
function host(ed) {
  const env = { ed: () => ed, apply: withUnverified((label, op) => ed.modelChange(op, { label: 'Assistant: ' + label })) };
  const d = createDispatcher({
    server: { name: 'bimcraft', title: 'BimCraft', version: 'test' }, allowed: () => ['read', 'edit'],
    rollback: { begin: () => ed.changes.length, rollback: (n) => { while (ed.changes.length > n) { ed.undo(); ed.undone.pop(); } } },
  });
  const defs = modelTools(env);
  for (const def of defs) d.tool(def);
  const call = async (name, args) => (d.has(name) ? (await d.call(name, args)).structuredContent : { isError: true, error: { code: 'no_such_tool', message: name } });
  return { d, call, defs };
}
const code = (r) => r?.error?.code;
const NAMES = ['property_add', 'documents_list', 'document_add', 'document_remove'];

const house = new Uint8Array(fs.readFileSync(path.join(ROOT, 'fixtures/showcase/bimcraft-house.ifc')));
const guidOf = (ed, id) => val(ed.api.GetLine(ed.mid, id, false).GlobalId);
const wallsOf = (ed) => ids(ed.api, ed.mid, 'IFCWALL', true);

await section('the tools and their contract', async () => {
  const ed = await open(house), { d, defs } = host(ed);
  ok(NAMES.every((n) => d.has(n)), 'modelTools has property_add, documents_list, document_add, document_remove', NAMES.filter((n) => !d.has(n)));
  for (const n of NAMES) {
    const def = defs.find((x) => x.name === n);
    if (!def) { ok(false, n + ': contract (no such tool)'); continue; }
    const r = checkTool(def, { app: 'bimcraft' });
    ok(r.errors.length === 0, n + ': the AI tool contract', r.errors);
  }
  ok(defs.find((x) => x.name === 'documents_list')?.untrusted === true && defs.find((x) => x.name === 'property_add')?.group === 'edit', 'documents_list is a read tool whose text is marked untrusted');
});

await section('property_add on the house (IFC4)', async () => {
  const ed = await open(house), { call } = host(ed);
  const wall = wallsOf(ed)[0], g = guidOf(ed, wall), n0 = ed.changes.length;
  ok(!setNamed(ed, wall, 'Pset_ManufacturerTypeInformation'), 'the wall starts without the manufacturer set');
  const r1 = await call('property_add', { guid: g, set: 'Pset_ManufacturerTypeInformation', property: 'Manufacturer', value: 'Acme Panels' });
  ok(r1.newSet === true && r1.copiedSet === false && r1.type === 'IfcLabel' && r1.value === 'Acme Panels' && ed.changes.length === n0 + 1, 'a missing property: the set is made, one undo step', r1);
  ok(ed.changes[ed.changes.length - 1]?.label === 'Assistant: add Pset_ManufacturerTypeInformation.Manufacturer = Acme Panels', 'the step is named for what it added', ed.changes[ed.changes.length - 1]?.label);
  const r2 = await call('property_add', { guid: g, set: 'pset_manufacturertypeinformation', property: 'ModelLabel', value: 'AP-200' });
  ok(r2.newSet === false && r2.set === 'Pset_ManufacturerTypeInformation', 'the second goes into the same set, spelled as the file has it', r2);
  await call('property_add', { guid: g, set: 'Pset_ManufacturerTypeInformation', property: 'ProductionYear', value: 2025, valueType: 'label' });
  await call('property_add', { guid: g, set: 'Pset_Data', property: 'Length', value: 2 });
  await call('property_add', { guid: g, set: 'Pset_Data', property: 'Count', value: '7', valueType: 'integer' });
  await call('property_add', { guid: g, set: 'Pset_Data', property: 'Checked', value: false });
  await call('property_add', { guid: g, set: 'Pset_Data', property: 'Code', value: 'X-1', valueType: 'identifier' });
  await call('property_add', { guid: g, set: 'Pset_Data', property: 'Notes', value: 'n'.repeat(300) });
  ok(JSON.stringify(flat(setNamed(ed, wall, 'Pset_ManufacturerTypeInformation'))) === JSON.stringify([['Manufacturer', 'IFCLABEL', 'Acme Panels'], ['ModelLabel', 'IFCLABEL', 'AP-200'], ['ProductionYear', 'IFCLABEL', '2025']]), 'labels as asked', flat(setNamed(ed, wall, 'Pset_ManufacturerTypeInformation')));
  ok(JSON.stringify(setNamed(ed, wall, 'Pset_Data')?.props.map((p) => p.type)) === '["IFCREAL","IFCINTEGER","IFCBOOLEAN","IFCIDENTIFIER","IFCTEXT"]', 'number → real, integer, true/false → boolean, identifier, long text → text', setNamed(ed, wall, 'Pset_Data')?.props.map((p) => p.type));
  const s = text(ed);
  ok(s.includes("IFCPROPERTYSINGLEVALUE('Manufacturer',$,IFCLABEL('Acme Panels'),$)") && s.includes('IFCINTEGER(7)') && s.includes('IFCBOOLEAN(.F.)') && !dangling(s).length, 'written as IFC property values');
  const words = 'O\'Neill – 90 m² (Ø)';
  await call('property_add', { guid: g, set: 'Pset_Text', property: 'Maker note', value: words });
  const again = await open(ed.save()), id2 = productIds(again).get(g);
  ok(setNamed(again, id2, 'Pset_ManufacturerTypeInformation')?.props.length === 3 && setNamed(again, id2, 'Pset_Data')?.props.length === 5, 'saved and opened again: both sets');
  ok(setNamed(again, id2, 'Pset_Text')?.props[0].value === words, 'quotes and letters beyond ASCII survive the file', setNamed(again, id2, 'Pset_Text')?.props[0].value);

  // refusals leave no step behind
  const before = ed.changes.length, sBefore = text(ed).replace(/^FILE_NAME.*$/m, '');
  const exists = await call('property_add', { guid: g, set: 'Pset_ManufacturerTypeInformation', property: 'manufacturer', value: 'Other' });
  ok(code(exists) === 'conflict' && /element_set/.test(exists.error.message), 'a property the element has is element_set\'s', exists);
  for (const set of ['CadCraft_Verification', 'cadcraft_verification', 'CADCRAFT_WALL', ' CadCraft_Mine']) {
    const r = await call('property_add', { guid: g, set, property: 'State', value: 'checked' });
    ok(code(r) === 'invalid_argument' && /CadCraft_/.test(r.error.message), 'refused: set ' + JSON.stringify(set), r);
  }
  ok(code(await call('property_add', { guid: g, set: 'Qto_WallBaseQuantities', property: 'Length', value: 1 })) === 'invalid_argument', 'refused: a quantity set\'s name');
  ok(code(await call('property_add', { guid: g, set: 'Pset_Data', property: 'Blank', value: '  ' })) === 'invalid_argument', 'refused: an empty value');
  ok(code(await call('property_add', { guid: g, set: 'Pset_Data', property: 'Long', value: 'x'.repeat(256), valueType: 'label' })) === 'invalid_argument', 'refused: a label over 255 characters');
  ok(code(await call('property_add', { guid: g, set: 'Pset_Data', property: 'Bad', value: '1.5', valueType: 'integer' })) === 'invalid_argument', 'refused: not a whole number');
  ok(code(await call('property_add', { guid: '0000000000000000000000', set: 'Pset_Data', property: 'A', value: 1 })) === 'not_found', 'refused: no such element');
  ok(ed.changes.length === before && text(ed).replace(/^FILE_NAME.*$/m, '') === sBefore, 'every refusal left the model and the undo list as they were');

  // a preview changes nothing
  const pv = await call('property_add', { guid: g, set: 'Pset_Data', property: 'Previewed', value: 'x', preview: true });
  ok(pv.preview === true && pv.applied === false && pv.would?.property === 'Previewed' && ed.changes.length === before && ed.undone.length === 0 && !setNamed(ed, wall, 'Pset_Data').props.some((p) => p.name === 'Previewed'), 'preview: true says what it would do and changes nothing', pv);
});

await section('a set another element shares, and a type\'s properties', async () => {
  const ed = await open(house), { call } = host(ed);
  const [a, b] = wallsOf(ed), type = typeIdOf(ed, a);
  setup(ed, (w) => {
    const ps = w.pset('Pset_Shared', [['Maker', 'IFCLABEL', 'Acme'], ['Rating', 'IFCINTEGER', 3]]);
    const l = w.touch(ps); l.HasProperties = [...l.HasProperties, w.H(w.make('IFCPROPERTYENUMERATEDVALUE', w.T('IFCIDENTIFIER', 'Where'), null, [w.T('IFCLABEL', 'FACTORY')], null))]; w.write(l);
    w.make('IFCRELDEFINESBYPROPERTIES', w.guid(), w.ownerHistory(), null, null, [w.H(a), w.H(b)], w.H(ps));
  });
  /** A property line without its number: two copies read the same. */
  const content = (id) => { const { expressID, ...rest } = ed.api.GetLine(ed.mid, id, false); return JSON.stringify(rest); };
  const shared = setNamed(ed, b, 'Pset_Shared'), sharedLines = shared.props.map((p) => content(p.id));
  const r = await call('property_add', { guid: guidOf(ed, a), set: 'Pset_Shared', property: 'Note', value: 'fitted' });
  const mine = setNamed(ed, a, 'Pset_Shared'), theirs = setNamed(ed, b, 'Pset_Shared');
  ok(r.copiedSet === true && mine.id !== theirs.id, 'the shared set is copied for this element first', r);
  ok(JSON.stringify(theirs) === JSON.stringify(shared) && theirs.props.every((p, i) => content(p.id) === sharedLines[i]), 'the other element\'s set is as it was (same lines, same values)', theirs);
  ok(mine.props.length === 4 && mine.props.slice(0, 3).every((p, i) => content(p.id) === sharedLines[i]) && mine.props[3].value === 'fitted' && mine.props.every((p) => !shared.props.some((q) => q.id === p.id)), 'this element\'s copy has every property as it was (an enumeration too), on lines of its own', mine);
  ok(setsOf(ed, a).filter((s) => s.name === 'Pset_Shared').length === 1 && !dangling(text(ed)).length, 'one set of that name, no broken reference');
  const e = await call('property_add', { guid: guidOf(ed, a), set: 'Pset_Shared', property: 'Where', value: 'SITE' });
  ok(code(e) === 'conflict' && /not a single value/.test(e.error.message), 'a list or an enumeration counts as there', e);
  ed.undo();
  ok(setNamed(ed, a, 'Pset_Shared').id === shared.id && JSON.stringify(setNamed(ed, b, 'Pset_Shared')) === JSON.stringify(shared), 'undo: both share it again');

  // the same set tied to each element by a relation of its own, and one a type uses too
  setup(ed, (w) => { const ps = w.pset('Pset_Twice', [['Maker', 'IFCLABEL', 'Acme']]); w.relate(a, ps); w.relate(b, ps); });
  const twice = setNamed(ed, b, 'Pset_Twice');
  const r2 = await call('property_add', { guid: guidOf(ed, a), set: 'Pset_Twice', property: 'Note', value: 'x' });
  ok(r2.copiedSet === true && JSON.stringify(setNamed(ed, b, 'Pset_Twice')) === JSON.stringify(twice) && setsOf(ed, a).filter((s) => s.name === 'Pset_Twice').length === 1 && setNamed(ed, a, 'Pset_Twice').props.length === 2, 'shared by two relations: copied, the other unchanged', r2);
  setup(ed, (w) => { const ps = w.pset('Pset_TypeToo', [['Maker', 'IFCLABEL', 'Acme']]); w.relate(a, ps); const l = w.touch(type); l.HasPropertySets = [...(l.HasPropertySets || []), w.H(ps)]; w.write(l); });
  const typeSet = setNamed(ed, a, 'Pset_TypeToo').id;
  const r3 = await call('property_add', { guid: guidOf(ed, a), set: 'Pset_TypeToo', property: 'Note', value: 'x' });
  ok(r3.copiedSet === true && setNamed(ed, a, 'Pset_TypeToo').id !== typeSet && ed.api.GetLine(ed.mid, typeSet, false).HasProperties.length === 1 && !dangling(text(ed)).length, 'a set the type uses too: copied, the type\'s unchanged', r3);

  setup(ed, (w) => {
    const ps = w.make('IFCPROPERTYSET', w.guid(), w.ownerHistory(), w.L('Pset_TypeData'), null, [
      w.H(w.make('IFCPROPERTYSINGLEVALUE', w.T('IFCIDENTIFIER', 'Maker'), null, w.T('IFCLABEL', 'TypeCo'), null)),
      w.H(w.make('IFCPROPERTYSINGLEVALUE', w.T('IFCIDENTIFIER', 'Serial'), null, null, null))]);
    const l = w.touch(type); l.HasPropertySets = [...(l.HasPropertySets || []), w.H(ps)]; w.write(l);
    const unit = w.make('IFCSIUNIT', null, w.E('LENGTHUNIT'), w.E('MILLI'), w.E('METRE'));
    const own = w.make('IFCPROPERTYSET', w.guid(), w.ownerHistory(), w.L('Pset_Blank'), null, [
      w.H(w.make('IFCPROPERTYSINGLEVALUE', w.T('IFCIDENTIFIER', 'Colour'), w.X('face colour'), null, w.H(unit))),
      w.H(w.make('IFCPROPERTYSINGLEVALUE', w.T('IFCIDENTIFIER', 'Finish'), null, w.T('IFCLABEL', 'matt'), null))]);
    w.relate(b, own);
    // one empty line that two sets list, as some programs write it
    const one = w.H(w.make('IFCPROPERTYSINGLEVALUE', w.T('IFCIDENTIFIER', 'Grade'), null, null, null));
    w.relate(a, w.make('IFCPROPERTYSET', w.guid(), w.ownerHistory(), w.L('Pset_OneLine'), null, [one]));
    w.relate(b, w.make('IFCPROPERTYSET', w.guid(), w.ownerHistory(), w.L('Pset_OneLineToo'), null, [one]));
  });
  const t = await call('property_add', { guid: guidOf(ed, a), set: 'Pset_TypeData', property: 'Maker', value: 'Mine' });
  ok(code(t) === 'conflict' && /from its type/.test(t.error.message) && /type: true/.test(t.error.message), 'a property the element has from its type is element_set\'s', t);
  const s = await call('property_add', { guid: guidOf(ed, a), set: 'pset_typedata', property: 'Serial', value: 'SN-4' });
  ok(s.newSet === true && setNamed(ed, a, 'Pset_TypeData')?.props.length === 1, 'the type\'s line with no value: the element gets its own', s);
  const line = setNamed(ed, b, 'Pset_Blank')?.props[0].id;
  const c = await call('property_add', { guid: guidOf(ed, b), set: 'Pset_Blank', property: 'Colour', value: 'white' });
  const blank = setNamed(ed, b, 'Pset_Blank');
  ok(c.newSet === false && JSON.stringify(flat(blank)) === JSON.stringify([['Colour', 'IFCLABEL', 'white'], ['Finish', 'IFCLABEL', 'matt']]) && blank.props[0].id === line, 'a line with no value is filled where it is', blank);
  ok(/IFCPROPERTYSINGLEVALUE\('Colour','face colour',IFCLABEL\('white'\),#\d+\)/.test(text(ed)), 'it keeps its description and unit');
  const o = await call('property_add', { guid: guidOf(ed, a), set: 'Pset_OneLine', property: 'Grade', value: 'A' });
  ok(o.newSet === false && setNamed(ed, a, 'Pset_OneLine')?.props[0].value === 'A' && setNamed(ed, b, 'Pset_OneLineToo')?.props[0].value === null && !dangling(text(ed)).length, 'an empty line another set lists too is left to it', flat(setNamed(ed, b, 'Pset_OneLineToo')));
});

await section('undo and redo, with element_set after property_add', async () => {
  const ed = await open(house), { call } = host(ed);
  const wall = wallsOf(ed)[2], g = guidOf(ed, wall);
  await call('property_add', { guid: g, set: 'Pset_ManufacturerTypeInformation', property: 'Manufacturer', value: 'Frist' });
  const guidAt = () => { const s = setNamed(ed, wall, 'Pset_ManufacturerTypeInformation'); return s && val(ed.api.GetLine(ed.mid, s.id, false).GlobalId); };
  const first = guidAt();
  const e = await call('element_set', { guid: g, set: 'Pset_ManufacturerTypeInformation', property: 'Manufacturer', value: 'First' });
  ok(e.changed === true, 'element_set changes the new property', e);
  ed.undo(); ed.undo();
  ok(!setNamed(ed, wall, 'Pset_ManufacturerTypeInformation'), 'two undos: the set is gone');
  ed.redo();
  ok(setNamed(ed, wall, 'Pset_ManufacturerTypeInformation')?.props[0].value === 'Frist' && guidAt() === first, 'redo: added again, the set with the GlobalId it had', [first, guidAt()]);
  let why = null; try { ed.redo(); } catch (x) { why = x.message; }
  ok(!why && setNamed(ed, wall, 'Pset_ManufacturerTypeInformation')?.props[0].value === 'First', 'redo: the later change is redone too', why || flat(setNamed(ed, wall, 'Pset_ManufacturerTypeInformation')));
});

await section('documents on the house (IFC4)', async () => {
  const ed = await open(house), { call } = host(ed);
  const [a, b] = wallsOf(ed), g = guidOf(ed, a), type = typeIdOf(ed, a);
  const list = async (guid = g) => (await call('documents_list', { guid })).documents;
  ok((await list())?.length === 0, 'no documents at first');
  const n0 = ed.changes.length;
  const r = await call('document_add', { guid: g, location: 'https://example.com/panel-manual.pdf', title: 'Panel manual', kind: 'manual' });
  ok(r.added === true && r.relation?.length === 22 && ed.changes.length === n0 + 1, 'document_add: one undo step, the link\'s GlobalId back', r);
  const p = await call('document_add', { guid: g, location: 'Photos\\wall north.jpg', kind: 'photo' });
  ok(p.added && p.title === 'wall north.jpg', 'no title: the file name', p);
  const dup = await call('document_add', { guid: g, location: 'https://example.com/panel-manual.pdf' });
  ok(dup.added === false && dup.relation === r.relation && ed.changes.length === n0 + 2, 'the same address is not linked twice', dup);
  for (const location of ['javascript:alert(1)', 'data:text/html,x', 'x\u0007y']) ok(code(await call('document_add', { guid: g, location })) === 'invalid_argument', 'refused: ' + JSON.stringify(location));
  let docs = await list();
  ok(docs?.length === 2 && docs[0].kind === 'manual' && docs[0].fromType === false && docs[1].location === 'Photos\\wall north.jpg', 'documents_list: title, place, kind, link', docs);
  ok((await call('documents_list', { guid: g, limit: 1, offset: 1 })).documents?.[0]?.title === 'wall north.jpg', 'limit and offset page it');
  ok(/IFCDOCUMENTREFERENCE\('https:\/\/example\.com\/panel-manual\.pdf',\$,'Panel manual','manual',\$\)/.test(text(ed)), 'written as IfcDocumentReference');
  const asset = A.readAssets(ed.W, ed.api, ed.mid).find((x) => x.guid === g);
  ok(asset?.docs.length === 2 && asset.docs.every((d) => d.ours), 'the Assets tab\'s reader lists the element with its documents', asset?.docs);

  // a manual on the type, linked by another program
  setup(ed, (w) => {
    const ref = w.make('IFCDOCUMENTREFERENCE', w.T('IFCURIREFERENCE', 'https://example.com/type.pdf'), null, w.L('Type sheet'), null, null);
    w.make('IFCRELASSOCIATESDOCUMENT', w.guid(), w.ownerHistory(), null, null, [w.H(type)], w.H(ref));
  });
  docs = await list();
  const typeDoc = docs?.find((d) => d.fromType);
  ok(docs?.length === 3 && typeDoc?.title === 'Type sheet' && typeDoc.kind === 'other', 'the type\'s document is listed, marked fromType', docs);
  const refused = await call('document_remove', { guid: g, relation: typeDoc?.relation || 'x' });
  ok(code(refused) === 'conflict', 'document_remove refuses a type\'s link', refused);
  ok(code(await call('document_remove', { guid: guidOf(ed, b), relation: r.relation || 'x' })) === 'not_found', 'and another element\'s link');

  const before = text(ed), m = ed.changes.length;
  const pv = await call('document_remove', { guid: g, relation: r.relation || 'x', preview: true });
  ok(pv.preview === true && ed.changes.length === m && (await list())?.length === 3, 'preview: nothing removed', pv);
  const x = await call('document_remove', { guid: g, relation: r.relation || 'x' });
  ok(x.removed === true && x.title === 'Panel manual' && (await list())?.length === 2 && !linked(ed, 'panel-manual') && ed.changes.length === m + 1, 'document_remove: the link and its reference gone, one step', x);
  ed.undo();
  ok((await list())?.length === 3 && linked(ed, 'panel-manual') && text(ed).split('\n').length === before.split('\n').length, 'undo: back');

  // attach, remove, undo both, redo both
  const y = await call('document_add', { guid: g, location: 'Manuals/redo.pdf' });
  await call('document_remove', { guid: g, relation: y.relation || 'x' });
  ed.undo(); ed.undo(); ed.redo();
  ok((await list())?.some((d) => d.relation === y.relation), 'a redone link keeps its GlobalId');
  let why = null; try { ed.redo(); } catch (e) { why = e.message; }
  ok(!why && !(await list())?.some((d) => d.location === 'Manuals/redo.pdf'), 'so the removal after it redoes too', why);

  const again = await open(ed.save()), h2 = host(again);
  const d2 = (await h2.call('documents_list', { guid: g })).documents;
  ok(d2?.length === 3 && d2.some((d) => d.kind === 'photo') && !dangling(text(again)).length, 'saved and opened again: the links read from the file', d2);
});

await section('another program\'s document: only the link goes', async () => {
  const ed = await open(house), { call } = host(ed);
  const a = wallsOf(ed)[0], g = guidOf(ed, a), org = ids(ed.api, ed.mid, 'IFCORGANIZATION')[0];
  setup(ed, (w) => {
    const info = w.make('IFCDOCUMENTINFORMATION', w.T('IFCIDENTIFIER', 'D-1'), w.L('Maker manual'), null, null, null, null, null, null, w.H(org), null, null, null, null, null, null, null, null);
    const ref = w.make('IFCDOCUMENTREFERENCE', w.T('IFCURIREFERENCE', 'https://example.com/d1.pdf'), null, w.L('D-1'), null, w.H(info));
    w.make('IFCRELASSOCIATESDOCUMENT', w.guid(), w.ownerHistory(), null, null, [w.H(a)], w.H(ref));
  });
  const rel = (await call('documents_list', { guid: g })).documents?.[0]?.relation;
  await call('document_remove', { guid: g, relation: rel || 'x' });
  const s = text(ed);
  ok((await call('documents_list', { guid: g })).documents?.length === 0, 'the link is gone');
  ok(!linked(ed, 'd1.pdf') && s.includes("IFCDOCUMENTINFORMATION('D-1'") && ids(ed.api, ed.mid, 'IFCORGANIZATION').includes(org), 'the reference no line names goes, its document information and the organization that owns it stay');
  ok(!dangling(s).length, 'no broken reference in the saved file', dangling(s));
  const VL = await app('vault/vault-links.js');
  ok(!VL.indexLinks('model.ifc', ed.save()).uses.some((u) => u.ref.includes('d1.pdf')), 'the vault no longer lists it among the file\'s links');

  // a reference that another line names stays
  const two = await open(house), h = host(two), w0 = wallsOf(two)[0], o = ids(two.api, two.mid, 'IFCORGANIZATION')[0];
  setup(two, (w) => {
    const ref = w.make('IFCDOCUMENTREFERENCE', w.T('IFCURIREFERENCE', 'https://example.com/d3.pdf'), null, w.L('D-3'), null, null);
    w.make('IFCRELASSOCIATESDOCUMENT', w.guid(), w.ownerHistory(), null, null, [w.H(w0)], w.H(ref));
    w.make('IFCEXTERNALREFERENCERELATIONSHIP', null, null, w.H(ref), [w.H(o)]);
  });
  const theirs = (await h.call('documents_list', { guid: guidOf(two, w0) })).documents?.[0]?.relation;
  await h.call('document_remove', { guid: guidOf(two, w0), relation: theirs || 'x' });
  ok((await h.call('documents_list', { guid: guidOf(two, w0) })).total === 0 && linked(two, 'd3.pdf') && !dangling(text(two)).length, 'a reference another line names stays', dangling(text(two)));
});

const IFC2X3 = `ISO-10303-21;
HEADER;FILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');FILE_NAME('a.ifc','2026-12-26T12:00:00',(''),(''),'test','test','');FILE_SCHEMA(('IFC2X3'));ENDSEC;
DATA;
#1=IFCPERSON($,$,'',$,$,$,$,$);
#2=IFCORGANIZATION($,'Test',$,$,$);
#3=IFCPERSONANDORGANIZATION(#1,#2,$);
#4=IFCAPPLICATION(#2,'1','Test','Test');
#5=IFCOWNERHISTORY(#3,#4,$,.ADDED.,$,$,$,0);
#6=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#7=IFCUNITASSIGNMENT((#6));
#8=IFCCARTESIANPOINT((0.,0.,0.));
#9=IFCAXIS2PLACEMENT3D(#8,$,$);
#10=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#9,$);
#11=IFCPROJECT('0YvctVUKr0kugbFTf53O9L',#5,'P',$,$,$,$,(#10),#7);
#12=IFCLOCALPLACEMENT($,#9);
#13=IFCSITE('1YvctVUKr0kugbFTf53O9L',#5,'Site',$,$,#12,$,$,.ELEMENT.,$,$,$,$,$);
#14=IFCBUILDING('2YvctVUKr0kugbFTf53O9L',#5,'B',$,$,#12,$,$,.ELEMENT.,$,$,$);
#15=IFCBUILDINGSTOREY('3YvctVUKr0kugbFTf53O9L',#5,'Ground',$,$,#12,$,$,.ELEMENT.,0.);
#16=IFCRELAGGREGATES('4YvctVUKr0kugbFTf53O9L',#5,$,$,#11,(#13));
#17=IFCRELAGGREGATES('5YvctVUKr0kugbFTf53O9L',#5,$,$,#13,(#14));
#18=IFCRELAGGREGATES('6YvctVUKr0kugbFTf53O9L',#5,$,$,#14,(#15));
#19=IFCFURNISHINGELEMENT('7YvctVUKr0kugbFTf53O9L',#5,'Boiler B-1',$,$,#12,$,'B-1');
#20=IFCRELCONTAINEDINSPATIALSTRUCTURE('8YvctVUKr0kugbFTf53O9L',#5,$,$,(#19),#15);
ENDSEC;
END-ISO-10303-21;
`;

await section('IFC2X3', async () => {
  const ed = await open(enc(IFC2X3)), { call } = host(ed), g = '7YvctVUKr0kugbFTf53O9L';
  const r = await call('property_add', { guid: g, set: 'Pset_ManufacturerTypeInformation', property: 'Manufacturer', value: 'Boilers Ltd' });
  ok(r.newSet === true && /IFCPROPERTYSET\('[^']+',#5,'Pset_ManufacturerTypeInformation',\$,\(#\d+\)\)/.test(text(ed)), 'property_add: a set with the file\'s owner history', r);
  const d = await call('document_add', { guid: g, location: 'Certificates/gas-2026.pdf', title: 'Gas certificate', kind: 'certificate' });
  ok(d.added && /IFCDOCUMENTREFERENCE\('Certificates\/gas-2026\.pdf',\$,'Gas certificate'\)/.test(text(ed)), 'document_add: IfcDocumentReference (Location, Name)', d);
  const again = await open(ed.save()), l = (await host(again).call('documents_list', { guid: g })).documents;
  ok(l?.length === 1 && l[0].kind === 'certificate' && l[0].title === 'Gas certificate' && !dangling(text(again)).length, 'saved and opened again: the kind kept on the link', l);
  await call('document_remove', { guid: g, relation: d.relation || 'x' });
  ok(!linked(ed, 'gas-2026'), 'document_remove');
});

await section('the headless core (command line and MCP server): its IFC session and ifc_batch', async () => {
  // tools.mjs itself also needs the CadCraft app, which this repository does not have: its BimCraft parts are used as it uses them
  const headless = (f) => import(pathToFileURL(path.join(ROOT, 'tools/cli/headless', f)).href);
  const { IfcSession } = await headless('ifc.mjs');
  const { bimExtras } = await headless('bim-more.mjs');
  const { load } = await headless('apps.mjs');
  const BIM = await load('bimcraft', 'agents.js');
  const s = await IfcSession.open(house, 'house.ifc');
  await s.editor();
  const bimEnv = (x) => ({ ed: () => x.ed, apply: withUnverified((label, op) => x.apply(label, op)) });
  const extras = [];
  bimExtras({ T: (tool) => extras.push(tool), all: () => extras, env: { undoPrefix: 'Assistant: ' }, get: () => ({ s }), S: { doc: { type: 'string', maxLength: 16 } }, obj: (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false }), BIM, bimEnv, load });
  const batch = extras.find((x) => x.name === 'ifc_batch');
  ok(NAMES.filter((n) => n !== 'documents_list').every((n) => batch.inputSchema.properties.steps.items.properties.tool.description.includes(n)), 'ifc_batch names the three edit tools');
  const one = (name, args) => BIM.modelTools(bimEnv(s)).find((x) => x.name === name)?.run(args);
  const wall = wallsOf(s.ed)[1], g = guidOf(s.ed, wall);
  const steps = [{ tool: 'property_add', args: { guid: g, set: 'Pset_ManufacturerTypeInformation', property: 'Manufacturer', value: 'Acme' } }, { tool: 'document_add', args: { guid: g, location: 'Manuals/w.pdf', kind: 'manual' } }];
  const dry = await batch.run({ doc: 'd1', steps, dry_run: true });
  ok(dry.counts?.changed === 1 && !dry.refused?.length && s.ed.changes.length === 0, 'dry run: the wall would change, nothing refused, nothing changed', dry);
  const real = await batch.run({ doc: 'd1', steps });
  ok(real.undoSteps === 1 && real.steps[1].result.added === true && s.ed.changes.length === 1, 'the batch is one undo step', real);
  const saved = await open(await s.save()), id = productIds(saved).get(g);
  ok(setNamed(saved, id, 'Pset_ManufacturerTypeInformation')?.props[0].value === 'Acme' && (await host(saved).call('documents_list', { guid: g })).total === 1, 'saved and opened again: the property and the link');
  await s.undo(1);
  ok(!setNamed(s.ed, wall, 'Pset_ManufacturerTypeInformation') && (await one('documents_list', { guid: g })).total === 0, 'one undo takes the batch back');
  s.ed.redo();
  ok(setNamed(s.ed, wall, 'Pset_ManufacturerTypeInformation')?.props[0].value === 'Acme' && (await one('documents_list', { guid: g })).total === 1, 'one redo puts it back');
});

await section('assets-bim.js: what the Assets panel does too', async () => {
  const ed = await open(house), a = wallsOf(ed)[0], g = guidOf(ed, a);
  const rel = () => ids(ed.api, ed.mid, 'IFCRELASSOCIATESDOCUMENT').map((r) => val(ed.api.GetLine(ed.mid, r, false).GlobalId));
  ed.modelChange(A.addDocOp(g, { location: 'Manuals/p.pdf' }));
  const first = rel()[0];
  ed.modelChange(A.removeDocOp(g, first));
  ed.undo(); ed.undo(); ed.redo();
  ok(rel()[0] === first, 'a redone link keeps its GlobalId', [rel()[0], first]);
  let why = null; try { ed.redo(); } catch (e) { why = e.message; }
  ok(!why && rel().length === 0, 'redoing its removal works', why);

  // another program's reference whose document information is owned by the file's organization
  const other = await open(house), org = ids(other.api, other.mid, 'IFCORGANIZATION')[0];
  setup(other, (w) => {
    const info = w.make('IFCDOCUMENTINFORMATION', w.T('IFCIDENTIFIER', 'D-2'), w.L('Maker manual'), null, null, null, null, null, null, w.H(org), null, null, null, null, null, null, null, null);
    const ref = w.make('IFCDOCUMENTREFERENCE', w.T('IFCURIREFERENCE', 'https://example.com/d2.pdf'), null, w.L('D-2'), null, w.H(info));
    w.make('IFCRELASSOCIATESDOCUMENT', w.guid(), w.ownerHistory(), null, null, [w.H(a)], w.H(ref));
  });
  const theirs = val(other.api.GetLine(other.mid, ids(other.api, other.mid, 'IFCRELASSOCIATESDOCUMENT')[0], false).GlobalId);
  other.modelChange(A.removeDocOp(g, theirs));
  const left = text(other);
  ok(!ids(other.api, other.mid, 'IFCRELASSOCIATESDOCUMENT').length && ids(other.api, other.mid, 'IFCORGANIZATION').includes(org) && !dangling(left).length, 'removing another program\'s link leaves the rest of the file whole', dangling(left));

  // many assets read back (a COBie spreadsheet): a redone link keeps its GlobalId too
  const imp = await open(house), gi = guidOf(imp, wallsOf(imp)[0]);
  const rels = () => ids(imp.api, imp.mid, 'IFCRELASSOCIATESDOCUMENT').map((r) => val(imp.api.GetLine(imp.mid, r, false).GlobalId));
  imp.modelChange(A.importOp([{ guid: gi, docs: [{ title: 'From COBie', location: 'Manuals/cobie.pdf', kind: 'manual' }] }]));
  const made = rels()[0];
  imp.modelChange(A.removeDocOp(gi, made));
  imp.undo(); imp.undo(); imp.redo();
  const redone = rels()[0];
  let stopped = null; try { imp.redo(); } catch (e) { stopped = e.key || e.message; }
  ok(redone === made && !stopped && rels().length === 0, 'importOp: import, remove, undo both, redo both', [made, redone, stopped]);
});

await section('a placed picture\'s own link to its bytes is not a document', async () => {
  const P = await app('model-picture.js');
  const ed = await open(house), { call } = host(ed);
  const png = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
  const g = ed.modelChange(P.addPicture({ storey: guidOf(ed, ids(ed.api, ed.mid, 'IFCBUILDINGSTOREY')[0]), bytes: png, name: 'survey.png' })).guid;
  const writer = () => new ModelWriter(ed.W, ed.api, ed.mid);
  const kept = () => P.readPictures(writer()).every((p) => !p.lost && p.hasData) && P.bundleFiles(writer()).length === 1;
  ok(kept(), 'the picture is placed, with its bytes');
  const l = await call('documents_list', { guid: g });
  ok(l.total === 0, 'documents_list does not show the link', l);
  const id = productIds(ed).get(g), own = ids(ed.api, ed.mid, 'IFCRELASSOCIATESDOCUMENT').map((r) => ed.api.GetLine(ed.mid, r, false)).find((r) => r.RelatedObjects.some((h) => h.value === id));
  ok(code(await call('document_remove', { guid: g, relation: val(own?.GlobalId) || 'x' })) === 'not_found' && kept(), 'nor does document_remove take it off by its GlobalId');
  const d = await call('document_add', { guid: g, location: 'Notes/site.pdf' });
  const tab = A.readAssets(ed.W, ed.api, ed.mid).find((x) => x.guid === g);
  ok(d.added && tab?.docs.length === 1 && tab.docs[0].location === 'Notes/site.pdf', 'the Assets tab does not offer it either', tab?.docs);
  await call('document_remove', { guid: g, relation: d.relation || 'x' });
  ok(kept(), 'the picture keeps its bytes');
});

await section('the properties the Assets tab keeps are typed as it writes them', async () => {
  const ed = await open(house), { call } = host(ed), [a, b] = wallsOf(ed), g = guidOf(ed, a);
  const add = (set, property, value, guid = g) => call('property_add', { guid, set, property, value });
  const life = await add('pset_servicelife', 'servicelifeduration', 10);
  ok(life.set === 'Pset_ServiceLife' && life.property === 'ServiceLifeDuration' && life.type === 'IfcDuration' && life.value === 'P10Y', 'a service life in years is an IfcDuration, under the standard spelling', life);
  await add('Pset_ManufacturerOccurrence', 'SerialNumber', 12345);
  await add('Pset_Warranty', 'WarrantyEndDate', '2030-12-31');
  const day = await add('Pset_Warranty', 'WarrantyStartDate', '31/12/2030');
  ok(code(day) === 'invalid_argument' && day.error.message.includes('year-month-day'), 'a date written another way is refused, naming the form', day);
  const long = await add('Pset_ServiceLife', 'ServiceLifeDuration', 'ten years', guidOf(ed, b));
  ok(code(long) === 'invalid_argument' && long.error.message.includes('number of years'), 'a service life that is not a number of years is refused', long);
  const d = A.readAssets(ed.W, ed.api, ed.mid).find((x) => x.guid === g)?.data;
  ok(d?.life === '10' && d.serial === '12345' && d.warrantyEnd === '2030-12-31', 'the Assets tab reads them back', d);
  const s = text(ed);
  ok(s.includes("IFCDURATION('P10Y')") && s.includes("IFCIDENTIFIER('12345')") && s.includes("IFCDATE('2030-12-31')"), 'written with the tab\'s IFC types');
  const old = await open(enc(IFC2X3)), h = host(old), g3 = '7YvctVUKr0kugbFTf53O9L';
  const r3 = await h.call('property_add', { guid: g3, set: 'Pset_ServiceLife', property: 'ServiceLifeDuration', value: 'P10Y' });
  const r4 = await h.call('property_add', { guid: g3, set: 'Pset_Warranty', property: 'WarrantyEndDate', value: '2030-12-31' });
  ok(r3.type === 'IfcTimeMeasure' && r3.value === 315576000 && r4.type === 'IfcLabel', 'IFC2X3: a service life in seconds, a date as a label', [r3, r4]);
});

await section('a file that spells a set or a line of the Assets tab otherwise', async () => {
  const ed = await open(house), { call } = host(ed), typed = wallsOf(ed).find((w) => typeIdOf(ed, w)), [a, b] = wallsOf(ed).filter((w) => w !== typed);
  const line = (w, name, value) => w.H(w.make('IFCPROPERTYSINGLEVALUE', w.T('IFCIDENTIFIER', name), null, value === null ? null : w.T('IFCLABEL', value), null));
  const pset = (w, name, ...lines) => w.make('IFCPROPERTYSET', w.guid(), w.ownerHistory(), w.L(name), null, lines);
  setup(ed, (w) => {
    w.relate(a, pset(w, 'PSet_ManufacturerTypeInformation', line(w, 'ModelReference', 'R1')));
    w.relate(b, pset(w, 'Pset_ManufacturerTypeInformation', line(w, 'modellabel', null)));
    const ty = typeIdOf(ed, typed), set = pset(w, 'PSet_ManufacturerTypeInformation', line(w, 'ModelReference', 'T1')), t = w.touch(ty);
    t.HasPropertySets = [...(t.HasPropertySets || []), w.H(set)];
    w.write(t);
  });
  const add = (id, property, value) => call('property_add', { guid: guidOf(ed, id), set: 'Pset_ManufacturerTypeInformation', property, value });
  const tab = (id) => A.readAssets(ed.W, ed.api, ed.mid).find((x) => x.id === id)?.data;
  const r = await add(a, 'Manufacturer', 'Acme');
  ok(r.set === 'Pset_ManufacturerTypeInformation' && r.newSet === true && tab(a)?.maker === 'Acme', 'a set spelled PSet_: the value goes where the tab reads it, as the tab writes it', [r, tab(a)]);
  const s = await add(b, 'ModelLabel', 'M7');
  ok(s.property === 'ModelLabel' && s.newSet === false && tab(b)?.model === 'M7', 'an empty line spelled otherwise: the tab\'s spelling is written beside it', [s, tab(b)]);
  const u = await add(typed, 'Manufacturer', 'Acme');
  ok(u.set === 'Pset_ManufacturerTypeInformation' && tab(typed)?.maker === 'Acme', 'a type\'s set spelled PSet_ does not name the new set', [u, tab(typed)]);
  const dup = await add(a, 'ModelReference', 'R2');
  ok(code(dup) === 'conflict', 'a value under the other spelling still counts as there', dup);
});

await section('values and set names that are refused', async () => {
  const ed = await open(house), { call } = host(ed), g = guidOf(ed, wallsOf(ed)[0]);
  const add = (property, value, valueType, set = 'Pset_Data') => call('property_add', { guid: g, set, property, value, ...(valueType ? { valueType } : {}) });
  const yes = await add('Flag', 'maybe', 'boolean'), num = await add('Size', 'ten', 'real');
  ok(code(yes) === 'invalid_argument' && yes.error.message === 'Use Yes or No.', 'not true or false: says so', yes);
  ok(code(num) === 'invalid_argument' && num.error.message === 'Use a number.', 'not a number: says so', num);
  await add('Flag', true);
  const set = await call('element_set', { guid: g, set: 'Pset_Data', property: 'Flag', value: 'maybe' });
  ok(set.error?.message === 'Use Yes or No.', 'element_set says it too (both failed with a ReferenceError)', set);
  for (const [i, v] of [1e21, '9007199254740993', '0x1F', '1e3'].entries()) {
    const r = await add('Big' + i, v, 'integer');
    ok(code(r) === 'invalid_argument' && r.error.message.includes('plain digits'), 'integer refused: ' + JSON.stringify(v), r);
  }
  const max = await add('Max', 9007199254740991, 'integer'), neg = await add('Neg', '-5.0', 'integer');
  ok(max.value === 9007199254740991 && neg.value === -5 && text(ed).includes('IFCINTEGER(9007199254740991)') && text(ed).includes('IFCINTEGER(-5)'), 'the largest exact integer and a negative one are written', [max, neg]);
  const n = ed.changes.length;
  for (const name of ['CadCraft Verification', 'CadCraftVerification', 'CadCraft-Verification', 'cadcraft.verification', '\u200BCadCraft_Verification', 'CadCraft\u00A0Verification']) {
    const r = await add('State', 'checked', null, name);
    ok(code(r) === 'invalid_argument' && r.error.message.includes('CadCraft_'), 'refused: set ' + JSON.stringify(name), r);
  }
  ok(code(await add('Blank', '\u0001')) === 'invalid_argument' && ed.changes.length === n, 'refused: nothing but control characters');
  ok((await add('State', 'x', null, 'Pset_CadCraftNotes')).newSet === true, 'a set that only mentions CadCraft is not BimCraft\'s');
});

/** An IfcRelDefinesByProperties that names its set through a list (IFC4 IfcPropertySetDefinitionSet). */
const listed = (w, wall, ps) => {
  const rid = w.make('IFCRELDEFINESBYPROPERTIES', w.guid(), w.ownerHistory(), null, null, [w.H(wall)], w.H(ps));
  const f = w.api.file(w.mid), p = f.params(rid).slice();
  p[5] = { typed: 'IFCPROPERTYSETDEFINITIONSET', value: [{ ref: ps }] };
  f.set(rid, 'IFCRELDEFINESBYPROPERTIES', p);
};

await section('a set named through a list of sets', async () => {
  const ed = await open(house), { call } = host(ed), [a, b] = wallsOf(ed);
  let ps = 0;
  setup(ed, (w) => { ps = w.pset('Pset_Shared', [['Maker', 'IFCLABEL', 'Acme']]); w.relate(a, ps); listed(w, b, ps); });
  const r = await call('property_add', { guid: guidOf(ed, a), set: 'Pset_Shared', property: 'Model', value: 'M-1' });
  ok(r.copiedSet === true && ed.api.GetLine(ed.mid, ps, false).HasProperties.length === 1 && !dangling(text(ed)).length, 'shared with a wall through a list: this wall gets its own copy, the other\'s is unchanged', r);
  const dup = await call('property_add', { guid: guidOf(ed, b), set: 'Pset_Shared', property: 'Maker', value: 'Other' });
  ok(code(dup) === 'conflict', 'the element\'s own listed set is read: its value is not added a second time', dup);
  const more = await call('property_add', { guid: guidOf(ed, b), set: 'Pset_Shared', property: 'Model', value: 'M-2' });
  ok(more.newSet === false && more.copiedSet === false && ed.api.GetLine(ed.mid, ps, false).HasProperties.length === 2, 'and a missing one goes into it', more);

  const two = await open(house), h = host(two), [c, e] = wallsOf(two);
  setup(two, (w) => { const s = w.pset('Pset_Shared', [['Maker', 'IFCLABEL', 'Acme']]); listed(w, c, s); w.relate(e, s); });
  const before = two.changes.length, no = await h.call('property_add', { guid: guidOf(two, c), set: 'Pset_Shared', property: 'Model', value: 'M-1' });
  ok(code(no) === 'failed' && no.error.message.includes('list of sets') && two.changes.length === before, 'a shared set tied to this wall by a list is refused, nothing changed', no);
});

await section('a file that gives two elements, or two links, one GlobalId', async () => {
  const ed = await open(house), { call } = host(ed), [a, b] = wallsOf(ed), g = guidOf(ed, a);
  setup(ed, (w) => { const l = w.touch(b); l.GlobalId = w.T('IFCGLOBALLYUNIQUEID', g); w.write(l); });
  const one = await call('document_add', { guid: g, location: 'Manuals/two.pdf' });
  const two = await call('document_add', { guid: g, location: 'Manuals/two.pdf' });
  ok(one.added === true && !!one.relation && two.added === false, 'document_add links the element documents_list reads, once', [one, two]);
  const off = await call('document_remove', { guid: g, relation: one.relation || 'x' });
  ok(off.removed === true && (await call('documents_list', { guid: g })).total === 0, 'and document_remove takes it off that one', off);

  const ed2 = await open(house), h = host(ed2), [x, y] = wallsOf(ed2), same = '1234567890123456789012';
  setup(ed2, (w) => {
    for (const [el, loc] of [[x, 'x.pdf'], [y, 'y.pdf']]) {
      const ref = w.make('IFCDOCUMENTREFERENCE', w.T('IFCURIREFERENCE', loc), null, w.L(loc), null, null);
      w.make('IFCRELASSOCIATESDOCUMENT', same, w.ownerHistory(), w.L(A.DOC_REL), null, [w.H(el)], w.H(ref));
    }
  });
  const gone = await h.call('document_remove', { guid: guidOf(ed2, y), relation: same });
  const left = async (wall) => (await h.call('documents_list', { guid: guidOf(ed2, wall) })).total;
  ok(gone.removed === true && (await left(y)) === 0 && (await left(x)) === 1, 'two links with one GlobalId: the one on this element goes, the other stays', gone);
});

await section('copied sets, and lines the tools must not miss', async () => {
  const ed = await open(house), { call } = host(ed), [a, b] = wallsOf(ed), type = typeIdOf(ed, a);
  const single = (w, name, value) => w.H(w.make('IFCPROPERTYSINGLEVALUE', w.T('IFCIDENTIFIER', name), null, value === null ? null : w.T('IFCLABEL', value), null));
  const pset = (w, name, props) => w.make('IFCPROPERTYSET', w.guid(), w.ownerHistory(), w.L(name), null, props);
  const both = (w, def) => w.make('IFCRELDEFINESBYPROPERTIES', w.guid(), w.ownerHistory(), null, null, [w.H(a), w.H(b)], w.H(def));
  setup(ed, (w) => {
    const bin = single(w, 'Bin', 'x'), f = w.api.file(w.mid), p = f.params(bin.value).slice();
    p[2] = { typed: 'IFCBINARY', value: { bin: '0AF' } };
    f.set(bin.value, 'IFCPROPERTYSINGLEVALUE', p);
    both(w, pset(w, 'Pset_Bin', [bin]));
    both(w, pset(w, 'Pset_Gap', [single(w, 'Maker', 'Acme'), w.H(999999)]));
    w.relate(a, pset(w, 'Pset_Case', [single(w, 'Model', null), single(w, 'model', 'Real value')]));
    const l = w.touch(type);
    l.HasPropertySets = [...(l.HasPropertySets || []), w.H(pset(w, 'Pset_Own', [single(w, 'Maker', 'TypeCo')]))];
    w.write(l);
    w.relate(a, pset(w, 'Pset_Own', [single(w, 'Maker', null)]));
  });
  const g = guidOf(ed, a), add = (set, property, value) => call('property_add', { guid: g, set, property, value });
  const copy = await add('Pset_Bin', 'Note', 'x');
  ok(copy.copiedSet === true && text(ed).split('\n').filter((l) => l.includes('IFCBINARY("0AF")')).length === 2, 'the copy of a shared set keeps an IfcBinary value', copy);
  const gap = await add('Pset_Gap', 'Note', 'x');
  ok(gap.copiedSet === true && JSON.stringify(setNamed(ed, a, 'Pset_Gap')?.props.map((p) => p.name)) === '["Maker","Note"]', 'a shared set that names a line the file lacks is copied without it', gap);
  const twin = await add('Pset_Case', 'MODEL', 'Guess');
  ok(code(twin) === 'conflict' && !text(ed).includes('Guess'), 'two lines that differ in letter case: any value counts', twin);
  const own = await add('Pset_Own', 'Maker', 'OwnCo');
  ok(own.newSet === false && setNamed(ed, a, 'Pset_Own')?.props[0].value === 'OwnCo', 'the element\'s own line with no value is filled, over the type\'s value', own);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
