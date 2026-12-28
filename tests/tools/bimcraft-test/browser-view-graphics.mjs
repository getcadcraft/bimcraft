#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** View > Visibility/Graphics and View Templates in the lab ribbon (suggestion 3092): both on, and each opens the right thing.
 *  tools/gpu-remote/run.sh --session sg3092 --lab -- tools/bimcraft-test/browser-view-graphics.mjs */
// gpu-with: public_html/assets/apps/bimcraft/dev/workspace-bimcraft.js
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
import { fixtureIfc } from './ifc-fixture.mjs';
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (d !== '' ? ' (' + d + ')' : '')); };
const browser = await launch({ webgl: true });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { localStorage.setItem('cc-newhere', 'skipped'); });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(BASE + '/lab/bimcraft?workspace=pro-cad1&lang=en', { waitUntil: 'load', timeout: 120000 });
  await page.setInputFiles('[data-file]', { name: 't.ifc', mimeType: 'application/x-step', buffer: Buffer.from(fixtureIfc({ georef: 'site' })) });
  await page.waitForFunction(() => window.bimcraftWorkspace?.snapshot().document && !window.bimcraftWorkspace.snapshot().busy, null, { timeout: 120000 });
  const btn = (id) => page.locator(`button[data-ws-command="${id}"]`).filter({ visible: true }).first();
  const close = () => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  const run = async (id) => { await page.getByRole('tab', { name: 'View', exact: true }).click(); await btn(id).click(); await page.waitForTimeout(800); };
  await page.getByRole('tab', { name: 'View', exact: true }).click();
  for (const id of ['visibility', 'templates']) ok(await btn(id).isEnabled() && await btn(id).getAttribute('aria-disabled') !== 'true', id + ' is on');
  await run('visibility');   // the model opens in 3D
  ok(await page.locator('[data-view-filters-host]').isVisible(), '3D: Visibility/Graphics shows the view filters');
  await run('templates');
  ok(await page.locator('[data-pb-group="tpl"][open] [data-pb-newtpl]').isVisible(), '3D: View Templates shows the templates in the browser');
  await page.evaluate(() => window.bimcraftViews.api && document.querySelector('[data-pb-plan]')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
  await page.waitForFunction(() => window.bimcraftWorkspace.snapshot().view?.kind === 'plan', null, { timeout: 30000 });
  await run('visibility');
  ok(await page.locator('dialog[data-pv-dialog][open] [data-pv-cat]').count() > 0, 'plan: Visibility/Graphics opens the view settings with its categories');
  await close();
  await run('templates');
  ok(await page.evaluate(() => document.activeElement?.hasAttribute('data-pv-template')), 'plan: View Templates opens them at the template choice');
  await close();
  ok(!problems.length, 'no page errors', problems.slice(0, 3).join(' | '));
} catch (e) { ok(false, 'the run', String(e.stack || e).slice(0, 600)); }
finally { await browser.close(); }
console.log(`\nbrowser-view-graphics: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
