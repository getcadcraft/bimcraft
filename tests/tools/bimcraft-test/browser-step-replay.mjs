#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: tools/bimcraft-test/mw681-empty.ifc
/**
 * browser-step-replay.mjs — MW.1476: in /lab/bimcraft the steps the tools made are saved as a steps file and replayed on another
 * model with a preview: one undo step, refusals named, the journal in the IFC, hostile files refused, the setting and Clear.
 *   tools/gpu-remote/run.sh --session mw1476 --lab --timeout 600 -- tools/bimcraft-test/browser-step-replay.mjs
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const EMPTY = path.join(REPO, 'tools/bimcraft-test/mw681-empty.ifc');
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };

const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text() + ' ' + (m.location()?.url || '')); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));

const openModel = async (file, label) => {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', file);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  console.log('  (' + label + ' open)');
};
const assistants = (on) => page.evaluate((v) => window.bimcraftControl.configure({ enabled: v, groups: ['read', 'edit'] }), on);
const once = (name, args) => page.evaluate(([n, a]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method: 'tools.call', params: { name: n, arguments: a } }, 'mw1476', { name: 'Test script', version: '1' }), [name, args]);
const val = async (name, args = {}) => {
  let r = await once(name, args);
  for (let i = 0; i < 60 && /opening or saving a file/.test(r?.result?.content?.[0]?.text || ''); i++) { await page.waitForTimeout(1000); r = await once(name, args); }
  const s = r?.result?.structuredContent;
  if (s === undefined || r?.result?.isError) console.log('     ' + name + ': ' + JSON.stringify(r).slice(0, 400));
  return s;
};
// an empty list holds one line saying so: count only real steps
const changes = () => page.locator('[data-change-list] li:has(.bc-change-what)').allInnerTexts();
const click = async (sel) => { await page.locator(sel).scrollIntoViewIfNeeded(); await page.click(sel); };
const run = (id) => page.evaluate((x) => { window.ccInput.run(x); }, id);   // the File menu's own command
const openSave = async () => { await run('file.steps-save'); await page.waitForSelector('[data-steps-save-dialog]', { timeout: 15000 }); };
const count = () => page.getAttribute('[data-steps-count]', 'data-steps-count');
const closeSave = () => page.click('[data-steps-save-dialog] [data-steps-close]');
const download = async () => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('[data-steps-download]')]);
  return { name: dl.suggestedFilename(), text: fs.readFileSync(await dl.path(), 'utf8') };
};
const stepsCount = async () => { await openSave(); const n = await count(); await closeSave(); return n; };
const replay = async (name, text) => {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 15000 }), run('file.steps-replay')]);
  await chooser.setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
};
const card = page.locator('[data-batch-plan]');

try {
  console.log('== 1. model A: three tool steps, the steps file');
  await openModel(EMPTY, 'A');
  console.log(await machine(page));
  await assistants(true);
  const level = 'Level 1';
  const w = await val('walls_add', { level, points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]], closed: true });
  const d = await val('opening_add', { wall: w?.walls?.[0], kind: 'door' });
  await val('element_set', { guid: w?.walls?.[0], attribute: 'Name', value: 'Garden wall' });
  ok(w?.walls?.length === 4 && !!d?.door, 'four walls, a door, a name');
  await page.waitForTimeout(1500);
  ok((await changes()).length === 3, 'Changes shows three steps', JSON.stringify(await changes()));
  await openSave();
  ok(await count() === '3', 'Save steps file says 3 steps', await page.locator('[data-steps-save-dialog]').innerText());
  await page.screenshot({ path: path.join(REPO, 'tmp/mw1476-save.png') });
  const file = await download();
  const j = JSON.parse(file.text);
  ok(/\.steps\.json$/.test(file.name) && j.steps.length === 3 && j.steps[1].args.wall === '$1.walls.0' && j.steps[2].args.guid === '$1.walls.0' && j.notes.outside === 0, 'the file holds references and no outside element', file.name + ' ' + file.text.slice(0, 500));

  await page.evaluate(() => { window.ccInput.run('app.palette'); });
  await page.waitForTimeout(800);
  await page.keyboard.type('steps file');
  await page.waitForTimeout(800);
  const found = await page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.innerText).join(' '));
  ok(/Save steps file/.test(found) && /Replay a steps file/.test(found), 'the command search finds both commands', found.slice(0, 300));
  await page.screenshot({ path: path.join(REPO, 'tmp/mw1476-palette.png') });
  await page.keyboard.press('Escape');

  console.log('== 2. undo and redo');
  await val('undo', {});
  ok(await stepsCount() === '2', 'after one undo: 2 steps');
  await val('redo', {});
  ok(await stepsCount() === '3', 'after redo: 3 steps');

  console.log('== 6. dry run is silent about the project');
  const dry = await val('ifc_batch', { steps: [{ tool: 'walls_add', args: { level, points: [[0, 9000], [3000, 9000]] } }], dry_run: true });
  ok(dry && !dry.changed.some((x) => /project/i.test(x.kind)), 'a dry run reports no change to the project', JSON.stringify(dry?.changed));
  ok(await stepsCount() === '3', 'and records nothing');

  console.log('== 5a. save model A as IFC');
  await page.waitForTimeout(700);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.keyboard.press('Control+s')]);
  const aPath = path.join(REPO, 'tmp/mw1476-a.ifc');
  fs.copyFileSync(await dl.path(), aPath);

  console.log('== 3. model B: replay with assistants off');
  await openModel(EMPTY, 'B');
  await assistants(false);
  await replay(file.name, file.text);
  await card.waitFor({ timeout: 30000 });
  const n = async (k) => card.locator('li[data-kind="' + k + '"] b').textContent();
  const text = await card.innerText();
  console.log('     ' + text.replace(/\n+/g, ' / '));
  ok(/Replay a steps file/.test(text) && +(await n('made')) >= 5 && await page.locator('[data-batch-apply]').isEnabled(), 'the card counts what would be made and Apply is on', text);
  await page.waitForTimeout(1200);
  const painted = await page.evaluate(() => !!document.querySelector('[data-batch-plan]')?.batchPlan?.meshes.made.length);
  ok(painted, 'the new walls are drawn over the model (green)');
  await page.screenshot({ path: path.join(REPO, 'tmp/mw1476-preview.png') });
  ok((await changes()).length === 0, 'nothing changed before Apply');
  await click('[data-batch-apply]');
  await page.waitForSelector('[data-batch-receipt]', { timeout: 30000 });
  await page.waitForTimeout(1500);
  const ch = await changes();
  ok(ch.length === 1 && /Replay: .*\.steps\.json/.test(ch[0]), 'one step "Replay: …"', JSON.stringify(ch));
  await assistants(true);
  let walls = await val('walls_list', { level });
  ok(walls?.walls?.length === 4 && walls.walls.some((x) => x.openings.length === 1), 'four walls and the door are there', JSON.stringify(walls).slice(0, 300));
  const file2 = await (async () => { await openSave(); const f = await download(); return JSON.parse(f.text); })();
  ok(file2.steps.some((x) => x.args.value === 'Garden wall'), 'the name was set by the replay');
  ok(await stepsCount() === '3', 'the replay is in model B\'s own journal');
  const receipt = await page.locator('[data-batch-receipt]').innerText();
  ok(/Applied as planned/.test(receipt), 'applied as planned', receipt.slice(0, 300));
  await page.click('[data-receipt-close]');
  await run('edit.undo');
  await page.waitForTimeout(2500);
  walls = await val('walls_list', { level });
  ok(walls?.walls?.length === 0 && (await changes()).length === 0, 'one Undo takes all of it back', JSON.stringify(walls).slice(0, 200));

  console.log('== 4. a model whose level has another name');
  const other = fs.readFileSync(EMPTY, 'utf8').replace("'Level 1'", "'Ground floor'").replace("'Level 2'", "'Upper floor'");
  await openModel({ name: 'other.ifc', mimeType: 'application/octet-stream', buffer: Buffer.from(other) }, 'C');
  await replay(file.name, file.text);
  await card.waitFor({ timeout: 30000 });
  const t4 = await card.innerText();
  console.log('     ' + t4.replace(/\n+/g, ' / '));
  ok(/Step 1 \(walls_add\)/i.test(t4) && /Level 1/.test(t4) && await page.locator('[data-batch-apply]').isDisabled() && (await changes()).length === 0, 'step 1 named as refused, Apply off, model unchanged', t4);
  await page.click('[data-batch-discard]');

  console.log('== 5b. A again from the saved IFC, hostile files');
  await openModel(aPath, 'A saved');
  ok(await stepsCount() === '3', 'the saved IFC still has the 3 steps');
  for (const [label, body, want] of [['not JSON', 'hello', /not JSON/], ['300 steps', JSON.stringify(Array(300).fill({ tool: 'walls_add', args: {} })), /more than 200 steps/], ['__proto__', '[{"tool":"__proto__","args":{}}]', /not a valid step/]]) {
    await replay('bad.json', body);
    await page.waitForSelector('[data-steps-refused]', { timeout: 15000 });
    const why = await page.locator('[data-steps-refused]').innerText();
    ok(want.test(why) && /unchanged/.test(why) && await card.count() === 0 && (await changes()).length === 0, label + ' is refused with a sentence', why);
    await page.click('[data-steps-refused] [data-steps-close]');
  }

  console.log('== 8. the setting and Clear the journal');
  await assistants(true);
  ok(await page.locator('input[name="bcStepJournal"]').count() === 1 && await page.locator('input[name="bcStepJournal"]').isChecked() !== undefined, 'the setting is in Settings');
  await page.evaluate(() => { const i = document.querySelector('input[name="bcStepJournal"]'); i.checked = false; i.dispatchEvent(new Event('change', { bubbles: true })); });
  ok(await page.evaluate(() => window.bimcraftSettings?.stepJournal) === false, 'switching it off is taken');
  const ws = await val('walls_list', { level });
  await val('element_set', { guid: ws?.walls?.[1]?.guid, attribute: 'Name', value: 'not recorded' });
  ok(await stepsCount() === '3', 'off: a tool step adds nothing');
  await page.evaluate(() => { const i = document.querySelector('input[name="bcStepJournal"]'); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); });
  await openSave();
  await page.click('[data-steps-clear]');
  await page.waitForTimeout(2000);
  ok(await stepsCount() === '0', 'Clear the journal empties it');
  await run('edit.undo');
  await page.waitForTimeout(2500);
  ok(await stepsCount() === '3', 'one Undo brings it back');
  const real = problems.filter((x) => !/status of 429 \(\)/.test(x));   // the site's own rate limit on the account calls
  ok(!real.length, 'no page errors', real.slice(0, 6).join(' | '));
} catch (e) {
  fail++;
  console.log('  FAIL threw: ' + (e.stack || e.message));
  console.log(problems.slice(0, 8).join('\n'));
  await page.screenshot({ path: path.join(REPO, 'tmp/mw1476-fail.png') }).catch(() => {});
}
await browser.close();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
