#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-model-tabs.mjs (MW.1683): project tabs in the real /lab page. The sample house is duplicated into a new tab, each tab is
 * edited and undone on its own, the two are shown side by side with what differs, saved, recovered after a reload, closed and limited.
 *   timeout 300 node tools/bimcraft-test/browser-model-tabs.mjs [--side | --files | --limit | --open] [--shots <dir>]   (as root)
 * Four parts, each under the server's time limit: the tabs and undo; --side side by side; --files saving, recovery and closing; --limit six tabs, rename, reorder; --open New tab, Open in a new tab and added models.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie } from '../gpu-remote/browser.mjs';

const PART = process.argv.includes('--side') ? 'side' : process.argv.includes('--files') ? 'files' : process.argv.includes('--limit') ? 'limit' : process.argv.includes('--open') ? 'open' : 'tabs';
const BASE = 'https://getcadcraft.com';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' - ' + (typeof d === 'string' ? d : JSON.stringify(d)) : '')); } };
const browser = await launch({ webgl: true, args: ['--host-resolver-rules=MAP getcadcraft.com 127.0.0.1'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true, locale: 'en-US' });
const problems = [];
const page = await ctx.newPage();
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
page.on('console', (m) => { if (m.type() === 'error' && !/status of (404|429)/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => { if (e.message !== 'Unexpected end of input') problems.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 4).join(' | ')); });
page.on('dialog', (d) => d.accept().catch(() => {}));
const E = '/assets/apps/bimcraft/dev/';
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const settled = async () => { await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return !s || (!s.busy && !s.reloading && !s.queue.length); }, null, { timeout: 90000 }); await page.waitForTimeout(700); };
const tabs = () => page.evaluate(() => window.bimcraftTabs.state());
const idle = () => page.waitForTimeout(900);
const snap = () => page.evaluate(async (E) => {
  const OPS = await import(E + 'model-ops.js'), MW = await import(E + 'model-walls.js'), L = await import(E + 'model-levels.js'), { ModelWriter } = await import(E + 'model-write.js');
  const ed = window.bimcraftLive.editor, w = new ModelWriter(ed.W, ed.api, ed.mid);
  const walls = MW.readWalls(w);
  return { walls: walls.map((x) => x.guid + ':' + x.a.map(Math.round) + ':' + x.b.map(Math.round)).sort().join(';'), doors: ed.api.GetLineIDsWithType(ed.mid, ed.W.IFCDOOR).size(), changes: ed.changes.length,
    levels: L.readLevels(w).map((l) => l.name + ':' + Math.round(l.elevation)).join(), name: window.bimcraftLive.name, shown: document.querySelector('[data-canvas]').viewer.allKeys().size };
}, E);
const drawOn = async () => { if (!(await page.evaluate(() => !!window.bimcraftPlan?.state?.on))) await page.click('[data-model-toggle]'); await settled(); };
/** Move the first wall 600 mm sideways, add a door on another, lift the top level: each one undo step. */
const edit = (what) => page.evaluate(async ([E, what]) => {
  const OPS = await import(E + 'model-ops.js'), L = await import(E + 'model-levels.js'), MW = await import(E + 'model-walls.js'), { ModelWriter } = await import(E + 'model-write.js');
  const A = window.bimcraftPicture.ext, ed = window.bimcraftLive.editor, w = new ModelWriter(ed.W, ed.api, ed.mid);
  A.prepareWorkspace();
  const walls = MW.readWalls(w).filter((x) => Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) > 2500);
  if (what === 'move') { const x = walls[0], d = [x.b[0] - x.a[0], x.b[1] - x.a[1]], n = Math.hypot(...d), o = [-d[1] / n * 600, d[0] / n * 600]; A.commit(OPS.changeWall(x.guid, { a: [x.a[0] + o[0], x.a[1] + o[1]], b: [x.b[0] + o[0], x.b[1] + o[1]] }), { label: 'Move wall', verb: 'Moved' }); }
  if (what === 'door') { const x = walls[walls.length - 1]; A.commit(OPS.placeOpening({ wall: x.guid, typeKey: 'door-single', offset: 700, width: 900, height: 2100 }), { label: 'New door', verb: 'Placed' }); }
  if (what === 'level') { const lv = L.readLevels(w); const top = lv[lv.length - 1]; A.commit(OPS.changeLevel(top.guid, { elevation: top.elevation + 250 }), { label: 'Level', verb: 'Changed' }); }
  if (what === 'wall') { A.commit(OPS.drawWalls({ storey: L.readLevels(w)[0].guid, segs: [{ a: [-4000, -4000], b: [-1000, -4000] }], typeKey: MW.typeAt('int-2x4', 200), height: 2700 }), { label: 'Extra wall', verb: 'Drew' }); }
}, [E, what]).then(settled);
const tab = async (i) => { const t = await tabs(); await page.click(`[data-ptab="${t.tabs[i].id}"] [role="tab"]`); await page.waitForFunction((id) => window.bimcraftTabs.frontId === id && !!window.bimcraftLive.editor, t.tabs[i].id, { timeout: 60000 }); await settled(); await idle(); };
const ctrlZ = async () => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settled(); };

try {
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('mt-set')) { sessionStorage.setItem('mt-set', '1'); localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('cc-autofocus', 'off'); } } catch (e) { /* none */ } });
  await page.goto(BASE + '/lab/bimcraft?space=paper&workspace=standard', { waitUntil: 'load', timeout: 120000 });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 });

  if (PART === 'tabs') {
  console.log('== 1. the sample house, duplicated');
  await page.click('[data-sample-open]');
  await page.waitForFunction(() => !!window.bimcraftLive?.editor && !!window.bimcraftTabs, null, { timeout: 90000 });
  await settled();
  await drawOn();
  ok(await page.evaluate(() => document.querySelector('[data-tabstrip]').hidden), 'one model: no tab strip');
  const first = await snap();
  const t0 = Date.now();
  await page.click('[data-tab-dup]');
  await page.waitForFunction(() => window.bimcraftTabs.size === 2 && /copy of its own/.test(document.querySelector('[data-status]').textContent), null, { timeout: 90000 });
  console.log('   duplicate took ' + (Date.now() - t0) + ' ms');
  await settled(); await idle();
  let t = await tabs();
  ok(/ copy$/.test(t.tabs[1].name) && t.front === t.tabs[1].id, 'a second tab "… copy" is in front', t);
  ok(t.tabs[1].unsaved && t.tabs[1].changes === 0, 'it is unsaved and its undo list is empty', t.tabs[1]);
  let c = await snap();
  ok(c.walls === first.walls && c.doors === first.doors && c.shown === first.shown, 'it shows the same model', [c.shown, first.shown]);
  await page.click('[data-tab-side]'); await page.waitForSelector('[data-side]:not([hidden])'); await page.check('[data-side-diff]'); await idle();
  ok(/0 added, 0 removed, 0 changed/.test(await page.textContent('[data-side-summary]')), 'an untouched copy has no differences', await page.textContent('[data-side-summary]'));
  await page.click('[data-side-close]'); await idle();
  await drawOn();
  await edit('move'); await edit('door'); await edit('level');
  c = await snap();
  ok(c.walls !== first.walls && c.doors === first.doors + 1 && c.levels !== first.levels && c.changes === 3, 'copy: wall moved, door added, level raised (3 steps)', [c.doors, first.doors, c.changes, await status()]);
  await shot('1-copy');

  console.log('== 2. the first tab is unchanged; each tab undoes its own');
  await tab(0);
  let a = await snap();
  ok(a.walls === first.walls && a.doors === first.doors && a.levels === first.levels && a.changes === 0 && a.shown === first.shown, 'first tab unchanged', [a.doors, a.changes, a.shown, first.shown]);
  await drawOn();
  await edit('wall');
  const a1 = await snap();
  await tab(1);
  const b1 = await snap();
  ok(b1.changes === 3 && b1.walls === c.walls && b1.levels === c.levels, 'the copy kept its three steps', b1.changes);
  await ctrlZ();
  const b2 = await snap();
  ok(b2.changes === 2 && b2.levels === first.levels && b2.walls === c.walls, 'Ctrl+Z in the copy takes back its newest step (the level) only', [b2.changes, b2.levels]);
  await tab(0);
  ok((await snap()).walls === a1.walls, 'the first tab still has its own wall');
  await ctrlZ();
  const a2 = await snap();
  ok(a2.changes === 0 && a2.walls === first.walls, 'Ctrl+Z in the first takes back its wall only', a2.changes);
  await page.click('[data-act="redo"]'); await settled();
  ok((await snap()).walls === a1.walls, 'Redo works in the first tab');
  await tab(1);
  ok((await snap()).changes === 2, 'and left the copy alone');
  await page.click('[data-act="redo"]'); await settled();
  ok((await snap()).levels === c.levels, 'Redo works in the copy');

  console.log('== 3. view state per tab');
  await page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer; v.view('top'); });
  const camB = await page.evaluate(() => document.querySelector('[data-canvas]').viewer.camera.position.toArray().map((n) => Math.round(n)));
  await tab(0);
  const camA = await page.evaluate(() => document.querySelector('[data-canvas]').viewer.camera.position.toArray().map((n) => Math.round(n)));
  await tab(1);
  const camB2 = await page.evaluate(() => document.querySelector('[data-canvas]').viewer.camera.position.toArray().map((n) => Math.round(n)));
  ok(String(camB) === String(camB2) && String(camA) !== String(camB), 'the camera of each tab comes back', [camB, camA, camB2]);

  } else if (PART === 'side') {
  await page.click('[data-sample-open]');
  await page.waitForFunction(() => !!window.bimcraftLive?.editor && !!window.bimcraftTabs, null, { timeout: 90000 }); await settled();
  await page.click('[data-tab-dup]'); await page.waitForFunction(() => window.bimcraftTabs.size === 2, null, { timeout: 90000 }); await settled(); await idle();
  await drawOn(); await edit('move'); await edit('door'); await edit('level');
  await tab(0); await drawOn(); await edit('wall');
  const a1 = await snap();
  console.log('== 4. side by side');
  await tab(0);
  await page.click('[data-tab-side]');
  await page.waitForSelector('[data-side]:not([hidden])', { timeout: 60000 }); await idle();
  ok(await page.evaluate(() => [...document.querySelectorAll('[data-side-title]')].map((x) => x.textContent).join('|')).then((s) => / copy$/.test(s.split('|')[1])), 'each pane is titled with its tab');
  await page.check('[data-side-diff]'); await idle();
  const list = await page.evaluate(() => ({ summary: document.querySelector('[data-side-summary]')?.textContent, added: [...document.querySelectorAll('[data-side-group="added"] button')].map((b) => b.textContent),
    changed: [...document.querySelectorAll('[data-side-group="changed"] button')].map((b) => b.textContent), words: [...document.querySelectorAll('[data-side-words] li')].map((b) => b.textContent) }));
  console.log('   ', JSON.stringify(list).slice(0, 600));
  ok(list.added.some((x) => /^Door/.test(x)), 'the new door is listed as added', list.added);
  ok(list.changed.some((x) => /^Wall/.test(x)), 'the moved wall is listed as changed', list.changed);
  ok(list.words.some((x) => /^Level .*height/.test(x)), 'the level height is said in words', list.words);
  await shot('4-side-3d');
  const pos = () => page.evaluate(() => [...document.querySelectorAll('[data-side-3d]')].map((c) => c.viewer.camera.position.toArray().map((n) => n.toFixed(2)).join()));
  const box = await page.locator('[data-side-pane="left"] [data-side-3d]').boundingBox();
  const p0 = await pos();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 30, { steps: 6 }); await page.mouse.up(); await idle();
  const p1 = await pos();
  ok(p1[0] !== p0[0] && p1[0] === p1[1], 'orbit turns both together', [p0, p1]);
  await page.uncheck('[data-side-link]');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 - 90, box.y + box.height / 2, { steps: 5 }); await page.mouse.up(); await idle();
  const p2 = await pos();
  ok(p2[0] !== p1[0] && p2[1] === p1[1], 'unlinked: only the pane dragged turns', [p1, p2]);
  await page.check('[data-side-link]');
  await page.click('[data-side-group="changed"] button'); await idle();
  await shot('4-side-zoomed');
  await page.click('[data-side-mode="plan"]'); await idle();
  await shot('4-side-plan');
  const inked = await page.evaluate(() => [...document.querySelectorAll('[data-side-2d]')].map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; }));
  ok(inked[0] > 500 && inked[1] > 500, 'plan: both panes draw', inked);
  const box2 = await page.locator('[data-side-pane="right"] [data-side-2d]').boundingBox();
  await page.mouse.click(box2.x + box2.width / 2, box2.y + box2.height / 2); await page.waitForSelector('dialog[open]');
  ok(/Switch to the tab/.test(await page.textContent('dialog[open]')), 'a click in the right pane asks to switch');
  await page.click('dialog[open] button[value="cancel"]');
  await idle();
  await page.keyboard.press('Escape'); await idle();
  if (!(await page.evaluate(() => document.querySelector('[data-side]').hidden))) console.log('   esc diag', await page.evaluate(() => [document.activeElement?.tagName, document.activeElement?.className, [...document.querySelectorAll('dialog[open]')].map((d) => d.className + ' ' + d.textContent.slice(0, 80))]));
  ok(await page.evaluate(() => document.querySelector('[data-side]').hidden), 'Esc ends side by side');
  ok((await snap()).walls === a1.walls, 'and the front tab is as it was');

  } else if (PART === 'files') {
  console.log('== 0. set up two tabs for the second half');
  await page.click('[data-sample-open]');
  await page.waitForFunction(() => !!window.bimcraftLive?.editor && !!window.bimcraftTabs, null, { timeout: 90000 }); await settled();
  await drawOn(); await edit('wall');
  await page.click('[data-tab-dup]'); await page.waitForFunction(() => window.bimcraftTabs.size === 2, null, { timeout: 90000 }); await settled(); await idle();
  await drawOn(); await edit('door');
  await tab(0);
  let t;
  console.log('== 5. save each; then one more step, and reload');
  const saveAs = async (name) => {
    const dl = page.waitForEvent('download', { timeout: 60000 });
    await page.click('[data-save]');
    if (name) { await page.waitForSelector('[data-tab-filename]'); await page.fill('[data-tab-filename]', name); await page.click('dialog[open] button[value="ok"]'); }
    const review = await page.waitForSelector('dialog[open]', { timeout: 2500 }).catch(() => null);
    if (review) console.log('   dialog after Save:', (await review.textContent()).slice(0, 120));
    const d = await dl; await settled(); return d.suggestedFilename();
  };
  await page.evaluate(() => { window.showSaveFilePicker = undefined; const s = JSON.parse(localStorage.getItem('bimcraft.settings') || '{}'); s.exportReview = false; s.saveRoomCheck = false; localStorage.setItem('bimcraft.settings', JSON.stringify(s)); });
  const n1 = await saveAs(null);
  await tab(1);
  const n2 = await saveAs('House with door');
  console.log('   saved:', n1, '|', n2);
  ok(n2 === 'House with door.ifc' && n1 !== n2, 'each tab saves to its own file; the duplicate asked for its name', [n1, n2]);
  t = await tabs();
  ok(!t.tabs[0].unsaved && !t.tabs[1].unsaved && t.tabs[1].name === 'House with door', 'both marked saved, the tab follows the file', t.tabs);
  await edit('wall');
  const third = await snap();
  await page.waitForTimeout(6000);
  await page.reload({ waitUntil: 'load', timeout: 120000 });
  await page.waitForSelector('[data-autosave-recover]', { timeout: 60000 });
  const rows = await page.evaluate(() => [...document.querySelectorAll('[data-autosave-row] strong')].map((x) => x.textContent));
  ok(rows.length === 2, 'both tabs are offered back', rows);
  await shot('5-offer');
  await page.click('[data-autosave-row] [data-autosave-recover] >> nth=0');
  await page.waitForFunction(() => document.querySelectorAll('[data-autosave-row]').length === 1, null, { timeout: 90000 }); await settled(); await idle();
  await page.click('[data-autosave-row] [data-autosave-recover] >> nth=0');
  await page.waitForFunction(() => window.bimcraftTabs.size === 2 && !document.querySelector('[data-autosave-row]'), null, { timeout: 90000 }); await settled(); await idle();
  t = await tabs();
  ok(t.tabs.length === 2 && t.tabs[1].name === 'House with door', 'two tabs again, in their order, with their names', t.tabs);
  ok(!t.tabs[0].unsaved && t.tabs[1].unsaved, 'the one with the unsaved step is marked unsaved', t.tabs);
  if (t.front !== t.tabs[1].id) await tab(1);
  const rec = await snap();
  ok(rec.walls === third.walls && rec.doors === third.doors, 'with the unsaved step in it');

  console.log('== 6. close asks by name; the seventh tab is refused');
  await page.click(`[data-ptab="${t.tabs[1].id}"] [data-tab-close]`);
  await page.waitForSelector('dialog[open]');
  ok(/House with door/.test(await page.textContent('dialog[open]')), 'closing a tab with unsaved changes asks by name');
  await page.click('dialog[open] button[value="cancel"]'); await idle();
  ok((await tabs()).tabs.length === 2, 'Cancel keeps it');
  await page.click(`[data-ptab="${t.tabs[1].id}"] [data-tab-close]`);
  await page.waitForSelector('dialog[open]'); await page.click('dialog[open] button[value="discard"]');
  await page.waitForFunction(() => window.bimcraftTabs.size === 1 && !!window.bimcraftLive.editor && document.querySelector('[data-tabstrip]').hidden, null, { timeout: 90000 }).catch(() => {}); await settled();
  ok(await page.evaluate(() => document.querySelector('[data-tabstrip]').hidden), 'one tab left: the strip goes');
  } else if (PART === 'open') {
  console.log('== 7. new tab, open in a new tab, a model added to a tab');
  let t;
  const HOUSE = fs.readFileSync(new URL('../../public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc', import.meta.url));
  const file = (name) => ({ name, mimeType: 'application/x-step', buffer: HOUSE });
  const models = () => page.evaluate(() => window.bimcraftModels.list().length);
  await page.click('[data-sample-open]');
  await page.waitForFunction(() => !!window.bimcraftLive?.editor && !!window.bimcraftTabs, null, { timeout: 90000 }); await settled();
  await page.evaluate(async (b) => { await window.bimcraftModels.add(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], 'services.ifc')); }, HOUSE.toString('base64')); await settled();
  ok(await models() === 2, 'two models in the one tab');
  await page.click('[data-tab-new]'); await page.waitForSelector('dialog[open]'); await page.click('dialog[open] button[value="cancel"]'); await settled(); await idle();
  ok((await tabs()).tabs.length <= 1 && await models() === 2, 'New tab cancelled: the tab before is back as it was', await tabs());
  await page.click('[data-tab-new]'); await page.waitForSelector('dialog[open]'); await page.click('dialog[open] button[value="ok"]');
  await page.waitForFunction(() => window.bimcraftTabs.size === 2 && !!window.bimcraftLive.editor, null, { timeout: 90000 }); await settled(); await idle();
  ok(await models() === 1, 'a new building in its own tab, without the other tab’s models', await tabs());
  await page.setInputFiles('[data-tab-file]', file('other-house.ifc'));
  await page.waitForFunction(() => window.bimcraftTabs.size === 3 && /other-house/.test(window.bimcraftLive.name), null, { timeout: 90000 }); await settled(); await idle();
  ok((await tabs()).tabs.map((x) => x.name).join().includes('other-house'), 'Open in a new tab adds a tab', (await tabs()).tabs.map((x) => x.name));
  await tab(0);
  ok(await models() === 2, 'the first tab still has its added model');
  await page.setInputFiles('[data-tab-file]', file('services.ifc')); await idle();
  await settled();
  const n = (await tabs()).tabs.length;
  await tab(1); await page.click('[data-tab-dup]');
  await page.waitForFunction((k) => window.bimcraftTabs.size === k && /copy of its own/.test(document.querySelector('[data-status]').textContent), n + 1, { timeout: 90000 }); await settled();
  ok((await tabs()).tabs.length === n + 1, 'a new building duplicates too');
  await tab(0); await page.click('[data-tab-dup]');
  await page.waitForFunction((k) => window.bimcraftTabs.size === k && /copy of its own/.test(document.querySelector('[data-status]').textContent), n + 2, { timeout: 90000 }); await settled(); await idle();
  ok(await models() === 2, 'the duplicate of a tab with an added model has its own copy of both');
  await shot('7-open');
  console.log('== 8. a file already open; a shared session');
  const PATH = new URL('../../public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc', import.meta.url).pathname;
  t = await tabs();
  for (const x of t.tabs.slice(-2)) { await page.click(`[data-ptab="${x.id}"] [data-tab-close]`); const d = await page.waitForSelector('dialog[open]', { timeout: 20000 }).catch(() => null); if (d) await page.click('dialog[open] button[value="discard"]'); await page.waitForFunction((id) => !window.bimcraftTabs.state().tabs.some((y) => y.id === id), x.id, { timeout: 60000 }); await settled(); await idle(); }
  ok((await tabs()).tabs.length === n, 'two tabs closed and their changes discarded', (await tabs()).tabs.length);
  await page.setInputFiles('[data-tab-file]', PATH);
  await page.waitForFunction((k) => window.bimcraftTabs.size === k && window.bimcraftLive.name === 'sample-house.ifc', n + 1, { timeout: 90000 }); await settled(); await idle();
  const had = (await tabs()).front;
  await tab(0);
  await page.setInputFiles('[data-tab-file]', PATH); await idle(); await settled();
  t = await tabs();
  ok(t.tabs.length === n + 1 && t.front === had && /already open/.test(await status()), 'the same file again goes to its tab', [t.tabs.length, await status()]);
  await page.evaluate(() => { window.bimcraftLive.live = { client: null }; });
  await page.click(`[data-ptab="${t.tabs[0].id}"] [role="tab"]`); await idle();
  ok((await tabs()).front === had && /shared session/.test(await status()), 'changing tabs in a shared session is refused in words', await status());
  await page.evaluate(() => { window.bimcraftLive.live = null; });
  } else {
  console.log('== 6b. six tabs');
  await page.click('[data-sample-open]');
  await page.waitForFunction(() => !!window.bimcraftLive?.editor && !!window.bimcraftTabs, null, { timeout: 90000 }); await settled();
  let t;
  for (let i = 0; i < 5; i++) { const d0 = Date.now(); await page.click('[data-tab-dup]'); await page.waitForFunction((n) => window.bimcraftTabs.size === n && /copy of its own/.test(document.querySelector('[data-status]').textContent), i + 2, { timeout: 90000 }); await settled(); await page.evaluate(() => { document.querySelector('[data-status]').textContent = ''; }); console.log('   duplicate ' + (i + 2) + ' took ' + (Date.now() - d0) + ' ms'); }
  t = await tabs();
  ok(t.tabs.length === 6 && new Set(t.tabs.map((x) => x.name)).size === 6, 'six tabs, six names', t.tabs.map((x) => x.name));
  await page.click('[data-tab-dup]'); await idle();
  ok((await tabs()).tabs.length === 6 && /memory/.test(await status()), 'the seventh is refused, naming memory', await status());
  const times = await page.evaluate(async () => { const T = window.bimcraftTabs, out = []; for (const i of [0, 1, 0]) { const t0 = performance.now(); await T.switchTo(T.state().tabs[i].id); out.push(Math.round(performance.now() - t0)); } return out; });
  console.log('   switching with six tabs open took ' + times.join(', ') + ' ms');
  await settled(); await idle();
  t = await tabs();
  await page.dblclick(`[data-ptab="${t.tabs[0].id}"] [role="tab"]`);
  await page.fill('[data-tab-rename]', 'Original'); await page.press('[data-tab-rename]', 'Enter'); await idle();
  ok((await tabs()).tabs[0].name === 'Original', 'double-click renames');
  await page.dragAndDrop(`[data-ptab="${t.tabs[1].id}"]`, `[data-ptab="${t.tabs[0].id}"]`); await idle();
  ok((await tabs()).tabs[0].id === t.tabs[1].id, 'dragging reorders');
  await shot('6-six-tabs');
  }
} catch (e) {
  ok(false, 'the run stopped', e.message);
  console.log('   status:', await status().catch(() => ''));
  await shot('stopped');
}
ok(problems.length === 0, 'no page errors', problems.slice(0, 6));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
