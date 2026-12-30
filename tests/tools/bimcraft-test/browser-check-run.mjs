#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/bimcraft/dev/samples
/**
 * browser-check-run.mjs (MW.1709) — /lab/bimcraft on the sample house: the panels' counts against check-run.js, run in the same page
 * over the same file, and (argv 2, JSON) against the numbers Node gave.
 *   tools/gpu-remote/run.sh --session mw1709 --lab -- tools/bimcraft-test/browser-check-run.mjs '<json>'
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HOUSE = path.join(REPO, 'public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc');
const node = process.argv[2] ? JSON.parse(process.argv[2]) : null;
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + ' (' + d + ')'); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([labCookie()].flat());
const page = await ctx.newPage();
page.setDefaultTimeout(90000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 150000 });
  await page.waitForFunction(() => window.ccProblems && window.bimcraftIds);
  await page.setInputFiles('[data-file]', HOUSE);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 150000 });
  const openPanel = (sel) => page.evaluate((s) => { let p = document.querySelector(s); while (p) { if (p.tagName === 'DETAILS') p.open = true; p = p.parentElement; } }, sel);
  await openPanel('[data-checks-details]');
  await page.waitForSelector('[data-checks-run]', { state: 'attached' });
  await page.$eval('[data-checks-run]', (b) => b.click());
  await page.waitForSelector('[data-checks-res]', { state: 'attached' });
  const problems = await page.evaluate(() => window.ccProblems.store.list().filter((p) => String(p.code).startsWith('checks.')).length);
  const audit = await page.evaluate(() => window.bimcraftAudit.run().problems.length);
  await page.evaluate(() => { window.bimcraftClash.set('all', 'all', '0.01', true, false); window.bimcraftClash.run(); });
  await page.waitForFunction(() => window.bimcraftClash.results(), null, { timeout: 120000 });
  const clash = await page.evaluate(() => window.bimcraftClash.results().length);
  const design = await page.evaluate(() => window.bimcraftDesignUi.collect().filter((f) => f.level !== 'ok').length);
  const panels = { model: problems, audit, clash, design };
  console.log('panels ' + JSON.stringify(panels));
  if (process.env.CC_DUMP !== '0') {
    const dump = await page.evaluate(() => window.bimcraftClash.results().map((c) => { const a = window.bimcraftKeyInfo(c.a), b = window.bimcraftKeyInfo(c.b); return [a?.guid, b?.guid].sort().join(' ') + ' ' + c.depth.toFixed(3) + ' ' + a?.name + ' x ' + b?.name; }));
    console.log('PANEL\n' + dump.sort().join('\n'));
  }
  // the engine itself, in the page, over the same bytes
  const engine = await page.evaluate(async (text) => {
    const base = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /\/apps\/bimcraft\/dev\/design-read\.js/.test(n))?.replace(/design-read\.js.*$/, '') || '/assets/apps/bimcraft/dev/';
    const [R, api] = await Promise.all([import(base + 'check-run.js'), import(base + 'ifc/api.js')]);
    const { IfcEditor } = await import(base + 'ifc-edit.js');
    const { IfcModel } = await import(base + 'ifc-model.js');
    const made = await IfcModel.create(api, undefined);
    const bytes = new TextEncoder().encode(text);
    const ifc = made.api, mid = ifc.OpenModel(bytes);
    let ed = null;
    const s = { ifc, mid, f: ifc.file(mid), editor: async () => (ed ||= new IfcEditor(api, { api: ifc, modelID: mid })) };
    const r = await R.runBuildingChecks(s, { checks: 'model,audit,clash,design,living' });
    const n = {};
    for (const f of r.findings) n[f.check] = (n[f.check] || 0) + 1;
    return { n, pairs: r.findings.filter((f) => f.check === 'clash').map((f) => f.about.map((x) => x.id).sort().join(' ') + ' ' + f.text).sort(), words: r.findings.filter((f) => f.check === 'living').map((f) => f.text) };
  }, fs.readFileSync(HOUSE, 'utf8'));
  console.log('engine ' + JSON.stringify(engine.n) + ' ' + JSON.stringify(engine.words));
  console.log('PAGE\n' + engine.pairs.join('\n'));
  const e = (k) => engine.n[k] || 0;
  ok(e('model') === panels.model, 'model checks: the same count', e('model') + ' / ' + panels.model);
  ok(e('audit') === panels.audit, 'audit: the same count', e('audit') + ' / ' + panels.audit);
  ok(e('clash') === panels.clash, 'clash: the same count', e('clash') + ' / ' + panels.clash);
  ok(e('design') + e('living') === panels.design, 'design and living: the same count', (e('design') + e('living')) + ' / ' + panels.design);
  if (node) for (const k of ['model', 'audit', 'clash', 'design', 'living']) ok((node[k] || 0) === e(k), 'node and browser agree: ' + k, (node[k] || 0) + ' / ' + e(k));
  ok(!errors.length, 'no page errors', errors.slice(0, 3).join(' | '));
} catch (e) {
  fail++; console.log('  FAIL ' + e.message);
} finally {
  await browser.close();
}
console.log(pass + ' ok, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
