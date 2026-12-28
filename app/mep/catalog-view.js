/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/catalog-view.js — FX.1395: a small turnable 3D picture of a catalog item (mep/catalog.js preview()) on a 2D canvas: flat
 * shading, far faces first, the connection ports as dots with a stub the way each faces (out ports filled, in ports ringed). No
 * WebGL: a catalog of many pictures costs no contexts.
 *
 *   paint(canvas, shape, { az, el, zoom, ports })   az, el radians · zoom 1 = fit
 */
const PORT_COLOR = { pipe: '#1f7ae0', duct: '#d9771f' };

export function paint(canvas, shape, { az = -0.7, el = 0.5, zoom = 1, ports = true } = {}) {
  const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);
  if (!shape?.mesh) return;
  const P = shape.mesh.positions, I = shape.mesh.indices;
  const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
  // model (x, y, z up) → view (right, up, towards the eye)
  const view = (x, y, z) => { const u = x * ca - y * sa, v = x * sa + y * ca; return [u, z * ce + v * se, z * se - v * ce]; };
  const n = P.length / 3, Q = new Array(n);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const q = view(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
    Q[i] = q;
    if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1];
  }
  const k = Math.min(W / ((x1 - x0) || 1), H / ((y1 - y0) || 1)) * 0.82 * zoom, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const sx = (q) => W / 2 + (q[0] - cx) * k, sy = (q) => H / 2 - (q[1] - cy) * k;
  const tris = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = Q[I[t]], b = Q[I[t + 1]], c = Q[I[t + 2]];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }   // a family's mesh may wind either way: the face is lit from the side seen
    tris.push([a, b, c, (a[2] + b[2] + c[2]) / 3, 0.35 + 0.65 * Math.max(0, nx * -0.35 + ny * 0.55 + nz * 0.76)]);
  }
  tris.sort((a, b) => a[3] - b[3]);
  g.lineWidth = 0.7;
  for (const [a, b, c, , light] of tris) {
    g.beginPath(); g.moveTo(sx(a), sy(a)); g.lineTo(sx(b), sy(b)); g.lineTo(sx(c), sy(c)); g.closePath();
    const col = 'rgb(' + Math.round(74 + 130 * light) + ',' + Math.round(88 + 132 * light) + ',' + Math.round(106 + 134 * light) + ')';
    g.fillStyle = col; g.strokeStyle = col; g.fill(); g.stroke();
  }
  if (!ports) return;
  const stub = Math.max(x1 - x0, y1 - y0) * 0.09;
  for (const p of shape.ports || []) {
    const a = view(...p.at), b = view(p.at[0] + p.axis[0] * stub, p.at[1] + p.axis[1] * stub, p.at[2] + p.axis[2] * stub);
    g.strokeStyle = g.fillStyle = PORT_COLOR[p.kind] || PORT_COLOR.pipe;
    g.lineWidth = Math.max(1.5, W / 130);
    g.beginPath(); g.moveTo(sx(a), sy(a)); g.lineTo(sx(b), sy(b)); g.stroke();
    // flow: an arrow head outwards on an out port, inwards on an in port
    if (p.direction === 'in' || p.direction === 'out') {
      const from = p.direction === 'out' ? a : b, to = p.direction === 'out' ? b : a, ang = Math.atan2(sy(to) - sy(from), sx(to) - sx(from)), r = Math.max(4, W / 45);
      g.beginPath(); g.moveTo(sx(to), sy(to));
      for (const d of [2.6, -2.6]) g.lineTo(sx(to) + Math.cos(ang + d) * r, sy(to) + Math.sin(ang + d) * r);
      g.closePath(); g.fill();
    }
    g.beginPath(); g.arc(sx(a), sy(a), Math.max(2, W / 90), 0, Math.PI * 2); g.fill();
  }
}
