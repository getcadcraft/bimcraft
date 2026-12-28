/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/pipe-stock.js — pipe stock lengths, the cutting plan and the purchasing list (suggestion s-3359). No DOM:
 * bin/test-bimcraft-pipe-stock.mjs runs it. Millimeters.
 *
 * Every straight pipe of the model's runs is a piece to cut. A straight length longer than the longest stock length is split into
 * pieces that can be bought, with a joint at each split. Pieces are cut first from the offcuts the person says are in the workshop,
 * then from new stock lengths (nest.js, one size and material at a time). NOTHING HERE IS A MANUFACTURER'S FIGURE: the starting
 * stock lengths, kerf and offcut limits are plain values the person changes, and they are kept in the model file
 * (CadCraft_MepPipeStock on the IfcProject). The model's geometry is never changed.
 *
 *   cleanSettings(raw) · defaultRow(mat) · readSettings(w) · saveSettings(settings) → op (one undo step)
 *   gather(w, runs, layouts) → { groups: [{ key, mat, cls, size, label, pieces, splits, fittings }] }   gatherModel(w) reads both
 *   planGroup(group, settings) · planStock(gathered, settings) → { groups, purchase, joints, fittings, totals, problems }
 *   purchaseRows(plan, words) · cutRows(plan, words) → tables (header row first) for CSV
 */
import { nestBars } from '../nest.js';
import { op } from '../model-ops.js';
import { ids } from '../ifc-util.js';
import { readRuns, planLayout, mepLayout, sectionOf, runVertices } from '../mep-model.js';
import { spoolPrefix } from './spools.js';

export const STOCK_PSET = 'CadCraft_MepPipeStock';
/** How a split straight length is joined. Welds are listed as welds, an integrated socket adds no part to buy, the rest are couplings. */
export const STOCK_JOINTS = ['buttweld', 'orbital', 'socketweld', 'solder', 'press', 'solvent', 'fusion', 'electrofusion', 'threaded', 'flanged', 'clamp', 'grooved', 'compression', 'socket', 'other'];
export const WELDED = ['buttweld', 'orbital'];
export const LIMITS = { lengths: 12, offcuts: 200, length: 1000000, rows: 400, pieces: 20000 };
export const GLOBALS = { kerf: 3, trim: 0, end: 0, keep: 500, min: 100 };
/** Starting values only, by material: the person sets what their supplier sells. */
const START = { steel: [6000, 'buttweld'], copper: [5000, 'solder'], pex: [50000, 'press'], pvc: [3000, 'solvent'], 'pvc-sold': [6000, 'solvent'], 'pvc-esg': [6000, 'solvent'], acr: [5000, 'solder'] };

export const groupKey = (mat, cls, size) => mat + '|' + (cls || '') + '|' + size;
export function defaultRow(mat, specJoint) {
  const d = START[mat] || [6000, STOCK_JOINTS.includes(specJoint) ? specJoint : 'other'];
  return { stock: [d[0]], joint: d[1], offcuts: [] };
}
const num = (v, d, lo, hi) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, Math.round(Number(v) * 10) / 10)) : d);
const lengths = (v, max) => (Array.isArray(v) ? v : []).map(Number).filter((x) => Number.isFinite(x) && x > 0 && x <= LIMITS.length).map((x) => Math.round(x * 10) / 10).slice(0, max);
/** Settings from untrusted data (the model file, the assistant): bounded, unknown things dropped. */
export function cleanSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = { kerf: num(r.kerf, GLOBALS.kerf, 0, 50), trim: num(r.trim, GLOBALS.trim, 0, 500), end: num(r.end, GLOBALS.end, -100, 200), keep: num(r.keep, GLOBALS.keep, 0, LIMITS.length), min: num(r.min, GLOBALS.min, 1, 2000), rows: {} };
  for (const [k, v] of Object.entries(r.rows && typeof r.rows === 'object' ? r.rows : {}).slice(0, LIMITS.rows)) {
    if (!v || typeof v !== 'object' || k.length > 120 || k === '__proto__') continue;
    const stock = [...new Set(lengths(v.stock, LIMITS.lengths))].sort((a, b) => a - b);
    out.rows[k] = { ...(stock.length ? { stock } : {}), ...(STOCK_JOINTS.includes(v.joint) ? { joint: v.joint } : {}), offcuts: lengths(v.offcuts, LIMITS.offcuts) };
  }
  return out;
}
export function rowFor(settings, g) {
  const d = defaultRow(g.mat, g.joint), r = settings.rows[g.key] || {};
  return { stock: r.stock?.length ? r.stock : d.stock, joint: r.joint || d.joint, offcuts: r.offcuts || [] };
}

const projectOf = (w) => { try { return ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null; } catch (e) { return null; } };
export function readSettings(w) {
  let raw = null;
  try { const id = projectOf(w); raw = id ? JSON.parse(String(w.readPset(id, STOCK_PSET)?.Settings || 'null')) : null; } catch (e) { raw = null; }
  return cleanSettings(raw);
}
export function saveSettings(settings) {
  const text = JSON.stringify(cleanSettings(settings));
  return op((w) => {
    const id = projectOf(w);
    if (!id) throw Object.assign(new Error('mep.spec.err.project'), { key: 'mep.spec.err.project' });
    w.upsertPset(id, STOCK_PSET, [['Settings', 'IFCTEXT', text]]);
    return { id, ids: [] };
  });
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/**
 * runs = readRuns(w); layouts = Map(run guid → parts, as planLayout gives them: parts[i] is the element run.parts[i]).
 * → one group per material, class and size, with its straight pieces, the joints the model already has between two straight
 * pieces (a spooled run's welds) and its fittings.
 */
export function gather(w, runs, layouts) {
  const groups = new Map(), seen = new Map(), names = new Map();
  const storeyName = (id) => { if (!names.has(id)) { let n = ''; try { n = String(w.api.GetLine(w.mid, id, false).Name?.value || ''); } catch (e) { n = ''; } names.set(id, n); } return names.get(id); };
  const guidOf = (id) => { try { return id === undefined ? '' : w.guidOf(id) || ''; } catch (e) { return ''; } };
  for (const r of runs) {
    if (r.kind !== 'pipe') continue;
    const sec = sectionOf(r), parts = layouts.get(r.guid) || [];
    if (!sec || !parts.length) continue;
    const key = groupKey(r.mat, r.cls, r.size);
    if (!groups.has(key)) groups.set(key, { key, mat: r.mat, cls: r.cls, size: r.size, label: sec.label, spec: sec.p?.spec || null, joint: null, pieces: [], splits: 0, fittings: new Map() });
    const g = groups.get(key), prefix = spoolPrefix(r);
    let prev = null;
    parts.forEach((p, i) => {
      if (p.kind === 'segment') {
        const length = dist(p.a, p.b);
        if (prev && dist(prev, p.a) < 0.5) g.splits++;
        prev = p.b;
        if (length < 0.5) return;
        const n = (seen.get(prefix) || 0) + 1;
        seen.set(prefix, n);
        g.pieces.push({ id: prefix + '-P' + String(n).padStart(2, '0'), length, run: r.guid, system: r.system, level: storeyName(r.storey), element: guidOf(r.parts?.[i]) });
        return;
      }
      prev = null;
      const f = p.kind === 'bend' ? { kind: 'bend', detail: sec.label + ' ' + Math.round(p.th * 180 / Math.PI) + '°' }
        : p.kind === 'tee' ? { kind: 'tee', detail: sec.label + ' × ' + (p.branchSec?.label || sec.label) + (p.branchSec2 ? ' × ' + p.branchSec2.label : '') }
          : p.kind === 'reducer' ? { kind: 'reducer', detail: p.from.label + ' × ' + p.to.label }
            : p.valve ? { kind: 'valve', detail: sec.label, valve: p.valve.kind } : null;
      if (!f) return;
      const fk = f.kind + '|' + f.detail + '|' + (f.valve || '');
      if (!g.fittings.has(fk)) g.fittings.set(fk, { ...f, qty: 0 });
      g.fittings.get(fk).qty++;
    });
  }
  return { groups: [...groups.values()].map((g) => ({ ...g, fittings: [...g.fittings.values()] })).sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true })) };
}
/** The whole model's pipe runs, laid out as regenMep writes them. specs: Map(spec id → joint) for a spec group's starting joint. */
export function gatherModel(w, specJoints = null) {
  const runs = readRuns(w), layouts = new Map();
  for (const st of new Set(runs.map((r) => r.storey))) {
    const list = runs.filter((r) => r.storey === st);
    let lay;
    try { lay = planLayout(list); } catch (e) { lay = mepLayout(list.map((r) => ({ ...r, sec: sectionOf(r), verts: runVertices(r) }))); }
    for (const r of list) layouts.set(r.guid, lay.runs.get(r.guid)?.parts || []);
  }
  const out = gather(w, runs, layouts);
  for (const g of out.groups) g.joint = specJoints?.get(g.spec) || null;
  return out;
}

/** A straight length into what can be bought: full pieces and the rest, never a rest shorter than min. */
export function splitLength(length, maxPiece, min) {
  if (length <= maxPiece + 0.05) return [length];
  const n = Math.ceil((length - 0.05) / maxPiece), out = new Array(n - 1).fill(maxPiece);
  let rest = length - maxPiece * (n - 1);
  const floor = Math.min(min, maxPiece / 2);
  if (rest < floor) { out[out.length - 1] -= floor - rest; rest = floor; }
  out.push(rest);
  return out;
}

export function planGroup(g, settings) {
  const row = rowFor(settings, g), { kerf, trim, end, keep, min } = settings;
  const longest = Math.max(...row.stock);
  const maxPiece = longest - trim - 2 * end;
  const res = { ...g, row, maxPiece, bars: [], joints: g.splits, cutPieces: [], installed: g.pieces.reduce((s, p) => s + p.length, 0), problem: null };
  if (!(maxPiece > min)) { res.problem = 'short'; return res; }
  for (const p of g.pieces) {
    const parts = splitLength(p.length, maxPiece, min);
    res.joints += parts.length - 1;
    let at = 0;
    parts.forEach((len, i) => {
      res.cutPieces.push({ ...p, id: parts.length > 1 ? p.id + '.' + (i + 1) : p.id, model: len, from: at, cut: Math.round(Math.max(1, len + 2 * end) * 10) / 10 });
      at += len;
    });
    if (res.cutPieces.length > LIMITS.pieces) { res.problem = 'many'; res.cutPieces = []; return res; }
  }
  // the workshop's offcuts first: each piece, longest first, into the offcut that is left with the least
  const offs = row.offcuts.map((stock) => ({ stock, source: 'offcut', cuts: [], used: 0 }));
  const rest = [];
  for (const piece of [...res.cutPieces].sort((a, b) => b.cut - a.cut || a.id.localeCompare(b.id, 'en', { numeric: true }))) {
    const left = (b) => b.stock - trim - b.used - kerf * b.cuts.length - piece.cut;
    const fit = offs.filter((b) => left(b) >= -0.05).sort((a, b) => left(a) - left(b))[0];
    if (fit) { fit.cuts.push(piece); fit.used += piece.cut; } else rest.push(piece);
  }
  const taken = offs.filter((b) => b.cuts.length);
  for (const b of taken) { b.drop = Math.max(0, Math.round((b.stock - trim - b.used - kerf * b.cuts.length) * 10) / 10); }
  // then new stock: nest.js, tried with each longest length allowed, and the one that buys the least is kept
  let best = null;
  if (rest.length) {
    const need = Math.max(...rest.map((p) => p.cut)) + trim;
    const pieces = rest.map((p, i) => ({ mark: String(i), profile: g.key, material: '', length: p.cut, count: 1 }));
    for (const cap of row.stock.filter((L) => L >= need - 0.05)) {
      const r = nestBars(pieces, { stock: row.stock.filter((L) => L <= cap), kerf, trim, keep }).groups[0];
      if (r && !r.tooLong.length && (!best || r.bought < best.bought - 0.05 || (Math.abs(r.bought - best.bought) < 0.05 && r.bars.length < best.bars.length))) best = r;
    }
    if (!best) { res.problem = 'short'; return res; }
  }
  const fresh = (best?.bars || []).map((b) => ({ stock: b.stock, source: 'new', cuts: b.cuts.map((c) => rest[Number(c.mark)]), used: b.used, drop: b.drop }));
  res.bars = [...taken, ...fresh];
  for (const b of res.bars) b.reusable = b.drop >= keep && b.drop > 0;
  return res;
}

export function planStock(gathered, settings) {
  const s = cleanSettings(settings);
  const groups = gathered.groups.map((g) => planGroup(g, s));
  let n = 0;
  const purchase = [], joints = [], fittings = [], problems = [];
  for (const g of groups) {
    const id = { key: g.key, mat: g.mat, cls: g.cls, size: g.size, label: g.label };
    if (g.problem) problems.push({ ...id, problem: g.problem });
    for (const b of g.bars) b.id = 'S' + String(++n).padStart(3, '0');
    const buy = new Map();
    for (const b of g.bars) if (b.source === 'new') buy.set(b.stock, (buy.get(b.stock) || 0) + 1);
    for (const [stock, qty] of [...buy].sort((a, b) => b[0] - a[0])) purchase.push({ ...id, stock, qty });
    if (g.joints && !g.problem) joints.push({ ...id, joint: g.row.joint, qty: g.joints, buy: !WELDED.includes(g.row.joint) && g.row.joint !== 'socket' });
    for (const f of g.fittings) fittings.push({ ...id, ...f });
  }
  const bars = groups.flatMap((g) => g.bars), sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
  const totals = {
    installed: sum(groups, (g) => g.installed), pieces: sum(groups, (g) => g.cutPieces.length), joints: sum(joints, (j) => j.qty),
    newBars: bars.filter((b) => b.source === 'new').length, bought: sum(bars.filter((b) => b.source === 'new'), (b) => b.stock),
    offcutsUsed: bars.filter((b) => b.source === 'offcut').length, reusable: sum(bars.filter((b) => b.reusable), (b) => b.drop), waste: sum(bars.filter((b) => !b.reusable), (b) => b.stock - b.used),
  };
  return { settings: s, groups, purchase, joints, fittings, totals, problems };
}

const r1 = (v) => Math.round(v * 10) / 10;
/**
 * words = { col(key), material(group), joint(key), item(kind), valve(key), source(key), system(key), yes, no } — the person's language
 * from the panel, plain English from the assistant.
 */
export function purchaseRows(plan, words) {
  const rows = [['item', 'material', 'size', 'detail', 'length', 'qty'].map(words.col)];
  for (const p of plan.purchase) rows.push([words.item('pipe'), words.material(p), p.label, '', p.stock, p.qty]);
  for (const j of plan.joints) if (j.buy) rows.push([words.item('coupling'), words.material(j), j.label, words.joint(j.joint), '', j.qty]);
  for (const f of plan.fittings) rows.push([words.item(f.kind), words.material(f), f.detail, f.valve ? words.valve(f.valve) : '', '', f.qty]);
  return rows;
}
export function cutRows(plan, words) {
  const rows = [['stock', 'source', 'material', 'size', 'stocklength', 'seq', 'piece', 'cut', 'model', 'from', 'joint', 'system', 'level', 'run', 'element', 'drop', 'reusable'].map(words.col)];
  for (const g of plan.groups) for (const b of g.bars) b.cuts.forEach((c, i) => rows.push([b.id, words.source(b.source), words.material(g), g.label, b.stock, i + 1, c.id, c.cut, r1(c.model), r1(c.from), words.joint(g.row.joint), words.system(c.system), c.level, c.run, c.element, i === b.cuts.length - 1 ? b.drop : '', i === b.cuts.length - 1 ? (b.reusable ? words.yes : words.no) : '']));
  return rows;
}
