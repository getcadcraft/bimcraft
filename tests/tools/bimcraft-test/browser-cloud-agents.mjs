#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cloud-agents.mjs — the assistant's point cloud and pipe catalogue tools in /lab/bimcraft, through the window's own control channel, on the
 * kept generated room scan. Run as root (minted test session): nice timeout 600 node tools/bimcraft-test/browser-cloud-agents.mjs
 */
import path from 'node:path';
import { launch, counter, BASE, REPO } from '../pointcloud-engine/browser-common.mjs';

const t = counter(), ok = t.ok, problems = [];
const L = await launch('cloudagents');
const ctx = await L.browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: L.sess.name, value: L.sess.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true }]);
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) problems.push('console: ' + m.text() + ' ' + (m.location()?.url || '')); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
let id = 0;
const call = async (name, args = {}) => { const r = await page.evaluate(([n, a, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: 'tools/call', params: { name: n, arguments: a } }, 'my-script'), [name, args, ++id]); return { error: r.result?.isError || !!r.error, data: r.result?.structuredContent, text: r.result?.content?.[0]?.text || r.error?.message }; };

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); });
  await page.reload({ waitUntil: 'networkidle' });
  while (await page.$('[data-autosave-dialog][open] [data-autosave-discard]')) { await page.click('[data-autosave-dialog][open] [data-autosave-discard]').catch(() => {}); await page.waitForTimeout(200); }
  await page.setInputFiles('[data-file]', path.join(REPO, 'fixtures/f01/house.ifc'));
  await page.waitForFunction(() => { const c = document.querySelector('[data-canvas]'); return c && c.viewer && !c.viewer.box.isEmpty(); }, null, { timeout: 60000 });
  for (let i = 0; i < 100 && (await call('model_describe')).error; i++) await page.waitForTimeout(200);
  let r = await call('cloud_info');
  ok(r.error && /point cloud/i.test(r.text || ''), 'no cloud open: said so', r.text);
  await page.evaluate(() => { if (window.ccImportUnits) window.ccImportUnits.resolve = async () => ({ unit: 'm', text: '' }); });
  await page.setInputFiles('[data-cloud-input]', path.join(REPO, '../testfiles/generated/pointcloud-room/room-f2-12.las'));
  await page.waitForFunction(() => window.bimcraftCloud?.state?.()?.kept > 0, null, { timeout: 90000 });
  r = await call('cloud_info');
  ok(!r.error && r.data.points > 1000, 'cloud_info: ' + r.data?.points + ' points on ' + r.data?.level + ', ' + JSON.stringify(r.data?.min) + ' to ' + JSON.stringify(r.data?.max), r.text);
  const { min, max } = r.data;
  r = await call('cloud_region', { min, max, limit: 100 });
  ok(!r.error && r.data.returned === 100 && r.data.total === 44393, 'cloud_region: ' + r.data?.returned + ' of ' + r.data?.total, r.text);
  r = await call('cloud_section', { min, max: [max[0], max[1], min[2] + 1500], axis: 'z', cellMm: 100 });
  ok(!r.error && r.data.points.length > 20, 'cloud_section: ' + r.data?.points?.length + ' points', r.text);
  r = await call('cloud_fit_plane', { min, max: [max[0], max[1], min[2] + 60] });
  ok(!r.error && Math.abs(r.data.normal[2]) > 0.99, 'cloud_fit_plane at the bottom: normal ' + r.data?.normal + ', rms ' + r.data?.rmsMm, r.text);
  r = await call('pipe_catalog_add', { starter: 'en-10253-weld' });
  ok(!r.error && r.data.added, 'pipe_catalog_add: ' + r.data?.material, r.text);
  const material = r.data.material;
  r = await call('mep_run_add', { kind: 'pipe', system: 'chw', material, size: 'DN100', points: [[500, 500, 2400], [3000, 500, 2400], [3000, 2000, 2400]] });
  ok(!r.error && r.data.parts === 3, 'mep_run_add in that spec: ' + r.data?.parts + ' parts, size ' + r.data?.size, r.text);
  r = await call('cloud_check_runs');
  ok(!r.error && r.data.checked >= 1, 'cloud_check_runs: ' + r.data?.checked + ' run(s), ' + r.data?.runs?.[0]?.points + ' cloud points near', r.text);
  await page.screenshot({ path: '/tmp/claude-0/s/496437282022/scratchpad/cloud-agents.png' });
  ok(!problems.length, 'no page errors', problems);
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 300), problems); }
await L.browser.close(); L.down();
console.log(t.pass + ' passed, ' + t.fail + ' failed');
process.exit(t.fail ? 1 : 0);
