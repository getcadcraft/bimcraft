/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-doors.js: doors that open as you walk up to them in Walk (MW.70). The maths has no DOM and no three.js
 * (bin/test-bimcraft.mjs --walkdoors runs it in Node); viewer3d.js draws what it says on copies of the door, for the view only.
 *
 *   footprint(points)                       → { cx, cz, ux, uz, len, thick }  the door's plan rectangle (smallest area) from its vertices (x, z pairs)
 *   kindOfOperation(op)                     → { kind: 'swing' | 'double' | 'slide' | 'fade', hinge: 'min' | 'max' | null }
 *   doorMotion(door, side)                  → { kind, leaves: [{ hx, hz, sign, angle }] | slide: { dx, dz } }  how the door moves when fully open
 *   doorState(doors, eye, dt, opts)         → per door an opening 0…1 (opens within 1.5 m facing it, closes 1 s after the eye is over 2 m away)
 *   readDoors(api, mid, model)              → the doors of an opened IFC: key, operation, hand, face, locked, the placement's width axis
 *   leafIndex(door, x, z)                   → 0 | 1  which leaf of a double door a point of the door belongs to
 *   leafMatrix(door, motion, leaf, open)    → number[16] (column-major) where that leaf is at `open`, on top of where the file has it
 *   doorTimeline(doors, eyeAt, length, opts) → { moving, at(i, t) }  doorState run along a saved walk, in the walk's own time (the video)
 *
 * A door here: { key, cx, cz, ux, uz, len, thick, y0, y1, op, face: 'left' | 'right' | null, hand: 'a' | 'b' | null, locked }
 * in viewer coordinates (Y up, plan = x, z). ux, uz run along the door's width; the "left" side of that line is (uz, -ux), which is
 * what the plan's left of a wall is (IFC y is viewer -z). Hinge, swing side and sign use the data the plan draws from
 * (model-openings.js openingSymbol: hand a = hinges at the start of the opening, face left = swings to the wall's left).
 */
export const NEAR = 1.5, FAR = 2, HOLD = 1, DURATION = 0.5, PASS = 0.8, FACING = 0.34, OTHER = 0.9;
const RAD90 = Math.PI / 2;

/** Smallest-area rectangle round plan points [x0, z0, x1, z1, …]: rotate in 1° steps over a half turn. */
export function footprint(pts) {
  const n = Math.floor(pts.length / 2);
  if (n < 3) return null;
  let best = null;
  for (let d = 0; d < 180; d++) {
    const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = pts[2 * i], z = pts[2 * i + 1], u = x * c + z * s, v = -x * s + z * c;
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area - 1e-9) best = { area, c, s, u0, u1, v0, v1 };
  }
  const { c, s, u0, u1, v0, v1 } = best, mu = (u0 + u1) / 2, mv = (v0 + v1) / 2;
  const cx = mu * c - mv * s, cz = mu * s + mv * c;   // the rectangle's centre, turned back from (u, v) to (x, z)
  return u1 - u0 >= v1 - v0 ? { cx, cz, ux: c, uz: s, len: u1 - u0, thick: v1 - v0 } : { cx, cz, ux: -s, uz: c, len: v1 - v0, thick: u1 - u0 };
}

/** An IFC operation type (IfcDoorTypeOperationEnum) → how it moves. Anything not known → fade. */
export function kindOfOperation(op) {
  const o = String(op || '').toUpperCase();
  if (/^SINGLE_SWING_LEFT$/.test(o)) return { kind: 'swing', hinge: 'min' };
  if (/^SINGLE_SWING_RIGHT$/.test(o)) return { kind: 'swing', hinge: 'max' };
  if (/^DOUBLE_DOOR_(SINGLE|DOUBLE)_SWING$/.test(o) || /^DOUBLE_SWING_(LEFT|RIGHT)$/.test(o)) return { kind: 'double', hinge: null };
  if (/^SLIDING_TO_LEFT$/.test(o)) return { kind: 'slide', hinge: 'min' };
  if (/^SLIDING_TO_RIGHT$/.test(o)) return { kind: 'slide', hinge: 'max' };
  if (/^DOUBLE_DOOR_SLIDING$/.test(o)) return { kind: 'slide', hinge: 'min' };
  return { kind: 'fade', hinge: null };   // folding, revolving, rolling up, lifting, user defined, none
}

const left = (d) => [d.uz, -d.ux];
/** The side the door swings to: +1 = its left (plan: the wall's left), −1 = right; a door with no face of its own takes `side` (chosen when it starts to open). */
const sideOf = (door, side) => (door.face === 'right' ? -1 : door.face === 'left' ? 1 : side === -1 ? -1 : 1);

/**
 * How `door` moves when fully open, in the same plan coordinates. Swing: the leaf turns about a vertical axis at the hinge
 * by `angle` (radians about +Y, the sign worked out so the leaf ends up on the swing side); double: two leaves; slide: the
 * whole door moves (dx, dz); fade: nothing moves.
 * The hinge is at the start of the width for hand a (plan: x0), at its end for hand b; the op type's LEFT / RIGHT says the same.
 */
export function doorMotion(door, side = null) {
  const k = kindOfOperation(door.op);
  const hand = door.hand === 'b' ? 'max' : door.hand === 'a' ? 'min' : null;
  const hinge = hand || k.hinge || 'min';
  const s = sideOf(door, side), n = left(door), h = door.len / 2;
  const inset = Math.min(0.0381, door.len / 6);
  const leafAt = (end, span) => {
    const e = end === 'max' ? 1 : -1;
    const from = door.pivot > 0 ? Math.min(door.len * 0.45, inset + door.pivot * door.len) : inset;   // 0.14 MW.221: a pivot door turns about its pivot
    const hx = door.cx + door.ux * e * (h - from), hz = door.cz + door.uz * e * (h - from);
    const d0 = [-door.ux * e, -door.uz * e];   // from the hinge along the closed leaf
    const d1 = [n[0] * s, n[1] * s];           // the open leaf points to the swing side
    const sign = d1[0] * d0[1] - d1[1] * d0[0] > 0 ? 1 : -1;   // turn about +Y: (x, z) → (x cos + z sin, −x sin + z cos); sign so that d0 turns onto d1
    return { hx, hz, sign, angle: sign * RAD90, span };
  };
  if (k.kind === 'swing') return { kind: 'swing', leaves: [leafAt(hinge, door.len - 2 * inset)], side: s };
  if (k.kind === 'double') return { kind: 'double', leaves: [leafAt('min', door.len / 2), leafAt('max', door.len / 2)], side: s };
  if (k.kind === 'slide') {
    const e = hinge === 'max' ? 1 : -1, d = door.len * 0.95;
    return { kind: 'slide', leaves: [], slide: { dx: door.ux * e * d, dz: door.uz * e * d }, side: s };
  }
  return { kind: 'fade', leaves: [], side: s };
}

/** A double door is two leaves, split at the middle of its width. */
export const leafIndex = (door, x, z) => ((x - door.cx) * door.ux + (z - door.cz) * door.uz > 0 ? 1 : 0);

/**
 * Where a moving door piece is at `open` 0…1, as a column-major 4×4 on top of its place in the file (identity when shut): a swing leaf
 * turned about its hinge, a sliding door moved. A door that fades in the viewer cannot be see-through in a rendered frame, so past half
 * open it is shrunk out of sight (not to zero: a renderer still inverts the matrix).
 */
export function leafMatrix(door, motion, leaf, open) {
  const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  if (!(open > 0)) return m;
  if (motion.kind === 'swing' || motion.kind === 'double') {
    const L = motion.leaves[leaf] || motion.leaves[0], c = Math.cos(L.angle * open), s = Math.sin(L.angle * open);
    m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
    m[12] = L.hx - (c * L.hx + s * L.hz); m[14] = L.hz - (-s * L.hx + c * L.hz);
  } else if (motion.kind === 'slide') { m[12] = motion.slide.dx * open; m[14] = motion.slide.dz * open; }
  else if (open > 0.5) {
    const k = 1e-6;
    m[0] = k; m[5] = k; m[10] = k;
    m[12] = door.cx * (1 - k); m[13] = ((door.y0 + door.y1) / 2) * (1 - k); m[14] = door.cz * (1 - k);
  }
  return m;
}

const ease = (p) => p * p * (3 - 2 * p);
/** Plan distance from (x, z) to the door's width segment. */
export function distanceTo(door, x, z) {
  const h = door.len / 2, t = Math.max(-h, Math.min(h, (x - door.cx) * door.ux + (z - door.cz) * door.uz));
  return Math.hypot(x - (door.cx + door.ux * t), z - (door.cz + door.uz * t));
}

/**
 * One step of every door's opening. eye = { x, y, z, fx, fz } (fx, fz: where the eye looks, plan). opts = { auto: true, manual: Set of keys told to open }.
 * Each door keeps its own s = { p (0…1 progress), away (seconds the eye has been over 2 m off), side }; the opening is p eased.
 * A locked door never moves. → array of openings 0…1, same order.
 */
export function doorState(doors, eye, dt, opts = {}) {
  const auto = opts.auto !== false, manual = opts.manual || null, f = Math.hypot(eye.fx || 0, eye.fz || 0) || 1;
  return doors.map((d) => {
    const s = d.s || (d.s = { p: 0, away: 0, side: null, want: false });
    if (d.locked) { s.p = 0; s.want = false; return 0; }
    const level = eye.y === undefined || (eye.y >= d.y0 - 0.6 && eye.y <= d.y1 + 1.2);
    const dist = level ? distanceTo(d, eye.x, eye.z) : Infinity;
    const to = [d.cx - eye.x, d.cz - eye.z], tl = Math.hypot(to[0], to[1]) || 1;
    const facing = (to[0] * eye.fx + to[1] * eye.fz) / (tl * f) > FACING;
    const pushed = !!(manual && manual.has(d.key));
    // MW.1684: a game's characters (opts.others) open the doors they come to
    const other = !!opts.others && opts.others.find((o) => (o.y === undefined || (o.y >= d.y0 - 0.6 && o.y <= d.y1 + 1.2)) && distanceTo(d, o.x, o.z) < OTHER);
    if (dist > FAR && !other) s.away += dt; else s.away = 0;
    if (other && !s.want) { s.want = true; if (s.p === 0 && d.face == null) s.side = ((d.cx - other.x) * left(d)[0] + (d.cz - other.z) * left(d)[1]) > 0 ? -1 : 1; }
    if (!s.want) {
      if (dist < NEAR && ((auto && facing) || pushed)) { s.want = true; if (s.p === 0 && d.face == null) s.side = (to[0] * left(d)[0] + to[1] * left(d)[1]) > 0 ? -1 : 1; }
    } else if (dist > FAR && s.away >= HOLD) { s.want = false; if (manual) manual.delete(d.key); }
    const step = dt / DURATION;
    s.p = s.want ? Math.min(1, s.p + step) : Math.max(0, s.p - step);
    if (s.p === 0) s.side = null;
    return ease(s.p);
  });
}

export const STEP = 1 / 60;   // seconds of walk time between two looks at the doors
/**
 * Every door's opening along a saved walk: doorState, the viewer's own rule, stepped in the walk's time, so the swing takes as long
 * in a 24-frame video as in a 60-frame one. eyeAt(t) → { x, y, z, fx, fz }; opts = { auto }. `doors` are not touched.
 * → { moving: [index of each door that opens at all], at(i, t) → { open, side } }. All doors shut at t = 0, as when Walk starts.
 */
export function doorTimeline(doors, eyeAt, length, opts = {}) {
  const n = Math.max(0, Math.ceil(length / STEP - 1e-9));
  const run = doors.map((d) => ({ ...d, s: undefined }));
  const tracks = new Array(doors.length).fill(null);
  for (let k = 1; k <= n; k++) {
    const opens = doorState(run, eyeAt(Math.min(length, k * STEP)), STEP, { auto: opts.auto !== false });
    for (let i = 0; i < run.length; i++) {
      if (!(opens[i] > 0)) continue;
      const tr = tracks[i] || (tracks[i] = { open: new Float64Array(n + 1), side: new Int8Array(n + 1) });
      tr.open[k] = opens[i]; tr.side[k] = run[i].s.side || 0;
    }
  }
  const moving = [];
  tracks.forEach((tr, i) => { if (tr) moving.push(i); });
  return {
    moving,
    at(i, t) {
      const tr = tracks[i], k = Math.max(0, Math.min(n, Math.round(t / STEP)));
      return tr ? { open: tr.open[k], side: tr.side[k] || null } : { open: 0, side: null };
    },
  };
}

// ------------------------------------------------------------------------------------------------------ reading the file
const isH = (v) => v && typeof v === 'object' && typeof v.value === 'number' && v.type === 5;
const str = (v) => (v && typeof v === 'object' && 'value' in v ? v.value : v);
const truthy = (v) => { const x = str(v); return x === true || /^(true|yes|ja|oui|sí|si|1)$/i.test(String(x).trim()); };

/** The placement's world X axis in the file's plan (IFC x, y, z), composing IfcLocalPlacement up the chain. */
export function placementXAxis(api, mid, placementId) {
  const mul = (a, b) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => a[r][0] * b[0][c] + a[r][1] * b[1][c] + a[r][2] * b[2][c]));
  const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const chain = [];
  for (let id = placementId, i = 0; id && i < 30; i++) {
    const pl = api.GetLine(mid, id, false);
    chain.push(pl);
    id = isH(pl.PlacementRelTo) ? pl.PlacementRelTo.value : 0;
  }
  for (const pl of chain.reverse()) {
    const rel = isH(pl.RelativePlacement) ? api.GetLine(mid, pl.RelativePlacement.value, false) : null;
    if (!rel) continue;
    const dir = (h, dflt) => { if (!isH(h)) return dflt; const r = api.GetLine(mid, h.value, false).DirectionRatios; return r ? [...r].map((x) => Number(str(x)) || 0).concat([0, 0]).slice(0, 3) : dflt; };
    const z = norm(dir(rel.Axis, [0, 0, 1]));
    let x = dir(rel.RefDirection, [1, 0, 0]);
    const dot = x[0] * z[0] + x[1] * z[1] + x[2] * z[2];
    x = norm(x.map((v, k) => v - dot * z[k]));
    const y = cross(z, x);
    R = mul(R, [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]]);
  }
  return [R[0][0], R[1][0], R[2][0]];
}

/**
 * The doors of an opened IFC (model = ifc-model.js result: classOf, keyBase). Operation type from the door or its type (IFC4),
 * Hand / Face from the set the plan writes (CadCraft_Door), Locked from any property set named Locked on the door or its type
 * (a custom property: Yes / True / 1 locks it). Keys are viewer keys (keyBase + express id). axis = the placement's width direction in viewer plan (x, z).
 */
export function readDoors(api, mid, model) {
  const out = [], kb = model.keyBase || 0;
  const want = new Set();
  for (const [id, cls] of model.classOf) if (String(cls).toUpperCase() === 'IFCDOOR') want.add(id);
  if (!want.size) return out;
  const line = (id) => { try { return api.GetLine(mid, id, false); } catch (e) { return null; } };
  const list = (name) => { const v = api.GetLineIDsWithType(mid, api.GetTypeCodeFromName(name), true), o = []; for (let i = 0; i < v.size(); i++) o.push(v.get(i)); return o; };
  const props = new Map(), typeOf = new Map();   // door id → { Locked, Hand, Face, TypeKey }
  const readSet = (psId, into) => {
    const ps = line(psId);
    if (!ps) return;
    const setName = String(str(ps.Name) || '');
    for (const h of ps.HasProperties || []) {
      const p = isH(h) ? line(h.value) : null;
      if (!p || !p.Name) continue;
      const n = String(str(p.Name)), v = str(p.NominalValue);
      if (n === 'Locked' || (setName === 'CadCraft_Door' && (n === 'Hand' || n === 'Face' || n === 'TypeKey' || n === 'PivotOffset'))) { if (!(n in into)) into[n] = v; }
    }
  };
  for (const rid of list('IFCRELDEFINESBYPROPERTIES')) {
    const r = line(rid), pd = r?.RelatingPropertyDefinition;
    if (!isH(pd)) continue;
    for (const h of r.RelatedObjects || []) if (want.has(h.value)) { if (!props.has(h.value)) props.set(h.value, {}); readSet(pd.value, props.get(h.value)); }
  }
  for (const rid of list('IFCRELDEFINESBYTYPE')) {
    const r = line(rid), ty = isH(r?.RelatingType) ? line(r.RelatingType.value) : null;
    if (!ty) continue;
    for (const h of r.RelatedObjects || []) if (want.has(h.value)) {
      typeOf.set(h.value, ty);
      if (!props.has(h.value)) props.set(h.value, {});
      for (const sh of ty.HasPropertySets || []) if (isH(sh)) readSet(sh.value, props.get(h.value));
    }
  }
  for (const id of want) {
    const l = line(id);
    if (!l) continue;
    const ty = typeOf.get(id), p = props.get(id) || {};
    const op = String(str(l.OperationType) || str(ty?.OperationType) || '');
    let axis = null;
    try { if (isH(l.ObjectPlacement)) { const x = placementXAxis(api, mid, l.ObjectPlacement.value); axis = [x[0], -x[1]]; } } catch (e) { axis = null; }
    out.push({ id, key: kb + id, op, hand: p.Hand === 'b' ? 'b' : p.Hand === 'a' ? 'a' : null, face: p.Face === 'right' ? 'right' : p.Face === 'left' ? 'left' : null, locked: 'Locked' in p && truthy(p.Locked), axis, ...(Number(p.PivotOffset) > 0 && Number(str(l.OverallWidth)) > 0 ? { pivot: Number(p.PivotOffset) / Number(str(l.OverallWidth)) } : {}) });   // pivot: a share of the width (the file's unit cancels)
  }
  return out;
}

/** The doors of every open model ({ ifc: { api }, model }); a file with no readable doors adds none. */
export function readAllDoors(models) {
  const out = [];
  for (const m of models) { try { out.push(...readDoors(m.ifc.api, m.model.modelID, m.model)); } catch (e) { /* no readable doors */ } }
  return out;
}

/** A door's full record from what readDoors found and the footprint + heights the viewer measured; the width axis is turned to agree with the placement's. */
export function buildDoor(d, fp, y0, y1) {
  if (!fp || !(fp.len > 0)) return null;
  let { ux, uz } = fp;
  if (d.axis && ux * d.axis[0] + uz * d.axis[1] < 0) { ux = -ux; uz = -uz; }
  return { key: d.key, cx: fp.cx, cz: fp.cz, ux, uz, len: fp.len, thick: fp.thick, y0, y1, op: d.op, hand: d.hand, face: d.face, locked: d.locked, ...(d.pivot ? { pivot: d.pivot } : {}) };
}
