/* SPDX-License-Identifier: Apache-2.0 */
/**
 * library-read.js — a STEP, glTF / GLB or OBJ file read into one Library item (MW.1626). No DOM: it runs in a worker
 * (library-read-worker.js), on the page when a worker cannot start, and in Node (tools/bimcraft-test/library-read-test.mjs).
 *
 *   readSolid(bytes, kind, { name, units, upAxis, onStage(stage, fraction|null) }) → { items: [item], notes: [text] }
 *     kind 'step' | 'glb' | 'gltf' | 'obj'; stages 'read', 'weld', 'thin', 'finish'.
 *
 * STEP: every placed solid merged into one item, millimeters, Z up. Each STEP face has its own vertices, so the vertices are
 * joined by position first (a closed solid gives a closed mesh). Over the Library's triangle or size limit a STEP file is read
 * again with a coarser tolerance, then thinned (mesh-thin.js); glTF and OBJ over the limit are thinned too. Colors of STEP
 * solids and faces and of glTF materials go into the item's CC-RENDER-PARTS (triangle ranges, one per color).
 */
import * as L from './libitem.js';
import { readStep } from './step/read.js';
import { thinMesh } from './mesh-thin.js';

export const PARTS_MAX = 64, PARTS_TEXT = 500, PLAIN = '#bfbfbf';

/* i18n-ignore-start: the English of the lib.read.* keys (the language files take them from here) */
export const MESSAGES = {
  'lib.read.solids': '{n} solids in the file were joined into one item.',
  'lib.read.coarse': 'The file is detailed, so its curved faces were read more coarsely.',
  'lib.read.thinned': 'Thinned to fit the Library: {removed} of {from} triangles were removed.',
  'lib.read.one_color': 'The file has too many colors for one item ({n}); the item has one color.',
  'lib.read.stage.read': 'Reading the file…',
  'lib.read.stage.weld': 'Joining the surfaces…',
  'lib.read.stage.thin': 'Thinning the mesh…',
  'lib.read.stage.finish': 'Making the item…',
  'lib.read.stage.on_page': 'Reading on the page; this step cannot be stopped…',
  'lib.read.title': 'Reading {file}',
  'lib.read.count': 'File {i} of {n}',
  'lib.files.intro.step': 'DWG, DXF, IFC, STEP, glTF/GLB, OBJ, RFA or CSV, one or several, or a whole folder. Read in this tab; nothing is uploaded. Units matter for drawings without units, OBJ and glTF. A family (.rfa) with a type catalog (.txt) or an IFC, STEP, glTF or OBJ file of the same name is read as one item.',
  'lib.files.none.step': 'None of those files is a kind the Library reads (DWG, DXF, IFC, STEP, glTF/GLB, OBJ, RFA or CSV).',
  'lib.err.unsupported.step': '{file} is not a DWG, DXF, IFC, STEP, glTF, OBJ, RFA or CSV file.',
};
/* i18n-ignore-end */

/** The text for a lib.read.* or step.* key: the page's language when it has the key, else the English above. */
export function word(key, vars = {}) {
  const i18n = globalThis.ccI18n;
  if (i18n && typeof i18n.has === 'function' && i18n.has(key)) return i18n.t(key, vars);
  const s = MESSAGES[key];
  return s === undefined ? key : s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
}

const hex = (rgb) => '#' + rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');

/**
 * Vertices closer than tol become one; triangles that lose a corner that way are dropped.
 * → { pos: number[], tri: number[], keep: number[] (input triangle of each output triangle) }
 */
export function weld(positions, indices, tol) {
  const cell = Math.max(tol, 1e-9), grid = new Map(), pos = [], map = new Int32Array(positions.length / 3);
  const t2 = tol * tol;
  for (let i = 0; i < map.length; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let found = -1;
    // a point within tol sits in this cell or the one next to it on the side the point is nearer to
    const sx = x / cell - cx < 0.5 ? -1 : 1, sy = y / cell - cy < 0.5 ? -1 : 1, sz = z / cell - cz < 0.5 ? -1 : 1;
    for (let k = 0; k < 8 && found < 0; k++) {
      for (const v of grid.get((cx + (k & 1 ? sx : 0)) + ',' + (cy + (k & 2 ? sy : 0)) + ',' + (cz + (k & 4 ? sz : 0))) || []) {
        const dx = pos[v * 3] - x, dy = pos[v * 3 + 1] - y, dz = pos[v * 3 + 2] - z;
        if (dx * dx + dy * dy + dz * dz <= t2) { found = v; break; }
      }
    }
    if (found < 0) {
      found = pos.length / 3; pos.push(x, y, z);
      const key = cx + ',' + cy + ',' + cz, list = grid.get(key);
      if (list) list.push(found); else grid.set(key, [found]);
    }
    map[i] = found;
  }
  const tri = [], keep = [];
  for (let t = 0; t * 3 + 2 < indices.length; t++) {
    const a = map[indices[t * 3]], b = map[indices[t * 3 + 1]], c = map[indices[t * 3 + 2]];
    if (a === b || b === c || a === c) continue;
    tri.push(a, b, c); keep.push(t);
  }
  return { pos, tri, keep };
}

/** A color per triangle, as a number into `list` ('' = the file gives none). */
function palette() {
  const list = [''], seen = new Map([['', 0]]);
  return { list, of(c) { const key = c || ''; let i = seen.get(key); if (i === undefined) { i = list.length; list.push(key); seen.set(key, i); } return i; } };
}

/** One STEP solid's colors, per triangle of its own list. */
function solidColors(s, colors) {
  const alpha = typeof s.alpha === 'number' && s.alpha < 0.995 ? '/' + Math.round(Math.max(0, s.alpha) * 100) / 100 : '';
  const own = s.colour ? hex(s.colour) + alpha : '';
  const out = new Array(s.indices.length / 3);
  for (let t = 0; t < out.length; t++) { const f = s.faceColours && s.faceColours[s.triFace[t]]; out[t] = colors.of(f ? hex(f) : own); }
  return out;
}

const trianglesIn = (r) => r.solids.reduce((n, s) => n + s.indices.length / 3, 0);

/** STEP → { pos, tri, color, list, from (triangles of the first read), notes } */
function fromStep(bytes, stage) {
  const onProgress = (done, total) => stage('read', total ? done / total : null);
  let r = readStep(bytes, { onProgress });
  const notes = [];
  const from = trianglesIn(r);
  let coarse = false;
  for (const times of [3, 9]) {
    const have = trianglesIn(r);
    // faceted and ready-made triangles are the same at any tolerance: do not read them again
    if (have <= L.LIMITS.triangles || r.solids.every((s) => s.kind === 'faceted' || s.kind === 'tessellated')) break;
    const next = readStep(bytes, { tol: r.tol * times / (coarse ? 3 : 1), onProgress });
    if (trianglesIn(next) > have * 0.95) break;   // flat or ready-made triangles: a coarser tolerance changes nothing
    r = next; coarse = true;
  }
  if (coarse) notes.push(word('lib.read.coarse'));
  for (const n of r.notes) notes.push(word(n.key, n.vars));
  if (r.solids.length > 1) notes.push(word('lib.read.solids', { n: r.solids.length }));
  stage('weld', null);
  const colors = palette(), pos = [], tri = [], color = [];
  const tol = Math.max(1e-4, r.tol * 0.05);
  for (let i = 0; i < r.solids.length; i++) {
    const s = r.solids[i], own = solidColors(s, colors), w = weld(s.positions, s.indices, tol);
    const base = pos.length / 3;
    for (const v of w.pos) pos.push(v);
    for (const v of w.tri) tri.push(base + v);
    for (const t of w.keep) color.push(own[t]);
    if (r.solids.length > 1) stage('weld', (i + 1) / r.solids.length);
  }
  return { pos, tri, color, list: colors.list, from, notes };
}

/** glTF / OBJ → the same shape. Left as the file has it unless it is over the limit (then joined, so it can be thinned). */
function fromMesh(bytes, kind, { name, units, upAxis }, stage) {
  const { mesh, notes } = L.meshFromFile(bytes, kind, { units, upAxis, colors: true, onProgress: (f) => stage('read', f) });
  if (!mesh) return { notes };
  const colors = palette();
  let color = new Array(Math.floor(mesh.indices.length / 3)).fill(0);
  for (const r of mesh.ranges || []) { const c = colors.of(r.color); for (let t = r.from; t <= r.to; t++) color[t] = c; }
  return { pos: mesh.positions, tri: mesh.indices, color, list: colors.list, from: color.length, name: mesh.name, notes, welded: false };
}

function joinVertices(m) {
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.pos.length; i++) { const k = i % 3, v = m.pos[i]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const w = weld(m.pos, m.tri, Math.max(1e-6, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 1e-6));
  return { ...m, pos: w.pos, tri: w.tri, color: w.keep.map((t) => m.color[t]), welded: true };
}

function thinTo(m, target, stage) {
  const onProgress = (f) => stage('thin', f);
  let r = thinMesh(m.pos, m.tri, target, { color: m.color, onProgress });
  let color = Array.from(r.keep, (t) => m.color[t]);
  if (r.tri.length / 3 > target) {   // the color borders held too much: thin across them
    const c2 = color;
    r = thinMesh(r.pos, r.tri, target, { color: c2, lockColors: false, onProgress });
    color = Array.from(r.keep, (t) => c2[t]);
  }
  return { ...m, pos: r.pos, tri: r.tri, color };
}

/** Triangles sorted by color → { tri, parts: CC-RENDER-PARTS text ('' = the file gives no color), note }. */
export function colorParts(tri, color, list) {
  const n = color.length;
  if (!n || color.every((c) => !list[c])) return { tri, parts: '', note: null };
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => color[a] - color[b] || a - b);
  const sorted = new Array(n * 3), ranges = [];
  for (let i = 0; i < n; i++) {
    const t = order[i], c = color[t];
    for (let k = 0; k < 3; k++) sorted[i * 3 + k] = tri[t * 3 + k];
    const last = ranges[ranges.length - 1];
    if (last && last.c === c) last.to = i; else ranges.push({ c, from: i, to: i });
  }
  const text = (rs) => rs.map((r) => r.from + '-' + r.to + ' ' + (list[r.c] || PLAIN)).join(';');
  const all = text(ranges);
  if (ranges.length <= PARTS_MAX && all.length <= PARTS_TEXT) return { tri: sorted, parts: all, note: null };
  // too many colors for one item: the color most of it has
  const main = ranges.filter((r) => list[r.c]).sort((a, b) => (b.to - b.from) - (a.to - a.from))[0];
  return { tri: sorted, parts: text([{ c: main.c, from: 0, to: n - 1 }]), note: word('lib.read.one_color', { n: ranges.length }) };
}

export function readSolid(bytes, kind, { name = '', units = null, upAxis = null, onStage = null } = {}) {
  const stage = (s, f = null) => onStage?.(s, f);
  stage('read', null);
  let m = kind === 'step' ? fromStep(bytes, stage) : fromMesh(bytes, kind, { name, units, upAxis }, stage);
  if (!m.pos) return { items: [], notes: m.notes };
  const limit = L.LIMITS.triangles;
  let target = limit;
  for (let round = 0; ; round++) {
    if (m.tri.length / 3 > target) {
      if (m.welded === false) { stage('weld', null); m = joinVertices(m); }
      stage('thin', 0);
      m = thinTo(m, target, stage);
    }
    stage('finish', null);
    const cp = colorParts(m.tri, m.color, m.list);
    const done = L.itemFromTriangles({ positions: m.pos, indices: cp.tri, name: m.name }, { name, notes: m.notes.slice() });
    const item = done.items[0];
    if (!item) return done;
    if (cp.parts) item.source_attrs['CC-RENDER-PARTS'] = cp.parts;
    const size = new TextEncoder().encode(JSON.stringify(item)).length;
    const room = L.LIMITS.bytes * 0.97;   // the Library adds a few fields of its own
    if (size > room && round < 4) { target = Math.floor((m.tri.length / 3) * (room / size) * 0.95); continue; }
    const removed = m.from - m.tri.length / 3;
    if (m.from > limit || round > 0) done.notes.push(word('lib.read.thinned', { removed: removed.toLocaleString('en-US'), from: m.from.toLocaleString('en-US') }));
    if (cp.note) done.notes.push(cp.note);
    return done;
  }
}
