#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-places.mjs — MW.1527 in the real /lab page: three models in one tree with their levels, a level hidden in all of them, typed places
 * with Undo, places kept through save and reopen, a point cloud moved and kept, and the merge with those places (command line and app).
 *   nice timeout 280 node tools/bimcraft-test/browser-places.mjs        (on the lab server; as root)
 * Needs ../testfiles/samples. Output in tmp/mw1527/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launch, counter, BASE, REPO } from '../pointcloud-engine/browser-common.mjs';
import { makeRoom } from '../../lib/scanbim/test/test.mjs';

const OUT = path.join(REPO, 'tmp/mw1527');
fs.mkdirSync(OUT, { recursive: true });
const S = path.join(REPO, '../testfiles/samples');
const HOST = path.join(S, 'Ifc4_SampleHouse.ifc'), B = path.join(S, 'AC20-FZK-Haus.ifc'), C = path.join(S, 'Ifc2x3_Duplex_Architecture.ifc');
const XYZ = path.join(OUT, 'rooms.xyz');
{ const R = makeRoom({ z0: 0, step: 80, sigma: 4, seed: 11 }); const L = []; for (let i = 0; i < R.n; i++) L.push((R.x[i] / 1000).toFixed(4) + ' ' + (R.y[i] / 1000).toFixed(4) + ' ' + (R.z[i] / 1000).toFixed(4)); fs.writeFileSync(XYZ, L.join('\n') + '\n'); }

const t = counter(), ok = t.ok, problems = [];
const L = await launch('mw1527');
const ctx = await L.browser.newContext({ viewport: { width: 1600, height: 950 }, acceptDownloads: true });
await ctx.addCookies([{ name: L.sess.name, value: L.sess.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true }]);
const page = await ctx.newPage();
page.setDefaultTimeout(40000);
page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const said = () => page.textContent('[data-status]');
const waitStatus = (s) => page.waitForFunction((s) => new RegExp(s).test(document.querySelector('[data-status]')?.textContent || ''), s, { timeout: 90000 });
const click = async (sel) => { await page.evaluate((q) => document.querySelector(q)?.scrollIntoView({ block: 'center' }), sel); await page.click(sel); };
/** Sections and Move forms opened as a person would, but without depending on where the panel is folded. */
const unfold = () => page.evaluate(() => { for (const q of ['[data-models-sec] > h2', '[data-tree-sec] > h2']) { const h = document.querySelector(q); if (h?.getAttribute('data-af') === 'closed') h.click(); } });

async function start(file) {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  while (await page.$('[data-autosave-dialog][open] [data-autosave-discard-all]')) { await page.click('[data-autosave-dialog][open] [data-autosave-discard-all]').catch(() => {}); await page.waitForTimeout(200); }
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'm'); Object.keys(localStorage).filter((k) => /cloudturn/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch { /* */ } if (window.ccImportUnits) window.ccImportUnits.resolve = async () => ({ unit: 'm', text: '' }); });
  await page.setInputFiles('[data-file]', file);
  await waitStatus('^Opened ');
  await page.click('[data-view="iso"]').catch(() => {});
}
const add = async (file) => { await page.setInputFiles('[data-model-input]', file); await waitStatus('^Added ' + path.basename(file).replace(/[.()]/g, '\\$&')); return said(); };
/** A far corner of model mi in the first model's coordinates (Z up, m): through the scene matrix it is drawn with. */
const corner = (mi) => page.evaluate((mi) => {
  const v = document.querySelector('[data-canvas]').viewer;
  const YUP = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1];
  const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  const ap = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
  const Bm = mul(v.refC, YUP);   // rigid: inverted by its transpose
  const inv = (p) => { const d = [p[0] - Bm[12], p[1] - Bm[13], p[2] - Bm[14]]; return [0, 1, 2].map((c) => Bm[c * 4] * d[0] + Bm[c * 4 + 1] * d[1] + Bm[c * 4 + 2] * d[2]); };
  const L = v.layers.get(mi), M = window.bimcraftModels.matrix(mi);
  return inv(ap(M, L.box.max.toArray()));
}, mi);
const turned = (p, x, y, z, a) => { const r = a * Math.PI / 180; return [x + Math.cos(r) * p[0] - Math.sin(r) * p[1], y + Math.sin(r) * p[0] + Math.cos(r) * p[1], z + p[2]]; };
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000;
const vis = (keysOf) => page.evaluate((sel) => { const v = document.querySelector('[data-canvas]').viewer; return v.vis.hidden.size; }, keysOf);
const moveForm = async (mi) => { await unfold(); await page.evaluate((mi) => { document.querySelector(`[data-model-offset="${mi}"]`).open = true; }, mi); };
const typeMove = async (mi, x, turn) => {
  await moveForm(mi);
  await page.fill(`[data-model-offset="${mi}"] [data-axis="X"]`, String(x));
  await page.fill(`[data-model-offset="${mi}"] [data-axis="turn"]`, String(turn));
  await click(`[data-model-offset="${mi}"] button[type="submit"]`);
};
const save = async (name) => {
  const wait = page.waitForEvent('download', { timeout: 60000 });
  await page.evaluate(() => document.querySelector('[data-save]').click());
  const anyway = page.getByRole('button', { name: 'Save anyway' });
  await anyway.click({ timeout: 8000 }).catch(() => {});   // the save checks of the sample house (a roof room with no walls)
  const d = await wait;
  const to = path.join(OUT, name);
  await d.saveAs(to);
  return to;
};

let saved = null, kept1 = null, keptCloud = null;
try {
  console.log('== a. three models, one tree');
  await start(HOST);
  await add(B); await add(C);
  await unfold();
  await page.waitForSelector('[data-node="m:2"]');
  const tops = await page.$$eval('[data-tree-sec] [role="tree"] > li', (ls) => ls.map((li) => li.querySelector('.bc-tree-name').textContent));
  ok(tops.length === 3 && /SampleHouse/.test(tops[0]) && /you edit/.test(tops[0]) && /FZK/.test(tops[1]), 'three branches, the active one first and marked', tops);
  ok(await page.$$eval('[data-node="m:1"] ul', (u) => u.length) === 0, 'a model that was not opened has no branch built yet');
  await click('[data-node="m:1"] > .bc-tree-row .bc-tree-twisty');
  await page.evaluate(() => { for (let i = 0; i < 3; i++) for (const li of document.querySelectorAll('[data-node="m:1"] li[aria-expanded="false"]')) if (/Project|Site|Building$/.test(li.querySelector('.bc-tree-sub')?.textContent || '')) li.querySelector('.bc-tree-twisty').click(); });
  const subs = await page.$$eval('[data-node="m:1"] .bc-tree-sub', (s) => s.map((x) => x.textContent));
  ok(subs.includes('Building') && subs.includes('Storey'), 'the second branch shows site, building and levels', subs.slice(0, 12));
  await shot('01-three-branches');

  // a click in the view on a wall of the second model
  await click('[data-node="m:0"] > .bc-tree-row input'); await click('[data-node="m:2"] > .bc-tree-row input');
  await page.click('[data-view="iso"]').catch(() => {});
  await page.waitForTimeout(600);
  const at = await page.evaluate(() => {
    const v = document.querySelector('[data-canvas]').viewer, r = v.canvas.getBoundingClientRect();
    for (let y = 0.3; y < 0.8; y += 0.02) for (let x = 0.3; x < 0.8; x += 0.02) {
      const px = r.left + r.width * x, py = r.top + r.height * y, h = v.hitAt(px, py), k = h?.key ?? h?.id;
      if (k >= 2 ** 26 && /Wall/.test(window.bimcraftKeyInfo(k)?.type?.toString() || '') && document.elementFromPoint(px, py) === v.canvas) return [px, py, k];
      if (k >= 2 ** 26 && /WALL/i.test(window.bimcraftKeyInfo(k)?.type || '') && document.elementFromPoint(px, py) === v.canvas) return [px, py, k];
    }
    return null;
  });
  ok(!!at, 'a wall of the second model is in view', at);
  if (at) {
    await page.mouse.click(at[0], at[1]);
    await page.waitForSelector('[data-foreign]');
    ok(/AC20-FZK-Haus\.ifc/.test(await page.textContent('[data-foreign]')), 'Properties says which model the wall belongs to', await page.textContent('[data-foreign]'));
    const marked = await page.$$eval('[data-node="m:1"] [aria-selected="true"]', (x) => x.map((li) => li.getAttribute('data-node')));
    ok(marked.includes(String(at[2])), 'the tree marks it in its branch', [at[2], marked, await page.evaluate(() => [...document.querySelector('[data-canvas]').viewer.selection])]);
  }
  await click('[data-node="m:0"] > .bc-tree-row input'); await click('[data-node="m:2"] > .bc-tree-row input');

  console.log('== b. a level hidden in all models');
  const lines = await page.evaluate(() => [...document.querySelectorAll('input[data-level-all]')].map((b) => [b.getAttribute('data-level-all'), b.closest('li').textContent]));
  ok(lines.length >= 1, 'levels at one height are offered as one line for all models', lines);
  const groups = await page.$$eval('[data-level-model]', (x) => x.map((e) => e.textContent));
  ok(groups.length === 3, 'the level list is grouped by model', groups);
  await shot('02-levels');
  if (lines.length) {
    const z = lines[lines.length > 1 ? 0 : 0][0];
    await page.evaluate((z) => document.querySelector(`input[data-level-all="${z}"]`).click(), z);
    const n = await page.evaluate(() => { const h = document.querySelector('[data-canvas]').viewer.vis.hidden; const by = {}; for (const k of h) { const m = Math.floor(k / 2 ** 26); by[m] = (by[m] || 0) + 1; } return by; });
    ok(Object.keys(n).length >= 2, 'one click hides that level in every model that has it', n);
    await page.click('[data-view="top"]').catch(() => {});
    await page.waitForTimeout(500);
    await shot('03-level-hidden-plan');
    await page.evaluate((z) => document.querySelector(`input[data-level-all="${z}"]`).click(), z);
    ok(await vis() === 0, 'and shows it again');
  }

  console.log('== switching the model you edit');
  const tops3 = () => page.$$eval('[data-tree-sec] [role="tree"] > li > .bc-tree-row .bc-tree-name', (x) => x.map((e) => e.textContent));
  const before1 = await corner(1);
  await unfold();
  await page.evaluate(() => document.querySelector('input[data-model-active="1"]').click());
  await page.waitForTimeout(1500);
  ok(/FZK/.test((await tops3())[0]) && /you edit/.test((await tops3())[0]) && (await tops3()).length === 3, 'its branch is now first and marked', await tops3());
  await page.evaluate(() => document.querySelector('input[data-model-active="0"]').click());
  await page.waitForTimeout(1500);
  ok(/SampleHouse/.test((await tops3())[0]) && far(await corner(1), before1) < 1, 'and back; nothing moved', await tops3());
  console.log('== c. typed X 10, Turn 30, and Undo');
  const p0 = await corner(1);
  await typeMove(1, 10, 30);
  await waitStatus('turned 30');
  const p1 = await corner(1);
  ok(far(p1, turned(p0, 10, 0, 0, 30)) < 1, 'the corner is where X 10 and Turn 30 put it (' + far(p1, turned(p0, 10, 0, 0, 30)).toFixed(4) + ' mm)', [p0, p1]);
  await page.evaluate(() => document.querySelector('[data-undo]').click());
  const undoAt = Date.now();
  let p2 = await corner(1);
  while (far(p2, p0) >= 1 && Date.now() - undoAt < 30000) { await page.waitForTimeout(300); p2 = await corner(1); }
  console.log('  info Undo took ' + (Date.now() - undoAt) + ' ms');
  await page.waitForTimeout(1500);
  ok(far(p2, p0) < 1, 'Undo returns it (' + far(p2, p0).toFixed(4) + ' mm)', [p0, p2]);
  await typeMove(1, 10, 30);
  await waitStatus('turned 30');
  // by two points: the third model, 5 m east and 3 m north
  const q0 = await corner(2);
  await moveForm(2);
  await click('[data-model-offset="2"] [data-place-points]');
  for (const p of [[0, 0, 0], [5, 3, 0], [4, 0, 0], [9, 3, 0]]) await page.evaluate((p) => window.bimcraftPlaces.pick(p), p);
  await page.waitForTimeout(500);
  const q1 = await corner(2);
  ok(far(q1, turned(q0, 5, 3, 0, 0)) < 1, 'By two points moves it (' + far(q1, turned(q0, 5, 3, 0, 0)).toFixed(4) + ' mm)', [q0, q1]);
  kept1 = await corner(1);
  const kept2 = await corner(2);
  await shot('04-placed');

  console.log('== e. the point cloud: typed, by two points');
  await page.setInputFiles('[data-cloud-input]', XYZ);
  await page.waitForFunction(() => window.bimcraftCloud?.state?.()?.kept > 0, null, { timeout: 90000 });
  await page.waitForSelector('[data-cloud-move] summary');
  const mid = () => page.evaluate(() => window.bimcraftPlaces.cloudMove());
  const c0 = await mid();
  await page.evaluate(() => { document.querySelector('[data-cloud-move]').open = true; });
  await page.fill('[data-cloud-move] [data-axis="X"]', '6'); await page.fill('[data-cloud-move] [data-axis="turn"]', '30');
  await click('[data-cloud-move] button[type="submit"]');
  await page.waitForTimeout(500);
  const c1 = await mid();
  ok(Math.abs(c1.d[0] - 6) < 0.001 && Math.abs(c1.d[1]) < 0.001 && Math.abs(c1.turn - 30) < 0.001, 'the cloud\'s middle moved 6 m and it turned 30°', [c0.d, c1.d, c1.turn]);
  await click('[data-cloud-move] [data-place-points]');
  for (const p of [[0, 0, 0], [0, 2, 0], [1, 0, 0], [1, 2, 0]]) await page.evaluate((p) => window.bimcraftPlaces.pick(p), p);
  await page.waitForTimeout(500);
  const c2 = await mid();
  ok(Math.abs(c2.d[1] - c1.d[1] - 2) < 0.001 && Math.abs(c2.d[0] - c1.d[0]) < 0.001, 'By two points moves the cloud 2 m north', [c1.d, c2.d]);
  keptCloud = await page.evaluate(() => window.bimcraftPlaces.cloudPlace());
  await shot('05-cloud');

  console.log('== d. save, open, add again: places applied');
  saved = await save('Ifc4_SampleHouse (edited).ifc');
  const text = fs.readFileSync(saved, 'latin1');
  ok(/CadCraft_Places/.test(text) && /model:AC20-FZK-Haus\.ifc/.test(text) && /cloud:rooms\.xyz/.test(text), 'the saved file holds the places');
  await start(saved);
  const s1 = await add(B);
  ok(/Place kept in .*applied to AC20-FZK-Haus\.ifc.*turn 30°/.test(s1), 'said in words', s1);
  const s2 = await add(C);
  ok(/applied to Ifc2x3_Duplex/.test(s2), 'and for the third', s2);
  ok(far(await corner(1), kept1) < 1 && far(await corner(2), kept2) < 1, 'both stand where they stood (' + far(await corner(1), kept1).toFixed(4) + ', ' + far(await corner(2), kept2).toFixed(4) + ' mm)');
  await page.setInputFiles('[data-cloud-input]', XYZ);
  await page.waitForFunction(() => window.bimcraftCloud?.state?.()?.kept > 0, null, { timeout: 90000 });
  await waitStatus('applied to rooms\\.xyz');
  const again = await page.evaluate(() => window.bimcraftPlaces.cloudPlace());
  ok(['x', 'y', 'z', 'turn'].every((k) => Math.abs(again[k] - keptCloud[k]) < 0.001), 'the cloud is back at its place', [keptCloud, again]);
  await shot('06-reopened');

  console.log('== f. merge with the places: the app');
  await page.evaluate(() => window.bimcraftFixups.open());
  await page.setInputFiles('[data-fx-files]', [saved, B]);
  await page.selectOption('[data-fx-id]', 'merge');
  ok(await page.isChecked('[data-fx-places]'), '"With their places" is there and ticked');
  await click('[data-fx-run]');
  await page.waitForSelector('[data-fx-refused]');
  ok(/unit/i.test(await page.textContent('[data-fx-refused]')), 'millimeter and meter files are refused until Convert, as before', await page.textContent('[data-fx-out]'));
  await page.selectOption('[data-fx-in="convert"]', 'yes');
  await click('[data-fx-run]');
  await page.waitForSelector('[data-fx-out] li'); await page.waitForTimeout(3000);
  await page.waitForSelector('[data-fx-save]');
  const out = await page.textContent('[data-fx-out]');
  ok(/AC20-FZK-Haus\.ifc placed at X 10, Y 0, Z 0 m, turned 30°/.test(out), 'the report says where it was placed', out);
  await shot('07-merge');
  await page.evaluate(() => window.bimcraftFixups.close());

  console.log('== f. merge with the places: the command line');
  const cli = (args) => { try { return { code: 0, out: execFileSync('node', [path.join(REPO, 'tools/cli/cadcraft.mjs'), 'fixup', 'merge', ...args, '--inputs', '{"convert":"yes"}', '--overwrite'], { encoding: 'utf8', timeout: 90000 }) }; } catch (e) { return { code: e.status, out: String(e.stdout) + String(e.stderr) }; } };
  const m1 = path.join(OUT, 'merged-kept.ifc'), m2 = path.join(OUT, 'merged-typed.ifc');
  const r1 = cli([saved, B, m1, '--places-from', saved]);
  ok(r1.code === 0 && /merge\.placed /.test(r1.out), '--places-from', r1.out);
  const r2 = cli([saved, B, m2, '--place', 'AC20-FZK-Haus.ifc=10,0,0,30']);
  ok(r2.code === 0 && fs.readFileSync(m2).equals(fs.readFileSync(m1)), '--place typed gives the same file', r2.out);
  const r3 = cli([saved, C, path.join(OUT, 'no.ifc'), '--places-from', saved]);
  ok(r3.code !== 0 && /merge\.schema/.test(r3.out), 'another version is refused', r3.out);
  // the merged file in the page: its far corner is the far corner of the second model where it was placed (or the first's, whichever is further)
  const bbox = () => page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer; const L = v.layers.get(0); const C = v.refC; const a = L.box.min.toArray(), b = L.box.max.toArray(); return [[a[0] - C[12], -(b[2] - C[14]), a[1] - C[13]], [b[0] - C[12], -(a[2] - C[14]), b[1] - C[13]]]; });
  const union = async () => {
    const all = await page.evaluate(() => {
      const v = document.querySelector('[data-canvas]').viewer, C = v.refC, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const mi of [0, 1]) {
        const L = v.layers.get(mi), M = window.bimcraftModels.matrix(mi);
        const P = [];
        L.group.traverse((o) => { const a = o.geometry?.attributes?.position; if (a && o.isMesh) for (let i = 0; i < a.count; i++) P.push([a.getX(i), a.getY(i), a.getZ(i)]); });
        for (const p of P) { const w = [0, 1, 2].map((r) => M[r] * p[0] + M[4 + r] * p[1] + M[8 + r] * p[2] + M[12 + r]); const f = [w[0] - C[12], -(w[2] - C[14]), w[1] - C[13]]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], f[k]); hi[k] = Math.max(hi[k], f[k]); } }
      }
      return [lo, hi];
    });
    return all;
  };
  await start(saved);
  await add(B);
  const want = await union();
  await start(m1);
  const got = await bbox();
  const worst = Math.max(far(want[0], got[0]), far(want[1], got[1]));
  ok(worst < 5, 'the merged file opens with both at their places (box ' + worst.toFixed(3) + ' mm)', [want, got]);
  await shot('08-merged-open');
  console.log('== taking a model out, and opening another file over several');
  await add(B); await add(C);
  await unfold();
  const count = () => page.$$eval('[data-tree-sec] [role="tree"] > li', (x) => x.length);
  await page.evaluate(() => document.querySelector('[data-model-remove="2"]').click());
  await page.waitForTimeout(1500);
  ok(await count() === 2, 'two branches after one is taken out', await count());
  await page.setInputFiles('[data-file]', HOST);
  await waitStatus('^Opened Ifc4_SampleHouse');
  await page.waitForTimeout(1500);
  ok(await count() === 1 && await page.$$eval('[data-level-model]', (x) => x.length) === 0 && await page.$$eval('[data-storey-list] input', (x) => x.length) > 0, 'a new file: one tree and the plain level list again', await count());
} catch (e) {
  t.fail++;
  console.log('  FAIL ' + (e.stack || e));
  await shot('error').catch(() => {});
  console.log('  status: ' + await said().catch(() => ''));
}
ok(problems.length === 0, 'no console errors', problems.slice(0, 6));
await L.browser.close();
L.down();
console.log(`\n${t.pass} passed, ${t.fail} failed`);
process.exit(t.fail ? 1 : 0);
