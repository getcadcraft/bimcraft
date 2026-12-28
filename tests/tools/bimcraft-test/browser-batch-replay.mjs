#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: tools/bimcraft-test/mw681-empty.ifc
/**
 * browser-batch-replay.mjs — MW.1793: after Apply the made and changed elements are lit and carry their steps; "Replay the build" hides the made
 * ones and shows them step by step with the view moving; Pause, Step, Stop; a drag stops it; with reduced motion the view jumps.
 *   tools/gpu-remote/run.sh --session mw1793 --lab -- tools/bimcraft-test/browser-batch-replay.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };

// ip=<the server holding this lab> spki=<its certificate's key hash>: for when the public name points elsewhere and the lab has a test certificate
const arg = (n) => process.argv.find((x) => x.startsWith(n + '='))?.slice(n.length + 1), ip = arg('ip'), spki = arg('spki');
const browser = await launch({ webgl: true, ...(ip && process.env.CC_GPU_REMOTE === '1' ? { args: ['--host-resolver-rules=MAP getcadcraft.com ' + ip, ...(spki ? ['--ignore-certificate-errors-spki-list=' + spki] : [])] } : {}) });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text() + ' ' + (m.location()?.url || '')); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 120000 });
  console.log(await machine(page));
  await page.setInputFiles('[data-file]', path.join(REPO, 'tools/bimcraft-test/mw681-empty.ifc'));
  await page.waitForFunction(() => /^Opened .*mw681-empty/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.evaluate(() => window.bimcraftControl.configure({ enabled: true, groups: ['read', 'edit'] }));
  const once = (method, params) => page.evaluate(([m, p]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method: m, params: p }, 'mw1793', { name: 'Test script', version: '1' }), [method, params]);
  const rpc = async (method, params) => {
    let r = await once(method, params);
    for (let i = 0; i < 60 && /opening or saving a file/.test(r?.result?.content?.[0]?.text || ''); i++) { await page.waitForTimeout(1000); r = await once(method, params); }
    return r;
  };
  const val = async (name, args) => (await rpc('tools.call', { name, arguments: args })).result?.structuredContent;
  const level = (await val('model_describe', {})).levels[0].name;
  const setup = await val('ifc_batch', { steps: [{ tool: 'walls_add', args: { level, points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000], [0, 0]] } }] });
  const walls = setup.steps[0].result.walls;
  await val('floor_add', { level, points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]] });
  const d0 = await val('opening_add', { wall: walls[0], kind: 'door', offset: 1000 });
  const door = d0?.door || d0?.guid || d0?.guids?.[0] || d0?.openings?.[0];
  ok(!!door, 'a room with a door');
  const steps = [
    { tool: 'walls_add', args: { level, points: [[3000, 0], [3000, 4000]] } },
    { tool: 'walls_add', args: { level, points: [[0, 9000], [5000, 9000]] } },
    { tool: 'opening_change', args: { guid: door, offset: 4000 } },
    { tool: 'walls_add', args: { level, points: [[12000, 0], [12000, 5000]] } }];

  await val('ifc_batch', { steps, preview: true, label: 'four steps' });
  await page.locator('[data-batch-plan]').waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  await page.click('[data-batch-apply]');
  const rec = page.locator('[data-batch-receipt]');
  await rec.waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);

  // the camera goes back to within rounding (the orbit control works the position out again from angles)
  const near = (p, q) => { const n = (s) => Object.values(JSON.parse(s)).flat(); return n(p).every((v, i) => Math.abs(v - n(q)[i]) < 1e-9); };
  const look = () => page.evaluate(() => {
    const c = document.querySelector('[data-batch-receipt]'), S = c.receiptShow, V = S.viewer();
    const n = (name) => V.overlays?.get(name)?.userData.counts.faces || 0;
    const pts = (name) => { let k = 0; V.overlays?.get(name)?.traverse((o) => { k += o.geometry?.attributes.position.count || 0; }); return k; };
    return { vis: JSON.stringify(V.vis.toJSON()), hidden: V.vis.hidden.size, pose: JSON.stringify(V.pose()), made: n('replay-made'), changed: n('replay-changed'), madePts: pts('replay-made'), running: S.running, caption: c.querySelector('[data-replay-caption]').textContent, sel: [...V.selection].join() };
  });
  const rowSteps = await page.evaluate(() => { const l = document.querySelector('[data-batch-receipt]').receiptShow.lists; return { made: l.made.map((x) => [x.kind, x.step, x.alsoSteps]), changed: l.changed.map((x) => [x.kind, x.step, x.alsoSteps]) }; });
  console.log('     rows', JSON.stringify(rowSteps));
  const seen = new Set([...rowSteps.made, ...rowSteps.changed].map((x) => x[1]));
  ok([1, 2, 3, 4].every((n) => seen.has(n)), 'the rows carry steps 1 to 4', [...seen].join());
  ok(rowSteps.changed.some(([k, n]) => /Door/.test(k) && n === 3), 'the door is changed at step 3');
  const a = await look();
  ok(a.made === 1 && a.changed === 1 && a.madePts > 0, 'made and changed are lit after Apply', JSON.stringify(a));
  await page.screenshot({ path: path.join(REPO, 'tmp/mw1793-lit.png') });

  console.log('== replay: pause, step, stop');
  const pick = walls[2];
  await val('selection_set', { guids: [pick] }).catch(() => {});
  await page.waitForTimeout(800);
  const s0 = await look();
  ok(s0.made === 0 && s0.changed === 0 && await page.locator('[data-replay-clear]').isHidden(), 'the next selection change clears the highlight', JSON.stringify(s0));
  await page.click('[data-replay-play]');
  await page.waitForTimeout(150);
  await page.click('[data-replay-pause]');
  await page.waitForTimeout(900);
  const p1 = await look();
  ok(p1.running && /^Step 1 of 4: Wall/.test(p1.caption) && p1.hidden > s0.hidden && p1.made === 1, 'step 1: the later elements hidden, step 1 lit', JSON.stringify(p1));
  ok(p1.pose !== s0.pose, 'the view moved');
  await page.screenshot({ path: path.join(REPO, 'tmp/mw1793-step1.png') });
  await page.waitForTimeout(2500);
  const p2 = await look();
  ok(p2.caption === p1.caption && p2.pose === p1.pose && p2.hidden === p1.hidden, 'Pause holds', p2.caption);
  await page.click('[data-replay-step]');
  await page.waitForTimeout(900);
  const p3 = await look();
  ok(/^Step 2 of 4/.test(p3.caption) && p3.hidden < p1.hidden && p3.pose !== p1.pose, 'Step advances one step', JSON.stringify([p3.caption, p3.hidden]));
  await page.click('[data-replay-step]');
  await page.waitForTimeout(900);
  const p4 = await look();
  ok(/^Step 3 of 4/.test(p4.caption) && p4.changed === 1, 'step 3 lights the change', JSON.stringify(p4));
  await page.screenshot({ path: path.join(REPO, 'tmp/mw1793-step3.png') });
  await page.click('[data-replay-stop]');
  await page.waitForTimeout(300);
  const s1 = await look();
  ok(!s1.running && s1.vis === s0.vis && near(s1.pose, s0.pose), 'Stop restores visibility and camera exactly', JSON.stringify([s0.pose, s1.pose, s0.vis, s1.vis]));
  ok(s1.sel === s0.sel && !!s1.sel, 'the selection is kept', s0.sel + ' / ' + s1.sel);

  console.log('== replay to the end');
  await page.click('[data-replay-play]');
  const caps = new Set(), poses = new Set();
  for (let i = 0; i < 100; i++) { const x = await look(); if (!x.running) break; caps.add(x.caption); poses.add(x.pose); await page.waitForTimeout(120); }
  const e1 = await look();
  ok(caps.size === 4 && [...caps].every((c, i) => c.startsWith('Step ' + (i + 1) + ' of 4')), 'all four steps one by one', [...caps].join(' | '));
  ok(poses.size > 8, 'the camera glides (many positions)', String(poses.size));
  ok(!e1.running && e1.vis === s0.vis && near(e1.pose, s0.pose) && /finished/.test(e1.caption), 'at the end everything is as before', JSON.stringify(e1));

  console.log('== a drag stops it');
  await page.click('[data-replay-play]');
  await page.waitForTimeout(900);
  const box = await page.locator('canvas').evaluateAll((cs) => { const c = cs.map((x) => x.getBoundingClientRect()).sort((p, q) => q.width * q.height - p.width * p.height)[0]; return { x: c.x, y: c.y, w: c.width, h: c.height }; });
  await page.mouse.move(box.x + box.w * 0.4, box.y + box.h * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.w * 0.55, box.y + box.h * 0.5, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const g1 = await look();
  ok(!g1.running && g1.vis === s0.vis && g1.pose !== s0.pose && /stopped/.test(g1.caption), 'a drag stops the replay, visibility restored, the dragged view stays', JSON.stringify(g1));

  console.log('== reduced motion');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.click('[data-replay-play]');
  await page.click('[data-replay-pause]');
  const j1 = await look();
  await page.waitForTimeout(800);
  const j2 = await look();
  ok(j1.pose === j2.pose, 'the view jumps (no movement after the step)', j1.pose + ' / ' + j2.pose);
  await page.click('[data-replay-stop]');

  console.log('== a model change and Close');
  await page.click('[data-replay-play]');
  await page.waitForTimeout(300);
  await val('undo', {});
  await page.waitForTimeout(1500);
  const u = await look();
  ok(!u.running && u.hidden === 0 && u.made === 0 && await page.locator('[data-replay-play]').isDisabled(), 'undo stops the replay; Replay is off', JSON.stringify(u));
  await page.click('[data-receipt-close]');
  ok(await rec.count() === 0, 'Close removes the card');
} catch (e) {
  fail++; console.log('  FAIL threw: ' + e.stack);
  await page.screenshot({ path: path.join(REPO, 'tmp/mw1793-fail.png') }).catch(() => {});
} finally {
  for (let i = problems.length - 1; i >= 0; i--) if (/status of 429 .*\/api\/(account\/library-session|library\/connect-auto|v1\/hardware)/.test(problems[i])) problems.splice(i, 1);
  ok(!problems.length, 'no console errors', problems.slice(0, 5).join(' | '));
  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}
