/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shading/geo.js — material graphs that read the surface's own geometry (position, normal, height, slope). No DOM.
 *
 * A graph is baked over one texture (shading/bake.js). A graph with geometry inputs is baked over **the values it reads**
 * instead of over the surface: the picture's u runs along the first value's range and v along the second's. Each renderer then
 * finds every vertex's two values (render/materials.js geoUV; the same maths in GLSL, render/three-mats.js) and uses them as
 * texture coordinates. So the live view, the fast render and both path tracers read the same colors, with no second copy of
 * the node maths. One picture holds two values: a graph that reads more holds the rest at their middle (geoPlan `dropped`).
 *
 *   GEO_TYPES                the node types that read geometry
 *   geoPlan(graph) → {axes: [{q: 'p'|'slope'|'n', i: 0 x | 1 y | 2 z, space: 'world'|'object', lo, hi}], dropped: int} | null
 *   geoKey(axis-like)        'p:2:world'
 *   geoReader(plan, q, i, space) → (u, v) → the value at a place of the baked picture (the middle for a value not carried)
 *   geoWgsl(plan, q, i, space) → the same as a WGSL expression of `uv`
 * Z is up (ModelCraft and BimCraft).
 */
export const GEO_TYPES = Object.freeze(['position', 'normal', 'height', 'slope']);
const UP = 2;
export const geoKey = (a) => a.q + ':' + a.i + ':' + a.space;
const MID = { p: [0, 0, 0], slope: [0, 0, 0], n: [0, 0, 1] };

/** The values one geometry node's linked outputs need: [{q, i, space, lo, hi}]. */
function wants(graph, n) {
  const space = n.params && n.params.frame === 'world' ? 'world' : 'object';
  const lo = Number.isFinite(n.params?.min) ? n.params.min : 0, hi = Number.isFinite(n.params?.max) ? n.params.max : 1;
  const range = (a, b) => ({ lo: Math.min(a, b), hi: Math.max(a, b) > Math.min(a, b) ? Math.max(a, b) : Math.min(a, b) + 1e-6 });
  const out = [], links = graph.links.filter((l) => l.from[0] === n.id);
  for (const l of links) {
    const id = l.from[1];
    if (n.type === 'height') out.push({ q: 'p', i: UP, space, ...range(lo, hi) });
    else if (n.type === 'slope') out.push({ q: 'slope', i: 0, space, lo: 0, hi: 180 });
    else {
      const q = n.type === 'normal' ? 'n' : 'p', r = q === 'n' ? { lo: -1, hi: 1 } : range(lo, hi);
      let comps = ['x', 'y', 'z'].indexOf(id) >= 0 ? [['x', 'y', 'z'].indexOf(id)] : [0, 1, 2];
      // a whole vector into a two-number socket (a texture's coordinates) reads x and y only
      const to = graph.nodes.find((m) => m.id === l.to[0]);
      if (comps.length === 3 && to && to.type !== 'output' && l.to[1] === 'uv') comps = [0, 1];
      for (const i of comps) out.push({ q, i, space, ...r });
    }
  }
  return out;
}

export function geoPlan(graph) {
  const out = graph.nodes.find((n) => n.type === 'output');
  if (!out) return null;
  // only what the output depends on
  const seen = new Set([out.id]), stack = [out.id];
  while (stack.length) {
    const id = stack.pop();
    for (const l of graph.links) if (l.to[0] === id && !seen.has(l.from[0])) { seen.add(l.from[0]); stack.push(l.from[0]); }
  }
  const live = { nodes: graph.nodes, links: graph.links.filter((l) => seen.has(l.to[0])) };
  const byKey = new Map();
  for (const n of graph.nodes) {
    if (!seen.has(n.id) || !GEO_TYPES.includes(n.type)) continue;
    for (const w of wants(live, n)) {
      const k = geoKey(w), have = byKey.get(k);
      if (have) { have.lo = Math.min(have.lo, w.lo); have.hi = Math.max(have.hi, w.hi); } else byKey.set(k, { ...w });
    }
  }
  if (!byKey.size) return null;
  // height first, then slope, then the rest
  const rank = (a) => (a.q === 'p' && a.i === UP ? 0 : a.q === 'slope' ? 1 : a.q === 'p' ? 2 + a.i : 5 + a.i);
  const all = [...byKey.values()].sort((a, b) => rank(a) - rank(b) || (a.space < b.space ? -1 : 1));
  return { axes: all.slice(0, 2), dropped: Math.max(0, all.length - 2) };
}

const find = (plan, q, i, space) => (plan ? plan.axes.findIndex((a) => a.q === q && a.i === i && a.space === space) : -1);

export function geoReader(plan, q, i, space) {
  const k = find(plan, q, i, space);
  if (k < 0) return () => MID[q][i];
  const { lo, hi } = plan.axes[k];
  return k === 0 ? (u) => lo + (hi - lo) * u : (u, v) => lo + (hi - lo) * v;
}

export function geoWgsl(plan, q, i, space) {
  const f = (x) => { const s = String(x); return /[.e]/.test(s) ? s : s + '.0'; };
  const k = find(plan, q, i, space);
  if (k < 0) return f(MID[q][i]);
  const { lo, hi } = plan.axes[k];
  return `(${f(lo)} + ${f(hi - lo)} * uv.${k ? 'y' : 'x'})`;
}
