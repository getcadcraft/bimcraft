#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-outside-shell.mjs — Design checks, Outside the shell (0.16 MW.1586), in the lab: headless, real page.
 *   timeout 300 node tools/bimcraft-test/browser-outside-shell.mjs [--part 1|2] [--shots dir]
 * Part 1: draw, list, Show, shorten, mark. Part 2: through the roof, Save as BCF, Issues, Problems, the tolerance.
 * A new building, four walls typed with the Wall tool, a balcony floor drawn with the Floor tool; the beams, the ceiling, the
 * roof and the beam changes go through the app's own operations (api.commit), not through their tools.
 * Fails on any console error. Run as root (a session for its own test admin).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const PART = Number(process.argv[process.argv.indexOf('--part') + 1]) === 2 ? 2 : 1;   // two halves, each under five minutes on a loaded server
const si = process.argv.indexOf('--shots');
const SHOTS = path.resolve(si > 0 ? process.argv[si + 1] : path.join(REPO, 'tmp/shots/mw1586'));
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 600) + ')' : '')); } };

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'mw1586'], { encoding: 'utf8' }).trim().split('\n').pop());
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch { /* another origin */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(90000);   // a shared server can be very busy
page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(250); await quiet(); };
const typed = async (v) => { await page.fill('[data-model-typed]', v); await page.press('[data-model-typed]', 'Enter'); await settled(); };
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
/** Run one of the app's own operations through the page's commit queue. body(M, state) returns the op. */
const commit = async (body, arg) => {
  await page.evaluate(async ([src, arg]) => {
    const map = JSON.parse(document.querySelector('script[type="importmap"]')?.textContent || '{"imports":{}}').imports;
    const script = [...document.querySelectorAll('script[src]')].map((x) => x.src).find((x) => /\/bimcraft\.js/.test(x)) || Object.keys(map).find((k) => /\/bimcraft\/dev\/model-ops\.js/.test(k));
    const urlOf = (f) => new URL(f, new URL(script, location.href)).href;
    const M = {};
    for (const f of ['model-ops.js', 'model-slabs.js', 'model-beams.js', 'model-walls.js', 'model-floors.js']) M[f.replace(/model-|\.js/g, '')] = await import(urlOf(f));
    const state = window.bimcraftPlan.state, make = new Function('return (' + src + ')')();
    window.bimcraftRes.api.commit(make(M, state, arg), { label: 'test', verb: 'x' });
  }, [body.toString(), arg ?? null]);
  await settled();
};
/** Read the model: an operation that writes nothing. */
const read = async (body) => { await commit((M, S, src) => M.ops.op((w) => { window.__read = (new Function('return (' + src + ')')())(M, w); return { ids: [] }; }), body.toString()); return page.evaluate(() => window.__read); };
const data = () => page.evaluate(() => { const S = window.bimcraftPlan.state; return { walls: S.data.walls.map((w) => ({ guid: w.guid, t: w.t })), levels: S.data.levels.map((l) => ({ id: l.id, guid: l.guid })) }; });
const openDesign = async () => { await page.click('[data-rtab="design"]'); await page.waitForSelector('[data-design-group="outsideshell"]', { timeout: 60000 }); };
const rerender = async () => { await page.evaluate(() => window.bimcraftDesignUi.render()); await page.waitForTimeout(300); };
const cards = () => page.$$eval('[data-design-group="outsideshell"] [data-design-finding]', (l) => l.map((c) => ({ id: c.dataset.designFinding, level: c.dataset.level, text: c.textContent.replace(/\s+/g, ' ') })));


try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 90000 }); await page.waitForTimeout(2000);
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Shell'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);

  const corners = [[0, 0], [10000, 0], [10000, 8000], [0, 8000]];
  if (PART === 1) {
    console.log('== four outside walls, typed');
    for (let i = 0; i < 4; i++) {
      await page.click('[data-mtool="wall"]'); await settled();
      await typed(corners[i].join(',')); await typed(corners[(i + 1) % 4].join(','));
      await page.keyboard.press('Escape'); await settled();
    }
  } else {
    console.log('== part 2: the walls by the app\'s own operation');
    await commit((M, S, c) => M.ops.op((w) => ({ ids: c.map((a, i) => M.walls.addWall(w, { storey: S.data.levels[0].id, a, b: c[(i + 1) % 4], typeKey: 'ext-2x6', height: 3000 }).id) })), corners);
  }
  const D = await data();
  ok(D.walls.length === 4, 'four walls');
  const face = 10000 + D.walls[0].t / 2;

  console.log('== a ceiling 100 past' + (PART === 1 ? ', a beam 400 past, a balcony floor' : '') + ', a roof');
  await commit((M, S, x) => M.beams.placeBeams({ storey: S.data.levels[0].guid, segs: [...(x ? [{ a: [8000, 2000], b: [x, 2000] }] : []), { a: [2000, 3000], b: [6000, 3000] }] }), PART === 1 ? face + 400 : 0);
  await commit((M, S, x) => M.ops.op((w) => { const r = M.slabs.addCeiling(w, { storey: S.data.levels[0].id, mode: 'outline', points: [[7000, 4000], [x, 4000], [x, 6000], [7000, 6000]], height: 2500, thickness: 13 }); return { id: r.id, ids: [r.id] }; }), face + 100);
  if (PART === 1) {
    await page.evaluate(() => window.bimcraftRes.api.setTool('drawfloor')); await settled();
    const uses = await page.$$eval('[data-fl-use] option', (o) => o.map((x) => x.value + ':' + x.textContent));
    ok(uses.includes('balcony:Balcony') && uses.includes('canopy:Canopy'), 'the Floor tool offers Balcony and Canopy', uses);
    await page.selectOption('[data-fl-use]', 'balcony'); await settled();
    for (const p of [[face, 500], [face + 1500, 500], [face + 1500, 1500], [face, 1500]]) { await page.evaluate((q) => window.bimcraftPlan.click(q, {}), p); await settled(); }
    await page.evaluate(() => document.querySelector('[data-fl-finish]').click()); await settled();
    await page.keyboard.press('Escape'); await settled();
    const got = await read((M, w) => M.floors.readDrawnFloors(w).map((f) => f.use));
    ok(got.includes('balcony'), 'a floor with the use Balcony is drawn outside the wall', got);
  }
  await commit((M, S) => M.ops.op((w) => { const r = M.slabs.addRoof(w, { storey: S.data.levels[0].id, seed: [5000, 4000] }); return { id: r.id, ids: [r.id] }; }));
  await openDesign(); await rerender();
  let c = await cards();

  if (PART === 1) {
    console.log('== (a) Design checks lists both');
    ok(c.length === 2, 'two findings: the beam and the ceiling (the balcony, the roof and the beam inside are not listed)', c);
    const beamCard = c.find((x) => /^shellpast/.test(x.id) && /Beam/i.test(x.text)), ceilCard = c.find((x) => /^shellpast/.test(x.id) && /Ceiling/i.test(x.text));
    ok(beamCard && /Past the outside face: 400 ?mm/.test(beamCard.text), 'the beam with 400', beamCard);
    ok(ceilCard && /Past the outside face: 100 ?mm/.test(ceilCard.text) && /Area outside/.test(ceilCard.text), 'the ceiling with 100 and its area', ceilCard);
    ok(beamCard && /Designer is responsible for confirming values/.test(beamCard.text) && !/\b(dc|model)\.[a-z]+\./.test(c.map((x) => x.text).join()), 'the confirm sentence; no raw keys');
    ok(/Outside the shell \(2\)/.test(await page.textContent('[data-design-group="outsideshell"] h3')), 'the group is headed Outside the shell (2)');
    await shot('a-findings');
    await page.click('[data-design-show="' + beamCard.id + '"]'); await page.waitForTimeout(800);
    const sel = await page.evaluate(() => window.bimcraftDesignUi.selected());
    ok(sel.length === 1 && beamCard.id.endsWith(sel[0]), 'Show selects the beam', sel);
    ok(/Selected 1 element/.test(await page.textContent('[data-status]')), 'and says so: ' + await page.textContent('[data-status]'));
    await shot('a-show');

    console.log('== (b) shorten the beam');
    await commit((M, S, [g, x]) => M.beams.changeBeam(g, { b: [x, 2000] }), [beamCard.id.split(':')[1], face - 300]);
    await openDesign(); await rerender();
    c = await cards();
    ok(c.length === 1 && c[0].id === ceilCard.id, 'its finding goes; the ceiling stays', c);

    console.log('== (c) Meant to stick out');
    await page.click('[data-design-fix="' + ceilCard.id + '"]'); await settled(); await rerender();
    ok((await cards()).length === 0, 'the ceiling marked: gone');
    await page.keyboard.press('Control+z'); await settled(); await rerender();
    ok((await cards()).length === 1, 'undo brings it back');
    await page.click('[data-design-fix="' + ceilCard.id + '"]'); await settled(); await rerender();
    await page.click('[data-rtab="props"]');
    await page.evaluate(() => { const S = window.bimcraftPlan.state; window.bimcraftVis.pick([window.bimcraftRes.api.kb() + S.data.derived.ceilings[0].id]); });
    await page.waitForSelector('[data-shell-mark-box]', { timeout: 30000 });
    ok(await page.isChecked('[data-shell-mark-box]'), 'Properties shows Meant to stick out ticked');
    await shot('c-properties');
    await page.uncheck('[data-shell-mark-box]'); await settled();
    await openDesign(); await rerender();
    ok((await cards()).some((x) => x.id === ceilCard.id), 'mark removed in the properties: it is back');
  } else {
    const ceilCard = c.find((x) => x.id.startsWith('shellpast:'));
    ok(c.length === 1 && !!ceilCard, 'the ceiling is listed', c);

    console.log('== (e) a beam raised through the roof');
    const inner = await read((M, w) => M.beams.readBeams(w).map((b) => b.guid));
    await commit((M, S, g) => M.beams.changeBeam(g, { topLevel: '', topOffset: 0, height: 4800 }), inner[0]);
    await openDesign(); await rerender();
    c = await cards();
    const roofCard = c.find((x) => x.id === 'shellroof:' + inner[0]);
    ok(roofCard && /Above the roof: [\d ,.]+ ?mm/.test(roofCard.text), 'reported with the height above the roof', c);
    await shot('e-roof');

    console.log('== (f) Save as BCF, open it in Issues');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-design-bcf="outsideshell"]')]);
    const file = path.join(SHOTS, dl.suggestedFilename()); await dl.saveAs(file);
    ok(/\.bcf$/.test(file) && fs.statSync(file).size > 500, 'saved ' + dl.suggestedFilename());
    await page.waitForTimeout(300);
    ok(/Saved 2 issues/.test(await page.textContent('[data-status]')), 'status: ' + await page.textContent('[data-status]'));
    const zipText = fs.readFileSync(file).toString('latin1');
    ok([ceilCard.id.split(':')[1], inner[0]].every((g) => zipText.includes('IfcGuid="' + g + '"')) && zipText.includes('CameraViewPoint'), 'the topics carry their elements and a viewpoint');
    await page.evaluate(() => { const d = document.querySelector('[data-issues-details]'); if (d) d.open = true; });
    await page.setInputFiles('[data-bcf-input]', file);
    await page.waitForFunction(() => window.bimcraftIssues.list().length >= 2, null, { timeout: 30000 });
    const issues = await page.evaluate(() => window.bimcraftIssues.list().map((x) => ({ title: x.title, n: x.selection.length })));
    ok(issues.length === 2 && issues.some((x) => /comes through the roof/.test(x.title)) && issues.some((x) => /sticks out past/.test(x.title)) && issues.every((x) => x.n === 1), 'both topics are in Issues with their elements', issues);
    await shot('f-issues');

    console.log('== (g) Problems');
    await page.waitForFunction(() => (window.ccProblems?.store?.list({ accepted: 'show' }) || []).filter((p) => /^design\.shell/.test(p.code)).length >= 2, null, { timeout: 45000 }).catch(() => {});
    const probs = await page.evaluate(() => (window.ccProblems?.store?.list({ accepted: 'show' }) || []).filter((p) => /^design\.shell/.test(p.code)).map((p) => p.text));
    ok(probs.length === 2 && probs.every((p) => /outside|roof/.test(p)) && !probs.join().includes('dc.'), 'Problems holds both', probs);

    console.log('== the tolerance setting');
    await openDesign();
    await page.evaluate(() => { document.querySelector('[data-design-limits]').open = true; });
    ok(/Outside the shell: tolerance/.test(await page.textContent('[data-design-limits]')), 'the tolerance is with the other limits');
    await page.fill('[data-design-limit="shellTol"]', '150 mm'); await page.press('[data-design-limit="shellTol"]', 'Enter'); await page.waitForTimeout(800);
    c = await cards();
    ok(!c.some((x) => x.id === ceilCard.id) && c.some((x) => x.id.startsWith('shellroof:')), 'with 150 typed the ceiling (100 past) is let go', c);
    await page.click('[data-design-limits-reset]'); await page.waitForTimeout(500);
    await shot('z-end');
  }
} catch (e) {
  ok(false, 'ran to the end', e.message);
  await shot('failed').catch(() => {});
}
ok(problems.length === 0, 'no console errors', problems.slice(0, 5).join(' | '));
await browser.close();
console.log(fail ? `\npart ${PART}: ${pass} ok, ${fail} FAILED` : `\npart ${PART}: all ok (${pass})`);
process.exit(fail ? 1 : 0);
