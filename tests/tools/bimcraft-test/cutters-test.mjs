// SPDX-License-Identifier: Apache-2.0
/**
 * Cutting solids (MW.375, lane 1). node bin/test-bimcraft.mjs --cutters
 * A 150 mm wall 4 m long, 3 m high, on a floor. The volume is read from the engine's own mesh of the element (the carving the viewer
 * shows), not from the file's stated quantities. Hand values are beside each check.
 */
import path from 'node:path';

export async function cuttersMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  const N = await import(path.join(APP, 'new-model.js'));
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const SO = await import(path.join(APP, 'spaces-ops.js'));
  const MW = await import(path.join(APP, 'model-walls.js'));
  const CM = await import(path.join(APP, 'cutters-model.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  let bad = 0, good = 0;
  const ok = (cond, label, d = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); };
  const rel = (a, b, e = 0.01) => Math.abs(a - b) <= e * Math.abs(b);

  const text = N.newBuilding({ name: 'Cutters', levels: N.stackLevels(1, 3000, (i) => 'Level ' + (i + 1)), fileName: 'c.ifc', now: new Date('2026-12-11T12:00:00Z') });
  const engine = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => engine.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, engine);
  let snap = OPS.snapshotModel(ed);
  const L1 = snap.levels[0].guid;
  ed.modelChange(OPS.drawWalls({ storey: L1, segs: [{ a: [0, 0], b: [4000, 0] }], typeKey: MW.typeAt('int-2x4', 150), height: 3000 }));
  snap = OPS.snapshotModel(ed);
  const wall = snap.walls[0];
  const mw = () => new ModelWriter(ed.W, ed.api, ed.mid);
  // the mesh volume of one element in the file's length unit cubed (signed tetrahedra; the same unit before and after, so only ratios are used)
  const vol = (id) => {
    let v = 0;
    ed.api.StreamAllMeshes(ed.mid, (mesh) => {
      if (mesh.expressID !== id) return;
      for (let g = 0; g < mesh.geometries.size(); g++) {
        const geo = ed.api.GetGeometry(ed.mid, mesh.geometries.get(g).geometryExpressID), V = ed.api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize()), I = ed.api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize());
        const P = (i) => [V[i * 6], V[i * 6 + 1], V[i * 6 + 2]];
        for (let t = 0; t < I.length; t += 3) { const a = P(I[t]), b = P(I[t + 1]), c = P(I[t + 2]); v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
        geo.delete();
      }
    });
    return Math.abs(v);
  };
  const cutters = () => CM.readCutters(mw());
  const V0 = vol(wall.id), MM3 = 1e9;   // the engine's mesh is in mm: m³ = mm³ / 1e9
  const took = () => (V0 - vol(wall.id)) / MM3;
  const only = (guid) => cutters().find((x) => x.guid === guid);
  console.log('== The wall'); ok(rel(V0 / MM3, 4 * 0.15 * 3, 0.02), 'wall mesh volume 4 × 0.15 × 3 = 1.8 m³ (' + V0 / MM3 + ')');
  // Turned -90° about X, the solid's width stays along the wall, its depth becomes height (z) and its own height runs across the wall (+y). The wall's faces are y = ±75.

  console.log('== A recess: 600 wide, 300 high, 260 deep, from the face at y = -200 up to y = 60 → 135 inside the wall, not through');
  ed.modelChange(SO.placeCutterOp({ shape: 'box', width: 600, depth: 300, height: 260, storey: L1, origin: [2000, -200, 1000], angles: [-90, 0, 0] }));
  let c = cutters()[0];
  ok(c && c.openings.length === 1, 'one cutter, one cut element', cutters().length);
  ok(rel(took(), 0.6 * 0.3 * 0.135, 0.01), 'the wall loses 0.6 × 0.3 × 0.135 = 0.0243 m³ (' + took() + ')');
  const g1 = c.guid;

  console.log('== Move along the wall, resize');
  ed.modelChange(SO.changeCutterOp(g1, { origin: [3000, -200, 1000] }));
  ok(rel(took(), 0.0243, 0.01), 'moved 1 m along the wall: still 0.0243 m³ (' + took() + ')');
  ed.modelChange(SO.changeCutterOp(g1, { height: 400 }));
  ok(rel(took(), 0.6 * 0.3 * 0.15, 0.01), 'height 400: the recess reaches through: 0.027 m³ (' + took() + ')');

  console.log('== Tilted 30° about the vertical, through the wall');
  // the section square to the solid's axis is 600 × 300 = 0.18 m²; its axis leaves y at cos 30°; the slab is 150 thick: 0.18 × 0.15 / cos 30° = 0.031177 m³
  ed.modelChange(SO.changeCutterOp(g1, { origin: [3000, -700, 1000], height: 1400, angles: [-90, 0, 30] }));
  ok(rel(took(), 0.18 * 0.15 / Math.cos(Math.PI / 6), 0.01), 'tilted: 0.18 × 0.15 / cos 30° = 0.03118 m³ (' + took() + ')');

  console.log('== Touch rule and a picked set');
  ed.modelChange(SO.changeCutterOp(g1, { origin: [3000, -700, 1000], height: 1400, angles: [-90, 0, 0], targets: ['no-such-guid'] }));
  ok(took() < 1e-6 && cutters()[0].openings.length === 0, 'a picked set that does not name the wall: no cut');
  ed.modelChange(SO.changeCutterOp(g1, { targets: [wall.guid] }));
  ok(rel(took(), 0.027, 0.01), 'the wall picked: cut (' + took() + ')');
  ed.modelChange(SO.changeCutterOp(g1, { targets: 'all', origin: [3000, -700, 6000] }));
  ok(took() < 1e-6, 'moved clear of everything (6 m up): touches nothing, the wall is whole');
  ed.modelChange(SO.changeCutterOp(g1, { origin: [3000, -700, 1000] }));

  console.log('== A cylinder and an outline');
  ed.modelChange(SO.removeCuttersOp([g1]));
  ok(cutters().length === 0 && rel(vol(wall.id), V0, 1e-9), 'delete: the wall is whole');
  // a 200 diameter cylinder across the wall: π × 0.1² × 0.15 = 0.0047124 m³ (the engine's circle is a polygon: 1 % allowed)
  ed.modelChange(SO.placeCutterOp({ shape: 'cylinder', diameter: 200, height: 600, storey: L1, origin: [1000, -300, 1200], angles: [-90, 0, 0] }));
  ok(rel(took(), Math.PI * 0.01 * 0.15, 0.01), 'cylinder 200 across: π × 0.1² × 0.15 = 0.004712 m³ (' + took() + ')');
  const g2 = cutters()[0].guid;
  ed.modelChange(SO.removeCuttersOp([g2]));
  // an L outline: 400 × 400 square less a 200 × 200 bite = 120000 mm² = 0.12 m²; through the 150 wall: 0.018 m³
  ed.modelChange(SO.placeCutterOp({ shape: 'outline', points: [[0, 0], [400, 0], [400, 200], [200, 200], [200, 400], [0, 400]], height: 600, storey: L1, origin: [1000, -300, 1000], angles: [-90, 0, 0] }));
  ok(rel(took(), 0.12 * 0.15, 0.01), 'L outline 0.12 m² through: 0.018 m³ (' + took() + ')');
  const g3 = cutters()[0].guid;

  console.log('== Undo, redo, a reload, a bad outline');
  const before = took();
  ed.undo(); ok(cutters().length === 0 && took() < 1e-6, 'undo: the cutter and its cut are gone together');
  ed.redo(); ok(cutters().length === 1 && rel(took(), before, 1e-6), 'redo: back');
  let threw = false; try { ed.modelChange(SO.placeCutterOp({ shape: 'outline', points: [[0, 0], [10, 10]], height: 100, storey: L1, origin: [0, 0, 0], angles: [0, 0, 0] })); } catch (e) { threw = true; }
  ok(threw || cutters().length === 1, 'a two-point outline is refused');
  console.log('== One cylinder through a floor and a wall together');
  ed.modelChange(SO.removeCuttersOp([g3]));
  const MF = await import(path.join(APP, 'model-floors.js'));
  ed.modelChange(MF.placeDrawnFloor({ storey: L1, points: [[3500, -1000], [5500, -1000], [5500, 1000], [3500, 1000]], kind: 'concrete', thickness: 200 }));
  const fl = MF.readDrawnFloors(mw())[0], F0 = vol(fl.id), W1 = vol(wall.id);
  // vertical, 200 across, 1 m long from 0.5 m below the level, at x = 3800 (over the wall's end), y = 0: floor z -200..0 loses the whole disc: π × 0.1² × 0.2 = 0.006283 m³
  ed.modelChange(SO.placeCutterOp({ shape: 'cylinder', diameter: 200, height: 1000, storey: L1, origin: [3800, 0, -500], angles: [0, 0, 0] }));
  const cc = cutters()[0];
  ok(cc.openings.length === 2, 'two elements cut: the floor and the wall (' + cc.openings.length + ')', cc.openings.length);
  ok(rel((F0 - vol(fl.id)) / MM3, Math.PI * 0.01 * 0.2, 0.02), 'the floor loses π × 0.1² × 0.2 = 0.006283 m³ (' + (F0 - vol(fl.id)) / MM3 + ')');
  ok((W1 - vol(wall.id)) / MM3 > 1e-4, 'and the wall loses a notch (' + (W1 - vol(wall.id)) / MM3 + ')');
  ed.modelChange(SO.removeCuttersOp([cc.guid]));
  ok(rel(vol(fl.id), F0, 1e-9) && rel(vol(wall.id), W1, 1e-9), 'delete: both whole again');
  ed.modelChange(SO.placeCutterOp({ shape: 'outline', points: [[0, 0], [400, 0], [400, 200], [200, 200], [200, 400], [0, 400]], height: 600, storey: L1, origin: [1000, -300, 1000], angles: [-90, 0, 0] }));
  const bytes = ed.save ? ed.save() : null;
  if (bytes) {
    const e2 = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => e2.load(b))(bytes);
    const ed2 = new IfcEditor(WebIFC, e2), w2 = new ModelWriter(ed2.W, ed2.api, ed2.mid), r = CM.readCutters(w2);
    ok(r.length === 1 && r[0].shape === 'outline' && r[0].points.length === 6 && r[0].openings.length === 1 && Math.abs(r[0].angles[0] + 90) < 1e-6, 'saved and loaded again: the same cutter, its outline, its angles and its cut');
  } else ok(false, 'the editor has no save() to reload from');
  void g3;

  console.log('== The wall\'s stated quantity is reduced, and given back');
  const CD = () => CM.cutVolumes(mw(), [wall.id]).get(wall.id);
  ed.modelChange(SO.removeCuttersOp(cutters().map((x) => x.guid)));
  ok(!CD(), 'no cutter: nothing taken off');
  const net = () => { const w = mw(), d = w.defNamed(wall.id, 'Qto_WallBaseQuantities'); for (const h of d.line.Quantities) { const q = w.api.GetLine(w.mid, h.value, false); if (q.Name.value === 'NetVolume') return Number(q.VolumeValue.value ?? q.VolumeValue); } return null; };
  const n0 = net();
  ed.modelChange(SO.placeCutterOp({ shape: 'box', width: 600, depth: 300, height: 260, storey: L1, origin: [2000, -200, 1000], angles: [-90, 0, 0] }));
  ok(rel(CD()?.cut, 0.0243, 0.01) && rel(n0 - net(), 0.0243, 0.02), 'recess: NetVolume down by 0.0243 m³ (' + n0 + ' → ' + net() + ')');
  ok(rel(cutters()[0].openings[0].volume, 0.0243, 0.01), 'the cutter states what it takes out of the wall');
  const out = ed.save(), text2 = new TextDecoder().decode(out);
  ok(/IFCOPENINGELEMENT/.test(text2) && /IFCRELVOIDSELEMENT/.test(text2) && /CadCraft_Cutter/.test(text2), 'IFC out: an opening element, its void relation and our property set');
  ed.modelChange(SO.removeCuttersOp([cutters()[0].guid]));
  ok(!CD() && rel(net(), n0, 1e-6), 'deleted: the stated volume is back (' + net() + ')');

  console.log('== Areas: a through cut takes area off, a recess none');
  const side = () => { const w = mw(), d = w.defNamed(wall.id, 'Qto_WallBaseQuantities'); for (const h of d.line.Quantities) { const q = w.api.GetLine(w.mid, h.value, false); if (q.Name.value === 'NetSideArea') return Number(q.AreaValue.value ?? q.AreaValue); } return null; };
  const a0 = side();
  ed.modelChange(SO.placeCutterOp({ shape: 'box', width: 600, depth: 300, height: 260, storey: L1, origin: [2000, -200, 1000], angles: [-90, 0, 0] }));
  ok(rel(side(), a0, 1e-6) && !(CD()?.area > 0), 'recess: NetSideArea unchanged (' + side() + ')');
  ed.modelChange(SO.changeCutterOp(cutters()[0].guid, { height: 400 }));
  ok(rel(a0 - side(), 0.18, 0.01) && rel(CD().area, 0.18, 0.01), 'through: NetSideArea down by 0.6 × 0.3 = 0.18 m² (' + a0 + ' → ' + side() + ')');
  ed.modelChange(SO.removeCuttersOp([cutters()[0].guid]));
  ok(rel(side(), a0, 1e-6), 'deleted: the area is back (' + side() + ')');

  console.log('== The Sleeve preset sizes');
  ok(CM.sleeveSize({ shape: 'cylinder', diameter: 100 }).diameter === 150, 'a 100 pipe + 25 round it = 150');
  const sr = CM.sleeveSize({ shape: 'box', width: 350, depth: 250 }, 25);
  ok(sr.width === 400 && sr.depth === 300, 'a 350 × 250 duct + 25 = 400 × 300');

  console.log('== A roof plane');
  const RP = await import(path.join(APP, 'res-roofplane.js'));
  ed.modelChange(RP.placeRoofPlane({ level: L1, points: [[8000, -2000], [12000, -2000], [12000, 2000], [8000, 2000]], pitch: 0, base: 3000, thickness: 200 }));
  const roof = CM.candidatesOf(mw()).filter((x) => x.kind === 'roof');
  ok(roof.length >= 1, 'the roof is something a cutter can cut', roof.length);
  const RV = () => CM.candidatesOf(mw()).filter((x) => x.kind === 'roof').reduce((a, x) => a + CM.volumeOf(mw(), x.id), 0);
  const R0 = RV();
  ed.modelChange(SO.placeCutterOp({ shape: 'box', width: 500, depth: 500, height: 4000, storey: L1, origin: [10000, 0, 2000], angles: [0, 0, 0] }));
  ok(rel(R0 - RV(), 0.5 * 0.5 * 0.2, 0.02), 'a 500 square hole through the 200 roof: 0.05 m³ (' + (R0 - RV()) + ')');
  ed.modelChange(SO.removeCuttersOp(cutters().map((x) => x.guid)));
  ok(rel(RV(), R0, 1e-6), 'deleted: the roof is whole');

  console.log('== A mass: Cut, Keep inside, Add');
  const MO = await import(path.join(APP, 'mass-options.js'));
  ed.modelChange(MO.addMassOption({ name: 'M', pts: [[20000, 0], [30000, 0], [30000, 10000], [20000, 10000]], floors: 2, floorHeight: 3000 }));
  const mass = CM.massesOf(mw())[0], MV = () => CM.volumeOf(mw(), mass.id);
  ok(rel(MV(), 600, 0.001), 'the mass is 10 × 10 × 6 = 600 m³ (' + MV() + ')');
  // a 4 × 4 × 8 box centred on the corner (20000, 0): 2 × 2 × 6 = 24 m³ of it lies in the mass, 128 − 24 = 104 outside
  const z = 0 - (await import(path.join(APP, 'model-levels.js'))).readLevels(mw())[0].elevation;
  ed.modelChange(SO.placeCutterOp({ shape: 'box', width: 4000, depth: 4000, height: 8000, storey: L1, origin: [20000, 0, z - 1000], angles: [0, 0, 0] }));
  const gm = cutters()[0].guid;
  ok(rel(MV(), 576, 0.001), 'Cut: 600 − 24 = 576 m³ (' + MV() + ')');
  ed.modelChange(SO.changeCutterOp(gm, { mode: 'keep' }));
  ok(rel(MV(), 24, 0.001), 'Keep inside: 24 m³ (' + MV() + ')');
  ok(rel(cutters()[0].massChanges[0]?.delta, -576, 0.001), 'and the cutter says −576 m³', cutters()[0].massChanges);
  ed.modelChange(SO.changeCutterOp(gm, { mode: 'add' }));
  ok(rel(MV(), 704, 0.001), 'Add: 600 + 104 = 704 m³ (' + MV() + ')');
  {
    const e2 = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => e2.load(b))(ed.save());
    const ed2 = new IfcEditor(WebIFC, e2), w2 = new ModelWriter(ed2.W, ed2.api, ed2.mid), r = CM.readCutters(w2);
    ok(r.length === 1 && r[0].mode === 'add' && rel(CM.volumeOf(w2, CM.massesOf(w2)[0].id), 704, 0.001), 'saved and opened again: Add mode and 704 m³');
  }
  ed.modelChange(SO.removeCuttersOp([gm]));
  ok(rel(MV(), 600, 0.001), 'deleted: 600 m³ again (' + MV() + ')');
  ed.undo(); ok(rel(MV(), 704, 0.001), 'undo: joined again (' + MV() + ')');
  ed.redo(); ok(rel(MV(), 600, 0.001), 'redo: whole (' + MV() + ')');
  await solidMode();
  await joinMode();
  console.log(good + ' ok, ' + bad + ' failed');
  return bad ? 1 : 0;

  /** MW.1424: a cutter from another solid: a wedge (top sloping 900 → 1400 over x 1000…2000, y ±300, from z −100) across the wall and a floor. */
  async function solidMode() {
    console.log('== From a solid (MW.1424)');
    const MF = await import(path.join(APP, 'model-floors.js')), SH = await import(path.join(APP, 'cutters-shape.js'));
    const t2 = N.newBuilding({ name: 'Solid', levels: N.stackLevels(1, 3000, (i) => 'Level ' + (i + 1)), fileName: 's.ifc', now: new Date('2026-12-24T12:00:00Z') });
    const eng = await quiet(IfcModel.create)(WebIFC, null);
    await quiet((b) => eng.load(b))(new TextEncoder().encode(t2));
    const e = new IfcEditor(WebIFC, eng), mk = () => new ModelWriter(e.W, e.api, e.mid);
    const lv = OPS.snapshotModel(e).levels[0].guid;
    e.modelChange(OPS.drawWalls({ storey: lv, segs: [{ a: [0, 0], b: [4000, 0] }], typeKey: MW.typeAt('int-2x4', 150), height: 3000 }));
    e.modelChange(MF.placeDrawnFloor({ storey: lv, points: [[500, -1000], [3000, -1000], [3000, 1000], [500, 1000]], kind: 'concrete', thickness: 200 }));
    const wl = OPS.snapshotModel(e).walls[0], fl = MF.readDrawnFloors(mk())[0];
    const P = [[1000, -300, -100], [2000, -300, -100], [2000, 300, -100], [1000, 300, -100], [1000, -300, 900], [2000, -300, 1400], [2000, 300, 1400], [1000, 300, 900]];
    const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
    const solid = (name, faces) => {
      let id = 0;
      e.modelChange(OPS.op((w) => {
        const st = w.byGuid(lv), lp = w.placeAt(w.api.GetLine(w.mid, st, false).ObjectPlacement.value, 0, 0, 0, 0);
        const body = w.bodyItems({ positions: P.flat(), indices: faces.flat() });
        const pds = w.make('IFCPRODUCTDEFINITIONSHAPE', null, null, [w.H(w.rep('body', 'Body', body.type, body.items))]);
        id = w.make('IFCBUILDINGELEMENTPROXY', w.guid(), w.ownerHistory(), w.L(name), null, null, w.H(lp), w.H(pds), null, 'NOTDEFINED');
        return { id, ids: [id] };
      }));
      return { id, guid: mk().guidOf(id) };
    };
    const V = (id) => CM.volumeOf(mk(), id), W0 = V(wl.id), F0 = V(fl.id);
    const src = solid('Wedge', F), open = solid('Open', F.slice(2));
    ok(rel(V(src.id), 0.6 * 1.0 * (1.0 + 1.5) / 2, 0.001), 'the wedge is 0.75 m³ (' + V(src.id) + ')');
    let why = '';
    try { e.modelChange(SO.placeCutterOp({ shape: 'solid', source: open.guid, storey: lv })); } catch (x) { why = x.key || x.message; }
    ok(why === 'model.err.cutter.open' && CM.readCutters(mk()).length === 0, 'an open mesh is refused', why);
    e.modelChange(SO.placeCutterOp({ shape: 'solid', source: src.guid, storey: lv }));
    const one = () => CM.readCutters(mk())[0];
    let c = one();
    ok(c && c.shape === 'solid' && c.source === src.guid && c.openings.length === 2 && !c.failed.length, 'it cuts the wall and the floor', c && [c.openings.length, c.failed]);
    // wall: 0.15 × (900 + 1400) / 2 × 1000 = 0.1725 m³; floor: 1000 × 600 × 100 = 0.06 m³
    ok(rel(W0 - V(wl.id), 0.1725, 0.01), 'the wall loses 0.1725 m³ (' + (W0 - V(wl.id)) + ')');
    ok(rel(F0 - V(fl.id), 0.06, 0.01), 'the floor loses 0.06 m³ (' + (F0 - V(fl.id)) + ')');
    ok(rel(V(src.id), 0.75, 0.001), 'the solid never cuts itself');
    ok(rel(CM.cutVolumes(mk(), [wl.id]).get(wl.id)?.cut, 0.1725, 0.01), 'quantities: 0.1725 m³ off the wall');
    const box2 = (rings) => { const p = rings.flat(); return [0, 1].flatMap((k) => [Math.round(Math.min(...p.map((q) => q[k]))), Math.round(Math.max(...p.map((q) => q[k])))]); };
    const prism = () => SH.prismsOf(one(), CM.cutterFrame(mk(), one()))[0];
    const plan = SH.outlinesOf(prism(), [0, 0, 1100], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
    ok(plan.length === 1 && box2(plan).join() === '1400,2000,-300,300', 'plan at 1100: the slice is x 1400…2000, y ±300 (' + box2(plan) + ')');
    const sec = SH.outlinesOf(prism(), [1500, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    ok(sec.length === 1 && box2(sec).join() === '-300,300,-100,1150', 'section at x 1500: y ±300, z −100…1150 (' + box2(sec) + ')');
    ok(SH.slicesOf(prism(), [0, 0, 1100], [0, 0, 1], [1, 0, 0], [0, 1, 0]).length === 1, 'as one convex piece');
    e.modelChange(SO.changeCutterOp(c.guid, { moveBy: [500, 0, 0] }));
    const moved = SH.outlinesOf(prism(), [0, 0, 1100], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
    ok(box2(moved).join() === '1900,2500,-300,300' && rel(W0 - V(wl.id), 0.1725, 0.01), 'moved 500: the source and the cut follow (' + box2(moved) + ', ' + (W0 - V(wl.id)) + ')');
    e.modelChange(SO.changeCutterOp(c.guid, { turnBy: 90 }));
    ok(rel(W0 - V(wl.id), 0.6 * 0.15 * 1.15, 0.05), 'turned 90°: the wall loses a 600 wide piece (' + (W0 - V(wl.id)) + ')');
    e.undo();
    const out = e.save(), text = new TextDecoder().decode(out);
    ok(/IFCTRIANGULATEDFACESET/.test(text) && /IFCOPENINGELEMENT/.test(text), 'IFC out: openings with a face set');
    {
      const g2 = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => g2.load(b))(out);
      const e2 = new IfcEditor(WebIFC, g2), w2 = new ModelWriter(e2.W, e2.api, e2.mid), r = CM.readCutters(w2);
      ok(r.length === 1 && r[0].source === src.guid && r[0].openings.length === 2 && r[0].solid.problem === '', 'reopened: the cut and the link are there');
      const wid = MW.readWalls(w2)[0].id;
      ok(rel(W0 - CM.volumeOf(w2, wid), 0.1725, 0.01), 'reopened: the wall still loses 0.1725 m³ (' + (W0 - CM.volumeOf(w2, wid)) + ')');
    }
    e.removeElements([src.id]);
    c = one();
    ok(c && c.solid.problem === 'missing' && c.openings.length === 0 && rel(V(wl.id), W0, 1e-6) && rel(V(fl.id), F0, 1e-6), 'source deleted: no cut, the cutter says it is missing', c && [c.solid.problem, c.openings.length]);
    e.undo();
    ok(one().solid.problem === '' && rel(W0 - V(wl.id), 0.1725, 0.01), 'undo: the solid and the cut are back (' + (W0 - V(wl.id)) + ')');
    e.redo();
    ok(one().solid.problem === 'missing' && rel(V(wl.id), W0, 1e-6), 'redo: gone again');
    e.undo();
    // a mass: Keep inside leaves only the overlap
    const MO = await import(path.join(APP, 'mass-options.js'));
    e.modelChange(MO.addMassOption({ name: 'M', pts: [[1500, -2000], [6000, -2000], [6000, 2000], [1500, 2000]], floors: 1, floorHeight: 3000 }));
    const mass = CM.massesOf(mk())[0];
    e.modelChange(SO.changeCutterOp(one().guid, { mode: 'keep' }));
    // overlap: the moved wedge (x 1500…2500) lies in the mass whole, above z 0: 1000 × 600 × (900 + 1400) / 2 = 0.69 m³
    ok(rel(V(mass.id), 0.69, 0.01) && rel(V(wl.id), W0, 1e-6), 'mass, Keep inside: only the overlap, 0.69 m³ (' + V(mass.id) + ')');
  }

  /** MW.1522: Add and Keep inside on a wall and a floor. A 6 m × 3 m × 0.3 m layered wall (15 + 100 + 175 + 10) with a door at
   *  4000…4900, and a 6 × 4 × 0.25 floor. */
  async function joinMode() {
    console.log('== Walls and floors: Add and Keep inside (MW.1522)');
    const MF = await import(path.join(APP, 'model-floors.js'));
    const t3 = N.newBuilding({ name: 'Join', levels: N.stackLevels(1, 3000, (i) => 'Level ' + (i + 1)), fileName: 'j.ifc', now: new Date('2026-12-24T12:00:00Z') });
    const eng = await quiet(IfcModel.create)(WebIFC, null);
    await quiet((b) => eng.load(b))(new TextEncoder().encode(t3));
    const e = new IfcEditor(WebIFC, eng), mk = () => new ModelWriter(e.W, e.api, e.mid);
    const lv = OPS.snapshotModel(e).levels[0].guid;
    e.modelChange(OPS.drawWalls({ storey: lv, segs: [{ a: [0, 0], b: [6000, 0] }], typeKey: 'ext-300', height: 3000 }));
    const wl = OPS.snapshotModel(e).walls[0];
    e.modelChange(OPS.placeOpening({ wall: wl.guid, typeKey: 'door-single', offset: 4000, width: 900, height: 2100, sill: 0 }));
    e.modelChange(MF.placeDrawnFloor({ storey: lv, points: [[0, 2000], [6000, 2000], [6000, 6000], [0, 6000]], kind: 'concrete', thickness: 250 }));
    const fl = MF.readDrawnFloors(mk())[0];
    const V = (id, w = mk()) => CM.volumeOf(w, id), W0 = V(wl.id), F0 = V(fl.id);
    const all = () => CM.readCutters(mk()), one = () => all()[0];
    const net = (id, set, w = mk()) => { const d = w.defNamed(id, set); for (const h of d.line.Quantities) { const q = w.api.GetLine(w.mid, h.value, false); if (q.Name.value === 'NetVolume') return Number(q.VolumeValue.value ?? q.VolumeValue); } return null; };
    const WQ = 'Qto_WallBaseQuantities', Q0 = net(wl.id, WQ);
    ok(rel(W0, 6 * 0.3 * 3 - 0.9 * 2.1 * 0.3, 0.05), 'the wall with its door (' + W0 + ')');
    const lay = CM.layersOfHost(mk(), wl.id);
    ok(lay.layers.length === 4 && Math.abs(lay.layers[lay.dflt].t - 175) < 1e-6, 'four layers; the default is the 175 block', lay);
    // the wall runs along x, its faces at y = ±150. A 600 × 600 × 3000 box centred on y = 150: half in the wall
    const pier = (x) => ({ shape: 'box', width: 600, depth: 600, height: 3000, storey: lv, origin: [x, 150, 0], angles: [0, 0, 0] });
    e.modelChange(SO.placeCutterOp({ ...pier(1500), mode: 'add' }));
    let c = one();
    ok(c && c.openings.length === 1 && c.openings[0].added && c.openings[0].host === wl.id && !c.failed.length, 'Add: one projection on the wall', c && [c.openings, c.failed]);
    const plus = 0.6 * 0.6 * 3 - 0.6 * 0.3 * 3;   // 0.54 m³
    ok(rel(V(wl.id) - W0, plus, 0.01), 'the mesh grows by the box less the overlap, 0.54 m³ (' + (V(wl.id) - W0) + ')');
    ok(rel(net(wl.id, WQ) - Q0, plus, 0.01) && rel(CM.cutVolumes(mk(), [wl.id]).get(wl.id)?.add, plus, 0.01), 'NetVolume up 0.54, "added by solids" 0.54 (' + Q0 + ' → ' + net(wl.id, WQ) + ')');
    const txt = new TextDecoder().decode(e.save());
    ok(/IFCPROJECTIONELEMENT/.test(txt) && /IFCRELPROJECTSELEMENT/.test(txt), 'IFC out: a projection element and its relation');
    e.modelChange(SO.changeCutterOp(c.guid, { origin: [2500, 150, 0] }));
    ok(rel(V(wl.id) - W0, plus, 0.01), 'moved: the wall follows (' + (V(wl.id) - W0) + ')');
    e.modelChange(SO.changeCutterOp(c.guid, { origin: [4450, 150, 0] }));
    // over the door (900 × 2100): the door goes through the wall (nothing comes back there) and on through the pier in front of it:
    // of the pier's 0.54 outside the wall, 0.6 × 0.3 × 2.1 is in the door's way
    ok(rel(V(wl.id) - W0, plus - 0.6 * 0.3 * 2.1, 0.02), 'over the door: the door opening still goes through (' + (V(wl.id) - W0) + ')');
    {
      const SH = await import(path.join(APP, 'cutters-shape.js'));
      const cut = (z) => SH.featuresOf(SH.solidsByHost(mk(), lv).get(wl.id) || [], [0, 0, z], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
      ok(!cut(1200).adds.length && cut(2500).adds.length === 1, 'plan: nothing of the pier in the doorway, the pier above it', [cut(1200).adds.length, cut(2500).adds.length]);
      e.modelChange(SO.changeCutterOp(c.guid, { origin: [1500, 150, 0] }));
      const f = cut(1200), area = (polys) => polys.reduce((x, p) => x + Math.abs(p.reduce((y, q, i) => y + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0)) / 2, 0) / 1e6;
      // a drawn row by hand: four layers of the 6 m wall from y = +150 (exterior) to -150
      let y = 150; const band = (t) => { const r = [[0, y - t], [6000, y - t], [6000, y], [0, y]]; y -= t; return r; };
      const layers = [15, 100, 175, 10].map((t, index) => ({ index, polys: [band(t)], fill: 'none', hatch: [] }));
      const row = { pieces: [[[0, -150], [6000, -150], [6000, 150], [0, 150]]], layers, boundaries: [{ offset: -140, paths: [[[0, -140], [6000, -140]]] }] };
      const j = SH.joinRow(row, 'pieces', f, null);
      ok(f.adds.length === 1 && f.adds[0].layer === lay.dflt && Math.abs(area(j.pieces) - (1.8 + 0.18)) < 1e-6, 'plan: the wall outline takes in the pier (' + area(j.pieces) + ' m²)');
      // the pier is 600 × 600 from y = -150 to 450: all of it is the 175 layer's material, the others give way inside it
      ok(Math.abs(area(j.layers[2].polys) - (6 * 0.175 - 0.6 * 0.175 + 0.36)) < 1e-6 && Math.abs(area(j.layers[1].polys) - 0.54) < 1e-6, 'plan: the chosen layer holds the pier, the others stop at it', j.layers.map((l) => area(l.polys)));
      const rings = SH.unionRings(j.pieces);
      ok(rings.length === 1 && Math.abs(area(rings) - 1.98) < 1e-4, 'section outline: one ring round wall and pier (' + rings.length + ')', rings);
      // no line parts the pier from its own layer: nothing is drawn along y = -15..-140 inside x 1200..1800 at the layer's own middle
      const seam = j.boundaries.flatMap((b) => b.paths).some(([p, q]) => Math.abs(p[1] - q[1]) < 0.1 && p[1] > -139 && p[1] < 34 && Math.min(p[0], q[0]) < 1500 && Math.max(p[0], q[0]) > 1500);
      ok(!seam, 'no seam inside the layer the pier belongs to');
      e.modelChange(SO.changeCutterOp(c.guid, { origin: [2500, 150, 0] }));
    }
    e.modelChange(SO.changeCutterOp(c.guid, { origin: [2500, 150, 0], layer: 1 }));
    ok(one().layer === 1 && mk().readPset(one().openings[0].id, CM.CUTTER_OPEN_PSET).Layer == 1, 'the chosen layer is kept');
    e.modelChange(SO.changeCutterOp(c.guid, { layer: null }));
    e.modelChange(SO.changeCutterOp(c.guid, { origin: [2500, -2000, 0] }));
    ok(rel(V(wl.id), W0, 1e-6) && one().openings.length === 0 && !CM.cutVolumes(mk(), [wl.id]).get(wl.id), 'moved clear: the wall is as it was, nothing left on it');
    e.modelChange(SO.removeCuttersOp([c.guid]));

    console.log('-- Keep inside');
    // a cylinder of radius 2000 lying across the wall, centred at x 3000, z 1500: inside the 3000 high wall the disc's band |z − 1500| ≤ 1500
    const disc = { shape: 'cylinder', diameter: 4000, height: 1000, storey: lv, origin: [3000, -500, 1500], angles: [-90, 0, 0], mode: 'keep' };
    e.modelChange(SO.placeCutterOp(disc));
    ok(rel(V(wl.id), W0, 1e-6) && one().openings.length === 0, 'Keep inside with "everything it touches": the wall is not trimmed');
    e.modelChange(SO.changeCutterOp(one().guid, { targets: [wl.guid] }));
    c = one();
    // area of the disc band: 2 (h √(r² − h²) + r² asin(h / r)), h 1500, r 2000 → less the door's part inside the disc
    const band = 2 * (1.5 * Math.sqrt(4 - 2.25) + 4 * Math.asin(0.75));
    let door = 0; for (let i = 0; i < 9000; i++) { const x = 4000 + (i + 0.5) * 0.1, hh = Math.sqrt(Math.max(0, 4e6 - (x - 3000) ** 2)); door += Math.max(0, Math.min(2100, 1500 + hh) - Math.max(0, 1500 - hh)) * 0.1; }
    const keepV = (band - door / 1e6) * 0.3;
    ok(c.openings.length === 1 && !c.failed.length && rel(V(wl.id), keepV, 0.005), 'trimmed to the cylinder: ' + keepV.toFixed(4) + ' m³ (' + V(wl.id) + ')', c.failed);
    ok(rel(net(wl.id, WQ), Q0 - (W0 - V(wl.id)), 0.005), 'NetVolume equals the trimmed wall (' + net(wl.id, WQ) + ' / ' + V(wl.id) + ')');
    ok(CM.cutVolumes(mk(), [wl.id]).get(wl.id)?.area > 1, 'area taken off (' + CM.cutVolumes(mk(), [wl.id]).get(wl.id)?.area + ')');
    e.modelChange(SO.changeCutterOp(c.guid, { origin: [3000, -500, 9000] }));
    ok(rel(V(wl.id), W0, 1e-6) && one().failed.includes(wl.guid), 'wholly outside: refused, the wall is whole', one().failed);
    e.modelChange(SO.changeCutterOp(c.guid, { origin: [3000, -500, 1500], diameter: 20000 }));
    ok(rel(V(wl.id), W0, 1e-6) && one().openings.length === 0 && !one().failed.length && one().targets[0] === wl.guid, 'wholly inside: no opening, the link stays', one().failed);
    e.modelChange(SO.changeCutterOp(c.guid, { diameter: 4000 }));

    console.log('-- Order: added first, then trimmed, then the door');
    e.modelChange(SO.placeCutterOp({ ...pier(1500), mode: 'add' }));
    const both = V(wl.id);
    ok(both > keepV + 0.3 && both < keepV + 0.55, 'the pier is trimmed by the cylinder too (' + both + ' against ' + keepV + ')');
    ok(all().every((x) => !x.failed.length), 'nothing failed');
    e.modelChange(SO.removeCuttersOp(all().map((x) => x.guid)));
    ok(rel(V(wl.id), W0, 1e-6) && rel(net(wl.id, WQ), Q0, 1e-6), 'both deleted: the wall is whole (' + V(wl.id) + ')');
    const count = (cls) => CM.candidatesOf(mk()) && (new TextDecoder().decode(e.save()).match(new RegExp('=\\s*' + cls + '\\(', 'g')) || []).length;
    ok(count('IFCPROJECTIONELEMENT') === 0 && count('IFCRELPROJECTSELEMENT') === 0 && count('IFCOPENINGELEMENT') === 1, 'no orphan left (the door opening alone)', [count('IFCPROJECTIONELEMENT'), count('IFCOPENINGELEMENT')]);

    console.log('-- A wall deleted takes what was added with it; a wall made thicker is added to again');
    {
      e.modelChange(SO.placeCutterOp({ ...pier(1500), mode: 'add' }));
      e.modelChange(SO.changeCutterOp(one().guid, { depth: 900 }));
      ok(rel(V(wl.id) - W0, 0.6 * 0.6 * 3, 0.01), 'a deeper pier: + 1.08 m³ (' + (V(wl.id) - W0) + ')');
      e.removeElements([wl.id]);
      ok(count('IFCPROJECTIONELEMENT') === 0 && count('IFCRELPROJECTSELEMENT') === 0, 'wall deleted: no projection left', [count('IFCPROJECTIONELEMENT'), count('IFCRELPROJECTSELEMENT')]);
      e.undo();
      ok(rel(V(wl.id) - W0, 0.6 * 0.6 * 3, 0.01) && count('IFCPROJECTIONELEMENT') === 1, 'undo: wall and pier are back');
      e.modelChange(SO.removeCuttersOp([one().guid]));
      // another element's solid as what is added
      const P = [[1000, 0, 0], [1600, 0, 0], [1600, 500, 0], [1000, 500, 0], [1000, 0, 2000], [1600, 0, 2000], [1600, 500, 2000], [1000, 500, 2000]];
      const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
      let sid = 0;
      e.modelChange(OPS.op((w) => {
        const lp = w.placeAt(w.api.GetLine(w.mid, w.byGuid(lv), false).ObjectPlacement.value, 0, 0, 0, 0), body = w.bodyItems({ positions: P.flat(), indices: F.flat() });
        sid = w.make('IFCBUILDINGELEMENTPROXY', w.guid(), w.ownerHistory(), w.L('Block'), null, null, w.H(lp), w.H(w.make('IFCPRODUCTDEFINITIONSHAPE', null, null, [w.H(w.rep('body', 'Body', body.type, body.items))])), null, 'NOTDEFINED');
        return { id: sid, ids: [sid] };
      }));
      e.modelChange(SO.placeCutterOp({ shape: 'solid', source: mk().guidOf(sid), storey: lv, mode: 'add', targets: [wl.guid] }));
      // 600 × 500 × 2000, 150 of its depth inside the wall
      ok(rel(V(wl.id) - W0, 0.6 * 0.35 * 2, 0.01), 'Add from a solid: + 0.42 m³ (' + (V(wl.id) - W0) + ')', one().failed);
      e.modelChange(SO.changeCutterOp(one().guid, { moveBy: [0, 100, 0] }));
      ok(rel(V(wl.id) - W0, 0.6 * 0.45 * 2, 0.01), 'and it follows the solid: + 0.54 m³ (' + (V(wl.id) - W0) + ')');
      e.modelChange(SO.removeCuttersOp([one().guid]));
      e.removeElements([sid]);
      ok(rel(V(wl.id), W0, 1e-6), 'removed: whole');
    }

    console.log('-- The floor: a plinth under it, and trimmed to a circle');
    // floor top at z 0, 250 thick
    e.modelChange(SO.placeCutterOp({ shape: 'box', width: 1000, depth: 1000, height: 200, storey: lv, origin: [1000, 3000, -450], angles: [0, 0, 0], mode: 'add' }));
    ok(rel(V(fl.id) - F0, 0.2, 0.01) && !one().failed.length, 'a plinth touching its underside: + 0.2 m³ (' + (V(fl.id) - F0) + ')', one().failed);
    e.modelChange(SO.removeCuttersOp([one().guid]));
    e.modelChange(SO.placeCutterOp({ shape: 'cylinder', diameter: 3000, height: 1000, storey: lv, origin: [3000, 4000, -600], angles: [0, 0, 0], mode: 'keep', targets: [fl.guid] }));
    ok(rel(V(fl.id), Math.PI * 1.5 * 1.5 * 0.25, 0.005), 'trimmed to a circle: π × 1.5² × 0.25 (' + V(fl.id) + ')', one().failed);
    e.modelChange(SO.removeCuttersOp([one().guid]));
    ok(rel(V(fl.id), F0, 1e-6), 'whole again');

    console.log('-- Refused: a roof, a curved wall');
    const RP = await import(path.join(APP, 'res-roofplane.js'));
    e.modelChange(RP.placeRoofPlane({ level: lv, points: [[8000, -2000], [12000, -2000], [12000, 2000], [8000, 2000]], pitch: 0, base: 3000, thickness: 200 }));
    e.modelChange(OPS.drawWalls({ storey: lv, segs: [{ a: [8000, 5000], b: [12000, 5000], bulge: 0.5 }], typeKey: 'ext-300', height: 3000 }));
    const curved = MW.readWalls(mk()).find((x) => x.bulge), roof = CM.candidatesOf(mk()).find((x) => x.kind === 'roof'), R0 = V(roof.id);
    e.modelChange(SO.placeCutterOp({ shape: 'box', width: 600, depth: 600, height: 4000, storey: lv, origin: [10000, 0, 1000], angles: [0, 0, 0], mode: 'add' }));
    ok(one().failed.includes(roof.guid) && one().openings.length === 0 && rel(V(roof.id), R0, 1e-9), 'Add on a roof is refused', one().failed);
    e.modelChange(SO.removeCuttersOp([one().guid]));
    e.modelChange(SO.placeCutterOp({ shape: 'box', width: 6000, depth: 4000, height: 2000, storey: lv, origin: [10000, 5000, 0], angles: [0, 0, 0], mode: 'add' }));
    ok(curved && one().failed.includes(curved.guid) && one().openings.length === 0, 'Add on a curved wall is refused', one().failed);
    e.modelChange(SO.removeCuttersOp([one().guid]));

    console.log('-- Save and reopen, IFC4 and IFC2x3');
    e.modelChange(SO.placeCutterOp({ ...pier(1500), mode: 'add', layer: 1 }));
    e.modelChange(SO.placeCutterOp({ ...disc, targets: [wl.guid], origin: [3000, -500, 1000] }));
    const want = V(wl.id), bytes = e.save();
    const load = async (b) => { const g = await quiet(IfcModel.create)(WebIFC, null); await quiet((x) => g.load(x))(b); const ed = new IfcEditor(WebIFC, g); return { ed, w: new ModelWriter(ed.W, ed.api, ed.mid) }; };
    const check = async (b, label) => {
      const { w } = await load(b), r = CM.readCutters(w), id = MW.readWalls(w).find((x) => x.guid === wl.guid).id;
      ok(r.length === 2 && r[0].mode === 'add' && r[0].layer === 1 && r[1].mode === 'keep' && r.every((x) => x.openings.length === 1) && rel(V(id, w), want, 0.002), label + ': both cutters, modes, layer and the same volume (' + V(id, w) + ' / ' + want + ')', r.map((x) => [x.mode, x.layer, x.openings.length]));
    };
    await check(bytes, 'IFC4');
    {
      // the app writes the schema the open file is in: the same steps in an IFC2x3 file
      const g = await quiet(IfcModel.create)(WebIFC, null); await quiet((x) => g.load(x))(new TextEncoder().encode(t3.replace(/FILE_SCHEMA\(\('IFC4[^']*'\)\)/, "FILE_SCHEMA(('IFC2X3'))")));
      const x = new IfcEditor(WebIFC, g), xw = () => new ModelWriter(x.W, x.api, x.mid), xl = OPS.snapshotModel(x).levels[0].guid;
      x.modelChange(OPS.drawWalls({ storey: xl, segs: [{ a: [0, 0], b: [6000, 0] }], typeKey: 'ext-300', height: 3000 }));
      const xwl = OPS.snapshotModel(x).walls[0];
      x.modelChange(SO.placeCutterOp({ ...pier(1500), storey: xl, mode: 'add', layer: 1 }));
      x.modelChange(SO.placeCutterOp({ ...disc, storey: xl, targets: [xwl.guid], origin: [3000, -500, 1000] }));
      const xwant = CM.volumeOf(xw(), xwl.id), out = x.save(), t = new TextDecoder().decode(out);
      ok(/FILE_SCHEMA\(\('IFC2X3'/.test(t) && /IFCPROJECTIONELEMENT/.test(t) && /IFCRELPROJECTSELEMENT/.test(t) && xwant > 0, 'IFC2x3: projection written (' + xwant + ')', CM.readCutters(xw()).map((c) => c.failed));
      const { w } = await load(out), r = CM.readCutters(w), id = MW.readWalls(w)[0].id;
      ok(r.length === 2 && r[0].mode === 'add' && r[0].layer === 1 && r[1].mode === 'keep' && r.every((c) => c.openings.length === 1) && rel(V(id, w), xwant, 0.002), 'IFC2x3 reopened: both cutters and the same volume (' + V(id, w) + ')', r.map((c) => [c.mode, c.layer, c.openings.length]));
    }

    console.log('-- A projection another program wrote');
    e.modelChange(SO.removeCuttersOp(all().map((x) => x.guid)));
    let text = new TextDecoder().decode(e.save());
    const n = Math.max(...[...text.matchAll(/^#(\d+)/gm)].map((m) => Number(m[1])));
    const at = (cls, id) => new RegExp('^#' + id + '\\s*=\\s*' + cls + '\\(([^;]*)\\);', 'm').exec(text)?.[1];
    const lp = at('IFCWALL\\w*', wl.id).split(',')[5];
    const ctx = /IFCSHAPEREPRESENTATION\((#\d+),'Body'/.exec(text)[1];
    // a 500 × 500 × 1000 block on the wall's far face, x 500…1000, y 150…650 in the wall's own axes (file units = mm)
    const add = ['CARTESIANPOINT((750.,400.))', 'AXIS2PLACEMENT2D(#' + (n + 1) + ',$)', 'RECTANGLEPROFILEDEF(.AREA.,$,#' + (n + 2) + ',500.,500.)', 'CARTESIANPOINT((0.,0.,0.))', 'AXIS2PLACEMENT3D(#' + (n + 4) + ',$,$)', 'DIRECTION((0.,0.,1.))',
      'EXTRUDEDAREASOLID(#' + (n + 3) + ',#' + (n + 5) + ',#' + (n + 6) + ',1000.)', 'SHAPEREPRESENTATION(' + ctx + ",'Body','SweptSolid',(#" + (n + 7) + '))', 'PRODUCTDEFINITIONSHAPE($,$,(#' + (n + 8) + '))', 'LOCALPLACEMENT(' + lp + ',#' + (n + 5) + ')',
      "PROJECTIONELEMENT('0MW1522foreignProj0001',$,'Corbel',$,$,#" + (n + 10) + ',#' + (n + 9) + ',$,$)', "RELPROJECTSELEMENT('0MW1522foreignRel00001',$,$,$,#" + wl.id + ',#' + (n + 11) + ')'];
    text = text.replace(/ENDSEC;\s*END-ISO-10303-21;/, add.map((l, i) => '#' + (n + 1 + i) + '=IFC' + l + ';').join('\n') + '\nENDSEC;\nEND-ISO-10303-21;');
    {
      const { ed, w } = await load(new TextEncoder().encode(text)), id = MW.readWalls(w).find((x) => x.guid === wl.guid).id;
      ok(rel(V(id, w) - W0, 0.25, 0.01), 'its wall is shown with it: + 0.25 m³ (' + (V(id, w) - W0) + ')');
      let drawn = false; ed.api.StreamAllMeshes(ed.mid, (m) => { if (m.expressID === n + 11) drawn = true; });
      ok(!drawn, 'and the projection is not drawn a second time');
    }
  }
}
