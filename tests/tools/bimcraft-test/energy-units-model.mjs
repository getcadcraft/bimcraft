/* SPDX-License-Identifier: Apache-2.0 */
/* MW.1615 the test model: five rooms in a row (5 × 4 × 3 m), a unit AHU-1 serving rooms 1 and 2 (800 L/s, 200 L/s outdoor air; terminals of 100
   and 300 L/s) and AHU-2 serving rooms 3 and 4 (nothing typed); room 5 has no unit. Rooms only: their shells are what the energy file is made of. */

export function unitBuilding() {
  const L = [];
  let n = 0, g = 0;
  const add = (s) => { L.push('#' + (++n) + '=' + s + ';'); return '#' + n; };
  const guid = () => "'" + '3' + String(++g).padStart(21, '0') + "'";
  const person = add("IFCPERSON($,$,'',$,$,$,$,$)"), org = add("IFCORGANIZATION($,'Test',$,$,$)"), po = add(`IFCPERSONANDORGANIZATION(${person},${org},$)`);
  const app = add(`IFCAPPLICATION(${org},'1','Test','Test')`), own = add(`IFCOWNERHISTORY(${po},${app},$,.ADDED.,$,$,$,0)`);
  const unit = add('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)'), units = add(`IFCUNITASSIGNMENT((${unit}))`);
  const pt = (x, y, z) => add(`IFCCARTESIANPOINT((${x}.,${y}.,${z}.))`);
  const ax = add(`IFCAXIS2PLACEMENT3D(${pt(0, 0, 0)},$,$)`);
  const ctx = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${ax},$)`);
  const body = add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
  add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('FootPrint','Model',*,*,*,*,${ctx},$,.PLAN_VIEW.,$)`);
  const proj = add(`IFCPROJECT(${guid()},${own},'Units test',$,$,$,$,(${ctx}),${units})`);
  const lp0 = add(`IFCLOCALPLACEMENT($,${ax})`);
  const st0 = add(`IFCSITE(${guid()},${own},'Site',$,$,${lp0},$,$,.ELEMENT.,(41,58,0),(-87,54,0),0.,$,$)`);
  const bld = add(`IFCBUILDING(${guid()},${own},'B',$,$,${lp0},$,$,.ELEMENT.,$,$,$)`);
  const st = add(`IFCBUILDINGSTOREY(${guid()},${own},'Ground',$,$,${lp0},$,$,.ELEMENT.,0.)`);
  add(`IFCRELAGGREGATES(${guid()},${own},$,$,${proj},(${st0}))`); add(`IFCRELAGGREGATES(${guid()},${own},$,$,${st0},(${bld}))`); add(`IFCRELAGGREGATES(${guid()},${own},$,$,${bld},(${st}))`);
  const zdir = add('IFCDIRECTION((0.,0.,1.))');
  const rooms = [];
  for (let i = 0; i < 5; i++) {
    const x0 = i * 5000, c = add(`IFCCARTESIANPOINT((${x0 + 2500}.,2000.))`), p2 = add(`IFCAXIS2PLACEMENT2D(${c},$)`);
    const prof = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${p2},5000.,4000.)`);
    const solid = add(`IFCEXTRUDEDAREASOLID(${prof},${add(`IFCAXIS2PLACEMENT3D(${pt(0, 0, 0)},$,$)`)},${zdir},3000.)`);
    const shape = add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${add(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${solid}))`)}))`);
    rooms.push(add(`IFCSPACE(${guid()},${own},'${i + 1}',$,$,${add(`IFCLOCALPLACEMENT(${lp0},${ax})`)},${shape},'Room',.ELEMENT.,.INTERNAL.,$)`));
  }
  add(`IFCRELAGGREGATES(${guid()},${own},$,$,${st},(${rooms.join(',')}))`);
  return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('units.ifc','2026-12-25T00:00:00',(''),(''),'','','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n" + L.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
}

/** The units, their ceiling diffusers, the airflow on each and the supply ducts. Returns the editor. */
export async function placeUnits({ WebIFC, ed, D }) {
  const EQ = await import(new URL('mep/equipment.js', D)), MEP = await import(new URL('mep-model.js', D)), OPS = await import(new URL('model-ops.js', D));
  const { ModelWriter } = await import(new URL('model-write.js', D));
  const log = console.log; console.log = () => {};
  try {
    const storey = OPS.snapshotModel(ed).levels[0].guid;
    const change = (op) => ed.modelChange(op, { label: 'x' });
    change(EQ.placeEquipment({ storey, kind: 'ahu', values: { scheduledFlow: 800, outdoorAir: 200 }, x: -1500, y: -3000, z: 0, tag: 'AHU-1' }));
    change(EQ.placeEquipment({ storey, kind: 'ahu', values: {}, x: 8500, y: -3000, z: 0, tag: 'AHU-2' }));
    const air = [100, 300, 150, 250];
    for (let i = 0; i < 4; i++) change(EQ.placeEquipment({ storey, kind: 'diffuser', values: {}, x: 2500 + i * 5000, y: 2000, z: 2700, tag: 'D' + (i + 1) }));
    const w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
    const list = EQ.readEquipment(w());
    const by = (tag) => list.find((e) => e.tag === tag);
    for (let i = 0; i < 4; i++) change(MEP.setCalcProps(by('D' + (i + 1)).guid, [['AirflowLps', 'IFCREAL', air[i]]]));
    const port = (e, name) => EQ.portsAt(e).find((p) => (name ? p.name === name : true)).at;
    for (const [unit, ds] of [['AHU-1', ['D1', 'D2']], ['AHU-2', ['D3', 'D4']]]) {
      const from = port(by(unit), 'supply'), [t1, t2] = ds.map((d) => port(by(d))), up = 3600;
      const over = (p) => [p[0], p[1], up];
      // a trunk up and along to the far diffuser, and a branch down to the near one from the trunk's vertex above it
      const run = (points) => change(MEP.placeRun({ storey, kind: 'duct', system: 'supply', shape: 'round', w: 250, h: 250, flow: 0, mat: '', size: '', slope: 0, points, valves: [], ends: [null, null] }));
      run([from, [from[0] + 500, from[1], from[2]], [from[0] + 500, from[1], up], [t1[0], from[1], up], over(t1), over(t2), t2]);
      run([over(t1), t1]);
    }
  } finally { console.log = log; }
  return ed;
}
