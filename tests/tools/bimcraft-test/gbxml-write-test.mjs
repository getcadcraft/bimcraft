/* SPDX-License-Identifier: Apache-2.0 */
/**
 * gbxml-write-test.mjs — MW.1360: the gbXML writer (gbxml-write.js) on the acceptance building: two storeys, six rooms, outside walls with
 * eight windows and two doors, a roof and a slab on the ground. The file is read back with the small reader below.
 *   node bin/test-bimcraft.mjs --gbxmlout [--keep file.xml] [--ifc file.ifc]
 */
import path from 'node:path';
import fs from 'node:fs';


/** Rooms 4000 × 5000 × 2700, three in a row on two storeys; outer walls 300, partitions 200, slabs 300. Plain STEP, IFC4, millimetres. */
export function gbxmlBuilding({ wide = false } = {}) {
  // wide: the upper storey has one room over the second and third ground rooms (a floor and a wall facing two rooms)
  const L = [];
  let n = 0, g = 0;
  const add = (s) => { L.push('#' + (++n) + '=' + s + ';'); return '#' + n; };
  const guid = () => "'" + '3' + String(++g).padStart(20, '0') + "$'";   // $ is a legal GlobalId character and not a legal XML id one
  const person = add("IFCPERSON($,$,'',$,$,$,$,$)"), org = add("IFCORGANIZATION($,'Test',$,$,$)"), po = add(`IFCPERSONANDORGANIZATION(${person},${org},$)`);
  const app = add(`IFCAPPLICATION(${org},'1','Test','Test')`), own = add(`IFCOWNERHISTORY(${po},${app},$,.ADDED.,$,$,$,0)`);
  const unit = add('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)'), units = add(`IFCUNITASSIGNMENT((${unit}))`);
  const pt = (x, y, z) => add(`IFCCARTESIANPOINT((${x}.,${y}.,${z}.))`);
  const ax = add(`IFCAXIS2PLACEMENT3D(${pt(0, 0, 0)},$,$)`);
  const ctx = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${ax},$)`);
  const body = add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
  const proj = add(`IFCPROJECT(${guid()},${own},'gbXML test',$,$,$,$,(${ctx}),${units})`);
  const lp0 = add(`IFCLOCALPLACEMENT($,${ax})`);
  const site = add(`IFCSITE(${guid()},${own},'Site',$,$,${lp0},$,$,.ELEMENT.,(51,30,0),(0,0,0),20000.,$,$)`);
  const bld = add(`IFCBUILDING(${guid()},${own},'Test building',$,'Office',${lp0},$,$,.ELEMENT.,$,$,$)`);
  const levels = [['Ground', 0], ['First', 3000]].map(([name, z]) => ({ z, id: add(`IFCBUILDINGSTOREY(${guid()},${own},'${name}',$,$,${lp0},$,$,.ELEMENT.,${z}.)`), rooms: [], things: [] }));
  add(`IFCRELAGGREGATES(${guid()},${own},$,$,${proj},(${site}))`); add(`IFCRELAGGREGATES(${guid()},${own},$,$,${site},(${bld}))`); add(`IFCRELAGGREGATES(${guid()},${own},$,$,${bld},(${levels.map((l) => l.id).join(',')}))`);
  const zdir = add('IFCDIRECTION((0.,0.,1.))');
  const box = (x0, y0, z0, x1, y1, z1) => {
    const c = add(`IFCCARTESIANPOINT((${(x0 + x1) / 2}.,${(y0 + y1) / 2}.))`), p2 = add(`IFCAXIS2PLACEMENT2D(${c},$)`);
    const prof = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${p2},${x1 - x0}.,${y1 - y0}.)`);
    const solid = add(`IFCEXTRUDEDAREASOLID(${prof},${add(`IFCAXIS2PLACEMENT3D(${pt(0, 0, z0)},$,$)`)},${zdir},${z1 - z0}.)`);
    return add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${add(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${solid}))`)}))`);
  };
  const lp = () => add(`IFCLOCALPLACEMENT(${lp0},${ax})`);
  const walls = [], intWalls = [], windows = [], doors = [], slabs = [];
  const wall = (lv, name, b) => { const w = add(`IFCWALL(${guid()},${own},'${name}',$,$,${lp()},${box(...b)},'${name}',.STANDARD.)`); lv.things.push(w); (name.startsWith('Partition') ? intWalls : walls).push(w); return w; };
  const hole = (lv, host, cls, name, b, o, list, h, w) => {
    const opening = add(`IFCOPENINGELEMENT(${guid()},${own},'Opening',$,$,${lp()},${box(...o)},$,.OPENING.)`);
    add(`IFCRELVOIDSELEMENT(${guid()},${own},$,$,${host},${opening})`);
    const tail = cls === 'IFCWINDOW' ? `${h}.,${w}.,.WINDOW.,$,$` : `${h}.,${w}.,.DOOR.,$,$`;
    const el = add(`${cls}(${guid()},${own},'${name}',$,$,${lp()},${box(...b)},'${name}',${tail})`);
    add(`IFCRELFILLSELEMENT(${guid()},${own},$,$,${opening},${el})`);
    lv.things.push(el); list.push(el);
  };
  let room = 0;
  levels.forEach((lv, li) => {
    const z = lv.z, top = z + 2700;
    for (let i = 0; i < (wide && li ? 2 : 3); i++) {
      const x = i * 4200;
      const sp = add(`IFCSPACE(${guid()},${own},'${li + 1}0${i + 1}',$,$,${lp()},${box(x, 0, z, x + (wide && li && i === 1 ? 8200 : 4000), 5000, top)},'Room ${++room}',.ELEMENT.,.INTERNAL.,$)`);
      lv.rooms.push(sp);
    }
    add(`IFCRELAGGREGATES(${guid()},${own},$,$,${lv.id},(${lv.rooms.join(',')}))`);
    const s = wall(lv, `South ${li}`, [-300, -300, z, 12700, 0, top]), nn = wall(lv, `North ${li}`, [-300, 5000, z, 12700, 5300, top]);
    const w = wall(lv, `West ${li}`, [-300, 0, z, 0, 5000, top]), e = wall(lv, `East ${li}`, [12400, 0, z, 12700, 5000, top]);
    wall(lv, `Partition ${li}a`, [4000, 0, z, 4200, 5000, top]); if (!(wide && li)) wall(lv, `Partition ${li}b`, [8200, 0, z, 8400, 5000, top]);
    // eight windows: three on the south of each storey, one on the north of each; two doors on the north of the ground floor
    for (let i = 0; i < 3; i++) { const x = i * 4200 + 1000; hole(lv, s, 'IFCWINDOW', `Window S${li}${i}`, [x, -200, z + 900, x + 1500, -100, z + 2100], [x, -350, z + 900, x + 1500, 50, z + 2100], windows, 1200, 1500); }
    hole(lv, nn, 'IFCWINDOW', `Window N${li}`, [1000, 5100, z + 900, 2500, 5200, z + 2100], [1000, 4950, z + 900, 2500, 5350, z + 2100], windows, 1200, 1500);
    if (li === 0) for (const x of [5200, 9400]) hole(lv, nn, 'IFCDOOR', `Door ${x}`, [x, 5100, z, x + 1000, 5160, z + 2100], [x, 4950, z, x + 1000, 5350, z + 2100], doors, 2100, 1000);
    void w; void e;
  });
  const slab = (lv, name, b, type) => { const s = add(`IFCSLAB(${guid()},${own},'${name}',$,$,${lp()},${box(...b)},'${name}',.${type}.)`); lv.things.push(s); slabs.push(s); return s; };
  const ground = slab(levels[0], 'Ground slab', [-300, -300, -300, 12700, 5300, 0], 'FLOOR');
  const middle = slab(levels[1], 'First floor', [-300, -300, 2700, 12700, 5300, 3000], 'FLOOR');
  const roof = slab(levels[1], 'Roof', [-300, -300, 5700, 12700, 5300, 6000], 'ROOF');
  const pset = (name, type, rows) => add(`IFCPROPERTYSET(${guid()},${own},'${name}',$,(${rows.map(([k, v]) => add(`IFCPROPERTYSINGLEVALUE('${k}',$,${type}(${v}),$)`)).join(',')}))`);
  const rel = (objs, ps) => add(`IFCRELDEFINESBYPROPERTIES(${guid()},${own},$,$,(${objs.join(',')}),${ps})`);
  // outside walls: layers; partitions: nothing (counted as without thermal values); slabs and windows: a U-value; doors: nothing
  const mat = (nm) => add(`IFCMATERIAL('${nm}',$,$)`);
  const ly = (m, d) => add(`IFCMATERIALLAYER(${m},${d},$,$,$,$,$)`);
  const brick = mat('Brick'), set = add(`IFCMATERIALLAYERSET((${ly(brick, '102.5')},${ly(mat('Mineral wool'), '100.')},${ly(mat('Gypsum plaster'), '13.')}),'Cavity wall',$)`);
  add(`IFCRELASSOCIATESMATERIAL(${guid()},${own},$,$,(${walls.join(',')}),${add(`IFCMATERIALLAYERSETUSAGE(${set},.AXIS2.,.POSITIVE.,0.,$)`)})`);
  add(`IFCMATERIALPROPERTIES('Pset_MaterialCommon',$,(${add("IFCPROPERTYSINGLEVALUE('MassDensity',$,IFCMASSDENSITYMEASURE(1900.),$)")}),${brick})`);
  rel(slabs, pset('Pset_SlabCommon', 'IFCTHERMALTRANSMITTANCEMEASURE', [['ThermalTransmittance', '0.25']]));
  rel(windows, pset('Pset_WindowCommon', 'IFCTHERMALTRANSMITTANCEMEASURE', [['ThermalTransmittance', '1.4']]));
  rel(windows, pset('Pset_DoorWindowGlazingType', 'IFCNORMALISEDRATIOMEASURE', [['SolarHeatGainTransmittance', '0.6'], ['VisibleLightTransmittance', '0.7']]));
  for (const lv of levels) add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},${own},$,$,(${lv.things.join(',')}),${lv.id})`);
  void ground; void middle; void roof; void intWalls; void doors;
  return 'ISO-10303-21;\nHEADER;FILE_DESCRIPTION((\'ViewDefinition [ReferenceView]\'),\'2;1\');FILE_NAME(\'g.ifc\',\'2026-12-22T12:00:00\',(\'\'),(\'\'),\'test\',\'test\',\'\');FILE_SCHEMA((\'IFC4\'));ENDSEC;\nDATA;\n' + L.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
}

// ------------------------------------------------------------------ the small reader
export function readBack(parseXml, text) {
  const root = parseXml(text);
  const all = [];
  const walk = (n) => { all.push(n); n.children.forEach(walk); };
  walk(root);
  const by = (tag, from = all) => from.filter((n) => n.tag === tag);
  const kid = (n, tag) => n.children.find((c) => c.tag === tag);
  const loop = (n) => kid(n, 'PolyLoop').children.map((p) => p.children.map((c) => Number(c.text)));
  return { root, all, by, kid, loop };
}
const newell = (P) => { const n = [0, 0, 0]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } return n; };
export function checkFile(parseXml, text, ok) {
  const R = readBack(parseXml, text), { all, by, kid, loop } = R;
  ok(R.root.tag === 'gbXML' && R.root.attrs.version === '6.01' && R.root.attrs.lengthUnit === 'Meters' && R.root.attrs.xmlns === 'http://www.gbxml.org/schema', 'the root: gbXML 6.01, SI units, the namespace');
  const idList = all.map((n) => n.attrs.id).filter(Boolean), idSet = new Set(idList);
  ok(idList.length === idSet.size && idList.every((i) => /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(i)), 'every id is unique and a legal XML id (' + idList.length + ')');
  const refs = all.flatMap((n) => Object.entries(n.attrs).filter(([k]) => /IdRef$|^programId$|^personId$/.test(k)).map(([, v]) => v));
  const lost = refs.filter((r) => !idSet.has(r));
  ok(refs.length > 0 && !lost.length, 'every idRef resolves (' + refs.length + ')', lost.slice(0, 3).join(' '));
  let flat = 0, loops = 0;
  for (const n of by('PolyLoop')) {
    const P = n.children.map((p) => p.children.map((c) => Number(c.text))), v = newell(P), l = Math.hypot(...v);
    loops++;
    const c = P.reduce((s, p) => s.map((x, k) => x + p[k] / P.length), [0, 0, 0]);
    if (!(l > 1e-6) || P.some((p) => Math.abs(((p[0] - c[0]) * v[0] + (p[1] - c[1]) * v[1] + (p[2] - c[2]) * v[2]) / l) > 0.001)) flat++;
  }
  ok(loops > 0 && flat === 0, 'every PolyLoop is flat to 1 mm (' + loops + ')', flat + ' not');
  // closed shells: the loops' signed volume is positive (outward) and equals the space's volume
  let shells = 0;
  for (const s of by('Space')) {
    const closed = kid(kid(s, 'ShellGeometry'), 'ClosedShell');
    let vol = 0;
    for (const l of closed.children) { const P = l.children.map((p) => p.children.map((c) => Number(c.text))), v = newell(P); vol += (P[0][0] * v[0] + P[0][1] * v[1] + P[0][2] * v[2]) / 6; }
    if (Math.abs(vol - Number(kid(s, 'Volume').text)) < 0.01 && vol > 0) shells++;
  }
  ok(shells === by('Space').length, 'every closed shell has outward loops and holds the space\'s volume', shells + ' of ' + by('Space').length);
  // surfaces: the loop's normal agrees with the RectangularGeometry's azimuth and tilt, and points away from the first space
  const centre = new Map(by('Space').map((s) => { const P = kid(kid(s, 'ShellGeometry'), 'ClosedShell').children.flatMap((l) => l.children.map((p) => p.children.map((c) => Number(c.text)))); return [s.attrs.id, [0, 1, 2].map((k) => (Math.min(...P.map((p) => p[k])) + Math.max(...P.map((p) => p[k]))) / 2)]; }));
  let wrong = 0, adj = 0;
  for (const s of by('Surface')) {
    const P = loop(kid(s, 'PlanarGeometry')), v = newell(P), l = Math.hypot(...v), n = v.map((x) => x / l);
    const rg = kid(s, 'RectangularGeometry'), az = Number(kid(rg, 'Azimuth').text) * Math.PI / 180, tilt = Number(kid(rg, 'Tilt').text) * Math.PI / 180;
    const want = [Math.sin(tilt) * Math.sin(az), Math.sin(tilt) * Math.cos(az), Math.cos(tilt)];
    if (n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0.999) wrong++;
    const spaces = s.children.filter((c) => c.tag === 'AdjacentSpaceId');
    const c = P.reduce((t, p) => t.map((x, k) => x + p[k] / P.length), [0, 0, 0]);
    if (spaces.length) { const m = centre.get(spaces[0].attrs.spaceIdRef); if ((c[0] - m[0]) * n[0] + (c[1] - m[1]) * n[1] + (c[2] - m[2]) * n[2] <= 0) wrong++; }
    const two = /^(InteriorWall|InteriorFloor|Ceiling|Air)$/.test(s.attrs.surfaceType);
    if (spaces.length !== (s.attrs.surfaceType === 'Shade' ? 0 : two ? 2 : 1) || new Set(spaces.map((x) => x.attrs.spaceIdRef)).size !== spaces.length) adj++;
  }
  ok(wrong === 0, 'surface loops are counter-clockwise from outside and match azimuth and tilt', wrong + ' wrong');
  ok(adj === 0, 'interior surfaces have two adjacent spaces, exterior ones one', adj + ' wrong');
  return R;
}

export async function gbxmlOutMode({ APP, WebIFC, IfcModel, quiet, args = [] }) {
  let good = 0, bad = 0;
  const ok = (c, label, detail = '') => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + label + (!c && detail ? ' (' + detail + ')' : '')); };
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const open = async (text) => {
    const eng = await quiet(IfcModel.create)(WebIFC, null);
    await quiet((b) => eng.load(b))(new TextEncoder().encode(text));
    return new IfcEditor(WebIFC, eng);
  };
  if (args.includes('--ifc')) fs.writeFileSync(args[args.indexOf('--ifc') + 1], gbxmlBuilding());
  const { gbxmlFromModel } = await import(path.join(APP, 'gbxml-write.js'));
  const { parseXml } = await import(path.join(APP, 'interop/xml.js'));
  const ed = await open(gbxmlBuilding());
  const when = '2026-12-22T12:00:00Z';
  const out = gbxmlFromModel(WebIFC, ed.api, ed.mid, { date: when });
  ok(out.ok, 'the file is written', out.key);
  const r = out.report;
  console.log('  ..  ', JSON.stringify(r));
  const R = checkFile(parseXml, out.text, ok);
  const { by, kid } = R;
  ok(by('Space').length === 6 && r.spaces === 6 && by('BuildingStorey').length === 2, 'six spaces on two storeys');
  const area = by('Space').reduce((s, x) => s + Number(kid(x, 'Area').text), 0);
  ok(Math.abs(area - 120) < 0.01, 'the space areas add up to the rooms\' 120 m²', String(area));
  const types = {};
  for (const s of by('Surface')) types[s.attrs.surfaceType] = (types[s.attrs.surfaceType] || 0) + 1;
  ok(JSON.stringify(types) === JSON.stringify(r.surfaces), 'reading it back gives the report\'s surface counts');
  ok(types.ExteriorWall === 16 && types.InteriorWall === 4 && types.Roof === 3 && types.SlabOnGrade === 3 && (types.Ceiling || 0) + (types.InteriorFloor || 0) === 3, '16 outside walls, 4 partitions, 3 roofs, 3 slabs on ground, 3 floors between storeys', JSON.stringify(types));
  const kinds = {};
  for (const o of by('Opening')) kinds[o.attrs.openingType] = (kinds[o.attrs.openingType] || 0) + 1;
  ok(by('Opening').length === 10 && r.openings === 10 && kinds.FixedWindow === 8 && kinds.NonSlidingDoor === 2, '8 windows and 2 doors', JSON.stringify(kinds));
  ok(by('SpaceBoundary').length === 6 * 6, 'each room is bounded by six surfaces', String(by('SpaceBoundary').length));
  ok(by('Material').length === 3 && by('Layer').length === 1 && by('Construction').length >= 2 && by('WindowType').length >= 1, 'constructions, layers, materials and window types', [by('Construction').length, by('Layer').length, by('Material').length, by('WindowType').length].join());
  ok(by('Density').length === 1 && by('SolarHeatGainCoeff').length >= 1, 'density only where the model holds it; the glass\'s solar gain');
  ok(r.noConstruction > 0 && !r.skipped.length && !r.unplaced.length, 'partitions and doors counted as without thermal values; nothing left out', JSON.stringify(r));
  ok(R.kid(by('Location')[0], 'Latitude').text === '51.5' && by('Building')[0].attrs.buildingType === 'Office', 'the place and the building type');
  const again = gbxmlFromModel(WebIFC, (await open(gbxmlBuilding())).api, 0, { date: when });
  const same = gbxmlFromModel(WebIFC, ed.api, ed.mid, { date: when });
  ok(same.text === out.text && again.ok, 'two saves of an unchanged model give the same file');
  const w = gbxmlFromModel(WebIFC, (await open(gbxmlBuilding({ wide: true }))).api, 0, { date: when });
  const W = checkFile(parseXml, w.text, ok), wt = w.report.surfaces;
  ok(W.by('Space').length === 5 && wt.ExteriorWall === 14 && wt.InteriorWall === 3 && !wt.RaisedFloor && wt.Ceiling === 3 && wt.Roof === 2, 'one room over two: its floor is shared with both, no sliver outdoors at the partition', JSON.stringify(wt));
  const { COMMANDS } = await import('../../public_html/assets/apps/bimcraft/dev/input-bimcraft.js');
  const cmd = (id) => { const c = COMMANDS.find((x) => x.id === id) || {}; return [c.group, c.icon, c.sel].join(' '); };
  ok(cmd('file.stl') === 'file bi-printer [data-stl-export]' && cmd('file.gbxml') === 'file bi-lightning-charge [data-gbxml-export]', 'the STL and gbXML commands each press their own button', cmd('file.stl') + ' | ' + cmd('file.gbxml'));
  if (args.includes('--keep')) fs.writeFileSync(args[args.indexOf('--keep') + 1], out.text);
  console.log(`\ngbxml-write: ${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
