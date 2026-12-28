/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1720: a run moved with its joined runs (mep/slope-follow.js `move`, mep-model.js moveRunBy) and the placed things of elev-place.js.
 *  Run by `node bin/test-bimcraft.mjs --slopefollow` (from mep-slope-follow-test.mjs). */
export async function elevPlaceTest({ imp, WebIFC, IfcModel, quiet, ok, near }) {
  const SF = await imp('mep/slope-follow.js');
  console.log('== MW.1720: a whole run moved (plain runs)');
  const mk = (guid, pts, ends = [null, null]) => ({ guid, kind: 'pipe', points: pts, slope: 0, ends });
  const A = mk('A', [[0, 0, 3000], [4000, 0, 3000], [4000, 2000, 3000]]), B = mk('B', [[4000, 2000, 3000], [4000, 5000, 3000]]);
  const R = mk('R', [[0, 0, 3000], [0, 0, 1000]], [null, { eq: 'E', port: 'p' }]), T = mk('T', [[2000, 3000, 3000], [2000, 0, 3000]]);
  let r = SF.planSlope([A, B, R, T], 'A', { move: [0, 0, 150] });
  ok(r.ok && r.runs.get('A').points.every((q) => q[2] === 3150), 'the run with an elbow is 150 higher at every corner', r);
  ok(r.ok && r.runs.get('B')?.points.every((q) => q[2] === 3150), 'the pipe joined at its end comes along');
  ok(r.ok && r.runs.get('R')?.points[0][2] === 3150 && r.runs.get('R').points[1][2] === 1000, 'a riser down to equipment stretches: its fixed end stays', r.ok && r.runs.get('R'));
  ok(r.ok && r.runs.get('T')?.points.every((q) => q[2] === 3150), 'a branch at a tee comes along');
  r = SF.planSlope([A, R], 'A', { move: [0, 0, -2500] });
  ok(!r.ok && r.key === 'mep.err.move.riser', 'a move longer than the riser is refused', r);
  r = SF.planSlope([A, B, mk('F', [[4000, 5000, 3000], [4000, 9000, 3000]], [null, { eq: 'E', port: 'in' }])], 'B', { move: [0, 0, 100] });
  ok(!r.ok && r.key === 'mep.err.slope.port' && r.fill.eq === 'E', 'a joined run fixed at its far end refuses the whole move', r);
  r = SF.planSlope([mk('F', [[0, 0, 0], [1000, 0, 0]], [{ eq: 'E', port: 'out' }, null])], 'F', { move: [0, 0, 100] });
  ok(!r.ok && r.fill.eq === 'E', 'a run fixed to equipment does not move');

  console.log('== MW.1720: on a model');
  const OPS = await imp('model-ops.js'), M = await imp('mep-model.js'), N = await imp('new-model.js'), { IfcEditor } = await imp('ifc-edit.js'), { ModelWriter } = await imp('model-write.js');
  const EQ = await imp('mep/equipment.js'), EP = await imp('elev-place.js'), FAM = await imp('family-ops.js'), RAIL = await imp('res-railing.js'), ELEC = await imp('res-elec.js'), ST = await imp('res-stair.js'), PIN = await imp('pin.js'), EV = await imp('elev-edit.js');
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(N.newBuilding({ name: 'Place', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'p.ifc', now: new Date('2026-12-12T12:00:00Z') })));
  const ed = new IfcEditor(WebIFC, eng), W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const [L1, L2] = OPS.snapshotModel(ed).levels;
  const go = (o) => ed.modelChange(o, { label: 'x' });
  go(OPS.drawWalls({ storey: L1.guid, segs: [{ a: [0, 4000], b: [8000, 4000] }], height: 3000 }));
  const wall = OPS.snapshotModel(ed).walls[0];
  go(FAM.placeFamily({ storey: L1.guid, family: 'fam-table', x: 1000, y: 2000 }));
  go(FAM.placeFamily({ storey: L1.guid, family: 'fam-lavatory', x: 3000, y: 3900, hosting: { mode: 'vertical', hostGuid: wall.guid, height: 850 } }));
  go(EQ.placeEquipment({ storey: L1.guid, kind: 'boiler', x: 6000, y: 1500, tag: 'B-1' }));
  const boiler = () => EQ.readEquipment(W())[0], port = EQ.portsAt(boiler()).find((p) => p.name !== undefined);
  go(M.placeRun({ storey: L1.guid, ...M.runDefaults('pipe', 'hws'), points: [port.at.slice(), [port.at[0], port.at[1], 2700], [port.at[0] + 1500, port.at[1], 2700]], ends: [{ eq: boiler().guid, port: port.name }, null] }));
  go(M.placeRun({ storey: L1.guid, ...M.runDefaults('pipe', 'cw'), points: [[500, 1000, 2400], [2000, 1000, 2400], [2000, 2000, 2400]] }));
  go(M.placeRun({ storey: L1.guid, ...M.runDefaults('pipe', 'cw'), points: [[2000, 2000, 2400], [2000, 3500, 2400]] }));
  go(M.placeRun({ storey: L1.guid, kind: 'duct', system: 'supply', shape: 'rect', w: 300, h: 200, points: [[0, 500, 2600], [5000, 500, 2600]] }));
  go(RAIL.placeRailing({ level: L1.guid, points: [[0, 0], [3000, 0]] }));
  go(ST.placeStair({ level: L1.guid, start: [4500, 3000], angle: 0, kind: 'straight' }));
  const F = EV.frameOf('elevation:south', { levels: OPS.snapshotModel(ed).levels });
  const view = () => EP.placedInView(F, OPS.snapshotModel(ed), EP.readPlaced(W()));
  let v = view();
  ok(v.objects.length === 2 && v.equipment.length === 1 && v.runs.length === 4 && v.railings.length >= 2, 'the view holds the table, basin, boiler, four runs, the railing and the stair handrails', [v.objects.length, v.equipment.length, v.runs.length, v.railings.length]);
  const table = () => view().objects.find((o) => o.x0 < 1500);
  const t0 = table(), n0 = ed.changes.length;
  go(EP.movePlacedInView(F, 'object', t0.guid, { dz: 300 }));
  ok(near(table().y0, t0.y0 + 300, 1) && ed.changes.length === n0 + 1, 'the table goes up 300 in one undo step', [t0.y0, table().y0]);
  const basin = () => view().objects.find((o) => o.x0 > 1500), b0 = basin();
  go(EP.movePlacedInView(F, 'object', b0.guid, { dx: 500 }));
  const host = FAM.readFamilyElements(W()).find((e) => e.guid === b0.guid);
  ok(near(basin().x0, b0.x0 + 500, 1) && host.host?.hostGuid === wall.guid, 'the basin moves along the wall and stays on it', [b0.x0, basin().x0, host.host]);
  let key = null;
  try { EP.movePlacedInView(EV.frameOf('elevation:east', { levels: OPS.snapshotModel(ed).levels }), 'object', b0.guid, { dx: 100 })(ed); } catch (e) { key = e.key; }
  ok(key === 'model.err.ev.hostplane', 'in a view that does not face its wall the move along is refused', key);
  const boilerRun = () => M.readRuns(W()).find((x) => x.ends[0]?.eq === boiler().guid);
  const z0 = boiler().z, p0 = boilerRun().points[0][2];
  go(EP.movePlacedInView(F, 'equipment', boiler().guid, { dz: 200 }));
  ok(near(boiler().z, z0 + 200, 1) && near(boilerRun().points[0][2], p0 + 200, 1), 'the boiler goes up 200 and the pipe end fixed to it follows', [boiler().z, boilerRun().points]);
  let ref = null;
  try { EP.runInView(F, boilerRun().guid, 'mid', { dz: 100 })(ed); } catch (e) { ref = e; }
  ok(ref && ref.key === 'model.err.ev.runport' && /B-1/.test(ref.fill.name), 'the pipe fixed to the boiler is refused, naming B-1', ref && [ref.key, ref.fill, ref.message]);
  const cw = () => M.readRuns(W()).filter((x) => x.kind === 'pipe' && !x.ends[0]);
  go(EP.runInView(F, cw()[0].guid, 'mid', { dz: 150 }));
  ok(cw().length === 2 && cw().every((x) => x.points.every((q) => near(q[2], 2550, 0.5))), 'both free pipes and the elbow are 150 higher, still joined', cw().map((x) => x.points));
  const duct = () => M.readRuns(W()).find((x) => x.kind === 'duct');
  go(EP.runInView(F, duct().guid, 'a', { dz: 100 }));
  ok(near(duct().slope, 100 / 5000, 1e-9) && near(M.runVertices(duct()).at(-1)[2], 2600, 0.5), 'one end of the duct up 100: the slope is 2 % and the other end stays', duct().slope);
  const rail = () => RAIL.readRailings(W())[0];
  go(EP.railingInView(F, rail().guid, { top: 1100 }));
  ok(near(rail().height, 1100, 0.5), 'the railing\'s top goes to 1100', rail().height);
  go(EP.railingInView(F, rail().guid, { dx: 400 }));
  ok(near(rail().points[0][0], 400, 0.5), 'the whole railing moves along the view', rail().points);
  const sr = view().railings.find((x) => x.stair), sh = () => ST.readStairs(W())[0].railHeight, h0 = sh();
  key = null;
  try { EP.railingInView(F, sr.guid, { base: 200 })(ed); } catch (e) { key = e.key; }
  ok(key === 'model.err.ev.stairrail', 'the stair handrail\'s base is refused', key);
  go(EP.railingInView(F, sr.guid, { top: sr.y1 + F.base + 50 }));
  ok(near(sh(), h0 + 50, 0.5), 'the stair handrail takes a height', [h0, sh()]);
  go(PIN.setPinned([table().guid], true));
  key = null;
  try { EP.movePlacedInView(F, 'object', table().guid, { dz: 100 })(ed); } catch (e) { key = e.key; }
  ok(key === 'model.pin.err', 'a pinned table is refused', key);
  go(PIN.setPinned([duct().guid], true));
  key = null;
  try { EP.runInView(F, duct().guid, 'mid', { dz: 100 })(ed); } catch (e) { key = e.key; }
  ok(key === 'model.pin.err', 'a pinned run is refused', key);
  go(EP.removePlacedInView('equipment', boiler().guid));
  ok(EQ.readEquipment(W()).length === 0, 'Delete takes the boiler');
  ed.undo();
  ok(EQ.readEquipment(W()).length === 1, 'one Undo brings it back');
  go(EP.removePlacedInView('object', basin().guid));
  ok(view().objects.length === 1, 'Delete takes the basin');
  // the brief's trap: a sloped run whose SECOND end is fixed, and a sloped free run moved
  const b2 = EQ.readEquipment(W())[0], pt = EQ.portsAt(b2)[0].at;
  go(M.placeRun({ storey: L1.guid, ...M.runDefaults('pipe', 'hw'), slope: 0.02, points: [[pt[0] + 2000, pt[1], pt[2] + 40], [pt[0], pt[1], pt[2] + 40]], ends: [null, { eq: b2.guid, port: EQ.portsAt(b2)[0].name }] }));
  const sl = () => M.readRuns(W()).find((x) => x.ends[1]?.eq === b2.guid);
  const end0 = M.runVertices(sl()).at(-1)[2];
  go(EP.movePlacedInView(F, 'equipment', b2.guid, { dz: 200 }));
  ok(near(M.runVertices(sl()).at(-1)[2], end0 + 200, 1), 'a sloped run fixed at its second end follows the boiler up', [end0, M.runVertices(sl()).at(-1)[2]]);
  go(M.placeRun({ storey: L1.guid, ...M.runDefaults('pipe', 'san'), points: [[0, 6000, 2000], [4000, 6000, 2000]] }));
  const san = () => M.readRuns(W()).find((x) => x.system === 'san'), s0 = san().slope;
  go(EP.runInView(F, san().guid, 'mid', { dz: 100 }));
  ok(s0 > 0 && near(san().slope, s0, 1e-12) && near(san().points[0][2], 2100, 0.5), 'a sloped drain moved by its middle keeps its slope', [s0, san().slope, san().points]);
  go(ELEC.placeDevice({ level: L1.guid, kind: 'socket', wall: wall.guid, side: -1, offset: 6000, at: [6000, 3900], height: 300 }));
  const dv = () => view().devices[0], rd = () => ELEC.readDevices(W())[0], d0 = dv();
  go(EP.movePlacedInView(F, 'device', d0.guid, { dz: 500, dx: 300 }));
  ok(near(rd().height, 800, 0.5) && near(dv().y0, d0.y0 + 500, 2) && near(dv().x0, d0.x0 + 300, 2) && rd().wall === wall.guid, 'a socket goes up 500 and 300 along its wall', [d0, dv(), rd().height]);
  key = null;
  try { EP.movePlacedInView(EV.frameOf('elevation:east', { levels: OPS.snapshotModel(ed).levels }), 'device', d0.guid, { dx: 100 })(ed); } catch (e) { key = e.key; }
  ok(key === 'model.err.ev.hostplane', 'a socket is not moved along a view its wall does not face', key);
  go(EP.removePlacedInView('device', d0.guid));
  ok(ELEC.readDevices(W()).length === 0, 'Delete takes the socket');
  ok(L2 !== undefined, 'two levels');
}
