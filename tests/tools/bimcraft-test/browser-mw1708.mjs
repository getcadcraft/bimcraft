#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1708 (eaves kept on roof types; boards and soffits on mansard, barrel and profile roofs) in the real /lab/bimcraft page: two picked eaves, an outlet clicked on a gutter with a real pointer click,
 *   tools/gpu-remote/run.sh --session mw1708 --lab --timeout 600 -- tools/bimcraft-test/browser-mw1708.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), SHOTS = path.join(REPO, 'tmp/shots/mw1708');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)) + ')' : '')); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); } catch { /* another origin */ } });
const page = await ctx.newPage(), problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429|Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.setDefaultTimeout(90000);
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 }).then(() => page.waitForTimeout(150));
const T = {
  ok, shot, settled,
  newPlan: async () => {
    await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load' });
    await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 }).catch(() => {});
    if (await page.isVisible('[data-empty] [data-new]')) { await page.click('[data-empty] [data-new]'); await page.waitForSelector('dialog.bc-new'); await page.click('[data-new-ok]'); }
    await page.waitForFunction(() => window.bimcraftPlan?.state?.data && window.bimcraftPlan.view, null, { timeout: 90000 });
    await settled(); await page.waitForTimeout(400);
  },
  planClick: async (x, y) => {
    const [px, py] = await page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
    await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); await page.waitForTimeout(60);
  },
  tool: (name) => page.evaluate((n) => { document.querySelector('[data-mtool="' + n + '"]').click(); }, name).then(() => page.waitForTimeout(250)),
  finish: async () => {
    ok(problems.length === 0, 'no console errors or page errors', problems.slice(0, 4));
    console.log(`\n${pass} ok, ${fail} failed`);
    await browser.close();
    process.exit(fail ? 1 : 0);
  },
};
const M = `const S = await import('/assets/apps/bimcraft/dev/model-slabs.js'), W = await import('/assets/apps/bimcraft/dev/model-write.js'), U = await import('/assets/apps/bimcraft/dev/ifc-util.js'), ET = await import('/assets/apps/bimcraft/dev/element-types.js'), O = await import('/assets/apps/bimcraft/dev/model-ops.js'), e = window.bimcraftLive?.editor || window.bimcraftRes.api.ed(), w = new W.ModelWriter(e.W, e.api, e.mid), roofs = S.readDerived(w).roofs;`;
const run = (code, arg) => page.evaluate(`(async (arg) => { ${M} ${code} })(${JSON.stringify(arg ?? null)})`);
const facts = () => run(`return { roofs: roofs.map((r) => ({ overhang: Math.round(r.overhang), rake: r.rake === null ? null : Math.round(r.rake), fascia: Math.round(r.fascia), soffit: r.soffit, typeKey: r.typeKey, edges: r.edges, shape: r.shape?.kind || '', gutters: !!r.gutters })), eaves: ET.elementType('roof', 'roof-generic', w)?.eaves || null, gut: ET.elementType('roof', 'roof-generic', w)?.gutters || null, members: U.ids(e.api, e.mid, 'IFCMEMBER').filter((id) => w.readPset(id, 'CadCraft_Fascia')).length, coverings: U.ids(e.api, e.mid, 'IFCCOVERING').length };`);
const pickRoof = async (i = 0) => { await run(`window.bimcraftVis.pick([window.bimcraftRes.api.kb() + roofs[arg].parts[0]]);`, i); await page.waitForTimeout(700); };
const set = async () => { await T.settled(); await page.waitForTimeout(900); };
const box = (sel) => page.inputValue(sel);
const typeBox = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Enter'); await page.waitForTimeout(250); };
const mm = async (s) => Math.round(await page.evaluate(async (s) => (await import('/assets/apps/bimcraft/dev/model-units.js')).parseLen(s, window.bimcraftPlan.state.units), s));
const walls = async (x0) => { await T.tool('wall'); for (const [x, y] of [[x0, 0], [x0 + 8000, 0], [x0 + 8000, 6000], [x0, 6000], [x0, 0]]) { await T.planClick(x, y); await T.settled(); } await page.keyboard.press('Escape'); await page.waitForTimeout(200); };
const dialogSave = async () => { await page.click('[data-assembly-save]'); await set(); };
const openType = async () => { await pickRoof(0); await page.click('[data-mp-eltype-edit]'); await page.waitForSelector('[data-assembly-eaves]'); };
try {
  await T.newPlan();
  console.log('== a. a gable roof 600 / 300 / fascia 200 / soffit, kept on the type, a new roof of the type');
  await walls(0);
  await T.tool('roof');
  await page.selectOption('[data-model-rfends]', 'gable-short');
  await typeBox('[data-model-rfover]', '600 mm'); await typeBox('[data-model-rfrake]', '300 mm'); await typeBox('[data-model-rffasciah]', '200 mm');
  await shot('01-tool');
  await T.planClick(4000, 3000); await set();
  await T.tool('select'); await pickRoof(0);
  await page.selectOption('[data-mp-eltype="roof"]', 'roof-generic'); await set();
  await pickRoof(0); await page.check('[data-mp-rfgutters]'); await set();
  await pickRoof(0); await page.click('[data-mp-rfguttype]'); await set();
  let f = await facts();
  ok(f.eaves?.overhang === 600 && f.eaves.rake === 300 && f.eaves.fasciaHeight === 200 && f.eaves.soffit === true && !!f.gut, 'Keep on the roof type stored the eaves and the gutters', [f.eaves, f.gut]);
  await page.evaluate(() => window.bimcraftPlan.view.fit({ x0: -2000, y0: -3000, x1: 22000, y1: 9000 })); await page.waitForTimeout(300);
  await walls(12000);
  await T.tool('roof');
  await typeBox('[data-model-rfover]', '100 mm'); await typeBox('[data-model-rfrake]', ''); await typeBox('[data-model-rffasciah]', '50 mm'); await page.uncheck('[data-model-rfsoffit]');
  console.log('== c. a type without eaves leaves the boxes alone');
  await page.selectOption('[data-eltype-new="roof"] >> nth=0', 'roof-timber', { force: true }); await page.waitForTimeout(400);
  ok(Math.abs(await mm(await box('[data-model-rfover]')) - 100) <= 2 && (await box('[data-model-rfrake]')) === '' && Math.abs(await mm(await box('[data-model-rffasciah]')) - 50) <= 2 && !(await page.isChecked('[data-model-rfsoffit]')), 'boxes unchanged', [await box('[data-model-rfover]'), await box('[data-model-rffasciah]')]);
  await page.selectOption('[data-eltype-new="roof"] >> nth=0', 'roof-generic', { force: true }); await page.waitForTimeout(400);
  const filled = [await box('[data-model-rfover]'), await box('[data-model-rfrake]'), await box('[data-model-rffasciah]'), await page.isChecked('[data-model-rfsoffit]')];
  ok(await mm(filled[0]) === 600 && await mm(filled[1]) === 300 && await mm(filled[2]) === 200 && filled[3] === true, 'choosing the type fills Overhang, Gable overhang, Fascia and Soffit', filled);
  await shot('02-tool-filled');
  await T.planClick(16000, 3000); await set();
  f = await facts();
  const r2 = f.roofs[1];
  ok(r2 && r2.typeKey === 'roof-generic' && r2.overhang === 600 && r2.rake === 300 && r2.fascia === 200 && r2.soffit, 'the new roof has the four values', r2);
  const ext = await run(`const R = await import('/assets/apps/bimcraft/dev/res-roof.js'), L = await import('/assets/apps/bimcraft/dev/model-rooms.js'); const A = window.bimcraftRes.api, model = A.host.model();
    const kb = A.kb(), idx = (ids) => { const want = new Set(ids.map((x) => x)); let lo = [1e12, 1e12, 1e12], hi = [-1e12, -1e12, -1e12]; for (const b of model.batches) for (let i = 0; i < b.elems.ids.length; i++) if (want.has(b.elems.ids[i])) for (let v = b.elems.v0[i]; v < b.elems.v0[i] + b.elems.vn[i]; v++) for (let j = 0; j < 3; j++) { const q = b.positions[v * 3 + j]; lo[j] = Math.min(lo[j], q); hi[j] = Math.max(hi[j], q); } return [lo, hi]; };
    const r = roofs[1], walls = O.snapshotModel(e).walls.filter((x) => x.a[0] > 10000).map((x) => x.id), slabs = r.parts.filter((id) => w.api.GetLine(w.mid, id, false).constructor.name.toUpperCase() === 'IFCSLAB'), mem = r.parts.filter((id) => w.readPset(id, 'CadCraft_Fascia'));
    const a = idx(walls), m = idx(mem), s = idx(slabs);
    return { wall: a, fascia: m, slab: s };`);
  const over = [0, 2].map((j) => Math.round(Math.max(ext.wall[0][j] - ext.fascia[0][j], 0) * 1000)).concat([0, 2].map((j) => Math.round((ext.fascia[1][j] - ext.wall[1][j]) * 1000)));
  console.log('   fascia past the walls (viewer x0, z0, x1, z1), mm: ' + JSON.stringify(over));
  ok(over.filter((v) => Math.abs(v - 600) <= 3).length === 2 && over.filter((v) => Math.abs(v - 300) <= 3).length === 2, 'measured on the drawn model: 600 past the eave walls, 300 past the gable walls', over);
  console.log('== b. the type editor to 450, Apply to roofs of this type');
  const wallId = await run(`return O.snapshotModel(e).walls.find((x) => x.a[1] < 1 && x.b[1] < 1 && x.a[0] < 9000 && x.b[0] < 9000).guid;`);
  await run(`const r = roofs[0]; e.modelChange(O.changeDerived([r.guid], { edges: r.edges + ';' + arg + '=p::900', gables: [] }), { label: 'Edge' }); window.bimcraftRes.api.refresh();`, wallId); await set();
  await openType();
  const vals = [await box('[data-eaves-overhang]'), await box('[data-eaves-rake]'), await box('[data-eaves-fascia]'), await box('[data-eaves-soffit]')];
  ok(await mm(vals[0]) === 600 && await mm(vals[1]) === 300 && await mm(vals[2]) === 200 && vals[3] === 'yes', 'the type editor shows the four fields', vals);
  await page.fill('[data-eaves-overhang]', '450 mm'); await shot('03-type-editor'); await dialogSave();
  f = await facts();
  console.log('== d. the editor keeps gutters and eaves');
  ok(Math.abs(f.eaves?.overhang - 450) <= 1 && f.eaves.rake === 300 && f.eaves.fasciaHeight === 200 && f.eaves.soffit && !!f.gut, 'saved from the editor: eaves changed, gutters kept', [f.eaves, f.gut]);
  ok(f.roofs.every((r) => r.overhang === 600), 'saving the type moved no roof', f.roofs.map((r) => r.overhang));
  await pickRoof(1); await page.click('[data-mp-rfapplytype]'); await set();
  const status = await page.evaluate(() => document.querySelector('[data-status], .bc-status, [role="status"]')?.textContent || document.body.innerText.match(/Roofs of type[^\n]*/)?.[0] || '');
  const line = await page.evaluate(() => document.body.innerText.match(/Roofs of type[^\n]*/)?.[0] || '');
  console.log('   status: ' + JSON.stringify(line || status));
  f = await facts();
  ok(f.roofs.every((r) => r.overhang === 450) && /=p::900/.test(f.roofs[0].edges), 'both roofs follow; the edge with its own overhang is kept', f.roofs);
  ok(/changed: 2\./.test(line) && /own overhang: 1\./.test(line), 'the count line says 2 roofs changed and 1 edge kept', line);
  await shot('04-applied');
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await set();
  f = await facts();
  ok(f.roofs.every((r) => r.overhang === 600), 'one Undo restores both', f.roofs.map((r) => r.overhang));
  await page.evaluate(() => { const s = document.querySelector('[data-msched-kind]'); if (s) { s.value = 'rooftypes'; s.dispatchEvent(new Event('change', { bubbles: true })); } }); await page.waitForTimeout(700);
  const sched = await page.evaluate(() => [...document.querySelectorAll('tr')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()).filter((t) => /Generic|Gable overhang/i.test(t)).slice(0, 4));
  console.log('   schedule: ' + JSON.stringify(sched));
  ok(sched.some((t) => /1'-5 11\/16"/.test(t) && /11 13\/16"/.test(t) && /7 7\/8"/.test(t) && / Yes 2$/.test(t)), 'the Roof types schedule shows the eaves', sched);
  await shot('05-schedule');
  console.log('== e. mansard, barrel and profile roofs');
  for (const [shape, eaves] of [['mansard', 4], ['barrel', 2]]) {
    await T.newPlan(); await walls(0); await T.tool('roof');
    await page.selectOption('[data-model-rfshape]', shape); await page.waitForTimeout(300);
    await typeBox('[data-model-rfover]', '600 mm'); await typeBox('[data-model-rffasciah]', '200 mm'); await page.check('[data-model-rfsoffit]');
    await T.planClick(4000, 3000); await set();
    await shapeChecks(shape, eaves);
  }
  await T.newPlan(); await walls(0);
  await run(`window.bimcraftRes.api.commit(O.placeRoof({ storey: window.bimcraftPlan.state.data.levels[0].guid, seed: [4000, 3000], overhang: 600, fascia: 200, soffit: true, shape: { kind: 'profile', section: [[0, 0], [0.5, 1500], [1, 0]], width: 6000 } }), { label: 'Roof' });`); await set();
  await shapeChecks('profile', 2);
} catch (err) { T.ok(false, 'script error: ' + (err.stack || err).toString().slice(0, 500)); await shot('99-error').catch(() => {}); }
await T.finish();

async function shapeChecks(shape, eaves) {
  const geo = () => run(`const R = await import('/assets/apps/bimcraft/dev/res-roof.js'); const r = roofs[0]; const mem = r.parts.filter((id) => w.readPset(id, 'CadCraft_Fascia')), cov = r.parts.filter((id) => w.api.GetLine(w.mid, id, false).constructor.name.toUpperCase() === 'IFCCOVERING');
    const items = (id) => w.api.GetLine(w.mid, w.api.GetLine(w.mid, w.api.GetLine(w.mid, id, false).Representation.value, false).Representations[0].value, false).Items.length;
    const model = window.bimcraftRes.api.host.model(), drawn = [...mem, ...cov].filter((id) => model.batches.some((b) => b.elems.ids.includes(id))).length;
    return { shape: r.shape?.kind, boards: mem.length ? items(mem[0]) : 0, soffits: cov.length ? items(cov[0]) : 0, mem: mem.length, cov: cov.length, drawn };`);
  let g = await geo();
  ok(g.shape === shape && g.boards === eaves && g.soffits === eaves && g.mem === 1 && g.cov === 1, shape + ': a board and a soffit on every eave (member and covering in the file)', g);
  ok(g.drawn === 2, shape + ': both are drawn in the model the 3D view shows', g);
  await page.click('[data-model-layout="3d"]').catch(() => {}); await page.waitForTimeout(1500); await shot('06-' + shape + '-3d');
  await page.click('[data-model-layout="plan"]').catch(() => {}); await page.waitForTimeout(600);
  const sec = await run(`const V = await import('/assets/apps/bimcraft/dev/res-views.js'), P = await import('/assets/apps/bimcraft/dev/model-plan.js'); const A = window.bimcraftRes.api, model = A.host.model(), ifc = A.host.ifc();
    const Mx = P.viewerToPlan(ifc.api.GetCoordinationMatrix(model.modelID), w.storeyWorld(A.S.data.levels[0].id)), kb = A.kb();
    const r = roofs[0], keys = (f) => new Set(r.parts.filter(f).map((id) => kb + id));
    const mem = keys((id) => w.readPset(id, 'CadCraft_Fascia')), cov = keys((id) => w.api.GetLine(w.mid, id, false).constructor.name.toUpperCase() === 'IFCCOVERING');
    const els = V.modelTriangles(model, Mx, {}), out = [];
    for (const d of [[1, 0], [0, 1]]) { const v = V.projectView(els, { dir: d, cut: { o: [4000, 3000] } }), cuts = v.cuts.map((c) => c.key); out.push({ board: cuts.filter((k) => mem.has(k)).length, soffit: cuts.filter((k) => cov.has(k)).length }); }
    return out;`);
  ok(sec.some((s) => s.board > 0 && s.soffit > 0), shape + ': a section cuts the board and the soffit', sec);
  const re = await run(`const I = await import('/assets/apps/bimcraft/dev/ifc-edit.js'), IM = await import('/assets/apps/bimcraft/dev/ifc-model.js'); const bytes = e.save(); const txt = new TextDecoder().decode(bytes); return { member: (txt.match(/IFCMEMBER\\(/g) || []).length, covering: (txt.match(/IFCCOVERING\\(/g) || []).length };`);
  ok(re.member >= 1 && re.covering >= 1, shape + ': the saved IFC has the IfcMember and the IfcCovering', re);
  await T.tool('select'); await pickRoof(0);
  await run(`e.modelChange(O.changeDerived([roofs[0].guid], { fascia: 0, soffit: false }), { label: 'Off' }); window.bimcraftRes.api.refresh();`); await set();
  g = await geo();
  ok(g.mem === 0 && g.cov === 0, shape + ': off takes both away', g);
}
