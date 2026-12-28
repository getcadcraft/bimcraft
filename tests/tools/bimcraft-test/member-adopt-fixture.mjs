/* SPDX-License-Identifier: Apache-2.0 */
/**
 * member-adopt-fixture.mjs — a small IFC4 file of our own for MW.1409: the wall fixture (wall-adopt-fixture.mjs: two walls that convert and one cut by
 * a solid) plus beams and columns written the way another program writes them. Millimeters by default; { metres: true } writes metres.
 *   memberFixture(opts) → the STEP text · GUID(n) → the fixed GlobalIds
 * Taken: 71 concrete beam 300 x 500 · 72 round column 400 · 73 steel column HEB200 turned 30 degrees · 74 steel beam IPE300 through a mapped item ·
 *   75 concrete column through a mapped item · 76 sloped concrete beam · 77 timber column · 78 column of an unknown material · 79 channel beam UPN200 written B to A
 * Left alone: 81 leaning · 82 tapered · 83 odd steel sizes · 84 cut at a plane · 85 faceted · 86 two pieces · 87 no level · 88 made of parts ·
 *   89 mirrored mapped · 90 scaled mapped · 91 rolled · 92 with an opening · 93 steeper than 45 degrees · 95 arbitrary outline · 96 round beam ·
 *   98 a steel section without its corner radius (matches the catalog, not the same solid: found when written)
 */
import { adoptFixture, GUID } from './wall-adopt-fixture.mjs';
export { GUID };
export const TAKEN = [71, 72, 73, 74, 75, 76, 77, 78, 79];
export const LEFT = { 81: 'leaning', 82: 'tapered', 83: 'noSection', 84: 'clipped', 85: 'faceted', 86: 'several', 87: 'level', 88: 'parts',
  89: 'mapped', 90: 'mapped', 91: 'rolled', 92: 'opening', 93: 'steep', 95: 'profile', 96: 'roundBeam' };
export function memberFixture({ metres = false, holes = false } = {}) {
  let text = adoptFixture();
  const k = metres ? 0.001 : 1;
  if (metres) text = text.replace('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)', 'IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)');
  const lines = text.split('\n');
  let n = 0;
  for (const l of lines) { const m = /^#(\d+)=/.exec(l); if (m) n = Math.max(n, +m[1]); }
  const find = (re) => { const l = lines.find((x) => re.test(x)); return l ? '#' + /^#(\d+)=/.exec(l)[1] : '$'; };
  const oh = find(/IFCOWNERHISTORY/), storey = find(/IFCBUILDINGSTOREY\(/), body = find(/IFCGEOMETRICREPRESENTATIONSUBCONTEXT\('Body'/);
  const stPl = /,(#\d+),\$,\$,\.ELEMENT\./.exec(lines.find((x) => /IFCBUILDINGSTOREY\(/.test(x)))[1];
  const out = [];
  let g = 500;
  const line = (s) => { out.push('#' + (++n) + '=' + s + ';'); return '#' + n; };
  const num = (v) => { const x = Math.round(v * 1e9) / 1e9; return Number.isInteger(x) ? x + '.' : String(x); };
  const r = (v) => num(v * k);
  const list = (a) => '(' + a.join(',') + ')';
  const id = () => "'" + GUID(g++) + "'";
  const pt = (...c) => line('IFCCARTESIANPOINT((' + c.map(r).join(',') + '))');
  const dir = (...c) => { const L = Math.hypot(...c); return line('IFCDIRECTION((' + c.map((v) => num(v / L)).join(',') + '))'); };
  const ax = (o = [0, 0, 0], z = [0, 0, 1], x = [1, 0, 0]) => line('IFCAXIS2PLACEMENT3D(' + pt(...o) + ',' + dir(...z) + ',' + dir(...x) + ')');
  const place = (o, z, x, rel = stPl) => line('IFCLOCALPLACEMENT(' + rel + ',' + ax(o, z, x) + ')');
  const rep = (type, items) => line('IFCSHAPEREPRESENTATION(' + body + ",'Body','" + type + "'," + list(items) + ')');
  const shape = (rp) => line('IFCPRODUCTDEFINITIONSHAPE($,$,' + list([rp]) + ')');
  const p2 = () => line('IFCAXIS2PLACEMENT2D(' + pt(0, 0) + ',$)');
  const rect = (x, y) => line('IFCRECTANGLEPROFILEDEF(.AREA.,$,' + p2() + ',' + r(x) + ',' + r(y) + ')');
  const circle = (d) => line('IFCCIRCLEPROFILEDEF(.AREA.,$,' + p2() + ',' + r(d / 2) + ')');
  const ish = (bf, d, tw, tf, rr) => line('IFCISHAPEPROFILEDEF(.AREA.,$,' + p2() + ',' + r(bf) + ',' + r(d) + ',' + r(tw) + ',' + r(tf) + ',' + (rr ? r(rr) : '$') + ',$,$)');
  const channel = (d, bf, tw, tf) => line('IFCUSHAPEPROFILEDEF(.AREA.,$,' + p2() + ',' + r(d) + ',' + r(bf) + ',' + r(tw) + ',' + r(tf) + ',$,$,$)');
  // a solid: the profile's plane at `o`, its normal `z` (the push), its X `x`
  const solid = (prof, depth, { o = [0, 0, 0], z = [0, 0, 1], x = [1, 0, 0], d = [0, 0, 1] } = {}) =>
    line('IFCEXTRUDEDAREASOLID(' + prof + ',' + ax(o, z, x) + ',' + dir(...d) + ',' + r(depth) + ')');
  const members = [], inLevel = [];
  const member = (kind, no, key, pl, rp, { level = true } = {}) => {
    const s = line(kind + "('" + GUID(no) + "'," + oh + ",'" + key + "',$,$," + pl + ',' + (rp ? shape(rp) : '$') + ",'" + key + "',." + (kind === 'IFCBEAM' ? 'BEAM' : 'COLUMN') + '.)');
    members.push({ no, s }); if (level) inLevel.push(s); return s;
  };
  const beam = (...a) => member('IFCBEAM', ...a), column = (...a) => member('IFCCOLUMN', ...a);
  const swept = (item) => rep('SweptSolid', [item]);
  const here = (o) => place(o, [0, 0, 1], [1, 0, 0]);
  // a beam's section stands square to the X axis: normal +X, profile X = +Y (left), profile Y = up
  const along = { z: [1, 0, 0], x: [0, 1, 0] };
  const mapped = (item, origin, target) => {
    const map = line('IFCREPRESENTATIONMAP(' + origin + ',' + swept(item) + ')');
    return rep('MappedRepresentation', [line('IFCMAPPEDITEM(' + map + ',' + target + ')')]);
  };
  const op = (o, { x = [1, 0, 0], y = [0, 1, 0], z = [0, 0, 1], scale = 1 } = {}) =>
    line('IFCCARTESIANTRANSFORMATIONOPERATOR3D(' + dir(...x) + ',' + dir(...y) + ',' + pt(...o) + ',' + num(scale) + ',' + dir(...z) + ')');
  // ---- taken
  beam(71, 'B-concrete', here([0, 12000, 2750]), swept(solid(rect(300, 500), 6000, along)));
  column(72, 'C-round', here([10000, 12000, 0]), swept(solid(circle(400), 3000)));
  column(73, 'C-steel', place([12000, 12000, 0], [0, 0, 1], [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6), 0]), swept(solid(ish(200, 200, 9, 15, 18), 3000)));
  beam(74, 'B-mapped', here([0, 16000, 0]), mapped(solid(ish(150, 300, 7.1, 10.7, 15), 5000, along), ax(), op([1000, 500, 2850], { x: [0, 1, 0], y: [-1, 0, 0] })));
  column(75, 'C-mapped', here([14000, 12000, 0]), mapped(solid(rect(300, 450), 3000), ax(), op([200, 100, 0])));
  const slope = [4000, 0, 1000];
  beam(76, 'B-sloped', here([0, 20000, 2000]), swept(solid(rect(200, 400), Math.hypot(4000, 1000), { z: slope, x: [0, 1, 0] })));
  column(77, 'C-timber', here([16000, 12000, -200]), swept(solid(rect(200, 200), 3200)));
  column(78, 'C-mystery', here([18000, 12000, 0]), swept(solid(rect(250, 250), 3000)));
  // the channel is pushed towards -X: its profile X stays +Y, so as a drawn beam it runs from the far end back
  beam(79, 'B-channel', here([6000, 24000, 2900]), swept(solid(channel(200, 75, 8.5, 11.5), 4000, { z: [-1, 0, 0], x: [0, 1, 0] })));
  // ---- left alone
  column(81, 'X-leaning', here([0, 28000, 0]), swept(solid(rect(300, 300), 3000, { d: [0.1, 0, 1] })));
  const tapered = line('IFCEXTRUDEDAREASOLIDTAPERED(' + rect(300, 500) + ',' + ax([0, 0, 0], along.z, along.x) + ',' + dir(0, 0, 1) + ',' + r(5000) + ',' + rect(300, 250) + ')');
  beam(82, 'X-tapered', here([0, 30000, 2750]), swept(tapered));
  beam(83, 'X-odd-steel', here([0, 32000, 2750]), swept(solid(ish(151, 307, 7.1, 10.7, 15), 5000, along)));
  const half = line('IFCHALFSPACESOLID(' + line('IFCPLANE(' + ax([5000, 0, 0], [1, 0, 0.3], [0, 1, 0]) + ')') + ',.F.)');
  beam(84, 'X-cut', here([0, 34000, 2750]), rep('Clipping', [line('IFCBOOLEANCLIPPINGRESULT(.DIFFERENCE.,' + solid(rect(300, 500), 5000, along) + ',' + half + ')')]));
  column(85, 'X-faceted', here([0, 36000, 0]), rep('Brep', [line('IFCFACETEDBREP(' + line('IFCCLOSEDSHELL(())') + ')')]));
  column(86, 'X-two', here([0, 38000, 0]), rep('SweptSolid', [solid(rect(300, 300), 1500), solid(rect(300, 300), 1500, { o: [0, 0, 1500] })]));
  column(87, 'X-nolevel', here([0, 40000, 0]), swept(solid(rect(300, 300), 3000)), { level: false });
  const whole = column(88, 'X-whole', here([0, 42000, 0]), swept(solid(rect(300, 300), 3000)));
  const part = line("IFCCOLUMN('" + GUID(180) + "'," + oh + ",'X-part',$,$," + here([0, 42000, 0]) + ',$,$,.COLUMN.)');
  line('IFCRELAGGREGATES(' + id() + ',' + oh + ',$,$,' + whole + ',' + list([part]) + ')');
  column(89, 'X-mirrored', here([0, 44000, 0]), mapped(solid(rect(300, 450), 3000), ax(), op([0, 0, 0], { y: [0, -1, 0] })));
  column(90, 'X-scaled', here([0, 46000, 0]), mapped(solid(rect(300, 450), 3000), ax(), op([0, 0, 0], { scale: 2 })));
  beam(91, 'X-rolled', here([0, 48000, 2750]), swept(solid(rect(300, 500), 5000, { z: [1, 0, 0], x: [0, 1, 1] })));
  const holed = beam(92, 'X-opening', here([0, 50000, 2750]), swept(solid(rect(300, 500), 5000, along)));
  const hole = line("IFCOPENINGELEMENT('" + GUID(181) + "'," + oh + ",'hole',$,$," + here([2000, 50000, 2700]) + ',' + shape(swept(solid(rect(200, 600), 100))) + ',$,.OPENING.)');
  line('IFCRELVOIDSELEMENT(' + id() + ',' + oh + ',$,$,' + holed + ',' + hole + ')');
  beam(93, 'X-steep', here([0, 52000, 0]), swept(solid(rect(200, 400), 4000, { z: [1, 0, 2], x: [0, 1, 0] })));
  const poly = line('IFCPOLYLINE(' + list([[0, 0], [300, 0], [300, 300], [150, 400], [0, 300], [0, 0]].map((p) => pt(...p))) + ')');
  column(95, 'X-outline', here([0, 54000, 0]), swept(solid(line('IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,' + poly + ')'), 3000)));
  beam(96, 'X-roundbeam', here([0, 56000, 2750]), swept(solid(circle(300), 4000, along)));
  beam(98, 'X-sharp-corners', here([0, 58000, 2750]), swept(solid(ish(200, 200, 9, 15, 0), 4000, along)));
  // ---- s-3325 (asked for by `holes`): a steel beam with two bolt holes that share one placement, and an object on the beam's own placement
  if (holes) {
    const pl = here([0, 60000, 2750]), bolted = beam(97, 'B-bolted', pl, swept(solid(ish(150, 300, 7.1, 10.7, 15), 5000, along)));
    const holeAt = here([0, 60000, 2750]);
    const drill = (no, item) => {
      const o = line("IFCOPENINGELEMENT('" + GUID(no) + "'," + oh + ",'bolt hole',$,$," + holeAt + ',' + shape(swept(item)) + ',$,.OPENING.)');
      line('IFCRELVOIDSELEMENT(' + id() + ',' + oh + ',$,$,' + bolted + ',' + o + ')');
    };
    drill(182, solid(circle(22), 40, { o: [200, -20, 0], z: [0, 1, 0], x: [1, 0, 0] }));   // through the web
    drill(183, solid(circle(18), 30, { o: [400, 45, -165] }));                             // through the bottom flange
    inLevel.push(line("IFCBUILDINGELEMENTPROXY('" + GUID(184) + "'," + oh + ",'Bystander',$,$," + pl + ',' + shape(swept(solid(rect(100, 100), 100, { o: [0, 500, 0] }))) + ',$,$)'));
  }
  // ---- level, property sets, materials, a type with a set of its own
  line('IFCRELCONTAINEDINSPATIALSTRUCTURE(' + id() + ',' + oh + ',$,$,' + list(inLevel) + ',' + storey + ')');
  const prop = (name, v) => line("IFCPROPERTYSINGLEVALUE('" + name + "',$," + v + ',$)');
  const pset = (name, props) => line('IFCPROPERTYSET(' + id() + ',' + oh + ",'" + name + "',$," + list(props) + ')');
  const defines = (objs, d) => line('IFCRELDEFINESBYPROPERTIES(' + id() + ',' + oh + ',$,$,' + list(objs) + ',' + d + ')');
  members.forEach((m) => defines([m.s], pset('Maker_Data', [prop('Mark', "IFCLABEL('M" + m.no + "')")])));
  const cols = members.filter((m) => [72, 73, 75, 77, 78].includes(m.no)).map((m) => m.s);
  defines(cols, pset('Pset_ColumnCommon', [prop('IsExternal', 'IFCBOOLEAN(.T.)'), prop('LoadBearing', 'IFCBOOLEAN(.F.)')]));
  const s72 = members.find((m) => m.no === 72).s;
  const typeSet = pset('Maker_Type_Data', [prop('Series', "IFCLABEL('R400')")]);
  const type = line('IFCCOLUMNTYPE(' + id() + ',' + oh + ",'Maker round 400',$,$," + list([typeSet]) + ',$,$,$,.COLUMN.)');
  line('IFCRELDEFINESBYTYPE(' + id() + ',' + oh + ',$,$,' + list([s72]) + ',' + type + ')');
  const material = (name, nos) => {
    const m = line("IFCMATERIAL('" + name + "',$,$)");
    line('IFCRELASSOCIATESMATERIAL(' + id() + ',' + oh + ',$,$,' + list(members.filter((x) => nos.includes(x.no)).map((x) => x.s)) + ',' + m + ')');
  };
  material('C30/37', [71, 72, 75, 76]);
  material('S355', [73, 74, 79]);
  material('Glulam GL24h', [77]);
  material('Mystery mix', [78]);
  const at = lines.lastIndexOf('ENDSEC;');
  lines.splice(at, 0, ...out);
  return lines.join('\n');
}
