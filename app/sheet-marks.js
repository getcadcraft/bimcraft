/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-marks.js (MW.318): revision clouds that carry their revision letter, a revision table, a key plan, a scale bar and a north
 * mark on a BimCraft sheet. No DOM: node bin/test-bimcraft.mjs --issues (tools/bimcraft-test/issue-set-test.mjs).
 *
 * A sheet keeps `clouds` [{ id, points [[x, y] sheet mm], rev ('' = open), note }], `cloudShow` ('current' | 'all' | 'none') and
 * `marks` [{ id, type 'revtable' | 'keyplan' | 'scalebar' | 'north', view (index of a placed view; scalebar, north, keyplan), x?, y?
 * (top left, sheet mm; without them the mark takes its own place), order 'top' | 'bottom' and max (revtable only) }].
 *
 *   cleanClouds(raw) · cleanCloudShow(raw) · cleanMarks(raw)             untrusted: bounded, control characters out
 *   cloudArcs(points, { chord }) → [[x, y]…]                             the closed outline as arcs, each chord `chord` mm (about) on paper
 *   cloudItems(clouds, { show, current, chord }) → sheet items           the arcs and a triangle tag with the letter (a dash while open)
 *   giveRevision(clouds, rev) → clouds                                   every open cloud takes `rev`
 *   revisionRows(issues, sheetId, clouds, { order, max }) → [{ rev, date, issued, text }]
 *   revisionTable(rows, { x, y, width, words }) → { items, height, width }
 *   scaleBar(ratio, units) → { total, step, parts, ticks [{ mm, label }], unit }       mm on paper; labels in the project's units
 *   scaleBarItems(bar, { x, y }) → sheet items
 *   northItems(arrow, { x, y, r }) → sheet items                         arrow = plan-turn.js northArrow(): the one arrow shape
 *   keyPlan(outline, shown, { x, y, width, height, words }) → { items, height, width }
 *   hull(points) → the outline of the points (convex), simplified
 */
const CTRL = new RegExp('[\\u0000-\\u001f\\u007f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069]', 'g');
const clip = (s, n) => String(s ?? '').replace(CTRL, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const fin = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
const r2 = (v) => Math.round(v * 100) / 100;
export const MAX_CLOUDS = 200, MAX_CLOUD_POINTS = 60, MAX_MARKS = 40, CHORD = 5;
export const MARK_TYPES = ['revtable', 'keyplan', 'scalebar', 'north'];
export const CLOUD_SHOW = ['current', 'all', 'none'];

export function cleanClouds(raw) {
  const seen = new Set();
  return (Array.isArray(raw) ? raw : []).slice(0, MAX_CLOUDS).map((c, i) => {
    const pts = (Array.isArray(c?.points) ? c.points : []).slice(0, MAX_CLOUD_POINTS).map((p) => [fin(p?.[0]), fin(p?.[1])]).filter((p) => p[0] !== null && p[1] !== null).map((p) => [r2(p[0]), r2(p[1])]);
    let id = clip(c?.id, 40) || 'c' + (i + 1);
    while (seen.has(id)) id += 'x';
    seen.add(id);
    return { id, points: pts, rev: clip(c?.rev, 12), note: clip(c?.note, 300) };
  }).filter((c) => c.points.length >= 3);
}
export const cleanCloudShow = (raw) => (CLOUD_SHOW.includes(raw) ? raw : 'current');
export function cleanMarks(raw) {
  const seen = new Set();
  return (Array.isArray(raw) ? raw : []).slice(0, MAX_MARKS).map((m, i) => {
    if (!MARK_TYPES.includes(m?.type)) return null;
    let id = clip(m.id, 40) || 'm' + (i + 1);
    while (seen.has(id)) id += 'x';
    seen.add(id);
    const out = { id, type: m.type };
    if (m.type !== 'revtable') out.view = Math.max(0, Math.min(999, Math.round(fin(m.view) ?? 0)));
    if (fin(m.x) !== null && fin(m.y) !== null) { out.x = r2(fin(m.x)); out.y = r2(fin(m.y)); }
    if (m.type === 'revtable') { out.order = m.order === 'bottom' ? 'bottom' : 'top'; out.max = Math.max(1, Math.min(60, Math.round(fin(m.max) ?? 8))); }
    return out;
  }).filter(Boolean);
}

// ------------------------------------------------------------------------------------------------ clouds
const area = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
/** The outline of the cloud: along every edge, arcs bulging out, each over a chord of about `chord` mm. A paper size: the same at every scale. */
export function cloudArcs(points, { chord = CHORD } = {}) {
  const P = points.length > 1 && points[0][0] === points[points.length - 1][0] && points[0][1] === points[points.length - 1][1] ? points.slice(0, -1) : points;
  if (P.length < 3) return [];
  const ccw = area(P) > 0, out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 1e-6) continue;
    const u = [dx / L, dy / L], nrm = ccw ? [u[1], -u[0]] : [-u[1], u[0]];   // the outward side
    const n = Math.max(1, Math.round(L / chord)), c = L / n, s = 0.4 * c;      // sagitta: a bit less than a half circle
    const R = (c * c / 4 + s * s) / (2 * s), th = Math.atan2(c / 2, R - s);
    for (let k = 0; k < n; k++) {
      const m = [a[0] + u[0] * (k + 0.5) * c, a[1] + u[1] * (k + 0.5) * c], ctr = [m[0] - nrm[0] * (R - s), m[1] - nrm[1] * (R - s)];
      for (let j = 0; j <= 8; j++) {
        if (j === 0 && (k > 0 || i > 0)) continue;   // the previous arc ended here
        const q = -th + 2 * th * j / 8;
        out.push([r2(ctr[0] + R * (Math.sin(q) * u[0] + Math.cos(q) * nrm[0])), r2(ctr[1] + R * (Math.sin(q) * u[1] + Math.cos(q) * nrm[1]))]);
      }
    }
  }
  if (out.length) out.push(out[0]);
  return out;
}
/** Which clouds a sheet shows: 'current' = the open ones and the ones of the sheet's latest revision. */
export const visibleClouds = (clouds, show, current) => (show === 'none' ? [] : show === 'all' ? clouds : clouds.filter((c) => !c.rev || c.rev === current));
export function cloudItems(clouds, { show = 'current', current = '', chord = CHORD } = {}) {
  const out = [];
  for (const c of visibleClouds(clouds || [], show, current)) {
    const arcs = cloudArcs(c.points, { chord });
    if (!arcs.length) continue;
    out.push({ t: 'line', pts: arcs, w: 0.35, g: 0, layer: 'REVCLOUD', cloud: c.id });
    // the tag: a triangle just beside the top right corner of the cloud
    const xs = c.points.map((p) => p[0]), ys = c.points.map((p) => p[1]), x = Math.max(...xs) + chord * 1.5, y = Math.max(...ys) + chord * 1.5, h = 7, w = 8;
    out.push({ t: 'fill', polys: [[[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x, y + h / 2]]], g: 1, layer: 'REVCLOUD' });
    out.push({ t: 'line', pts: [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x, y + h / 2], [x - w / 2, y - h / 2]], w: 0.35, g: 0, layer: 'REVCLOUD' });
    out.push({ t: 'text', s: c.rev || '-', x, y: y - h / 2 + 0.8, size: 7, bold: true, layer: 'REVCLOUD' });
  }
  return out;
}
export const giveRevision = (clouds, rev) => (clouds || []).map((c) => (c.rev ? c : { ...c, rev: clip(rev, 12) }));

// ------------------------------------------------------------------------------------------------ the revision table
/** Rows for THIS sheet from the issues; the text typed when recording (issue.sheets[].change), else the notes of the clouds of that revision. */
export function revisionRows(issues, sheetId, clouds, { order = 'top', max = 8 } = {}) {
  const rows = [];
  for (const i of issues || []) {
    const s = (i.sheets || []).find((x) => x.id === sheetId);
    if (!s || s.state === 'unchanged') continue;
    const notes = (clouds || []).filter((c) => c.rev === s.rev && c.note).map((c) => c.note);
    rows.push({ rev: s.rev, date: i.date || '', issued: i.name || i.purpose || '', text: clip(s.change || notes.join('; '), 200) });
  }
  const kept = rows.slice(-Math.max(1, max));   // the oldest are dropped
  return order === 'bottom' ? kept : kept.reverse();
}
export function revisionTable(rows, { x = 0, y = 0, width = 66, words = (k) => k } = {}) {
  const cols = [10, 20, 0].map((w, i, a) => (i === 2 ? width - a[0] - a[1] : w)), H = 6, items = [];
  const heads = [words('rev'), words('date'), words('text')];
  const line = (pts, w = 0.25) => items.push({ t: 'line', pts, w, g: 0 });
  const fit = (s, w) => { const n = Math.max(2, Math.floor((w - 2) / 1.5)); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  items.push({ t: 'text', s: words('title'), x, y: y - 3.5, size: 8.5, align: 'left', bold: true });
  let yy = y - 7;
  const all = [{ cells: heads, bold: true }, ...rows.map((r) => ({ cells: [r.rev, r.date, r.text || r.issued] }))];
  const top = yy;
  line([[x, yy], [x + width, yy]], 0.35);
  for (const r of all) {
    let cx = x;
    r.cells.forEach((s, i) => { items.push({ t: 'text', s: fit(String(s), cols[i]), x: cx + 1, y: yy - H + 1.8, size: 7, align: 'left', bold: !!r.bold }); cx += cols[i]; });
    yy -= H; line([[x, yy], [x + width, yy]], r === all[all.length - 1] ? 0.35 : 0.1);
  }
  let cx = x;
  for (const w of [0, ...cols]) { cx += w; line([[cx, top], [cx, yy]]); }
  return { items, height: y - yy, width };
}

// ------------------------------------------------------------------------------------------------ scale bar and north mark
const NICE = [1, 2, 5];
/** The bar for a view at 1:ratio: a nice step in the project's units (metres or feet) so that four steps are at most about 70 mm on paper. */
export function scaleBar(ratio, units = 'm') {
  const metric = !/ft|in/i.test(String(units)), mmPer = metric ? 1000 : 304.8, unit = metric ? 'm' : 'ft';
  if (!(ratio > 0)) return null;
  let best = null;
  const cands = [];
  for (let e = -2; e <= 6; e++) for (const m of NICE) cands.push(m * 10 ** e);
  cands.sort((a, b) => a - b);
  for (const step of cands) if (step * mmPer / ratio * 4 <= 70) best = step;
  if (!best) best = cands[0];
  const parts = 4, mmStep = best * mmPer / ratio, label = (v) => String(Math.round(v * 1000) / 1000);
  return { total: r2(mmStep * parts), step: best, parts, unit, ticks: Array.from({ length: parts + 1 }, (_, i) => ({ mm: r2(mmStep * i), label: label(best * i) + (i === parts ? ' ' + unit : '') })) };
}
export function scaleBarItems(bar, { x = 0, y = 0 } = {}) {
  if (!bar) return [];
  const out = [], h = 1.6, step = bar.total / bar.parts;
  for (let i = 0; i < bar.parts; i++) {
    const a = x + i * step, poly = [[a, y], [a + step, y], [a + step, y - h], [a, y - h]];
    if (i % 2 === 0) out.push({ t: 'fill', polys: [poly], g: 0, layer: 'SCALEBAR' });
    out.push({ t: 'line', pts: [...poly, poly[0]], w: 0.25, g: 0, layer: 'SCALEBAR' });
  }
  for (const k of bar.ticks) out.push({ t: 'text', s: k.label, x: x + k.mm, y: y + 1, size: 6.5, align: 'center', layer: 'SCALEBAR' });
  return out;
}
/** The north mark: the one arrow shape of plan-turn.js northArrow(), at (x, y) (its middle), radius r mm. */
export function northItems(arrow, { x = 0, y = 0, r = 6 } = {}) {
  if (!arrow) return [];
  const at = ([a, b]) => [x + a * r, y + b * r];
  return [{ t: 'line', pts: arrow.shaft.map(at), w: 0.35, g: 0, layer: 'NORTH' }, { t: 'fill', polys: [arrow.head.map(at)], g: 0, layer: 'NORTH' },
    { t: 'text', s: 'N', x: at(arrow.letter)[0], y: at(arrow.letter)[1] - 1, size: 7, bold: true, layer: 'NORTH' }];   // i18n-ignore: the north mark of a drawing
}

// ------------------------------------------------------------------------------------------------ the key plan
/** Convex hull (monotone chain), at most `max` points: the building's outer boundary, simplified. */
export function hull(points, max = 24) {
  const P = [...new Map(points.filter((p) => p && Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => [p[0] + ',' + p[1], p])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of [...P].reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  let H = lo.slice(0, -1).concat(up.slice(0, -1));
  while (H.length > max) { let k = 0, m = Infinity; H.forEach((p, i) => { const a = H[(i + H.length - 1) % H.length], b = H[(i + 1) % H.length], v = Math.abs(cr(a, p, b)); if (v < m) { m = v; k = i; } }); H.splice(k, 1); }
  return H;
}
/** The outline (model points) at a small scale in a box `width` × `height` mm (top left x, y), the `shown` rectangle [x0, y0, x1, y1] (model) hatched. */
export function keyPlan(outline, shown, { x = 0, y = 0, width = 44, height = 34, words = (k) => k } = {}) {
  if (!outline?.length) return { items: [], height: 0, width };
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = Math.min((width - 4) / ((x1 - x0) || 1), (height - 4) / ((y1 - y0) || 1));
  const ox = x + (width - (x1 - x0) * k) / 2, oy = y - height + 2 + (height - 4 - (y1 - y0) * k) / 2;
  const P = (p) => [ox + (p[0] - x0) * k, oy + (p[1] - y0) * k];
  const items = [{ t: 'text', s: words('title'), x, y: y + 1.5, size: 8, align: 'left', bold: true, layer: 'KEYPLAN' }];
  items.push({ t: 'line', pts: [[x, y], [x + width, y], [x + width, y - height], [x, y - height], [x, y]], w: 0.25, g: 0, layer: 'KEYPLAN' });
  const poly = outline.map(P);
  items.push({ t: 'fill', polys: [poly], g: 0.88, layer: 'KEYPLAN' });
  if (shown) {
    const sx0 = Math.max(x0, Math.min(shown[0], shown[2])), sx1 = Math.min(x1, Math.max(shown[0], shown[2])), sy0 = Math.max(y0, Math.min(shown[1], shown[3])), sy1 = Math.min(y1, Math.max(shown[1], shown[3]));
    if (sx1 > sx0 && sy1 > sy0) {
      const a = P([sx0, sy0]), b = P([sx1, sy1]), step = 1.6;
      for (let c = a[0] - b[1]; c <= b[0] - a[1]; c += step) {   // lines y = x - c (45°) cut to the rectangle
        const xa = Math.max(a[0], a[1] + c), xb = Math.min(b[0], b[1] + c), p0 = [xa, xa - c], p1 = [xb, xb - c];
        if (p1[0] > p0[0] + 1e-6) items.push({ t: 'line', pts: [p0, p1], w: 0.15, g: 0, layer: 'KEYPLAN' });
      }
      items.push({ t: 'line', pts: [a, [b[0], a[1]], b, [a[0], b[1]], a], w: 0.35, g: 0, layer: 'KEYPLAN' });
    }
  }
  items.push({ t: 'line', pts: [...poly, poly[0]], w: 0.35, g: 0, layer: 'KEYPLAN' });
  return { items, height: height + 3, width };
}
