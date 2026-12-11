/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scan-evidence.js: how well a scan backs a recognised wall, as figures kept on the element (MW.591). DOM-free, no imports.
 * The figures are taken on the plan slice (scan-propose.js cloudSlice): coverage = the share of the wall's length (in 100 mm steps) where a
 * slice point lies within `tol` of one of the wall's two faces; distances are those points' distances to the nearest face.
 *
 *   evidenceFor(xy, n, { a, b, thickness }, { tol = 50, source }) → record
 *   geomKey(w) → text of the wall's own geometry, kept in the record so an edit afterwards shows as out of date
 *   rows(rec) / fromRows(pset)    property set CadCraft_Evidence (plain text/number properties, written and read back)
 *   band(rec, w?) → 'good' | 'weak' | 'none' | 'stale'
 *   report(list) → the list weakest first;  csv(list)
 */
export const EVIDENCE_PSET = 'CadCraft_Evidence';
export const GOOD_COVERAGE = 0.8;
const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;
const CTRL = new RegExp('[\\u0000-\\u001f\\u007f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069]', 'g');
const text = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(CTRL, ' ').trim().slice(0, n) : '');
const KINDS = ['scan', 'pdf', 'image'];

export const geomKey = (w) => [...w.a, ...w.b, w.thickness].map((v) => Math.round(+v)).join(',');

export function evidenceFor(xy, n, wall, { tol = 50, source = {}, at = '' } = {}) {
  const [ax, ay] = wall.a, [bx, by] = wall.b, L = Math.hypot(bx - ax, by - ay), h = (wall.thickness || 0) / 2;
  const ux = (bx - ax) / (L || 1), uy = (by - ay) / (L || 1), step = 100, bins = Math.max(1, Math.ceil(L / step));
  const hit = new Uint8Array(bins), pts = [];
  let sum = 0, mx = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    const dx = xy[2 * i] - ax, dy = xy[2 * i + 1] - ay, s = dx * ux + dy * uy, p = -dx * uy + dy * ux;
    if (s < 0 || s > L) continue;
    const d = Math.abs(Math.abs(p) - h);   // distance to the nearer face
    if (d > tol) continue;
    cnt++; sum += d; if (d > mx) mx = d;
    hit[Math.min(bins - 1, Math.floor(s / step))] = 1;
    if (pts.length < 400) pts.push([r1(s), r1(p)]);
  }
  let c = 0; for (let k = 0; k < bins; k++) c += hit[k];
  return { source: { kind: KINDS.includes(source.kind) ? source.kind : 'scan', file: text(source.file, 120), page: source.page ?? '', scale: source.scale ?? '' },
    points: cnt, coverage: r3(c / bins), meanMm: cnt ? r1(sum / cnt) : 0, maxMm: r1(mx), tolMm: tol, at: text(at, 10), geom: geomKey(wall), sample: pts };
}

export const isStale = (rec, w) => !!(rec && w && rec.geom !== geomKey(w));
export function band(rec, w) {
  if (!rec) return 'none';
  if (isStale(rec, w)) return 'stale';
  if (!rec.points) return 'none';
  return rec.coverage >= GOOD_COVERAGE && rec.maxMm <= rec.tolMm ? 'good' : 'weak';
}

export function rows(rec) {
  if (!rec) return [];
  return [['SourceKind', 'IFCLABEL', rec.source.kind], ['SourceFile', 'IFCTEXT', rec.source.file], ['SourcePage', 'IFCLABEL', String(rec.source.page ?? '')], ['SourceScale', 'IFCLABEL', String(rec.source.scale ?? '')],
    ['Points', 'IFCINTEGER', rec.points | 0], ['Coverage', 'IFCREAL', rec.coverage], ['MeanMm', 'IFCREAL', rec.meanMm], ['MaxMm', 'IFCREAL', rec.maxMm], ['TolMm', 'IFCREAL', rec.tolMm],
    ['At', 'IFCLABEL', rec.at || ''], ['Geometry', 'IFCTEXT', rec.geom]];
}
export function fromRows(p) {
  if (!p || typeof p !== 'object') return null;
  const num = (v, lo, hi) => { const x = +v; return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : 0; };
  const kind = text(p.SourceKind, 10);
  return { source: { kind: KINDS.includes(kind) ? kind : 'scan', file: text(p.SourceFile, 120), page: text(p.SourcePage, 10), scale: text(p.SourceScale, 20) },
    points: Math.round(num(p.Points, 0, 1e9)), coverage: num(p.Coverage, 0, 1), meanMm: num(p.MeanMm, 0, 1e6), maxMm: num(p.MaxMm, 0, 1e6), tolMm: num(p.TolMm, 0, 1e6),
    at: text(p.At, 10), geom: text(p.Geometry, 120), sample: [] };
}

const RANK = { none: 0, stale: 1, weak: 2, good: 3 };
export function report(list) {   // [{ guid, name, rec, wall? }] → weakest first: unchecked, out of date, then coverage, then max distance
  return list.map((x) => ({ ...x, band: band(x.rec, x.wall) })).sort((p, q) => RANK[p.band] - RANK[q.band]
    || (p.rec?.coverage ?? 0) - (q.rec?.coverage ?? 0) || (q.rec?.maxMm ?? 0) - (p.rec?.maxMm ?? 0));
}
const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function csv(list, head = ['GlobalId', 'Name', 'Evidence', 'Points', 'Coverage', 'MeanMm', 'MaxMm', 'TolMm', 'Source']) {
  const out = [head, ...report(list).map((x) => [x.guid, x.name, x.band, x.rec?.points ?? '', x.rec?.coverage ?? '', x.rec?.meanMm ?? '', x.rec?.maxMm ?? '', x.rec?.tolMm ?? '', x.rec?.source.kind ?? ''])];
  return out.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
