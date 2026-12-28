/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft.mjs --fampoints` (MW.1657): families placed by several points. The geometry (bar, panel, flat and not),
 * the recipe (version, refusals, the released reader), placing, moving a point, mirror, copy, array, move to another level,
 * save and reopen, IFC4 and IFC2X3.
 */
import path from 'node:path';
import fs from 'node:fs';

export async function famPointsMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  const PTS = await import(path.join(APP, 'family-points.js'));
  const FM = await import(path.join(APP, 'family-model.js'));
  const FO = await import(path.join(APP, 'family-ops.js'));
  const N = await import(path.join(APP, 'new-model.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const OPS = await import(path.join(APP, 'model-ops.js'));
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail ? ' (' + detail + ')' : '')); };
  const near = (a, b, tol = 0.5) => Math.abs(a - b) <= tol;
  const refused = (fn) => { try { fn(); return ''; } catch (e) { return e.key || e.message || String(e); } };

  console.log('== geometry');
  {
    const bar = PTS.spanMesh([0, 0, 0], [3000, 0, 4000], { name: 'b', shape: 'rect', width: 100, height: 100, start: 0, end: 0, roll: 0, toward: 'x' });
    ok(bar.ok && near(PTS.meshVolume(bar.mesh), 100 * 100 * 5000, 1) && near(bar.length, 5000), 'a sloping 100 x 100 bar of 5 m has its volume, outward faces', String(bar.ok && PTS.meshVolume(bar.mesh)));
    const up = PTS.spanMesh([0, 0, 0], [0, 0, 3000], { name: 'b', shape: 'rect', width: 100, height: 200, start: 0, end: 0, roll: 0, toward: 'x' });
    const xs = up.mesh.points.map((p) => p[0]);
    ok(up.ok && near(Math.max(...xs), 100) && near(Math.min(...xs), -100), 'an upright bar turns its top (height 200) toward x', String(Math.max(...xs)));
    const rolled = PTS.spanMesh([0, 0, 0], [1000, 0, 0], { name: 'b', shape: 'rect', width: 100, height: 200, start: 100, end: -50, roll: 90, toward: 'x' });
    const zs = rolled.mesh.points.map((p) => p[2]), ex = rolled.mesh.points.map((p) => p[0]);
    ok(near(Math.max(...zs), 50) && near(Math.min(...ex), 100) && near(Math.max(...ex), 1050), 'roll 90 and end offsets (stops 100 short, runs 50 past)');
    const L = PTS.spanMesh([0, 0, 0], [0, 1000, 0], { name: 'b', shape: 'outline', profile: [[0, 0], [100, 0], [100, 20], [20, 20], [20, 100], [0, 100]], start: 0, end: 0, roll: 0, toward: 'x' });
    ok(L.ok && near(PTS.meshVolume(L.mesh), 3600 * 1000, 1), 'a concave outline extruded: volume', String(L.ok && PTS.meshVolume(L.mesh)));
    const Q = [[0, 0, 0], [2000, 0, 0], [2000, 0, 1000], [0, 0, 1000]];
    const flat = PTS.panelMesh(Q, { name: 'p', thickness: 20, side: 'front' });
    ok(flat.ok && !flat.split && near(flat.area, 2e6, 1) && near(PTS.meshVolume(flat.mesh), 4e7, 1) && flat.mesh.faces.length === 6, 'a flat panel 20 thick: one quad, area and volume', JSON.stringify([flat.area, flat.split]));
    const bent = PTS.panelMesh([Q[0], Q[1], [2000, 300, 1000], Q[3]], { name: 'p', thickness: 20, side: 'middle' });
    ok(bent.ok && !!bent.split && PTS.meshVolume(bent.mesh) > 3e7 && bent.mesh.faces.length === 8, 'four corners not flat: two triangles, split ' + bent.split);
    const open = (m) => { const e = new Map(); for (const t of m.tris) for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3]; e.set(a + '>' + b, (e.get(a + '>' + b) || 0) + 1); } return [...e].filter(([k]) => { const [a, b] = k.split('>'); return e.get(b + '>' + a) !== e.get(k); }).length; };
    ok([bar, up, rolled, L, flat, bent].every((r) => open(r.mesh) === 0), 'every mesh is closed (each edge met from both sides)');
    ok(PTS.panelMesh([[0, 0, 0], [1000, 0, 0], [2000, 0, 0]], { name: 'p', thickness: 20, side: 'front' }).error.key === 'fam.err.pts.line', 'corners on one line refused');
    ok(PTS.panelMesh([Q[0], Q[1], Q[3], Q[2]], { name: 'p', thickness: 20, side: 'front' }).error.key === 'fam.err.pts.cross', 'corners that cross over refused');
  }

  console.log('== recipe');
  const brace = { format: FM.FAMILY_FORMAT, version: 1, key: 'fam-brace000', name: 'Brace', kind: 'generic', host: 'none', params: [{ key: 'B', kind: 'length', value: 100 }],
    points: [{ name: 'Foot', at: [0, 0, 0] }, { name: 'Head', at: [3000, 0, 2000] }],
    solids: [{ id: 's1', op: 'span', from: 1, to: 2, shape: 'rect', width: 'B', height: 'B' }, { id: 's2', op: 'box', x0: 'p2.x - 50', y0: -50, z0: 'p2.z', x1: 'p2.x + 50', y1: 50, z1: 'p2.z + dist_1_2 / 100' }] };
  const panel = { format: FM.FAMILY_FORMAT, version: 1, key: 'fam-panel000', name: 'Panel', kind: 'generic', host: 'none', params: [],
    points: [0, 1, 2, 3].map((i) => ({ name: 'C' + (i + 1), at: [[0, 0, 0], [1200, 0, 0], [1200, 0, 900], [0, 0, 900]][i] })),
    solids: [{ id: 's1', op: 'panel', pts: [1, 2, 3, 4], thickness: 20, side: 'front' }] };
  const rb = FM.readFamily(brace), rp = FM.readFamily(panel);
  ok(rb.ok && rb.family.version === 5 && rp.ok && rp.family.version === 5, 'two point families read as version 5', JSON.stringify([rb.errors, rp.errors]));
  const again = FM.readFamily(JSON.parse(JSON.stringify(rb.family)));
  ok(again.ok && JSON.stringify(again.family) === JSON.stringify(rb.family), 'read, written and read again the same');
  const ev = FM.evaluateFamily(rb.family, {}, { points: [[0, 0, 0], [4000, 0, 3000]] });
  ok(ev.ok && ev.values['p2.x'] === 4000 && near(ev.values.dist_1_2, 5000) && near(ev.measure.length, 5000) && near(ev.solids.get('s2').box[5], 3050), 'formulas read p2.x and dist_1_2 from the element\'s points', JSON.stringify(ev.error || ev.values));
  ok(FM.evaluateFamily(rb.family, {}, { points: [[5, 5, 5], [5, 5, 5]] }).error?.key === 'fam.err.pts.same', 'coincident points refused in words');
  ok(!FM.readFamily({ ...brace, points: [brace.points[0]] }).ok && !FM.readFamily({ ...brace, points: [] }).ok, 'one point, or a bar with no points, refused');
  ok(!FM.readFamily({ ...brace, solids: [{ ...brace.solids[0], to: 3 }] }).ok, 'a bar to a point the family does not have refused');
  ok(!FM.readFamily({ ...brace, host: 'wall', kind: 'door', base: 'door-single' }).ok, 'a door cannot be placed by points');
  const sixty = { ...brace, params: Array.from({ length: 60 }, (_, i) => ({ key: 'N' + i, kind: 'number', value: i })), points: Array.from({ length: 12 }, (_, i) => ({ name: '', at: [i * 500, 0, i] })), solids: [brace.solids[0] && { ...brace.solids[0], width: 100, height: 100 }] };
  ok(FM.readFamily(sixty).ok, 'a family at the limit: 60 parameters and 12 points (point values do not count as parameters)', JSON.stringify(FM.readFamily(sixty).errors));
  {
    const old = await import(path.join(ROOT, 'public_html/assets/apps/bimcraft/0.15.1/family-model.js'));
    const r = old.readFamily(JSON.parse(JSON.stringify(rb.family)));
    ok(!r.ok && r.errors[0].key === 'fam.err.version' && r.errors[0].fill.v === '5', 'the released 0.15.1 reader refuses it in words', JSON.stringify(r.errors));
  }

  const open = async (bytes) => {
    const eng = await quiet(IfcModel.create)(WebIFC, null);
    await quiet((b) => eng.load(b))(bytes);
    const ed = new IfcEditor(WebIFC, eng);
    return { ed, eng, w: () => { const w = new ModelWriter(WebIFC, ed.api, ed.mid); FO.familyWriter(w); return w; } };
  };
  for (const schema of ['IFC4', 'IFC2X3']) {
    console.log('== in a model (' + schema + ')');
    const M = await open(schema === 'IFC2X3' ? fs.readFileSync(path.join(ROOT, 'tools/detailcraft-test/fixtures/ios-steel-ifc2x3.ifc')) : new TextEncoder().encode(N.newBuilding({ name: 'Pts', levels: N.stackLevels(3, 3000, (i) => 'Level ' + (i + 1)), fileName: 'p.ifc', now: new Date('2026-12-25T12:00:00Z') })));
    const was = schema === 'IFC2X3' ? (new TextDecoder().decode(fs.readFileSync(path.join(ROOT, 'tools/detailcraft-test/fixtures/ios-steel-ifc2x3.ifc'))).match(/IFCTRIANGULATED/g) || []).length : 0;
    const ed = M.ed, levels = OPS.snapshotModel(ed).levels, L1 = levels[0].guid;
    const els = () => FO.readPointElements(M.w());
    ed.modelChange(FO.saveFamily(rb.family)); ed.modelChange(FO.saveFamily(rp.family));
    ed.modelChange(FO.placeFamily({ storey: L1, family: rb.family.key, points: [[1000, 1000, 0], [4000, 1000, 3000]] }));
    let [e] = els();
    ok(els().length === 1 && near(e.points[1][0], 4000) && near(e.points[1][2], 3000) && near(e.measure.length, Math.hypot(3000, 3000)), 'placed by two points', JSON.stringify(e?.points));
    ed.modelChange(FO.setElementPoints(e.guid, [e.points[0], [1000, 5000, 3000]]));
    [e] = els();
    ok(near(e.points[1][1], 5000) && near(e.measure.length, 5000), 'the top point moved: it follows', JSON.stringify(e.points));
    ed.undo(); [e] = els();
    ok(near(e.points[1][0], 4000) && near(e.points[1][1], 1000), 'one Undo puts it back', JSON.stringify(e.points));
    ed.modelChange(FO.moveFamilyElement(e.guid, { rot: 90 })); [e] = els();
    ok(near(e.points[1][0], 1000) && near(e.points[1][1], 4000) && near(e.points[1][2], 3000), 'turned: the points turn with it', JSON.stringify(e.points));
    ok(refused(() => ed.modelChange(FO.setElementPoints(e.guid, [e.points[0], e.points[0]]))) === 'fam.err.pts.same', 'a point dragged onto another is refused');
    ed.modelChange(FO.placeFamily({ storey: L1, family: rp.family.key, points: [[0, 0, 0], [1200, 0, 0], [1200, 0, 900], [0, 0, 900]] }));
    const pan = els().find((x) => x.family === rp.family.key);
    ok(pan && near(pan.measure.area, 1.08e6, 1), 'a panel by four points has its area', JSON.stringify(pan?.measure));
    ed.modelChange(FO.setElementPoints(pan.guid, [[0, 0, 0], [1200, 0, 0], [1200, 250, 900], [0, 0, 900]]));
    ok(els().find((x) => x.guid === pan.guid).measure.area > 1.08e6, 'one corner out of flat: two triangles, no error');
    const bytes = ed.save ? ed.save() : M.eng.api.SaveModel(M.eng.mid);
    const R = await open(bytes instanceof Uint8Array ? bytes : new Uint8Array(await bytes));
    const after = FO.readPointElements(R.w());
    const brief = (list) => list.map((x) => x.points.map((p) => p.map(Math.round))).sort().join('|');
    ok(brief(after) === brief(els()), 'saved and reopened: the same points', brief(after));
    const gid = after.find((x) => x.family === rb.family.key);
    R.ed.modelChange(FO.setElementPoints(gid.guid, [gid.points[0], [gid.points[1][0] + 500, gid.points[1][1], gid.points[1][2]]]));
    ok(true, 'and drawn again after reopening');
    const text = new TextDecoder().decode(bytes instanceof Uint8Array ? bytes : new Uint8Array(await bytes));
    ok(schema === 'IFC4' ? /IFCTRIANGULATEDFACESET/.test(text) : /IFCFACETEDBREP/.test(text) && !/IFCTRIANGULATED/.test(text), 'written as ' + (schema === 'IFC4' ? 'a triangulated face set' : 'a faceted brep'));
    await famPointsCopies({ APP, OPS, FO, ed, w: M.w, levels, ok, near, key: rb.family.key });
  }
  console.log(bad ? bad + ' FAILED, ' + good + ' ok' : 'all ' + good + ' passed');
  return bad ? 1 : 0;
}
async function famPointsCopies({ APP, OPS, FO, ed, w, levels, ok, near, key }) {
  const X = await import(path.join(APP, 'model-xform.js'));
  const XF = await import(path.join(APP, 'xform.js'));
  const MM = await import(path.join(APP, 'model-modify.js'));
  const CL = await import(path.join(APP, 'copy-to-levels.js'));
  const DC = await import(path.join(APP, 'drawn-clip.js'));
  const CB = await import(path.join(APP, 'clipboard.js'));
  const RL = await import(path.join(APP, 'model-relevel.js'));
  const braces = () => FO.readPointElements(w()).filter((e) => e.family === key);
  const span = (e) => e.points[1].map((v, i) => Math.round(v - e.points[0][i])).join();
  const [b] = braces(), was = span(b);
  ok(MM.movables(w()).some((m) => m.kind === 'ptfam' && m.guid === b.guid), 'the modify tools see it');
  ed.modelChange(X.xformElements([b.guid], XF.translation(6000, 0), { copy: true }));
  ok(braces().length === 2 && braces().every((e) => span(e) === was) && braces().some((e) => near(e.points[0][0], b.points[0][0] + 6000)), 'Copy to the next bay keeps its span', JSON.stringify(braces().map((e) => e.points)));
  ed.undo();
  ed.modelChange(X.xformElements([b.guid], XF.reflection([0, 0], [0, 1000])));
  let [m] = braces();
  ok(near(m.points[0][0], -b.points[0][0]) && near(m.points[1][0], -b.points[1][0]) && near(m.points[1][2], b.points[1][2]) && m.flip, 'Mirror mirrors every point', JSON.stringify(m.points));
  ed.undo();
  ed.modelChange(MM.moveElements([{ guid: b.guid, dx: 100, dy: -50, dz: 200 }]));
  [m] = braces();
  ok(near(m.points[1][0], b.points[1][0] + 100) && near(m.points[1][1], b.points[1][1] - 50) && near(m.points[1][2], b.points[1][2] + 200), 'Move and raise carry every point', JSON.stringify(m.points));
  ed.undo();
  ed.modelChange(X.arrayElements([b.guid], [XF.translation(0, 5000), XF.translation(0, 10000)]));
  ok(braces().length === 3 && braces().every((e) => span(e) === was), 'Array: three, one span');
  ed.undo();
  ed.modelChange(CL.copyToLevels({ placed: [b.guid], levels: [levels[1].guid] }));
  ok(braces().length === 2 && braces().every((e) => span(e) === was) && new Set(braces().map((e) => e.storey)).size === 2, 'Copy to levels');
  ed.undo();
  const data = DC.collectDrawn(w(), { placed: [b.guid] }), clip = CB.drawnClip(data, {});
  ok(!!CB.validateDrawn(JSON.parse(JSON.stringify(data))) && clip.count === 1 && data.families.length === 1, 'clipboard data checks out');
  ed.modelChange(DC.pasteDrawn(CB.validateDrawn(data), { sameModel: true }));
  ok(braces().length === 2 && braces().every((e) => span(e) === was), 'paste beside the original', JSON.stringify(braces().map((e) => e.points)));
  ed.undo();
  ed.modelChange(RL.moveToLevel({ guids: [b.guid], level: levels[1].guid }));
  [m] = braces();
  ok(span(m) === was && m.storey !== b.storey, 'moved to another level with its points', JSON.stringify(m.points));
  ed.undo();
  void OPS;
}
