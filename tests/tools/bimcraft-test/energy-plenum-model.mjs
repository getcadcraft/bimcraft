/* SPDX-License-Identifier: Apache-2.0 */
/* MW.1616 the test model: the five rooms of energy-units-model.mjs made 3.3 m tall, with a suspended ceiling (IfcCovering CEILING, 15 mm) at
   2.7 m in the rooms asked for, and on request a second floor of the same rooms above (3.6 m up), so the first floor is a middle floor. */
import { unitBuilding } from './energy-units-model.mjs';

/** ceilings: per room 1 to 5, null for none or { share = 1 (of the room's length), z = 2700 (mm) }. */
export function plenumBuilding({ ceilings = [{}, {}, {}, {}, {}], above = false, height = 3300, windows = [] } = {}) {   // windows: [{ room (0 to 4), sill, height }] in the wall at y = 0 (mm)
  let text = unitBuilding().replace(/(IFCEXTRUDEDAREASOLID\(#\d+,#\d+,#\d+,)3000\.\)/g, `$1${height}.)`);
  const ref = (re) => re.exec(text)[1];
  const own = ref(/(#\d+)=IFCOWNERHISTORY/), body = ref(/(#\d+)=IFCGEOMETRICREPRESENTATIONSUBCONTEXT\('Body'/), lp = ref(/(#\d+)=IFCLOCALPLACEMENT\(\$,/);
  const storey = ref(/(#\d+)=IFCBUILDINGSTOREY/), zdir = ref(/(#\d+)=IFCDIRECTION\(\(0\.,0\.,1\.\)\)/);
  let n = 5000, g = 500;
  const L = [];
  const add = (s) => { L.push('#' + (++n) + '=' + s + ';'); return '#' + n; };
  const guid = () => "'3" + String(++g).padStart(21, '0') + "'";
  const shape = (cx, cy, z, lx, ly, h) => {
    const p2 = add(`IFCAXIS2PLACEMENT2D(${add(`IFCCARTESIANPOINT((${cx}.,${cy}.))`)},$)`), prof = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${p2},${lx}.,${ly}.)`);
    const solid = add(`IFCEXTRUDEDAREASOLID(${prof},${add(`IFCAXIS2PLACEMENT3D(${add(`IFCCARTESIANPOINT((0.,0.,${z}.))`)},$,$)`)},${zdir},${h}.)`);
    return add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${add(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${solid}))`)}))`);
  };
  const made = [];
  ceilings.forEach((c, i) => {
    if (!c) return;
    const share = c.share ?? 1, lx = Math.round(5000 * share);
    made.push(add(`IFCCOVERING(${guid()},${own},'Ceiling ${i + 1}',$,$,${lp},${shape(i * 5000 + lx / 2, 2000, c.z ?? 2700, lx, 4000, 15)},$,.CEILING.)`));
  });
  if (made.length) add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},${own},$,$,(${made.join(',')}),${storey})`);
  if (windows.length) {
    const w = windows.map((x, i) => add(`IFCWINDOW(${guid()},${own},'Window ${i + 1}',$,$,${lp},${shape(x.room * 5000 + 2500, 0, x.sill, 1200, 100, x.height)},$,${x.height}.,1200.,$,$,$)`));
    add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},${own},$,$,(${w.join(',')}),${storey})`);
  }
  if (above) {
    const upper = [];
    for (let i = 0; i < 5; i++) upper.push(add(`IFCSPACE(${guid()},${own},'${i + 11}',$,$,${lp},${shape(i * 5000 + 2500, 2000, height + 300, 5000, 4000, 3000)},'Room',.ELEMENT.,.INTERNAL.,$)`));
    const bld = ref(/(#\d+)=IFCBUILDING\(/);
    const st2 = add(`IFCBUILDINGSTOREY(${guid()},${own},'First',$,$,${lp},$,$,.ELEMENT.,${height + 300}.)`);
    add(`IFCRELAGGREGATES(${guid()},${own},$,$,${bld},(${st2}))`); add(`IFCRELAGGREGATES(${guid()},${own},$,$,${st2},(${upper.join(',')}))`);
  }
  return text.replace(/ENDSEC;\nEND-ISO-10303-21;\n$/, L.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n');
}
