/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hatch-lib.js — the hatch library and the pattern editor's rules (0.12 PLAN2D.6, part 1). DOM-free.
 *
 *   libraryEntries({ fileLib, mine, doc }) → [{ name, kind, description, lines?, real? }]
 *        Every pattern a person can pick: SOLID; the built-in ones (PATTERNS); the real-size ones (hatch-real.js: BRICK bonds,
 *        TIMBER); patterns loaded from .pat files this session (fileLib: Map name → { description, lines }); the person's own saved
 *        patterns (mine: same shape); and the patterns the drawing's own hatches carry (kind 'drawing', read from patdef / patlines /
 *        the real-size sizes: what a saved file keeps). kind = 'solid' | 'builtin' | 'real' | 'file' | 'mine' | 'drawing'.
 *   entryLines(entry, mmPerUnit) → lines | null     the pattern's lines in drawing units at scale 1 (the built-in ones are metric)
 *   previewPrims(lines, size) → { prims, scale, size }   the pattern drawn in a square of side `size` (L primitives, clipped by
 *        hatch.js), scaled so a few repeats show whatever the pattern's own size is
 *   cleanLines(rows) → { lines, errors: [{ row, field }] }  the editor's table (text or numbers) → lines; errors name the row
 *   linesToRows(lines) → rows           lines → the table (dashes as one text "5, -2.5")
 *   toPatText(name, description, lines) → .pat text (round-trips through patfile.js parsePat)
 *   patternExtent(lines) → size          the pattern's own size (the largest spacing, offset or dash cycle), for preview scale
 */
import { PATTERNS, hatchLines, patternFamilies } from './hatch.js';
import { parsePat } from './patfile.js';
import { realLines, defaultReal, realProps, realOf, cleanReal, BRICK_BONDS, realName } from './hatch-real.js';

const MAX_LINES = 64, MAX_DASHES = 32;
const fin = Number.isFinite;
const num = (v) => { const s = String(v ?? '').trim(); return s === '' ? NaN : Number(s); };

/** The real-size patterns as library entries (sizes in drawing units, the mm defaults converted). */
export function realEntries(mmPerUnit = 1) {
  const out = BRICK_BONDS.map((bond) => { const real = { ...defaultReal('brick', mmPerUnit), bond }; return { name: realName(real), kind: 'real', real, description: '', lines: realLines(real) }; });
  const tim = defaultReal('timber', mmPerUnit);
  out.push({ name: 'TIMBER', kind: 'real', real: tim, description: '', lines: realLines(tim) });
  return out;
}

export function libraryEntries({ fileLib = new Map(), mine = new Map(), doc = null, mmPerUnit = 1 } = {}) {
  const out = [{ name: 'SOLID', kind: 'solid', description: '' }];
  for (const name of Object.keys(PATTERNS)) out.push({ name, kind: 'builtin', description: '', lines: PATTERNS[name].lines });
  out.push(...realEntries(mmPerUnit));
  const taken = new Set(out.map((e) => e.name));
  for (const [name, q] of fileLib) if (!taken.has(name)) { out.push({ name, kind: 'file', description: q.description || '', lines: q.lines }); taken.add(name); }
  for (const [name, q] of mine) if (!taken.has(name)) { out.push({ name, kind: 'mine', description: q.description || '', lines: q.lines }); taken.add(name); }
  if (doc) {
    const seen = new Set();
    for (const e of doc.all?.() ?? []) {
      if (e.type !== 'hatch' || e.solid) continue;
      const name = String(e.pattern || '').toUpperCase();
      if (!name || seen.has(name) || PATTERNS[name] && !e.patdef && !e.patlines) continue;
      const real = realOf(e);
      const fams = real ? realLines(real) : (Array.isArray(e.patdef) && e.patdef.length ? e.patdef : Array.isArray(e.patlines) && e.patlines.length ? e.patlines : null);
      if (!fams || taken.has(name)) continue;
      seen.add(name);
      out.push({ name, kind: 'drawing', description: '', lines: fams, ...(real ? { real } : {}) });
    }
  }
  return out;
}

/** The entry's lines in the drawing's units at scale 1. The built-in patterns are metric (mm): ÷ mm per unit. */
export function entryLines(entry, mmPerUnit = 1) {
  if (!entry?.lines) return null;
  if (entry.kind !== 'builtin') return entry.lines;
  const k = mmPerUnit > 0 ? 1 / mmPerUnit : 1;
  return entry.lines.map((f) => ({ angle: f.angle, x: f.x * k, y: f.y * k, dx: f.dx * k, dy: f.dy * k, dashes: f.dashes.map((d) => d * k) }));
}

export function patternExtent(lines) {
  let m = 0;
  for (const f of lines || []) {
    const cyc = (f.dashes || []).reduce((s, d) => s + Math.abs(d), 0);
    m = Math.max(m, Math.abs(f.dy || 0), Math.abs(f.dx || 0), cyc);
  }
  return m;
}

export function previewPrims(lines, size = 100) {
  if (!lines?.length) return { prims: [], scale: 1, size };
  const ext = patternExtent(lines);
  // a few repeats of the pattern's own cell in the square; a very fine or very coarse one is scaled to fit
  const scale = ext > 0 ? Math.min(Math.max((size / 4) / ext, 1e-6), 1e6) : 1;
  const loop = [0, 0, size, 0, size, size, 0, size];
  const e = { type: 'hatch', loops: [loop], solid: false, pattern: 'PREVIEW', patdef: lines, pscale: scale, pangle: 0 };
  return { prims: hatchLines(e) || [], scale, size };
}

/** The editor's rows (strings or numbers) → lines. Row numbers in errors are 0-based. */
export function cleanLines(rows) {
  const lines = [], errors = [];
  (Array.isArray(rows) ? rows : []).forEach((r, i) => {
    const f = { angle: num(r.angle), x: num(r.x), y: num(r.y), dx: num(r.dx), dy: num(r.dy) };
    let bad = false;
    for (const k of Object.keys(f)) if (!fin(f[k])) { errors.push({ row: i, field: k }); bad = true; }
    if (!bad && !(Math.abs(f.dy) > 1e-12)) { errors.push({ row: i, field: 'dy' }); bad = true; }   // no spacing across the line: nothing to repeat
    const text = typeof r.dashes === 'string' ? r.dashes : Array.isArray(r.dashes) ? r.dashes.join(',') : '';
    const dashes = text.trim() ? text.split(/[\s,;]+/).filter(Boolean).map(Number) : [];
    if (!dashes.every(fin) || dashes.length > MAX_DASHES) { errors.push({ row: i, field: 'dashes' }); bad = true; }
    if (!bad) lines.push({ ...f, dashes });
  });
  if (lines.length > MAX_LINES) { errors.push({ row: MAX_LINES, field: 'count' }); lines.length = MAX_LINES; }
  return { lines, errors };
}

export const linesToRows = (lines) => (lines || []).map((f) => ({ angle: f.angle, x: f.x, y: f.y, dx: f.dx, dy: f.dy, dashes: (f.dashes || []).join(', ') }));

const clean = (s) => String(s ?? '').replace(/[\r\n,]/g, ' ').trim();
const n9 = (v) => String(Math.round(v * 1e9) / 1e9);
export function toPatText(name, description, lines) {
  const nm = clean(name).toUpperCase().replace(/\s+/g, '_').slice(0, 31) || 'USER';
  const out = ['*' + nm + (clean(description) ? ', ' + clean(description) : '')];
  for (const f of lines || []) out.push([f.angle, f.x, f.y, f.dx, f.dy, ...(f.dashes || [])].map(n9).join(', '));
  return out.join('\n') + '\n';
}

/** A .pat text → the library shape: Map name → { description, lines }. */
export function patMap(text) {
  const m = new Map();
  for (const q of parsePat(text).patterns) m.set(q.name, { description: q.description, lines: q.lines });
  return m;
}

export { realProps, cleanReal, patternFamilies };
