/* SPDX-License-Identifier: Apache-2.0 */
/**
 * opening-kinds.js: the settings and shapes of the kinds that need more than boxes (0.14 MW.221): pivot, revolving and louvred
 * doors, louvred and tilt and turn windows, sectional garage doors, and glazing bars on any pane. Pure: no imports, no DOM
 * (bin/test-bimcraft.mjs --opening-kinds runs it in Node). Millimetres; the opening's axes: x along the wall from its near edge,
 * y across the wall (0 = its middle), z up from the sill. Every figure here is a start value a person can change, not a standard.
 *
 *   hasGlass(type)                      → glazing bars can go on it
 *   cleanDetail(type, raw, fresh)       → the settings this kind keeps, held to their ranges, or null (nothing to keep). `fresh`
 *                                         (a new element) gives a garage door its sections; one without them stays one slab.
 *   kindSolids(type, op, t, detail)     → the whole body of a kind boxes cannot say, or null (the family's own body stands)
 *   barSolids(parts, type, detail)      → glazing bars over every 'glass' box of parts
 *   blades(z0, z1, detail)              → { n, pitch } of a louvre between two heights
 *   kindSymbol(type, op, detail)        → plan symbol pieces { lines, thin, dashed, arcs, reach } in (x along the wall, y), or null
 *   tiltTurnMarks(op)                   → [[x0, z0, x1, z1]…] the turn and tilt triangles of an elevation
 * A solid: { box: [x0, y0, z0, x1, y1, z1], style } | { poly: [[x, y]…], z0, z1, style } | { section: [[y, z]…], x0, x1, style }
 */
const IN = 25.4;
const FRAME = 1.5 * IN, LEAF = 1.75 * IN, GLASS = 6, WFRAME = 2 * IN, WDEPTH = 4.5 * IN;

export const BAR_MAX = 8, BAR_WIDTH = 22, PIVOT_OFFSET = 150, WINGS = 4, BLADE_PITCH = 100, BLADE_MAX = 60, PANELS = 4, PANEL_MAX = 8, TRACK_BEYOND = 300;
/** Start widths of a garage door, [metric, imperial]. */
export const GARAGE_WIDTHS = { single: [2400, 8 * 12 * IN], double: [4800, 16 * 12 * IN] };

export const hasGlass = (type) => !!type && (type.kind === 'window' ? !type.louvred : !!(type.glazed || type.slide || type.sidelites));

const int = (v, lo, hi, dflt) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : dflt);
const len = (v, lo, hi, dflt) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.max(lo, Math.min(hi, Number(v))) : dflt);

export function cleanDetail(type, raw, fresh = false) {
  if (!type) return null;
  const r = raw || {}, out = {};
  if (hasGlass(type)) {
    const across = int(r.barsAcross, 0, BAR_MAX, 0), up = int(r.barsUp, 0, BAR_MAX, 0);
    if (across || up) Object.assign(out, { barsAcross: across, barsUp: up, barWidth: len(r.barWidth, 5, 120, BAR_WIDTH) });
  }
  if (type.pivot) out.pivot = len(r.pivot, 20, 2000, PIVOT_OFFSET);
  if (type.revolving) out.wings = Number(r.wings) === 3 ? 3 : WINGS;
  if (type.louvred) Object.assign(out, { blades: int(r.blades, 0, BLADE_MAX, 0), pitch: len(r.pitch, 30, 600, BLADE_PITCH), fill: type.kind === 'window' && r.fill !== 'solid' ? 'glass' : 'solid' });
  if (type.garage && (fresh || r.panels !== undefined || r.track !== undefined)) {
    const track = Number(r.track);
    Object.assign(out, { panels: int(r.panels, 1, PANEL_MAX, PANELS), track: r.track !== undefined && Number.isFinite(track) && track >= 0 ? Math.min(track, 5000) : TRACK_BEYOND });
  }
  return Object.keys(out).length ? out : null;
}

/** Where a pivot door turns: this far in from the hinge-side jamb of the leaf (never past 45 % of the leaf). */
export const pivotAt = (W, detail) => Math.min(len(detail?.pivot, 20, 2000, PIVOT_OFFSET), (W - 2 * Math.min(FRAME, W / 6)) * 0.45);

export function blades(z0, z1, detail) {
  const clear = Math.max(0, z1 - z0);
  const n = detail?.blades > 0 ? detail.blades : Math.max(1, Math.min(BLADE_MAX, Math.round(clear / len(detail?.pitch, 30, 600, BLADE_PITCH))));
  return { n, pitch: clear / n };
}
/** Tilted blades between z0 and z1, running x0 → x1, `depth` deep across y round y = mid. The outer edge (towards s) is the low one. */
function louvre(out, x0, x1, z0, z1, mid, depth, s, detail, style) {
  const { n, pitch } = blades(z0, z1, detail), th = style === 'glass' ? GLASS : 10;
  const rise = Math.min(pitch * 0.6, depth * 0.8), half = depth / 2;
  for (let i = 0; i < n; i++) {
    const zc = z0 + pitch * (i + 0.5);
    out.push({ section: [[mid - s * half, zc + rise / 2 - th / 2], [mid + s * half, zc - rise / 2 - th / 2], [mid + s * half, zc - rise / 2 + th / 2], [mid - s * half, zc + rise / 2 + th / 2]], x0, x1, style });
  }
}

export function kindSolids(type, op, t, detail) {
  if (!type) return null;
  const W = op.width, H = op.height, s = op.face === 'right' ? -1 : 1, out = [];
  const box = (x0, y0, z0, x1, y1, z1, style) => out.push({ box: [x0, y0, z0, x1, y1, z1], style });
  const f = Math.min(FRAME, W / 6), top = H - f;
  const jambs = () => { box(0, -t / 2, 0, f, t / 2, H, 'frame'); box(W - f, -t / 2, 0, W, t / 2, H, 'frame'); box(f, -t / 2, H - f, W - f, t / 2, H, 'frame'); };
  if (type.kind === 'door' && type.louvred) {
    jambs();
    const ly0 = s > 0 ? t / 2 - LEAF : -t / 2, ly1 = ly0 + LEAF, stile = Math.min(80, (W - 2 * f) / 4), lo = Math.min(180, H / 6), hi = Math.min(120, H / 8);
    box(f, ly0, 0, f + stile, ly1, top - 3, 'leaf'); box(W - f - stile, ly0, 0, W - f, ly1, top - 3, 'leaf');
    box(f + stile, ly0, 0, W - f - stile, ly1, lo, 'leaf'); box(f + stile, ly0, top - 3 - hi, W - f - stile, ly1, top - 3, 'leaf');
    louvre(out, f + stile, W - f - stile, lo, top - 3 - hi, (ly0 + ly1) / 2, LEAF, s, detail, 'leaf');
    return out;
  }
  if (type.kind === 'window' && type.louvred) {
    const wf = Math.min(WFRAME, W / 6, H / 6), d = Math.min(WDEPTH, t), y0 = s > 0 ? t / 2 - d : -t / 2, y1 = y0 + d;
    box(0, y0, 0, wf, y1, H, 'frame'); box(W - wf, y0, 0, W, y1, H, 'frame');
    box(wf, y0, 0, W - wf, y1, wf, 'frame'); box(wf, y0, H - wf, W - wf, y1, H, 'frame');
    louvre(out, wf, W - wf, wf, H - wf, (y0 + y1) / 2, Math.min(d * 0.8, 100), s, detail, detail?.fill === 'solid' ? 'frame' : 'glass');
    return out;
  }
  if (type.revolving) {
    const R = W / 2, cx = W / 2, wall = 40, head = 120, n = detail?.wings === 3 ? 3 : WINGS;
    const at = (r, a) => [cx + r * Math.cos(a), r * Math.sin(a)];
    // two curved side walls, each a quarter turn round the jamb it stands at; the front and back stay open
    for (const mid of [0, Math.PI]) {
      const steps = 8, a0 = mid - Math.PI / 4;
      for (let i = 0; i < steps; i++) {
        const a = a0 + (Math.PI / 2) * i / steps, b = a0 + (Math.PI / 2) * (i + 1) / steps;
        out.push({ poly: [at(R - wall, a), at(R, a), at(R, b), at(R - wall, b)], z0: 0, z1: H - head, style: 'glass' });
      }
    }
    // the wings from the centre post
    for (let k = 0; k < n; k++) {
      const a = (n === 3 ? Math.PI / 2 : Math.PI / 4) + 2 * Math.PI * k / n, c = Math.cos(a), si = Math.sin(a), half = 20, r1 = R - wall - 15;
      out.push({ poly: [[cx - si * -half, c * -half], [cx + c * r1 - si * -half, si * r1 + c * -half], [cx + c * r1 - si * half, si * r1 + c * half], [cx - si * half, c * half]], z0: 10, z1: H - head - 10, style: 'glass' });
    }
    const ring = (r, sides) => Array.from({ length: sides }, (_, i) => at(r, 2 * Math.PI * i / sides));
    out.push({ poly: ring(40, 8), z0: 0, z1: H - head, style: 'frame' });
    out.push({ poly: ring(R, 32), z0: H - head, z1: H, style: 'frame' });
    return out;
  }
  if (type.garage && detail?.panels) {
    jambs();
    const n = detail.panels, gap = 12, h = top / n;
    for (let i = 0; i < n; i++) {
      box(f, -LEAF / 2, h * i + (i ? gap / 2 : 0), W - f, LEAF / 2, h * (i + 1) - (i < n - 1 ? gap / 2 : 0), 'garage');
      if (i < n - 1) box(f, -LEAF / 6, h * (i + 1) - gap / 2, W - f, LEAF / 6, h * (i + 1) + gap / 2, 'frame');   // the joint, set back
    }
    return out;
  }
  return null;
}

export function barSolids(parts, type, detail) {
  const across = detail?.barsAcross || 0, up = detail?.barsUp || 0;
  if (!hasGlass(type) || (!across && !up)) return [];
  const half = (detail.barWidth || BAR_WIDTH) / 2, out = [];
  for (const p of parts) {
    if (p.style !== 'glass' || !p.box) continue;
    const [x0, y0, z0, x1, y1, z1] = p.box;
    // a hung window has two sashes one over the other, a slider two side by side: each takes its own bars
    const xs = type.stile ? [[x0, (x0 + x1) / 2], [(x0 + x1) / 2, x1]] : [[x0, x1]];
    const zs = type.rail ? [[z0, (z0 + z1) / 2], [(z0 + z1) / 2, z1]] : [[z0, z1]];
    for (const [a, b] of xs) for (const [c, d] of zs) {
      for (let k = 1; k <= across; k++) { const z = c + (d - c) * k / (across + 1); out.push({ box: [a, y0 - 4, z - half, b, y1 + 4, z + half], style: 'frame' }); }
      for (let k = 1; k <= up; k++) { const x = a + (b - a) * k / (up + 1); out.push({ box: [x - half, y0 - 5, c, x + half, y1 + 5, d], style: 'frame' }); }
    }
  }
  return out;
}

export function kindSymbol(type, op, t, detail) {
  if (!type || op.kind !== 'door') return null;
  const W = op.width, f = Math.min(FRAME, W / 6), s = op.face === 'right' ? -1 : 1, face = s * t / 2;
  const out = { lines: [], thin: [], dashed: [], arcs: [], reach: null };
  if (type.pivot) {
    const off = pivotAt(W, detail), long = W - 2 * f - off, dir = op.hand === 'b' ? -1 : 1, px = op.hand === 'b' ? W - f - off : f + off;
    out.lines.push([px, -s * off, px, s * long]);
    out.arcs.push({ c: [px, 0], r: long, from: [px, s * long], to: [px + dir * long, 0] });
    out.arcs.push({ c: [px, 0], r: off, from: [px, -s * off], to: [px - dir * off, 0] });
    out.reach = [-off * s, long * s];
    return out;
  }
  if (type.revolving) {
    const R = W / 2, c = [W / 2, 0], n = detail?.wings === 3 ? 3 : WINGS;
    out.arcs.push({ c, r: R, a0: 0, a1: Math.PI }, { c, r: R, a0: Math.PI, a1: 2 * Math.PI });
    for (let k = 0; k < n; k++) { const a = (n === 3 ? Math.PI / 2 : Math.PI / 4) + 2 * Math.PI * k / n; out.lines.push([c[0], 0, c[0] + R * Math.cos(a), R * Math.sin(a)]); }
    out.reach = [-R, R];
    return out;
  }
  if (type.garage) {
    const run = op.height + (detail?.track ?? TRACK_BEYOND);
    out.dashed.push([f, face, f, face + s * run], [W - f, face, W - f, face + s * run]);
    out.thin.push([f, face, W - f, face]);
    return out;
  }
  return null;
}

export function tiltTurnMarks(op) {
  const W = op.width, H = op.height, wf = Math.min(WFRAME, W / 6, H / 6), hb = op.hand === 'b';
  const hx = hb ? W - wf : wf, far = hb ? wf : W - wf;
  return [[far, wf, hx, H / 2], [far, H - wf, hx, H / 2], [wf, H - wf, W / 2, wf], [W - wf, H - wf, W / 2, wf]];   // turn: apex at the hinges; tilt: apex at the bottom
}
