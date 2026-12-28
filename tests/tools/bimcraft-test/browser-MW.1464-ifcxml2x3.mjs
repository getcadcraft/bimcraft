#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-MW.1464-ifcxml2x3.mjs — an IFC2x3 model saved as XML in BimCraft in the lab and opened again; an IFC4 model still saves the IFC4 form.
 *   timeout 900 tools/gpu-remote/run.sh --session mw1464 --lab --timeout 600 -- tools/bimcraft-test/browser-MW.1464-ifcxml2x3.mjs
 */
// gpu-with: tools/bimcraft-test/_mw346-files/Ifc2x3_Duplex_Architecture.ifc
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1464');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d).slice(0, 600) + ')' : '')); } };

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const status = async () => ((await page.textContent('[data-status]')) || '').trim();
const waitStatus = async (re, timeout = 90000) => {
  try { await page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout }); }
  catch (e) { throw new Error('waited for ' + re + ', the status says: ' + await status()); }
};

/** What the page shows of the open model, and of its wall called `wall` (the first wall when not given). */
async function facts(wall) {
  await page.waitForFunction(() => window.bimcraftTree?.().tree && document.querySelector('[data-storey-list] li'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate((want) => {
    const dl = [...document.querySelectorAll('[data-file-dl] dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
    const { tree, view } = window.bimcraftTree();
    const walls = [];
    const walk = (n) => { if (!n) return; if (n.kind === 'element' && /wall/i.test(String(n.cls)) && !/curtain/i.test(String(n.cls))) walls.push(n); for (const k of n.kids || []) walk(k); };
    walk(tree.root); walk(tree.loose);
    const node = walls.find((n) => view.o.label('name', n) === want) || (want ? null : walls[0]);
    if (node) view.o.onInfo(node);
    return { dl: Object.fromEntries(dl), storeys: [...document.querySelectorAll('[data-storey-list] li')].map((l) => l.textContent.trim()), classes: [...document.querySelectorAll('[data-class-list] li')].map((l) => l.textContent.trim()), walls: walls.length, wall: node ? view.o.label('name', node) : null };
  }, wall || null);
  await page.waitForTimeout(1200);
  r.props = (await page.textContent('[data-props]')).replace(/\s+/g, ' ').replace(/#\d+/g, '#').trim();
  return r;
}
const pickKeys = (dl) => ['Elements', 'Triangles', 'Schema', 'Project'].map((k) => dl[k]);
const compare = (a, b, what) => {
  ok(b.dl.Elements === a.dl.Elements && !!a.dl.Elements, what + ': same element count ' + a.dl.Elements, [a.dl, b.dl]);
  ok(JSON.stringify(a.storeys) === JSON.stringify(b.storeys), what + ': same levels ' + a.storeys.join(', '), [a.storeys, b.storeys]);
  ok(JSON.stringify(a.classes) === JSON.stringify(b.classes), what + ': same classes', [a.classes, b.classes]);
  ok(JSON.stringify(pickKeys(a.dl)) === JSON.stringify(pickKeys(b.dl)), what + ': same triangles, schema and project', [pickKeys(a.dl), pickKeys(b.dl)]);
  ok(b.wall === a.wall && !!a.wall && b.props === a.props && a.props.length > 80, what + ': the wall "' + a.wall + '" has the same properties and property sets', [a.props, b.props]);
};

/** As a person does it: the list opened, the line clicked (the shell draws its own list over a select). */
async function pick(kind) {
  if (await page.isVisible('select[data-ifc-pack]')) return page.selectOption('select[data-ifc-pack]', kind);
  await page.screenshot({ path: path.join(OUT, 'list.png') });
  console.log('       the list is drawn by the shell: ' + await page.evaluate(() => document.querySelector('[data-ifc-pack]').parentElement.outerHTML.slice(0, 700)));
  return page.selectOption('select[data-ifc-pack]', kind, { force: true });
}

async function saveCopy(kind) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), pick(kind)]);
  const file = path.join(OUT, dl.suggestedFilename());
  await dl.saveAs(file);
  await waitStatus(/Saved a copy/);
  console.log('       ' + await status());
  return file;
}

try {
  await ctx.addCookies(labCookie());
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'networkidle' });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
  console.log('machine: ' + await machine(page));
  await page.setInputFiles('[data-file]', path.join(REPO, 'tools/bimcraft-test/_mw346-files/Ifc2x3_Duplex_Architecture.ifc'));
  await waitStatus(/Opened/);
  const a = await facts();
  console.log('       2x3 model: ' + JSON.stringify(a.dl) + ' walls ' + a.walls + '\n       wall ' + a.wall + ': ' + a.props.slice(0, 500));
  ok(a.dl.Schema === 'IFC2X3', 'an IFC2x3 model is open', a.dl);
  await page.screenshot({ path: path.join(OUT, '1-2x3.png') });
  const xml = await saveCopy('ifcxml');
  const said = await status();
  const text = fs.readFileSync(xml, 'utf8');
  ok(/\.ifcxml$/.test(xml) && /<ex:iso_10303_28 [^>]*IFC2x3\/FINAL/.test(text.slice(0, 600)), 'saved in the IFC2x3 form: ' + path.basename(xml) + ', ' + text.length + ' characters');
  ok(!/IFC4/.test(said), 'no word of a move to IFC4: ' + said);
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', xml);
  await waitStatus(/Opened/);
  console.log('       ' + await status());
  const b = await facts(a.wall);
  ok(b.dl.Schema === 'IFC2X3', 'opened as IFC2X3', b.dl);
  compare(a, b, '.ifcxml 2x3');
  await page.screenshot({ path: path.join(OUT, '2-2x3-xml.png') });

  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelector('[data-sample-open]').click());
  await waitStatus(/Opened/);
  const s = await facts();
  const four = await saveCopy('ifcxml');
  ok(/<ifcXML xmlns="http:\/\/www\.buildingsmart-tech\.org\/ifcXML\/IFC4/.test(fs.readFileSync(four, 'utf8').slice(0, 300)), 'an IFC4 model (' + s.dl.Schema + ') still saves the IFC4 form');
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', four);
  await waitStatus(/Opened/);
  compare(s, await facts(s.wall), '.ifcxml IFC4');
  // a broken 2x3 file is refused in words
  const bad = path.join(OUT, 'broken.ifcxml');
  fs.writeFileSync(bad, text.slice(0, 2000));
  await page.setInputFiles('[data-file]', bad);
  await waitStatus(/could not be read/);
  ok(true, 'a cut-off file is refused: ' + await status());
} catch (e) { ok(false, 'the run stopped', e.message); await page.screenshot({ path: path.join(OUT, 'stopped.png') }).catch(() => {}); }
const own = problems.filter((p) => !/favicon|404|Failed to load resource/.test(p));
ok(!own.length, 'no console errors', own.slice(0, 5));
console.log(pass + ' passed, ' + fail + ' failed');
await browser.close();
process.exit(fail ? 1 : 0);
