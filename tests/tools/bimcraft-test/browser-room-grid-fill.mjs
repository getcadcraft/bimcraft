#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1283: Fill a room in the real /lab/bimcraft page.
 *   tools/gpu-remote/run.sh --session mw1283 --lab --timeout 600 -- tools/bimcraft-test/browser-room-grid-fill.mjs */
import { start } from './mw-bim-harness.mjs';
console.log('== starting');
process.on('exit', (c) => console.log('== node exit ' + c));
const T = await start('mw1283g', 'mw1283g', { viewport: { width: 1920, height: 1300 } });
const { page, ok, shot } = T;
page.setDefaultTimeout(90000); page.setDefaultNavigationTimeout(120000);
await T.ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-workspace', 'standard'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch { /* another origin */ } });
const LIGHT = { format: 'cadcraft-family', version: 1, key: 'fam-mw1283-light', name: 'Panel light', category: 'lighting', kind: 'generic', host: 'none', ifc: { class: 'IfcLightFixture', predefined: 'NOTDEFINED' },
  params: [{ key: 'Width', kind: 'length', value: 600 }, { key: 'Depth', kind: 'length', value: 600 }, { key: 'Height', kind: 'length', value: 80 }],
  solids: [{ id: 's1', name: 'Body', op: 'box', x0: '(-Width / 2)', y0: '(-Depth / 2)', z0: '(-Height)', x1: '(Width / 2)', y1: '(Depth / 2)', z1: '0', style: 'wood' }], booleans: [] };
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
const eqs = () => page.evaluate(() => { window.bimcraftMepEq.read(); return window.bimcraftMepEq.state.eqs.map((e) => ({ x: e.x, y: e.y, z: e.z, kind: e.kind })); });
const lights = () => page.evaluate(() => { window.bimcraftFamilies.api.read(); return window.bimcraftFamilies.state.elements.map((e) => ({ x: e.x, y: e.y, z: e.z })); });
const ceilingAt = () => page.evaluate(() => window.bimcraftPlan.state.data.derived.ceilings.map((c) => c.height));
const chain = async (pts) => { await T.tool('wall'); for (const [x, y] of pts) { await T.planClick(x, y); await T.settled(); } await page.keyboard.press('Escape'); await page.waitForTimeout(150); };
const note = () => page.evaluate(() => document.querySelector('[data-fill-note]')?.textContent || '');
const type = async (sel, v) => { await page.fill(sel, String(v)); await page.waitForTimeout(100); };
const ghost = () => page.evaluate(() => document.querySelectorAll('[data-fill-dialog][open]').length);
const undo = async () => { await click('[data-mtool="select"]'); await page.keyboard.press('Control+z'); await T.settled(); await page.waitForTimeout(400); };
const fillEq = async (x, y) => { await T.tool('equip'); await page.selectOption('[data-eq-kind]', 'diffuser'); await click('[data-eq-fill]'); await T.planClick(x, y); await page.waitForSelector('[data-fill-dialog]'); };

await T.newPlan();
await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(600);
await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.render(); });
console.log('    layout ' + await page.evaluate(() => document.querySelector('main')?.dataset.wsLayout) + ', plan ' + await page.evaluate(() => { const r = window.bimcraftPlan.view.canvas.getBoundingClientRect(); return Math.round(r.width) + ' x ' + Math.round(r.height); }));
await shot('000-start');
ok(await page.evaluate(() => { const c = window.bimcraftPlan.view.canvas, r = c.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === c; }), 'the middle of the plan is free of the bars');
await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.scale *= 0.45; pv.render(); });
console.log('== a 6 × 4 m room with a ceiling and one light on it');
await chain([[0, 0], [6000, 0], [6000, 4000], [0, 4000], [0, 0]]);
await chain([[9000, 0], [15000, 0], [15000, 2800], [11800, 2800], [11800, 6000], [9000, 6000], [9000, 0]]);
await T.tool('ceiling');
for (const [x, y] of [[3000, 2000], [10000, 1000]]) { await T.planClick(x, y); await T.settled(); }
await page.keyboard.press('Escape');
const H = (await ceilingAt());
ok(H.length === 2, 'two ceilings', H);
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => window.bimcraftFamilies.api.openFile())]);
await fc.setFiles({ name: 'light.ccfamily.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(LIGHT)) });
await T.settled(); await page.waitForTimeout(1000);
await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
const lightKey = await page.evaluate(() => { window.bimcraftFamilies.api.read(); return window.bimcraftFamilies.state.fams.find((f) => f.name === 'Panel light')?.key; });
ok(!!lightKey, 'the light family is in the project', lightKey);
await T.tool('family');
await page.selectOption('[data-fam-pfam]', lightKey);
await T.planClick(1250, 1150); await T.settled();
await page.keyboard.press('Escape');
let lt = await lights();
ok(lt.length === 1, 'one light', lt);
console.log('    light at z ' + lt[0]?.z + ', ceiling ' + H[0]);
ok(Math.abs(lt[0].z - H[0]) < 1, 'the light hangs on the ceiling', lt[0]?.z);

console.log('== Fill a room: Supply diffuser');
await fillEq(3000, 2000);
let said = await note();
console.log('    box: ' + said);
ok(/items? will be placed/.test(said), 'the box says how many', said);
ok(await page.evaluate(() => document.querySelector('[data-fill-spacing]').value.length > 0 && !document.querySelector('[data-fill-spacing]').closest('label').hidden), 'Spacing shown with its default');
await shot('01-ghost');
await click('[data-fill-ok]'); await T.settled();
said = await status();
console.log('    status: ' + said);
let E = await eqs();
ok(E.length >= 4 && E.every((e) => Math.abs(e.z - H[0]) < 1), 'placed at the ceiling height', E);
ok(E.every((e) => e.x >= 600 && e.x <= 5400 && e.y >= 600 && e.y <= 3400), 'clear of the walls');
ok(E.every((e) => Math.hypot(e.x - lt[0].x, e.y - lt[0].y) >= 599), 'none near the light');
ok(new RegExp('^' + E.length + ' items placed\\. 1 left out: too near another ceiling item\\.').test(said), 'the line says placed and left out', said);
await shot('02-placed');
await undo();
ok((await eqs()).length === 0 && (await lights()).length === 1, 'one Ctrl+Z takes them all back');

console.log('== Count, and the cap');
await fillEq(3000, 2000);
await page.selectOption('[data-fill-by]', 'count');
await type('[data-fill-count]', 6);
ok(/^[56] items will be placed/.test(await note()), 'count 6', await note());
await type('[data-fill-count]', 30); await type('[data-fill-cap]', 4);
ok(/^4 items will be placed.*over the limit of 4/.test(await note()), 'cut to the cap', await note());
await click('[data-fill-ok]'); await T.settled();
ok((await eqs()).length === 4 && /over the limit of 4/.test(await status()), 'four placed, and it says so', await status());
await undo();

console.log('== 50 at once');
await fillEq(3000, 2000);
await page.selectOption('[data-fill-by]', 'spacing');
await type('[data-fill-spacing]', 500); await type('[data-fill-wallgap]', 250); await type('[data-fill-itemgap]', 300); await type('[data-fill-cap]', 50);
let t0 = Date.now();
await click('[data-fill-ok]'); await T.settled();
console.log('    TIME 50 diffusers: ' + (Date.now() - t0) + ' ms');
ok((await eqs()).length === 50, 'fifty placed', (await eqs()).length);
t0 = Date.now(); await undo();
ok((await eqs()).length === 0, 'and taken back in one step');
await fillEq(3000, 2000);
await type('[data-fill-spacing]', 1800); await type('[data-fill-wallgap]', 600); await type('[data-fill-itemgap]', 600);
await page.keyboard.press('Escape');
await click('[data-fill-cancel]').catch(() => {});

console.log('== the L-shaped room, then a shaft in it');
const inL = (e) => e.x > 9000 && e.y > 0 && ((e.x < 15000 && e.y < 2800) || (e.x < 11800 && e.y < 6000));
await fillEq(10000, 1000);
await click('[data-fill-ok]'); await T.settled();
E = await eqs();
ok(E.length >= 4 && E.every(inL), 'no point outside the L', E.map((e) => [e.x, e.y]));
await shot('03-L');
await undo();
await T.tool('shaft');
for (const [x, y] of [[10000, 800], [11200, 800], [11200, 2000], [10000, 2000], [10000, 800]]) { await T.planClick(x, y); await T.settled(); }
await page.keyboard.press('Enter'); await T.settled();
const shafts = await page.evaluate(() => window.bimcraftSpaces.read().shafts.length);
ok(shafts === 1, 'a shaft', shafts);
await fillEq(9500, 4000);
await click('[data-fill-ok]'); await T.settled();
E = await eqs();
ok(E.length >= 3 && E.every((e) => inL(e) && !(e.x > 9400 && e.x < 11800 && e.y > 200 && e.y < 2600)), 'no point in the shaft or near it', E.map((e) => [e.x, e.y]));
await shot('04-shaft');
await undo();

console.log('== the light family fills a room too');
await T.tool('family');
await page.selectOption('[data-fam-pfam]', lightKey);
await click('[data-fam-fill]');
await T.planClick(3000, 2000); await page.waitForSelector('[data-fill-dialog]');
await click('[data-fill-ok]'); await T.settled();
lt = await lights();
said = await status();
console.log('    status: ' + said);
ok(lt.length >= 5 && lt.every((l) => Math.abs(l.z - H[0]) < 1), 'lights at the ceiling height', lt);
await shot('05-lights');
await undo();
ok((await lights()).length === 1, 'one Ctrl+Z', (await lights()).length);
await T.finish();
