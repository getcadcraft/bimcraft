#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-doc-odt.mjs — MW.1477: Documents from the model saves OpenDocument text (.odt), in the lab. The file is downloaded and read back.
 *   node tools/bimcraft-test/browser-doc-odt.mjs [--shots <dir>]
 *   tools/gpu-remote/run.sh --session <name> --lab -- tools/bimcraft-test/browser-doc-odt.mjs --shots tmp/mw1477
 * Fails on any console error. Opens the showcase house. A template has no picture field, so the picture part is checked by handing the
 * lab's own writer the document's blocks plus a picture drawn on a canvas.
 */
// gpu-with: fixtures/showcase/bimcraft-house.ifc
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HOUSE = path.join(REPO, 'fixtures/showcase/bimcraft-house.ifc');
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? path.resolve(REPO, process.argv[si + 1]) : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };

const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
let writerUrl = '';
page.on('request', (q) => { if (/\/doc-odt\.js(\?|$)/.test(q.url())) writerUrl = q.url(); });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'odt-'));
const download = async (fn) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), fn()]); return { name: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) }; };
/** Unzip with the lab's own reader, parse every XML part with the browser's parser, count the elements. */
const readBack = (b64) => page.evaluate(async ([data, url]) => {
  const { unzip } = await import(url.replace(/doc-odt\.js/, 'bcf.js'));
  const files = await unzip(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
  const xml = {}, bad = [];
  for (const [n, b] of files) if (n.endsWith('.xml')) {
    xml[n] = new DOMParser().parseFromString(new TextDecoder().decode(b), 'application/xml');
    if (xml[n].getElementsByTagName('parsererror').length) bad.push(n);
  }
  const c = xml['content.xml'];
  const all = (tag) => [...c.getElementsByTagName(tag)];
  return {
    url, names: [...files.keys()], bad,
    manifest: [...xml['META-INF/manifest.xml'].getElementsByTagName('manifest:file-entry')].map((e) => e.getAttribute('manifest:full-path')),
    text: c.documentElement.textContent,
    headings: all('text:h').map((h) => h.getAttribute('text:outline-level') + ' ' + h.textContent),
    listItems: all('text:list-item').map((e) => e.textContent),
    rows: all('table:table-row').length, cells: all('table:table-cell').length, headerRows: all('table:table-header-rows').length,
    frames: all('draw:image').map((e) => e.getAttribute('xlink:href')),
    page: (() => { const p = xml['styles.xml'].getElementsByTagName('style:page-layout-properties')[0]; return p.getAttribute('fo:page-width') + ' x ' + p.getAttribute('fo:page-height') + ' margin ' + p.getAttribute('fo:margin-left'); })(),
  };
}, [b64, writerUrl]);

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', HOUSE);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.click('[data-sx-docs-details] summary');
  const pack = path.join(tmp, 'who.json');
  fs.writeFileSync(pack, JSON.stringify({ format: 'cadcraft-text-pack', version: 1, name: 'who', languages: ['en'], texts: { who: { en: 'Łukasz 山田 & <Co>' } } }));
  await page.setInputFiles('[data-sx-docs-pack-input]', pack);
  await page.waitForSelector('[data-sx-docs-pack]');
  await page.fill('[data-sx-docs-text]', '# Handover note\n\nPrepared by {{text who}} for {{count IfcDoor}} doors.\n\n- first point\n- second point\n\n{{table IfcDoor cols Name, Type, Storey}}\n');
  await page.click('[data-sx-docs-preview]');
  await page.waitForSelector('[data-sx-docs-out] table');
  const shown = await page.evaluate(() => ({ rows: document.querySelectorAll('[data-sx-docs-out] tr').length, cells: document.querySelectorAll('[data-sx-docs-out] th, [data-sx-docs-out] td').length, para: document.querySelector('[data-sx-docs-out] p').textContent }));
  ok((await page.textContent('[data-sx-docs-odt]')).trim() === 'OpenDocument (.odt)', 'the button reads OpenDocument (.odt), beside Word (.docx)');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'panel.png') });
  const dl = await download(() => page.click('[data-sx-docs-odt]'));
  ok(dl.name.endsWith('.odt'), 'saved ' + dl.name);
  ok((await page.textContent('[data-status]')).includes(dl.name), 'the status line names the file');
  const b = dl.bytes;
  ok(b.readUInt32LE(0) === 0x04034b50 && b.readUInt16LE(8) === 0 && b.readUInt16LE(6) === 0x0800 && b.readUInt16LE(28) === 0
    && b.toString('latin1', 30, 38) === 'mimetype' && b.toString('latin1', 38, 77) === 'application/vnd.oasis.opendocument.text', 'mimetype is the first entry, stored, no extra field');
  const r = await readBack(b.toString('base64'));
  console.log('  writer loaded from ' + writerUrl);
  ok(/\/dev\/doc-odt\.js|\/lab\//.test(writerUrl), 'the writer the page loaded is the lab one', writerUrl);
  ok(!r.bad.length, 'every XML part parses', r.bad.join());
  ok(r.names.filter((n) => n !== 'mimetype' && n !== 'META-INF/manifest.xml').every((n) => r.manifest.includes(n)) && r.manifest[0] === '/', 'the manifest lists every entry', r.manifest.join());
  ok(r.headings.join() === '1 Handover note', 'the heading, level 1', r.headings.join());
  const doors = /for (\d+) doors/.exec(shown.para)?.[1];
  ok(r.text.includes(shown.para) && +doors > 0 && shown.para.includes('Łukasz 山田 & <Co>'), 'the paragraph with the field values, &, < and a non-Latin name', shown.para);
  ok(r.listItems.join('|') === 'first point|second point', 'the list', r.listItems.join('|'));
  ok(shown.rows > 1 && r.rows === shown.rows && r.cells === shown.cells && r.headerRows === 1, `the schedule table: ${r.rows} rows, ${r.cells} cells, as previewed (${shown.rows}, ${shown.cells})`);
  ok(r.page === '21cm x 29.7cm margin 2cm', 'A4 page with 2 cm margins', r.page);
  if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'doc.odt'), b);
  await page.selectOption('[data-sx-docs-details] select[aria-label="Paper"]', 'letter');
  const letter = await readBack((await download(() => page.click('[data-sx-docs-odt]'))).bytes.toString('base64'));
  ok(letter.page === '21.59cm x 27.94cm margin 2cm', 'Letter when Paper says Letter', letter.page);
  // a picture: no template field prints one, so the lab's writer gets a picture block
  const withPic = await page.evaluate(async (url) => {
    const { docOdt } = await import(url);
    const cv = document.createElement('canvas'); cv.width = 200; cv.height = 100;
    const g = cv.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 200, 100);
    const png = new Uint8Array(await (await new Promise((res) => cv.toBlob(res, 'image/png'))).arrayBuffer());
    const bytes = docOdt([{ t: 'h', level: 1, runs: [{ s: 'With a picture' }] }, { t: 'image', data: png, width: 5 }], { title: 'Picture' });
    let s = ''; for (const c of bytes) s += String.fromCharCode(c);
    return btoa(s);
  }, writerUrl);
  const p = await readBack(withPic);
  ok(!p.bad.length && p.frames.join() === 'Pictures/image1.png' && p.names.includes('Pictures/image1.png') && p.manifest.includes('Pictures/image1.png'), 'a picture block: the picture entry, listed and referenced', p.frames.join());
  if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'picture.odt'), Buffer.from(withPic, 'base64'));
  // Word is still offered and saves
  const dx = await download(() => page.click('[data-sx-docs-docx]'));
  ok(dx.name.endsWith('.docx'), 'Word (.docx) still saves');
} catch (e) {
  ok(false, 'ran to the end', e.message);
}
fs.rmSync(tmp, { recursive: true, force: true });
ok(problems.filter((p) => !/status of 429/.test(p)).length === 0, 'no console errors', problems.slice(0, 5).join(' | '));
await browser.close();
console.log(fail ? `\n${pass} ok, ${fail} FAILED` : `\nall ok (${pass})`);
process.exit(fail ? 1 : 0);
