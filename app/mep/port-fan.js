/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/port-fan.js — ports of one piece that fall on the same spot of the plan (a boiler's flow over its return, a basin's tap over its
 * drain) are drawn fanned apart (FX.1078). DOM-free. The TRUE position never changes (a run started on one starts at the true point and
 * height); only the mark and its tick move, and only on the plan: the 3D view shows them one over the other as they are.
 *
 *   fanPorts(items, unit) → Map(id → { at: [x, y] (where the mark is drawn), true: [x, y], z, fanned, group, order })
 *     items  [{ id, owner, at: [x, y], z }]   unit = the half width of a mark (mm; the caller gives at least 7 px at the zoom)
 *     ports of one owner closer than 2.4 units are one group; a group is drawn in a column, the highest on top, 2.6 units apart,
 *     centered on the true point; a lone port stays where it is. Order is by height (then id), so it does not change between draws.
 *   hitFan(fan, p, tol) → id | null    the mark nearest p (the pointer) within tol mm
 *   tickOf(entry) → [x1, y1, x2, y2]   the short line from the mark to the true point
 */
export function fanPorts(items, unit) {
  const out = new Map(), by = new Map();
  for (const it of items) { if (!by.has(it.owner)) by.set(it.owner, []); by.get(it.owner).push(it); }
  const near = 2.4 * unit, step = 2.6 * unit;
  for (const list of by.values()) {
    const seen = new Set();
    for (const a of list) {
      if (seen.has(a.id)) continue;
      // single linkage: everything within `near` of the group so far
      const grp = [a]; seen.add(a.id);
      for (let i = 0; i < grp.length; i++) for (const b of list) if (!seen.has(b.id) && Math.hypot(b.at[0] - grp[i].at[0], b.at[1] - grp[i].at[1]) < near) { grp.push(b); seen.add(b.id); }
      if (grp.length === 1) { out.set(a.id, { at: a.at.slice(0, 2), true: a.at.slice(0, 2), z: a.z, fanned: false, group: 1, order: 0 }); continue; }
      grp.sort((p, q) => (q.z - p.z) || (String(p.id) < String(q.id) ? -1 : 1));
      const cx = grp.reduce((s, p) => s + p.at[0], 0) / grp.length, cy = grp.reduce((s, p) => s + p.at[1], 0) / grp.length;
      grp.forEach((p, i) => out.set(p.id, { at: [cx, cy + ((grp.length - 1) / 2 - i) * step], true: p.at.slice(0, 2), z: p.z, fanned: true, group: grp.length, order: i }));
    }
  }
  return out;
}
export function hitFan(fan, p, tol) {
  let best = null, bd = tol;
  for (const [id, e] of fan) { const d = Math.hypot(e.at[0] - p[0], e.at[1] - p[1]); if (d <= bd) { bd = d; best = id; } }
  return best;
}
export const tickOf = (e) => [e.at[0], e.at[1], e.true[0], e.true[1]];
