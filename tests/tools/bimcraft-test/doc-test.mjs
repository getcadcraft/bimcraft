/* SPDX-License-Identifier: Apache-2.0 */
/**
 * Documents from the model (0.8 SU.889, session sx-tags) — called by tags-test.mjs (`node bin/test-bimcraft.mjs --sx-tags`) with its drawn
 * model: the template language on known answers, Markdown → blocks, the built-in trade templates, PDF (read back by pdftotext when
 * installed) and DOCX (unzipped with bcf.js, document.xml parsed). Temp files go to the repo's tmp/ and are removed.
 */
export async function docChecks({ APP, ROOT, WebIFC, IfcModel, quiet, ed, wallGuids, door, win, ok, spawnSync, fs, path }) {
  const T = await import(path.join(APP, 'tags.js'));
  const D = await import(path.join(APP, 'doc-template.js'));
  const { docPdf } = await import(path.join(APP, 'doc-pdf.js'));
  const { docDocx } = await import(path.join(APP, 'doc-docx.js'));
  const { docOdt } = await import(path.join(APP, 'doc-odt.js'));
  const { TEMPLATES, missingTags } = await import(path.join(APP, 'doc-templates.js'));
  const { unzip, parseXml } = await import(path.join(APP, 'bcf.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const { propertyIndex } = await import(path.join(APP, 'ifc-props.js'));
  const { createCalcs } = await import(path.join(ROOT, 'public_html/assets/scripts/calc.js'));   // FX.615: the calc sheet engine (EG.18), the one the Calculations panel runs
  const W = () => new ModelWriter(ed.W, ed.api, ed.mid);

  console.log('== Markdown → blocks');
  const md = D.parseMarkdown('# Title\n\nSome **bold** and *it* and `code` and \\*not\\*.\nSecond line.\n\n- one\n- two\n\n1. a\n2. b\n\n| A | B |\n|---|---:|\n| x \\| y | 2 |\n\n---\n> quoted');
  ok(md.map((b) => b.t).join() === 'h,p,ul,ol,table,hr,quote', 'blocks: heading, paragraph, bullets, numbers, table, rule, quote');
  ok(md[1].runs.some((r) => r.b && r.s === 'bold') && md[1].runs.some((r) => r.i && r.s === 'it') && md[1].runs.some((r) => r.code) && D.plainText(md[1].runs).includes('*not*. Second line.'), 'inline bold / italic / code, escapes, lines joined');
  ok(md[4].align.join() === 'l,r' && D.plainText(md[4].rows[0][0]) === 'x | y', 'table alignment and an escaped pipe in a cell');

  console.log('== The template tags on the model (SU.915 definitions)');
  const have = T.readProjectDefs(W());
  const add = [...missingTags(TEMPLATES[0], have), ...missingTags(TEMPLATES[1], [...have, ...missingTags(TEMPLATES[0], have)])];
  ok(add.map((d) => d.name).join() === 'Door finish,Fire rating,Hardware set,Wall finish,Lining', 'missing template tags: ' + add.map((d) => d.name).join());
  ed.modelChange(T.saveDefsOp([...have, ...add]), { label: 'Tags' });
  const ext = wallGuids.slice(0, 4), part = wallGuids[4];
  ed.modelChange(T.tagOp(ext, { 'Wall finish': 'Paint', Lining: '12.5 mm board', 'Fire rating': 30 }));
  ed.modelChange(T.tagOp([door.guid], { 'Door finish': 'Oak veneer', 'Fire rating': 30, 'Hardware set': 'HW-1' }));
  ok(true, 'tagged: four outside walls Paint / 12.5 mm board / 30, the door Oak veneer / 30 / HW-1, the partition nothing');

  // the app rebuilds the model after an edit; here the saved IFC is reopened to get the loaded model the index reads
  const bytes = ed.save();
  const e2 = await quiet(IfcModel.create)(WebIFC, null);
  const m2 = await quiet((x) => e2.load(x))(bytes);
  const ed2 = new IfcEditor(WebIFC, e2);
  const w2 = new ModelWriter(ed2.W, ed2.api, ed2.mid);
  const ix = propertyIndex(WebIFC, ed2.api, ed2.mid, m2);
  const defs = T.readProjectDefs(w2);
  const units = D.projectUnits(ed2.api, ed2.mid);
  ok(units.area === 'm²' && units.volume === 'm³' && /^(mm|m)$/.test(units.length), 'units from IfcUnitAssignment: ' + JSON.stringify(units));
  const src = D.docSource({ ixs: [ix], defs, units, unitMm: w2.unitMm, project: { name: 'Tags house', description: 'Test' }, file: 't.ifc', date: '2026-10-27', calc: () => createCalcs() });
  const r = (t) => D.render(t, src);
  const wallIds = ix.ids.filter((id) => /^IfcWall/.test(ix.value('cls', id)));
  const nsa = (id) => ix.value('p:Qto_WallBaseQuantities.NetSideArea', id);
  const sumNsa = wallIds.reduce((s, id) => s + nsa(id), 0);
  ok(wallIds.length === 5 && wallIds.every((id) => typeof nsa(id) === 'number'), 'five walls in the index, each with Qto_WallBaseQuantities.NetSideArea');

  console.log('== Fields');
  ok(r('{{project}} / {{project description}} / {{file}} / {{date}}').markdown.trim() === 'Tags house / Test / t.ifc / 2026-10-27', 'project, description, file, date');
  ok(r('{{count IfcWall}} {{count IfcDoor}} {{count IfcWindow}} {{count *}}').markdown.trim() === '5 1 1 7', 'counts: 5 walls, 1 door, 1 window, 7 in all');
  ok(r('{{count IfcWall where Wall finish = paint}}|{{count IfcWall where Wall finish hasnot}}|{{count IfcDoor|IfcWindow}}').markdown.trim() === '4|1|2', 'where on a tag (case-blind), hasnot, two classes');
  const s1 = r('{{sum IfcWall NetSideArea}}').markdown.trim();
  ok(s1 === sumNsa.toFixed(2) + ' m²', 'sum of NetSideArea with its unit: ' + s1 + ' (index says ' + sumNsa.toFixed(2) + ')');
  console.log('== Calculations');
  const c1 = r('{{calc [sum IfcWall NetSideArea] * 1.1 round 2 unit m²}}').markdown.trim();
  ok(c1 === (sumNsa * 1.1).toFixed(2) + ' m²', 'calc: a sum times 1.1, rounded, with a unit: ' + c1);
  ok(r('{{calc ([count IfcWall] + [count IfcDoor]) * 2 - 1}}').markdown.trim() === '11.00', 'calc: counts, parentheses and precedence ((5 + 1) * 2 - 1 = 11)');
  ok(r('{{calc [sum IfcWall NetSideArea] / [count IfcWall] round 3}}').markdown.trim() === (sumNsa / 5).toFixed(3), 'calc: the mean wall area (a sum over a count)');
  ok(r('{{calc [count IfcWall where Wall finish = paint] / [count IfcWall] * 100 round 0 unit %}}').markdown.trim() === '80 %', 'calc: a share with where inside a term (4 of 5 walls = 80 %)');
  ok(r('{{#each IfcWall}}{{calc [qty NetSideArea] * 2 round 1}};{{/each}}').markdown.split(';').filter((x) => x.trim()).length === 5, 'calc inside an each reads the element\'s own quantity');
  const cb = r('{{calc 1 / 0}} {{calc [count IfcWall] +}} {{calc [sum IfcWall Nothing]}} {{calc 2 ** 3}} {{calc system(1)}}');
  ok((cb.markdown.match(/\[\?/g) || []).length >= 5 && cb.warnings.length >= 3, 'calc: division by zero, a missing operand, an unknown quantity, ** and a function call all print [?…] and warn, never evaluate', cb.markdown);
  console.log('== Calculation blocks (FX.615: the calc sheet engine inside a template)');
  const cell = (b, i, j) => D.plainText(b.rows[i][j]);
  const nm = (t) => Number(/-?\d+(\.\d+)?(e[+-]?\d+)?/i.exec(t)?.[0]);
  const cs = r('{{#calc Paint estimate}}\n# read from the model\narea = [sum IfcWall NetSideArea]\ncoats = 2\ncoverage = 10 m^2/L\nneed = area * coats / coverage to L\nwalls = [count IfcWall]\ntotal_walls = walls + {{count IfcDoor}}\n{{/calc}}');
  const ct = cs.blocks.find((b) => b.t === 'table');
  ok(ct && D.plainText(ct.head[0]) === 'Name' && D.plainText(ct.head[1]) === 'Formula' && D.plainText(ct.head[2]) === 'Result' && ct.rows.length === 6 && !cs.warnings.length, 'a calc block prints a table of name, formula and result, six rows, no warnings', JSON.stringify(cs.warnings) + cs.markdown.slice(0, 300));
  ok(ct && /Paint estimate/.test(cs.markdown) && cell(ct, 0, 0) === 'area' && cell(ct, 0, 1) === '[sum IfcWall NetSideArea]' && /m²$/.test(cell(ct, 0, 2).trim()) && Math.abs(nm(cell(ct, 0, 2)) - sumNsa) < 0.01, 'a [sum …] term reads the model: area = ' + (ct && cell(ct, 0, 2)) + ' (index ' + sumNsa.toFixed(2) + '), formula shown as written, result with its unit');
  ok(ct && /L$/.test(cell(ct, 3, 2).trim()) && Math.abs(nm(cell(ct, 3, 2)) - sumNsa * 2 / 10) < 0.01, 'units are worked through: area (m²) × 2 ÷ 10 m²/L, converted `to L`: ' + (ct && cell(ct, 3, 2)) + ' (expected ' + (sumNsa * 2 / 10).toFixed(2) + ' L)');
  ok(ct && nm(cell(ct, 4, 2)) === 5 && nm(cell(ct, 5, 2)) === 6, 'a [count …] term, and a {{count …}} field filled first, both feed the formulas (5 walls, 5 + 1 = 6)');
  const ce = r('{{#calc}}\nspan = 6 m\nbad = span + 2 kN\nshare = [count IfcWall where Wall finish = paint] / [count IfcWall]\nmiss = [sum IfcWall Nothing] * 2\nnonsense\nfine = span * 2\n{{/calc}}');
  const et = ce.blocks.find((b) => b.t === 'table');
  ok(et && /m$/.test(cell(et, 0, 2).trim()) && /^\[\?/.test(cell(et, 1, 2)) && nm(cell(et, 2, 2)) === 0.8 && /^\[\?/.test(cell(et, 3, 2)) && cell(et, 5, 2) === '12 m', 'a dimension error (m + kN), a model quantity that is not there, a line with no "=": each prints [?…] in its row, the others still work', cell(et, 1, 2) + ' | ' + cell(et, 3, 2) + ' | ' + (et && cell(et, 5, 2)));
  ok(['sx.su889.warn.calcrow', 'sx.su889.warn.calcline', 'sx.su889.warn.field'].every((k) => ce.warnings.some((x) => x.key === k)), 'and they warn: the engine\'s message for the row, the line that is not a calculation, the missing quantity');
  const ci = r('{{#each IfcDoor}}{{#calc Door}}\nw = [qty Width]\nhalf = w / 2\n{{/calc}}{{/each}}');
  ok(ci.blocks.find((b) => b.t === 'table') && !ci.warnings.length && /half/.test(ci.markdown), 'inside an each, [qty Width] is the element\'s own');
  const cn = D.render('{{#calc}}\nx = 1\n{{/calc}}', D.docSource({ ixs: [ix], defs, units, unitMm: w2.unitMm }));
  ok(cn.warnings.some((x) => x.key === 'sx.su889.warn.calcengine') && /\[\?calc\]/.test(cn.markdown), 'without the engine a block says so (a warning, [?calc]) and prints nothing else');
  ok(!r('{{#calc}}\na = 1\n').warnings.every((x) => x.key !== 'sx.su889.warn.unclosed') && r('{{calc 1 + 1}}').markdown.trim() === '2.00', 'an unclosed block warns; the one-line {{calc …}} field is unchanged');
  const q = r('{{qty IfcWall NetSideArea by Type}}');
  const tb = q.blocks.find((b) => b.t === 'table');
  ok(tb && tb.rows.length === 3 && D.plainText(tb.head[2]) === 'NetSideArea (m²)', 'qty by Type: a table, two types + a total row, the unit in the header');
  const byType = new Map();
  for (const id of wallIds) { const k = ix.value('type', id); byType.set(k, (byType.get(k) || 0) + nsa(id)); }
  ok(tb && tb.rows.slice(0, 2).every((row) => Number(D.plainText(row[2])) === Number(byType.get(D.plainText(row[0])).toFixed(2))) && D.plainText(tb.rows[2][2]) === sumNsa.toFixed(2) && D.plainText(tb.rows[2][1]) === '5', 'each type\'s total = the index\'s sum for that type; total row 5 walls, ' + sumNsa.toFixed(2));
  const byFin = r('{{qty IfcWall NetSideArea by tag:Wall finish}}').blocks.find((b) => b.t === 'table');
  ok(byFin && D.plainText(byFin.rows[0][0]) === 'Paint' && D.plainText(byFin.rows[0][1]) === '4' && D.plainText(byFin.rows[1][0]) === '—' && D.plainText(byFin.rows[1][1]) === '1', 'qty grouped by a tag: Paint 4 walls, no finish 1');
  ok(r('{{tag Wall finish}} / {{tag Fire rating}}').markdown.trim() === 'Paint / 30', 'tag outside a loop: the distinct values');
  const each = r('{{#each IfcDoor}}{{n}}. {{name}}: {{tag Door finish}}, {{tag Hardware set}}, {{qty Width}}{{/each}}').markdown.trim();
  ok(/^1\. .+: Oak veneer, HW-1, \d+(\.\d+)? (mm|m)$/.test(each), 'each door: n, name, tags, its own Width with unit — "' + each + '"');
  const none = r('{{#each IfcWindow where Fire rating > 0}}x{{else}}none{{/each}}').markdown.trim();
  ok(none === 'none', 'else when nothing matches (the window has no fire rating)');
  const grp = r('{{#group IfcWall by Type}}[{{value}}: {{count}}, {{tag Wall finish}}]{{/group}}').markdown.trim();
  ok(/^\[.+: \d, (Paint|—)\]\[.+: \d, (Paint|—)\]$/.test(grp) && (grp.match(/Paint/g) || []).length === 1, 'groups by Type with count and the group\'s tag values — ' + grp);
  const nested = r('{{#group IfcWall by Wall finish}}<{{value}}:{{#each}}#{{/each}}>{{/group}}').markdown.trim();
  ok(nested === '<Paint:####><—:#>', 'each inside a group runs over the group\'s elements; no value last, shown as —: ' + nested);
  const tbl = r('{{table IfcDoor|IfcWindow cols Name, Class, Width, tag:Fire rating}}').blocks.find((b) => b.t === 'table');
  ok(tbl && tbl.rows.length === 2 && tbl.align[2] === 'r' && /\((mm|m)\)$/.test(D.plainText(tbl.head[2])) && tbl.rows.some((row) => D.plainText(row[3]) === '30'), 'table: two rows, a length column right-aligned with its unit, the door\'s fire rating');
  const dw = ix.ids.find((id) => ix.value('cls', id) === 'IfcDoor');
  ok(tbl && tbl.rows.every((row) => /^\d/.test(D.plainText(row[2]))) && ix.value('p:Qto_WallBaseQuantities.Width', wallIds[0]) !== undefined
    && tbl.rows.some((row) => Number(D.plainText(row[2])) === ix.value('p:Qto_DoorBaseQuantities.Width', dw)), 'a bare name (Width) reads each element\'s own set: the door\'s and the window\'s quantity sets, never the walls\' (Qto_WallBaseQuantities.Width is the wall thickness)');
  ok(r('{{#each IfcWall where Wall finish hasnot}}[{{tag Wall finish}}]{{/each}}').markdown.trim() === '[—]', 'an empty tag prints —');
  const tags = r('{{tags}}').blocks.find((b) => b.t === 'table');
  ok(tags && tags.rows.length === defs.length, 'tags: the definitions as a table (' + defs.length + ')');

  console.log('== Warnings, escapes, limits');
  const bad = r('{{tag Nope}} {{frobnicate}} {{sum IfcWall Nothing}} {{#each IfcWall}}x \\{{literal}}');
  ok(bad.markdown.includes('[?tag Nope]') && bad.markdown.includes('{{literal}}'), 'a field that cannot be read prints [?…]; \\{{ prints {{');
  ok(['sx.su889.warn.tag', 'sx.su889.warn.unknown', 'sx.su889.warn.field', 'sx.su889.warn.unclosed'].every((k) => bad.warnings.some((x) => x.key === k)), 'warnings: undefined tag, unknown field, unknown quantity, unclosed each');
  ok(D.esc('a*b|c_d#') === 'a\\*b\\|c\\_d\\#' && D.parseMarkdown(D.esc('**x** | y')).length === 1 && D.plainText(D.parseMarkdown(D.esc('**x** | y'))[0].runs) === '**x** | y', 'model text is escaped: it never becomes Markdown');

  console.log('== The trade templates');
  const out = [];
  for (const tpl of TEMPLATES) {
    const res = r(tpl.text);
    out.push({ tpl, res });
    ok(res.warnings.length === 0, tpl.id + ': renders with no warnings' + (res.warnings.length ? ' — ' + JSON.stringify(res.warnings) : ''));
  }
  const doors = out[0].res, walls = out[1].res;
  ok(doors.markdown.includes('The project has 1 doors.') && doors.markdown.includes('HW-1') && /1\. .+ on .+: 30 minutes, Oak veneer\./.test(doors.markdown), 'doors: count, hardware set, the fire-rated door listed');
  ok(walls.markdown.includes('### ') && walls.markdown.includes('- Lining: 12.5 mm board') && /Walls with no finish tagged\n\n- .+\(/.test(walls.markdown), 'walls: a section per type, lining tag, the untagged partition listed');

  console.log('== PDF');
  const tmp = path.join(ROOT, 'tmp', 'sx-tags-test');
  fs.mkdirSync(tmp, { recursive: true });
  try {
    const big = D.parseMarkdown(walls.markdown + '\n\n' + Array.from({ length: 80 }, (_, i) => '| Row ' + i + ' | ' + 'word '.repeat(i % 9 + 1) + '| ' + i + ' |').reduce((s, l, i) => s + (i === 0 ? '| A | B | C |\n|---|---|---:|\n' : '') + l + '\n', '') + '\n\nCafé — “quotes” ≤ 5 ✓');
    const p = docPdf(big, { title: 'Walls', footer: 'Tags house', page: (n, of) => 'Page ' + n + ' of ' + of });
    const head = new TextDecoder().decode(p.bytes.slice(0, 8));
    ok(head === '%PDF-1.4' && p.pages >= 2, 'a PDF of ' + p.pages + ' pages (the long table carries over)');
    ok(p.missing === 1, 'one character outside Windows-1252 (✓) counted as missing; é, — and quotes kept (' + p.missing + ')');
    const file = path.join(tmp, 'walls.pdf');
    fs.writeFileSync(file, p.bytes);
    const info = spawnSync('pdfinfo', [file], { encoding: 'utf8' });
    if (info.status === 0 || info.stdout) {
      ok(new RegExp('Pages:\\s+' + p.pages).test(info.stdout) && /Title:\s+Walls/.test(info.stdout), 'pdfinfo reads it: ' + p.pages + ' pages, title Walls');
      const txt = spawnSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' }).stdout || '';
      ok(txt.includes('Walls, linings and finishes') && txt.includes('Lining: 12.5 mm board') && txt.includes('Page 1 of ' + p.pages) && txt.includes('Café — “quotes” <= 5 ?'), 'pdftotext finds the heading, a list line, the footer and the accented text');
      ok((txt.match(/\bA\s+B\s+C\b/g) || []).length >= 2, 'the table header is repeated on the next page');
    } else console.log('  skip  poppler not installed: PDF not read back');
    const dpdf = docPdf(doors.blocks, { title: 'Doors', paper: 'letter' });
    ok(new TextDecoder().decode(dpdf.bytes.slice(-6)).includes('%%EOF') && dpdf.pages >= 1, 'the doors template as a Letter PDF');

    console.log('== DOCX');
    const dx = docDocx(walls.blocks, { title: 'Walls & finishes', created: new Date('2026-10-27T12:00:00Z') });
    const files = await unzip(dx);
    ok(['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/_rels/document.xml.rels', 'docProps/core.xml'].every((n) => files.has(n)), 'the six parts are in the zip');
    const docXml = new TextDecoder().decode(files.get('word/document.xml'));
    let parsed = null;
    try { parsed = parseXml(docXml); } catch (e) { parsed = null; }
    ok(!!parsed, 'document.xml is well-formed XML (bcf.js parseXml)');
    ok(docXml.includes('<w:pStyle w:val="Heading1"/>') && docXml.includes('Walls, linings and finishes') && docXml.includes('<w:tbl>') && docXml.includes('<w:tblHeader/>'), 'Heading1, the title text, tables with a repeated header row');
    ok(new TextDecoder().decode(files.get('docProps/core.xml')).includes('<dc:title>Walls &amp; finishes</dc:title>'), 'the title escaped in core.xml');
    for (const [n, b] of files) if (n.endsWith('.xml') || n.endsWith('.rels')) { try { parseXml(new TextDecoder().decode(b)); } catch (e) { ok(false, n + ' is not well-formed: ' + e.message); } }
    fs.writeFileSync(path.join(tmp, 'walls.docx'), dx);
    const py = spawnSync('python3', ['-I', '-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip() is None)', path.join(tmp, 'walls.docx')], { encoding: 'utf8' });
    if (py.status === 0) ok(py.stdout.trim() === 'True', 'python zipfile checks every entry\'s CRC');
    console.log('== ODT (MW.1477)');
    const text = (b) => new TextDecoder().decode(b);
    const openOdt = async (bytes) => {
      const f = await unzip(bytes);
      for (const [n, b] of f) if (n.endsWith('.xml')) { try { parseXml(text(b)); } catch (e) { ok(false, n + ' is not well-formed: ' + e.message); } }
      return f;
    };
    const odt = docOdt(walls.blocks, { title: 'Walls & finishes', created: new Date('2026-10-27T12:00:00Z') });
    const od = await openOdt(odt);
    const dv = new DataView(odt.buffer, odt.byteOffset);
    ok(dv.getUint32(0, true) === 0x04034b50 && dv.getUint16(6, true) === 0x0800 && dv.getUint16(8, true) === 0 && dv.getUint16(26, true) === 8 && dv.getUint16(28, true) === 0
      && text(odt.subarray(30, 38)) === 'mimetype' && text(odt.subarray(38, 38 + 39)) === 'application/vnd.oasis.opendocument.text', 'first entry: mimetype, stored, no extra field, no data descriptor');
    const listed = (f) => [...f.keys()].filter((n) => n !== 'mimetype' && n !== 'META-INF/manifest.xml').every((n) => text(f.get('META-INF/manifest.xml')).includes('manifest:full-path="' + n + '"'));
    ok(['content.xml', 'styles.xml', 'meta.xml', 'META-INF/manifest.xml'].every((n) => od.has(n)) && listed(od), 'the parts are there and the manifest lists every entry');
    const oc = text(od.get('content.xml'));
    const count = (s, tag) => s.split('<' + tag + ' ').length + s.split('<' + tag + '>').length - 2;
    const tables = walls.blocks.filter((b) => b.t === 'table');
    ok(oc.includes('text:outline-level="1"') && oc.includes('Walls, linings and finishes') && count(oc, 'table:table') === tables.length && oc.includes('<table:table-header-rows>')
      && count(oc, 'table:table-row') === tables.reduce((n, b) => n + 1 + b.rows.length, 0) && count(oc, 'table:table-cell') === tables.reduce((n, b) => n + b.head.length * (1 + b.rows.length), 0),
    'the heading with its level, every table with its header rows, rows and cells in number');
    ok(text(od.get('meta.xml')).includes('<dc:title>Walls &amp; finishes</dc:title>') && text(od.get('meta.xml')).includes('<meta:creation-date>2026-10-27T12:00:00Z<'), 'title escaped and created date in meta.xml');
    ok(/fo:page-width="21cm" fo:page-height="29.7cm" style:print-orientation="portrait" fo:margin-top="2cm"/.test(text(od.get('styles.xml')))
      && text((await unzip(docOdt([], { paper: 'letter' }))).get('styles.xml')).includes('fo:page-width="21.59cm"'), 'A4 with 2 cm margins; Letter when chosen');
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
    const all = [
      { t: 'h', level: 2, runs: [{ s: 'Ünï 名前 <a> & "q"' }] },
      { t: 'p', runs: [{ s: ' two  spaces\tand\ntab ' }, { s: 'bold', b: true }, { s: 'it', i: true }, { s: 'u', u: true }, { s: 'code', code: true }, { s: 'link', href: 'https://example.com/?a=1&b=2' }, { s: 'bad', href: 'javascript:x' }, { s: '\u0001\ud800 ctl ' }] },
      { t: 'ul', items: [[{ s: 'one' }], { runs: [{ s: 'two' }], sub: { t: 'ol', items: [[{ s: 'inner' }]] } }] },
      { t: 'ol', items: [[{ s: 'first' }]] },
      { t: 'quote', runs: [{ s: 'quoted' }] }, { t: 'hr' }, { t: 'pagebreak' }, { t: 'p', runs: [{ s: 'page two' }] },
      { t: 'table', head: [[{ s: 'A' }], [{ s: 'B' }]], align: ['l', 'r'], rows: [[[{ s: 'wide' }], [{ s: '' }]]], spans: [{ r: 1, c: 0, cols: 2 }] },
      { t: 'image', data: png, width: 40, alt: 'a <picture>' },
      { t: 'mystery', note: 'kept as plain text' },
    ];
    const ab = docOdt(all, { title: 'All kinds' });
    const af = await openOdt(ab);
    const ax = text(af.get('content.xml'));
    ok(ax.includes('Ünï 名前 &lt;a&gt; &amp; &quot;q&quot;') && ax.includes('<text:s/>two <text:s/>spaces<text:tab/>and<text:line-break/>tab ') && !/[\u0000-\u0008]/.test(ax), 'escaping, a non-Latin name, spaces, tab and new line, control characters removed');
    ok(['TB', 'TI', 'TU', 'TC'].every((n) => ax.includes('text:style-name="' + n + '"')) && ax.includes('xlink:href="https://example.com/?a=1&amp;b=2"') && !ax.includes('javascript:'), 'bold, italic, underline, code, a web link (no script link)');
    ok(/two<\/text:p><text:list><text:list-item><text:p text:style-name="ListItem">inner/.test(ax) && ax.includes('text:style-name="LBullet"') && ax.includes('text:style-name="LNumber"'), 'bulleted, numbered and nested lists');
    ok(ax.includes('<text:p text:style-name="Quote">') && ax.includes('text:style-name="Rule"') && ax.includes('<text:p text:style-name="PageBreak"></text:p><text:p text:style-name="Standard">page two') && text(af.get('content.xml')).includes('fo:break-before="page"'), 'quote, rule, page break');
    ok(ax.includes('table:number-columns-spanned="2"') && ax.includes('<table:covered-table-cell/>'), 'a merged cell has its covered cell');
    ok(af.has('Pictures/image1.png') && af.get('Pictures/image1.png').length === png.length && listed(af) && ax.includes('svg:width="17.000cm" svg:height="8.500cm"'), 'the picture is stored, listed, and no wider than the text');
    ok(ax.includes('kept as plain text'), 'an unknown block is written as plain text');
    const none = await openOdt(docOdt([]));
    ok(text(none.get('content.xml')).includes('<office:text></office:text>') && listed(none), 'an empty document is still a whole package');
    fs.writeFileSync(path.join(tmp, 'all.odt'), ab);
    const opy = spawnSync('python3', ['-I', '-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);i=z.infolist()[0];print(z.testzip() is None and i.filename=="mimetype" and i.compress_type==0)', path.join(tmp, 'all.odt')], { encoding: 'utf8' });
    if (opy.status === 0) ok(opy.stdout.trim() === 'True', 'python zipfile: CRCs good, mimetype first and stored');
    // FX.615: the calculation example in both exports
    const cx = out.find((o) => o.tpl.id === 'calcexample').res;
    const cpdf = docPdf(cx.blocks, { title: 'Calculation example', footer: 'Tags house' });
    const cfile = path.join(tmp, 'calc.pdf');
    fs.writeFileSync(cfile, cpdf.bytes);
    const ctxt = spawnSync('pdftotext', ['-layout', cfile, '-'], { encoding: 'utf8' }).stdout || '';
    if (ctxt) ok(/litres\s+wall_area \* coats/.test(ctxt) && /litres[^\n]*\d\.?\d* L/.test(ctxt) && /wall_area[^\n]*m²/.test(ctxt) && /tins[^\n]*\b\d+\b/.test(ctxt), 'the calculation example\'s PDF shows each result with its unit (litres in L, wall_area in m², tins)', ctxt.slice(0, 400));
    else console.log('  skip  poppler not installed: calculation PDF not read back');
    const cdx = await unzip(docDocx(cx.blocks, { title: 'Calculation example' }));
    const cxml = new TextDecoder().decode(cdx.get('word/document.xml'));
    ok(cxml.includes('litres') && cxml.includes('hinges_per_door') && /<w:t[^>]*>[\d.]+ L<\/w:t>/.test(cxml) && cxml.includes('<w:tblHeader/>'), 'and the Word file has the same table with its results and units');
    console.log('== Text packs (several languages)');
    const P = await import(path.join(APP, 'doc-textpack.js'));
    const good = { format: 'cadcraft-text-pack', version: 1, name: 'T', languages: ['en', 'es'], texts: { title: { en: 'Walls {{count IfcWall}}', es: 'Muros **ya**' }, note: { en: 'a|b\nc', es: 'd' }, __proto__x: { en: 'x' } } };
    const rp = P.readPack(JSON.stringify(good));
    ok(!!rp.pack && rp.pack.languages.join() === 'en,es' && rp.pack.texts instanceof Map && !rp.problems.length, 'a pack is read');
    const evil = P.readPack('{"format":"cadcraft-text-pack","version":1,"languages":["en"],"texts":{"__proto__":{"en":"p"}}}');
    ok(evil.pack?.texts.get('__proto__').get('en') === 'p' && ({}).en === undefined, 'a name __proto__ is a name, not an object key');
    const third = P.readPack(JSON.stringify({ ...good, texts: { a: { en: '1', es: '2', fr: '3' }, b: { en: '1', es: '2' } } })).pack;
    ok(third.languages.join() === 'en,es,fr' && P.packMissing(third, ['a', 'b']).map((m) => m.name + ':' + m.lang).join() === 'b:fr', 'a language added to some texts is a language of the pack; the others are listed as missing');
    const bad = [['{', 'doc.pack.err.json'], ['[1]', 'doc.pack.err.format'], [{ ...good, version: 2 }, 'doc.pack.err.format'], [{ ...good, languages: [] }, 'doc.pack.err.nolang'], [{ ...good, languages: ['a b'] }, 'doc.pack.err.langcode'],
      [{ ...good, texts: 1 }, 'doc.pack.err.notexts'], [{ ...good, texts: { 'a b': { en: '' } } }, 'doc.pack.err.name'], [{ ...good, texts: { a: { en: 4 } } }, 'doc.pack.err.text'], [{ ...good, texts: { a: 'x' } }, 'doc.pack.err.text'],
      [{ ...good, texts: Object.fromEntries(Array.from({ length: 2001 }, (_, i) => ['n' + i, { en: '' }])) }, 'doc.pack.err.names'], [' '.repeat(400001), 'doc.pack.err.toobig']];
    const en = JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8'));
    const wrong = bad.filter(([x, k]) => { const r = P.readPack(typeof x === 'string' ? x : JSON.stringify(x)); return r.pack || r.problems[0].key !== k || !en[k]; });
    ok(!wrong.length, 'a refused pack for each reason, each with its sentence', wrong.map((w) => w[1]).join());
    ok(P.namesIn('{{text title}} \\{{text no}} {{ text "a.b" }} {{text title}} {{count IfcDoor}}').join() === 'title,a.b', 'names a template uses');
    const rt = D.render('# {{text title}}\n\n{{date}} {{sum IfcWall NetSideArea}} {{calc 5 / 2}} {{text nothere}}\n\n| {{text note}} | x |\n|---|---|\n', src, { texts: rp.pack.texts, lang: 'es' });
    ok(rt.markdown.startsWith('# Muros **ya**') && rt.markdown.includes('27/10/2026') && rt.markdown.includes(sumNsa.toFixed(2).replace('.', ',') + ' m²') && rt.markdown.includes('2,50'), 'Spanish: the texts, the date and the numbers', rt.markdown);
    const re = D.render('{{text title}} {{text nothere}} {{date}}\n\n| {{text note}} | x |\n|---|---|\n', src, { texts: rp.pack.texts, lang: 'en' });
    ok(re.markdown.startsWith('Walls {{count IfcWall}} [?text nothere] 10/27/2026'), 'fields inside a pack text are not read; a missing text is marked', re.markdown);
    ok(re.missingText.join() === 'nothere' && re.blocks.find((b) => b.t === 'table').head.length === 2, 'the missing name is returned; a pack text stays in its table cell');
    ok(D.render('{{text title}}', src).markdown.trim() === '[?text title]', 'no pack: the same gap');
    const cb = D.render('{{#calc}}\na = {{calc [sum IfcWall NetSideArea] round 2}}\nb = [sum IfcWall NetSideArea] * 1.5\n{{/calc}}', src, { texts: rp.pack.texts, lang: 'es' });
    ok(!cb.warnings.length, 'a calculation block still reads its numbers with a language chosen', JSON.stringify(cb.warnings));
    const rs = TEMPLATES.find((x) => x.id === 'roomsheet2lang'), rsp = P.readPack(rs.pack).pack, used = P.namesIn(rs.text);
    ok(used.length >= 8 && used.length <= 12 && !P.packMissing(rsp, used).length, 'the example template and its pack: ' + used.length + ' names, all in both languages');
    const both = [...D.render(rs.text, src, { texts: rsp.texts, lang: 'en' }).blocks, { t: 'pagebreak' }, ...D.render(rs.text, src, { texts: rsp.texts, lang: 'es' }).blocks];
    ok(docPdf(both, {}).pages === 2, 'all languages: two pages in the PDF');
    ok(new TextDecoder().decode((await unzip(docDocx(both, {}))).get('word/document.xml')).includes('<w:br w:type="page"/>'), 'and a page break in the Word file');
    if (process.env.DOC_ORIG) {
      const O = await import(process.env.DOC_ORIG);
      const diff = TEMPLATES.filter((t) => !t.pack && O.render(t.text, src).markdown !== D.render(t.text, src).markdown).map((t) => t.id);
      ok(!diff.length, 'every example template without a pack prints as before the change', diff.join());
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return true;
}
