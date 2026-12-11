/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * stepnc-read.js — a STEP-NC file (ISO 14649 / AP238 toolpath data, .stp / .stpnc with INTEGRATED_CNC_SCHEMA or AP238 entities) read for BimCraft
 * (0.14 CVT.3 lane D). Written from the public AP238 entity names and the NIST / STEP Tools sample files: the TOOLPATH CURVES are drawn.
 * Every POLYLINE and COMPOSITE_CURVE that no composite segment already contains is one toolpath; polylines give their points, composite curves their
 * segments in order, where a TRIMMED_CURVE of a CIRCLE is an arc between its two trim points (turned the way its sense says). A toolpath is drawn as a thin
 * square bar along its line, one mesh element each, named by the curve ("basic curve for WS 1 TP 1"). The length unit comes from the file's global unit
 * (INCH or millimeters, else millimeters).
 * Not read: the workpieces and their shapes, the tool bodies, operations, features, speeds and feeds, rapid / feed profiles, tool axis directions,
 * parameter-valued trims (a trim by angle is skipped), B-spline and other curve types.
 *   stepncToSolids(bytes) → { solids, facts: { toolpaths, segments, unit, operations }, issues: [{ key, n }] }
 */
import { scanStep, parseParams, parseComplex } from './ifc/step.js';
import { sweep } from './industry-geom.js';

const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };

export function stepncToSolids(bytes) {
  let ix;
  try { ix = scanStep(bytes); } catch (e) { fail('stepnc.err.step'); }
  const head = new TextDecoder().decode(bytes.subarray(0, 6000));
  if (!/INTEGRATED_CNC_SCHEMA|AP238|MACHINING_|CNC/i.test(head) && !/MACHINING_PROJECT|MACHINING_TOOLPATH/.test(new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 400000))))) fail('stepnc.err.notnc');
  const want = new Set(['CARTESIAN_POINT', 'DIRECTION', 'AXIS2_PLACEMENT_3D', 'POLYLINE', 'COMPOSITE_CURVE', 'COMPOSITE_CURVE_SEGMENT', 'TRIMMED_CURVE', 'CIRCLE', 'MACHINING_OPERATION_RELATIONSHIP']);
  const E = new Map();
  let inch = false, mm = false, operations = 0;
  for (let i = 0; i < ix.count; i++) {
    const ty = ix.names[ix.types[i]];
    if (ty && want.has(ty)) { if (ty === 'MACHINING_OPERATION_RELATIONSHIP') operations++; else E.set(ix.ids[i], { ty, p: parseParams(bytes, ix.starts[i], ix.ends[i]) }); }
    else if (ty === '') {
      try { const parts = parseComplex(bytes, ix.starts[i], ix.ends[i]); const cb = parts.find((q) => q.type === 'CONVERSION_BASED_UNIT'); if (cb && /INCH/i.test(String(cb.params && cb.params[0]))) inch = true; if (parts.some((q) => q.type === 'LENGTH_UNIT') && parts.some((q) => q.type === 'SI_UNIT')) mm = true; } catch (e) { /* not a unit */ }
    }
  }
  if (!E.size) fail('stepnc.err.empty');
  const k = inch ? 25.4 : 1;
  const ref = (v) => (v && typeof v === 'object' && v.ref !== undefined ? E.get(v.ref) : null);
  const pt = (v) => { const r = ref(v); const c = r && r.p[1]; return Array.isArray(c) && c.length >= 3 ? [c[0] * k, c[1] * k, c[2] * k] : null; };
  const issues = new Map(), issue = (key) => issues.set(key, (issues.get(key) || 0) + 1);
  const inComposite = new Set();
  for (const r of E.values()) if (r.ty === 'COMPOSITE_CURVE_SEGMENT') { const pc = r.p[2]; if (pc && pc.ref !== undefined) inComposite.add(pc.ref); }
  for (const r of E.values()) if (r.ty === 'COMPOSITE_CURVE') for (const s of r.p[1] || []) { const seg = ref(s); if (seg && seg.p[2] && seg.p[2].ref !== undefined) inComposite.add(seg.p[2].ref); }

  function arcPoints(tc) {
    const circ = ref(tc.p[1]);
    if (!circ || circ.ty !== 'CIRCLE') { issue('curves'); return null; }
    const pl = ref(circ.p[1]); if (!pl) return null;
    const o = pt(pl.p[1]), ax = (ref(pl.p[2]) || {}).p, rd = (ref(pl.p[3]) || {}).p;
    const z = unit(ax ? ax[1] : [0, 0, 1]), xr = unit(rd ? rd[1] : [1, 0, 0]);
    const y = cross(z, xr), r = circ.p[2] * k;
    const t1 = (tc.p[2] || [])[0], t2 = (tc.p[3] || [])[0];
    const a = pt(t1), b = pt(t2);
    if (!a || !b || !o) { issue('curves'); return null; }
    const ang = (p) => { const d = sub(p, o); return Math.atan2(dot(d, y), dot(d, xr)); };
    let a0 = ang(a), a1 = ang(b);
    const fwd = tc.p[4] !== false && !(tc.p[4] && tc.p[4].enum === 'F');
    if (fwd) { while (a1 <= a0) a1 += 2 * Math.PI; } else { while (a1 >= a0) a1 -= 2 * Math.PI; }
    const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 12)));
    const out = [];
    for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; out.push([o[0] + r * (Math.cos(t) * xr[0] + Math.sin(t) * y[0]), o[1] + r * (Math.cos(t) * xr[1] + Math.sin(t) * y[1]), o[2] + r * (Math.cos(t) * xr[2] + Math.sin(t) * y[2])]); }
    out[0] = a; out[n] = b;
    return out;
  }
  function curvePoints(id) {
    const r = E.get(id);
    if (!r) return null;
    if (r.ty === 'POLYLINE') return (r.p[1] || []).map(pt).filter(Boolean);
    if (r.ty === 'TRIMMED_CURVE') return arcPoints(r);
    if (r.ty === 'COMPOSITE_CURVE') {
      const all = [];
      for (const s of r.p[1] || []) {
        const seg = ref(s); if (!seg) continue;
        const pc = seg.p[2] && seg.p[2].ref;
        let pts = pc !== undefined ? curvePoints(pc) : null;
        if (!pts) continue;
        if (seg.p[1] === false) pts = pts.slice().reverse();
        if (all.length) { const last = all[all.length - 1]; if (Math.hypot(...sub(last, pts[0])) < 1e-6 * k) pts = pts.slice(1); }
        all.push(...pts);
      }
      return all;
    }
    issue('curves'); return null;
  }
  const solids = [];
  let segments = 0, all = [];
  const tops = [...E.entries()].filter(([id, r]) => (r.ty === 'POLYLINE' || r.ty === 'COMPOSITE_CURVE') && !inComposite.has(id));
  const paths = [];
  for (const [id, r] of tops) { const pts = curvePoints(id); if (pts && pts.length >= 2) { paths.push({ name: String(r.p[0] || 'Toolpath ' + id).trim(), pts }); for (const p of pts) all.push(p); } }
  if (!paths.length) fail('stepnc.err.nopaths');
  let ext = 0; { const mn = [1e18, 1e18, 1e18], mx = [-1e18, -1e18, -1e18]; for (const p of all) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], p[c]); mx[c] = Math.max(mx[c], p[c]); } ext = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]); }
  const w = Math.max(0.25, ext / 400) / 2;
  const sq = [[-w, -w], [w, -w], [w, w], [-w, w]];
  const seen = new Map();
  for (const path of paths) {
    const P = [], I = [];
    for (let i = 0; i + 1 < path.pts.length; i++) {
      const a = path.pts[i], b = path.pts[i + 1], d = unit(sub(b, a));
      if (!(Math.hypot(...sub(b, a)) > 1e-9)) continue;
      const up = Math.abs(d[2]) > 0.99 ? [1, 0, 0] : [0, 0, 1];
      const v = unit(sub(up, d.map((x) => x * dot(up, d)))), u = unit(cross(d, v));
      const g = sweep(sq, a, b, u, v), base = P.length / 3;
      P.push(...g.positions); for (const t of g.indices) I.push(t + base);
      segments++;
    }
    if (!I.length) continue;
    const n = (seen.get(path.name) || 0) + 1; seen.set(path.name, n);
    solids.push({ name: n > 1 ? path.name + ' (' + n + ')' : path.name, positions: P, indices: I });
  }
  if (!solids.length) fail('stepnc.err.nopaths');
  return { solids, facts: { toolpaths: solids.length, segments, unit: inch ? 'inch' : 'mm', operations }, issues: [...issues].map(([key, n]) => ({ key, n })) };
}
