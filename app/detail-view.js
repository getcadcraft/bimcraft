/* SPDX-License-Identifier: Apache-2.0 */
/**
 * detail-view.js — the drawing of a detail file kept with the callout that shows it (FX.854). No DOM. A callout of a section or an
 * elevation can show a detail file's section in place of the model's: only that drawing (lines and cut shapes, in the view's mm) is
 * kept, on the project in CadCraft_DetailViews, one IfcText per callout; none of the file's elements comes into the model.
 * detail-view-draw.js makes the drawing and lays it into the view. A BimCraft without this leaves the set alone and shows the model.
 *
 *   packView(view) → { lines, cuts, ground? }        a projected view (res-views.js) as whole tenths of a millimetre, without its keys
 *   readDetailViews(w) → Map(callout id → record)    record = { file, on, view (the section's or elevation's key), crop, plane, lines
 *       [[x1, y1, x2, y2]], cuts [{ cls, loops, layers?, boundaries? }], ground } in mm; one that does not read right is left out
 *   setDetailView(id, record | null) → op            record's lines and cuts as packView gives them; null: the model is shown again
 *   detailFor(records, id, { callouts, copies })     the record a view shows: its own, else that of the callout it is drawn in, or of
 *       the view it is a linked or dependent copy of. → record | null
 *   copyDetailViewIn(w, from, to, { callouts, copies }) · dropDetailViewsIn(w, ids)   inside an op: view keys 'callout:<id>' (to: an own
 *       copy of from, which shows the same) · callout ids
 *   detailWords({ file, on, stale }, t) → which file a view shows, and what to do when it no longer fits
 *   Errors: detailview.err.big, model.err.co.gone
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { cleanPattern, isPatKey } from './hatch-patterns.js';

export const DETAILVIEWS_PSET = 'CadCraft_DetailViews';
/** Numbers a drawing may hold (four a line): about 15 000 lines, half a megabyte of text in the file. */
export const MAX_NUMBERS = 60000;
/** Characters of one record, its hatch patterns included. A longer one, or one of more numbers, was not written here: it is not read. */
export const MAX_TEXT = 4e6;
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, ...(fill ? { fill } : {}) }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const rows = (w, name) => { const pj = project(w); return (pj === undefined ? null : w.readPset(pj, name)) || {}; };

const tenth = (v) => Math.round(v * 10);
const flat = (pts) => pts.flatMap((p) => [tenth(p[0]), tenth(p[1])]);
/** A loop as points: they come as [[x, y]…] or as flat numbers. */
const ring = (lp) => (Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length >> 1 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]));

export function packView(view) {
  const lines = [];
  for (const l of view.lines || []) {
    const q = [tenth(l[0]), tenth(l[1]), tenth(l[2]), tenth(l[3])];
    if (q[0] !== q[2] || q[1] !== q[3]) lines.push(...q);
  }
  const cuts = (view.cuts || []).filter((c) => c.loops?.length).map((c) => ({
    cls: String(c.cls || ''), loops: c.loops.map((lp) => flat(ring(lp))),
    ...(c.layers?.length ? {
      layers: c.layers.filter((l) => l.polys?.length).map((l) => ({ polys: l.polys.map(flat), fill: l.fill, color: l.color, ink: l.fillColor, ...(l.patternLines ? { pattern: l.patternLines } : {}) })),
      edges: (c.boundaries || []).filter((b) => b.paths?.length).map((b) => ({ paths: b.paths.map(flat), ...(b.membrane ? { membrane: true } : {}), ...(b.color ? { color: b.color } : {}) })),
    } : {}),
  }));
  return { lines, cuts, ...(view.ground ? { ground: true } : {}) };
}

// ---- reading: the file may come from anywhere, so every value is looked at
const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e12;
const nums = (a, step, least) => Array.isArray(a) && a.length >= least && a.length % step === 0 && a.every(num);
const color = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
const points = (a) => Array.from({ length: a.length / 2 }, (_, i) => [a[2 * i] / 10, a[2 * i + 1] / 10]);
const loopsOf = (list) => (Array.isArray(list) ? list.filter((a) => nums(a, 2, 6)).map(points) : []);
const pathsOf = (list) => (Array.isArray(list) ? list.filter((a) => nums(a, 2, 4)).map(points) : []);
const text = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
/** A pattern's lines, or null. A place or a step out of all measure (1e300) would keep the hatching busy for ever. */
const patternOf = (lines) => { try { const own = lines ? cleanPattern({ name: 'OWN', lines }).lines : null; return own?.every((f) => [f.angle, f.x, f.y, f.dx, f.dy, ...f.dashes].every(num)) ? own : null; } catch (e) { return null; } };

/** The numbers of a drawing: `n` of its lines, and those of its cuts (`k` for each entry of a loop: 1 for flat numbers, 2 for points). */
const size = (n, cuts, k) => cuts.reduce((m, c) => [...c.loops, ...(c.layers || []).flatMap((l) => l.polys), ...(c.edges || c.boundaries || []).flatMap((b) => b.paths)].reduce((q, a) => q + a.length * k, m), n);

function cleanPlane(p) {
  if (!p || !nums(p.world, 16, 16) || p.world.length !== 16 || !nums(p.dir, 2, 2) || p.dir.length !== 2 || !(p.at === null || num(p.at)) || !num(p.far)) return null;
  return { world: p.world, dir: p.dir, at: p.at, far: p.far, jogs: nums(p.jogs, 2, 4) ? p.jogs : null };
}
function clean(o) {
  const plane = cleanPlane(o?.plane);
  if (!plane || o.v !== 1 || !/^(section|elevation):.{1,40}$/.test(o.view || '') || !nums(o.crop, 4, 4) || o.crop.length !== 4 || !nums(o.lines, 4, 0) || !Array.isArray(o.cuts)) return null;
  const lines = [];
  for (let i = 0; i < o.lines.length; i += 4) lines.push([o.lines[i] / 10, o.lines[i + 1] / 10, o.lines[i + 2] / 10, o.lines[i + 3] / 10]);
  const cuts = [];
  for (const c of o.cuts) {
    const loops = loopsOf(c?.loops);
    if (!loops.length) continue;
    const layers = (Array.isArray(c.layers) ? c.layers : []).map((l) => {
      const pattern = patternOf(l?.pattern), fill = ['none', 'solid', 'diagonal', 'crosshatch'].includes(l?.fill) || (pattern && isPatKey(l.fill)) ? l.fill : 'solid';
      return { polys: loopsOf(l?.polys), fill, color: color(l?.color, '#ffffff'), fillColor: color(l?.ink, '#333333'), ...(pattern ? { patternLines: pattern } : {}) };
    }).filter((l) => l.polys.length);
    const boundaries = (Array.isArray(c.edges) ? c.edges : []).map((b) => ({ paths: pathsOf(b?.paths), ...(b?.membrane === true ? { membrane: true } : {}), ...(color(b?.color, '') ? { color: b.color } : {}) })).filter((b) => b.paths.length);
    cuts.push({ cls: text(c.cls, 60), loops, ...(layers.length ? { layers, boundaries } : {}) });
  }
  if ((!lines.length && !cuts.length) || size(o.lines.length, cuts, 2) > MAX_NUMBERS) return null;
  return { file: text(o.file, 120), on: /^\d{4}-\d\d-\d\d$/.test(o.on || '') ? o.on : '', view: o.view, crop: o.crop, plane, lines, cuts, ground: o.ground === true };
}

export function readDetailViews(w) {
  const out = new Map();
  for (const [id, v] of Object.entries(rows(w, DETAILVIEWS_PSET))) {
    if (!v || v.length > MAX_TEXT || !/^callout-\d+$/.test(id)) continue;
    let r = null;
    try { r = clean(JSON.parse(v)); } catch (e) { r = null; }
    if (r) out.set(id, r);
  }
  return out;
}

export function setDetailView(id, record) {
  const row = record ? JSON.stringify({ v: 1, ...record }) : '';
  return op((w) => {
    if (!rows(w, 'CadCraft_CalloutViews')[id]) refuse('model.err.co.gone');
    if (record && (row.length > MAX_TEXT || size(record.lines.length, record.cuts, 1) > MAX_NUMBERS)) refuse('detailview.err.big');
    w.upsertPset(project(w), DETAILVIEWS_PSET, [[id, 'IFCTEXT', row]]);
    return { id: project(w), ids: [], callout: id };
  });
}

export const detailWords = (d, t) => t('detailview.shows', { file: d.file, date: d.on }) + (d.stale ? ' ' + t('detailview.stale.' + d.stale, { file: d.file }) : '');

const calloutId = (key) => (String(key || '').startsWith('callout:') ? key.slice(8) : null);
/** The callout whose record a view shows: itself, else the callout it is drawn in or follows. → id | null */
function holderOf(has, id, { callouts = [], copies = [] } = {}) {
  for (let n = 0; id && n < 60; n++) {
    if (has(id)) return id;
    id = calloutId(callouts.find((c) => c.id === id)?.parent || copies.find((c) => c.id === id && c.mode !== 'own')?.of);
  }
  return null;
}
export const detailFor = (records, id, views) => records.get(holderOf((x) => records.has(x), id, views)) || null;

export function copyDetailViewIn(w, from, to, views) {
  const have = rows(w, DETAILVIEWS_PSET), id = holderOf((x) => !!have[x], calloutId(from), views);
  if (id) w.upsertPset(project(w), DETAILVIEWS_PSET, [[calloutId(to), 'IFCTEXT', have[id]]]);
}
export function dropDetailViewsIn(w, list) {
  const have = rows(w, DETAILVIEWS_PSET), gone = list.filter((id) => have[id]);
  if (gone.length) w.upsertPset(project(w), DETAILVIEWS_PSET, gone.map((id) => [id, 'IFCTEXT', '']));
}
