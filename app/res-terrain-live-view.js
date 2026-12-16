/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-terrain-live-view.js (MW.626): the ground of a brush stroke drawn in the 3D view while the button is held.
 * One mesh made from the working ground of res-terrain-live.js. A dab changes only the heights of the points under the brush (written into the
 * mesh's own position list); the triangle list is rebuilt only when the mesh had to be split. The real ground is hidden while the stroke runs and
 * shown again when the change has been made, so the person sees one ground, never two.
 *
 *   const pv = createGroundPreview({ scene, render, world })   world(p [x, y, z] mm) → the viewer's point
 *   pv.show(live)             build the mesh from live.P / live.F
 *   pv.update(live, touched, grew)   write the touched points (all of them when the mesh grew) and draw
 *   pv.dispose()
 */
import * as THREE from 'three';

export function createGroundPreview({ scene, render, world, color = 0x8a9a6b }) {
  // the mm → viewer map is a straight one (a move, a turn of the axes, a scale): read it from three points once
  const o = world([0, 0, 0]), ex = world([1000, 0, 0]), ey = world([0, 1000, 0]), ez = world([0, 0, 1000]);
  const M = [0, 1, 2].map((k) => [(ex[k] - o[k]) / 1000, (ey[k] - o[k]) / 1000, (ez[k] - o[k]) / 1000]);
  let mesh = null, pos = null, idx = null, cap = 0;
  const put = (i, p) => { pos[3 * i] = o[0] + M[0][0] * p.x + M[0][1] * p.y + M[0][2] * p.z; pos[3 * i + 1] = o[1] + M[1][0] * p.x + M[1][1] * p.y + M[1][2] * p.z; pos[3 * i + 2] = o[2] + M[2][0] * p.x + M[2][1] * p.y + M[2][2] * p.z; };
  function build(P, F) {
    cap = Math.ceil(P.length * 1.5) + 64;
    pos = new Float32Array(cap * 3);
    for (let i = 0; i < P.length; i++) put(i, P[i]);
    idx = new Uint32Array(F.length * 3);
    for (let k = 0; k < F.length; k++) { idx[3 * k] = F[k][0]; idx[3 * k + 1] = F[k][1]; idx[3 * k + 2] = F[k][2]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (mesh) { mesh.geometry.dispose(); mesh.geometry = g; return; }
    mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, flatShading: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    mesh.frustumCulled = false;   // heights change under it: its first box would be wrong
    mesh.userData.groundPreview = true;
    scene.add(mesh);
  }
  return {
    get mesh() { return mesh; },
    show(live) { build(live.P, live.F); render(); },
    update(live, touched, grew) {
      if (!mesh) return;
      if (grew || live.P.length > cap) { build(live.P, live.F); render(); return; }   // split: the point and triangle lists were made longer
      for (const i of touched) put(i, live.P[i]);
      mesh.geometry.attributes.position.needsUpdate = true;
      render();
    },
    dispose() {
      if (!mesh) return;
      scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh = null; pos = idx = null;
      render();
    },
  };
}
