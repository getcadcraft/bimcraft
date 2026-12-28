/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-system-bearings.mjs — the two routing choices of a pipe system in the real /lab/bimcraft page: the Systems window shows them for
 * pipe systems only; cold water at 45 degrees is routed with diagonals and 45 elbows while hot water stays on the grid; hot water with
 * two 45 degree elbows has its turns drawn as two elbows; a hand-drawn run at 30 degrees is listed by the check.
 * Needs fixtures/mep-route/bearings-house-unrouted.ifc (node tools/mep-route/systems-test.mjs --write --only=bearings): a basin, a sink, a tank, a water heater.
 *   node tools/bimcraft-test/browser-system-bearings.mjs --part=1 | 2 | 3 | 4 [--shots tmp/shots/bearings]     (four parts: each fits 5 minutes on a busy server)
 */
import path from 'node:path';
import { openLab, REPO, M } from './bk-page.mjs';
process.env.BK_WAIT = process.env.BK_WAIT || 'load';
const PART = (process.argv.find((a) => a.startsWith('--part=')) || '--part=1').slice(7);
const L = await openLab({ tag: 'mepbearing', units: 'mm', viewport: { width: 1100, height: 700 }, url: '/lab/bimcraft?space=paper' });
const { page, ok } = L;
const t0 = Date.now(), step = (s) => console.log('  .. ' + s + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)');
const openFile = async (name) => { await page.setInputFiles('[data-file]', path.join(REPO, 'fixtures/mep-route', name)); await L.waitStatus(/^Opened /, 180000); };
const panel = async () => {
  step('opening the clash panel');
  await page.evaluate(() => { const d = document.querySelector('[data-clash-details]'); d.open = true; d.dispatchEvent(new Event('toggle')); });
  await page.waitForSelector('[data-mep-route-systems]', { state: 'attached', timeout: 30000 });
  const shown = () => page.isVisible('[data-rs-system]');
  if (!(await shown())) for (const t of await page.$$('[role=tab]')) { if (await t.isVisible()) { await t.evaluate((n) => n.click()); await page.waitForTimeout(300); if (await shown()) break; } }
};
const systems = async () => {
  await page.evaluate(() => { window.bimcraftSystems.state.open.add('kind:pipe'); window.bimcraftSystems.state.open.add('kind:duct'); document.querySelector('[data-sysb-open]').click(); });
  await page.waitForSelector('[data-sysb-row]', { timeout: 30000 });
};
const closeSystems = () => page.evaluate(() => { const p = document.querySelector('[data-sysb]'); if (p) p.hidden = true; });
const choose = async (key, field, value) => {
  await page.selectOption(`[data-sysb-bear="${key}"] [data-sysb-${field}]`, value);
  await page.waitForFunction(([k, f, v]) => document.querySelector(`[data-sysb-bear="${k}"] [data-sysb-${f}]`)?.value === v, [key, field, value], { timeout: 30000 });
  await page.waitForTimeout(800);
};
const route = async () => {
  await panel();
  await page.selectOption('[data-rs-system]', 'water'); await page.waitForSelector('[data-rs-src]');
  const optionOf = (sel, re) => page.$$eval(sel + ' option', (o, src) => o.map((x) => [x.value, x.textContent]).find((x) => new RegExp(src, 'i').test(x[1]))?.[0], re.source);
  await page.selectOption('[data-rs-src]', await optionOf('[data-rs-src]', /tank/));
  await page.fill('[data-rs-ps]', '350'); await page.fill('[data-rs-pr]', '100');
  await page.check('[data-rs-hot]'); await page.waitForSelector('[data-rs-hsrc]');
  await page.selectOption('[data-rs-hsrc]', await optionOf('[data-rs-hsrc]', /hot-out|hot out/));
  await page.evaluate(() => { const m = document.querySelector('[data-rs-msg]'); if (m) m.textContent = ''; });
  step('route pressed');
  await page.evaluate(() => document.querySelector('[data-rs-route]').click());
  await page.waitForFunction(() => /^Drew |^Nothing|could not|turn straight back/.test(document.querySelector('[data-rs-msg]')?.textContent || ''), null, { timeout: 240000 });
  const msg = (await page.textContent('[data-rs-msg]')).trim();
  step('route answered');
  await L.settled().catch(() => {});
  await page.waitForTimeout(2000);
  return msg;
};
/** Per system: runs, level legs at 45 and at odd angles, turns by angle, and the fitting schedule's elbows by angle. */
const read = () => page.evaluate(async (u) => {
  const MM = await import(u); const ed = window.bimcraftLive.editor; const { ModelWriter } = await import(u.replace('mep-model.js', 'model-write.js'));
  const w = new ModelWriter(ed.W, ed.api, ed.mid); const out = {};
  for (const r of MM.readRuns(w)) {
    const s = out[r.system] ||= { runs: 0, diag: 0, off: 0, turns90: 0, level90: 0, turns45: 0, elbows: {} };
    s.runs++;
    const legs = r.points.slice(1).map((p, i) => [p[0] - r.points[i][0], p[1] - r.points[i][1], p[2] - r.points[i][2]]);
    for (const [x, y] of legs) { if (Math.hypot(x, y) < 1) continue; const a = ((Math.atan2(y, x) * 180 / Math.PI) % 90 + 90) % 90; if (Math.abs(a - 45) < 0.5) s.diag++; else if (a > 0.5 && a < 89.5) s.off++; }
    for (let i = 1; i < legs.length; i++) { const a = legs[i - 1], b = legs[i], c = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b); if (Math.abs(c) < 0.02) { s.turns90++; if (Math.abs(a[2]) < 0.01 && Math.abs(b[2]) < 0.01) s.level90++; } else if (Math.abs(c - Math.SQRT1_2) < 0.02) s.turns45++; }
  }
  for (const f of MM.runSchedules(w).fittings) if (/bend|elbow/i.test(f.what) && out[f.system]) { const k = Math.round(f.angle); out[f.system].elbows[k] = (out[f.system].elbows[k] || 0) + f.ids.length; }
  return out;
}, M('mep-model.js'));
const ifcText = () => page.evaluate(() => new TextDecoder().decode(window.bimcraftLive.editor.save()));
let code = 1;
try {
  await page.evaluate(() => { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-tours', 'off'); });
  if (PART !== '4') { await openFile('bearings-house-unrouted.ifc'); step('opened'); }
  if (PART === '1') {
    // the Systems window, the saved setting and a hand-drawn run at 30 degrees
    await systems();
    const shownFor = await page.$$eval('[data-sysb-bear]', (n) => n.map((x) => x.dataset.sysbBear));
    ok(shownFor.includes('pipe:cw'), '(j) the Systems window shows the two choices for pipe systems: ' + shownFor.join(', '));
    const texts = await page.$eval('[data-sysb-bear="pipe:cw"]', (n) => n.textContent);
    ok(/Straight runs/.test(texts) && /Also at 45 degrees/.test(texts) && /Two 45 degree elbows/.test(texts) && /moves no pipe by itself/.test(texts), 'their words and the note');
    await choose('pipe:cw', 'runs', 'grid45');
    const text = await ifcText();
    ok(/CadCraft_MepBearings/.test(text) && /'AllowedDirections',\$,IFCLABEL\('GRID45'\)/.test(text), '(h) the setting is in the saved file and on the IFC system (AllowedDirections GRID45)');
    await L.shot('systems-window'); await closeSystems(); step('setting checked');
    await page.evaluate(async (u) => {
      const MM = await import(u); const ed = window.bimcraftLive.editor; const { ModelWriter } = await import(u.replace('mep-model.js', 'model-write.js'));
      const w = new ModelWriter(ed.W, ed.api, ed.mid); const storey = w.guidOf(ed.api.GetLineIDsWithType(ed.mid, ed.W.IFCBUILDINGSTOREY).get(0));
      const run = (system, points) => MM.placeRun({ storey, kind: 'pipe', system, mat: 'copper', cls: 'L', size: '1/2', slope: 0, ends: [null, null], points });
      ed.modelChange(run('hw', [[0, -3000, 2500], [1732, -2000, 2500]]), { label: 'at 30' });
      ed.modelChange(run('cw', [[0, -5000, 2500], [1500, -3500, 2500]]), { label: 'at 45' });
    }, M('mep-model.js'));
    await page.waitForTimeout(1500);
    await L.tool('pipe');
    const panelText = await page.evaluate(async () => {
      const b = document.querySelector('[data-mep-fit]');
      if (!b) return 'no button';
      b.click(); await new Promise((r) => setTimeout(r, 800));
      return [...document.querySelectorAll('[data-fit-bearing] li')].map((x) => x.textContent).join(' | ') || 'no list';
    });
    ok(/direction not allowed for this system/.test(panelText) && /30/.test(panelText) && !/45°/.test(panelText), '(i) the Fittings panel lists the 30 degree run and not the 45 degree one of cold water: ' + panelText);
    await L.shot('fittings-check');
    step('check listed');
  } else if (PART === '4') {
    // a fresh page: the model above has changes that are not saved
    await openFile('autoroute-ahu-3-terminals.ifc'); step('duct model opened');
    await systems(); await page.waitForTimeout(1500);
    // (the air handler's coil has pipe systems of its own: they do have the lists)
    const ducts = await page.evaluate(() => {
      const rows = window.bimcraftSystems.state.rows.filter((r) => r.sys);
      const has = (r) => !!document.querySelector('[data-sysb-row="' + r.id + '"] [data-sysb-bear]');
      return { duct: rows.filter((r) => r.sys.kind === 'duct').map((r) => [r.sys.key, has(r)]), pipe: rows.filter((r) => r.sys.kind === 'pipe').map((r) => [r.sys.key, has(r)]) };
    });
    ok(ducts.duct.length >= 1 && ducts.duct.every((d) => !d[1]) && ducts.pipe.every((d) => d[1]), '(j) none for a duct system: ' + JSON.stringify(ducts));
  } else if (PART === '2') {
    await systems(); await choose('pipe:cw', 'runs', 'grid45'); await closeSystems(); step('cold water set to 45');
    const msg = await route(); step('routed: ' + msg.slice(0, 160));
    const a = await read();
    console.log('       ' + JSON.stringify(a));
    ok(/^Drew /.test(msg) && a.cw && a.cw.diag > 0 && a.cw.turns45 > 0 && a.cw.off === 0, '(k) cold water has diagonal runs: ' + JSON.stringify(a.cw), msg);
    ok((a.cw?.elbows[45] || 0) > 0, '(k) the schedule counts the 45 degree elbows: ' + JSON.stringify(a.cw?.elbows));
    ok(a.hw && a.hw.diag === 0 && a.hw.off === 0 && !a.hw.elbows[45], '(k) hot water, left on the grid, has no diagonals: ' + JSON.stringify(a.hw));
    await page.evaluate(() => window.bimcraftPlan?.view?.render());
    await L.shot('route-45');
  } else {
    await systems(); await choose('pipe:hw', 'turns', 'two45'); await closeSystems(); step('hot water set to two 45');
    const msg = await route(); step('routed: ' + msg.slice(0, 160));
    const b = await read();
    console.log('       ' + JSON.stringify(b));
    ok(/^Drew /.test(msg) && b.hw && (b.hw.elbows[45] || 0) >= 2 && b.hw.turns45 >= 2 && b.hw.level90 === 0 && b.hw.diag > 0, '(l) every level turn of hot water is drawn as two 45 elbows (risers keep one elbow): ' + JSON.stringify(b.hw), msg);
    ok(b.cw && b.cw.diag === 0 && !b.cw.elbows[45] && b.cw.level90 > 0, '(l) cold water, left as it was, has plain 90 degree turns: ' + JSON.stringify(b.cw));
    await page.evaluate(() => window.bimcraftPlan?.view?.render());
    await L.shot('route-two45');
  }
  code = L.done();
} catch (e) { console.log('  FAIL ' + e.message); } finally { await L.close(); }
process.exit(code);
