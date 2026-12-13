/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-review.js: the maths behind "Review before download" (MW.329). No DOM, no three.js: tools/bimcraft-test runs it in Node.
 *
 *   readGlbMesh(bytes)            → { triangles, objects, meshes, materials, pictures, bounds, tris: Float32Array (9 per triangle, world), colors: Float32Array (3 per triangle) } | null
 *                                    a minimal reader for what glb-bim.js writes: triangle meshes, node matrices, base colours (linear → sRGB)
 *   batchPreview(models, opt)     → { triangles, bounds, tris, colors }   the same shape drawn from the mesh list the writers read (models' batches)
 *   leftOut(models, opt)          → [{ id, label, count, keys }]  what the writer will not carry (hidden elements, hidden levels, spaces, no shape)
 *   categoryCounts(models, opt)   → Map className → elements the file carries
 *   topRows(map, n)               → { rows: [[name, n]…], more }  top n by count, the rest as "and more"
 *   sha256Hex(bytes)              → Promise<string> (Web Crypto)
 *   thin(pre, limit)              → the preview cut to at most `limit` triangles (every k-th), { …pre, shown, simplified }
 */

const toSrgb = (c) => { const v = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; return Math.min(1, Math.max(0, v)); };
const sizeOf = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function chunks(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 20 || dv.getUint32(0, true) !== 0x46546c67) return null;
  let off = 12, json = null, bin = null;
  while (off + 8 <= bytes.length) {
    const n = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    const body = bytes.subarray(off + 8, off + 8 + n);
    if (body.length !== n) return null;
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(body));
    else if (type === 0x004e4942 && !bin) bin = body;
    off = (off + 8 + n + 3) & ~3;
  }
  return json ? { json, bin } : null;
}

function readAccessor(J, bin, index) {
  const a = J.accessors[index], v = J.bufferViews[a.bufferView], n = sizeOf[a.type];
  const at = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0);
  if (a.componentType === 5126) return new Float32Array(bin.buffer.slice(at, at + a.count * n * 4));
  if (a.componentType === 5125) return new Uint32Array(bin.buffer.slice(at, at + a.count * n * 4));
  if (a.componentType === 5123) return new Uint16Array(bin.buffer.slice(at, at + a.count * n * 2));
  throw new Error('component type ' + a.componentType);   // i18n-ignore: technical error for an unreadable glTF file, caught and replaced by the review flow words
}

export function readGlbMesh(bytes) {
  const c = chunks(bytes);
  if (!c) return null;
  const { json: J, bin } = c;
  const roots = (J.scenes && J.scenes[J.scene || 0] && J.scenes[J.scene || 0].nodes) || [];
  const out = [], col = [];
  let objects = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const mul = (a, b) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; };
  const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const walk = (ni, parent) => {
    const N = J.nodes[ni], M = N.matrix ? mul(parent, N.matrix) : N.translation ? mul(parent, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, N.translation[0], N.translation[1], N.translation[2], 1]) : parent;
    if (N.mesh !== undefined && J.meshes && J.meshes[N.mesh] && bin) {
      objects++;
      for (const p of J.meshes[N.mesh].primitives) {
        if ((p.mode ?? 4) !== 4 || p.attributes.POSITION === undefined) continue;
        const pos = readAccessor(J, bin, p.attributes.POSITION), idx = p.indices !== undefined ? readAccessor(J, bin, p.indices) : null;
        const mat = p.material !== undefined && J.materials ? J.materials[p.material] : null;
        const f = (mat && mat.pbrMetallicRoughness && mat.pbrMetallicRoughness.baseColorFactor) || null;
        const rgb = f ? [toSrgb(f[0]), toSrgb(f[1]), toSrgb(f[2])] : [0.8, 0.8, 0.8];   // a textured material has no flat colour: a neutral grey stands for it
        const n = idx ? idx.length : pos.length / 3;
        for (let t = 0; t + 2 < n; t += 3) {
          for (let k = 0; k < 3; k++) {
            const v = idx ? idx[t + k] : t + k, x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
            const X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], Z = M[2] * x + M[6] * y + M[10] * z + M[14];
            out.push(X, Y, Z);
            if (X < lo[0]) lo[0] = X; if (Y < lo[1]) lo[1] = Y; if (Z < lo[2]) lo[2] = Z;
            if (X > hi[0]) hi[0] = X; if (Y > hi[1]) hi[1] = Y; if (Z > hi[2]) hi[2] = Z;
          }
          col.push(rgb[0], rgb[1], rgb[2]);
        }
      }
    }
    for (const ch of N.children || []) walk(ch, M);
  };
  for (const r of roots) walk(r, ID);
  const triangles = out.length / 9;
  return {
    triangles, objects, meshes: (J.meshes || []).length, materials: (J.materials || []).length, pictures: (J.images || []).length,
    bounds: triangles ? { min: lo, max: hi } : null, tris: Float32Array.from(out), colors: Float32Array.from(col),
  };
}

const ID4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const hexRgb = (c) => [0, 1, 2].map((k) => Math.min(1, Math.max(0, (c && c[k]) ?? 0.8)));

/** Elements of a model as { key, id, cls, runs } for the shown models; the one place that knows how batches list their elements. */
function* elementsOf(models) {
  for (const e of models) {
    if (e.visible === false) continue;
    const M = e.model, keyBase = M.keyBase || 0, runs = new Map();
    for (const bt of M.batches || []) {
      const E = bt.elems;
      for (let k = 0; k < E.ids.length; k++) {
        const key = E.ids[k];
        let r = runs.get(key);
        if (!r) runs.set(key, (r = []));
        r.push({ bt, t0: E.t0[k], tn: E.tn[k], v0: E.v0[k], vn: E.vn[k] });
      }
    }
    yield { entry: e, model: M, keyBase, runs };
  }
}

/** What an element is called by its class: IfcFurnishingElement → "Furnishing element" is the UI's job; here the class name only. */
export function leftOut(models, { isOut = () => null, spaces = false } = {}) {
  const by = new Map();
  const add = (id, label, key) => { let r = by.get(id); if (!r) by.set(id, (r = { id, label, count: 0, keys: [] })); r.count++; r.keys.push(key); };
  for (const { model: M, keyBase, runs } of elementsOf(models)) {
    for (const [key] of runs) {
      const cls = (M.classOf && M.classOf.get(key - keyBase)) || 'IfcBuildingElementProxy';
      const why = isOut(key, cls);
      if (cls === 'IfcSpace' && !spaces) add('spaces', 'IfcSpace', key);
      else if (why) add(why + ':' + cls, cls, key);
    }
    // elements the model lists that have no triangles at all: nothing to write
    for (const [id, cls] of M.classOf || []) if (!runs.has(keyBase + id) && cls !== 'IfcSpace') add('noshape:' + cls, cls, keyBase + id);
  }
  return [...by.values()];
}

export function categoryCounts(models, { isOut = () => null, spaces = false } = {}) {
  const n = new Map();
  for (const { model: M, keyBase, runs } of elementsOf(models)) {
    for (const [key] of runs) {
      const cls = (M.classOf && M.classOf.get(key - keyBase)) || 'IfcBuildingElementProxy';
      if (cls === 'IfcSpace' && !spaces) continue;
      if (isOut(key, cls)) continue;
      n.set(cls, (n.get(cls) || 0) + 1);
    }
  }
  return n;
}

/** The triangles the writers read, placed by matrixOf(mi) (viewer space, as the writers do), for a preview drawn from "what was sent to the writer". */
export function batchPreview(models, { matrixOf = () => null, isOut = () => null, spaces = false } = {}) {
  const out = [], col = [];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const { entry, model: M, keyBase, runs } of elementsOf(models)) {
    const P = matrixOf(entry.mi) || ID4;
    for (const [key, parts] of runs) {
      const cls = (M.classOf && M.classOf.get(key - keyBase)) || 'IfcBuildingElementProxy';
      if ((cls === 'IfcSpace' && !spaces) || isOut(key, cls)) continue;
      for (const r of parts) {
        const { bt } = r, ps = bt.positions, ix = bt.indices, rgb = hexRgb(bt.color);
        for (let t = 0; t < r.tn; t++) {
          for (let c = 0; c < 3; c++) {
            const s = ix[(r.t0 + t) * 3 + c] * 3, x = ps[s], y = ps[s + 1], z = ps[s + 2];
            const X = P[0] * x + P[4] * y + P[8] * z + P[12], Y = P[1] * x + P[5] * y + P[9] * z + P[13], Z = P[2] * x + P[6] * y + P[10] * z + P[14];
            out.push(X, Y, Z);
            if (X < lo[0]) lo[0] = X; if (Y < lo[1]) lo[1] = Y; if (Z < lo[2]) lo[2] = Z;
            if (X > hi[0]) hi[0] = X; if (Y > hi[1]) hi[1] = Y; if (Z > hi[2]) hi[2] = Z;
          }
          col.push(rgb[0], rgb[1], rgb[2]);
        }
      }
    }
  }
  const triangles = out.length / 9;
  return { triangles, bounds: triangles ? { min: lo, max: hi } : null, tris: Float32Array.from(out), colors: Float32Array.from(col) };
}

/** At most `limit` triangles of a preview (every k-th); the counts of the file are never taken from this. */
export function thin(pre, limit = 60000) {
  const n = pre.triangles;
  if (n <= limit) return { ...pre, shown: n, simplified: false };
  const k = Math.ceil(n / limit), tris = [], colors = [];
  for (let t = 0; t < n; t += k) { for (let i = 0; i < 9; i++) tris.push(pre.tris[t * 9 + i]); for (let i = 0; i < 3; i++) colors.push(pre.colors[t * 3 + i]); }
  return { ...pre, tris: Float32Array.from(tris), colors: Float32Array.from(colors), shown: tris.length / 9, simplified: true };
}

export function topRows(map, n = 10) {
  const all = [...map].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  return { rows: all.slice(0, n), more: all.length - Math.min(n, all.length) };
}

export async function sha256Hex(bytes) {
  const d = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** IfcFurnishingElement → "Furnishing element" (the class name read as words). */
export function classWords(cls) {
  const w = String(cls || '').replace(/^Ifc/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return w.charAt(0).toUpperCase() + w.slice(1);
}
