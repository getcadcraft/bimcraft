/* SPDX-License-Identifier: Apache-2.0 */
/**
 * element-sheet-test.mjs: MW.1649 Sheet for the selection (element-sheet.js):
 *   node bin/test-bimcraft.mjs --element-sheet
 */
import path from 'node:path';

export async function elementSheetMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (c, m, d = '') => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && d !== '' ? ' ' + JSON.stringify(d) : '')); };
  const imp = (f) => import(path.join(APP, f));
  const [ES, N, OPS, VM, VC, PV, RS, RV, MP, ST, RL] = await Promise.all(['element-sheet.js', 'new-model.js', 'model-ops.js', 'views-model.js', 'view-copies.js', 'projected-views.js', 'res-sheets.js', 'res-views.js', 'model-plan.js', 'res-stair.js', 'res-railing.js'].map(imp));
  const { IfcEditor } = await imp('ifc-edit.js');
  const { ModelWriter } = await imp('model-write.js');
  const { readLevels } = await imp('model-levels.js');
  const { snapshotModel } = OPS;
  console.log('== MW.1649 sheet for the selection');
  const text = N.newBuilding({ name: 'Elements', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'es.ifc', now: new Date('2026-12-25T12:00:00Z') });
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, eng), w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const L1 = readLevels(w())[0];
  ed.modelChange(OPS.drawWalls({ storey: L1.guid, segs: [{ a: [0, 0], b: [6000, 0] }, { a: [6000, 0], b: [6000, 4000] }], typeKey: 'ext-2x6' }));
  const walls0 = snapshotModel(ed).walls;
  const e0 = walls0[0];
  ed.modelChange(OPS.placeOpening({ wall: e0.guid, typeKey: 'win-casement', offset: 1000, width: 1200 }));
  ed.modelChange(OPS.placeOpening({ wall: e0.guid, typeKey: 'win-casement', offset: 3500, width: 1200 }));
  ed.modelChange(ST.placeStair({ level: L1.guid, start: [1000, 1500], kind: 'straight' }));
  ed.modelChange(RL.placeRailing({ level: L1.guid, points: [[1000, 2200], [4000, 2200]] }));
  const snap = snapshotModel(ed);
  const byClass = (re) => { const out = []; for (const id of w().api.GetLineIDsWithType(ed.mid, WebIFC[re]).values ? [] : []) out.push(id); const v = ed.api.GetLineIDsWithType(ed.mid, WebIFC[re]); for (let i = 0; i < v.size(); i++) out.push(w().guidOf(v.get(i))); return out; };
  const stair = byClass('IFCSTAIR'), rail = byClass('IFCRAILING').slice(-1);
  ok(stair.length === 1 && rail.length >= 1, 'a stair and a railing were made', [stair.length, rail.length]);

  // the model as the page holds it: saved and loaded again
  const eng2 = await quiet(IfcModel.create)(WebIFC, null);
  const m = await quiet((b) => eng2.load(b))(ed.save());
  const g = readLevels(w())[0];
  const Mg = MP.viewerToPlan(eng2.api.GetCoordinationMatrix(m.modelID), w().storeyWorld(g.id));
  const tris = RV.modelTriangles(m, Mg);
  const words = { title: 'Parts list', mark: 'Mark', category: 'Category', type: 'Type', size: 'Size', count: 'Count', total: 'Total' };
  const spec = (chosen, extra = {}) => ({ chosen, triangles: tris, keyBase: m.keyBase || 0, ground: g.id, walls: snap.walls, units: 'mm', fmt: (v) => String(Math.round(v)), words, categoryName: (c) => c.replace(/^Ifc/, ''), title: 'T', planName: 'Plan: T', paper: 'tabloid', ...extra });

  // geometry
  ok(ES.longSide([[0, 0], [1000, 0], [1000, 300], [0, 300]])[0] === 1, 'long side of a box is x');
  const u = ES.longSide([[0, 0], [700, 700], [650, 750], [-50, 50]]);
  ok(Math.abs(u[0] - Math.SQRT1_2) < 1e-9 && Math.abs(u[1] - Math.SQRT1_2) < 1e-9, 'long side of a turned box', u);
  const L = ES.viewLines({ u0: 0, u1: 1000, n0: 0, n1: 500, z0: 0, z1: 10 }, [1, 0]);
  const dirOf = (l) => RS.sectionDir({ a: l.a, b: l.b, look: l.look }).dir;
  ok(dirOf(L.front)[1] > 0.99 && dirOf(L.side)[0] < -0.99 && dirOf(L.section)[0] > 0.99, 'front looks across, side back along, section along the long side', [dirOf(L.front), dirOf(L.side), dirOf(L.section)]);
  const ax = ES.axonElements([{ key: 1, cls: 'x', tris: Float64Array.from([0, 0, 1000]) }], 90, 0)[0].tris;
  ok(Math.abs(ax[2]) < 1e-6 && Math.abs(ax[1] + 1000) < 1e-6, 'looking straight down: height becomes nearness', [...ax]);
  const tbl = ES.partsTable([{ mark: 'W2', category: 'Window', type: 'C', size: 's', }, { mark: 'W1', category: 'Window', type: 'C', size: 's' }, { mark: '', category: 'Wall', type: 'E', size: 't' }], words);
  ok(tbl.rows.length === 2 && tbl.rows[1][0] === 'W1, W2' && tbl.rows[1][4] === '2' && tbl.total[4] === '3', 'equal elements merged, total row', tbl);

  ok(ES.levelTurn([1, 0]) === 0 && ES.levelTurn([0, 1]) === 270, 'the plan is turned so the long side lies level', ES.levelTurn([0, 1]));
  const od = ES.overallPlanDims([{ key: 1, cls: 'x', tris: Float64Array.from([0, 0, 0, 3000, 0, 0, 3000, 900, 500]) }], [1, 0], (v) => String(Math.round(v)));
  ok(od.map((d) => d.text).join() === '3000,900', 'overall width and depth in the plan', od);
  // the stair and its railing
  const n0 = VM.readSheets(w()).length;
  const r = ed.modelChange(ES.makeElementSheet(spec([...stair, ...rail])));
  const sheet = VM.readSheets(w()).find((x) => x.id === r.sheet);
  ok(sheet && sheet.views.length === 6, 'a sheet with six views', sheet?.views.map((v) => v.kind + ':' + v.ref));
  ok(sheet.views.filter((v) => v.kind === 'callout').length === 1 && sheet.views.filter((v) => v.kind === 'section').length === 4 && sheet.views.filter((v) => v.kind === 'schedule').length === 1, 'plan, four line views, parts list');
  ok(sheet.views.every((v) => v.kind === 'schedule' || v.ratio > 0), 'scales chosen', sheet.views.map((v) => v.ratio));
  const lines = RS.readSectionLines(w());
  ok(lines.length === 3 && lines.every((l) => l.hidden), 'three lines, none drawn in plans');
  ok(lines.every((l) => PV.readProjectedView(w(), 'section:' + l.guid).only?.length === 2 && PV.readProjectedView(w(), 'section:' + l.guid).overall === true), 'each line view keeps its only list');
  const cp = VC.readCopies(w()).find((c) => c.mode === 'own');
  ok(cp && cp.range.only.length === 2 && cp.range.axis.length === 2, 'the plan copy keeps its only list', cp?.range);
  const set = ES.onlySet(w(), [...stair]);
  ok(set.ids.size >= 1, 'a stair brings its parts', set.ids.size);
  const items = ES.partItems(w(), [...stair, ...rail], tris, { keyBase: m.keyBase || 0, fmt: (v) => String(Math.round(v)) });
  ok(items.length === 2 && items.some((x) => x.category === 'Stair') && items.some((x) => x.category === 'Railing'), 'the parts list names the stair and the railing', items);
  // projection before hiding: only the chosen are projected
  const mine = tris.filter((e) => ES.onlySet(w(), [...stair, ...rail]).ids.has(e.key - (m.keyBase || 0)));
  const view = RV.projectView(ES.axonElements(mine, 30, 45), { dir: [0, 1] });
  ok(view.lines.length > 20 && view.lines.every((l) => mine.some((e) => e.key === l[4])), 'the angled view is lines of the chosen elements alone', view.lines.length);
  // the CAD drawing: the angled view goes out as lines
  const PC = await imp('plan-cad.js');
  const cad = PC.setCad({ plans: [], elevations: [], sections: [{ ref: 'axon:es-1', title: 'Angled view', view: { ...view, grids: [], notes: [], groundY: -1e12 } }] }, { units: 'mm' });
  const dxf = new TextDecoder().decode(PC.cadFile(cad, 'dxf').bytes);
  ok((dxf.match(/\nLINE\r?\n/g) || []).length >= view.lines.length, 'DXF holds the angled view as lines', (dxf.match(/\nLINE\r?\n/g) || []).length);
  // the released build reads the sheet and writes it again: every placement is kept
  const OLD = await import(path.join(APP, '..', 'current', 'views-model.js'));
  const oldRead = OLD.readSheets(w()).find((x) => x.id === r.sheet);
  ok(oldRead.views.map((v) => v.ref).join() === sheet.views.map((v) => v.ref).join(), "the released build's reader keeps the angled view and the parts list", oldRead.views.map((v) => v.ref));
  ed.undo();
  ok(VM.readSheets(w()).length === n0 && !RS.readSectionLines(w()).length && !VC.readCopies(w()).length && !ES.readElementSheets(w()).size, 'one undo takes the sheet, its views and lines');

  // a wall with two windows
  const r2 = ed.modelChange(ES.makeElementSheet(spec([e0.guid], { parts: { side: false } })));
  const s2 = VM.readSheets(w()).find((x) => x.id === r2.sheet);
  ok(s2.views.length === 5, 'a part left out is not made', s2.views.length);
  const it2 = ES.partItems(w(), [e0.guid], tris, { keyBase: m.keyBase || 0, fmt: (v) => String(Math.round(v)) });
  ok(it2.filter((x) => x.category === 'Wall').length === 1 && it2.filter((x) => x.category === 'Window').length === 2 && it2.length === 3, 'the wall and its two windows', it2);
  ES.setAxonAngles(r2.record, { down: 45 }) && ed.modelChange(ES.setAxonAngles(r2.record, { down: 45 }));
  ok(ES.readElementSheets(w()).get(r2.record).down === 45, 'the angles are kept');
  // refusals
  let why = '';
  try { ed.modelChange(ES.makeElementSheet(spec([]))); } catch (e) { why = e.key || e.message; }
  ok(why === 'model.err.es.none', 'nothing chosen is refused', why);
  console.log(`\n${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
