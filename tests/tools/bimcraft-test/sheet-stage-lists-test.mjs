/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-stage-lists-test.mjs: MW.1300 sets by stage and discipline, the list of sheets a stage should have, and Make the missing sheets:
 *   node bin/test-bimcraft.mjs --sheet-stage-lists
 */
import path from 'node:path';

export async function sheetStageListsMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (c, m, d = '') => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && d !== '' ? ' ' + JSON.stringify(d) : '')); };
  const S = await import(path.join(APP, 'sheet-sets.js'));
  const L = await import(path.join(APP, 'sheet-stage-lists.js'));
  const V = await import(path.join(APP, 'view-schemes.js'));
  const VM = await import(path.join(APP, 'views-model.js'));
  console.log('== MW.1300 sets by stage and discipline, stage sheet lists');
  const sheets = [1, 2, 3].map((n) => ({ id: 'sheet-' + n, number: 'A-10' + n, title: ['Ground floor plan', 'Wall build-ups', 'Roof plan'][n - 1] }));
  const props = { 'sheet:sheet-1': { stage: 'Permit', discipline: 'Architectural' }, 'sheet:sheet-2': { stage: ' permit ', discipline: 'architectural' }, 'sheet:sheet-3': { stage: 'Permit', discipline: 'Structure' } };
  // rule sets
  const old = [{ id: 'set-1', name: 'Old', sheets: ['sheet-2', 'sheet-1'], out: 'pdf-each', naming: '{number}' }];
  ok(JSON.stringify(S.cleanSets(old)) === JSON.stringify(old), 'a set of today reads and writes byte-equal');
  let sets = S.changeSet(S.addSet([], 'Permit set').sets, 'set-1', { rule: { stage: 'Permit', disciplines: ['Architectural'] } });
  const nums = (list) => list.map((s) => s.number).join();
  ok(nums(S.sheetsOf(sets[0], sheets, props)) === 'A-101,A-102', 'rule: stage and discipline, case and outer spaces ignored, in the order given', nums(S.sheetsOf(sets[0], sheets, props)));
  ok(S.sheetsOf(S.cleanSet({ ...sets[0], rule: { stage: 'Permit', disciplines: [] } }), sheets, props).length === 3, 'an empty discipline list means any');
  ok(S.sheetsOf(S.cleanSet({ ...sets[0], rule: { stage: '', disciplines: [] } }), sheets, props).length === 0, 'no stage: nothing');
  ok(S.sheetsOf(sets[0], [{ number: 'A-101' }], props).length === 0, 'a sheet made from the model (no id) is never in a rule set');
  ok(nums(S.sheetsOf(sets[0], sheets, { ...props, 'sheet:sheet-3': { stage: 'Permit', discipline: 'Architectural' } })) === 'A-101,A-102,A-103', 'a retagged sheet joins');
  ok(S.cleanRule({ stage: 'x'.repeat(90), disciplines: Array.from({ length: 20 }, (_, i) => 'd' + i) }).disciplines.length === 12 && S.cleanRule({ stage: 'x'.repeat(90) }).stage.length === 60, 'rule limits');
  const off = S.ruleOff(sets, 'set-1', sheets, props)[0];
  ok(!off.rule && off.sheets.join() === 'sheet-1,sheet-2', 'rule off: the set keeps the sheets of that moment', off);
  // lists
  ok(L.readyList('Permit').length === 9 && L.readyList('CONCEPT').length === 4 && L.readyList('Construction').length === 12 && L.readyList('Tender').length === 0, 'ready lists: three stages, others empty');
  ok(L.readyList('Permit', { discipline: 'Architectural' }).every((l) => l.discipline === 'Architectural'), 'one discipline for every line');
  const cleaned = L.cleanStageLists([{ stage: 'Permit', lines: [{ title: ' Site  plan ', kind: 'bogus', pick: 'x' }, { title: '' }, ...Array.from({ length: 70 }, () => ({ title: 'a' }))] }, { stage: 'permit', lines: [] }, { stage: '' }, ...Array.from({ length: 30 }, (_, i) => ({ stage: 's' + i }))]);
  ok(cleaned.length === 20 && cleaned[0].lines.length === 60 && cleaned[0].lines[0].title === 'Site plan' && cleaned[0].lines[0].kind === 'other' && !cleaned[0].lines[0].pick, 'lists cleaned: 20 stages, 60 lines, no doubles, no bad kind or pick');
  ok(L.holds('Ground floor plan', 'Floor plans') && L.holds('Wall build-ups', 'wall build-up') && !L.holds('Roof plan', 'Floor plans'), 'a title holds the words');
  const lines = [{ title: 'Floor plans', discipline: 'Architectural', kind: 'plan' }, { title: 'Site plan', discipline: 'Architectural', kind: 'other' }, { title: 'Sections', discipline: 'Architectural', kind: 'section', pick: 'sheet-3' }];
  const m = L.match(lines, 'Permit', sheets, props);
  ok(m[0].sheets.map((s) => s.id).join() === 'sheet-1' && m[1].sheets.length === 0 && m[2].sheets[0].id === 'sheet-3', 'there or missing: by words, and by pick', m.map((x) => x.sheets.length));
  const input = { plans: [{ ref: 'g1', title: 'Level 1 plan' }, { ref: 'g2', title: 'Level 2 plan' }], elevations: ['n', 's', 'e', 'w'].map((ref) => ({ ref, view: { bounds: {} } })), sections: [], schedules: [] };
  const made = L.toMake(L.match(L.readyList('Permit'), 'Permit', [], {}), input);
  ok(made.map((x) => x.title).join('|') === 'Site plan|Floor plans - Level 1 plan|Floor plans - Level 2 plan|Roof plan|Elevations 1|Elevations 2|Sections|Notes|Schedules|Building data|Build-ups', 'make: a plan a level, two elevations a sheet', made.map((x) => x.title));
  ok(made.filter((x) => x.empty).map((x) => x.title).join() === 'Site plan,Roof plan,Sections,Schedules,Building data,Build-ups' && made.find((x) => x.title === 'Notes').notes, 'empty: what the model has nothing for; notes are a notes entry', made.filter((x) => x.empty).map((x) => x.title));
  // MW.1507: the drawn kinds
  const full = { plans: input.plans, elevations: [], sections: [], sites: [{ ref: 'S' }], roofplans: [{ ref: 'project' }], rcps: [{ ref: 'g1', title: 'Level 1 ceiling plan' }, { ref: 'g2', title: 'Level 2 ceiling plan' }], ceilingLevels: ['g2'],
    rooms: [{ id: 'r1', name: '1 Kitchen', use: '' }, { id: 'r2', name: '2 Living', use: 'Living' }, { id: 'r3', name: '3', use: 'Bathroom' }], buildups: [{ ref: 'wall:a' }, { ref: 'floor:b' }], draftings: [{ ref: 'd1' }],
    schedules: [{ ref: 'walls', rows: [1] }, { ref: 'f06-assemblies:0', document: {} }, { ref: 'buildup-floors', rows: [1], placeOnly: true }, { ref: 'bdata-levels', rows: [1], placeOnly: true }] };
  const C = L.toMake(L.match(L.readyList('Construction'), 'Construction', [], {}), full), of = (k) => C.filter((x) => x.kind === k), refs = (k) => of(k).flatMap((x) => x.views.map((v) => v.ref)).join();
  ok(refs('site') === 'S' && refs('roofplan') === 'project' && refs('rcp') === 'g2', 'site, roof, and a ceiling plan only where there is a ceiling', [refs('site'), refs('roofplan'), refs('rcp')]);
  ok(refs('rooms') === 'room:r1,room:r3' && of('rooms')[0].rooms.length === 2, 'enlarged rooms: kitchens and bathrooms by use or name', refs('rooms'));
  ok(refs('details') === 'wall:a,floor:b,d1' && refs('bdata') === 'bdata-levels' && refs('buildups') === 'f06-assemblies:0,buildup-floors', 'details, building data, build-up tables', [refs('details'), refs('bdata'), refs('buildups')]);
  ok(refs('schedule') === 'walls', 'the Schedules line takes neither build-up pages nor building data', refs('schedule'));
  const line = L.cleanLine({ title: 'Enlarged rooms', kind: 'rooms', off: ['r1'], on: ['r2', 7] });
  ok(L.enlargedRooms(line, full.rooms).map((r) => r.id).join() === 'r2,r3', 'ticked and unticked rooms are kept on the line', line);
  const oldLines = [{ title: 'Site plan', discipline: 'Site', kind: 'other' }, { title: 'Ceiling plans', discipline: 'A', kind: 'other' }, { title: 'Survey', discipline: 'A', kind: 'other' }];
  ok(L.toMake(L.match(oldLines, 'Permit', [], {}), full).every((x) => x.empty || !x.views.length) && L.useDrawn(oldLines).map((l) => l.kind).join() === 'site,rcp,other', 'a list saved before makes empty sheets until "Use the drawn kinds"');
  ok(L.nextNumber('plan', ['A-101', 'a-102']) === 'A-103' && L.nextNumber('other', []) === 'A-501', 'numbers: the next free one of the series');
  // Make on a two-level model: one undo step
  const N = await import(path.join(APP, 'new-model.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const text = N.newBuilding({ name: 'Stages', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 's.ifc', now: new Date('2026-12-09T12:00:00Z') });
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, eng), w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  ed.modelChange(VM.saveSheet({ number: 'A-101', title: 'Mine', views: [] }));
  const before = VM.readSheets(w()).length;
  const lists = L.withList([], 'Permit', L.readyList('Permit'));
  const specs = L.toMake(L.match(L.readyList('Permit'), 'Permit', [], {}), { plans: input.plans });
  ed.modelChange(L.makeOp({ stage: 'Permit', lists, sheets: specs }));
  const after = VM.readSheets(w()), P = V.readSchemes(w()).props;
  ok(after.length === before + specs.length && new Set(after.map((s) => s.number)).size === after.length, 'the sheets are made, no number twice', after.map((s) => s.number));
  ok(after.filter((s) => s.id !== after.find((x) => x.title === 'Mine').id).every((s) => P['sheet:' + s.id]?.stage === 'Permit' && P['sheet:' + s.id]?.discipline), 'each made sheet is tagged');
  ok(L.match(L.readyList('Permit'), 'Permit', after, P).every((x) => x.sheets.length), 'every line is there afterwards');
  ok(L.readStageLists(w())[0].lines.length === 9, 'the list is kept');
  ed.modelChange(S.saveSetsOp(sets));
  ok(S.readSets(w())[0].rule.stage === 'Permit' && L.readStageLists(w()).length === 1, 'the rule and the list live side by side');
  ed.undo(); ed.undo();
  ok(VM.readSheets(w()).length === before && L.readStageLists(w()).length === 0 && !Object.keys(V.readSchemes(w()).props).length, 'one undo takes the sheets, tags and list back', [VM.readSheets(w()).length, L.readStageLists(w()).length]);
  // MW.1507: room callouts (made once, reused) and a new note set, in one undo step
  const lv = (await import(path.join(APP, 'model-levels.js'))).readLevels(w())[0].guid;
  const spec = [{ kind: 'rooms', title: 'Enlarged rooms', discipline: 'A', rooms: [{ id: 'r1', name: '1 Kitchen', level: lv, box: [0, 0, 3000, 2000] }], views: [{ kind: 'callout', ref: 'room:r1', x: 10, y: 10, ratio: 20 }] },
    { kind: 'notes', title: 'Notes', discipline: 'A', views: [], ownNotes: [{ set: 'new', columns: 3, x: 16, y: 200, width: 380 }], newNotes: 'General notes' }];
  const n0 = VM.readSheets(w()).length;
  ed.modelChange(L.makeOp({ stage: 'Permit', lists, sheets: spec }));
  const got = VM.readSheets(w()), cos = VM.readCallouts(w()), sets2 = VM.readNoteSets(w());
  ok(cos.length === 1 && cos[0].scale === 20 && got.some((s) => s.views[0]?.ref === cos[0].id) && got.find((s) => s.title === 'Notes').ownNotes[0].set === sets2[0]?.id, 'a callout per room and the empty note set, placed', [cos, sets2]);
  ed.modelChange(L.makeOp({ stage: 'Permit', lists, sheets: [spec[0]] }));
  ok(VM.readCallouts(w()).length === 1, "the room's callout is reused");
  ed.undo(); ed.undo();
  ok(VM.readSheets(w()).length === n0 && !VM.readCallouts(w()).length && !VM.readNoteSets(w()).length, 'one undo takes callouts and note set back too');
  // MW.1609: with the legend switch every made sheet that has views gets the symbol, line and hatch legend; without it, none
  const two = [spec[0], spec[1]], added = () => VM.readSheets(w()).slice(n0);
  ed.modelChange(L.makeOp({ stage: 'Permit', lists, sheets: two, legend: true }));
  const on = added();
  ok(on.length === 2 && on[0].symbolLegend?.lines === true && on[0].symbolLegend?.fills === true && !on[1].symbolLegend, 'legend switch on: written on sheets with views only', on.map((s) => s.symbolLegend));
  ed.undo();
  ed.modelChange(L.makeOp({ stage: 'Permit', lists, sheets: two }));
  ok(added().every((s) => !s.symbolLegend), 'legend switch off: no legend written');
  ed.undo();
  console.log(`\n${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
