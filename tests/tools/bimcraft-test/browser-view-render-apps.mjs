#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-view-render-apps.mjs: MW.1621 changed the shared Render window; in ModelCraft, PartCraft and CivilCraft (which give
 * no saved-view hook) it still builds and opens, with the saved-view box hidden. The window is opened from each app's own copy
 * of render/ with a stand-in scene.   node tools/bimcraft-test/browser-view-render-apps.mjs
 */
import { launch, labCookie } from '../gpu-remote/browser.mjs';

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 720 }, serviceWorkers: 'block', locale: 'en-US' });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
let fail = 0;
await page.goto('https://getcadcraft.com/lab/modelcraft', { waitUntil: 'load', timeout: 150000 });
for (const app of ['modelcraft', 'partcraft', 'civilcraft']) {
  const r = await page.evaluate(async (app) => {
    try {
      const M = await import('/assets/apps/' + app + '/dev/render/render-ui.js');
      const d = M.openRenderDialog({ settings: { mode: 'fast' }, viewSize: () => ({ w: 600, h: 400 }), colors: () => [], scene: () => ({ items: [], dispose() {} }), save() {}, modelSun: () => ({ month: 6, day: 21, hour: 15, src: 'assumed', lat: 40, lon: -105 }) });
      await new Promise((res) => setTimeout(res, 800));
      const box = d.dialog.querySelector('[data-render-view]');
      const out = { open: d.dialog.open, hidden: getComputedStyle(box).display === 'none', raw: /render\.[a-z]+\./.test(box.textContent), marks: d.dialog.querySelectorAll('[data-render-view-mark]').length };
      d.close();
      return out;
    } catch (e) { return { error: String(e?.stack || e) }; }
  }, app);
  const ok = r.open && r.hidden && !r.raw && r.marks === 0;
  if (!ok) fail++;
  console.log((ok ? '  ok   ' : '  FAIL ') + app + ': the Render window opens, no saved-view box ' + JSON.stringify(r).slice(0, 300));
}
console.log(errors.length ? 'page errors: ' + errors.slice(0, 3).join(' | ') : 'no page errors');
await browser.close();
process.exit(fail || errors.length ? 1 : 0);
