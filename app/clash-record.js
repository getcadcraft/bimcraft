/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: saved field names and the line written into BCF text; the panel words come through the t() passed in. */
/**
 * clash-record.js: what one clash run covered (MW.441). No DOM, no model code: bin/test-bimcraft.mjs --clash-sets runs it in Node.
 * Kept as `record` on the saved clash result (clash-results.js), so it travels with the file; clash-record-ui.js is the strip.
 *
 *   rulesOf(ruleSet | null, { tol, joined })      → [{ kind: 'hard' | 'clearance' | 'joined' | 'system' | 'host' | 'touching' | 'touch', tol? }]   touch = faces that only touch were listed
 *   buildRecord(input)                            → { record, keys }   keys[reason] = the viewer keys left out (this session only)
 *     input: { at, who, ms, files: [{ name, size, mod, linked }], ruleSet, rules, checks: [{ a: { def, keys }, b: { def, keys } }],
 *              universe: [key], noShape: [{ key, guid, name }], drawn: Set(key), joined: [[k, k]], dropped: [{ a, b, why }],
 *              levelOf(key), guidOf(key), tested, found, approved }
 *   diffRecords(prev, next)                       → [{ code, … }]   what changed from the run before that is worth reading
 *   cleanRecord(x) · describeRecord(record, t)    → { summary, sections: [{ id, title, lines: [{ text, reason? }] }] }
 *   recordCsv(record, t) → text · runLine(record) → the line an issue made from the result carries
 */
import { csvCell } from './util.js';

export const REASONS = ['neither', 'nogeom', 'joined', 'system', 'host', 'touching'];
const PAIR_REASONS = new Set(['joined', 'system', 'host', 'touching']);
export const RULE_KINDS = ['hard', 'clearance', 'joined', 'system', 'host', 'touching', 'touch'];
export const DROP = 0.1;   // a set that lost more than a tenth of its elements is pointed out
const CAP = { ids: 500, names: 50, levels: 100, files: 63, checks: 60, diff: 60 };

const str = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : 0);
const uniq = (list) => [...new Set(list)];

export function rulesOf(set, { tol = 0, joined = true, touch = false } = {}) {
  if (!set) return [{ kind: 'hard', tol: num(tol) }, ...(joined ? [{ kind: 'joined' }] : []), ...(touch ? [{ kind: 'touch' }] : [])];
  const ig = set.ignore || {};
  return [{ kind: 'hard', tol: num(set.tolerance) }, ...(set.clearance > 0 ? [{ kind: 'clearance', tol: num(set.clearance) }] : []),
    ...(ig.joined !== false ? [{ kind: 'joined' }] : []), ...(ig.sameSystem ? [{ kind: 'system' }] : []), ...(ig.sameHost ? [{ kind: 'host' }] : []),
    ...(ig.touching > 0 ? [{ kind: 'touching', tol: num(ig.touching) }] : []), ...(set.touching === 'warn' ? [{ kind: 'touch' }] : [])];
}

export function buildRecord(input) {
  const { checks = [], universe = [], noShape = [], drawn = new Set(), joined = [], dropped = [], levelOf = () => '', guidOf = () => null } = input;
  const side = (s) => uniq(checks.flatMap((c) => c[s].keys));
  const A = side('a'), B = side('b'), inSets = new Set([...A, ...B]);
  const keys = { neither: universe.filter((k) => !inSets.has(k)), nogeom: uniq([...[...inSets].filter((k) => !drawn.has(k)), ...noShape.map((e) => e.key)]) };
  const pairs = {};
  for (const r of PAIR_REASONS) pairs[r] = new Set();
  const note = (why, a, b) => { pairs[why]?.add(a < b ? a + '|' + b : b + '|' + a); };
  for (const c of checks) {
    const a = new Set(c.a.keys), b = new Set(c.b.keys);
    for (const [x, y] of joined) if ((a.has(x) && b.has(y)) || (a.has(y) && b.has(x))) note('joined', x, y);
  }
  for (const d of dropped) note(d.why, d.a, d.b);
  for (const r of PAIR_REASONS) keys[r] = uniq([...pairs[r]].flatMap((p) => p.split('|').map(Number)));

  const named = new Map(noShape.map((e) => [e.key, e]));
  const out = {};
  for (const r of REASONS) {
    const ks = keys[r];
    if (!ks.length) continue;
    out[r] = { n: ks.length, ids: ks.map((k) => named.get(k)?.guid || guidOf(k)).filter(Boolean).slice(0, CAP.ids) };
    if (PAIR_REASONS.has(r)) out[r].pairs = pairs[r].size;
    if (r === 'nogeom') out[r].names = ks.map((k) => named.get(k)?.name).filter(Boolean).slice(0, CAP.names);
  }

  const byLevel = new Map();
  for (const k of inSets) { if (!drawn.has(k)) continue; const l = String(levelOf(k) || ''); byLevel.set(l, (byLevel.get(l) || 0) + 1); }
  const record = {
    v: 1, at: input.at, who: input.who || '', ms: Math.max(0, Math.round(num(input.ms))), ruleSet: input.ruleSet || '', rules: input.rules || [],
    files: input.files || [], a: A.length, b: B.length,
    checks: checks.map((c) => ({ a: { ...c.a.def, n: c.a.keys.length }, b: { ...c.b.def, n: c.b.keys.length } })),
    levels: [...byLevel].map(([name, n]) => ({ name, n })).sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true })),
    out, tested: num(input.tested), found: num(input.found), approved: num(input.approved), diff: [],
  };
  return { record: cleanRecord(record), keys };
}

const defKey = (d) => JSON.stringify([d.value, d.mode || '', d.rules || []]);
export function diffRecords(prev, next) {
  if (!prev || !next) return [];
  const out = [];
  for (const s of ['a', 'b']) {
    if (next[s] < prev[s] * (1 - DROP)) out.push({ code: 'set', side: s, from: prev[s], to: next[s] });
    const defs = (r) => uniq(r.checks.map((c) => defKey(c[s]))).sort().join();
    if (defs(prev) !== defs(next)) out.push({ code: 'def', side: s });
  }
  const was = new Map(prev.rules.map((r) => [r.kind, r])), now = new Map(next.rules.map((r) => [r.kind, r]));
  for (const [kind, r] of now) {
    const o = was.get(kind);
    if (!o) out.push({ code: 'rule.added', kind, ...(r.tol === undefined ? {} : { to: r.tol }) });
    else if ((o.tol ?? null) !== (r.tol ?? null)) out.push({ code: 'rule.tol', kind, from: o.tol ?? 0, to: r.tol ?? 0 });
  }
  for (const [kind, r] of was) if (!now.has(kind)) out.push({ code: 'rule.removed', kind, ...(r.tol === undefined ? {} : { to: r.tol }) });
  const files = new Map(prev.files.map((f) => [f.name, f])), seen = new Set();
  for (const f of next.files) {
    const o = files.get(f.name);
    seen.add(f.name);
    if (!o) out.push({ code: 'file.added', name: f.name });
    else if (o.size !== f.size || o.mod !== f.mod) out.push({ code: 'file.changed', name: f.name });
  }
  for (const f of prev.files) if (!seen.has(f.name)) out.push({ code: 'file.removed', name: f.name });
  return out.slice(0, CAP.diff);
}

const cleanDef = (d) => {
  const x = d && typeof d === 'object' ? d : {};
  const o = { value: str(x.value, 120), n: num(x.n) };
  if (x.label) o.label = str(x.label, 200);
  if (Array.isArray(x.rules)) { o.mode = x.mode === 'any' ? 'any' : 'all'; o.rules = x.rules.slice(0, 20).map((r) => ({ field: str(r?.field, 300), op: str(r?.op, 20), value: str(String(r?.value ?? ''), 300) })); }
  return o;
};
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
export function cleanRecord(x) {
  if (!x || typeof x !== 'object' || typeof x.at !== 'string') return null;
  const out = {};
  for (const r of REASONS) {
    const o = x.out?.[r];
    if (!o || typeof o !== 'object') continue;
    out[r] = { n: num(o.n), ids: list(o.ids, CAP.ids).filter((i) => typeof i === 'string').map((i) => i.slice(0, 60)) };
    if (PAIR_REASONS.has(r)) out[r].pairs = num(o.pairs);
    if (r === 'nogeom') out[r].names = list(o.names, CAP.names).map((n) => str(n));
  }
  return {
    v: 1, at: str(x.at, 40), who: str(x.who, 120), ms: num(x.ms), ruleSet: str(x.ruleSet, 120),
    rules: list(x.rules, RULE_KINDS.length).filter((r) => RULE_KINDS.includes(r?.kind)).map((r) => (r.tol === undefined ? { kind: r.kind } : { kind: r.kind, tol: num(r.tol) })),
    files: list(x.files, CAP.files).map((f) => ({ name: str(f?.name, 260), size: num(f?.size), mod: str(f?.mod, 40), linked: f?.linked === true })),
    a: num(x.a), b: num(x.b), checks: list(x.checks, CAP.checks).map((c) => ({ a: cleanDef(c?.a), b: cleanDef(c?.b) })),
    levels: list(x.levels, CAP.levels).map((l) => ({ name: str(l?.name, 120), n: num(l?.n) })), out,
    tested: num(x.tested), found: num(x.found), approved: num(x.approved),
    diff: list(x.diff, CAP.diff).filter((d) => typeof d?.code === 'string').map((d) => ({ code: str(d.code, 20), ...(d.side ? { side: d.side === 'b' ? 'b' : 'a' } : {}), ...(d.kind ? { kind: str(d.kind, 20) } : {}),
      ...(d.name ? { name: str(d.name, 260) } : {}), ...(typeof d.from === 'number' ? { from: num(d.from) } : {}), ...(typeof d.to === 'number' ? { to: num(d.to) } : {}) })),
  };
}

export const leftOut = (rec) => (rec.out.neither?.n || 0) + (rec.out.nogeom?.n || 0);
const when = (at) => at.replace('T', ' ').slice(0, 16) + ' UTC';

/** The words of one set as it was defined. */
function setWords(d, t) {
  const v = d.value;
  if (v === 'pick') return t('clash.rec.set.pick');
  if (v === 'all') return t('clash.src.all');
  if (v.startsWith('cls:')) return t('clash.rec.set.class', { cls: v.slice(4).replace(/^Ifc/, '') });
  if (v.startsWith('set:')) {
    const name = t('clash.src.set', { name: v.slice(4) });
    return d.rules?.length ? name + ' (' + d.rules.map((r) => [r.field.replace(/^[a-z]:/, ''), t('find.op.' + r.op), r.value].filter(Boolean).join(' ')).join(d.mode === 'any' ? ' ' + t('clash.rec.or') + ' ' : ' ' + t('clash.rec.and') + ' ') + ')' : name;
  }
  return d.label || v;
}
const ruleWords = (r, t) => t('clash.rec.rule.' + r.kind, { v: r.tol ?? 0 });
function diffWords(d, rec, t) {
  const side = d.side ? d.side.toUpperCase() : '';
  if (d.code === 'set') return t('clash.rec.diff.set', { side, from: d.from, to: d.to });
  if (d.code === 'def') return t('clash.rec.diff.def', { side, what: uniq(rec.checks.map((c) => setWords(c[d.side], t))).join(', ') });
  if (d.code === 'rule.tol') return t('clash.rec.diff.tol', { rule: ruleWords({ kind: d.kind, tol: d.to }, t), from: d.from });
  if (d.code === 'rule.added') return t('clash.rec.diff.ruleadded', { rule: ruleWords({ kind: d.kind, tol: d.to }, t) });
  if (d.code === 'rule.removed') return t('clash.rec.diff.ruleremoved', { rule: ruleWords({ kind: d.kind, tol: d.to }, t) });
  return t('clash.rec.diff.' + d.code.replace('.', ''), { name: d.name });
}

export function describeRecord(rec, t) {
  const n = (v) => v.toLocaleString();
  const summary = t('clash.rec.summary', { a: n(rec.a), b: n(rec.b), rules: t('clash.rec.rules.n', { n: rec.rules.length }), out: n(leftOut(rec)) });
  const line = (text, reason) => (reason ? { text, reason } : { text });
  const sections = [];
  const add = (id, lines) => { if (lines.length) sections.push({ id, title: t('clash.rec.h.' + id), lines }); };
  add('diff', rec.diff.map((d) => line(diffWords(d, rec, t))));
  add('run', [line(t('clash.rec.when', { when: when(rec.at) })), line(t('clash.rec.who', { who: rec.who || t('clash.rec.noname') })), line(t('clash.rec.took', { s: (rec.ms / 1000).toFixed(1) }))]);
  add('files', rec.files.map((f) => line(t('clash.rec.file', { name: f.name, size: n(f.size), mod: f.mod ? when(f.mod) : t('clash.rec.unknown') }) + (f.linked ? ' ' + t('clash.rec.linked') : ''))));
  add('sets', rec.checks.flatMap((c) => [line(t('clash.rec.seta', { what: setWords(c.a, t), n: n(c.a.n) })), line(t('clash.rec.setb', { what: setWords(c.b, t), n: n(c.b.n) }))]));
  add('rules', [line(t('clash.rec.ruleset', { name: rec.ruleSet || t('clash.rec.noruleset') })), ...rec.rules.map((r) => line(ruleWords(r, t)))]);
  add('levels', rec.levels.map((l) => line(t('clash.rec.level', { name: l.name || t('clash.rec.nolevel'), n: n(l.n) }))));
  add('out', REASONS.filter((r) => rec.out[r]).map((r) => {
    const o = rec.out[r];
    const text = PAIR_REASONS.has(r) ? t('clash.rec.out.' + r, { pairs: n(o.pairs), n: n(o.n) }) : t('clash.rec.out.' + r, { n: n(o.n) });
    return line(o.names?.length ? text + ': ' + o.names.join(', ') : text, r);
  }));
  add('result', [line(t('clash.rec.tested', { n: n(rec.tested) })), line(t('clash.rec.foundn', { n: n(rec.found) })), line(t('clash.rec.approved', { n: n(rec.approved) }))]);
  return { summary, sections };
}

export function recordCsv(rec, t) {
  const { summary, sections } = describeRecord(rec, t);
  const rows = [[t('clash.rec.title'), summary], ...sections.flatMap((s) => s.lines.map((l) => [s.title, l.text]))];
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Written into an issue's description (BCF text, English like the rest of it). */
export const runLine = (rec) => (rec?.at ? 'Check run ' + when(rec.at) + (rec.ruleSet ? ', rule set ' + rec.ruleSet : '') + ': the record of what was checked is with the clash results.' : '');
