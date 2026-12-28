#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// lane: browser
// gpu-with: addons/own-ai-key tools/mcp/byok.mjs tools/workspace-test/apps tools/ai-scan
/**
 * browser-ask-view.mjs: MW.1396 in the real /lab/bimcraft page: the check by sight takes a picture of the view in front
 * (3D view, plan, and none with a schedule in front). The "Your own AI key" add-on is added through the loader's own install
 * check; the model is a stand-in answered in the browser (a made-up key, no network). Run on the workstation:
 *   tools/gpu-remote/run.sh --session mw1396 --lab --timeout 600 -- tools/bimcraft-test/browser-ask-view.mjs --shots tmp/mw1396
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE as SITE } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SHOTS = arg('--shots', null);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const slug = 'bimcraft';
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? '  [' + String(JSON.stringify(d)).slice(0, 500) + ']' : '')); } };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };

// ---- the stand-in model: draws one wall on the level named in the question, then answers; on the check turn says CHECKED
let n = 0, hold = null;
const reply = (body) => {
  const msgs = body.messages || [];
  const text = (m) => (typeof m.content === 'string' ? m.content : (m.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(' '));
  const isTool = (m) => m.role === 'user' && Array.isArray(m.content) && m.content.some((b) => b.type === 'tool_result');
  let last = -1; msgs.forEach((m, i) => { if (m.role === 'user' && !isTool(m)) last = i; });
  const q = text(msgs[last]);
  const done = msgs.slice(last + 1).some(isTool);
  let content;
  if (/^Check by sight/.test(q)) content = [{ type: 'text', text: 'CHECKED The wall is in view.' }];
  else if (done) content = [{ type: 'text', text: 'Drew the wall.' }];
  else {
    const level = /level (\S+) at y (\d+)/.exec(q);
    content = [{ type: 'tool_use', id: 'tu' + (++n), name: 'walls_add', input: { level: level[1], points: [[0, +level[2]], [6000, +level[2]]] } }];
  }
  return { content, usage: { input_tokens: 30, output_tokens: 8 }, stop_reason: content[0].type === 'tool_use' ? 'tool_use' : 'end_turn' };
};

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { if (sessionStorage.getItem('lab-page-set')) return; sessionStorage.setItem('lab-page-set', '1'); localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-addons-dev', '1'); localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); } catch (e) { /* private */ } });
const hosted = [];
await ctx.route('https://api.anthropic.com/**', async (route) => {
  const r = route.request();
  if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  let body = {}; try { body = JSON.parse(r.postData() || '{}'); } catch { /* empty */ }
  hosted.push(body);
  const out = reply(body);
  if (hold && out.stop_reason === 'end_turn') await hold;
  return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(out) });
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message));

const prepare = async () => (await import(pathToFileURL(path.join(REPO, 'tools/workspace-test/apps/bimcraft.mjs')).href)).prepare(page);
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const layout = async (l) => { await page.click('[data-model-layout="' + l + '"]'); await page.waitForTimeout(900); };
const images = () => hosted.flatMap((b) => { const m = (b.messages || []).slice(-1)[0]; return Array.isArray(m?.content) && /Check by sight/.test(JSON.stringify(m.content)) ? m.content.filter((x) => x.type === 'image') : []; });
const keep = (name, img) => { if (SHOTS && img) fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(img.source.data, 'base64')); };
const size = (img) => { const b = Buffer.from(img.source.data, 'base64'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const result = () => page.evaluate(() => { const li = document.querySelector('[data-q]'); return { cls: li.className, answer: li.querySelector('[data-k="answer"]')?.textContent || '', verify: li.querySelector('[data-k="verify"]')?.textContent || '', vstate: li.querySelector('[data-k="verify"]')?.getAttribute('data-state') || '', steps: [...li.querySelectorAll('.cct-ask-steps li')].map((x) => x.textContent), err: li.querySelector('.cct-err')?.textContent || '' }; });
const items = () => page.evaluate(() => document.querySelectorAll('[data-q]').length);
const submit = async (text) => { const before = await items(); await page.fill('[data-k="input"]', text); await page.click('[data-k="send"]'); return before; };
const waitDone = async (before) => { await page.waitForFunction((k) => { const l = document.querySelectorAll('[data-q]'); return l.length > k && !/is-(working|waiting)/.test(l[0].className); }, before, { timeout: 90000 }); return result(); };
const ask = async (text) => { hosted.length = 0; return waitDone(await submit(text)); };
const openAsk = async () => { await page.waitForFunction(() => window.ccAsk && window.ccAsk.state().attached, null, { timeout: 60000 }); await page.evaluate(() => window.ccAsk.open()); await page.waitForTimeout(400); };
const depth = async (d) => { await page.click('[data-k="depth-' + d + '"]'); await page.waitForTimeout(150); };

try {
  await page.goto(SITE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  console.log('machine: ' + await machine(page));
  await page.waitForFunction(() => !!document.getElementById('cc-addons-account'), null, { timeout: 70000 }).catch(() => {});
  const files = {};
  (function read(dir, rel) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; const p = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name; if (e.isDirectory()) read(p, r); else files[r] = fs.readFileSync(p, 'utf8'); } })(path.join(REPO, 'addons/own-ai-key'), '');
  const inst = await page.evaluate(async ([manifest, files, app]) => {
    const build = JSON.parse(document.getElementById('cc-addons-account').textContent).build;
    const mod = await import(new URL('addons.js', new URL(build, location.href)).href);
    const loader = new mod.AddonLoader({ app, apiVersion: '1.4', appName: app, packages: mod.packageStore(), fetchJson: async () => null });
    return loader.installPackage({ manifest, files, signature: null, source: 'test:own-ai-key' });
  }, [JSON.parse(files['addon.json']), files, slug]);
  ok(inst && inst.ok, 'the own-key add-on is installed', inst);
  await page.reload({ waitUntil: 'networkidle' });
  ok(await prepare() !== false, 'a new building is open');
  await quiet();
  await page.waitForFunction(() => (window.ccAskEngines || []).some((p) => p.id === 'own-ai-key'), null, { timeout: 70000 }).catch(() => {});
  await openAsk();
  await page.click('[data-k="ownkey-setup"]'); await page.waitForSelector('dialog[data-ownkey-setup][open]', { timeout: 10000 });
  const set = (sel, value) => page.evaluate(([s, v]) => { const e = document.querySelector('dialog[data-ownkey-setup] ' + s); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, value]);
  await set('[data-ownkey-provider]', 'anthropic'); await set('[data-ownkey-model]', 'claude-sonnet-5-5');
  await page.fill('dialog[data-ownkey-setup] [data-ownkey-key]', 'made-up-key-for-this-test-only'); await page.click('dialog[data-ownkey-setup] [data-ownkey-save]');
  await page.waitForSelector('[data-ownkey-state="stored"]', { timeout: 10000 });
  await page.click('[data-ownkey-close]'); await page.waitForSelector('[data-k="depth-quick"]', { timeout: 10000 });
  const level = await page.evaluate(() => window.bimcraftPlan.state.data.levels[0].guid);
  const listed = await page.evaluate(async () => (await window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }, 'my-script')).result.tools.find((t) => t.name === 'view_screenshot'));
  ok(listed && listed.annotations?.readOnlyHint !== false, 'view_screenshot is listed for assistants', listed);
  const wall = (y) => 'draw a wall on level ' + level + ' at y ' + y;

  console.log('== Quick, 3D view: no picture');
  await layout('3d'); await depth('quick');
  let r = await ask(wall(0));
  ok(/is-answered/.test(r.cls) && /Drew the wall/.test(r.answer) && !r.verify && images().length === 0 && !r.steps.some((s) => /screenshot|Picture of the view/i.test(s)), 'Quick: answered, no picture, no check line', r);

  console.log('== Thorough, 3D view in front');
  await depth('thorough'); await quiet();
  r = await ask(wall(2000));
  let img = images()[0]; keep('sent-3d', img);
  ok(/is-answered/.test(r.cls) && r.vstate === 'checked' && /Checked by sight/.test(r.verify), 'the answer says it was checked by sight', r);
  ok(r.steps.some((s) => /screenshot|Picture of the view/i.test(s)), 'the steps list the picture', r.steps);
  ok(img && img.source.media_type === 'image/png' && img.source.data.length > 2000 && Math.max(...size(img)) <= 1024, 'the 3D picture went to the model, at most 1024 px', img && size(img));
  const d3 = img?.source.data;
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'ask-3d.png') });

  console.log('== Thorough, plan in front');
  await layout('plan'); await quiet();
  r = await ask(wall(4000));
  img = images()[0]; keep('sent-plan', img);
  ok(r.vstate === 'checked' && r.steps.some((s) => /screenshot|Picture of the view/i.test(s)), 'plan: checked, the picture is in the steps', r);
  ok(img && img.source.data !== d3 && Math.max(...size(img)) <= 1024, 'a different picture: the plan drawing', img && size(img));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'ask-plan.png') });

  console.log('== Thorough, a schedule in front');
  let release; hold = new Promise((ok2) => { release = ok2; });
  hosted.length = 0;
  const before = await submit(wall(6000));
  for (let i = 0; i < 100 && hosted.length < 2; i++) await page.waitForTimeout(200);   // the wall is drawn; the answer is held
  await quiet();
  await page.evaluate(() => { const s = document.querySelector('[data-msched-kind]'); s.value = 'materialLegend'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForSelector('[data-schedule-expand]', { state: 'attached', timeout: 10000 });
  await page.evaluate(() => document.querySelector('[data-schedule-expand]').click());
  ok(await page.waitForSelector('dialog[data-schedule-expanded][open]', { timeout: 5000 }).then(() => true, () => false), 'the schedule is open at full size, in front');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'schedule-front.png') });
  hold = null; release();
  r = await waitDone(before);
  ok(/is-answered/.test(r.cls) && r.vstate === 'skipped' && /not checked by sight/.test(r.verify) && images().length === 0, 'the answer says the result was not checked by sight, no picture sent', r);
  await page.evaluate(() => document.querySelector('[data-schedule-close]').click());
  await page.waitForTimeout(300);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'ask-schedule.png') });
  console.log('== an elevation in front');
  const shot = () => page.evaluate(async () => (await window.bimcraftControl.handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'view_screenshot', arguments: { maxSize: 1024 } } }, 'my-script')).result);
  ok(await page.evaluate(() => { const li = document.querySelector('[data-pb-elev="north"]'); const b = li?.querySelector('.bc-pb-go') || li; b?.click(); return !!b; }), 'the north elevation is opened from the project browser');
  await page.waitForTimeout(1500);
  const ev = await shot();
  const evImg = ev.content?.find((x) => x.type === 'image');
  if (evImg) keep('sent-elevation', { source: { data: evImg.data } });
  ok(!ev.isError && evImg && Math.max(...size({ source: { data: evImg.data } })) <= 1024, 'elevation: a picture of it', ev.content?.[0]?.text);

  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
