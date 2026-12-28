/* SPDX-License-Identifier: Apache-2.0 */
/**
 * calc-check.js — "Mark as checked" for calculation results: a fingerprint of the figures that were looked at, the record kept in the file, and whether the
 * record still fits the figures of today. DOM-free and pure (node tools/bimcraft-test/calc-check-test.mjs).
 *
 *   resultPrint(figures) → 'cc53-…'     figures walked in a fixed order (object keys sorted, arrays as given), numbers rounded to 6 significant digits, names
 *                                        and ids kept; numbers of one kind (the key that holds them) that are next to nothing beside the largest of that kind are 0
 *   cleanCheck(untrusted) → { by, on, note, print } | null
 *   checkState(check, print) → 'none' | 'checked' | 'fallen'
 *   frameFigures(data)  data = frame-report.js reportData(): per set the reactions and each member's largest forces and deflection, plus the set names
 *   roomFigures(rooms)  rooms = energy-bim.js loads() rows: each room's heat loss and cooling peak by GlobalId, and the totals
 *   today(date) → 'YYYY-MM-DD' in the person's own time zone
 */
const REL = 1e-7;                                   // noise of a solver beside the largest figure of its kind
const FLOOR = { F: 1e-3, M: 1, D: 1e-6 };          // and below this it is nothing whatever the rest is (N, N·mm, mm; the reports print 10 N and 0.01 mm)

export function resultPrint(figures) {
  const largest = new Map();
  const scan = (v, kind) => {
    if (typeof v === 'number') { if (Number.isFinite(v)) largest.set(kind, Math.max(largest.get(kind) || 0, Math.abs(v))); return; }
    if (Array.isArray(v)) v.forEach((x) => scan(x, kind));
    else if (v && typeof v === 'object') for (const k of Object.keys(v)) scan(v[k], k);
  };
  scan(figures, '');
  const walk = (v, kind) => {
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return '"' + String(v) + '"';
      return Math.abs(v) <= Math.max(FLOOR[kind] ?? 1e-6, REL * largest.get(kind)) ? '0' : String(Number(v.toPrecision(6)));
    }
    if (Array.isArray(v)) return '[' + v.map((x) => walk(x, kind)).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + walk(v[k], k)).join(',') + '}';
    return JSON.stringify(v ?? null);
  };
  return 'cc53-' + cyrb53(walk(figures, '')).toString(16).padStart(14, '0');
}

/** cyrb53: a 53-bit fingerprint, not a secret. */
function cyrb53(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

const line = (s, max) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').trim().slice(0, max).trim() : '');
export function cleanCheck(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const by = line(c.by, 80), on = typeof c.on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.on) ? c.on : '';
  const d = on ? new Date(on + 'T00:00:00Z') : null;
  const print = typeof c.print === 'string' && /^cc53-[0-9a-f]{14}$/.test(c.print) ? c.print : '';
  if (!by || !d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== on || !print) return null;
  return { by, on, note: line(c.note, 300), print };
}
export const checkState = (check, print) => (!check ? 'none' : check.print === print ? 'checked' : 'fallen');
/** The record as read from a property of the file (JSON text; untrusted). */
export function parseCheck(text) { try { return cleanCheck(JSON.parse(String(text ?? ''))); } catch { return null; } }
export const today = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

const by = (key) => (a, b) => (String(a[key]) < String(b[key]) ? -1 : String(a[key]) > String(b[key]) ? 1 : 0);
export function frameFigures(data) {
  const forces = (e, a) => [e[a].max, e[a].min];
  return {
    sets: data.sets.map((s) => ({
      key: s.key, name: s.name,
      reactions: s.reactions.map((r) => ({ node: r.node, F: r.R.slice(0, 3), M: r.R.slice(3, 6) })).sort(by('node')),
      members: s.members.map((m) => ({ id: m.ref || m.id, part: m.id, F: ['N', 'Vy', 'Vz'].flatMap((a) => forces(m.ext, a)), M: ['T', 'My', 'Mz'].flatMap((a) => forces(m.ext, a)), D: m.ext.defl.value })).sort((a, b) => by('id')(a, b) || by('part')(a, b)),
    })).sort(by('key')),
  };
}
export function roomFigures(rooms) {
  return {
    rooms: rooms.map((r) => ({ id: r.guid, heat: r.heat.total, cool: r.cool.total })).sort(by('id')),
    total: { heat: rooms.reduce((s, r) => s + r.heat.total, 0), cool: rooms.reduce((s, r) => s + r.cool.total, 0) },
  };
}
