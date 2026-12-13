/* SPDX-License-Identifier: Apache-2.0 */
/**
 * variables.js — the model's variables: sizes with a name, used in typed lengths (`=width/2`). No DOM, no units of its
 * own: the caller hands in `atom` (how one length is read) and `plain` (what a bare number is worth as a length).
 *
 *   A list [{name, text}] kept with the model (the file's optional `variables` key). `text` is what was typed: a length,
 *   a number, or a calculation that may use other variables.
 *
 *   evalAll(vars, atom, {plain}) → {values: Map key → {value, unit (0 a number | 1 a length)}, errors: Map key → error}
 *        error = {code: 'loop', chain} | {code: 'name', text} | {code: 'broken', text} | {code (lencalc's), pos, text}
 *   lookupOf(vars, atom, {plain}) → name(id) → {value, unit} | {broken: true} | null, with name.names (as written)
 *   cleanVariables(raw) → a checked list (a file is untrusted)
 *   addVariable / setText / renameVariable / removeVariable / importRows (vars, …, ctx) → {ok, vars} | {ok: false, …};
 *        ctx = {atom, plain, isUnit(name)}
 *   closest(name, names) → the nearest spelling or null · usedIn(text, vars) → keys named in the text
 *   toCsv(vars) · parseCsv(text) → [{name, text}]
 */
import { calc, namesIn } from './lencalc.js';

export const MAX_VARIABLES = 2000;
export const MAX_NAME = 64;
export const MAX_TEXT = 500;
const NAME = /^[\p{L}_][\p{L}\p{M}\p{N}_]*$/u;

/** How two names are compared: Unicode-normalized, without case. */
export const nameKey = (s) => String(s ?? '').normalize('NFC').toLowerCase().normalize('NFC');
const cleanName = (s) => String(s ?? '').normalize('NFC').trim();
const cleanText = (s) => String(s ?? '').replace(/[\u0000-\u001F\u007F]+/g, ' ').trim().replace(/^=\s*/, '').slice(0, MAX_TEXT);

/** → null when the name can be used, else 'empty' | 'chars' | 'long' | 'unit' (it reads as a unit, a number or a function). */
export function nameProblem(name, isUnit = () => false) {
  const n = cleanName(name);
  if (!n) return 'empty';
  if (n.length > MAX_NAME) return 'long';
  if (!NAME.test(n)) return 'chars';
  return isUnit(n) ? 'unit' : null;
}

export function cleanVariables(raw) {
  const out = [], seen = new Set();
  for (const v of Array.isArray(raw) ? raw.slice(0, MAX_VARIABLES) : []) {
    if (!v || typeof v.name !== 'string' || typeof v.text !== 'string') continue;
    const name = cleanName(v.name), key = nameKey(name);
    if (nameProblem(name) || seen.has(key)) continue;
    seen.add(key);
    out.push({ name, text: cleanText(v.text) });
  }
  return out;
}

export function evalAll(vars, atom, { plain = 1 } = {}) {
  const byKey = new Map(vars.map((v) => [nameKey(v.name), v]));
  const deps = new Map([...byKey].map(([k, v]) => [k, [...new Set(namesIn(v.text).map(nameKey))]]));
  const values = new Map(), errors = new Map();
  const state = new Map();   // 1 on the path, 2 done
  const finish = (key) => {
    if (errors.has(key)) return;   // already found to be in a loop
    let missing = null, broken = null;
    const r = calc(byKey.get(key).text, atom, {
      plain,
      name: (id) => {
        const k = nameKey(id), got = values.get(k);
        if (got) return got;
        if (byKey.has(k)) { broken ??= byKey.get(k).name; return { broken: true }; }
        missing ??= id;
        return null;
      },
    });
    if (r.ok) values.set(key, { value: r.unit ? r.value : r.number, unit: r.unit });
    else if (missing !== null) errors.set(key, { code: 'name', text: missing });
    else if (broken !== null) errors.set(key, { code: 'broken', text: broken });
    else errors.set(key, { code: r.code, pos: r.pos, text: r.text });
  };
  // dependencies first, on a stack of our own (a long chain of variables must not overflow)
  for (const start of byKey.keys()) {
    if (state.get(start) === 2) continue;
    const stack = [{ key: start, i: 0 }];
    state.set(start, 1);
    while (stack.length) {
      const top = stack[stack.length - 1], list = deps.get(top.key);
      if (top.i < list.length) {
        const d = list[top.i++];
        if (!byKey.has(d) || state.get(d) === 2) continue;
        if (state.get(d) === 1) {
          const loop = stack.slice(stack.findIndex((s) => s.key === d)).map((s) => s.key);
          for (const k of loop) errors.set(k, { code: 'loop', chain: [...loop, loop[0]].map((x) => byKey.get(x).name) });
          continue;
        }
        state.set(d, 1);
        stack.push({ key: d, i: 0 });
        continue;
      }
      stack.pop();
      state.set(top.key, 2);
      finish(top.key);
    }
  }
  return { values, errors };
}

export function lookupOf(vars, atom, opt) {
  const { values, errors } = evalAll(vars, atom, opt);
  const name = (id) => { const k = nameKey(id); return values.get(k) || (errors.has(k) ? { broken: true } : null); };
  name.names = vars.map((v) => v.name);
  return name;
}

/** Edit distance with a swap of two neighbors counted once (widht → width is 1). */
function distance(a, b) {
  const x = [...a], y = [...b];
  let before = null, prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const row = [i];
    for (let j = 1; j <= y.length; j++) {
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
      if (before && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) d = Math.min(d, before[j - 2] + 1);
      row.push(d);
    }
    before = prev; prev = row;
  }
  return prev[y.length];
}
export function closest(name, names) {
  const k = nameKey(name);
  if (k.length > MAX_NAME) return null;
  let best = null, at = Math.max(1, Math.floor([...k].length / 3)) + 1;
  for (const n of names) {
    const d = distance(k, nameKey(n));
    if (d < at && d < [...k].length) { best = n; at = d; }
  }
  return best;
}

export function usedIn(text, vars) {
  const have = new Set(vars.map((v) => nameKey(v.name)));
  const out = new Set();
  for (const part of String(text ?? '').split(/[,;[\]<>]/)) for (const n of namesIn(part)) if (have.has(nameKey(n))) out.add(nameKey(n));
  return [...out];
}

const check = (vars, key, ctx) => {
  const err = evalAll(vars, ctx.atom, { plain: ctx.plain }).errors.get(key);
  return err ? { ok: false, ...err } : { ok: true, vars };
};
const find = (vars, name) => vars.findIndex((v) => nameKey(v.name) === nameKey(name));

export function addVariable(vars, name, text, ctx) {
  const n = cleanName(name), bad = nameProblem(n, ctx.isUnit);
  if (bad) return { ok: false, code: 'badname_' + bad, text: n };
  if (find(vars, n) >= 0) return { ok: false, code: 'exists', text: n };
  if (vars.length >= MAX_VARIABLES) return { ok: false, code: 'full', text: n };
  const v = cleanText(text);
  if (!v) return { ok: false, code: 'novalue', text: n };
  return check([...vars, { name: n, text: v }], nameKey(n), ctx);
}

export function setText(vars, name, text, ctx) {
  const i = find(vars, name);
  if (i < 0) return { ok: false, code: 'name', text: name };
  const v = cleanText(text);
  if (!v) return { ok: false, code: 'novalue', text: vars[i].name };
  return check(vars.map((x, j) => (j === i ? { name: x.name, text: v } : x)), nameKey(name), ctx);
}

/** A value's text with every use of the variable `from` written as `to`. */
function rewrite(text, from, to) {
  return text.replace(/(?<![\p{L}\p{M}\p{N}_.])[\p{L}_][\p{L}\p{M}\p{N}_]*/gu, (w, at, all) =>
    (nameKey(w) === from && !/^\s*\(/.test(all.slice(at + w.length)) && !/\d\s+$/.test(all.slice(0, at)) ? to : w));
}

export function renameVariable(vars, name, to, ctx) {
  const i = find(vars, name);
  if (i < 0) return { ok: false, code: 'name', text: name };
  const n = cleanName(to), bad = nameProblem(n, ctx.isUnit);
  if (bad) return { ok: false, code: 'badname_' + bad, text: n };
  const j = find(vars, n);
  if (j >= 0 && j !== i) return { ok: false, code: 'exists', text: n };
  const from = nameKey(vars[i].name);
  return { ok: true, vars: vars.map((v, k) => ({ name: k === i ? n : v.name, text: rewrite(v.text, from, n).slice(0, MAX_TEXT) })) };
}

export function removeVariable(vars, name) {
  const key = nameKey(name);
  return { ok: true, vars: vars.filter((v) => nameKey(v.name) !== key) };
}

/**
 * Rows from a table: new names are added, known ones get the new value. Rows may name each other in any order; a row that
 * cannot be worked out is left out (a known variable keeps its old value). → {vars, added, changed, skipped: [{name, …}]}
 */
export function importRows(vars, rows, ctx) {
  let next = vars.map((v) => ({ ...v }));
  const old = new Map(vars.map((v) => [nameKey(v.name), v.text]));
  const touched = new Map(), skipped = [];
  for (const r of rows) {
    const n = cleanName(r.name), text = cleanText(r.text), bad = nameProblem(n, ctx.isUnit);
    if (bad) { skipped.push({ name: n, code: 'badname_' + bad, text: n }); continue; }
    if (!text) { skipped.push({ name: n, code: 'novalue', text: n }); continue; }
    const i = find(next, n);
    if (i >= 0) next[i] = { name: next[i].name, text };
    else if (next.length < MAX_VARIABLES) next.push({ name: n, text });
    else { skipped.push({ name: n, code: 'full', text: n }); continue; }
    touched.set(nameKey(n), n);
  }
  for (;;) {
    const { errors } = evalAll(next, ctx.atom, { plain: ctx.plain });
    // the pasted row at fault goes first; one that only waits for it may then work
    const keys = [...touched.keys()].filter((k) => errors.has(k));
    const key = keys.find((k) => errors.get(k).code !== 'broken') ?? keys[0];
    if (key === undefined) break;
    skipped.push({ name: touched.get(key), ...errors.get(key) });
    next = old.has(key) ? next.map((v) => (nameKey(v.name) === key ? { name: v.name, text: old.get(key) } : v)) : next.filter((v) => nameKey(v.name) !== key);
    touched.delete(key);
  }
  const added = [...touched.keys()].filter((k) => !old.has(k)).length;
  return { vars: next, added, changed: touched.size - added, skipped };
}

const quote = (s) => (/[",;\t\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
export const toCsv = (vars) => vars.map((v) => quote(v.name) + ',' + quote(v.text)).join('\n');

/** name,value lines (a comma, semicolon or tab between them; quoted values as a spreadsheet writes them; a header is skipped). */
export function parseCsv(text) {
  const out = [];
  const bare = (s) => { const q = s.trim(); return q.length > 1 && q[0] === '"' && q.endsWith('"') ? q.slice(1, -1).replace(/""/g, '"') : q; };
  for (const line of String(text ?? '').replace(/^﻿/, '').split(/\r\n?|\n/)) {
    if (!line.trim() || out.length >= MAX_VARIABLES) continue;
    const m = /^\s*("(?:[^"]|"")*"|[^,;\t]*)\s*[,;\t](.*)$/.exec(line);
    const row = m ? { name: bare(m[1]), text: bare(m[2]) } : { name: bare(line), text: '' };
    if (!out.length && nameKey(row.name) === 'name' && nameKey(row.text) === 'value') continue;
    out.push(row);
  }
  return out;
}
