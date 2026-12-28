/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-curtain-top.mjs: MW.1408 on the real /lab page. A 6 m curtain system 3 m high drawn with the tool, its Top profile typed
 * in the dialog, refusals, Reset and Undo, Split with the Split tool, Offset copy, move, the schedule, save and reopen, an arc system.
 *   tools/gpu-remote/run.sh --session <name> --lab --timeout 600 -- tools/bimcraft-test/browser-curtain-top.mjs [--shots tmp/<folder>]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openLab } from './bk-page.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bim-curtop-'));
console.log('opening the lab page');
const note = (w, e) => { const t = w + ': ' + (e?.stack || e?.message || String(e)) + '\n'; try { fs.writeSync(1, t); fs.mkdirSync('tmp/curtop', { recursive: true }); fs.appendFileSync('tmp/curtop/err.txt', t); } catch (x) { /* none */ } };
process.on('uncaughtException', (e) => { note('uncaught', e); process.exit(3); });
process.on('unhandledRejection', (e) => { note('unhandled', e); process.exit(4); });
process.on('exit', (c) => note('exit code', c));
let L;
try { L = await openLab({ tag: 'bimcurtop', units: 'mm', viewport: { width: 1600, height: 1100 } }); } catch (e) { note('FAIL the lab page', e); await new Promise((r) => setTimeout(r, 500)); process.exit(1); }
const { page, ok } = L;
const GABLE = [[0, 3000], [3000, 4500], [6000, 3000]];
const list = () => page.evaluate(() => { window.bimcraftCurtain.api.read(); return window.bimcraftCurtain.api.list().map((c) => ({ guid: c.guid, id: c.id, top: c.topProfile, panes: c.totals.panels, h: c.totals.vMax - c.totals.vMin, len: c.totals.uMax - c.totals.uMin, heads: c.cut?.heads ?? 0, line: c.cut?.top ?? null, plates: c.plates.length, members: c.members.length, mullions: c.totals.mullions, ox: c.frame.o[0], oy: c.frame.o[1], bulge: c.bulge })); });
const first = async (guid) => { const l = await list(); return guid ? l.find((c) => c.guid === guid) : l[0]; };
const wait = async () => { await page.waitForTimeout(700); await L.settled(); };
const pick = async (guid) => { await L.tool('select').catch(() => {}); await page.evaluate((g) => { const c = window.bimcraftCurtain.api.list().find((x) => x.guid === g), kb = window.bimcraftRes.api.kb(); window.bimcraftVis.pick([kb + c.id]); }, guid); await page.waitForSelector('[data-mp-cwtop]', { timeout: 30000 }); await page.waitForTimeout(300); };
const press = async (sel) => { await page.evaluate((s) => document.querySelector(s).click(), sel); await wait(); };
const paneText = () => page.evaluate(() => document.querySelector('[data-mp-cwpanes]')?.textContent || '');
const undo = async () => { await page.click('[data-act="undo"]'); await wait(); };
/** Types the points into the open dialog (rows added or removed to fit) and presses OK. */
const typeTop = async (pts) => {
  await press('[data-mp-cwtopedit]');
  await page.waitForSelector('[data-cw-tdialog][open]');
  let n = await page.locator('[data-cw-trow]').count();
  while (n < pts.length) { await page.click('[data-cw-tadd]'); n++; }
  while (n > pts.length) { await page.locator('[data-cw-tx]').last().click(); n--; }
  for (let i = 0; i < pts.length; i++) {
    const row = page.locator('[data-cw-trow]').nth(i);
    await row.locator('[data-cw-ts]').fill(String(pts[i][0]));
    await row.locator('[data-cw-tz]').fill(String(pts[i][1]));
  }
  await page.click('[data-cw-tok]');
  await wait();
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
try {
  await L.newBuilding({ levels: 2, height: '6000' });
  await page.click('[data-model-layout="plan"]');
  await page.waitForTimeout(600);
  console.log('== draw a 6 m system, 3 m high');
  await L.frame(-9000, -1000, 7000, 1000);
  await L.tool('curtain');
  await page.evaluate(() => { const set = (s, v) => { const i = document.querySelector(s); i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); }; set('[data-cw-top]', 'fixed'); set('[data-cw-height]', '3000'); set('[data-cw-su]', '1500'); set('[data-cw-sv]', '1500'); });
  await L.mouseClick(0, 0);
  await L.mouseClick(6000, 0);
  await wait();
  let s = await first();
  ok(s && Math.abs(s.len - 6000) < 1 && s.h === 3000 && s.panes === 8, 'drawn: 6000 x 3000, 8 panes', JSON.stringify(s));
  const G = s.guid;
  await pick(G);
  ok((await paneText()) === '8' && await page.evaluate(() => document.querySelector('[data-mp-cwtopreset]').disabled), 'Properties: 8 panes, Top profile row, Reset off', await paneText());

  console.log('== refusals in words');
  for (const [pts, want] of [[[[0, 3000], [7000, 3000]], /past the end/], [[[0, 3000]], /at least two points/]]) {
    await typeTop(pts);
    const said = await page.evaluate(() => document.querySelector('[data-cw-tsay]')?.textContent || '');
    ok(want.test(said), 'refused: ' + said);
    await press('[data-cw-tcancel]');
    ok((await first(G)).top === null && (await first(G)).panes === 8, 'nothing changed');
    await pick(G);
  }

  console.log('== the gable');
  await typeTop(GABLE);
  s = await first(G);
  ok(same(s.top, GABLE) && s.h === 4500 && s.heads === 2, 'gable kept, made up to 4500, a head along both slopes', JSON.stringify(s));
  ok(s.panes === 12 && s.plates === 12 && s.members === s.mullions, 'panes cut: 12 made, parts equal the counts', JSON.stringify(s));
  await pick(G);
  ok((await paneText()) === '12', 'Properties shows 12 panes', await paneText());
  ok(await page.evaluate(() => document.querySelector('[data-mp-cwheight]').value.replace(/[^\d]/g, '') === '3000' && !!document.querySelector('[data-mp-cwheightnote]')), 'Height stays 3000 with its one-line note');
  await page.click('[data-model-layout="3d"]').catch(() => {}); await page.waitForTimeout(1500);
  await L.shot('curtop-01-gable-3d');
  await page.click('[data-model-layout="split"]').catch(() => {}); await page.waitForTimeout(800);
  await L.shot('curtop-02-gable-split');

  console.log('== Reset and one Undo');
  await pick(G);
  await press('[data-mp-cwtopreset]');
  s = await first(G);
  ok(s.top === null && s.h === 3000 && s.panes === 8 && s.heads === 0, 'Reset: level at 3000, 8 panes', JSON.stringify(s));
  await undo();
  s = await first(G);
  ok(same(s.top, GABLE) && s.panes === 12, 'one Undo brings the gable back', JSON.stringify(s));

  console.log('== the schedule');
  const sch = await page.evaluate(() => window.bimcraftCurtain.api.schedule()?.nums);
  ok(sch && sch[0][2] === 12 && sch[0][1] === 4500, 'schedule: 12 panes, 4500 high', JSON.stringify(sch));

  console.log('== Split with the Split tool');
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(600);
  await L.frame(-9000, -1000, 7000, 1000);
  await L.tool('wsplit');
  await L.mouseClick(3000, 0);
  await wait();
  let all = await list();
  const tops = all.map((c) => JSON.stringify((c.top || []).map((q) => q.map((v) => Math.round(v * 100) / 100)))).sort();   // the click lands within 0.001 mm of the middle
  ok(all.length === 2 && same(tops, [JSON.stringify([[0, 3000], [3000, 4500]]), JSON.stringify([[0, 4500], [3000, 3000]])]), 'each half keeps its slope', tops.join(' '));
  ok(all.every((c) => Math.abs(c.len - 3000) < 2 && c.heads === 1), 'two 3 m systems, one head each', JSON.stringify(all.map((c) => [c.len, c.heads, c.panes])));
  await L.shot('curtop-03-split');
  await undo();
  ok((await list()).length === 1, 'Undo joins them again');

  console.log('== move and copy');
  await page.evaluate(async (g) => { const LE = await import('/assets/apps/bimcraft/dev/line-elements.js'); const { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js'); const ed = window.bimcraftRes.api.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), S = window.bimcraftPlan.state; const e = LE.readLineElements(w, S.level).find((x) => x.kind === 'curtain' && x.guid === g); window.bimcraftRes.api.commit(LE.moveLines([{ el: e, dx: 0, dy: 500 }]), { label: 'Move', verb: 'Changed' }); }, G);
  await wait();
  s = await first(G);
  ok(Math.abs(Math.abs(s.oy) - 500) < 1 && same(s.top, GABLE) && s.panes === 12, 'moved 500: the profile stays', JSON.stringify([s.oy, s.top, s.panes]));
  await page.evaluate(async (g) => { const LE = await import('/assets/apps/bimcraft/dev/line-elements.js'); const { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js'); const ed = window.bimcraftRes.api.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), S = window.bimcraftPlan.state; const e = LE.readLineElements(w, S.level).find((x) => x.kind === 'curtain' && x.guid === g); window.bimcraftRes.api.commit(LE.offsetLine(e, 1500), { label: 'Offset', verb: 'Drew' }); }, G);
  await wait();
  all = await list();
  ok(all.length === 2 && all.every((c) => same(c.top, GABLE) && c.panes === 12), 'copied (offset): the copy has the profile', JSON.stringify(all.map((c) => [c.top, c.panes])));

  console.log('== an arc system');
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(600);
  await L.frame(-9000, -4000, 7000, -2000);
  await L.tool('curtain');
  await page.evaluate(() => { const i = document.querySelector('[data-cw-rise]'); i.value = '800'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  await L.mouseClick(0, -3000);
  await L.mouseClick(6000, -3000);
  await wait();
  const arc = (await list()).find((c) => Math.abs(c.bulge) > 1e-6);
  ok(!!arc, 'an arc system drawn');
  if (arc) {
    await pick(arc.guid);
    const row = await page.evaluate(() => ({ edit: document.querySelector('[data-mp-cwtopedit]').disabled, reset: document.querySelector('[data-mp-cwtopreset]').disabled, why: document.querySelector('[data-mp-cwtop]').textContent }));
    ok(row.edit && row.reset && /along an arc/.test(row.why), 'its Top profile row is off, with the reason', JSON.stringify(row));
    await L.shot('curtop-04-arc');
  }

  console.log('== save and reopen');
  const bytes = await page.evaluate(() => Array.from(window.bimcraftRes.api.ed().save()));
  const saved = path.join(TMP, 'saved.ifc'); fs.writeFileSync(saved, Buffer.from(bytes));
  await page.reload({ waitUntil: 'load' });
  await page.setInputFiles('[data-file]', saved);
  await L.waitStatus(/^Opened /, 120000);
  if (!(await page.evaluate(() => !!window.bimcraftPlan?.state?.on))) await page.click('[data-model-toggle]');
  await page.waitForFunction(() => { try { window.bimcraftCurtain.api.read(); return window.bimcraftCurtain.api.list().length === 3; } catch (e) { return false; } }, null, { timeout: 120000 });
  await L.settled();
  all = await list();
  ok(all.filter((c) => same(c.top, GABLE) && c.panes === 12 && c.plates === 12).length === 2, 'reopened: the profiles are there', JSON.stringify(all.map((c) => [c.top, c.panes, c.plates])));
  const sch2 = await page.evaluate(() => window.bimcraftCurtain.api.schedule()?.nums);
  ok(sch2 && sch2.length === 3 && all.every((c, i) => sch2[i][2] === c.plates), 'the schedule pane counts match the panes made', JSON.stringify(sch2));
} catch (e) { ok(false, 'the run: ' + e.message); await L.shot('curtop-99-fail'); }
const code = L.done();
await L.close();
process.exit(code);
