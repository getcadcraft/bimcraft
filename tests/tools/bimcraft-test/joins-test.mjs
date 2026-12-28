// SPDX-License-Identifier: Apache-2.0
/**
 * Joining walls, floors, columns and beams (MW.1531). node bin/test-bimcraft.mjs --join-elements
 * A 200 mm concrete wall 4 m long, 3 m high, with a 400 x 400 column standing in it. Hand values beside each check.
 */
import path from 'node:path';

export async function joinsMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  const N = await import(path.join(APP, 'new-model.js'));
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const MW = await import(path.join(APP, 'model-walls.js'));
  const JM = await import(path.join(APP, 'joins-model.js'));
  const COL = await import(path.join(APP, 'model-columns.js'));
  const BM = await import(path.join(APP, 'model-beams.js'));
  const MF = await import(path.join(APP, 'model-floors.js'));
  const SO = await import(path.join(APP, 'spaces-ops.js'));
  const CM = await import(path.join(APP, 'cutters-model.js'));
  const LQ = await import(path.join(APP, 'layer-quantities.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  let bad = 0, good = 0;
  const ok = (cond, label, d = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); };
  const near = (a, b, e = 0.001) => Math.abs(a - b) <= e;

  const load = async (bytes) => {
    const engine = await quiet(IfcModel.create)(WebIFC, null);
    await quiet((b) => engine.load(b))(bytes);
    const ed = new IfcEditor(WebIFC, engine);
    return ed;
  };
  const fresh = () => load(new TextEncoder().encode(N.newBuilding({ name: 'Joins', levels: N.stackLevels(1, 3000, (i) => 'Level ' + (i + 1)), fileName: 'j.ifc', now: new Date('2026-12-24T12:00:00Z') })));
  let ed = await fresh();
  const mk = () => new ModelWriter(ed.W, ed.api, ed.mid);
  const L1 = OPS.snapshotModel(ed).levels[0].guid;
  const E = () => [...JM.joinElements(mk()).values()];
  const of = (guid) => JM.joinElements(mk()).get(guid);
  const qto = (guid, name = 'NetVolume') => {
    const w = mk(), e = of(guid), set = { wall: 'Qto_WallBaseQuantities', floor: 'Qto_SlabBaseQuantities', column: 'Qto_ColumnBaseQuantities', beam: 'Qto_BeamBaseQuantities' }[e.kind];
    const d = w.defNamed(e.id, set);
    for (const h of d.line.Quantities) { const q = w.api.GetLine(w.mid, h.value, false); if (q.Name.value === name) return Number((q.VolumeValue ?? q.AreaValue).value); }
    return null;
  };
  const vol = (guid) => CM.volumeOf(mk(), of(guid).id);
  const openings = () => JM.joinOpenings(mk());
  const wallAt = (a, b, typeKey = 'concrete-200') => { const had = new Set(E().map((e) => e.guid)); ed.modelChange(OPS.drawWalls({ storey: L1, segs: [{ a, b }], typeKey, height: 3000 })); return E().find((e) => e.kind === 'wall' && !had.has(e.guid)).guid; };
  const added = (op, kind) => { const had = new Set(E().map((e) => e.guid)); ed.modelChange(op); return E().find((e) => e.kind === kind && !had.has(e.guid)).guid; };

  console.log('== Column in a wall');
  const wall = wallAt([0, 0], [4000, 0]);
  const col = added(COL.placeColumns({ storey: L1, points: [[2000, 0]], width: 400, depth: 400, height: 3000 }), 'column');
  const W0 = qto(wall), C0 = qto(col), S0 = qto(wall, 'NetSideArea'), Wm = vol(wall), Cm = vol(col);
  ok(near(W0, 2.4) && near(C0, 0.48), 'before: wall 2.4 m3, column 0.48 m3', [W0, C0]);
  ed.modelChange(OPS.joinElementsOp([[wall, col]]));
  ok(JM.readJoins(mk()).length === 1 && JM.readJoins(mk())[0].wins === col, 'the column wins by its section priority (900 over 600)', JM.readJoins(mk()));
  ok(openings().length === 1, 'one opening in the wall', openings().length);
  ok(near(qto(wall), W0 - 0.24), 'wall NetVolume less 0.24', qto(wall));
  ok(near(qto(col), C0), 'column whole', qto(col));
  ok(near(qto(wall, 'NetSideArea'), S0 - 1.2), 'net side area less 0.4 x 3', qto(wall, 'NetSideArea'));
  ok(near(Wm - vol(wall), 0.24), 'the mesh is cut too', Wm - vol(wall));
  ok(near(qto(wall, 'GrossVolume'), 2.4), 'gross unchanged');
  ed.modelChange(OPS.switchJoinOp([[wall, col]]));
  ok(near(qto(wall), W0) && near(qto(col), C0 - 0.24), 'switched: wall whole, column less 0.24', [qto(wall), qto(col)]);
  ok(near(vol(wall), Wm) && near(Cm - vol(col), 0.24), 'switched: meshes', [vol(wall), Cm - vol(col)]);
  ed.modelChange(OPS.switchJoinOp([[wall, col]]));
  ed.modelChange(COL.changeColumn(col, { at: [3000, 0] }));
  ok(near(qto(wall), W0 - 0.24) && openings().length === 1, 'moved 1 m along the wall: the join follows', qto(wall));
  ed.modelChange(COL.changeColumn(col, { at: [3000, 2000] }));
  ok(near(qto(wall), W0) && openings().length === 0 && JM.readJoins(mk()).length === 1, 'moved out: wall whole, record idle', [qto(wall), openings().length]);
  ed.modelChange(COL.changeColumn(col, { at: [2000, 0] }));
  ok(near(qto(wall), W0 - 0.24) && openings().length === 1, 'moved back: joined again', qto(wall));
  ed.modelChange(OPS.changeWall(wall, { height: 2500 }));
  ok(near(qto(wall), 2.0 - 0.2, 0.001), 'wall 2.5 m high: 2.0 - 0.2', qto(wall));
  ed.modelChange(OPS.changeWall(wall, { height: 3000 }));
  ok(near(qto(wall), W0 - 0.24), 'and back', qto(wall));
  ed.undo(); ed.undo();
  ok(near(qto(wall), W0 - 0.24) && openings().length === 1, 'undo twice: still consistent', [qto(wall), openings().length]);

  console.log('== Type change');
  ed.modelChange(OPS.changeWall(wall, { typeKey: 'cmu-8' }));
  { const t8 = 0.193675; ok(near(qto(wall), (4 - 0.4) * t8 * 3, 0.0005) && near(vol(wall), qto(wall)), 'another type: the cut is made again', [qto(wall), vol(wall), (4 - 0.4) * t8 * 3]); }
  ed.modelChange(OPS.changeWall(wall, { typeKey: 'concrete-200' }));
  ok(near(qto(wall), W0 - 0.24), 'and back', qto(wall));
  console.log('== Save and reopen');
  const bytes = ed.save(), text = new TextDecoder().decode(bytes);
  ok((text.match(/=\s*IFCOPENINGELEMENT\(/g) || []).length === 1, 'one opening in the file');
  const keep = ed;
  ed = await load(new TextEncoder().encode(text.replaceAll('CadCraft_Join', 'Other_Join').replaceAll('CadCraft.Join', 'Other.Cut')));
  { const walls = OPS.snapshotModel(ed).walls; ok(walls.length === 1 && near(CM.volumeOf(mk(), walls[0].id), Wm - 0.24), 'read as another program\'s file: the wall has its opening', walls.length); }
  ed = await load(bytes);
  ok(JM.readJoins(mk()).length === 1 && openings().length === 1 && near(qto(wall), W0 - 0.24) && near(vol(wall), Wm - 0.24), 'reopened: join, opening, volume', [openings().length, qto(wall)]);
  ed.modelChange(COL.changeColumn(col, { at: [2500, 0] }));
  ok(openings().length === 1 && near(qto(wall), W0 - 0.24), 'reopened and changed: no doubled opening', [openings().length, qto(wall)]);
  ed = keep;

  console.log('== Unjoin');
  ed.modelChange(OPS.unjoinOp([[wall, col]]));
  ok(openings().length === 0 && near(qto(wall), W0) && near(qto(wall, 'NetSideArea'), S0) && near(vol(wall), Wm) && JM.readJoins(mk()).length === 0, 'as before', [qto(wall), vol(wall)]);

  console.log('== Refused');
  const wall2 = wallAt([0, 0], [0, 3000]);
  const refused = (op) => { try { ed.modelChange(op); return ''; } catch (e) { return e.key || e.message; } };
  ok(refused(OPS.joinElementsOp([[wall, wall2]])) === 'joins.err.walls', 'wall with wall');
  const beam = added(BM.placeBeams({ storey: L1, segs: [{ a: [1000, -1000], b: [1000, 1000] }], width: 200, depth: 400, height: 2000 }), 'beam');
  ok(refused(OPS.joinElementsOp([[beam, col]])) === 'joins.err.beamcolumn', 'beam with column');
  const far = added(COL.placeColumns({ storey: L1, points: [[9000, 9000]], width: 300, depth: 300, height: 3000 }), 'column');
  ok(refused(OPS.joinElementsOp([[wall, far]])) === 'joins.err.apart', 'apart');

  console.log('== Beam resting in a wall');
  const B0 = qto(beam), W1 = qto(wall);
  ed.modelChange(OPS.joinElementsOp([[wall, beam]]));
  ok(near(W1 - qto(wall), 0.2 * 0.2 * 0.4) && near(qto(beam), B0), 'the beam wins: a 0.016 m3 pocket in the wall', [W1 - qto(wall), qto(beam)]);
  ed.removeElements([of(beam).id]);
  ok(JM.readJoins(mk()).length === 0 && openings().length === 0 && near(qto(wall), W1), 'deleting the beam drops its join', [JM.readJoins(mk()).length, openings().length, qto(wall)]);
  ed.undo();
  ok(JM.readJoins(mk()).length === 1 && near(W1 - qto(wall), 0.016), 'undo of the delete brings it back', [JM.readJoins(mk()).length, qto(wall)]);
  ed.modelChange(OPS.unjoinOp([[wall, beam]]));

  console.log('== Floor running into a wall');
  const slab = added(MF.placeDrawnFloor({ storey: L1, kind: 'concrete', thickness: 250, offset: 1500, points: [[500, -100], [1500, -100], [1500, 2000], [500, 2000]] }), 'floor');
  const F0 = qto(slab), W2 = qto(wall), over = 1.0 * 0.2 * 0.25;
  ed.modelChange(OPS.joinElementsOp([[wall, slab]]));
  ok(JM.readJoins(mk()).find((j) => j.b === slab)?.wins === slab, 'the slab wins (700 over 600)');
  ok(near(W2 - qto(wall), over) && near(qto(slab), F0), 'wall gives way 0.05 m3', [W2 - qto(wall), qto(slab)]);
  ed.modelChange(OPS.switchJoinOp([[wall, slab]]));
  ok(near(qto(wall), W2) && near(F0 - qto(slab), over), 'switched: the slab gives way', [qto(wall), F0 - qto(slab)]);
  ed.modelChange(OPS.unjoinOp([[wall, slab]]));

  console.log('== Three layers');
  const lw = wallAt([0, 5000], [4000, 5000], 'int-100');
  const lc = added(COL.placeColumns({ storey: L1, points: [[2000, 5000]], width: 400, depth: 400, height: 3000 }), 'column');
  const Lq = () => LQ.layerQuantities(OPS.snapshotModel(ed), { joined: JM.joinCuts(mk()) }).filter((r) => r.element === 'wall' && r.typeKey === 'int-100');
  const before = Lq().map((r) => r.volume / 1e9), V3 = qto(lw);
  ed.modelChange(OPS.joinElementsOp([[lw, lc]]));
  const after = Lq().map((r) => r.volume / 1e9), drop = before.map((v, i) => v - after[i]);
  ok(near(V3 - qto(lw), 0.4 * 0.1 * 3), 'NetVolume less 0.12', V3 - qto(lw));
  ok(near(drop[0], 0.015) && near(drop[1], 0.09) && near(drop[2], 0.015) && near(drop.reduce((a, b) => a + b, 0), V3 - qto(lw)), 'layers drop 0.015, 0.09, 0.015', drop);

  console.log('== Join everything that touches');
  ed.modelChange(OPS.unjoinOp([[lw, lc]]));
  const out = {};
  ed.modelChange(OPS.joinTouchingOp([lc], out));
  ok(out.made === 1, 'the column meets one wall', out);

  console.log('== With a cutting solid in the wall too');
  const q0 = qto(lw);
  ed.modelChange(SO.placeCutterOp({ shape: 'box', width: 500, depth: 400, height: 300, storey: L1, origin: [500, 5000, 1000], angles: [0, 0, 0], targets: [lw] }));
  ok(near(q0 - qto(lw), 0.5 * 0.1 * 0.3), 'the cutter takes 0.015 on top of the join', q0 - qto(lw));
  ed.modelChange(COL.changeColumn(lc, { at: [2500, 5000] }));
  ok(near(q0 - qto(lw), 0.015) && openings().length === 1, 'after another change: both still', [q0 - qto(lw), openings().length]);
  ed.modelChange(OPS.unjoinOp([[lw, lc]]));
  ok(near(qto(lw), 0.4 * 3 - 0.015), 'unjoined: only the cutter', qto(lw));

  console.log('== Curved wall, round column, L-shaped floor');
  { const had = new Set(E().map((e) => e.guid));
    ed.modelChange(OPS.drawWalls({ storey: L1, segs: [{ a: [10000, 0], b: [14000, 0], bulge: 0.4 }], typeKey: 'concrete-200', height: 3000 }));
    const cw = E().find((e) => e.kind === 'wall' && !had.has(e.guid)).guid, w0 = qto(cw), m0 = vol(cw);
    // the arc's middle: sagitta = bulge x half chord = 800 mm
    const rc = added(COL.placeColumns({ storey: L1, points: [[12000, -800]], shape: 'round', width: 400, depth: 400, height: 3000 }), 'column');
    const rc2 = vol(rc) > 0.3 ? rc : null;
    let joined = true;
    try { ed.modelChange(OPS.joinElementsOp([[cw, rc2]])); } catch (e) { joined = false; console.log('  (curved: ' + (e.key || e.message) + ')'); }
    ok(joined && near(w0 - qto(cw), m0 - vol(cw), 0.002) && w0 - qto(cw) > 0.2 && w0 - qto(cw) < 0.26, 'curved wall and round column: the cut and the number agree', [w0 - qto(cw), m0 - vol(cw)]);
  }
  { const had = new Set(E().map((e) => e.guid));
    ed.modelChange(OPS.drawWalls({ storey: L1, segs: [{ a: [20000, 0], b: [24000, 0] }], typeKey: 'concrete-200', height: 3000 }));
    const sw = E().find((e) => e.kind === 'wall' && !had.has(e.guid)).guid;
    const lf = added(MF.placeDrawnFloor({ storey: L1, kind: 'concrete', thickness: 250, offset: 1500, points: [[21000, -100], [23000, -100], [23000, 100], [22000, 100], [22000, 900], [21000, 900]] }), 'floor');
    const w0 = qto(sw);
    ed.modelChange(OPS.joinElementsOp([[sw, lf]]));
    // inside the 200 mm wall the L covers its whole 2 m long strip
    ok(near(w0 - qto(sw), 2 * 0.2 * 0.25), 'an L-shaped floor cuts its own shape', w0 - qto(sw));
    const sc = (await import(path.join(APP, 'joins-draw.js'))).minusRings([[[20000, -100], [24000, -100], [24000, 100], [20000, 100]]], [[[21000, -100], [23000, -100], [23000, 100], [22000, 100], [22000, 900], [21000, 900]]]);
    const a2 = sc.reduce((t, p) => t + Math.abs(p.reduce((q, a, i) => { const b = p[(i + 1) % p.length]; return q + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2, 0);
    ok(near(a2 / 1e6, 0.4), 'and in 2D too', a2 / 1e6);
  }

  console.log('== 500 joins');
  ed = await fresh();
  const L2 = OPS.snapshotModel(ed).levels[0].guid, segs = [], pts = [];
  for (let i = 0; i < 100; i++) segs.push({ a: [0, i * 1000], b: [6000, i * 1000] });
  for (let i = 0; i < 100; i++) for (let k = 0; k < 5; k++) pts.push([600 + k * 1100, i * 1000]);
  ed.modelChange(OPS.drawWalls({ storey: L2, segs, typeKey: 'concrete-200', height: 3000 }));
  ed.modelChange(COL.placeColumns({ storey: L2, points: pts, width: 300, depth: 300, height: 3000 }));
  const all = E(), ws = all.filter((e) => e.kind === 'wall'), cs = all.filter((e) => e.kind === 'column');
  const pairs = cs.map((c, i) => [ws[Math.floor(i / 5)].guid, c.guid]);
  let t = Date.now();
  ed.modelChange(COL.changeColumn(cs[0].guid, { at: [650, 0] }));
  console.log('  one move with no joins: ' + (Date.now() - t) + ' ms');
  t = Date.now();
  ed.modelChange(OPS.joinElementsOp(pairs));
  console.log('  join ' + pairs.length + ': ' + (Date.now() - t) + ' ms, openings ' + openings().length);
  t = Date.now();
  ed.modelChange(COL.changeColumn(cs[0].guid, { at: [700, 0] }));
  console.log('  one move with 500 joins: ' + (Date.now() - t) + ' ms');
  t = Date.now();
  { const w = mk(); w.run((x) => { JM.unsyncJoins(x); JM.syncJoins(x); return {}; }); }
  console.log('  the join sync alone, nothing changed: ' + (Date.now() - t) + ' ms');

  console.log('\n' + good + ' ok, ' + bad + ' failed');
  return bad ? 1 : 0;
}
