/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: names written into the file ("Colour_8a1c1c", "Wall_…"), never shown. */
/**
 * mesh-export-bim.js — Export › OBJ (with MTL, zipped) and Export › STL (binary) (MW.668). DOM-free (Node tests drive it).
 *
 *   gatherMesh(entries, { matrixOf, isOut(key, cls) → reason | null, spaces, lift, maxTriangles, progress }) → Promise<{ elements, report }>
 *       entries = the federated models [{ mi, ifc, model, name, visible }]; matrixOf(mi) = viewer.modelMatrix.
 *       elements = [{ key, group, level, positions (metres, Y up, welded), parts: [{ material, color, alpha, indices }] }]
 *   objFiles(elements, { base, unit: 'm' | 'mm', up: 'y' | 'z' }) → { obj, mtl, materials }
 *   objZip(elements, opts) → { bytes, materials }     base.obj + base.mtl in a stored zip
 *   stlFile(elements, { scale }) → { bytes, triangles, size: [x, y, z] mm }    one mesh, millimetres, Z up, divided by the scale
 *
 * The triangles are those the 3D view draws (the per-element runs of its batches) with the colour each is drawn in. Lifted so
 * that height 0 is the first model's level 0 (dae-bim.js daeLift). Spaces are left out unless asked for. No textures.
 */
import { daeLift } from './dae-bim.js';
import { stlBinary, zipStored } from './print3d.js';
import { classWords } from './export-review.js';

export const MAX_TRIANGLES = 3_000_000;

const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const str = (v) => (v && typeof v === 'object' && 'value' in v ? (v.value === '' || v.value === null || v.value === undefined ? null : v.value) : v ?? null);
const clamp = (v) => Math.min(1, Math.max(0, v ?? 0.8));
const hexOf = (c) => [0, 1, 2].map((k) => Math.round(clamp(c[k]) * 255).toString(16).padStart(2, '0')).join('');
/** One OBJ name: no white space (some programs split a group line into several groups) and no control characters. */
const word = (s) => String(s).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().replace(/\s+/g, '_').slice(0, 120);
const num = (v) => { const r = Math.round(v * 1e6) / 1e6; return Object.is(r, -0) ? '0' : String(r); };

/** IfcWallStandardCase → "Wall": the kind an element is named by. */
export const kindOf = (cls) => classWords(String(cls || '').replace(/(StandardCase|ElementedCase)$/, ''));

function runsOf(model) {
  const runs = new Map();
  for (const bt of model.batches || []) {
    const E = bt.elems;
    for (let k = 0; k < E.ids.length; k++) {
      let r = runs.get(E.ids[k]);
      if (!r) runs.set(E.ids[k], (r = []));
      r.push({ bt, t0: E.t0[k], tn: E.tn[k] });
    }
  }
  return runs;
}

export async function gatherMesh(entries, { matrixOf = () => null, isOut = () => null, spaces = false, lift = null, maxTriangles = MAX_TRIANGLES, progress = () => {} } = {}) {
  const shown = entries.filter((e) => e.visible !== false);
  if (lift === null) lift = shown.length && shown[0].ifc ? daeLift(shown[0], matrixOf(shown[0].mi) || ID) : 0;
  // what is taken, and how large it is, before any of it is built
  const taken = [];
  let triangles = 0;
  for (const e of shown) {
    const M = e.model, keyBase = M.keyBase || 0;
    for (const [key, parts] of runsOf(M)) {
      const cls = (M.classOf && M.classOf.get(key - keyBase)) || 'IfcBuildingElementProxy';
      if ((cls === 'IfcSpace' && !spaces) || isOut(key, cls)) continue;
      const n = parts.reduce((s, r) => s + r.tn, 0);
      if (!n) continue;
      triangles += n;
      taken.push({ e, key, cls, parts });
    }
  }
  if (triangles > maxTriangles) throw Object.assign(new Error('too many triangles'), { code: 'too_big', triangles, max: maxTriangles });
  const elements = [], used = new Map();
  const report = { elements: 0, triangles: 0, collapsed: 0, lift };
  let done = 0;
  for (const { e, key, cls, parts } of taken) {
    const P = matrixOf(e.mi) || ID, keyBase = e.model.keyBase || 0;
    let line = null;
    try { line = e.ifc ? e.ifc.api.GetLine(e.model.modelID, key - keyBase, false) : null; } catch { line = null; }
    const name = str(line?.Name) || str(line?.Tag) || String(key - keyBase);
    let group = word(kindOf(cls)) + '_' + word(name);
    const again = used.get(group) || 0;
    used.set(group, again + 1);
    if (again) group += '_' + (again + 1);
    const positions = [], at = new Map(), sets = new Map();
    const vertex = (bt, s) => {
      const x = bt.positions[s], y = bt.positions[s + 1], z = bt.positions[s + 2];
      const X = P[0] * x + P[4] * y + P[8] * z + P[12], Y = P[1] * x + P[5] * y + P[9] * z + P[13] + lift, Z = P[2] * x + P[6] * y + P[10] * z + P[14];
      const k = Math.round(X * 1e5) + ',' + Math.round(Y * 1e5) + ',' + Math.round(Z * 1e5);   // corners within 0.01 mm are one
      let i = at.get(k);
      if (i === undefined) { i = positions.length / 3; positions.push(X, Y, Z); at.set(k, i); }
      return i;
    };
    for (const { bt, t0, tn } of parts) {
      const color = bt.color || [0.8, 0.8, 0.8, 1], alpha = Math.round(clamp(color[3] ?? 1) * 100) / 100;
      const material = 'Colour_' + hexOf(color) + (alpha < 1 ? '_a' + Math.round(alpha * 100) : '');
      let set = sets.get(material);
      if (!set) sets.set(material, (set = { material, color: [0, 1, 2].map((k) => clamp(color[k])), alpha, indices: [] }));
      for (let t = 0; t < tn; t++) {
        const o = (t0 + t) * 3;
        const a = vertex(bt, bt.indices[o] * 3), b = vertex(bt, bt.indices[o + 1] * 3), c = vertex(bt, bt.indices[o + 2] * 3);
        if (a === b || b === c || a === c) { report.collapsed++; continue; }
        set.indices.push(a, b, c);
        report.triangles++;
      }
    }
    const kept = [...sets.values()].filter((s) => s.indices.length);
    // MW.1681: the storey the 3D view files the element under, for the tree of a U3D file (null = none; several models: the model's name too)
    const sid = parts[0].bt.storey, storey = (e.model.storeys || []).find((s) => s.id === sid)?.name;
    const level = storey ? (shown.length > 1 && e.name ? e.name + ' / ' + storey : String(storey)) : null;
    if (kept.length) { elements.push({ key, group, level, positions, parts: kept }); report.elements++; }
    if (++done % 200 === 0) { progress(done, taken.length); await new Promise((r) => setTimeout(r, 0)); }
  }
  return { elements, report };
}

/** Viewer axes (Y up) → the axes of the file: Z up turns (x, y, z) into (x, −z, y), a rotation, so faces keep facing out. */
const turned = (p, i, up) => (up === 'z' ? [p[i], -p[i + 2], p[i + 1]] : [p[i], p[i + 1], p[i + 2]]);

export function objFiles(elements, { base = 'model', unit = 'm', up = 'y' } = {}) {
  const k = unit === 'mm' ? 1000 : 1, file = word(base) || 'model';
  const head = '# BimCraft OBJ export — ' + (unit === 'mm' ? 'millimeters' : 'meters') + ', ' + (up === 'z' ? 'Z' : 'Y') + ' up';
  const obj = [head, 'mtllib ' + file + '.mtl', 's off'];
  const materials = new Map();
  let base1 = 1;
  for (const el of elements) {
    obj.push('g ' + el.group);
    for (let i = 0; i < el.positions.length; i += 3) obj.push('v ' + turned(el.positions, i, up).map((v) => num(v * k)).join(' '));
    for (const s of el.parts) {
      materials.set(s.material, s);
      obj.push('usemtl ' + s.material);
      for (let i = 0; i < s.indices.length; i += 3) obj.push('f ' + (s.indices[i] + base1) + ' ' + (s.indices[i + 1] + base1) + ' ' + (s.indices[i + 2] + base1));
    }
    base1 += el.positions.length / 3;
  }
  const mtl = ['# BimCraft materials: the colours the 3D view draws'];
  for (const [name, s] of materials) {
    mtl.push('newmtl ' + name, 'Kd ' + s.color.map(num).join(' '), 'illum 1');
    if (s.alpha < 1) mtl.push('d ' + num(s.alpha));
  }
  return { file, obj: obj.join('\n') + '\n', mtl: mtl.join('\n') + '\n', materials: materials.size };
}

export function objZip(elements, opts = {}) {
  const { file, obj, mtl, materials } = objFiles(elements, opts);
  return { bytes: zipStored([{ name: file + '.obj', data: obj }, { name: file + '.mtl', data: mtl }]), materials };
}

/** scale = the N of 1 : N (200 → a 10 m wall is 50 mm). */
export function stlFile(elements, { scale = 1 } = {}) {
  const s = Number(scale) > 0 && Number.isFinite(Number(scale)) ? Number(scale) : 1, k = 1000 / s;
  const positions = [], indices = [];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const el of elements) {
    const first = positions.length / 3;
    for (let i = 0; i < el.positions.length; i += 3) {
      turned(el.positions, i, 'z').forEach((v, a) => { const w = v * k; positions.push(w); if (w < lo[a]) lo[a] = w; if (w > hi[a]) hi[a] = w; });
    }
    for (const part of el.parts) for (const i of part.indices) indices.push(i + first);
  }
  return {
    bytes: stlBinary({ positions, indices }, 'BimCraft STL, millimeters, scale 1:' + s),
    triangles: indices.length / 3, size: indices.length ? [0, 1, 2].map((a) => hi[a] - lo[a]) : [0, 0, 0], scale: s,
  };
}
