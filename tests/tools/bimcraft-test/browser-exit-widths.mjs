#!/usr/bin/env node
// lane: browser
// time-limit: 290
// gpu-with: tools/bimcraft-test/fixtures/exit-widths.ifc
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-exit-widths.mjs — MW.1296 on the real /lab/bimcraft page: Exit widths by occupant scenario in People in the building, on
 * fixtures/exit-widths.ifc (office 60 m², meeting 30 m², corridor; exits of 900 and 800 mm; made by exit-widths-test.mjs).
 *   tools/gpu-remote/run.sh --session <name> --lab --timeout 600 -- tools/bimcraft-test/browser-exit-widths.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tmp/shots/exit-widths');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + JSON.stringify(d).slice(0, 900) + ')' : '')); } };

const browser = await launch({ webgl: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read'] } })); localStorage.setItem('cc-addons:bimcraft', JSON.stringify({ on: { python: true } })); } catch (e) { /* private mode */ } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 4\d\d|429|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  const openFile = async (file) => {
    await page.goto(BASE + '/lab/bimcraft?space=paper&lang=en', { waitUntil: 'networkidle', timeout: 90000 });
    await page.setInputFiles('[data-file]', file);
    await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  };
  const openSection = async () => {
    await page.evaluate(() => { const d = document.querySelector('[data-eg48-details]'); d.closest('details.bc-sec, section')?.querySelector('[data-af="closed"]')?.click(); if (!d.open) d.querySelector('summary').click(); });
    await page.waitForSelector('[data-eg48-w]', { state: 'attached' });
    await page.evaluate(() => { const d = document.querySelector('[data-eg48-w]'); d.scrollIntoView(); if (!d.open) d.querySelector('summary').click(); });
    await page.waitForSelector('[data-eg48-w-check]');
  };
  const status = () => page.textContent('[data-status]');
  const saveLabel = () => text('[data-save]');   // "Save as IFC (n)": n undo steps since opening
  const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent || '', sel);
  const blocks = () => page.evaluate(() => [...document.querySelectorAll('[data-eg48-w-block]')].map((b) => ({ name: b.dataset.eg48WBlock,
    rooms: [...b.querySelectorAll('[data-eg48-w-rooms] tbody tr')].map((r) => [...r.cells].map((c) => c.textContent)),
    doors: [...b.querySelectorAll('[data-eg48-w-doors] tbody tr')].map((r) => [...r.cells].map((c) => c.textContent)) })));
  const sel = () => page.evaluate(() => { const s = document.querySelector('[data-eg48-w-sel]'); return { value: s.value, all: [...s.options].map((o) => o.value), m2: document.querySelector('[data-eg48-w-m2]').value }; });
  const probs = () => page.evaluate(() => window.ccProblems.store.list({}).filter((p) => p.id.startsWith('bimcraft.exitwidths')).map((p) => ({ id: p.id, code: p.code, text: p.text, at: p.where?.at || null, about: p.about.map((a) => a.id) })));

  const FILE = path.join(ROOT, 'tools/bimcraft-test/fixtures/exit-widths.ifc');
  await openFile(FILE);
  await openSection();

  console.log('== scenarios and the empty width');
  let s = await sel();
  ok(s.value === 'Working day' && s.all.length === 1 && s.m2 === '10', 'Working day is there, 10 m² per person', s);
  ok(await page.inputValue('[data-eg48-w-mm]') === '', 'no width per person is filled in');
  const changes0 = await saveLabel();
  await page.click('[data-eg48-w-check]');
  ok(/Type the width each person needs/.test(await status()) && (await blocks()).length === 0, 'with the box empty: the message and no verdict', await status());
  ok(await saveLabel() === changes0 && !/\(\d/.test(changes0), 'a check changes nothing in the model', changes0);

  await page.fill('[data-eg48-w-name]', 'Event');
  await page.click('[data-eg48-w-add]');
  await page.waitForFunction(() => document.querySelector('[data-eg48-w-sel]')?.value === 'Event');
  await page.fill('[data-eg48-w-m2]', '2');
  await page.press('[data-eg48-w-m2]', 'Tab');
  await page.waitForFunction(() => document.querySelector('[data-eg48-w-m2]')?.value === '2');
  await page.click('[data-eg48-w-counts-box] summary');
  const meeting = await page.evaluate(() => [...document.querySelectorAll('[data-eg48-w-count]')].find((i) => /Meeting/.test(i.dataset.room)).dataset.eg48WCount);
  await page.fill('[data-eg48-w-count="' + meeting + '"]', '40');
  await page.press('[data-eg48-w-count="' + meeting + '"]', 'Tab');
  await page.waitForFunction((id) => document.querySelector('[data-eg48-w-count="' + id + '"]')?.value === '40', meeting);
  ok(/\(3\)/.test(await saveLabel()), 'adding, the area and the count are one undo step each', await saveLabel());

  console.log('== check');
  await page.fill('[data-eg48-w-mm]', '5');
  await page.click('[data-eg48-w-check]');
  await page.waitForSelector('[data-eg48-w-block]');
  let b = await blocks();
  console.log('        ' + JSON.stringify(b));
  ok(b.length === 2 && b[0].name === 'Working day' && b[1].name === 'Event', 'one block per scenario');
  ok(b.every((x) => x.rooms.length === 3 && x.doors.length === 4 && x.doors.every((d) => d[4] === 'OK')), 'at 5 mm: three rooms, two exits and two doors on the way, all OK', b);
  await page.fill('[data-eg48-w-mm]', '25');
  await page.click('[data-eg48-w-check]');
  await page.waitForFunction(() => document.querySelector('[data-eg48-w-result="short"]'));
  b = await blocks();
  console.log('        ' + JSON.stringify(b[1].doors));
  const shortExits = b[1].doors.filter((d) => /^Exit/.test(d[0]) && /Short by/.test(d[4]));
  ok(b[0].doors.every((d) => d[4] === 'OK') && shortExits.length === 1 && /800 mm/.test(shortExits[0][3]) && /Short by 200 mm/.test(shortExits[0][4]), 'at 25 mm: Working day OK; in Event one exit is short, by 200 mm', shortExits);
  ok(/design aid, not a fire-safety certificate/.test(await text('[data-eg48-w-warning]')), 'the table carries the design-aid sentence');
  await page.screenshot({ path: path.join(SHOTS, 'table.png') });

  console.log('== Problems');
  const p = await probs();
  console.log('        ' + JSON.stringify(p));
  ok(p.length >= 1 && p.every((x) => x.code === 'people.exit.short' && x.about.length === 1 && x.at && /Ground/.test(x.text) && /plan point/.test(x.text)), 'each shortfall is in Problems with door, level and plan point', p);
  await page.evaluate(() => window.ccProblems.open());
  await page.waitForSelector('[data-problem="' + p[0].id + '"]');
  const view = () => page.screenshot({ clip: { x: 300, y: 200, width: 850, height: 650 } });
  const width800 = () => page.evaluate(() => [...document.querySelectorAll('input')].some((i) => i.value === '800' && i.offsetParent));
  const before = await view(), had = await width800();
  await page.click('[data-problem="' + p[0].id + '"] [data-problem-show]');
  await page.waitForTimeout(1500);
  const after = await view();
  ok(!had && await width800(), 'clicking the finding selects the 800 mm door (its properties show)');
  ok(!before.equals(after), 'and the view moves to it');
  await page.screenshot({ path: path.join(SHOTS, 'problem.png') });

  const [csv] = await Promise.all([page.waitForEvent('download'), page.click('[data-eg48-w-save]')]);
  const body = fs.readFileSync(await csv.path(), 'utf8');
  ok(/exit-widths\.csv/.test(csv.suggestedFilename()) && /short by 200 mm/.test(body) && /design aid/.test(body), 'CSV of the table, with the sentence', body.slice(0, 300));

  console.log('== Python and the assistant');
  const run = async (code) => {
    await page.evaluate((c) => { const ta = document.querySelector('.pyp-ta'); ta.value = 'import cadcraft as cc\nimport json\n' + c; ta.dispatchEvent(new Event('input')); document.querySelector('.pyp-con').textContent = ''; [...document.querySelectorAll('.pyp-bar .pyp-b')].find((x) => x.textContent.trim() === 'Run').click(); }, code);
    await page.waitForFunction(() => /Done in|Error on line|Traceback/.test(document.querySelector('.pyp-con').textContent), null, { timeout: 120000 });
    return page.evaluate(() => document.querySelector('.pyp-con').textContent);
  };
  await page.waitForSelector('.pyp-ta', { state: 'attached' });
  const py = await run(`print('R1=' + json.dumps(cc.exit_width_check(width_per_person_mm=5)))
print('R2=' + json.dumps(cc.exit_width_check(width_per_person_mm=25, scenarios=[{'name': 'Party', 'm2_per_person': 2, 'people': {'${meeting}': 60}}])))`);
  const read = (k) => { const m = py.match(new RegExp(k + '=(\\{.*\\})')); try { return JSON.parse(m[1]); } catch (e) { return null; } };
  const r1 = read('R1'), r2 = read('R2');
  console.log('        ' + JSON.stringify(r1)?.slice(0, 700));
  const e1 = r1?.scenarios?.[1]?.exits?.find((x) => x.exit);
  ok(r1 && r1.scenarios.map((x) => x.name).join() === 'Working day,Event' && r1.scenarios[0].rooms[0].at.length === 2 && e1 && e1.guid && e1.level === 'Ground' && e1.needed_mm === e1.people * 5 && e1.ok === true && r1.findings.length === 0, 'Python: the saved scenarios, rooms, exits, no findings at 5 mm', py.slice(0, 600));
  ok(r2 && r2.scenarios.length === 1 && r2.scenarios[0].name === 'Party' && r2.findings.some((f) => f.kind === 'short' && f.level === 'Ground' && f.at.length === 2), 'Python: scenarios given by the caller, with findings', r2?.findings);
  const tool = await page.evaluate(async () => { try { const r = await window.bimcraftControl.call('exit_width_check', { width_per_person_mm: 25 }); return r.structuredContent || r; } catch (e) { return { threw: String(e.message || e) }; } });
  ok(tool.scenarios?.length === 2 && tool.findings?.length >= 1, 'an assistant gets the same answer', tool);
  s = await sel();
  ok(s.all.join() === 'Working day,Event', 'the caller\'s scenario was not saved', s);

  console.log('== MW.1491: occupancy per room');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.ccProblems.close?.());
  const office = await page.evaluate(() => [...document.querySelectorAll('[data-eg48-w-count]')].find((i) => /Office/.test(i.dataset.room)).dataset.eg48WCount);
  const setCount = async (id, v) => { await page.evaluate(() => { const d = document.querySelector('[data-eg48-w-counts-box]'); if (!d.open) d.querySelector('summary').click(); }); await page.fill('[data-eg48-w-count="' + id + '"]', v); await page.press('[data-eg48-w-count="' + id + '"]', 'Tab'); await page.waitForFunction(([i, x]) => document.querySelector('[data-eg48-w-count="' + i + '"]')?.value === x, [id, v]); };
  await setCount(office, '69');
  await setCount(meeting, '69');
  await page.fill('[data-eg48-w-minm2]', '2');
  await page.press('[data-eg48-w-minm2]', 'Tab');
  await page.waitForFunction(() => document.querySelector('[data-eg48-w-minm2]')?.value === '2');
  await page.fill('[data-eg48-w-mm]', '25');
  await page.click('[data-eg48-w-check]');
  await page.waitForSelector('[data-eg48-o]', { state: 'attached' });
  const occ = () => page.evaluate(() => [...document.querySelectorAll('[data-eg48-w-block="Event"] [data-eg48-o] tbody tr')].map((r) => [...r.cells].map((c) => c.textContent)));
  const o = await occ();
  console.log('        ' + JSON.stringify(o));
  const of = o.find((r) => /Office/.test(r[0])), me = o.find((r) => /Meeting/.test(r[0]));
  ok(o.length === 3 && /^59\.8 m²$/.test(of[2]) && of[3] === '69' && /scenario/.test(of[5]) && /too many/.test(of[7]) && /doors too narrow/.test(me[7]), 'the panel: 69 in the office is over the typed 2 m², the meeting room doors let out fewer than its people', o);
  await page.screenshot({ path: path.join(SHOTS, 'occupancy.png') });
  const [csv2] = await Promise.all([page.waitForEvent('download'), page.click('[data-eg48-w-save]')]);
  const body2 = fs.readFileSync(await csv2.path(), 'utf8');
  ok(/limit m2 per person/.test(body2) && /"limit/.test(body2), 'the CSV has the occupancy table', body2.slice(-500));

  const call = (name, args) => page.evaluate(async ([n, a]) => { try { const r = await window.bimcraftControl.call(n, a); return r.structuredContent || r; } catch (e) { return { threw: String(e.message || e) }; } }, [name, args]);
  const got = await call('occupancy_check', { scenario: 'Event', width_per_person_mm: 25 });
  console.log('        ' + JSON.stringify(got.findings || got));
  const lim = got.findings?.find((f) => f.kind === 'limit' && /Office/.test(f.name));
  ok(lim && lim.level === 'Ground' && lim.levelId && lim.atText && lim.at[0] > 0 && lim.at[0] < 10100 && lim.at[1] > 2100 && lim.at[1] < 8200 && got.findings.some((f) => f.kind === 'doors'), 'occupancy_check: findings with a point inside the office', got);
  const by = await call('occupancy_check', { scenario: 'Event', storey: 'Ground' });
  ok(by.rooms?.length === 3 && by.rooms.every((r) => r.level === 'Ground' && r.doors_let_out === null), 'a storey filter; without a width the doors are not checked', by);
  const nope = await call('occupancy_check', { scenario: 'Nope' });
  ok(/Working day, Event/.test(JSON.stringify(nope)), 'an unknown scenario is refused naming those there are', nope);

  // the point lies in the room / on the door in the plan
  const hitAt = (at) => page.evaluate((a) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), q = pv.toScreen(a), x = r.left + q.x, y = r.top + q.y, key = pv.hit(x, y); return { x, y, seen: document.elementFromPoint(x, y) === pv.canvas, scale: pv.scale, cx: pv.cx, cy: pv.cy, key, wall: (pv.scene.walls || []).some((w) => w.key === key) }; }, at);
  await page.evaluate(() => document.querySelector('[data-eg48-w-block="Event"] [data-eg48-o-room*="Office"]').click());
  await page.waitForTimeout(2500);
  let h = await hitAt(lim.at);
  ok(h.seen && Math.abs(h.cx - lim.at[0]) < 800 && !h.wall, 'a click on the office row brings the plan to the room; the point is in view and not on a wall', h);
  await page.screenshot({ path: path.join(SHOTS, 'room.png') });

  await page.fill('[data-eg48-w-minm2]', '');
  await page.press('[data-eg48-w-minm2]', 'Tab');
  await page.waitForTimeout(500);
  const none = await call('occupancy_check', { scenario: 'Event' });
  ok(none.findings && !none.findings.some((f) => f.kind === 'limit') && none.rooms.every((r) => r.limit_m2_per_person === null), 'the limit field empty: no limit finding', none);

  console.log('== MW.1491: regulations_check, a door finding with its point');
  await page.evaluate(() => window.ccAddons.loader.setEnabled('regs', true));
  await page.waitForFunction(() => window.ccAddons.list().find((x) => x.id === 'regs')?.state === 'active', null, { timeout: 30000 });
  const openSettings = async (section, marker) => {
    await page.click('[data-settings-open]');
    await page.waitForSelector('dialog[data-app-settings][open]');
    for (const tab of ['app', 'general']) {
      const t = await page.$('dialog[data-app-settings] [data-settings-tab="' + tab + '"]');
      if (!t) continue;
      await t.click();
      await page.waitForTimeout(500);
      await page.evaluate((x) => [...document.querySelectorAll('.shell-sec-nav button')].find((y) => y.textContent.includes(x))?.click(), section);
      await page.waitForTimeout(500);
      if (await page.isVisible(marker)) return;
    }
    console.log('        no ' + marker + '; sections: ' + await page.evaluate(() => [...document.querySelectorAll('.shell-sec-nav button')].map((y) => y.textContent.trim()).join(' | ')));
  };
  const closeSettings = async () => { await page.keyboard.press('Escape'); await page.waitForSelector('dialog[data-app-settings][open]', { state: 'detached', timeout: 5000 }).catch(() => {}); };
  await openSettings('Building regulations', '[data-regs-tree]');
  await page.waitForSelector('[data-regs-tree]', { timeout: 10000 });
  for (const b of await page.$$('[data-regs-set] > .rg-row > .rg-twisty[aria-expanded="false"]')) await b.click();
  await page.locator('[data-regs-on="gb-eng-building-regs"]').check();
  await closeSettings();
  await openSettings('Add-ons', '[data-bc-addon-grant="regs"]');
  await page.$eval('[data-bc-addon-grant="regs"]', (b) => { if (!b.checked) b.click(); });
  await closeSettings();
  const regName = await page.evaluate(async () => (await window.bimcraftControl.handle({ jsonrpc: '2.0', id: 9, method: 'tools/list', params: {} }, 'Test assistant')).result.tools.map((t) => t.name).find((n) => /regulations_check$/.test(n)));
  console.log('        tool: ' + regName);
  const doorFinding = async () => { const r = await call(regName, {}); return { r, f: r.findings?.find((x) => x.rule === 'access.door.width.min') }; };
  const { r: reg, f } = await doorFinding();
  console.log('        ' + JSON.stringify(f || reg).slice(0, 900));
  ok(f && f.name && f.level === 'Ground' && f.levelId && f.at.length === 2 && f.atText && Math.abs(f.at[0] - 15200) < 5, 'the narrow door finding has its name, level and a point on the east wall', f || reg);
  await page.evaluate(([a, l]) => window.dispatchEvent(new CustomEvent('bimcraft-plan-at', { detail: { at: a, levelId: l } })), [f.at, f.levelId]);
  await page.waitForTimeout(2500);
  h = await hitAt(f.at);
  await page.mouse.click(h.x, h.y);
  await page.waitForTimeout(1000);
  ok(h.key !== null && h.key !== undefined && !h.wall && await width800(), 'zoomed there, the point hits the 800 mm door', h);
  await page.screenshot({ path: path.join(SHOTS, 'door.png') });
  const listed = await page.evaluate(() => { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((y) => y.value === 'regs')); if (!s) return false; s.value = 'regs'; s.dispatchEvent(new Event('change')); return true; });
  if (listed) {
    await page.waitForTimeout(1500);
    const row = await page.evaluate(() => { const t = [...document.querySelectorAll('[data-msched-row]')].find((x) => /Door/.test(x.textContent) && x.style.cursor === 'pointer'); if (!t) return false; window.bimcraftPlan.view.cx = -1e6; t.click(); return true; });
    await page.waitForTimeout(2000);
    ok(row && await page.evaluate(() => window.bimcraftPlan.view.cx > -3000 && window.bimcraftPlan.view.cx < 19000), 'a click on a door row of the schedule goes to the door', row);
  } else console.log('        (the Building regulations schedule picker is not on this page)');
  await page.evaluate(() => window.bimcraftControl.configure({ enabled: true, groups: ['read', 'edit'] }));
  const moved = await call('opening_change', { guid: f.elements[0], offset: 1700 });
  console.log('        ' + JSON.stringify(moved).slice(0, 500));
  const { f: f2 } = await doorFinding();
  ok(!moved.threw && f2 && Math.abs(Math.hypot(f2.at[0] - f.at[0], f2.at[1] - f.at[1]) - 1000) < 2, 'a door moved 1 m gives a point moved 1 m', { from: f.at, to: f2?.at, moved });

  console.log('== saved as IFC and opened again');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.querySelector('[data-save]').click())]);
  const saved = path.join(ROOT, 'tmp/shots/exit-widths/saved.ifc');
  await dl.saveAs(saved);
  await openFile(saved);
  await openSection();
  s = await sel();
  ok(s.all.join() === 'Working day,Event', 'both scenarios are there', s);
  await page.selectOption('[data-eg48-w-sel]', 'Event');
  s = await sel();
  await page.click('[data-eg48-w-counts-box] summary');
  const count = await page.evaluate(() => [...document.querySelectorAll('[data-eg48-w-count]')].find((i) => /Meeting/.test(i.dataset.room)).value);
  ok(s.m2 === '2' && count === '69', 'Event keeps 2 m² and 69 in the meeting room', { s, count });
  ok(errs.length === 0, 'no page or console errors', errs);
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e.message));
} finally {
  await browser.close();
}
console.log(`\nexit widths browser: ${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
