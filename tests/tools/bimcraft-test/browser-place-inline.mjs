#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// lane: browser
// time-limit: 280
/**
 * browser-place-inline.mjs — MW.1701 in the real /lab/bimcraft page: a unit with two connections in line, held over a pipe or duct, cuts
 * the run and is connected on both sides: the Equipment tool, the parts catalog, Turn round, Undo, Alt, the refusals.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
const SHOTS = path.join('tmp', 'shots', 'mw1701');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra ? ' - ' + extra : '')); } };
const t0 = Date.now();
const browser = await launch({ webgl: true });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); } catch {} });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  const focusPlan = (x, y, scale, sx = 870) => page.evaluate(([x, y, scale, sx]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(); pv.fitted = true; pv.scale = scale; pv.cx = x - (sx - r.left - pv.w / 2) / scale; pv.cy = y; pv.render(); }, [x, y, scale, sx]);
  const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
  const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
  const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const hover = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 3 }); await page.waitForTimeout(200); };
  const planClick = async (x, y, alt = false) => { await hover(x, y); if (alt) await page.keyboard.down('Alt'); const [px, py] = await at(x, y); await page.mouse.click(px, py); if (alt) await page.keyboard.up('Alt'); await page.waitForTimeout(250); await settled(); };
  const tool = async (name) => { const d = page.locator('[data-res-tools]'); if (!(await d.evaluate((e) => e.open).catch(() => true))) await page.click('[data-res-tools] summary'); await page.click('[data-mtool="' + name + '"]'); };
  const st = () => page.evaluate(() => window.bimcraftMep.state.runs.map((r) => ({ guid: r.guid, kind: r.kind, pts: r.points.map((q) => q.map(Math.round)), ends: r.ends, size: r.size, system: r.system, valves: (r.valves || []).map((v) => [v.kind, Math.round(v.s)]) })));
  const eqs = () => page.evaluate(() => window.bimcraftMepEq.state.eqs.map((e) => ({ guid: e.guid, kind: e.kind, x: Math.round(e.x), y: Math.round(e.y), z: Math.round(e.z), rot: Math.round(e.rot), values: e.values, ports: e.ports.map((p) => ({ name: p.name, at: p.at.map(Math.round) })) })));
  const joined = async (guid) => { const R = await st(), e = (await eqs()).find((q) => q.guid === guid); const P = Object.fromEntries((e?.ports || []).map((p) => [p.name, p.at])); const a = R.find((r) => r.ends?.[1]?.eq === guid), b = R.find((r) => r.ends?.[0]?.eq === guid); const near = (p, q) => q && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= 1; return { ok: !!a && !!b && near(a.pts.at(-1), P[a.ends[1].port]) && near(b.pts[0], P[b.ends[0].port]), a, b, e }; };
  const overlayShot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const undo = async () => { await page.keyboard.press('Control+z'); await page.waitForTimeout(400); await settled(); };
  const redo = async () => { await page.keyboard.press('Control+y'); await page.waitForTimeout(400); await settled(); };
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch {} });
  await page.reload({ waitUntil: 'load' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'In line');
  await page.fill('[data-new-levels]', '2');
  await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForFunction(() => /^New building In line/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await settled();
  await focusPlan(3000, 1500, 0.055);

  console.log('== the Equipment tool over a pipe');
  await tool('pipe');
  await planClick(0, 0); await planClick(6000, 0); await page.keyboard.press('Enter'); await settled();
  await overlayShot('00-pipe'); console.log('       status: ' + await status());
  let R = await st();
  ok(R.length === 1 && R[0].pts.length === 2, 'a 6 m pipe drawn', JSON.stringify(R));
  const g0 = R[0].guid, z = R[0].pts[0][2];
  await tool('equip');
  await page.selectOption('[data-eq-kind]', 'pump');
  await hover(3000, 40);
  await overlayShot('01-ghost');
  await planClick(3000, 40);
  R = await st(); let Q = await eqs();
  const pump = Q.find((e) => e.kind === 'pump');
  let j = await joined(pump?.guid);
  ok(R.length === 2 && R[0].guid === g0 && !!pump && j.ok, 'a click over the pipe cuts it and connects the pump on both sides', JSON.stringify({ R, Q }));
  ok(pump && pump.ports.every((p) => p.at[2] === z && p.at[1] === 0) && pump.values.size === R[0].size && pump.values.system === R[0].system, 'at the pipe\'s height, along it, with its size and service', JSON.stringify([pump, z]));
  ok(pump && pump.ports.find((p) => p.name === 'in').at[0] < pump.ports.find((p) => p.name === 'out').at[0], 'inlet upstream');
  ok(/connected on both sides/.test(await status()), 'the status says so', await status());
  await overlayShot('02-cut');
  await undo(); R = await st(); Q = await eqs();
  ok(R.length === 1 && R[0].guid === g0 && R[0].pts.at(-1)[0] === 6000 && !Q.length, 'one Undo: one run again', JSON.stringify(R));
  await redo(); R = await st();
  ok(R.length === 2 && (await eqs()).length === 1, 'Redo');
  await page.locator('[data-mep-check]').evaluate((b) => b.click());
  await page.waitForSelector('[data-mep-issues]:not([hidden])');
  const sum = await page.textContent('[data-mep-issues-sum]');
  const codes = await page.locator('[data-mep-issue]').evaluateAll((l) => l.map((b) => b.dataset.mepIssue));
  ok(codes.every((c) => c === 'open-end' || c === 'no-source') && codes.length >= 1, 'Check connections: only the two open pipe ends', sum + ' ' + codes.join());
  await page.click('[data-mep-issues-close]');

  console.log('== Turn round');
  await tool('select'); await settled();
  await planClick(pump.x, pump.y + 40);
  await page.waitForSelector('[data-mp-eqswap]', { timeout: 20000 }).catch(() => {});
  await overlayShot('03-props');
  const has = await page.locator('[data-mp-eqswap]').count();
  ok(has === 1, 'the unit\'s Properties has Turn round', await status());
  if (has) {
    await page.click('[data-mp-eqswap]'); await page.waitForTimeout(400); await settled();
    Q = await eqs(); j = await joined(pump.guid);
    ok(j.ok && Q[0].ports.find((p) => p.name === 'in').at[0] > Q[0].ports.find((p) => p.name === 'out').at[0] && (await st()).length === 2, 'Turn round swaps the ends; both runs stay joined', JSON.stringify([Q, await st()]));
    await undo(); Q = await eqs();
    ok(Q[0].ports.find((p) => p.name === 'in').at[0] < Q[0].ports.find((p) => p.name === 'out').at[0], 'Turn round is one Undo');
  }

  console.log('== refusals and Alt');
  await tool('equip'); await page.selectOption('[data-eq-kind]', 'pump');
  const n0 = (await st()).length;
  await planClick(5950, 0);
  ok((await st()).length === n0 && (await eqs()).length === 1 && /Too near a corner or an end/.test(await status()), 'near the end of the run: refused in words', await status());
  await page.selectOption('[data-eq-kind]', 'fan');
  await planClick(1500, 0);
  ok((await eqs()).length === 1 && /duct connections/.test(await status()), 'a fan on a pipe: refused in words', await status());
  await page.selectOption('[data-eq-kind]', 'pump');
  await planClick(1200, 0, true);
  Q = await eqs();
  ok(Q.length === 2 && (await st()).length === n0 && Q[1].z === 0, 'Alt places it freely, the pipe untouched', JSON.stringify(Q[1]));
  await undo();
  await page.selectOption('[data-eq-kind]', 'radiator');
  await planClick(1500, 0);
  ok((await eqs()).some((e) => e.kind === 'radiator') && (await st()).length === n0, 'a radiator over a pipe is placed as before', await status());
  await undo();

  console.log('== the parts catalog, a duct');
  await tool('duct');
  await page.selectOption('[data-mep-shape]', 'round').catch(() => {});
  await planClick(0, 3000); await planClick(6000, 3000); await page.keyboard.press('Enter'); await settled();
  R = await st();
  const duct = R.find((r) => r.kind === 'duct');
  ok(!!duct, 'a duct drawn', JSON.stringify(R));
  { const d = page.locator('[data-res-tools]'); if (!(await d.evaluate((e) => e.open))) await page.click('[data-res-tools] summary'); await page.click('[data-mcat-open=""]'); }
  await page.waitForSelector('[data-mcat]');
  await page.click('[data-mcat-group="all"]');
  await page.fill('[data-mcat-search]', 'fan'); await page.waitForTimeout(200);
  await focusPlan(3000, 1500, 0.055);
  const card = page.locator('[data-mcat-item="eq:fan"] .bc-mcat-name');
  await card.scrollIntoViewIfNeeded();
  const b = await card.boundingBox();
  const to = await at(3000, 3000);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(to[0], to[1], { steps: 8 }); await page.waitForTimeout(250);
  await overlayShot('04-catalog-ghost');
  await page.mouse.up(); await page.waitForTimeout(400); await settled();
  Q = await eqs(); R = await st();
  const fan = Q.find((e) => e.kind === 'fan');
  const ducts = R.filter((r) => r.kind === 'duct');
  const shapeRound = await page.evaluate(() => window.bimcraftMep.state.runs.find((r) => r.kind === 'duct')?.shape);
  if (shapeRound === 'round') ok(!!fan && ducts.length === 2 && (await joined(fan.guid)).ok, 'a fan dragged onto the middle of a round duct cuts it', JSON.stringify({ R, fan, s: await status() }));
  else ok(!fan && ducts.length === 1 && /another shape/.test(await status()), 'a round fan on a rectangular duct is refused in words', await status());
  await overlayShot('05-end');
  await page.click('[data-model-layout="split"]'); await page.waitForTimeout(1200);
  await page.evaluate(() => window.bimcraftMep.api.host.viewer().view('iso')); await page.waitForTimeout(1500);
  await overlayShot('06-3d');
  problems.splice(0, problems.length, ...problems.filter((p) => !/status of 429/.test(p)));
  ok(problems.length === 0, 'no page errors', problems.slice(0, 5).join(' | '));
} catch (e) { fail++; console.log('  FAIL threw: ' + (e.stack || e.message).slice(0, 900)); }
finally { await browser.close(); console.log(`\n${pass} passed, ${fail} failed (${Math.round((Date.now() - t0) / 1000)} s)`); process.exit(fail ? 1 : 0); }
