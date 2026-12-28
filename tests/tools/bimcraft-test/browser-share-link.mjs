#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * MW.1680: a link that holds the model, on /lab/bimcraft: the sample house, File › Copy a link with the model, the link in a fresh
 * window (nothing of it sent anywhere, look only, pick, section, walk, Save a copy), the copy in the full app, a cut link, the snippet
 * in a page, a link pasted into an open window, and a model over the cap.
 * Run (lab server), in two runs of under five minutes each: node tools/bimcraft-test/browser-share-link.mjs
 *                                                          node tools/bimcraft-test/browser-share-link.mjs --late   (steps 6 and 7)
 */
import fs from 'node:fs';
import path from 'node:path';
import { start, ok, finish, problems, REPO, BASE } from '../cadcraft-test/msg1206-harness.mjs';
const H = await start('mw1680', 'share-link');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const kinds = (text) => Object.fromEntries(['IFCWALL', 'IFCWALLSTANDARDCASE', 'IFCDOOR', 'IFCWINDOW', 'IFCSLAB', 'IFCSPACE', 'IFCCOLUMN', 'IFCBEAM', 'IFCROOF', 'IFCSTAIR', 'IFCBUILDINGSTOREY', 'IFCFURNITURE'].map((k) => [k, (text.match(new RegExp('=' + k + '\\(', 'g')) || []).length]));
const vis = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'; }, sel);
const classList = (page) => page.evaluate(() => document.querySelector('[data-class-list]')?.innerText.replace(/\s+/g, ' ').trim() || '');
const ready = (page) => page.waitForFunction(() => !!window.bimcraftShareLink, null, { timeout: 90000 });
const closeDialogs = (page) => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
let lab;
async function context(opts = {}) {
  const c = await H.browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true, ...opts });
  await c.addCookies([{ name: lab.name, value: lab.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true }]);
  c.setDefaultTimeout(120000);
  c.setDefaultNavigationTimeout(180000);
  return c;
}
const watch = (page, tag) => { page.on('pageerror', (e) => problems.push('pageerror ' + tag + ': ' + e.message)); };
try {
  const { execFileSync } = await import('node:child_process');
  lab = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'mw1680'], { encoding: 'utf8' }));

  const sample = fs.readFileSync(path.join(REPO, 'public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc'), 'utf8');
  if (!process.argv.includes('--late')) {
  console.log('== 1. the sample house, Copy a link with the model');
  const full = await context({ permissions: ['clipboard-read', 'clipboard-write'] });
  await full.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); } catch {} });
  const page = await full.newPage(); watch(page, 'full');
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load' });
  await ready(page); await closeDialogs(page);
  await page.locator('[data-sample-open]').first().click();
  await page.waitForFunction(() => (document.querySelector('[data-class-list]')?.children.length || 0) > 0);
  await wait(2500); await closeDialogs(page);
  const before = await classList(page);
  if (!(await vis(page, '[data-share-link]'))) await page.locator('#bc-tree-h').click();   // the section is folded at first, as for Save a copy for a party
  await wait(600);
  const seen = await vis(page, '[data-share-link]');
  ok(seen, 'the button is in the left panel');
  ok((await page.locator('[data-share-link]').innerText()).includes('Copy a link with the model'), 'and is labelled');
  await page.locator('[data-share-link]').click();
  await page.waitForSelector('dialog[data-share-dialog][data-state="ready"]');
  const link = await page.locator('[data-share-text]').inputValue();
  const lengthText = await page.locator('[data-share-length]').innerText();
  console.log('   ' + lengthText + ' | ' + (await page.locator('[data-share-class]').innerText()) + ' | ' + (await page.locator('[data-share-left]').innerText()));
  ok(link.startsWith(BASE + '/lab/bimcraft?embed=view#m1=1.') && lengthText.replace(/\D/g, '') === String(link.length), 'the dialog shows the link and its length', link.slice(0, 80) + ' ' + link.length);
  await page.screenshot({ path: path.join(H.SHOTS, '1-dialog.png') });
  await page.locator('[data-share-copy]').click(); await wait(400);
  ok((await page.evaluate(() => navigator.clipboard.readText())) === link, 'Copy link puts the link on the clipboard');
  await page.locator('[data-share-snippet]').click(); await wait(400);
  const snip = await page.evaluate(() => navigator.clipboard.readText());
  ok(snip === '<iframe src="' + link + '" allow="fullscreen"></iframe>', 'Copy snippet gives one frame tag', snip.slice(0, 80));
  await page.locator('[data-share-strip]').uncheck();
  await page.waitForSelector('dialog[data-share-dialog][data-state="ready"]');
  ok((await page.locator('[data-share-left]').innerText()).startsWith('Nothing is left out'), 'the tick off says so');
  await page.locator('[data-share-close]').click();
  ok((await page.locator('dialog[data-share-dialog]').count()) === 0 && (await classList(page)) === before, 'Close; the model on screen is as it was');

  console.log('== 2. the link in a fresh window');
  const clean = await context();
  const p2 = await clean.newPage(); watch(p2, 'link');
  const sent = [];
  const cdp = await clean.newCDPSession(p2);
  await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent', (e) => sent.push({ url: e.request.url, body: e.request.postData || '', head: JSON.stringify(e.request.headers), method: e.request.method }));
  await p2.goto(link, { waitUntil: 'load' });
  await p2.waitForFunction(() => document.querySelector('[data-embed-name]')?.textContent === 'sample-house.ifc' && !document.querySelector('[data-embed-save-copy]').disabled);
  await wait(3000);
  await p2.screenshot({ path: path.join(H.SHOTS, '2-link.png') });
  const data = link.split('.').pop().slice(100, 160);
  ok(sent.length > 3 && !sent.some((r) => [r.url, r.body, r.head].some((s) => s.includes(data) || s.includes('m1=1.'))), 'no request carries the model or the fragment', String(sent.length));
  console.log('   requests: ' + sent.length + ', not GET: ' + JSON.stringify(sent.filter((r) => r.method !== 'GET').map((r) => r.method + ' ' + r.url)));
  ok((await p2.evaluate(() => location.hash.length)) > 1000, 'the address stays as it was');
  const look = { cls: await p2.evaluate(() => document.body.className), dialogs: await p2.locator('dialog[open]').count(), bar: await vis(p2, '.bc-embed-bar') };
  for (const [k, s] of [['appbar', 'body > .app-bar'], ['left', '.bc-left'], ['right', '.bc-right'], ['toolbar', '.bc-stage > .bc-toolbar'], ['empty', '.bc-empty']]) look[k] = await vis(p2, s);
  ok(/embed-look/.test(look.cls) && /embed-link/.test(look.cls) && look.bar && !look.appbar && !look.left && !look.right && !look.toolbar && !look.empty && look.dialogs === 0, 'look only: no editing tools or panels, no dialog', JSON.stringify(look));
  const groups = await p2.evaluate(async () => { const { getHost } = await import('/assets/apps/bimcraft/dev/host.js'); return getHost({ app: 'bimcraft' }).control.groups; });
  ok(Array.isArray(groups) ? groups.length === 0 : [...(groups || [])].length === 0, 'assistants have no tools', JSON.stringify(groups));
  // pick an element
  const box = await p2.locator('[data-canvas]').boundingBox();
  let card = false;
  for (const [fx, fy] of [[0.5, 0.5], [0.45, 0.55], [0.55, 0.6], [0.4, 0.5], [0.6, 0.5], [0.5, 0.65]]) {
    await p2.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
    await wait(900);
    if ((card = await vis(p2, '[data-embed-card]'))) break;
  }
  const cardText = card ? (await p2.locator('[data-embed-card]').innerText()).replace(/\s+/g, ' ').slice(0, 160) : '';
  ok(card && cardText.length > 20, 'properties of a picked element', cardText);
  await p2.keyboard.press('Delete'); await wait(500);
  ok((await p2.locator('[data-embed-msg]').innerText()).length > 0, 'Delete is refused with words', await p2.locator('[data-embed-msg]').innerText());
  await p2.locator('[data-embed-section]').click(); await wait(800);
  ok(await vis(p2, '[data-sectionbar], .bc-sectionbar'), 'Section works');
  await p2.screenshot({ path: path.join(H.SHOTS, '3-section.png') });
  await p2.locator('[data-embed-section]').click(); await wait(400);
  await p2.locator('[data-embed-walk]').click(); await wait(1000);
  ok(await vis(p2, '[data-walkbar]'), 'Walk opens');
  await p2.screenshot({ path: path.join(H.SHOTS, '4-walk.png') });
  await p2.keyboard.down('w'); await wait(400); await p2.keyboard.up('w');
  await p2.locator('[data-embed-walk]').click(); await wait(500);
  ok(!(await vis(p2, '[data-walkbar]')), 'and closes');
  const [dl] = await Promise.all([p2.waitForEvent('download'), p2.locator('[data-embed-save-copy]').click()]);
  const file = path.join(H.SHOTS, 'copy.ifc'); await dl.saveAs(file);
  const copy = fs.readFileSync(file, 'utf8');
  ok(dl.suggestedFilename() === 'sample-house.ifc' && copy.startsWith('ISO-10303-21') && JSON.stringify(kinds(copy)) === JSON.stringify(kinds(sample)), 'Save a copy: an IFC with the name and the same elements', dl.suggestedFilename() + ' ' + JSON.stringify(kinds(copy)));

  console.log('== 3. the copy in the full app');
  await page.locator('[data-file]').setInputFiles(file);
  await wait(6000); await closeDialogs(page);
  await page.waitForFunction(() => (document.querySelector('[data-class-list]')?.children.length || 0) > 0);
  const again = await classList(page);
  ok(again === before, 'the same element count in the full app', before + ' / ' + again);

  console.log('== 4. a cut link');
  const p3 = await clean.newPage(); watch(p3, 'cut');
  await p3.goto(link.slice(0, link.length >> 1), { waitUntil: 'load' });
  await p3.waitForSelector('[data-embed-problem]');
  const said = (await p3.locator('[data-embed-problem] p').innerText()).replace(/[^0-9a-z: ]/gi, '');
  ok(said === 'This link is incomplete: ' + (link.length >> 1) + ' of ' + link.length + ' characters', 'the incomplete message with the counts', said);
  await p3.screenshot({ path: path.join(H.SHOTS, '5-cut.png') });
  await p3.locator('[data-embed-empty]').click();
  ok((await p3.locator('[data-embed-problem]').count()) === 0 && (await vis(p3, '.bc-embed-bar')) && !(await vis(p3, '.bc-left')), 'leaves the empty look-only app');

  console.log('== 5. the snippet in a page on an allowed origin');
  const p4 = await clean.newPage(); watch(p4, 'snippet');
  await p4.route(BASE + '/lab/mw1680-snippet-test', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>t</title><style>iframe{width:900px;height:600px}</style>' + snip }));
  await p4.goto(BASE + '/lab/mw1680-snippet-test', { waitUntil: 'load' });
  const fr = p4.frameLocator('iframe');
  await fr.locator('[data-embed-name]:has-text("sample-house.ifc")').waitFor();
  await wait(4000);
  ok((await fr.locator('[data-embed-bar], .bc-embed-bar').first().isVisible()) && (await fr.locator('.bc-left').isVisible()) === false, 'the frame shows the model, look only');
  await p4.screenshot({ path: path.join(H.SHOTS, '6-snippet.png') });

  } else {
  const S = await import(path.join(REPO, 'public_html/assets/apps/bimcraft/dev/share-link.js'));
  const link = S.makeLink(BASE + '/lab/bimcraft', await S.packLink(new TextEncoder().encode(sample), 'sample-house.ifc'));
  const clean = await context();
  console.log('== 6. a link pasted into a window that is already open');
  const p5 = await clean.newPage(); watch(p5, 'paste');
  await p5.goto(BASE + '/lab/bimcraft?embed=view', { waitUntil: 'load' });
  await ready(p5); await closeDialogs(p5);
  ok(await vis(p5, '.bc-left'), '?embed=view alone in a top window is the normal app');
  await p5.goto(link, { waitUntil: 'commit' });
  await p5.waitForFunction(() => document.querySelector('[data-embed-name]')?.textContent === 'sample-house.ifc');
  ok(true, 'it starts again and shows the model');

  console.log('== 7. a model over the cap');
  const full = await context();
  await full.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); } catch {} });
  const page = await full.newPage(); watch(page, 'big');
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load' });
  await ready(page); await closeDialogs(page);
  await page.locator('[data-file]').setInputFiles(path.join(REPO, 'fixtures/showcase/bimcraft-process-plant.ifc'));
  await wait(3000); await closeDialogs(page);
  await page.waitForFunction(() => (document.querySelector('[data-class-list]')?.children.length || 0) > 0, null, { timeout: 150000 });
  await wait(3000); await closeDialogs(page);
  await page.evaluate(() => window.bimcraftShareLink.open());
  await page.waitForSelector('dialog[data-share-dialog][data-state="refused"]', { timeout: 120000 });
  const refusal = await page.locator('[data-share-length]').innerText();
  ok(/^No link was made: it would be [\d,. \u202f]+ characters/.test(refusal) && (await page.locator('[data-share-copy]').isDisabled()) && !(await page.locator('[data-share-text]').isVisible()), 'refused with its size', refusal);
  await page.screenshot({ path: path.join(H.SHOTS, '7-over.png') });
  }
} catch (e) {
  console.log(e);
  ok(false, 'the run stopped: ' + e.message);
} finally {
  await H.done();
}
finish();
