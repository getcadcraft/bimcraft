/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-script-run.js — builds a script family at given values (MW.968). DOM-free; the runner is injected, or is the one the
 * scripting add-on registers while it is on (globalThis.ccScriptRun: a sealed worker with no tools, so the script cannot reach the model).
 * Nothing here runs a script on open: a build is asked for by a person's own change (place, a value, a handle, Run, Save).
 */
import { readFamily, sizeValues } from './family-model.js';
import { sourceFor, stampOf, cachedBuild, rememberBuild, MARK } from './family-script.js';

export const RUN_BUDGET = 100000;   // the add-on's line budget: an endless loop stops within a second or two
export const RUN_MS = 15000;
export const RUN_MS_PY = 90000;   // the first Python run fetches the interpreter; an endless loop is stopped by the line budget

let injected = null;
export const setRunner = (fn) => { injected = fn; };
export const runner = () => injected || globalThis.ccScriptRun || null;

const fail = (key, fill = {}) => ({ ok: false, error: { key, fill } });

/** What a run printed → the built solids, read as untrusted data by the same rules as a family made by hand. */
export function readBuild(fam, out) {
  const line = String(out).split('\n').reverse().find((l) => l.startsWith(MARK));
  let raw = null;
  try { raw = JSON.parse(line.slice(MARK.length)); } catch (e) { return fail('fam.err.script.result'); }
  const list = (x) => (Array.isArray(x) ? x : []);
  if (!list(raw.solids).length && !list(raw.parts).length) return fail('fam.err.script.empty');
  const r = readFamily({ format: 'cadcraft-family', version: 1, key: fam.key, name: fam.name || 'Script', kind: fam.kind, host: 'none', category: fam.category, params: [], solids: list(raw.solids), booleans: list(raw.booleans), parts: list(raw.parts) });
  if (!r.ok) return r.errors[0] ? { ok: false, error: r.errors[0] } : fail('fam.err.script.result');
  return { ok: true, built: { solids: r.family.solids, booleans: r.family.booleans, ...(r.family.parts ? { parts: r.family.parts } : {}) } };
}

/**
 * Make sure the family's script is built at `values` → { ok, stamp, built, output } | { ok: false, error: { key, fill } }.
 * A family that is not a script family is ok with nothing to do.
 */
export async function ensureBuilt(fam, values = {}) {
  if (!fam?.script) return { ok: true };
  const v = sizeValues(fam, values), stamp = stampOf(fam.script.text, v);
  const have = cachedBuild(fam, stamp);
  if (have) return { ok: true, stamp, built: have, output: '' };
  const run = runner();
  if (!run) return fail('fam.err.script.noaddon');
  const py = fam.script.lang === 'python';
  const { source, offset } = sourceFor(fam.script.text, fam.params, v, fam.script.lang);
  let res;
  try { res = await run({ sealed: true, lang: fam.script.lang, source, file: py ? 'family.py' : 'family.lua', offset, budget: RUN_BUDGET, timeMs: py ? RUN_MS_PY : RUN_MS }); } catch (e) { return fail('fam.err.script.run', { line: '', why: String(e?.message || e).slice(0, 300) }); }
  if (!res.ok) {
    const er = res.error || {};
    if (er.kind === 'budget' || er.kind === 'time') return fail('fam.err.script.stopped');
    return er.line > 0 ? fail('fam.err.script.line', { line: er.line, why: String(er.message).slice(0, 300) }) : fail('fam.err.script.run', { why: String(er.message).slice(0, 300) });
  }
  const b = readBuild(fam, res.out);
  if (!b.ok) return b;
  rememberBuild(stamp, b.built);
  return { ok: true, stamp, built: b.built, output: String(res.out).split('\n').filter((l) => !l.startsWith(MARK)).join('\n').slice(0, 4000) };
}
