/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — names written into the file ("Level_…", "Mat_…"), never shown */
/**
 * write-u3d.js — Universal 3D writer (ECMA-363, 4th edition): the 3D a PDF page holds (MW.1681). Written from the public standard
 * (clause 9 the blocks, clause 10 and Annex A the bit stream writer), the exact mirror of the reader in read-u3d.js. DOM-free.
 *
 * The file: header, then declarations (a group node per level under one root group; a model node per element with its shading
 * modifier; a CLOD mesh declaration per distinct mesh; a Lit Texture Shader and a Material Resource per color), then one CLOD base
 * mesh continuation per mesh, which is the whole mesh (Minimum Resolution = Final Maximum Resolution, so no progressive blocks).
 * Positions and normals are 32-bit floats (the format's own type). To keep them accurate, each element's points are written around
 * the element's centre and the centre is carried by its node transform, under a root group at the model's centre. Meshes that are
 * the same after that (copies of a window) are written once. Units: metres, Y up (the scene handed in).
 * Not written: textures, line and point sets, lights, views, animation, properties.
 *
 *   writeU3d(elements, { name }) → { bytes, nodes, meshes, materials, levels, triangles }
 *       elements = [{ group | name, level, positions: [x, y, z, …], parts: [{ color: [r, g, b], alpha, indices: [i, …] }] }]
 */
import { Ctx } from './read-u3d.js';

const STATIC_FULL = 0x400, MAX_RANGE = STATIC_FULL + 0x3fff;
const SWAP8 = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15];
const swap8 = (v) => ((SWAP8[v & 0xf] << 4) | SWAP8[v >>> 4]) >>> 0;
const enc = new TextEncoder();
const f32bits = new DataView(new ArrayBuffer(4));

/** The bit stream writer of a data block: everything, compressed or not, goes through one arithmetic coder (Annex A.3.1). */
export class BitWriter {
  constructor() { this.buf = new Uint8Array(256); this.bits = 0; this.high = 0xffff; this.low = 0; this.underflow = 0; this.compressed = false; this.cx = new Ctx(); }
  bit(b) {
    const at = this.bits >>> 3;
    if (at >= this.buf.length) { const n = new Uint8Array(this.buf.length * 2); n.set(this.buf); this.buf = n; }
    if (b) this.buf[at] |= 1 << (this.bits & 7);
    this.bits++;
  }
  /** Write `value` in context `ctx`; false when the escape symbol went out (the caller then writes the value plain). */
  symbol(ctx, value) {
    let symbol = value + 1;
    const cx = this.cx, total = cx.total(ctx);
    let cum = cx.cumFreq(ctx, symbol), freq = cx.freq(ctx, symbol), ok = true;
    if (freq === 0) { symbol = 0; cum = cx.cumFreq(ctx, 0); freq = cx.freq(ctx, 0); ok = false; }
    const range = this.high + 1 - this.low;
    let high = this.low - 1 + Math.floor(range * (cum + freq) / total);
    let low = this.low + Math.floor(range * cum / total);
    cx.add(ctx, symbol);
    let bit = low >>> 15;
    while ((high & 0x8000) === (low & 0x8000)) {
      high = ((high & 0x7fff) << 1) | 1;
      this.bit(bit);
      while (this.underflow > 0) { this.underflow--; this.bit(bit ^ 1); }
      low = (low & 0x7fff) << 1;
      bit = low >>> 15;
    }
    while (!(high & 0x4000) && (low & 0x4000)) {
      high = (((high & 0x7fff) << 1) | 0x8001) & 0xffff;
      low = (low << 1) & 0x7fff;
      this.underflow++;
    }
    this.low = low; this.high = high;
    return ok;
  }
  u8(v) { this.symbol(0, swap8(v & 0xff)); }
  u16(v) { this.u8(v & 0xff); this.u8((v >>> 8) & 0xff); }
  u32(v) { this.u16(v & 0xffff); this.u16((v >>> 16) & 0xffff); }
  f32(v) { f32bits.setFloat32(0, v, true); this.u32(f32bits.getUint32(0, true)); }
  cu32(ctx, v) {
    this.compressed = true;
    if (ctx !== 0 && ctx < MAX_RANGE) { if (!this.symbol(ctx, v)) { this.u32(v); this.cx.add(ctx, v + 1); } } else this.u32(v);
  }
  str(s) { const b = enc.encode(s); this.u16(b.length); for (const c of b) this.u8(c); }
  /** The data section: flush the coder when it was used, to a whole byte. */
  done() {
    if (this.compressed) this.u32(0);
    return this.buf.slice(0, (this.bits + 7) >>> 3);
  }
}

/** A growing little-endian byte string: the declaration blocks hold no compressed values, so their bytes are plain. */
class Bytes {
  constructor() { this.b = []; }
  u16(v) { this.b.push(v & 255, (v >>> 8) & 255); return this; }
  u32(v) { this.u16(v & 0xffff); return this.u16((v >>> 16) & 0xffff); }
  f32(v) { f32bits.setFloat32(0, v, true); return this.u32(f32bits.getUint32(0, true)); }
  str(s) { const b = enc.encode(s); this.u16(b.length); for (const c of b) this.b.push(c); return this; }
  raw(a) { for (let i = 0; i < a.length; i++) this.b.push(a[i]); return this; }
  pad() { while (this.b.length % 4) this.b.push(0); return this; }
  get data() { return Uint8Array.from(this.b); }
}

/** type, data size, meta size (none), data padded to 4 bytes. */
function block(type, data) {
  const out = new Uint8Array(12 + Math.ceil(data.length / 4) * 4), dv = new DataView(out.buffer);
  dv.setUint32(0, type >>> 0, true); dv.setUint32(4, data.length, true);
  out.set(data, 12);
  return out;
}

/** A modifier chain: name, type (0 node, 1 model resource), no bounds, padding, the declaration blocks. */
function chain(name, type, blocks) {
  const w = new Bytes().str(name).u32(type).u32(0).pad().u32(blocks.length);
  for (const b of blocks) w.raw(b);
  return block(0xffffff14, w.data);
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const moved = (t) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, t[0], t[1], t[2], 1];   // column by column (9.5.1.2.3): the move is in the last one

function parentData(w, parent, m) { w.u32(1).str(parent); for (const v of m) w.f32(v); }

/** Names must be unique within their palette; no control characters; at most 200 bytes. */
function namer() {
  const used = new Map();
  return (wanted) => {
    let s = String(wanted ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() || 'item';
    while (enc.encode(s).length > 190) s = s.slice(0, -1);
    let n = used.get(s) || 0, out = s;
    do { n++; out = n === 1 ? s : s + '_' + n; } while (n > 1 && used.has(out));
    used.set(s, n);
    if (out !== s) used.set(out, 1);
    return out;
  };
}

const boundsOf = (p, lo, hi) => { for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) { const v = p[i + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; } };
const mid = (lo, hi) => [0, 1, 2].map((a) => (Number.isFinite(lo[a]) ? Math.fround((lo[a] + hi[a]) / 2) : 0));

/** One element's mesh around `centre`: positions, one normal per distinct face direction, faces with their shading (color). */
function meshOf(el, centre, shaderOf) {
  const P = new Float32Array(el.positions.length);
  for (let i = 0; i < el.positions.length; i++) P[i] = el.positions[i] - centre[i % 3];
  const shaders = [], faces = [], normals = [], normalAt = new Map();
  for (const part of el.parts) {
    if (!part.indices.length) continue;
    const name = shaderOf(part);
    let shading = shaders.indexOf(name);
    if (shading < 0) shading = shaders.push(name) - 1;
    const I = part.indices;
    for (let t = 0; t + 2 < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
      const n = l > 0 ? [x / l, y / l, z / l] : [0, 1, 0];
      const key = Math.round(n[0] * 1e4) + ',' + Math.round(n[1] * 1e4) + ',' + Math.round(n[2] * 1e4);
      let ni = normalAt.get(key);
      if (ni === undefined) { ni = normals.length / 3; normals.push(n[0], n[1], n[2]); normalAt.set(key, ni); }
      faces.push(shading, I[t], I[t + 1], I[t + 2], ni);
    }
  }
  return { P, normals: Float32Array.from(normals), faces: Uint32Array.from(faces), shaders };
}

/** Two elements share a mesh only when every number of it is the same (the hash only picks the candidates). */
function meshKey(m) {
  let h = 2166136261;
  const eat = (a) => { const u = new Uint32Array(a.buffer, a.byteOffset, a.length); for (const v of u) h = Math.imul(h ^ v, 16777619) >>> 0; };
  eat(m.P); eat(m.faces);
  return h + ':' + m.P.length + ':' + m.faces.length + ':' + m.shaders.join('|');
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

function declaration(m) {
  const nf = m.faces.length / 5, np = m.P.length / 3, nn = m.normals.length / 3;
  const w = new Bytes().str(m.name).u32(0).u32(0).u32(nf).u32(np).u32(nn).u32(0).u32(0).u32(0).u32(m.shaders.length);
  for (let i = 0; i < m.shaders.length; i++) w.u32(0).u32(0).u32(i);   // no per-corner colors, no texture layers, original shading id
  w.u32(np).u32(np);                                                   // the base mesh is the whole mesh
  w.u32(1000).u32(1000).u32(1000);                                     // quality factors (information only)
  w.f32(1).f32(1).f32(1).f32(1).f32(1);                                // inverse quantization (nothing in the file is quantized)
  w.f32(0.999).f32(0.999).f32(0.999);                                  // normal crease, update, tolerance: keep edges sharp
  w.u32(0);                                                            // no bones
  return block(0xffffff31, w.data);
}

function baseMesh(m) {
  const nf = m.faces.length / 5, np = m.P.length / 3, nn = m.normals.length / 3;
  const w = new BitWriter();
  w.str(m.name); w.u32(0);
  w.u32(nf); w.u32(np); w.u32(nn); w.u32(0); w.u32(0); w.u32(0);
  for (const v of m.P) w.f32(v);
  for (const v of m.normals) w.f32(v);
  const cP = STATIC_FULL + np, cN = STATIC_FULL + nn, F = m.faces;
  for (let f = 0; f < F.length; f += 5) {
    w.cu32(1, F[f]);
    for (let c = 1; c <= 3; c++) { w.cu32(cP, F[f + c]); w.cu32(cN, F[f + 4]); }
  }
  return block(0xffffff3b, w.done());
}

function material(name, c) {
  const w = new Bytes().str(name).u32(0x3f);                            // ambient, diffuse, specular, emissive, reflectivity, opacity
  for (const v of c.color) w.f32(v * 0.4);
  for (const v of c.color) w.f32(v);
  for (let i = 0; i < 6; i++) w.f32(0);
  w.f32(0).f32(c.alpha);
  return block(0xffffff54, w.data);
}
function shader(name, mat) {
  // lighting on, alpha test always passes, alpha blending, first render pass, no textures
  return block(0xffffff53, new Bytes().str(name).u32(1).f32(0).u32(0x617).u32(0x606).u32(1).u32(0).u32(0).str(mat).data);
}
function shadingModifier(name, shaders) {
  const w = new Bytes().str(name).u32(1).u32(1).u32(shaders.length);    // chain index 1, applies to meshes
  for (const s of shaders) w.u32(1).str(s);
  return block(0xffffff45, w.data);
}

const clamp = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0.8));

export function writeU3d(elements, { name = 'model' } = {}) {
  const kept = elements.filter((e) => e.positions.length && e.parts.some((p) => p.indices.length));
  if (!kept.length) throw Object.assign(new Error('nothing to write'), { code: 'empty' });
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const e of kept) boundsOf(e.positions, lo, hi);
  const origin = mid(lo, hi);
  const nodeName = namer(), resName = namer();
  const colors = new Map(), mats = [];
  const shaderOf = (part) => {
    const color = [0, 1, 2].map((k) => Math.fround(clamp(part.color?.[k]))), alpha = Math.fround(clamp(part.alpha ?? 1));
    const key = color.join(',') + ',' + alpha;
    let s = colors.get(key);
    if (!s) {
      const hex = color.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
      s = 'Mat_' + hex + (alpha < 1 ? '_a' + Math.round(alpha * 100) : '') + '_' + (mats.length + 1);
      colors.set(key, s); mats.push({ name: s, color, alpha });
    }
    return s;
  };
  const decl = [], cont = [];
  const root = nodeName(name);
  const group = (gname, parent, m) => { const w = new Bytes().str(gname); parentData(w, parent, m); return chain(gname, 0, [block(0xffffff21, w.data)]); };
  decl.push(group(root, '', moved(origin)));
  const levels = new Map(), meshes = new Map(), made = [];
  let triangles = 0;
  for (const e of kept) {
    let parent = root;
    const level = e.level ?? null;
    if (level !== null && level !== '') {
      parent = levels.get(level);
      if (!parent) { parent = nodeName(level); levels.set(level, parent); decl.push(group(parent, root, IDENTITY)); }
    }
    const l = [Infinity, Infinity, Infinity], h = [-Infinity, -Infinity, -Infinity];
    boundsOf(e.positions, l, h);
    const centre = mid(l, h);
    let m = meshOf(e, centre, shaderOf);
    if (!m.faces.length) continue;
    const node = nodeName(e.group || e.name || 'element');
    const key = meshKey(m);
    let bucket = meshes.get(key);
    if (!bucket) meshes.set(key, (bucket = []));
    const again = bucket.find((o) => same(o.P, m.P) && same(o.faces, m.faces));
    if (again) m = again;
    else { m.name = resName(node); bucket.push(m); made.push(m); }
    triangles += m.faces.length / 5;
    const w = new Bytes().str(node);
    parentData(w, parent, moved(centre.map((v, a) => v - origin[a])));
    w.str(m.name).u32(3);                                                // model resource; front and back faces show
    decl.push(chain(node, 0, [block(0xffffff22, w.data), shadingModifier(node, m.shaders)]));
  }
  for (const m of made) { decl.push(chain(m.name, 1, [declaration(m)])); cont.push(baseMesh(m)); }
  for (const c of mats) decl.push(shader(c.name, c.name), material(c.name, c));
  const size = (list) => list.reduce((s, b) => s + b.length, 0);
  const HEADER = 12 + 24;
  const declSize = HEADER + size(decl), fileSize = declSize + size(cont);
  // version 0.0 (the number files in use carry), base profile, sizes, UTF-8
  const header = block(0x00443355, new Bytes().u16(0).u16(0).u32(0).u32(declSize).u32(fileSize % 4294967296).u32(Math.floor(fileSize / 4294967296)).u32(106).data);
  const bytes = new Uint8Array(fileSize);
  let at = 0;
  for (const b of [header, ...decl, ...cont]) { bytes.set(b, at); at += b.length; }
  return { bytes, nodes: decl.length, meshes: made.length, materials: mats.length, levels: levels.size, elements: kept.length, triangles };
}
