/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * sh3d-read.js — a Sweet Home 3D file (.sh3d, a zip with Home.xml and the models) read into solids for BimCraft (0.14 CVT.3 lane D).
 * Written from the file itself (Home.xml is plain XML, the models are OBJ files in the zip) and Sweet Home 3D's published file
 * description; nothing is taken from the program's code. Centimeters, plan y downward (flipped here so north is up), angles in radians.
 *   walls (a thick segment, extruded to its height)   rooms (floor slab, named)   doors, windows and furniture (the piece's own OBJ model scaled
 *   to its width x depth x height, turned by its angle, at its elevation; a box when the model is not an OBJ)   levels (each at its elevation)
 * Not read: the window / door holes in walls (the pieces sit in the walls), wall arcs and sloping tops, textures and colors, lights, labels,
 * dimension lines, text, cameras, a model in another format than OBJ.
 *   sh3dToSolids(file) → { solids: [{ name, positions (mm), indices }], facts: { walls, rooms, pieces, levels }, issues: { key, n }[] }
 *   sh3dToModel(file)  → the home as data for building elements (sh3d-model.js): levels, walls (arcs, sloping tops, side colors), rooms,
 *                        pieces (doors, windows, lights, furniture, with their OBJ models and MTL colors), groups, cameras, dimensions,
 *                        labels, north. mm, north up (plan y flipped), degrees anticlockwise.
 */
import { parseXml } from './interop/xml.js';
import { ZipIndex } from './bundle/read.js';
import { readObj } from './obj-ifc.js';
import { prism, mesh, boundsOf } from './industry-geom.js';

const MM = 10;   // cm → mm
const num = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };

export async function sh3dToSolids(file) {
  let zip;
  try { zip = await ZipIndex.open(file); } catch (e) { fail('sh3d.err.zip'); }
  if (!zip.has('Home.xml')) fail('sh3d.err.nohome');
  let text = await zip.text('Home.xml', { max: 64 * 1024 * 1024 });
  if (/<!DOCTYPE[^>]*\[/.test(text)) fail('sh3d.err.doctype');
  text = text.replace(/<!DOCTYPE[^>]*>/, '');   // the public DTD line; no entities are ever declared or expanded
  let root;
  try { root = parseXml(text); } catch (e) { fail('sh3d.err.xml', { why: e && e.message }); }
  if (root.tag !== 'home') fail('sh3d.err.nohome');
  const wallHeight = num(root.attrs.wallHeight, 250);
  const levels = new Map();
  for (const l of root.children.filter((c) => c.tag === 'level')) levels.set(l.attrs.id, { name: l.attrs.name || '', elev: num(l.attrs.elevation), floor: num(l.attrs.floorThickness, 12) });
  const lv = (n) => levels.get(n.attrs.level) || { name: '', elev: 0, floor: 12 };
  const issues = new Map();
  const issue = (key) => issues.set(key, (issues.get(key) || 0) + 1);
  const solids = [];
  const facts = { walls: 0, rooms: 0, pieces: 0, levels: levels.size };
  const X = (x) => x * MM, Y = (y) => -y * MM;   // plan y points down, the model's north is up

  const walls = mesh();
  for (const w of root.children.filter((c) => c.tag === 'wall')) {
    const x1 = num(w.attrs.xStart), y1 = num(w.attrs.yStart), x2 = num(w.attrs.xEnd), y2 = num(w.attrs.yEnd);
    const th = num(w.attrs.thickness, 7.5), h = num(w.attrs.height, wallHeight), L = Math.hypot(x2 - x1, y2 - y1);
    if (!(L > 0) || !(th > 0) || !(h > 0)) continue;
    if (w.attrs.arcExtent) issue('arcs');
    if (w.attrs.heightAtEnd && num(w.attrs.heightAtEnd) !== h) issue('slopes');
    const nx = -(y2 - y1) / L * th / 2, ny = (x2 - x1) / L * th / 2, e = lv(w).elev;
    const q = [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]].map(([a, b]) => [X(a), Y(b)]);
    const p = prism(q, e * MM, (e + h) * MM);
    walls.add(p.positions, p.indices);
    facts.walls++;
  }
  if (!walls.empty) solids.push(walls.solid('Walls'));

  for (const r of root.children.filter((c) => c.tag === 'room')) {
    const pts = r.children.filter((c) => c.tag === 'point').map((c) => [X(num(c.attrs.x)), Y(num(c.attrs.y))]);
    if (pts.length < 3) continue;
    const e = lv(r).elev;
    const p = prism(pts, (e - 10) * MM, e * MM);
    solids.push({ name: 'Room: ' + (r.attrs.name || 'Room ' + (facts.rooms + 1)), positions: p.positions, indices: p.indices });
    facts.rooms++;
  }

  const models = new Map();
  async function modelOf(entry) {
    if (models.has(entry)) return models.get(entry);
    let m = null;
    try {
      if (zip.has(entry) && /\.obj$/i.test(entry)) {
        const r = readObj(await zip.text(entry, { max: 32 * 1024 * 1024 }), { unit: 'cm', yUp: true });
        const all = mesh();
        for (const s of r.solids) all.add(s.positions, s.indices);
        const s = all.solid('m');
        const b = boundsOf(s.positions);
        m = { s, b };
      }
    } catch (e) { m = null; }
    models.set(entry, m);
    return m;
  }
  async function piece(p, depthIn = 0) {
    if (p.tag === 'furnitureGroup') { for (const c of p.children.filter((k) => /^(pieceOfFurniture|doorOrWindow|light|furnitureGroup)$/.test(k.tag))) await piece(c, depthIn + 1); return; }
    if (p.attrs.visible === 'false') return;
    const w = num(p.attrs.width, 50) * MM, d = num(p.attrs.depth, 50) * MM, h = num(p.attrs.height, 50) * MM;
    const cx = X(num(p.attrs.x)), cy = Y(num(p.attrs.y)), z0 = (num(p.attrs.elevation) + lv(p).elev) * MM;
    const ang = num(p.attrs.angle), mirror = p.attrs.modelMirrored === 'true';
    const name = (p.tag === 'doorOrWindow' ? '' : '') + (p.attrs.name || p.tag);
    const m = p.attrs.model ? await modelOf(p.attrs.model) : null;
    let P, I;
    if (m && m.s.indices.length) {
      const b = m.b, sx = w / Math.max(1e-6, b.max[0] - b.min[0]), sy = d / Math.max(1e-6, b.max[1] - b.min[1]), sz = h / Math.max(1e-6, b.max[2] - b.min[2]);
      P = new Array(m.s.positions.length);
      const c = Math.cos(ang), s = Math.sin(ang);
      for (let i = 0; i < P.length; i += 3) {
        let lx = (m.s.positions[i] - (b.min[0] + b.max[0]) / 2) * sx * (mirror ? -1 : 1);
        const ly = (m.s.positions[i + 1] - (b.min[1] + b.max[1]) / 2) * sy;   // world north-up; plan y is its negative
        const lz = (m.s.positions[i + 2] - b.min[2]) * sz;
        const py = -ly;                                                     // plan-space local y (down)
        const rx = lx * c - py * s, ry = lx * s + py * c;                   // the file's angle turns in plan space
        P[i] = cx + rx; P[i + 1] = cy - ry; P[i + 2] = z0 + lz;
      }
      I = m.s.indices;
    } else {
      if (p.attrs.model) issue('models');
      const c = Math.cos(ang), s = Math.sin(ang);
      const q = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([lx, ly]) => [cx + lx * c - ly * s, cy - (lx * s + ly * c)]);
      const bx = prism(q, z0, z0 + h);
      P = bx.positions; I = bx.indices;
    }
    solids.push({ name: (p.tag === 'doorOrWindow' ? 'Opening: ' : '') + name, positions: P, indices: I });
    facts.pieces++;
  }
  for (const p of root.children.filter((c) => /^(pieceOfFurniture|doorOrWindow|light|furnitureGroup)$/.test(c.tag))) await piece(p);
  if (!solids.length) fail('sh3d.err.empty');
  return { solids, facts, issues: [...issues].map(([key, n]) => ({ key, n })) };
}

// ---------------------------------------------------------------------------------------------- the home as data (MW.1346)
const PIECE_RE = /^(pieceOfFurniture|doorOrWindow|light|furnitureGroup)$/;
const D = 180 / Math.PI;
const argb = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const u = (n >>> 0) & 0xffffff;
  return '#' + u.toString(16).padStart(6, '0');
};
const rgbOfHex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const dirOf = (entry) => entry.slice(0, entry.lastIndexOf('/') + 1);

async function openHome(file) {
  let zip;
  try { zip = await ZipIndex.open(file); } catch (e) { fail('sh3d.err.zip'); }
  if (!zip.has('Home.xml')) fail('sh3d.err.nohome');
  let text = await zip.text('Home.xml', { max: 64 * 1024 * 1024 });
  if (/<!DOCTYPE[^>]*\[/.test(text)) fail('sh3d.err.doctype');
  text = text.replace(/<!DOCTYPE[^>]*>/, '');
  let root;
  try { root = parseXml(text); } catch (e) { fail('sh3d.err.xml', { why: e && e.message }); }
  if (root.tag === '#root') root = root.children.find((c) => c.tag === 'home') || root;
  if (root.tag !== 'home') fail('sh3d.err.nohome');
  return { zip, root };
}

/** MTL text → Map name → { rgb, alpha, map } */
function readMtl(text) {
  const out = new Map();
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const p = raw.trim().split(/\s+/), tag = p[0];
    if (tag === 'newmtl') { cur = { rgb: [0.7, 0.7, 0.7], alpha: 1, map: null }; out.set(p.slice(1).join(' '), cur); }
    else if (!cur) continue;
    else if (tag === 'Kd') { const c = [1, 2, 3].map((i) => Number(p[i])); if (c.every(Number.isFinite)) cur.rgb = c.map((v) => Math.min(1, Math.max(0, v))); }
    else if (tag === 'd') { const a = Number(p[1]); if (Number.isFinite(a)) cur.alpha = Math.min(1, Math.max(0, a)); }
    else if (tag === 'map_Kd') cur.map = p[p.length - 1];
  }
  return out;
}

/** An OBJ model in its own file axes (y up), triangles grouped by material. */
function readObjColored(text) {
  const V = [], groups = new Map();
  let mtllib = [], cur = '', tris = 0;
  for (const raw of text.split(/\r?\n/)) {
    const s = raw.trim();
    if (!s || s[0] === '#') continue;
    const p = s.split(/\s+/);
    if (p[0] === 'v') { const q = [Number(p[1]), Number(p[2]), Number(p[3])]; V.push(q.every(Number.isFinite) ? q : [0, 0, 0]); if (V.length > 1_000_000) break; }
    else if (p[0] === 'mtllib') mtllib.push(s.slice(7).trim());
    else if (p[0] === 'usemtl') cur = p.slice(1).join(' ');
    else if (p[0] === 'f') {
      const id = p.slice(1).map((t) => { let i = parseInt(t, 10); if (i < 0) i = V.length + 1 + i; return i - 1; });
      if (id.length < 3 || id.some((i) => !(i >= 0 && i < V.length))) continue;
      let g = groups.get(cur);
      if (!g) groups.set(cur, (g = []));
      for (let j = 1; j + 1 < id.length; j++) { g.push(id[0], id[j], id[j + 1]); tris++; }
      if (tris > 300_000) break;
    }
  }
  return tris ? { V, groups, mtllib } : null;
}

/** The average color of a texture picture, when this place can decode pictures (a browser); null otherwise. */
async function pictureColor(bytes) {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') return null;
  try {
    const bmp = await createImageBitmap(new Blob([bytes]));
    const c = new OffscreenCanvas(8, 8), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data, sum = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 32) continue; sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; n++; }
    return n ? sum.map((v) => v / n / 255) : null;
  } catch (e) { return null; }
}

/** → { raw } the parsed OBJ with its materials, or { why: 'dae'|'3ds'|'format'|'missing' }. */
async function loadModel(zip, entry, rgbIssues) {
  try {
    let z = zip, name = entry;
    if (!z.has(name)) return { why: 'missing' };
    const head = await z.read(name, { max: 32 * 1024 * 1024 });
    if (head[0] === 0x50 && head[1] === 0x4b) {   // a model zipped with its materials and textures
      z = await ZipIndex.open(new Blob([head]));
      const list = [...(z.names?.() ?? z.entries?.keys?.() ?? [])];
      name = list.find((n) => /\.obj$/i.test(n)) || list.find((n) => /\.dae$/i.test(n)) || list.find((n) => /\.3ds$/i.test(n)) || list[0];
      if (!name) return { why: 'missing' };
    }
    if (/\.dae$/i.test(name)) return { why: 'dae' };
    if (/\.3ds$/i.test(name)) return { why: '3ds' };
    const text = await z.text(name, { max: 32 * 1024 * 1024 });
    if (/^\s*<\?xml|<COLLADA/i.test(text.slice(0, 200))) return { why: 'dae' };
    const obj = readObjColored(text);
    if (!obj) return { why: 'format' };
    const mats = new Map();
    for (const lib of obj.mtllib) {
      const path = dirOf(name) + lib;
      if (z.has(path)) for (const [k, v] of readMtl(await z.text(path, { max: 4 * 1024 * 1024 }))) mats.set(k, v);
    }
    for (const m of mats.values()) {
      if (!m.map) continue;
      const path = dirOf(name) + m.map;
      const c = z.has(path) ? await pictureColor(await z.read(path, { max: 16 * 1024 * 1024 })) : null;
      if (c) m.rgb = c;
      rgbIssues.textures++;
    }
    return { raw: { ...obj, mats } };
  } catch (e) { return { why: 'format' }; }
}

/**
 * The model's mesh in the piece's own box: x across (w), y toward north at turn 0 (the file's model front, +z, faces -y), z up from 0.
 * `rot` = the file's modelRotation (9 numbers, row by row, in model axes). Parts by color for CC-RENDER-PARTS.
 */
function fitMesh(raw, { w, d, h, rot, mirrored, color }) {
  let V = raw.V;
  if (rot) V = V.map((p) => [rot[0] * p[0] + rot[1] * p[1] + rot[2] * p[2], rot[3] * p[0] + rot[4] * p[1] + rot[5] * p[2], rot[6] * p[0] + rot[7] * p[1] + rot[8] * p[2]]);
  const Z = V.map((p) => [p[0], -p[2], p[1]]);
  const used = new Set();
  for (const g of raw.groups.values()) for (const i of g) used.add(i);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const i of used) for (let k = 0; k < 3; k++) { if (Z[i][k] < min[k]) min[k] = Z[i][k]; if (Z[i][k] > max[k]) max[k] = Z[i][k]; }
  const S = [w, d, h].map((s, k) => s / Math.max(1e-9, max[k] - min[k]));
  const map = new Map(), positions = [], indices = [], parts = [];
  const vert = (i) => {
    let n = map.get(i);
    if (n === undefined) {
      n = positions.length / 3; map.set(i, n);
      positions.push((Z[i][0] - (min[0] + max[0]) / 2) * S[0] * (mirrored ? -1 : 1), (Z[i][1] - (min[1] + max[1]) / 2) * S[1], (Z[i][2] - min[2]) * S[2]);
    }
    return n;
  };
  const byColor = new Map();
  for (const [name, g] of raw.groups) {
    const m = raw.mats.get(name), rgb = color ? rgbOfHex(color) : m ? m.rgb : [0.72, 0.68, 0.62], alpha = color ? 1 : m ? m.alpha : 1;
    const key = rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('') + '/' + Math.round(alpha * 100) / 100;
    let c = byColor.get(key);
    if (!c) byColor.set(key, (c = []));
    for (const i of g) c.push(i);
  }
  let list = [...byColor].sort((a, b) => b[1].length - a[1].length);
  if (list.length > 40) { const rest = list.slice(39).flatMap((x) => x[1]); list = [...list.slice(0, 39), [list[39][0], rest]]; }
  for (const [key, g] of list) {
    const from = indices.length / 3;
    for (let i = 0; i < g.length; i += 3) {
      const a = vert(g[i]), b = vert(g[i + 1]), c = vert(g[i + 2]);
      if (mirrored) indices.push(a, c, b); else indices.push(a, b, c);
    }
    const [hex, alpha] = key.split('/');
    parts.push({ from, to: indices.length / 3 - 1, color: '#' + hex, alpha: Number(alpha) });
  }
  return { positions, indices, parts };
}

function boxModel(w, d, h) {
  const x = w / 2, y = d / 2;
  const P = [-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0, -x, -y, h, x, -y, h, x, y, h, -x, y, h];
  const I = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  return { positions: P, indices: I, parts: [] };
}

/** The home as data for building elements. Lengths mm, plan y flipped (north up), turns in degrees anticlockwise. */
export async function sh3dToModel(file) {
  const { zip, root } = await openHome(file);
  const wallHeight = num(root.attrs.wallHeight, 250) * MM;
  const issues = new Map();
  const issue = (key, n = 1) => issues.set(key, (issues.get(key) || 0) + n);
  const kids = (tag) => root.children.filter((c) => c.tag === tag);
  const X = (v) => num(v) * MM, Y = (v) => -num(v) * MM;

  const levels = kids('level').map((l) => ({ id: l.attrs.id, name: l.attrs.name || '', elevation: num(l.attrs.elevation) * MM, height: num(l.attrs.height, wallHeight / MM) * MM, floorThickness: num(l.attrs.floorThickness, 12) * MM, viewable: l.attrs.viewable !== 'false' }))
    .sort((a, b) => a.elevation - b.elevation);
  if (!levels.length) levels.push({ id: '', name: '', elevation: 0, height: wallHeight, floorThickness: 12 * MM, viewable: true });
  const levelOf = (n) => { const i = levels.findIndex((l) => l.id === n.attrs.level); return i < 0 ? 0 : i; };

  const walls = [];
  for (const w of kids('wall')) {
    const a = [X(w.attrs.xStart), Y(w.attrs.yStart)], b = [X(w.attrs.xEnd), Y(w.attrs.yEnd)];
    const t = num(w.attrs.thickness, 7.5) * MM, level = levelOf(w);
    const height = num(w.attrs.height, levels[level].height / MM) * MM, end = w.attrs.heightAtEnd ? num(w.attrs.heightAtEnd) * MM : height;
    if (!(Math.hypot(b[0] - a[0], b[1] - a[1]) >= 1) || !(t > 0) || !(height > 0)) { issue('badwall'); continue; }
    // the arc sweeps from start to end with the file's angle (plan y down), which is clockwise with north up: a negative bulge
    const ext = num(w.attrs.arcExtent);
    let bulge = ext ? -Math.tan(ext / 4) : 0;
    if (Math.abs(bulge) > Math.tan((67.5 * Math.PI) / 180)) { issue('arcbig'); bulge = 0; }
    if (w.children.some((c) => c.tag === 'baseboard')) issue('baseboards');
    if (w.children.some((c) => c.tag === 'texture') || w.attrs.pattern) issue('walltex');
    walls.push({ id: w.attrs.id, level, a, b, bulge, t, height, heightEnd: end, left: argb(w.attrs.leftSideColor), right: argb(w.attrs.rightSideColor), top: argb(w.attrs.topColor) });
  }

  const rooms = [];
  for (const r of kids('room')) {
    const poly = r.children.filter((c) => c.tag === 'point').map((c) => [X(c.attrs.x), Y(c.attrs.y)]);
    if (poly.length < 3) { issue('badroom'); continue; }
    if (r.children.some((c) => c.tag === 'texture')) issue('floortex');
    rooms.push({ level: levelOf(r), name: r.attrs.name || '', poly, floorVisible: r.attrs.floorVisible !== 'false', ceilingVisible: r.attrs.ceilingVisible !== 'false', floorColor: argb(r.attrs.floorColor), ceilingColor: argb(r.attrs.ceilingColor) });
  }

  const extra = { textures: 0 }, cache = new Map(), groups = [], pieces = [];
  async function piece(p, group) {
    if (p.tag === 'furnitureGroup') {
      const g = groups.push({ name: p.attrs.name || '' }) - 1;
      for (const c of p.children.filter((k) => PIECE_RE.test(k.tag))) await piece(c, g);
      return;
    }
    if (p.attrs.visible === 'false') { issue('hidden'); return; }
    const w = num(p.attrs.width, 50) * MM, d = num(p.attrs.depth, 50) * MM, h = num(p.attrs.height, 50) * MM;
    if (!(w > 0 && d > 0 && h > 0)) { issue('badpiece'); return; }
    const level = levelOf(p), mirrored = p.attrs.modelMirrored === 'true', angle = num(p.attrs.angle), name = p.attrs.name || p.tag;
    const isOpening = p.tag === 'doorOrWindow' || p.attrs.doorOrWindow === 'true';
    const elevation = num(p.attrs.elevation) * MM;
    const lower = (name + ' ' + (p.attrs.catalogId || '')).toLowerCase();
    const sashes = p.children.filter((c) => c.tag === 'sash').map((c) => ({ xAxis: num(c.attrs.xAxis), yAxis: num(c.attrs.yAxis), width: num(c.attrs.width), start: num(c.attrs.startAngle), end: num(c.attrs.endAngle) }));
    let kind = 'furniture';
    if (p.tag === 'light') kind = 'light';
    else if (isOpening) kind = /window|fen[eê]tre|fenster|ventana/.test(lower) || (!/door|porte|t[üu]r|puerta|gate/.test(lower) && elevation > 100) ? 'window' : 'door';
    const raw = p.attrs.modelRotation ? p.attrs.modelRotation.trim().split(/\s+/).map(Number) : null;
    const rot = raw && raw.length === 9 && raw.every(Number.isFinite) ? raw : null;
    let mesh = null, reason = '';
    if (p.attrs.model) {
      if (!cache.has(p.attrs.model)) cache.set(p.attrs.model, await loadModel(zip, p.attrs.model, extra));
      const m = cache.get(p.attrs.model);
      if (m.raw) mesh = fitMesh(m.raw, { w, d, h, rot, mirrored, color: argb(p.attrs.color) });
      else reason = m.why;
    } else reason = 'missing';
    if (!mesh) { if (p.attrs.model || !isOpening) issue('model-' + reason); else reason = ''; mesh = boxModel(w, d, h); }
    if (p.children.some((c) => c.tag === 'texture' || c.tag === 'material')) issue('piecetex');
    const piece_ = {
      kind, name, catalog: p.attrs.catalogId || '', level, group, x: X(p.attrs.x), y: Y(p.attrs.y), z: elevation, rot: -angle * D, w, d, h, mirrored, mesh, reason,
      wallThickness: p.attrs.wallThickness !== undefined ? num(p.attrs.wallThickness) : null, cutShape: p.attrs.cutOutShape || '', sashes,
    };
    if (kind === 'light') {
      piece_.power = Math.min(1, Math.max(0, num(p.attrs.power, 0.5)));
      piece_.sources = p.children.filter((c) => c.tag === 'lightSource').slice(0, 8).map((c) => ({ fx: num(c.attrs.x, 0.5), fy: num(c.attrs.y, 0.5), fz: num(c.attrs.z, 0.5), color: argb(c.attrs.color) }));
    }
    pieces.push(piece_);
  }
  for (const p of root.children.filter((c) => PIECE_RE.test(c.tag))) await piece(p, null);
  if (extra.textures) issue('textures', extra.textures);

  const cameras = [];
  for (const c of root.children.filter((k) => k.tag === 'observerCamera' || k.tag === 'camera')) {
    const at = c.attrs.attribute || (c.tag === 'observerCamera' ? 'observerCamera' : 'storedCamera');
    const kind = at === 'topCamera' ? 'top' : at === 'observerCamera' ? 'observer' : 'stored';
    const yaw = num(c.attrs.yaw), pitch = num(c.attrs.pitch), fov = num(c.attrs.fieldOfView, 1.0995);
    // yaw 0 looks down the plan (south), turning clockwise on screen; a positive pitch looks down
    const dir = [-Math.sin(yaw) * Math.cos(pitch), -Math.cos(yaw) * Math.cos(pitch), -Math.sin(pitch)];
    // the file's angle is across the view (about 4:3); the app's is up and down
    const vfov = 2 * Math.atan(Math.tan(Math.min(2.6, Math.max(0.1, fov)) / 2) * 3 / 4) * D;
    cameras.push({ kind, name: c.attrs.name || '', pos: [X(c.attrs.x), Y(c.attrs.y), num(c.attrs.z) * MM], dir, fov: Math.round(vfov * 10) / 10 });
  }

  const dimensions = kids('dimensionLine').map((n) => {
    // the offset is to the left of start → end as the plan shows it (y down), which is the right with north up
    const a = [X(n.attrs.xStart), Y(n.attrs.yStart)], b = [X(n.attrs.xEnd), Y(n.attrs.yEnd)];
    return { level: levelOf(n), a, b, offset: -num(n.attrs.offset) * MM };
  }).filter((x) => Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) >= 1);
  const labels = kids('label').map((n) => ({ level: levelOf(n), text: (n.children.find((c) => c.tag === 'text')?.text || '').trim(), p: [X(n.attrs.x), Y(n.attrs.y)], rot: -num(n.attrs.angle) * D })).filter((x) => x.text);
  if (kids('polyline').length) issue('polylines', kids('polyline').length);

  const compass = kids('compass')[0];
  let north = null, lat = null, lon = null;
  if (compass) {
    // northDirection turns clockwise from the top of the plan; true north in the app turns anticlockwise from +Y
    north = -num(compass.attrs.northDirection) * D;
    if (compass.attrs.latitude !== undefined && compass.attrs.longitude !== undefined) { lat = num(compass.attrs.latitude) * D; lon = num(compass.attrs.longitude) * D; }
  }
  if (!walls.length && !rooms.length && !pieces.length) fail('sh3d.err.empty');
  return { name: root.attrs.name ? String(root.attrs.name).split(/[\\/]/).pop().replace(/\.sh3d$/i, '') : '', wallHeight, levels, walls, rooms, pieces, groups, cameras, dimensions, labels, north, lat, lon, issues };
}
