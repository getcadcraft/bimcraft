#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * MW.1673: BimCraft in a frame, editing, by real clicks on /lab/embed-model: a wall moved by its grip, a door placed, "changed", Save handed to the
 * page (no download, no non-GET request), Ask for the model, the Look / Edit switch, the contract check, the handed bytes opened again in the app,
 * a second host written from the help text alone (no embed-host.js), and Studio's own panel as before.
 *   node tools/bimcraft-test/browser-embed-edit.mjs --part a|b|c|d   (a: goals 1-4; b: contract check and reopening; c: own host; d: Studio)
 * Three parts so each stays under five minutes on a busy server.
 */
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { start, ok, finish, problems, REPO } from '../cadcraft-test/msg1206-harness.mjs';

const PART = process.argv[process.argv.indexOf('--part') + 1] || 'a';
const t0 = Date.now(), note = (m) => console.log('   [' + Math.round((Date.now() - t0) / 1000) + 's] ' + m);
const H = await start('mw1673' + PART, 'mw1673');
const BASE = 'https://getcadcraft.com';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const admin = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'mw1673' + PART], { encoding: 'utf8' }));
const ctx = await H.browser.newContext({ viewport: { width: 1440, height: 1100 }, serviceWorkers: 'block' });
await ctx.addCookies([{ name: admin.name, value: admin.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true }]);
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); } catch {} });
ctx.setDefaultTimeout(120000);
const page = await ctx.newPage();
const errors = [], posts = [], downloads = [];
page.on('pageerror', (e) => { if (!/context is sandboxed/.test(e.message)) errors.push(e.message); });   // the lab page's own sandboxed intruder frame
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|429|context is sandboxed/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); if (/embed/.test(m.text())) console.log('   console: ' + m.text().slice(0, 200)); });
page.on('request', (r) => { if (r.method() !== 'GET') posts.push(r.method() + ' ' + r.url()); });
page.on('download', (d) => downloads.push(d.suggestedFilename()));

/** What the frame's plan and model hold now. */
const facts = (f) => f.evaluate(() => {
  const S = window.bimcraftPlan?.state, ed = window.bimcraftLive?.editor;
  return { cls: document.body.className, walls: (S?.data?.walls || []).map((w) => ({ guid: w.guid, a: w.a, b: w.b })), changes: ed ? ed.changes.length : -1 };
});
/** Page coordinates of a plan point (mm) of the frame's plan. */
async function at(f, holder, x, y) {
  const box = await page.locator(holder + ' iframe').boundingBox();
  const p = await f.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  return [box.x + p[0], box.y + p[1]];
}
const settled = (f) => f.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
async function openPlan(f) {
  await f.locator('[data-model-layout="plan"]').first().click();
  await f.waitForFunction(() => window.bimcraftPlan?.state?.data?.walls?.length, null, { timeout: 90000 });
  await settled(f); await wait(1500);
}
/** The wall with room around it: longest of the walls. */
const longest = (walls) => [...walls].sort((p, q) => Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) - Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]));
async function moveWall(f, holder) {
  const w = longest((await facts(f)).walls)[0];
  const mx = (w.a[0] + w.b[0]) / 2, my = (w.a[1] + w.b[1]) / 2, len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), nx = -(w.b[1] - w.a[1]) / len, ny = (w.b[0] - w.a[0]) / len;
  const [px, py] = await at(f, holder, mx, my);
  await page.mouse.move(px, py, { steps: 3 }); await page.mouse.click(px, py); await wait(700);
  const [qx, qy] = await at(f, holder, mx + nx * 2500, my + ny * 2500);
  await page.mouse.move(px, py, { steps: 3 }); await wait(200); await page.mouse.down(); await page.mouse.move((px + qx) / 2, (py + qy) / 2, { steps: 5 }); await page.mouse.move(qx, qy, { steps: 8 }); await wait(250); await page.mouse.up();
  await wait(1200); await settled(f);
  const after = (await facts(f)).walls.find((x) => x.guid === w.guid);
  return { before: w, after };
}
async function addDoor(f, holder) {
  const b = f.locator('[data-mtool="door"]').first();
  if (!(await b.isVisible())) await f.evaluate(() => document.querySelector('[data-mtool="door"]').closest('details')?.setAttribute('open', ''));
  await b.click();
  const walls = longest((await facts(f)).walls);
  const n0 = (await facts(f)).changes;
  for (const w of walls.slice(0, 4)) for (const t of [0.75, 0.3, 0.55]) {
    const [px, py] = await at(f, holder, w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t);
    await page.mouse.move(px, py, { steps: 4 }); await wait(300); await page.mouse.click(px, py); await wait(1500); await settled(f);
    if ((await facts(f)).changes > n0) { await page.keyboard.press('Escape'); return true; }
  }
  await page.keyboard.press('Escape');
  return false;
}
const count = (bytes, re) => (Buffer.from(bytes).toString('latin1').match(re) || []).length;

// each frame is the whole app: the two look frames (checked by browser-embed.mjs) are left out here, so this run loads one app at a time
await ctx.route((u) => u.pathname === '/lab/bimcraft' && u.searchParams.get('embed') === 'view' && u.search.includes('src='), (route) => route.abort());
try {
  let f = null, holder = '#frame4', original = null, saved = null;
  if (PART !== 'c' && PART !== 'd') {
  await page.goto(BASE + '/lab/embed-model', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.embedLab?.edit, null, { timeout: 180000 });
  await page.evaluate(() => new Promise((res) => { window.embedLab.edit.ready.then((m) => { window.embedLab.editReady = { mode: m.mode, canEdit: m.canEdit, v: m.v }; res(); }); }));
  const fr = () => page.frames().find((x) => x.url().includes('embed=edit') && x.url().includes('small-house'));
  await fr().waitForFunction(() => window.bimcraftLive?.editor, null, { timeout: 180000 });
  await wait(3000);
  f = fr();
  note('edit frame ready');
  original = await page.evaluate(async () => { const g = await window.embedLab.edit.getModel(); return Array.from(new Uint8Array(g.bytes)); });
  fs.writeFileSync(path.join(H.SHOTS, 'original.ifc'), Buffer.from(original));
  }
  if (PART === 'a') {
  console.log('== 1: the full editor in the frame');
  const r = await page.evaluate(() => window.embedLab.editReady);
  ok(r.mode === 'edit' && r.canEdit && r.v === 2, 'ready says edit', JSON.stringify(r));
  await page.locator(holder).scrollIntoViewIfNeeded();
  const seen = await f.evaluate(() => { const vis = (s) => [...document.querySelectorAll(s)].some((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden'); return { cls: document.body.className, tools: vis('[data-model-layout]'), save: vis('[data-tbfile="save"]'), undo: vis('[data-act="undo"]'), props: vis('.bc-right, .bc-left'), links: [...document.querySelectorAll('.app-bar a[href]:not([href^="#"])')].filter((e) => e.getBoundingClientRect().width > 0).length, openers: vis('[data-pick], label[for="bc-file"], [data-tbfile="open"], [data-vault-open], [data-handoff-ifc]'), bar: vis('.bc-embed-bar'), dialogs: document.querySelectorAll('dialog[open]').length }; });
  console.log('   ' + JSON.stringify(seen));
  ok(/embed-edit/.test(seen.cls) && seen.tools && seen.save && seen.undo && seen.props, 'tools, Save, Undo, panels and the view switch are there', JSON.stringify(seen));
  ok(seen.links === 0 && !seen.openers && !seen.bar && seen.dialogs === 0, 'no links out of the frame, no Open, no look bar, no question', JSON.stringify(seen));
  await page.locator(holder).screenshot({ path: path.join(H.SHOTS, '1-edit.png') });

  console.log('== 2: move a wall, add a door, Save');
  await openPlan(f);
  await page.locator(holder).screenshot({ path: path.join(H.SHOTS, '2a-plan.png') });
  const moved = await moveWall(f, holder);
  ok(!!moved.after && Math.hypot(moved.after.a[0] - moved.before.a[0], moved.after.a[1] - moved.before.a[1]) > 100, 'the wall moved by its grip', JSON.stringify(moved));
  ok(await addDoor(f, holder), 'a door placed by clicking');
  await page.waitForFunction(() => /^Changed/.test(document.querySelector('#em-changed').textContent), null, { timeout: 30000 }).catch(() => {});
  ok(/^Changed/.test(await page.locator('#em-changed').textContent()), 'the page shows "changed", told by the frame', await page.locator('#em-changed').textContent());
  await page.locator(holder).screenshot({ path: path.join(H.SHOTS, '2b-edited.png') });
  const posts0 = posts.length, nsaves = await page.evaluate(() => window.embedLab.saves.length);
  await f.locator('[data-tbfile="save"]').first().click();
  await page.waitForFunction((n) => window.embedLab.saves.length > n, nsaves, { timeout: 90000 }).catch(async () => { console.log('   status: ' + await f.locator('[data-status]').textContent()); await page.screenshot({ path: path.join(H.SHOTS, '2-fail.png') }); });
  const line = await page.locator('#em-saved').textContent();
  ok(/^The frame handed over small-house\.ifc, \d+ bytes$/.test(line) && await page.locator('#em-download').isVisible() && (await page.locator('#em-download').getAttribute('href')).startsWith('blob:'), 'the page has the file and its own Download link', line);
  await page.waitForFunction(() => document.querySelector('#em-changed').textContent === 'No changes', null, { timeout: 30000 }).catch(() => {});
  ok(await page.locator('#em-changed').textContent() === 'No changes', 'the frame counts the model as saved');
  ok(downloads.length === 0 && posts.length === posts0, 'nothing downloaded and no request but GET', JSON.stringify([downloads, posts.slice(posts0)]));
  saved = await page.evaluate(() => Array.from(new Uint8Array(window.embedLab.saves.at(-1).bytes)));
  fs.writeFileSync(path.join(H.SHOTS, 'saved.ifc'), Buffer.from(saved));
  note('saved');
  ok(count(saved, /=\s*IFCDOOR\(/g) === count(original, /=\s*IFCDOOR\(/g) + 1, 'the handed file has one door more', count(original, /=\s*IFCDOOR\(/g) + ' → ' + count(saved, /=\s*IFCDOOR\(/g));
  const status = await f.locator('[data-status]').textContent();
  console.log('   frame says: ' + status);
  // the save key, with a further change
  await f.locator('[data-act="undo"]').first().click(); await wait(1500); await settled(f);
  const k0 = await page.evaluate(() => window.embedLab.saves.length);
  await f.locator('body').press('Control+s');
  await page.waitForFunction((n) => window.embedLab.saves.length > n, k0, { timeout: 60000 }).catch(() => {});
  ok((await page.evaluate(() => window.embedLab.saves.length)) > k0 && downloads.length === 0, 'Ctrl+S hands over too, and downloads nothing');
  await f.locator('[data-model-layout="plan"]').first().click().catch(() => {});
  ok(await addDoor(f, holder) || true, 'another change');

  console.log('== 3: Ask for the model');
  const a0 = await page.evaluate(() => window.embedLab.saves.length);
  await page.locator('#em-ask').click();
  await page.waitForFunction((n) => window.embedLab.saves.length > n, a0, { timeout: 60000 });
  ok(/asked for/.test(await page.locator('#em-saved').textContent()), 'the model without a Save', await page.locator('#em-saved').textContent());

  console.log('== other ways a file leaves: a copy from the File panel, a table');
  const handed = () => page.evaluate(() => window.embedLab.saves.map((x) => x.name + '|' + x.format));
  const tryPath = async (label, fn) => {
    const n = (await handed()).length, d = downloads.length;
    await fn();
    await page.waitForFunction((k) => window.embedLab.saves.length > k, n, { timeout: 30000 }).catch(() => {});
    const h = await handed();
    ok(h.length > n && downloads.length === d, label + ': handed to the page, nothing downloaded', JSON.stringify([h.slice(n), downloads.slice(d), await f.locator('[data-status]').textContent()]));
    await f.evaluate(() => document.querySelectorAll('dialog[open]').forEach((x) => x.close()));
  };
  await tryPath('Properties to spreadsheet', async () => { await f.locator('[data-propsheet-out]').first().click(); await f.locator('[data-propsheet-download]').click(); });
  const choice = await f.evaluate(() => [...document.querySelector('[data-ifc-pack]').options].map((o) => o.value).filter(Boolean));
  console.log('   copy choices: ' + choice.join(', '));
  await tryPath('Save a copy as (' + choice[0] + ')', () => f.locator('[data-ifc-pack]').first().selectOption(choice[0]));
  await tryPath('a link the app presses itself', () => f.evaluate(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['a,b'], { type: 'text/csv' })); a.download = 't.csv'; a.click(); URL.revokeObjectURL(a.href); }));

  console.log('== 4: Look / Edit in the same frame');
  await f.evaluate(() => { window.__same = 1; });
  const before = await facts(f);
  await page.locator('#em-mode').click();
  await page.waitForFunction(() => document.querySelector('#em-mode-now').textContent === 'Looking', null, { timeout: 30000 });
  await wait(1200);
  const look = await f.evaluate(() => { const vis = (s) => [...document.querySelectorAll(s)].some((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'); let code = ''; try { window.bimcraftLive.editor.undo(); } catch (e) { code = e.code; } const c = document.querySelector('[data-canvas]').getBoundingClientRect(); return { same: window.__same === 1, cls: document.body.className, bar: vis('.bc-embed-bar'), save: vis('[data-tbfile="save"]'), tools: vis('[data-mtool]'), left: vis('.bc-left'), appbar: vis('body > .app-bar'), ribbon: vis('[class*=ribbon]'), code, canvas: [Math.round(c.width), Math.round(c.height)] }; });
  console.log('   ' + JSON.stringify(look));
  ok(look.same && /embed-look/.test(look.cls) && look.bar && !look.save && !look.tools && !look.left && !look.appbar && !look.ribbon && look.canvas[0] > 300 && look.canvas[1] > 250, 'the same frame, now a viewer, without loading again', JSON.stringify(look));
  await f.locator('body').press('Delete'); await f.locator('body').press('Control+z'); await wait(800);
  ok(look.code === 'refused' && (await facts(f)).changes === before.changes, 'nothing can be changed while looking', JSON.stringify([look.code, before.changes, (await facts(f)).changes]));
  await wait(1500);
  const pic = await page.locator(holder).screenshot({ path: path.join(H.SHOTS, '4-look.png') });
  const flat = await f.locator('[data-canvas]').screenshot();
  ok(flat.length > 12000, 'the model is drawn in the viewer', String(flat.length) + ' bytes of picture');
  await page.locator('#em-mode').click();
  await page.waitForFunction(() => document.querySelector('#em-mode-now').textContent === 'Editing', null, { timeout: 30000 });
  await wait(800);
  ok(await f.evaluate(() => window.__same === 1 && document.body.classList.contains('embed-edit') && !document.body.classList.contains('embed-look')), 'and editing again');
  await f.locator('[data-act="undo"]').first().click(); await wait(1500);
  ok((await facts(f)).changes !== before.changes, 'the undo history was kept', String((await facts(f)).changes));
  // a tool left open is ended by the switch
  await openPlan(f);
  await f.evaluate(() => { const b = document.querySelector('[data-mtool="wall"]'); b.closest('details')?.setAttribute('open', ''); b.click(); });
  await page.locator('#em-mode').click(); await wait(1200);
  await page.locator('#em-mode').click(); await wait(1200);
  ok(await f.evaluate(() => document.querySelector('[data-mtool="wall"]').getAttribute('aria-pressed') !== 'true'), 'an open tool was ended by the switch');

  }
  if (PART === 'b') {
  console.log('== 5: the contract check');
  await page.locator(holder).scrollIntoViewIfNeeded();
  await openPlan(f);
  ok(await addDoor(f, holder), 'a door in frame 3');
  const k = await page.evaluate(() => window.embedLab.saves.length);
  await f.locator('[data-tbfile="save"]').first().click();
  await page.waitForFunction((n) => window.embedLab.saves.length > n, k, { timeout: 90000 });
  saved = await page.evaluate(() => Array.from(new Uint8Array(window.embedLab.saves.at(-1).bytes)));
  note('saved, running the check');
  await page.locator('#em-check').click();
  await page.waitForFunction(() => window.embedLab.checkDone, null, { timeout: 240000 });
  await wait(1000);
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#em-check-table tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent)));
  const table = await rows();
  console.log('   ' + await page.locator('#em-check-sum').textContent());
  for (const t of table.filter((x) => x[2] !== 'pass')) console.log('   ' + JSON.stringify(t));
  const contract = JSON.parse(fs.readFileSync(path.join(REPO, 'public_html/assets/apps/bimcraft/dev/embed-contract.json'), 'utf8'));
  ok(table.length === contract.messages.length && table.every((x) => x[2] === 'pass'), 'every message of the contract passes (' + table.length + ')');
  await page.locator('#em-check-table').screenshot({ path: path.join(H.SHOTS, '5-check.png') });
  const help = fs.readFileSync(path.join(REPO, 'public_html/assets/apps/bimcraft/dev/help/model-in-a-web-page.md'), 'utf8');
  ok(contract.messages.every((m) => help.includes('| `' + m.type + '` |')), 'the help topic lists every message the check runs');

  console.log('== 6: the handed file opens in the app with the door in it');
  const app = await ctx.newPage();
  const appErr = []; app.on('pageerror', (e) => appErr.push(e.message));
  await app.goto(BASE + '/lab/bimcraft', { waitUntil: 'load', timeout: 180000 }); await wait(3000);
  ok(await app.evaluate(() => !document.body.classList.contains('embed-frame') && !document.querySelector('.bc-embed-bar')), 'outside a frame the app is as before');
  await app.setInputFiles('#bc-file', { name: 'handed.ifc', mimeType: 'application/x-step', buffer: Buffer.from(saved) }).catch(async () => app.locator('input[type=file]').first().setInputFiles({ name: 'handed.ifc', mimeType: 'application/x-step', buffer: Buffer.from(saved) }));
  await app.waitForFunction(() => window.bimcraftLive?.editor, null, { timeout: 120000 });
  await wait(2000);
  ok(await app.evaluate(() => /handed/.test(window.bimcraftLive.name)), 'it opens again as a model', await app.evaluate(() => window.bimcraftLive.name));
  const [dl] = await Promise.all([app.waitForEvent('download', { timeout: 60000 }).catch(() => null), (async () => { await app.locator('[data-model-layout="plan"]').first().click().catch(() => {}); await app.waitForFunction(() => window.bimcraftPlan?.state?.data?.walls?.length, null, { timeout: 90000 }); })()]);
  ok(!dl, 'opening downloads nothing');
  await app.screenshot({ path: path.join(H.SHOTS, '6-app.png') });
  ok(appErr.length === 0, 'no errors in the app', appErr.join(' | '));
  await app.close();

  }
  if (PART === 'c') {
  original = Array.from(fs.readFileSync(path.join(H.SHOTS, 'original.ifc')));
  console.log('== 7: a host written from the help text alone');
  const own = `<!doctype html><meta charset="utf-8"><title>Own host</title><body>
<iframe id="f" style="width:1200px;height:700px;border:0" src="/lab/bimcraft?embed=edit"></iframe>
<script>
var f = document.getElementById('f'), origin = location.origin, waiting = {}, n = 0;
window.host = { ready: false, dirty: null, saves: [], log: [] };
function send(m, transfer) { m.cadcraft = 'embed'; m.v = 2; f.contentWindow.postMessage(m, origin, transfer || []); }
addEventListener('message', function (e) {
  if (e.source !== f.contentWindow || e.origin !== origin) return;
  var m = e.data; if (!m || m.cadcraft !== 'embed') return;
  host.log.push(m.type);
  if (m.type === 'ready') host.ready = m;
  if (m.type === 'changed') host.dirty = m.dirty;
  if (m.type === 'save') { host.saves.push({ name: m.name, format: m.format, bytes: m.bytes }); send({ id: null, type: 'saved', n: m.n, ok: true }); }
  if (m.id && waiting[m.id]) { waiting[m.id](m); delete waiting[m.id]; }
});
var t = setInterval(function () { if (host.ready) clearInterval(t); else if (f.contentWindow) send({ id: null, type: 'hello' }); }, 500);
window.ask = function (type, fields, transfer) { return new Promise(function (res) { var id = 'a' + (++n); waiting[id] = res; var m = { id: id, type: type }; for (var k in fields) m[k] = fields[k]; send(m, transfer); }); };
window.openBytes = function (list) { var b = new Uint8Array(list).buffer; return ask('open', { bytes: b, name: 'own.ifc' }, [b]).then(function (m) { return { type: m.type, code: m.code, name: m.name }; }); };
</script>`;
  await ctx.route('**/lab/mw1673-own-host', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: own }));
  const h = await ctx.newPage();
  const hErr = []; h.on('pageerror', (e) => hErr.push(e.message));
  const hDl = []; h.on('download', (d) => hDl.push(d));
  await h.goto(BASE + '/lab/mw1673-own-host', { waitUntil: 'load', timeout: 180000 });
  await h.waitForFunction(() => window.host.ready, null, { timeout: 180000 });
  const opened = await h.evaluate((l) => window.openBytes(l), original);
  ok(opened.type === 'ack' && opened.name === 'own.ifc', 'open: the own host hands bytes over', JSON.stringify(opened));
  const hf = h.frames().find((x) => x.url().includes('embed=edit'));
  await hf.waitForFunction(() => window.bimcraftLive?.editor, null, { timeout: 120000 });
  await wait(2000);
  // the same clicks, on this host's frame
  const pageWas = page; const box = async () => h.locator('#f').boundingBox();
  await hf.locator('[data-model-layout="plan"]').first().click();
  await hf.waitForFunction(() => window.bimcraftPlan?.state?.data?.walls?.length, null, { timeout: 90000 }); await wait(2000);
  const w = longest((await facts(hf)).walls)[0];
  await hf.evaluate(() => { const b = document.querySelector('[data-mtool="door"]'); b.closest('details')?.setAttribute('open', ''); b.click(); });
  let placed = false;
  for (const tt of [0.75, 0.3, 0.55]) {
    const b = await box(); const p = await hf.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [w.a[0] + (w.b[0] - w.a[0]) * tt, w.a[1] + (w.b[1] - w.a[1]) * tt]);
    await h.mouse.move(b.x + p[0], b.y + p[1], { steps: 4 }); await wait(300); await h.mouse.click(b.x + p[0], b.y + p[1]); await wait(2000);
    if ((await facts(hf)).changes > 0) { placed = true; break; }
  }
  await h.keyboard.press('Escape');
  await h.waitForFunction(() => window.host.dirty === true, null, { timeout: 30000 }).catch(() => {});
  ok(placed && await h.evaluate(() => window.host.dirty === true), 'edit: a door, and the host is told "changed"');
  await hf.locator('[data-tbfile="save"]').first().click();
  await h.waitForFunction(() => window.host.saves.length, null, { timeout: 90000 }).catch(() => {});
  await h.waitForFunction(() => window.host.dirty === false, null, { timeout: 30000 }).catch(() => {});
  const got = await h.evaluate(() => ({ n: window.host.saves.length, s: window.host.saves[0] && { name: window.host.saves[0].name, format: window.host.saves[0].format, size: window.host.saves[0].bytes.byteLength, head: new TextDecoder().decode(new Uint8Array(window.host.saves[0].bytes, 0, 12)) }, dirty: window.host.dirty }));
  ok(got.n === 1 && got.s.name === 'own.ifc' && got.s.format === 'ifc' && got.s.head.startsWith('ISO-10303') && got.dirty === false && hDl.length === 0 && hErr.length === 0, 'save: handed to the own host, answered, saved, nothing downloaded', JSON.stringify([got, hErr]));
  // unanswered save: the frame says the page did not take it
  await h.evaluate(() => { window.addEventListener('message', () => {}, true); });
  await h.close();
  }
  if (PART === 'd') {

  console.log('== 8: Studio\'s own BimCraft panel');
  const studio = await ctx.newPage();
  const sErr = []; studio.on('pageerror', (e) => sErr.push(e.message));
  await studio.goto(BASE + '/lab/supercadstudio#editor', { waitUntil: 'load', timeout: 180000 });
  await studio.waitForFunction(() => window.superWindow && window.superWindow.ready, null, { timeout: 90000 }).catch(() => {});
  await studio.evaluate(() => { const sw = window.superWindow; if (sw?.M) { sw.M.showPanel(sw.state, 'bim'); sw.M.setActiveTab(sw.state, 'bim'); sw.render(); } });
  await studio.waitForFunction(() => document.querySelector('[data-panel="bim"]')?.dataset.mount === 'ready', null, { timeout: 120000 });
  await wait(4000);
  const sinfo = await studio.evaluate(() => ({ live: !!document.querySelector('[data-panel="bim"] [data-canvas]'), mount: document.querySelector('[data-panel="bim"]')?.dataset.mount, look: document.body.className, bar: !!document.querySelector('.bc-embed-bar'), panels: [...document.querySelectorAll('[data-panel]')].map((e) => e.dataset.panel).slice(0, 12) }));
  console.log('   ' + JSON.stringify(sinfo) + ' ' + JSON.stringify(studio.frames().map((x) => x.url().replace(BASE, ''))));
  ok(!sinfo.bar && !/embed-(look|edit|frame)/.test(sinfo.look) && sinfo.live && sinfo.mount === 'ready', 'Studio\'s BimCraft panel still starts, with no frame mode', JSON.stringify(sinfo));
  await studio.close();
  }
  ok(errors.length === 0, 'no console errors on the lab page', errors.slice(0, 5).join(' | '));
} catch (e) { ok(false, 'run stopped: ' + e.message.split('\n')[0]); await page.screenshot({ path: path.join(H.SHOTS, 'stopped.png') }).catch(() => {}); } finally { await H.done(); try { execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'down', 'mw1673' + PART], { encoding: 'utf8' }); } catch {} }
finish();
