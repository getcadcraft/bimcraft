#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-frame-aster.mjs — "Code_Aster case (.zip)" on the Analysis tab, in /lab/bimcraft:
 *   1. a file of analytical records (the acceptance frame: two bays, two storeys, slab as plates, spring, moment release, three cases, two
 *      combinations): the zip downloads, the mesh reads back with the right counts, the report window names what was written
 *   2. a two-bay frame with a slab drawn in the app: exported, written into the IFC, saved, reopened, exported again: the same case but names
 *   flock -w 1500 … tools/gpu-remote/run.sh --session mw1362 --lab --timeout 600 -- tools/bimcraft-test/browser-frame-aster.mjs
 */
// gpu-with: tools/bimcraft-test/fixtures/aster tools/frame
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x ? ' — ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); } };
const OUT = path.join(ROOT, 'tmp/mw1362');
fs.mkdirSync(OUT, { recursive: true });

/** A zip of stored (not compressed) entries: name → text. */
function unzip(buf) {
  const out = new Map();
  let p = buf.length - 22;
  while (p >= 0 && buf.readUInt32LE(p) !== 0x06054b50) p--;
  let q = buf.readUInt32LE(p + 16);
  for (let k = 0; k < buf.readUInt16LE(p + 10); k++) {
    const method = buf.readUInt16LE(q + 10), size = buf.readUInt32LE(q + 20), nl = buf.readUInt16LE(q + 28), el = buf.readUInt16LE(q + 30), cl = buf.readUInt16LE(q + 32), at = buf.readUInt32LE(q + 42);
    const name = buf.toString('utf8', q + 46, q + 46 + nl);
    const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28);
    out.set(name, method === 0 ? buf.toString('utf8', start, start + size) : null);
    q += 46 + nl + el + cl;
  }
  return out;
}
function mesh(text) {
  const nodes = new Map(), elements = new Map(), groups = new Map();
  let block = null, g = null;
  for (const raw of text.split('\n')) {
    const s = raw.trim(), t = s.split(/\s+/);
    if (!s || s === '%') continue;
    if (s === 'FINSF') { block = null; continue; }
    if (s === 'FIN') break;
    if (!block) { block = s; g = null; continue; }
    if (block === 'COOR_3D') nodes.set(t[0], t.slice(1).map(Number));
    else if (block.startsWith('GROUP_')) { if (!g) { g = block + ':' + t[0]; groups.set(g, []); } else groups.get(g).push(...t); }
    else if (block !== 'TITRE') elements.set(t[0], { type: block, nodes: t.slice(1) });
  }
  return { nodes, elements, groups };
}
const count = (m, type) => [...m.elements.values()].filter((e) => e.type === type).length;
function checkZip(file, label) {
  const z = unzip(fs.readFileSync(file));
  const names = [...z.keys()];
  const get = (ext) => z.get(names.find((n) => n.endsWith(ext)));
  ok(names.length === 4 && ['.comm', '.mail', '.export', 'README.txt'].every((e) => names.some((n) => n.endsWith(e))), label + ': the zip holds the four files', names);
  const comm = get('.comm'), mail = get('.mail'), m = mesh(mail);
  const missing = [];
  for (const r of comm.matchAll(/GROUP_(MA|NO)=(\([^)]*\)|'[^']*')/g)) for (const q of r[2].matchAll(/'([^']*)'/g)) if (!m.groups.has('GROUP_' + r[1] + ':' + q[1])) missing.push(q[1]);
  ok(!missing.length, label + ': every group the commands name is in the mesh', missing);
  let depth = 0;
  for (const ch of comm.replace(/^#.*$/gm, '').replace(/'[^']*'/g, '')) depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
  ok(depth === 0, label + ': brackets balance');
  ok(mail.split('\n').every((l) => l.length < 80) && [...comm.matchAll(/^([A-Za-z]\w*) = /gm)].every((r) => r[1].length <= 8), label + ': short lines and concept names');
  return { names, comm, mail, m, readme: get('README.txt') };
}

const browser = await launch({ webgl: true });
const issues = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, acceptDownloads: true });
  await ctx.addCookies(labCookie());
  const watch = (pg) => {
    pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) issues.push('console: ' + m.text()); });
    pg.on('pageerror', (e) => issues.push('pageerror: ' + e.message));
  };
  const open = async (file) => {
    const pg = await ctx.newPage();
    watch(pg);
    await pg.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 120000 });
    await pg.setInputFiles('[data-file]', file);
    await pg.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
    await pg.click('[data-rtab="analysis"]');
    await pg.waitForSelector('[data-fa-aster]', { timeout: 30000 });
    return pg;
  };
  const exportCase = async (pg, label) => {
    const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 60000 }), pg.click('[data-fa-aster]')]);
    const file = path.join(OUT, label + '.zip');
    await dl.saveAs(file);
    await pg.waitForSelector('dialog[data-aster-report][open]', { timeout: 10000 });
    const text = await pg.$eval('dialog[data-aster-report]', (e) => e.innerText);
    await pg.screenshot({ path: path.join(OUT, label + '-report.png') });
    await pg.click('[data-aster-close]');
    ok(!(await pg.$('dialog[data-aster-report]')), label + ': the report window closes');
    return { file, zipName: dl.suggestedFilename(), text };
  };

  console.log('== the acceptance frame, from analytical records');
  const page = await open(path.join(ROOT, 'tools/bimcraft-test/fixtures/aster/accept.ifc'));
  console.log('  machine:', await machine(page));
  const a = await exportCase(page, 'accept');
  console.log('  report:', a.text.replace(/\s+/g, ' '), '|', a.zipName);
  ok(/-code-aster\.zip$/.test(a.zipName), 'the zip is named for the case', a.zipName);
  const A = checkZip(a.file, 'accept');
  ok(count(A.m, 'SEG2') === 30 - 4 || count(A.m, 'SEG2') >= 26, 'accept: the beams are in the mesh', String(count(A.m, 'SEG2')));
  ok(count(A.m, 'QUAD4') === 2 && count(A.m, 'POI1') === 1, 'accept: two plates and one spring point', [count(A.m, 'QUAD4'), count(A.m, 'POI1')]);
  ok((A.comm.match(/= MECA_STATIQUE\(/g) || []).length === 5, 'accept: one static run for each of 3 cases and 2 combinations');
  ok(/PESANTEUR/.test(A.comm) && /FORCE_POUTRE/.test(A.comm) && /FORCE_NODALE/.test(A.comm) && /LIAISON_DDL/.test(A.comm) && /K_TR_D_N/.test(A.comm), 'accept: self weight, beam load, node load, release and spring');
  ok(/NOT been run/.test(A.readme) && /has not been run/.test(a.text), 'accept: README and window say it was not run');
  await page.close();

  console.log('== a two-bay frame with a slab, drawn and loaded in the app');
  const app = await ctx.newPage();
  watch(app);
  await app.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 120000 });
  console.log('  machine:', await machine(app));
  await app.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('bimcraft.walls'); } catch (e) { /* none */ } });
  await app.reload({ waitUntil: 'networkidle', timeout: 120000 });
  const quiet = () => app.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
  const settled = async () => { await quiet(); await app.waitForTimeout(350); await quiet(); };
  const planClick = async (x, y) => { const [px, py] = await app.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]); await app.mouse.move(px, py, { steps: 2 }); await app.mouse.click(px, py); };
  const tool = async (name) => { if (!(await app.isVisible(`[data-mtool="${name}"]`))) await app.click('[data-res-tools] > summary'); await app.click(`[data-mtool="${name}"]`); await settled(); };
  const setField = async (sel, v) => { await app.fill(sel, v); await app.press(sel, 'Enter'); await settled(); };
  const fit = async () => { await app.evaluate(() => { const pv = window.bimcraftPlan.view; pv.fit({ x0: -2500, y0: -2500, x1: 14500, y1: 7500 }); pv.render(); }); await app.waitForTimeout(250); };
  await app.click('[data-empty] [data-new]');
  await app.waitForSelector('dialog.bc-new');
  await app.fill('[data-new-name]', 'Two bays'); await app.fill('[data-new-levels]', '2'); await app.fill('[data-new-height]', '3000 mm');
  await app.click('[data-new-ok]');
  await app.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await app.click('[data-model-layout="plan"]'); await app.waitForTimeout(300);
  await tool('grid');
  await app.click('[data-grid-place]'); await app.waitForSelector('[data-grid-dialog]');
  await app.fill('[data-gp-nu]', '3'); await app.fill('[data-gp-su]', '6000 mm'); await app.fill('[data-gp-nv]', '2'); await app.fill('[data-gp-sv]', '5000 mm');
  await app.click('[data-gp-ok]'); await planClick(0, 0); await settled(); await fit();
  await tool('column');
  await setField('[data-col-width]', '300 mm'); await setField('[data-col-depth]', '300 mm');
  await app.click('[data-col-grid]'); await settled();
  await tool('beam');
  await setField('[data-beam-width]', '300 mm'); await setField('[data-beam-depth]', '500 mm');
  for (const [a, b] of [[[0, 0], [6000, 0]], [[6000, 0], [12000, 0]], [[0, 5000], [6000, 5000]], [[6000, 5000], [12000, 5000]], [[0, 0], [0, 5000]], [[6000, 0], [6000, 5000]], [[12000, 0], [12000, 5000]]]) { await planClick(...a); await planClick(...b); await settled(); }
  // the slab, on the upper level, its middle at the beams' axis
  await app.selectOption('[data-model-level]', { label: 'Level 2' }); await settled(); await fit();
  await tool('floor');
  // the Floor tool's outline drawing (reached through its third choice), then a plain floor
  await app.selectOption('[data-model-flmode="floor"]', 'area'); await app.waitForTimeout(300);
  await app.selectOption('[data-fl-use]', 'floor'); await app.waitForTimeout(300);
  await setField('[data-fl-thick]', '200 mm'); await setField('[data-fl-top]', '-150 mm');
  for (const p of [[0, 0], [12000, 0], [12000, 5000], [0, 5000], [0, 0]]) await planClick(...p);
  await settled(); await app.waitForTimeout(800);
  const slabs = await app.evaluate(() => (new TextDecoder().decode(window.bimcraftStructure.api.ed().save()).match(/=IFCSLAB\(/g) || []).length);
  ok(slabs === 1, 'columns, beams and one slab drawn', slabs);
  await app.click('[data-rtab="analysis"]');
  await app.waitForSelector('[data-fa-am]', { timeout: 30000 });
  ok(!(await app.$('[data-am-source]')), 'a model without records asks nothing');
  const counts = await app.$eval('[data-fa-am-counts]', (e) => e.textContent);
  console.log('  model:', counts);
  // typed loads: a line load on the first beam (Dead), a point load (Live), a pressure on every slab, a 1.2 / 1.6 combination
  const beams = await app.evaluate(() => window.bimcraftStructure.state.beams.map((b) => b.id));
  const selectBeam = async (id) => { await app.evaluate((id) => { const api = window.bimcraftStructure.api; api.host.select([api.kb() + id]); }, id); await app.waitForSelector('[data-fa-load-add]:not([disabled])', { timeout: 20000 }); };
  const load = async (caseId, kind, value, extra = {}) => {
    await app.selectOption('[data-fa-load="kind"]', kind); await app.waitForTimeout(150);
    await app.selectOption('[data-fa-load="case"]', caseId);
    await app.fill('[data-fa-load="value"]', value);
    for (const [k, v] of Object.entries(extra)) await app.fill(`[data-fa-load="${k}"]`, v);
    await app.click('[data-fa-load-add]'); await app.waitForTimeout(400);
  };
  await selectBeam(beams[0]); await load('D', 'udl', '8');
  await selectBeam(beams[1]); await load('L', 'point', '20', { a: '2000' });
  await app.selectOption('[data-fa-load="case"]', 'L');
  await app.fill('[data-fa-floor-value]', '3'); await app.click('[data-fa-floor-add]'); await app.waitForTimeout(400);
  await app.click('[data-fa-combo-add]'); await app.waitForTimeout(400);
  const factor = async (col, v) => { const inputs = await app.$$('[data-fa-combos] tbody tr:last-child input.fa-factor'); await inputs[col].fill(v); await inputs[col].dispatchEvent('change'); await app.waitForTimeout(400); };
  await factor(0, '1.2'); await factor(1, '1.6');
  // a spring support typed for the first column's base (X, Y free of it; Z 20 kN/mm), through the panel's own field
  const cols = await app.evaluate(() => (window.bimcraftStructure.state.cols || []).map((c) => c.id));
  ok(cols.length === 6, 'six columns drawn', cols.length);
  if (cols.length !== 6) { console.log('  keys:', await app.evaluate(() => Object.keys(window.bimcraftStructure.state))); }
  await app.evaluate((id) => { const api = window.bimcraftStructure.api; api.host.select([api.kb() + id]); }, cols[0]);
  await app.waitForSelector('[data-fa-spring="Z"]', { timeout: 20000 });
  await app.fill('[data-fa-spring="Z"]', '20'); await app.dispatchEvent('[data-fa-spring="Z"]', 'change'); await app.waitForTimeout(600);
  ok((await app.$eval('[data-fa-spring="Z"]', (e) => e.value)) === '20', 'the typed spring stays in its field');
  const first = await exportCase(app, 'drawn');
  console.log('  report:', first.text.replace(/\s+/g, ' '));
  const B = checkZip(first.file, 'drawn');
  ok(count(B.m, 'QUAD4') > 50 && count(B.m, 'SEG2') >= 13, 'drawn: beams, columns and the slab plates are in the mesh', [count(B.m, 'SEG2'), count(B.m, 'QUAD4')]);
  await app.click('[data-fa-am-ifc]'); await settled(); await app.waitForTimeout(600);
  if (!(await app.isVisible('[data-save]'))) await app.click('section.bc-sec:has([data-save]) [data-af="closed"]').catch(() => {});
  const [dl] = await Promise.all([app.waitForEvent('download', { timeout: 30000 }), app.click('[data-save]')]);
  const saved = path.join(OUT, 'two-bays.ifc');
  await dl.saveAs(saved);
  await app.close();
  console.log('== reopened');
  const again = await open(saved);
  await again.waitForSelector('[data-am-source]', { timeout: 30000 });
  ok((await again.$eval('[data-am-source]', (s) => s.value)) === 'records', 'the file has beams and records: the records are used');
  const second = await exportCase(again, 'reopened');
  const C = checkZip(second.file, 'reopened');
  const bare = (c) => ({ comm: c.comm.replace(/^#.*$/gm, ''), mail: c.mail.split('\n').slice(3).join('\n') });
  const x = bare(B), y = bare(C);
  const firstDiff = (p, q) => { const P = p.split('\n'), Q = q.split('\n'); const i = P.findIndex((l, k) => l !== Q[k]); return i < 0 ? (P.length === Q.length ? '' : 'lengths ' + P.length + ' ' + Q.length) : 'line ' + i + ': ' + P[i] + ' || ' + Q[i]; };
  ok(x.mail === y.mail, 'written to IFC and opened again: the same mesh', firstDiff(x.mail, y.mail));
  ok(x.comm === y.comm, 'written to IFC and opened again: the same commands', firstDiff(x.comm, y.comm));
  await again.close();
  ok(!issues.length, 'no console errors', issues);
} catch (e) {
  fail++; console.log('  FAIL threw: ' + (e?.stack || e));
} finally {
  await browser.close();
}
console.log(`browser frame aster: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
