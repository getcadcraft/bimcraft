/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-host-test.mjs — MW.1653: a wall hosted on another wall. DOM-free on BimCraft's real IFC model:
 *   node bin/test-bimcraft.mjs --wallhost
 * Millimetres. Host: generic-200? no: every type here is generic-100 (100 mm), so a wall hosted on the left face stands at y = 100.
 */
import path from 'node:path';

export async function wallHostMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : '')); };
  const near = (a, b, e = 0.5) => Math.abs(a - b) <= e;
  const imp = (f) => import(path.join(APP, f));
  const { ModelWriter } = await imp('model-write.js'), { IfcEditor } = await imp('ifc-edit.js'), OPS = await imp('model-ops.js'), N = await imp('new-model.js');
  const MW = await imp('model-walls.js'), MO = await imp('model-openings.js'), WS = await imp('wall-shape.js'), WH = await imp('wall-host.js');
  const open = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };
  let ed = await open(new TextEncoder().encode(N.newBuilding({ name: 'Hosted', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'h.ifc', now: new Date('2026-12-25T12:00:00Z') })));
  const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const lv = () => OPS.snapshotModel(ed).levels;
  const walls = () => MW.readWalls(W());
  const one = (g) => walls().find((x) => x.guid === g);
  const holes = (g) => WS.readWallOpenings(W()).filter((o) => o.wallGuid === g).sort((a, b) => a.offset - b.offset);
  const run = (op) => ed.modelChange(op, { label: 'test' });
  const fails = (fn) => { try { fn(); return null; } catch (e) { return e; } };
  const T = 'generic-100';
  const draw = (a, b, level = 0) => [...run(OPS.drawWalls({ storey: lv()[level].guid, segs: [{ a, b }], typeKey: T, height: 2700 })).made.keys()][0];
  const at = (g) => { const x = one(g); return [x.a[0], x.a[1], x.b[0], x.b[1]].map((v) => Math.round(v * 10) / 10); };

  console.log('== host a wall with a door and a window');
  const host = draw([0, 0], [6000, 0]);
  run(OPS.placeOpening({ wall: host, typeKey: 'door-single', offset: 1000 }));
  run(OPS.placeOpening({ wall: host, typeKey: 'win-fixed', offset: 3500 }));
  const thin = draw([0, 900], [6000, 900]);
  run(WH.hostWallOn(thin, host, 'left'));
  ok(JSON.stringify(at(thin)) === '[0,100,6000,100]', 'the wall lies against the left face', at(thin));
  ok(holes(thin).length === 2 && holes(thin).every((o) => o.from), 'the door and the window go through it', holes(thin));
  const door = () => MO.readOpenings(W()).find((o) => o.kind === 'door'), win = () => MO.readOpenings(W()).find((o) => o.kind === 'window');
  ok(near(holes(thin)[0].offset, door().offset) && near(holes(thin)[0].width, door().width) && near(holes(thin)[1].offset, win().offset) && near(holes(thin)[1].sill, win().sill), 'at the same places', holes(thin));
  const g0 = holes(thin).map((o) => o.guid).join();

  console.log('== the host moves, stretches, retypes; undo and redo');
  run(OPS.changeWall(host, { a: [0, 500], b: [6000, 500] }));
  ok(JSON.stringify(at(thin)) === '[0,600,6000,600]' && holes(thin).length === 2, 'moved 500: both move', at(thin));
  ed.undo();
  ok(JSON.stringify(at(thin)) === '[0,100,6000,100]' && JSON.stringify(at(host)) === '[0,0,6000,0]', 'one Undo brings both back', [at(host), at(thin)]);
  ed.redo();
  ok(JSON.stringify(at(thin)) === '[0,600,6000,600]' && holes(thin).map((o) => o.guid).join() === g0, 'Redo, same openings', at(thin));
  run(OPS.changeWall(host, { b: [7000, 500] }));
  ok(near(one(thin).len, 7000) && near(holes(thin)[1].offset, win().offset), 'end 1 m longer: hosted longer by the same', at(thin));
  run(OPS.changeWall(host, { a: [-500, 500] }));
  ok(near(one(thin).a[0], -500) && near(one(thin).len, 7500) && near(one(thin).a[0] + holes(thin)[0].offset, -500 + door().offset), 'the start dragged: holes keep their place', [at(thin), holes(thin).map((o) => o.offset)]);
  ed.undo(); ed.undo();
  run(OPS.changeWall(host, { typeKey: 'generic-200' }));
  ok(near(one(thin).a[1], 500 + (one(host).t + 100) / 2) && holes(thin).length === 2, 'thicker host: still on its face', [at(thin), one(host).t]);
  ed.undo();
  run(OPS.changeWall(host, { a: [6000, 500], b: [6000, 6500] }));
  ok(near(one(thin).a[0], 5900) && near(one(thin).b[0], 5900) && holes(thin).length === 2, 'turned a quarter: still on the left face', at(thin));
  ed.undo();

  console.log('== openings follow');
  run(OPS.changeOpening(win().guid, { offset: 4200 }));
  ok(near(holes(thin)[1].offset, 4200), 'window moved: hole moved', holes(thin).map((o) => o.offset));
  run(OPS.changeOpening(win().guid, { width: 800, sill: 1100 }));
  ok(near(holes(thin)[1].width, 800) && near(holes(thin)[1].sill, 1100), 'resized', holes(thin)[1]);
  run(OPS.placeOpening({ wall: host, typeKey: 'door-single', offset: 2300 }));
  ok(holes(thin).length === 3, 'door added: hole appears', holes(thin).length);
  run(OPS.removeOpenings([MO.readOpenings(W()).find((o) => o.kind === 'door' && near(o.offset, 2300)).guid]));
  ok(holes(thin).length === 2, 'door deleted: hole goes', holes(thin).length);
  ok(fails(() => run(WS.changeWallOpening(holes(thin)[0].guid, { offset: 100 })))?.key === 'hostwall.err.derived', 'a repeated opening cannot be changed by hand');
  ok(fails(() => run(WS.removeWallOpenings([holes(thin)[0].guid])))?.key === 'hostwall.err.derived', 'nor removed');

  console.log('== the hosted wall itself');
  run(OPS.changeWall(thin, { a: [1500, 600], b: [5000, 600] }, { carryJoined: false }));
  ok(holes(thin).length === 2 && near(one(thin).len, 3500) && near(holes(thin)[1].offset, win().offset - 1500), 'shortened by hand: offsets kept, holes clipped', [at(thin), holes(thin).map((o) => [o.offset, o.width])]);
  run(OPS.changeWall(host, { a: [0, 800], b: [6000, 800] }));
  ok(JSON.stringify(at(thin)) === '[1500,900,5000,900]', 'it follows with the new ends', at(thin));
  const e = fails(() => run(OPS.changeWall(thin, { a: [1500, 1500], b: [5000, 1500] })));
  ok(e?.key === 'hostwall.err.off' && /Set free/.test(e.message) && near(one(thin).a[1], 900), 'dragged off: refused, naming Set free', e?.message);
  run(WH.setHostValues(thin, { gap: 25, start: 200, end: 300 }));
  ok(JSON.stringify(at(thin)) === '[200,925,5700,925]', 'typed gap and offsets', at(thin));
  run(WH.setHostValues(thin, { gap: 0, start: 0, end: 0, face: 'right' }));
  ok(JSON.stringify(at(thin)) === '[0,700,6000,700]', 'the other face', at(thin));
  run(WH.setHostValues(thin, { face: 'left' }));

  console.log('== refusals');
  const up = draw([0, 0], [6000, 0], 1);
  ok(fails(() => run(WH.hostWallOn(up, host)))?.key === 'hostwall.err.level', 'another level');
  ok(fails(() => run(WH.hostWallOn(host, thin)))?.key === 'hostwall.err.cycle', 'its own hosted wall');
  ok(fails(() => run(WH.hostWallOn(thin, thin)))?.key === 'hostwall.err.same', 'itself');

  console.log('== set free; delete the host');
  run(WH.setFree([thin]));
  const where = JSON.stringify(at(thin));
  run(OPS.changeWall(host, { a: [0, 0], b: [6000, 0] }));
  ok(JSON.stringify(at(thin)) === where && holes(thin).length === 2 && holes(thin).every((o) => !o.from), 'set free: it stays, its openings ordinary', [at(thin), holes(thin)]);
  ed.undo(); ed.undo();
  ok(one(thin).hostTie && holes(thin).every((o) => o.from), 'Undo ties it again');
  ok(WH.hostedOf(walls(), [host]).join() === thin, 'the question knows the hosted wall');
  run(OPS.removeWalls([host]));
  ok(one(thin) && !one(thin).hostTie && holes(thin).length === 2 && holes(thin).every((o) => !o.from), 'host deleted: set free');
  ed.undo();
  ok(one(host) && one(thin).hostTie && holes(thin).every((o) => o.from), 'Undo');
  run(OPS.removeElements({ walls: [host, ...WH.hostedOf(walls(), [host])] }));
  ok(!one(host) && !one(thin), 'delete them too');
  ed.undo();
  ed.removeElements([one(host).id]);
  ok(one(thin) && !one(thin).hostTie, 'the other delete (not a building step) sets it free too');
  ed.undo();
  ok(one(thin)?.hostTie && one(host), 'Undo');

  console.log('== split and join the host');
  const WT = await imp('wall-tools.js');
  const S = Object.entries(WT).find(([k]) => k === 'splitWall')?.[1];
  if (S) {
    run(S(host, { s: 2800 }));
    const after = one(thin).hostTie.host;
    ok(walls().filter((x) => x.storey === one(thin).storey).length === 3 && near(one(thin).len, 6000, 1) && !!one(after), 'split: the hosted wall stays whole on the piece under its middle', [at(thin), after === host]);
    ok(holes(thin).length >= 1, 'it has the openings of that piece', holes(thin).length);
    const other = walls().find((x) => x.storey === one(thin).storey && x.guid !== thin && x.guid !== host);
    run(WT.rejoinWalls(host, other.guid));
    ok(one(thin).hostTie.host === host && near(one(thin).len, 6000, 1) && holes(thin).length === 2, 'joined again: on the one wall, both openings', [at(thin), holes(thin).length]);
  } else ok(false, 'splitWall not found');

  console.log('== copies');
  const M = await imp('model-modify.js');
  const res = run(M.moveElements([{ guid: host, dx: 0, dy: 4000 }, { guid: thin, dx: 0, dy: 4000 }], { copy: true }));
  const copies = res.ids.map((id) => walls().find((x) => x.id === id));
  ok(copies.length === 2 && copies[1].hostTie?.host === copies[0].guid && holes(copies[1].guid).length === 2, 'copied with its host: hosted on the copy', copies.map((c) => c.hostTie));
  const lone = run(M.moveElements([{ guid: thin, dx: 0, dy: 8000 }], { copy: true }));
  const l = walls().find((x) => x.id === lone.ids[0]);
  ok(l && !l.hostTie, 'copied without its host: free', l?.hostTie);

  console.log('== save and reopen; a finish wall of an older file');
  const bytes = ed.save ? await ed.save() : ed.api.SaveModel(ed.mid);
  const text = new TextDecoder().decode(bytes.bytes || bytes);
  ok(/CADCRAFT_HOSTEDOPENING|CadCraft_HostedOpening/i.test(text) && /HostStart/.test(text) && /IFCRELVOIDSELEMENT/.test(text), 'the file holds ordinary openings and the tie');
  ed = await open(bytes.bytes || bytes);
  {   // web-ifc's own geometry of the reopened file (what 3D shows): the hosted wall's solid has the holes cut out of it
    const volume = (g) => {
      const x = one(g), fm = ed.api.GetFlatMesh(ed.mid, x.id);
      let v = 0;
      for (let k = 0; k < fm.geometries.size(); k++) {
        const pg = fm.geometries.get(k), geo = ed.api.GetGeometry(ed.mid, pg.geometryExpressID), M = pg.flatTransformation;
        const V = ed.api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize()), I = ed.api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize());
        const P = (i) => { const [a, b, c] = [V[6 * i], V[6 * i + 1], V[6 * i + 2]]; return [0, 1, 2].map((r) => M[r] * a + M[4 + r] * b + M[8 + r] * c + M[12 + r]); };
        for (let i = 0; i < I.length; i += 3) { const [p, q, r] = [P(I[i]), P(I[i + 1]), P(I[i + 2])]; v += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6; }
      }
      return Math.abs(v);
    };
    const x = one(thin), expect = (x.len * x.t * x.height - holes(thin).reduce((s, o) => s + o.width * o.height * x.t, 0)) / 1e9;
    ok(near(volume(thin), expect, 0.02), 'the solid is the wall less its holes', [volume(thin), expect]);
  }
  run(OPS.changeWall(host, { a: [0, -300], b: [6000, -300] }));
  ok(near(one(thin).a[1], -200) && holes(thin).length === 2, 'reopened: the tie holds', at(thin));
  console.log('== finish walls of a room follow; a finish wall made before MW.1653 (host only)');
  const RD = await imp('room-draw.js'), FW = await imp('room-finish-walls.js');
  ed = await open(new TextEncoder().encode(N.newBuilding({ name: 'Rooms', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'r.ifc', now: new Date('2026-12-25T12:00:00Z') })));
  run(RD.drawRoom({ storey: lv()[0].guid, points: [[0, 0], [4000, 0], [4000, 3000], [0, 3000]], mode: 'inside', typeKey: T, floor: { kind: 'wood' }, height: 2700 }));
  const room = OPS.snapshotModel(ed).derived.spaces[0];
  const right = walls().find((x) => near(x.a[0], 4050) && near(x.b[0], 4050));
  run(OPS.placeOpening({ wall: right.guid, typeKey: 'door-single', offset: 900 }));
  run(FW.addFinishWalls({ storey: lv()[0].guid, room: room.guid, typeKey: T, height: 0 }));
  const fins = () => FW.finishWallsOf(W());
  ok(fins().length === 4, 'four finish walls', fins().length);
  const fr = () => walls().find((x) => x.hostTie?.host === right.guid);
  ok(holes(fr().guid).length === 1 && holes(fr().guid)[0].from, 'the door opening is tied to its source', holes(fr().guid));
  run(OPS.changeWall(right.guid, { a: [right.a[0] + 500, right.a[1]], b: [right.b[0] + 500, right.b[1]] }));
  ok(near(fr().a[0], 4450) && holes(fr().guid).length === 1, 'a room wall moved: its finish wall follows with the hole', fr().a);
  const top = walls().find((x) => !x.hostTie && near(x.a[1], 3050) && near(x.b[1], 3050));
  const lining = walls().find((x) => x.hostTie?.host === top.guid);
  ok(near(Math.max(lining.a[0], lining.b[0]), 4450), 'the next side lining got longer with its wall', [lining.a, lining.b]);
  run(FW.flipFinishWall(fr().guid));
  ok(near(fr().a[0], 4650) && fr().hostTie.side !== 0, 'flip to the other face still works', fr().a);
  run(FW.flipFinishWall(fr().guid));
  // strip the numbers, as an older file has them
  const w0 = W(); w0.run((w) => { const x = fr(); w.upsertPset(x.id, 'CadCraft_FinishWall', [['HostSide', 'IFCINTEGER', 0]]); for (const o of holes(x.guid)) w.upsertPset(o.id, 'CadCraft_HostedOpening', [['Source', 'IFCIDENTIFIER', '']]); return {}; });
  const now = walls().find((x) => x.guid === right.guid), at0 = fr().a[0];
  run(OPS.changeWall(right.guid, { a: [now.a[0] + 100, now.a[1]], b: [now.b[0] + 100, now.b[1]] }));
  ok(near(fr().a[0], at0 + 100) && holes(fr().guid).length === 1 && !!holes(fr().guid)[0].from, 'an old finish wall follows, its old hole is adopted, not doubled', [fr().a, holes(fr().guid)]);
  console.log('== refusals by shape; a pinned hosted wall; mirror, array, copy to levels, copy and paste');
  ed = await open(new TextEncoder().encode(N.newBuilding({ name: 'Copies', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'c.ifc', now: new Date('2026-12-25T12:00:00Z') })));
  const h2 = draw([0, 0], [6000, 0]), t2 = draw([0, 900], [6000, 900]), bent = draw([0, 5000], [4000, 5000]);
  run(OPS.placeOpening({ wall: h2, typeKey: 'door-single', offset: 1000 }));
  run(OPS.changeWall(bent, { bulge: 0.2 }));
  ok(fails(() => run(WH.hostWallOn(t2, bent)))?.key === 'hostwall.err.curved', 'a curved host is refused');
  run(WS.setWallShape(bent, { slant: null }));
  run(WH.hostWallOn(t2, h2, 'left'));
  const PIN = await imp('pin.js');
  run(PIN.setPinned([t2], true));
  const stood = JSON.stringify(at(t2));
  ok(!fails(() => run(OPS.changeWall(h2, { a: [0, -400], b: [6000, -400] }))) && JSON.stringify(at(t2)) === stood && one(t2).hostTie && holes(t2).length === 1, 'pinned: the host moves, the wall stays, nothing is refused', at(t2));
  ed.undo();
  run(PIN.setPinned([t2], false));
  const X = await imp('model-xform.js'), G = await imp('xform.js');
  const copiesOf = (before) => walls().filter((x) => !before.has(x.guid));
  const snapGuids = () => new Set(walls().map((x) => x.guid));
  const tiedPair = (list, label) => {
    const h = list.find((x) => !x.hostTie), t = list.find((x) => x.hostTie);
    const on = t && h && t.hostTie.host === h.guid;
    ok(list.length === 2 && on && holes(t.guid).length === 1 && near(Math.abs(t.a[1] - h.a[1]), 100), label, list.map((x) => [x.a, x.b, x.hostTie?.host === h?.guid]));
  };
  let b4 = snapGuids();
  if (G.reflection) run(X.xformElements([h2, t2], G.reflection([0, 3000], [1, 3000]), { copy: true }));
  if (copiesOf(b4).length) { tiedPair(copiesOf(b4), 'mirrored copy: hosted on the copied host'); ed.undo(); }
  b4 = snapGuids();
  const CL = await imp('copy-to-levels.js');
  run(CL.copyToLevels({ walls: [h2, t2], levels: [lv()[1].guid] }));
  tiedPair(copiesOf(b4), 'copy to levels: hosted on the copy above');
  ed.undo();
  b4 = snapGuids();
  const DC = await imp('drawn-clip.js');
  const data = DC.collectDrawn(W(), { walls: [h2, t2] });
  run(DC.pasteDrawn(data.data || data, { sameModel: true }));
  tiedPair(copiesOf(b4), 'copy and paste: hosted on the pasted host');
  console.log(`\n${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
