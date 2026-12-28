/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft.mjs --famvoid` (MW.1647): a solid marked Void cuts the host. A round window and an arched door cut their
 * own outline out of a wall (areas, plan gap, section, refusals), a recessed light cuts the floor and the roof it is on (volume,
 * move, undo), and the file saved and opened again reads the same.
 */
import path from 'node:path';

export async function famVoidMode({ APP, WebIFC, IfcModel, quiet }) {
  const imp = (f) => import(path.join(APP, f));
  const [FM, FE, FO, OPS, N, MW, ED, MO, OH, MF, CM] = await Promise.all(['family-model.js', 'family-edit.js', 'family-ops.js', 'model-ops.js', 'new-model.js', 'model-write.js', 'ifc-edit.js', 'model-openings.js', 'opening-heads.js', 'model-floors.js', 'cutters-model.js'].map(imp));
  const manifold = await (await import(path.join(APP, '../../../vendor/manifold-3d/current/manifold.js'))).default(); manifold.setup();
  let bad = 0;
  const ok = (cond, label, detail = '') => { if (!cond) bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + detail + ')' : '')); };
  const near = (a, b, tol, label) => ok(Math.abs(a - b) <= tol, label + ' = ' + Math.round(a * 1000) / 1000, 'want ' + b);
  const refused = (fn) => { try { fn(); return ''; } catch (e) { return e.key || e.message || String(e); } };
  const open = async (bytes) => {
    const eng = await quiet(IfcModel.create)(WebIFC, null, { manifold });
    await quiet((b) => eng.load(b))(bytes);
    const ed = new ED.IfcEditor(WebIFC, eng);
    return { ed, w: () => { const w = new MW.ModelWriter(WebIFC, ed.api, ed.mid); FO.familyWriter(w); return w; } };
  };
  const { ed, w } = await open(new TextEncoder().encode(N.newBuilding({ name: 'Void', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'v.ifc', now: new Date('2026-12-25T12:00:00Z') })));
  const [L1, L2] = OPS.snapshotModel(ed).levels.map((l) => l.guid);
  ed.modelChange(OPS.drawWalls({ storey: L1, segs: [{ a: [0, 0], b: [8000, 0] }], typeKey: 'ext-2x6', height: 3000 }));
  const wall = () => OPS.snapshotModel(ed).walls[0];
  const qto = (guid, set, name) => { const x = w(); const id = x.byGuidAny(guid); return MWq(x, id, set, name); };
  const MWq = (x, id, set, name) => { for (const d of x.defs(id)) { const l = x.api.GetLine(x.mid, d.def, false); if (l?.Name?.value !== set) continue; for (const h of l.Quantities || []) { const q = x.api.GetLine(x.mid, h.value, false); if (q.Name.value === name) return Number((q.AreaValue ?? q.VolumeValue ?? q.LengthValue).value); } } return null; };
  const netSide = () => qto(wall().guid, 'Qto_WallBaseQuantities', 'NetSideArea');
  const wallVol = () => CM.volumeOf(w(), w().byGuidAny(wall().guid));

  const recipe = (key) => JSON.parse(JSON.stringify(FM.familyFor(w(), key)));
  const save = (fam) => ed.modelChange(FO.saveFamily(fam), { label: fam.name, verb: 'Saved' });

  // ------------------------------------------------------------------------------------------- recipe
  const k = ed.modelChange(FO.newFamily({ name: 'Round window', kind: 'window', host: 'wall', base: 'win-fixed' }), { label: 'x', verb: 'Made' }).key;
  const rw = recipe(k);
  ok(rw.version === 1, 'a family without a void stays version ' + rw.version);
  rw.params.find((p) => p.key === 'Width').value = 1300; rw.params.find((p) => p.key === 'Height').value = 1300;
  rw.params.push({ key: 'Diameter', kind: 'length', value: 900, instance: true });
  rw.solids = [{ id: 's1', op: 'sweep', path: [['(Width / 2)', '-40', '(Height / 2)'], ['(Width / 2)', '40', '(Height / 2)']], radius: '30', style: 'frame' },
    { id: 'v1', op: 'sweep', void: true, path: [['(Width / 2)', '(-WallThickness)', '(Height / 2)'], ['(Width / 2)', 'WallThickness', '(Height / 2)']], radius: '(Diameter / 2)', style: 'solid' }];
  rw.booleans = [];
  const r1 = FM.readFamily(rw);
  ok(r1.ok && r1.family.version === 4, 'a family with a void is version 4', JSON.stringify(r1.errors));
  const ev = FM.evaluateFamily(r1.family, {}, { wallThickness: 140 });
  ok(ev.ok && ev.voids.size === 1 && !ev.solids.has('v1') && ev.roots.length === 1, 'the void is not in the body, bounds or plan');
  ok(!FM.readFamily({ ...rw, booleans: [{ id: 'b1', op: 'union', a: 's1', b: 'v1' }] }).ok, 'a void in a Boolean is refused');
  ok(!FM.readFamily({ ...rw, solids: [rw.solids[1]] }).ok, 'a family of only voids is refused');
  ok(FE.setSolid(r1.family, 's1', { void: false }).ok, 'the Void tick can be set off');

  // ------------------------------------------------------------------------------------------- round window
  save(r1.family);
  const area0 = netSide(), vol0 = wallVol(), t = wall().t;
  ed.modelChange(OPS.placeOpening({ wall: wall().guid, family: k, offset: 1000, width: 1300, height: 1300, sill: 900 }));
  const win = () => MO.readOpenings(w()).find((o) => o.family === k);
  ok(win()?.head?.kind === 'outline', 'the window reads an outline head');
  near((area0 - netSide()) / (Math.PI * 0.45 ** 2), 1, 0.01, 'wall net side area less by the circle (ratio)');
  near((vol0 - wallVol()) / (Math.PI * 0.45 ** 2 * t / 1000), 1, 0.02, 'wall volume less by the round hole (ratio)');
  near(qto(win().guid, 'Qto_WindowBaseQuantities', 'Area'), 1.69, 1e-6, 'window Area stays width x height');
  const gap = () => OH.atCut(win(), 900 + 650);
  near(gap().width, 900, 1, 'plan gap at the middle of the hole');
  near(gap().offset, 1000 + 200, 1, 'plan gap starts');
  near(OH.atCut(win(), 900 + 650 + 270).width, 2 * Math.sqrt(450 ** 2 - 270 ** 2), 1, 'plan gap higher up is the chord');
  ok(OH.atCut(win(), 950) === null, 'below the hole the plan has no gap');
  ed.modelChange(FO.setFamilyInstance([win().guid], { Diameter: 1200 }));
  near(gap().width, 1200, 1, 'the hole follows the instance diameter');
  near((area0 - netSide()) / (Math.PI * 0.6 ** 2), 1, 0.01, 'and the wall area with it (ratio)');
  ok(refused(() => ed.modelChange(FO.setFamilyInstance([win().guid], { Diameter: 4000 }))) === 'fam.err.void.fit', 'a hole past the wall is refused', '');
  ok(Math.abs(gap().width - 1200) < 1, 'and nothing changed');

  // ------------------------------------------------------------------------------------------- arched door
  const kd = ed.modelChange(FO.newFamily({ name: 'Arched door', kind: 'door', host: 'wall', base: 'door-single' }), { label: 'x', verb: 'Made' }).key;
  const ad = recipe(kd);
  ad.params.find((p) => p.key === 'Width').value = 1000; ad.params.find((p) => p.key === 'Height').value = 2100;
  ad.solids.push({ id: 'v1', op: 'extrude', void: true, plane: 'xz', at: '(-WallThickness)', depth: '(2 * WallThickness)', profile: [['0', '0'], ['Width', '0'], ['Width', '(Height - Width / 2)', 1], ['0', '(Height - Width / 2)']], style: 'solid' });
  save(ad);
  const a1 = netSide();
  ed.modelChange(OPS.placeOpening({ wall: wall().guid, family: kd, offset: 4000, width: 1000, height: 2100, sill: 0 }));
  const door = () => MO.readOpenings(w()).find((o) => o.family === kd);
  const arched = 1.0 * 1.6 + Math.PI * 0.25 / 2;
  near((a1 - netSide()) / arched, 1, 0.01, 'arched door takes its own area off the wall (ratio)');
  near(qto(door().guid, 'Qto_DoorBaseQuantities', 'Area'), 2.1, 1e-6, 'door Area stays width x height');
  near(OH.headSpanAt(door().head, 1000, 2100, 500)[1], 2100, 1, 'the arch reaches the top in the middle');
  ok(refused(() => { const bad2 = recipe(kd); bad2.solids.find((s) => s.id === 'v1').depth = '10'; save(bad2); }) === 'fam.err.void.through', 'a void that does not pass through is refused');
  ok(refused(() => { const two = recipe(kd); two.solids.push({ ...two.solids.find((s) => s.id === 'v1'), id: 'v2' }); save(two); }) === 'fam.err.void.count', 'two voids in a door are refused');
  ok(refused(() => { const odd = recipe(kd); odd.solids.find((s) => s.id === 'v1').profile = [['0', '0'], ['1000', '0'], ['1000', '2000'], ['700', '2000'], ['700', '500'], ['300', '500'], ['300', '2000'], ['0', '2000']]; save(odd); }) === 'fam.err.void.outline', 'an outline crossed four times is refused');

  // ------------------------------------------------------------------------------------------- recessed light in a floor and a roof
  const kl = ed.modelChange(FO.newFamily({ name: 'Recessed light', kind: 'fixture', host: 'none', base: '' }), { label: 'x', verb: 'Made' }).key;
  const lt = recipe(kl);
  lt.solids = [{ id: 's1', op: 'box', x0: '-100', y0: '-100', z0: '0', x1: '100', y1: '100', z1: '20', style: 'metal' },
    { id: 'v1', op: 'box', void: true, x0: '-150', y0: '-150', z0: '-80', x1: '150', y1: '150', z1: '80', style: 'solid' }];
  lt.booleans = [];
  save(lt);
  ed.modelChange(MF.placeDrawnFloor({ storey: L2, points: [[0, 1000], [6000, 1000], [6000, 6000], [0, 6000]], kind: 'concrete', thickness: 200 }));
  const slab = () => { const x = w(); return CM.candidatesOf(x).find((c) => c.kind !== 'wall' && c.kind !== 'mass'); };
  const sv = () => CM.volumeOf(w(), slab().id);
  const v0 = sv(), cut = 0.3 * 0.3 * 0.08;   // z -80..80 about the face: 80 mm of it is inside the slab
  ed.modelChange(FO.placeFamily({ storey: L2, family: kl, x: 2000, y: 3000, hosting: { mode: 'face', hostGuid: slab().guid, height: -200 } }));
  const light = () => FO.readFamilyElements(w()).find((e) => e.family === kl);
  const cutters = () => CM.readCutters(w()).filter((c) => c.derived);
  ok(cutters().length === 1 && cutters()[0].openings.length === 1, 'the light has one cut on its host', JSON.stringify({ n: cutters().length, z: light()?.z }));
  near((v0 - sv()) / cut, 1, 0.02, 'floor volume drops by the void (ratio)');
  const at = () => { const c = cutters()[0]; return c.mesh.flat().reduce((m, p) => Math.min(m, p[0]), Infinity); };
  near(at(), 1850, 1, 'the cut is where the light is');
  ed.modelChange(FO.moveFamilyElement(light().guid, { x: 4000 }));
  near(at(), 3850, 1, 'moving the light moves the cut');
  near((v0 - sv()) / cut, 1, 0.02, 'still one hole (ratio)');
  ed.undo();
  near(at(), 1850, 1, 'undo once: the cut is back');
  near((v0 - sv()) / cut, 1, 0.02, 'volume after undo (ratio)');
  // saved and opened again
  const bytes = ed.save();
  const text = new TextDecoder().decode(bytes);
  ok(/IFCOPENINGELEMENT/.test(text) && /IFCRELFILLSELEMENT/.test(text) && /IFCINDEXEDPOLYCURVE|IFCARBITRARYCLOSEDPROFILEDEF/.test(text), 'the file has the openings');
  const b = await open(bytes);
  const reread = MO.readOpenings(b.w());
  ok(reread.filter((o) => o.head?.kind === 'outline').length === 2, 'reopened: both outlines read');
  near(CM.volumeOf(b.w(), slab().id) / sv(), 1, 0.001, 'reopened: the floor is cut the same (ratio)');
  ed.modelChange(FO.removeFamilyElements([light().guid]));
  ok(cutters().length === 0, 'removing the light removes its cut');
  near(sv() / v0, 1, 0.001, 'and the floor is whole again (ratio)');
  // a roof plane and a wall face are hosts too
  const RP = await imp('res-roofplane.js');
  ed.modelChange(RP.placeRoofPlane({ level: L2, points: [[10000, 0], [16000, 0], [16000, 4000], [10000, 4000]], pitch: 20, base: 3000 }));
  for (const [host, opts, label] of [['roof', { mode: 'face', height: 9000 }, 'roof'], ['wall', { mode: 'vertical', height: 1200 }, 'wall face']]) {
    const c = CM.candidatesOf(w()).find((x) => x.kind === host);
    const before = CM.volumeOf(w(), c.id);
    const fam = recipe(kl); fam.solids[1] = { id: 'v1', op: 'box', void: true, x0: '-150', y0: '-150', z0: '-150', x1: '150', y1: '150', z1: '150', style: 'solid' }; save(fam);
    ed.modelChange(FO.placeFamily({ storey: host === 'roof' ? L2 : L1, family: kl, x: host === 'roof' ? 12000 : 7000, y: host === 'roof' ? 2000 : 0, hosting: { ...opts, hostGuid: c.guid } }));
    const took = before - CM.volumeOf(w(), c.id);
    ok(took > 0.002, label + ': the host is cut (' + Math.round(took * 1e5) / 1e5 + ' m3)', JSON.stringify(FO.readFamilyElements(w()).map((e) => [e.x, e.y, e.z, e.host?.kind])));
    ed.modelChange(FO.removeFamilyElements([FO.readFamilyElements(w()).find((e) => e.family === kl).guid]));
    near(CM.volumeOf(w(), c.id) / before, 1, 0.001, label + ': whole again (ratio)');
  }
  console.log(bad ? bad + ' failed' : 'all passed');
  return bad ? 1 : 0;
}
