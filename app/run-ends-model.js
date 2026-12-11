/* SPDX-License-Identifier: Apache-2.0 */
/**
 * run-ends-model.js: the run ends of the open model (MW.302). collectEnds(ed) → [end] (run-ends.js describes an end)
 *   drawn runs and equipment: the ports the routing tools wrote (mep/ports.js), an open run end, a connection of equipment, an open port another
 *     program wrote; world mm from the storey's own matrix
 *   opened models: IfcPipeSegment, IfcDuctSegment, IfcCableCarrierSegment and IfcCableSegment that have no port of their own and whose shape is ONE
 *     extruded circle, rectangle or ellipse: the centres of its two end caps. A bent, flexible or any other shape gives no end (never a guess).
 */
import { ModelWriter } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { readPorts } from './mep/ports.js';
import { readRuns } from './mep-model.js';
import { endsFromPorts, sweepEnds } from './run-ends.js';

const SEG = [['IFCPIPESEGMENT', 'pipe'], ['IFCDUCTSEGMENT', 'duct'], ['IFCCABLECARRIERSEGMENT', 'tray'], ['IFCCABLESEGMENT', 'cable']];
const num = (v) => { const n = Number(val(v)); return Number.isFinite(n) ? n : null; };

function pointOf(api, mid, h, u) { const p = h ? api.GetLine(mid, h.value ?? h, false) : null; return p && p.Coordinates ? [...p.Coordinates.map((c) => (num(c) ?? 0) * u), 0, 0, 0].slice(0, 3) : null; }
function frameOf(api, mid, h, u) {
  const a = h ? api.GetLine(mid, h.value ?? h, false) : null;
  if (!a) return { origin: [0, 0, 0] };
  const dir = (x) => { const d = x ? api.GetLine(mid, x.value, false) : null; return d?.DirectionRatios ? [...d.DirectionRatios.map((c) => num(c) ?? 0), 0, 0, 0].slice(0, 3) : null; };
  return { origin: pointOf(api, mid, a.Location, u) || [0, 0, 0], axis: dir(a.Axis), ref: dir(a.RefDirection) };
}
/** The one extruded solid of an element's body, as run-ends.js sweepEnds wants it, or null. */
export function plainSolid(api, mid, line, u) {
  const reps = (line.Representation && api.GetLine(mid, line.Representation.value, false)?.Representations) || [];
  const items = [];
  for (const rh of reps) {
    const rep = api.GetLine(mid, rh.value, false);
    for (const ih of rep?.Items || []) items.push(api.GetLine(mid, ih.value, false));
  }
  const solids = items.filter((x) => x && /ExtrudedAreaSolid$/i.test(x.constructor?.name || ''));
  const others = items.filter((x) => x && !/ExtrudedAreaSolid$/i.test(x.constructor?.name || '') && !/(PolyLine|Curve|GeometricSet|Polyline)/i.test(x.constructor?.name || ''));
  if (solids.length !== 1 || others.length) return null;
  const s = solids[0], prof = s.SweptArea ? api.GetLine(mid, s.SweptArea.value, false) : null;
  const cn = prof?.constructor?.name || '';
  let profile = null;
  const at2 = (() => { const pl = prof?.Position ? api.GetLine(mid, prof.Position.value, false) : null; const loc = pl?.Location ? api.GetLine(mid, pl.Location.value, false) : null; return loc?.Coordinates ? [(num(loc.Coordinates[0]) || 0) * u, (num(loc.Coordinates[1]) || 0) * u] : [0, 0]; })();
  if (/^IfcCircleProfileDef$/i.test(cn)) profile = { type: 'circle', r: (num(prof.Radius) || 0) * u, at: at2 };
  else if (/^IfcRectangleProfileDef$/i.test(cn)) profile = { type: 'rect', x: (num(prof.XDim) || 0) * u, y: (num(prof.YDim) || 0) * u, at: at2 };
  else if (/^IfcEllipseProfileDef$/i.test(cn)) profile = { type: 'ellipse', a: (num(prof.SemiAxis1) || 0) * u, b: (num(prof.SemiAxis2) || 0) * u, at: at2 };
  if (!profile) return null;
  const d = s.ExtrudedDirection ? api.GetLine(mid, s.ExtrudedDirection.value, false) : null;
  const dir = d?.DirectionRatios ? [...d.DirectionRatios.map((c) => num(c) ?? 0), 0, 0, 0].slice(0, 3) : [0, 0, 1];
  return { profile, position: frameOf(api, mid, s.Position, u), dir, depth: (num(s.Depth) || 0) * u };
}

export function collectEnds(ed) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const api = w.api, mid = w.mid, u = w.unitMm;
  const storeyM = new Map();
  const worldOf = (storey, p) => {
    if (storey === null || storey === undefined) return p;
    if (!storeyM.has(storey)) storeyM.set(storey, w.storeyWorld(storey));
    const M = storeyM.get(storey);
    return [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
  };
  let ports = [], runs = [];
  try { ports = readPorts(w); runs = readRuns(w); } catch (e) { console.error(e); }
  for (const p of ports) { try { const el = p.owner != null ? api.GetLine(mid, p.owner, false) : null; p.ownerName = el ? val(el.Tag) || val(el.Name) || '' : ''; } catch (e) { p.ownerName = ''; } }
  const out = endsFromPorts({ ports, runs, worldOf });
  const withPorts = new Set(ports.map((p) => p.owner).filter((x) => x != null));
  for (const [cls, kind] of SEG) {
    let list = [];
    try { list = ids(api, mid, cls, true); } catch (e) { list = []; }
    for (const id of list) {
      if (withPorts.has(id)) continue;
      const line = api.GetLine(mid, id, false);
      if (!line?.ObjectPlacement) continue;
      let ends = null;
      try {
        const solid = plainSolid(api, mid, line, u);
        const M = api.GetWorldTransformMatrix(mid, line.ObjectPlacement.value).slice();
        M[12] *= u; M[13] *= u; M[14] *= u;
        ends = solid ? sweepEnds(solid, M, u) : null;
      } catch (e) { ends = null; }
      for (const e of ends || []) out.push({ ...e, kind, system: '', name: val(line.Name) || '', owner: id, ownerName: val(line.Tag) || val(line.Name) || '', run: val(line.GlobalId), nominal: null });
    }
  }
  return out;
}
