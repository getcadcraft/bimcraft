/* SPDX-License-Identifier: Apache-2.0 */
/**
 * energy-link-test.mjs — the loads of a linked model's rooms (energy-link.js), DOM-free on BimCraft's real IFC models:
 *   node bin/test-bimcraft.mjs --linkloads
 * Expected figures are the loads of the same file worked out as the open model, and the hand-worked room E1 (ops-energy.mjs).
 */
import path from 'node:path';
import fs from 'node:fs';
import { energyBuilding } from './ops-energy.mjs';

export async function linkLoadsMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : '')); };
  const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
  const imp = (f) => import(path.join(APP, f));
  const E = await imp('energy-bim.js'), D = await imp('daylight-bim.js'), EL = await imp('energy-link.js'), RS = await imp('room-loads-schedule.js'), N = await imp('new-model.js');
  const { ModelWriter } = await imp('model-write.js'), { IfcEditor } = await imp('ifc-edit.js'), AG = await imp('energy-agents.js');
  const open = async (data) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(typeof data === 'string' ? new TextEncoder().encode(data) : data); return new IfcEditor(WebIFC, eng); };
  const writer = (ed) => new ModelWriter(WebIFC, ed.api, ed.mid);
  const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
  const moved = [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 5000, 0, 0, 1];   // 30 degrees, 5 m
  const linkOf = async (id, name, data, m = I4) => { const ed = await open(data); return { id, name, m, w: writer(ed), ed }; };
  const direct = async (data, roomInputs = true) => {
    const ed = await open(data), g = D.gatherRooms(WebIFC, ed.api, ed.mid, { keep: true }), e = E.gatherEnergy(WebIFC, ed.api, ed.mid, g);
    return E.loads(e, E.uValues(WebIFC, ed.api, ed.mid, [...e.ids]), {}, { roomInputs: roomInputs ? E.readRoomInputs(writer(ed), e.rooms.map((r) => r.id)) : null });
  };
  const same = (a, b) => near(a.heat.total, b.heat.total) && near(a.annual, b.annual) && near(a.cool.total, b.cool.total) && near(a.floorArea, b.floorArea) && near(a.volume, b.volume);
  const t = (k, v) => (v ? k + ' ' + JSON.stringify(v) : k), fa = (mm2) => (mm2 / 1e6).toFixed(2);

  console.log('== a linked room against the same file worked out as the open model');
  const data = energyBuilding();
  const own = await direct(data);
  const link = await linkOf('link-1', 'house.ifc', data);
  const before = new TextDecoder().decode(link.ed.save()).replace(/FILE_NAME[\s\S]*?;/, '');
  ok(!EL.linkWorked(link), 'nothing is read before it is asked for');
  let steps = 0;
  await EL.workLink(link, { pause: () => Promise.resolve(), onProgress: () => steps++ });
  ok(EL.linkWorked(link) && steps === 1, 'read a room at a time, then kept');
  const [g] = EL.linkLoads([link], {});
  ok(g.rooms.length === 1 && same(g.rooms[0], own[0]) && near(g.rooms[0].heat.total, 755.2, 1e-4) && g.rooms[0].cool.solar === 0 && g.rooms[0].cool.at === null, 'E1 linked: heat 755.2 W, cooling as in its own model, no solar gain', [g.rooms[0]?.heat, g.rooms[0]?.cool]);
  ok(g.rooms[0].link === 'link-1' && g.rooms[0].linkName === 'house.ifc' && g.rooms[0].guid === own[0].guid && g.rooms[0].defaults === false, 'each row says its link and its room; every U comes from the file, so nothing is marked as default', g.rooms[0].defaults);
  const nou = await linkOf('link-9', 'nou.ifc', data.replace(/'Pset_WallCommon'/g, "'Pset_Other'"));
  const [gn] = EL.linkLoads([nou], {});
  ok(gn.rooms[0].defaults === true && gn.rooms[0].rows.some((p) => p.source === 'default') && same(gn.rooms[0], (await direct(data.replace(/'Pset_WallCommon'/g, "'Pset_Other'")))[0]), 'walls with no layers or U: default U-values, marked, the same as in their own model');
  const [gm] = EL.linkLoads([{ ...link, m: moved }], {});
  ok(same(gm.rooms[0], g.rooms[0]), 'moved 5 m and turned 30 degrees: the same figures');
  const [gp] = EL.linkLoads([link], { ti: 24 });
  ok(gp.rooms[0].heat.total > g.rooms[0].heat.total, 'the project inputs of the open model apply');

  console.log('== walls with layers, two links, a link without rooms');
  const lay = await linkOf('link-2', 'layers.ifc', energyBuilding({ layers: true }));
  const bare = await linkOf('link-3', 'empty.ifc', N.newBuilding({ name: 'Empty', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'e.ifc', now: new Date('2026-12-23T12:00:00Z') }));
  const two = EL.linkLoads([link, lay, bare], {});
  ok(two.length === 3 && two[0].rooms.length === 1 && two[1].rooms.length === 1 && two[2].rooms.length === 0 && two[2].total === 0, 'two links with rooms and one without', two.map((x) => x.rooms.length));
  ok(same(two[1].rooms[0], (await direct(energyBuilding({ layers: true })))[0]), 'layered walls: the same as in their own model');

  console.log('== values typed for a linked room: kept in the OPEN model');
  const host = await open(N.newBuilding({ name: 'Open', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'o.ifc', now: new Date('2026-12-23T12:00:00Z') }));
  const guid = g.rooms[0].guid;
  const n0 = host.changes.length;
  host.modelChange(EL.linkOverrideOp([{ link: 'link-1', guid, key: 'ti', value: '24' }, { link: 'link-1', guid, key: 'ach', value: 1 }]), { label: 'x' });
  let ov = EL.readOverrides(writer(host));
  ok(host.changes.length === n0 + 1 && ov['link-1|' + guid].ti === 24 && ov['link-1|' + guid].ach === 1, 'two values, one undo step', ov);
  const [go] = EL.linkLoads([link], {}, ov);
  ok(go.rooms[0].inputs.ti === 24 && go.rooms[0].over.ti === 24 && go.rooms[0].heat.total > g.rooms[0].heat.total, 'the load follows the typed value');
  const saved = new TextDecoder().decode(host.save());
  ok(/CadCraft_LinkRoomLoads/.test(saved) && new TextDecoder().decode(link.ed.save()).replace(/FILE_NAME[\s\S]*?;/, '') === before, 'kept in the open model; the linked model is unchanged');
  const re = await open(host.save());
  ok(EL.readOverrides(writer(re))['link-1|' + guid]?.ti === 24, 'read back from the saved file');
  for (const [key, value] of [['ti', 50], ['ach', -1], ['wLights', 51], ['nope', 1]]) {
    let e = null;
    try { host.modelChange(EL.linkOverrideOp([{ link: 'link-1', guid, key, value }]), { label: 'x' }); } catch (x) { e = x; }
    ok(!!e, 'refused: ' + key + ' ' + value);
  }
  ok(EL.lostOverrides(ov, ['link-1'], [g]).length === 0 && EL.lostOverrides(ov, [], []).length === 1 && EL.lostOverrides({ 'link-1|gone': { ti: 20 } }, ['link-1'], [g]).length === 1 && EL.lostOverrides(ov, ['link-1'], []).length === 0,
    'not found: the link is gone, or the room is; an unloaded link is not "not found"');
  host.modelChange(EL.linkOverrideOp([{ link: 'link-1', guid, key: 'ti', value: '' }]), { label: 'x' });
  ov = EL.readOverrides(writer(host));
  ok(ov['link-1|' + guid].ti === undefined && ov['link-1|' + guid].ach === 1, 'a blank box goes back for that input only');
  host.modelChange(EL.linkOverrideOp([{ link: 'link-1', guid, remove: true }]), { label: 'x' });
  ok(Object.keys(EL.readOverrides(writer(host))).length === 0, 'removed');

  console.log('== the schedule and the assistant');
  const project = { ...E.INPUTS };
  const L = [{ name: 'Room', level: 'Ground', areaMm2: 20e6, own: {}, linkName: 'house.ifc', linkId: 'link-1', guid }];
  const plain = RS.roomLoadsSchedule(own, { t, fmtArea: fa, linked: L, project });
  ok(plain.rows[1][9] === '-' && plain.total[0] === 'rl.total' && plain.total[9] === String(Math.round(own[0].heat.total)), 'without the loads (left out) the linked row shows a dash and the total counts this model only');
  ok(JSON.stringify(RS.roomLoadsSchedule(own, { t, fmtArea: fa, project })) === JSON.stringify(RS.roomLoadsSchedule(own, { t, fmtArea: fa, project, linked: [] })) && EL.linkLoads([], {}).length === 0, 'with no link loaded nothing changes');
  const withL = RS.roomLoadsSchedule(own, { t, fmtArea: fa, project, linked: [{ ...L[0], live: true, over: { ti: 24 }, loads: { heat: go.rooms[0].heat.total, cool: go.rooms[0].cool.total } }] });
  ok(withL.rows[1][9] === String(Math.round(go.rooms[0].heat.total)) && withL.rows[1][3] === '24' && withL.data[1].live && withL.data[1].over.join() === 'ti' && withL.total[9] === String(Math.round(own[0].heat.total + go.rooms[0].heat.total)) && withL.total[0].startsWith('rl.total.linked'),
    'with the loads: the row has them, the total includes them and says how much is from linked models', [withL.rows[1], withL.total]);
  console.log('== solar gain: the open model\'s sun on the link\'s own windows');
  const sun = { site: { lat: 51.5, lon: 0, north: [0, 1] }, month: 7, day: 21, tz: 0, g: 0.6, ground: 0.2, climate: null, altitudeKm: 0 };
  const ownEd = await open(data), og = D.gatherRooms(WebIFC, ownEd.api, ownEd.mid, { keep: true }), DS = await imp('daylight-bim-sky.js');
  const { site, ...so } = sun;
  const houseSun = DS.solarDay(og.rooms, og.prods, site, so).rooms[0].peak;
  const at = (m, s = sun) => EL.linkLoads([{ ...link, m }], {}, {}, { sun: s })[0];
  const s0 = at(I4).rooms[0];
  ok(houseSun > 100 && Math.abs(s0.cool.solar - houseSun) <= houseSun * 0.01 && near(s0.cool.total, g.rooms[0].cool.total + s0.cool.solar, 1e-6) && s0.sunAt.lat === 51.5 && at(I4).sun, 'the peak has the house\'s own solar part', [s0.cool.solar, houseSun]);
  const shifted = at([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5000, 3000, 0, 1]).rooms[0];
  ok(near(shifted.cool.solar, s0.cool.solar, 1e-6), 'moved: the same');
  const east = at([0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]).rooms[0], north = at([-1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]).rooms[0];
  ok(Math.abs(east.cool.solar - s0.cool.solar) > 1 && north.cool.solar < s0.cool.solar * 0.7 && near(east.heat.total, s0.heat.total) && near(north.heat.total, s0.heat.total), 'turned: the south window faces east, then north; heat loss unchanged', [s0.cool.solar, east.cool.solar, north.cool.solar]);
  const none = at(I4, null);
  ok(!none.sun && none.rooms[0].cool.solar === 0 && none.rooms[0].sunAt === null, 'no place: no sun, and said');
  const [gs] = EL.linkLoads([link], {}, EL.readOverrides(writer(host)), { sun });
  ok(near(gs.rooms[0].cool.solar, s0.cool.solar, 1e-6), 'with the overrides too');
  const sa = AG.roomLoadsAnswer(null, { linked: [at(I4)] });
  ok(sa.rooms[0].solar_gain_counted === true && sa.rooms[0].sun_place.latitude === 51.5, 'room_loads_get says the sun was counted and where');
  EL.pruneLinks([]);
  ok(!EL.linkWorked(link), 'a link that is gone: what was kept is dropped');
  await EL.workLink(link, { pause: () => Promise.resolve() });
  ok(EL.linkShell(link, g.rooms[0].id).surfaces.length >= 7, 'the link\'s shell is drawn from its own geometry');

  const a = AG.roomLoadsAnswer(null, { linked: two });
  ok(a.worked_out && a.rooms.length === 2 && a.rooms[0].link === 'house.ifc' && a.totals.of_which_linked_rooms === 2 && a.rooms[0].solar_gain_counted === false, 'room_loads_get lists the linked rooms with link set', a.totals);
  ok(AG.roomLoadsAnswer(null).worked_out === false, 'no link, nothing worked out: says so');

  console.log('\nlinked room loads: ' + good + ' passed, ' + bad + ' failed');
  return bad ? 1 : 0;
}
