#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-private-notes.mjs (MW.1639): notes private to a party and the copy for another, on the REAL /lab/bimcraft page, headless.
 *   two parties; this computer works for the Architect; a plan note and a sheet note set made private; the lock; Hide private notes;
 *   date schedules for the Architect only and for all; File > Save a copy for a party > Contractor, opened in a new tab; the Architect's own file.
 *   timeout 300 node tools/bimcraft-test/browser-private-notes.mjs            part 1: parties, notes, lock, hide, print, dates
 *   timeout 300 node tools/bimcraft-test/browser-private-notes.mjs --second   part 2: sheet note set, Save a copy, the own file
 *   timeout 300 node tools/bimcraft-test/browser-private-notes.mjs --copy     part 3 (after part 2): the saved copy opened in a new tab
 *   timeout 300 node tools/bimcraft-test/browser-private-notes.mjs --issues   part 4: a private issue comment, "For party" on the issue file and the issue package
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 600) + ')' : '')); } };
const tmp = path.join(path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), 'tmp/mw1639'); fs.mkdirSync(tmp, { recursive: true });
const browser = await launch({ webgl: true });
const errors = [];
const newTab = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 6).join(' | ')));
  page.on('console', (m) => { if (m.type() === 'error' && !/429|Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load', timeout: 120000 });
  await page.waitForSelector('[data-new]', { state: 'attached', timeout: 90000 });
  return page;
};
const page = await newTab();
page.setDefaultTimeout(20000);
console.log('loaded');
const wait = (n = 400) => page.waitForTimeout(n);
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !(s.queue || []).length; }, null, { timeout: 90000 }).then(() => wait(500)).catch(() => {});
const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); };
const shot = (n) => page.screenshot({ path: path.join(tmp, n + '.png') });
const clickHidden = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
const annoTexts = () => page.evaluate(() => (window.bimcraftPlan.view.scene.annos || []).filter((a) => a.kind === 'text').map((a) => a.prims.filter((p) => p.t === 'text').map((p) => p.s).join(' ') + (a.noprint ? ' [noprint]' : '')).sort());
const t0 = Date.now(); const step = async (name, fn) => { console.log('== ' + name + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)'); try { await fn(); } catch (e) { fail++; console.log('  FAIL ' + name + ': ' + String(e.message || e).split('\n')[0]); await shot('fail-' + name.replace(/\W+/g, '-')).catch(() => {}); } };

/** A file just opened shows in 3D: the plan is opened over it. */
async function openPlan(p) {
  await p.waitForFunction(() => !!window.bimcraftLive?.editor && !!document.querySelector('[data-model-layout="plan"]'), null, { timeout: 90000 });
  await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-model-layout="plan"]').click());
  await p.waitForFunction(() => { const s = window.bimcraftPlan?.state, v = window.bimcraftPlan?.view; return s && s.data && !s.busy && !s.reloading && v?.scene && (v.scene.annos || []).length > 0; }, null, { timeout: 90000 });
}
const PART = process.argv.includes('--issues') ? 4 : process.argv.includes('--second') ? 2 : process.argv.includes('--copy') ? 3 : 1;
/** The second part starts from the model the first part builds by hand, made here without the page. */
async function prepared() {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), dev = path.join(root, 'public_html/assets/apps/bimcraft/dev'), load = (f) => import(path.join(dev, f));
  const N = await load('new-model.js'), W = await load('ifc/api.js'), { IfcModel } = await load('ifc-model.js'), { IfcEditor } = await load('ifc-edit.js'), R = await load('responsibilities.js'), A = await load('plan-annos.js'), S = await load('date-schedules.js'), { ids, val } = await load('ifc-util.js');
  (await load('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(dev, 'lang/en.json'), 'utf8')) });
  const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {};
  const eng = await IfcModel.create(W, null); await eng.load(new TextEncoder().encode(N.newBuilding({ name: 'Private house', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'p.ifc', now: new Date() })));
  const ed = new IfcEditor(W, eng);
  const level = val(ed.api.GetLine(ed.mid, ids(ed.api, ed.mid, 'IFCBUILDINGSTOREY')[0], false).GlobalId);
  ed.modelChange(R.saveOp({ parties: [{ id: 'p1', name: 'Architect', role: '' }, { id: 'p2', name: 'Contractor', role: '' }], groups: [] }), {});
  for (const [y, text, privateTo] of [[1000, 'OPEN NOTE'], [3000, 'ARCHI SECRET', 'p1']]) ed.modelChange(A.savePlanAnno({ kind: 'text', view: 'plan:' + level, level, p: [2000, y], text, rot: 0, ...(privateTo ? { privateTo } : {}) }), {});
  ed.modelChange(S.saveOp({ schedules: [{ name: 'Architect only dates', parties: ['p1'], milestones: [] }, { name: 'Everyone dates', parties: ['p1', 'p2'], milestones: [] }] }), {});
  console.log = log; console.warn = warn;
  const file = path.join(tmp, 'prepared.ifc'); fs.writeFileSync(file, ed.save()); return file;
}
let copy = null;
if (PART === 1) {
await step('a new building and two parties', async () => {
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Private house'); await page.fill('[data-new-levels]', '1'); await page.click('[data-new-ok]');
  await settled();
  await page.waitForFunction(() => window.bimcraftResponsibilities && window.bimcraftPartyCopy, null, { timeout: 60000 });
  await wait(1500);
  await clickHidden('[data-mtool="wall"]');
  await page.evaluate(() => window.bimcraftPlan.click([0, 0])); await settled();
  for (const p of ['6000,0', '6000,4000', '0,4000', '0,0']) { await page.evaluate((x) => window.bimcraftPlan.typed(x), p); await settled(); }
  await page.keyboard.press('Escape');
  await clickHidden('[data-model-layout="plan"]'); await wait(1500);
  await clickHidden('[data-rs-open]');
  await page.waitForSelector('[data-rs-dialog]', { state: 'visible' });
  for (const n of ['Architect', 'Contractor']) { await page.fill('[data-rs-newparty]', n); await page.click('[data-rs-addparty]'); await wait(); }
  await page.selectOption('[data-party-mine]', { label: 'Architect' });
  ok(await page.$eval('[data-party-mine]', (s) => s.selectedOptions[0].textContent) === 'Architect', 'This computer works for: Architect');
  await shot('01-mine');
  await page.click('[data-rs-close]');
});

await step('plan notes, one private', async () => {
  for (const [y, text] of [[1000, 'OPEN NOTE'], [3000, 'ARCHI SECRET']]) {
    await clickHidden('[data-mtool="noteText"]');
    await planClick(2000, y);
    await page.waitForSelector('dialog [data-anno-text]');
    await page.fill('[data-anno-text]', text);
    await page.click('[data-anno-text-ok]'); await settled();
    await page.keyboard.press('Escape');
  }
  await clickHidden('[data-mtool="select"]');
  const spot = await page.evaluate(() => { const pv = window.bimcraftPlan.view, a = pv.scene.annos.find((x) => x.prims.some((p) => p.s === 'ARCHI SECRET')), sg = a.pick[0], r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([(sg[0] + sg[2]) / 2, (sg[1] + sg[3]) / 2]); return [r.left + s.x, r.top + s.y]; });
  await page.mouse.click(spot[0], spot[1]); await wait(800);
  await page.check('[data-party-private]'); await settled(); await wait(800);
  ok(await page.locator('[data-party-lock]').count() >= 1 && /Private to Architect/.test(await page.textContent('[data-party-lock]')), 'the lock and the party in Properties');
  await shot('02-private-note');
});

await step('Hide private notes and Print my private notes', async () => {
  let a = await annoTexts();
  ok(a.join('|') === 'ARCHI SECRET [noprint]|OPEN NOTE', 'the private note is shown, and marked as not printed', a);
  await page.check('[data-party-hide]'); await settled(); await wait(600);
  a = await annoTexts();
  ok(a.join('|') === 'OPEN NOTE', 'Hide private notes takes it off the plan', a);
  await page.uncheck('[data-party-hide]'); await settled(); await wait(600);
  const pdf = async () => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), clickHidden('[data-model-print]')]); const p = path.join(tmp, 'plan.pdf'); await dl.saveAs(p); return fs.readFileSync(p, 'latin1'); };
  let text = await pdf();
  ok(text.includes('OPEN NOTE') && !text.includes('ARCHI SECRET'), 'the plan PDF leaves the private note out');
  await page.check('[data-party-print]'); await settled(); await wait(600);
  text = await pdf();
  ok(text.includes('OPEN NOTE') && text.includes('ARCHI SECRET'), 'with "Print my private notes" it is printed');
  await page.uncheck('[data-party-print]'); await settled();
});

await step('two date schedules', async () => {
  await clickHidden('[data-dl-open]');
  await page.waitForSelector('[data-dl-dialog]', { state: 'visible' });
  await page.selectOption('[data-dl-dialog] [data-dl-view]', 'dates'); await wait();
  const parties = await page.evaluate(() => window.bimcraftDeliverables.read().parties);
  for (const [name, who] of [['Architect only dates', ['Architect']], ['Everyone dates', ['Architect', 'Contractor']]]) {
    await page.fill('[data-dl-dialog] [data-ds-newname]', name); await page.click('[data-dl-dialog] [data-ds-new]'); await wait();
    for (const w of who) { await page.check('[data-dl-dialog] [data-ds-party="' + parties.find((p) => p.name === w).id + '"]'); await wait(); }
  }
  ok(await page.locator('[data-party-guestdates]').count() === 1, 'the tick for what guests of a session see is there');
  await shot('03-dates');
  await page.click('[data-dl-close]'); await wait();
});

let sheetSaved = false;
}
if (PART === 2) {
let sheetSaved = false;
await step('the prepared model', async () => {
  await page.setInputFiles('[data-file]', await prepared());
  await openPlan(page);
  await clickHidden('[data-rs-open]'); await page.waitForSelector('[data-rs-dialog]', { state: 'visible' });
  await page.selectOption('[data-party-mine]', { label: 'Architect' });
  await page.click('[data-rs-close]'); await wait();
});
await step('a private sheet note set', async () => {
  await page.waitForFunction(() => !!document.querySelector('[data-pb-newsheet]'), null, { timeout: 60000 });
  await clickHidden('[data-pb-newsheet]');
  await page.waitForSelector('[data-sh-dialog]');
  await page.click('[data-sh-own]'); await wait();
  await page.click('[data-ns-open]');
  await page.waitForSelector('[data-ns-dialog]');
  await page.click('[data-ns-new]'); await wait();
  await page.fill('[data-ns-name]', 'Office notes'); await page.fill('[data-ns-text]', 'SHEET SECRET'); await page.press('[data-ns-name]', 'Tab'); await wait(800);
  await page.check('[data-ns-dialog] [data-party-noteset]'); await wait(1200);
  ok(await page.locator('[data-ns-dialog] [data-party-lock]').count() === 1, 'the sheet note set shows the lock');
  await shot('04-noteset');
  sheetSaved = true;
  await page.click('[data-ns-close]'); await wait();
  await page.click('[data-sh-dialog] [data-sh-own-add]'); await wait(800);
  await shot('04b-sheet');
  const drawn = await page.$$eval('[data-sh-dialog] [data-sh-stage] svg text', (n) => n.map((x) => x.textContent).join(' '));
  ok(!drawn.includes('SHEET SECRET'), 'the sheet as printed leaves the private set off');
  await page.click('[data-sh-dialog] [data-sh-save]'); await settled();
});

await step('Save a copy for a party', async () => {
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await wait();
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await clickHidden('[data-party-copy]');
  await page.waitForSelector('[data-party-dialog]');
  await page.selectOption('[data-party-copyfor]', { label: 'Contractor' }); await wait(600);
  const rows = await page.$$eval('[data-party-row]', (n) => Object.fromEntries(n.map((x) => [x.getAttribute('data-party-row'), Number(x.getAttribute('data-party-count'))])));
  ok(rows.notes === 1 && rows.dates === 1 && (!sheetSaved || rows.sets === 1), 'lists 1 note, 1 date schedule' + (sheetSaved ? ' and 1 note set' : '') + ' left out', rows);
  await shot('05-copy-dialog');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-party-dialog] [data-party-ok]')]);
  copy = path.join(tmp, dl.suggestedFilename()); await dl.saveAs(copy);
  const text = fs.readFileSync(copy, 'latin1');
  ok(/Contractor\.ifc$/.test(copy) && text.includes('OPEN NOTE') && !text.includes('ARCHI SECRET') && !text.includes('SHEET SECRET') && !text.includes('Architect only dates') && text.includes('Everyone dates'), 'the copy holds neither the note nor the schedule', path.basename(copy));
});

await step('the Architect’s own file', async () => {
  const bytes = await page.evaluate(() => new TextDecoder().decode(window.bimcraftLive.editor.save()));
  ok(bytes.includes('ARCHI SECRET') && bytes.includes('Architect only dates') && (!sheetSaved || bytes.includes('SHEET SECRET')), 'still holds the note and the schedule');

});

}
if (PART === 3) {
copy = path.join(tmp, fs.readdirSync(tmp).find((f) => f.endsWith(' - Contractor.ifc')));
await step('the copy opened in a new tab', async () => {
  const other = await newTab(); other.setDefaultTimeout(30000);
  await other.setInputFiles('[data-file]', copy);
  await openPlan(other);
  const got = await other.evaluate(() => ({ annos: (window.bimcraftPlan.view.scene.annos || []).filter((a) => a.kind === 'text').map((a) => a.prims.map((p) => p.s || '').join('')), dates: window.bimcraftDeliverables?.read ? null : null }));
  await other.screenshot({ path: path.join(tmp, '06-copy-opened.png') });
  ok(got.annos.join().includes('OPEN NOTE') && !got.annos.join().includes('ARCHI SECRET'), 'the plan shows the open note only', got.annos);
  await other.evaluate(() => document.querySelector('[data-dl-open]').click());
  await other.waitForSelector('[data-dl-dialog]', { state: 'visible' });
  await other.selectOption('[data-dl-dialog] [data-dl-view]', 'dates'); await other.waitForTimeout(500);
  const names = await other.$$eval('[data-dl-dialog] [data-ds-pick]', (n) => n.map((x) => x.textContent));
  ok(names.join() === 'Everyone dates', 'and the schedule for all only', names);
  await other.context().close();
});

}
if (PART === 4) {
const { unzip, readBcf } = await import('../../public_html/assets/apps/bimcraft/dev/bcf.js');
const saved = async (click) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), click()]); const f = path.join(tmp, d.suggestedFilename()); await d.saveAs(f); return new Uint8Array(fs.readFileSync(f)); };
await step('a private issue comment', async () => {
  await page.setInputFiles('[data-file]', await prepared());
  await openPlan(page);
  await clickHidden('[data-rs-open]'); await page.waitForSelector('[data-rs-dialog]', { state: 'visible' });
  await page.selectOption('[data-party-mine]', { label: 'Architect' });
  await page.click('[data-rs-close]'); await wait();
  await page.waitForSelector('[data-bcf-new]', { state: 'attached' });
  await clickHidden('[data-bcf-new]');
  await page.evaluate(() => { const set = (s, v) => { const x = document.querySelector(s); x.value = v; x.dispatchEvent(new Event('input', { bubbles: true })); }; set('[data-bcf-f-title]', 'Lift shaft'); set('[data-bcf-f-comment]', 'ISSUE SECRET'); document.querySelector('[data-bcf-f-title]').form.requestSubmit(); });
  await page.waitForSelector('[data-issue-edit]', { state: 'attached' });
  await clickHidden('[data-issue-edit]');
  await page.waitForSelector('[data-party-comment]', { state: 'attached' });
  ok(await page.evaluate(() => !!document.querySelector('[data-party-issue]')), 'the issue has its own tick and the comment one');
  await clickHidden('[data-party-comment]');
  await page.waitForSelector('[data-party-comments] [data-party-lock]', { state: 'attached' });
  ok(true, 'the private comment shows the lock');
});
await step('the issue file for another party', async () => {
  await page.evaluate(() => { const s = document.querySelector('[data-party-bcf]'); s.value = 'p2'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  const other = await readBcf(await saved(() => clickHidden('[data-bcf-save]')));
  ok(other.topics.length === 1 && !JSON.stringify(other.topics.map((x) => [x.description, x.comments.map((c) => c.text)])).includes('ISSUE SECRET'), 'For party: Contractor, the comment is not in the file', other.topics.map((x) => x.comments));
  await page.evaluate(() => { const s = document.querySelector('[data-party-bcf]'); s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); });
  const all = await readBcf(await saved(() => clickHidden('[data-bcf-save]')));
  ok(JSON.stringify(all.topics.map((x) => x.comments)).includes('ISSUE SECRET'), 'for everyone, it is');
});
await step('the issue package for another party', async () => {
  await page.waitForSelector('[data-il-issue]', { state: 'attached' });
  await clickHidden('[data-il-issue]');
  await page.waitForSelector('[data-il-pack]', { state: 'attached' });
  await page.evaluate(() => { const x = document.querySelector('[data-il-pack]'); if (!x.checked) x.click(); });
  await page.evaluate(() => { const s = document.querySelector('[data-party-pack]'); s.value = 'p2'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  const got = [];
  page.on('download', async (d) => { const f = path.join(tmp, d.suggestedFilename()); await d.saveAs(f); got.push(f); });
  await clickHidden('[data-il-issue-go]');
  for (let i = 0; i < 180 && !(got.some((f) => /package\.zip$/.test(f)) && got.some((f) => /\.ifc$/.test(f))); i++) await wait(500);
  const snap = fs.readFileSync(got.find((f) => /\.ifc$/.test(f)), 'utf8');
  ok(snap.includes('OPEN NOTE') && !snap.includes('ARCHI SECRET'), 'the model snapshot saved with it leaves the private note out too');
  const zip = await unzip(new Uint8Array(fs.readFileSync(got.find((f) => /package\.zip$/.test(f)))));
  const entries = zip.entries ? [...zip.entries()] : Object.entries(zip);
  const model = new TextDecoder().decode((entries.find(([n]) => n === '01-model.ifc') || [])[1] || new Uint8Array());
  ok(model.includes('OPEN NOTE') && !model.includes('ARCHI SECRET') && !model.includes('Architect only dates'), 'the package model holds neither the private note nor the Architect’s schedule', model.length);
});
await step('the assistant tool party_copy', async () => {
  const file = saved(() => page.evaluate(async () => { const { getHost } = await import('/assets/apps/bimcraft/dev/host.js'); const r = await getHost({ app: 'bimcraft' }).control.person.call('party_copy', { party: 'Contractor' }); window.__pc = r; }));
  const text = new TextDecoder().decode(await file);
  const said = await page.evaluate(() => JSON.stringify(window.__pc));
  ok(!text.includes('ARCHI SECRET') && text.includes('OPEN NOTE') && /leftOut/.test(said), 'it writes the copy and lists what was left out', said.slice(0, 500));
});
}
ok(!errors.length, 'no page errors', errors.slice(0, 2).join(' ;; '));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
