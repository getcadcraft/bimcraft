/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bimcraft-large-model.mjs — a generated IFC4 building of any size, so that work which only shows on a large model can be tried and
 * measured without a large file in the repository. No DOM and no packages: it runs in Node and in the page. Every element has its own
 * extruded shape (52 triangles), its own property sets, a type with a set of its own and a material; none has quantities, so volumes
 * come from the shapes. The same arguments give the same bytes.
 *
 *   largeModelIfc({ elements = 1000, storeys = 8, values = 7 }) → string     values: properties in each of an element's two sets
 */
const CLASSES = [
  ['IFCWALL', 'Wall', 28], ['IFCSLAB', 'Slab', 4], ['IFCCOLUMN', 'Column', 18], ['IFCBEAM', 'Beam', 22],
  ['IFCMEMBER', 'Member', 12], ['IFCFURNITURE', 'Furniture', 10], ['IFCBUILDINGELEMENTPROXY', 'Proxy', 6],
];
const G64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
/** A GlobalId from a running number (22 characters, the first 0–3 as IFC asks). */
const guid = (n) => { let s = ''; for (let i = 0, v = n; i < 21; i++) { s = G64[v % 64] + s; v = Math.floor(v / 64); } return '0' + s; };

export function largeModelIfc({ elements = 1000, storeys = 8, values = 7 } = {}) {
  const out = [];
  let n = 0, g = 0;
  const add = (body) => { out.push('#' + (++n) + '=' + body + ';'); return '#' + n; };
  const gid = () => "'" + guid(++g) + "'";
  const num = (x) => (Number.isInteger(x) ? x + '.' : String(x));
  const point = (p) => add('IFCCARTESIANPOINT((' + p.map(num).join(',') + '))');
  const list = (refs) => '(' + refs.join(',') + ')';

  const metre = add('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)');
  const units = add('IFCUNITASSIGNMENT(' + list([metre, add('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)'), add('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)')]) + ')');
  const origin = add('IFCAXIS2PLACEMENT3D(' + point([0, 0, 0]) + ',$,$)');
  const up = add('IFCDIRECTION((0.,0.,1.))');
  const context = add("IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05," + origin + ',$)');
  const project = add('IFCPROJECT(' + gid() + ",$,'Generated',$,$,$,$," + list([context]) + ',' + units + ')');
  const world = add('IFCLOCALPLACEMENT($,' + origin + ')');
  const site = add('IFCSITE(' + gid() + ",$,'Site',$,$," + world + ',$,$,.ELEMENT.,$,$,$,$,$)');
  const building = add('IFCBUILDING(' + gid() + ",$,'Building',$,$," + world + ',$,$,.ELEMENT.,$,$,$)');
  const floors = [];
  for (let s = 0; s < storeys; s++) floors.push(add('IFCBUILDINGSTOREY(' + gid() + ",$,'Level " + (s + 1) + "',$,$," + world + ',$,$,.ELEMENT.,' + num(s * 3000) + ')'));
  add('IFCRELAGGREGATES(' + gid() + ',$,$,$,' + project + ',' + list([site]) + ')');
  add('IFCRELAGGREGATES(' + gid() + ',$,$,$,' + site + ',' + list([building]) + ')');
  add('IFCRELAGGREGATES(' + gid() + ',$,$,$,' + building + ',' + list(floors) + ')');

  const materials = ['Concrete', 'Steel', 'Timber', 'Brick', 'Glass', 'Gypsum board'].map((m) => add("IFCMATERIAL('" + m + "',$,$)"));
  const layered = add('IFCMATERIALLAYERSET(' + list([0, 3, 5].map((i, k) => add('IFCMATERIALLAYER(' + materials[i] + ',' + num([150, 90, 13][k]) + ',$,$,$,$,$)'))) + ",'Wall build-up',$)");
  const single = (name, kind, v) => add("IFCPROPERTYSINGLEVALUE('" + name + "',$," + (kind === 'text' ? "IFCLABEL('" + v + "')" : kind === 'bool' ? 'IFCBOOLEAN(' + v + ')' : 'IFCREAL(' + num(v) + ')') + ',$)');
  const pset = (name, rows) => add('IFCPROPERTYSET(' + gid() + ",$,'" + name + "',$," + list(rows) + ')');
  const types = [];
  for (let k = 0; k < 24; k++) types.push({ ref: '', ids: [], name: 'Type ' + (k + 1) });
  for (const [k, ty] of types.entries()) {
    const set = pset('Type_Data', [single('Model', 'text', 'M-' + k), single('Fire rating', 'text', 'REI ' + (30 + (k % 4) * 30)), single('Unit cost', 'number', 10 + k)]);
    ty.ref = add('IFCBUILDINGELEMENTPROXYTYPE(' + gid() + ",$,'" + ty.name + "',$,$," + list([set]) + ',$,$,$,.NOTDEFINED.)');
  }

  const contained = floors.map(() => []), byMaterial = [...materials, layered].map(() => []);
  const total = CLASSES.reduce((s, c) => s + c[2], 0);
  const classAt = [];
  for (const c of CLASSES) for (let k = 0; k < c[2]; k++) classAt.push(c);
  for (let e = 0; e < elements; e++) {
    const [cls, word] = classAt[e % total];
    const floor = e % storeys, col = Math.floor(e / storeys) % 60, row = Math.floor(e / (storeys * 60));
    // a 14-cornered outline, a little different for each element: 52 triangles once extruded
    const rx = 200 + (e % 7) * 25, ry = 120 + (e % 5) * 20;
    const corners = [];
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; corners.push(point([Math.round(Math.cos(a) * rx * 1000) / 1000, Math.round(Math.sin(a) * ry * 1000) / 1000])); }
    const outline = add('IFCPOLYLINE(' + list([...corners, corners[0]]) + ')');
    const profile = add('IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,' + outline + ')');
    const solid = add('IFCEXTRUDEDAREASOLID(' + profile + ',' + origin + ',' + up + ',' + num(600 + (e % 9) * 150) + ')');
    const shape = add('IFCPRODUCTDEFINITIONSHAPE($,$,' + list([add('IFCSHAPEREPRESENTATION(' + context + ",'Body','SweptSolid'," + list([solid]) + ')')]) + ')');
    const at = add('IFCLOCALPLACEMENT($,' + add('IFCAXIS2PLACEMENT3D(' + point([col * 900, row * 900, floor * 3000]) + ',$,$)') + ')');
    const head = gid() + ",$,'" + word + ' ' + (e + 1) + "',$,'" + word + ' ' + (e % 11) + "'," + at + ',' + shape + ",'T" + (e + 1) + "'";
    const el = add(cls + '(' + head + (cls === 'IFCFURNITURE' || cls === 'IFCBUILDINGELEMENTPROXY' ? ',$' : ',.NOTDEFINED.') + ')');
    contained[floor].push(el);
    types[e % types.length].ids.push(el);
    byMaterial[cls === 'IFCWALL' ? materials.length : e % materials.length].push(el);
    for (const [set, kind] of [['Element_Data', 'number'], ['Identity_Data', 'text']]) {
      const rows = [];
      for (let v = 0; v < values; v++) rows.push(v === values - 1 && kind === 'text' ? single('Checked', 'bool', e % 3 ? '.T.' : '.F.') : single(set.slice(0, 2) + ' value ' + (v + 1), kind, kind === 'number' ? ((e * (v + 1)) % 997) / 8 : 'Entry ' + ((e + v) % 53) + ' of the generated register'));
      add('IFCRELDEFINESBYPROPERTIES(' + gid() + ',$,$,$,' + list([el]) + ',' + pset(set, rows) + ')');
    }
  }
  for (const [s, ids] of contained.entries()) if (ids.length) add('IFCRELCONTAINEDINSPATIALSTRUCTURE(' + gid() + ',$,$,$,' + list(ids) + ',' + floors[s] + ')');
  for (const ty of types) if (ty.ids.length) add('IFCRELDEFINESBYTYPE(' + gid() + ',$,$,$,' + list(ty.ids) + ',' + ty.ref + ')');
  for (const [m, ids] of byMaterial.entries()) if (ids.length) add('IFCRELASSOCIATESMATERIAL(' + gid() + ',$,$,$,' + list(ids) + ',' + (m === materials.length ? layered : materials[m]) + ')');

  return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [DesignTransferView]'),'2;1');\nFILE_NAME('generated.ifc','2026-01-01T00:00:00',(''),(''),'','','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n"
    + out.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
}
