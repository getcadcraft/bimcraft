#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// lane: browser
// time-limit: 420
/**
 * browser-catalog.mjs — FX.1395 in the real /lab/bimcraft page: the visual parts catalog. Pictures that turn, filters, and parts
 * placed by dragging (and by Place + click): a pipe run, a valve into it, a reducer, a pump snapped to its end, an elbow, a tee
 * branch, a radiator dropped on a port in the 3D view. `--pro` runs it in the PRO-cad1 layout.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
const SHOTS = path.join('tmp', 'shots', 'fx1395-catalog');
fs.mkdirSync(SHOTS, { recursive: true });
const PRO = process.argv.includes('--pro');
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
  page.on('response', (r) => { if (r.status() >= 400) console.log('       [' + r.status() + ' ' + r.url().slice(0, 120) + ']'); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  const barH = () => page.evaluate(() => { const o = document.querySelector('.ws-tool-options'), b = o?.getBoundingClientRect(); return b ? Math.round(b.height) : -1; });
  const shot = async (n) => { if (PRO) console.log('       [tool options height at ' + n + ': ' + (await barH()) + ' px]'); return page.screenshot({ path: path.join(SHOTS, (PRO ? 'pro-' : 'classic-') + n + '.png') }); };
  /** put plan point (x, y) at screen x = sx (the middle of the part of the plan the classic tool bars leave free) at a scale of px per mm */
  const focusPlan = (x, y, scale, sx = 870) => page.evaluate(([x, y, scale, sx]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(); pv.fitted = true; pv.scale = scale; pv.cx = x - (sx - r.left - pv.w / 2) / scale; pv.cy = y; pv.render(); }, [x, y, scale, sx]);
  const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
  const waitStatus = (re) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout: 60000 });
  const at = async (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); };
  const tool = async (name) => { if (PRO) { await page.evaluate((n) => window.bimcraftMep.api.setTool(n), name); await page.waitForTimeout(250); return; } const d = page.locator('[data-res-tools]'); if (!(await d.evaluate((e) => e.open).catch(() => true))) await page.click('[data-res-tools] summary'); await page.click('[data-mtool="' + name + '"]'); };
  /** the page point of a model point (x, y, z above the level) in the 3D view */
  const px3 = (x, y, z) => page.evaluate(([x, y, z]) => { const A = window.bimcraftMep.api, V = A.host.view3d(); const e0 = A.S.data.levels.find((l) => l.id === A.S.level).elevation; return V.project([x, y, e0 + z]); }, [x, y, z]);
  const move3 = async (x, y, z, steps = 3) => { const p = await px3(x, y, z); await page.mouse.move(p.x, p.y, { steps }); return p; };
  const click3 = async (x, y, z) => { const p = await move3(x, y, z); await page.mouse.click(p.x, p.y); await page.waitForTimeout(120); return p; };
  const runs = () => page.evaluate(() => window.bimcraftMep.state.runs.map((r) => ({ guid: r.guid, points: r.points.map((q) => q.map((v) => Math.round(v * 10) / 10)), ends: r.ends, size: r.size, system: r.system, mat: r.mat, parts: r.parts.length })));
  const nchanges = () => page.evaluate(() => window.bimcraftLive.editor.changes.length);
  const url = BASE + '/lab/bimcraft?space=paper' + (PRO ? '&workspace=pro-cad1' : '');
  await page.goto(url, { waitUntil: 'load', timeout: 90000 });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch {} });
  await page.reload({ waitUntil: 'load' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Catalog');
  await page.fill('[data-new-levels]', '2');
  await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  if (!PRO) await waitStatus(/^New building Catalog/);
  else await page.waitForFunction(() => (window.bimcraftMep?.api.S.data?.levels.length || 0) === 2, null, { timeout: 90000 });   // the PRO-cad1 layout has another status line
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await settled();
  const st = () => page.evaluate(() => window.bimcraftMep.state.runs.map((r) => ({ guid: r.guid, pts: r.points.map((q) => q.map(Math.round)), ends: r.ends, size: r.size, valves: (r.valves || []).map((v) => v.kind) })));
  const eqs = () => page.evaluate(() => window.bimcraftMepEq.state.eqs.map((e) => ({ guid: e.guid, kind: e.kind, ports: e.ports.map((p) => ({ name: p.name, at: p.at.map(Math.round), axis: p.axis.map((v) => Math.round(v * 100) / 100), kind: p.kind, system: p.system, nominal: p.nominal })) })));
  const card = (id) => page.locator('[data-mcat-item="' + id + '"]');
  const group = async (g) => { await page.click('[data-mcat-group="' + g + '"]'); await page.waitForTimeout(150); };
  const inked = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n / (c.width * c.height); }), sel);
  const pixels = (sel) => page.evaluate((s) => document.querySelector(s).toDataURL(), sel);
  /** drag the card of `id` (by its name, so the picture does not turn) to the page point [x, y] */
  async function drag(id, to, snap) {
    const n = card(id).locator('.bc-mcat-name');
    await n.scrollIntoViewIfNeeded();
    const b = await n.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(to[0], to[1], { steps: 8 });
    await page.waitForTimeout(150);
    if (snap) await shot(snap);
    await page.mouse.up();
    await page.waitForTimeout(250);
    await settled();
  }
  console.log('== the panel');
  if (PRO) await page.locator('[data-mcat-open]').first().evaluate((b) => b.click());
  else { const d = page.locator('[data-res-tools]'); if (!(await d.evaluate((e) => e.open))) await page.click('[data-res-tools] summary'); await page.click('[data-mcat-open=""]'); }
  await page.waitForSelector('[data-mcat]');
  await group('all');
  const nAll = await page.locator('[data-mcat-item]').count();
  ok(nAll >= 50, 'the catalog lists the parts (' + nAll + ')');
  const ink = await inked('[data-mcat-grid] canvas');
  ok(ink.length === nAll && ink.every((f) => f > 0.005), 'every card has a drawn picture', 'blank: ' + ink.filter((f) => f <= 0.005).length);
  await shot('01-all');
  for (const g of ['equipment', 'air', 'pipes', 'ducts', 'valves', 'fittings']) { await group(g); ok((await page.locator('[data-mcat-item]').count()) > 0, 'group ' + g + ' has parts'); }
  await group('mine'); ok(await page.locator('[data-mcat-none]').count() === 1, 'My families says how to add a maker model');
  await group('all');
  await page.selectOption('[data-mcat-size]', 'p:3'); await page.waitForTimeout(150);
  const n3 = await page.locator('[data-mcat-item]').count();
  ok(n3 > 3 && n3 < nAll, 'the 3" size filter narrows the list (' + n3 + ')');
  await page.selectOption('[data-mcat-size]', '');
  const caps = await page.locator('[data-mcat-cap] option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean));
  await page.selectOption('[data-mcat-cap]', caps[0]); await page.waitForTimeout(150);
  const nc = await page.locator('[data-mcat-item]').count();
  ok(nc > 0 && nc < nAll, 'the capacity filter narrows the list (' + caps[0] + ' kW: ' + nc + ')');
  await page.selectOption('[data-mcat-cap]', '');
  await page.fill('[data-mcat-search]', 'pump'); await page.waitForTimeout(150);
  ok((await card('eq:pump').count()) === 1 && (await page.locator('[data-mcat-item]').count()) < 8, 'search finds the pump');
  const b0 = await page.locator('[data-mcat]').boundingBox();
  await page.mouse.move(b0.x + 60, b0.y + 20); await page.mouse.down(); await page.mouse.move(b0.x - 40, b0.y + 20, { steps: 4 }); await page.mouse.up();
  const b1 = await page.locator('[data-mcat]').boundingBox();
  ok(Math.abs(b1.x - (b0.x - 100)) <= 2 && Math.abs(b1.width - b0.width) <= 1, 'the panel moves by its head', JSON.stringify([b0, b1]));
  await page.mouse.move(b1.x + 60, b1.y + 20); await page.mouse.down(); await page.mouse.move(b1.x + 160, b1.y + 20, { steps: 4 }); await page.mouse.up();
  console.log('== turning, the larger view and its fields');
  await card('eq:pump').locator('.bc-mcat-name').click();
  await page.waitForSelector('[data-mcat-view]');
  const p0 = await pixels('[data-mcat-view]');
  const vb = await page.locator('[data-mcat-view]').boundingBox();
  await page.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2); await page.mouse.down(); await page.mouse.move(vb.x + vb.width / 2 + 90, vb.y + vb.height / 2 + 30, { steps: 5 }); await page.mouse.up();
  const p1 = await pixels('[data-mcat-view]');
  ok(p0 !== p1, 'dragging the large picture turns it');
  await page.mouse.wheel(0, -300); await page.waitForTimeout(150);
  ok((await pixels('[data-mcat-view]')) !== p1, 'the wheel zooms it');
  ok(!/\bnull\b|undefined|mep\./.test(await page.textContent('[data-mcat]')), 'no missing words in the panel');
  const d0 = await page.textContent('[data-mcat-dims]');
  await page.selectOption('[data-mcat-detail] [data-mcat-f="size"]', '4'); await page.waitForTimeout(200);
  const d1 = await page.textContent('[data-mcat-dims]');
  ok(d0 !== d1, 'a parameter updates the preview and its dimensions', d0 + ' / ' + d1);
  await page.selectOption('[data-mcat-detail] [data-mcat-f="size"]', '2');
  await page.click('[data-mcat-fav]');
  await shot('02-detail');
  await group('favorites'); ok((await card('eq:pump').count()) === 1, 'the favorite is listed under Favorites');
  await page.fill('[data-mcat-search]', ''); await page.click('[data-mcat-fav]'); await group('all');
  console.log('== placing by dragging');
  await focusPlan(4000, 2000, 0.05, 840);
  await group('pipes');
  await drag('run:pipe', await at(1000, 2000));
  await planClick(7000, 2000); await page.keyboard.press('Enter'); await settled();
  let R = await st();
  ok(R.length === 1 && R[0].size === '2', 'a pipe dragged in starts a run; click and Enter finish it', JSON.stringify(R));
  await group('valves');
  await drag('inline:gate', await at(2500, 2000), '03-valve-ghost');
  R = await st();
  ok(R[0].valves.join() === 'gate', 'a gate valve dropped on the run is cut into it', JSON.stringify(R));
  await group('fittings');
  const n0 = await nchanges();
  await drag('fit:reducer', await at(5000, 2000));
  R = await st();
  ok(R.length === 2 && R.some((r) => r.size !== '2') && (await nchanges()) === n0 + 1, 'a reducer splits the run and makes the far part smaller, one undo step', JSON.stringify(R));
  const small = R.find((r) => r.size !== '2');
  const end = small.pts.at(-1);
  await group('equipment');
  await drag('eq:pump', await at(end[0] + 40, end[1] + 30), '04-pump-ghost');
  R = await st();
  const E1 = await eqs();
  const pump = E1.find((e) => e.kind === 'pump');
  const joined = R.find((r) => r.guid === small.guid)?.ends?.[1];
  ok(!!pump && joined?.eq === pump.guid, 'a pump dropped near the run end snaps on and is connected', JSON.stringify({ joined, pump }));
  const port = pump?.ports.find((p) => p.name === joined?.port);
  ok(port && Math.hypot(port.at[0] - end[0], port.at[1] - end[1]) <= 1 && port.axis[0] < -0.99 && port.nominal === small.size, 'turned to face the run, at its size', JSON.stringify(port));
  await group('fittings');
  await drag('fit:elbow90', await at(1000, 2300));
  R = await st();
  ok(R.some((r) => r.pts.length === 3), 'an elbow dropped on the open end adds a leg', JSON.stringify(R.map((r) => r.pts)));
  await focusPlan(4000, 2000, 0.05, 840);
  await drag('fit:tee', await at(3600, 2000));
  await planClick(3600, 4000); await page.keyboard.press('Enter'); await settled();
  const R2 = await st();
  ok(R2.length === R.length + 1, 'a tee dropped on the run starts a branch', JSON.stringify(R2.map((r) => r.pts)));
  await shot('05-runs');
  console.log('== Place button, then a click');
  await group('equipment');
  await card('eq:boiler').locator('.bc-mcat-name').scrollIntoViewIfNeeded();
  await card('eq:boiler').locator('.bc-mcat-name').click();
  await page.click('[data-mcat-place]');
  await planClick(1500, 4500); await settled();
  ok((await eqs()).some((e) => e.kind === 'boiler'), 'Place and a click put a boiler in');
  console.log('== dropping on a port in the 3D view');
  await page.click('[data-model-layout="split"]'); await page.waitForTimeout(900);
  await page.evaluate(() => window.bimcraftMep.api.host.viewer().view('iso')); await page.waitForTimeout(1200);
  const boiler = (await eqs()).find((e) => e.kind === 'boiler');
  const bp = boiler.ports.find((p) => p.kind === 'pipe' && Math.abs(p.axis[2]) < 0.5);
  ok(!!bp, 'the boiler has a side pipe port', JSON.stringify(boiler.ports));
  if (bp) {
    const q = await px3(bp.at[0], bp.at[1], bp.at[2]);
    const before = (await eqs()).length;
    await drag('eq:pump', [q.x + 4, q.y + 3], '06-3d-ghost');
    const after = await eqs();
    const p2 = after.filter((e) => e.kind === 'pump').find((e) => e.guid !== pump.guid);
    ok(after.length === before + 1 && p2 && p2.ports.some((p) => Math.hypot(p.at[0] - bp.at[0], p.at[1] - bp.at[1], p.at[2] - bp.at[2]) <= 2), 'a pump dropped on the port in 3D meets it', JSON.stringify(p2?.ports));
  }
  await shot('07-3d');
  console.log('== Fits the selection, undo');
  await group('all');
  const nBefore = await page.locator('[data-mcat-item]').count();
  await page.evaluate(() => { const A = window.bimcraftMep.api; window.__r = window.bimcraftMep.state.runs[0].parts[0]; });
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(900);
  await tool('select'); await settled();
  const r0 = (await st())[0];
  await focusPlan(4000, 2000, 0.05, 840);
  await planClick(r0.pts.at(-2)[0] * 0.25 + r0.pts.at(-1)[0] * 0.75, r0.pts.at(-1)[1]); await page.waitForTimeout(300);
  await page.check('[data-mcat-fits]'); await page.waitForTimeout(300);
  const nFit = await page.locator('[data-mcat-item]').count();
  console.log('       picked: ' + (await page.evaluate(() => JSON.stringify(window.bimcraftMep.api.selectedKeys()))) + ', ' + nFit + ' of ' + nBefore);
  ok(nFit > 0 && nFit < nBefore, 'Fits the selection keeps only parts that connect to the picked run (' + nFit + ' of ' + nBefore + ')');
  await shot('08-fits');
  await page.uncheck('[data-mcat-fits]');
  await page.click('[data-mcat-close]');
  ok((await page.locator('[data-mcat]').count()) === 0, 'the panel closes');
  // 429: the site's own rate limit on its library calls, hit when many browser runs share one address
  problems.splice(0, problems.length, ...problems.filter((p) => !/status of 429/.test(p)));
  ok(problems.length === 0, 'no page errors', problems.slice(0, 5).join(' | '));
} catch (e) { fail++; console.log('  FAIL threw: ' + (e.stack || e.message).slice(0, 900)); }
finally { await browser.close(); console.log(`\n${pass} passed, ${fail} failed (${Math.round((Date.now() - t0) / 1000)} s)`); process.exit(fail ? 1 : 0); }
