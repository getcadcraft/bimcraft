/* SPDX-License-Identifier: Apache-2.0 */
/**
 * load-takedown.js — gravity load takedown (MW.573): which support carries which part of each floor, and what arrives at
 * each footing. No DOM and no IFC: plain numbers in, plain numbers out. tools/bimcraft-test/load-takedown-test.mjs runs it in
 * Node; load-takedown-read.js makes the input from the model. An aid until an engineer has reviewed it, not a design check.
 *
 *   takedown(input) → result
 *   input  = { floors: [{ id, level, outline [[x, y]] mm, holes [[[x, y]]], top, thickness (mm, heights absolute), dead (kN/m²) }],
 *              supports: [{ id, kind 'column'|'wall'|'beam', level, a [x, y], b [x, y] (wall, beam), z0, z1, size (mm: the width in plan), self (kN) }],
 *              rooms: [{ level, outline, holes, use }], uses: { use: kN/m² }, live (kN/m² where no use row applies),
 *              dead (kN/m² added to every floor), footings: [{ id, level, at, width, length, angle, top, kind }], cell (mm, optional) }
 *   result = { supports: Map(id → { area (mm²), dead, live (this level's own: floor share + self weight), totalDead, totalLive }),
 *              footings: [{ id, dead, live, total, pressure (kN/m², null for a pile cap) }],
 *              floors: [{ id, level, area (net, mm²), shared (mm²), cell, x0, y0, nx, ny, owner (Int32Array: support index or −1), supportIds }],
 *              findings: [{ code, id, level, kN }] }
 *   codes: 'floor-no-support', 'no-support' (a column or wall with nothing under it), 'wall-part' (part of a wall has nothing under it),
 *          'beam-end' (a beam end with nothing under it), 'loop' (supports resting on each other).
 *
 * The sharing rule: each floor is cut into square cells and every cell goes to the nearest support under that floor; where two or
 * more are equally near, the cell is split equally. A beam passes what it gets to what is under it by the lever rule.
 */
export const CELL = 100;               // mm
export const MAX_CELLS = 250000;       // a bigger floor gets bigger cells
const UNDER_GAP = 800;                 // mm a support's top may sit below a floor's underside (or below the base of what stands on it)
const OVER = 100;                      // mm a support's top may sit above it
const PLAN_TOL = 200;                  // mm in plan, added to half the support's size
const TIE = 0.01;                      // mm: distances this close are equal
const MIN_SPAN = 200;                  // mm: supports closer than this along a beam are one

const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/** Nearest point of segment a–b to p: [distance, t 0…1]. */
export function toSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return [Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), t];
}
export function inPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
export const polygonArea = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const nearPolygon = (p, poly, tol) => inPolygon(p, poly) || poly.some((a, i) => toSegment(p, a, poly[(i + 1) % poly.length])[0] <= tol);
const inArea = (p, r) => inPolygon(p, r.outline) && !(r.holes || []).some((h) => inPolygon(p, h));

const isLine = (s) => s.kind !== 'column';
const planDist = (p, s) => (isLine(s) ? toSegment(p, s.a, s.b)[0] : dist(p, s.a));
const half = (s) => (Number(s.size) || 0) / 2;
/** Does the top of `s` reach up to height z (a floor's underside, the base of what stands on it)? */
const reaches = (s, z, top = z) => s.z1 >= z - UNDER_GAP && s.z1 <= top + OVER;
const isUnder = (s, floor) => reaches(s, floor.top - (floor.thickness || 0), floor.top) && s.z0 < floor.top - (floor.thickness || 0) - 1;

/** A support is under a floor when some point of it is inside the floor's outline or at its edge. */
function meetsPlan(s, floor) {
  const tol = half(s) + PLAN_TOL;
  if (!isLine(s)) return nearPolygon(s.a, floor.outline, tol);
  const n = Math.max(2, Math.ceil(dist(s.a, s.b) / 250));
  for (let i = 0; i <= n; i++) { const p = [s.a[0] + (s.b[0] - s.a[0]) * i / n, s.a[1] + (s.b[1] - s.a[1]) * i / n]; if (nearPolygon(p, floor.outline, tol)) return true; }
  return false;
}

/** The floor cut into cells, each given to the nearest support. */
function shareFloor(floor, under, cellAsked) {
  const xs = floor.outline.map((p) => p[0]), ys = floor.outline.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), wd = Math.max(...xs) - x0, ht = Math.max(...ys) - y0;
  const cell = Math.max(cellAsked || CELL, Math.sqrt(wd * ht / MAX_CELLS));
  const nx = Math.max(1, Math.round(wd / cell)), ny = Math.max(1, Math.round(ht / cell));
  const cx = wd / nx, cy = ht / ny;
  const net = polygonArea(floor.outline) - (floor.holes || []).reduce((s, h) => s + polygonArea(h), 0);
  const owner = new Int32Array(nx * ny).fill(-1), cells = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p = [x0 + (i + 0.5) * cx, y0 + (j + 0.5) * cy];
      if (!inArea(p, floor)) continue;
      let best = Infinity, near = [];
      for (let k = 0; k < under.length; k++) {
        const d = planDist(p, under[k]);
        if (d < best - TIE) { best = d; near = [k]; } else if (d <= best + TIE) { near.push(k); if (d < best) best = d; }
      }
      if (near.length) owner[j * nx + i] = near[(i + j) % near.length];   // the drawing only; the numbers below split equally
      cells.push({ p, near });
    }
  }
  // the cells' sum is made exactly the floor's net area (a sampling edge of a slanted outline is shared by all)
  let a = cx * cy;
  if (cells.length && Math.abs(net / (cells.length * a) - 1) < 0.02) a = net / cells.length;
  return { net, cells, a, owner, x0, y0, nx, ny, cx, cy };
}

export function takedown(input) {
  const supports = input.supports || [], floors = input.floors || [], footings = input.footings || [], rooms = input.rooms || [];
  const uses = input.uses || {}, findings = [];
  const out = new Map(supports.map((s) => [s.id, { area: 0, dead: 0, live: 0, totalDead: 0, totalLive: 0 }]));
  const boxed = rooms.map((r) => ({ ...r, x0: Math.min(...r.outline.map((p) => p[0])), x1: Math.max(...r.outline.map((p) => p[0])), y0: Math.min(...r.outline.map((p) => p[1])), y1: Math.max(...r.outline.map((p) => p[1])) }));
  const liveAt = (p, level) => {
    const r = boxed.find((x) => x.level === level && p[0] >= x.x0 && p[0] <= x.x1 && p[1] >= x.y0 && p[1] <= x.y1 && inArea(p, x));
    return r && r.use && Object.prototype.hasOwnProperty.call(uses, r.use) ? uses[r.use] : (input.live || 0);
  };
  /** A cell's live load: where a room's edge crosses the cell, the average over 10 × 10 points of it. */
  const liveOver = (p, level, w, h) => {
    const mid = liveAt(p, level);
    if (!boxed.length || [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => liveAt([p[0] + i * w * 0.4999, p[1] + j * h * 0.4999], level) === mid)) return mid;
    let sum = 0;
    for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) sum += liveAt([p[0] + ((i + 0.5) / 10 - 0.5) * w, p[1] + ((j + 0.5) / 10 - 0.5) * h], level);
    return sum / 100;
  };
  /** What stands on / rests in a node: loads with their place along a beam (0 for the others). */
  const inbox = new Map(supports.map((s) => [s.id, []]));

  // 1. the floors
  const floorOut = [];
  for (const f of floors) {
    if (!f.outline || f.outline.length < 3) continue;
    const under = supports.filter((s) => isUnder(s, f) && meetsPlan(s, f));
    const sh = shareFloor(f, under, input.cell);
    if (!under.length) findings.push({ code: 'floor-no-support', id: f.id, level: f.level });
    const q = (f.dead || 0) + (input.dead || 0);
    let shared = 0;
    for (const c of sh.cells) {
      if (!c.near.length) continue;
      const part = sh.a / c.near.length, m2 = part / 1e6, live = liveOver(c.p, f.level, sh.cx, sh.cy);
      for (const k of c.near) {
        const s = under[k], o = out.get(s.id);
        o.area += part; shared += part;
        o.dead += q * m2; o.live += live * m2;
        const at = s.kind === 'beam' ? toSegment(c.p, s.a, s.b)[1] * dist(s.a, s.b) : 0;
        inbox.get(s.id).push({ at, p: c.p, d: q * m2, l: live * m2 });
      }
    }
    floorOut.push({ id: f.id, level: f.level, area: sh.net, shared, cell: sh.cx, cellY: sh.cy, x0: sh.x0, y0: sh.y0, nx: sh.nx, ny: sh.ny, owner: sh.owner, supportIds: under.map((s) => s.id) });
  }

  // 2. self weight (a beam's is spread evenly along it)
  for (const s of supports) {
    const w = Number(s.self) || 0;
    if (!(w > 0)) continue;
    out.get(s.id).dead += w;
    if (s.kind === 'beam') { const L = dist(s.a, s.b); for (let i = 0; i < 20; i++) { const at = (i + 0.5) / 20 * L; inbox.get(s.id).push({ at, p: s.a, d: w / 20, l: 0 }); } }
    else if (s.kind === 'wall') { const n = Math.max(1, Math.ceil(dist(s.a, s.b) / 100)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; inbox.get(s.id).push({ at: 0, p: [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t], d: w / n, l: 0 }); } }
    else inbox.get(s.id).push({ at: 0, p: s.a, d: w, l: 0 });
  }

  // 3. what each support rests on
  const lowest = supports.reduce((z, s) => (s.kind === 'beam' ? z : Math.min(z, s.z0)), Infinity);
  const footingUnder = (p, z) => footings.find((f) => {
    if (!(f.top >= z - UNDER_GAP - 200 && f.top <= z + OVER)) return false;
    const a = -(f.angle || 0) * Math.PI / 180, dx = p[0] - f.at[0], dy = p[1] - f.at[1];
    return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= f.width / 2 + 1 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= f.length / 2 + 1;
  });
  /** The column, wall or (other) beam under point p that reaches height z; `from` is left out. */
  const holder = (p, z, from) => {
    let best = null, score = Infinity;
    for (const s of supports) {
      if (s.id === from.id) continue;
      const rank = s.kind === 'column' ? 0 : s.kind === 'wall' ? 1 : 2;
      if (rank === 2) {
        // a beam holds what stands on it, and a beam that frames into its side at the same height
        if (!(s.z1 >= z - UNDER_GAP && s.z1 <= z + (from.kind === 'beam' ? half(s) + 500 : OVER))) continue;
      } else if (!(reaches(s, z, from.kind === 'beam' ? from.z1 : z) && s.z0 < z - 1)) continue;
      const d = planDist(p, s);
      if (d > half(s) + (from.kind === 'beam' ? PLAN_TOL : Math.max(0, 100 - half(s)))) continue;
      const v = rank * 1e9 + d + Math.abs(s.z1 - z) / 1e3;
      if (v < score) { score = v; best = s; }
    }
    return best;
  };

  const feet = new Map(footings.map((f) => [f.id, { id: f.id, dead: 0, live: 0 }]));
  const plans = new Map();   // id → { targets: [ids], run(loads) }
  for (const s of supports) {
    if (s.kind === 'column') {
      const h = holder(s.a, s.z0, s), foot = h && h.kind !== 'beam' ? null : footingUnder(s.a, s.z0);
      const to = h || null;
      plans.set(s.id, { targets: to ? [to.id] : [], run(loads, sum) {
        if (to) send(to, s.a, sum.d, sum.l);
        else if (foot) { feet.get(foot.id).dead += sum.d; feet.get(foot.id).live += sum.l; }
        else if (s.z0 > lowest + 500) findings.push({ code: 'no-support', id: s.id, level: s.level, kN: sum.d + sum.l });
      } });
    } else if (s.kind === 'wall') {
      // the wall in 100 mm pieces: each piece rests on what is right under it
      const L = dist(s.a, s.b), n = Math.max(1, Math.ceil(L / 100));
      const piece = [];
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, p = [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t];
        const h = holder(p, s.z0, s);
        piece.push({ p, h, foot: h && h.kind !== 'beam' ? null : footingUnder(p, s.z0) });
      }
      const held = piece.some((x) => x.h || x.foot);
      plans.set(s.id, { targets: [...new Set(piece.filter((x) => x.h).map((x) => x.h.id))], run(loads, sum) {
        // each load goes down the piece of wall it arrives on
        let lost = 0;
        for (const q of loads) {
          const i = Math.max(0, Math.min(n - 1, Math.floor(toSegment(q.p, s.a, s.b)[1] * n))), x = piece[i];
          if (x.h) send(x.h, x.p, q.d, q.l);
          else if (x.foot) { feet.get(x.foot.id).dead += q.d; feet.get(x.foot.id).live += q.l; }
          else lost += q.d + q.l;
        }
        if (s.z0 > lowest + 500 && lost > 1e-9) findings.push({ code: held ? 'wall-part' : 'no-support', id: s.id, level: s.level, kN: lost });
      } });
    } else {
      const L = dist(s.a, s.b);
      if (!(L > 0)) { plans.set(s.id, { targets: [], run() {} }); continue; }
      const u = [(s.b[0] - s.a[0]) / L, (s.b[1] - s.a[1]) / L];
      const along = (p) => (p[0] - s.a[0]) * u[0] + (p[1] - s.a[1]) * u[1];
      const atEnd = (p) => holder(p, s.z1, s);
      const under = [];
      const ha = atEnd(s.a), hb = atEnd(s.b);
      if (ha) under.push({ s: 0, h: ha, p: s.a });
      // columns and walls under the beam between its ends: it is carried there too
      for (const c of supports) {
        if (c.kind === 'beam' || !reaches(c, s.z1) || c.z0 >= s.z1 - 1) continue;
        let p = null;
        if (c.kind === 'column') { if (toSegment(c.a, s.a, s.b)[0] <= half(c) + PLAN_TOL) p = c.a; }
        else {
          // a wall crossing under the beam
          const n = Math.max(2, Math.ceil(dist(c.a, c.b) / 100));
          let best = Infinity;
          for (let i = 0; i <= n; i++) { const q = [c.a[0] + (c.b[0] - c.a[0]) * i / n, c.a[1] + (c.b[1] - c.a[1]) * i / n]; const d = toSegment(q, s.a, s.b)[0]; if (d < best) { best = d; p = q; } }
          if (best > half(c) + 100) p = null;
        }
        if (!p) continue;
        const at = along(p);
        if (at <= half(c) + PLAN_TOL || at >= L - half(c) - PLAN_TOL) continue;
        if (under.every((x) => Math.abs(x.s - at) > MIN_SPAN)) under.push({ s: at, h: c, p });
      }
      if (hb) under.push({ s: L, h: hb, p: s.b });
      under.sort((x, y) => x.s - y.s);
      const ends = [ha, hb];
      plans.set(s.id, { targets: [...new Set(under.map((x) => x.h.id))], run(loads) {
        const got = under.map(() => ({ d: 0, l: 0 }));
        const missing = { a: 0, b: 0 };
        for (const q of loads) {
          if (under.length >= 2) {
            // the lever rule on the span the load is in (the end spans reach over an overhang)
            let k = 0;
            while (k < under.length - 2 && q.at > under[k + 1].s) k++;
            const r = (q.at - under[k].s) / (under[k + 1].s - under[k].s);
            got[k].d += q.d * (1 - r); got[k].l += q.l * (1 - r);
            got[k + 1].d += q.d * r; got[k + 1].l += q.l * r;
          } else if (under.length === 1) {
            // one support: its share by the lever rule between it and the far end; the rest is reported
            const far = under[0].s <= L / 2 ? L : 0;
            const r = Math.max(0, Math.min(1, (q.at - under[0].s) / (far - under[0].s || 1)));
            got[0].d += q.d * (1 - r); got[0].l += q.l * (1 - r);
            missing[far ? 'b' : 'a'] += (q.d + q.l) * r;
          } else { missing.a += (q.d + q.l) * (1 - q.at / L); missing.b += (q.d + q.l) * q.at / L; }
        }
        under.forEach((x, i) => send(x.h, x.p, got[i].d, got[i].l));
        ['a', 'b'].forEach((key, i) => { if (!ends[i]) findings.push({ code: 'beam-end', id: s.id, level: s.level, kN: missing[key], at: key === 'a' ? s.a : s.b }); });
      } });
    }
  }
  function send(to, p, d, l) {
    const at = to.kind === 'beam' ? toSegment(p, to.a, to.b)[1] * dist(to.a, to.b) : 0;
    inbox.get(to.id).push({ at, p, d, l });
  }

  // 4. from the top down: a support is passed on once everything resting on it has arrived
  const waiting = new Map(supports.map((s) => [s.id, 0]));
  for (const [id, plan] of plans) for (const t of plan.targets) if (t !== id) waiting.set(t, waiting.get(t) + 1);
  const ready = supports.filter((s) => !waiting.get(s.id)).map((s) => s.id);
  const done = new Set();
  for (let i = 0; i < ready.length; i++) {
    const id = ready[i], loads = inbox.get(id), plan = plans.get(id);
    const sum = loads.reduce((t, q) => { t.d += q.d; t.l += q.l; return t; }, { d: 0, l: 0 });
    Object.assign(out.get(id), { totalDead: sum.d, totalLive: sum.l });
    done.add(id);
    plan.run(loads, sum);
    for (const t of plan.targets) { waiting.set(t, waiting.get(t) - 1); if (!waiting.get(t) && !done.has(t)) ready.push(t); }
  }
  for (const s of supports) {
    if (done.has(s.id)) continue;
    findings.push({ code: 'loop', id: s.id, level: s.level });
    const sum = inbox.get(s.id).reduce((t, q) => { t.d += q.d; t.l += q.l; return t; }, { d: 0, l: 0 });
    Object.assign(out.get(s.id), { totalDead: sum.d, totalLive: sum.l });
  }

  const feetOut = footings.map((f) => {
    const x = feet.get(f.id), total = x.dead + x.live, m2 = f.width * f.length / 1e6;
    return { id: f.id, dead: x.dead, live: x.live, total, pressure: f.kind === 'pilecap' || !(m2 > 0) ? null : total / m2 };
  });
  return { supports: out, footings: feetOut, floors: floorOut, findings };
}
