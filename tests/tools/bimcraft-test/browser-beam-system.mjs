#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. */
/**
 * browser-beam-system.mjs — MW.1794 in the real page (/lab/bimcraft): an L-shaped floor with a hole, Beam system on it, Properties (count,
 * direction, end offset, steel section), the floor widened, Undo, the schedule, save and reopen, a drawn outline, delete, the assistant tool.
 *   tools/gpu-remote/run.sh --session mw1794 --lab --timeout 280 -- tools/bimcraft-test/browser-beam-system.mjs [ip=… spki=…]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const shots = 'tmp/mw1794'; fs.mkdirSync(shots, { recursive: true });
// ip=<the server holding this lab> spki=<its certificate's key hash>: for when the public name points elsewhere and the lab has a test certificate
const arg = (n) => process.argv.find((x) => x.startsWith(n + '='))?.slice(n.length + 1), ip = arg('ip'), spki = arg('spki');
const browser = await launch({ webgl: true, ...(ip && process.env.CC_GPU_REMOTE === '1' ? { args: ['--host-resolver-rules=MAP getcadcraft.com ' + ip, ...(spki ? ['--ignore-certificate-errors-spki-list=' + spki] : [])] } : {}) });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
let asked = '';
page.on('dialog', (d) => { asked = d.message(); d.accept(); });
const shot = (n) => page.screenshot({ path: path.join(shots, n + '.png') });
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 60000 });
const settled = async () => { await quiet(); await page.waitForTimeout(300); await quiet(); };
const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const move = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 3 }); await page.waitForTimeout(150); };
const planClick = async (x, y) => { await move(x, y); const [px, py] = await at(x, y); await page.mouse.click(px, py); await page.waitForTimeout(120); };
const fit = async () => { await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.fit({ x0: -2000, y0: -2000, x1: 18000, y1: 10000 }); pv.render(); }); await page.waitForTimeout(200); };
const tool = async (name) => { if (!(await page.isVisible(`[data-mtool="${name}"]`))) await page.click('[data-res-tools] > summary'); await page.click(`[data-mtool="${name}"]`); await settled(); };
const setField = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Enter'); await settled(); };
const pick = async (sel, v) => { await page.selectOption(sel, v); await settled(); };
/** Run a module of the page's own on its open model. */
const inPage = (body, arg) => page.evaluate(async ([body, arg]) => {
  const url = (f) => new URL('./' + f, [...document.scripts].map((s) => s.src).find((s) => /\/bimcraft\.js/.test(s)) || location.href).href;
  const api = window.bimcraftStructure.api, ed = api.ed();
  const MW = await import(url('model-write.js')), BM = await import(url('model-beams.js')), BS = await import(url('beam-system.js')), FL = await import(url('model-floors.js'));
  const W = () => new MW.ModelWriter(ed.W, ed.api, ed.mid);
  return await new Function('api', 'ed', 'W', 'BM', 'BS', 'FL', 'arg', 'return (async () => {' + body + '})()')(api, ed, W, BM, BS, FL, arg);
}, [body, arg]);
const state = () => inPage(`const s = BS.readBeamSystems(W()), b = BM.readBeams(W());
  return { systems: s.map((x) => ({ guid: x.guid, parts: x.parts.map((p) => p.id), rec: x.rec, dropped: x.dropped })), beams: b.map((q) => ({ id: q.id, a: q.a, b: q.b, shape: q.shape, section: q.section, top: q.top, part: q.systemPart })) };`);
const ang = (b) => ((Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]) * 180 / Math.PI) % 180 + 180) % 180;
const inHole = (b) => { for (let i = 0; i <= 50; i++) { const x = b.a[0] + (b.b[0] - b.a[0]) * i / 50, y = b.a[1] + (b.b[1] - b.a[1]) * i / 50; if (x > 1501 && x < 2499 && y > 1501 && y < 2499) return true; } return false; };
const schedBeams = async () => { await page.selectOption('[data-msched-kind]', 'beams'); await page.waitForTimeout(250); const rows = await page.$$eval('[data-msched] tbody tr', (trs) => trs.map((tr) => [...tr.children].map((td) => td.textContent))); return rows.reduce((s, r) => s + (/total/i.test(r[0]) ? 0 : Number(r[2]) || 0), 0); };
const openProps = async () => { await page.click('[data-mtool="select"]'); await settled(); await inPage(`const s = BS.readBeamSystems(W())[0]; api.host.select([api.kb() + s.parts[0].id]);`); await page.waitForSelector('[data-mp-bsmode]', { timeout: 15000 }); };
const undo = async () => { await page.keyboard.press('Control+z'); await settled(); };

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('bimcraft.walls'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Beam system check'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300); await fit();

  console.log('== an L-shaped floor with a hole, drawn with the floor tool');
  await tool('drawfloor');
  for (const p of [[0, 0], [8000, 0], [8000, 4000], [4000, 4000], [4000, 8000], [0, 8000], [0, 0]]) await planClick(p[0], p[1]);
  await settled();
  let floors = await inPage(`return FL.readDrawnFloors(W()).map((f) => ({ guid: f.guid, points: f.points }));`);
  ok(floors.length === 1 && floors[0].points.length === 6, 'the floor has six corners', floors);
  const floor = floors[0].guid;
  await inPage(`api.commit(FL.addFloorOpening(arg, [[1500, 1500], [2500, 1500], [2500, 2500], [1500, 2500]]), { label: 'x', verb: 'y' });`, floor); await settled();

  console.log('== the tool');
  await tool('beamsystem');
  ok(await page.isVisible('[data-mopts="beamsystem"]') && await page.isVisible('[data-bs-spacing]') && await page.isVisible('[data-bs-kind]') && !(await page.isVisible('[data-bs-count]')), 'the options row shows');
  ok((await page.inputValue('[data-bs-spacing]')).replace(/\D/g, '') === '600', 'spacing 600 by default');
  await move(6000, 2000); await shot('01-preview');
  await planClick(6000, 2000); await settled();
  let S = await state();
  ok(S.systems.length === 1 && S.systems[0].rec.host === floor && S.beams.length === S.systems[0].parts.length && S.beams.length === 14, 'a click on the floor: one system following it', [S.systems.length, S.beams.length]);
  ok(!S.beams.some(inHole) && S.beams.every((b) => b.part), 'no beam runs through the hole', S.beams.filter(inHole));
  await page.click('[data-model-layout="plan"]'); await shot('02-placed');

  console.log('== Properties: count, direction, the floor widened, end offset, steel');
  await openProps();
  ok((await page.textContent('[data-mp-bsbeams]')) === '14' && (await page.inputValue('[data-mp-bsmode]')) === 'spacing', 'a picked beam shows the system in Properties');
  await pick('[data-mp-bsmode]', 'count'); await openProps();
  await setField('[data-mp-bscount]', '7'); await openProps();
  S = await state(); const n7 = S.beams.length;
  ok(S.systems[0].rec.mode === 'count' && S.systems[0].rec.count === 7 && n7 === 8 && (await schedBeams()) === n7, 'count 7: laid again; the Beams schedule counts them', [n7, await schedBeams()]);
  await pick('[data-mp-bsdirection]', 'angle'); await openProps();
  await setField('[data-mp-bsangle]', '30'); await openProps();
  S = await state(); const n30 = S.beams.length;
  ok(S.beams.every((b) => Math.abs(ang(b) - 30) < 0.01) && !S.beams.some(inHole) && (await schedBeams()) === n30, 'turned to 30 degrees', [n30, S.beams.slice(0, 2)]);
  await shot('03-angle30');
  await inPage(`api.commit(FL.changeDrawnFloor(arg, { points: [[0, 0], [11000, 0], [11000, 4000], [4000, 4000], [4000, 8000], [0, 8000]] }), { label: 'x', verb: 'y' });`, floor); await settled();
  S = await state();
  ok(Math.max(...S.beams.map((b) => Math.max(b.a[0], b.b[0]))) > 10000 && (await schedBeams()) === S.beams.length, 'the floor widened: laid again, the schedule follows', S.beams.length);
  await shot('04-widened');
  await openProps();
  const before = S.beams;
  await setField('[data-mp-bsendoffset]', '50 mm');
  S = await state();
  const len = (b) => Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), total = (l) => l.reduce((s, b) => s + len(b), 0);
  ok(S.beams.length === before.length && Math.abs(total(before) - total(S.beams) - 100 * before.length) < 1, 'end offset 50: every beam 100 shorter', [total(before), total(S.beams)]);
  await openProps(); await pick('[data-mp-bskind]', 'steel'); await openProps(); await pick('[data-mp-bsfamily]', 'IPE'); await openProps(); await pick('[data-mp-bssection]', { label: 'IPE240' });
  S = await state();
  ok(S.beams.length > 0 && S.beams.every((b) => b.shape === 'steel' && b.section === 'IPE240'), 'a steel section from the picker', S.beams[0]);
  await undo(); S = await state();
  ok(S.beams.every((b) => b.shape === 'steel' && b.section !== 'IPE240'), 'one Undo: the step before (the family pick)', S.beams[0]?.section);
  await page.keyboard.press('Control+y'); await settled();

  console.log('== save, reopen, change the spacing again; the IFC');
  const text = await inPage(`return new TextDecoder().decode(ed.save());`);
  ok((text.match(/=\s*IFCELEMENTASSEMBLY\(/g) || []).length === 1 && (text.match(/=\s*IFCBEAM\(/g) || []).length === S.beams.length, 'the IFC has one assembly and each beam once', (text.match(/=\s*IFCBEAM\(/g) || []).length);
  const tmp = path.join(os.tmpdir(), 'mw1794-check.ifc'); fs.writeFileSync(tmp, text);
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('input[type="file"]', tmp);
  await page.waitForFunction(() => window.bimcraftStructure?.api?.ed?.() && window.bimcraftStructure.api.ed().mid != null, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  const later = page.getByRole('button', { name: 'Not now' });
  if (await later.count()) await later.first().click().catch(() => {});
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(800); await settled(); await fit();
  fs.unlinkSync(tmp);
  const n = S.beams.length; S = await state();
  ok(S.systems.length === 1 && S.beams.length === n && (await schedBeams()) === n, 'reopened: the same system and beams, each once in the schedule', [n, S.beams.length]);
  await openProps(); await pick('[data-mp-bsmode]', 'spacing'); await openProps();
  const at600 = (await state()).beams.length;
  await setField('[data-mp-bsspacing]', '1200 mm');
  S = await state();
  ok(S.systems[0].rec.spacing === 1200 && S.beams.length < at600 && S.beams.length > 0, 'and its spacing changes again', [at600, S.beams.length]);

  console.log('== a drawn outline, then delete');
  await tool('beamsystem');
  await page.check('[data-bs-draw]'); await settled();
  for (const p of [[13000, 0], [17000, 0], [17000, 3000], [13000, 3000]]) await planClick(p[0], p[1]);
  await move(13000, 3000); await shot('05-drawing');
  await page.keyboard.press('Enter'); await settled();
  S = await state();
  ok(S.systems.length === 2 && S.systems.some((s) => !s.rec.host), 'a drawn outline closed with Enter makes a system', S.systems.length);
  const total2 = S.beams.length, mine = S.systems.find((s) => !s.rec.host);
  await page.click('[data-mtool="select"]'); await settled();
  await inPage(`api.host.select([api.kb() + arg]);`, mine.parts[0]); await page.waitForTimeout(300);
  await page.keyboard.press('Delete'); await settled();
  S = await state();
  ok(/beam system/i.test(asked) && S.systems.length === 1 && S.beams.length === total2 - mine.parts.length, 'Delete asks and removes the whole system', [asked, S.systems.length]);
  await undo(); ok((await state()).systems.length === 2, 'Undo brings it back');
  console.log('== the assistant tool with only a floor id, in the page');
  await openProps().catch(() => {});
  const made = await inPage(`const url = (f) => new URL('./' + f, [...document.scripts].map((s) => s.src).find((s) => /\\/bimcraft\\.js/.test(s)) || location.href).href;
    const AG = await import(url('agents.js'));
    const tool = AG.modelTools({ ed: () => ed, apply: async (label, op) => ed.modelChange(op, { label }) }).find((t) => t.name === 'beam_system_add');
    const f = FL.readDrawnFloors(W())[0];
    const before = BS.readBeamSystems(W()).length;
    const out = await tool.run({ floor: f.guid }).catch((e) => ({ error: String(e.message || e) }));
    return { out, before, after: BS.readBeamSystems(W()).length, onFloor: BS.readBeamSystems(W()).filter((s) => s.rec.host === f.guid).length };`);
  await settled();
  ok(made.after === made.before + 1 && made.out.beams > 0, 'beam_system_add with only the floor id makes a system', made);
  await page.click('[data-model-layout="plan"]'); await shot('06-end');
  ok(!problems.length, 'no page errors', problems.slice(0, 5));
} catch (e) {
  fail++; console.log('  FAIL threw: ' + (e.stack || e.message).split('\n').slice(0, 5).join(' | '));
  try { await shot('zz-failed'); } catch (e2) { /* none */ }
  if (problems.length) console.log('  page problems: ' + JSON.stringify(problems.slice(0, 6)));
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
