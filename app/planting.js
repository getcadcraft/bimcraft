/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: geometry only, no user words */
/**
 * planting.js — the placement behind a Planting element (MW.368 lane 2). No DOM, no dependency. Metres, plan x/y.
 *   plantArea(opts) → {plants:[{x,y,z,key,kind,width,height,pinned?}], skipped}
 *   plantLine(opts) → same, along a polyline
 *   countBy(plants) → {key: n}
 * opts: {area:[[x,y]…] | line, mix:[{key,kind:'tree'|'shrub',share,minWidth,maxWidth,height?}], spacing | count, regularity 0..1,
 *        sizeVar 0..1, seed, keepOut:[polygon…], margin, ground(x,y)→z, pinned:[{x,y,key,…}], offsetVar (line)}
 * Blue-noise dart throwing: each plant's clear radius is half its width, and no two plants are closer than the sum of their clear
 * radii (crowns never overlap at maturity). Regularity 1 starts from a grid; 0 throws darts anywhere. Same seed → same layout.
 * Pinned plants are kept as they are, count towards the clearances, and are never re-rolled.
 */
const mulberry = (s) => { let a = (s >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
export function distSeg(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0;
  return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
}
/** Distance from a point to a polygon: 0 inside, else to the nearest edge. */
export function distPoly(x, y, poly) {
  if (inPoly(x, y, poly)) return 0;
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) m = Math.min(m, distSeg(x, y, poly[i], poly[(i + 1) % poly.length]));
  return m;
}
function pickMix(mix, rnd) {
  const tot = mix.reduce((s, m) => s + Math.max(0, +m.share || 0), 0) || 1; let r = rnd() * tot;
  for (const m of mix) { r -= Math.max(0, +m.share || 0); if (r <= 0) return m; }
  return mix[mix.length - 1];
}
function make(m, rnd, sizeVar) {
  const lo = m.minWidth ?? m.maxWidth ?? 3, hi = Math.max(lo, m.maxWidth ?? lo);
  const k = 1 - sizeVar + sizeVar * rnd(), width = Math.max(0.2, lo + (hi - lo) * (sizeVar ? rnd() : 0.5));
  const h = (m.height ?? (m.kind === 'shrub' ? width * 0.8 : width * 1.6)) * (1 - 0.15 * sizeVar + 0.3 * sizeVar * (k - (1 - sizeVar)));
  return { key: m.key, kind: m.kind || 'tree', width, height: Math.max(0.2, h), ...(m.shape ? { shape: m.shape } : {}), ...(m.leaf === false ? { leaf: false } : {}), ...(m.name ? { name: m.name } : {}) };   // shape, leaf and name ride along for the element
}
const okAt = (x, y, w, placed, keepOut, margin) => {
  const r = w / 2;
  for (const p of placed) if (Math.hypot(x - p.x, y - p.y) < r + p.width / 2 - 1e-9) return false;
  for (const k of keepOut) if (distPoly(x, y, k) < r * 0 + margin + 1e-9) return false;   // the trunk point stays a margin from the footprint
  return true;
};
function area(poly) { let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
export function plantArea(o) {
  const poly = o.area, mix = o.mix?.length ? o.mix : [{ key: 'tree', kind: 'tree', share: 1, minWidth: 3, maxWidth: 4 }];
  const rnd = mulberry(o.seed ?? 1), reg = Math.min(1, Math.max(0, o.regularity ?? 0.3)), sv = Math.min(1, Math.max(0, o.sizeVar ?? 0.2));
  const keepOut = o.keepOut || [], margin = o.margin ?? 0.5, ground = o.ground || (() => 0);
  const A = area(poly);
  const spacing = o.count ? Math.sqrt(A / Math.max(1, o.count)) : Math.max(0.3, o.spacing ?? 4);
  const want = o.count ? Math.max(0, Math.floor(o.count)) : Infinity;
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const placed = [], pinned = (o.pinned || []).map((p) => ({ ...p, z: p.z ?? ground(p.x, p.y), pinned: true, width: p.width ?? 3, height: p.height ?? 5, kind: p.kind || 'tree' }));
  placed.push(...pinned);
  let free = Number.isFinite(want) ? Math.max(0, want - pinned.length) : Infinity, skipped = 0;
  // candidate points: a grid at the spacing (jittered by 1 - regularity), shuffled by the seed for the order of trying
  const cand = [], j = (1 - reg) * spacing * 0.5;
  for (let y = y0 + spacing / 2; y < y1; y += spacing) for (let x = x0 + spacing / 2; x < x1; x += spacing) cand.push([x + (rnd() - 0.5) * 2 * j, y + (rnd() - 0.5) * 2 * j]);
  const loose = 1 - reg;
  if (loose > 0) { const extra = Math.ceil(cand.length * loose * 3); for (let i = 0; i < extra; i++) cand.push([x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)]); }
  // order: grid points first (in order) for high regularity, shuffled for loose
  if (loose > 0.001) for (let i = cand.length - 1; i > 0; i--) { if (rnd() < loose) { const k = Math.floor(rnd() * (i + 1)); [cand[i], cand[k]] = [cand[k], cand[i]]; } }
  const minGap = spacing * (0.55 + 0.45 * reg);   // loose layouts may sit closer than the spacing; never closer than the crowns
  for (const [x, y] of cand) {
    if (free <= 0) break;
    if (!inPoly(x, y, poly)) continue;
    const m = pickMix(mix, rnd), pl = make(m, rnd, sv);
    if (placed.some((p) => Math.hypot(x - p.x, y - p.y) < Math.max(minGap, pl.width / 2 + p.width / 2) - 1e-9)) { skipped++; continue; }
    if (!okAt(x, y, pl.width, placed, keepOut, margin)) { skipped++; continue; }
    placed.push({ x, y, z: ground(x, y), ...pl }); free--;
  }
  return { plants: placed, skipped };
}
export function plantLine(o) {
  const line = o.line, mix = o.mix?.length ? o.mix : [{ key: 'tree', kind: 'tree', share: 1, minWidth: 3, maxWidth: 4 }];
  const rnd = mulberry(o.seed ?? 1), sv = Math.min(1, Math.max(0, o.sizeVar ?? 0.2)), reg = Math.min(1, Math.max(0, o.regularity ?? 0.8));
  const keepOut = o.keepOut || [], margin = o.margin ?? 0.5, ground = o.ground || (() => 0), off = o.offset ?? 0, ov = o.offsetVar ?? 0.5 * (1 - reg);
  const total = line.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0);
  const step = o.count ? total / Math.max(1, o.count) : Math.max(0.3, o.spacing ?? 4);
  const placed = (o.pinned || []).map((p) => ({ ...p, z: p.z ?? ground(p.x, p.y), pinned: true, width: p.width ?? 3, height: p.height ?? 5, kind: p.kind || 'tree' }));
  let skipped = 0, d = step / 2, free = o.count ? Math.max(0, o.count - placed.length) : Infinity;
  const at = (s) => { let acc = 0; for (let i = 0; i + 1 < line.length; i++) { const L = Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]); if (s <= acc + L || i + 2 === line.length) { const t = L ? (s - acc) / L : 0, ux = (line[i + 1][0] - line[i][0]) / (L || 1), uy = (line[i + 1][1] - line[i][1]) / (L || 1); return [line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t, -uy, ux]; } acc += L; } return null; };
  for (; d < total && free > 0; d += step) {
    const s = Math.min(total, Math.max(0, d + (rnd() - 0.5) * step * (1 - reg) * 0.8)), q = at(s); if (!q) break;
    const side = off + (rnd() - 0.5) * 2 * ov * step * 0.5, x = q[0] + q[2] * side, y = q[1] + q[3] * side;
    const pl = make(pickMix(mix, rnd), rnd, sv);
    if (!okAt(x, y, pl.width, placed, keepOut, margin)) { skipped++; continue; }
    placed.push({ x, y, z: ground(x, y), ...pl }); free--;
  }
  return { plants: placed, skipped };
}
export function countBy(plants) { const c = {}; for (const p of plants) c[p.key] = (c[p.key] || 0) + 1; return c; }
