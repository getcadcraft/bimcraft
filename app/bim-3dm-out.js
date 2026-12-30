/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: names written into the file, never shown. */
/**
 * bim-3dm-out.js — the open models as a .3dm file (MW.1340): one mesh object per element, on layers storey > class, in
 * millimeters and Z up, with the element's data as the object's user text. The writer is cc-3dm (./3dm/write.js, a copy of
 * lib/3dm written by tools/3dm/sync.mjs). DOM-free.
 *
 *   bim3dm(entries, { picked (Set of viewer keys) | null }) → Promise<{ bytes, report { objects, layers, models, moved } }>
 *       Each object: name = the element's name; user text GlobalId, Class, Type, Storey and every property and quantity as
 *       "Set.Name" (quantities and measures with their SI unit). A model far from its own origin (over 10 km) is moved near
 *       it, and the move is written in the document's user text (the file's mesh points are 32-bit).
 */
import { collectModel, meshesOf, scopeIds } from './bim-export-data.js';
import { write3dm } from './3dm/write.js';

const FAR = 1e7;   // millimeters
const CREASE = Math.cos(30 * Math.PI / 180);

/** Vertices split where the faces meet at a sharp angle, with a normal each. */
function withNormals(P, I) {
  const faces = [];
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    faces.push(n.map((x) => x / l));
  }
  const made = new Map(), positions = [], normals = [], indices = [];
  for (let f = 0; f < faces.length; f++) {
    const n = faces[f];
    for (let k = 0; k < 3; k++) {
      const v = I[f * 3 + k];
      let list = made.get(v);
      if (!list) made.set(v, (list = []));
      let hit = list.find((x) => x.n[0] * n[0] + x.n[1] * n[1] + x.n[2] * n[2] > CREASE);
      if (!hit) { hit = { n, sum: [0, 0, 0], i: positions.length / 3 }; list.push(hit); positions.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); normals.push(0, 0, 0); }
      for (let q = 0; q < 3; q++) hit.sum[q] += n[q];
      const l = Math.hypot(...hit.sum) || 1;
      for (let q = 0; q < 3; q++) normals[hit.i * 3 + q] = hit.sum[q] / l;
      indices.push(hit.i);
    }
  }
  return { positions, indices, normals };
}

const value = (p) => (p.type === 'LIST' ? p.value.join(', ') : p.value === true ? 'TRUE' : p.value === false ? 'FALSE' : String(p.value)) + (p.unit ? ' ' + p.unit : '');

export async function bim3dm(entries, { picked = null, progress = () => {} } = {}) {
  const layers = [], at = new Map(), objects = [], made = [];
  const report = { objects: 0, layers: 0, models: 0, moved: false };
  const layer = (path, color) => {
    const key = path.join('\u0000');
    let i = at.get(key);
    if (i === undefined) {
      const parent = path.length > 1 ? layer(path.slice(0, -1)) : undefined;
      i = layers.push({ name: path[path.length - 1].replace(/::/g, ':'), ...(parent !== undefined ? { parent } : {}), ...(color ? { color } : {}) }) - 1;
      at.set(key, i);
    }
    return i;
  };
  const shown = entries.filter((e) => e.visible !== false);
  for (const e of shown) {
    report.models++;
    const data = collectModel(e);
    const scope = scopeIds(data, picked);
    const meshes = await meshesOf(e, { keys: picked, progress });
    const storeys = new Map(data.storeys.map((s) => [s.id, s.name || s.longName || 'Storey']));
    for (const c of [...data.elements.values(), ...data.spaces]) {
      const m = meshes.get(c.id);
      if (!m || !scope.has(c.id)) continue;
      const indices = [];
      for (const p of m.parts) indices.push(...p.indices);
      const main = m.parts.reduce((a, b) => (b.indices.length > a.indices.length ? b : a));
      const color = main.color.map((x) => Math.round(x * 255));
      const storey = storeys.get(c.storey) || 'No storey';
      const root = shown.length > 1 ? [String(e.name).replace(/\.ifc$/i, ''), storey] : [storey];
      const L = layer([...root, c.cls], color);
      const t = c.type && data.types.get(c.type);
      const text = [{ key: 'GlobalId', value: c.guid }, { key: 'Class', value: c.cls }, { key: 'Type', value: t ? t.name : '' }, { key: 'Storey', value: storeys.get(c.storey) || '' }];
      const taken = new Set(text.map((x) => x.key));
      for (const s of [...c.sets, ...(t ? t.sets : [])]) for (const p of s.props) {
        const key = s.name + '.' + p.name;
        if (!taken.has(key)) { taken.add(key); text.push({ key, value: value(p) }); }
      }
      if (c.materials.length) text.push({ key: 'Material', value: c.materials.join(', ') });
      // a key with nothing in it is left out: other programs treat an empty value as no key
      made.push({ name: c.name || c.cls + (c.tag ? ' ' + c.tag : ''), layer: L, color, P: m.positions.map((x) => x * 1000), I: indices, userText: text.filter((x) => x.value !== '') });
    }
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const o of made) for (let i = 0; i < o.P.length; i++) { const k = i % 3; if (o.P[i] < lo[k]) lo[k] = o.P[i]; if (o.P[i] > hi[k]) hi[k] = o.P[i]; }
  const move = made.length && Math.max(...lo.map(Math.abs), ...hi.map(Math.abs)) > FAR ? lo.map((x, k) => Math.round((x + hi[k]) / 2000) * 1000) : null;
  for (const o of made) {
    if (move) for (let i = 0; i < o.P.length; i++) o.P[i] -= move[i % 3];
    const m = withNormals(o.P, o.I);
    objects.push({ type: 'mesh', name: o.name, layer: o.layer, color: o.color, positions: m.positions, indices: m.indices, normals: m.normals, userText: o.userText });
  }
  const userText = [{ key: 'Source', value: shown.map((e) => e.name).join(', ') }];
  if (move) { report.moved = true; userText.push({ key: 'Moved by (mm)', value: move.join(' ') }); }
  report.objects = objects.length; report.layers = layers.length;
  return { bytes: write3dm({ application: 'BimCraft', layers, objects, userText }), report };
}
