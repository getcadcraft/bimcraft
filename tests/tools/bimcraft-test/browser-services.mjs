#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test */
/**
 * browser-services.mjs — MW.1704: the Services view in the lab, headless.
 *   tools/gpu-remote/run.sh --session mw1704 --lab -- tools/bimcraft-test/browser-services.mjs
 * The model is made by services-fixture.mjs (three storeys). Console errors fail the run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { servicesModel } from './services-fixture.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const SHOTS = path.join(REPO, 'tmp/shots/bimcraft-services');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d === undefined ? '' : ' ' + JSON.stringify(d).slice(0, 600))); } };
const { launch, labCookie } = await import('../gpu-remote/browser.mjs');
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { for (const [k, v] of Object.entries({ 'cc-autofocus': 'off', 'cc-newhere': 'skipped', 'cc-tours': 'off', 'bimcraft.settings': JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } }) })) localStorage.setItem(k, v); } catch (e) { /* private mode */ } });
const problems = [];
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const M = servicesModel(), M2 = servicesModel({ prefix: 'T', dx: 12000 });
const shot = async (n) => { await page.screenshot({ path: path.join(SHOTS, n + '.png') }); console.log('         shot ' + n); };
const wait = (ms) => page.waitForTimeout(ms);
const open = async (bytes, name = 'services.ifc') => {
  await page.setInputFiles('[data-file]', { name, mimeType: 'application/x-step', buffer: Buffer.from(bytes) });
  await page.waitForFunction((n) => /^Opened /.test(document.querySelector('[data-status]')?.textContent || '') && document.querySelector('[data-canvas]').viewer?.layers.size === 1 && !!window.bimcraftServices, name, { timeout: 120000 });
  await wait(1500);
  await page.click('[data-rcpt-close]', { timeout: 1500 }).catch(() => {});
};
const boot = async () => { await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 }); await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 }); await wait(1500); };
/** What is drawn, per element key: { solid, ghost (triangles), color (the drawn color of its first corner) }. */
const drawn = () => page.evaluate(() => {
  const v = document.querySelector('[data-canvas]').viewer, out = {};
  const srgb = (c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0');
  let opacity = null;
  for (const L of v.layers.values()) for (const m of L.meshes) {
    let p = m; let shown = true; while (p) { if (!p.visible) shown = false; p = p.parent; }
    if (!shown || m.userData.batch.space) continue;
    const b = m.userData.batch, E = b.elems, col = m.geometry.getAttribute('color'), index = m.geometry.index.array;
    let at = 0;
    for (const g of m.geometry.groups) {
      for (let i = g.start; i < g.start + g.count; i += 3) {
        const vert = index[i], r = E.ids.findIndex((_, j) => vert >= E.v0[j] && vert < E.v0[j] + E.vn[j]);
        const k = E.ids[r], o = out[k] || (out[k] = { solid: 0, ghost: 0, color: null });
        if (g.materialIndex === 1) { o.ghost++; opacity = m.material[1].opacity; } else o.solid++;
        const c = col ? [col.getX(vert), col.getY(vert), col.getZ(vert)] : [m.material[g.materialIndex].color.r, m.material[g.materialIndex].color.g, m.material[g.materialIndex].color.b];
        o.color = '#' + c.map(srgb).join('');
      }
    }
    at++;
  }
  return { el: out, opacity };
});
const K = (name) => M.ids[name];
const SERVICES = ['flow0', 'flow1', 'flow2', 'ret0', 'ret1', 'ret2', 'cw0', 'cw1', 'cw2', 'duct', 'tray', 'pump', 'radiator', 'basin', 'light', 'outlet', 'damper', 'lone'];
const WALLS = ['wall0', 'wall1', 'wall2', 'wall3', 'wall4', 'wall5'];
const vis = () => page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer; return { vis: JSON.stringify(v.vis.toJSON()), storeys: [...v.layers.values()].flatMap((L) => [...L.storeyGroups.values()].map((g) => g.visible)).join(), color: v.colorMap ? [...v.colorMap].sort().join() : '', boxes: [...document.querySelectorAll('[data-storey-list] input[data-storey]')].map((b) => b.checked).join() }; });
const legend = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-svc-system]')].map((b) => [b.dataset.svcSystem, Number(b.querySelector('.n').textContent)])));
const toggle = () => page.click('[data-toolbar] [data-toggle="services"]');
try {
  await boot();
  await open(M.text);
  const before = await vis();
  console.log('== (a) on: services solid in their system color, the building pale');
  await toggle(); await wait(700);
  let d = await drawn();
  ok(SERVICES.every((n) => d.el[K(n)]?.solid > 0 && !d.el[K(n)].ghost), 'every service is opaque', SERVICES.filter((n) => !d.el[K(n)]?.solid));
  ok(WALLS.every((n) => d.el[K(n)]?.ghost > 0 && !d.el[K(n)].solid) && d.opacity === 0.12, 'walls and slabs are at the ghost opacity', d.opacity);
  const want = { flow0: '#c2265c', pump: '#c2265c', ret0: null, cw0: '#1a70c2', duct: '#1c7dd6', tray: '#ed8c1f', lone: '#9aa0a6' };
  ok(Object.entries(want).every(([n, c]) => !c || d.el[K(n)].color === c), 'system colors, the pump as its port, no system gray', Object.fromEntries(Object.keys(want).map((n) => [n, d.el[K(n)].color])));
  ok(d.el[K('radiator')].color === d.el[K('ret0')].color && d.el[K('basin')].color === d.el[K('cw0')].color && d.el[K('damper')].color === d.el[K('duct')].color && d.el[K('light')].color === d.el[K('tray')].color && d.el[K('outlet')].color === d.el[K('tray')].color, 'devices take their system’s color');
  console.log('== (e) (i) the legend');
  let lg = await legend();
  ok(lg['Heating flow'] === 4 && lg['Heating return'] === 4 && lg['Cold water'] === 4 && lg['Supply air'] === 2 && lg.Power === 3 && lg[''] === 1, 'the legend counts', lg);
  ok(/1 part has no system/.test(await page.textContent('[data-svc-none]')), 'the part with no system is counted');
  await shot('01-on');
  await page.click('[data-svc-system="Cold water"]'); await wait(400);
  d = await drawn();
  ok(!d.el[K('cw0')] && !d.el[K('basin')] && d.el[K('flow0')]?.solid > 0, 'a click hides the cold water system');
  await page.click('[data-svc-system="Cold water"]'); await wait(300);
  ok((await drawn()).el[K('cw0')]?.solid > 0, 'a second click shows it');

  console.log('== (c) one storey at a time');
  await page.click('[data-svc-step="-1"]'); await wait(400);
  const on1 = ['flow0', 'ret0', 'cw0', 'duct', 'pump', 'radiator', 'damper', 'wall0', 'wall1'];
  const off1 = ['flow1', 'flow2', 'tray', 'basin', 'outlet', 'lone', 'wall2', 'wall4'];
  d = await drawn();
  ok(on1.every((n) => d.el[K(n)]) && off1.every((n) => !d.el[K(n)]), 'down arrow: only the first storey and its pale building are drawn', { missing: on1.filter((n) => !d.el[K(n)]), extra: off1.filter((n) => d.el[K(n)]) });
  ok((await vis()).boxes === 'false,false,true' && (await page.textContent('[data-svc-storey]')) === 'Level 1', 'the checkboxes agree', (await vis()).boxes);
  lg = await legend();
  ok(lg['Heating flow'] === 2 && lg['Cold water'] === 1 && lg.Power === 0, 'the counts are of the storey on show', lg);
  await page.focus('[data-svcbar]'); await page.keyboard.press('PageUp'); await wait(400);
  d = await drawn();
  ok((await page.textContent('[data-svc-storey]')) === 'Level 2' && d.el[K('flow1')] && !d.el[K('flow0')], 'PageUp steps a storey');
  await shot('02-level2');
  await page.click('[data-svc-all]'); await wait(400);
  d = await drawn();
  ok(SERVICES.every((n) => d.el[K(n)]) && (await vis()).boxes === 'true,true,true', 'All storeys brings all back');
  await toggle(); await wait(500);
  const after = await vis();
  ok(JSON.stringify(after) === JSON.stringify(before), 'off: the view is as it was', { before, after });

  console.log('== (d) a hidden wall and Color by survive on and off');
  await page.evaluate((k) => { const v = document.querySelector('[data-canvas]').viewer; v.vis.hide([k]); v.applyVisibility(); }, K('wall0'));
  await page.evaluate(() => document.querySelector('[data-rtab="color"], [data-tab="color"]')?.click());
  await wait(500);
  const field = await page.evaluate(() => { const s = document.querySelector('[data-color-field]'); if (!s) return null; const o = [...s.options].find((x) => /FireRating/i.test(x.textContent)); if (!o) return null; s.value = o.value; s.dispatchEvent(new Event('change')); return o.textContent; });
  ok(!!field, 'Color by fire rating is on', field);
  await page.uncheck('[data-storey-list] li:first-child input').catch(() => {});
  await wait(400);
  const was = await vis();
  await toggle(); await wait(600);
  d = await drawn();
  ok(!d.el[K('wall0')] && d.el[K('flow0')]?.color === '#c2265c', 'on: the hidden wall stays hidden, services in system colors');
  ok(await page.evaluate(() => window.bimcraftStructure3d.apply('fade') === false), 'Structure waits while the view is on');
  await toggle(); await wait(600);
  const back = await vis();
  ok(JSON.stringify(back) === JSON.stringify(was), 'off: hidden wall, Color by and storeys as before', { was: was.storeys, back: back.storeys, a: was.vis, b: back.vis });
  await page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer; v.vis.showAll(); v.applyVisibility(); document.querySelector('[data-color-off]')?.click(); for (const b of document.querySelectorAll('[data-storey-list] input')) if (!b.checked) b.click(); });
  await wait(400);

  console.log('== (h) the explode slider');
  await page.click('[data-toolbar] [data-toggle="explode"]');
  await page.evaluate(() => { const r = document.querySelector('[data-ex-range]'); r.value = '60'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await toggle(); await wait(500);
  ok(await page.isChecked('[data-ex-services]') && await page.isDisabled('[data-ex-services]'), 'the Show services tick follows the view');
  await toggle(); await wait(500);
  ok(!(await page.isChecked('[data-ex-services]')) && !(await page.isDisabled('[data-ex-services]')), 'and is as it was afterwards');
  await page.check('[data-ex-services]'); await wait(400);
  d = await drawn();
  ok(d.el[K('radiator')]?.solid > 0 && d.el[K('light')]?.solid > 0 && d.el[K('damper')]?.solid > 0 && d.el[K('wall0')]?.ghost > 0, 'Show services shows the same set');
  await toggle(); await wait(500); await toggle(); await wait(500);
  d = await drawn();
  ok(await page.isChecked('[data-ex-services]') && d.el[K('wall0')]?.ghost > 0 && d.el[K('flow0')]?.solid > 0, 'Show services comes back after the view');
  await page.uncheck('[data-ex-services]');
  await page.click('[data-toolbar] [data-toggle="explode"]'); await wait(500);

  console.log('== a sheet picture of a view with it');
  const sheet = await page.evaluate(() => { const c = document.querySelector('[data-canvas]'); const undo = c.explodePicture(null, { storey: null, hidden: [] }); const during = window.bimcraftServices.on(); undo?.(); return [during, window.bimcraftServices.on()]; });
  ok(sheet[0] === true && sheet[1] === false, 'on for the picture, off after', sheet);

  console.log('== (b) recolor the heating flow system purple');
  await toggle(); await wait(500);
  const did = await page.evaluate(async () => { const s = window.bimcraftSystems; if (!s) return 'no systems browser'; s.read(); const sys = (s.tree()?.kinds || []).flatMap((k) => k.systems).find((x) => x.name === 'Heating flow'); if (!sys) return 'no system'; s.recolor(sys, '#800080'); return 'done'; });
  await wait(2500);
  d = await drawn();
  ok(did === 'done' && d.el[K('flow0')].color === '#800080' && d.el[K('pump')].color === '#800080' && d.el[K('ret0')].color !== '#800080', 'its pipes and the pump are purple', { did, flow: d.el[K('flow0')]?.color, pump: d.el[K('pump')]?.color });
  await shot('03-purple');

  console.log('== (j) a pipe drawn while the view is on');
  const n0 = (await legend())['Heating flow'];
  const drew = await page.evaluate(async () => {
    try {
      const Mm = await import('/assets/apps/bimcraft/dev/mep-model.js'), A = window.bimcraftPicture.ext;
      if (!A.S.data) A.prepareWorkspace();
      A.commit(Mm.placeRun({ storey: A.S.data.levels[0].guid, kind: 'pipe', system: 'hhw', mat: 'copper', cls: 'L', size: '1', points: [[1000, 5200, 1500], [5000, 5200, 1500]] }), { label: 'Pipe', verb: 'Drew' });
      return 'ok';
    } catch (e) { return String(e); }
  });
  await wait(4000);
  d = await drawn();
  const fresh = Object.entries(d.el).filter(([k, o]) => Number(k) > Math.max(...Object.values(M.ids)) && o.solid);
  ok(drew === 'ok' && fresh.length > 0 && fresh.every(([, o]) => o.color === '#800080') && (await legend())['Heating flow'] > n0, 'it appears in its system color at once', { drew, fresh: fresh.map(([, o]) => o.color), n0 });

  console.log('== (f) a saved view keeps storey 2 and the hidden cold water');
  await page.click('[data-svc-all]'); await page.click('[data-svc-step="-1"]'); await page.click('[data-svc-step="1"]'); await page.click('[data-svc-system="Cold water"]'); await wait(500);
  const saved = await page.evaluate(() => window.bimcraftServices.get());
  await page.click('[data-saved-views]');
  await page.fill('[data-view-name]', 'Level 2 services'); await page.click('[data-view-save]'); await wait(1200);
  await shot('04-saved');
  const bytes = await page.evaluate(() => window.bimcraftExplode.bytes());
  const picture = await drawn();
  await boot();
  await open(Uint8Array.from(bytes), 'services-saved.ifc');
  ok(await page.evaluate(() => !window.bimcraftServices.on()), 'the reloaded file opens plain');
  await page.click('[data-saved-views]'); await wait(800);
  await page.click('[data-views-panel] button:has-text("Level 2 services")'); await wait(2000);
  const got = await page.evaluate(() => window.bimcraftServices.get());
  d = await drawn();
  ok(JSON.stringify(got) === JSON.stringify(saved) && saved.storey && saved.hidden.join() === 'Cold water', 'the view brings back storey 2 and cold water hidden', { saved, got });
  ok(Object.keys(d.el).sort().join() === Object.keys(picture.el).sort().join() && d.el[K('flow1')].color === '#800080' && !d.el[K('cw1')] && !d.el[K('flow0')], 'the same picture state');
  await page.click('[data-views-panel] [data-views-close]').catch(() => {});
  await wait(500);
  await shot('05-view-opened');
  await toggle(); await wait(500);

  console.log('== (l) the assistant');
  const call = (name, args) => page.evaluate(async ([n, a]) => { const r = await window.bimcraftControl.handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: n, arguments: a } }, 'my-script'); return r.result || r.error; }, [name, args]);
  const r1 = await call('view_services', { storey: 'Level 1', systems: ['Heating flow'] });
  await wait(600);
  d = await drawn();
  ok(!r1.isError && d.el[K('flow0')]?.solid > 0 && !d.el[K('cw0')] && !d.el[K('flow1')], 'view_services: one storey, one system', r1);
  const r2 = await call('view_screenshot', { maxSize: 800 });
  const img = (r2.content || []).find((c) => c.type === 'image');
  ok(!!img && img.data.length > 2000, 'view_screenshot gives a picture', r2.isError ? r2 : undefined);
  if (img) fs.writeFileSync(path.join(SHOTS, '06-assistant.jpg'), Buffer.from(img.data, 'base64'));
  const r3 = await call('view_services', { on: false });
  ok(!r3.isError && await page.evaluate(() => !window.bimcraftServices.on()), 'view_services off', r3);

  console.log('== (k) two models');
  await boot();
  await open(M.text);
  await page.setInputFiles('[data-model-input]', { name: 'second.ifc', mimeType: 'application/x-step', buffer: Buffer.from(M2.text) });
  await page.waitForFunction(() => document.querySelector('[data-canvas]').viewer.layers.size === 2, null, { timeout: 120000 });
  await wait(2000);
  await toggle(); await wait(700);
  const solids = () => page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer; return [...v.layers.values()].map((L) => [...L.storeyGroups.values()].map((g) => g.visible).join()); });
  lg = await legend();
  ok(lg['Heating flow'] === 8 && lg[''] === 2, 'both models’ services are counted', lg);
  await page.click('[data-svc-step="-1"]'); await wait(500);
  const s2 = await solids();
  d = await drawn();
  const per = Object.entries(d.el).filter(([, o]) => o.solid).length;
  ok(s2.join('/') === 'true,false,false/true,false,false' && (await page.textContent('[data-svc-storey]')) === 'Level 1' && per === 14, 'the stepper goes by elevation over both models', { s2, per });
  await shot('07-two-models');
  await toggle(); await wait(500);
  ok((await solids()).join('/') === 'true,true,true/true,true,true', 'off: every storey of both back');
} catch (e) { fail++; console.log('  FAIL the run stopped: ' + e.message.split('\n').slice(0, 6).join(' | ')); await shot('99-stopped').catch(() => {}); }
const limited = problems.filter((p) => /status of 429/.test(p)), real = problems.filter((p) => !/status of 429/.test(p));
if (limited.length) console.log('  note ' + limited.length + ' loads refused with 429 (the server rate limit)');
ok(!real.length, 'no console errors', real.slice(0, 8));
console.log(`services: ${pass} ok, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
