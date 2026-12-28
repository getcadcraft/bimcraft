/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shading/outside.js: edit one of the file's pictures in another program. A "visit" writes the stored picture out as a PNG, takes
 * it back each time the file changes (or each time a file is handed in), and ends with Finish (one swap an undo step can run) or
 * Cancel (the first picture again). No DOM and no imports: the page supplies the decoding and shows the words.
 *
 *   startVisit({record, pixels, decode, encode64, put, others}) → Promise<Visit>
 *     record     the stored picture {name, mime, data (base64), avg}; changed IN PLACE, so everything that holds it follows
 *     pixels     the decoded picture the bakes read now (kept, so putting the first one back needs no decoding)
 *     decode(mime, bytes) → Promise<{pixels, w, h, avg}>   throws when the bytes are not a readable picture
 *     encode64(bytes) → base64
 *     put(pixels)   called after the record changed
 *     others() → the base64 length of all the file's other pictures
 *   visit.bytes() → the stored picture's bytes          visit.size → {w, h} of the first picture
 *   visit.watch(handle)    a file handle ({getFile() → {lastModified, size, arrayBuffer()}}) holding what was just written
 *   visit.poll() → {state: 'same' | 'busy' | 'vanished' | …take}     what happened to the watched file since the last look
 *   visit.reload() → as poll, but the file is read even when its time and size are as before
 *   visit.take(bytes) → {state: 'taken', w, h, resized} | {state: 'not_picture' | 'too_big' | 'ended'}
 *   visit.cancel() → bool (the first picture was put back)
 *   visit.finish() → {swap()} | null (nothing changed). swap() exchanges the first and the edited picture: undo and redo are both it
 *   folderNames(names, taken?) → a unique '<name>.png' for each, a number on a clash (case-insensitive)
 *   startFolderVisit({items: [{id, record, pixels}], decode, encode64, put(id, pixels), others(id), taken?}) → FolderVisit
 *     items[i]: {id, record, name, file, visit, state, size}   failed: [name] of pictures that could not be read
 *     watch(item, handle)   poll() / reload() → [{item, r}] for the pictures that changed or went wrong since the last look
 *     match(fileName) → item | null      take(fileName, bytes) → {item, r} | null
 *     cancel() → bool (every first picture is back)     finish() → {swap(), count} | null
 *   sniff(bytes) → 'image/png' | 'image/jpeg' | 'image/webp' | null
 *   fileName(name, suffix?) → a safe '<name><suffix>.png'
 *   guideLines(loops, W, H) → {lines: [[[x, y]]], copies, cut}   face outlines in tile units (v up) → closed lines in picture
 *                             pixels (y down); a face wider than one tile is folded onto the picture
 */
export const WATCH_MS = 1000;
/** What the file keeps (model.js addImage / setImages): one picture's base64, and all of them together. */
export const LIMIT_ONE = 24e6, LIMIT_ALL = 96e6;
const MAX_COPIES = 64;

export function sniff(b) {
  if (!b || b.length < 12) return null;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  const s = (i, w) => [...w].every((c, k) => b[i + k] === c.charCodeAt(0));
  return s(0, 'RIFF') && s(8, 'WEBP') ? 'image/webp' : null;
}

export function fileName(name, suffix = '') {
  const base = String(name || '').replace(/\.(png|jpe?g|webp)$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 80);
  return (base || 'picture') + suffix + '.png';   // i18n-ignore: a file name when the picture has none
}

export function bytesOf(base64) {
  const bin = atob(base64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

const fields = (r) => ({ mime: r.mime, data: r.data, avg: r.avg });

class Visit {
  constructor({ record, pixels, decode, encode64, put, others = () => 0 }) {
    Object.assign(this, { record, pixels, decode, encode64, put, others });
    this.first = { ...fields(record), pixels };
    this.handle = null;
    this.stamp = '';
    this.ended = false;
    this.seq = 0;
    this.size = { w: 0, h: 0 };
  }
  get changed() { return this.record.data !== this.first.data; }
  bytes() { return bytesOf(this.first.data); }
  _set(s) { this.record.mime = s.mime; this.record.data = s.data; this.record.avg = s.avg; this.pixels = s.pixels; this.put(s.pixels); }
  async watch(handle) {
    this.handle = handle;
    const f = await handle.getFile();
    this.stamp = f.lastModified + ':' + f.size;
  }
  async poll() {
    if (this.ended || !this.handle) return { state: 'ended' };
    let f;
    try { f = await this.handle.getFile(); } catch (e) { this.stamp = ''; return { state: 'vanished' }; }
    const stamp = f.lastModified + ':' + f.size;
    if (stamp === this.stamp) return { state: 'same' };
    let bytes;
    try { bytes = new Uint8Array(await f.arrayBuffer()); } catch (e) { return { state: 'busy' }; }   // still being written: next look
    if (this.ended) return { state: 'ended' };
    this.stamp = stamp;
    return this.take(bytes);
  }
  reload() { this.stamp = ''; return this.poll(); }
  async take(bytes) {
    if (this.ended) return { state: 'ended' };
    const seq = ++this.seq, mime = sniff(bytes);
    if (!mime) return { state: 'not_picture' };
    const chars = Math.ceil(bytes.length / 3) * 4;
    if (chars > LIMIT_ONE || chars + this.others() > LIMIT_ALL) return { state: 'too_big' };
    let d;
    try { d = await this.decode(mime, bytes); } catch (e) { return { state: 'not_picture' }; }
    if (this.ended || seq !== this.seq) return { state: 'ended' };   // finished meanwhile, or a newer one came
    this._set({ mime, data: this.encode64(bytes), avg: d.avg, pixels: d.pixels });
    return { state: 'taken', w: d.w, h: d.h, resized: d.w !== this.size.w || d.h !== this.size.h };
  }
  cancel() {
    if (this.ended) return false;
    this.ended = true;
    if (!this.changed) return false;
    this._set(this.first);
    return true;
  }
  finish() {
    if (this.ended) return null;
    this.ended = true;
    if (!this.changed) return null;
    let other = this.first;
    return { swap: () => { const now = { ...fields(this.record), pixels: this.pixels }; this._set(other); other = now; } };
  }
}

export async function startVisit(o) {
  const v = new Visit(o);
  const d = await o.decode(v.first.mime, v.bytes());
  v.size = { w: d.w, h: d.h };
  if (!v.pixels) v.pixels = v.first.pixels = d.pixels;
  return v;
}

export function folderNames(names, taken = []) {
  const used = new Set([...taken].map((n) => String(n).toLowerCase()));
  return names.map((name) => {
    let file = fileName(name);
    for (let i = 2; used.has(file.toLowerCase()); i++) file = fileName(name, ' ' + i);
    used.add(file.toLowerCase());
    return file;
  });
}

const stem = (n) => String(n || '').toLowerCase().replace(/\.(png|jpe?g|webp)$/, '');

class FolderVisit {
  constructor(items, failed) { this.items = items; this.failed = failed; this.ended = false; }
  get changed() { return this.items.some((i) => i.visit.changed); }
  watch(item, handle) { item.handle = handle; return item.visit.watch(handle); }
  /** Keep what came of a look; true when there is something new to say. */
  _note(item, r) {
    if (r.state === 'same' || r.state === 'busy' || r.state === 'ended') return false;
    const same = r.state !== 'taken' && item.state === r.state;
    item.state = r.state;
    if (r.state === 'taken') item.now = { w: r.w, h: r.h };
    return !same;
  }
  async _look(how) {
    const out = [];
    for (const item of this.items) {
      if (this.ended) break;
      if (!item.handle) continue;
      let r;
      try { r = await item.visit[how](); } catch (e) { r = { state: 'not_picture' }; }
      if (this._note(item, r)) out.push({ item, r });
    }
    return out;
  }
  poll() { return this._look('poll'); }
  reload() { for (const i of this.items) i.state = null; return this._look('reload'); }
  /** The item a handed-in file belongs to: its name, another picture extension, or a browser's ' (1)' copy of it. */
  match(name) {
    const at = (n) => this.items.find((i) => stem(i.file) === n) || null;
    const s = stem(name);
    return at(s) || at(s.replace(/ ?\(\d+\)$/, ''));
  }
  async take(name, bytes) {
    const item = this.match(name);
    if (!item || this.ended) return null;
    const r = await item.visit.take(bytes);
    this._note(item, r);
    return { item, r };
  }
  cancel() {
    if (this.ended) return false;
    this.ended = true;
    let any = false;
    for (const i of this.items) any = i.visit.cancel() || any;
    return any;
  }
  finish() {
    if (this.ended) return null;
    this.ended = true;
    const steps = this.items.map((i) => i.visit.finish()).filter(Boolean);
    if (!steps.length) return null;
    return { swap: () => { for (const s of steps) s.swap(); }, count: steps.length };
  }
}

export async function startFolderVisit({ items, decode, encode64, put, others = () => 0, taken = [] }) {
  const out = [], failed = [];
  const files = folderNames(items.map((i) => i.record.name || i.id), taken);
  for (const [k, { id, record, pixels }] of items.entries()) {
    const name = record.name || files[k];
    try {
      const visit = await startVisit({ record, pixels, decode, encode64, put: (p) => put(id, p), others: () => others(id) });
      out.push({ id, record, name, file: files[k], visit, handle: null, state: null, size: visit.size, now: null });
    } catch (e) { failed.push(name); }
  }
  return new FolderVisit(out, failed);
}

export function guideLines(loops, W, H) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of loops) for (const [u, v] of l) { if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
  if (![x0, y0, x1, y1].every(Number.isFinite)) return { lines: [], copies: 0, cut: false };
  // each loop is moved by whole tiles so that it starts in the picture; what crosses an edge is drawn from the other side too
  const lines = [], seen = new Set();
  const EPS = 1e-6;
  let cut = false;
  for (const l of loops) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [u, v] of l) { a = Math.min(a, u); c = Math.max(c, u); b = Math.min(b, v); d = Math.max(d, v); }
    if (!Number.isFinite(a + b + c + d)) continue;
    const i0 = Math.floor(a + EPS), i1 = Math.max(i0 + 1, Math.ceil(c - EPS)), j0 = Math.floor(b + EPS), j1 = Math.max(j0 + 1, Math.ceil(d - EPS));
    if ((i1 - i0) * (j1 - j0) > MAX_COPIES) cut = true;
    let n = 0;
    for (let i = i0; i < i1 && n < MAX_COPIES; i++) for (let j = j0; j < j1 && n < MAX_COPIES; j++, n++) {
      const line = l.map(([u, v]) => [(u - i) * W, (1 - (v - j)) * H]);
      const key = line.map((p) => p.map((q) => q.toFixed(2)).join(',')).join(';');
      if (!seen.has(key)) { seen.add(key); lines.push(line); }
    }
  }
  const across = Math.max(1, Math.ceil(x1 - x0 - EPS)), up = Math.max(1, Math.ceil(y1 - y0 - EPS));
  return { lines, copies: across * up, cut };
}
