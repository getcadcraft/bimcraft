/* SPDX-License-Identifier: Apache-2.0 */
/**
 * alignments-3d.js: an IFC 4.3 file's alignments drawn as lines in the 3D view (IFC 4.3 across the suite, 0.11 IFC43.3). The curve is cc-ifc's
 * (geo-align.js segmentedCurve: horizontal segments, with the vertical profile applied when the alignment has one; cant is not applied there),
 * placed by the alignment's own placement. Display only: nothing is written to the file.
 *
 *   alignmentLines(file) → [{ id, name, pts: [[x, y, z] mm, …] }]       the file's own origin, millimetres, Z up (what ifc-place.js toViewer takes)
 *   mountAlignments3d({ ST }) → { draw(), clear() }                        draw(): the active IFC model's alignments in the viewer's overlay 'alignments'
 */
import { read43 } from './ifc/ifc43.js';
import { GeoCtx } from './ifc/geo-ctx.js';
import { segmentedCurve } from './ifc/geo-align.js';
import { apply } from './ifc/geo-math.js';
import { apply4 } from './ifc-util.js';
import { toViewer } from './ifc-place.js';

export function alignmentLines(file) {
  const out = [];
  if (file.schemaName !== 'IFC4X3') return out;
  const g = new GeoCtx(file), r = read43(file);
  const k = (g.lengthUnit || 1) * 1000;
  for (const al of r.alignments) {
    if (al.curve === null) continue;
    let c;
    try { c = segmentedCurve(g, al.curve); } catch (e) { continue; }
    if (!c || !c.pts || c.pts.length < 2) continue;
    let M = null;
    try { M = g.placement(g.ref(g.a(al.id, 'ObjectPlacement'))); } catch (e) { M = null; }
    out.push({ id: al.id, name: al.name, pts: c.pts.map((p) => { const w = M ? apply(M, p[0], p[1], p[2] || 0) : [p[0], p[1], p[2] || 0]; return [w[0] * k, w[1] * k, w[2] * k]; }) });
  }
  return out;
}

export function mountAlignments3d({ ST }) {
  const clear = () => { try { ST.viewer?.setOverlay?.('alignments', null); } catch (e) { /* no viewer yet */ } };
  function draw() {
    const v = ST.viewer, ed = ST.editor;
    if (!v?.setOverlay || ST.mode !== 'ifc' || !ed) { clear(); return; }
    let lines = [];
    try { lines = alignmentLines(ed.api.file(ed.mid)); } catch (e) { lines = []; }
    if (!lines.length) { clear(); return; }
    const C = ed.api.GetCoordinationMatrix(ed.mid);
    let MM = null;
    try { MM = v.modelMatrix?.(0) || null; } catch (e) { MM = null; }
    const V = (q) => { const p = toViewer(C, q); return MM ? apply4(MM, p[0], p[1], p[2]) : p; };
    const segs = [];
    for (const l of lines) for (let i = 0; i + 1 < l.pts.length; i++) segs.push([V(l.pts[i]), V(l.pts[i + 1])]);
    v.setOverlay('alignments', { lines: segs, color: '#d9480f', onTop: true });
  }
  return { draw, clear };
}
