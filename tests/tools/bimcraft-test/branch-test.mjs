// SPDX-License-Identifier: Apache-2.0
/**
 * MW.1279: a wash basin moved to another level with its branch. node bin/test-bimcraft.mjs --branch
 * Two levels with a wall on each, a lavatory on the level 1 wall, its drain run out 1.5 m to a tee on a main along the room.
 */
import path from 'node:path';

export async function branchMode({ APP, WebIFC, IfcModel, quiet }) {
  const imp = (f) => import(path.join(APP, f));
  const N = await imp('new-model.js'), OPS = await imp('model-ops.js'), M = await imp('mep-model.js'), F = await imp('family-ops.js');
  const RL = await imp('model-relevel.js'), RB = await imp('relevel-branch.js'), C = await imp('mep/connections.js');
  const { ModelWriter } = await imp('model-write.js'), { IfcEditor } = await imp('ifc-edit.js');
  let bad = 0, good = 0;
  const ok = (cond, label, d = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); };
  const near = (a, b, e = 1) => Math.abs(a - b) <= e;
  const make = async (wall2 = true) => {
    const text = N.newBuilding({ name: 'Branch', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'b.ifc', now: new Date('2026-12-22T12:00:00Z') });
    const engine = await quiet(IfcModel.create)(WebIFC, null);
    await quiet((b) => engine.load(b))(new TextEncoder().encode(text));
    const ed = new IfcEditor(WebIFC, engine);
    const [L1, L2] = OPS.snapshotModel(ed).levels.map((l) => l.guid);
    for (const st of wall2 ? [L1, L2] : [L1]) ed.modelChange(OPS.drawWalls({ storey: st, segs: [{ a: [0, 0], b: [6000, 0] }], typeKey: 'int-2x4', height: 3000 }));
    const W = () => new ModelWriter(ed.W, ed.api, ed.mid);
    const t = OPS.snapshotModel(ed).walls[0].t;
    // the lavatory's back (y = Depth) on the wall's face, facing -y
    ed.modelChange(F.placeFamily({ storey: L1, family: 'fam-lavatory', x: 2000, y: -(t / 2) - 450 }));
    const basin = F.readFamilyElements(W())[0];
    const port = M.readFixturePorts(W()).find((p) => p.system === 'san');
    return { ed, W, L1, L2, basin, port, t };
  };
  const m = await make();
  const { ed, W, L1, L2, basin, port } = m;
  const z = port.p[2], y = port.p[1];
  // the branch: from the drain out of the wall face, 500 along, then 1500 away from the wall to a main running along the room
  const mainY = y - 1500;
  ed.modelChange(M.placeRun({ storey: L1, kind: 'pipe', system: 'san', mat: 'pvc', cls: '40', size: '3', points: [[0, mainY, z], [6000, mainY, z]] }));
  ed.modelChange(M.placeRun({ storey: L1, kind: 'pipe', system: 'san', mat: 'pvc', cls: '40', size: '1-1/2', points: [port.p, [port.p[0], y - 250, z], [port.p[0] + 500, y - 250, z], [port.p[0] + 500, mainY, z]] }));
  const runs = () => M.readRuns(W());
  const stL = (g) => W().byGuid(g);
  const lvOf = (id) => OPS.snapshotModel(ed).levels.find((l) => l.id === id)?.name;
  const branch = () => runs().find((r) => r.size === '1-1/2' && r.points.length > 2);
  ok(M.readFixturePorts(W()).find((p) => p.system === 'san').connected, 'the drain is connected to the run');

  console.log('== the branch');
  const b = RB.branchOf(W(), { id: basin.id, storey: stL(L1) });
  ok(b && b.runs.length === 1 && b.junctions.length === 1 && b.junctions[0].kind === 'tee' && b.parts >= 3, 'one run to the tee on the main', b && [b.runs.length, b.junctions.map((j) => j.kind), b.parts]);
  const teesAt = () => C.checkConnections(W()).issues.filter((i) => i.code === 'open-end');
  const open0 = teesAt().length, before = ed.changes.length, parts = b.parts;
  const guid = branch().guid, pts = branch().points;

  console.log('== move with its branch');
  const r = ed.modelChange(RL.moveToLevel({ guids: [basin.guid], level: L2, withBranch: true }));
  const after = F.readFamilyElements(W())[0];
  ok(ed.changes.length === before + 1 && r.moved.length === 1 && r.branchParts === parts, 'one change: the basin and ' + parts + ' run parts', [r.moved.length, r.branchParts]);
  ok(lvOf(after.storey) === 'Level 2' && near(after.z, basin.z) && near(after.x, basin.x) && near(after.y, basin.y), 'the basin is on level 2 at the same place', [lvOf(after.storey), after.z]);
  const moved = runs().find((x) => x.guid === guid);
  ok(moved && lvOf(moved.storey) === 'Level 2' && JSON.stringify(moved.points) === JSON.stringify(pts), 'the branch is on level 2 at the same heights above it, same GlobalId', moved && [lvOf(moved.storey), moved.points]);
  ok(M.readFixturePorts(W()).find((p) => p.system === 'san').connected, 'the drain is still connected');
  const stubs = runs().filter((x) => lvOf(x.storey) === 'Level 1');
  ok(stubs.length === 2, 'level 1 keeps the main and a stub in the tee', stubs.map((x) => [x.size, x.points.length]));
  const open = teesAt();
  ok(open.some((i) => i.storey === stL(L1) && near(i.at[1], mainY, 600) && near(i.at[0], port.p[0] + 500, 2)), 'Check connections lists the open end by the tee on level 1', open.map((i) => [i.storey, i.at]));
  ok(r.openAt.length === 1 && r.openAt[0].level === 'Level 1' && /tee/i.test(r.openAt[0].name), 'the result names the tee and its level', r.openAt);
  ed.undo();
  ok(lvOf(F.readFamilyElements(W())[0].storey) === 'Level 1' && lvOf(branch().storey) === 'Level 1' && runs().length === 2 && teesAt().length === open0, 'one undo brings all back', [runs().length, teesAt().length, open0]);
  ed.redo();
  ok(lvOf(branch()?.storey) === 'Level 2', 'redo moves them again');
  ed.undo();

  console.log('== dry run and refusals');
  const plan = RL.planMove(W(), { guids: [basin.guid], level: L2, withBranch: true });
  ok(plan.would.length === 1 && plan.would[0].parts === parts, 'planMove says the same', plan);
  const refused = (fn) => { try { fn(); return ''; } catch (e) { return e.key; } };
  const n = await make(false);
  n.ed.modelChange(M.placeRun({ storey: n.L1, kind: 'pipe', system: 'san', mat: 'pvc', cls: '40', size: '3', points: [[0, n.port.p[1] - 1500, n.port.p[2]], [6000, n.port.p[1] - 1500, n.port.p[2]]] }));
  n.ed.modelChange(M.placeRun({ storey: n.L1, kind: 'pipe', system: 'san', mat: 'pvc', cls: '40', size: '1-1/2', points: [n.port.p, [n.port.p[0], n.port.p[1] - 1500, n.port.p[2]]] }));
  const len = n.ed.changes.length;
  ok(refused(() => n.ed.modelChange(RL.moveToLevel({ guids: [n.basin.guid], level: n.L2, withBranch: true }))) === 'relevel.err.nowall' && n.ed.changes.length === len, 'no wall on level 2: refused, nothing changed');
  const o = await make();
  o.ed.modelChange(M.placeRun({ storey: o.L1, kind: 'pipe', system: 'san', mat: 'pvc', cls: '40', size: '1-1/2', points: [o.port.p, [o.port.p[0], o.port.p[1] - 1500, o.port.p[2]]] }));
  ok(refused(() => o.ed.modelChange(RL.moveToLevel({ guids: [o.basin.guid], level: o.L2, withBranch: true }))) === 'branch.err.open', 'a branch that ends at nothing: refused');
  ok(RL.planMove(o.W(), { guids: [o.basin.guid], level: o.L2, withBranch: true }).skipped[0]?.why === 'branch.err.open', 'and the dry run says why');
  ok(RB.BRANCH_MAX === 200, 'at most 200 parts');
  console.log('== ' + good + ' ok, ' + bad + ' failed');
  return bad ? 1 : 0;
}
