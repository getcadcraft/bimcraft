/* SPDX-License-Identifier: Apache-2.0 */
/**
 * glb-bim.js — Export › Model for rendering (.glb) (0.6 DC.22, session bim-extra_PART_2; spike docs/spikes/DC.22_PART_2.md).
 * What the 3D view shows, as glTF 2.0 binary for rendering programs that read glTF (Twinmotion opens it with its lights;
 * Enscape takes it as a custom asset). Written from the Khronos glTF 2.0 specification and its ratified extensions
 * KHR_lights_punctual and KHR_materials_transmission. No DOM and no three.js: the scene's geometries are read duck-typed
 * (getAttribute(name).array, index.array, drawRange), so Node tests drive it with plain objects.
 *
 *   sceneGlb(scene, opts) → Promise<{ bytes: Uint8Array, stats: { nodes, triangles, materials, textures, lights } }>
 *     scene = render-bim.js bimScene(…) (items {geometry, matrix, look, lines?, mi?, storey?}, looks, defaultColor)
 *     opts = { settings (render settings: the looks chosen per colour), lamps (bimLamps, only those on are written),
 *              site ({lat, lon, north} | null), names: { storey(mi, storey) → text, material(id) → text, colour(hex) → text,
 *              node (MW.1622: one node of this name holds every batch as a part) },
 *              texSize = 256, generator,
 *              MW.1700, all off by default (the bytes are then as before): camera ({eye, target, fov, aspect, persp, name}),
 *              sun ({dir: unit vector toward the sun or null (down), sky, month, day, hour}), repeats (true: parts that repeat once) }
 *
 * The file: metres, Y up (BimCraft's viewer axes = glTF's). One node per shown batch (a storey × a colour or library material),
 * its world matrix on the node; edges are left out. Materials: pbrMetallicRoughness from the colour's look (render/looks.js)
 * or the library material (render/materials.js); a textured library material carries its texture (render/textures.js, drawn
 * by code, CC0) as an embedded PNG, with UVs in texture repeats (planar metres ÷ the tile's real size); glass is BLEND with
 * KHR_materials_transmission. Lamps → KHR_lights_punctual (point / spot; intensity in candela = lumens ÷ 4π; area lamps as
 * points). MW.1700: the view as a perspective camera; the sun as a directional light in lux (sunLux); a repeated part
 * (glb-repeats.js) as one mesh with a node and a matrix per copy. The site's latitude, longitude and true north go in scenes[0].extras for the person to type into the program's sun.
 */
import { lookFor } from './render/looks.js';
import { material as libMaterial } from './render/materials.js';
import { makeTexture } from './render/textures.js';
import { encodePng } from './png.js';
import { planRepeats } from './glb-repeats.js';
import { SKIES } from './render/looks.js';

const toLin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
export const hexLinear = (hex) => [1, 3, 5].map((i) => +toLin(parseInt(hex.slice(i, i + 2), 16)).toFixed(5));
const round = (x, d = 6) => +x.toFixed(d);

/** The used part of one batch: its triangles' vertices only, re-numbered. → {pos, nor, uv, idx} | null */
export function batchPart(geometry, uvScale = null) {
  const P = geometry.getAttribute('position')?.array, N = geometry.getAttribute('normal')?.array, U = geometry.getAttribute('uv')?.array;
  if (!P) return null;
  const all = geometry.index ? geometry.index.array : null;
  const nv = P.length / 3, dr = geometry.drawRange || { start: 0, count: Infinity };
  const start = dr.start || 0, end = Math.min(all ? all.length : nv, start + (Number.isFinite(dr.count) ? dr.count : Infinity));
  const n = Math.floor((end - start) / 3) * 3;
  if (n <= 0) return null;
  const map = new Int32Array(nv).fill(-1), used = [];
  const idx = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const v = all ? all[start + i] : start + i;
    if (map[v] < 0) { map[v] = used.length; used.push(v); }
    idx[i] = map[v];
  }
  const pos = new Float32Array(used.length * 3), nor = N ? new Float32Array(used.length * 3) : null, uv = U && uvScale ? new Float32Array(used.length * 2) : null;
  used.forEach((v, k) => {
    pos[k * 3] = P[v * 3]; pos[k * 3 + 1] = P[v * 3 + 1]; pos[k * 3 + 2] = P[v * 3 + 2];
    if (nor) {   // unit length (the glTF rule); a degenerate normal points up
      const x = N[v * 3], y = N[v * 3 + 1], z = N[v * 3 + 2], l = Math.hypot(x, y, z);
      if (l > 1e-9) { nor[k * 3] = x / l; nor[k * 3 + 1] = y / l; nor[k * 3 + 2] = z / l; } else nor[k * 3 + 1] = 1;
    }
    if (uv) { uv[k * 2] = U[v * 2] / uvScale[0]; uv[k * 2 + 1] = U[v * 2 + 1] / uvScale[1]; }
  });
  return { pos, nor, uv, idx };
}

/** Rotation turning the node's −Z (a glTF spot light's direction) onto `dir` (unit). → quaternion [x, y, z, w] */
export function quatFromMinusZ(dir) {
  const a = [0, 0, -1], d = dir;
  const c = a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
  if (c < -0.999999) return [0, 1, 0, 0];   // straight back: half a turn about Y
  const x = a[1] * d[2] - a[2] * d[1], y = a[2] * d[0] - a[0] * d[2], z = a[0] * d[1] - a[1] * d[0];
  const w = 1 + c, l = Math.hypot(x, y, z, w);
  return [x / l, y / l, z / l, w / l].map((v) => round(v, 7));
}

export const CLEAR_SUN_LUX = 100000;   // a clear midday sun on a surface facing it
export const LOW_SUN_FLOOR = 0.1;     // a sun just above the horizon still gives this share
/** MW.1700: the sun's strength in the file, in lux: the clear sky's 100,000 × the chosen sky's sun (render/looks.js SKIES, relative
 *  to the clear one) × the sine of the sun's height, never under LOW_SUN_FLOOR. `up` = the upward part of the direction to the sun. */
export const sunLux = (sky, up) => Math.round(CLEAR_SUN_LUX * ((SKIES[sky] || SKIES.clear).sun / SKIES.clear.sun) * Math.max(LOW_SUN_FLOOR, Math.min(1, up)));

/** A camera's rotation: its −Z from the eye to the target, +Y up (straight up or down: −Z of the file is up on screen). → quaternion [x, y, z, w] */
export function lookQuat(eye, target) {
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const z = norm([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  let x = cross([0, 1, 0], z);
  if (Math.hypot(...x) < 1e-6) x = cross([0, 0, -1], z);
  x = norm(x);
  const y = cross(z, x);
  const [m00, m10, m20] = x, [m01, m11, m21] = y, [m02, m12, m22] = z, tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; }
  const l = Math.hypot(...q);
  return q.map((v) => round(v / l, 9));
}

export async function sceneGlb(scene, { settings = null, lamps = [], site = null, names = {}, texSize = 256, generator = 'BimCraft', camera = null, sun = null, repeats = false } = {}) {
  const gltf = { asset: { version: '2.0', generator }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
  const used = new Set();
  const chunks = [];
  let byteLength = 0, triangles = 0;
  const view = (bytes, target) => {
    const pad = (4 - (byteLength % 4)) % 4;
    if (pad) { chunks.push(new Uint8Array(pad)); byteLength += pad; }
    gltf.bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.byteLength, ...(target ? { target } : {}) });
    chunks.push(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    byteLength += bytes.byteLength;
    return gltf.bufferViews.length - 1;
  };
  const accessor = (arr, type, target, minmax = false) => {
    const a = { bufferView: view(arr, target), componentType: arr instanceof Uint32Array ? 5125 : 5126, count: arr.length / ({ SCALAR: 1, VEC2: 2, VEC3: 3 })[type], type };
    if (minmax) {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < arr.length; i += 3) for (let k = 0; k < 3; k++) { if (arr[i + k] < lo[k]) lo[k] = arr[i + k]; if (arr[i + k] > hi[k]) hi[k] = arr[i + k]; }
      a.min = lo; a.max = hi;
    }
    gltf.accessors.push(a);
    return gltf.accessors.length - 1;
  };

  // ---- materials: one per look key; textures made once per library material ----
  const mats = new Map(), texOf = new Map();
  let textures = 0;
  async function textureFor(m) {
    if (texOf.has(m.id)) return texOf.get(m.id);
    const t = makeTexture(m.tex, texSize);
    const png = await encodePng(t.albedo, t.w, t.h);
    gltf.images ||= []; gltf.textures ||= []; gltf.samplers ||= [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
    gltf.images.push({ name: m.id, mimeType: 'image/png', bufferView: view(png) });
    gltf.textures.push({ sampler: 0, source: gltf.images.length - 1 });
    textures++;
    texOf.set(m.id, gltf.textures.length - 1);
    return gltf.textures.length - 1;
  }
  async function materialFor(look) {
    if (mats.has(look)) return mats.get(look);
    let entry;
    const lib = look.startsWith('mat:') ? libMaterial(look.slice(4)) : null;
    if (lib) {
      const pbr = { metallicFactor: lib.metal, roughnessFactor: lib.rough };
      const m = { name: names.material ? names.material(lib.id) : lib.id, pbrMetallicRoughness: pbr, doubleSided: true };
      if (lib.tex) pbr.baseColorTexture = { index: await textureFor(lib) };
      else pbr.baseColorFactor = [...hexLinear(lib.color), 1];
      if (lib.glass > 0) glassy(m, lib.glass, lib.color);
      entry = { index: pushMat(m), uvScale: lib.tex ? lib.tex.size || [1, 1] : null };
    } else {
      const L = lookFor(look, settings, scene.defaultColor || '#e6e3dc', scene.looks ? scene.looks[look] : null);
      const m = { name: names.colour ? names.colour(L.color, L.look) : L.color, pbrMetallicRoughness: { baseColorFactor: [...hexLinear(L.color), 1], metallicFactor: L.metal, roughnessFactor: L.rough }, doubleSided: true };
      if (L.glow) glowing(m, L.glow, L.color);
      if (L.glass > 0) glassy(m, L.glass, L.color);
      entry = { index: pushMat(m), uvScale: null };
    }
    mats.set(look, entry);
    return entry;
  }
  /** MW.1127: a glowing look: the emissive colour and KHR_materials_emissive_strength (cd/m² ÷ 100, so the default 1,500 is 15). */
  function glowing(m, nits, color) {
    m.emissiveFactor = hexLinear(color).map((v) => round(v, 4));
    m.extensions = { ...(m.extensions || {}), KHR_materials_emissive_strength: { emissiveStrength: round(nits / 100, 3) } };
    used.add('KHR_materials_emissive_strength');
  }
  function glassy(m, glass, color) {
    m.alphaMode = 'BLEND';
    m.pbrMetallicRoughness.baseColorFactor = [...hexLinear(color), round(Math.max(0.08, 1 - glass), 3)];
    m.extensions = { KHR_materials_transmission: { transmissionFactor: round(glass, 3) } };
    used.add('KHR_materials_transmission');
  }
  const pushMat = (m) => { gltf.materials.push(m); return gltf.materials.length - 1; };

  // ---- the batches ----
  const nodeName = (it) => {
    const s = it.storey !== undefined && it.storey !== null && names.storey ? names.storey(it.mi, it.storey) : '';
    const look = it.look.startsWith('mat:') ? (names.material ? names.material(it.look.slice(4)) : it.look.slice(4)) : it.look;
    return s ? s + ' — ' + look : look;
  };
  let skippedLines = 0, skippedEmpty = 0;   // MW.329: what the writer leaves out, counted for the review
  const setMatrix = (node, m) => { if (m && m.some((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) > 1e-12)) node.matrix = m.map((v) => (Math.abs(v) < 1e-15 ? 0 : v)); };
  const addNode = (node) => { gltf.nodes.push(node); gltf.scenes[0].nodes.push(gltf.nodes.length - 1); };
  // MW.1700: parts that repeat are taken out of the batches and written once (glb-repeats.js)
  const plan = repeats && !names.node ? planRepeats(scene.items || []) : null;
  for (const [ii, it] of (scene.items || []).entries()) {
    if (it.lines) { skippedLines++; continue; }
    if (!it.geometry) { skippedEmpty++; continue; }
    const left = plan?.rest.get(ii);
    if (left && !left.length) continue;   // all of it is in shared parts
    const mat = await materialFor(String(it.look || 'default'));
    const geometry = left ? { getAttribute: (n) => it.geometry.getAttribute(n), index: { array: left }, drawRange: { start: 0, count: left.length } } : it.geometry;
    const part = batchPart(geometry, mat.uvScale);
    if (!part) { skippedEmpty++; continue; }
    const attributes = { POSITION: accessor(part.pos, 'VEC3', 34962, true) };
    if (part.nor) attributes.NORMAL = accessor(part.nor, 'VEC3', 34962);
    if (part.uv) attributes.TEXCOORD_0 = accessor(part.uv, 'VEC2', 34962);
    gltf.meshes.push({ primitives: [{ attributes, indices: accessor(part.idx, 'SCALAR', 34963), material: mat.index, mode: 4 }] });
    if (names.node && gltf.meshes.length > 1) {   // MW.1622: everything as parts of one named node (the batches carry no matrix)
      gltf.meshes[0].primitives.push(...gltf.meshes.pop().primitives);
      triangles += part.idx.length / 3;
      continue;
    }
    const node = { name: names.node || nodeName(it), mesh: gltf.meshes.length - 1 };
    setMatrix(node, it.matrix);
    addNode(node);
    triangles += part.idx.length / 3;
  }

  // ---- MW.1700: the repeated parts: one mesh, a node per copy; a copy in another material gets a second mesh on the same buffers ----
  let placed = 0, mirrored = 0;
  for (const g of plan?.groups || []) {
    const shared = g.prims.map((p) => ({ POSITION: accessor(p.pos, 'VEC3', 34962, true), NORMAL: accessor(p.nor, 'VEC3', 34962), indices: accessor(p.idx, 'SCALAR', 34963), uv: new Map() }));
    const meshOf = new Map();
    for (const mem of g.members) {
      const key = mem.looks.join('\n');
      let mi = meshOf.get(key);
      if (mi === undefined) {
        const primitives = [];
        for (let k = 0; k < g.prims.length; k++) {
          const mat = await materialFor(mem.looks[k]);
          const attributes = { POSITION: shared[k].POSITION, NORMAL: shared[k].NORMAL };
          if (mat.uvScale) {
            const u = String(mat.uvScale);
            if (!shared[k].uv.has(u)) shared[k].uv.set(u, accessor(g.prims[k].uv.map((v, i) => v / mat.uvScale[i % 2]), 'VEC2', 34962));
            attributes.TEXCOORD_0 = shared[k].uv.get(u);
          }
          primitives.push({ attributes, indices: shared[k].indices, material: mat.index, mode: 4 });
        }
        gltf.meshes.push({ primitives });
        meshOf.set(key, (mi = gltf.meshes.length - 1));
      }
      const node = { name: nodeName(scene.items[mem.items[0]]), mesh: mi };
      setMatrix(node, mem.matrix);
      addNode(node);
      placed++;
      if (mem.mirrored) mirrored++;
      for (const p of g.prims) triangles += p.idx.length / 3;
    }
  }

  // ---- lamps ----
  const on = (lamps || []).filter((L) => L && L.on !== false && Array.isArray(L.p));
  const lights = [];
  if (on.length) {
    for (const L of on) {
      const spot = L.kind === 'spot';
      const light = { name: String(L.name || 'Lamp'), type: spot ? 'spot' : 'point', color: hexLinear(/^#[0-9a-f]{6}$/i.test(L.color || '') ? L.color : '#ffe7c4'), intensity: round((Number(L.lumens) || 800) / (4 * Math.PI), 3) };
      if (spot) { const outer = Math.min(Math.PI / 2, Math.max(0.02, ((Number(L.angle) || 60) * Math.PI) / 360)); light.spot = { innerConeAngle: round(outer * 0.8, 5), outerConeAngle: round(outer, 5) }; }
      lights.push(light);
      const node = { name: light.name, translation: L.p.map((v) => round(v)), extensions: { KHR_lights_punctual: { light: lights.length - 1 } } };
      if (spot) node.rotation = quatFromMinusZ(L.dir || [0, -1, 0]);
      gltf.nodes.push(node);
      gltf.scenes[0].nodes.push(gltf.nodes.length - 1);
    }
  }
  // ---- MW.1700: the sun (a directional light, lux) and the camera of the view ----
  let sunOut = null, cameraOut = null;
  if (sun) {
    sunOut = { month: sun.month, day: sun.day, hour: sun.hour, down: !sun.dir };
    if (sun.dir) {
      const tint = (SKIES[sun.sky] || SKIES.clear).tint, lux = sunLux(sun.sky, sun.dir[1]);
      lights.push({ name: 'Sun', type: 'directional', color: hexLinear(tint), intensity: lux });
      addNode({ name: 'Sun', rotation: quatFromMinusZ(sun.dir.map((v) => -v)), extensions: { KHR_lights_punctual: { light: lights.length - 1 } } });
      sunOut.lux = lux;
    }
  }
  if (lights.length) { gltf.extensions = { KHR_lights_punctual: { lights } }; used.add('KHR_lights_punctual'); }
  if (camera && camera.persp !== false && camera.eye && camera.target) {
    const name = String(camera.name || 'View'), dist = Math.hypot(...camera.eye.map((v, i) => v - camera.target[i]));
    const yfov = round(((Number(camera.fov) || 45) * Math.PI) / 180, 8);
    gltf.cameras = [{ name, type: 'perspective', perspective: { yfov, aspectRatio: round(camera.aspect > 0 ? camera.aspect : 1.5, 6), znear: round(Math.min(0.1, Math.max(0.005, dist * 0.01)), 4) } }];
    addNode({ name, camera: 0, translation: camera.eye.map((v) => round(v)), rotation: lookQuat(camera.eye, camera.target) });
    cameraOut = { name, fov: camera.fov };
  }
  if (site && Number.isFinite(site.lat) && Number.isFinite(site.lon)) gltf.scenes[0].extras = { latitude: site.lat, longitude: site.lon, trueNorth: site.north || [0, 1] };
  if (used.size) gltf.extensionsUsed = [...used];
  for (const k of ['nodes', 'meshes', 'materials', 'accessors', 'bufferViews']) if (!gltf[k].length) delete gltf[k];
  if (!gltf.scenes[0].nodes.length) delete gltf.scenes[0].nodes;
  if (byteLength) gltf.buffers = [{ byteLength: byteLength + ((4 - (byteLength % 4)) % 4) }];
  else delete gltf.buffers;

  // ---- GLB container: header, JSON chunk (space padded), BIN chunk (zero padded) ----
  const json = new TextEncoder().encode(JSON.stringify(gltf));
  const jlen = json.length + ((4 - (json.length % 4)) % 4), blen = byteLength + ((4 - (byteLength % 4)) % 4);
  const total = 12 + 8 + jlen + (byteLength ? 8 + blen : 0);
  const out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jlen, true); dv.setUint32(16, 0x4e4f534a, true);
  out.fill(0x20, 20, 20 + jlen); out.set(json, 20);
  if (byteLength) {
    let o = 20 + jlen;
    dv.setUint32(o, blen, true); dv.setUint32(o + 4, 0x004e4942, true); o += 8;
    for (const c of chunks) { out.set(c, o); o += c.byteLength; }
  }
  const objects = gltf.nodes ? gltf.nodes.filter((n) => n.mesh !== undefined).length : 0;
  const plain = (gltf.materials || []).filter((m) => !(m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorTexture)).length;
  const report = { format: 'glb', version: '2.0', units: 'm', up: 'Y', objects, meshes: gltf.meshes ? gltf.meshes.length : 0, triangles, materials: gltf.materials ? gltf.materials.length : 0, plainColours: plain, pictures: textures, lamps: on.length, skipped: { edges: skippedLines, empty: skippedEmpty } };
  if (cameraOut) report.camera = cameraOut;
  if (sunOut) report.sun = sunOut;
  if (plan) report.repeats = { parts: plan.groups.length, placed, mirrored };
  return { bytes: out, stats: { nodes: gltf.nodes ? gltf.nodes.length : 0, triangles, materials: gltf.materials ? gltf.materials.length : 0, textures, lights: on.length }, report };
}

/** The JSON chunk of a GLB (tests, the read-back check). */
export function readGlbJson(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) return null;
  const len = dv.getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len)));
}

/** A GLB as one self-contained .gltf: the shared lib/meshfmt/gltf-text.js (0.16 MW.1714 moved it there; PartCraft and ModelCraft use it too). */
export { glbToGltf } from './io/meshfmt/gltf-text.js';
