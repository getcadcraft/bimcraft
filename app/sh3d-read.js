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
