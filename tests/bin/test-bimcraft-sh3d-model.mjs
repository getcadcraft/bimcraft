/** MW.1346: a home design file opened as building elements. node bin/test-bimcraft-sh3d-model.mjs */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeHome, zipStored } from '../tools/bimcraft-test/sh3d-home-fixture.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const imp = (f) => import(path.join(APP, f));
const fs = await import('node:fs');

export async function run() {
  let bad = 0, good = 0;
  const ok = (c, label, got) => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + label + (c || got === undefined ? '' : '  got ' + JSON.stringify(got))); };
  const WebIFC = await imp('ifc/api.js');
  const { IfcModel } = await imp('ifc-model.js');
  const R = await imp('sh3d-read.js'), M = await imp('sh3d-model.js');
  const file = new File([makeHome()], 'TestHome.sh3d');

  console.log('== read');
  const home = await R.sh3dToModel(file);
  ok(home.levels.length === 2 && home.walls.length === 9 && home.pieces.length === 14, '2 levels, 9 walls, 14 pieces', [home.levels.length, home.walls.length, home.pieces.length]);
  const solids = await R.sh3dToSolids(file);
  ok(solids.facts.walls === 9 && solids.facts.rooms === 4 && solids.facts.pieces === 14, 'the solids reading is as before', solids.facts);
  let why = '';
  try { await R.sh3dToModel(new File([zipStored({ Home: 'x' })], 'old.sh3d')); } catch (e) { why = e.code; }
  ok(why === 'sh3d.err.nohome', 'a file with only the old Home entry is refused in its own words', why);

  console.log('== build');
  const t0 = Date.now();
  const out = await M.sh3dToIfc(home, { WebIFC, IfcModel, title: 'TestHome', debug: true });
  const c = out.report.counts;
  console.log('   ', Date.now() - t0, 'ms', JSON.stringify(c), JSON.stringify(out.report.issues.map((i) => i.key + ':' + i.n)));
  if (process.env.KEEP) fs.writeFileSync(process.env.KEEP, out.text);
  ok(c.storeys === 2 && c.walls === 9 && c.curved === 1 && c.sloped === 1, 'storeys, walls, curved, sloped', c);
  ok(c.doors === 3 && c.windows === 4 && c.rooms === 4 && c.furniture === 5 && c.lights === 2 && c.views === 3 && c.groups === 1 && c.dimensions === 1 && c.labels === 1, 'doors 3, windows 4, rooms 4, furniture 5, lights 2, views 3', c);

  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(new TextEncoder().encode(out.text), () => {}, { worker: false });
  const { IfcEditor } = await imp('ifc-edit.js');
  const { ModelWriter } = await imp('model-write.js');
  const { readLevels } = await imp('model-levels.js');
  const { readWalls, updateWall } = await imp('model-walls.js');
  const { readOpenings, updateOpening } = await imp('model-openings.js');
  const { readShape } = await imp('wall-shape.js');
  const { readViews } = await imp('views-bim.js');
  const { readTrueNorth } = await imp('views-model.js');
  const { readGroups } = await imp('model-groups.js');
  const { op } = await imp('model-ops.js');
  const { ids, val } = await imp('ifc-util.js');
  const ed = new IfcEditor(WebIFC, engine);
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const lv = readLevels(w).sort((a, b) => a.elevation - b.elevation);
  ok(lv.length === 2 && lv[0].elevation === 0 && Math.abs(lv[1].elevation - 2620) < 1 && lv[0].name === 'Ground', 'storeys at 0 and 2620', lv.map((l) => [l.name, l.elevation]));
  const walls = readWalls(w);
  const lens = walls.map((x) => Math.round(x.len)).sort((a, b) => a - b);
  ok(JSON.stringify(lens) === JSON.stringify([6000, 6000, 6000, 6000, 6000, 8000, 8000, 8000, 8378]), 'wall lengths, the curved one along its arc', lens);
  ok(walls.filter((x) => Math.abs(x.t - 200) < 0.5).length === 8 && walls.filter((x) => Math.abs(x.t - 100) < 0.5).length === 1, 'thicknesses', walls.map((x) => x.t));
  const curved = walls.find((x) => x.bulge);
  ok(curved && curved.bulge < 0, 'curved wall bows outward (south)', curved?.bulge);
  const sl = walls.map((x) => readShape(x)).filter((s) => s.profile?.top);
  ok(sl.length === 1 && sl[0].profile.top[0][1] === 2500 && sl[0].profile.top[1][1] === 3500, 'sloped top 2500 to 3500', sl.map((s) => s.profile.top));
  const ops = readOpenings(w);
  ok(ops.length === 7 && ops.every((o) => walls.some((x) => x.guid === o.wallGuid)) && ids(w.api, w.mid, 'IFCRELVOIDSELEMENT').length === 7, '7 openings hosted and cut', ops.length);
  const byName = (n) => ops.find((o) => String(val(w.api.GetLine(w.mid, o.id, false).Name)) === n);
  const front = byName('Front door'), innerDoor = byName('Inner door'), dbl = byName('Balcony double door');
  ok(front && Math.abs(front.offset - (2000 - 457.5)) < 2 && front.width === 915 && front.height === 2100, 'front door place and size', front && [front.offset, front.width, front.height]);
  // front door: wall runs east from x=0, sash hinged at the piece's left end, opening to plan -y = north = the wall's left
  ok(front && front.hand === 'a' && front.face === 'left', 'front door hinge end and swing side', front && [front.hand, front.face]);
  // the mirrored inner door, turned 90° clockwise: its local +x points south along the wall (which runs south), mirrored hinge is at the far end
  ok(innerDoor && innerDoor.hand === 'b', 'mirrored door hinge at the other end', innerDoor && [innerDoor.hand, innerDoor.face]);
  ok(dbl && dbl.typeKey === 'door-double', 'double door', dbl?.typeKey);
  const rooms = ids(w.api, w.mid, 'IFCSPACE').map((id) => {
    const l = w.api.GetLine(w.mid, id, false), q = w.readPset(id, 'Qto_SpaceBaseQuantities') || w.readPset(id, 'CadCraft_Room');
    let area = null;
    for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
      const r = w.api.GetLine(w.mid, rid, false);
      if (!(r.RelatedObjects || []).some((h) => h.value === id)) continue;
      const d = w.api.GetLine(w.mid, r.RelatingPropertyDefinition.value, false);
      for (const h of d.Quantities || []) { const p = w.api.GetLine(w.mid, h.value, false); if (val(p.Name) === 'NetFloorArea') area = Number(val(p.AreaValue)); }
    }
    return { name: String(val(l.LongName)), area };
  });
  // the file's own outlines (m²)
  const poly = (pts) => Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2) / 1e6;
  for (const r of home.rooms) {
    const got = rooms.find((x) => x.name === r.name), want = poly(r.poly);
    ok(got && Math.abs(got.area - want) / want < 0.01, 'room ' + r.name + ' area within 1 % of ' + want.toFixed(2), got?.area);
  }
  ok(rooms.length === 4, '4 rooms in all', rooms.map((r) => r.name));

  // furniture in place to 1 mm
  const placed = ids(w.api, w.mid, 'IFCFURNITURE').map((id) => { const l = w.api.GetLine(w.mid, id, false), m = w.api.GetWorldTransformMatrix(w.mid, l.ObjectPlacement.value); return { id, name: String(val(l.Name)), m: [m[12], m[13], m[14]], x: [m[0], m[1], m[2]] }; });
  ok(placed.length === 5, '5 furniture elements', placed.length);
  console.log('    placed', JSON.stringify(placed.map((p) => [p.name, p.m.map(Math.round), p.x.map((v) => Math.round(v * 100) / 100)])));
  ok(ids(w.api, w.mid, 'IFCLIGHTFIXTURE').length === 2, '2 light fixtures');
  const lamps = ids(w.api, w.mid, 'IFCLIGHTFIXTURE').map((id) => w.readPset(id, 'CadCraft_Light'));
  ok(lamps.length === 2 && lamps.map((l) => l.Lumens).sort((a, b) => a - b).join() === '800,1600', 'light power 0.5 → 800 lm, 1 → 1600 lm', lamps);
  const views = readViews(w.api, w.mid).views;
  ok(views.length === 3, '3 saved views', views.map((v) => v.name));
  const east = views.find((v) => v.name === 'From the east'), north = views.find((v) => v.name === 'From the north'), obs = views.find((v) => v.name === 'Observer');
  ok(east && east.dir[0] < -0.9 && Math.abs(east.pos[0] - 15) < 0.01, 'the east view looks west', east);
  ok(north && north.dir[1] < -0.9 && north.pos[1] > 8.9, 'the north view looks south', north);
  ok(obs && Math.abs(obs.pos[2] - 1.7) < 1e-6 && obs.dir[1] < -0.99, 'observer at eye height', obs);
  const tn = readTrueNorth(w, true).north;
  ok(Math.abs(tn[0] - 0.5) < 1e-4 && Math.abs(tn[1] - Math.cos(Math.PI / 6)) < 1e-4, 'north 30° clockwise from the plan top', tn);
  ok(readGroups(w).length === 1 && readGroups(w)[0].name === 'Corner set', 'the group');
  for (const [cls, n] of [['IFCWALL', 9], ['IFCDOOR', 3], ['IFCWINDOW', 4], ['IFCSPACE', 4], ['IFCFURNITURE', 5]]) ok(ids(w.api, w.mid, cls).length === n, cls + ' × ' + n + ' in the IFC', ids(w.api, w.mid, cls).length);

  console.log('== ordinary elements afterwards');
  const w1 = walls.find((x) => Math.round(x.len) === 8000);
  ed.modelChange(op((q) => { updateWall(q, w1.guid, { a: [w1.a[0], w1.a[1] + 300], b: [w1.b[0], w1.b[1] + 300] }); return { id: null, ids: [] }; }), { label: 'move' });
  ok(readWalls(new ModelWriter(ed.W, ed.api, ed.mid)).find((x) => x.guid === w1.guid).a[1] === w1.a[1] + 300, 'a wall moves');
  const o1 = readOpenings(new ModelWriter(ed.W, ed.api, ed.mid)).find((o) => o.kind === 'door');
  ed.modelChange(op((q) => { updateOpening(q, o1.guid, { width: 1000 }); return { id: null, ids: [] }; }), { label: 'width' });
  ok(readOpenings(new ModelWriter(ed.W, ed.api, ed.mid)).find((o) => o.guid === o1.guid).width === 1000, 'a door width changes');
  engine.close();
  console.log(`\n${good} ok, ${bad} failed`);
  return bad;
}
process.exit((await run()) ? 1 : 0);
