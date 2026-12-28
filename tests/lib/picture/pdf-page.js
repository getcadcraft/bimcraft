/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — file-format code; the refusals go to an assistant's tool. */
/**
 * pdf-page.js — the picture of a scanned PDF page, read straight out of the file (MW.1607; canonical in lib/picture, hosts carry a byte copy
 * written by tools/picture/sync.mjs). For places with no canvas: nothing is drawn or decoded. A page is taken only when it holds exactly one
 * picture that covers it and that picture is JPEG coded; anything else (line work, text that shows, several pictures) is refused in words.
 * Written from the published PDF layout (ISO 32000): objects are found by reading the file, object streams are opened with the platform's
 * own inflate, the page tree and the page's content stream are followed. DOM-free; imports only picture.js.
 *
 *   await pdfPagePicture(bytes, n) → { jpeg, w, h, pageW, pageH, extentW, extentH, angle, pages }
 *     w, h          the JPEG's pixels
 *     pageW, pageH  the page as shown, in points (1/72 inch)
 *     extentW/H     the picture's size on the page in points, along its own pixel rows and columns
 *     angle         degrees anticlockwise the picture is turned on the shown page (0, 90, 180, 270)
 */
import { sniff } from './picture.js';

const MAX_BYTES = 200 * 1024 * 1024, MAX_INFLATE = 64 * 1024 * 1024;
const SAVE_AS = ' Save the page as a PNG and place that, or use the app window.';
const no = (why) => { throw Object.assign(new Error(why), { code: 'pdfpage' }); };
const notScan = (what) => no('This PDF page is not a single scanned picture (' + what + '), and without a window there is nothing to draw it with.' + SAVE_AS);

const WS = new Set([0, 9, 10, 12, 13, 32]), DELIM = new Set([...'()<>[]{}/%'].map((c) => c.charCodeAt(0)));
class Lex {
  constructor(s, i = 0) { this.s = s; this.i = i; }
  skip() {
    const s = this.s;
    for (;;) {
      while (this.i < s.length && WS.has(s.charCodeAt(this.i))) this.i++;
      if (s[this.i] !== '%') return;
      while (this.i < s.length && s[this.i] !== '\n' && s[this.i] !== '\r') this.i++;
    }
  }
  word() {
    const a = this.i, s = this.s;
    while (this.i < s.length && !WS.has(s.charCodeAt(this.i)) && !DELIM.has(s.charCodeAt(this.i))) this.i++;
    return s.slice(a, this.i);
  }
  /** One value: number, { n: name }, { r: object number }, [array], { d: {…} }, { str }, true / false / null, or { op: keyword }. */
  value(depth = 0) {
    if (depth > 40) no('This PDF is nested too deeply to read.');
    this.skip();
    const s = this.s, c = s[this.i];
    if (c === undefined) return undefined;
    if (c === '/') { this.i++; return { n: this.word().replace(/#([0-9A-Fa-f]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16))) }; }
    if (c === '(') {
      let open = 0;
      for (; this.i < s.length; this.i++) {
        const x = s[this.i];
        if (x === '\\') this.i++; else if (x === '(') open++; else if (x === ')' && --open === 0) break;
      }
      this.i++;
      return { str: true };
    }
    if (c === '<') {
      if (s[this.i + 1] !== '<') { const e = s.indexOf('>', this.i); this.i = e < 0 ? s.length : e + 1; return { str: true }; }
      this.i += 2;
      const d = {};
      for (;;) {
        this.skip();
        if (s.startsWith('>>', this.i)) { this.i += 2; return { d }; }
        const k = this.value(depth + 1);
        if (k === undefined) return { d };
        if (k.n === undefined) continue;
        d[k.n] = this.value(depth + 1);
      }
    }
    if (c === '[') {
      this.i++;
      const a = [];
      for (;;) {
        this.skip();
        if (s[this.i] === ']') { this.i++; return a; }
        const v = this.value(depth + 1);
        if (v === undefined) return a;
        a.push(v);
      }
    }
    if (DELIM.has(s.charCodeAt(this.i))) { this.i++; return { op: c }; }
    const w = this.word();
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) {
      if (/^\d+$/.test(w)) {   // "12 0 R"
        const back = this.i, m = /^[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+R(?![^\0\t\n\f\r ()<>\[\]{}\/%])/.exec(s.slice(this.i, this.i + 24));
        if (m) { this.i = back + m[0].length; return { r: +w }; }
      }
      return +w;
    }
    return w === 'true' ? true : w === 'false' ? false : w === 'null' ? null : { op: w };
  }
}

const latin1 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return s; };

async function inflate(b) {
  if (typeof DecompressionStream !== 'function') no('This PDF is compressed and this runtime cannot open it.' + SAVE_AS);
  const rd = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(), parts = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      n += value.length;
      if (n > MAX_INFLATE) no('A part of this PDF is too large to open.' + SAVE_AS);
      parts.push(value);
    }
  } catch (e) { if (e.code === 'pdfpage') throw e; if (!n) no('A compressed part of this PDF could not be read.' + SAVE_AS); }   // bytes after the end of a stream: what was read is kept
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const filtersOf = (doc, d) => [].concat(doc.get(d.Filter) ?? []).map((f) => doc.get(f)?.n);
/** A stream's bytes with its Flate layers undone; `keep` names a last filter that is left as it is (DCTDecode). */
async function decoded(doc, obj, keep = null) {
  let b = obj.stream;
  const f = filtersOf(doc, obj.d);
  for (let i = 0; i < f.length; i++) {
    if (keep && f[i] === keep && i === f.length - 1) return b;
    if (f[i] !== 'FlateDecode' && f[i] !== 'Fl') notScan('it uses the ' + f[i] + ' coding');
    const parms = [].concat(doc.get(obj.d.DecodeParms) ?? [])[i];
    if ((doc.get(parms)?.d?.Predictor ?? 1) > 1) notScan('a coding this reader does not open');
    b = await inflate(b);
  }
  if (keep) notScan('its picture is not JPEG coded');
  return b;
}

async function readDoc(bytes) {
  const s = latin1(bytes), objs = new Map(), re = /(?<![0-9])(\d{1,10})[\0\t\n\f\r ]+\d{1,5}[\0\t\n\f\r ]+obj(?![A-Za-z])/g;
  const doc = { get: (v) => (v && v.r !== undefined ? objs.get(v.r)?.v : v), obj: (v) => (v && v.r !== undefined ? objs.get(v.r) : null) };
  const packed = [];
  let root = null, locked = false, m;
  const trailer = (d) => { if (d.Root) root = d.Root; if (d.Encrypt) locked = true; };
  while ((m = re.exec(s))) {
    const lex = new Lex(s, re.lastIndex), v = lex.value();
    const rec = { v, at: m.index };
    lex.skip();
    if (v?.d && s.startsWith('stream', lex.i)) {
      let a = lex.i + 6;
      if (s[a] === '\r') a++;
      if (s[a] === '\n') a++;
      let len = typeof v.d.Length === 'number' ? v.d.Length : -1;
      if (len < 0 || !/^[\0\t\n\f\r ]*endstream/.test(s.slice(a + len, a + len + 24))) {
        const e = s.indexOf('endstream', a);
        len = e < 0 ? s.length - a : e - a;
        while (len > 0 && (s[a + len - 1] === '\n' || s[a + len - 1] === '\r')) len--;
      }
      rec.stream = bytes.subarray(a, a + len);
      rec.d = v.d;
      re.lastIndex = a + len;
      if (v.d.Type?.n === 'ObjStm') packed.push(rec);
      if (v.d.Type?.n === 'XRef') trailer(v.d);
    } else re.lastIndex = Math.max(re.lastIndex, lex.i);
    objs.set(+m[1], rec);   // a later definition (an update appended to the file) wins
  }
  for (let t = s.indexOf('trailer'); t >= 0; t = s.indexOf('trailer', t + 7)) { const v = new Lex(s, t + 7).value(); if (v?.d) trailer(v.d); }
  if (locked) no('This PDF is encrypted; its pages cannot be read without a window.' + SAVE_AS);
  for (const rec of packed) {
    const text = latin1(await decoded(doc, rec)), head = new Lex(text), pairs = [];
    for (let i = 0; i < (Number(rec.d.N) || 0) && i < 100000; i++) pairs.push([head.value(), head.value()]);
    for (const [num, off] of pairs) {
      const had = objs.get(num);
      if (had && had.at > rec.at) continue;
      objs.set(num, { v: new Lex(text, Number(rec.d.First) + off).value(), at: rec.at });
    }
  }
  if (!root) for (const o of objs.values()) if (o.v?.d?.Type?.n === 'Catalog') root = { d: o.v.d };
  return { doc, catalog: doc.get(root)?.d };
}

function pagesOf(doc, catalog) {
  const out = [], seen = new Set();
  const walk = (ref, inherit, depth) => {
    const d = doc.get(ref)?.d;
    if (!d || depth > 40 || (ref.r !== undefined && seen.has(ref.r)) || out.length > 5000) return;
    seen.add(ref.r);
    const next = { ...inherit };
    for (const k of ['MediaBox', 'CropBox', 'Rotate', 'Resources']) if (d[k] !== undefined) next[k] = d[k];
    const kids = doc.get(d.Kids);
    if (Array.isArray(kids)) for (const k of kids) walk(k, next, depth + 1);
    else out.push({ ...next, d });
  };
  walk(catalog.Pages, {}, 0);
  return out;
}

const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
const PAINT = new Set(['S', 's', 'f', 'F', 'f*', 'B', 'B*', 'b', 'b*', 'sh']);
const TEXT = new Set(['Tj', 'TJ', "'", '"']);

/** The pictures a content stream draws, with the matrix each is drawn under. Refuses anything else that would show. */
async function pictures(doc, data, resources, ctm, found, depth) {
  const lex = new Lex(latin1(data)), res = doc.get(resources)?.d || {}, xo = doc.get(res.XObject)?.d || {};
  const stack = [];
  let args = [], tr = 0, count = 0;
  for (;;) {
    const v = lex.value();
    if (v === undefined) return;
    if (!v || v.op === undefined) { args.push(v); if (args.length > 64) args.shift(); continue; }
    const op = v.op;
    if (++count > 20000) notScan('it holds a great deal of drawing');
    if (op === 'q') stack.push([ctm, tr]);
    else if (op === 'Q') { const p = stack.pop(); if (p) [ctm, tr] = p; }
    else if (op === 'cm') { const n = args.slice(-6); if (n.length === 6 && n.every((x) => typeof x === 'number')) ctm = mul(n, ctm); }
    else if (op === 'Tr') tr = args[args.length - 1];
    else if (op === 'BI') notScan('its picture is written inside the page');
    else if (PAINT.has(op)) notScan('it has line work or fills');
    else if (TEXT.has(op)) { if (tr !== 3) notScan('it has text that shows'); }
    else if (op === 'Do') {
      const o = doc.obj(xo[args[args.length - 1]?.n]);
      if (!o?.stream) notScan('it draws something this reader cannot find');
      const sub = o.d.Subtype?.n;
      if (sub === 'Image') { found.push({ obj: o, ctm }); if (found.length > 1) notScan('it holds more than one picture'); }
      else if (sub === 'Form' && depth < 3) {
        const m = doc.get(o.d.Matrix);
        await pictures(doc, await decoded(doc, o), o.d.Resources ?? resources, Array.isArray(m) && m.length === 6 ? mul(m, ctm) : ctm, found, depth + 1);
      } else notScan('it draws something else');
    }
    args = [];
  }
}

function colourOk(doc, v) {
  const c = doc.get(v);
  if (c === undefined) return true;
  if (c?.n) return c.n === 'DeviceGray' || c.n === 'DeviceRGB';
  if (!Array.isArray(c)) return false;
  const kind = doc.get(c[0])?.n;
  if (kind === 'CalGray' || kind === 'CalRGB') return true;
  if (kind !== 'ICCBased') return false;
  const n = doc.obj(c[1])?.d?.N;
  return n === 1 || n === 3;
}

export async function pdfPagePicture(bytes, n = 1) {
  if (bytes.length > MAX_BYTES) no('This PDF is over ' + MAX_BYTES / 1048576 + ' MB.');
  const { doc, catalog } = await readDoc(bytes);
  if (!catalog) no('This PDF could not be read.' + SAVE_AS);
  const pages = pagesOf(doc, catalog);
  if (!pages.length) no('This PDF has no pages that can be read.' + SAVE_AS);
  if (!Number.isInteger(n) || n < 1 || n > pages.length) no('This PDF has ' + pages.length + ' page' + (pages.length > 1 ? 's' : '') + '; there is no page ' + n + '.');
  const p = pages[n - 1];
  const box = (v) => { const a = doc.get(v); return Array.isArray(a) && a.length === 4 ? a.map((x) => Number(doc.get(x))) : null; };
  const media = box(p.MediaBox) || [0, 0, 612, 792], crop = box(p.CropBox);
  const norm = (a) => [Math.min(a[0], a[2]), Math.min(a[1], a[3]), Math.max(a[0], a[2]), Math.max(a[1], a[3])];
  let view = norm(media);
  if (crop) { const c = norm(crop); view = [Math.max(view[0], c[0]), Math.max(view[1], c[1]), Math.min(view[2], c[2]), Math.min(view[3], c[3])]; }
  const W = view[2] - view[0], H = view[3] - view[1], unit = Number(p.d.UserUnit) > 0 ? Number(p.d.UserUnit) : 1;
  if (!(W > 0) || !(H > 0)) no('This PDF page has no size.');
  const contents = doc.get(p.d.Contents), list = Array.isArray(contents) ? contents : [p.d.Contents];
  const parts = [];
  for (const c of list) { const o = doc.obj(c); if (o?.stream) parts.push(await decoded(doc, o), new Uint8Array([10])); }
  const data = new Uint8Array(parts.reduce((a, b) => a + b.length, 0));
  let at = 0;
  for (const b of parts) { data.set(b, at); at += b.length; }
  const found = [];
  await pictures(doc, data, p.Resources, [1, 0, 0, 1, 0, 0], found, 0);
  if (!found.length) notScan('it has no picture: it is drawn with lines or text');
  const { obj, ctm: [a, b, c, d, e, f] } = found[0];
  if (obj.d.ImageMask || obj.d.SMask || obj.d.Mask || obj.d.Decode) notScan('its picture is masked or recoded');
  if (!colourOk(doc, obj.d.ColorSpace)) notScan('its picture is in a color space this reader does not place');
  const deg = Math.atan2(b, a) * 180 / Math.PI, turn = Math.round(deg / 90) * 90;
  if (Math.abs(deg - turn) > 0.2 || a * d - b * c <= 0 || Math.abs(a * c + b * d) > 0.01 * Math.hypot(a, b) * Math.hypot(c, d)) notScan('its picture is skewed or mirrored');
  const xs = [e, e + a, e + c, e + a + c], ys = [f, f + b, f + d, f + b + d];
  const tol = 0.02 * Math.max(W, H);
  if (Math.abs(Math.min(...xs) - view[0]) > tol || Math.abs(Math.max(...xs) - view[2]) > tol || Math.abs(Math.min(...ys) - view[1]) > tol || Math.abs(Math.max(...ys) - view[3]) > tol) notScan('its picture does not cover the page');
  const jpeg = new Uint8Array(await decoded(doc, obj, 'DCTDecode'));
  const info = sniff(jpeg);
  if (info?.kind !== 'jpeg') notScan('its picture is not JPEG coded');
  const extentW = Math.hypot(a, b) * unit, extentH = Math.hypot(c, d) * unit;
  if (Math.abs(extentW / info.w / (extentH / info.h) - 1) > 0.02) notScan('its pixels are not square');
  const rot = ((Math.round((Number(doc.get(p.Rotate)) || 0) / 90) * 90) % 360 + 360) % 360, side = rot % 180 === 90;
  return { jpeg, w: info.w, h: info.h, pageW: (side ? H : W) * unit, pageH: (side ? W : H) * unit, extentW, extentH, angle: ((turn - rot) % 360 + 360) % 360, pages: pages.length };
}
