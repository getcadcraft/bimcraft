/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft.mjs --clash-ids` (0.12 AC.22, lane bim-checks): clash_check and ids_check (check-tools.js) through host.js's dispatcher,
 * on the clash fixture (ifc-fixture.mjs: walls W-101..104 on Level 1 and W-201/202 on Level 2, slab S-201, a door, a desk). Known clashes:
 * five wall corners and four walls into the slab, each overlapping 0.1 m. Known IDS failures: two walls (W-105 bare and the one
 * without Fixture_Data) have no Fixture_Data.Zone; every wall has a name.
 */
import path from 'node:path';

export const IDS_TEXT = `<?xml version="1.0" encoding="UTF-8"?>
<ids xmlns="http://standards.buildingsmart.org/IDS" xmlns:xs="http://www.w3.org/2001/XMLSchema">
  <info><title>Checks test IDS</title><version>1</version></info>
  <specifications>
    <specification name="Walls have a name" ifcVersion="IFC4 IFC2X3 IFC4X3_ADD2" identifier="W-NAME">
      <applicability minOccurs="1" maxOccurs="unbounded"><entity><name><simpleValue>IFCWALL</simpleValue></name></entity></applicability>
      <requirements><attribute><name><simpleValue>Name</simpleValue></name></attribute></requirements>
    </specification>
    <specification name="Walls have a zone" ifcVersion="IFC4 IFC2X3 IFC4X3_ADD2" identifier="W-ZONE">
      <applicability minOccurs="1" maxOccurs="unbounded"><entity><name><simpleValue>IFCWALL</simpleValue></name></entity></applicability>
      <requirements><property dataType="IFCLABEL"><propertySet><simpleValue>Fixture_Data</simpleValue></propertySet><baseName><simpleValue>Zone</simpleValue></baseName></property></requirements>
    </specification>
  </specifications>
</ids>`;

export async function checksMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  const P = await import(path.join(APP, 'ifc-props.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const K = await import(path.join(APP, 'check-tools.js'));
  const { idsSession } = await import(path.join(APP, 'ids/session.js'));
  const { clashes } = await import(path.join(APP, 'clash.js'));
  const { prepareClash } = await import(path.join(APP, 'clash-run.js'));
  const { createDispatcher } = await import(path.join(APP, 'host.js'));
  const { fixtureIfc } = await import(path.join(ROOT, 'tools/bimcraft-test/ifc-fixture.mjs'));
  let bad = 0, good = 0;
  const ok = (cond, label) => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label); };

  const bytes = new TextEncoder().encode(fixtureIfc());
  const engine = await quiet(IfcModel.create)(WebIFC, null);
  const model = await quiet((b) => engine.load(b))(bytes);
  const ed = new IfcEditor(WebIFC, engine);
  const ix = P.propertyIndex(WebIFC, ed.api, ed.mid, model);
  const keysOf = (cls) => [...model.classOf.keys()].filter((k) => model.classOf.get(k) === cls);
  const sources = [{ value: 'pick', label: 'Selection (0)', keys: () => [] }, { value: 'all', label: 'Everything', keys: () => [...model.classOf.keys()].filter((k) => model.classOf.get(k) !== 'IfcSpace') }];
  for (const c of new Set(model.classOf.values())) sources.push({ value: 'cls:' + c, label: c, keys: () => keysOf(c) });
  let loaded = null;
  const app = {
    index: () => ix, name: () => 'clash-fixture.ifc',
    checks: {
      clash: () => ({ sources: () => sources, input: () => ({ batches: model.batches, matrixOf: () => null, models: [] }) }),
      ids: () => ({ session: { state: { record: loaded } }, ifc: () => ed.api.file(ed.mid) }),
    },
  };
  const d = createDispatcher({ server: { name: 'bimcraft', title: 'BimCraft', version: 'test' }, allowed: () => ['read'] });
  for (const def of K.checkTools(app)) d.tool(def);
  const call = async (name, a) => { const r = await d.call(name, a); return { r, v: r.structuredContent, text: r.content?.[0]?.text || '' }; };
  const timings = {};
  const timed = async (k, fn) => { const t0 = performance.now(); const x = await fn(); timings[k] = Math.round(performance.now() - t0); return x; };

  console.log('== clash_check');
  ok(d.list().map((t) => t.name).sort().join() === 'clash_check,ids_check', 'both tools listed, read only');
  ok(d.list().every((t) => t.outputSchema && t.outputSchema.type === 'object'), 'both declare an output schema');
  let x = await timed('clash walls x everything', () => call('clash_check', { a: 'cls:IfcWall', b: 'all' }));
  ok(!x.r.isError && x.v.total === 9 && x.v.truncated === false && x.v.stopped === null, 'walls against everything: nine clashes (5 corners + 4 into the slab): ' + x.v?.total);
  const pairs = Object.fromEntries(x.v.byPair.map((p) => [p.pair, p.count]));
  ok(pairs['Slab × Wall'] === 4 && pairs['Wall × Wall'] === 5, 'summary by pair of classes: ' + JSON.stringify(pairs));
  const c0 = x.v.clashes[0];
  ok(Math.abs(c0.depthMm - 100) < 1 && c0.a.guid && c0.b.guid && /^W-|^S-/.test(c0.a.name) && c0.storey !== undefined && c0.pointMm.length === 3, 'a row has both elements (GlobalId, name), a point and the depth 100 mm: ' + JSON.stringify(c0));
  // the tool runs the same functions as the panel: compare with a direct run
  const src = (v) => sources.find((s) => s.value === v).keys();
  const direct = clashes(...(() => { const p = prepareClash({ batches: model.batches, matrixOf: () => null, ka: src('cls:IfcWall'), kb: src('all'), models: [], joined: true }); return [p.A, p.B]; })(), { tolerance: 0.01 });
  ok(direct.length === x.v.total && direct.every((c) => x.v.clashes.some((r) => r.a.id === c.a && r.b.id === c.b)), 'same clashes as clashes() on prepareClash() directly (' + direct.length + ')');
  x = await call('clash_check', { a: 'cls:IfcWall', b: 'all', toleranceMm: 150 });
  ok(x.v.total === 0 && x.v.clashes.length === 0, 'tolerance 150 mm drops them all (each overlaps 100 mm)');
  x = await call('clash_check', { a: 'cls:IfcWall', b: 'cls:IfcFurniture' });
  ok(x.v.total === 0, 'walls against the furniture: none');
  x = await call('clash_check', { a: 'cls:IfcWall', b: 'all', limit: 4 });
  ok(x.v.returned === 4 && x.v.next === 4 && x.v.total === 9, 'a page of 4, next 4');
  const p2 = await call('clash_check', { a: 'cls:IfcWall', b: 'all', limit: 4, offset: 4 }), p3 = await call('clash_check', { a: 'cls:IfcWall', b: 'all', limit: 4, offset: 8 });
  ok(p2.v.returned === 4 && p3.v.returned === 1 && p3.v.next === null, 'pages follow: 4 + 4 + 1, then next is null');
  x = await call('clash_check', { a: 'cls:IfcWall', b: 'all', maxElements: 10 });
  ok(x.v.truncated === true && /cut to its first 10/.test(x.v.notes.join(' ')) && /Narrow/.test(x.v.notes.join(' ')), 'maxElements cuts the set and says truncated, with advice');
  x = await call('clash_check', { a: 'cls:IfcWall', b: 'all', maxSeconds: 1 });
  ok(x.v.stopped === null, 'a small model finishes inside its time budget');
  // the abort and progress hooks (ctx.signal / ctx.progress): the dispatcher of this lane does not give them yet; call run() with them directly
  const def = K.checkTools(app).find((t) => t.name === 'clash_check');
  const ticks = [];
  let r = def.run({ a: 'cls:IfcWall', b: 'all' }, { signal: { aborted: true }, progress: (a, b) => ticks.push([a, b]) });
  ok(r.stopped === 'cancelled' && r.truncated === true, 'an aborted ctx.signal stops the loop and says cancelled');
  r = def.run({ a: 'cls:IfcWall', b: 'all' }, { progress: (a, b) => ticks.push([a, b]) });
  ok(ticks.length > 0 && r.total === 9, 'ctx.progress is called as the pairs are checked (' + ticks.length + ' calls)');
  x = await call('clash_check', { a: 'set:nothing', b: 'all' });
  ok(x.r.isError && /cls:IfcWall/.test(x.text) && /Use one of/.test(x.text), 'an unknown set: an error that lists the sets');
  x = await call('clash_check', { toleranceMm: -1 });
  ok(x.r.isError, 'a bad tolerance is refused by the schema');
  const offApp = { ...app, checks: { clash: () => null, ids: () => null } };
  const d2 = createDispatcher({ server: { name: 'bimcraft', version: 't' }, allowed: () => ['read'] });
  for (const def2 of K.checkTools(offApp)) d2.tool(def2);
  const none = await d2.call('clash_check', {});
  ok(none.isError && /No IFC model is open/.test(none.content[0].text), 'no model open: an error that says so');

  console.log('== ids_check');
  x = await call('ids_check', {});
  ok(x.r.isError && /No IDS is loaded/.test(x.text) && /idsText/.test(x.text), 'no IDS loaded and none passed: an error that says what to do');
  x = await timed('ids_check idsText', () => call('ids_check', { idsText: IDS_TEXT }));
  ok(!x.r.isError && x.v.source === 'argument' && x.v.specifications === 2 && x.v.passed === 1 && x.v.failed === 1, 'passed text: 2 specifications, 1 pass, 1 fail: ' + JSON.stringify([x.v?.specifications, x.v?.passed, x.v?.failed]));
  const byName = Object.fromEntries(x.v.specs.map((s) => [s.identifier, s]));
  ok(byName['W-NAME'].status === 'pass' && byName['W-ZONE'].status === 'fail' && byName['W-ZONE'].failed === 2, 'names pass; the zone requirement fails for the walls without one');
  ok(x.v.total === 2 && x.v.failingObjects === 2 && x.v.failures.every((f) => f.class === 'IfcWall' && f.guid && f.spec === 'Walls have a zone' && /Zone/.test(f.failed[0].requirement)), 'the failing walls, each with the requirement that failed');
  x = await call('ids_check', { idsText: IDS_TEXT, limit: 1 });
  ok(x.v.returned === 1 && x.v.next === 1, 'failing objects are paged');
  x = await call('ids_check', { idsText: IDS_TEXT, onlyFailing: true });
  ok(x.v.specs.length === 1 && x.v.specs[0].identifier === 'W-ZONE', 'onlyFailing lists the failing specification only');
  x = await call('ids_check', { idsText: '<not-an-ids>this is not an IDS file at all</not-an-ids>' });
  ok(x.r.isError && /not an IDS/.test(x.text), 'text that is not an IDS: an error');
  // the loaded one: through the same session the dialog holds
  const s = idsSession({ ifc: () => ed.api.file(ed.mid) });
  loaded = s.load(IDS_TEXT, 'client.ids');
  x = await timed('ids_check loaded', () => call('ids_check', {}));
  ok(x.v.source === 'loaded' && x.v.ids.file === 'client.ids' && x.v.failed === 1 && x.v.total === 2, 'the IDS the person loaded is checked the same way (file client.ids)');
  const direct2 = await s.run(); void direct2;
  ok(s.state.result.counts.failedElements === x.v.failingObjects, 'same counts as the session the dialog uses (' + s.state.result.counts.failedElements + ')');
  console.log('== IDS results: filters, colors, reports (MW.1608)');
  const V = await import(path.join(APP, 'ids-view.js'));
  const R = await import(path.join(APP, 'ids-report.js'));
  const { iw } = await import(path.join(APP, 'ids-words.js'));
  const { checkIds } = await import(path.join(APP, 'ids/check.js'));
  const { Model } = await import(path.join(APP, 'ids/access.js'));
  const { readIds } = await import(path.join(APP, 'ids/ids.js'));
  const { docPdfFonts } = await import(path.join(APP, 'report/doc-pdf.js'));
  const { readTtf } = await import(path.join(APP, 'report/pdf-font.js'));
  const file = ed.api.file(ed.mid), parsed = readIds(IDS_TEXT), res = checkIds(parsed, file, { keepPassed: true });
  const m = new Model(file);
  const groups = V.idsRows(res, { reqKinds: parsed.specs.map((x) => x.requirements.map((q) => q.kind)), label: (id) => m.label(id) });
  const nW = res.specs[0].applicable;
  ok(groups[0].rows.length === nW && groups[1].rows.length === nW && groups[1].rows[0].result === 'failed' && groups[1].rows[2].result === 'passed', 'rows: every applicable object, failed first');
  const F = (o) => V.filterRows(groups, { ...V.noFilter(), ...o });
  ok(F({}).failed === 2 && F({}).passed === 2 * nW - 2 && !F({}).active, 'no filter: all counted');
  ok(F({ result: 'failed' }).failed === 2 && F({ result: 'failed' }).passed === 0, 'result: failed only');
  ok(F({ result: 'passed' }).failed === 0 && F({ result: 'passed' }).passed === 2 * nW - 2, 'result: passed only');
  ok(F({ spec: '1' }).groups.length === 1 && F({ spec: '1' }).failed === 2, 'specification: one');
  ok(F({ req: 'property' }).failed === 2 && F({ req: 'property' }).passed === nW - 2 && F({ req: 'attribute' }).failed === 0 && F({ req: 'material' }).groups.every((g) => !g.rows.length), 'requirement kind');
  const first = groups[1].rows[0];
  ok(F({ text: first.name.toUpperCase() }).failed === 1 && F({ text: first.guid }).groups[1].rows.length === 1 && F({ text: 'fixture_data' }).failed === 2 && F({ text: 'ifcwall', result: 'failed' }).failed === 2, 'text: name, GlobalId, requirement, class');
  const keys = [...model.classOf.keys()], slab = keys.find((k) => model.classOf.get(k) === 'IfcSlab');
  const col = V.idsColors({ result: res, keys, keyBase: ix.keyBase });
  const failKey = first.id + ix.keyBase, passKey = groups[1].rows[2].id + ix.keyBase;
  ok(col.map.get(failKey) === V.IDS_RED && col.map.get(passKey) === V.IDS_GREEN && col.map.get(slab) === V.IDS_GREY && col.counts.fail === 2 && col.counts.pass === nW - 2, 'colors: fail wins over pass, else grey: ' + JSON.stringify(col.counts));
  const narrowed = V.idsColors({ result: res, shown: F({ text: first.name }), keys, keyBase: ix.keyBase });
  ok(narrowed.map.get(failKey) === V.IDS_RED && narrowed.counts.fail === 1 && narrowed.counts.pass === 0 && narrowed.map.get(passKey) === V.IDS_GREY, 'with a filter only the listed objects keep their color');
  const cutRes = checkIds(parsed, file, { keepPassed: true, maxFailures: 1 });
  ok(V.idsColors({ result: cutRes, keys, keyBase: ix.keyBase }).counts.fail === 2, 'objects past the failure cut are still red');
  // the reports
  const evil = { ...res, info: { title: '<b>Client & "co"</b>', version: '1' }, specs: res.specs.map((x, i) => (i ? { ...x, name: '<script>x</script>', failures: [{ ...x.failures[0], name: 'Wall \u0141\u00f3d\u017a <i>' }], more: 1 } : x)) };
  const data = R.reportData({ result: evil, groups: F({}).groups.map((g, i) => ({ ...g, spec: evil.specs[i], rows: i ? [{ id: 1, result: 'failed', cls: 'IfcWall', name: 'Wall \u0141\u00f3d\u017a <i>', guid: 'g1', facets: evil.specs[1].failures[0].facets }] : g.rows })), info: evil.info, model: 'a<b.ifc', w: iw, today: '2026-01-02' });
  const html = R.reportHtml(data, iw);
  ok(!html.includes('<script>') && html.includes('&lt;script&gt;') && html.includes('a&lt;b.ifc') && !/(src|href)=/.test(html), 'HTML: escaped, nothing from outside');
  ok((html.match(/<table>/g) || []).length >= 4 && html.includes('1 more failing objects are not in this report') && html.includes('Walls have a name'), 'HTML: meta, summary, specifications, failures tables and the cut-off line');
  const sheets = R.reportSheets(data, iw);
  ok(sheets.map((x) => x.name).join() === 'Summary,Specifications,Failures' && sheets[1].rows.length === 3 && sheets[2].rows.length === 2 && sheets[2].freeze === 1 && sheets[2].filter, 'XLSX: three sheets, one row per failed requirement, header frozen and filtered');
  const xlsx = await R.reportXlsx(data, iw);
  ok(xlsx.length > 2000 && xlsx[0] === 0x50 && xlsx[1] === 0x4b, 'XLSX: a zip file');
  const filtered = R.reportData({ result: res, groups: F({ result: 'failed', spec: '1' }).groups, filter: { ...V.noFilter(), result: 'failed', spec: '1' }, model: 'x.ifc', w: iw });
  ok(filtered.specs.length === 1 && filtered.filtered === 'Specification: Walls have a zone, Result: Failed' && R.reportHtml(filtered, iw).includes('Filtered: '), 'filters are applied and named: ' + filtered.filtered);
  const font = new Uint8Array(await (await import('node:fs/promises')).readFile(path.join(ROOT, 'public_html/assets/vendor/liberation-sans/2.1.5/LiberationSans-Regular.ttf')));
  const pdf = await R.reportPdf(data, iw, { docPdfFonts, readTtf, fontBytes: async () => font });
  ok(pdf.missing === 0 && new TextDecoder('latin1').decode(pdf.bytes.slice(0, 8)).startsWith('%PDF'), 'PDF: a non-Latin letter has its glyph (' + pdf.pages + ' page(s))');
  const bulk = { ...data, specs: [{ ...data.specs[1], fails: Array.from({ length: 20000 }, (_, k) => ({ cls: 'IfcWall', name: 'Wall ' + k, guid: '2nJrDaLQfJ1QPhdJR0o97J', req: 'property Fixture_Data.Zone', found: '' })) }] };
  let t1 = performance.now();
  const blocks = R.reportBlocks(bulk, iw, { rowsPerSpec: 20000 });
  const big = await R.reportPdf(bulk, iw, { docPdfFonts, readTtf, rowsPerSpec: 20000 });
  timings.pdf20000 = Math.round(performance.now() - t1); timings.pdf20000pages = big.pages;
  ok(blocks.filter((b) => b.t === 'table' && b.head[0][0].s === 'Class').length === 20, 'PDF: a large table is split into blocks');
  ok(R.reportBlocks(bulk, iw, { rowsPerSpec: 5000 }).some((b) => b.t === 'p' && /15000 more failing rows are in the XLSX/.test(b.runs[0].s)), 'PDF: a row cap per specification says how many more');
  // ids_check saves a report only with the export permission
  app.mayExport = () => false;
  x = await call('ids_check', { idsText: IDS_TEXT, report: { format: 'html' } });
  ok(x.r.isError && /export permission/.test(x.text), 'ids_check report: refused without export');
  const got = [];
  app.mayExport = () => true; app.download = (blob, name) => got.push([name, blob.size]);
  x = await call('ids_check', { idsText: IDS_TEXT, report: { format: 'xlsx' } });
  ok(!x.r.isError && x.v.report.downloaded === 'clash-fixture-ids-report.xlsx' && got.length === 1 && got[0][1] === x.v.report.bytes, 'ids_check report: downloads when allowed ' + (x.r.isError ? x.text : ''));
  x = await call('ids_check', { idsText: IDS_TEXT, report: { format: 'html', path: '/a/b.html' } });
  ok(x.r.isError && /Studio/.test(x.text), 'ids_check report: a path needs Studio');
  console.log('   timings (ms): ' + JSON.stringify(timings));
  engine.close?.();
  console.log(bad ? '\n' + bad + ' FAILED, ' + good + ' passed' : '\nall ' + good + ' checks passed');
  return bad ? 1 : 0;
}
