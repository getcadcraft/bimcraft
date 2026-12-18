/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: what a person reads goes through lang keys (industry.fbx.*, fbx.*); the rest is FBX property names. */
/**
 * fbx-ref.js — an FBX file (read by io/fbx-parse.js, synced from lib/fbx) as the plain meshes of a reference model, for
 * coordination beside a building. DOM-free; our own code from the names the file itself uses.
 *
 *   readFbxRef(bytes) → { groups: [{ name, parent }], solids: [{ name, group, positions (mm, Z up: x y z …), indices, parts:
 *                         [{ color [r,g,b] (sRGB 0…1) | null, transparency, indices }] }], facts: { unitCm, up, colors, left } }
 *
 * - Names and tree: each Model node is an element (when it has a mesh) and / or a group (when it has child Models).
 * - Units and up axis: GlobalSettings (UnitScaleFactor in centimetres; UpAxis / FrontAxis / CoordAxis with signs).
 * - Colors: the material's DiffuseColor (linear in the file) and Opacity, per polygon when a mesh has several materials.
 * - Not brought in: textures, lights, cameras, skins and animation (counted in facts.left).
 */
import { parseFbx, child, kids, FbxError } from './io/fbx-parse.js';
import { t } from './i18n.js';

const MAX_TRIS = 1500000, MAX_DEPTH = 128;

function props70(node) {
  const out = {};
  const p = child(node, 'Properties70');
  for (const c of p ? p.children : []) if (c.name === 'P' && typeof c.props[0] === 'string') out[c.props[0]] = c.props.slice(4);
  return out;
}
const vec3 = (p, k, d) => (Array.isArray(p[k]) && p[k].length >= 3 && p[k].slice(0, 3).every(Number.isFinite) ? p[k].slice(0, 3) : d);
const num = (p, k, d) => (Array.isArray(p[k]) && Number.isFinite(p[k][0]) ? p[k][0] : d);
const cleanName = (s, d) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/^[A-Za-z]+::/, '').trim().slice(0, 120) || d;

// ---- affine matrices as [3×3 row major (9), translation (3)] ----
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
function mul(a, b) {
  const r = new Array(12);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    r[9 + i] = a[i * 3] * b[9] + a[i * 3 + 1] * b[10] + a[i * 3 + 2] * b[11] + a[9 + i];
  }
  return r;
}
const move = (v) => [1, 0, 0, 0, 1, 0, 0, 0, 1, v[0], v[1], v[2]];
const scale = (v) => [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2], 0, 0, 0];
function turn(axis, deg) {
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), m = I.slice(), a = (axis + 1) % 3, b = (axis + 2) % 3;
  m[a * 3 + a] = c; m[b * 3 + b] = c; m[a * 3 + b] = -s; m[b * 3 + a] = s;
  return m;
}
/** Euler degrees in a RotationOrder: "XYZ" turns about X first, then Y, then Z (so the matrix is Z·Y·X). */
function euler(v, order = 0) {
  const seq = [[2, 1, 0], [1, 2, 0], [0, 2, 1], [2, 0, 1], [1, 0, 2], [0, 1, 2]][order] || [2, 1, 0];
  return mul(turn(seq[0], v[seq[0]]), mul(turn(seq[1], v[seq[1]]), turn(seq[2], v[seq[2]])));
}
const inverseTurn = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8], 0, 0, 0];   // a rotation's transpose
const neg = (v) => [-v[0], -v[1], -v[2]];
function localMatrix(p) {
  const rp = vec3(p, 'RotationPivot', [0, 0, 0]), sp = vec3(p, 'ScalingPivot', [0, 0, 0]);
  return [
    move(vec3(p, 'Lcl Translation', [0, 0, 0])), move(vec3(p, 'RotationOffset', [0, 0, 0])), move(rp),
    euler(vec3(p, 'PreRotation', [0, 0, 0])), euler(vec3(p, 'Lcl Rotation', [0, 0, 0]), num(p, 'RotationOrder', 0)),
    inverseTurn(euler(vec3(p, 'PostRotation', [0, 0, 0]))), move(neg(rp)),
    move(vec3(p, 'ScalingOffset', [0, 0, 0])), move(sp), scale(vec3(p, 'Lcl Scaling', [1, 1, 1])), move(neg(sp)),
  ].reduce(mul, I);
}
const geometricMatrix = (p) => mul(move(vec3(p, 'GeometricTranslation', [0, 0, 0])), mul(euler(vec3(p, 'GeometricRotation', [0, 0, 0])), scale(vec3(p, 'GeometricScaling', [1, 1, 1]))));
const det = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
/** The file's axes and unit → millimetres with Z up (IFC): up → +Z, front → −Y, coord → +X. */
function axisMatrix(s) {
  const k = s.unit * 10;
  const m = new Array(12).fill(0);
  const put = (row, axis, sign) => { if (axis >= 0 && axis <= 2) m[row * 3 + axis] = (sign < 0 ? -1 : 1) * k; };
  put(0, s.coord, s.coordSign); put(1, s.front, -s.frontSign); put(2, s.up, s.upSign);
  return Math.abs(det(m)) > 1e-12 ? m : scale([k, k, k]);
}

/** One polygon (corner → point index) as triangles: ear clipping in the plane of its own normal, so concave faces stay right. */
export function triangulate(P, poly, out) {
  if (poly.length === 3) { out.push(poly[0], poly[1], poly[2]); return; }
  const n = [0, 0, 0];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] * 3, b = poly[(i + 1) % poly.length] * 3;
    n[0] += (P[a + 1] - P[b + 1]) * (P[a + 2] + P[b + 2]); n[1] += (P[a + 2] - P[b + 2]) * (P[a] + P[b]); n[2] += (P[a] - P[b]) * (P[a + 1] + P[b + 1]);
  }
  const drop = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2);
  const u = (drop + 1) % 3, v = (drop + 2) % 3, sign = n[drop] < 0 ? -1 : 1;
  const area = (a, b, c) => sign * ((P[b * 3 + u] - P[a * 3 + u]) * (P[c * 3 + v] - P[a * 3 + v]) - (P[b * 3 + v] - P[a * 3 + v]) * (P[c * 3 + u] - P[a * 3 + u]));
  const ring = [...poly];
  while (ring.length > 3 && ring.length <= 2000) {
    let cut = -1;
    for (let i = 0; i < ring.length && cut < 0; i++) {
      const a = ring[(i + ring.length - 1) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
      if (area(a, b, c) <= 0) continue;
      if (!ring.some((q) => q !== a && q !== b && q !== c && area(a, b, q) > 0 && area(b, c, q) > 0 && area(c, a, q) > 0)) cut = i;
    }
    if (cut < 0) break;   // a degenerate ring: fanned below
    out.push(ring[(cut + ring.length - 1) % ring.length], ring[cut], ring[(cut + 1) % ring.length]);
    ring.splice(cut, 1);
  }
  for (let i = 1; i + 1 < ring.length; i++) out.push(ring[0], ring[i], ring[i + 1]);
}

export function readFbxRef(bytes) {
  const tree = parseFbx(bytes);
  if (tree.version && tree.version < 7000) throw new FbxError('unsupported', t('fbx.version', { version: tree.version }));
  const root = tree.root;
  const templates = {};
  for (const ot of kids(child(root, 'Definitions'), 'ObjectType')) { const pt = child(ot, 'PropertyTemplate'); if (pt) templates[ot.props[0]] = props70(pt); }
  const objects = new Map();
  const left = { textures: 0, lights: 0, cameras: 0, skins: 0, animations: 0 };
  for (const n of child(root, 'Objects')?.children || []) {
    const full = typeof n.props[1] === 'string' ? n.props[1] : '';
    const name = full.includes('\u0000\u0001') ? full.split('\u0000\u0001')[0] : full.replace(/^[A-Za-z]+::/, '');
    objects.set(String(n.props[0]), { type: n.name, name, sub: n.props[2] ?? '', node: n, props: { ...(templates[n.name] || {}), ...props70(n) }, children: [] });
    if (n.name === 'Texture') left.textures++;
    else if (n.name === 'AnimationStack') left.animations++;
    else if (n.name === 'Deformer' && n.props[2] === 'Skin') left.skins++;
    else if (n.name === 'NodeAttribute' && n.props[2] === 'Light') left.lights++;
    else if (n.name === 'NodeAttribute' && n.props[2] === 'Camera') left.cameras++;
  }
  const top = { type: 'Root', children: [] };
  objects.set('0', top);
  for (const c of child(root, 'Connections')?.children || []) {
    if (c.name !== 'C' || c.props[0] !== 'OO') continue;
    const a = objects.get(String(c.props[1])), b = objects.get(String(c.props[2]));
    if (a && b && a !== b) b.children.push(a);
  }
  const gs = props70(child(root, 'GlobalSettings') || { children: [] });
  const settings = { up: num(gs, 'UpAxis', 1), upSign: num(gs, 'UpAxisSign', 1), front: num(gs, 'FrontAxis', 2), frontSign: num(gs, 'FrontAxisSign', 1), coord: num(gs, 'CoordAxis', 0), coordSign: num(gs, 'CoordAxisSign', 1), unit: num(gs, 'UnitScaleFactor', 1) };
  if (!(settings.unit > 0)) settings.unit = 1;
  const A = axisMatrix(settings);

  const used = new Set();
  const colorOf = (mat) => {
    const c = vec3(mat.props, 'DiffuseColor', vec3(mat.props, 'Diffuse', null));
    if (!c) return { color: null, transparency: 0 };
    const color = c.map((x) => Math.min(1, Math.max(0, x)) ** (1 / 2.2));
    used.add(color.map((x) => x.toFixed(3)).join(' '));
    return { color, transparency: Math.min(0.95, Math.max(0, 1 - num(mat.props, 'Opacity', 1))) };
  };

  const groups = [], solids = [];
  let tris = 0, seen = 0;
  const mesh = (geo, mats, M) => {
    const V = child(geo.node, 'Vertices')?.props[0], PVI = child(geo.node, 'PolygonVertexIndex')?.props[0];
    if (!V || !PVI || V.length % 3) return null;
    const nv = V.length / 3, positions = new Float64Array(V.length);
    for (let i = 0; i < V.length; i += 3) for (let r = 0; r < 3; r++) positions[i + r] = M[r * 3] * V[i] + M[r * 3 + 1] * V[i + 1] + M[r * 3 + 2] * V[i + 2] + M[9 + r];
    if (!positions.every(Number.isFinite)) return null;
    const matEl = child(geo.node, 'LayerElementMaterial');
    const perPoly = String(child(matEl, 'MappingInformationType')?.props[0] || 'AllSame') === 'ByPolygon';
    const matData = child(matEl, 'Materials')?.props[0];
    const flip = det(M) < 0, byMat = new Map(), all = [];
    let poly = [], f = 0;
    for (let k = 0; k < PVI.length; k++) {
      let v = PVI[k];
      const last = v < 0;
      if (last) v = -v - 1;
      if (!(v >= 0 && v < nv) || !Number.isInteger(v)) throw new FbxError('damaged', t('fbx.damaged', { why: 'a polygon corner points past the vertices' }));
      poly.push(v);
      if (!last) continue;
      if (poly.length >= 3) {
        if (flip) poly.reverse();
        const mi = matData ? (perPoly ? matData[f] : matData[0]) : 0;
        if (!byMat.has(mi)) byMat.set(mi, []);
        const before = all.length;
        triangulate(positions, poly, all);
        const list = byMat.get(mi);
        for (let i = before; i < all.length; i++) list.push(all[i]);
        tris += (all.length - before) / 3;
        if (tris > MAX_TRIS) throw new FbxError('too_big', t('fbx.too_big'));
      }
      poly = []; f++;
    }
    if (!all.length) return null;
    const parts = [...byMat].map(([mi, indices]) => ({ indices, ...(mats[mi] || mats[0] ? colorOf(mats[mi] || mats[0]) : { color: null, transparency: 0 }) }));
    return { positions, indices: all, parts };
  };

  const visit = (o, group, world, depth) => {
    if (depth > MAX_DEPTH || ++seen > 100000) return;
    const M = mul(world, localMatrix(o.props));
    const geo = o.children.find((c) => c.type === 'Geometry' && child(c.node, 'Vertices'));
    const models = o.children.filter((c) => c.type === 'Model');
    const name = cleanName(o.name, t('fbx.object'));
    let g = group;
    if (models.length) { g = groups.length; groups.push({ name, parent: group }); }
    if (geo) {
      const m = mesh(geo, o.children.filter((c) => c.type === 'Material'), mul(A, mul(M, geometricMatrix(o.props))));
      if (m) solids.push({ name, group: g, ...m });
    }
    for (const c of models) visit(c, g, M, depth + 1);
  };
  for (const c of top.children) if (c.type === 'Model') visit(c, null, I, 0);
  if (!solids.length) throw new FbxError('empty', t('fbx.empty'));
  return { groups, solids, facts: { unitCm: settings.unit, up: (settings.upSign < 0 ? '−' : '') + 'XYZ'[settings.up], colors: used.size, left } };
}
