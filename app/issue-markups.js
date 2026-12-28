/* SPDX-License-Identifier: Apache-2.0 */
/**
 * issue-markups.js (MW.1659): markups drawn over an issue's view. No DOM: node tools/bimcraft-test/issue-markups-test.mjs.
 *
 * An issue keeps `markups` [{ id, kind, anchor: { view } | { world: true }, pts, text, len, s, author, date, color }].
 *   kind    'cloud' (pts: two corners, or the outline) | 'arrow' | 'text' | 'freehand' | 'dimcheck' | 'stamp' | 'line'
 *   view    'sheet:<id>' (paper mm) | 'plan:<level>' | 'elevation:<ref>' | 'section:<ref>' (view mm); y up
 *   world   points [x, y, z] in the BCF (IFC world, metres) coordinates
 *   s       view units per paper millimetre at the time of drawing (1 on a sheet): text and arcs keep their size beside the drawing
 *   len     a dimension check's distance, mm
 *
 *   cleanMarkups(raw) → markups                         untrusted: bounded, control characters out
 *   markupItems(m, { pts, s, len }) → items             { t: 'line' | 'fill' | 'text' } in the units of pts; `w` is paper mm, `h` a text height in pts units
 *   toSheet(items, P, k) → sheet items                  moved by P, k paper mm per view unit; tagged markup, look, layer MARKUPS
 *   sheetMarkups(spec, sheet) → sheet items             what composeSheet adds (setMarkupSource says where the issues are)
 *   issuesText(issues) · readIssuesText(text)           the project property (pictures left out)
 *   markupsFile(tp) · readMarkupsFile(tp, text)         cadcraft-markups.json in a BCF topic folder
 *   mergeTopics(list, read) → { list, added, comments, views, markups }
 */
import { cloudArcs } from './sheet-marks.js';
import { turnSheetItems } from './plan-turn.js';

export const KINDS = ['cloud', 'arrow', 'text', 'freehand', 'dimcheck', 'stamp', 'line'];
export const STAMPS = ['approved', 'rejected', 'revise', 'info'];
export const MARKUPS_FILE = 'cadcraft-markups.json';
export const LAYER = 'MARKUPS';
export const PSET = 'CadCraft_Issues';
export const MAX_MARKUPS = 500, MAX_POINTS = 600;
const CTRL = new RegExp('[\\u0000-\\u001f\\u007f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069]', 'g');
const clip = (s, n) => String(s ?? '').replace(CTRL, ' ').trim().slice(0, n);
const fin = Number.isFinite;
const r = (v) => Math.round(v * 1e4) / 1e4;

export function cleanMarkups(raw) {
  const seen = new Set(), out = [];
  for (const m of (Array.isArray(raw) ? raw : []).slice(0, MAX_MARKUPS)) {
    if (!m || !KINDS.includes(m.kind)) continue;
    const world = m.anchor?.world === true, dim = world ? 3 : 2;
    const view = world ? '' : clip(m.anchor?.view, 120);
    if (!world && !/^(sheet|plan|rcp|elevation|section):./.test(view)) continue;
    const pts = (Array.isArray(m.pts) ? m.pts : []).slice(0, MAX_POINTS)
      .filter((p) => Array.isArray(p) && p.length >= dim && p.slice(0, dim).every((v) => fin(v) && Math.abs(v) < 1e10)).map((p) => p.slice(0, dim).map(r));
    if (pts.length < (m.kind === 'text' || m.kind === 'stamp' ? 1 : 2)) continue;
    let id = clip(m.id, 60) || 'mk' + out.length;
    while (seen.has(id)) id += 'x';
    seen.add(id);
    const o = { id, kind: m.kind, anchor: world ? { world: true } : { view }, pts, text: clip(m.text, 500), author: clip(m.author, 120), date: clip(m.date, 40),
      color: /^#[0-9a-fA-F]{6}$/.test(m.color) ? m.color : '#d01818', s: fin(m.s) && m.s > 0 ? r(m.s) : 1 };
    if (m.kind === 'dimcheck') o.len = fin(m.len) && m.len >= 0 ? r(m.len) : 0;
    out.push(o);
  }
  return out;
}

const TEXT_MM = 3.5;   // paper height of a markup's words
/** The drawing of one markup over `pts` (view or screen units, y up); s = those units per paper mm. */
export function markupItems(m, { pts = m.pts, s = m.s, label = '' } = {}) {
  const out = [], color = m.color, h = TEXT_MM * s;
  const line = (p, w = 0.5) => out.push({ t: 'line', pts: p, w, g: 0, color, id: m.id });
  const words = (str, x, y, size = h, align = 'left', bold = false) => { if (str) out.push({ t: 'text', s: str, x, y, h: size, align, bold, color, id: m.id }); };
  if (m.kind === 'cloud') {
    let p = pts;
    if (pts.length === 2) p = [[pts[0][0], pts[0][1]], [pts[1][0], pts[0][1]], [pts[1][0], pts[1][1]], [pts[0][0], pts[1][1]]];
    const w = Math.max(...p.map((q) => q[0])) - Math.min(...p.map((q) => q[0])), t = Math.max(...p.map((q) => q[1])) - Math.min(...p.map((q) => q[1]));
    const unit = s || 1, arcs = cloudArcs(p.map((q) => [q[0] / unit, q[1] / unit]), { chord: Math.max(3, Math.min(8, (w + t) / unit / 12)) }).map((q) => [q[0] * unit, q[1] * unit]);
    if (arcs.length) line(arcs);
    words(m.text, Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1])) + h * 0.9);
  } else if (m.kind === 'arrow') {
    const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], k = Math.min(3 * s, L / 2);
    line(pts);
    out.push({ t: 'fill', g: 0, color, id: m.id, polys: [[b, [b[0] - u[0] * k - u[1] * k * 0.4, b[1] - u[1] * k + u[0] * k * 0.4], [b[0] - u[0] * k + u[1] * k * 0.4, b[1] - u[1] * k - u[0] * k * 0.4]]] });
    words(m.text, a[0], a[1] + (u[1] > 0 ? -h * 1.2 : h * 0.4), h, u[0] > 0 ? 'right' : 'left');
  } else if (m.kind === 'freehand' || m.kind === 'line') {
    line(pts);
    words(m.text, pts[0][0], pts[0][1] + h * 0.4);
  } else if (m.kind === 'dimcheck') {
    const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], k = 1.5 * s;
    line([a, b]);
    for (const q of [a, b]) line([[q[0] - (u[0] - u[1]) * k, q[1] - (u[1] + u[0]) * k], [q[0] + (u[0] - u[1]) * k, q[1] + (u[1] + u[0]) * k]]);
    words([label, m.text].filter(Boolean).join(' '), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + h * 0.5, h, 'center', true);
  } else if (m.kind === 'text') {
    words(m.text, pts[0][0], pts[0][1]);
  } else if (m.kind === 'stamp') {
    const big = h * 1.5, small = h * 0.7, sub = [m.author, String(m.date).slice(0, 10)].filter(Boolean).join(' · ');   // i18n-ignore: a separator
    const w = Math.max(m.text.length * big * 0.68, sub.length * small * 0.56) + big, tall = big + small + h * 1.2, [x, y] = pts[0];
    const box = [[x - w / 2, y - tall / 2], [x + w / 2, y - tall / 2], [x + w / 2, y + tall / 2], [x - w / 2, y + tall / 2]];
    out.push({ t: 'fill', g: 1, color: '#ffffff', id: m.id, polys: [box] });
    line([...box, box[0]], 0.7);
    words(m.text, x, y + small * 0.2, big, 'center', true);
    words(sub, x, y - tall / 2 + small * 0.6, small, 'center');
  }
  return out;
}
const PT = 72 / 25.4;
export function toSheet(items, P = (p) => p, k = 1) {
  return items.map((it) => {
    const tag = { markup: true, look: true, layer: LAYER };
    if (it.t === 'line') return { ...it, ...tag, pts: it.pts.map(P) };
    if (it.t === 'fill') return { ...it, ...tag, polys: it.polys.map((q) => q.map(P)) };
    const [x, y] = P([it.x, it.y]);
    return { ...it, ...tag, x, y, size: it.h * k * PT };
  });
}

/** Where the viewer point p falls in a sheet box [x0, y0, x1, y1] seen by a camera at `eye` looking along `dir` (up is +y); null behind it. */
export function projectBox(eye, dir, fov, p, [x0, y0, x1, y1]) {
  const fl = Math.hypot(...dir) || 1, d = dir.map((v) => v / fl);
  let right = [-d[2], 0, d[0]];
  const rl = Math.hypot(...right) || 1;
  right = right.map((v) => v / rl);
  const up = [right[1] * d[2] - right[2] * d[1], right[2] * d[0] - right[0] * d[2], right[0] * d[1] - right[1] * d[0]];
  const q = p.map((v, i) => v - eye[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], z = dot(q, d);
  if (!(z > 1e-6)) return null;
  const t = Math.tan(fov * Math.PI / 360), w = x1 - x0, h = y1 - y0;
  return [x0 + (dot(q, right) / (z * t * (w / h)) + 1) / 2 * w, y0 + (dot(q, up) / (z * t) + 1) / 2 * h];
}

// ---- where the issues are (set by issue-markups-ui.js; null in node unless a test sets it)
let source = null;
/** fn() → { markups: [shown markups], label(m) → a dimension's words } | null */
export const setMarkupSource = (fn) => { source = fn; };
/** What a sheet shows: its own markups, those of the views placed on it, and world markups on its 3D views. */
export function sheetMarkups(spec, sheet, input) {
  const src = source?.();
  if (!src?.markups?.length) return [];
  const out = [], label = src.label || (() => '');
  const mine = (key) => src.markups.filter((m) => m.anchor.view === key);
  for (const m of mine('sheet:' + spec.id)) for (const it of toSheet(markupItems(m, { s: 1, label: label(m) }))) out.push({ ...it, own: true });   // own: the sheet window draws these itself
  for (const v of sheet.views || []) {
    const at = spec.views?.[v.i], P = v.place?.P;
    if (!at) continue;
    if (at.kind === 'view3d') {
      const view = (input?.views3d || []).find((x) => x.ref === at.ref);
      for (const m of src.markups.filter((x) => x.anchor.world)) {
        const pts = m.pts.map((p) => view?.project?.(p, v.box)).filter(Boolean);
        if (pts.length === m.pts.length) out.push(...toSheet(markupItems(m, { pts, s: 1, label: label(m) })));
      }
      continue;
    }
    if (!P) continue;
    const a = P([0, 0]), b = P([1000, 0]), k = Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000;
    if (!(k > 0)) continue;
    const placed = mine(at.kind + ':' + at.ref).flatMap((m) => toSheet(markupItems(m, { label: label(m) }), P, k));
    if (!placed.length) continue;
    const { turn = 0, about, clip: rect } = v.place;
    if (rect) out.push({ t: 'clip', rect });
    out.push(...(turn ? turnSheetItems(placed, about, turn) : placed));
    if (rect) out.push({ t: 'unclip' });
  }
  return out;
}

/** The markups kept with a model (its property's text) that belong to one view, as items in that view's units (headless export). */
export const viewMarkups = (text, key, label = () => '') => readIssuesText(text).flatMap((tp) => tp.markups).filter((m) => m.anchor.view === key).flatMap((m) => markupItems(m, { label: label(m) }));

// ---- kept with the model, and in BCF
const strip = (tp) => {
  const { viewpoints = [], kept, ...rest } = tp;
  const k = kept ? { ...kept, shared: null, files: [] } : undefined;
  return { ...rest, ...(k ? { kept: k } : {}), viewpoints: viewpoints.map(({ snapshot, ...v }) => v) };   // pictures are made again when needed
};
export const issuesText = (issues) => (issues.length ? JSON.stringify({ v: 1, issues: issues.map(strip) }) : '');
export function readIssuesText(text) {
  if (!text) return [];
  let j;
  try { j = JSON.parse(text); } catch (e) { return []; }
  const obj = (x) => x && typeof x === 'object';
  return (Array.isArray(j?.issues) ? j.issues : []).slice(0, 5000).filter((t) => obj(t) && typeof t.guid === 'string' && /^[0-9a-f-]{36}$/i.test(t.guid)).map((t) => {
    const k = obj(t.kept) ? t.kept : null;
    return { ...t, title: clip(t.title, 500), comments: (Array.isArray(t.comments) ? t.comments : []).filter(obj),
      viewpoints: (Array.isArray(t.viewpoints) ? t.viewpoints : []).filter(obj).map((v) => ({ ...v, visibility: obj(v.visibility) && Array.isArray(v.visibility.exceptions) ? v.visibility : { defaultVisible: true, exceptions: [] }, selection: Array.isArray(v.selection) ? v.selection : [], clipping: Array.isArray(v.clipping) ? v.clipping : [], snapshot: null })),
      labels: Array.isArray(t.labels) ? t.labels : [], markups: cleanMarkups(t.markups),
      ...(k ? { kept: { ...k, shared: null, files: [], attrs: obj(k.attrs) ? k.attrs : {}, documents: Array.isArray(k.documents) ? k.documents : [], related: Array.isArray(k.related) ? k.related : [], topic: Array.isArray(k.topic) ? k.topic : [], markup: Array.isArray(k.markup) ? k.markup : [] } } : {}) };
  });
}
const view2d = (v) => (v && typeof v.key === 'string' && /^(sheet|plan|rcp|elevation|section):./.test(v.key) ? { key: clip(v.key, 120), extent: Array.isArray(v.extent) && v.extent.length === 4 && v.extent.every(fin) ? v.extent : null, name: clip(v.name, 200) } : null);
/** The text of the topic's own file, or '' when it has nothing of ours. */
export function markupsFile(tp) {
  const markups = cleanMarkups(tp.markups), views = (tp.viewpoints || []).filter((v) => v.view2d).map((v) => ({ guid: v.guid, ...v.view2d }));
  return markups.length || views.length ? JSON.stringify({ v: 1, markups, views }) : '';
}
export function readMarkupsFile(tp, text) {
  let j;
  try { j = JSON.parse(text); } catch (e) { return false; }
  tp.markups = cleanMarkups(j?.markups);
  for (const v of Array.isArray(j?.views) ? j.views : []) {
    const vp = tp.viewpoints.find((x) => x.guid === v?.guid), w = view2d(v);
    if (vp && w) vp.view2d = w;
  }
  return true;
}
/** Another program's viewpoint Lines (a parsed node) → 3D line markups. */
export function linesToMarkups(node, vpGuid) {
  const out = [], kid = (n, name) => n?.children.find((c) => c.name === name);
  const xyz = (n) => (n ? ['X', 'Y', 'Z'].map((k) => Number(kid(n, k)?.text.trim())) : null);
  for (const [i, l] of (node?.children || []).filter((c) => c.name === 'Line').slice(0, MAX_MARKUPS).entries()) {
    const a = xyz(kid(l, 'StartPoint')), b = xyz(kid(l, 'EndPoint'));
    if (a?.every(fin) && b?.every(fin)) out.push({ id: 'bcf-' + String(vpGuid).slice(0, 8) + '-' + i, kind: 'line', anchor: { world: true }, pts: [a, b], color: '#d01818' });
  }
  return cleanMarkups(out);
}
/** The world polylines of these markups as a viewpoint's <Lines> node; null when there are none. */
export function worldLines(markups) {
  const leaf = (name, text) => ({ name, attrs: {}, children: [], text: String(Math.round(text * 1e6) / 1e6) });
  const pt = (name, p) => ({ name, attrs: {}, text: '', children: [leaf('X', p[0]), leaf('Y', p[1]), leaf('Z', p[2])] });
  const lines = [];
  for (const m of markups || []) {
    if (!m.anchor.world || m.kind === 'text' || m.kind === 'stamp') continue;
    const p = m.kind === 'cloud' ? [...m.pts, m.pts[0]] : m.pts;
    for (let i = 0; i + 1 < p.length && lines.length < 2000; i++) lines.push({ name: 'Line', attrs: {}, text: '', children: [pt('StartPoint', p[i]), pt('EndPoint', p[i + 1])] });
  }
  return lines.length ? { name: 'Lines', attrs: {}, children: lines, text: '' } : null;
}

/** An imported BCF merged into the list: nothing doubles (topics, comments, views and markups are matched by id). */
export function mergeTopics(list, read) {
  const out = [...list], n = { added: 0, comments: 0, views: 0, markups: 0 };
  for (const tp of read) {
    const i = out.findIndex((x) => x.guid === tp.guid);
    if (i < 0) { out.push(tp); n.added++; continue; }
    const was = out[i];
    const more = (mine, theirs, id) => { const have = new Set(mine.map(id)); return theirs.filter((x) => !have.has(id(x))); };
    const comments = more(was.comments || [], tp.comments || [], (c) => c.guid || c.date + '|' + c.text);
    const views = more(was.viewpoints || [], tp.viewpoints || [], (v) => v.guid);
    const markups = more(was.markups || [], tp.markups || [], (m) => m.id);
    n.comments += comments.length; n.views += views.length; n.markups += markups.length;
    if (comments.length || views.length || markups.length) {
      out[i] = { ...was, comments: [...(was.comments || []), ...comments], viewpoints: [...(was.viewpoints || []), ...views], markups: [...(was.markups || []), ...markups] };
    }
  }
  return { list: out, ...n };
}

const enc = new TextEncoder(), dec = new TextDecoder();
/** The issues as bcf.js writeBcf takes them: our file in the topic folder, 3D polylines as the camera views' Lines (bcf.js then writes the view afresh). */
export function bcfOut(topics) {
  return topics.map((tp) => {
    const text = markupsFile(tp);
    if (!text && !tp.markups) return tp;
    const lines = worldLines(tp.markups);
    const viewpoints = (tp.viewpoints || []).map((v) => (v.camera && !v.view2d && (lines || v.lines) ? { ...v, lines, raw: null } : v));
    const files = [...(tp.kept?.files || []).filter(([n]) => n !== MARKUPS_FILE), ...(text ? [[MARKUPS_FILE, enc.encode(text)]] : [])];
    return { ...tp, viewpoints, kept: { ...(tp.kept || {}), files } };
  });
}
/** The issues as readBcf gave them: markups brought back from our file, else another program's Lines as 3D line markups. */
export function bcfIn(topics) {
  for (const tp of topics) {
    const at = (tp.kept?.files || []).findIndex(([n]) => n === MARKUPS_FILE);
    if (at >= 0 && readMarkupsFile(tp, dec.decode(tp.kept.files[at][1]))) { tp.kept.files.splice(at, 1); continue; }
    const seen = new Set(), found = [];
    for (const v of tp.viewpoints || []) for (const m of linesToMarkups(v.lines, v.guid)) { const k = JSON.stringify(m.pts); if (!seen.has(k)) { seen.add(k); found.push(m); } }
    if (found.length) tp.markups = found;
  }
  return topics;
}
