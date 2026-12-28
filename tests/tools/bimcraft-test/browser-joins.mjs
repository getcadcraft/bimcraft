#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-joins.mjs — MW.1531 (join, unjoin, switch join order) in the real page, /lab, headless:
 *   timeout 280 node tools/bimcraft-test/browser-joins.mjs [--shots <dir>]     run as root (a test admin session)
 * A 200 mm concrete wall 4 m long and 3 m high with a 400 x 400 concrete column in it; then a floor and a beam. The joins are made
 * with the tools and the Properties buttons; the other elements are placed by the building ops. Hand values beside each check.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com', M = '/assets/apps/bimcraft/dev/';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : '/tmp/mw1531-shots';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const near = (a, b, e = 0.001) => Math.abs(a - b) <= e;
const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimjoins'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' || /joins?:/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 60000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); await settled(); };
const look = async (x, y, scale) => { await page.evaluate(([x, y, s]) => { const pv = window.bimcraftPlan.view; pv.scale = s; pv.cx = x; pv.cy = y; pv.userMoved = true; pv.render(); }, [x, y, scale]); await page.waitForTimeout(200); };
const tool = async (name) => { await page.evaluate((n) => document.querySelector('[data-mtool="' + n + '"]').click(), name); await page.waitForTimeout(250); };
const commit = async (src) => { await page.evaluate(async ([src, M]) => {
  const X = {};
  for (const [k, f] of [['OPS', 'model-ops'], ['MW', 'model-walls'], ['MF', 'model-floors'], ['COL', 'model-columns'], ['BM', 'model-beams'], ['RS', 'res-sheets']]) { try { X[k] = await import(M + f + '.js'); } catch (e) { /* not needed by this step */ } }
  const A = window.bimcraftPicture.ext;
  A.commit(new Function('X', 'lv', 'S', 'return ' + src)(X, A.S.data.levels, A.S), { label: 'Test', verb: 'Drew' });
}, [src, M]); await settled(); };
/** Joinable elements with their stated volume (m³), their mesh volume, and what the plan draws. */
const read = () => page.evaluate(async (M) => {
  const JM = await import(M + 'joins-model.js'), CM = await import(M + 'cutters-model.js'), { ModelWriter } = await import(M + 'model-write.js');
  const ed = window.bimcraftPicture.ext.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), pv = window.bimcraftPlan.view, kb = window.bimcraftPicture.ext.kb();
  const QT = { wall: 'Qto_WallBaseQuantities', floor: 'Qto_SlabBaseQuantities', column: 'Qto_ColumnBaseQuantities', beam: 'Qto_BeamBaseQuantities' };
  const list = [...JM.joinElements(w).values()].map((e) => {
    const d = w.defNamed(e.id, QT[e.kind]);
    let net = null;
    for (const h of d?.line.Quantities || []) { const q = w.api.GetLine(w.mid, h.value, false); if (q.Name.value === 'NetVolume') net = Number(q.VolumeValue.value); }
    return { ...e, key: kb + e.id, net, mesh: CM.volumeOf(w, e.id) };
  });
  const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  const rows = pv.scene.walls || [];
  // lines of the walls' outline and of the cut elements' outlines that cross the column where it stands in the wall
  const crosses = (cx) => {
    const segs = [];
    for (const p of pv.scene.wallEdges || []) for (let i = 0; i < p.length; i++) { if (p.length === 2 && i) break; segs.push([p[i], p[(i + 1) % p.length]]); }
    for (const c of pv.scene.cut || []) for (let i = 0; i + 3 < c.segs.length; i += 4) segs.push([[c.segs[i], c.segs[i + 1]], [c.segs[i + 2], c.segs[i + 3]]]);
    return segs.filter(([a, b]) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return Math.abs(m[0] - cx) <= 200.5 && Math.abs(m[1]) <= 101 && Math.hypot(b[0] - a[0], b[1] - a[1]) > 1; }).length;
  };
  return { list, joins: JM.readJoins(w), openings: JM.joinOpenings(w).length, wallArea: rows.reduce((s, x) => s + (x.pieces || []).reduce((t, p) => t + area(p), 0), 0) / 1e6,
    lines: crosses(2000), linesAt3: crosses(3000), status: document.querySelector('[data-status]')?.textContent || '' };
}, M);
const one = (r, kind) => r.list.find((e) => e.kind === kind);
/** The section of the drawing set: cut face area (m²) by class. */
const section = () => page.evaluate(() => {
  const v = window.bimcraftRes.api.ask('sheetInput').sections[0].view, out = {};
  const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2e6;
  for (const c of v.cuts) out[c.cls] = (out[c.cls] || 0) + c.loops.reduce((s, l) => s + area(l), 0);
  return out;
});
const openPlan = async () => {
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(400);
};
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.walls'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Joins'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);

  console.log('== (a) a column standing in a wall');
  await commit(`X.OPS.drawWalls({ storey: lv[0].guid, segs: [{ a: [0, 0], b: [4000, 0] }], typeKey: 'concrete-200', height: 3000 })`);
  await commit(`X.COL.placeColumns({ storey: lv[0].guid, points: [[2000, 0]], width: 400, depth: 400, height: 3000 })`);
  await look(2000, 0, 0.25);
  let r = await read();
  ok(near(one(r, 'wall').net, 2.4) && near(one(r, 'column').net, 0.48) && r.lines > 0, 'before: both volumes whole, the wall lines run through the column', [one(r, 'wall').net, one(r, 'column').net, r.lines]);
  await shot('1-before');
  await page.click('[data-wall-tools] > summary');
  const menu = await page.evaluate(() => ['jjoin', 'junjoin', 'jswitch'].map((n) => { const b = document.querySelector('[data-wall-tools] [data-mtool="' + n + '"]'); return b && b.offsetParent !== null ? b.textContent.trim() : null; }));
  ok(menu.join('|') === 'Join|Unjoin|Switch join order', 'three tools on the Walls menu', menu);
  await page.click('[data-wall-tools] [data-mtool="jjoin"]'); await settled();
  await planClick(3400, 0); await planClick(2000, 160); await settled();
  r = await read();
  const w0 = one(r, 'wall'), c0 = one(r, 'column');
  ok(r.joins.length === 1 && r.joins[0].wins === c0.guid && r.openings === 1, 'Join: one join, the column wins, one opening', [r.joins, r.openings, r.status]);
  ok(near(w0.net, 2.16) && near(c0.net, 0.48) && near(w0.mesh, 2.16), 'wall 0.240 m3 smaller (stated and mesh), column unchanged', [w0.net, w0.mesh, c0.net]);
  ok(r.lines === 0, 'the plan shows one shape, no line between', r.lines);
  const sheetScene = await page.evaluate(() => { const A = window.bimcraftRes.api, s = A.sceneFor(A.S.data.levels[0].id); return { joined: s.walls.filter((w) => w.joinFill?.length).length, segs: s.cut.reduce((n, c) => n + c.segs.length, 0), edges: (s.wallEdges || []).length }; });
  ok(sheetScene.joined === 1 && sheetScene.segs === 0 && sheetScene.edges > 0, 'the scene a sheet draws is the joined one', sheetScene);
  await tool('select'); await look(2000, 0, 0.45); await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.cx -= 450; pv.render(); }); await page.waitForTimeout(300); await shot('2-joined');
  const sheet = await page.evaluate(async () => { const s = await window.bimcraftSheets.make(); return s ? { n: s.sheets.length, size: s.bytes.length } : null; });
  ok(sheet && sheet.n >= 1 && sheet.size > 1000, 'a sheet set is made from the joined model', sheet);
  await look(2000, 0, 0.25);

  console.log('== Properties and (l) refusals');
  await planClick(2000, 160); await planClick(3400, 0);
  const props = await page.evaluate(() => document.querySelector('[data-mp-join]')?.textContent || '');
  ok(/Column/.test(props) && /gives way/.test(props), 'Properties of the wall: Joined with the column, and who gives way', props);

  console.log('== (c) Switch join order');
  await page.click('[data-mp-join-switch]'); await settled();
  r = await read();
  ok(near(one(r, 'wall').net, 2.4) && near(one(r, 'column').net, 0.24) && near(one(r, 'column').mesh, 0.24), 'switched in Properties: the column drops 0.240, the wall is whole', [one(r, 'wall').net, one(r, 'column').net, one(r, 'column').mesh]);
  await shot('3-switched');
  await tool('jswitch'); await planClick(3400, 0); await settled();
  r = await read();
  ok(near(one(r, 'wall').net, 2.16) && near(one(r, 'column').net, 0.48), 'switched back with the tool', [one(r, 'wall').net, one(r, 'column').net]);

  console.log('== (g) move the column');
  const moveCol = (x, y) => commit(`X.COL.changeColumn(${JSON.stringify(c0.guid)}, { at: [${x}, ${y}] })`);
  await moveCol(3000, 0); r = await read();
  ok(near(one(r, 'wall').net, 2.16) && r.openings === 1 && r.linesAt3 === 0, '1 m along the wall: the join follows', [one(r, 'wall').net, r.openings, r.linesAt3]);
  await moveCol(3000, 2000); r = await read();
  ok(near(one(r, 'wall').net, 2.4) && r.openings === 0 && r.joins.length === 1 && near(r.wallArea, 0.8), '2 m out: the wall is whole, the join waits', [one(r, 'wall').net, r.openings, r.wallArea]);
  await moveCol(2000, 0); r = await read();
  ok(near(one(r, 'wall').net, 2.16) && r.openings === 1, 'moved back: joined again', one(r, 'wall').net);

  console.log('== (b) a wall of another material');
  const wg = one(r, 'wall').guid;
  await commit(`X.OPS.changeWall(${JSON.stringify(wg)}, { typeKey: 'cmu-8' })`);
  r = await read();
  const t8 = 7.625 * 25.4;
  ok(near(r.wallArea, (4000 - 400) * t8 / 1e6, 0.0005) && r.lines > 0, 'another material: the column outline shows and the wall stops at it', [r.wallArea, r.lines]);
  await shot('4-other-material');

  console.log('== (k) the walls schedule');
  const sch = await page.evaluate(() => { const s = window.bimcraftPicture.ext.schedules().walls; return { head: s.head, rows: s.rows }; });
  const net = sch.head.indexOf('Net volume');
  ok(net >= 0 && sch.head.includes('Cut away') && near(parseFloat(sch.rows[0][net]), one(r, 'wall').net, 0.0001), 'the schedule shows the net volume ' + one(r, 'wall').net, sch);

  console.log('== (h) Unjoin');
  await commit(`X.OPS.changeWall(${JSON.stringify(wg)}, { typeKey: 'concrete-200' })`);
  await tool('junjoin'); await planClick(3400, 0); await settled();
  r = await read();
  ok(r.joins.length === 0 && r.openings === 0 && near(one(r, 'wall').net, 2.4) && near(one(r, 'wall').mesh, 2.4) && near(one(r, 'column').net, 0.48) && near(r.wallArea, 0.8) && r.lines > 0, 'Unjoin: plan and volumes as before', [r.joins.length, r.openings, one(r, 'wall').net, r.wallArea, r.lines]);

  console.log('== Join everything that touches the selection');
  await tool('select'); await planClick(2000, 160); await tool('jjoin');
  await page.click('[data-join-touching]'); await settled();
  r = await read();
  ok(r.joins.length === 1 && near(one(r, 'wall').net, 2.16), 'the selected column joined to the wall it meets', [r.joins.length, r.status]);
  await page.keyboard.press('Control+z'); await settled();
  r = await read();
  ok(r.joins.length === 0 && near(one(r, 'wall').net, 2.4), 'one Undo takes it back', [r.joins.length, one(r, 'wall').net]);
  await page.keyboard.press('Control+y'); await settled();
  await tool('select');

  console.log('== (d) a floor running into the wall, in a section');
  await commit(`X.OPS.changeWall(${JSON.stringify(wg)}, { typeKey: 'cmu-8' })`);
  await commit(`X.MF.placeDrawnFloor({ storey: lv[0].guid, kind: 'concrete', thickness: 250, offset: 1500, points: [[500, -100], [1500, -100], [1500, 2000], [500, 2000]] })`);
  await page.evaluate(async (M) => { const RS = await import(M + 'res-sheets.js'), lv = window.bimcraftPicture.ext.S.data.levels[0].guid; window.bimcraftRes.api.commit(RS.placeSectionLine({ level: lv, a: [1000, -1500], b: [1000, 1500], name: 'P' }), { label: 'Section', verb: 'Placed' }); }, M);
  await settled();
  r = await read();
  const fl = one(r, 'floor'), W1 = one(r, 'wall').net, F1 = fl.net, over = 1.0 * (t8 / 1000) * 0.25, overShown = (t8 / 1000) * 0.25;
  const tw = t8 / 1000;
  await tool('jjoin'); await planClick(3200, 0);
  await page.evaluate((k) => { window.bimcraftPicture.ext.host.select([k]); }, fl.key);
  await tool('select'); await page.evaluate((k) => { window.bimcraftPicture.ext.host.select([k]); }, fl.key); await tool('jjoin');
  await page.click('[data-join-touching]'); await settled();
  r = await read();
  let s = await section();
  const slabJoin = r.joins.find((j) => j.a === fl.guid || j.b === fl.guid);
  ok(slabJoin?.wins === fl.guid && near(W1 - one(r, 'wall').net, over) && near(one(r, 'floor').net, F1), 'the slab wins: the wall gives way ' + over.toFixed(4), [W1 - one(r, 'wall').net, r.status]);
  const wallCls = Object.keys(s).find((k) => /Wall/i.test(k)), slabCls = Object.keys(s).find((k) => /Slab/i.test(k));
  ok(wallCls && slabCls && near(s[wallCls], tw * 2.75) && near(s[slabCls], 0.525), 'section: the slab runs through, the wall stops under and over it', s);
  await tool('select'); await page.evaluate((k) => { window.bimcraftPicture.ext.host.select([k]); window.bimcraftPicture.ext.renderProps(); }, fl.key); await page.waitForTimeout(300);
  await page.click('[data-mp-join-switch]'); await settled();
  r = await read(); s = await section();
  ok(near(one(r, 'wall').net, W1) && near(F1 - one(r, 'floor').net, over) && near(s[wallCls], tw * 3) && near(s[slabCls], 0.525 - overShown), 'switched: the wall through, the slab stops', [one(r, 'wall').net, W1, F1 - one(r, 'floor').net, s]);

  await commit(`X.OPS.changeWall(${JSON.stringify(wg)}, { typeKey: 'concrete-200' })`);
  s = await section();
  ok(near(Object.values(s).reduce((a, b) => a + b, 0), 0.6 + 0.525 - 0.05), 'of one material in the section: one outline, the overlap counted once', s);
  await shot('5a-section-wall-wins');
  await commit(`X.OPS.changeWall(${JSON.stringify(wg)}, { typeKey: 'cmu-8' })`);

  console.log('== (e) a beam resting in the wall');
  await commit(`X.BM.placeBeams({ storey: lv[0].guid, segs: [{ a: [3500, -600], b: [3500, 600] }], width: 200, depth: 400, height: 2600 })`);
  r = await read();
  const bm = one(r, 'beam'), W2 = one(r, 'wall').net;
  await tool('select'); await page.evaluate((k) => { window.bimcraftPicture.ext.host.select([k]); }, bm.key); await tool('jjoin');
  await page.click('[data-join-touching]'); await settled();
  r = await read();
  const pocket = 0.2 * (t8 / 1000) * 0.4;
  ok(near(W2 - one(r, 'wall').net, pocket) && near(W2 - one(r, 'wall').mesh - (W2 - 0), -0, 100) && near(one(r, 'beam').net, bm.net), 'the wall has the pocket (' + pocket.toFixed(4) + ' m3)', [W2 - one(r, 'wall').net]);
  ok(near(one(r, 'wall').mesh, one(r, 'wall').net, 0.001), '3D: the wall mesh is the net wall', [one(r, 'wall').mesh, one(r, 'wall').net]);
  await tool('select');

  console.log('== (j) three layers, (l) refusals');
  await commit(`X.OPS.drawWalls({ storey: lv[0].guid, segs: [{ a: [0, 5000], b: [4000, 5000] }], typeKey: 'int-100', height: 3000 })`);
  await commit(`X.COL.placeColumns({ storey: lv[0].guid, points: [[2000, 5000]], width: 400, depth: 400, height: 3000 })`);
  const layerRows = () => page.evaluate(() => { const s = window.bimcraftPicture.ext.schedules().layers; return s.nums.filter((n, i) => Math.abs(n[0] - 75) < 0.1 || Math.abs(n[0] - 12.5) < 0.1).map((n) => n[3]); });
  const lb = await layerRows();
  r = await read();
  const byX = (x) => r.list.filter((e) => e.kind === x), col3 = byX('column').pop(), wall3 = byX('wall').pop();
  await tool('select'); await page.evaluate((k) => { window.bimcraftPicture.ext.host.select([k]); }, col3.key); await tool('jjoin');
  await page.click('[data-join-touching]'); await settled();
  r = await read();
  const la = await layerRows(), drop = lb.map((v, i) => v - la[i]);
  const netDrop = wall3.net - r.list.find((e) => e.guid === wall3.guid).net, k = drop.reduce((a, b) => a + b, 0) / netDrop;   // the schedule's own volume unit
  ok(near(netDrop, 0.12) && drop.length === 3 && near(drop[0] / k, 0.015, 0.0005) && near(drop[1] / k, 0.09, 0.0005) && near(drop[2] / k, 0.015, 0.0005), 'each layer drops by its share, together the NetVolume change', [netDrop, drop]);
  const refusal = (a, b) => page.evaluate(async ([a, b, M]) => { const OPS = await import(M + 'model-ops.js'), A = window.bimcraftPicture.ext; A.commit(OPS.joinElementsOp([[a, b]]), { label: 'x', verb: 'x' }); await new Promise((r) => setTimeout(r, 600)); return document.querySelector('[data-status]')?.textContent || ''; }, [a, b, M]);
  const bc = await refusal(byX('beam')[0].guid, col3.guid);
  ok(/beam is already cut back/i.test(bc), 'beam with column is refused in words', bc);
  const ww = await refusal(byX('wall')[0].guid, wall3.guid);
  ok(/Walls join each other/.test(ww), 'wall with wall is refused in words', ww);
  await settled();

  console.log('== (f) 3D view');
  await page.click('[data-model-layout="3d"]').catch(() => {}); await page.waitForTimeout(1500);
  await shot('5-3d');
  await page.click('[data-model-layout="plan"]'); await settled();

  console.log('== (i) save as IFC, reopen');
  const was = await read(), wasSec = await section();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click()),
    page.getByRole('button', { name: 'Save anyway' }).click({ timeout: 6000 }).catch(() => {})]);
  const file = path.join(SHOTS, 'joins.ifc');
  await dl.saveAs(file);
  const text = fs.readFileSync(file, 'utf8');
  ok((text.match(/=\s*IFCOPENINGELEMENT\(/g) || []).length === was.openings && /CadCraft_Joins/.test(text), 'the file holds one opening for each cut and the join record', [(text.match(/=\s*IFCOPENINGELEMENT\(/g) || []).length, was.openings]);
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', file);
  await page.waitForFunction(() => window.bimcraftPicture?.ext?.ed(), null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  await openPlan();
  r = await read();
  const vols = (x) => x.list.map((e) => e.kind + ':' + e.net.toFixed(4) + ':' + e.mesh.toFixed(3)).sort().join(' ');
  ok(r.joins.length === was.joins.length && r.openings === was.openings && vols(r) === vols(was), 'reopened: the same joins, cuts and volumes', [vols(r), vols(was)]);
  await page.waitForFunction(() => window.bimcraftRes?.state?.secs?.length > 0, null, { timeout: 30000 }).catch(() => {});
  const s2 = await section();
  ok(Object.keys(wasSec).every((k) => near(wasSec[k], s2[k] || 0)), 'and the same section', [wasSec, s2]);
  await shot('6-reopened');
  const tris = () => page.evaluate(() => window.bimcraftVis ? window.bimcraftPicture.ext.host.viewer().allKeys().size : 0);
  const n1 = await tris();
  await page.setInputFiles('[data-model-input]', file);
  await page.waitForFunction((n) => window.bimcraftPicture.ext.host.viewer().allKeys().size > n, n1, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  ok(await tris() === 2 * n1, 'the same file added as a second model shows its elements', [n1, await tris()]);
  await shot('7-second-model');
} catch (e) { fail++; console.log('  FAIL script: ' + (e.stack || e.message)); await shot('error').catch(() => {}); }
console.log('problems: ' + (problems.length ? '\n' + [...new Set(problems)].slice(0, 15).join('\n') : 'none'));
console.log(pass + ' ok, ' + fail + ' failed');
await browser.close();
process.exit(fail ? 1 : 0);
