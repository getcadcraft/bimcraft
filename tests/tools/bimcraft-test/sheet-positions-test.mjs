/* SPDX-License-Identifier: Apache-2.0 */
/** MW.298: saved view positions on sheets.  node bin/test-bimcraft.mjs --sheetpos */
import path from 'node:path';

export async function sheetPositionsMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (c, label, d = '') => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + label + (!c && d ? ' (' + d + ')' : '')); };
  const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
  const SP = await import(path.join(APP, 'sheet-positions.js'));
  const a3 = SP.areaOf([420, 297], 10), a1 = SP.areaOf([841, 594], 10), a4 = SP.areaOf([297, 210], 10);
  ok(a3.join() === '10,10,410,287', 'drawing area is inside the border');
  const box = (cx, cy, w, h) => [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
  const sheetA = [{ i: 0, box: box(150, 120, 100, 60) }, { i: 1, box: box(300, 200, 60, 40) }];
  for (const anchor of SP.ANCHORS) {
    const p = SP.makePosition({ name: 'Plans', anchor, views: sheetA, area: a3 });
    ok(p.slots.length === 2 && p.anchor === anchor, 'save ' + anchor + ': one slot per view');
    const [ax, ay] = SP.anchorPoint(sheetA[0].box, anchor);
    ok(near(p.slots[0].x, ax - 10) && near(p.slots[0].y, ay - 10), 'slot is from the drawing area corner: ' + anchor);
    // another sheet with differently sized views at other spots
    const other = [{ i: 0, box: box(80, 90, 40, 30) }, { i: 1, box: box(200, 60, 30, 30) }];
    const r = SP.applyPosition(p, other, a3);
    ok(r.moves.length === 2 && r.skipped === 0 && r.kept === 0, 'apply ' + anchor + ': both views move');
    for (const m of r.moves) {
      const b = other[m.i].box, [nx, ny] = SP.anchorPoint([b[0] + m.dx, b[1] + m.dy, b[2] + m.dx, b[3] + m.dy], anchor);
      ok(near(nx - 10, p.slots[m.i].x) && near(ny - 10, p.slots[m.i].y), 'anchor sits on slot ' + m.i + ' (' + anchor + ')');
    }
  }
  // same plan, same spot: two sheets with the same view size end up in the same place
  const p = SP.makePosition({ name: 'P', anchor: 'center', views: sheetA, area: a3 });
  const s2 = [{ i: 0, box: box(50, 50, 100, 60) }], s3 = [{ i: 0, box: box(310, 210, 100, 60) }];
  const r2 = SP.applyPosition(p, s2, a3), r3 = SP.applyPosition(p, s3, a3);
  ok(near(50 + r2.moves[0].dx, 310 + r3.moves[0].dx) && near(50 + r2.moves[0].dy, 210 + r3.moves[0].dy), 'two sheets: the view ends at the same spot');
  // more views than slots: extras stay; fewer: fine
  const three = [...sheetA, { i: 2, box: box(100, 100, 20, 20) }];
  const rm = SP.applyPosition(p, three, a3);
  ok(rm.moves.length === 2 && rm.kept === 1, 'views beyond the slots stay', JSON.stringify(rm));
  const rf = SP.applyPosition(p, [sheetA[0]], a3);
  ok(rf.moves.length === 1 && rf.kept === 0, 'fewer views than slots is fine');
  // locked views skipped but keep their slot
  const lk = [{ ...sheetA[0], locked: true }, sheetA[1]];
  const rl = SP.applyPosition(p, lk, a3);
  ok(rl.skipped === 1 && rl.moves.length === 1 && rl.moves[0].i === 1, 'locked view skipped and counted');
  // sizes: A1 position on A3 reports off-sheet
  const big = SP.makePosition({ name: 'Big', anchor: 'center', views: [{ i: 0, box: box(700, 500, 100, 60) }], area: a1 });
  const ro = SP.applyPosition(big, [{ i: 0, box: box(100, 100, 100, 60) }], a3);
  ok(ro.off.length === 1 && ro.moves.length === 1, 'A1 position on A3: the view is moved and reported off the sheet');
  ok(SP.applyPosition(p, [{ i: 0, box: box(100, 100, 100, 60) }], a4).off.length === 0, 'a view that fits is not reported');
  ok(SP.applyPosition({ anchor: 'center', slots: [] }, [{ i: 0, box: box(1, 1, 1, 1) }], a3).kept === 1, 'no slots: nothing moves');
  ok(SP.cleanPositions([{ id: 'pos-1', name: ' A ', anchor: 'zz', slots: [{ x: 'q', y: 2.456 }] }, { id: 'bad', name: 'x' }, { id: 'pos-1', name: 'dup' }]).length === 1, 'clean: bad and duplicate rows dropped');

  // the model: round trip, one undo, older projects open
  const N = await import(path.join(APP, 'new-model.js')), OPS = await import(path.join(APP, 'model-ops.js')), V = await import(path.join(APP, 'views-model.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js')), { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const text = N.newBuilding({ name: 'SP', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'v.ifc', now: new Date('2026-12-09T12:00:00Z') });
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, eng), W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  ok(V.readSheetPositions(W()).length === 0 && V.readSheets(W()).length === 0, 'older project: no positions, opens as before');
  ed.modelChange(V.saveSheet({ number: 'A-1', title: 'One', paper: 'a3', views: [{ kind: 'plan', ref: 'g1', x: 100, y: 100, ratio: 100 }, { kind: 'plan', ref: 'g2', x: 200, y: 150, ratio: 100, locked: true }] }));
  ed.modelChange(V.saveSheet({ number: 'A-2', title: 'Two', paper: 'a3', views: [{ kind: 'plan', ref: 'g3', x: 50, y: 60, ratio: 100 }] }));
  ed.modelChange(V.saveSheetPositions([{ name: 'Plans', anchor: 'top-left', slots: [{ x: 5, y: 6 }, { x: 70, y: 80 }] }]));
  let pos = V.readSheetPositions(W());
  ok(pos.length === 1 && pos[0].id === 'pos-1' && pos[0].anchor === 'top-left' && pos[0].slots.length === 2, 'positions saved and read back', JSON.stringify(pos));
  const sh = V.readSheets(W());
  ok(sh.length === 2 && sh[0].views[1].locked === true && !sh[0].views[0].locked && !sh[1].views[0].locked, 'lock round trip; unlocked views carry no key');
  ed.modelChange(V.moveSheetViews([{ sheet: sh[0].id, i: 0, dx: 5, dy: -5 }, { sheet: sh[1].id, i: 0, dx: 10, dy: 10 }], [{ sheet: sh[1].id, i: 0, locked: true }]));
  const after = V.readSheets(W());
  ok(near(after[0].views[0].x, 105) && near(after[0].views[0].y, 95) && near(after[1].views[0].x, 60) && after[1].views[0].locked === true && after[0].views[1].locked === true, 'moves on two sheets together; locks kept');
  ed.undo?.();
  const back = V.readSheets(W());
  ok(near(back[0].views[0].x, 100) && near(back[1].views[0].x, 50) && !back[1].views[0].locked, 'one undo puts both sheets back', JSON.stringify(back.map((s) => s.views)));
  ed.modelChange(V.saveSheetPositions([...pos, { name: 'Second', anchor: 'center', slots: [] }]));
  ed.modelChange(V.saveSheetPositions(V.readSheetPositions(W()).filter((x) => x.name !== 'Plans').map((x) => ({ ...x, name: 'Renamed' }))));
  pos = V.readSheetPositions(W());
  ok(pos.length === 1 && pos[0].name === 'Renamed' && pos[0].id === 'pos-2', 'rename and delete', JSON.stringify(pos));
  const bytes = ed.save ? ed.save() : null;
  if (bytes) {
    const e2 = await quiet(IfcModel.create)(WebIFC, null), m2 = await quiet((b) => e2.load(b))(bytes), w2 = new ModelWriter(WebIFC, e2.api, m2.modelID);
    ok(V.readSheetPositions(w2).length === 1 && V.readSheets(w2)[0].views[1].locked === true, 'saved file reopened: positions and lock are kept');
  } else ok(true, '(file round trip is in the browser run)');
  // MW.1529: a placed view's crop and viewport type: kept in the store, drawn by composeSheet, absent = as before
  const VT = await import(path.join(APP, 'viewport-types.js')), RS = await import(path.join(APP, 'res-sheets.js'));
  const bb = { x0: 0, y0: 0, x1: 10000, y1: 6000 };
  const d = VT.dragCrop({ bb, full: bb, ratio: 100, turn: 0, at: [100, 100], handle: 'e', point: [100, 100] });
  ok(d.crop.join() === '0,0,5000,6000' && near(d.at[0], 75) && near(d.at[1], 100), 'crop to the left half: the middle moves a quarter, the part kept does not', JSON.stringify(d));
  const dt = VT.dragCrop({ bb, full: bb, ratio: 100, turn: 90, at: [100, 100], handle: 'e', point: [100, 100] });
  ok(dt.crop.join() === '0,0,5000,6000' && near(dt.at[0], 100) && near(dt.at[1], 75), 'the same on a view turned 90', JSON.stringify(dt));
  const back2 = VT.uncrop({ bb: { x0: 0, y0: 0, x1: 5000, y1: 6000 }, full: bb, ratio: 100, turn: 0, at: d.at });
  ok(near(back2[0], 100) && near(back2[1], 100), 'reset brings the middle back');
  ok(VT.cleanCrop([5000, 0, 0, 6000]).join() === '0,0,5000,6000' && VT.cleanCrop([0, 0, 0, 5]) === null && VT.cleanCrop('x') === null, 'crop: ordered, or none');
  ok(VT.cleanType({ name: 'framed' }) === null && VT.cleanType({ name: ' Mine ', scale: false }).name === 'Mine' && VT.typeOf([], 'gone').line === true, 'types: built-in names are taken, an unknown type draws as the default');
  ed.modelChange(V.saveViewportType({ name: 'Plain', title: true, line: true, scale: false, frame: false }));
  ed.modelChange(V.saveSheet({ number: 'A-9', title: 'Crop', paper: 'a3', views: [{ kind: 'plan', ref: 'g1', x: 100, y: 100, ratio: 100, crop: [0, 0, 5000, 6000], type: 'Plain' }, { kind: 'plan', ref: 'g1', x: 300, y: 100, ratio: 100 }] }));
  const mine = () => V.readSheets(W()).find((s) => s.number === 'A-9');
  ok(mine().views[0].crop.join() === '0,0,5000,6000' && mine().views[0].type === 'Plain' && !('crop' in mine().views[1]) && !('type' in mine().views[1]), 'crop and type round trip; other views carry no key');
  let refused = ''; try { ed.modelChange(V.deleteViewportType('Plain')); } catch (e) { refused = e.key; }
  ok(refused === 'model.err.vp.used', 'a type in use is not deleted', refused);
  ed.modelChange(V.saveViewportType({ name: 'Bare', title: true, line: true, scale: false }, 'Plain'));
  ok(mine().views[0].type === 'Bare' && V.readViewportTypes(W()).map((x) => x.name).join() === 'Bare', 'a renamed type moves its views');
  const scene = { walls: [{ poly: [[0, 0], [10000, 0], [10000, 6000], [0, 6000]] }], symbols: [], cut: [], below: [], rooms: [], dims: [] };
  const input = { plans: [{ ref: 'g1', title: 'Plan', scene }], viewportTypes: V.readViewportTypes(W()) };
  const made = RS.composeSheet(mine(), input, { paper: 'a3', units: 'mm' });
  const [c0, c1] = made.views, w0 = c0.box[2] - c0.box[0], w1 = c1.box[2] - c1.box[0];
  ok(near(w0, 50) && w1 > 100 && made.items.filter((i) => i.t === 'clip').length === 1, 'only the cropped placement is clipped, to its crop', w0 + ' ' + w1);
  ok(made.items.filter((i) => i.t === 'text' && i.s === 'Plan').length === 2 && made.items.filter((i) => i.t === 'text' && /1\s*:\s*100/.test(i.s)).length === 1, 'the own type draws the title without the scale');
  const count = (type) => RS.composeSheet({ ...mine(), views: [{ ...mine().views[1], type }] }, input, { paper: 'a3', units: 'mm' }).items;
  const plain = count(undefined), none = count('no-title'), framed = count('framed');
  ok(plain.length - none.length === 3 && framed.length - plain.length === 1, 'No title drops title, line and scale; Framed adds a frame', [plain.length, none.length, framed.length].join());
  console.log(`sheet positions: ${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
