/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: file format names and error codes; the panel shows its own translated words. */
/**
 * clash-rules.js: clash rule sets and the clearance (soft) check (0.13 ORS5.3, lane mw-clash). No DOM: bin/test-bimcraft.mjs --clash-sets.
 *
 * A RULE SET is saved by name: which categories are tested against which, the overlap tolerance, the clearance distance, the ignore rules.
 *   { name, note?, pairs: [{ a, b }]   a, b = a category of the Clash panel ('cls:IfcWall', 'all', 'set:Name', …)
 *     tolerance (m), clearance (m, 0 = hard clashes only),
 *     ignore: { sameSystem, sameHost, joined: bool, touching (m: hits that overlap by no more than this are left out) },
 *     touching: 'ignore' | 'warn'   warn lists pairs whose faces only touch as results of kind 'touch' }
 *
 *   cleanRuleSet(x) · cleanRuleSets(list) · upsertRuleSet(list, set, { was }) · copyRuleSet(list, name) · removeRuleSet(list, name)
 *   exportRuleSets(list, names?) → JSON text  ·  importRuleSets(text, list, { onClash: 'rename' | 'replace' | 'skip' }) → { list, added, renamed, replaced, skipped, error? }
 *   softClashes(A, B, { clearance, skip }) → [{ a, b, point, depth, gap, kind: 'soft' }]   parts closer than the clearance but not touching
 *   runRuleSet(rs, env) → { raw, notes }   env = { keysOf(category) → [key], prepare(ka, kb) → { A, B, skip }, clashes(A, B, opts) → raw (may be async),
 *                          systemOf(key), hostOf(key), stop?(), checked?({ a, b, ka, kb, A, B, skip }), dropped?(clash, why) }
 */
import { clashes } from './clash.js';

export const FORMAT = 'cadcraft-clash-rules', VERSION = 1;
export const LIMITS = { sets: 200, pairs: 60, name: 80, note: 400, file: 2000000, max: 1000 };
export const DEFAULTS = { tolerance: 0.01, clearance: 0, ignore: { sameSystem: false, sameHost: false, joined: true, touching: 0 }, touching: 'ignore' };

const num = (v, d, lo, hi) => { const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v); return Number.isFinite(n) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, n)) : d; };
const text = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '');
const cat = (v) => text(v, 120);

export function cleanRuleSet(x) {
  if (!x || typeof x !== 'object') return null;
  const name = text(x.name, LIMITS.name);
  if (!name) return null;
  const pairs = [], seen = new Set();
  for (const p of Array.isArray(x.pairs) ? x.pairs : []) {
    const a = cat(p?.a), b = cat(p?.b);
    if (!a || !b) continue;
    const k = a < b ? a + '\n' + b : b + '\n' + a;
    if (seen.has(k)) continue;
    seen.add(k);
    pairs.push({ a, b });
    if (pairs.length >= LIMITS.pairs) break;
  }
  const ig = x.ignore && typeof x.ignore === 'object' ? x.ignore : {};
  return { name, note: text(x.note, LIMITS.note), pairs, tolerance: num(x.tolerance, DEFAULTS.tolerance, 0, LIMITS.max), clearance: num(x.clearance, DEFAULTS.clearance, 0, LIMITS.max),
    ignore: { sameSystem: ig.sameSystem === true, sameHost: ig.sameHost === true, joined: ig.joined !== false, touching: num(ig.touching, 0, 0, LIMITS.max) },
    touching: x.touching === 'warn' ? 'warn' : 'ignore' };
}
export function cleanRuleSets(list) {
  const out = [], names = new Set();
  for (const x of Array.isArray(list) ? list : []) { const s = cleanRuleSet(x); if (s && !names.has(s.name)) { names.add(s.name); out.push(s); if (out.length >= LIMITS.sets) break; } }
  return out;
}

/** Save a set by name (a new one, or `was` = the name it had when edited, which may be renamed). A name already used by another set is refused. */
export function upsertRuleSet(list, set, { was = null } = {}) {
  const s = cleanRuleSet(set);
  if (!s) throw Object.assign(new Error('clash.rules.noname'), { key: 'clash.rules.noname' });
  const rest = list.filter((x) => x.name !== (was ?? s.name));
  if (rest.some((x) => x.name === s.name)) throw Object.assign(new Error('clash.rules.exists'), { key: 'clash.rules.exists' });
  const at = was !== null ? list.findIndex((x) => x.name === was) : list.findIndex((x) => x.name === s.name);
  const out = at >= 0 ? list.map((x, i) => (i === at ? s : x)) : [...list, s];
  return cleanRuleSets(out);
}
const freeName = (names, base) => { if (!names.has(base)) return base; let i = 2, n; do { n = base + ' (' + (i++) + ')'; } while (names.has(n)); return n; };
export function copyRuleSet(list, name) {
  const src = list.find((x) => x.name === name);
  if (!src) return list;
  const copy = { ...JSON.parse(JSON.stringify(src)), name: freeName(new Set(list.map((x) => x.name)), (src.name + ' copy').slice(0, LIMITS.name)) };
  return cleanRuleSets([...list, copy]);
}
export const removeRuleSet = (list, name) => list.filter((x) => x.name !== name);

export function exportRuleSets(list, names = null) {
  const sets = list.filter((x) => !names || names.includes(x.name));
  return JSON.stringify({ format: FORMAT, version: VERSION, sets }, null, 2);
}
/** Untrusted text: size capped, unknown fields dropped. onClash says what a name that is already there does: rename (default), replace or skip. */
export function importRuleSets(src, list, { onClash = 'rename' } = {}) {
  let doc;
  if (typeof src !== 'string' || src.length > LIMITS.file) return { list, added: 0, renamed: 0, replaced: 0, skipped: 0, error: 'clash.rules.import.size' };
  try { doc = JSON.parse(src); } catch (e) { return { list, added: 0, renamed: 0, replaced: 0, skipped: 0, error: 'clash.rules.import.json' }; }
  if (!doc || doc.format !== FORMAT || !Array.isArray(doc.sets)) return { list, added: 0, renamed: 0, replaced: 0, skipped: 0, error: 'clash.rules.import.format' };
  let out = [...list], added = 0, renamed = 0, replaced = 0, skipped = 0;
  for (const x of doc.sets.slice(0, LIMITS.sets)) {
    const s = cleanRuleSet(x);
    if (!s) { skipped++; continue; }
    const at = out.findIndex((y) => y.name === s.name);
    if (at < 0) { out.push(s); added++; continue; }
    if (onClash === 'replace') { out[at] = s; replaced++; } else if (onClash === 'skip') skipped++;
    else { out.push({ ...s, name: freeName(new Set(out.map((y) => y.name)), s.name.slice(0, LIMITS.name - 4)) }); renamed++; added++; }
  }
  out = cleanRuleSets(out);
  return { list: out, added, renamed, replaced, skipped };
}

// ---- soft clashes: closer than the clearance, not touching ----
function pointTri(p, a, b, c) {   // distance from a point to a triangle (Ericson, Real-Time Collision Detection 5.1.5) and the nearest point
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const at = (t, u) => [a[0] + t * u[0], a[1] + t * u[1], a[2] + t * u[2]];
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  let q;
  if (d1 <= 0 && d2 <= 0) q = a;
  else {
    const bp = [p[0] - b[0], p[1] - b[1], p[2] - b[2]], d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) q = b;
    else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) q = at(d1 / (d1 - d3), ab);
      else {
        const cp = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], d5 = dot(ab, cp), d6 = dot(ac, cp);
        if (d6 >= 0 && d5 <= d6) q = c;
        else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) q = at(d2 / (d2 - d6), ac);
          else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); q = [b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1]), b[2] + w * (c[2] - b[2])]; }
            else { const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; q = [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]; }
          }
        }
      }
    }
  }
  return [Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), q];
}
const gapBox = (a, b) => Math.hypot(Math.max(0, a[0] - b[3], b[0] - a[3]), Math.max(0, a[1] - b[4], b[1] - a[4]), Math.max(0, a[2] - b[5], b[2] - a[5]));
/** Nearest distance between two elements' surfaces by corner-to-face tests both ways. It is never below the true gap; it can be above it where two long
 *  edges pass each other with no corner near (two skew bars drawn as boxes), so such a pair can be missed when it is only just inside the clearance. */
function surfaceGap(a, b, limit) {
  let best = Infinity, at = null;
  const run = (X, Y, boxY) => {
    for (let i = 0; i < X.length; i += 3) {
      const p = [X[i], X[i + 1], X[i + 2]];
      if (p[0] < boxY[0] - limit || p[0] > boxY[3] + limit || p[1] < boxY[1] - limit || p[1] > boxY[4] + limit || p[2] < boxY[2] - limit || p[2] > boxY[5] + limit) continue;
      for (let j = 0; j < Y.length; j += 9) {
        const lo = Math.min(Y[j], Y[j + 3], Y[j + 6]) - limit, hi = Math.max(Y[j], Y[j + 3], Y[j + 6]) + limit;
        if (p[0] < lo || p[0] > hi) continue;
        const [d, q] = pointTri(p, [Y[j], Y[j + 1], Y[j + 2]], [Y[j + 3], Y[j + 4], Y[j + 5]], [Y[j + 6], Y[j + 7], Y[j + 8]]);
        if (d < best) { best = d; at = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]; }
      }
    }
  };
  run(a.tris, b.tris, b.box); run(b.tris, a.tris, a.box);
  return [best, at];
}
/**
 * Pairs one from each set that come within `clearance` (metres) of each other without a hard clash between them (a pair whose
 * surfaces cross is the hard check's). depth = how far inside the clearance the gap is (clearance - gap); gap = the distance.
 */
export function softClashes(A, B, { clearance = 0, skip = null, hard = null, shouldStop = null } = {}) {
  if (!(clearance > 0)) return [];
  if (Array.isArray(skip)) { const S = new Set(skip.map(([x, y]) => (x < y ? x + '|' + y : y + '|' + x))); skip = (x, y) => S.has(x < y ? x + '|' + y : y + '|' + x); }
  hard ??= clashes(A, B, { tolerance: 0, skip, shouldStop });   // pairs whose surfaces cross are the hard check's
  const hardSet = new Set((hard || []).map((h) => (h.a < h.b ? h.a + '|' + h.b : h.b + '|' + h.a)));
  const all = [...A.map((e) => ({ e, s: 0 })), ...B.map((e) => ({ e, s: 1 }))].sort((p, q) => p.e.box[0] - q.e.box[0]);
  const out = [], seen = new Set(), active = [];
  for (const it of all) {
    for (let i = active.length - 1; i >= 0; i--) if (active[i].e.box[3] + clearance < it.e.box[0]) active.splice(i, 1);
    for (const o of active) {
      if (o.s === it.s || o.e.key === it.e.key) continue;
      if (skip && skip(o.e.key, it.e.key)) continue;
      const a = o.s === 0 ? o.e : it.e, b = o.s === 0 ? it.e : o.e, id = a.key < b.key ? a.key + '|' + b.key : b.key + '|' + a.key;
      if (seen.has(id) || hardSet.has(id)) continue;
      seen.add(id);
      if (shouldStop?.()) return out;
      if (gapBox(a.box, b.box) >= clearance) continue;
      const [gap, point] = surfaceGap(a, b, clearance);
      if (gap > 1e-9 && gap < clearance) out.push({ a: a.key, b: b.key, point, depth: clearance - gap, gap, kind: 'soft' });
    }
    active.push(it);
  }
  return out.sort((x, y) => y.depth - x.depth);
}

/**
 * Run a rule set: every pair of categories, hard clashes through the clash engine (or env.clashes, which may be asynchronous: the
 * panel runs it in a worker), clearance checks when the set has a clearance, then the ignore rules. → { raw, notes }; raw is the
 * list the panel and toHits take, hard clashes first.
 */
export async function runRuleSet(rs, env) {
  const set = cleanRuleSet(rs), notes = [], raw = [], seen = new Set();
  const run = env.clashes || ((A, B, o) => clashes(A, B, o));
  const ig = set.ignore;
  for (const p of set.pairs) {
    if (env.stop?.()) { notes.push('stopped'); break; }
    const ka = env.keysOf(p.a), kb = env.keysOf(p.b);
    if (!ka?.length || !kb?.length) { notes.push('empty:' + p.a + '|' + p.b); continue; }
    const { A, B, skip } = env.prepare(ka, kb, ig.joined);
    env.checked?.({ a: p.a, b: p.b, ka, kb, A, B, skip });   // MW.441: what this pair covered, for the run's record
    const found = await run(A, B, { tolerance: set.tolerance, skip, touch: set.touching === 'warn' });
    const hard = found.filter((c) => !c.touch), touches = found.filter((c) => c.touch);
    const why = (c) => {
      if (ig.touching > 0 && c.kind !== 'soft' && c.kind !== 'touch' && c.depth <= ig.touching + 1e-12) return 'touching';
      if (ig.sameSystem) { const s = env.systemOf?.(c.a); if (s && s === env.systemOf?.(c.b)) return 'system'; }
      if (ig.sameHost) { const ha = env.hostOf?.(c.a), hb = env.hostOf?.(c.b); if ((ha != null && (ha === c.b || ha === hb)) || (hb != null && hb === c.a)) return 'host'; }
      return '';
    };
    const keep = (c) => { const w = why(c); if (w) env.dropped?.(c, w); return !w; };
    const add = (c) => { const id = c.a < c.b ? c.a + '|' + c.b : c.b + '|' + c.a; if (seen.has(id)) return; seen.add(id); raw.push(c); };
    const kept = hard.filter(keep).map((c) => ({ ...c, kind: 'hard' }));
    kept.forEach(add);
    if (set.clearance > 0) softClashes(A, B, { clearance: set.clearance, skip, hard, shouldStop: env.stop }).filter(keep).forEach(add);
    touches.map(({ touch, ...c }) => ({ ...c, kind: 'touch' })).filter(keep).forEach(add);   // last: a pair with a small gap is a clearance result first
  }
  const rank = { hard: 0, soft: 1, touch: 2 };
  raw.sort((x, y) => rank[x.kind] - rank[y.kind] || y.depth - x.depth);
  return { raw, notes };
}
