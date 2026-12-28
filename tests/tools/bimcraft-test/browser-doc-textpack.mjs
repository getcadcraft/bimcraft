#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-doc-textpack.mjs — MW.1474: a document template filled from a text pack in one language or all of them, in the lab.
 *   node tools/bimcraft-test/browser-doc-textpack.mjs [--shots <dir>]
 *   tools/gpu-remote/run.sh --session <name> --lab -- tools/bimcraft-test/browser-doc-textpack.mjs
 * Fails on any console error. Opens the showcase house.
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
const SHOTS = si > 0 ? process.argv[si + 1] : null;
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
const waitStatus = (re, timeout = 90000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout });
const download = async (fn) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), fn()]); return { name: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) }; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'textpack-'));
const out = () => page.textContent('[data-sx-docs-out]');
const langs = () => page.$$eval('[data-sx-docs-lang] option', (o) => o.map((x) => x.textContent));
const text = (sel) => page.textContent(sel).catch(() => '');
const figures = () => page.$$eval('[data-sx-docs-out] li, [data-sx-docs-out] td', (n) => n.map((x) => (x.textContent.match(/\d+([.,]\d+)?( m²)?$/) || [''])[0].replace(',', '.')).filter(Boolean));
const open = async () => {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', HOUSE);
  await waitStatus(/^Opened /);
  await page.click('[data-sx-docs-details] summary');
};
const loadPack = async (name, body) => { fs.writeFileSync(path.join(tmp, name), body); await page.setInputFiles('[data-sx-docs-pack-input]', path.join(tmp, name)); };
const preview = async () => { await page.click('[data-sx-docs-preview]'); await page.waitForSelector('[data-sx-docs-out]'); };

try {
  await open();
  // 1
  await page.selectOption('[data-sx-docs-pick]', 'tpl:roomsheet2lang');
  await page.waitForSelector('[data-sx-docs-out]');
  let o = await out();
  ok(/Room data sheet/.test(o) && /Quantities/.test(o) && !/\[\?/.test(o), '1: the example previews in English', o.slice(0, 200));
  ok((await langs()).join('|') === 'English|Español|All languages', '1: Language lists English, Español, All languages', (await langs()).join('|'));
  const enFig = await figures();
  const enDate = /Issued: ([\d/]+)\./.exec(o)?.[1];
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'en.png') });
  // 2
  await page.selectOption('[data-sx-docs-lang]', 'es');
  await page.waitForFunction(() => /Ficha de datos/.test(document.querySelector('[data-sx-docs-out]')?.textContent || ''));
  o = await out();
  const esFig = await figures();
  const esDate = /Fecha de emisión: ([\d/]+)\./.exec(o)?.[1];
  ok(/Mediciones/.test(o) && /Puertas/.test(o) && !/Quantities/.test(o), '2: titles and standing texts in Spanish');
  ok(enFig.length >= 4 && esFig.join() === enFig.join(), '2: the same counts and quantities', enFig.join() + ' / ' + esFig.join());
  const [m, d, y] = (enDate || '').split('/').map(Number);
  ok(esDate === d + '/' + m + '/' + y && /\d,\d\d m²/.test(o), '2: the date and decimals read the Spanish way', enDate + ' / ' + esDate);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'es.png') });
  // 3
  await page.selectOption('[data-sx-docs-lang]', '*');
  await page.waitForSelector('[data-sx-docs-pagebreak]');
  o = await out();
  ok(o.indexOf('Room data sheet') >= 0 && o.indexOf('Room data sheet') < o.indexOf('Ficha de datos'), '3: all languages, English first');
  const pdf = await download(() => page.click('[data-sx-docs-pdf]'));
  // the page streams are uncompressed: the words of each page, spaces aside
  const pages = [...pdf.bytes.toString('latin1').matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((x) => [...x[1].matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((y) => y[1]).join('').replace(/\s+/g, ''));
  ok(pages.length === 2 && pages[0].startsWith('Roomdatasheet') && !pages[0].includes('Ficha') && pages[1].startsWith('Fichadedatos'), '3: one PDF, Spanish starting on a new page', pages.length + ' pages; ' + pages.map((x) => x.slice(0, 30)).join(' | '));
  const docx = await download(() => page.click('[data-sx-docs-docx]'));
  const xml = docx.bytes.toString('utf8');   // the zip's entries are stored, not compressed
  const br = xml.indexOf('<w:br w:type="page"/>');
  ok(br > xml.indexOf('Room data sheet') && xml.indexOf('Ficha de datos') > br, '3: the Word file too');
  const md = await download(() => page.click('[data-sx-docs-md]'));
  ok(/\*\*English\*\*[\s\S]*\*\*Español\*\*/.test(md.bytes.toString()), 'Markdown: each part under its language name');
  // 4
  await page.evaluate(() => { const a = document.querySelector('[data-sx-docs-text]'); a.value += '\n{{text nothere}}\n'; a.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.selectOption('[data-sx-docs-lang]', 'en');
  await preview();
  await page.waitForFunction(() => /\[\?text nothere\]/.test(document.querySelector('[data-sx-docs-out]')?.textContent || ''));
  ok(/nothere: English, Español/.test(await text('[data-sx-docs-textmissing]')), '4: the gap is marked and the list names nothere for both languages', await text('[data-sx-docs-textmissing]'));
  // 5
  const dl = await download(() => page.click('[data-sx-docs-pack-download]'));
  const pack = JSON.parse(dl.bytes.toString());
  ok(dl.name.endsWith('.json') && pack.format === 'cadcraft-text-pack', '5: the pack downloads: ' + dl.name);
  pack.texts.title.fr = 'Fiche des locaux'; pack.texts.rooms.fr = 'Locaux';
  await loadPack('three.json', JSON.stringify(pack));
  await page.waitForFunction(() => document.querySelectorAll('[data-sx-docs-lang] option').length === 4);
  ok((await langs()).join('|') === 'English|Español|Français|All languages', '5: the third language is in the list', (await langs()).join('|'));
  await preview();
  const miss = await text('[data-sx-docs-textmissing]');
  ok(/project: Français/.test(miss) && !/title:/.test(miss), '5: the names it lacks are listed as missing for it', miss.slice(0, 200));
  // 6
  await loadPack('not.json', '{"hello": 1}');
  await page.waitForSelector('[data-sx-docs-pack-error]');
  ok(/not a text pack/.test(await text('[data-sx-docs-pack-error]')) && (await langs()).length === 4, '6: a sentence says why, and the loaded pack stays', await text('[data-sx-docs-pack-error]'));
  // a pack's text is never HTML
  const nasty = JSON.parse(JSON.stringify(pack)); nasty.texts.title.en = '<img src=x onerror="window.__bad=1">';
  await loadPack('nasty.json', JSON.stringify(nasty));
  await preview();
  await page.waitForFunction(() => /<img/.test(document.querySelector('[data-sx-docs-out]')?.textContent || ''));
  ok((await page.$$('[data-sx-docs-out] img')).length === 0 && !(await page.evaluate(() => window.__bad)), 'a pack text with HTML prints as text');
  await loadPack('three.json', JSON.stringify(pack));
  // 8
  await page.fill('.bc-find-row input[type=text][maxlength="80"]', 'My two languages');
  await page.click('[data-sx-docs] >> text=Keep in this browser');
  await waitStatus(/My two languages/);
  await open();
  await page.selectOption('[data-sx-docs-pick]', 'own:0');
  await page.waitForSelector('[data-sx-docs-pack]');
  ok((await langs()).join('|') === 'English|Español|Français|All languages', '8: after a reload the pack is there with the kept template');
  // 7
  await preview();
  await page.click('[data-sx-docs-pack-remove]');
  await page.waitForFunction(() => !document.querySelector('[data-sx-docs-pack]') && /\[\?text title\]/.test(document.querySelector('[data-sx-docs-out]')?.textContent || ''));
  ok(!(await page.$('[data-sx-docs-lang]')), '7: removed: the fields show gaps and there is no Language list');
  await page.selectOption('[data-sx-docs-pick]', 'tpl:doors');
  await preview();
  o = await out();
  ok(/Doors and hardware/.test(o) && /Issued: \d{4}-\d\d-\d\d/.test(o) && !(await page.$('[data-sx-docs-textmissing]')) && !(await page.$('[data-sx-docs-lang]')), '7: a template with no text fields is as before');
} catch (e) {
  ok(false, 'ran to the end', e.message);
}
fs.rmSync(tmp, { recursive: true, force: true });
ok(problems.filter((p) => !/status of 429/.test(p)).length === 0, 'no console errors', problems.slice(0, 5).join(' | '));
await browser.close();
console.log(fail ? `\n${pass} ok, ${fail} FAILED` : `\nall ok (${pass})`);
process.exit(fail ? 1 : 0);
