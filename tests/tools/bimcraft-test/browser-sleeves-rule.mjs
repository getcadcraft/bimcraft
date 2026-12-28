#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1279 in the real /lab/bimcraft page: the crossings list of MEP against the structure, sleeve
 * rules, Make sleeves and Make all like this, the run moved and deleted; a wash basin moved to another level with its branch.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1279 --lab --timeout 600 -- tools/bimcraft-test/browser-sleeves-rule.mjs
 * (on the turbo run: call run.sh directly). Shots in tmp/shots/mw-bim-1209/ (mw1279-*). */
import { start } from './mw-bim-harness.mjs';
const T = await start('mwbim1279', 'mw1279');
const { page, ok, shot } = T;
page.setDefaultTimeout(90000);
const D = '/assets/apps/bimcraft/dev/';
const run = (fn, arg) => page.evaluate(`(async () => { const D = '${D}', imp = (f) => import(D + f); const ed = window.bimcraftLive?.editor || window.bimcraftRes.api.ed();
  const { ModelWriter } = await imp('model-write.js'); const W = () => new ModelWriter(ed.W, ed.api, ed.mid); const arg = ${JSON.stringify(arg ?? null)};
  return (${fn})({ imp, ed, W, arg }); })()`);
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const settle = async () => { await T.settled(); await page.waitForTimeout(900); };
// the changes below are written straight to the model; the page's own Undo then Redo rebuilds the 3D meshes the crossings are read from
const remesh = async () => { await settle(); await page.locator('[data-undo]').first().click(); await settle(); await page.evaluate(() => document.querySelector('[data-act="redo"]').click()); await settle(); await page.waitForTimeout(1500); };
const rows = () => page.$$eval('[data-mep-open-list] li', (l) => l.map((x) => ({ state: x.getAttribute('data-mep-sleeve-state'), text: x.querySelector('[data-mep-open-row]').textContent })));
const openClash = () => page.evaluate(() => { const d = document.querySelector('[data-clash-details]'); d.open = true; d.dispatchEvent(new Event('toggle')); document.querySelector('[data-mep-struct]')?.scrollIntoView(); });
const listIt = async () => { await openClash(); await page.click('[data-mep-openings]'); await page.waitForSelector('[data-mep-open-list]', { state: 'attached' }); await page.waitForTimeout(300);
  if (process.env.DIAG === '1') console.log('   diag ' + await page.evaluate(() => { const u = document.querySelector('[data-mep-open-list]'); const chain = []; for (let e = u; e; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || e.hidden || (e.tagName === 'DETAILS' && !e.open)) chain.push(e.tagName + '.' + e.className + ' ' + [...e.attributes].map((a) => a.name).join(' ')); } return JSON.stringify({ n: u.children.length, chain, msg: document.querySelector('[data-mep-st-msg]')?.textContent, status: document.querySelector('[data-status]')?.textContent, runs: window.bimcraftMep?.state?.runs?.length }); })); };
const sleeves = () => run(async ({ imp, W }) => (await imp('sleeves-model.js')).readSleeves(W()).map((s) => ({ shape: s.shape, d: s.diameter, w: s.width, h: s.depth, x: Math.round(s.at[0]), y: Math.round(s.at[1]), state: s.state, openings: s.openings })));

async function twoLevels() {
  await T.newPlan();
  await run(async ({ imp, ed }) => { const O = await imp('model-ops.js'); const lv = O.snapshotModel(ed).levels; if (lv.length < 2) ed.modelChange(O.newLevel({ name: 'Level 2', elevation: Math.max(...lv.map((l) => l.elevation)) + 3000, height: 3000 })); });
  await settle();
}

try {
  await T.ctx.addInitScript(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch { /* another origin */ } });
  console.log('== 1. a room, a floor, a column, a 2" pipe and a 300 x 200 duct through it');
  await twoLevels();
  await run(async ({ imp, ed }) => {
    const O = await imp('model-ops.js'), M = await imp('mep-model.js'), C = await imp('model-columns.js');
    const L = O.snapshotModel(ed).levels.slice().sort((a, b) => a.elevation - b.elevation), L1 = L[0].guid;
    const P = [[0, 0], [6000, 0], [6000, 4000], [0, 4000]];
    ed.modelChange(O.drawWalls({ storey: L1, segs: P.map((p, i) => ({ a: p, b: P[(i + 1) % 4] })), typeKey: 'ext-2x6', topLevel: L[1].guid }));
    ed.modelChange(O.placeFloor({ storey: L1, seed: [2000, 2000], mode: 'room', kind: 'concrete' }));
    ed.modelChange(C.placeColumns({ storey: L1, points: [[3000, 700]] }));
    ed.modelChange(M.placeRun({ storey: L1, kind: 'pipe', system: 'cw', mat: 'steel', cls: '40', size: '2', points: [[3000, -1500, 600], [3000, 1500, 600], [3000, 1500, -900]] }));
    ed.modelChange(M.placeRun({ storey: L1, kind: 'duct', system: 'supply', shape: 'rect', w: 300, h: 200, points: [[5000, 2000, 2400], [7000, 2000, 2400]] }));
  });
  await remesh();
  await listIt();
  let r = await rows();
  console.log('   ' + JSON.stringify(r));
  ok(r.filter((x) => x.state === 'none').length === 3 && r.filter((x) => x.state === 'member').length === 1, 'three crossings and one column row', r);
  ok(r.filter((x) => x.state === 'none').every((x) => /Sleeve (Ø120|350 × 250)/.test(x.text)), 'each row shows the sleeve the default rule gives', r.map((x) => x.text));
  ok(r.some((x) => /Not cut: structural member/.test(x.text)), 'the column row says Not cut');
  await shot('01-list');
  console.log('== 2. the rules fold');
  await page.click('[data-mep-rules] > summary');
  ok(await page.locator('[data-mep-rule="0.clearance"]').inputValue() === '25' && await page.locator('[data-mep-rule="0.round"]').inputValue() === '10', 'the default row: any, 25 mm, rounded up to 10');
  await shot('02-rules');
  console.log('== 3. Make sleeves with nothing ticked, then tick one and make it');
  await page.click('[data-mep-sleeve-make]'); await page.waitForTimeout(300);
  ok(/Tick the rows/.test(await status()), 'nothing ticked: said so', await status());
  const duct = r.findIndex((x) => /350 × 250/.test(x.text));
  await page.check('[data-mep-open-tick="' + duct + '"]');
  await page.click('[data-mep-sleeve-make]'); await settle();
  let s = await sleeves();
  ok(s.length === 1 && s[0].shape === 'box' && s[0].w === 350 && s[0].h === 250 && s[0].openings === 1, 'the duct has its 350 x 250 sleeve', s);
  r = await rows();
  ok(r.filter((x) => x.state === 'made').length === 1 && r.some((x) => /Sleeve made/.test(x.text)), 'its row reads Sleeve made', r);
  console.log('== 4. Make all like this on a pipe row');
  await page.click('[data-mep-sleeve-like]'); await settle();
  s = await sleeves();
  ok(s.length === 3 && s.filter((x) => x.shape === 'cylinder' && x.d === 120 && x.openings === 1).length === 2, 'both pipe crossings got a Ø120 sleeve (wall and floor)', s);
  r = await rows();
  ok(r.filter((x) => x.state === 'made').length === 3, 'three rows read Sleeve made', r);
  await shot('03-made');
  console.log('== 5. plan, section and 3D show the holes; the saved IFC still opens');
  const edges = await page.evaluate(() => (window.bimcraftPlan.view.scene.symbols || []).filter((x) => x.cutEdge).length);
  ok(edges >= 1, 'the floor plan draws the edge of the hole in the floor (the two wall sleeves are above and below the 1.2 m plan cut)', edges);
  const sec = await run(async ({ imp, ed, W }) => {
    const WS = await imp('wall-section-graphics.js'), CS = await imp('cutters-shape.js'), O = await imp('model-ops.js');
    const L = O.snapshotModel(ed).levels.slice().sort((a, b) => a.elevation - b.elevation), D = WS.sectionModel(W(), L[0].id, 0), dir = [-1, 0], cut = { o: [3000, 0] };
    const area = (l) => Math.abs(l.reduce((s, a, i) => { const b = l[(i + 1) % l.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2e6;
    const south = D.walls.filter((w) => Math.abs(w.a[1]) < 1 && Math.abs(w.b[1]) < 1);   // alone: a joined wall has no exact section of its own
    const all = (cutters) => { const v = CS.cutSectionFaces(WS.wallSectionGraphics({ cuts: south.map((w) => ({ key: w.key, loops: [] })), bounds: null }, south, [], [], { dir, cut }), cutters, cut, dir); return v.cuts.flatMap((c) => c.loops).reduce((s, l) => s + area(l), 0); };
    return { whole: all(new Map()), cut: all(D.cutters) };
  });
  ok(Math.abs(sec.whole - sec.cut - 0.184 * 0.12) < 0.003, 'a section through the pipe loses 184 x 120 of wall (' + (sec.whole - sec.cut).toFixed(4) + ' m2)', sec);
  const re = await run(async ({ imp, ed }) => {
    const { ModelWriter } = await imp('model-write.js'), S = await imp('sleeves-model.js');
    const bytes = ed.save(), text = new TextDecoder().decode(bytes), mid = ed.api.OpenModel(bytes), n = S.readSleeves(new ModelWriter(ed.W, ed.api, mid)).length;
    ed.api.CloseModel(mid);
    return { n, op: /IFCOPENINGELEMENT/.test(text), rel: /IFCRELVOIDSELEMENT/.test(text), tag: /CadCraft_Sleeve/.test(text) };
  });
  ok(re.n === 3 && re.op && re.rel && re.tag, 'the saved IFC opens again with the three sleeves as openings', re);
  await page.click('[data-model-layout="3d"]'); await page.waitForTimeout(1500);
  await page.evaluate(() => { const S = window.bimcraftPlan.state.data, kb = window.bimcraftRes.api.kb(); window.bimcraftVis.pick([kb + S.walls[0].id]); });
  await page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer; v.frameKeys?.([...v.selection]); v.selection.clear?.(); });
  await page.waitForTimeout(1200);
  await shot('04-after');
  await page.click('[data-model-layout="split"]'); await page.waitForTimeout(600);
  console.log('== 6. the pipe moves 200 mm: the sleeves follow');
  const pipeGuid = await run(async ({ imp, W, ed }) => { const M = await imp('mep-model.js'); const p = M.readRuns(W()).find((x) => x.kind === 'pipe'); ed.modelChange(M.changeRun(p.guid, { points: p.points.map((q) => [q[0] + 200, q[1], q[2]]) })); return p.guid; });
  await remesh();
  s = await sleeves();
  ok(s.filter((x) => x.shape === 'cylinder').every((x) => x.x === 3200 && !x.state && x.openings === 1), 'both pipe sleeves are at x 3200 now', s);
  await listIt();
  r = await rows();
  ok(r.filter((x) => x.state === 'made').length === 3, 'the list still reads Sleeve made', r);
  console.log('== 7. the pipe leaves the wall: Run moved: make again');
  await run(async ({ imp, W, ed, arg }) => { const M = await imp('mep-model.js'); ed.modelChange(M.changeRun(arg, { points: [[3200, 1000, 600], [3200, 1500, 600], [3200, 1500, -900]] })); }, pipeGuid);
  await remesh();
  await listIt();
  r = await rows();
  ok(r.some((x) => x.state === 'moved' && /Run moved: make again/.test(x.text)), 'the wall row reads Run moved: make again', r);
  await shot('05-moved');
  await page.click('[data-mep-sleeve-again]'); await settle();
  s = await sleeves();
  ok(s.length === 2 && s.every((x) => !x.state), 'one click: the stale sleeve is gone (the run no longer crosses that wall)', s);
  console.log('== 8. the pipe is deleted: the row offers to remove the sleeve');
  await run(async ({ imp, ed, arg }) => { const M = await imp('mep-model.js'); ed.modelChange(M.removeRuns([arg])); }, pipeGuid);
  await remesh();
  await listIt();
  r = await rows();
  ok(r.some((x) => x.state === 'norun' && /Run deleted/.test(x.text)), 'Run deleted', r);
  await page.click('[data-mep-sleeve-remove]'); await settle();
  s = await sleeves();
  ok(s.length === 1 && s[0].shape === 'box', 'the pipe sleeve is removed, the duct one stays', s);
  console.log('== 9. a rule is saved: the sleeve follows it; Undo');
  await openClash();
  await page.evaluate(() => { document.querySelector('[data-mep-rules]').open = true; });
  await page.fill('[data-mep-rule="0.clearance"]', '50');
  await page.click('[data-mep-rule-save]'); await settle();
  s = await sleeves();
  ok(s[0].w === 400 && s[0].h === 300, '50 mm clearance: 400 x 300', s);
  await page.keyboard.press('Control+z'); await settle();
  s = await sleeves();
  ok(s[0].w === 350, 'one Undo: 350 again', s);
  ok(!/mep\.st\./.test((await page.textContent('[data-mep-struct]')) || ''), 'no raw string keys in the section');

  console.log('== 10. a wash basin with a branch to a tee goes to level 2');
  await twoLevels();
  const basin = await run(async ({ imp, ed, W }) => {
    const O = await imp('model-ops.js'), M = await imp('mep-model.js'), F = await imp('family-ops.js');
    const L = O.snapshotModel(ed).levels.slice().sort((a, b) => a.elevation - b.elevation);
    for (const l of [L[0], L[1]]) ed.modelChange(O.drawWalls({ storey: l.guid, segs: [{ a: [0, 0], b: [6000, 0] }], typeKey: 'int-2x4', height: 3000 }));
    const t = O.snapshotModel(ed).walls[0].t;
    ed.modelChange(F.placeFamily({ storey: L[0].guid, family: 'fam-lavatory', x: 2000, y: -(t / 2) - 450 }));
    const port = M.readFixturePorts(W()).find((p) => p.system === 'san'), [x, y, z] = port.p;
    ed.modelChange(M.placeRun({ storey: L[0].guid, kind: 'pipe', system: 'san', mat: 'pvc', cls: '40', size: '3', points: [[0, y - 1500, z], [6000, y - 1500, z]] }));
    ed.modelChange(M.placeRun({ storey: L[0].guid, kind: 'pipe', system: 'san', mat: 'pvc', cls: '40', size: '1-1/2', points: [port.p, [x, y - 500, z], [x + 700, y - 500, z], [x + 700, y - 1500, z]] }));
    const f = F.readFamilyElements(W())[0];
    return { key: window.bimcraftRes.api.kb() + f.id, l2: L[1].guid, l1: L[0].id };
  });
  await settle();
  const pickBasin = () => page.evaluate(async (g) => { const F = await import('/assets/apps/bimcraft/dev/family-ops.js'), W = await import('/assets/apps/bimcraft/dev/model-write.js'), ed = window.bimcraftLive?.editor || window.bimcraftRes.api.ed(); const f = F.readFamilyElements(new W.ModelWriter(ed.W, ed.api, ed.mid))[0]; window.bimcraftVis.pick([window.bimcraftRes.api.kb() + f.id]); return f.storey; });
  await pickBasin(); await page.waitForTimeout(900);
  ok(await page.locator('[data-relevel-branch]').count() === 1, 'Properties offers With its branch');
  await page.selectOption('[data-relevel-level]', basin.l2);
  await page.check('[data-relevel-branch]');
  ok(await page.locator('[data-relevel-keep]').isDisabled(), 'the heights above the level are kept (the choice is fixed)');
  await shot('06-branch-tick');
  await page.click('[data-relevel-move]'); await settle();
  const said = await status();
  console.log('   status: ' + said);
  ok(/1 item and \d+ run parts moved\. Open end left at .*(Tee|tee).* on Level 1\./.test(said), 'the result line', said);
  await shot('07-moved');
  const after = () => run(async ({ imp, W, ed }) => {
    const M = await imp('mep-model.js'), F = await imp('family-ops.js'), O = await imp('model-ops.js'), C = await imp('mep/connections.js');
    const lv = O.snapshotModel(ed).levels, name = (id) => lv.find((l) => l.id === id)?.name;
    return { basin: name(F.readFamilyElements(W())[0].storey), runs: M.readRuns(W()).map((x) => [x.size, name(x.storey)]), open: C.checkConnections(W()).issues.filter((i) => i.code === 'open-end').map((i) => name(i.storey)), connected: M.readFixturePorts(W()).find((p) => p.system === 'san').connected };
  });
  let a = await after();
  ok(a.basin === 'Level 2' && a.connected && a.runs.some(([z, l]) => z === '1-1/2' && l === 'Level 2') && a.runs.some(([z, l]) => z === '1-1/2' && l === 'Level 1'), 'the basin and its branch are on Level 2; a stub stays in the tee on Level 1', a);
  ok(a.open.includes('Level 1'), 'Check connections lists an open end on Level 1', a.open);
  if (await page.locator('[data-mep-check]').count()) {
    await page.evaluate(() => document.querySelector('[data-mep-check]').click()); await page.waitForTimeout(900);
    const list = await page.evaluate(() => document.querySelector('[data-mep-issues]')?.textContent || '');
    ok(/open|nothing/i.test(list), 'the Check connections list in the page names the open end', list.slice(0, 300));
    await shot('08-check');
    await page.keyboard.press('Escape');
  }
  await page.keyboard.press('Control+z'); await settle();
  a = await after();
  ok(a.basin !== 'Level 2' && a.runs.length === 2 && a.runs.every(([, l]) => l !== 'Level 2'), 'one Undo brings all back', a);
} catch (e) { T.ok(false, 'script error: ' + (e.stack || e).toString().slice(0, 600)); }
await T.finish();
