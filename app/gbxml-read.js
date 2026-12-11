/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * gbxml-read.js — a gbXML energy model (Green Building XML, the open schema at gbxml.org) read into solids for BimCraft (0.14 CVT.3 lane D).
 * Written from the public gbXML schema: every Surface has a PlanarGeometry > PolyLoop of CartesianPoints (x y z), a surfaceType (ExteriorWall,
 * InteriorWall, Roof, Ceiling, InteriorFloor, SlabOnGrade, Shade, Air, …) and may hold Openings (windows, doors, skylights) with their own PolyLoop.
 * Surfaces of one type become one mesh element each ("Exterior wall"), openings one per kind; the spaces, storeys and areas are counted.
 * Not carried over: constructions and materials, schedules, loads, zones, systems, the "Rectangular" parametric geometry, shading surface detail
 * beyond the polygon, results. Openings are drawn on their surface, not cut out of it.
 *   gbxmlToSolids(text) → { solids, facts: { surfaces, openings, spaces, storeys, unit }, issues: [{ key, n }] }
 */
import { parseXml } from './interop/xml.js';
import { polygon3, mesh } from './industry-geom.js';

const UNIT = { meters: 1000, metres: 1000, centimeters: 10, millimeters: 1, kilometers: 1e6, feet: 304.8, inches: 25.4, yards: 914.4, miles: 1609344 };
const local = (t) => String(t).replace(/^[^:]+:/, '');
const kids = (n, tag) => n.children.filter((c) => local(c.tag) === tag);
const first = (n, tag) => kids(n, tag)[0] || null;
const words = (s) => String(s).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()).replace(/ ([A-Z])/g, (m) => m.toLowerCase());
const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };

function loopOf(geom, k) {
  const pg = geom && first(geom, 'PlanarGeometry');
  const loop = pg && first(pg, 'PolyLoop');
  if (!loop) return null;
  const pts = [];
  for (const p of kids(loop, 'CartesianPoint')) {
    const c = kids(p, 'Coordinate').map((x) => parseFloat(x.text));
    if (c.length >= 3 && c.every(Number.isFinite)) pts.push([c[0] * k, c[1] * k, c[2] * k]);
  }
  return pts.length >= 3 ? pts : null;
}

export function gbxmlToSolids(text) {
  let root;
  try { root = parseXml(text); } catch (e) { fail('gbxml.err.xml', { why: e && e.message }); }
  if (local(root.tag).toLowerCase() !== 'gbxml') fail('gbxml.err.root');
  const lengthUnit = String(root.attrs.lengthUnit || 'Meters');
  const k = UNIT[lengthUnit.toLowerCase()];
  if (!k) fail('gbxml.err.unit', { unit: lengthUnit });
  const groups = new Map();
  const add = (name, pts) => {
    const p = polygon3(pts);
    if (!p) return false;
    let g = groups.get(name); if (!g) { g = mesh(); groups.set(name, g); }
    g.add(p.positions, p.indices);
    return true;
  };
  const issues = new Map();
  const issue = (key) => issues.set(key, (issues.get(key) || 0) + 1);
  const facts = { surfaces: 0, openings: 0, spaces: 0, storeys: 0, unit: lengthUnit };
  const walk = (n) => {
    const t = local(n.tag);
    if (t === 'Surface') {
      const pts = loopOf(n, k);
      if (pts && add(words(n.attrs.surfaceType || 'Surface'), pts)) facts.surfaces++; else issue('surfaces');
      for (const o of kids(n, 'Opening')) {
        const op = loopOf(o, k);
        if (op && add(words(o.attrs.openingType || 'Opening'), op)) facts.openings++; else issue('openings');
      }
      return;
    }
    if (t === 'Space') facts.spaces++;
    if (t === 'BuildingStorey') facts.storeys++;
    for (const c of n.children) walk(c);
  };
  walk(root);
  if (!groups.size) fail('gbxml.err.empty');
  const solids = [...groups].map(([name, m]) => m.solid(name));
  return { solids, facts, issues: [...issues].map(([key, n]) => ({ key, n })) };
}
