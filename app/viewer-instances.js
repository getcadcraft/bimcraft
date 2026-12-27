/* SPDX-License-Identifier: Apache-2.0 */
/**
 * viewer-instances.js — the viewer's drawing of repeated elements (ifc-instances.js): one instanced mesh per shape and colour in a
 * model, its edge lines and see-through copy, each placement shown, hidden or picked on its own. viewer3d.js keeps these apart from
 * its merged meshes; a feature that needs every triangle on the page (walk, measure, color by property, renders …) has the viewer
 * turn them into merged meshes first (Viewer3D.flatten).
 *
 *   copy = a THREE.InstancedMesh; userData { rec: [{ b, i, key }], keys: instance → element key, nSolid: triangles, open }
 *
 * While the view moves, a frame leaves out the placements a few pixels large (MW.963, thinCopy): it moves them to the end of the
 * lists, keys alongside, and lowers the counts for that frame only. So an instance number names a placement for one frame at most.
 */
import * as THREE from 'three';
import { SOLID, GHOST, runEdges } from './ifc-vis.js';
import { openElements } from './caps-closed.js';
import { instRunBox, instRunGeometry } from './ifc-instances.js';
import { drawnPlacements, MIN_PIXELS, EVERY_MS } from './view-motion.js';

function shapeGeometry(shape) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(shape.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(shape.nrm, 3));
  g.setIndex(new THREE.BufferAttribute(shape.idx, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

function instanced(geo, material, n) {
  const m = new THREE.InstancedMesh(geo, material, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return m;
}

/** Edge lines drawn once per copy: the renderer draws any object that says it is instanced with its instance matrices. */
function instancedLines(geo, material, mesh) {
  const lines = new THREE.LineSegments(geo, material);
  lines.isInstancedMesh = true;
  lines.instanceMatrix = mesh.instanceMatrix;
  lines.instanceColor = null;
  lines.morphTexture = null;
  lines.count = mesh.count;
  lines.frustumCulled = false;
  return lines;
}

/** The copies of one layer's instanced batches, added to its group. → [copy] */
export function buildCopies(viewer, L, batches, drawEdges) {
  const groups = new Map();
  for (const b of batches) {
    const I = b.inst;
    for (let i = 0; i < I.n; i++) {
      const shape = I.shapes[I.shape[i]], key = shape.sid + '|' + b.color.join(',');
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { shape, color: b.color, rec: [] }));
      g.rec.push({ b, i, key: I.ids[i] });
    }
  }
  const geos = new Map(), edgeGeos = new Map(), copies = [];
  for (const g of groups.values()) {
    let geo = geos.get(g.shape);
    if (!geo) geos.set(g.shape, (geo = shapeGeometry(g.shape)));
    const [r, gg, bb, a] = g.color;
    const color = new THREE.Color().setRGB(r, gg, bb, THREE.SRGBColorSpace);
    const mat = viewer.clipped(new THREE.MeshLambertMaterial({ color, transparent: a < 1, opacity: a, depthWrite: a >= 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    const copy = instanced(geo, mat, g.rec.length);
    copy.userData = { rec: g.rec, keys: new Uint32Array(g.rec.length), color, nSolid: g.shape.idx.length / 3, shape: g.shape };
    L.group.add(copy);
    copies.push(copy);
    if (drawEdges) {
      let eg = edgeGeos.get(g.shape);
      if (!eg) {
        eg = new THREE.BufferGeometry();
        eg.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(runEdges(g.shape.pos, g.shape.idx, 0, g.shape.idx.length / 3, 30)), 3));
        edgeGeos.set(g.shape, eg);
      }
      const lm = viewer.clipped(new THREE.LineBasicMaterial({ color: viewer.colors.edge, transparent: true, opacity: 0.55 }));
      copy.userData.lines = instancedLines(eg, lm, copy);
      L.group.add(copy.userData.lines);
    }
  }
  for (const c of copies) refreshCopy(viewer, L, c);
  for (const b of batches) for (let r = 0; r < b.elems.ids.length; r++) { const bb = instRunBox(b, r); L.box.expandByPoint(new THREE.Vector3(...bb.lo)); L.box.expandByPoint(new THREE.Vector3(...bb.hi)); }
  return copies;
}

/** Write the placements shown now (hidden elements and storeys left out, see-through ones in a faint second mesh). */
export function refreshCopy(viewer, L, copy) {
  const u = copy.userData, vis = viewer.vis;
  delete u.judged;   // the lists are written anew: sizes are judged again
  const solid = copy.instanceMatrix.array, ghost = [], ghostKeys = [];
  let n = 0;
  for (const rec of u.rec) {
    if (L.storeyGroups.get(rec.b.storey)?.visible === false) continue;
    const st = vis.plain ? SOLID : vis.state(rec.key);
    const m = rec.b.inst.m, o = rec.i * 16;
    if (st === SOLID) { for (let k = 0; k < 16; k++) solid[n * 16 + k] = m[o + k]; u.keys[n] = rec.key; n++; }
    else if (st === GHOST) { for (let k = 0; k < 16; k++) ghost.push(m[o + k]); ghostKeys.push(rec.key); }
  }
  copy.count = n;
  copy.instanceMatrix.needsUpdate = true;
  copy.boundingSphere = null; copy.boundingBox = null;
  copy.visible = n > 0;
  if (u.lines) { u.lines.count = n; u.hasEdges = n > 0; u.lines.visible = n > 0 && viewer.edgesShown; }
  if (u.ghost) { u.ghost.removeFromParent(); u.ghost.material.dispose(); u.ghost.dispose(); u.ghost = null; }
  if (ghostKeys.length) {
    const gm = viewer.clipped(new THREE.MeshLambertMaterial({ color: u.color, transparent: true, opacity: viewer.ghostOpacity, depthWrite: false, side: THREE.DoubleSide }));
    u.ghost = instanced(copy.geometry, gm, ghostKeys.length);
    u.ghost.instanceMatrix.array.set(ghost);
    L.group.add(u.ghost);
  }
}

export function disposeCopy(copy) {
  const u = copy.userData;
  for (const o of [copy, u.ghost, u.lines]) {
    if (!o) continue;
    o.removeFromParent();
    o.geometry.dispose();
    o.material.dispose();
    if (o !== u.lines) o.dispose();
  }
}

const spare = new Float32Array(16);
function swap(list, size, a, b) {
  spare.set(list.subarray(a * size, (a + 1) * size));
  list.copyWithin(a * size, b * size, (b + 1) * size);
  list.set(spare.subarray(0, size), b * size);
}
/** Moves the placements to draw to the front of a mesh's lists (matrices, and any colours and keys alongside). → how many */
function toFront(draw, mesh, keys) {
  const m = mesh.instanceMatrix.array, col = mesh.instanceColor?.array;
  let a = 0, b = draw.length - 1, moved = false;
  for (;;) {
    while (a <= b && draw[a]) a++;
    while (a < b && !draw[b]) b--;
    if (a >= b) break;
    swap(m, 16, a, b);
    if (col) swap(col, 3, a, b);
    if (keys) { const k = keys[a]; keys[a] = keys[b]; keys[b] = k; }
    a++; b--; moved = true;
  }
  if (moved) { mesh.instanceMatrix.needsUpdate = true; if (col) mesh.instanceColor.needsUpdate = true; }
  return a;
}

/**
 * For one frame of a moving view, leaves out the placements of a copy (and of its see-through twin) smaller than `min` pixels
 * (view-motion.js): they go to the end of the lists, and the counts, the edge lines' too, drop. Sizes are judged again at most
 * every EVERY_MS. → a function that draws them all again (`left` on it: something was left out): call it right after the frame,
 * so everything else sees them all.
 */
export function thinCopy(copy, camera, height, { min = MIN_PIXELS, now = performance.now() } = {}) {
  const u = copy.userData, full = [];
  const cut = (o, n) => { if (o && n < o.count) { full.push([o, o.count]); o.count = n; } };
  copy.updateWorldMatrix(true, false);
  for (const mesh of [copy, u.ghost]) {
    if (!mesh) continue;
    if (!mesh.boundingSphere) mesh.computeBoundingSphere();   // around all of them: culling must not go by the shortened lists
    if (mesh.userData.min !== min || !(now - mesh.userData.judged < EVERY_MS)) {
      const draw = drawnPlacements(true, { m: mesh.instanceMatrix.array, n: mesh.count, sphere: copy.geometry.boundingSphere, world: copy.matrixWorld.elements }, camera, height, min);
      mesh.userData.kept = toFront(draw, mesh, mesh === copy ? u.keys : null);
      mesh.userData.judged = now; mesh.userData.min = min;
    }
    cut(mesh, mesh.userData.kept);
  }
  cut(u.lines, copy.count);   // the edge lines share the matrices and keep their own count
  const undo = () => { for (const [o, n] of full) o.count = n; };
  undo.left = full.length > 0;
  return undo;
}

/** Is the shape of a copy closed (its section cut face can be filled)? */
export function copyOpen(copy) {
  const s = copy.userData.shape;
  if (s.open === undefined) s.open = openElements(s.pos, s.idx, new Uint32Array(s.idx.length / 3)).size > 0;
  return s.open;
}

/** The highlight's triangles for the lit elements that are copies, appended to `pos` in scene space. */
export function litCopies(L, batches, lit, shiftOf, pos) {
  const M = L.group.matrix, q = new THREE.Vector3();
  for (const b of batches) {
    const E = b.elems, sh = shiftOf(b) || [0, 0, 0];
    for (let r = 0; r < E.ids.length; r++) {
      if (!lit.has(E.ids[r]) || L.storeyGroups.get(b.storey)?.visible === false) continue;
      const g = instRunGeometry(b, r), p = g.positions;
      for (const i of g.indices) { q.set(p[i * 3] + sh[0], p[i * 3 + 1] + sh[1], p[i * 3 + 2] + sh[2]).applyMatrix4(M); pos.push(q.x, q.y, q.z); }
    }
  }
}
