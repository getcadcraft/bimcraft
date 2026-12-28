/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1704: a three-storey IFC4 building with building services, made as STEP text (every element a box).
 * node tools/bimcraft-test/services-fixture.mjs <out.ifc>   writes it. */
import fs from 'node:fs';

export function servicesModel({ prefix = 'S', z0 = 0, dx = 0 } = {}) {
  const L = [];
  let n = 0, g = 0;
  const add = (s) => { L.push('#' + (++n) + '=' + s + ';'); return '#' + n; };
  const guid = () => (prefix + 'x' + String(++g).padStart(20, '0')).slice(0, 22).padEnd(22, '0');
  const num = (x) => (Number.isInteger(x) ? x + '.' : String(x));
  const pt = (...c) => add('IFCCARTESIANPOINT((' + c.map(num).join(',') + '))');
  const mm = add('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)');
  const units = add('IFCUNITASSIGNMENT((' + mm + '))');
  const origin = add('IFCAXIS2PLACEMENT3D(' + pt(0, 0, 0) + ',$,$)');
  const ctx = add("IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-5," + origin + ',$)');
  const project = add("IFCPROJECT('" + guid() + "',$,'Services',$,$,$,$,(" + ctx + '),' + units + ')');
  const place = (x, y, z, rel = '$') => add('IFCLOCALPLACEMENT(' + rel + ',' + add('IFCAXIS2PLACEMENT3D(' + pt(x, y, z) + ',$,$)') + ')');
  const building = add("IFCBUILDING('" + guid() + "',$,'Building',$,$," + place(0, 0, 0) + ',$,$,.ELEMENT.,$,$,$)');
  add("IFCRELAGGREGATES('" + guid() + "',$,$,$," + project + ',(' + building + '))');
  const storeys = [0, 1, 2].map((i) => {
    const z = z0 + i * 3000, at = place(dx, 0, z);
    return { id: add("IFCBUILDINGSTOREY('" + guid() + "',$,'Level " + (i + 1) + "',$,$," + at + ',$,$,.ELEMENT.,' + num(z) + ')'), at, list: [] };
  });
  add("IFCRELAGGREGATES('" + guid() + "',$,$,$," + building + ',(' + storeys.map((s) => s.id).join(',') + '))');
  function element(cls, name, si, [x, y, z], [w, d, h], tail = ',$', ownGuid = null) {
    const s = storeys[si];
    const prof = add('IFCRECTANGLEPROFILEDEF(.AREA.,$,' + add('IFCAXIS2PLACEMENT2D(' + pt(w / 2, d / 2) + ',$)') + ',' + num(w) + ',' + num(d) + ')');
    const solid = add('IFCEXTRUDEDAREASOLID(' + prof + ',' + add('IFCAXIS2PLACEMENT3D(' + pt(0, 0, 0) + ',$,$)') + ',' + add('IFCDIRECTION((0.,0.,1.))') + ',' + num(h) + ')');
    const rep = add('IFCSHAPEREPRESENTATION(' + ctx + ",'Body','SweptSolid',(" + solid + '))');
    const shape = add('IFCPRODUCTDEFINITIONSHAPE($,$,(' + rep + '))');
    const id = add(cls + "('" + (ownGuid || guid()) + "',$,'" + name + "',$,$," + place(x, y, z, s.at) + ',' + shape + ',$' + tail + ')');
    s.list.push(id);
    return id;
  }
  const E = {};
  for (let i = 0; i < 3; i++) {
    element('IFCSLAB', 'Slab ' + (i + 1), i, [0, 0, -200], [8000, 6000, 200], ',.FLOOR.');
    element('IFCWALL', 'Wall south ' + (i + 1), i, [0, 0, 0], [8000, 200, 2800]);
    element('IFCWALL', 'Wall west ' + (i + 1), i, [0, 200, 0], [200, 5800, 2800]);
    E['flow' + i] = element('IFCPIPESEGMENT', 'Heating flow ' + (i + 1), i, [1000, 1000, 2400], [4000, 80, 80]);
    E['ret' + i] = element('IFCPIPESEGMENT', 'Heating return ' + (i + 1), i, [1000, 1300, 2400], [4000, 80, 80]);
    E['cw' + i] = element('IFCPIPESEGMENT', 'Cold water ' + (i + 1), i, [1000, 1600, 2400], [4000, 60, 60]);
  }
  E.duct = element('IFCDUCTSEGMENT', 'Supply duct', 0, [1000, 2500, 2300], [4000, 400, 250]);
  E.tray = element('IFCCABLECARRIERSEGMENT', 'Cable tray', 1, [1000, 3200, 2500], [4000, 200, 60]);
  E.pump = element('IFCPUMP', 'Pump', 0, [5200, 1000, 2300], [300, 300, 300]);
  E.radiator = element('IFCSPACEHEATER', 'Radiator', 0, [2000, 300, 200], [1200, 100, 600]);
  E.basin = element('IFCSANITARYTERMINAL', 'Washbasin', 1, [5000, 4000, 800], [600, 450, 200]);
  E.light = element('IFCLIGHTFIXTURE', 'Light', 1, [3000, 3000, 2700], [600, 600, 80]);
  E.outlet = element('IFCOUTLET', 'Outlet', 2, [1500, 250, 300], [90, 40, 90]);
  E.damper = element('IFCDAMPER', 'Damper', 0, [5200, 2500, 2300], [300, 400, 250]);
  E.lone = element('IFCPIPESEGMENT', 'Lone pipe', 2, [1000, 4500, 1000], [2000, 100, 100]);
  const walls = storeys.flatMap((s) => s.list).filter((id) => L[Number(id.slice(1)) - 1].includes('=IFCWALL('));
  walls.forEach((w, i) => {
    const p = add("IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('" + (i % 2 ? 'EI30' : 'EI60') + "'),$)");
    add("IFCRELDEFINESBYPROPERTIES('" + guid() + "',$,$,$,(" + w + '),' + add("IFCPROPERTYSET('" + guid() + "',$,'Pset_WallCommon',$,(" + p + '))') + ')');
    E['wall' + i] = w;
  });
  for (const s of storeys) add("IFCRELCONTAINEDINSPATIALSTRUCTURE('" + guid() + "',$,$,$,(" + s.list.join(',') + '),' + s.id + ')');
  const S = {};
  function system(name, type, key, members) {
    const id = add("IFCDISTRIBUTIONSYSTEM('" + guid() + "',$,'" + name + "',$,$,$,." + type + '.)');
    add("IFCRELASSIGNSTOGROUP('" + guid() + "',$,$,$,(" + members.join(',') + '),$,' + id + ')');
    const p = add("IFCPROPERTYSINGLEVALUE('Key',$,IFCLABEL('" + key + "'),$)");
    add("IFCRELDEFINESBYPROPERTIES('" + guid() + "',$,$,$,(" + id + '),' + add("IFCPROPERTYSET('" + guid() + "',$,'CadCraft_MepSystem',$,(" + p + '))') + ')');
    S[key] = id;
  }
  system('Heating flow', 'HEATING', 'pipe:hhw', [E.flow0, E.flow1, E.flow2]);
  system('Heating return', 'HEATING', 'pipe:hwr', [E.ret0, E.ret1, E.ret2, E.radiator]);
  system('Cold water', 'DOMESTICCOLDWATER', 'pipe:cw', [E.cw0, E.cw1, E.cw2, E.basin]);
  system('Supply air', 'AIRCONDITIONING', 'duct:supply', [E.duct, E.damper]);
  system('Power', 'ELECTRICAL', 'duct:tray', [E.tray, E.light, E.outlet]);
  // the pump is in no group: it takes the heating flow from its connected port
  const port = (of) => {
    const p = add("IFCDISTRIBUTIONPORT('" + guid() + "',$,$,$,$," + place(0, 0, 0) + ',$,$,$,$)');
    add("IFCRELCONNECTSPORTTOELEMENT('" + guid() + "',$,$,$," + p + ',' + of + ')');
    return p;
  };
  add("IFCRELCONNECTSPORTS('" + guid() + "',$,$,$," + port(E.pump) + ',' + port(E.flow0) + ',$)');
  const head = "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('services.ifc','2026-12-25T12:00:00',(''),(''),'','','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n";
  const ids = Object.fromEntries(Object.entries(E).map(([k, v]) => [k, Number(v.slice(1))]));
  return { text: head + L.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n', ids, systems: Object.fromEntries(Object.entries(S).map(([k, v]) => [k, Number(v.slice(1))])) };
}

if (process.argv[1]?.endsWith('services-fixture.mjs') && process.argv[2]) fs.writeFileSync(process.argv[2], servicesModel().text);
