/* SPDX-License-Identifier: Apache-2.0 */
// plan-annos-items.js: the one drawing code for plan annotations (DOM-free; the screen, the PDF, the sheets and DXF all use it). See plan-annos.js.
import { annoMm, annoPt } from './anno-scale-bim.js';
import { headItems } from './anno-heads.js';
import { scaleGeometry } from './anno-symbols.js';
import { activeEnds, endShape } from './dim-ends.js';
// ---------------------------------------------------------------------------------------------------------------- one drawing code
/**
 * The primitives as sheet items (paper mm, y up): P maps plan mm → sheet mm, k = sheet mm per plan mm (= 1 / the view's ratio).
 * Items: { t: 'line', pts, w, g, dash? } · { t: 'fill', polys, g } · { t: 'text', s, x, y, size (pt), rot, align, bold }.
 */
export function annoItems(prims, P, k, o = {}) {   // o.paper: P-space units per paper mm (1 on a sheet)
  const out = [];
  const arcPts = (c, r, a0, a1) => { const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 36))), pts = []; for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; pts.push(P([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)])); } return pts; };
  for (const pr of prims || []) {
    if (pr.t === 'poly') out.push({ t: 'line', pts: pr.pts.map(P), w: pr.w || 0.13, g: 0, ...(pr.dash ? { dash: pr.dash } : {}) });
    else if (pr.t === 'paper') {   // MW.748: a symbol or a tag head, in paper mm round a plan point
      const geom = o.paper ? scaleGeometry(pr.geom, o.paper) : pr.geom;
      out.push(...headItems(geom, P(pr.at), [0, 1], {}, { centered: true }));
    }
    else if (pr.t === 'arc') out.push({ t: 'line', pts: arcPts(pr.c, pr.r, pr.a0, pr.a1), w: pr.w || 0.13, g: 0 });
    else if (pr.t === 'sym' && pr.tan && activeEnds().kind !== 'tick') {   // MW.1687: an angle dimension's arrow or dot
      const e = activeEnds(), sh = endShape(e.kind, e.size, P(pr.at), pr.tan, [-pr.tan[1], pr.tan[0]], 1, o.paper || 1);
      for (const l of sh.lines) out.push({ t: 'line', pts: l, w: pr.w || 0.13, g: 0 });
      if (sh.fills.length) out.push({ t: 'fill', polys: sh.fills, g: 0 });
    } else if (pr.t === 'sym') {
      const c = P(pr.at), ca = Math.cos(pr.rot || 0), sa = Math.sin(pr.rot || 0);
      const z = pr.tan ? activeEnds().size : 1;   // MW.1687: a tick of the project's size
      const pts = pr.off.map(([dx, dy]) => [c[0] + (dx * ca - dy * sa) * z, c[1] + (dx * sa + dy * ca) * z]);
      if (pr.closed) pts.push(pts[0]);
      if (pr.fill) out.push({ t: 'fill', polys: [pts.slice(0, -1)], g: 0 });
      else out.push({ t: 'line', pts, w: pr.w || 0.13, g: 0 });
    } else if (pr.t === 'text') {
      const c = P(pr.at), ca = Math.cos(pr.rot || 0), sa = Math.sin(pr.rot || 0), dx = pr.dx || 0, dy = (pr.dy || 0) - (pr.mid ? annoMm(pr.kind) / 2 : 0);
      out.push({ t: 'text', s: pr.s, x: c[0] + dx * ca - dy * sa, y: c[1] + dx * sa + dy * ca, size: annoPt(pr.kind) * (pr.k || 1), rot: pr.rot || 0, align: pr.align || 'center', bold: !!pr.bold });
    }
  }
  return out;
}
