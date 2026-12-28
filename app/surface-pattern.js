/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — geometry and file-format text only; the words on screen are in surface-pattern-ui.js and elev-surface-ui.js. */
/**
 * surface-pattern.js — a material's SURFACE pattern, drawn on the faces of walls, floors and roofs that an elevation or a section SEES
 * (not cuts), and where it sits on each face (MW.706). The cut fill stays as it was (wall-section-graphics.js).
 *
 *   The material (project-materials.js) names the pattern: surfacePattern = 'diagonal' | 'cross' | 'earth' | 'pat:NAME' (the project's own
 *   hatch patterns, hatch-patterns.js), surfaceScale (times the cut fill's scale, 1), surfaceColor. The OUTERMOST layer of an element's type
 *   gives it: a wall's two faces (Left = the +normal side of a → b, Right), the top layer of a floor or a roof (Top).
 *   Where the pattern sits is kept on the ELEMENT, per face side: property set CadCraft_SurfacePattern, rows <Side>X, <Side>Y (mm, the start
 *   point in the face's own axes) and <Side>Angle (degrees, counter-clockwise), written as IFCREAL. No row, or 0, 0, 0 = as drawn before.
 *   The face's axes: e1 = to the right of a viewer facing the face, e2 = up the face; the origin is the wall's start point at the storey's
 *   floor, or the lowest corner of a floor's or a roof's plan box.
 *
 *   faceFrame(N) → { e1, e2 }                      readPlacement(w, id) → { Left: { origin, angle }, … }
 *   changeSurface(guids, side, change) → op        change = { origin: [x|null, y|null], angle } or { reset: true }
 *   surfaceSpecs(w, walls, keyBase, materials?) → Map key → spec   (keyBase + element id; walls = the storey's walls in its axes)
 *   surfaceView({ view, surfaces, dir, right, scale, visible, X, Y, s, clip }) → [entry]   called by res-views.js projectMeshView
 *   viewToFace(plane, [x, y]) → [u, v] | null       a point of the view, on a face seen
 */
import { placeOf, cleanOrigin, cleanAngle, inFrame, placedFamilies } from './drafting-pattern.js';
import { patSegments, patScale, isPatKey, nameOfKey } from './hatch-patterns.js';
import { patternFamilies } from './drafting.js';

export const SURF_PSET = 'CadCraft_SurfacePattern';
export const SIDES = ['Left', 'Right', 'Top'];
export const SURFACE_PATTERNS = ['diagonal', 'cross', 'earth'];   // built in; the project's own patterns are 'pat:NAME'
export const isSurfacePattern = (v) => typeof v === 'string' && (SURFACE_PATTERNS.includes(v) || isPatKey(v));
const MAX_SEGS = 60000, MAX_LOOPS = 3000;
const round = (v, n = 6) => Math.round(v * 10 ** n) / 10 ** n;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a); return l > 1e-12 ? a.map((v) => v / l) : null; };

/** The axes of a face with unit normal N: e1 to the right of a viewer facing it, e2 up it (a flat top: x and y). */
export function faceFrame(N) {
  const h = Math.hypot(N[0], N[1]);
  const e1 = h > 1e-6 ? [-N[1] / h, N[0] / h, 0] : [1, 0, 0];
  return { e1, e2: cross(N, e1) };
}

// ---------------------------------------------------------------- where it sits: kept on the element
export function readPlacement(w, id) {
  const ps = w.readPset(id, SURF_PSET), out = {};
  if (!ps) return out;
  for (const s of SIDES) {
    const at = placeOf({ patternOrigin: [ps[s + 'X'], ps[s + 'Y']], patternAngle: ps[s + 'Angle'] });
    if (at) out[s] = at;
  }
  return out;
}
const rowsOf = (side, at) => [[side + 'X', 'IFCREAL', round(at.origin[0])], [side + 'Y', 'IFCREAL', round(at.origin[1])], [side + 'Angle', 'IFCREAL', round(at.angle, 9)]];
/** One face side of some elements: its start point (either number alone too) and angle, or back to as drawn (`reset`). One change. */
export function changeSurface(guids, side, change, { op, refuse }) {
  if (!SIDES.includes(side)) refuse('model.err.length');
  return op((w) => {
    const ids = [];
    for (const g of new Set(guids)) {
      const id = w.productByGuid(g);
      if (!id) continue;
      const was = placeOf({ patternOrigin: [w.readPset(id, SURF_PSET)?.[side + 'X'], w.readPset(id, SURF_PSET)?.[side + 'Y']], patternAngle: w.readPset(id, SURF_PSET)?.[side + 'Angle'] }) || { origin: [0, 0], angle: 0 };
      let at = { origin: [0, 0], angle: 0 };
      if (!change.reset) {
        const o = change.origin || [null, null];
        at = { origin: [0, 1].map((k) => (o[k] === null || o[k] === undefined ? was.origin[k] : Number(o[k]))), angle: change.angle === undefined || change.angle === null ? was.angle : Number(change.angle) };
        if (![...at.origin, at.angle].every(Number.isFinite)) refuse('model.err.length');
        at = { origin: cleanOrigin(at.origin), angle: cleanAngle(at.angle) };
      }
      w.upsertPset(id, SURF_PSET, rowsOf(side, at));
      ids.push(id);
    }
    if (!ids.length) refuse('model.err.length');
    return { id: ids[0], ids };
  });
}

// ---------------------------------------------------------------- which faces have a pattern
const outerLayers = (layers) => {
  const real = (layers || []).filter((l) => l.kind !== 'cavity' && l.t > 0 && l.materialId);
  return { first: real[0] || null, last: real[real.length - 1] || null };
};
/** What a material says about its surface, with the lines of an own pattern; null = none. */
export function surfaceOf(mat) {
  if (!mat || !isSurfacePattern(mat.surfacePattern)) return null;
  if (isPatKey(mat.surfacePattern) && !mat.surfaceLines) return null;
  return { pattern: mat.surfacePattern, lines: mat.surfaceLines || null, mult: mat.surfaceScale > 0 ? mat.surfaceScale : 1, color: /^#[0-9a-f]{6}$/i.test(mat.surfaceColor || '') ? mat.surfaceColor : '#333333', material: mat.id, name: mat.name };
}
/**
 * The elements of a model whose outer layer's material has a surface pattern: key (keyBase + element id) → spec
 * { id, guid, kind: 'wall' | 'floor' | 'roof', a, n, z0 (walls), sides: { Left, Right, Top → surfaceOf }, place: readPlacement }.
 * `walls` are readWalls' walls (in the view's axes when keyBase is a storey's); `readers` are the model's own readers (injected so that
 * this file imports no model code): { materials, floorTypes, roofTypes, floors, roofs, readPlacement }.
 */
export function surfaceSpecs(w, walls, keyBase, R) {
  const out = new Map();
  let mats;
  try { mats = new Map(R.materials(w).map((m) => [m.id, m])); } catch (e) { return out; }
  if (![...mats.values()].some((m) => isSurfacePattern(m.surfacePattern))) return out;
  const put = (id, spec, keys = [id]) => {
    if (!Object.keys(spec.sides).length) return;
    spec.id = id; spec.place = R.readPlacement(w, id);
    for (const k of keys) out.set(keyBase + k, spec);
  };
  for (const wl of walls || []) {
    if (wl.bulge || !wl.assembly) continue;
    const { first, last } = outerLayers(wl.assembly.layers), sign = wl.extSide === 'right' ? -1 : 1;
    const left = surfaceOf(mats.get((sign > 0 ? first : last)?.materialId)), right = surfaceOf(mats.get((sign > 0 ? last : first)?.materialId));
    const L = Math.hypot(wl.b[0] - wl.a[0], wl.b[1] - wl.a[1]) || 1;
    put(wl.id, { guid: wl.guid, kind: 'wall', a: wl.a, n: [-(wl.b[1] - wl.a[1]) / L, (wl.b[0] - wl.a[0]) / L], z0: wl.z ?? wl.baseOffset ?? 0, sides: { ...(left ? { Left: left } : {}), ...(right ? { Right: right } : {}) } });
  }
  const top = (kind, typeKey) => { const rec = (kind === 'roof' ? R.roofTypes(w) : R.floorTypes(w)).find((r) => r.key === typeKey); return surfaceOf(mats.get(outerLayers(rec?.layers).first?.materialId)); };
  for (const f of [...(R.floors(w) || [])]) { if (!f.typeKey) continue; const s = top('floor', f.typeKey); if (s) put(f.id, { guid: f.guid, kind: 'floor', sides: { Top: s } }); }
  for (const r of R.roofs(w) || []) { if (!r.typeKey) continue; const s = top('roof', r.typeKey); if (s) put(r.id, { guid: r.guid, kind: 'roof', sides: { Top: s } }, [r.id, ...(r.parts || [])]); }
  return out;
}

// ---------------------------------------------------------------- drawn in a view
/** The pattern's line families at paper scale for a surface: [] when it has none (dots, zigzags). */
export function familiesFor(sf, viewScale) {
  const base = sf.lines ? patScale(sf.lines, viewScale) : viewScale / 75, k = base * sf.mult;
  if (isPatKey(sf.pattern)) return { k, fam: sf.lines.map((f) => ({ angle: f.angle, x: f.x * k, y: f.y * k, dx: f.dx * k, dy: f.dy * k, dashes: f.dashes.map((v) => v * k) })) };
  return { k, fam: patternFamilies({ pattern: sf.pattern, scale: k }) || [] };
}
const planeId = (N, c) => N.map((v) => Math.round(v * 100)).join(',') + '@' + Math.round(c / 5);

/**
 * The patterns on one view's faces. `view` = projectMeshView's list [{ key, tri (view coords x, y = z, depth), src (plan mm) }];
 * `visible(px, py, d)`, `X`, `Y` and `s` = its depth buffer (a point seen, view mm → pixels, pixels per mm); `clip(seg)` cuts to the box.
 * → [{ key, guid, side, color, pattern, segs: [x1, y1, x2, y2, …], loops: [[x, y]…], plane, place }] — `loops`: the triangles seen (for a
 * hatch in DWG / DXF), `place`: the pattern as a hatch needs it, only for a face square to the view.
 */
export function surfaceView({ view, surfaces, dir, right, scale, visible, X, Y, s, clip }) {
  const out = [];
  let total = 0;
  const at3 = (t, k) => [t[3 * k] * right[0] + t[3 * k + 2] * dir[0], t[3 * k] * right[1] + t[3 * k + 2] * dir[1], t[3 * k + 1]];
  for (const v of view) {
    const spec = surfaces.get(v.key);
    if (!spec) continue;
    const groups = new Map();
    let lo = null;
    if (spec.kind !== 'wall') { lo = [Infinity, Infinity, Infinity]; for (let i = 0; i < v.src.length; i += 3) for (let k = 0; k < 3; k++) lo[k] = Math.min(lo[k], v.src[i + k]); }
    for (const t of v.tri) {
      const P = [at3(t, 0), at3(t, 1), at3(t, 2)], N0 = unit(cross([P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]]));
      if (!N0) continue;
      let side = null, N = null;
      if (spec.kind === 'wall') {
        if (Math.abs(N0[2]) > 0.2) continue;
        const n3 = [spec.n[0], spec.n[1], 0], par = Math.abs(dot3(N0, n3));
        if (par < 0.97) continue;
        const off = ((P[0][0] + P[1][0] + P[2][0]) / 3 - spec.a[0]) * spec.n[0] + ((P[0][1] + P[1][1] + P[2][1]) / 3 - spec.a[1]) * spec.n[1];
        side = off > 0 ? 'Left' : 'Right';
        N = off > 0 ? n3 : [-n3[0], -n3[1], 0];
      } else {
        if (N0[2] < (spec.kind === 'floor' ? 0.97 : 0.2)) continue;
        side = 'Top'; N = N0;
      }
      const sf = spec.sides[side];
      if (!sf || dot3(N, [dir[0], dir[1], 0]) > -0.02) continue;   // no pattern here, or a face turned away from the view
      const c = dot3(N, P[0]), id = side + '|' + planeId(N, c);
      let g = groups.get(id);
      if (!g) { const fr = faceFrame(N); g = { side, sf, N, c, frame: fr, tris: [] }; groups.set(id, g); }
      g.tris.push({ t, P });
    }
    for (const g of groups.values()) {
      const R0 = spec.kind === 'wall' ? [spec.a[0], spec.a[1], spec.z0] : lo, { e1, e2 } = g.frame;
      const place = spec.place?.[g.side] || null, { k, fam } = familiesFor(g.sf, scale);
      if (!fam.length) continue;
      const entry = { key: v.key, guid: spec.guid, side: g.side, color: g.sf.color, pattern: g.sf.pattern, name: g.sf.name, fam, segs: [], loops: [],
        plane: { N: g.N.map((x) => round(x, 6)), c: round(g.c, 4), e1, e2, R: R0, dir: [dir[0], dir[1]] }, at: place || { origin: [0, 0], angle: 0 } };
      for (const { t, P } of g.tris) {
        if (total > MAX_SEGS) break;
        const uv = P.map((p) => { const d = [p[0] - R0[0], p[1] - R0[1], p[2] - R0[2]]; return [dot3(d, e1), dot3(d, e2)]; });
        const den = (uv[1][0] - uv[0][0]) * (uv[2][1] - uv[0][1]) - (uv[1][1] - uv[0][1]) * (uv[2][0] - uv[0][0]);
        if (Math.abs(den) < 1e-9) continue;
        const at = (q) => {   // a point of the face (u, v) → the view: x, y, depth, by the triangle's own corners
          const l1 = ((q[0] - uv[0][0]) * (uv[2][1] - uv[0][1]) - (q[1] - uv[0][1]) * (uv[2][0] - uv[0][0])) / den, l2 = ((uv[1][0] - uv[0][0]) * (q[1] - uv[0][1]) - (uv[1][1] - uv[0][1]) * (q[0] - uv[0][0])) / den, l0 = 1 - l1 - l2;
          return [l0 * t[0] + l1 * t[3] + l2 * t[6], l0 * t[1] + l1 * t[4] + l2 * t[7], l0 * t[2] + l1 * t[5] + l2 * t[8]];
        };
        const flat = inFrame(uv, [], place, (o, h) => patSegments(o, h, fam, 1));
        const seen = (q) => visible(X(q[0]), Y(q[1]), q[2]);
        for (let i = 0; i + 3 < flat.length; i += 4) {
          const a = at([flat[i], flat[i + 1]]), b = at([flat[i + 2], flat[i + 3]]);
          const n = Math.max(1, Math.ceil(Math.hypot((b[0] - a[0]) * s, (b[1] - a[1]) * s) / 3));
          let run = null;
          for (let j = 0; j <= n; j++) {
            const f = j / n, q = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], on = seen(q);
            if (on && !run) run = [q, j];
            if ((!on || j === n) && run) {
              const last = on ? q : [a[0] + (b[0] - a[0]) * ((j - 1) / n), a[1] + (b[1] - a[1]) * ((j - 1) / n)];
              if (Math.hypot(last[0] - run[0][0], last[1] - run[0][1]) > 0.5) { const l = clip([run[0][0], run[0][1], last[0], last[1]]); if (l) { entry.segs.push(l[0], l[1], l[2], l[3]); total++; } }
              run = null;
            }
          }
        }
        const cx = (t[0] + t[3] + t[6]) / 3, cy = (t[1] + t[4] + t[7]) / 3, cd = (t[2] + t[5] + t[8]) / 3;
        const probes = [[cx, cy, cd], ...[0, 1, 2].map((m) => [(t[3 * m] + cx) / 2, (t[3 * m + 1] + cy) / 2, (t[3 * m + 2] + cd) / 2])];
        if (entry.loops.length < MAX_LOOPS && probes.filter(seen).length >= 2) entry.loops.push([[t[0], t[1]], [t[3], t[4]], [t[6], t[7]]]);
      }
      if (!entry.segs.length && !entry.loops.length) continue;
      // a face square to the view: the pattern as a hatch's families (DWG / DXF); the face's axes then are the view's own
      if (Math.abs(dot3(g.N, [dir[0], dir[1], 0]) + 1) < 1e-3) {
        const at = place || { origin: [0, 0], angle: 0 }, sx = R0[0] * right[0] + R0[1] * right[1], sy = R0[2];
        const fl = placedFamilies(fam, at.angle || at.origin[0] || at.origin[1] ? at : { origin: [0, 0], angle: 0 }).map((f) => ({ ...f, x: f.x + sx, y: f.y + sy }));
        entry.place = { origin: [at.origin[0] + sx, at.origin[1] + sy], angle: at.angle, scale: k, name: isPatKey(g.sf.pattern) ? nameOfKey(g.sf.pattern) : g.sf.pattern, families: fl };
      }
      out.push(entry);
    }
  }
  return out;
}

/** A point of a view (x, y in view mm) on a face seen → [u, v] in the face's own axes, from its start point; null when the face is edge on. */
export function viewToFace(plane, p) {
  const { N, c, e1, e2, R, dir } = plane, right = [dir[1], -dir[0]];
  const den = N[0] * dir[0] + N[1] * dir[1];
  if (Math.abs(den) < 1e-6) return null;
  const d = (c - p[0] * (N[0] * right[0] + N[1] * right[1]) - N[2] * p[1]) / den;
  const P = [p[0] * right[0] + d * dir[0] - R[0], p[0] * right[1] + d * dir[1] - R[1], p[1] - R[2]];
  return [dot3(P, e1), dot3(P, e2)];
}
/** Is the point inside one of the triangles an entry draws? */
export function insideLoops(entry, p) {
  for (const l of entry.loops) {
    const s = (a, b) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const d = [s(l[0], l[1]), s(l[1], l[2]), s(l[2], l[0])];
    if (d.every((x) => x >= 0) || d.every((x) => x <= 0)) return true;
  }
  return false;
}
