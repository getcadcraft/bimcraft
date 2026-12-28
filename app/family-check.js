/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-check.js (MW.1722): a family checked over every size, every switch and each number range, with where it breaks. DOM-free.
 *
 *   checkFamily(fam, ctx, { sizes, budget, progress, stop, build, builds, seed }) → report (a promise)
 *       fam: a recipe as readFamily() gives it; ctx: what evaluateFamily() takes; sizes: [{ name, values }] (else fam.sizes, else the defaults)
 *       build(values) → null | { key, fill }: makes the real shape (checkBuild below); without it everything is checked by formula only
 *   report = { cases, ran, budget, sampled, partial, stopped, built, failures: [line], ranges: [{ param, kind, min, max }], unused: [key] }
 *   line = { code, key, fill, param, type: range | value | own | allmin | allmax, lo, hi, kind, sizes: [name], switches: { key: value },
 *            found: formula | build, values (one failing case, for the preview) }
 *   lineText(line, { t, num }) → the sentences of one line
 *
 * A case is one size with one setting of the switches (yes / no parameters and script choices the family reads) and the numbers either as
 * the size has them, or one ranged parameter at its smallest, largest or one of 7 even steps between, or all ranged ones at an end.
 * More cases than the budget: each size with all switches off, all on and each alone changed, then a pairwise set (fixed seed), then the
 * range steps; the report says it was sampled. Where a range fails at some steps only, the edge is found by halving 8 times.
 */
import { evaluateFamily, isDriven, isWordKind, readFamily, arcPoints } from './family-model.js';
import { usesOf } from './family-edit.js';
import { parse, evaluate } from './expr.js';
import { ensureBuilt } from './family-script-run.js';
import { familySizeBodies, familyShells, exportableFamilies, pickFamily, familiesOfDocument } from './family-export.js';
import { familyFile } from './family-ops.js';
import { starterRecipe } from './family-starters.js';
import { checkWords } from './family-check-words.js';
import { t as tr } from './i18n.js';

export const CHECK_BUDGET = 2000;
export const CHECK_BUDGET_SCRIPT = 600;   // the script runner keeps this many builds
export const CHECK_BUILDS = 40;
export const CHECK_STEPS = 9;   // smallest, largest and 7 between
const HALVINGS = 8;
const NUMBERS = ['length', 'angle', 'number', 'integer'];

const sig3 = (x) => (Number.isInteger(x) ? x : Number(x.toPrecision(3)));

/** The switches the family reads and the ones nothing reads. */
export function switchesOf(fam) {
  const used = [], unused = [];
  for (const p of fam.params) {
    if (isDriven(p) || !(p.kind === 'yesno' || p.choices)) continue;
    const reads = !!fam.script || usesOf(fam, p.key).length > 0;
    if (!reads) { unused.push(p.key); continue; }
    const values = p.choices ? p.choices.slice() : [0, 1];
    if (values.length > 1) used.push({ key: p.key, values });
  }
  return { used, unused };
}

/** The number parameters with a smallest or largest value; a missing end is the far value of any size. */
export function rangesOf(fam, sizes = []) {
  const out = [];
  for (const p of fam.params) {
    if (isDriven(p) || !NUMBERS.includes(p.kind) || (p.min === undefined && p.max === undefined)) continue;
    const seen = [Number(p.value), ...sizes.map((z) => Number(z.values?.[p.key])).filter(Number.isFinite)];
    const min = p.min !== undefined ? p.min : Math.min(p.max, ...seen), max = p.max !== undefined ? p.max : Math.max(p.min, ...seen);
    out.push({ param: p.key, kind: p.kind, min, max });
  }
  return out;
}
function steps(r) {
  const out = [];
  for (let i = 0; i < CHECK_STEPS; i++) {
    let v = i === CHECK_STEPS - 1 ? r.max : r.min + ((r.max - r.min) * i) / (CHECK_STEPS - 1);
    if (r.kind === 'integer') v = Math.round(v);
    if (!out.includes(v)) out.push(v);
  }
  return out;
}

/** A small repeatable random generator. */
function random(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
/** Rows of switch values in which every pair of values of two switches appears at least once (greedy, fixed seed). */
export function pairwiseRows(domains, seed = 1722) {
  if (!domains.length) return [[]];
  if (domains.length === 1) return domains[0].map((v) => [v]);
  const rnd = random(seed), need = new Set();
  const id = (i, a, j, b) => i + ':' + a + ':' + j + ':' + b;
  for (let i = 0; i < domains.length; i++) for (let j = i + 1; j < domains.length; j++) for (let a = 0; a < domains[i].length; a++) for (let b = 0; b < domains[j].length; b++) need.add(id(i, a, j, b));
  const rows = [];
  while (need.size) {
    let best = null, gain = 0;
    // the first uncovered pair is put into every candidate, so each row covers something
    const [fi, fa, fj, fb] = need.values().next().value.split(':').map(Number);
    for (let c = 0; c < 40; c++) {
      const row = domains.map((d) => Math.floor(rnd() * d.length));
      row[fi] = fa; row[fj] = fb;
      let g = 0;
      for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) if (need.has(id(i, row[i], j, row[j]))) g++;
      if (g > gain) { gain = g; best = row; }
    }
    for (let i = 0; i < best.length; i++) for (let j = i + 1; j < best.length; j++) need.delete(id(i, best[i], j, best[j]));
    rows.push(best);
  }
  return rows.map((r) => r.map((x, i) => domains[i][x]));
}

/** All switches off, all on, and each alone changed from all off. */
export function structuredRows(domains) {
  const off = domains.map((d) => d[0]), on = domains.map((d) => d[d.length - 1]);
  const rows = [off, on];
  domains.forEach((d, i) => { for (const v of d.slice(1)) { const r = off.slice(); r[i] = v; rows.push(r); } });
  const seen = new Set();
  return rows.filter((r) => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** The cases to run: { cases (possible), sampled, partial, list: [{ s, combo, variant }] }. */
export function planCases({ nSizes, switches, ranges, budget }) {
  const domains = switches.map((s) => s.values);
  const variants = [{ type: 'own', set: {} }];
  for (const r of ranges) for (const v of steps(r)) variants.push({ type: 'step', param: r.param, set: { [r.param]: v } });
  if (ranges.length > 1) for (const end of ['min', 'max']) variants.push({ type: 'all' + end, set: Object.fromEntries(ranges.map((r) => [r.param, r[end]])) });
  const combos = domains.reduce((n, d) => n * d.length, 1);
  const cases = nSizes * combos * variants.length;
  const comboOf = (row) => Object.fromEntries(switches.map((s, i) => [s.key, row[i]]));
  const list = [];
  if (cases <= budget) {
    const rows = domains.reduce((acc, d) => acc.flatMap((r) => d.map((v) => [...r, v])), [[]]);
    for (const row of rows) { const combo = comboOf(row); for (let s = 0; s < nSizes; s++) for (const variant of variants) list.push({ s, combo, variant }); }
    return { cases, sampled: false, partial: false, list };
  }
  const structured = structuredRows(domains), known = new Set(structured.map((r) => JSON.stringify(r)));
  const pairs = pairwiseRows(domains).filter((r) => !known.has(JSON.stringify(r)));
  const rows = [...structured, ...pairs], combosList = rows.map(comboOf), others = variants.slice(1);
  const coverTotal = rows.length * nSizes, rangeTotal = others.length ? others.length * rows.length * nSizes : 0;
  const rangeShare = Math.min(rangeTotal, Math.floor(budget / 4)), coverShare = Math.min(coverTotal, budget - rangeShare);
  outer: for (const combo of combosList) for (let s = 0; s < nSizes; s++) { if (list.length >= coverShare) break outer; list.push({ s, combo, variant: variants[0] }); }
  const covered = list.length;
  // the range steps: every combination and step once with the sizes taking turns, then again with the next size
  rounds: for (let r = 0; r < nSizes && others.length; r++) for (let c = 0; c < combosList.length; c++) for (const variant of others) {
    if (list.length >= budget) break rounds;
    list.push({ s: (r + c) % nSizes, combo: combosList[c], variant });
  }
  return { cases, sampled: true, partial: covered < coverTotal, list };
}

// ======================================================================================================== one case
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
/** Does a closed outline cross itself (two sides that are not neighbours cutting through each other)? */
export function selfCrosses(profile) {
  const pts = [];
  profile.forEach((p, i) => {
    pts.push([p[0], p[1]]);
    if (p[2]) for (const q of arcPoints(p, profile[(i + 1) % profile.length], p[2])) pts.push([q[0], q[1]]);
  });
  const flat = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
  const n = flat.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = flat[i], b = flat[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = flat[j], d = flat[(j + 1) % n];
      const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b);
      if (((d1 > 1e-6 && d2 < -1e-6) || (d1 < -1e-6 && d2 > 1e-6)) && ((d3 > 1e-6 && d4 < -1e-6) || (d3 < -1e-6 && d4 > 1e-6))) return true;
    }
  }
  return false;
}
function area(profile) {
  let a = 0;
  for (let i = 0; i < profile.length; i++) { const p = profile[i], q = profile[(i + 1) % profile.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}
/** The signed sizes of every drawn solid, as the recipe's expressions give them (the drawn solid has them put in order). */
function signsOf(fam, ev) {
  const out = new Map();
  if (fam.script) return out;
  const env = { ...ev.values };
  for (const p of ev.planes || []) env[p.name] = p.at;
  const num = (src) => { const p = parse(src, null, {}); if (!p.ok) return NaN; try { return evaluate(p.ast, env, {}); } catch (e) { return NaN; } };
  const put = (id, name, axis, v) => { if (Number.isFinite(v) && Math.abs(v) >= 0.01) out.set(id + '.' + axis, { name, sign: Math.sign(v) }); };
  for (const s of fam.solids) {
    const e = ev.solids.get(s.id) || ev.voids.get(s.id);
    if (!e || !e.visible) continue;
    const name = s.name || s.id;
    if (s.op === 'box') for (const a of ['x', 'y', 'z']) put(s.id, name, a, num(s[a + '1']) - num(s[a + '0']));
    else if (s.op === 'extrude' || s.op === 'revolve') {
      put(s.id, name, 'area', area(e.profile));
      if (s.op === 'extrude') put(s.id, name, 'depth', num(s.depth));
    }
  }
  return out;
}
/** Problems a drawn family has that evaluateFamily() does not refuse. */
function shapeProblems(fam, ev) {
  const out = [];
  for (const n of ev.notes || []) if (n.key === 'fam.sk.failed') out.push({ code: 'sk|' + (n.sketch || ''), key: n.key, fill: n.fill });
  for (const [id, s] of [...ev.solids, ...ev.voids]) {
    if ((s.op === 'extrude' || s.op === 'revolve') && s.visible && !s.thin && selfCrosses(s.profile)) out.push({ code: 'folds|' + (s.name || id), key: 'fam.err.folds', fill: { name: s.name || id } });
  }
  // a cut whose box holds all of the box it cuts leaves nothing
  for (const b of fam.booleans || []) {
    if (b.op !== 'difference') continue;
    const A = ev.solids.get(b.a), B = ev.solids.get(b.b);
    if (A?.box && B?.box && A.visible && B.visible && [0, 1, 2].every((i) => B.box[i] <= A.box[i] + 0.01 && B.box[i + 3] >= A.box[i + 3] - 0.01)) out.push({ code: 'nothing|' + b.id, key: 'fam.err.nothing', fill: { name: A.name || b.a } });
  }
  return out;
}

// ======================================================================================================== the check
const pause = () => new Promise((r) => setTimeout(r, 0));

export async function checkFamily(fam, ctx = {}, { sizes = null, budget = 0, progress = null, stop = null, build = null, builds = CHECK_BUILDS } = {}) {
  checkWords();
  const given = sizes || fam.sizes || [];
  const sz = given.length ? given.map((z) => ({ name: z.name || '', values: z.values || {} })) : [{ name: '', values: {} }];
  const limit = Math.max(1, Math.min(100000, Math.round(budget) || (fam.script ? CHECK_BUDGET_SCRIPT : CHECK_BUDGET)));
  const { used, unused } = switchesOf(fam), ranges = rangesOf(fam, sz);
  const plan = planCases({ nSizes: sz.length, switches: used, ranges, budget: limit });
  const report = { cases: plan.cases, ran: 0, budget: limit, sampled: plan.sampled, partial: plan.partial, stopped: false, built: 0, failures: [], ranges, unused };

  const valuesOf = (s, combo, set = {}) => ({ ...sz[s].values, ...combo, ...set });
  const comboKey = (combo) => used.map((u) => JSON.stringify(combo[u.key])).join(',');
  const evaluateAt = async (values) => {
    if (fam.script) {
      const b = await ensureBuilt(fam, values);
      if (!b.ok) return { problems: [{ code: b.error.key + '|' + (b.error.fill?.line || ''), key: b.error.key, fill: b.error.fill || {} }], signs: new Map() };
    }
    let ev;
    try { ev = evaluateFamily(fam, values, ctx); } catch (e) { return { problems: [{ code: 'fam.err.expr|', key: 'fam.err.expr', fill: { where: '', why: String(e.message || e) } }], signs: new Map() }; }
    if (!ev.ok) {
      const { key, fill = {} } = ev.error, name = fill.name || fill.where || '';
      return { problems: [{ code: (key === 'fam.err.flat' ? 'size|' + name : key + '|' + name), key, fill }], signs: new Map() };
    }
    return { problems: shapeProblems(fam, ev), signs: signsOf(fam, ev) };
  };

  // which way round each solid goes with the defaults: a size that turns it inside out (and could be the right way round) has no size
  const reference = (await evaluateAt({})).signs;
  const seenSign = new Map();   // switch setting + solid axis → the ways round seen
  const note = (ck, signs) => { for (const [k, v] of signs) { const id = ck + '|' + k; if (!seenSign.has(id)) seenSign.set(id, new Set()); seenSign.get(id).add(v.sign); if (!reference.has(k)) reference.set(k, v); } };
  const noted = new Set();
  const noteDefaults = async (combo) => { const ck = comboKey(combo); if (noted.has(ck)) return; noted.add(ck); note(ck, (await evaluateAt(combo)).signs); };
  const problemsOf = (ck, got) => {
    const out = got.problems.slice();
    for (const [k, v] of got.signs) {
      const ref = reference.get(k);
      if (ref && v.sign !== ref.sign && seenSign.get(ck + '|' + k)?.has(ref.sign)) out.push({ code: 'size|' + v.name, key: 'fam.err.flat', fill: { name: v.name } });
    }
    return out;
  };

  const results = [];
  const total = plan.list.length;
  let last = Date.now();
  const tick = async (force = false) => {
    if (!force && Date.now() - last < 60) return;
    progress?.(report.ran, total);
    await pause();
    last = Date.now();
  };
  for (const c of plan.list) {
    if (stop?.()) { report.stopped = true; break; }
    await noteDefaults(c.combo);
    const values = valuesOf(c.s, c.combo, c.variant.set), got = await evaluateAt(values), ck = comboKey(c.combo);
    note(ck, got.signs);
    results.push({ ...c, ck, got, values });
    report.ran++;
    await tick();
  }
  for (const r of results) r.problems = problemsOf(r.ck, r.got);

  // ---- lines: merged by error and parameter
  const lines = new Map();
  const add = ({ type, param = null, p, s, combo, lo, hi, values, found = 'formula' }) => {
    const id = [p.code, type === 'value' ? 'range' : type, param || ''].join('#');
    let line = lines.get(id);
    // two separate failing stretches of one parameter stay two lines
    for (let i = 2; line && lo !== undefined && (lo > line.hi || hi < line.lo); i++) line = lines.get(id + '#' + i) || (lines.set(id + '#' + i, null), null);
    if (!line) {
      line = { code: p.code, key: p.key, fill: p.fill, type, param, sizes: [], switches: { ...combo }, found, values };
      if (lo !== undefined) { line.lo = lo; line.hi = hi; }
      let at = id;
      for (let i = 2; lines.get(at); i++) at = id + '#' + i;
      lines.set(at, line);
    } else {
      if (lo !== undefined) { line.lo = Math.min(line.lo, lo); line.hi = Math.max(line.hi, hi); }
      for (const k of Object.keys(line.switches)) if (line.switches[k] !== combo[k]) delete line.switches[k];
    }
    const name = sz[s].name;
    if (!line.sizes.includes(name)) line.sizes.push(name);
  };

  // as the size is
  const own = new Map();
  for (const r of results) if (r.variant.type === 'own') {
    own.set(r.s + '|' + r.ck, new Set(r.problems.map((p) => p.code)));
    for (const p of r.problems) add({ type: 'own', p, s: r.s, combo: r.combo, values: r.values });
  }
  const ownCodes = async (s, combo) => {
    const id = s + '|' + comboKey(combo);
    if (!own.has(id)) own.set(id, new Set(problemsOf(comboKey(combo), await evaluateAt(valuesOf(s, combo))).map((p) => p.code)));
    return own.get(id);
  };

  // one ranged number at a time: the failing stretches, their edges found by halving
  const sweeps = new Map();
  for (const r of results) if (r.variant.type === 'step') {
    const id = r.s + '|' + r.ck + '|' + r.variant.param;
    if (!sweeps.has(id)) sweeps.set(id, { s: r.s, combo: r.combo, ck: r.ck, param: r.variant.param, samples: [] });
    sweeps.get(id).samples.push({ v: r.variant.set[r.variant.param], problems: r.problems, values: r.values });
  }
  const explained = new Set();   // size | switches | code already said by a number's range
  const edgeCache = new Map();
  for (const sw of sweeps.values()) {
    sw.samples.sort((a, b) => a.v - b.v);
    const codes = new Set(sw.samples.flatMap((x) => x.problems.map((p) => p.code)));
    if (!codes.size) continue;
    if (stop?.()) report.stopped = true;
    const range = ranges.find((r) => r.param === sw.param);
    for (const code of codes) {
      const fails = sw.samples.map((x) => x.problems.find((p) => p.code === code) || null);
      if (fails.every(Boolean) && (await ownCodes(sw.s, sw.combo)).has(code)) continue;   // this number is not what does it
      const edge = async (good, bad) => {
        const whole = range.kind === 'integer';
        for (let i = 0; i < (whole ? 40 : HALVINGS); i++) {
          if (whole && Math.abs(bad - good) <= 1) break;
          const mid = whole ? Math.round((good + bad) / 2) : (good + bad) / 2;
          const key = sw.s + '|' + sw.ck + '|' + sw.param + '|' + mid;
          if (!edgeCache.has(key)) edgeCache.set(key, new Set(problemsOf(sw.ck, await evaluateAt(valuesOf(sw.s, sw.combo, { [sw.param]: mid }))).map((p) => p.code)));
          if (edgeCache.get(key).has(code)) bad = mid; else good = mid;
          await tick();
        }
        return whole ? bad : sig3((good + bad) / 2);
      };
      for (let i = 0; i < fails.length; i++) {
        if (!fails[i]) continue;
        let j = i;
        while (j + 1 < fails.length && fails[j + 1]) j++;
        const lo = i > 0 ? await edge(sw.samples[i - 1].v, sw.samples[i].v) : sig3(sw.samples[i].v);
        const hi = j + 1 < fails.length ? await edge(sw.samples[j + 1].v, sw.samples[j].v) : sig3(sw.samples[j].v);
        const mid = sw.samples[i + Math.floor((j - i) / 2)];
        add({ type: lo === hi ? 'value' : 'range', param: sw.param, p: fails[i], s: sw.s, combo: sw.combo, lo, hi, values: mid.values });
        explained.add(sw.s + '|' + sw.ck + '|' + code);
        i = j;
      }
    }
  }
  // every ranged number at one end: said only when neither the size itself nor one number alone shows it
  for (const r of results) if (r.variant.type === 'allmin' || r.variant.type === 'allmax') {
    for (const p of r.problems) {
      if (explained.has(r.s + '|' + r.ck + '|' + p.code) || (await ownCodes(r.s, r.combo)).has(p.code)) continue;
      add({ type: r.variant.type, p, s: r.s, combo: r.combo, values: r.values });
    }
  }

  // ---- built in full: every size once (the switch settings taking turns), then round each failure, then more settings
  if (build && !report.stopped) {
    const rows = structuredRows(used.map((u) => u.values)).map((row) => Object.fromEntries(used.map((u, i) => [u.key, row[i]])));
    const queue = [], asked = new Set();
    const want = (s, combo, set = {}) => { const values = valuesOf(s, combo, set), id = JSON.stringify(values); if (!asked.has(id)) { asked.add(id); queue.push({ s, combo, values }); } };
    for (let s = 0; s < sz.length && s < builds; s++) want(s, rows[0]);
    for (const l of lines.values()) if (l) queue.push({ s: Math.max(0, sz.findIndex((z) => z.name === l.sizes[0])), combo: l.switches, values: l.values, near: true });
    for (const combo of rows) for (let s = 0; s < sz.length && queue.length < builds * 4; s++) want(s, combo);
    for (const q of queue) {
      if (report.built >= builds) break;
      if (stop?.()) { report.stopped = true; break; }
      await noteDefaults(q.combo);
      const got = await evaluateAt(q.values);
      if (problemsOf(comboKey(q.combo), got).length) continue;   // the formulas already say it fails
      const bad = await build(q.values);
      report.built++;
      if (bad) add({ type: 'own', p: { code: 'build|' + bad.key + '|' + (bad.fill?.name || bad.fill?.why || ''), key: bad.key, fill: bad.fill || {} }, s: q.s, combo: q.combo, values: q.values, found: 'build' });
      progress?.(report.ran, total, report.built);
      await pause();
    }
  }
  report.failures = [...lines.values()].filter(Boolean);
  for (const l of report.failures) l.text = lineText(l);
  progress?.(report.ran, total, report.built);
  return report;
}

/** The build() of checkFamily for one scratch engine: the real mesh of a size; empty or open is a failure. */
export function checkBuild(scratch, file) {
  return async (values) => {
    const read = readFamily(file), name = String(file?.name || '');
    const cuts = !!(read.family?.booleans || []).some((b) => b.op === 'difference');
    let made;
    try { made = await familySizeBodies(scratch, { file, values }); } catch (e) {
      if (cuts && (e.key === 'fam.export.empty' || e.key === 'fam.export.build')) return { key: 'fam.err.nothing', fill: { name } };
      return { key: e.key || 'fam.err.expr', fill: e.fill || { where: '', why: String(e.message || e) } };
    }
    if (!made.bodies.length || made.bodies.some((b) => !b.pos.length)) return { key: 'fam.err.nothing', fill: { name } };
    const open = familyShells(made.bodies).find((s) => !s.solid);
    return open ? { key: 'fam.err.open', fill: { name: open.name || name } } : null;
  };
}

/** One line of a report in words: { head, why, sizes, switches, found }. `num(v, kind)` writes a number in the person's units. */
export function lineText(line, { t = tr, num = null, kind = null, label = (k) => k } = {}) {
  checkWords();
  const fill = { ...(line.fill || {}) };
  if (typeof fill.why === 'string' && /^fam\.err\./.test(fill.why)) fill.why = t(fill.why, line.fill || {});
  const why = t(line.key, fill);
  const n = (v) => (num ? num(v, kind) : String(v));
  const head = t('fam.check.' + line.type, { why, param: line.param ? label(line.param) : '', lo: line.lo === undefined ? '' : n(line.lo), hi: line.hi === undefined ? '' : n(line.hi) });
  const sw = Object.entries(line.switches || {}).map(([k, v]) => label(k) + ' ' + (v === 1 ? t('fam.yes') : v === 0 ? t('fam.no') : v));
  const names = line.sizes.filter(Boolean);
  return [head, names.length ? t('fam.check.sizes', { list: names.join(', ') }) : '', sw.length ? t('fam.check.with', { list: sw.join(', ') }) : '', line.found === 'build' ? t('fam.check.build') : ''].filter(Boolean).join(' · ');
}

// ======================================================================================================== a model or a family file
const forTool = (name, r) => ({
  family: name, cases: r.cases, ran: r.ran, budget: r.budget, sampled: r.sampled, partial: r.partial, builtInFull: r.built, ok: !r.failures.length,
  ranges: r.ranges, unusedSwitches: r.unused,
  findings: r.failures.map((l) => ({ text: l.text, ...(l.param ? { parameter: l.param, from: l.lo, to: l.hi } : {}), sizes: l.sizes, switches: l.switches, checked: l.found === 'build' ? 'built in full' : 'by formula' })),
});
async function checkPicked(scratch, file, fam, name, { budget, wallThickness = 140 } = {}) {
  const deps = Array.isArray(file.uses) ? file.uses : [];
  const resolve = (k) => { const d = deps.find((u) => u.key === k); if (d) { const q = readFamily(d); return q.ok ? q.family : null; } return starterRecipe(k); };
  const sizes = (file.sizes || []).map((z) => ({ name: z.name, values: z.values }));
  return forTool(name, await checkFamily(fam, { wallThickness, resolve }, { sizes, budget, build: scratch ? checkBuild(scratch, { ...file, sizes: undefined }) : null }));
}
/** From an open model: `w` a ModelWriter with familyWriter; `family` a name or key (may be left out when there is one). */
export async function checkFromModel(scratch, w, { family, budget } = {}) {
  const f = pickFamily(exportableFamilies(w), family);
  const file = familyFile(w, f.key);
  const r = readFamily(file);
  return checkPicked(scratch, file, r.ok ? r.family : f.fam, file.name || f.name, { budget });
}
/** From the JSON of a family file (.ccfamily.json) or a library of them, for a run without a window. */
export async function checkFromFile(scratch, doc, { family, budget } = {}) {
  const f = pickFamily(familiesOfDocument(doc), family);
  return checkPicked(scratch, f.file, f.fam, f.name, { budget });
}
