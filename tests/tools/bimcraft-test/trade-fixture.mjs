/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1563: a small two-storey IFC4 building with something of every trade, written as text:
 * walls, floors (one load bearing), a roof, beams and columns, cold water and heating pipes (one heating pipe has no system and is
 * only connected to the other through its ports), ducts with air terminals, a cable tray, lights and one proxy. */
export function tradeBuilding() {
  const lines = [];
  let n = 0, g = 0;
  const e = (s) => { lines.push(`#${++n}=${s};`); return '#' + n; };
  const guid = () => "'0MW1563" + String(++g).padStart(15, '0') + "'";
  const f = (v) => (Number.isInteger(v) ? v + '.' : String(v));
  const pt = (...c) => e(`IFCCARTESIANPOINT((${c.map(f).join(',')}))`);
  const up = e('IFCDIRECTION((0.,0.,1.))'), east = e('IFCDIRECTION((1.,0.,0.))');
  const origin = e(`IFCAXIS2PLACEMENT3D(${pt(0, 0, 0)},${up},${east})`);
  const context = e(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${origin},$)`);
  const metre = e('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)');
  const units = e(`IFCUNITASSIGNMENT((${metre}))`);
  const project = e(`IFCPROJECT(${guid()},$,'Trades',$,$,$,$,(${context}),${units})`);
  const place = (rel, x, y, z) => { const p = pt(x, y, z), a = e(`IFCAXIS2PLACEMENT3D(${p},${up},${east})`); return e(`IFCLOCALPLACEMENT(${rel || '$'},${a})`); };
  const sitePl = place(null, 0, 0, 0);
  const site = e(`IFCSITE(${guid()},$,'Site',$,$,${sitePl},$,$,.ELEMENT.,$,$,$,$,$)`);
  const buildingPl = place(sitePl, 0, 0, 0);
  const building = e(`IFCBUILDING(${guid()},$,'House',$,$,${buildingPl},$,$,.ELEMENT.,$,$,$)`);
  const storeys = [['Ground', 0], ['First', 3]].map(([name, z]) => { const pl = place(sitePl, 0, 0, z); return { z, pl, held: [], id: e(`IFCBUILDINGSTOREY(${guid()},$,'${name}',$,$,${pl},$,$,.ELEMENT.,${f(z)})`) }; });
  const agg = (whole, parts) => e(`IFCRELAGGREGATES(${guid()},$,$,$,${whole},(${parts.join(',')}))`);
  agg(project, [site]); agg(site, [building]); agg(building, storeys.map((s) => s.id));
  /** An element that is a box: corner (x, y, z above its storey), size (w, d, h). */
  const box = (type, name, s, x, y, z, w, d, h, kind = null) => {
    const c = pt(w / 2, d / 2), at = e(`IFCAXIS2PLACEMENT2D(${c},$)`);
    const profile = e(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${at},${f(w)},${f(d)})`);
    const solid = e(`IFCEXTRUDEDAREASOLID(${profile},${origin},${up},${f(h)})`);
    const rep = e(`IFCSHAPEREPRESENTATION(${context},'Body','SweptSolid',(${solid}))`);
    const shape = e(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    const pl = place(storeys[s].pl, x, y, z);
    const id = e(`${type}(${guid()},$,'${name}',$,$,${pl},${shape},$${kind ? ',' + kind : ''})`);
    storeys[s].held.push(id);
    return id;
  };
  const slabs = [box('IFCSLAB', 'Ground floor', 0, 0, 0, -0.2, 10, 8, 0.2, '.FLOOR.'), box('IFCSLAB', 'Upper floor', 1, 0, 0, -0.2, 10, 8, 0.2, '.FLOOR.')];
  for (const s of [0, 1]) {
    box('IFCWALL', 'South', s, 0, 0, 0, 10, 0.3, 2.8, '$'); box('IFCWALL', 'North', s, 0, 7.7, 0, 10, 0.3, 2.8, '$');
  }
  box('IFCWALL', 'West', 0, 0, 0.3, 0, 0.3, 7.4, 2.8, '$'); box('IFCWALL', 'East', 0, 9.7, 0.3, 0, 0.3, 7.4, 2.8, '$');
  box('IFCWALL', 'Inner', 0, 5, 0.3, 0, 0.15, 3, 2.8, '$');
  box('IFCROOF', 'Roof', 1, -0.3, -0.3, 2.8, 10.6, 8.6, 0.3, '.FLAT_ROOF.');
  for (const [x, y] of [[0.4, 0.4], [9.3, 0.4], [0.4, 7.3], [9.3, 7.3]]) box('IFCCOLUMN', 'Column', 0, x, y, 0, 0.3, 0.3, 2.6, '.COLUMN.');
  box('IFCBEAM', 'Beam south', 0, 0.4, 0.4, 2.6, 9.2, 0.2, 0.2, '.BEAM.'); box('IFCBEAM', 'Beam north', 0, 0.4, 7.4, 2.6, 9.2, 0.2, 0.2, '.BEAM.');
  const cold = [box('IFCPIPESEGMENT', 'Cold 1', 0, 1, 1, 0.2, 4, 0.1, 0.1, '.RIGIDSEGMENT.'), box('IFCPIPESEGMENT', 'Cold 2', 1, 1, 1, 0.2, 4, 0.1, 0.1, '.RIGIDSEGMENT.')];
  const heat = box('IFCPIPESEGMENT', 'Heating 1', 0, 1, 2, 0.3, 5, 0.1, 0.1, '.RIGIDSEGMENT.');
  const heatLoose = box('IFCPIPESEGMENT', 'Heating 2', 0, 6, 2, 0.3, 2, 0.1, 0.1, '.RIGIDSEGMENT.');
  const duct = box('IFCDUCTSEGMENT', 'Duct', 0, 1, 4, 2.2, 7, 0.4, 0.3, '.RIGIDSEGMENT.');
  const terminals = [box('IFCAIRTERMINAL', 'Diffuser 1', 0, 2, 4, 2.0, 0.4, 0.4, 0.2, '.DIFFUSER.'), box('IFCAIRTERMINAL', 'Diffuser 2', 0, 6, 4, 2.0, 0.4, 0.4, 0.2, '.DIFFUSER.')];
  box('IFCCABLECARRIERSEGMENT', 'Tray', 0, 1, 6, 2.3, 8, 0.3, 0.1, '.CABLETRAYSEGMENT.');
  for (const x of [3, 5, 7]) box('IFCLIGHTFIXTURE', 'Light', 0, x, 3, 2.55, 0.3, 0.3, 0.1, '.POINTSOURCE.');
  box('IFCBUILDINGELEMENTPROXY', 'Thing', 0, 7, 5, 0, 0.6, 0.6, 0.6, '$');
  for (const s of storeys) e(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},$,$,$,(${s.held.join(',')}),${s.id})`);
  const system = (name, type, members) => { const id = e(`IFCDISTRIBUTIONSYSTEM(${guid()},$,'${name}',$,$,$,.${type}.)`); e(`IFCRELASSIGNSTOGROUP(${guid()},$,$,$,(${members.join(',')}),$,${id})`); };
  system('Cold water', 'DOMESTICCOLDWATER', cold); system('Heating', 'HEATING', [heat]); system('Supply air', 'AIRCONDITIONING', [duct, ...terminals]);
  const port = (el) => { const p = e(`IFCDISTRIBUTIONPORT(${guid()},$,'Port',$,$,$,$,.SOURCEANDSINK.,.PIPE.,.HEATING.)`); e(`IFCRELNESTS(${guid()},$,$,$,${el},(${p}))`); return p; };
  const a = port(heat), b = port(heatLoose);
  e(`IFCRELCONNECTSPORTS(${guid()},$,$,$,${a},${b},$)`);
  const yes = e("IFCPROPERTYSINGLEVALUE('LoadBearing',$,IFCBOOLEAN(.T.),$)");
  const pset = e(`IFCPROPERTYSET(${guid()},$,'Pset_SlabCommon',$,(${yes}))`);
  e(`IFCRELDEFINESBYPROPERTIES(${guid()},$,$,$,(${slabs[1]}),${pset})`);
  return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');\nFILE_NAME('trades.ifc','2026-12-24T00:00:00',(''),(''),'test','test','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n${lines.join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
}
/** What the fixture holds, by trade: walls 7 + roof + ground floor; 4 columns, 2 beams, the load-bearing floor. */
export const TRADE_COUNTS = { arch: 9, struct: 7, plumb: 2, hvac: 5, elec: 4, other: 1 };
