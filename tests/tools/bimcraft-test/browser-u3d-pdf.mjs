#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1681 U3D and 3D PDF export in the lab: node tools/bimcraft-test/browser-u3d-pdf.mjs (on the lab server)
 *  Sample house: U3D, reopened in ModelCraft; 3D PDF with a saved view (pdftoppm, the model taken back out); picked elements only;
 *  see-through kept. What a PDF reader that shows 3D makes of the page is not checked here. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
import { readU3d } from '../../lib/meshfmt/read-u3d.js';
import { readPdf3d } from '../../lib/meshfmt/read-pdf3d.js';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/shots/mw1681'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (d !== '' ? ' (' + d + ')' : '')); };
const info = (m) => console.log('  info ' + m);

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const problems = [];
const watch = (page, tag) => { page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /u3d-export/.test(m.text()))) problems.push(tag + ' console: ' + m.text() + ' ' + (m.location().url || '')); }); page.on('pageerror', (e) => problems.push(tag + ' pageerror: ' + e.message)); };
try {
  await ctx.addCookies(labCookie());
  const page = await ctx.newPage(); watch(page, 'bim');
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'networkidle', timeout: 120000 });
  info(await machine(page));
  const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
  const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
  await click('[data-sample-open]');
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 120000 });
  info(await status());
  // one saved 3D view, so the PDF has a named view besides the one on screen
  await click('[data-saved-views]');
  await page.waitForSelector('[data-view-save]', { timeout: 60000 });
  await page.click('[data-view-save]');
  await page.waitForSelector('[data-view-go="0"]', { timeout: 60000 }).catch(() => {});
  const saved = await page.locator('[data-view-go]').count();
  ok(saved >= 1, 'a 3D view is saved', saved);
  await click('[data-saved-views]');
  const count = async (k) => Number((await page.textContent(`[data-xrev-count="${k}"]`)).replace(/[^\d]/g, ''));
  const run = async (kind, set, name) => {
    // while the app is still working on what came before ("Still working on the last one…") a press does nothing: press again
    for (let i = 0; i < 12; i++) {
      await click(`[data-${kind}-export]`);
      if (await page.waitForSelector('[data-mesh-dialog][open]', { timeout: 6000 }).then(() => true, () => false)) break;
    }
    for (const [k, v] of Object.entries(set)) { if (k === 'onopen') await page.setChecked('[data-mesh-onopen]', v); else await page.selectOption(`[data-mesh-${k}]`, v); }
    const text = await page.textContent('[data-mesh-dialog]');
    await page.screenshot({ path: path.join(OUT, name + '-dialog.png') });
    await page.click('[data-mesh-go]');
    await page.waitForSelector('[data-xrev-sha]', { timeout: 120000 });
    const r = { dialog: text, objects: await count('objects'), triangles: await count('triangles') };
    await page.screenshot({ path: path.join(OUT, name + '-review.png') });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-xrev-download]')]);
    const file = path.join(OUT, dl.suggestedFilename()); await dl.saveAs(file);
    r.name = dl.suggestedFilename(); r.file = file; r.buf = fs.readFileSync(file); r.status = await status();
    return r;
  };

  // 1: U3D
  const u = await run('u3d', { scope: 'view' }, '1-u3d');
  ok(!/mesh\.dialog|u3dpdf\./.test(u.dialog + u.status), 'U3D: words, not keys, in the dialog and the status', u.status);
  const S = readU3d(u.buf, { merge: false });
  const tris = S.meshes.reduce((s, m) => s + m.counts.length, 0), levels = [...new Set(S.meshes.map((m) => m.parent))];
  const alphas = new Set(), colors = new Set();
  for (const m of S.meshes) for (let f = 0; f < m.counts.length && m.faceColors; f++) { colors.add(Array.from(m.faceColors.subarray(f * 4, f * 4 + 3)).map((v) => v.toFixed(2)).join()); if (m.faceColors[f * 4 + 3] < 0.99) alphas.add(m.name.split('_')[0]); }
  ok(u.name.endsWith('.u3d') && S.meshes.length === u.objects && tris === u.triangles, 'U3D: one node per element, counts as reviewed', `${S.meshes.length} elements, ${tris} triangles, ${u.buf.length} bytes`);
  ok(['Wall', 'Slab', 'Door'].every((k) => S.meshes.some((m) => m.name.startsWith(k + '_'))) && levels.length >= 2, 'U3D: elements by name under levels', levels.join(' | '));
  ok(colors.size >= 3 && alphas.size >= 1, 'U3D: colors, and see-through kept', `${colors.size} colors; see-through: ${[...alphas].join()}`);

  // 2: 3D PDF
  const p = await run('pdf3d', { scope: 'view', paper: 'a3', orient: 'landscape', onopen: true }, '2-pdf');
  const txt = p.buf.toString('latin1');
  ok(p.name.endsWith('.pdf') && txt.startsWith('%PDF-1.7') && /\/Subtype \/3D /.test(txt) && txt.includes('/A /PO'), '3D PDF: a page with a 3D annotation that starts on opening', p.buf.length + ' bytes; ' + p.status);
  const views = (txt.match(/\/Type \/3DView/g) || []).length;
  ok(views === 1 + saved, '3D PDF: the view on screen and the saved views', views);
  const back = await readPdf3d(p.buf);
  ok(back.meshes.length >= 1 && back.meshes.reduce((s, m) => s + m.counts.length, 0) === tris, '3D PDF: the same triangles come back out', back.meshes.length + ' meshes');
  const run2 = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 90000 });
  info(run2('pdfinfo', [p.file]).replace(/\n+/g, ' | '));
  run2('pdftoppm', ['-r', '70', '-png', '-singlefile', p.file, path.join(OUT, '2-pdf-page')]);
  ok(run2('pdftotext', [p.file, '-']).includes('meters, Y up'), '3D PDF: the title strip says meters, Y up');
  // the same model as the U3D export
  ok(txt.length > 1000 && back.meshes.length > 0, '3D PDF: read back');

  // 3: picked elements only
  const picked = await page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer; const ids = []; for (const L of v.layers.values()) for (const m of L.meshes) { const b = m.userData.batch; if (b) for (const k of b.elems.ids) if ((L.model.classOf.get(k - (L.model.keyBase || 0)) || '').startsWith('IfcWall')) ids.push(k); } const k = [...new Set(ids)].slice(0, 2); v.select(k); return v.selection.size; });
  const sel = await run('u3d', { scope: 'selection' }, '3-selection');
  const SS = readU3d(sel.buf, { merge: false });
  ok(picked === 2 && SS.meshes.length === 2 && SS.meshes.every((m) => m.name.startsWith('Wall_')), 'Picked: only the two picked walls are in the file', SS.meshes.map((m) => m.name).join(' '));
  const selPdf = await run('pdf3d', { scope: 'selection', paper: 'letter', orient: 'portrait', onopen: false }, '4-selection-pdf');
  run2('pdftoppm', ['-r', '60', '-png', '-singlefile', selPdf.file, path.join(OUT, '4-selection-pdf-page')]);
  const SP = await readPdf3d(selPdf.buf);
  ok(SP.meshes.length === 2 && selPdf.buf.toString('latin1').includes('/A /XA'), 'Picked: the 3D PDF holds the two walls, starts on a click', SP.meshes.length);
  const vis = await page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer; return { isolated: v.vis.isolated?.size ?? null, hidden: v.vis.hidden.size, bg: !!v.scene.background }; });
  ok(!vis.isolated && vis.bg, 'the 3D view is as it was after the still picture', JSON.stringify(vis));

  // 4: ModelCraft reopens the U3D
  const mc = await ctx.newPage(); watch(mc, 'model');
  await mc.goto(BASE + '/lab/modelcraft', { waitUntil: 'networkidle', timeout: 120000 });
  await mc.waitForFunction(() => window.modelcraft?.model, null, { timeout: 60000 });
  await mc.setInputFiles('[data-file-import]', { name: u.name, mimeType: 'model/u3d', buffer: u.buf });
  await mc.waitForFunction(() => { let n = 0; window.modelcraft.model.walk((d) => { if (d.mesh) n++; }); return n > 0; }, null, { timeout: 90000 }).catch(() => {});
  await mc.waitForTimeout(4000);
  const got = await mc.evaluate(() => {
    const M = window.modelcraft.model, paints = new Set(), names = []; let faces = 0, meshes = 0;
    M.walk((d) => { if (!d.mesh) return; meshes++; names.push(d.name); faces += d.mesh.nf; for (let f = 0; f < d.mesh.nf; f++) { const q = d.mesh.facePaint(f); if (q) paints.add(q); } });
    return { meshes, faces, paints: paints.size, names: names.slice(0, 5), dialog: document.querySelector('dialog[open]')?.textContent?.slice(0, 300) || '', said: document.querySelector('[data-status]')?.textContent || '' };
  });
  info('ModelCraft: ' + JSON.stringify(got));
  ok(got.faces >= tris - 50 && got.paints >= 2, 'ModelCraft: the U3D opens with its colors', `${got.meshes} meshes, ${got.faces} faces, ${got.paints} colors`);
  const extents = mc.getByRole('button', { name: 'Extents', exact: true });
  if (await extents.isEnabled().catch(() => false)) await extents.click();
  await mc.waitForTimeout(1500);
  await mc.screenshot({ path: path.join(OUT, '5-modelcraft.png') });
  // 5: a larger model with a curtain wall, when the public sample is on this machine; with step 1 and 2 these are the sample outputs
  const LARGE = path.join(REPO, '../testfiles/samples/Ifc4_SampleHouse.ifc'), KEEP = path.join(REPO, 'docs/market-builds/MW.1681-samples');
  fs.mkdirSync(KEEP, { recursive: true });
  fs.writeFileSync(path.join(KEEP, 'sample-house.u3d'), u.buf); fs.writeFileSync(path.join(KEEP, 'sample-house.pdf'), p.buf);   // the whole house (the picked exports reuse the names)
  if (fs.existsSync(LARGE)) {
    await mc.close(); await page.bringToFront();
    await page.reload({ waitUntil: 'networkidle', timeout: 120000 });   // a fresh page: the larger model alone
    await page.setInputFiles('input[data-file]', LARGE);
    await page.waitForFunction(() => /^Opened Ifc4/i.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 150000 });
    info(await status());
    const lu = await run('u3d', { scope: 'all' }, '6-large-u3d'), LS = readU3d(lu.buf, { merge: false });
    const glass = LS.meshes.filter((m) => /Curtain|Plate|Member|Window/i.test(m.name) && m.faceColors && Array.from(m.faceColors).some((v, i) => i % 4 === 3 && v < 0.99));
    ok(LS.meshes.length === lu.objects && glass.length >= 1, 'a larger model: every element written, see-through panes keep their opacity', `${LS.meshes.length} elements, ${glass.length} see-through: ${glass.slice(0, 3).map((m) => m.name).join(' ')}`);
    const lp = await run('pdf3d', { scope: 'view', paper: 'a3', orient: 'landscape', onopen: false }, '7-large-pdf');
    run2('pdftoppm', ['-r', '60', '-png', '-singlefile', lp.file, path.join(OUT, '7-large-pdf-page')]);
    ok((await readPdf3d(lp.buf)).meshes.length >= 1, 'a larger model: the 3D PDF reads back', lp.buf.length + ' bytes');
    fs.copyFileSync(lu.file, path.join(KEEP, 'larger-model.u3d')); fs.copyFileSync(lp.file, path.join(KEEP, 'larger-model.pdf'));
  } else info('no larger sample on this machine');
  const limited = problems.filter((x) => /status of 429 .*\/api\//.test(x));
  if (limited.length) info(limited.length + ' API requests answered 429 (rate limit on the test account)');
  problems.splice(0, problems.length, ...problems.filter((x) => !limited.includes(x)));
  ok(problems.length === 0, 'no console or page errors', problems.slice(0, 6).join(' || '));
} catch (e) {
  fail++; console.log('  FAIL run stopped: ' + e.message);
} finally {
  await browser.close();
}
console.log(`\nu3d-pdf: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
