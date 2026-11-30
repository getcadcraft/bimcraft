/* SPDX-License-Identifier: Apache-2.0 */
/**
 * alignments-bim.js: the IFC 4.3 alignments of an open file, as BimCraft lists them (IFC 4.3 across the suite, 0.11 IFC43.3). DOM-free.
 * BimCraft CARRIES them: open, show, keep, save them as they are; drawing and editing an alignment is CivilCraft's job. Read-only: nothing
 * here writes a line, so a save that edited something else leaves every alignment line byte for byte as it was (IfcFile rewrites only the
 * lines that were edited).
 *
 *   readAlignments(file) → [{ id, name, predefined, length (m) | null, start (m) | null, end (m) | null, segments: { horizontal, vertical, cant },
 *                             hasProfile, hasCant, referents: [{ id, name, station, predefined }] }]
 *     file = cc-ifc's IfcFile (api.file(modelID)); the length and referents come from ifc43.js read43; start = the lowest station referent
 *     (Pset_Stationing.Station of an IfcReferent with .STATION.), else the lowest referent station, else 0; end = start + length.
 *     hasProfile = an IfcAlignmentVertical nests in the alignment; hasCant = an IfcAlignmentCant does.
 *   stationText(m) → '1+000.00'   (a station in metres, the road convention: km/thousand + metres)
 */
import { read43 } from './ifc/ifc43.js';
import { GeoCtx } from './ifc/geo-ctx.js';

export function stationText(m) {
  if (typeof m !== 'number' || !Number.isFinite(m)) return '';
  const neg = m < 0, a = Math.abs(m), k = Math.floor(a / 1000), r = a - k * 1000;
  return (neg ? '-' : '') + k + '+' + r.toFixed(2).padStart(6, '0');
}

export function readAlignments(file, r43 = null) {
  const g = new GeoCtx(file);
  const r = r43 || read43(file);
  const nested = new Map();   // alignment id → [nested object ids]
  for (const rel of file.ofType('IFCRELNESTS')) {
    const up = g.ref(g.a(rel, 'RelatingObject'));
    if (up === null || !g.isA(up, 'IFCALIGNMENT')) continue;
    const list = nested.get(up) || [];
    list.push(...g.refs(g.a(rel, 'RelatedObjects')));
    nested.set(up, list);
  }
  const segmentsOf = (layout) => {
    let n = 0;
    for (const rel of file.ofType('IFCRELNESTS')) if (g.ref(g.a(rel, 'RelatingObject')) === layout) n += g.refs(g.a(rel, 'RelatedObjects')).length;
    return n;
  };
  return r.alignments.map((al) => {
    const kids = nested.get(al.id) || [];
    const of = (up) => kids.filter((k) => g.isA(k, up));
    const hor = of('IFCALIGNMENTHORIZONTAL'), ver = of('IFCALIGNMENTVERTICAL'), cant = of('IFCALIGNMENTCANT');
    const stations = al.referents.filter((x) => typeof x.station === 'number');
    const byStation = (a, b) => a.station - b.station;
    const first = stations.filter((x) => x.predefined === 'STATION').sort(byStation)[0] || [...stations].sort(byStation)[0] || null;
    const start = first ? first.station : (al.length !== null ? 0 : null);
    return {
      id: al.id, name: al.name, predefined: al.predefined, length: al.length, start, end: start !== null && al.length !== null ? start + al.length : null,
      segments: { horizontal: hor.reduce((n, x) => n + segmentsOf(x), 0), vertical: ver.reduce((n, x) => n + segmentsOf(x), 0), cant: cant.reduce((n, x) => n + segmentsOf(x), 0) },
      hasProfile: ver.length > 0, hasCant: cant.length > 0, referents: al.referents,
    };
  });
}
