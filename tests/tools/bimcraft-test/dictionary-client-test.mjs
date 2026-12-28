/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dictionary-client-test.mjs — MW.1463: the data dictionary lookup (classify/dictionary-client.js) against answers recorded once from the
 * live service (fixtures/dictionary-answers.json), and what Apply / Add its properties write into IFC4 and IFC2X3. No network, DOM-free:
 *   node bin/test-bimcraft.mjs --dictionary
 */
import fs from 'node:fs';
import path from 'node:path';

export async function dictionaryMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  let bad = 0, n = 0;
  const ok = (cond, label, detail = '') => { n++; if (!cond) bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) + ')' : '')); };
  const D = await import(path.join(APP, 'classify/dictionary-client.js'));
  const FX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/bimcraft-test/fixtures/dictionary-answers.json'), 'utf8'));

  console.log('== the client, recorded answers');
  const calls = [];
  const answer = (body, status = 200) => ({ ok: status < 400, status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
  const live = async (url) => {
    calls.push(url);
    const u = new URL(url), p = u.pathname;
    if (p === '/api/Dictionary/v1') return answer(FX.dictionaries);
    if (p === '/api/SearchInDictionary/v1') return answer(FX.search);
    if (p === '/api/Class/v1') return u.searchParams.get('Uri').endsWith('/Nope') ? answer(FX.notFound, 400) : answer(FX.class);
    if (p === '/api/Class/Properties/v1') return answer(FX.classProperties);
    if (p === '/api/Property/v5') return answer(FX.property);
    return answer('', 404);
  };
  const noSleep = async () => {};
  let on = false;
  const make = (fetch, extra = {}) => D.createDictionaryClient({ fetch, enabled: () => on, sleep: noSleep, ...extra });
  const c = make(live);
  const kindOf = async (fn) => { try { await fn(); return 'none'; } catch (e) { return e.kind || e.message; } };
  ok((await Promise.all([kindOf(() => c.dictionaries()), kindOf(() => c.search('https://x/y', 'wall')), kindOf(() => c.classDetail(FX.class.uri)), kindOf(() => c.property(FX.property.uri))])).every((k) => k === 'off') && calls.length === 0,
    'switch off: every lookup is refused and fetch is called zero times', calls);
  ok(D.dictionaryOn() === false, 'off to start (no stored setting)');
  on = true;
  const list = await c.dictionaries();
  ok(list.length === 2 && list.some((d) => d.name === 'IFC' && d.version === '4.3' && d.owner === 'buildingSMART International' && d.licence === 'CC BY-ND 4.0') && calls[0].startsWith('https://api.bsdd.buildingsmart.org/api/Dictionary/v1?'), 'dictionaries: name, version, owner, license, from the production address', list);
  const ifc = list.find((d) => d.name === 'IFC');
  const found = await c.search(ifc.uri, 'wall', { lang: 'EN' });
  ok(found.total === 4 && found.rows.some((r) => r.name === 'Wall' && r.code === 'IfcWall') && found.rows.every((r) => !/\[\[/.test(r.definition)), 'search: code, name, definition; wiki brackets are taken out', found.rows.map((r) => r.code));
  const cls = await c.classDetail(FX.class.uri);
  const status = cls.properties.find((p) => p.name === 'Status');
  ok(cls.code === 'IfcWall' && cls.name === 'Wall' && cls.properties.length === FX.classProperties.classProperties.length && status.set === 'Pset_WallCommon' && status.allowed.join() === 'DEMOLISH,EXISTING,NEW' && status.ifcType === 'IfcText', 'one class with its properties: set, data type, allowed values', cls.properties);
  const before = calls.length;
  await c.classDetail(FX.class.uri); await c.search(ifc.uri, 'wall', { lang: 'EN' });
  ok(calls.length === before, 'a second reading of the same thing comes from the session cache');
  ok((await c.property(FX.property.uri)).name === 'Fire Rating', 'one property');
  ok((await kindOf(() => c.classDetail(FX.class.uri.replace(/IfcWall$/, 'Nope')))) === 'notfound', 'an entry the service does not have: notfound');
  let tries = 0;
  const offline = make(async () => { tries++; throw new TypeError('Failed to fetch'); });
  ok((await kindOf(() => offline.dictionaries())) === 'offline' && tries === 2, 'no connection (or a refused page): offline, after one retry', tries);
  tries = 0;
  const slow = make(() => { tries++; return new Promise(() => {}); }, { timeoutMs: 20 });
  ok((await kindOf(() => slow.dictionaries())) === 'timeout' && tries === 2, 'no answer in time: timeout, after one retry', tries);
  tries = 0;
  const refuses = make(async () => { tries++; return answer({ message: 'No' }, 403); });
  ok((await kindOf(() => refuses.dictionaries())) === 'refused' && tries === 1, 'a refusal is not asked again');
  ok((await kindOf(() => make(async () => answer('')).dictionaries())) === 'refused', 'an empty 200 answer (how the service turns a page away) is a refusal');
  tries = 0;
  const busy = make(async () => (++tries === 1 ? answer({ error: 'Rate limit exceeded', message: 'Try again in 3 seconds.' }, 429) : answer(FX.dictionaries)));
  ok((await busy.dictionaries()).length === 2 && tries === 2, 'asked to wait: waits and asks once more');
  ok((await kindOf(() => make(async () => answer({ rows: [] })).dictionaries())) === 'shape' && (await kindOf(() => make(async () => answer('<html>')).dictionaries())) === 'shape' && (await kindOf(() => make(async () => answer({ name: 'x' })).classDetail(FX.class.uri))) === 'shape', 'a changed answer shape is said so');
  ok((await kindOf(() => c.classDetail('javascript:alert(1)'))) === 'notfound', 'only https addresses are asked about');

  // ---------------------------------------------------------------------------------------------------- the model
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const CM = await import(path.join(APP, 'classify-model.js'));
  const CD = await import(path.join(APP, 'classify-dictionary.js'));
  const CP = await import(path.join(APP, 'classify-propose.js'));
  const CO = await import(path.join(APP, 'classify-ops.js'));
  const N = await import(path.join(APP, 'new-model.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const dec = (b) => new TextDecoder().decode(b);
  const boot = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return { ed: new IfcEditor(WebIFC, eng), eng }; };
  const dictionary = { name: ifc.name, version: ifc.version, organization: ifc.owner, uri: ifc.uri };
  const entry = { code: cls.code, name: cls.name, uri: cls.uri };

  for (const schema of ['IFC4', 'IFC2X3']) {
    console.log('== ' + schema + ': apply a class, add its properties, save, reopen, undo');
    const bytes = schema === 'IFC4' ? new TextEncoder().encode(N.newBuilding({ name: 'Dictionary', levels: N.stackLevels(1, 3000, (i) => 'Level ' + (i + 1)), fileName: 'd.ifc', now: new Date('2026-12-23T12:00:00Z') }))
      : fs.readFileSync(path.join(ROOT, 'tools/detailcraft-test/fixtures', 'ios-steel-ifc2x3.ifc'));
    const { ed } = await boot(bytes);
    const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
    const L1 = OPS.snapshotModel(ed).levels[0];
    ed.modelChange(OPS.drawWalls({ storey: L1.guid, segs: [{ a: [0, 0], b: [6000, 0] }, { a: [6000, 0], b: [6000, 4000] }], typeKey: 'ext-2x6', height: 2700 }));
    const walls = OPS.snapshotModel(ed).walls.slice(-2).map((x) => x.guid);
    const idOf = (g) => CM.anyByGuid(W())(g);
    const linked = (g) => CM.codesOf(W(), idOf(g)).linked;
    let steps = ed.changes.length;
    ed.modelChange(CD.setDictionaryClass(walls, { dictionary, entry }), { label: 'Apply dictionary class' });
    ok(ed.changes.length === steps + 1 && walls.every((g) => linked(g).length === 1 && linked(g)[0].code === 'IfcWall' && linked(g)[0].location === cls.uri && linked(g)[0].systemName === 'IFC' && linked(g)[0].edition === '4.3'), 'two walls get the class in one undo step, with the entry address', walls.map(linked));
    let txt = dec(ed.save());
    ok((schema === 'IFC4' ? /IFCCLASSIFICATION\('buildingSMART International','4.3',\$,'IFC',\$,'https:\/\/identifier\.buildingsmart\.org[^']*',\$\)/.test(txt) && /IFCCLASSIFICATIONREFERENCE\('https:[^']*\/class\/IfcWall','IfcWall','Wall',#\d+,\$,\$\)/.test(txt)
      : /IFCCLASSIFICATION\('buildingSMART International','4.3',\$,'IFC'\)/.test(txt) && /IFCCLASSIFICATIONREFERENCE\('https:[^']*\/class\/IfcWall','IfcWall','Wall',#\d+\)/.test(txt))
      && (txt.match(/IFCCLASSIFICATIONREFERENCE\(/g) || []).length === 1, schema + ': one IfcClassification and one reference, location = the entry address', txt.match(/IFCCLASSIFICATION(REFERENCE)?\([^;]*/g));
    ok([...CM.dictionaryNames(W())].join() === 'IFC' && CM.dictionaryCodes(W(), 'IFC').size === 2, 'the schedules are offered the dictionary as a system');
    const propsOf = async (g, eng) => (await eng.properties(idOf(g))).sets;
    steps = ed.changes.length;
    ed.modelChange(CD.addDictionaryProperties(walls, { dictionary, properties: cls.properties }), { label: 'Add dictionary properties' });
    txt = dec(ed.save());
    ok(/IFCPROPERTYSINGLEVALUE\('FireRating',/.test(txt) && !/'Fire Rating'/.test(txt), 'in a standard set a property is written under its code (FireRating), not the words shown');
    ok(ed.changes.length === steps + 1 && /IFCPROPERTYSET\([^;]*'Pset_ConcreteElementGeneral'/.test(txt) && !/IFCPROPERTYSET\([^;]*'Attributes'/.test(txt), 'their property sets appear in one step; the entity attributes are not made into properties');
    ok(schema === 'IFC4' ? /IFCPROPERTYENUMERATEDVALUE\('Status',\$,\$,#\d+\)/.test(txt) && /IFCPROPERTYENUMERATION\('Status',\(IFCLABEL\('DEMOLISH'\),IFCLABEL\('EXISTING'\),IFCLABEL\('NEW'\)\),\$\)/.test(txt)
      : /IFCPROPERTYSINGLEVALUE\('Status','Data type: IfcLabel',\$,\$\)/.test(txt), schema + ': allowed values as an enumeration (2X3: an empty single value, which cannot hold an empty enumeration)', txt.match(/IFCPROPERTY[A-Z]*\('Status'[^;]*/g));
    const again = await boot(ed.save());
    const W2 = new ModelWriter(WebIFC, again.ed.api, again.ed.mid);
    const id2 = CM.anyByGuid(W2)(walls[0]);
    const sets2 = (await again.eng.properties(id2)).sets;
    const common = sets2.find((s) => s.name === 'Pset_WallCommon'), st = common?.rows.find((r) => r.name === 'Status'), fr = common?.rows.find((r) => r.name === 'FireRating');
    ok(CM.codesOf(W2, id2).linked[0]?.location === cls.uri && fr?.edit && fr.edit.valueType === 'IFCTEXT' && st?.edit && (schema === 'IFC4' ? st.edit.choices?.join() === 'DEMOLISH,EXISTING,NEW' : st.edit.valueType === 'IFCLABEL'), 'reopened: the same class and link; the empty values can be filled in, Status from its list', common?.rows);
    again.ed.setProperty(id2, fr.edit, 'EI 60');
    if (schema === 'IFC4') again.ed.setProperty(id2, st.edit, 'NEW');
    const filled = (await again.eng.properties(id2)).sets.find((s) => s.name === 'Pset_WallCommon').rows;
    ok(filled.find((r) => r.name === 'FireRating').value === 'EI 60' && (schema !== 'IFC4' || filled.find((r) => r.name === 'Status').value === 'NEW'), 'a value typed in and one picked from the list are kept', filled);
    ok((await (async () => { try { ed.modelChange(CD.addDictionaryProperties(walls, { dictionary, properties: cls.properties })); return 'done'; } catch (e) { return e.key || e.message; } })()) === 'classify.err.haveprops', 'adding the same properties again is refused, nothing doubled');
    ed.undo();
    ok(!/'Pset_ConcreteElementGeneral'/.test(dec(ed.save())) && walls.every((g) => linked(g).length === 1), 'undo takes the property sets off');
    ed.undo();
    ok(walls.every((g) => linked(g).length === 0) && !/IFCCLASSIFICATIONREFERENCE\(/.test(dec(ed.save())), 'undo takes the class off');

    console.log('== ' + schema + ': proposed by an assistant, accepted by the person');
    const entries = new Map([[cls.uri, { ...entry, dict: dictionary }]]);
    const v = CP.validateDictionary(W(), [{ id: walls[0], code: cls.uri, reason: 'it is a wall' }, { id: walls[1], code: 'https://nope.example/x' }], entries, 'T', '2026-12-23');
    CP.direct(ed, (w) => CP.storeProposals(w, 'dictionary', v.ok));
    ok(v.ok.length === 1 && v.refused.length === 1 && CP.openProposals(W()).length === 1 && linked(walls[0]).length === 0, 'a proposal waits and changes no element', v);
    ed.modelChange(CO.acceptProposals(['dictionary|' + walls[0]]));
    ok(linked(walls[0])[0]?.location === cls.uri && CP.openProposals(W()).length === 0, 'accepted: the wall carries the class');
  }
  console.log('== the assistant tools');
  {
    const AG = await import(path.join(APP, 'agents.js'));
    const { createDispatcher } = await import(path.join(APP, 'host.js'));
    const { ed } = await boot(new TextEncoder().encode(N.newBuilding({ name: 'Asked', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'q.ifc', now: new Date('2026-12-23T12:00:00Z') })));
    ed.modelChange(OPS.drawWalls({ storey: OPS.snapshotModel(ed).levels[0].guid, segs: [{ a: [0, 0], b: [6000, 0] }], typeKey: 'ext-2x6', height: 2700 }));
    const wall = OPS.snapshotModel(ed).walls[0].guid;
    let allowed = false;
    on = false;
    const client = make(live);
    const d = createDispatcher({ server: { name: 'bimcraft', title: 'BimCraft', version: 'test' }, allowed: () => ['read', 'edit'] });
    for (const def of AG.modelTools({ ed: () => ed, apply: async (label, op) => ed.modelChange(op, { label }), dictionary: () => (allowed ? client : null) })) d.tool(def);
    const call = async (name, a) => { const r = await d.call(name, a, { client: { name: 'T' } }); return r.isError ? { error: r.content?.[0]?.text || 'error' } : r.structuredContent; };
    const before = calls.length;
    const no = [await call('dictionary_search', { text: 'wall' }), await call('dictionary_class', { address: cls.uri }), await call('classification_propose', { system: 'dictionary', proposals: [{ id: wall, code: cls.uri }] })];
    ok(no.every((r) => /switched off/.test(r.error || '')) && calls.length === before, 'switch off: the three calls are refused in words and nothing is asked', no);
    allowed = true; on = true;
    const dicts = await call('dictionary_search', { text: 'ifc' });
    const found2 = await call('dictionary_search', { text: 'wall', dictionary: dicts.dictionaries?.[0]?.address });
    const one = await call('dictionary_class', { address: cls.uri });
    ok(dicts.total === 1 && found2.classes.some((x) => x.code === 'IfcWall') && one.properties.some((p) => p.name === 'Status'), 'search dictionaries, search classes, read one class', [dicts, found2.error, one.error]);
    const steps = ed.changes.length;
    const pr = await call('classification_propose', { system: 'dictionary', proposals: [{ id: wall, code: cls.uri, reason: 'a wall' }] });
    const list2 = await call('classification_proposals', {});
    ok(pr.taken?.length === 1 && ed.changes.length === steps && list2.proposals?.[0]?.uri === cls.uri && list2.proposals[0].dictionary === 'IFC 4.3', 'a dictionary class is proposed through classification_propose and waits for the person', [pr, list2]);
  }
  console.log(bad ? bad + ' of ' + n + ' FAILED' : 'all ' + n + ' passed');
  return bad ? 1 : 0;
}
