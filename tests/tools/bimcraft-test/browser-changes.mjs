#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-changes.mjs: change orders (MW.1564) on the real /lab/bimcraft page, its own mounted Project stages and Issues panels, headless:
 *   nice -n 10 timeout 280 node tools/bimcraft-test/browser-changes.mjs [--shots <dir>]      run as root (a test admin session)
 * Three orders, approve two and reject one by name, the totals against a contract, an order made from a site instruction, the element's
 * properties, the Issues panel, the CSV log, save and reopen.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimchanges'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('dialog', (d) => d.accept());
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bim-co-'));
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const noOffer = () => page.evaluate(() => document.querySelector('.nh-offer [data-k="no"]')?.click());
const openStages = async (...secs) => {
  await page.evaluate(() => { const d = document.querySelector('[data-stages-details]'); d.open = true; d.scrollIntoView({ block: 'start' }); });
  await page.waitForSelector('[data-st-sec="co"]');
  for (const k of secs) await page.evaluate((k) => { document.querySelector(`[data-st-sec="${k}"]`).open = true; }, k);
};
const total = (k) => page.textContent(`[data-st-co-total="${k}"]`);
const msg = () => page.textContent('[data-st-msg]');
const orderRows = () => page.$$eval('[data-st-co]', (r) => r.map((x) => x.dataset.stStatus + '|' + [...x.querySelectorAll('td')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' | ')));
const rowOf = (ref) => `[data-st-co]:has(td:first-child:text-is("${ref}"))`;
const add = async (title, cost, days) => {
  await page.fill('[data-st-c-title]', title); await page.fill('[data-st-c-cost]', cost); await page.fill('[data-st-c-days]', days);
  const n = (await page.$$('[data-st-co]')).length;
  await page.click('[data-st-co-save]');
  await page.waitForFunction((n) => document.querySelectorAll('[data-st-co]').length === n + 1, n, { timeout: 15000 }).catch(async (e) => { console.log('  message: ' + await msg() + ' ' + problems.join(' / ')); throw e; });
};
const decide = async (ref, act, name, note = '') => {
  await page.click(`${rowOf(ref)} [data-st-co-${act}]`);
  await page.waitForSelector('[data-st-co-ask]');
  if (name !== null) await page.fill('[data-st-co-ask-by]', name);
  await page.fill('[data-st-co-ask-note]', note);
  await page.click('[data-st-co-ask-go]');
};
const selectWalls = (n) => page.evaluate(async (n) => {
  const A = window.bimcraftRes.api;
  const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js');
  const want = OPS.snapshotModel(A.ed()).walls.slice(0, n).map((w) => w.guid);
  const keys = [];
  for (let k = 1; k < 20000 && keys.length < n; k++) if (want.includes(window.bimcraftKeyInfo(k)?.guid)) keys.push(k);
  A.host.viewer().select(keys);
  return want;
}, n);
const elementSets = (guid) => page.evaluate(async (guid) => {
  const { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js');
  const e = window.bimcraftRes.api.ed(), w = new ModelWriter(e.W, e.api, e.mid);
  return { co: w.readPset(w.byGuid(guid), 'CadCraft_ChangeOrder'), si: w.readPset(w.byGuid(guid), 'CadCraft_SiteInstruction') };
}, guid);
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Change house'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await page.waitForTimeout(1200); await noOffer();
  await page.evaluate(async () => { const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js'); const A = window.bimcraftRes.api; const L = OPS.snapshotModel(A.ed()).levels[0]; A.commit(OPS.drawWalls({ storey: L.guid, segs: [{ a: [0, 0], b: [6000, 0] }, { a: [6000, 0], b: [6000, 4000] }, { a: [6000, 4000], b: [0, 4000] }], typeKey: 'ext-2x6', height: 2700 }), { label: 'Walls' }); });
  await page.waitForTimeout(1500);

  console.log('== three orders');
  await openStages('co', 'si');
  ok(/Change orders/.test(await page.textContent('[data-st-sec="co"] > summary')) && !!(await page.$('[data-st-co-none]')), 'Change orders sits in Project stages beside site instructions');
  await page.fill('[data-st-c-title]', 'x'); await page.fill('[data-st-c-cost]', 'lots'); await page.click('[data-st-co-save]');
  ok(/plain number/.test(await msg()) && (await page.inputValue('[data-st-c-title]')) === 'x', 'a cost in words is refused and the form keeps what was typed', await msg());
  await add('Extra window', '4,500', '5'); await add('Cheaper cladding', '-1,200', '0'); await add('Bigger slab', '9,000', '12');
  let r = await orderRows();
  ok(r.length === 3 && r.every((x) => x.startsWith('proposed|')) && /CO-001/.test(r[0]) && /CO-003/.test(r[2]) && /-1,200/.test(r[1]), 'CO-001 to CO-003 listed, all proposed', r);
  ok(/Pending \(3\): 12,300, 17 days/.test(await total('pending')) && /Approved \(0\): 0, 0 days/.test(await total('approved')), 'pending 12,300 and 17 days, approved 0', [await total('pending'), await total('approved')]);

  console.log('== approve two by name, the contract');
  await decide('CO-001', 'approve', '');
  ok(/Give your name/.test(await msg()) && (await orderRows())[0].startsWith('proposed|'), 'no approval without a name', await msg());
  await page.fill('[data-st-co-ask-by]', 'A. Client'); await page.fill('[data-st-co-ask-note]', 'Agreed on site'); await page.click('[data-st-co-ask-go]');
  await page.waitForSelector(`${rowOf('CO-001')}[data-st-status="approved"]`);
  await page.click(`${rowOf('CO-002')} [data-st-co-approve]`);
  ok((await page.inputValue('[data-st-co-ask-by]')) === 'A. Client', 'the name is filled with the last one used');
  await page.click('[data-st-co-ask-go]');
  await page.waitForSelector(`${rowOf('CO-002')}[data-st-status="approved"]`);
  ok(/Approved \(2\): 3,300, 5 days/.test(await total('approved')) && /Pending \(1\): 9,000, 12 days/.test(await total('pending')), 'approved 3,300 and 5 days, pending 9,000 and 12', [await total('approved'), await total('pending')]);
  await page.fill('[data-st-k-sum]', '250,000'); await page.fill('[data-st-k-end]', '2027-03-10'); await page.fill('[data-st-k-currency]', 'eur'); await page.click('[data-st-k-save]');
  await page.waitForSelector('[data-st-co-total="revised-sum"]');
  ok(/253,300 EUR/.test(await total('revised-sum')) && /2027-03-15/.test(await total('revised-end')) && /calendar days/.test(await total('revised-end')), 'revised sum 253,300 and the end date five calendar days later', [await total('revised-sum'), await total('revised-end')]);
  ok(/Designer is responsible for confirming values/.test(await page.textContent('[data-st-sec="co"]')), 'the values sentence is shown');

  console.log('== reject the third, the lock');
  await decide('CO-003', 'reject', null, 'Too dear');
  await page.waitForSelector(`${rowOf('CO-003')}[data-st-status="rejected"]`);
  ok(/Pending \(0\): 0 EUR, 0 days/.test(await total('pending')) && /Rejected: 1/.test(await total('rejected')), 'pending 0, rejected 1', [await total('pending'), await total('rejected')]);
  await page.click(`${rowOf('CO-003')} [data-st-co-edit]`);
  ok((await page.isDisabled('[data-st-c-cost]')) && (await page.isDisabled('[data-st-c-days]')) && !!(await page.$('[data-st-co-locked]')), 'its cost and days boxes are locked');
  await decide('CO-003', 'reopen', null, '');
  ok(/Say why/.test(await msg()), 'reopening needs a note', await msg());
  await page.fill('[data-st-co-ask-note]', 'New price coming'); await page.click('[data-st-co-ask-go]');
  await page.waitForSelector(`${rowOf('CO-003')}[data-st-status="proposed"]`);
  ok(!(await page.isDisabled('[data-st-c-cost]')), 'reopened: the cost box is open again');
  await page.click('[data-st-co-cancel]');
  await decide('CO-003', 'reject', null, 'Still too dear');
  await page.waitForSelector(`${rowOf('CO-003')}[data-st-status="rejected"]`);
  await page.evaluate(() => document.querySelector('[data-st-sec="co"]').scrollIntoView({ block: 'start' }));
  await shot('1-orders');

  console.log('== from a site instruction');
  const guids = await selectWalls(2);
  await page.fill('[data-st-i-title]', 'Move the east wall'); await page.selectOption('[data-st-i-cause]', 'site'); await page.fill('[data-st-i-cost]', 'about 700'); await page.fill('[data-st-i-time]', '2');
  await page.click('[data-st-si-save]');
  await page.waitForSelector('[data-st-si]');
  await page.evaluate(() => window.bimcraftRes.api.host.viewer().select(null));
  await page.click('[data-st-si-co]');
  await page.waitForSelector('[data-st-co-was]');
  const draft = { title: await page.inputValue('[data-st-c-title]'), cause: await page.inputValue('[data-st-c-cause]'), from: await page.inputValue('[data-st-c-from]'), cost: await page.inputValue('[data-st-c-cost]'), days: await page.inputValue('[data-st-c-days]'), was: await page.textContent('[data-st-co-was]'), els: await page.textContent('[data-st-co-els]') };
  ok(draft.title === 'Move the east wall' && draft.cause === 'site' && draft.from === 'SI-001' && draft.cost === '' && draft.days === '2' && /about 700/.test(draft.was) && /covered: 2/.test(draft.els), 'the form is filled from SI-001: plain days come over, "about 700" is shown beside the empty cost box', draft);
  await page.fill('[data-st-c-cost]', '700'); await page.click('[data-st-co-save]');
  await page.waitForFunction(() => document.querySelectorAll('[data-st-co]').length === 4);
  r = await orderRows();
  ok(/CO-004/.test(r[3]) && /from SI-001/.test(r[3]) && /elements: 2/.test(r[3]) && /see CO-004/.test(await page.textContent('[data-st-si]')), 'CO-004 has the elements and "from SI-001"; the instruction says see CO-004', r[3]);
  await page.click(`${rowOf('CO-004')} [data-st-co-edit]`); await page.waitForSelector('[data-st-co-cancel]'); await page.click('[data-st-co-cancel]');
  // the acceptance run keeps three rows: CO-004 is removed again (and its number is given anew)
  await page.click(`${rowOf('CO-004')} [data-st-record-remove]`);
  await page.waitForFunction(() => document.querySelectorAll('[data-st-co]').length === 3);
  let sets = await elementSets(guids[0]);
  ok((!sets.co || sets.co.Refs === '') && sets.si.Refs === 'SI-001', 'removing it (after a confirm) takes it off the elements; the instruction set stays', sets);
  await page.evaluate(() => document.querySelector('[data-undo]').click());
  await page.waitForTimeout(800);
  await openStages('co', 'si');
  await page.evaluate(() => window.bimcraftIssueLog?.render?.());

  console.log('== the elements');
  sets = await elementSets(guids[0]);
  ok(sets.co?.Refs === 'CO-004' && sets.co.Status === 'proposed', 'Undo brings CO-004 back onto its elements', sets);
  await page.evaluate(() => window.bimcraftRes.api.host.viewer().select(null));
  await page.click(`${rowOf('CO-004')} td:nth-child(3)`);
  await page.waitForTimeout(800);
  const sel = await page.evaluate(() => window.bimcraftRes.api.host.viewer().selection.size);
  ok(sel === 2, 'a click on an order selects its elements', sel);
  await selectWalls(1);
  await page.click(`${rowOf('CO-004')} [data-st-co-edit]`);
  await page.click('[data-st-co-take]');
  await page.waitForTimeout(800);
  ok(/elements: 1/.test((await orderRows())[3]) && (await elementSets(guids[1])).co.Refs === '', '"Use the selected elements" changes what the order covers');
  await page.click(`${rowOf('CO-004')} td:nth-child(3)`);
  await page.waitForTimeout(900);
  // the values sit in the property panel's boxes, so their contents are read too
  const props = await page.evaluate(() => { const p = document.querySelector('[data-props]'); return (p.textContent + ' ' + [...p.querySelectorAll('input,textarea,select')].map((i) => i.value).join(' ')).replace(/\s+/g, ' '); });
  ok(/CadCraft_ChangeOrder/.test(props) && /CO-004/.test(props) && /proposed/.test(props), 'Properties shows the order and its status', props.length);
  await page.evaluate(() => { const h = [...document.querySelectorAll('[data-props] *')].find((n) => !n.children.length && n.textContent === 'CadCraft_ChangeOrder'); h?.scrollIntoView({ block: 'center' }); });
  await shot('2-props');

  console.log('== the Issues panel');
  await page.evaluate(() => { const d = document.querySelector('[data-issues-details]'); d.open = true; window.bimcraftIssueLog.render(); });
  await page.waitForSelector('[data-il-filter]');
  const il = () => page.$$eval('[data-il-record-row]', (rr) => rr.map((x) => [...x.querySelectorAll('td')].map((c) => c.textContent.trim()).join(' | ')));
  let rec = await il();
  ok(rec.length === 5 && rec.some((x) => /CO-001 \| Change order .*Approved \| Change it in Project stages/.test(x)) && rec.some((x) => /CO-003.*Rejected/.test(x)) && rec.some((x) => /CO-004.*Proposed/.test(x)), 'change orders are their own kind with number and status', rec);
  ok((await page.$$('[data-il-record-row][data-il-record-kind="change"] [data-il-record-edit]')).length === 0, 'no editing or approving them there');
  await page.selectOption('[data-il-filter]', 'change');
  rec = await il();
  ok(rec.length === 4 && rec.every((x) => /Change order/.test(x)), 'filtered to change orders', rec.length);
  await page.click('[data-il-record]');
  const kinds = await page.$$eval('[data-il-rkind] option', (o) => o.map((x) => x.value));
  ok(!kinds.includes('change'), 'Add a record does not offer a change order', kinds);
  await page.click('[data-il-rcancel]');

  console.log('== the log');
  await openStages('co');
  await page.click(`${rowOf('CO-004')} [data-st-record-remove]`);
  await page.waitForFunction(() => document.querySelectorAll('[data-st-co]').length === 3);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-st-co-csv]')]);
  const csvFile = path.join(TMP, 'log.csv'); await dl.saveAs(csvFile);
  const csv = fs.readFileSync(csvFile, 'utf8'), lines = csv.trim().split('\r\n');
  ok(/change-orders\.csv$/.test(dl.suggestedFilename()) && lines.filter((l) => /^CO-/.test(l)).length === 3 && /Total approved,,,3300,5/.test(csv) && /Revised contract sum,,,253300/.test(csv) && /2027-03-15/.test(csv) && /Cost \(EUR\)/.test(lines[0]), 'the CSV has three rows and the totals', lines);

  console.log('== save and reopen');
  const [save] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click())]);
  const ifc = path.join(TMP, 'change-house.ifc'); await save.saveAs(ifc);
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', ifc);
  await page.waitForFunction(() => window.bimcraftRes?.api.ed?.()?.mid != null, null, { timeout: 90000 });
  await page.waitForTimeout(2000); await noOffer();
  await openStages('co', 'si');
  r = await orderRows();
  ok(r.length === 3 && r[0].startsWith('approved|') && /A\. Client/.test(r[0]) && /Agreed on site/.test(r[0]) && r[2].startsWith('rejected|') && /253,300 EUR/.test(await total('revised-sum')), 'everything is back after save and reopen', r);
  await add('After reopening', '1', '1');
  ok(/CO-004/.test((await orderRows())[3]), 'numbers continue at CO-004');
  await shot('3-reopened');
  console.log('== the other apps\' Issues panel (MarkupCraft\'s copy)');
  await page.goto(BASE + '/lab/markupcraft', { waitUntil: 'networkidle' });
  const mk = await page.evaluate(async () => {
    const { mountIssuePanel } = await import('/assets/apps/markupcraft/dev/issuelog/panel.js');
    const box = document.createElement('div'); document.body.append(box);
    mountIssuePanel(box, { t: (k) => k, app: 'markupcraft', get: () => ({ issues: [], records: [] }), set() {}, download() {}, today: () => '2026-12-24' });
    box.querySelector('[data-il-record]').click();
    const out = { kinds: [...box.querySelectorAll('[data-il-rkind] option')].map((o) => o.value), states: [...box.querySelectorAll('[data-il-rstatus] option')].map((o) => o.value), filter: !!box.querySelector('[data-il-filter]') };
    box.remove();
    return out;
  });
  ok(mk.kinds.join() === 'instruction,shop-drawing,markup,linked-model,note' && mk.states.join() === 'open,answered,approved,approved-as-noted,revise,closed' && !mk.filter, 'MarkupCraft offers the same record kinds and states as before', mk);
  const real = problems.filter((p) => !/429/.test(p));
  ok(real.length === 0, 'no console errors', real.slice(0, 5));
} catch (e) {
  fail++; console.log('  FAIL stopped: ' + (e.stack || e.message || e));
  await shot('stopped');
} finally { await browser.close(); fs.rmSync(TMP, { recursive: true, force: true }); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
