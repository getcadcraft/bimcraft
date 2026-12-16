/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — file-format text and keys; the words on screen are in hatch-patterns-ui.js. */
/**
 * hatch-patterns.js — the project's own hatch patterns (MW.658): line families read from and written to .pat files, used by hatch
 * regions (drafting.js) and material cut fills (wall-plan-graphics.js, wall-section-graphics.js). Not hatch.js, which is the access
 * hatch in a ceiling or floor. DOM-free: bin/test-plan-cad.mjs runs it in Node. The .pat reader, writer and line clipper are
 * CadCraft's (draftkit/, tools/draftkit/sync.mjs).
 *
 *   A pattern: { name, description, lines: [{ angle (degrees), x, y, dx, dy, dashes: [] }] }, sizes in millimetres at scale 1.
 *   readPatterns(w) / writePatterns(w, list)     property set CadCraft_HatchPatterns on IfcProject
 *   fromPat(text, unit) → { patterns, skipped }  toPat(list, unit) → text      unit 'mm' | 'in': what the file's numbers are in
 *   patKey(name) = 'pat:NAME'  isPatKey(v)  nameOfKey(v)
 *   patSegments(outer, holes, lines, scale) → [x1, y1, x2, y2, …]   clipped to the region; too dense → coarser
 *   patScale(lines, viewScale) → a pattern under 50 mm is a paper pattern (times the view's scale), a larger one is real size (1)
 *   swatchSvg(lines, size, color) → SVG text
 */
import { parsePat } from './draftkit/patfile.js';
import { toPatText, previewPrims, patternExtent } from './draftkit/hatch-lib.js';
import { hatchLines } from './draftkit/hatch.js';
import { ids } from './ifc-util.js';
import { parseRecord, recordError, readRecordPset } from './record-contract.js';

export const PATTERN_PSET = 'CadCraft_HatchPatterns';
export const MAX_PATTERNS = 200;
const MAX_LINES = 64, MAX_DASHES = 32, MAX_SEGS = 30000;
const fail = (key) => { throw Object.assign(new Error(key), { key }); };
const NAME_RE = /^[^,\s;*]{1,31}$/;

export const isPatName = (n) => NAME_RE.test(String(n ?? ''));
export const patKey = (name) => 'pat:' + name;
export const isPatKey = (v) => typeof v === 'string' && v.startsWith('pat:') && isPatName(v.slice(4));
export const nameOfKey = (v) => String(v).slice(4);

export function cleanPattern(p) {
  const name = String(p?.name ?? '').trim().toUpperCase().replace(/\s+/g, '_');
  if (!isPatName(name)) fail('pat.err.name');
  if (!Array.isArray(p.lines) || !p.lines.length || p.lines.length > MAX_LINES) fail('pat.err.lines');
  const lines = p.lines.map((f) => {
    const o = { angle: Number(f.angle), x: Number(f.x), y: Number(f.y), dx: Number(f.dx), dy: Number(f.dy), dashes: (f.dashes || []).map(Number) };
    if (![o.angle, o.x, o.y, o.dx, o.dy, ...o.dashes].every(Number.isFinite) || !(Math.abs(o.dy) > 1e-9) || o.dashes.length > MAX_DASHES) fail('pat.err.lines');
    return o;
  });
  return { name, description: String(p.description ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 120), lines };
}

export function readPatterns(w) {
  const project = w && ids(w.api, w.mid, 'IFCPROJECT')[0];
  const ps = project && readRecordPset(w, project, PATTERN_PSET, 'patterns');
  if (!ps) return [];
  const doc = parseRecord(ps.Library, 'patterns', false);
  try { return doc.patterns.map(cleanPattern); } catch (e) { throw recordError('patterns', 'corrupt'); }
}
export function writePatterns(w, list) {
  const clean = list.map(cleanPattern);
  if (clean.length > MAX_PATTERNS) fail('pat.err.many');
  if (new Set(clean.map((p) => p.name)).size !== clean.length) fail('pat.err.dup');
  const project = ids(w.api, w.mid, 'IFCPROJECT')[0];
  if (!project) fail('pat.err.noproject');
  w.upsertPset(project, PATTERN_PSET, [['Library', 'IFCTEXT', JSON.stringify({ version: 1, patterns: clean })]]);
}

const times = (lines, k) => (k === 1 ? lines : lines.map((f) => ({ angle: f.angle, x: f.x * k, y: f.y * k, dx: f.dx * k, dy: f.dy * k, dashes: f.dashes.map((d) => d * k) })));
export function fromPat(text, unit = 'mm') {
  const r = parsePat(String(text)), k = unit === 'in' ? 25.4 : 1;
  const patterns = [];
  let skipped = r.skipped;
  for (const p of r.patterns) { try { patterns.push(cleanPattern({ ...p, lines: times(p.lines, k) })); } catch (e) { skipped++; } }
  return { patterns, skipped };
}
export const toPat = (list, unit = 'mm') => list.map((p) => toPatText(p.name, p.description, times(p.lines, unit === 'in' ? 1 / 25.4 : 1))).join('\n');

export const patScale = (lines, viewScale = 50) => (patternExtent(lines) < 50 ? viewScale : 1);

export function patSegments(outer, holes, lines, scale = 1) {
  if (!outer || outer.length < 3 || !lines?.length) return [];
  const loops = [outer, ...(holes || [])].map((r) => r.flatMap((p) => [p[0], p[1]]));
  let k = scale > 0 ? scale : 1;
  for (let i = 0; i < 30; i++, k *= 2) {   // null = too many lines: drawn coarser, so a fine pattern never freezes the page
    const prims = hatchLines({ type: 'hatch', loops, solid: false, pattern: 'OWN', patdef: lines, pscale: k, pangle: 0 });
    if (prims && prims.length <= MAX_SEGS) return prims.flatMap((s) => [s.x1, s.y1, s.x2, s.y2]);
  }
  return [];
}

/** The pattern in a square, a few repeats across (the paper is up, so y is turned over). */
export function swatchSvg(lines, size = 48, color = '#222222') {
  const { prims } = previewPrims(lines, 100);
  const n = (v) => Math.round(v * 100) / 100;
  const d = prims.slice(0, 3000).map((s) => 'M' + n(s.x1) + ' ' + n(100 - s.y1) + 'L' + n(s.x2) + ' ' + n(100 - s.y2)).join('');
  const ink = /^#[0-9a-f]{6}$/i.test(color) ? color : '#222222';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 100 100"><path d="' + d + '" fill="none" stroke="' + ink + '" stroke-width="' + n(100 / size) + '" stroke-linecap="round"/></svg>';
}
