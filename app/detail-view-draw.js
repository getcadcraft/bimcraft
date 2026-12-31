/* SPDX-License-Identifier: Apache-2.0 */
/**
 * detail-view-draw.js — a detail file seen in the plane of a section or an elevation (FX.854). No DOM. The detail sits at the model's
 * own coordinates (detail-file.js), so the same plane cuts both: what a callout on that view shows of the file is drawn here, kept by
 * detail-view.js, and laid over the callout's view (rsu-sheets.js) for the screen, the sheets, PDF, DXF and DWG alike.
 *
 *   viewPlane(w, key, { levels, sections }) → { key, world, level, dir, o, far, line } | null     key = 'section:<GlobalId>' |
 *       'elevation:<side>'; world = the matrix of the level its heights are measured from (mm), o = a point of the cut (null: an elevation)
 *   drawDetail({ model, C, w }, plane, crop, { scale }) → packView()'s drawing     model = a loaded IfcModel result, C = its
 *       coordination matrix, w = a ModelWriter on it. Throws 'detailview.err.none' when nothing of it is in the frame
 *   recordOf(drawing, plane, crop, { file, on }) → what setDetailView keeps
 *   staleOf(record, plane, crop) → '' | 'moved' (the section or its level is not where it was) | 'frame' (the callout grew past it)
 *   shows(record, plane, crop) → whether the record belongs in this view at all (the same section or elevation, frames that meet)
 *   showDetail(view, record, plane, crop, detail) → the view with the record's drawing in place of the model's; view.fromDetail =
 *       { file, on, stale }. Notes, dimensions, tags, drafting, grids and frames of the view stay.
 *   nearPlane(elements, plane, crop, reach) → [keys]   elements (modelTriangles, in the plane's level) that reach into the frame
 *       within `reach` mm of the cut, or (an elevation) of the nearest surface in the frame
 */
import { readLevels } from './model-levels.js';
import { readMaterials } from './project-materials.js';
import { viewerToPlan } from './model-plan.js';
import { readSectionLines, sectionDir } from './res-sheets.js';
import { modelTriangles, projectView, elevationDirs, clipSeg, clipPoly } from './res-views.js';
import { sectionModel } from './wall-section-graphics.js';
import { jogView, jogSpans, clipPolyX } from './section-jog-view.js';
import { elementsInBox } from './detail-file.js';
import { packView } from './detail-view.js';

const none = () => { throw Object.assign(new Error('detailview.err.none'), { key: 'detailview.err.none' }); };
const boxOf = (c) => ({ x0: c[0], y0: c[1], x1: c[2], y1: c[3] });
const depth = (p, dir) => p[0] * dir[0] + p[1] * dir[1];

export function viewPlane(w, key, { levels = readLevels(w), sections = null } = {}) {
  const [kind, ref] = String(key).split(':');
  if (kind === 'elevation') {
    const dir = elevationDirs[ref], lv = levels.find((l) => Math.abs(l.elevation) < 1) || levels[0];   // as rsu-sheets.js draws them
    return dir && lv ? { key, world: w.storeyWorld(lv.id), level: lv.guid, dir, o: null, far: 0, line: null } : null;
  }
  const line = kind === 'section' && (sections || readSectionLines(w)).find((s) => s.guid === ref), lv = line && levels.find((l) => l.id === line.storey);
  if (!lv) return null;
  const { o, dir } = sectionDir(line);
  return { key, world: w.storeyWorld(lv.id), level: lv.guid, dir, o, far: line.depth || 0, line };
}

export function drawDetail({ model, C, w }, plane, crop, { scale = 0 } = {}) {
  const { dir, o, far, line } = plane, els = modelTriangles(model, viewerToPlan(C, plane.world));
  let walls = null;   // the file's own walls, so theirs are drawn with their layers, as in any section
  try {
    const lv = readLevels(w).find((l) => l.guid === plane.level);
    if (lv && same(w.storeyWorld(lv.id), plane.world)) walls = { ...sectionModel(w, lv.id, model.keyBase || 0), surfaces: null, materials: readMaterials(w) };
  } catch (e) { walls = null; }
  const one = (at) => projectView(els, { dir, ...(at ? { cut: { o: at }, far } : {}), box: boxOf(crop), detail: 'fine', scale: scale || 10, ...walls });
  const view = (line?.points && jogView(line, one, dir)) || one(o);
  const out = packView(view);
  if (!out.lines.length && !out.cuts.length) none();
  return out;
}

const r = (v, k) => Math.round(v * k) / k;
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= (i > 11 && i < 15 ? 0.5 : 2e-6));
const planeRow = (p) => ({ world: Array.from(p.world, (v, i) => r(v, i > 11 ? 1e3 : 1e6)), dir: p.dir.map((v) => r(v, 1e6)), at: p.o ? r(depth(p.o, p.dir), 1e3) : null, far: r(p.far, 1e3), ...(p.line?.points ? { jogs: p.line.points.flat().map((v) => r(v, 1e3)) } : {}) });
export const recordOf = (drawing, plane, crop, { file, on }) => ({ file, on, view: plane.key, crop: crop.map((v) => r(v, 100)), plane: planeRow(plane), ...drawing });

export function staleOf(record, plane, crop) {
  const a = record.plane, b = planeRow(plane), near = (x, y) => (x === null || y === null ? x === y : Math.abs(x - y) <= 0.5);
  if (!same(a.world, b.world) || a.dir.some((v, i) => Math.abs(v - b.dir[i]) > 2e-6) || !near(a.at, b.at) || !near(a.far, b.far)
    || (a.jogs || []).length !== (b.jogs || []).length || (a.jogs || []).some((v, i) => !near(v, b.jogs[i]))) return 'moved';
  const c = record.crop;
  return crop[0] < c[0] - 1 || crop[1] < c[1] - 1 || crop[2] > c[2] + 1 || crop[3] > c[3] + 1 ? 'frame' : '';
}
/** An id can be used again for another callout after an older BimCraft deleted the first: its record names another view or place. */
export const shows = (record, plane, crop) => record.view === plane.key && crop[0] < record.crop[2] && crop[2] > record.crop[0] && crop[1] < record.crop[3] && crop[3] > record.crop[1];

export function showDetail(view, record, plane, crop, detail = 'coarse') {
  const b = boxOf(crop), loops = (list) => list.map((lp) => clipPoly(lp, b)).filter((lp) => lp.length >= 3);
  const path = (pts) => pts.slice(1).map((q, i) => clipSeg([...pts[i], ...q], b)).filter(Boolean).map((l) => [[l[0], l[1]], [l[2], l[3]]]);
  const lines = record.lines.map((l) => clipSeg(l, b)).filter(Boolean).map((l) => [...l, null]);
  const cuts = record.cuts.map((c) => ({
    key: null, cls: c.cls, loops: loops(c.loops), detail, scale: 0, boundaries: [],   // scale 0: a sheet hatches for its own scale
    ...(c.layers && detail !== 'coarse' ? { layers: c.layers.map((l) => ({ ...l, polys: loops(l.polys), hatch: [] })), boundaries: c.boundaries.map((e) => ({ ...e, paths: e.paths.flatMap(path) })) } : {}),
  })).filter((c) => c.loops.length);
  const { faces, surfaces, ...rest } = view;   // the model's own
  return { ...rest, lines, cuts, bounds: b, crop: true, detail, warnings: [], ground: record.ground || !!view.ground, fromDetail: { file: record.file, on: record.on, stale: staleOf(record, plane, crop) } };
}

export function nearPlane(elements, plane, crop, reach) {
  const { dir, o, line } = plane, right = [dir[1], -dir[0]], keys = new Set();
  const seen = elements.map((e) => {   // x along the view, y the height, z the distance along the look
    const t = new Float64Array(e.tris.length);
    for (let i = 0; i < t.length; i += 3) { t[i] = e.tris[i] * right[0] + e.tris[i + 1] * right[1]; t[i + 1] = e.tris[i + 2]; t[i + 2] = depth([e.tris[i], e.tris[i + 1]], dir); }
    return { ...e, tris: t };
  });
  const take = (frame, z0, z1) => { for (const k of elementsInBox(seen, { crop: frame, z0, z1 })) keys.add(k); };
  if (line?.points) {
    for (const s of jogSpans(line, dir)) {   // each piece cuts at its own place, over its own stretch
      const f = [Math.max(crop[0] - s.shift, s.lo), crop[1], Math.min(crop[2] - s.shift, s.hi), crop[3]], d = depth(s.a, dir);
      if (f[2] > f[0]) take(f, d - reach, d + reach);
    }
  } else if (o) take(crop, depth(o, dir) - reach, depth(o, dir) + reach);
  else {
    let near = Infinity;
    for (const { cls, tris: t } of seen) {
      if (/GEOGRAPHIC|SITE/i.test(cls)) continue;   // the ground reaches past the building
      for (let i = 0; i < t.length; i += 9) {
        const xs = [t[i], t[i + 3], t[i + 6]], ys = [t[i + 1], t[i + 4], t[i + 7]];
        if (!(Math.max(...xs) > crop[0] + 1 && Math.min(...xs) < crop[2] - 1 && Math.max(...ys) > crop[1] + 1 && Math.min(...ys) < crop[3] - 1)) continue;
        // only the part of it in the frame: the far end of a slanting wall may be metres nearer
        const part = clipPolyX([0, 3, 6].map((k) => [t[i + k], t[i + k + 1], t[i + k + 2]]), crop[0], crop[2]).map(([x, y, z]) => [y, x, z]);
        for (const q of clipPolyX(part, crop[1], crop[3])) near = Math.min(near, q[2]);
      }
    }
    if (Number.isFinite(near)) take(crop, near - 1, near + reach);
  }
  return [...keys];
}
