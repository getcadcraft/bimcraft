/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: IFC file data; the words a person reads come from lang/en.json (industry.cityjson.*). */
/**
 * cityjson-mass.js: the buildings of a CityJSON city model as BimCraft building masses (MW.966), from the public CityJSON encoding.
 * A Building or BuildingPart with a ground surface comes in as ONE mass: that outline, raised to the eaves, with the set
 * CadCraft_SiteMass (floors, floor height, roof kind and pitch) and every attribute in CadCraft_CityModel; "Develop this mass"
 * then builds it (model-site-mass.js). Everything else stays a mesh (cityjson-read.js).
 *   cityjsonBuildings(d) → { masses: [{ id, type, pts (mm), z, floors, floorHeight, height, roof, pitch, footprint, heightFrom, attrs }], taken: Set, issues: Map }
 *   cityjsonToModel(text, { title }) → { text (IFC4), masses: n, facts, issues: [{ key, n }] }
 * No DOM: tools/bimcraft-test/cityjson-mass-test.mjs runs it in Node.
 */
import { cityRows } from './cityjson-classes.js';
import { cityjsonParse, cityjsonFrame, cityjsonToSolids } from './cityjson-read.js';
import { solidsToIfc } from './step-ifc.js';
import { ifcGuid, stepString } from './new-model.js';
import { simplifyRing } from './site-place.js';
import { ringArea as area } from './geom2d.js';

const DEPTH = { MultiSurface: 0, CompositeSurface: 0, Solid: 1, MultiSolid: 2, CompositeSolid: 2 };
const STOREY = 3000;
// CityGML's roof type code list and the plain words files use
const ROOFS = { 1000: 'flat', 2100: 'shed', 3100: 'gable', 3200: 'hip', 3400: 'mansard', 3500: 'hip' };
const WORDS = [[/mansard|mansarde/i, 'mansard'], [/gable|saddle|sattel|pitched/i, 'gable'], [/hip|walm|pyramid|tent|zelt/i, 'hip'], [/shed|mono ?pitch|skillion|lean|pult/i, 'shed'], [/barrel|arch|vault|tonne/i, 'barrel'], [/flat|flach|horizontal/i, 'flat']];
export function roofKindOf(v) {
  if (v === undefined || v === null || v === '') return '';
  if (/^\d+$/.test(String(v).trim())) return ROOFS[Number(v)] || '';
  return WORDS.find(([re]) => re.test(String(v)))?.[1] || '';
}
const attrOf = (a, ...names) => { for (const [k, v] of Object.entries(a)) if (names.includes(k.toLowerCase()) && v !== null && v !== '') return v; return undefined; };

/** Surfaces (ring of vertex indices) with their semantic type, over any nesting. */
function flatten(b, sem, depth, types, out) {
  if (depth > 0) { b.forEach((x, i) => flatten(x, Array.isArray(sem) ? sem[i] : sem, depth - 1, types, out)); return; }
  b.forEach((s, i) => { if (Array.isArray(s) && Array.isArray(s[0])) { const k = Array.isArray(sem) ? sem[i] : sem; out.push({ ring: s[0], type: Number.isInteger(k) ? types[k]?.type || '' : '' }); } });
}
/** The normal of a ring in 3D (Newell); its length is twice the area. */
function normal(P) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
  return [x, y, z];
}

export function cityjsonBuildings(d) {
  const { P } = cityjsonFrame(d);
  const masses = [], taken = new Set(), issues = new Map(), issue = (k) => issues.set(k, (issues.get(k) || 0) + 1);
  const objects = d.CityObjects;
  for (const [id, o] of Object.entries(objects)) {
    if (!/^Building(Part)?$/.test(o.type) || !o.geometry?.length) continue;
    const good = o.geometry.filter((g) => g.type in DEPTH);
    if (!good.length) continue;
    const rank = (g) => (g.semantics?.surfaces ? 100 : 0) + (parseFloat(g.lod) || 0);
    const g = good.reduce((a, b) => (rank(b) > rank(a) ? b : a));
    const list = [];
    flatten(g.boundaries, g.semantics?.values ?? null, DEPTH[g.type], g.semantics?.surfaces || [], list);
    const surf = list.filter((s) => s.ring.length >= 3).map((s) => ({ type: s.type, pts: s.ring.map(P) }));
    if (!surf.length) continue;
    let lo = Infinity, hi = -Infinity;
    for (const s of surf) for (const p of s.pts) { if (p[2] < lo) lo = p[2]; if (p[2] > hi) hi = p[2]; }
    let ground = surf.filter((s) => s.type === 'GroundSurface');
    // MW.1340: a storey part (floors, ceilings, inner walls) of a building that says its own ground is not a second mass
    if (!ground.length && o.type === 'BuildingPart' && (o.parents || []).some((p) => objects[p]?.geometry?.some((x) => x.semantics?.surfaces?.some((k) => k.type === 'GroundSurface')))) continue;
    if (!ground.length) ground = surf.filter((s) => s.pts.every((p) => p[2] - lo < 50));
    if (!ground.length) { issue('nofootprint'); continue; }
    const flat = (s) => s.pts.map((p) => [Math.round(p[0]), Math.round(p[1])]);
    const best = ground.reduce((a, b) => (Math.abs(area(flat(b))) > Math.abs(area(flat(a))) ? b : a));
    let pts = simplifyRing(flat(best).map((p) => [p[0] / 1000, p[1] / 1000]), 0.1).map((p) => [Math.round(p[0] * 1000), Math.round(p[1] * 1000)]);
    if (pts.length < 3 || Math.abs(area(pts)) < 1e6) { issue('nofootprint'); continue; }
    if (area(pts) < 0) pts.reverse();
    if (ground.length > 1) issue('grounds');
    const z = best.pts.reduce((s, p) => s + p[2], 0) / best.pts.length;

    const parent = o.parents?.[0] ? objects[o.parents[0]] : null;
    const attrs = { ...(parent?.attributes || {}), ...(o.attributes || {}) };
    // the roof surfaces say where the eaves are and how steep the roof is
    let eave = Infinity, slope = 0, weight = 0;
    for (const s of surf) {
      if (s.type !== 'RoofSurface') continue;
      for (const p of s.pts) eave = Math.min(eave, p[2] - z);
      const n = normal(s.pts), len = Math.hypot(n[0], n[1], n[2]);
      const deg = len > 0 ? (Math.acos(Math.min(1, Math.abs(n[2]) / len)) * 180) / Math.PI : 0;
      if (deg > 5) { slope += deg * len; weight += len; }
    }
    const roof = roofKindOf(attrOf(attrs, 'rooftype', 'roof_type', 'roofshape', 'roof:shape'));
    if (!roof && attrOf(attrs, 'rooftype', 'roof_type', 'roofshape', 'roof:shape') !== undefined) issue('rooftype');
    const pitch = weight ? Math.round(Math.min(75, Math.max(5, slope / weight))) : 30;
    const said = Number(attrOf(attrs, 'measuredheight', 'measured_height', 'height'));
    const height = said > 0 && said < 1000 ? said * 1000 : hi - z;
    const levels = Math.round(Number(attrOf(attrs, 'storeysaboveground', 'storeys_above_ground', 'building:levels')));
    const hasLevels = levels >= 1 && levels <= 200;
    let wall = height;
    if (roof && roof !== 'flat') {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const rise = (Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2) * Math.tan((pitch * Math.PI) / 180);
      wall = Number.isFinite(eave) && eave >= 2000 ? eave : Math.max(height - rise, height / 2);
    }
    if (!(wall > 0) && !hasLevels) { issue('noheight'); wall = STOREY; }
    const floors = hasLevels ? levels : Math.min(200, Math.max(1, Math.round(wall / STOREY)));
    let fh = wall / floors;
    if (!(fh >= 2000)) { fh = STOREY; issue('heights'); }
    fh = Math.round(fh);
    taken.add(id);
    masses.push({ id, type: o.type, pts, z: Math.round(z), floors, floorHeight: fh, height: fh * floors, roof, pitch, footprint: Math.abs(area(pts)) / 1e6, heightFrom: said > 0 || !hasLevels ? 'source' : 'levels', attrs });
  }
  return { masses, taken, issues };
}

const real = (n) => { const s = String(Math.round(n * 1e6) / 1e6); return /[.eE]/.test(s) ? s : s + '.'; };
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);   // names of masses

/** The masses appended to a small IFC4 text that already has a site and a Body context. */
function addMasses(base, masses) {
  const body = /#(\d+)=IFCGEOMETRICREPRESENTATIONSUBCONTEXT\('Body'/.exec(base)[1], site = /#(\d+)=IFCSITE\(/.exec(base)[1];
  let n = 0;
  for (const m of base.matchAll(/^#(\d+)=/gm)) n = Math.max(n, Number(m[1]));
  const lines = [], add = (s) => { lines.push('#' + (++n) + '=' + s + ';'); return '#' + n; };
  const S = stepString, g = () => S(ifcGuid());
  const up = add('IFCDIRECTION((0.,0.,1.))'), east = add('IFCDIRECTION((1.,0.,0.))');
  const origin = add('IFCAXIS2PLACEMENT3D(' + add('IFCCARTESIANPOINT((0.,0.,0.))') + ',' + up + ',' + east + ')');
  const made = [];
  const single = (name, type, value) => add(`IFCPROPERTYSINGLEVALUE(${S(name)},$,${type}(${value}),$)`);
  const pset = (of, name, props) => { const ps = add(`IFCPROPERTYSET(${g()},$,${S(name)},$,(${props.join(',')}))`); add(`IFCRELDEFINESBYPROPERTIES(${g()},$,$,$,(${of}),${ps})`); };
  masses.forEach((m, i) => {
    const at = add('IFCAXIS2PLACEMENT3D(' + add(`IFCCARTESIANPOINT((0.,0.,${real(m.z)}))`) + ',' + up + ',' + east + ')');
    const place = add(`IFCLOCALPLACEMENT($,${at})`);
    const pts = m.pts.map((p) => add(`IFCCARTESIANPOINT((${real(p[0])},${real(p[1])}))`));
    const curve = add(`IFCPOLYLINE((${[...pts, pts[0]].join(',')}))`);
    const profile = add(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,${curve})`);
    const solid = add(`IFCEXTRUDEDAREASOLID(${profile},${origin},${up},${real(m.height)})`);
    const rep = add(`IFCSHAPEREPRESENTATION(#${body},'Body','SweptSolid',(${solid}))`);
    const shape = add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    const name = clean(m.type + ' ' + m.id, 120);
    const id = add(`IFCBUILDINGELEMENTPROXY(${g()},$,${S(name)},'Building mass',$,${place},${shape},$,$)`);
    made.push(id);
    pset(id, 'CadCraft_SiteMass', [single('MassId', 'IFCLABEL', S('c' + (i + 1))), single('Floors', 'IFCINTEGER', m.floors), single('FloorHeight', 'IFCLENGTHMEASURE', real(m.floorHeight)), single('Height', 'IFCLENGTHMEASURE', real(m.height)),
      single('FootprintArea', 'IFCAREAMEASURE', real(Math.round(m.footprint * 100) / 100)), single('GrossFloorArea', 'IFCAREAMEASURE', real(Math.round(m.footprint * m.floors * 100) / 100)), single('Neighbor', 'IFCLABEL', S('yes')),
      single('HeightFrom', 'IFCLABEL', S(m.heightFrom)), single('Source', 'IFCLABEL', S('CityJSON')), ...(m.roof ? [single('RoofKind', 'IFCLABEL', S(m.roof)), single('RoofPitch', 'IFCREAL', real(m.pitch))] : [])]);
    const rows = cityRows(m.id, m.attrs).map(([k, v]) => single(k, 'IFCLABEL', S(v)));
    pset(id, 'CadCraft_CityModel', rows);
  });
  add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${g()},$,$,$,(${made.join(',')}),#${site})`);
  const end = base.lastIndexOf('ENDSEC;');
  return base.slice(0, end) + lines.join('\n') + '\n' + base.slice(end);
}

export function cityjsonToModel(text, { title = 'CityJSON', buildings = 'masses' } = {}) {
  const d = cityjsonParse(text);
  const B = buildings === 'surfaces' ? { masses: [], taken: new Set(), issues: new Map() } : cityjsonBuildings(d);   // MW.1063: Keep the surfaces = no masses
  const r = cityjsonToSolids(d, { skip: B.taken, classes: {} });
  let out = solidsToIfc(r.solids, { title, tag: 'CityJSON', note: 'CityJSON', from: 'CityJSON', groups: r.groups });
  out = out.replace(/^#\d+=IFCRELCONTAINEDINSPATIALSTRUCTURE\([^\n]*\$,\$,\(\),#\d+\);\n/m, '');   // no meshes left
  if (B.masses.length) out = addMasses(out, B.masses);
  const issues = new Map(r.issues.map((i) => [i.key, i]));
  for (const [k, n] of B.issues) issues.set(k, { key: k, n: (issues.get(k)?.n || 0) + n });
  const classes = { ...(r.facts.classes || {}) };
  if (B.masses.length) classes.IFCBUILDINGELEMENTPROXY = (classes.IFCBUILDINGELEMENTPROXY || 0) + B.masses.length;
  const names = { IFCCIVILELEMENT: 'IfcCivilElement', IFCGEOGRAPHICELEMENT: 'IfcGeographicElement', IFCFURNISHINGELEMENT: 'IfcFurnishingElement', IFCBUILDINGELEMENTPROXY: 'IfcBuildingElementProxy', IFCWALL: 'IfcWall', IFCROOF: 'IfcRoof', IFCSLAB: 'IfcSlab' };
  const counts = Object.entries(classes).map(([k, v]) => v + ' ' + (names[k] || k)).join(', ');
  return { text: out, masses: B.masses.length, facts: { ...r.facts, objects: r.facts.objects + B.masses.length, counts }, issues: [...issues.values()] };
}
