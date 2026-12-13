/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-gutters-set.js — the gutter and downpipe SETTING, pure data (0.15 MW.613). No imports: roof types (wall-assemblies.js) and roofs (res-gutters.js) both read it.
 *   { on, profile: 'half' | 'box', width (mm), fall (rise per run, 0 .. 0.05), pipe: 'round' | 'square', pipeSize (mm), to: 'ground' | <level GlobalId>,
 *     edges: 'all' | [outline edge indexes], outlets: [{ edge, t }] }   t = 0..1 along the edge from its start; no outlets = one at the far end of every gutter
 * cleanGutters(raw) → the setting | null (off or unreadable). typeGutters(raw) → the setting a roof TYPE keeps (the same without the picked edges and outlets: they belong to one roof).
 */
export const PROFILES = Object.freeze(['half', 'box']);
export const PIPES = Object.freeze(['round', 'square']);
export const DEFAULTS = Object.freeze({ on: true, profile: 'half', width: 125, fall: 0.005, pipe: 'round', pipeSize: 75, to: 'ground', edges: 'all', outlets: [] });

export function cleanGutters(raw) {
  let s = raw;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch { return null; } }
  if (!s || typeof s !== 'object' || s.on === false) return null;
  const num = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) && v !== '' && v !== null && x >= lo && x <= hi ? x : d; };
  const edges = Array.isArray(s.edges) ? [...new Set(s.edges.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < 1000))] : 'all';
  const outlets = (Array.isArray(s.outlets) ? s.outlets : []).map((o) => ({ edge: Number(o?.edge), t: Number(o?.t) }))
    .filter((o) => Number.isInteger(o.edge) && o.edge >= 0 && o.edge < 1000 && Number.isFinite(o.t) && o.t >= 0 && o.t <= 1).map((o) => ({ edge: o.edge, t: Math.round(o.t * 10000) / 10000 })).slice(0, 64);
  return { on: true, profile: PROFILES.includes(s.profile) ? s.profile : DEFAULTS.profile, width: num(s.width, 50, 400, DEFAULTS.width), fall: num(s.fall, 0, 0.05, DEFAULTS.fall),
    pipe: PIPES.includes(s.pipe) ? s.pipe : DEFAULTS.pipe, pipeSize: num(s.pipeSize, 40, 250, DEFAULTS.pipeSize), to: typeof s.to === 'string' && s.to && s.to.length < 80 ? s.to : 'ground', edges, outlets };
}
export function typeGutters(raw) {
  const g = cleanGutters(raw);
  return g ? { ...g, edges: 'all', outlets: [] } : null;
}
