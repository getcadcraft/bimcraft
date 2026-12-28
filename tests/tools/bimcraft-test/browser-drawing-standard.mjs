#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1687: the drawing standard in the real /lab/bimcraft page: dimension ends on screen, sheet,
 * PDF and DXF, undo, line types measured on a drawn sheet, a view's own pens, own standard, country and the offer, the standards file.
  *   timeout 290 node tools/bimcraft-test/browser-drawing-standard.mjs ; PART=2 the same again (own standard, country, file, reopen)   (shots in tmp/shots/mw-bim-1209/drawstd-*.png) */
import fs from 'node:fs';
import { start } from './mw-bim-harness.mjs';
const T = await start('drawstd', 'drawstd');
const { page, ok, shot } = T;
page.setDefaultTimeout(60000); page.setDefaultNavigationTimeout(90000);
await T.ctx.addInitScript(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch { /* none */ } });
const js = (fn, a) => page.evaluate(fn, a);
const depth = () => js(() => window.bimcraftLive.editor.changes.length);
const state = () => js(() => { const s = window.bimcraftDrawStd.state(); return { ends: s.ends, dashes: s.dashes, chosen: s.chosen, country: s.country, own: s.own.map((o) => [o.name, o.countries]), pen: window.bimcraftPens.state.ps.project?.set || '' }; });
const pens = () => js(() => document.querySelector('[data-mtool="pens"]')?.click()).then(() => page.waitForSelector('[data-ds-std]', { state: 'attached' }));
const choose = async (sel, val) => { await page.selectOption(sel, val); await T.settled(); await page.waitForTimeout(250); };
const undo = async () => { await js(() => document.querySelector('[data-undo]').click()); await T.settled(); await page.waitForTimeout(300); };
const download = async (click) => { const [dl] = await Promise.all([page.waitForEvent('download'), click()]); return fs.readFileSync(await dl.path()); };
const dxf = () => download(async () => { await js(() => document.querySelector('[data-model-cad]').click()); await page.waitForSelector('dialog[open] select, dialog[open] input[type=radio]'); await js(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); const s = d.querySelector('select'); if (s && [...s.options].some((o) => o.value === 'dxf')) s.value = 'dxf'; const r = d.querySelector('input[value="dxf"]'); if (r) r.checked = true; (d.querySelector('button[value="ok"]') || d.querySelector('.btn-plot')).click(); }); }).then((b) => b.toString('utf8'));
const pdf = () => download(() => js(() => document.querySelector('[data-model-print]').click())).then((b) => b.toString('latin1'));
const sheet = () => js(async () => { const RS = await import('/assets/apps/bimcraft/dev/res-sheets.js'); return JSON.stringify(RS.planSheet('1', 'P', window.bimcraftPlan.view.scene, { paper: 'a3', units: 'mm' }).items); });
const filled = (s) => JSON.parse(s).filter((i) => i.t === 'fill' && i.g === 0 && !i.color).length;
const canvas = () => js(() => window.bimcraftPlan.view.canvas.toDataURL());
const redraw = () => js(() => { const pv = window.bimcraftPlan.view; pv.render(); return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 100))); });
const stripDate = (p) => p.replace(/\d{4}-\d{2}-\d{2}/g, 'D').replace(/\/(CreationDate|ModDate)[^\n]*/g, '').replace(/\/ID \[[^\]]*\]/g, '');
const PART = process.env.PART || '1';
try {
if (PART === '1') {
  await T.newPlan();
  await js(() => { const pv = window.bimcraftPlan.view; pv.scale *= 0.6; pv.render(); });
  await T.tool('wall');
  for (const [x, y] of [[0, 0], [6000, 0], [6000, 4000], [0, 4000], [0, 0]]) { await T.planClick(x, y); await T.settled(); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  for (const [a, b, c] of [[[0, 0], [6000, 0], [3000, -1100]], [[6000, 0], [6000, 4000], [7100, 2000]], [[0, 0], [0, 4000], [-1100, 2000]]]) {
    await T.tool('dimPts'); await T.planClick(...a); await T.planClick(...b); await T.planClick(...c); await T.settled();
  }
  await T.tool('dimAngle'); await T.planClick(3000, 0); await T.planClick(0, 2000); await T.planClick(1100, 1100); await T.settled();
  await T.tool('select'); await redraw();
  const nDim = await js(() => window.bimcraftAnnos.items().map((a) => a.kind));
  ok(nDim.filter((k) => k === 'dim').length === 3 && nDim.includes('angle'), 'three linear dimensions and one angle dimension', nDim);

  console.log('== (d) as before, and Metric, ticks changes nothing');
  const sheet0 = await sheet(), dxf0 = await dxf(), pdf0 = stripDate(await pdf());
  await pens(); await redraw(); const cv0 = await canvas(); await shot('ticks');
  ok(await page.isVisible('[data-ds-std]'), 'the Drawing standard row is in the Pens panel');
  ok((await page.textContent('[data-ds-starting]')).startsWith('Built-in standards are starting sets'), 'the starting-sets line is shown');
  const n0 = await depth();
  await choose('[data-ds-std]', 'b:metric-ticks');
  ok((await depth()) === n0 + 1, 'choosing is one undo step', [n0, await depth()]);
  ok((await sheet()) === sheet0 && (await dxf()) === dxf0 && stripDate(await pdf()) === pdf0, 'Metric, ticks: sheet, DXF and PDF identical');
  await undo();

  console.log('== (a) Metric, arrows / (b) Metric, dots');
  for (const [id, kind, block, size] of [['b:metric-arrows', 'arrow', '_CLOSEDFILLED', '2.5'], ['b:metric-dots', 'dot', '_DOT', '1.2']]) {
    const d = await depth();
    await choose('[data-ds-std]', id); await redraw();
    const st = await state();
    ok(st.ends.kind === kind && st.pen === 'follow' && (await depth()) === d + 1, kind + ': one step sets ends and pen set', st);
    ok((await canvas()) !== cv0, kind + ': the screen drawing changed');
    await shot(kind);
    const s = await sheet(), p = stripDate(await pdf()), x = await dxf();
    ok(filled(s) >= 8, kind + ': the sheet has a filled end at all 8 dimension ends', filled(s));
    ok(p !== pdf0 && (p.match(/h\n?\s*f\b/g) || []).length > (pdf0.match(/h\n?\s*f\b/g) || []).length, kind + ': the PDF fills the ends', [(p.match(/h\n?\s*f\b/g) || []).length, (pdf0.match(/h\n?\s*f\b/g) || []).length]);
    ok(x.includes(block) && /\n342\r\n/.test(x) && new RegExp('\\n 41\\r\\n' + size.replace('.', '\\.') + '\\r\\n').test(x) && /\n142\r\n0(\.0)?\r\n/.test(x), kind + ': DXF DIMSTYLE has the end block, size and no tick size');
    if (kind === 'arrow') fs.writeFileSync('/tmp/drawstd-arrows.dxf', x);
    await undo();
    ok((await state()).ends.kind === 'tick' && (await sheet()) === sheet0 && (await dxf()) === dxf0, kind + ': one Undo gives ticks back');
  }

  console.log('== changed by hand');
  await choose('[data-ds-std]', 'b:metric-arrows');
  await choose('[data-ds-end]', 'open');
  ok((await page.textContent('[data-ds-std] option:checked')).includes('(changed)'), 'a hand change shows "(changed)"', await page.textContent('[data-ds-std] option:checked'));
  await page.fill('[data-ds-size]', '3'); await page.press('[data-ds-size]', 'Tab'); await T.settled();
  ok((await state()).ends.size === 3, 'the size typed is kept');

  console.log('== (c) own line types');
  await js(() => document.querySelector('[data-ds-linesbtn]').click());
  await page.fill('[data-ds-dash="hidden"]', '6, 2'); await page.fill('[data-ds-dash="grid"]', '9, 2, 1, 2'); await page.click('[data-ds-ok]'); await T.settled();
  ok(JSON.stringify((await state()).dashes) === JSON.stringify({ hidden: [6, 2], grid: [9, 2, 1, 2] }), 'the line types are kept', (await state()).dashes);
  const meas = await js(async () => {
    const RS = await import('/assets/apps/bimcraft/dev/res-sheets.js'), PDF = await import('/assets/apps/bimcraft/dev/model-pdf.js');
    const scene = { walls: [{ key: 'w', guid: 'w', poly: [[0, 0], [8000, 0], [8000, 200], [0, 200]] }], cut: [], below: [], rooms: [], dims: [], grids: [], symbols: [{ guid: 'x', dashed: [[0, 1000, 8000, 1000]] }] };
    const s = RS.planSheet('1', 'P', scene, { paper: 'a3', units: 'mm' });
    const it = s.items.find((i) => i.lk === 'hidden');
    const only = RS.sheetSvg({ items: [it] }, { paper: 'a3' });
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(only.replace(/stroke-linecap="round"/g, 'stroke-linecap="butt"')); await img.decode();
    const PX = 10, W = 420 * PX, H = 297 * PX, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
    const data = g.getImageData(0, 0, W, H).data, dark = (x, y) => data[(y * W + x) * 4] < 160;
    let row = -1, most = 0;
    for (let y = 0; y < H; y++) { let n = 0; for (let x = 0; x < W; x++) if (dark(x, y)) n++; if (n > most) { most = n; row = y; } }
    const runs = []; let run = 0;
    for (let x = 0; x < W; x++) { if (dark(x, row)) run++; else if (run) { runs.push(run / PX); run = 0; } }
    const p = new TextDecoder('latin1').decode(PDF.planPdf(scene, { units: 'mm', paper: 'a3' }).bytes);
    const m = p.match(/\[([\d.]+) ([\d.]+)\] 0 d/);
    return { dash: it.dash, runs: runs.slice(1, 5), pdf: m ? [Number(m[1]) / 72 * 25.4, Number(m[2]) / 72 * 25.4] : null };
  });
  ok(meas.runs.length >= 3 && meas.runs.every((v) => Math.abs(v - 6) / 6 < 0.05), 'sheet picture: the hidden dash measures 6 mm within 5 %', meas);
  ok(meas.pdf && Math.abs(meas.pdf[0] - 6) / 6 < 0.05 && Math.abs(meas.pdf[1] - 2) / 2 < 0.05, 'PDF: dash 6 mm, gap 2 mm', meas.pdf);
  const xl = await js(async () => {
    const CAD = await import('/assets/apps/bimcraft/dev/plan-cad.js');
    const scene = { walls: [{ key: 'w', guid: 'w', poly: [[0, 0], [8000, 0], [8000, 200], [0, 200]] }], cut: [], below: [], rooms: [], dims: [], grids: [], symbols: [{ guid: 'x', dashed: [[0, 1000, 8000, 1000]] }] };
    return new TextDecoder().decode(CAD.cadFile(CAD.planCad(scene, { units: 'mm', ratio: 100 }), 'dxf').bytes);
  });
  ok(/CC_DASH_1/.test(xl) && / 49\r\n6\r\n 74\r\n0\r\n 49\r\n-2\r\n/.test(xl), 'DXF: a linetype holds the pattern 6, 2');

  console.log('== (g) a view with its own pen set keeps it');
  await choose('[data-ps-target]', 'view'); await choose('[data-ps-set]', 's20');
  await choose('[data-ds-std]', 'b:metric-dots');
  const own = await js(() => ({ views: [...window.bimcraftPens.state.ps.views.values()].map((v) => v.set), note: document.querySelector('[data-ds-ownviews]').textContent }));
  ok(own.views[0] === 's20' && /^1 view/.test(own.note), 'the view keeps s20 and the row counts it', own);

} else {
  console.log('== own standard, country, offer');
  await T.newPlan();
  await pens();
  await choose('[data-ds-std]', 'b:metric-dots');
  await choose('[data-ds-end]', 'open');
  await js(() => document.querySelector('[data-ds-linesbtn]').click());
  await page.fill('[data-ds-dash="hidden"]', '6, 2'); await page.click('[data-ds-ok]'); await T.settled();
  await js(() => document.querySelector('[data-ds-saveown]').click());
  await page.fill('[data-ds-name]', 'Office drawings'); await page.selectOption('[data-ds-countries]', ['CH', 'LI']); await page.click('[data-ds-ok]'); await T.settled();
  let st = await state();
  ok(st.own.length === 1 && st.own[0][0] === 'Office drawings' && [...st.own[0][1]].sort().join() === 'CH,LI' && st.chosen.startsWith('o'), 'saved as own, tied to two countries', st);
  await shot('panel');
  await choose('[data-ds-std]', 'b:metric-ticks');
  const before = await state(), dB = await depth();
  // a ticked regulation pack's country is offered for the empty field
  await js(async () => {
    const MO = await import('/assets/apps/bimcraft/dev/model-ops.js');
    window.bimcraftLive.editor.modelChange(MO.op((w) => { const pj = w.api.GetLineIDsWithType(w.mid, w.W.IFCPROJECT).get(0); w.upsertPset(pj, 'CadCraft_Regulations', [['Settings', 'IFCTEXT', JSON.stringify({ format: 'cc-regs-drawing', packs: ['us-irc-2021'] })]]); return { id: pj, ids: [] }; }));
  });
  await js(() => document.querySelector('[data-pi-open]').click());
  await page.waitForSelector('[data-pi-country]');
  const offered = await page.waitForSelector('[data-pi-countryoffer]', { timeout: 15000 }).then((e) => e.getAttribute('data-pi-countryoffer'), () => null);
  ok(offered === 'US', 'the ticked pack’s country is offered, not set', [offered, (await state()).country]);
  await page.selectOption('[data-pi-country]', 'CH');
  await page.waitForSelector('[data-ds-offer]');
  const msg = await page.textContent('[data-ds-offer] p');
  ok(msg.includes('Office drawings') && msg.includes('Switzerland'), 'the card offers the tied standard', msg);
  await shot('offer');
  const d1 = await depth();
  await page.click('[data-ds-notnow]');
  st = await state();
  ok((await depth()) === d1 && st.chosen === before.chosen && st.ends.kind === before.ends.kind, '(e) Not now changes nothing', st);
  await page.selectOption('[data-pi-country]', ''); await T.settled(); await page.waitForTimeout(500); await page.selectOption('[data-pi-country]', 'CH');
  await page.waitForSelector('[data-ds-offer]');
  const d2 = await depth();
  await page.click('[data-ds-use]'); await T.settled(); await page.waitForTimeout(300);
  st = await state();
  ok((await depth()) === d2 + 1 && st.ends.kind === 'open' && st.dashes.hidden?.join() === '6,2', '(e) Use sets all three in one step', st);
  await js(() => [...document.querySelectorAll('dialog[open]')].forEach((d) => d.close()));
  await undo();
  ok((await state()).ends.kind === before.ends.kind, 'and one Undo takes it back');
  await js(() => document.querySelector('[data-redo]')?.click()); await T.settled();

  console.log('== (f) standards file into a new project, (h) save and reopen');
  const std = await download(() => js(() => document.querySelector('[data-std-save]').click()));
  ok(std.toString().includes('"drawingStandards"') && std.toString().includes('Office drawings'), 'the standards file holds it');
  const ifc = await download(() => js(() => document.querySelector('[data-save]').click()));
  fs.writeFileSync('/tmp/drawstd-saved.ifc', ifc);
  const kept = await state();
  await T.load(ifc, 'reopen.ifc');
  await js(() => document.querySelector('[data-model-layout="plan"]')?.click());
  await page.waitForFunction(() => window.bimcraftPlan?.state?.data && window.bimcraftDrawStd, null, { timeout: 30000 });
  await T.settled(); await page.waitForTimeout(800);
  const re = await state();
  ok(JSON.stringify(re) === JSON.stringify(kept), '(h) reopened: ends, dashes, chosen, country, own, pen set all kept', [kept, re]);
  await page.goto('https://getcadcraft.com/lab/bimcraft', { waitUntil: 'load' });
  await T.newPlan();
  await pens();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), js(() => document.querySelector('[data-std-read]').click())]);
  await fc.setFiles({ name: 'o.ccstandards.json', mimeType: 'application/json', buffer: std });
  await page.waitForSelector('[data-std-dialog]');
  ok((await page.textContent('[data-std-dialog]')).includes('Drawing standards'), 'the dialog names the section');
  await js(() => { document.querySelector('[data-std-all]').click(); document.querySelector('[data-std-ok]').click(); });
  await T.settled(); await page.waitForTimeout(500);
  const names = await page.$$eval('[data-ds-std] option', (o) => o.map((x) => x.textContent));
  ok(names.includes('Office drawings'), '(f) imported: listed in the new project', names);
  await js(() => window.bimcraftDrawStd.setCountry('LI')); await T.settled();
  const m2 = await page.textContent('[data-ds-offer] p').catch(() => '');
  ok(m2.includes('Office drawings') && m2.includes('Liechtenstein'), '(f) offered when the country matches', m2);
  await page.click('[data-ds-notnow]');

  console.log('== the released BimCraft reads the saved file');
  const rel = await T.ctx.newPage();
  const errs = [];
  rel.on('pageerror', (e) => errs.push(e.message));
  await rel.goto('https://getcadcraft.com/use/bimcraft', { waitUntil: 'load' });
  await rel.waitForSelector('[data-file]', { state: 'attached', timeout: 60000 });
  await rel.setInputFiles('[data-file]', '/tmp/drawstd-saved.ifc');
  const opened = await rel.waitForFunction(() => !!window.bimcraftLive?.editor, null, { timeout: 60000 }).then(() => true, () => false);
  ok(opened && !errs.length, '(h) the released BimCraft opens it without an error', [opened, errs.slice(0, 2)]);
  await rel.close();
}
} catch (e) { ok(false, 'script error', String(e.stack || e).slice(0, 600)); }
await T.finish();
