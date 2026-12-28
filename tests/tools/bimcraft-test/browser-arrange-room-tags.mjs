#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1283: Arrange room tags in the real /lab/bimcraft page.
 *   tools/gpu-remote/run.sh --session mw1283 --lab --timeout 600 -- tools/bimcraft-test/browser-arrange-room-tags.mjs */
import fs from 'node:fs';
import { start } from './mw-bim-harness.mjs';
console.log('== starting');
process.on('exit', (c) => console.log('== node exit ' + c));
const T = await start('mw1283a', 'mw1283a', { viewport: { width: 1920, height: 1300 } });
const { page, ok, shot } = T;
page.setDefaultTimeout(90000); page.setDefaultNavigationTimeout(120000);
await T.ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-workspace', 'standard'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch { /* another origin */ } });
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
/** Every room tag: its store row and the box the plan draws. */
const tags = () => page.evaluate(() => {
  const S = window.bimcraftSpaces.read(), pv = window.bimcraftPlan.view;
  return S.tags.filter((t) => t.kind === 'room').map((t) => {
    const sym = pv.scene.symbols.find((s) => s.tagFrame && s.key % 1e12 === t.id) || pv.scene.symbols.find((s) => s.tagFrame && String(s.key).endsWith(String(t.id)));
    return { guid: t.guid, offset: t.offset.map(Math.round), leader: t.leader, auto: t.auto, box: sym?.box || null, line: sym?.leader || null, at: sym?.at || null, text: sym?.texts.map((x) => x.text).join(' | ') };
  });
});
const walls = () => page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => ({ a: w.a, b: w.b, t: w.t })));
const TABLE = [6300, 5600, 7700, 6400];
const over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const hits = (w, box) => { const pad = w.t / 2, x0 = box[0] - pad, y0 = box[1] - pad, x1 = box[2] + pad, y1 = box[3] + pad, dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1]; let u0 = 0, u1 = 1;
  for (const [p, q] of [[-dx, w.a[0] - x0], [dx, x1 - w.a[0]], [-dy, w.a[1] - y0], [dy, y1 - w.a[1]]]) { if (p === 0) { if (q < 0) return false; continue; } const r = q / p; if (p < 0) { if (r > u1) return false; u0 = Math.max(u0, r); } else { if (r < u0) return false; u1 = Math.min(u1, r); } } return u0 <= u1; };
async function clean(label) {
  const G = await tags(), W = await walls();
  ok(G.length === 6 && G.every((g) => g.box), label + ': six tags drawn', G.map((g) => !!g.box));
  ok(G.every((g) => !W.some((w) => hits(w, g.box))), label + ': no tag box crosses a wall', G.filter((g) => W.some((w) => hits(w, g.box))).map((g) => g.text));
  ok(G.every((g) => !over(g.box, TABLE)), label + ': none on the table', G.filter((g) => over(g.box, TABLE)).map((g) => g.text));
  ok(G.every((g, i) => G.every((h, j) => i === j || !over(g.box, h.box))), label + ': no two overlap');
  return G;
}
const key = (g) => JSON.stringify([g.map((x) => [x.guid, x.offset, !!x.leader]).sort()]);
const arrange = async () => { await T.tool('tagroom'); await click('[data-sp-arrange]'); await T.settled(); return status(); };

await T.newPlan();
await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(600);
await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.render(); });
console.log('    layout ' + await page.evaluate(() => document.querySelector('main')?.dataset.wsLayout) + ', plan ' + await page.evaluate(() => { const r = window.bimcraftPlan.view.canvas.getBoundingClientRect(); return Math.round(r.width) + ' x ' + Math.round(r.height); }));
await shot('000-start');
ok(await page.evaluate(() => { const c = window.bimcraftPlan.view.canvas, r = c.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === c; }), 'the middle of the plan is free of the bars');
await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.scale *= 0.45; pv.render(); });
console.log('== six rooms: an L, a room with a table, a small closet, three plain ones');
const chain = async (pts) => { await T.tool('wall'); for (const [x, y] of pts) { await T.planClick(x, y); await T.settled(); } await page.keyboard.press('Escape'); await page.waitForTimeout(150); };
await chain([[0, 0], [12000, 0], [12000, 8000], [0, 8000], [0, 0]]);
await chain([[0, 4000], [12000, 4000]]);
await chain([[5000, 4000], [5000, 8000]]);
await chain([[2500, 8000], [2500, 6000], [5000, 6000]]);
await chain([[9000, 4000], [9000, 8000]]);
await chain([[900, 0], [900, 1200], [0, 1200]]);
await T.tool('family');
await page.selectOption('[data-fam-pfam]', 'fam-table');
await T.planClick(7000, 6000); await T.settled();
await page.keyboard.press('Escape');
console.log('== Tag all puts new tags clear');
await T.tool('tagroom'); await click('[data-sp-tagall]'); await T.settled();
let G = await clean('tag all');
await shot('00-tag-all');
await page.evaluate(() => document.querySelector('[data-mtool="select"]')?.click());
await page.keyboard.press('Control+z'); await T.settled();
ok((await tags()).length === 0, 'one Ctrl+Z takes the six tags back');
const spots = [[500, 6500], [4200, 7000], [7000, 6000], [9500, 5000], [8000, 500], [450, 600]];
await T.tool('tagroom');
for (const [x, y] of spots) { await T.planClick(x, y); await T.settled(); }
G = await tags();
ok(G.length === 6 && G.every((g) => !g.auto), 'six tags placed by hand (on walls, the table, in the closet)', G.length);
const byHand = key(G);
const W0 = await walls();
ok(G.some((g) => W0.some((w) => hits(w, g.box)) || over(g.box, TABLE)), 'some of them clash before arranging');
await shot('01-by-hand');

console.log('== Arrange room tags');
let said = await arrange();
console.log('    status: ' + said);
ok(/^6 tags: \d moved, 1 with a leader, 0 could not be placed\./.test(said), 'the result line', said);
G = await clean('arranged');
const led = G.filter((g) => g.leader);
ok(led.length === 1 && led[0].line && led[0].line[1][0] > 100 && led[0].line[1][0] < 800 && led[0].line[1][1] > 100 && led[0].line[1][1] < 1100, 'the closet tag is outside with a leader ending in the closet', led.map((g) => g.line));
const L = G.filter((g) => g.box[2] < 5000 && g.box[1] > 4000 && !g.leader);
ok(L.some((g) => !over(g.box, [2500, 6000, 5000, 8000])), 'a tag lies inside the L, clear of the notch');
const arranged = key(G);
await shot('02-arranged');

console.log('== one Ctrl+Z');
await page.evaluate(() => document.querySelector('[data-mtool="select"]')?.click());
await page.keyboard.press('Control+z'); await T.settled(); await page.waitForTimeout(500);
G = await tags();
ok(key(G) === byHand, 'all tags back where they were', G.map((g) => g.offset));
said = await arrange();
G = await tags();
ok(key(G) === arranged, 'arranging again gives the same places');
said = await arrange();
ok(/^6 tags: 0 moved/.test(said), 'a third run moves nothing', said);

console.log('== the PDF keeps the places and the leader');
const P = await tags();
const [pd] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.querySelector('[data-model-print]').click())]);
const pdf = fs.readFileSync(await pd.path(), 'latin1');
const spot = (num) => { const m = pdf.match(new RegExp('([-\\d.]+) ([-\\d.]+) Tm \\(' + num + '\\) Tj')); return m && [Number(m[1]), Number(m[2])]; };
const numbered = P.map((g) => ({ g, at: g.at, p: spot(g.text.split(' |')[0]) })).filter((x) => x.p);
ok(numbered.length === 6, 'the PDF holds the six tags', numbered.length);
const [a1, b1] = [numbered[0], numbered.slice(1).sort((u, v) => Math.abs(v.at[0] - numbered[0].at[0]) - Math.abs(u.at[0] - numbered[0].at[0]))[0]];
const k = (b1.p[0] - a1.p[0]) / (b1.at[0] - a1.at[0]);
ok(numbered.every((x) => Math.abs(x.p[0] - a1.p[0] - k * (x.at[0] - a1.at[0])) < 1), 'each where the plan has it', k);
const lead = P.find((g) => g.line), d = [k * (lead.line[1][0] - lead.line[0][0]), k * (lead.line[1][1] - lead.line[0][1])];
const segs = [...pdf.matchAll(/([-\d.]+) ([-\d.]+) m\s+([-\d.]+) ([-\d.]+) l/g)].map((m) => m.slice(1).map(Number));
ok(segs.some(([x0, y0, x1, y1]) => Math.abs(x1 - x0 - d[0]) < 0.3 && Math.abs(y1 - y0 - d[1]) < 0.3), 'and the leader line', d);

console.log('== Keep tags I moved');
await T.planClick(10500, 7200); await T.settled();   // Tag Room on a tagged room moves its tag there: a hand move
G = await tags();
const hand = G.find((g) => !g.auto);
ok(!!hand, 'one tag moved by hand');
await click('[data-sp-keep]');
said = await arrange();
let K = (await tags()).find((g) => g.guid === hand.guid);
ok(JSON.stringify(K.offset) === JSON.stringify(hand.offset) && /0 moved/.test(said), 'ticked: it stays', [K.offset, hand.offset, said]);
await click('[data-sp-keep]');
said = await arrange();
K = (await tags()).find((g) => g.guid === hand.guid);
ok(JSON.stringify(K.offset) !== JSON.stringify(hand.offset) && /1 moved/.test(said), 'not ticked: it is moved too', said);

console.log('== 1:50');
const h100 = (await tags())[0].box;
await page.evaluate(() => { const S = window.bimcraftPlan.state, g = S.data.levels.find((l) => l.id === S.level).guid; (document.querySelector('[data-pb-range="' + g + '"]') || document.querySelector('[data-pb-range]'))?.click(); });
await page.waitForSelector('[data-pv-dialog] [data-pv-scale]', { timeout: 15000 });
await page.selectOption('[data-pv-dialog] [data-pv-scale]', '50');
await click('[data-pv-ok]'); await T.settled();
const h50 = (await tags())[0].box;
console.log('    plan scale ' + await page.evaluate(() => window.bimcraftPlan.view.scene.scale));
ok(h50[3] - h50[1] < (h100[3] - h100[1]) * 0.75, 'the boxes are smaller at 1:50', [h100[3] - h100[1], h50[3] - h50[1]]);
said = await arrange();
console.log('    status: ' + said);
await clean('1:50');
await shot('03-1-50');

console.log('== the saved IFC keeps places and the leader');
const before = await tags();
const [dl] = await Promise.all([page.waitForEvent('download'), click('[data-save]')]);
const text = fs.readFileSync(await dl.path(), 'utf8');
ok(/'LeaderX'/.test(text) && /IFCGEOMETRICCURVESET/.test(text), 'the file holds the leader and its line');
await T.load(Buffer.from(text), 'mw1283.ifc');
await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
await page.waitForFunction(() => window.bimcraftPlan?.state?.data && window.bimcraftSpaces?.read().tags.length >= 6, null, { timeout: 90000 });
await T.settled();
const after = await page.evaluate(() => window.bimcraftSpaces.read().tags.map((t) => [t.guid, t.offset.map(Math.round), !!t.leader]).sort());
ok(JSON.stringify(after) === JSON.stringify(before.map((x) => [x.guid, x.offset, !!x.leader]).sort()), 'reopened: the same places and leader');
await shot('04-reopened');

await T.finish();
