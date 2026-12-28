#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-masscage.mjs [--shots <dir>]: MW.1366 freeform masses in the real page, /lab (the brief's acceptance run).
 *   tools/gpu-remote/run.sh --session mw1366 --lab -- tools/bimcraft-test/browser-masscage.mjs --shots tmp
 */
import os from 'node:os';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const browser = await launch({ webgl: true });
const problems = [];
let ctx, page;
const throttled = new Set();
async function open() {   // a fresh browser context: no kept units or file from the step before
  if (ctx) await ctx.close();
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addCookies(labCookie());
  page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('response', (r) => { if (r.status() === 429) throttled.add(r.url()); });
  await page.goto(BASE + '/lab/bimcraft?space=paper&workspace=standard', { waitUntil: 'networkidle' });   // standard: the toolbar buttons the steps click are on screen
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
}
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const at = async (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y, o) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py, o); };
const near = (a, b, e = 0.5) => Math.abs(a - b) <= e;
const rebuilt = () => page.waitForFunction(() => !/Working/.test(document.body.innerText.slice(0, 200000)), null, { timeout: 90000 }).catch(() => {});
const undo = async () => { await page.click('[data-act="undo"]'); await page.waitForTimeout(400); await rebuilt(); await settled(); };
const tool = async (menu, name) => { if (menu && !(await page.evaluate((m) => document.querySelector(`[${m}]`)?.open, menu))) await page.click(`[${menu}] > summary`); await page.click(`[data-mtool="${name}"]`); await settled(); };
const waitProblems = (n) => page.waitForFunction((n) => window.ccProblems.store.list({ source: 'bimcraft.site' }).length >= n, n, { timeout: 15000 }).catch(() => {});
const siteProblems = () => page.evaluate(() => window.ccProblems.store.list({ source: 'bimcraft.site' }).map((p) => ({ code: p.code, severity: p.severity, text: p.text, about: p.about.map((a) => a.id) })));
const sets = () => page.evaluate(() => window.bimcraftMassOptions.sets().map((s) => ({ set: s.set, options: s.options.map((o) => ({ guid: o.guid, id: o.id, option: o.option, current: o.current, floors: o.floors, foot: o.footprint_m2, gross: o.gross_m2, vol: o.volume_m3, spaces: o.spaces, simplified: o.simplified, x0: Math.min(...o.pts.map((p) => p[0])), x1: Math.max(...o.pts.map((p) => p[0])) })) })));
const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-massopt-row]')].map((r) => ({ guid: r.dataset.massoptRow, name: r.querySelector('[data-massopt-option]')?.textContent, current: !!r.querySelector('[data-massopt-current]'), floors: r.querySelector('[data-massopt-floors]').textContent, gross: r.querySelector('[data-massopt-gross]').textContent, make: !!r.querySelector('[data-massopt-make]') })));
const changes = () => page.evaluate(() => window.bimcraftPlan.state && document.querySelectorAll('[data-change-list] li, [data-changes] li').length);
const frame = async () => { await page.evaluate(() => window.bimcraftPlan.view.fit({ x0: -2500, y0: -2500, x1: 22500, y1: 32500 })); };

const imports = `const map = JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports; const url = (n) => new URL(Object.values(map).find((u) => u.split('?')[0].endsWith('/' + n) && u.includes('bimcraft')) || Object.values(map)[0], location.href).href;`;
const inPage = (body, arg) => page.evaluate(`(async (arg) => { ${imports} ${body} })(${JSON.stringify(arg ?? null)})`);
const opts = () => page.evaluate(() => window.bimcraftMassOptions.sets().flatMap((s) => s.options).map((o) => ({ guid: o.guid, id: o.id, option: o.option, floors: o.floors, foot: o.footprint_m2, gross: o.gross_m2, vol: o.volume_m3, areas: o.floorAreas_m2, spaces: o.spaces, cage: o.cage })));
const first = async () => (await opts())[0];
const state = () => page.evaluate(() => window.bimcraftMassOptions.free.state);
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const done = async () => { await page.waitForTimeout(500); await rebuilt(); await settled(); await page.waitForTimeout(400); };
const reveal = () => page.evaluate(() => { const d = document.querySelector('[data-eg58-details]'); d.open = true; window.bimcraftMassOptions.render(); });
const panel = async () => { await reveal(); if (!(await page.$('[data-massopt-facespanel]'))) await page.click('[data-massopt-faces]'); await page.waitForSelector('[data-massopt-facespanel]'); };
const view3d = async () => { await page.evaluate(() => document.querySelector('[data-model-layout="3d"]').click()); await page.waitForTimeout(500); await page.evaluate(() => { const v = window.bimcraftMassOptions.drag.viewer, o = window.bimcraftMassOptions.sets()[0].options[0]; v.view('iso'); v.frameKeys([window.bimcraftMass.api.kb() + o.id]);
  // stand further off and look higher, so the whole mass shows below the toolbar and the tool strip
  const c = v.camera, g = v.controls.target, d = c.position.clone().sub(g).multiplyScalar(2), up = d.length() * Math.tan(c.fov * Math.PI / 360) * 2 * 0.18;
  g.y += up; c.position.copy(g).add(d); v.controls.update(); v.render(); }); await page.waitForTimeout(900); };
const farther = () => page.evaluate(() => { const v = window.bimcraftMassOptions.drag.viewer; v.view('iso'); const c = v.camera, g = v.controls.target, d = c.position.clone().sub(g).multiplyScalar(1.9), up = d.length() * Math.tan(c.fov * Math.PI / 360) * 2 * 0.18; g.y += up; c.position.copy(g).add(d); c.far = Math.max(c.far, d.length() * 20); c.updateProjectionMatrix(); v.controls.update(); v.render(); }).then(() => page.waitForTimeout(500));
// the box to draw in: from just under the toolbar (the tool strip's top marks it) to the view's bottom
const shows = () => page.evaluate(() => { const cv = window.bimcraftMassOptions.drag.viewer.canvas, c = cv.getBoundingClientRect(), s = document.querySelector('[data-massfree-strip]').getBoundingClientRect(); return { l: c.left, t: s.top + 2, r: c.right, b: c.bottom }; });
const saveNow = async (name) => { const wait = page.waitForEvent('download', { timeout: 60000 }); wait.catch(() => {}); await page.evaluate(() => document.querySelector('[data-save]').click()); const any = page.getByRole('button', { name: 'Save anyway' }); await any.waitFor({ timeout: 5000 }).then(() => any.click()).catch(() => {}); const file = path.join(os.tmpdir(), name); await (await wait).saveAs(file); return file; };
const zmax = (c) => Math.max(...c.v.map((p) => p[2]));
const topFace = (c) => c.f.findIndex((f) => f.every((i) => Math.abs(c.v[i][2] - zmax(c)) < 1));
const size = (c, f) => [0, 1].map((k) => Math.round(Math.max(...c.f[f].map((i) => c.v[i][k])) - Math.min(...c.f[f].map((i) => c.v[i][k]))));
const at_ = (mode, item) => page.evaluate(([m, i]) => window.bimcraftMassOptions.free.screenOf(m, i), [mode, item]);
const clickItem = async (mode, item, o) => { const p = await at_(mode, item); await page.mouse.move(p.x, p.y, { steps: 2 }); if (o?.shift) await page.keyboard.down('Shift'); await page.mouse.down(); await page.mouse.up(); if (o?.shift) await page.keyboard.up('Shift'); await page.waitForTimeout(200); };
const mode = async (m) => { await page.click(`[data-massfree-mode="${m}"]`); await page.waitForTimeout(150); };
const use = async (tool_, value) => { await page.click(`[data-massfree-tool="${tool_}"]`); await page.fill('[data-massfree-value]', value); await page.click('[data-massfree-apply]'); await done(); };

try {
  await open();
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Free'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '4000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.waitForFunction(() => window.bimcraftMassOptions && window.bimcraftMass);
  await inPage(`const MO = await import(url('mass-options.js')); window.bimcraftMass.api.ed().modelChange(MO.addMassOption({ set: 'A', name: 'Bar', pts: [[0, 0], [20000, 0], [20000, 30000], [0, 30000]], floors: 10, floorHeight: 4000 }));`);
  await inPage(`window.bimcraftMass.api.host.status('');`);
  console.log('   ' + (await machine(page)));
  await panel();
  ok((await first()).vol === 24000, 'a 20 x 30 x 40 m block: 24000 m3', (await first()).vol);

  await view3d();
  console.log('== make freeform');
  await page.click('[data-massfree-make]'); await page.waitForSelector('[data-massfree-ask]'); await shot('ask');
  await page.click('[data-massfree-no]'); await page.waitForTimeout(300);
  ok(!(await first()).cage, 'cancel leaves the block');
  await panel(); await page.click('[data-massfree-make]'); await page.click('[data-massfree-yes]'); await done(); await page.waitForTimeout(800);
  ok((await first()).cage && await page.$('[data-massfree-strip]'), 'freeform, the tool strip is over the view', await status());
  await farther(); await shot('strip');

  console.log('== inset 3 m, extrude 8 m, taper 50%');
  let s = await state();
  await clickItem('faces', topFace(s.cage));
  s = await state();
  ok(s.sel.length === 1 && s.sel[0] === topFace(s.cage), 'a click picks the top face', s.sel);
  await use('inset', '3000');
  s = await state();
  ok(s.cage.f.length === 10 && size(s.cage, s.sel[0]).join() === '14000,24000', 'inset: a 14 x 24 m face with a ring round it', [s.cage.f.length, s.sel]);
  await use('extrude', '8000');
  let o = await first();
  ok(near(o.vol, 26688, 26) && o.floors === 12 && o.spaces === 12, 'setback: 26688 m3, 12 floors, 12 floor spaces', [o.vol, o.floors, o.spaces]);
  await shot('setback');
  await use('taper', '50%');
  s = await state();
  ok(size(s.cage, topFace(s.cage)).join() === '7000,12000', 'taper to 50 percent: the top is 7 x 12 m', size(s.cage, topFace(s.cage)));
  await shot('taper');
  const tapered = await first();

  console.log('== points mode: a top corner down 2 m');
  await mode('points');
  s = await state();
  const tops = s.cage.f[topFace(s.cage)];
  let corner = null;
  for (const i of tops) { await mode('edges'); await mode('points'); await clickItem('points', i); if ((await state()).sel[0] === i) { corner = i; break; } }
  ok(corner !== null, 'a click picks a corner point', corner);
  await page.click('[data-massfree-tool="move"]'); await page.selectOption('[data-massfree-axis]', 'z');
  const faces0 = (await state()).cage.f.length;
  await page.fill('[data-massfree-value]', '-2000'); await page.click('[data-massfree-apply]'); await done();
  s = await state();
  ok(s.cage.f.length > faces0 && /triangles/.test(await status()), 'the bent faces are split and the person is told', [faces0, s.cage.f.length, await status()]);
  const bent = await first();
  await shot('point');

  console.log('== subdivide level 2');
  await mode('edges'); await mode('faces');
  await page.click('[data-massfree-up]'); await done(); await page.click('[data-massfree-up]'); await done();
  o = await first();
  ok((await state()).level === 2 && near(o.foot, 600, 1) && o.vol < bent.vol && o.vol > 0.6 * bent.vol, 'level 2: footprint 600 m2, volume lower but above 60 percent', [o.foot, bent.vol, o.vol]);
  const slices = await inPage(`const C = await import(url('mass-cage.js')); const o = window.bimcraftMassOptions.sets()[0].options[0]; const m = C.limitOfCage(o.cage); return Array.from({ length: o.floors }, (_, k) => C.sliceAt(m, Math.min((k + 0.5) * 4000, Math.max(...m.v.map((p) => p[2])) - 0.01)).area / 1e6);`);
  ok(o.areas.length === o.floors && slices.every((a, k) => near(a, o.areas[k], 0.01)), 'floors at 4 m: count and each area equal the slice test', [o.floors, o.areas, slices]);
  await shot('smooth');

  console.log('== sharp edge');
  await mode('edges');
  s = await state();
  const c0 = s.cage.crease.length;
  const keys = [...new Set(s.cage.f[topFace(s.cage)].map((a, k, f) => { const b = f[(k + 1) % f.length]; return a < b ? a + ',' + b : b + ',' + a; }))];
  let edge = null;
  for (const k of keys) { await mode('faces'); await mode('edges'); await clickItem('edges', k); if ((await state()).sel[0] === k) { edge = k; break; } }
  await page.click('[data-massfree-sharp]'); await done();
  ok(edge && (await state()).cage.crease.length === c0 + 1, 'an edge made sharp', [edge, c0, (await state()).cage.crease.length]);
  await shot('sharp');
  const kept = await first();

  console.log('== drag, shift, box');
  await mode('faces');
  await page.click('[data-massfree-down]'); await done(); await page.click('[data-massfree-down]'); await done();
  ok((await state()).level === 0, 'subdivide - back to level 0');
  s = await state();
  const side = async () => { for (let i = 0; i < s.cage.f.length; i++) { await mode('edges'); await mode('faces'); await clickItem('faces', i); const n = await state(); if (n.sel[0] === i && i !== topFace(n.cage)) return i; } return null; };
  const a = await side();
  let b = null;
  for (let i = a + 1; i < s.cage.f.length; i++) { await clickItem('faces', i, { shift: true }); if ((await state()).sel.includes(i)) { b = i; break; } }
  ok(a !== null && b !== null && (await state()).sel.length === 2, 'Shift adds a second face', [a, b, (await state()).sel]);
  await mode('edges'); await mode('points');
  const r = await shows();
  console.log('   view ' + JSON.stringify(r));
  await page.keyboard.down('Shift'); await page.mouse.move(r.r - 8, r.t + 3); await page.mouse.down(); await page.mouse.move(r.l + 3, r.b - 3, { steps: 5 }); await page.mouse.up(); await page.keyboard.up('Shift');
  await shot('box');
  ok((await state()).sel.length === (await state()).cage.v.length, 'Shift-drag beside the mass selects everything inside the box', (await state()).sel.length);
  await mode('faces');
  s = await state();
  const top = topFace(s.cage);
  await clickItem('faces', top);
  if ((await state()).sel[0] === top) {
    await page.click('[data-massfree-tool="extrude"]');
    const p = await at_('faces', top), before = await page.textContent('[data-massopt-gross]').catch(() => '');
    await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x, p.y - 80, { steps: 8 }); await page.waitForTimeout(300);
    const live = await page.evaluate(() => ({ tip: document.querySelector('[data-massfree-tip]')?.textContent, gross: document.querySelector('[data-massopt-gross]')?.textContent }));
    ok(/Move/.test(live.tip || '') && live.gross !== before, 'dragging shows the distance and the row figures follow', [before, live]);
    await shot('drag');
    const v0 = (await first()).vol;
    await page.keyboard.press('Escape'); await page.mouse.up(); await done();
    ok((await first()).vol === v0 && await page.$('[data-massfree-strip]'), 'Esc cancels the drag, editing goes on');
    const q = await at_('faces', top);
    await page.mouse.move(q.x, q.y); await page.mouse.down(); await page.mouse.move(q.x, q.y - 60, { steps: 8 }); await page.mouse.up(); await done();
    ok((await first()).vol > v0, 'a drag extrudes the face', [v0, (await first()).vol]);
    await undo(); await done();
    ok(near((await first()).vol, v0, 0.1), 'one Undo takes the drag back');
  } else ok(false, 'the top face could be picked for the drag');
  const c1 = await page.evaluate(() => window.bimcraftMassOptions.drag.viewer.camera.position.toArray().map((v) => Math.round(v * 100)));
  await page.mouse.move(r.r - 40, r.t + 170); await page.mouse.down(); await page.mouse.move(r.r - 160, r.t + 210, { steps: 6 }); await page.mouse.up();
  ok(JSON.stringify(await page.evaluate(() => window.bimcraftMassOptions.drag.viewer.camera.position.toArray().map((v) => Math.round(v * 100)))) !== JSON.stringify(c1), 'a drag beside the mass turns the view');
  await page.click('[data-massfree-done]'); await page.waitForTimeout(300);
  ok(!(await page.$('[data-massfree-strip]')), 'Done ends the editing');

  console.log('== undo steps back through every action to the block, redo returns');
  const top_ = await first();
  let steps = 0;
  while ((await first())?.cage && steps < 30) { await undo(); steps++; }
  await done(); await reveal();
  o = await first();
  ok(o && !o.cage && o.vol === 24000 && o.floors === 10 && steps >= 8, 'Undo steps back to the block', o && [steps, o.vol, o.floors]);
  for (let k = 0; k < steps; k++) { await page.click('[data-act="redo"]'); await page.waitForTimeout(400); await rebuilt(); await settled(); }
  await done(); await reveal();
  ok(near((await first()).vol, top_.vol, 0.1), 'Redo brings the shape back', [top_.vol, (await first()).vol]);
  console.log('== save and reopen');
  const reopen = async (file) => { await page.setInputFiles('[data-file]', file); await page.waitForTimeout(3000); await rebuilt(); await settled(); await reveal(); await page.waitForSelector('[data-massopt-row]'); };
  const before = await first();
  const file = await saveNow('mw1366.ifc');
  const ifc = fs.readFileSync(file, 'utf8');
  ok(/IFCFACETEDBREP/.test(ifc), 'the saved IFC carries a faceted BREP');
  await reopen(file);
  o = await first();
  ok(near(o.vol, before.vol, 0.1) && o.cage.level === before.cage.level && JSON.stringify(o.cage.crease) === JSON.stringify(before.cage.crease) && JSON.stringify(o.cage.f) === JSON.stringify(before.cage.f), 'reopened: the same shape, level and creases', [before.vol, o.vol]);
  await view3d(); await panel(); await page.click('[data-massfree-edit]'); await done(); await farther(); await shot('reopened');
  ok(!!(await page.$('[data-massfree-strip]')), 'reopened: it edits again');
  await page.keyboard.press('Escape');
  ok(!(await page.$('[data-massfree-strip]')), 'Esc leaves the tool');

  console.log('== duplicate, compare');
  await reveal(); await page.click('[data-massopt-duplicate]'); await done(); await reveal();
  let all = await opts();
  ok(all.length === 2 && all[1].cage && near(all[1].vol, all[0].vol, 0.5), 'Duplicate makes a second freeform option', all.map((x) => [x.option, x.vol]));
  const sheet = await inPage(`const S = await import(url('options-side.js')); const MO = await import(url('mass-options.js')); const W = await import(url('model-write.js')); const e = window.bimcraftMass.api.ed(); const svg = S.optionFigure(MO.readOptionSets(new W.ModelWriter(e.W, e.api, e.mid))[0].options); return (svg.match(/<polygon/g) || []).length;`).catch((e) => String(e));
  ok(sheet === 2, 'the two options side by side draw both outlines', sheet);
  await shot('duplicate');
  await undo(); await done(); await reveal();

  console.log('== Develop');
  await panel(); await page.click('[data-massopt-develop]'); await done(); await page.waitForTimeout(1500);
  const said = await status();
  ok(/walls/.test(said) && /lean or curve/.test(said) && !(await opts()).length, 'Develop: elements made, leaning faces counted, the mass gone', said);
  console.log('   ' + said);
  await view3d().catch(() => {}); await shot('developed');
  await undo(); await done(); await reveal();
  ok((await first())?.cage, 'undo brings the mass back');

  console.log('== walls, floors and roof that follow (the mass stays)');
  await page.click('[data-massopt-links]'); await page.waitForSelector('[data-masslink]');
  await page.click('[data-masslink-all]'); await page.waitForSelector('[data-masslink]'); await page.click('[data-masslink-make]'); await done(); await page.waitForTimeout(1500);
  console.log('   ' + (await status()));
  const plan = () => inPage(`const L = await import(url('mass-link.js')); const W = await import(url('model-write.js')); const e = window.bimcraftMass.api.ed(), w = new W.ModelWriter(e.W, e.api, e.mid); return L.planFollow(w, window.bimcraftMassOptions.sets()[0].options[0].guid).map((r) => r.status);`);
  let p = await plan();
  ok(p.length > 12 && p.every((x) => x === 'same'), 'elements on the faces match the mass', p);
  await inPage(`const MO = await import(url('mass-options.js')); const C = await import(url('mass-cage.js')); const o = window.bimcraftMassOptions.sets()[0].options[0]; const c = C.cloneCage(o.cage); for (const q of c.v) if (q[0] > 19999) q[0] += 1000; window.bimcraftMass.api.ed().modelChange(MO.reshapeOption(o.guid, { cage: c }));`);
  await reveal(); if (!(await page.$('[data-masslink]'))) await page.click('[data-massopt-links]');
  await page.click('[data-masslink-update]'); await done(); await page.waitForTimeout(1500);
  p = await plan();
  ok(p.every((x) => x === 'same'), 'Update from mass moves them', p);

  console.log('== the mass card');
  await inPage(`window.bimcraftMass.read(); const o = window.bimcraftMassOptions.sets()[0].options[0]; const key = window.bimcraftMass.api.kb() + o.id; window.bimcraftMass.api.host.select?.([key]); window.bimcraftPlan.view.setSelection?.([key]); window.bimcraftMass.api.renderProps();`);
  await page.waitForTimeout(1500);
  const card = await page.$$eval('[data-mass-freeform]', (l) => l.map((x) => x.textContent));
  ok(card.length >= 1 && /freeform/i.test(card[0]), 'the picked mass has the freeform button in Properties', card);
  await shot('card');

  const real = problems.filter((m) => !/429/.test(m));
  ok(real.length === 0, 'no console errors', real);
} catch (e) { ok(false, 'ran to the end', String(e.message).slice(0, 700)); await shot('fail'); } finally { await browser.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
