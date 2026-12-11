/* SPDX-License-Identifier: Apache-2.0 */
/**
 * analysis-bim-view.js — draws the analytical model before a run (0.14 MW.388), over the building in the 3D view.
 * Input is analyticalView() of frame/frame-analytical.js (mm, Z up); `place(p mm)` gives the scene position.
 *
 *   drawAnalytical(THREE, view, place) → a THREE.Group, always on top (depthTest off):
 *     blue lines = members · small crosses = nodes · box = fixed support, triangle = pinned support, other = diamond ·
 *     small ring near an end = a released end · orange line + label = an end carried onto another member (distance, mm) ·
 *     a red pin (stick and head) = a locked node
 *   data on the group: userData.counts = { lines, nodes, supports, releases, moves, pins } for tests.
 */
const COL = { member: 0x2f7fd0, node: 0x203040, support: 0x1b8a3c, release: 0xd08a00, move: 0xe8590c, pin: 0xd02020 };

export function drawAnalytical(THREE, view, place) {
  const g = new THREE.Group();
  g.name = 'analytical-model';
  const ext = (() => {
    const pts = view.nodes.map((n) => n.p);
    if (!pts.length) return 1000;
    const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])));
    return Math.max(1000, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
  })();
  const u = Math.min(300, ext * 0.012);       // symbol size, mm
  const o0 = place([0, 0, 0]), o1 = place([1000, 0, 0]), k = Math.hypot(o1[0] - o0[0], o1[1] - o0[1], o1[2] - o0[2]) / 1000 || 1;   // scene units per mm
  const sets = {};
  const seg = (kind, a, b) => { (sets[kind] ||= []).push(...place(a), ...place(b)); };
  const add3 = (p, d) => [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
  const counts = { lines: view.members.length, nodes: view.nodes.length, supports: view.supports.length, releases: 0, moves: view.moves.length, pins: 0 };

  for (const m of view.members) {
    seg('member', m.a, m.b);
    const dx = [m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]], L = Math.hypot(...dx) || 1;
    for (const end of ['i', 'j']) {
      if (!m.rel[end]) continue;
      counts.releases++;
      const p = end === 'i' ? m.a : m.b, s = (end === 'i' ? 1 : -1) * Math.min(L * 0.1, u * 1.5) / L;
      const c = add3(p, dx.map((x) => x * s)), r = u * 0.45;
      const ring = [[r, 0, 0], [0, r, 0], [-r, 0, 0], [0, -r, 0]];
      for (let k = 0; k < 4; k++) seg('release', add3(c, ring[k]), add3(c, ring[(k + 1) % 4]));
      for (let k = 0; k < 4; k++) seg('release', add3(c, [ring[k][0], 0, ring[k][1]]), add3(c, [ring[(k + 1) % 4][0], 0, ring[(k + 1) % 4][1]]));
    }
  }
  for (const n of view.nodes) {
    const h = u * 0.3;
    seg('node', add3(n.p, [-h, 0, 0]), add3(n.p, [h, 0, 0]));
    seg('node', add3(n.p, [0, -h, 0]), add3(n.p, [0, h, 0]));
    seg('node', add3(n.p, [0, 0, -h]), add3(n.p, [0, 0, h]));
    if (n.locked) {   // a pin: a stick up from the node and a diamond head
      counts.pins++;
      const top = add3(n.p, [0, 0, u * 1.8]), r = u * 0.45, c = add3(n.p, [0, 0, u * 2.2]);
      seg('pin', n.p, top);
      const d = [[r, 0], [0, r], [-r, 0], [0, -r]];
      for (let k = 0; k < 4; k++) seg('pin', add3(c, [d[k][0], 0, d[k][1]]), add3(c, [d[(k + 1) % 4][0], 0, d[(k + 1) % 4][1]]));
    }
  }
  for (const s of view.supports) {
    const p = s.p, h = u * 0.6, z = -u * 0.2;
    if (s.kind === 'fixed') {
      const q = [[-h, -h], [h, -h], [h, h], [-h, h]];
      for (let k = 0; k < 4; k++) seg('support', add3(p, [q[k][0], q[k][1], z - h]), add3(p, [q[(k + 1) % 4][0], q[(k + 1) % 4][1], z - h]));
      for (let k = 0; k < 4; k++) seg('support', add3(p, [q[k][0], q[k][1], z - h]), add3(p, [0, 0, z]));
    } else if (s.kind === 'pinned') {
      const a = add3(p, [-h, 0, z - 1.4 * h]), b = add3(p, [h, 0, z - 1.4 * h]), c = add3(p, [0, 0, z]);
      seg('support', c, a); seg('support', c, b); seg('support', a, b);
      const a2 = add3(p, [0, -h, z - 1.4 * h]), b2 = add3(p, [0, h, z - 1.4 * h]);
      seg('support', c, a2); seg('support', c, b2); seg('support', a2, b2);
    } else {
      const q = [[h, 0], [0, h], [-h, 0], [0, -h]], c = add3(p, [0, 0, z - h]);
      for (let k = 0; k < 4; k++) seg('support', add3(c, [q[k][0], 0, q[k][1]]), add3(c, [q[(k + 1) % 4][0], 0, q[(k + 1) % 4][1]]));
    }
  }
  for (const m of view.moves) seg('move', m.from, m.to);

  for (const [kind, arr] of Object.entries(sets)) {
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const line = new THREE.LineSegments(b, new THREE.LineBasicMaterial({ color: COL[kind], depthTest: false, transparent: true }));
    line.renderOrder = 12;
    line.userData.kind = kind;
    g.add(line);
  }
  // labels: the distance an end was carried (mm), as a small sprite at the middle of its move; at most 200
  if (typeof document !== 'undefined') for (const m of view.moves.slice(0, 200)) {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 40;
    const cx = cv.getContext('2d');
    cx.fillStyle = 'rgba(255,255,255,0.85)'; cx.fillRect(0, 0, 128, 40);
    cx.fillStyle = '#c2410c'; cx.font = 'bold 24px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.fillText(Math.round(m.d) + ' mm', 64, 21);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
    const mid = place([(m.from[0] + m.to[0]) / 2, (m.from[1] + m.to[1]) / 2, (m.from[2] + m.to[2]) / 2]);
    sp.position.set(mid[0], mid[1], mid[2]);
    sp.scale.set(u * k * 3.2, u * k, 1);
    sp.renderOrder = 13;
    sp.userData.kind = 'label';
    g.add(sp);
  }
  g.userData.counts = counts;
  return g;
}
