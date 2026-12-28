#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-parts-seat.mjs — MW.1482 in the real page, /lab/bimcraft: a model with a basin, a radiator, an air terminal, a ceiling light, a cupboard,
 * a pipe (with an elbow and a branch), a duct, a crossing pipe and a far chair; a linked model with two walls; pick them, Seat on a linked model's
 * walls with a reach of 600 mm; one undo; parts_seat; the link reloaded moved 2 m.
 *   tools/gpu-remote/run.sh --session mw1482 --lab --timeout 600 -- tools/bimcraft-test/browser-parts-seat.mjs
 */
// gpu-with: tools/bimcraft-test/parts-seat
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(HERE, '../../tmp/mw1482'); fs.mkdirSync(SHOTS, { recursive: true });
const file = (n) => fs.readFileSync(path.join(HERE, 'parts-seat', n), 'utf8');
const guids = JSON.parse(file('guids.json'));
const name = Object.fromEntries(Object.entries(guids).map(([k, v]) => [v, k]));
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch (e) { /* no storage */ } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
let id = 0;
const rpc = (method, params) => page.evaluate(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'seat'), [method, params, ++id]);
const call = async (n, args) => { const r = (await rpc('tools/call', { name: n, arguments: args })).result; if (r.isError) console.log('  note ' + n + ': ' + r.content?.[0]?.text?.slice(0, 300)); return r; };
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(500); await quiet(); };
/** Where everything stands, read with the app's own modules from the open model. */
const state = () => page.evaluate(async () => {
  const at = (f) => import('/assets/apps/bimcraft/dev/' + f);
  const [RS, { ModelWriter }, MM, EQ, EL, M] = await Promise.all([at('res-seat.js'), at('model-write.js'), at('model-move.js'), at('mep/equipment.js'), at('res-elec.js'), at('mep-model.js')]);
  const ed = window.bimcraftRes.api.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), out = {};
  for (const x of MM.placedItems(w)) out[x.guid] = { x: x.x, y: x.y, z: x.z, rot: x.rot };
  for (const e of EQ.readEquipment(w)) out[e.guid] = { x: e.x, y: e.y, z: e.z, rot: e.rot };
  for (const d of EL.readDevices(w)) out[d.guid] = { x: d.at[0], y: d.at[1], z: d.height };
  for (const r of M.readRuns(w)) out[r.guid] = { pts: r.points };
  const joins = w.api.GetLineIDsWithType(w.mid, w.api.GetTypeCodeFromName('IFCRELCONNECTSPORTS')).size();
  return { out, joins, parts: RS.seatables(w).map((s) => ({ guid: s.guid, kind: s.kind, ids: s.ids, run: s.type === 'run' })) };
});
const byName = (s) => Object.fromEntries(Object.entries(guids).map(([k, g]) => [k, s.out[g]]));
const select = async (keys) => { const s = await state(); await page.evaluate((ids) => { const A = window.bimcraftRes.api; A.host.select(ids.map((i) => A.kb() + i)); }, s.parts.filter((p) => keys.includes(name[p.guid])).flatMap((p) => (p.run ? p.ids.slice(1) : p.ids))); };
const selectedNames = async () => { const s = await state(); const sel = await page.evaluate(() => { const A = window.bimcraftRes.api; return [...(A.host.viewer()?.selection || [])].map((k) => k - A.kb()); }); return s.parts.filter((p) => p.ids.some((i) => sel.includes(i))).map((p) => name[p.guid]).sort(); };
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const btn = () => page.evaluate(() => { const b = document.querySelector('[data-res-elseat]'); return b ? { disabled: b.disabled, title: b.title, visible: !!b.getClientRects().length } : null; });
const WANT = ['basin', 'radiator', 'terminal', 'light', 'cupboard', 'pipe', 'duct', 'cross', 'chair'];
const F = 57.15;
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  console.log('  machine: ' + await machine(page));
  await page.evaluate(() => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', { name: 'own.ifc', mimeType: 'application/x-step', buffer: Buffer.from(file('own.ifc')) });
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  if (await page.$('[data-model-layout="plan"]')) { await page.click('[data-model-layout="plan"]').catch(() => {}); }
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  const d0 = await state();
  ok(WANT.every((k) => byName(d0)[k]), 'the model holds every part', Object.keys(byName(d0)).filter((k) => !byName(d0)[k]));
  await select(WANT); await page.waitForTimeout(400);
  let b = await btn();
  ok(b && b.disabled && /Load a linked model/.test(b.title), 'parts picked, no link: the button is off and says why', b);
  await page.evaluate((files) => {
    window.__files = Object.fromEntries(Object.entries(files).map(([n, text]) => [n, new File([text], n, { lastModified: 1000 })]));
    window.__pick = 'walls.ifc';
    window.showOpenFilePicker = async () => { const n = window.__pick; return [{ kind: 'file', name: n, getFile: async () => window.__files[n], queryPermission: async () => 'granted', requestPermission: async () => 'granted' }]; };
  }, { 'walls.ifc': file('walls.ifc') });
  await page.click('[data-link-add]'); await page.waitForFunction(() => window.bimcraftLinks?.state.loaded.size === 1, null, { timeout: 90000 }); await settled();
  await select([]); await page.waitForTimeout(300);
  b = await btn();
  ok(b && b.disabled && /Pick one or more parts/.test(b.title), 'nothing picked: the button is off and says why', b);
  await select(WANT); await page.waitForTimeout(400);
  b = await btn();
  ok(b && !b.disabled && b.visible, 'parts picked with the link loaded: the button is on', b);
  await page.screenshot({ path: path.join(SHOTS, '1-before.png') });
  await page.click('[data-res-elseat]');
  await page.waitForSelector('[data-res-elseat-dialog][open]');
  const counts = await page.$$eval('[data-elseat-kinds] li', (l) => l.map((x) => x.textContent));
  ok(counts.join(' | ') === 'Fixtures: 1 | Radiators: 1 | Air terminals: 1 | Ceiling devices: 1 | Furniture: 2 | Pipes: 2 | Ducts, trays and conduits: 1', 'the dialog counts the kinds: ' + counts.join(', '), counts);
  const vals = [await page.inputValue('[data-elseat-reach]'), await page.inputValue('[data-elseat-gap]'), await page.inputValue('[data-elseat-pipe]'), await page.inputValue('[data-elseat-duct]')];
  ok(/^600/.test(vals[0]) && /^0/.test(vals[1]) && /^25/.test(vals[2]) && /^50/.test(vals[3]), 'reach 600, gap 0, pipe 25, duct 50 to start with', vals);
  await page.fill('[data-elseat-gap]', '5000 mm'); await page.click('[data-elseat-go]');
  ok(!!(await page.$('[data-res-elseat-dialog][open]')) && /Gap to the wall must be from/.test(await page.textContent('[data-res-elseat-dialog]')), 'a gap of 5000 mm is refused in the dialog');
  await page.fill('[data-elseat-gap]', '0 mm');
  await page.screenshot({ path: path.join(SHOTS, '2-dialog.png') });
  await page.click('[data-elseat-go]'); await page.waitForTimeout(800); await settled(); await page.waitForTimeout(1000);
  const msg = await status();
  ok(/Seated: 7 /.test(msg) && /No wall within reach: 1\./.test(msg) && /Not along a wall: 1\./.test(msg), 'the status reads: ' + msg);
  const s1 = await state(), n = byName(s1), o = byName(d0);
  ok(near(n.basin.y, F) && near(Math.abs(n.basin.rot), 180, 0.1) && near(n.basin.z, o.basin.z), 'the basin: back on the south face, turned to it, same height', n.basin);
  ok(near(n.radiator.y, F) && near(n.radiator.rot, 0, 0.1) && near(n.radiator.z, o.radiator.z), 'the radiator: on the face, same height', n.radiator);
  ok(near(n.terminal.x, F + 300) && near(n.terminal.z, o.terminal.z), 'the air terminal: its edge on the west face, on its ceiling', n.terminal);
  ok(near(n.light.y, F + 150) && near(n.light.z, o.light.z), 'the ceiling light: its edge on the face, same height', n.light);
  ok(near(n.cupboard.x, F) && near(Math.abs(n.cupboard.rot), 90, 0.1), 'the cupboard: back on the west face, parallel', n.cupboard);
  const P = n.pipe.pts;
  ok(near(P[0][1], P[P.length - 1][1], 0.1) && P[0][1] > F + 25 && P[0][1] < F + 45, 'the pipe is parallel at its clearance', P);
  ok(near(n.elbow.pts[0][0], P[P.length - 1][0]) && near(n.elbow.pts[0][1], P[0][1]) && near(n.branch.pts[n.branch.pts.length - 1][1], P[0][1]) && s1.joins === d0.joins, 'the elbow and the branch are still joined (' + d0.joins + ' port joins before, ' + s1.joins + ' after)', [n.elbow.pts, n.branch.pts]);
  ok(near(n.duct.pts[0][0], n.duct.pts[1][0], 0.1) && n.duct.pts[0][0] > F + 50, 'the duct is parallel to the west wall', n.duct.pts);
  ok(near(n.chair.x, o.chair.x) && near(n.chair.y, o.chair.y) && near(n.cross.pts[1][1], o.cross.pts[1][1]), 'the far chair and the crossing pipe did not move');
  const sel = await selectedNames();
  ok(sel.join() === 'chair,cross', 'those two stay picked', sel);
  await page.screenshot({ path: path.join(SHOTS, '3-seated.png') });

  console.log('== one undo');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(800); await settled(); await page.waitForTimeout(800);
  const u = byName(await state());
  ok(WANT.concat('elbow', 'branch').every((k) => JSON.stringify(u[k]) === JSON.stringify(o[k])), 'one Ctrl+Z restores all', WANT.filter((k) => JSON.stringify(u[k]) !== JSON.stringify(o[k])));

  console.log('== the assistant tool, then the link reloaded moved 2 m');
  const r = await call('parts_seat', { parts: WANT.map((k) => guids[k]), link: 'link-1', reach: 600 }); await settled();
  const left = Object.fromEntries((r.structuredContent?.left || []).map((x) => [name[x.guid], x.why]));
  ok(!r.isError && r.structuredContent.seated.length === 7 && left.chair === 'reach' && left.cross === 'angle', 'parts_seat gives the same list', r.structuredContent || r.content);
  const before = byName(await state());
  await page.evaluate((text) => { window.__files['walls.ifc'] = new File([text], 'walls.ifc', { lastModified: 2000 }); }, file('walls-moved.ifc'));
  await page.click('[data-link-load="link-1"]'); await page.waitForTimeout(2500); await settled(); await page.waitForTimeout(1500);
  const s2 = await state(), m = byName(s2);
  ok(near(m.basin.y, F - 1400) && near(m.radiator.y, F - 1400) && near(m.light.y, F + 150 - 1400) && near(m.cupboard.x, F - 1400) && near(m.terminal.x, F + 300 - 1400), 'the seated point parts follow the link', [m.basin, m.cupboard]);
  ok(near(m.pipe.pts[0][1], before.pipe.pts[0][1] - 1400) && near(m.duct.pts[0][0], before.duct.pts[0][0] - 1400) && near(m.elbow.pts[0][1], m.pipe.pts[0][1]) && s2.joins === d0.joins, 'the pipe and the duct follow, still joined', [m.pipe.pts, m.duct.pts]);
  ok(near(m.chair.y, o.chair.y), 'the chair stays');
  await page.screenshot({ path: path.join(SHOTS, '4-moved.png') });
  const real = problems.filter((p) => !/status of 429/.test(p));
  ok(!real.length, 'no console or page errors (rate-limit answers aside)', real.slice(0, 5));
} catch (e) { fail++; console.log('  FAIL threw: ' + (e.stack || e.message)); await page.screenshot({ path: path.join(SHOTS, 'error.png') }).catch(() => {}); console.log(problems.slice(0, 5)); }
finally { await browser.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
