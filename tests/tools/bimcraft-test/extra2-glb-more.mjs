/* SPDX-License-Identifier: Apache-2.0 */
/**
 * extra2-glb-more.mjs: MW.1700, the camera, the sun and the repeated parts of Model for rendering (.glb). Run by extra2-test.mjs glbPart:
 *   node bin/test-bimcraft.mjs --extra2 --only glb
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

/** A box [x0, y0, z0, x1, y1, z1] with outward faces: 24 vertices, 12 triangles. */
function box([x0, y0, z0, x1, y1, z1]) {
  const F = [
    [[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]], [[-1, 0, 0], [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]]],
    [[0, 1, 0], [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]], [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
    [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
  ];
  const pos = [], nor = [], idx = [];
  F.forEach(([n, c], f) => { for (const p of c) { pos.push(...p); nor.push(...n); } idx.push(...[0, 1, 2, 0, 2, 3].map((i) => f * 4 + i)); });
  return { pos, nor, idx };
}
const join = (...bs) => bs.reduce((a, b) => ({ pos: [...a.pos, ...b.pos], nor: [...a.nor, ...b.nor], idx: [...a.idx, ...b.idx.map((i) => i + a.pos.length / 3)] }), { pos: [], nor: [], idx: [] });
// a chair with no symmetry: a mirrored one is not a turned one
const CHAIR = join(box([0, 0.4, 0, 0.45, 0.45, 0.5]), box([0, 0.45, 0, 0.45, 0.95, 0.06]), box([0.35, 0, 0.4, 0.4, 0.4, 0.45]));
const WINDOW = box([0, 0, 0, 1.2, 1.4, 0.07]);
/** Turn about the vertical, mirror across x first when asked, then move. Normals as the engine places them. */
function place(shape, { at = [0, 0, 0], turn = 0, mirror = false }) {
  const c = Math.cos(turn), s = Math.sin(turn), k = mirror ? -1 : 1;
  const rot = (x, y, z) => [c * k * x + s * z, y, -s * k * x + c * z];
  const pos = [], nor = [];
  for (let i = 0; i < shape.pos.length; i += 3) {
    pos.push(...rot(shape.pos[i], shape.pos[i + 1], shape.pos[i + 2]).map((v, a) => v + at[a]));
    nor.push(...rot(shape.nor[i], shape.nor[i + 1], shape.nor[i + 2]));
  }
  return { pos, nor, idx: shape.idx };
}
/** One batch item as render-bim.js gives it: the elements one after another, `elems` saying which vertices are whose. */
function batch(look, list, extra = {}) {
  const E = { ids: [], v0: [], vn: [] };
  let all = { pos: [], nor: [], idx: [] };
  for (const [id, g] of list) { E.ids.push(id); E.v0.push(all.pos.length / 3); E.vn.push(g.pos.length / 3); all = join(all, g); }
  const P = Float32Array.from(all.pos), N = Float32Array.from(all.nor), index = { array: Uint32Array.from(all.idx) };
  const geometry = { getAttribute: (n) => (n === 'position' ? { array: P } : n === 'normal' ? { array: N } : undefined), index, drawRange: { start: 0, count: all.idx.length } };
  return Object.defineProperty({ geometry, matrix: null, look, mi: 0, storey: 7, ...extra }, 'elems', { value: E });
}

export async function glbMore({ APP, ROOT, ok, near }) {
  console.log('== MW.1700 camera, sun, repeated parts');
  const G = await import(path.join(APP, 'glb-bim.js'));
  const { readGlbMesh } = await import(path.join(APP, 'export-review.js'));
  const chairAt = Array.from({ length: 40 }, (_, i) => ({ at: [(i % 8) * 1.1 + 100, 0, Math.floor(i / 8) * 1.3 - 50], turn: (i % 4) * Math.PI / 2 + i * 0.01 }));
  const chairs = (spec = chairAt) => spec.map((p, i) => [100 + i, place(CHAIR, p)]);
  const windows = Array.from({ length: 12 }, (_, i) => [300 + i, place(WINDOW, { at: [i * 2, 1, 4] })]);
  const walls = Array.from({ length: 4 }, (_, i) => [500 + i, box([0, 0, i * 3, 5 + i, 3, i * 3 + 0.2])]);
  const scene = (parts) => ({ items: parts, looks: {}, defaultColor: '#e6e3dc' });
  const base = () => scene([batch('#aa8866', chairs()), batch('#88aacc', windows), batch('#cccccc', walls)]);
  const lamps = [{ name: 'A', kind: 'point', lumens: 800, p: [1, 2, 1], on: true }, { name: 'B', kind: 'spot', lumens: 500, angle: 50, p: [2, 2, 1], dir: [0, -1, 0], on: true }];
  const { bimSun } = await import(path.join(APP, 'render-bim.js')).catch(() => ({}));
  const SP = await import(path.join(APP, 'render/render-core.js')).catch(() => ({}));
  const toSun = (() => { const v = [0.45, 0.8, 0.39], l = Math.hypot(...v); return v.map((x) => x / l); })();
  const camera = { eye: [12, 7, 9], target: [101, 0.5, -48], fov: 45, aspect: 1.6, persp: true, name: 'View' };
  const sun = { dir: toSun, sky: 'clear', month: 6, day: 21, hour: 15 };
  const opts = { lamps, camera, sun, repeats: true, names: { colour: (h) => h } };
  const on = await G.sceneGlb(base(), opts), off = await G.sceneGlb(base(), { lamps, names: opts.names });
  const J = G.readGlbJson(on.bytes), JO = G.readGlbJson(off.bytes);
  const turn = (q, v) => { const [x, y, z, w] = q, t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]; return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]]; };
  const angle = (a, b) => { const d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b); return Math.acos(Math.min(1, d)) * 180 / Math.PI; };
  // camera
  const cn = J.nodes.find((n) => n.camera === 0), cam = J.cameras[0];
  ok(J.cameras.length === 1 && cam.type === 'perspective' && near(cam.perspective.yfov, Math.PI / 4, 1e-6) && cam.perspective.aspectRatio === 1.6 && cam.perspective.znear > 0 && cn.name === 'View', 'one perspective camera, the view\'s field and aspect, node "View"', JSON.stringify(cam));
  ok(cn.translation.join() === '12,7,9' && angle(turn(cn.rotation, [0, 0, -1]), camera.target.map((v, i) => v - camera.eye[i])) < 0.1 && turn(cn.rotation, [0, 1, 0])[1] > 0 && Math.abs(turn(cn.rotation, [1, 0, 0])[1]) < 1e-6, 'its −Z points from the eye to the target (under 0.1°), +Y up, level');
  for (const [eye, target] of [[[0, 10, 0], [0, 0, 0]], [[3, 1, -4], [3, 1, 6]], [[-5, 0, 1], [9, 4, 1]], [[1, 2, 3], [-6, -9, -2]]]) ok(angle(turn(G.lookQuat(eye, target), [0, 0, -1]), target.map((v, i) => v - eye[i])) < 0.1, 'look rotation ' + eye + ' → ' + target);
  // sun
  const lights = J.extensions.KHR_lights_punctual.lights, dl = lights.filter((l) => l.type === 'directional'), sn = J.nodes.find((n) => n.name === 'Sun');
  const lux = Math.round(100000 * toSun[1]);
  ok(dl.length === 1 && dl[0].intensity === lux && lights.length === 3, 'one directional light of ' + lux + ' lux (100,000 × sine of the sun\'s height), the two lamps as before', JSON.stringify(dl));
  ok(angle(turn(sn.rotation, [0, 0, -1]), toSun.map((v) => -v)) < 0.1, 'the sun\'s −Z points from the sun to the model (under 0.1°)');
  ok(JSON.stringify(lights.slice(0, 2)) === JSON.stringify(JO.extensions.KHR_lights_punctual.lights) && on.stats.lights === 2, 'the lamps are unchanged and still counted alone');
  ok(G.sunLux('clear', 1) === 100000 && G.sunLux('clear', 0.01) === 10000 && G.sunLux('overcast', 1) === Math.round(100000 * (0.35 / 3.2)) && G.sunLux('dusk', 0.5) === Math.round(100000 * 2.2 / 3.2 * 0.5), 'lux rule: clear 100,000, floor 0.1 for a low sun, other skies by their sun value');
  if (bimSun) {
    const site = { lat: 40, lon: -105, north: [0, 1] }, d = bimSun(site, {}, null), night = bimSun(site, { sun: { month: 6, day: 21, hour: 2 } }, null);
    const real = G.readGlbJson((await G.sceneGlb(base(), { ...opts, sun: { ...sun, dir: d } })).bytes);
    ok(d && angle(turn(real.nodes.find((n) => n.name === 'Sun').rotation, [0, 0, -1]), d.map((v) => -v)) < 0.1 && night === null, 'bimSun for the site, 21 June 15:00: the light matches its negation; 02:00 gives no direction');
  } else console.log('  --   render-bim.js needs a browser: bimSun is checked in the browser run');
  const nightOut = await G.sceneGlb(base(), { ...opts, sun: { ...sun, dir: null, hour: 2 } });
  ok(!G.readGlbJson(nightOut.bytes).extensions.KHR_lights_punctual.lights.some((l) => l.type === 'directional') && nightOut.report.sun.down === true && nightOut.report.sun.hour === 2, '02:00: no sun light, the report says the sun is down');
  // repeats
  const nodesOf = (j) => { const by = new Map(); for (const n of j.nodes) if (n.mesh !== undefined) by.set(n.mesh, (by.get(n.mesh) || []).concat([n])); return by; };
  const counts = [...nodesOf(J).values()].map((v) => v.length).sort((a, b) => a - b);
  ok(counts.join() === '1,12,40' || counts.join() === '1,1,1,1,12,40', 'the chair is one mesh used by 40 nodes, the window one used by 12, the walls stay a batch', counts.join());
  ok(on.report.repeats.parts === 2 && on.report.repeats.placed === 52 && on.report.repeats.mirrored === 0 && on.stats.triangles === off.stats.triangles, '2 parts written once, placed 52 times; the triangle count is unchanged', JSON.stringify(on.report.repeats));
  ok(on.bytes.length < off.bytes.length, 'smaller than with the option off: ' + on.bytes.length + ' against ' + off.bytes.length + ' bytes');
  console.log('  --   size: ' + on.bytes.length + ' bytes with repeats, ' + off.bytes.length + ' without');
  // every placed vertex lies where the model has it
  const readPos = (bytes, j, acc) => { const dv = new DataView(bytes.buffer, bytes.byteOffset), bin = 20 + dv.getUint32(12, true) + 8, a = j.accessors[acc], v = j.bufferViews[a.bufferView]; return new Float32Array(bytes.buffer.slice(bytes.byteOffset + bin + v.byteOffset, bytes.byteOffset + bin + v.byteOffset + a.count * 12)); };
  const worst = (res, spec, ids) => {
    const j = G.readGlbJson(res.bytes), placed = [];
    for (const n of j.nodes) {
      if (n.mesh === undefined || !n.matrix) continue;
      const m = n.matrix, P = readPos(res.bytes, j, j.meshes[n.mesh].primitives[0].attributes.POSITION);
      placed.push({ n, v: Array.from({ length: P.length / 3 }, (_, i) => [0, 1, 2].map((c) => m[c] * P[i * 3] + m[4 + c] * P[i * 3 + 1] + m[8 + c] * P[i * 3 + 2] + m[12 + c])) });
    }
    return ids.map((k) => {
      const want = place(CHAIR, spec[k]).pos;
      return Math.min(...placed.filter((p) => p.v.length === want.length / 3).map((p) => Math.max(...p.v.map((q, i) => Math.hypot(q[0] - want[i * 3], q[1] - want[i * 3 + 1], q[2] - want[i * 3 + 2])))));
    });
  };
  const w5 = worst(on, chairAt, [0, 7, 13, 26, 39]);
  ok(Math.max(...w5) < 0.001, 'five chairs: every vertex within 1 mm of where the model has it (worst ' + (Math.max(...w5) * 1000).toFixed(3) + ' mm)', w5.join());
  // one hidden (left out of the drawn index), one painted red
  const hidden = batch('#aa8866', chairs());
  hidden.geometry.drawRange.count = hidden.geometry.index.array.length - CHAIR.idx.length;
  const H = await G.sceneGlb(scene([hidden, batch('#88aacc', windows), batch('#cccccc', walls)]), opts);
  ok([...nodesOf(G.readGlbJson(H.bytes)).values()].some((v) => v.length === 39) && H.report.repeats.placed === 51, 'one chair hidden: 39 nodes');
  const red = chairs();
  const R = await G.sceneGlb(scene([batch('#aa8866', red.filter((c) => c[0] !== 105)), batch('#cc0000', [red[5]]), batch('#88aacc', windows), batch('#cccccc', walls)]), opts);
  const JR = G.readGlbJson(R.bytes), chairMeshes = JR.meshes.map((m, i) => ({ m, i, n: nodesOf(JR).get(i).length })).filter((x) => x.n === 39 || (x.n === 1 && JR.materials[x.m.primitives[0].material].name === '#cc0000'));
  ok(chairMeshes.length === 2 && chairMeshes[0].m.primitives[0].attributes.POSITION === chairMeshes[1].m.primitives[0].attributes.POSITION && chairMeshes[0].m.primitives[0].indices === chairMeshes[1].m.primitives[0].indices && chairMeshes[0].m.primitives[0].material !== chairMeshes[1].m.primitives[0].material, 'one chair red: its own material, on a second mesh with the same buffers');
  ok(Math.max(...worst(R, chairAt, [5])) < 0.001, 'the red chair is in its place');
  // mirrored copies, turned too
  const mir = chairAt.slice(0, 6).map((p, i) => ({ ...p, mirror: i === 2 || i === 4 }));
  const MR = await G.sceneGlb(scene([batch('#aa8866', chairs(mir))]), opts);
  ok(MR.report.repeats.parts === 1 && MR.report.repeats.placed === 6 && MR.report.repeats.mirrored === 2, 'two mirrored chairs among six: one mesh, both counted', JSON.stringify(MR.report.repeats));
  ok(Math.max(...worst(MR, mir, [0, 2, 4, 5])) < 0.001, 'the mirrored chairs are in their places');
  // outward: with the winding glTF uses (reversed for a negative determinant) every face normal agrees with the shading normal
  const insideOut = (res) => {
    const m = readGlbMesh(res.bytes), j = G.readGlbJson(res.bytes);
    let bad = 0, t = 0;
    for (const ni of j.scenes[0].nodes) {
      const n = j.nodes[ni];
      if (n.mesh === undefined) continue;
      const M = n.matrix || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      const det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]);
      for (const p of j.meshes[n.mesh].primitives) {
        const tris = j.accessors[p.indices].count / 3, N = readPos(res.bytes, j, p.attributes.NORMAL);
        const dv = new DataView(res.bytes.buffer, res.bytes.byteOffset), bin = 20 + dv.getUint32(12, true) + 8, v = j.bufferViews[j.accessors[p.indices].bufferView];
        for (let k = 0; k < tris; k++, t++) {
          const i0 = dv.getUint32(bin + v.byteOffset + k * 12, true);
          const P = m.tris.subarray(t * 9, t * 9 + 9);
          const a = [P[3] - P[0], P[4] - P[1], P[5] - P[2]], b = [P[6] - P[0], P[7] - P[1], P[8] - P[2]];
          const f = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
          const s = [0, 1, 2].map((c) => M[c] * N[i0 * 3] + M[4 + c] * N[i0 * 3 + 1] + M[8 + c] * N[i0 * 3 + 2]);
          if ((f[0] * s[0] + f[1] * s[1] + f[2] * s[2]) * Math.sign(det) <= 0) bad++;
        }
      }
    }
    return bad;
  };
  ok(insideOut(MR) === 0, 'mirrored copies: every triangle faces outward');
  const rep = await G.sceneGlb(scene([batch('#aa8866', chairs(chairAt.slice(0, 3).map((p, i) => ({ ...p, mirror: i === 0 }))))]), opts);
  ok(rep.report.repeats.placed === 3 && rep.report.repeats.mirrored === 1, 'the first one mirrored: the shared shape is taken from a plain one', JSON.stringify(rep.report.repeats));
  const three = await G.sceneGlb(scene([batch('#aa8866', chairs(chairAt.slice(0, 3)))]), opts);
  ok(three.report.repeats.parts === 1 && three.report.repeats.placed === 3, 'three equal chairs (below the on-screen instancing limits): written once');
  // near copies stay apart
  const stretched = place(CHAIR, chairAt[1]);
  const wide = { ...stretched, pos: place({ ...CHAIR, pos: CHAIR.pos.map((v, i) => (i % 3 === 0 ? v * 1.2 : v)) }, chairAt[1]).pos };
  const S = await G.sceneGlb(scene([batch('#aa8866', [[1, place(CHAIR, chairAt[0])], [2, wide]])]), opts);
  ok(S.report.repeats.placed === 0, 'a stretched chair is not a copy of the chair');
  // the preview reads the file back: every copy
  ok(readGlbMesh(on.bytes).triangles === on.stats.triangles, 'the review\'s preview draws every copy');
  // off: exactly the bytes of a call without the new options
  const plain = scene([batch('#aa8866', chairs())]);
  const a = await G.sceneGlb(plain, { lamps }), b = await G.sceneGlb({ ...plain, items: plain.items.map((it) => ({ ...it })) }, { lamps, camera: null, sun: null, repeats: false });
  ok(Buffer.compare(Buffer.from(a.bytes), Buffer.from(b.bytes)) === 0 && !G.readGlbJson(a.bytes).cameras && a.report.repeats === undefined, 'options off: the same bytes as a scene that knows no elements, no new report fields');
  const gj = JSON.parse(new TextDecoder().decode(G.glbToGltf(on.bytes)));
  ok(gj.cameras.length === 1 && gj.extensions.KHR_lights_punctual.lights.length === 3 && JSON.stringify(gj.nodes) === JSON.stringify(J.nodes), 'the .gltf form carries the same camera, sun and placed copies');
  const vdir = path.join(ROOT, 'tools/modelcraft-test/node_modules/gltf-validator');
  if (fs.existsSync(vdir)) {
    const validator = createRequire(import.meta.url)(vdir);
    for (const [label, bytes] of [['40 chairs with camera and sun', on.bytes], ['one red', R.bytes], ['mirrored', MR.bytes], ['night', nightOut.bytes]]) {
      const v = await validator.validateBytes(new Uint8Array(bytes), { maxIssues: 50 });
      ok(v.issues.numErrors === 0 && v.issues.numWarnings === 0, 'Khronos validator, ' + label + ': 0 errors, 0 warnings', v.issues.messages.filter((m) => m.severity < 2).map((m) => m.code + ' ' + m.pointer).join('; '));
    }
  } else console.log('  (gltf-validator not installed: skipped)');
}
