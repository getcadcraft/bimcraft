#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-member-adopt.mjs — MW.1409 in the lab: imported straight beams and upright columns made editable.
 *   timeout 900 tools/gpu-remote/run.sh --session mw1409 --lab --timeout 600 -- tools/bimcraft-test/browser-member-adopt.mjs --shots tmp/shots
 * Headless, real clicks and drags, with member-adopt-fixture.mjs (our own file: not files of other programs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, machine } from '../gpu-remote/browser.mjs';
import { memberFixture, GUID, TAKEN } from './member-adopt-fixture.mjs';

const BASE = 'https://getcadcraft.com';
const E = '/assets/apps/bimcraft/dev/';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
const page = await ctx.newPage();
const problems = [];
const LIMITED = /\/api\/(library\/connect-auto|account\/library-session)$/;
page.on('console', (m) => { if (m.type() === 'error' && !(/status of 429/.test(m.text()) && LIMITED.test(m.location().url))) problems.push('console: ' + m.text() + ' ' + m.location().url); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const status = () => page.textContent('[data-status]');
const settled = async () => { await page.waitForTimeout(500); await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return !s || (!s.busy && !s.reloading && !s.queue.length); }, null, { timeout: 90000 }); await page.waitForTimeout(700); };
const opened = (name) => page.waitForFunction((n) => (document.querySelector('[data-status]')?.textContent || '').startsWith('Opened ' + n), name, { timeout: 180000 });
const bytes = () => page.evaluate(() => new TextDecoder().decode(window.bimcraftRes.api.ed().save()));
/** Volume, box and centre of volume of an element, measured in the page as the change itself measures it. */
const measure = (no) => page.evaluate(async ([g, e]) => {
  const Mm = await import(e + 'member-adopt.js'), M = await import(e + 'model-write.js'), ed = window.bimcraftRes.api.ed();
  const w = new M.ModelWriter(ed.W, ed.api, ed.mid);
  return Mm.measure(w, w.productByGuid(g));
}, [GUID(no), E]);
const same = (a, b) => !!a && !!b && Math.abs(a.vol - b.vol) <= a.vol * 0.001 && a.box.every((x, i) => Math.abs(x - b.box[i]) <= 1) && a.mid.every((x, i) => Math.abs(x - b.mid[i]) <= 1);
const drawn = () => page.evaluate(async (e) => {
  const C = await import(e + 'model-columns.js'), B = await import(e + 'model-beams.js'), M = await import(e + 'model-write.js'), ed = window.bimcraftRes.api.ed();
  const w = new M.ModelWriter(ed.W, ed.api, ed.mid);
  return { cols: C.readColumns(w).map((c) => ({ id: c.id, guid: c.guid, at: c.at, shape: c.shape, width: c.width, depth: c.depth, section: c.section, typeName: c.typeName, h: c.h })),
    beams: B.readBeams(w).map((b) => ({ id: b.id, guid: b.guid, a: b.a, b: b.b, len: b.len, shape: b.shape, width: b.width, depth: b.depth, section: b.section, typeName: b.typeName, top: b.top })) };
}, E);
const one = (d, no) => [...d.cols, ...d.beams].find((x) => x.guid === GUID(no));
const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y, opts) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py, opts); await page.waitForTimeout(700); };
async function drag(from, to) {
  const [ax, ay] = await at(...from), [bx, by] = await at(...to);
  await page.mouse.move(ax, ay); await page.mouse.down();
  await page.mouse.move((ax + bx) / 2, (ay + by) / 2, { steps: 5 }); await page.mouse.move(bx, by, { steps: 6 });
  await page.mouse.up(); await settled();
}
const start = async (name, text, { setting = null } = {}) => {
  await page.goto(BASE + '/lab/bimcraft?space=paper&workspace=standard', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.getAttribute('data-bc-start') === 'ok', null, { timeout: 120000 });
  if (setting !== null) await page.evaluate((v) => localStorage.setItem('bimcraft.settings', JSON.stringify({ offerAdopt: v })), setting);
  await page.evaluate((v) => { if (v === null) localStorage.removeItem('bimcraft.settings'); }, setting);
  if (setting !== null) { await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => document.documentElement.getAttribute('data-bc-start') === 'ok', null, { timeout: 120000 }); }
  await page.setInputFiles('[data-file]', { name, mimeType: 'application/x-step', buffer: Buffer.from(text) });
  await opened(name);
};
const source = memberFixture();
const t0 = Date.now();
try {
  console.log('== 1. the file opens: the line offers the walls, beams and columns');
  await start('members.ifc', source);
  console.log('  (' + await machine(page) + ')');
  await page.waitForSelector('[data-adopt-offer]', { timeout: 90000 });
  const line = await page.textContent('[data-adopt-offer]');
  ok(/2 walls, 5 beams and 5 columns of this file can be made editable/.test(line), 'the line counts walls, beams and columns', line);
  await shot('mw1409-1-offer');
  if (await page.locator('[data-rcpt-close]:visible').count()) await page.click('[data-rcpt-close]');
  const before = {};
  for (const n of [...TAKEN, 81, 82, 83, 98]) before[n] = await measure(n);
  ok((await drawn()).cols.length + (await drawn()).beams.length === 0, 'no beam or column of ours yet');

  console.log('== 2. Make editable on the line');
  await page.click('[data-adopt-offer-run]');
  await settled();
  const st = await status();
  ok(/Made editable: 2 walls, 0 floors, 4 beams and 5 columns\. Left as they were: \d+\./.test(st), 'status counts them', st);
  const why = await page.$$eval('[data-adopt-why]', (l) => l.map((x) => x.textContent));
  for (const re of [/X-leaning: it leans/, /X-tapered: it is tapered/, /X-odd-steel: no section of the steel catalog has its size \(307 x 151/, /X-sharp-corners: the app cannot keep its shape/]) ok(why.some((x) => re.test(x)), 'listed by name: ' + re, why);
  const note = await page.$$eval('[data-adopt-note]', (l) => l.map((x) => x.textContent));
  ok(note.length === 1 && /C-mystery.*Mystery mix/.test(note[0]), 'the unknown material is said', note);
  await shot('mw1409-2-converted');
  let d = await drawn();
  ok(d.cols.length === 5 && d.beams.length === 4, 'five columns, four beams of ours', [d.cols.length, d.beams.length]);
  ok(one(d, 73)?.section === 'HEB200' && one(d, 72)?.shape === 'round' && one(d, 71)?.depth === 500, 'HEB200, a round column, a 300 x 500 beam', [one(d, 71), one(d, 72), one(d, 73)]);
  const moved = [];
  for (const n of [...TAKEN, 81, 82, 83, 98]) if (!same(await measure(n), before[n])) moved.push(n);
  ok(!moved.length, 'no jump in 3D: every member is the same solid within 1 mm', moved);
  await page.click('[data-adopt-close]');

  console.log('== 3. one Undo, Redo');
  await page.click('[data-toolbar] [data-act="undo"]');
  await settled();
  d = await drawn();
  const back = [];
  for (const n of TAKEN) if (!same(await measure(n), before[n])) back.push(n);
  ok(!d.cols.length && !d.beams.length && !back.length, 'one Undo: nothing of ours, every element as it opened', back);
  await page.click('[data-toolbar] [data-act="redo"]');
  await settled();
  d = await drawn();
  ok(d.cols.length === 5 && d.beams.length === 4, 'Redo');

  console.log('== 4. Properties and grips of the converted beam and columns');
  await page.click('[data-model-toggle]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])', { timeout: 30000 });
  await settled();
  await page.click('[data-mtool="select"]');
  const select = async (id) => { await page.evaluate((id) => { const api = window.bimcraftStructure.api; api.host.select([api.kb() + id]); }, id); await page.waitForTimeout(900); };
  d = await drawn();
  await select(one(d, 73).id);
  let props = await page.evaluate(() => document.body.innerText);
  ok(/HEB ?200/.test(props) && !(await page.locator('[data-adopt-block]').count()), 'steel column: Properties names the section, no Make editable');
  await shot('mw1409-3-column');
  await select(one(d, 71).id);
  ok(await page.locator('[data-mp-beamwidth]').count() === 1 && /300/.test(await page.inputValue('[data-mp-beamwidth]')) && /500/.test(await page.inputValue('[data-mp-beamdepth]')), 'beam: width and depth fields');
  const type = await page.textContent('[data-mp-beamtype]');
  ok(/300 x 500/.test(type), 'beam: its type', type);
  await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.fit({ x0: -1000, y0: 10500, x1: 8500, y1: 13500 }); pv.render(); });
  await page.waitForTimeout(600);
  await select(one(d, 71).id);
  const g = await page.evaluate(() => window.bimcraftBeamGrips?.gripsOf?.() || []);
  ok(g.length === 3, 'beam grips on the plan', g);
  if (g.length === 3) {
    await drag(g.find((x) => x.kind === 'b').p, [7000, 12000]);
    const b = one(await drawn(), 71);
    ok(Math.abs(b.len - 7000) < 5, 'the end grip dragged: the beam is 7 m long', b);
    await shot('mw1409-4-grip');
    await page.click('[data-toolbar] [data-act="undo"]');
    await settled();
  }
  await select(one(await drawn(), 72).id);
  const wsel = '[data-mp-colwidth]';
  if (await page.locator(wsel).count()) {
    await page.fill(wsel, '500 mm'); await page.press(wsel, 'Enter'); await settled();
    ok(Math.abs(one(await drawn(), 72).width - 500) < 0.5, 'round column: diameter changed in Properties', one(await drawn(), 72));
    await page.click('[data-toolbar] [data-act="undo"]'); await settled();
  } else ok(false, 'round column: a size field', await page.$$eval('input[data-mp-colw], [data-mp-col], input', (l) => l.map((x) => [...x.attributes].map((a) => a.name).filter((n) => n.startsWith('data-mp')).join()).filter(Boolean)));
  await shot('mw1409-5-round');

  console.log('== 5. save, open again');
  const saved = await bytes();
  ok((saved.match(/'CadCraft_Column'/g) || []).length === 5 && (saved.match(/'CadCraft_Beam'/g) || []).length === 4 && TAKEN.every((n) => saved.includes("'" + GUID(n) + "'")) && saved.includes("'Maker_Data'"), 'saved IFC keeps GlobalIds and property sets');
  await start('members-saved.ifc', saved);
  await page.waitForTimeout(6000);
  d = await drawn();
  ok(d.cols.length === 5 && d.beams.length === 4, 'still editable after opening again', [d.cols.length, d.beams.length]);

  console.log('== 6. one picked element: Properties and right-click');
  await start('members-pick.ifc', source, { setting: false });
  await page.waitForTimeout(3000);
  if (await page.locator('[data-rcpt-close]:visible').count()) await page.click('[data-rcpt-close]');
  if (await page.locator('button:has-text("Not now"):visible').count()) await page.click('button:has-text("Not now")');
  await page.evaluate((g) => window.bimcraftAdopt.pick(g), GUID(74));
  await page.waitForSelector('[data-adopt-block]', { timeout: 15000 });
  ok(/beam or column is a fixed shape/.test(await page.textContent('[data-adopt-block]')), 'Properties says the picked beam is fixed', await page.textContent('[data-adopt-block]'));
  await shot('mw1409-6-block');
  await page.click('[data-adopt="picked"]');
  await settled();
  d = await drawn();
  ok(d.beams.length === 1 && d.beams[0].section === 'IPE300' && !d.cols.length, 'the mapped IPE300 converts on its own', d);
  await page.evaluate((g) => window.bimcraftAdopt.pick(g), GUID(71));
  await page.waitForTimeout(800);
  const rc = await page.evaluate(() => window.bimcraftAdopt.rclick('x'));
  ok(rc.includes('modify.make-editable'), 'the right-click menu offers it for a picked fixed beam', rc);

  ok(!problems.length, 'no console errors', problems.slice(0, 4));
} catch (e) {
  fail++;
  console.log('  FAIL ' + (e.stack || e));
  await shot('zz-error');
  if (problems.length) console.log('  console: ' + problems.slice(0, 6).join('\n  '));
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(fail ? 1 : 0);
