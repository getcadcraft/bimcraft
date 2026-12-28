/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-drawn-test.mjs: MW.1507 the drawn views (site plan, roof plan, build-up detail) on sheets, their scales, and long notes over sheets:
 *   node bin/test-bimcraft.mjs --sheet-drawn
 */
import path from 'node:path';

export async function sheetDrawnMode({ APP }) {
  let bad = 0, good = 0;
  const ok = (c, m, d = '') => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && d !== '' ? ' ' + JSON.stringify(d) : '')); };
  const D = await import(path.join(APP, 'sheet-drawn.js'));
  const R = await import(path.join(APP, 'res-sheets.js'));
  console.log('== MW.1507 drawn views on sheets');
  const words = { len: (mm) => (mm / 1000).toFixed(2) + ' m', setback: (s) => 'setback ' + s, line: (k) => k, total: (s) => 'Total ' + s, side: (k) => k };
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const site = D.siteView({ ref: 'S', title: 'Site plan', metric: true, outline: box(-10000, -8000, 20000, 16000), footprint: [box(0, 0, 9000, 7000)], eaves: [box(-400, -400, 9400, 7400)],
    lines: [{ pts: box(-7000, -5000, 17000, 13000), closed: true, dashed: true, label: 'Building line' }], setbacks: [3000, 0, 0, 0], north: [0, 1] }, words);
  const roof = D.roofView({ ref: 'project', title: 'Roof plan', metric: true, roofs: [{ eave: box(0, 0, 9000, 7000), faces: [{ poly: [[0, 0], [9000, 0], [5500, 3500], [3500, 3500]], down: [0, -1], slope: '30°' }],
    lines: [{ kind: 'ridge', a: [3500, 3500], b: [5500, 3500] }, { kind: 'hip', a: [0, 0], b: [3500, 3500] }], walls: [box(300, 300, 8700, 6700)], openings: [] }] }, words);
  const wall = D.buildupView({ ref: 'wall:a', title: 'Outside wall', kind: 'wall', metric: true, layers: [{ name: 'Brick', t: 100, function: 'finish' }, { name: 'Studs', t: 140, function: 'structure' }, { name: 'Wool', t: 100, function: 'insulation' }] }, words);
  const floor = D.buildupView({ ref: 'floor:b', title: 'Floor', kind: 'floor', metric: false, layers: [{ name: 'Boards', t: 19, function: 'finish' }, { name: 'Joists', t: 235, function: 'structure' }] }, words);
  const input = { sites: [site], roofplans: [roof], buildups: [wall, floor], schedules: [] };
  const sheet = (kind, ref, units = 'mm') => {
    const a = R.arrangeSheet({ title: 't', views: [{ kind, ref, x: 0, y: 0, ratio: 0 }] }, input, { paper: 'a1', units });
    return { a, s: R.composeSheet({ title: 't', views: a.views }, input, { paper: 'a1', units }) };
  };
  const words0 = (s) => s.items.filter((i) => i.t === 'text').map((i) => i.s);
  let x = sheet('site', 'S');
  ok(x.a.fits && x.a.ratio === 100 && !x.s.missing.length, 'site plan: a site scale that fits', x.a.ratio);
  ok(words0(x.s).includes('setback 3.00 m') && words0(x.s).includes('30.00 m') && words0(x.s).includes('N') && words0(x.s).includes('Building line'), 'site plan: side lengths, setback distance, north, line label', words0(x.s));
  ok(site.boundsAt(200).x0 < -10000 && site.boundsAt(200).x1 > 20000, 'site plan: a plot wider than the house gives the bounds');
  x = sheet('roofplan', 'project');
  ok(x.a.ratio === 50 && words0(x.s).includes('30°') && words0(x.s).includes('ridge') && words0(x.s).includes('hip'), 'roof plan: slope, ridge and hip', words0(x.s));
  x = sheet('buildup', 'wall:a');
  ok(x.a.ratio === 5 && x.s.views[0].label === '1:5' && words0(x.s).includes('Brick · 0.10 m') && words0(x.s).includes('Total 0.34 m'), 'wall build-up at 1:5: layers, thicknesses, total', [x.a.ratio, words0(x.s)]);
  x = sheet('buildup', 'floor:b', 'ftin');
  ok(x.a.ratio === 4 && x.s.views[0].label === '3" = 1\'-0"' && words0(x.s).includes('top') && words0(x.s).includes('bottom'), 'floor build-up, US scale', [x.a.ratio, x.s.views[0].label]);
  const [bx0, by0, bx1, by1] = x.s.views[0].box;
  const blank = new Set(R.composeSheet({ title: 't', views: [] }, input, { paper: 'a1', units: 'ftin' }).items.map((i) => JSON.stringify(i.pts)));
  ok(x.s.items.filter((i) => i.t === 'line' && !blank.has(JSON.stringify(i.pts))).every((i) => i.pts.every(([a, b]) => a >= bx0 - 1 && a <= bx1 + 1 && b >= by0 - 16 && b <= by1 + 1)), 'every line stays in its view');
  const C = await import(path.join(APP, 'plan-cad.js'));
  for (const [kind, ref] of [['site', 'S'], ['roofplan', 'project'], ['buildup', 'wall:a']]) {
    const f = C.cadFile(C.sheetAsCad(sheet(kind, ref).s, { units: 'mm' }), 'dxf');
    const dxf = typeof f.data === 'string' ? f.data : new TextDecoder().decode(f.data || f.bytes);
    ok(dxf.includes('LINE') && dxf.includes(kind === 'site' ? 'setback 3.00 m' : kind === 'roofplan' ? 'ridge' : 'Total 0.34 m'), 'CAD file of a ' + kind + ' sheet holds its lines and words', Object.keys(f));
  }
  const long = { id: 'notes-1', name: 'Long', text: Array.from({ length: 700 }, (_, i) => '- Note number ' + i + ' about the work on site and what is to be checked before it is closed up').join('\n').slice(0, 8000) };
  const pages = R.noteFlow([long, { id: 'notes-2', name: 'B', text: 'Short' }], { paper: 'a4' });
  ok(pages.length > 1 && pages[1].ownNotes[0].from > 0 && pages.flatMap((p) => p.ownNotes).some((p) => p.set === 'notes-2'), 'long notes go on over more sheets', pages.map((p) => p.ownNotes.map((n) => [n.set, n.from || 0])));
  console.log(`\n${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
