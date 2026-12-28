#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. */
/**
 * browser-beam-blockouts.mjs — blockouts (box openings through a beam) in the real page, /lab/bimcraft: a double tee beam with a
 * column through one stem, Properties Add / fields / Remove, the dashed plan outline, the clash check, volume and schedule,
 * copies, delete, IFC reopen, curved and sloped refused, cut back at columns. The model is made with the app's own operations.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1227 --lab --timeout 600 -- tools/bimcraft-test/browser-beam-blockouts.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, machine, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'tmp/mw1227');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== '' ? ' — ' + JSON.stringify(x).slice(0, 500) : '')); } };
const issues = [];
const browser = await launch({ webgl: true, args: ['--ignore-gpu-blocklist'] });
let page, APPDIR = '';
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');

/** Run an operation of the app: body is the source of (M, S) → op, S = { levels, beams }. */
async function commit(body) {
  APPDIR ||= await page.evaluate(() => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /bimcraft\/dev\/struct-ui\.js/.test(n)); return url.slice(0, url.lastIndexOf('/') + 1); });
  await page.evaluate(async ([src, dir]) => {
    const load = (f) => import(dir + f);
    const M = { BM: await load('model-beams.js'), MC: await load('model-columns.js'), SM: await load('sweeps-model.js'), PC: await load('precast-shapes.js'), X: await load('model-xform.js'), CL: await load('copy-to-levels.js') };
    const A = window.bimcraftStructure.api;
    await A.commit((0, eval)('(' + src + ')')(M, { levels: window.bimcraftPlan.state.data.levels, beams: window.bimcraftStructure.state.beams, }), { label: 'test', verb: 'test' });
  }, [body, APPDIR]);
  await settled();
}
const beams = () => page.evaluate(() => window.bimcraftStructure.state.beams.map((b) => ({ id: b.id, guid: b.guid, storey: b.storey, a: b.a, width: b.width, depth: b.depth, pieces: b.pieces.length, holes: b.blockouts })));
const select = async (guid) => {
  await page.click('[data-mtool="select"]'); await settled();
  await page.evaluate((g) => { const A = window.bimcraftStructure.api, b = window.bimcraftStructure.state.beams.find((x) => x.guid === g); A.host.select([]); A.host.select([A.kb() + b.id]); }, guid);
  await page.waitForSelector('[data-mp-blockoutadd]', { timeout: 20000 });
};
const text = (sel) => page.$eval(sel, (e) => e.textContent.trim()).catch(() => '');
const typeField = async (name, v, n = 0) => { const sel = `[data-mp-blockout${name}][data-mp-blockoutn="${n}"]`; await page.fill(sel, v); await page.press(sel, 'Enter'); await settled(); };
const ifcText = () => page.evaluate(() => new TextDecoder().decode(window.bimcraftStructure.api.ed().save()));
const openings = async () => (await ifcText()).split('\n').filter((l) => /=\s*IFCOPENINGELEMENT\(/.test(l)).length;
const undo = async (redo = false) => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press(redo ? 'Control+Y' : 'Control+Z'); await page.waitForTimeout(500); await settled(); };
/** The clash check, beams against columns → the rows listed. */
async function clash() {
  await page.click('[data-mtool="select"]'); await settled();
  await page.$eval('[data-clash-details]', (d) => { d.open = true; d.dispatchEvent(new Event('toggle')); });
  await page.waitForSelector('[data-clash-a]', { state: 'attached', timeout: 60000 });
  await page.waitForTimeout(500);
  await page.selectOption('[data-clash-a]', 'cls:IfcBeam'); await page.selectOption('[data-clash-b]', 'cls:IfcColumn');
  await page.evaluate(() => { document.querySelector('[data-status]').textContent = ''; });
  await page.click('[data-clash-run]');
  await page.waitForFunction(() => /clash/i.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForTimeout(600);
  const rows = await page.$$eval('[data-clash-row]', (r) => r.map((x) => x.textContent.trim()));
  return { rows: rows.length, status: await status(), first: rows[0] || '' };
}
const volumeRow = async (guid) => { await select(guid); return text('[data-mp-beamvolume]'); };
const schedule = async () => { await page.selectOption('[data-msched-kind]', 'beams'); await page.waitForTimeout(500); return page.$$eval('[data-msched] tbody tr', (trs) => trs.map((tr) => [...tr.children].map((td) => td.textContent))); };
const planRects = (guid) => page.evaluate((g) => { const A = window.bimcraftStructure.api, b = window.bimcraftStructure.state.beams.find((x) => x.guid === g); const s = window.bimcraftPlan.view.scene.symbols.filter((x) => x.key === A.kb() + b.id); return { dashed: s.reduce((n, x) => n + x.dashed.length, 0), pieces: b.pieces.length }; }, guid);

try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* */ } performance.setResourceTimingBufferSize(5000); });
  page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) issues.push('console: ' + m.text()); });
  page.on('pageerror', (e) => issues.push('pageerror: ' + e.message));
  console.log('machine: ' + await machine(page).catch(() => '?'));
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 120000 });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Blockouts'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(400);

  console.log('== 1. a double tee beam with a column through one stem');
  await commit(`(M) => M.SM.saveProfilesOp([{ ...M.PC.precastProfile('doubletee', { width: 2400, depth: 600, flange: 50, stemfoot: 120, stemtop: 200, spacing: 1200 }, 'Double tee'), id: 'dt1' }])`);
  await commit(`(M, S) => M.BM.placeBeams({ storey: S.levels[0].guid, segs: [{ a: [0, 0], b: [12000, 0] }], shape: 'profile', profileId: 'dt1', material: 'concrete' })`);
  await commit(`(M, S) => M.MC.placeColumns({ storey: S.levels[0].guid, points: [[6000, 600]], width: 300, depth: 300, topLevel: S.levels[1].guid })`);
  await page.evaluate(() => window.bimcraftStructure.api.fitPlan()); await page.waitForTimeout(500);
  let B = await beams();
  const G = B[0].guid;
  ok(B.length === 1 && B[0].width === 2400 && B[0].depth === 600, 'the beam is 2400 x 600', B);
  await select(G);
  ok(await page.inputValue('[data-mp-beamcuts]') === 'on', 'cut beams back at columns is on, as in a new building');
  let c = await clash();
  console.log('    reports: ' + c.status + ' | ' + c.first);
  ok(c.rows === 1, 'the clash check lists the column against the beam', c);
  const v0 = await volumeRow(G);
  ok(v0 === '3.552 m³', 'Properties volume 3.552 m³', v0);
  const s0 = await schedule();
  console.log('    schedule: ' + JSON.stringify(s0));

  console.log('== 2. Properties: Blockouts, Add');
  await select(G);
  await page.click('[data-mp-blockoutadd]'); await settled();
  await typeField('along', '6000 mm'); await typeField('length', '400 mm'); await typeField('width', '400 mm'); await typeField('across', '600 mm');
  ok(await page.inputValue('[data-mp-blockoutmode]') === 'through', 'Depth is Through');
  B = await beams();
  ok(B[0].holes.length === 1 && B[0].holes[0].along === 6000 && B[0].holes[0].across === 600 && B[0].holes[0].width === 400, 'one blockout as typed', B[0].holes);
  ok(await openings() === 1, 'one IfcOpeningElement');
  const pr = await planRects(G);
  ok(pr.dashed === pr.pieces * 4 + 4, 'the plan has a dashed rectangle for it', pr);
  await shot('01-plan-blockout');

  console.log('== 3. clash');
  c = await clash();
  ok(c.rows === 0, 'the column is no longer listed', c);
  await select(G); await typeField('along', '7000 mm');
  c = await clash();
  ok(c.rows === 1, 'moved 1 m along: the clash is back', c);
  await select(G);
  await page.click('[data-model-layout="3d"]').catch(() => {}); await page.waitForTimeout(2500);
  await page.$eval('[data-mp-blockoutadd]', (e) => e.scrollIntoView({ block: 'start' }));
  await shot('04-3d-moved');
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(500);
  await select(G); await typeField('along', '6000 mm');

  console.log('== 4. volume');
  const v1 = await volumeRow(G);
  ok(v1 === '3.509 m³', 'Properties volume 3.509 m³', v1);
  const s1 = await schedule();
  ok(s0[0][4] === '3.55 m³' && s1[0][4] === '3.51 m³', 'the Beams schedule 3.55 → 3.51 m³', [s0[0], s1[0]]);
  await select(G); await typeField('width', '5000 mm'); await typeField('across', '0 mm');
  const big = await text('[data-mp-beamvolume]');
  ok(big === '3.434 m³', 'a box wider than the section takes only the section (3.552 - 0.296 x 0.4 = 3.434)', big);
  await undo(); await undo();
  await select(G);

  console.log('== 5. a depth, a size change, remove, undo and redo');
  await page.selectOption('[data-mp-blockoutmode]', 'typed'); await settled();
  await select(G); await typeField('depth', '100 mm');
  ok(await text('[data-mp-beamvolume]') !== v1, 'a typed depth from the top changes the volume', await text('[data-mp-beamvolume]'));
  await page.selectOption('[data-mp-blockoutmode]', 'through'); await settled();
  await commit(`(M) => M.SM.saveProfilesOp([{ ...M.PC.precastProfile('doubletee', { width: 2400, depth: 700, flange: 50, stemfoot: 120, stemtop: 200, spacing: 1200 }, 'Double tee'), id: 'dt1' }])`);
  B = await beams();
  ok(B[0].depth === 700 && await openings() === 1, 'a deeper section: the beam and its hole are made again', B[0]);
  c = await clash();
  ok(c.rows === 0, 'and the column still passes through', c);
  await undo(); await undo(); await select(G);   // the clash run keeps its record as a step of its own
  ok((await beams())[0].depth === 600, 'undo takes the deeper section back', (await beams())[0].depth);
  await page.click('[data-mp-blockoutremove]'); await settled();
  ok((await beams())[0].holes.length === 0 && await openings() === 0, 'Remove: no blockout, no opening');
  await select(G);
  ok(await text('[data-mp-beamvolume]') === v0, 'the beam is whole again', await text('[data-mp-beamvolume]'));
  await undo();
  ok((await beams())[0].holes.length === 1 && await openings() === 1, 'undo brings it back');
  await undo(true);
  ok((await beams())[0].holes.length === 0, 'redo removes it');
  await undo();

  console.log('== 8. refusals');
  await select(G); await typeField('across', '3000 mm');
  ok(/outside/.test(await status()) && (await beams())[0].holes[0].across === 600, 'outside the section: refused in words', await status());
  await select(G); await typeField('along', '20000 mm');
  ok(/beyond the ends/.test(await status()) && (await beams())[0].holes[0].along === 6000, 'beyond the ends: refused in words', await status());
  await commit(`(M, S) => M.BM.placeBeams({ storey: S.levels[0].guid, segs: [{ a: [0, 8000], b: [8000, 8000], bulge: 0.2 }] })`);
  await commit(`(M, S) => M.BM.placeBeams({ storey: S.levels[0].guid, segs: [{ a: [0, 12000], b: [8000, 12000] }], endRise: 300 })`);
  for (const [i, word] of [[1, 'curved'], [2, 'sloped']]) {
    await select((await beams())[i].guid);
    const why = await text('[data-mp-blockoutwhy]');
    ok(await page.isDisabled('[data-mp-blockoutadd]') && why.includes(word), word + ' beam: Add is disabled with the reason', why);
  }

  console.log('== 9. cut back at a column only without a blockout');
  await commit(`(M, S) => M.BM.placeBeams({ storey: S.levels[0].guid, segs: [{ a: [0, -4000], b: [12000, -4000] }], width: 600, depth: 500 })`);
  await commit(`(M, S) => M.MC.placeColumns({ storey: S.levels[0].guid, points: [[6000, -4000]], width: 300, depth: 300, topLevel: S.levels[1].guid })`);
  const R = (await beams())[3];
  ok(R.pieces === 2, 'without a blockout the beam is cut back as before', R);
  await select(R.guid); await page.click('[data-mp-blockoutadd]'); await settled();
  let now = (await beams()).find((x) => x.guid === R.guid);
  ok(now.holes.length === 1 && now.pieces === 1, 'with a blockout round the column it is not sliced', now);
  await select(R.guid); await page.click('[data-mp-blockoutremove]'); await settled();
  now = (await beams()).find((x) => x.guid === R.guid);
  ok(now.pieces === 2, 'removed: cut back again', now);

  console.log('== 6. copy, mirror, copy to a level');
  await commit(`(M, S) => M.X.xformElements([${JSON.stringify(G)}], { pt: (p) => [p[0], p[1] - 8000], ang: (a) => a }, { copy: true })`);
  await commit(`(M, S) => M.X.xformElements([${JSON.stringify(G)}], { pt: (p) => [p[0], 20000 - p[1]], ang: (a) => -a, flip: true }, { copy: true })`);
  await commit(`(M, S) => M.CL.copyToLevels({ beams: [${JSON.stringify(G)}], levels: [S.levels[1].guid] })`);
  B = await beams();
  const holed = B.filter((x) => x.holes.length);
  ok(holed.length === 4 && holed.map((x) => x.holes[0].across).sort().join() === '-600,600,600,600', 'the copy, the mirrored copy (across flipped) and the level copy have it', holed.map((x) => [x.storey, x.holes[0].across]));
  ok(await openings() === 4, 'four openings', await openings());
  await shot('02-copies');

  console.log('== 7. save as IFC and reopen');
  const file = await ifcText(), tmp = path.join(OUT, 'blockouts.ifc');
  ok(/IFCRELVOIDSELEMENT\(/.test(file), 'the file has the voiding relations');
  fs.writeFileSync(tmp, file);
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', tmp);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  await page.click('[data-model-layout="plan"]').catch(() => {}); await page.waitForTimeout(800);
  if (!(await page.isVisible('[data-mtool="select"]'))) { await page.click('[data-model-toggle]').catch(() => {}); }
  await page.waitForFunction(() => window.bimcraftStructure?.state.beams.length > 0, null, { timeout: 60000 }).catch(() => {});
  B = await beams();
  ok(B.filter((x) => x.holes.length).length === 4 && await openings() === 4, 'reopened: the four beams keep their blockouts', B.map((x) => x.holes.length));
  await shot('03-reopened');

  console.log('== hollow-core plank and steel sections: the drawn volume loses what the file says');
  const drawn = (guid) => page.evaluate(async ([g, dir]) => {
    const { ModelWriter } = await import(dir + 'model-write.js'), { volumeOf } = await import(dir + 'cutters-model.js'), BM = await import(dir + 'model-beams.js');
    const ed = window.bimcraftStructure.api.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), b = BM.readBeams(w).find((x) => x.guid === g);
    return { drawn: volumeOf(w, b.id), removed: BM.blockoutVolume(w, b) / 1e9 };
  }, [guid, APPDIR]);
  // the list is saved whole: the double tee is in use, so it goes with it
  await commit(`(M) => M.SM.saveProfilesOp([{ ...M.PC.precastProfile('doubletee', { width: 2400, depth: 600, flange: 50, stemfoot: 120, stemtop: 200, spacing: 1200 }, 'Double tee'), id: 'dt1' }, { ...M.PC.precastProfile('hollowcore', M.PC.precastStart('hollowcore'), 'Plank'), id: 'hc1' }])`);
  let k = 0;
  for (const [name, spec, wide] of [['hollow-core plank', "shape: 'profile', profileId: 'hc1', material: 'concrete'", 420], ['IPE300', "shape: 'steel', section: 'IPE300', material: 'steel'", 100]]) {
    const y = 30000 + 4000 * k++;
    await commit(`(M, S) => M.BM.placeBeams({ storey: S.levels[0].guid, segs: [{ a: [0, ${y}], b: [6000, ${y}] }], ${spec} })`);
    const made = (await beams()).find((x) => Math.abs(x.a[1] - y) < 1);
    if (!made) { ok(false, name + ': placed', { status: await status(), beams: (await beams()).map((x) => x.a) }); continue; }
    const g = made.guid;
    const whole = await drawn(g);
    await commit(`(M) => M.BM.changeBeam(${JSON.stringify(g)}, { blockouts: [{ along: 3000, length: 500, width: ${wide}, depth: 0, across: 0, down: 0 }] })`);
    const cut = await drawn(g), lost = whole.drawn - cut.drawn;
    if (name === 'IPE300') ok(cut.removed > 0 && Math.abs(lost - cut.removed) < Math.max(2e-5, cut.removed * 0.03), name + ': drawn ' + lost.toFixed(5) + ' m3 less, figured ' + cut.removed.toFixed(5), { whole, cut });
    else {   // the drawn faces of a hole through a section with cores are not all closed (the app's own boolean): the figure is checked by hand
      const hand = 0.5 * (0.42 * 0.2 - 2 * Math.PI * 0.075 ** 2);   // 420 x 200 less two 150 cores
      ok(lost > 0 && Math.abs(cut.removed - hand) < 2e-6, name + ': figured ' + cut.removed.toFixed(5) + ' m3, by hand ' + hand.toFixed(5) + ' (drawn mesh ' + lost.toFixed(5) + ' less)', { whole, cut });
    }
  }

  console.log('== delete');
  await commit(`(M, S) => M.BM.removeBeams(S.beams.map((b) => b.guid))`);
  const left = await ifcText();
  fs.writeFileSync(tmp, left);
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', tmp);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  ok(!/=\s*IFCOPENINGELEMENT\(/.test(left) && !/=\s*IFCRELVOIDSELEMENT\(/.test(left), 'beams deleted, saved and reopened: no opening element left');
  ok(!issues.length, 'no console or page errors', issues.slice(0, 5));
} catch (e) {
  fail++; console.log('  FAIL stopped: ' + e.message.split('\n')[0]);
  console.log('    errors: ' + issues.slice(0, 5).join(' | '));
  await shot('99-stopped').catch(() => {});
} finally { await browser.close(); }
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
