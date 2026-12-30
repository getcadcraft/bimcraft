#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-bimcraft-ods.mjs (MW.1339): a family's type table from an .ods spreadsheet; the test writes its own files, stored and deflated.
 *    node bin/test-bimcraft-ods.mjs [--out dir]   (--out writes the sample files, for the browser test) */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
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
const { readOds } = await imp('ods-read.js'), C = await imp('family-csv.js'), FM = await imp('family-model.js'), starters = await imp('family-starters.js');

let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && d !== '' ? ' (' + JSON.stringify(d).slice(0, 500) + ')' : '')); };

/** A zip of [name, text]; deflate: compressed entries (the mimetype entry stays stored, as the format asks). */
export function zip(files, deflate = false) {
  const local = [], central = [];
  let at = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text), method = deflate && name !== 'mimetype' ? 8 : 0, body = method ? zlib.deflateRawSync(data) : data, nm = Buffer.from(name), crc = zlib.crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(method, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(method, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(at, 42);
    local.push(h, nm, body); central.push(c, nm); at += 30 + nm.length + body.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...local, cd, e]));
}

const MIME = 'application/vnd.oasis.opendocument.spreadsheet';
const s = (t) => `<table:table-cell office:value-type="string"><text:p>${t}</text:p></table:table-cell>`;
const f = (v, extra = '') => `<table:table-cell office:value-type="float" office:value="${v}"${extra}><text:p>${v}</text:p></table:table-cell>`;
const tr = (cells, extra = '') => `<table:table-row${extra}>${cells}</table:table-row>`;
const doc = (tables) => '<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:spreadsheet>' + tables + '</office:spreadsheet></office:body></office:document-content>';

// 12 types, 5 columns: the name, Width, Depth, Height, Top. Types 1-2 repeat 750 for Depth and Height (a repeated-column run); type 3 is a formula;
// the note row under the header holds a merged cell; after the data, a million empty cells and rows.
export const TYPES = Array.from({ length: 12 }, (_, i) => ({ name: 'T' + (i + 1), Width: 1000 + 100 * i, Depth: i < 2 ? 750 : 800 + 10 * i, Height: i < 2 ? 750 : 720 + i, Top: 30 + i }));
const COLS = ['Width', 'Depth', 'Height', 'Top'];
const header = tr(s('<text:span>Ty</text:span>pe') + COLS.map(s).join(''));
const dataRow = (x, i) => {
  if (i < 2) return tr(s(x.name) + f(x.Width) + f(750, ' table:number-columns-repeated="2"') + f(x.Top) + '<table:table-cell table:number-columns-repeated="1048000"/>');
  if (i === 2) return tr(s(x.name) + `<table:table-cell table:formula="of:=[.B3]+100" office:value-type="float" office:value="${x.Width}"><text:p>1,200 mm</text:p></table:table-cell>` + f(x.Depth) + f(x.Height) + f(x.Top));
  return tr(s(x.name) + f(x.Width) + f(x.Depth) + f(x.Height) + f(x.Top));
};
const merged = tr('<table:table-cell table:number-columns-spanned="2" table:number-rows-spanned="1"/><table:covered-table-cell/>');
const table = (name, body) => `<table:table table:name="${name}">${body}</table:table>`;
const content = doc(table('Sizes', header + merged + TYPES.map(dataRow).join('') + tr('<table:table-cell table:number-columns-repeated="16384"/>', ' table:number-rows-repeated="1048000"')) + table('Other', header + tr(s('Big') + f(3000) + f(1200) + f(760) + f(40))));
const parts = (c, manifest = '<manifest:manifest xmlns:manifest="urn:m"/>') => [['mimetype', MIME], ['content.xml', c], ['META-INF/manifest.xml', manifest]];
export const FILES = {
  'types.ods': zip(parts(content), true),
  'types-stored.ods': zip(parts(content), false),
  'locked.ods': zip(parts('nonsense', '<manifest:manifest xmlns:manifest="urn:m"><manifest:file-entry manifest:full-path="content.xml"><manifest:encryption-data manifest:checksum="x"/></manifest:file-entry></manifest:manifest>'), true),
  'notsheet.ods': zip([['hello.txt', 'hi']], true),
};
const out = process.argv.indexOf('--out');
if (out > 0) for (const [n, b] of Object.entries(FILES)) fs.writeFileSync(path.join(process.argv[out + 1], n), b);

console.log('== reading');
const r = await readOds(FILES['types.ods']);
ok(r.ok && r.sheets.map((x) => x.name).join() === 'Sizes,Other', 'two sheets', r);
const rows = r.sheets[0].rows;
ok(rows.length === 14 && rows[0].join() === 'Type,Width,Depth,Height,Top', 'the header through a span; the empty runs are not expanded', [rows.length, rows[0]]);
ok(rows[1].length === 0 || rows[1].every((c) => c === ''), 'the merged cell and its covered part are empty', rows[1]);
ok(rows[2].join() === 'T1,1000,750,750,30' && typeof rows[2][1] === 'number', 'a repeated-column run; numbers as numbers', rows[2]);
ok(rows[4][1] === 1200, "a formula cell gives its stored value, not its shown text", rows[4]);
ok(JSON.stringify((await readOds(FILES['types-stored.ods'])).sheets) === JSON.stringify(r.sheets), 'stored and deflated read alike');
ok((await readOds(new Blob([FILES['types.ods']]))).ok, 'a File / Blob reads');

console.log('== the same types as CSV');
const fam = FM.readFamily(starters.starterRecipe('fam-table')).family;
const csv = ['Type,' + COLS.join(','), ...TYPES.map((x) => [x.name, ...COLS.map((c) => x[c])].join(','))].join('\r\n');
const fromOds = C.sizesFromRows(fam, rows, { firstNames: true });
const fromCsv = C.sizesFromCsv(fam, csv.replace('Type,', 'Name,'));
const flat = (x) => x.sizes.map((z) => [z.name, z.values]);
ok(fromOds.sizes.length === 12 && !fromOds.errors.length && JSON.stringify(flat(fromOds)) === JSON.stringify(flat(fromCsv)), '12 types, the same as the CSV', [fromOds.errors, flat(fromOds).slice(0, 2), flat(fromCsv).slice(0, 2)]);
ok(fromOds.sizes[0].name === 'T1' && C.sizesFromRows(fam, [['', 'Width'], ['A', 900]], { firstNames: true }).sizes[0].name === 'A', 'the first column names the types, whatever its heading');
const bad = C.sizesFromRows(fam, [['Type', 'Width'], ['A', 'wide']], { firstNames: true });
ok(bad.errors[0]?.key === 'fam.err.csvvalue', 'a bad value is reported as in a CSV table', bad);

console.log('== refusals');
ok((await readOds(FILES['locked.ods'])).error === 'encrypted', 'password protected');
ok((await readOds(FILES['notsheet.ods'])).error === 'notods', 'a zip that is not a spreadsheet');
ok((await readOds(new TextEncoder().encode('Name,Width\n'.repeat(5)))).error === 'notzip', 'not a zip at all');
ok((await readOds(zip(parts(doc(table('x', tr(f(1, ' table:number-columns-repeated="100000"')))))))).error === 'toobig', 'a huge filled run is refused');
ok((await readOds(zip(parts(doc(table('x', tr(f(1), ' table:number-rows-repeated="1000000"'))))))).error === 'toobig', 'a huge filled row run is refused');
ok((await readOds(zip(parts('<office:document-content><office:body>')))).error === 'damaged', 'broken XML');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
