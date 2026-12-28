#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1360 gbXML in the lab: tools/gpu-remote/run.sh --session mw1360 --lab -- tools/bimcraft-test/browser-gbxml.mjs
 *  The two-storey, six-room building opened as a file; gbXML button, review, download, the file parsed and checked; the report; a house with no rooms. */
// gpu-with: public_html/assets/apps/bimcraft/dev/interop/xml.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
import { gbxmlBuilding, checkFile } from './gbxml-write-test.mjs';
import { fixtureIfc } from './ifc-fixture.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/shots/mw1360'); fs.mkdirSync(OUT, { recursive: true });
const { parseXml } = await import('../../public_html/assets/apps/bimcraft/dev/interop/xml.js');
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (d !== '' ? ' (' + d + ')' : '')); };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const problems = [];
try {
  await ctx.addCookies(labCookie());
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text() + ' ' + (m.location().url || '')); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'networkidle', timeout: 120000 });
  console.log('  info ' + await machine(page));
  const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
  /** Press the gbXML button; while the app says it is still busy with the last thing, wait and press again. */
  const press = async () => {
    for (let i = 0; i < 40; i++) {
      await page.evaluate(() => document.querySelector('[data-gbxml-export]').click());
      await page.waitForTimeout(700);
      if (!/^Still working/.test(await status()) || await page.evaluate(() => !!document.querySelector('[data-xrev][open]'))) return;
      await page.waitForTimeout(800);
    }
    console.log('  info the app stayed busy');
  };
  const open = async (name, text) => {
    await page.setInputFiles('[data-file]', { name, mimeType: 'application/x-step', buffer: Buffer.from(text) });
    await page.waitForFunction((n) => (document.querySelector('[data-status]')?.textContent || '').startsWith('Opened ' + n), name, { timeout: 120000 });
  };
  await open('two-storey.ifc', gbxmlBuilding());
  const btn = await page.evaluate(() => { const b = document.querySelector('[data-gbxml-export]'); return b && { text: b.textContent.trim(), tip: b.title || b.getAttribute('data-bs-original-title') || '' }; });
  ok(btn && btn.text === 'gbXML' && /energy programs/.test(btn.tip), 'the gbXML button and its tooltip', JSON.stringify(btn));
  await press();
  await page.waitForSelector('[data-xrev][open]', { timeout: 45000 }).catch(async (e) => {
    await page.screenshot({ path: path.join(OUT, '00-stuck.png') });
    console.log('  info stuck: ' + await page.evaluate(() => JSON.stringify({ status: document.querySelector('[data-status]')?.textContent, dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.textContent.slice(0, 200)), last: window.bimcraftExportLast || null, busy: document.querySelector('.busy-card, [data-busy]')?.textContent || null })));
    throw e;
  });
  await page.waitForSelector('[data-xrev-sha]');
  await page.screenshot({ path: path.join(OUT, '01-review.png') });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-xrev-download]')]);
  ok(dl.suggestedFilename() === 'two-storey.xml', 'downloaded after the review', dl.suggestedFilename());
  const file = path.join(OUT, 'two-storey.xml'); await dl.saveAs(file);
  const text = fs.readFileSync(file, 'utf8');
  const R = checkFile(parseXml, text, ok);
  ok(R.by('Space').length === 6 && R.by('Opening').length === 10 && R.by('Surface').length === 29, 'six spaces, 10 openings, 29 surfaces', [R.by('Space').length, R.by('Opening').length, R.by('Surface').length].join());
  await page.waitForSelector('[data-gbxml-report][open]', { timeout: 30000 });
  const report = await page.textContent('[data-gbxml-report]');
  ok(/Spaces \(rooms\): 6/.test(report) && /outside walls 16/.test(report) && /inside walls 4/.test(report) && /Windows and doors: 10/.test(report) && /without thermal values, left out: [1-9]/.test(report) && !/gbxmlout\./.test(report), 'the report says what went in', report.replace(/\s+/g, ' ').slice(0, 500));
  await page.screenshot({ path: path.join(OUT, '02-report.png') });
  await page.click('[data-gbxml-close]');
  ok(await page.evaluate(() => !document.querySelector('[data-gbxml-report]')), 'the report closes');
  ok(/Saved two-storey\.xml/.test(await status()), 'the status names the saved file', await status());
  // the command line's word, and a second save gives the same ids
  await press();
  await page.waitForSelector('[data-xrev][open]', { timeout: 120000 });
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('[data-xrev-download]')]);
  const file2 = path.join(OUT, 'two-storey-2.xml'); await dl2.saveAs(file2);
  const strip = (s) => s.replace(/date="[^"]*"/, '');
  ok(strip(fs.readFileSync(file2, 'utf8')) === strip(text), 'a second save of the unchanged model is the same but for the date');
  await page.click('[data-gbxml-close]');
  // the command line's words: STLOUT and GBXMLOUT each press their own button
  await page.keyboard.press('Control+Comma');
  await page.waitForSelector('[data-app-settings][open]');
  await page.$eval('[data-input-settings] input[value="drafting"]', (el) => el.click());
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[data-app-settings]').open);
  for (const [word, dlg, want] of [['stlout', '[data-mesh-dialog][open]', /STL/], ['gbxmlout', '[data-xrev][open]', /gbXML/i]]) {
    await page.focus('[data-input-cmdline]');
    await page.keyboard.type(word);
    await page.keyboard.press('Enter');
    const shown = await page.waitForSelector(dlg, { timeout: 45000 }).then((d) => d.textContent(), () => '');
    ok(want.test(shown), 'typed ' + word.toUpperCase() + ' opens its export dialog', (shown || await status()).replace(/\s+/g, ' ').slice(0, 120));
    await page.screenshot({ path: path.join(OUT, '03-' + word + '.png') });
    await page.keyboard.press('Escape');
    await page.waitForFunction((q) => !document.querySelector(q), dlg, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(800);
  }
  // a model with its own room: the sample fixture
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'networkidle', timeout: 120000 });
  await open('fixture.ifc', fixtureIfc({ georef: 'site' }));
  await press();
  await page.waitForFunction(() => document.querySelector('[data-xrev][open]') || /gbXML/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 120000 });
  console.log('  info fixture: ' + (await page.evaluate(() => document.querySelector('[data-xrev][open]') ? 'review shown' : document.querySelector('[data-status]').textContent)));
  ok(!problems.length, 'no console errors', problems.slice(0, 5).join(' | '));
} catch (e) { ok(false, 'the run', String(e.stack || e).slice(0, 700)); console.log('  info ' + problems.slice(0, 8).join(' | ')); }
finally { await browser.close(); }
console.log(`\nbrowser-gbxml: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
