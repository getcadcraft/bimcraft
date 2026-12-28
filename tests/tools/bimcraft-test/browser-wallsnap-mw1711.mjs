#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-wallsnap-mw1711.mjs — roadmap MW.1711 in the real page on /lab: the Wall tool catches location and core lines of walls, and
 * the strip shown while drawing is the wall that gets built, with the location line dash-dot through the clicked points.
 *   tools/gpu-remote/run.sh --session mw1711 --lab -- tools/bimcraft-test/browser-wallsnap-mw1711.mjs
 */
import fs from 'node:fs';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
const nearP = (p, q, e = 0.01) => near(p[0], q[0], e) && near(p[1], q[1], e);
const t0 = Date.now();
fs.mkdirSync('tmp/mw1711-shots', { recursive: true });
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/429|favicon/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = (n) => page.screenshot({ path: 'tmp/mw1711-shots/' + n + '.png' });
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const hover = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.waitForTimeout(80); return [px, py]; };
const planClick = async (x, y) => { const [px, py] = await hover(x, y); await page.mouse.click(px, py); await settled(); };
const overlay = () => page.evaluate(() => { const o = window.bimcraftPlan.view.overlay || {}; return { walls: (o.walls || []).map((p) => p.map((q) => [q[0], q[1]])), snap: o.snap || null, loc: (o.guideSegs || []).filter((g) => g.location).map((g) => ({ s: g.s, dash: g.dash })), label: window.bimcraftPlan.view.snapLabels?.['what:' + o.snap?.what] || null }; });
const walls = () => page.evaluate(() => { const S = window.bimcraftPlan.state; return S.data.walls.map((w) => ({ guid: w.guid, a: w.a, b: w.b, t: w.t, bulge: w.bulge, justification: w.justification, extSide: w.extSide, assembly: w.assembly, outline: [...(S.outlines?.get(w.guid) || [])].map((q) => [q[0], q[1]]) })); });
const hint = () => page.$eval('[data-model-hint]', (e) => e.textContent.trim());
const esc = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(150); };
// the core lines are listed by the docked (ribbon) layout; Arc is drawn in the standard one, which keeps the list
let docked = false;
const layout = async (v) => {
  await page.evaluate(() => document.querySelector('[data-settings-open]').click()); await page.waitForSelector('dialog[data-app-settings][open]');
  await page.click('[data-settings-tab="general"]').catch(() => {});
  await page.waitForTimeout(1200);
  await page.evaluate((x) => document.querySelector(`input[name="workspace"][value="${x}"]`).click(), v);
  await page.keyboard.press('Escape'); await page.waitForTimeout(800); await settled(); docked = v === 'docked';
};
const wallTool = async () => {
  if (docked) await page.click('.ws-ribbon [data-ws-command="wall"]').catch(async () => { await page.click('[data-ws-tab="architecture"]'); await page.click('.ws-ribbon [data-ws-command="wall"]'); });
  else await page.click('[data-mtool="wall"]');
  await settled();
};
const ref = async (v) => { await page.selectOption('[data-model-wallref]', v); await page.waitForTimeout(150); };
const offset = async (v) => { await page.fill('[data-wall-offset]', String(v)); await page.press('[data-wall-offset]', 'Enter'); await page.$eval('[data-wall-offset]', (e) => { e.dispatchEvent(new Event('change')); e.blur(); }); };
const sameShape = (a, b) => a.length >= 3 && a.every((p) => b.some((q) => nearP(p, q))) && b.every((p) => a.some((q) => nearP(p, q)));
/** The location-line pieces run through p (an end of one, or a point on one). */
const onStrip = (loc, p, e = 0.5) => loc.some(({ s }) => { const dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((p[0] - s[0]) * dx + (p[1] - s[1]) * dy) / l2)); return Math.hypot(p[0] - s[0] - u * dx, p[1] - s[1] - u * dy) <= e; });

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  console.log('   ' + await machine(page));
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); for (const k of ['bimcraft.walls', 'bimcraft.walls.locline', 'bimcraft.snap']) localStorage.removeItem(k); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('[data-empty] [data-new]', { state: 'visible', timeout: 90000 });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Wall snaps'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);

  console.log('== (a) a wall with a core, drawn by its core face exterior');
  await layout('docked');
  await wallTool(); await page.selectOption('[data-model-walltype]', 'int-2x4'); await ref('coreExterior');
  await planClick(0, 0); await planClick(4000, 0); await esc();
  let W = await walls();
  const A = W[0], ly = A?.assembly?.layers || [];
  const first = ly.findIndex((l) => l.core), lastCore = ly.length - 1 - [...ly].reverse().findIndex((l) => l.core);
  ok(W.length === 1 && A.justification === 'coreExterior' && first >= 0, 'wall A stored by core face exterior, its type has a core', [A?.justification, ly.map((l) => l.t)]);
  const sg = A.extSide === 'right' ? -1 : 1;
  const sum = (n) => ly.slice(0, n).reduce((s, l) => s + l.t, 0);
  const coreExt = sg * (A.t / 2 - sum(first)), face = sg * A.t / 2, coreMid = sg * (A.t / 2 - (sum(first) + sum(lastCore + 1)) / 2);
  const yc = A.a[1] + coreExt, xa = A.a[0], xm = (A.a[0] + A.b[0]) / 2;
  ok(Math.abs(face - coreExt) > 5, 'the core face lies ' + Math.abs(face - coreExt).toFixed(1) + ' mm inside the finish face', [face, coreExt]);
  await wallTool(); await ref('coreExterior');
  await hover(xa + 5, A.a[1] + face + sg * 3);
  let o = await overlay();
  ok(o.snap?.kind === 'end' && nearP(o.snap.p, [xa, yc]) && o.snap.what === 'coreFace' && o.label === 'Core face', 'by core face exterior: the END OF ITS CORE FACE is caught (not the finish corner), named Core face', [o.snap, o.label]);
  await shot('1-core-face-end');
  await ref('center');
  await hover(xa + 5, A.a[1] + face + sg * 3);
  o = await overlay();
  ok(o.snap?.kind === 'end' && nearP(o.snap.p, A.a), 'by centre: the centre end wins', o.snap);
  console.log('== (b) face middle and core centre middle');
  await ref('outside');
  await hover(xm + 6, A.a[1] + face + sg * 4);
  o = await overlay();
  ok(o.snap?.kind === 'mid' && nearP(o.snap.p, [xm, A.a[1] + face]) && o.label === 'Midpoint of face', 'the middle of the face', [o.snap, o.label]);
  await ref('coreCenter');
  await hover(xm + 4, A.a[1] + coreMid);
  o = await overlay();
  ok(o.snap?.kind === 'mid' && nearP(o.snap.p, [xm, A.a[1] + coreMid]) && o.label === 'Core center', 'the middle of the core centre line', [o.snap, o.label]);

  console.log('== (d, f) the strip is the wall built: exterior, Offset 100');
  await ref('outside'); await offset(100); await wallTool();
  await planClick(0, 6000);
  await hover(4000, 6000);
  o = await overlay();
  const strip = o.walls.at(-1), loc = o.loc;
  ok(loc.length >= 1 && loc[0].dash?.length === 4 && onStrip(loc, [0, 6100]) && onStrip(loc, [4000, 6100]), 'the dash-dot location line runs through the clicked points moved by the Offset', loc);
  ok(/The dashed line is the location line\./.test(await hint()), 'the hint says what the dashed line is', await hint());
  await shot('2-strip-offset');
  await planClick(4000, 6000); await esc();
  W = await walls();
  const B = W.find((w) => w.a[1] > 5000);
  ok(B && sameShape(strip, B.outline), 'plain Wall: strip outline = built outline (0.01 mm)', [strip, B?.outline]);
  await wallTool(); await page.selectOption('[data-model-wallref]', 'coreExterior');
  await planClick(0, 9000); await hover(4000, 9000);
  const strip2 = (await overlay()).walls.at(-1);
  await planClick(4000, 9000); await esc();
  W = await walls();
  const C = W.find((w) => w.a[1] > 8000);
  ok(C && sameShape(strip2, C.outline) && C.justification === 'coreExterior', 'plain Wall by a core face with Offset: strip = built', [strip2, C?.outline]);

  console.log('== shape tools: rectangle and polygon');
  await esc(); await layout('standard'); await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  for (const [tool, p1, p2, n, name] of [['wrect', [500, 1500], [3500, 4500], 4, 'rectangle'], ['wpoly', [2000, 7500], [3000, 7500], 6, 'polygon']]) {
    await wallTool(); await ref('outside'); await offset(100);
    await page.click('[data-wall-shapes] > summary'); await page.click(`[data-mtool="${tool}"]`); await settled();
    const before = (await walls()).map((w) => w.guid);
    await planClick(...p1); await hover(...p2);
    const s = await overlay();
    await shot('3-strip-' + name);
    await planClick(...p2);
    const made = (await walls()).filter((w) => !before.includes(w.guid));
    ok(made.length === s.walls.length && made.length >= 4 && made.every((w) => s.walls.some((q) => sameShape(q, w.outline))), name + ': strip outlines = built outlines (0.01 mm)', [s.walls[0], made[0]?.outline, made.length, s.walls.length]);
    ok(s.loc.length === made.length && made.every((w) => w.justification === 'exterior'), name + ': a dash-dot location line on every side, stored exterior', [s.loc.length, made.map((w) => w.justification)]);
    await esc();
  }

  console.log('== (e) an arc wall by core centre');
  await wallTool(); await offset(0); await page.selectOption('[data-model-wallshape]', 'arc'); await ref('coreCenter');
  const arcDisabled = await page.$eval('[data-model-wallshape]', (e) => e.value);
  ok(arcDisabled === 'arc' && await page.$eval('[data-model-wallref]', (e) => e.value) === 'coreCenter', 'Arc and a core line can be chosen together', [arcDisabled]);
  const pa = [500, -3000], pb = [3500, -3000], pm = [2000, -1600];
  const before = (await walls()).map((w) => w.guid);
  await planClick(...pa); await planClick(...pb); await hover(...pm);
  o = await overlay();
  // the three points as the tool took them (snapped): the start, the end, and the point under the pointer
  const [ca, cb, read] = await page.evaluate(() => { const S = window.bimcraftPlan.state, q = (l) => l && [l[0], l[1]]; return [q(S.chain?.points.at(-1)), q(S.arcEnd), q(S.last?.snap?.p)]; });
  console.log('   clicked points ' + JSON.stringify([ca, cb, read]));
  ok(ca && cb && read && onStrip(o.loc, ca, 1) && onStrip(o.loc, cb, 1) && onStrip(o.loc, read, 8), 'the dash-dot arc runs through the three points', [read, o.loc.length]);
  await shot('4-arc-strip');
  const stripArc = o.walls.at(-1);
  await planClick(...pm); await esc();
  const D = (await walls()).find((w) => !before.includes(w.guid));
  ok(D && D.justification === 'coreCenter' && Math.abs(D.bulge) > 0.1, 'stored: an arc, location line core centre', [D?.justification, D?.bulge]);
  if (D) {
    const dl = D.assembly.layers, f = dl.findIndex((l) => l.core), lc = dl.length - 1 - [...dl].reverse().findIndex((l) => l.core), s2 = (n) => dl.slice(0, n).reduce((s, l) => s + l.t, 0);
    const off = (D.extSide === 'right' ? -1 : 1) * (D.t / 2 - (s2(f) + s2(lc + 1)) / 2);
    // the arc's circle from its chord and bulge (tan of a quarter of the angle): the core centre line is concentric, off to the left
    const ch = [D.b[0] - D.a[0], D.b[1] - D.a[1]], c = Math.hypot(...ch), h = D.bulge * c / 2, R = (c * c / 4 + h * h) / (2 * h);
    const centre = [(D.a[0] + D.b[0]) / 2 - ch[1] / c * (R - h), (D.a[1] + D.b[1]) / 2 + ch[0] / c * (R - h)];
    const rad = Math.abs(R) - Math.sign(D.bulge) * off, dev = [ca, read, cb].map((p) => Math.abs(Math.hypot(p[0] - centre[0], p[1] - centre[1]) - rad));
    ok(dev.every((d) => d < 0.01), 'its core centre passes through the three clicked points', dev);
    ok(sameShape(stripArc, D.outline) || stripArc.every((p) => Math.abs(Math.abs(Math.hypot(p[0] - centre[0], p[1] - centre[1]) - Math.abs(R)) - D.t / 2) < 2), 'the arc strip lies on the wall built', [stripArc.length, D.outline.length]);
  }
  await shot('5-end');
  console.log('== other tools still work: a door goes into a wall');
  await page.click('[data-mtool="door"]'); await settled(); await planClick(2000, 0);
  const doors = await page.evaluate(() => (window.bimcraftPlan.state.data.openings || []).length);
  ok(doors === 1, 'Door places into wall A', doors);
} catch (e) { fail++; console.log('  FAIL threw: ' + (e.stack || e)); try { await shot('x-error'); } catch (e2) { /* gone */ } }
for (const p of problems) console.log('  page: ' + p);
ok(!problems.length, 'no page errors');
console.log(`\n${pass} passed, ${fail} failed, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await browser.close();
process.exit(fail ? 1 : 0);
