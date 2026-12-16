/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — a tool's name, description and result are read by the assistant program, not shown to the person. */
/**
 * view-active.js — MW.684: `view_active`, the view the person has open (BimCraft's own module; read only).
 *
 *   viewActiveTool(C, host, { ToolError }) → tool definition for C.tool()
 *     host: { isOpen() → boolean, plan() → { on, layout, levelId, kind, callout, evKey } , levels() → [{ id, name, guid, elevation }],
 *             info() → { key, name, settings? } | null, range() → the view range in force, sheet() → { number, title, paper } | null,
 *             scales() → [{ ratio, label }], three() → { viewer, matrix, coordination, keyBase } | null, guidOf(key), levelName(expressId) }
 *
 * Lengths are millimeters (the units every BimCraft assistant tool speaks). Plan numbers (crop, view range) are in the level's plan;
 * 3D numbers (camera, section) are in the model's own axes (X east, Y north, Z up).
 * DOM-free: the conversion from the 3D scene to the model's axes is exported for Node tests.
 */
import { inv4 } from './ifc-util.js';

export const MAX_GUIDS = 1000;
const KEY_SPAN_DEFAULT = 2 ** 26;   // element keys of one model (ifc-model.js KEY_SPAN)
const r1 = (v) => Math.round(v * 10) / 10 + 0;   // + 0: never -0
const r4 = (v) => Math.round(v * 10000) / 10000 + 0;
const apply = (m, v, w) => [0, 1, 2].map((i) => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i] * w);

/**
 * The 3D scene (metres, Y up, the model moved to the origin) → the model's axes. matrix = where the model is placed in the scene,
 * coordination = the matrix it was loaded with (both column-major 4 × 4). → { point([x,y,z]) → mm, direction([x,y,z]) → unit }.
 */
export function sceneToModel(matrix, coordination) {
  const P = inv4(matrix), C = inv4(coordination);
  const conv = (v, w) => { const u = apply(C, apply(P, v, w), w); return [u[0], -u[2], u[1]]; };
  return {
    point: (v) => conv(v, 1).map((x) => r1(x * 1000)),
    direction: (v) => { const d = conv(v, 0), l = Math.hypot(...d) || 1; return d.map((x) => r4(x / l)); },
  };
}

const xyz = (p) => [p.x, p.y, p.z];
function bounds(points) {
  return { min: [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i]))), max: [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i]))) };
}

/** The 3D view: camera, section, hidden and isolated elements. */
export function threeState(three, guidOf, levelName = () => null, span = KEY_SPAN_DEFAULT) {
  const { viewer, matrix, coordination, keyBase = 0 } = three;
  const M = sceneToModel(matrix, coordination), cam = viewer.camera;
  const out = {
    camera: { eye: M.point(xyz(cam.position)), target: M.point(xyz(viewer.controls.target)), up: M.direction(xyz(cam.up)),
      projection: cam.isOrthographicCamera ? 'orthographic' : 'perspective', ...(cam.isOrthographicCamera ? {} : { fieldOfViewDeg: r1(cam.fov) }) },
  };
  const s = viewer.section;
  if (s && s.axis === 'box') {
    const corners = [];
    for (const cell of s.cells || [{ box: s.box }]) {
      const { min: a, max: b } = cell.box;
      for (let i = 0; i < 8; i++) corners.push(M.point(xyz(viewer.ifcPoint([i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]]))));
    }
    out.sectionBox = { ...bounds(corners), ...((s.cells?.length || 1) > 1 ? { volumes: s.cells.length } : {}),
      ...(viewer.sectionTurn ? { turnedDeg: r1(viewer.sectionTurn * 180 / Math.PI), note: 'The box is turned with the building; min and max are the bounds round it.' } : {}) };
  } else if (s && s.plane) {
    const n = xyz(s.plane.normal), c = s.plane.constant;
    out.sectionPlane = { from: s.axis, flipped: !!s.flip, point: M.point(n.map((x) => -c * x)), keepsSide: M.direction(n) };
  }
  // element keys of the open model only (a linked model's elements have no GlobalId to give here)
  const ids = (set) => {
    const own = [...set].filter((k) => k - keyBase >= 0 && k - keyBase < span);
    const guids = own.slice(0, MAX_GUIDS).map((k) => guidOf(k)).filter(Boolean);
    return { guids, count: set.size };
  };
  const vis = viewer.vis;
  if (vis.hidden.size) { const h = ids(vis.hidden); out.hidden = h.guids; out.hiddenCount = h.count; }
  if (vis.isolated) { const i = ids(vis.isolated); out.isolated = i.guids; out.isolatedCount = i.count; out.others = vis.ghost ? 'see-through' : 'hidden'; }
  const off = [];
  for (const L of viewer.layers?.values?.() || []) {
    if (L.model?.keyBase !== keyBase) continue;
    for (const [storey, g] of L.storeyGroups) if (!g.visible) off.push(levelName(storey) || String(storey));
  }
  if (off.length) out.hiddenLevels = off;
  return out;
}

const scaleOf = (ratio, scales) => (ratio > 0
  ? { ratio, label: scales.find((x) => x.ratio === ratio)?.label || '1:' + ratio }
  : { ratio: null, label: 'not set: fitted to the sheet' });

// levelHeight: what a plan with no top of its own reaches (its stored top is null or 0)
function rangeOut(r, levelHeight) {
  if (!(r.top > 0) && levelHeight > 0) r = { ...r, top: levelHeight };
  const n = (v) => (v === null || v === undefined ? null : r1(v));
  return { cut: n(r.cut), top: n(r.top), bottom: n(r.bottom), depth: n(r.depth), ...(r.detail ? { detail: r.detail } : {}), ...(r.template ? { template: r.template } : {}) };
}

/** The open view as one object. → null when no IFC model is open. */
export function activeView(host) {
  if (!host.isOpen()) return null;
  const units = 'mm';
  const three = () => { const t = host.three(); return t ? threeState(t, host.guidOf, host.levelName) : null; };
  const sheet = host.sheet();
  if (sheet) return { kind: 'sheet', name: [sheet.number, sheet.title].filter(Boolean).join(' '), ...sheet, units };
  const p = host.plan(), info = host.info() || {};
  if (p.evKey) {
    const set = info.settings || {};
    return { kind: p.evKey.startsWith('section:') ? (info.kind || 'section') : 'elevation', name: info.name || p.evKey, scale: scaleOf(set.scale, host.scales()),
      ...(set.crop ? { crop: set.crop } : {}), ...(set.detail ? { detail: set.detail } : {}), units };
  }
  if (!p.on || p.layout === '3d') {
    const t = three();
    return t ? { kind: '3D', name: '3D view', units, ...t } : null;
  }
  const lv = host.levels().find((l) => l.id === p.levelId) || null;
  const r = host.range() || {};
  const drafting = String(info.key || '').startsWith('drafting:');
  const out = { kind: drafting ? 'drafting view' : p.kind === 'rcp' ? 'ceiling plan' : 'plan', name: info.name || lv?.name || '',
    ...(lv && !drafting ? { level: { name: lv.name, guid: lv.guid, ...(Number.isFinite(lv.elevation) ? { elevation: r1(lv.elevation) } : {}) } } : {}),
    scale: scaleOf(r.scale, host.scales()), ...(drafting ? {} : { viewRange: rangeOut(r, lv?.height) }), ...(r.crop ? { crop: r.crop.map(r1) } : {}),
    ...(r.hiddenClasses?.size ? { hiddenClasses: [...r.hiddenClasses] } : {}), ...(r.hiddenGuids?.size ? { hiddenInView: [...r.hiddenGuids].slice(0, MAX_GUIDS) } : {}), units };
  if (p.layout === 'split') { const t = three(); if (t) out.beside3D = t; }
  return out;
}

export function viewActiveTool(host, { ToolError }) {
  return {
    name: 'view_active', group: 'read', untrusted: true, title: 'Which view is open',
    description: 'The view the person has open now: kind (plan, ceiling plan, section, elevation, sheet, drafting view, 3D) and name; for a plan its level, scale, view range (cut, top, bottom, depth above the level) and crop, and in the split layout the 3D view beside it (beside3D); in 3D the camera (eye, target, up, projection), section box or plane, and the GlobalIds of hidden and isolated elements. Lengths in millimeters: plan numbers in the level\'s plan, 3D numbers in the model\'s axes (Z up). Read only: nothing moves.',
    inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
    run: async () => {
      const v = activeView(host);
      if (!v) throw new ToolError('not_open', 'No IFC model is open in BimCraft.', { next: ['Ask the person to open a model.'] });
      return v;
    },
  };
}
