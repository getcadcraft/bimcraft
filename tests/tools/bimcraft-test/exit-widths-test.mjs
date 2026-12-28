/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft.mjs --exit-widths` (MW.1296): exit widths for named occupant scenarios, with answers worked by hand, and the
 * scenarios kept in the IFC file.
 */
import path from 'node:path';

export async function exitWidthsMode({ APP, WebIFC, IfcModel, quiet }) {
  const S = await import(path.join(APP, 'people-sim.js'));
  const X = await import(path.join(APP, 'exit-widths.js'));
  let bad = 0, good = 0;
  const ok = (cond, label) => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label); };
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const door = (id, x, y, w, a, b = null) => ({ id, kind: 'door', x, y, w, rooms: [a, b] });

  console.log('== office, meeting room and corridor: two doors to outside, 900 and 800');
  const rooms = [{ id: 'o', name: 'Office', poly: rect(0, 2000, 10000, 8000) }, { id: 'm', name: 'Meeting', poly: rect(10000, 2000, 15000, 8000) }, { id: 'c', name: 'Corridor', poly: rect(0, 0, 15000, 2000) }];
  const openings = [door('do', 5000, 2000, 900, 'o', 'c'), door('dm', 12500, 2000, 900, 'm', 'c'), door('xa', 0, 1000, 900, 'c'), door('xb', 15000, 1000, 800, 'c')];
  const sc = S.buildScene({ rooms, openings });
  const day = { o: 6, m: 3 }, event = { o: 30, m: 40 };
  const L = X.exitLoads(sc, day);
  ok(L.people.get('xa') === 6 && L.people.get('do') === 6 && L.people.get('xb') === 3 && L.people.get('dm') === 3, 'the office leaves west through its door, the meeting room east');
  const a = X.widthCheck(sc, day, { mmPerPerson: 5 });
  const row = (r, id) => r.rows.find((x) => x.id === id);
  ok(a.people === 9 && row(a, 'xa').needed_mm === 30 && row(a, 'xb').needed_mm === 15 && a.rows.every((x) => x.ok) && !a.findings.length, 'working day, 5 mm: 30 and 15 mm needed, all OK');
  ok(a.rows.length === 4 && a.rows.filter((x) => x.exit).length === 2, 'two exits and the two doors on the way are rows');
  const b = X.widthCheck(sc, event, { mmPerPerson: 25 });
  ok(row(b, 'xa').needed_mm === 750 && row(b, 'xa').ok && row(b, 'xb').needed_mm === 1000 && !row(b, 'xb').ok && row(b, 'xb').short_mm === 200, 'event, 25 mm: 750 of 900 OK, 1000 of 800 short by 200');
  ok(row(b, 'dm').ok === false && row(b, 'dm').short_mm === 100, 'the meeting room door (900) is short by 100 too');
  ok(b.findings.length === 2 && b.findings.every((f) => f.kind === 'short' && Array.isArray(f.at)), 'each shortfall is a finding with a plan point');
  ok(X.widthCheck(sc, event, {}) === null && X.widthCheck(sc, event, { mmPerPerson: '' }) === null && X.widthCheck(sc, event, { mmPerPerson: 0 }) === null, 'no width per person typed: no verdict');
  const rev = X.widthCheck(S.buildScene({ rooms: [...rooms].reverse(), openings: [...openings].reverse() }), event, { mmPerPerson: 25 });
  const key = (r) => JSON.stringify(r.rows.map((x) => [x.id, x.people, x.needed_mm, x.ok]));
  ok(key(rev) === key(b), 'the order of the input does not change the answer');

  console.log('== a room behind a room, a shut door, a room with no way out, equal distance');
  const deep = S.buildScene({ rooms: [{ id: 'in', name: 'Inner', poly: rect(0, 0, 4000, 4000) }, { id: 'mid', name: 'Middle', poly: rect(4000, 0, 8000, 4000) }], openings: [door('d1', 4000, 2000, 900, 'in', 'mid'), door('d2', 8000, 2000, 900, 'mid')] });
  const d = X.exitLoads(deep, { in: 10, mid: 5 });
  ok(d.people.get('d1') === 10 && d.people.get('d2') === 15 && d.rooms.every((r) => r.reachable), 'the inner room goes through both doors (10, then 15 at the exit)');
  const shut = X.widthCheck(deep, { in: 10, mid: 5 }, { mmPerPerson: 5, blocked: ['d1'] });
  const nw = shut.findings.find((f) => f.kind === 'noway');
  ok(nw && nw.name === 'Inner' && nw.people === 10 && shut.rows.find((x) => x.id === 'd2').people === 5, 'the inner door shut: Inner has no way out, the exit counts 5');
  ok(X.widthCheck(deep, { mid: 5 }, { mmPerPerson: 5, blocked: ['d1'] }).findings.length === 0, 'an empty room with no way out is not a finding');
  const sym = (ids) => S.buildScene({ rooms: [{ id: 'r', poly: rect(0, 0, 6000, 4000) }], openings: [door(ids[0], 0, 2000, 900, 'r'), door(ids[1], 6000, 2000, 900, 'r')] });
  ok(X.exitLoads(sym(['b', 'a']), { r: 4 }).people.get('a') === 4 && X.exitLoads(sym(['a', 'b']), { r: 4 }).people.get('a') === 4, 'two exits equally far: the lower id, whichever side it is on');

  console.log('== scenarios');
  const list = X.cleanScenarios([{ name: ' Working day ', m2PerPerson: '10', loads: {} }, { name: 'Event', m2PerPerson: 2, loads: { m: { room: 'Meeting', n: 40 } } }]);
  ok(list[0].name === 'Working day' && list[0].m2PerPerson === 10 && list[1].loads.m.n === 40, 'two scenarios cleaned');
  const throws = (v) => { try { X.cleanScenarios(v); return false; } catch (e) { return !!e.key; } };
  ok(throws(Array.from({ length: 13 }, (_, i) => ({ name: 's' + i, m2PerPerson: 2 }))) && throws([{ name: 'x'.repeat(61), m2PerPerson: 2 }]) && throws([{ name: 'a', m2PerPerson: 0.4 }]) && throws([{ name: 'a', m2PerPerson: 201 }])
    && throws([{ name: 'a', m2PerPerson: 2, loads: { r: 100001 } }]) && throws([{ name: 'a', m2PerPerson: 2 }, { name: 'A', m2PerPerson: 2 }]) && throws([{ name: '', m2PerPerson: 2 }]), '13 scenarios, a long or empty or repeated name, area or count out of range are refused');
  const now = [{ id: 'L:0', name: 'Office' }, { id: 'L:1', name: 'Meeting' }];
  const res = X.resolveLoads({ 'L:0': { room: 'Meeting', n: 40 }, 'L:9': { room: 'Store', n: 2 } }, now);
  ok(res.loads['L:1'] === 40 && !('L:0' in res.loads) && res.dropped.join() === 'Store', 'a count follows its room by name when the ids change; a room that is gone is named and dropped');

  console.log('== kept in the IFC file');
  const N = await import(path.join(APP, 'new-model.js'));
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const text = N.newBuilding({ name: 'Exits', levels: N.stackLevels(1, 3000, () => 'Ground'), fileName: 'x.ifc', now: new Date('2026-12-23T12:00:00Z') });
  const open = async (bytes) => { const engine = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => engine.load(b))(bytes); return new IfcEditor(WebIFC, engine); };
  const ed = await open(new TextEncoder().encode(text));
  const w = (e) => new ModelWriter(e.W, e.api, e.mid);
  ok(X.readScenarios(w(ed)).length === 0, 'a file without the set reads as none');
  ed.modelChange(OPS.op((m) => { X.writeScenarios(m, list); return { id: null, ids: [] }; }), { label: 'scenarios' });
  const again = await open(ed.save());
  const back = X.readScenarios(w(again));
  ok(back.length === 2 && back[1].name === 'Event' && back[1].m2PerPerson === 2 && back[1].loads.m.n === 40, 'saved and opened again: both scenarios are there');
  ed.undo();
  ok(X.readScenarios(w(ed)).length === 0, 'one undo takes the change back');

  console.log('== the same building drawn in the app (browser-exit-widths.mjs opens this file)');
  {
    const PM = await import(path.join(APP, 'people-model.js'));
    const SL = await import(path.join(APP, 'model-slabs.js'));
    const { readLevels } = await import(path.join(APP, 'model-levels.js'));
    const house = await open(new TextEncoder().encode(N.newBuilding({ name: 'Exit widths', levels: N.stackLevels(1, 3000, () => 'Ground'), fileName: 'exit-widths.ifc', now: new Date('2026-12-23T12:00:00Z') })));
    const lv = OPS.snapshotModel(house).levels[0].guid;
    // center lines: a 10 × 6 m office and a 5 × 6 m meeting room above a 2 m corridor (inside, near 60 and 30 m²)
    const XM = 10100, W = 15200, C = 2100, H = 8200;
    const ring = [[0, 0], [W, 0], [W, H], [0, H]];
    const wall = (segs) => house.modelChange(OPS.drawWalls({ storey: lv, segs, typeKey: 'int-2x4' }));
    wall(ring.map((p, i) => ({ a: p, b: ring[(i + 1) % 4] })));
    wall([{ a: [0, C], b: [W, C] }]);
    wall([{ a: [XM, C], b: [XM, H] }]);
    const walls = OPS.snapshotModel(house).walls;
    const on = (f) => walls.find(f).guid;
    const west = on((x) => x.a[0] === 0 && x.b[0] === 0), east = on((x) => x.a[0] === W && x.b[0] === W), mid = on((x) => x.a[1] === C && x.b[1] === C);
    const place = (guid, offset, width) => house.modelChange(OPS.placeOpening({ wall: guid, typeKey: 'door-single', offset, width, face: 'left' }));
    place(west, H - 1100 - 450, 900); place(east, 1100 - 400, 800); place(mid, 5000, 900); place(mid, 12200, 900);
    house.modelChange(OPS.op((m) => { SL.syncDerived(m, readLevels(m)[0].id); return { id: null, ids: [] }; }));
    house.modelChange(OPS.op((m) => {
      for (const sp of SL.readDerived(m).spaces) SL.updateDerived(m, sp.guid, { name: sp.seed[1] < C ? 'Corridor' : sp.seed[0] < XM ? 'Office' : 'Meeting' });
      return { id: null, ids: [] };
    }));
    const rc = PM.roomCounts(house, { m2PerPerson: 10 });
    console.log('        ' + rc.map((r) => r.name + ' ' + r.area_m2 + ' m² → ' + r.count).join(', '));
    const meeting = rc.find((r) => /Meeting/.test(r.name));
    const res = PM.exitWidthCheck(house, { mmPerPerson: 25, scenarios: [{ name: 'Working day', m2PerPerson: 10, loads: {} }, { name: 'Event', m2PerPerson: 2, loads: { [meeting.id]: { room: meeting.name, n: 40 } } }] });
    const exits = (sc) => sc.rows.filter((r) => r.exit).map((r) => r.people + ' × 25 / ' + r.clear_mm + (r.ok ? ' OK' : ' short ' + r.short_mm)).join('; ');
    console.log('        ' + res.results.map((sc) => sc.name + ': ' + sc.people + ' people; ' + exits(sc)).join(' | '));
    const ev = res.results[1];
    ok(res.results[0].rows.every((r) => r.ok) && ev.rows.filter((r) => r.exit && !r.ok).length === 1 && ev.rows.find((r) => r.exit && !r.ok).clear_mm === 800, 'working day all OK; in Event one exit (the 800 mm one) is short');
    ok(rc.length === 3 && rc.find((r) => /Corridor/.test(r.name)).count === 0, 'three rooms, the corridor holds nobody');
    const SA = await import(path.join(APP, 'sim-agents.js'));
    const tool = SA.simTools({ ed: () => house }).find((x) => x.name === 'exit_width_check');
    const out = tool.run({ width_per_person_mm: 25, scenarios: [{ name: 'Event', m2_per_person: 2, people: { [meeting.id]: 40 } }] });
    const ex = out.scenarios[0].exits.find((x) => x.exit && !x.ok);
    ok(ex && ex.guid && ex.level === 'Ground' && ex.at.length === 2 && ex.needed_mm === ex.people * 25 && ex.clear_mm === 800 && out.findings.length >= 1 && out.scenarios[0].rooms.length === 3, 'exit_width_check: scenarios given by the caller, rooms, exits and findings');
    ok(X.readScenarios(w(house)).length === 0, 'and the check saved nothing in the file');
    let err = null;
    try { tool.run({ width_per_person_mm: 5 }); } catch (e) { err = e; }
    ok(err && err.code === 'not_found', 'with none saved and none given the tool says so');
    // MW.1491: occupancy per room
    const hall = [...PM.roomCounts(house)].find((r) => /Office/.test(r.name));
    const occ = (sc, o = {}) => PM.occupancyFor(house, { scenarios: [sc], mmPerPerson: 25, ...o }).results[0];
    const event = { name: 'Event', m2PerPerson: 2, loads: { [hall.id]: { room: hall.name, n: 69 }, [meeting.id]: { room: meeting.name, n: 40 } } };
    const limited = occ({ ...event, minM2PerPerson: 2 });
    const hr = limited.rows.find((r) => r.room === hall.id), mr = limited.rows.find((r) => r.room === meeting.id);
    const PI = await import(path.join(APP, 'people-sim.js'));
    const poly = PM.peopleScene(house).scene.rooms.find((r) => r.id === hall.id).poly;
    const inPoly = (p, q) => q.reduce((c, a, i) => { const b = q[(i + 1) % q.length]; return (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) ? !c : c; }, false);
    ok(hr.people === 69 && hr.area_m2 < 138 && hr.findings.includes('limit') && hr.allowed === Math.floor(hr.area_m2 / 2) && hr.limit_from.kind === 'scenario' && inPoly(hr.at, poly) && hr.number !== undefined, 'typed 2 m² per person: 69 in the office is a finding with a point inside the room');
    ok(!occ(event).findings.some((f) => f.kind === 'limit') && occ(event).rows.every((r) => r.limit_m2 === null), 'no figure typed and no pack: no limit finding');
    ok(mr.doors === 2 || mr.doors === 1, 'the meeting room has its doors');
    ok(mr.lets_out === Math.floor(mr.doors_mm / 25) && (mr.people > mr.lets_out) === mr.findings.includes('doors'), 'doors let out = door widths / 25 mm');
    const pack = { m2: 3, pack: 'Own pack', clause: '4.1' };
    const strict = occ({ ...event, minM2PerPerson: 2 }, { packLimit: pack }).rows.find((r) => r.room === hall.id), loose = occ({ ...event, minM2PerPerson: 4 }, { packLimit: pack }).rows.find((r) => r.room === hall.id);
    ok(strict.limit_m2 === 3 && strict.limit_from.kind === 'pack' && strict.limit_from.clause === '4.1' && loose.limit_m2 === 4 && loose.limit_from.kind === 'scenario', 'the stricter of the typed and the pack figure wins and the row says which');
    const EW = X;
    const L = { id: 'L', name: 'L room', level: 'g', levelName: 'G', poly: [[0, 0], [6000, 0], [6000, 1000], [1000, 1000], [1000, 6000], [0, 6000]] };
    const N1 = { id: 'N', name: 'No door', level: 'g', levelName: 'G', poly: rect(8000, 0, 12000, 4000) };
    const sc2 = PI.buildScene({ rooms: [L, N1], openings: [door('one', 3000, 0, 800, 'L')] });
    const o2 = EW.occupancyCheck(sc2, new Map([['L', { area_m2: 11 }], ['N', { area_m2: 16 }]]), { L: 40, N: 3 }, { mmPerPerson: 25 });
    ok(inPoly(o2.rows[0].at, L.poly), 'the point of an L-shaped room is inside it');
    ok(o2.rows[0].lets_out === 32 && o2.findings.some((f) => f.kind === 'doors' && f.lets === 32), 'one 800 mm door at 25 mm lets out 32 of 40');
    ok(o2.findings.filter((f) => f.room === 'N').length === 1 && o2.findings.find((f) => f.room === 'N').kind === 'nodoor', 'people in a room with no door');
    ok(EW.cleanScenarios([{ name: 'a', m2PerPerson: 2, minM2PerPerson: '' }])[0].minM2PerPerson === undefined && EW.cleanScenarios([{ name: 'a', m2PerPerson: 2, minM2PerPerson: 1.5 }])[0].minM2PerPerson === 1.5, 'the limit is kept with the scenario, empty = none');
    const OT = SA.simTools({ ed: () => house }).find((x) => x.name === 'occupancy_check');
    house.modelChange(OPS.op((m) => { X.writeScenarios(m, [{ name: 'Working day', m2PerPerson: 10, loads: {} }, { ...event, minM2PerPerson: 2 }]); return { id: null, ids: [] }; }));
    const got = OT.run({ scenario: 'event', width_per_person_mm: 25 });
    ok(got.scenario === 'Event' && got.findings.some((f) => f.kind === 'limit' && f.level === 'Ground' && f.levelId && f.at.length === 2 && f.atText) && got.rooms.length === 3, 'occupancy_check: the named scenario, rooms and findings');
    ok(OT.run({}).scenario === 'Working day' && OT.run({ storey: 'ground' }).rooms.length === 3, 'default the first scenario; a storey by name');
    let e1 = null, e2 = null;
    try { OT.run({ scenario: 'Nope' }); } catch (e) { e1 = e; }
    try { OT.run({ storey: 'Attic' }); } catch (e) { e2 = e; }
    ok(e1 && /Working day, Event/.test(e1.message) && e2 && /Ground/.test(e2.message), 'unknown scenario or level is refused naming those there are');
    house.undo();
    if (process.env.CC_WRITE_FIXTURE) { (await import('node:fs')).writeFileSync(process.env.CC_WRITE_FIXTURE, house.save()); console.log('        fixture written'); }
  }

  console.log(`\nexit widths: ${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}
