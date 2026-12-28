/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-report.js: what a model is made of, added up (0.14 MW.283). No DOM and no undo: it only reads; the panel is
 * model-report-panel.js. Meters, square meters and cubic meters, 64-bit throughout; the panel turns them into the
 * model's units.
 *
 *   buildReport(model, {by, hidden, sel, path, label}) → report
 *     by      'tag' | 'material' | 'component'
 *     hidden  'skip' (default: hidden placements, hidden tags and hidden faces are left out) | 'count'
 *     sel     null (the whole model) | [{t: 'i' | 'f', id}] the selected things of the context at `path`
 *     label   (paint | null, sample) → the name of a color or material (the panel gives the Colors panel's words)
 *   report = {by, rows, totals, cut}
 *     row    {key, name, area, volume, groups, components, meshes, open, solids, refs}
 *            component rows also carry copies, areaOne, volumeOne (one copy at its own size) and area / volume of all copies
 *            refs: [{t, path, id}] what a click on the line selects
 *     totals {area, volume, groups, components, meshes, open, solids, loose}
 *
 * How things are counted (the rules the help topic states):
 *  - Area is the area of the faces, each face once (both sides of a face carry the same paint), placements' scale included,
 *    a non-uniform scale too. Volume belongs to a group, component or mesh whose own faces form a closed shell; a shape that
 *    is not closed has no volume and is counted as open.
 *  - A tag: a placement without a tag of its own counts under the tag of the group around it (it is shown and hidden with it).
 *  - A material: the paint of the face, else of the nearest placement that has one, else "Default". A solid's volume goes to
 *    the paint that covers most of its area, so the rows add up to the total.
 *  - A component line: the copies placed (counted through every group and component around them), the area and volume of one
 *    copy with everything inside it, and of all copies. A component inside another is counted again in the outer one.
 */
import { faceArea, solidInfo } from './model.js';
import { mmul, ident, det3 } from './vec.js';

export const BY = ['tag', 'material', 'component'];
export const MAX_VISITS = 2000000;
const MAX_DEPTH = 32;
const REL = 1e-9;

/** A paint as a key: a color in lower case, a material as it is, a picture by its image; '' = no paint. */
export function paintKey(c) {
  if (!c || typeof c !== 'string') return '';
  if (c.startsWith('img:')) { const i = c.indexOf('|'); return i > 0 ? c.slice(0, i) : c; }
  return c.startsWith('mat:') ? c : c.toLowerCase();
}

const col = (m, c) => [m[4 * c], m[4 * c + 1], m[4 * c + 2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** What a placement matrix does to areas and volumes: a similarity has one factor, any other shape is measured face by face. */
function metric(m) {
  const c = [col(m, 0), col(m, 1), col(m, 2)], l = c.map((v) => Math.hypot(v[0], v[1], v[2]));
  const big = Math.max(l[0], l[1], l[2]);
  const similar = big > 0 && Math.abs(l[0] - l[1]) <= REL * big && Math.abs(l[0] - l[2]) <= REL * big
    && Math.abs(dot3(c[0], c[1])) <= REL * big * big && Math.abs(dot3(c[0], c[2])) <= REL * big * big && Math.abs(dot3(c[1], c[2])) <= REL * big * big;
  return { similar, s: l[0], det: Math.abs(det3(m)) };
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const apply3 = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]];
/** The area of one face once the linear part of m is applied (half the length of the summed cross products, holes taken away). */
function sheared(def, f, m) {
  const one = (loop) => {
    let sx = 0, sy = 0, sz = 0;
    const pts = loop.map((v) => apply3(m, def.verts.get(v)));
    for (let i = 0; i < pts.length; i++) { const x = cross(pts[i], pts[(i + 1) % pts.length]); sx += x[0]; sy += x[1]; sz += x[2]; }
    return Math.hypot(sx, sy, sz) / 2;
  };
  let a = one(f.loops[0]);
  for (let i = 1; i < f.loops.length; i++) a -= one(f.loops[i]);
  return a;
}

/** The app's way to the true-curve figures of a definition (curves/round.js exactDef), set once: no import here, this file is carried alone. */
let exactOf = () => null;
export const useExactSolids = (f) => { exactOf = f; };

/**
 * What a placement is made of, measured in the world: `def` with everything inside it standing at matrix m (hidden things counted: an
 * export writes them too). → {area, volume, closed, parts}: volume is the sum of the closed solids and is null unless EVERY shape with
 * faces in it is closed (an open one has no volume, so the sum would be a guess); `parts` = how many shapes have faces.
 */
export function figuresOf(model, def, m, depth = 0) {
  const g = metric(m);
  let area = 0, volume = 0, closed = true, parts = 0;
  if (def.faces.size) {
    const info = solidInfo(def);
    parts++;
    if (g.similar) { for (const f of def.faces.values()) area += faceArea(def, f); area *= g.s * g.s; }
    else for (const f of def.faces.values()) area += sheared(def, f, m);
    const exact = info.closed ? exactOf(def) : null;
    if (g.similar && exact?.area > 0) area = exact.area * g.s * g.s;
    if (info.closed) volume += (exact?.volume ?? Math.abs(info.volume)) * g.det; else closed = false;
  }
  if (depth < MAX_DEPTH) for (const i of def.insts.values()) {
    const c = model.def(i.def);
    if (!c) continue;
    const r = figuresOf(model, c, mmul(m, i.m), depth + 1);
    area += r.area; parts += r.parts;
    if (r.volume === null) closed = false; else volume += r.volume;
  }
  return { area, volume: closed && parts ? volume : null, closed: closed && parts > 0, parts };
}

export function buildReport(model, { by = 'tag', hidden = 'skip', sel = null, path = [], label = (c) => c || '' } = {}) {
  const count = hidden === 'count', off = model.hiddenTags();
  const rows = new Map();
  const totals = { area: 0, volume: 0, groups: 0, components: 0, meshes: 0, open: 0, solids: 0, loose: 0 };
  let visits = 0, cut = false;
  const ownCache = new Map(), oneCache = new Map(), samples = new Map();

  const row = (key, name) => {
    let r = rows.get(key);
    if (!r) rows.set(key, r = { key, name, area: 0, volume: 0, groups: 0, components: 0, meshes: 0, open: 0, solids: 0, refs: [], copies: 0 });
    return r;
  };
  /** What a definition's own faces are, apart from where it stands: the area by paint (1:1) and whether it is a closed solid. */
  const own = (d) => {
    let o = ownCache.get(d.id);
    if (o) return o;
    const faces = [...d.faces.values()].filter((f) => count || !f.hidden);
    const byPaint = new Map();
    for (const f of faces) {
      const k = paintKey(f.color);
      if (k && !samples.has(k)) samples.set(k, f.color);
      byPaint.set(k, (byPaint.get(k) || 0) + faceArea(d, f));
    }
    const info = faces.length ? solidInfo(d) : null;
    const exact = info?.closed ? exactOf(d) : null;
    if (exact?.area > 0 && byPaint.size === 1 && faces.length === d.faces.size) for (const k of byPaint.keys()) byPaint.set(k, exact.area);   // one paint: the true surface
    o = { faces, byPaint, hasFaces: faces.length > 0, closed: !!info && info.closed, vol: info && info.closed ? exact?.volume ?? Math.abs(info.volume) : 0 };
    ownCache.set(d.id, o);
    return o;
  };
  /** The own faces of d under the matrix m: {byPaint: Map key → area, area, volume | null, hasFaces}. */
  const measure = (d, m) => {
    const o = own(d), g = metric(m), by = new Map();
    let area = 0;
    if (g.similar) {
      const k2 = g.s * g.s;
      for (const [k, a] of o.byPaint) { by.set(k, a * k2); area += a * k2; }
    } else {
      for (const f of o.faces) { const k = paintKey(f.color), a = sheared(d, f, m); by.set(k, (by.get(k) || 0) + a); area += a; }
    }
    return { byPaint: by, area, volume: o.closed ? o.vol * g.det : null, hasFaces: o.hasFaces, closed: o.closed };
  };
  /** One copy of a definition, with everything inside it, at its own size (hidden things left out unless counted). */
  const oneCopy = (d, m, depth = 0) => {
    const me = measure(d, m);
    let area = me.area, volume = me.volume || 0;
    if (depth < MAX_DEPTH) for (const i of d.insts.values()) {
      if (!count && (i.hidden || (i.tag && off.has(i.tag)))) continue;
      const c = model.def(i.def);
      if (!c) continue;
      const r = oneCopy(c, mmul(m, i.m), depth + 1);
      area += r.area; volume += r.volume;
    }
    return { area, volume };
  };

  const frames = [];   // the component lines open around the placement being read
  const takeFaces = (d, m, tag, paint, ref, loose) => {
    const me = measure(d, m);
    if (!me.hasFaces) return me;
    totals.area += me.area;
    if (me.volume !== null) { totals.volume += me.volume; totals.solids++; }
    for (const fr of frames) { fr.allArea += me.area; if (me.volume !== null) fr.allVolume += me.volume; }
    if (by === 'tag') {
      const r = tagRow(tag);
      r.area += me.area;
      if (me.volume !== null) { r.volume += me.volume; r.solids++; }
    } else if (by === 'material') {
      let best = null, most = -1;
      for (const [k, a] of me.byPaint) {
        const key = k || paintKey(paint), sample = k ? samples.get(k) : paint;
        const r = row(key, key);
        r.sample = r.sample ?? sample;
        r.area += a;
        if (a > most + REL * Math.max(1, most)) { best = r; most = a; }
        if (ref && !r.refs.some((x) => x.id === ref.id && x.path.join('/') === ref.path.join('/'))) r.refs.push(ref);
      }
      if (best && me.volume !== null) { best.volume += me.volume; best.solids++; }
    }
    return me;
  };
  const tagRow = (tag) => row(tag || '', tag || '');

  /** A placement: inst of the definition standing at matrix mp, in the tag and paint of what is around it. */
  const place = (iid, inst, mp, at, tagUp, paintUp, depth) => {
    if (cut) return;
    if (++visits > MAX_VISITS) { cut = true; return; }
    if (!count && (inst.hidden || (inst.tag && off.has(inst.tag)))) return;
    const d = model.def(inst.def);
    if (!d || depth > MAX_DEPTH) return;
    const m = mmul(mp, inst.m), tag = inst.tag || tagUp, paint = inst.color || paintUp;
    const ref = { t: 'i', path: at, id: iid };
    const kind = d.kind === 'component' ? 'components' : d.kind === 'mesh' ? 'meshes' : 'groups';
    totals[kind]++;
    let frame = null;
    if (by === 'component' && d.kind === 'component') {
      const key = String(d.id), r = row(key, d.name || '');
      r.copies++; r.refs.push(ref);
      if (!r.one) r.one = oneCopy(d, ident());
      frame = { r, allArea: 0, allVolume: 0, open: 0 };
      frames.push(frame);
    }
    if (by === 'tag') {
      const r = tagRow(tag);
      r[kind]++;
      if ((inst.tag && inst.tag !== tagUp) || (!inst.tag && !tagUp && !at.length)) { if (!r.refs.some((x) => x.id === iid && x.path.join('/') === at.join('/'))) r.refs.push(ref); }
    }
    const me = takeFaces(d, m, tag, paint, ref, false);
    if (me.hasFaces && !me.closed) {
      totals.open++;
      if (by === 'tag') tagRow(tag).open++;
      for (const fr of frames) fr.open++;
      if (by === 'material') { /* open shapes are counted once, on the paint that covers most of them */
        let best = null, most = -1;
        for (const [k, a] of me.byPaint) if (a > most) { best = k || paintKey(paint); most = a; }
        if (best !== null) row(best, best).open++;
      }
    }
    for (const [cid, c] of d.insts) place(cid, c, m, [...at, iid], tag, paint, depth + 1);
    if (frame) {
      frames.pop();
      frame.r.area += frame.allArea;   // the sum of every placement read while it was open, its own faces included
      frame.r.volume += frame.allVolume;
      frame.r.open += frame.open;
    }
  };

  // where the reading starts: the whole model, or what is selected in the open group
  const ctx = path.length ? model.context(path) : null;
  const start = ctx || { def: model.root, m: ident() };
  const base = { tag: '', paint: null };
  if (path.length) {
    let d = model.root;
    for (const iid of path) { const i = d.insts.get(iid); if (!i) break; if (i.tag) base.tag = i.tag; if (i.color) base.paint = i.color; d = model.def(i.def); }
  }
  if (!sel) {
    const loose = measureLoose(start.def, start.m);
    if (loose) looseTake(loose, start.def, base);
    for (const [iid, i] of start.def.insts) place(iid, i, start.m, path.slice(), base.tag, base.paint, 0);
  } else {
    const faces = sel.filter((s) => s.t === 'f').map((s) => s.id);
    if (faces.length) {
      const loose = measureLoose(start.def, start.m, new Set(faces));
      if (loose) looseTake(loose, start.def, base);
    }
    for (const s of sel) if (s.t === 'i') { const i = start.def.insts.get(s.id); if (i) place(s.id, i, start.m, path.slice(), base.tag, base.paint, 0); }
  }

  /** The faces of the open definition that stand on their own (not in a group): area by paint. */
  function measureLoose(d, m, only = null) {
    const g = metric(m), byP = new Map(), refs = [];
    let area = 0;
    for (const [fid, f] of d.faces) {
      if (only && !only.has(fid)) continue;
      if (!count && f.hidden) continue;
      const k = paintKey(f.color);
      if (k && !samples.has(k)) samples.set(k, f.color);
      const a = g.similar ? faceArea(d, f) * g.s * g.s : sheared(d, f, m);
      byP.set(k, (byP.get(k) || 0) + a); area += a; refs.push(fid);
    }
    return refs.length ? { byP, area, refs } : null;
  }
  function looseTake(l, d, b) {
    totals.area += l.area; totals.loose += l.refs.length;
    for (const fr of frames) fr.allArea += l.area;
    if (by === 'tag') { const r = tagRow(b.tag); r.area += l.area; for (const f of l.refs) r.refs.push({ t: 'f', path: path.slice(), id: f }); }
    if (by === 'material') for (const [k, a] of l.byP) {
      const key = k || paintKey(b.paint), r = row(key, key);
      r.sample = r.sample ?? (k ? samples.get(k) : b.paint);
      r.area += a;
      for (const f of l.refs) if (paintKey(d.faces.get(f).color) === k) r.refs.push({ t: 'f', path: path.slice(), id: f });
    }
  }

  // names and order
  let list = [...rows.values()];
  if (by === 'tag') {
    const order = new Map(model.tags.map((g, k) => [g.name, k]));
    if (!sel) for (const g of model.tags) tagRow(g.name);
    list = [...rows.values()];
    for (const r of list) r.name = r.key;
    list.sort((a, b) => (a.key === '' ? 1 : b.key === '' ? -1 : (order.get(a.key) ?? 1e9) - (order.get(b.key) ?? 1e9)));
    if (!totals.groups && !totals.components && !totals.meshes && !totals.area) list = list.filter((r) => r.key !== '' || r.refs.length);
  } else if (by === 'material') {
    for (const r of list) r.name = r.key === '' ? label(null, null) : label(r.sample ?? r.key, r.sample ?? r.key);
    list.sort((a, b) => b.area - a.area || a.name.localeCompare(b.name));
  } else {
    for (const r of list) { r.areaOne = r.one.area; r.volumeOne = r.one.volume; delete r.one; }
    list.sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
  }
  return { by, rows: list, totals, cut };
}

/** The table as text: head row, one row per line, the totals; cells already in the model's units (sep ',' or '\t'). */
export function reportCsv(rep, { tr, area, volume, sep = ',' }) {
  const cell = (v) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = '\'' + s;
    if (sep === '\t') return s.replace(/[\t\r\n]+/g, ' ');
    return /[",\r\n]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const out = [];
  const line = (...c) => out.push(c.map(cell).join(sep));
  const T = rep.totals, vol = (v) => (v === null || v === undefined ? '' : volume(v));
  if (rep.by === 'tag') {
    line(tr('mrep.col.tag'), tr('mrep.col.area'), tr('mrep.col.volume'), tr('mrep.col.groups'), tr('mrep.col.components'), tr('mrep.col.open'));
    for (const r of rep.rows) line(r.key === '' ? tr('mrep.untagged') : r.name, area(r.area), vol(r.solids ? r.volume : null), r.groups, r.components, r.open);
  } else if (rep.by === 'material') {
    line(tr('mrep.col.material'), tr('mrep.col.area'), tr('mrep.col.volume'), tr('mrep.col.solids'), tr('mrep.col.open'));
    for (const r of rep.rows) line(r.name, area(r.area), vol(r.solids ? r.volume : null), r.solids, r.open);
  } else {
    line(tr('mrep.col.component'), tr('mrep.col.copies'), tr('mrep.col.area_one'), tr('mrep.col.volume_one'), tr('mrep.col.area_all'), tr('mrep.col.volume_all'), tr('mrep.col.open'));
    for (const r of rep.rows) line(r.name, r.copies, area(r.areaOne), vol(r.volumeOne), area(r.area), vol(r.volume), r.open);
  }
  line(tr('mrep.total'), rep.by === 'component' ? T.components : '', '', '', area(T.area), vol(T.solids ? T.volume : null), T.open);
  if (rep.by !== 'component') { out.pop(); line(tr('mrep.total'), area(T.area), vol(T.solids ? T.volume : null), rep.by === 'tag' ? T.groups : T.solids, rep.by === 'tag' ? T.components : T.open, rep.by === 'tag' ? T.open : ''); }
  return out.join(sep === ',' ? '\r\n' : '\n') + (sep === ',' ? '\r\n' : '\n');
}
