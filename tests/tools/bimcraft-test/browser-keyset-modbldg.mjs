#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: tools/gpu-remote
/**
 * browser-keyset-modbldg.mjs — MW.1786 in the lab: BimCraft's Building modeler keys, Ctrl style (Settings, Menus, keys and mouse).
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1786 --lab --timeout 300 -- tools/bimcraft-test/browser-keyset-modbldg.mjs ip=<lab server>
 */
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
fs.mkdirSync('tmp', { recursive: true });
const say = (s) => { console.log(s); fs.appendFileSync('tmp/mw1786.log', s + '\n'); };
process.on('uncaughtException', (e) => { say('  error ' + e.message); process.exit(1); });
process.on('exit', (c) => say('  exit ' + c));
const ok = (c, m) => { if (c) { pass++; say('  ok   ' + m); } else { fail++; say('  FAIL ' + m); } };
// ip=<the server holding this lab>: the workstation's Chrome goes there when the public name points elsewhere
const ip = process.argv.find((x) => x.startsWith('ip='))?.slice(3);
const browser = await launch({ webgl: true, ...(ip ? { args: ['--host-resolver-rules=MAP getcadcraft.com ' + ip, '--ignore-certificate-errors'] } : {}) });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(e.message));
await page.goto(`${BASE}/lab/bimcraft?space=paper&workspace=standard`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.ccInput, null, { timeout: 60000 }).catch(async (e) => { say('  page: ' + page.url() + ' ' + (await page.title())); say('  errors: ' + problems.slice(0, 8).join(' / ')); throw e; });
await page.evaluate(() => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.input'); });
await page.reload({ waitUntil: 'networkidle' });
await page.click('[data-empty] [data-new]');
await page.waitForSelector('dialog.bc-new');
await page.fill('[data-new-name]', 'Keys test'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
await page.click('[data-new-ok]');
await page.waitForFunction(() => /^New building Keys test/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 60000 });
await page.waitForSelector('[data-plan-wrap]:not([hidden])');
await page.waitForTimeout(800);

const blur = () => page.evaluate(() => document.activeElement?.blur?.());
const pressed = (sel) => page.evaluate((s) => document.querySelector(s)?.getAttribute('aria-pressed') === 'true', sel);
const tool = () => page.evaluate(() => window.bimcraftPlan.state.tool);
const walls = () => page.evaluate(() => window.bimcraftPlan.state.data.walls.length);
const press = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(450); };
const keys = (id) => page.evaluate((i) => window.ccInput.keysOf(i).join(), id);
const openSettings = async () => { await page.click('[data-settings-open], [data-app-settings-open], .app-bar [aria-label^="Settings"]'); await page.waitForSelector('dialog[data-app-settings][open]'); };
const closeSettings = async () => { await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog[data-app-settings]').open); };
const card = (id) => page.locator(`dialog[data-app-settings] label.cc-in-card:has(input[value="${id}"])`);
async function pick(id) {
  await openSettings();
  await card(id).click();
  await page.waitForFunction((v) => document.querySelector(`input[name="ccInputStyle"][value="${v}"]`)?.checked, id);
  await page.waitForTimeout(300);
  await closeSettings();
}
// a wall drawn with the plan's own test handles, then picked with the Select tool
async function selectWall() {
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await blur();
  if (!(await pressed('[data-model-layout="plan"]')) && !(await pressed('[data-model-layout="split"]'))) await page.click('[data-model-layout="split"]');
  await page.click('[data-mtool="select"]'); await blur(); await page.waitForTimeout(200);
  const at = await page.evaluate(() => { const pv = window.bimcraftPlan.view, w = window.bimcraftPlan.state.data.walls[0], r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([w.a[0] * 0.7 + w.b[0] * 0.3, w.a[1] * 0.7 + w.b[1] * 0.3]); return [r.left + s.x, r.top + s.y]; });
  await page.mouse.click(at[0], at[1]);
  await page.waitForTimeout(400); await blur();
}

// 1: five key sets, the new one lists its keys before it is chosen
await openSettings();
const ids = await page.$$eval('dialog[data-app-settings] input[name="ccInputStyle"]', (a) => a.map((x) => x.value));
ok(ids.filter((i) => /keys$/.test(i)).join() === 'bldgkeys,pushpullkeys,draftkeys,meshkeys,modbldgkeys', 'five key sets in the chooser: ' + ids.join(' '));
const name = (await card('modbldgkeys').locator('.cc-in-cname').textContent()).trim();
ok(name === 'Building modeler keys, Ctrl style', 'the card is named ' + name);
const tip = await card('modbldgkeys').getAttribute('title') || '';
ok(['Ctrl+D', 'Ctrl+E', 'Ctrl+M', 'Ctrl+K', 'Ctrl+Alt+D', 'F2', 'F3'].every((k) => tip.includes(k)), 'its keys are listed before it is chosen');
await page.screenshot({ path: 'tmp/mw1786-list.png' });
await closeSettings();

// draw one wall (default style)
await page.click('[data-mtool="wall"]');
await page.evaluate(() => { window.bimcraftPlan.click([0, 0]); window.bimcraftPlan.click([4000, 0]); });
await page.waitForTimeout(600); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
ok((await walls()) === 1, 'one wall drawn (' + (await walls()) + ')');

await pick('modbldgkeys');
await openSettings();
ok((await page.locator('dialog[data-app-settings] [data-input-keylist] li').count()) > 8, 'the key list stays under the chosen set');
ok((await page.locator('dialog[data-app-settings] [data-input-keyclash]').count()) === 0, 'no clash line for the set');
await page.locator('dialog[data-app-settings] [data-input-about]').screenshot({ path: 'tmp/mw1786-about.png' });
await closeSettings();
ok((await keys('modify.move')) === 'Ctrl+D' && (await keys('edit.duplicate')) === 'Ctrl+Alt+D' && (await keys('osnap')) === '', 'keys: Move Ctrl+D, Duplicate Ctrl+Alt+D, snaps none');

for (const [k, t, m] of [['Control+d', 'move', 'Ctrl+D starts Move'], ['Control+e', 'rotate', 'Ctrl+E starts Rotate'], ['Control+m', 'mirror', 'Ctrl+M starts Mirror'], ['Control+u', 'array', 'Ctrl+U starts Array'], ['Control+k', 'scale', 'Ctrl+K starts Scale']]) {
  await selectWall(); await press(k);
  ok((await tool()) === t, m + ' (tool ' + (await tool()) + ')');
  if (k === 'Control+k') ok((await page.locator('dialog.cc-pal[open], dialog[data-palette][open], dialog[open]').count()) === 0, 'Ctrl+K opened no dialog');
}
ok((await walls()) === 1, 'none of them duplicated the wall');
await selectWall(); await press('Control+Shift+D');
await page.screenshot({ path: 'tmp/mw1786-copy.png' });
say('  info  after Ctrl+Shift+D: tool ' + (await tool()) + ', status: ' + (await page.locator('[data-status]').textContent()));
ok(/copy/i.test(await page.locator('[data-status]').textContent()) || (await tool()) === 'copy', 'Ctrl+Shift+D starts Copy');
await selectWall(); await press('F2'); ok(await pressed('[data-model-layout="plan"]'), 'F2 shows the plan');
await press('F3'); ok(await pressed('[data-model-layout="3d"]'), 'F3 shows the 3D view');
await page.click('[data-model-layout="split"]'); await page.waitForTimeout(400);
await blur();
await page.evaluate(() => { window.__fit = 0; document.querySelector('[data-toolbar] [data-view="iso"]')?.addEventListener('click', () => window.__fit++); });
await press("Control+'"); ok((await page.evaluate(() => window.__fit)) === 1, 'Ctrl+apostrophe fits the view');
const m0 = await pressed('[data-toolbar] [data-toggle="measure"]');
await press('m'); ok((await pressed('[data-toolbar] [data-toggle="measure"]')) !== m0, 'M turns Measure on');
await press('m');
// Duplicate is not built for walls drawn here (whatever the keys): the key must reach the same command as Edit, Duplicate
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const clearStatus = () => page.evaluate(() => { document.querySelector('[data-status]').textContent = ''; });
const menuDup = async () => { await clearStatus(); await page.evaluate(() => document.querySelector('[data-edit-menu] [data-act="duplicate"]').click()); await page.waitForTimeout(400); return status(); };
await selectWall(); const viaMenu = await menuDup();
say('  info  Edit, Duplicate on a drawn wall says: ' + viaMenu);
ok(!/Pick one/.test(viaMenu), 'the wall is really selected');
await selectWall(); await clearStatus(); await press('Control+Alt+d');
ok(viaMenu && (await status()).includes(viaMenu), 'Ctrl+Alt+D on the wall reaches Duplicate: ' + (await status()));
await selectWall(); await press('Control+Alt+k');
ok((await page.locator('dialog[open]').count()) === 1, 'Ctrl+Alt+K opens Find a command');
await press('Escape');

// reload keeps; default style gives the keys back
await page.reload({ waitUntil: 'networkidle' });
await page.waitForFunction(() => window.ccInput);
ok((await keys('modify.move')) === 'Ctrl+D', 'reload keeps the set');
await pick('cadcraft');
await page.waitForFunction(() => window.bimcraftPlan?.state?.data?.walls, null, { timeout: 30000 }).catch(() => {});
if (!(await page.evaluate(() => !!window.bimcraftPlan?.state?.data?.walls?.length))) {
  await page.click('[data-empty] [data-new]'); await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Keys again'); await page.fill('[data-new-levels]', '1'); await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await page.waitForTimeout(800);
  await page.click('[data-mtool="wall"]');
  await page.evaluate(() => { window.bimcraftPlan.click([0, 0]); window.bimcraftPlan.click([4000, 0]); });
  await page.waitForTimeout(600); await page.keyboard.press('Escape');
}
await selectWall(); const viaMenu2 = await page.evaluate(async () => { document.querySelector('[data-status]').textContent = ''; document.querySelector('[data-edit-menu] [data-act="duplicate"]').click(); await new Promise((r) => setTimeout(r, 400)); return document.querySelector('[data-status]').textContent; });
await selectWall(); await page.evaluate(() => { document.querySelector('[data-status]').textContent = ''; }); await press('Control+d');
const st2 = await page.evaluate(() => document.querySelector('[data-status]').textContent);
ok(viaMenu2 && st2 === viaMenu2, 'default style again: Ctrl+D reaches Duplicate: ' + st2);
await page.keyboard.press('Escape'); await blur();
const s0 = await pressed('[data-model-osnap]');
await press('F3'); ok((await pressed('[data-model-osnap]')) !== s0, 'default style: F3 switches object snaps');
await press('Control+k');
ok((await page.locator('dialog[open]').count()) === 1, 'default style: Ctrl+K opens Find a command');
await press('Escape');

// a real duplicate, on an element of the sample house, with each set
for (const [style, combo] of [['modbldgkeys', 'Control+Alt+d'], ['cadcraft', 'Control+d']]) {
  await pick(style);
  await page.goto(`${BASE}/lab/bimcraft?space=paper&workspace=standard`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.ccInput);
  await page.click('[data-sample-open]');
  await page.waitForFunction(() => window.bimcraftLive?.viewer && window.bimcraftLive.viewer.shownKeys && [...window.bimcraftLive.viewer.shownKeys()].length > 3, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  // real clicks over the 3D view, so the Edit buttons follow the pick as they do for a person
  await page.click('[data-model-layout="3d"]').catch(() => {});
  await page.waitForTimeout(600);
  const box = await page.evaluate(() => { const v = (window.ccViews?.list?.() || []).find((x) => x.kind === '3d'); const r = (v?.el || document.querySelector('.bc-stage canvas')).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  let started = '', tried = 0, last = '';
  for (const [fx, fy] of [[0.5, 0.5], [0.45, 0.55], [0.55, 0.55], [0.4, 0.5], [0.6, 0.5], [0.5, 0.4], [0.5, 0.62], [0.35, 0.6], [0.65, 0.6], [0.42, 0.42], [0.58, 0.42], [0.5, 0.35]]) {
    tried++;
    await page.mouse.click(box.x + box.w * fx, box.y + box.h * fy);
    await page.waitForTimeout(500); await blur();
    await page.evaluate(() => { document.querySelector('[data-status]').textContent = ''; });
    await press(combo);
    last = await page.evaluate(() => document.querySelector('[data-status]').textContent);
    if (/^Duplicated/.test(last)) { started = last; break; }
    await page.keyboard.press('Escape');
  }
  if (!started) say('  info  last status: ' + last);
  ok(!!started, style + ': ' + combo + ' starts placing a copy of a sample element (click ' + tried + '): ' + started);
  await page.keyboard.press('Escape');
}
const real = problems.filter((x) => !/status of 429/.test(x));
ok(real.length === 0, 'no console errors' + (real.length ? ': ' + real.slice(0, 3).join(' / ') : ''));
say(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
