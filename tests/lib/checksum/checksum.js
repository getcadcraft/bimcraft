/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: no words; the apps say what a result means */
/**
 * checksum.js — the content checksum a saved file carries (MW.1726). CANONICAL: apps hold byte copies under dev/checksum/
 * (node tools/checksum/sync.mjs). DOM-free and synchronous; the command line imports it from here.
 *
 * IFC (STEP): exactly one line  /* CadCraft-Checksum: sha256 <64 hex> (a STEP comment)  directly after the "HEADER;" line.
 * JSON projects: the line  "checksum": "sha256:<64 hex>",  (two spaces before it) directly after the opening "{".
 * Both: the SHA-256 of the file's bytes (UTF-8) with that whole line, its line end included, left out. Line ends are not folded.
 *
 *   sha256Hex(bytes | string | [pieces]) → 64 hex
 *   stampIfc(input) / stampJson(input) → the same kind of thing (string or Uint8Array) with a fresh line; an old one is replaced
 *   stampIfcAsync(input, onProgress) → the same as stampIfc, in slices (a page stays awake on a large file)
 *   check(input) → { state: 'match' | 'changed' | 'none', kind: 'ifc' | 'json' | null, found, expected }
 */
const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);

/** A running SHA-256 (FIPS 180-4) over typed arrays, fed in pieces so a large file is not copied whole. */
class Sha256 {
  constructor() { this.h = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]); this.w = new Int32Array(64); this.block = new Uint8Array(64); this.fill = 0; this.length = 0; }
  compress(b, o) {
    const w = this.w, h = this.h;
    for (let i = 0; i < 16; i++, o += 4) w[i] = (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3];
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      w[i] = (w[i - 16] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + w[i - 7] + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0;
    }
    let a = h[0], bb = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += bb; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  }
  update(b) {
    let i = 0; const n = b.length; this.length += n;
    if (this.fill) {
      while (i < n && this.fill < 64) this.block[this.fill++] = b[i++];
      if (this.fill < 64) return this;
      this.compress(this.block, 0); this.fill = 0;
    }
    for (; i + 64 <= n; i += 64) this.compress(b, i);
    while (i < n) this.block[this.fill++] = b[i++];
    return this;
  }
  hex() {
    const bits = this.length * 8, pad = new Uint8Array(((this.fill < 56 ? 56 : 120) - this.fill) + 8), at = pad.length - 8;
    pad[0] = 0x80;
    const dv = new DataView(pad.buffer); dv.setUint32(at, Math.floor(bits / 4294967296)); dv.setUint32(at + 4, bits >>> 0);
    this.update(pad);
    return Array.from(this.h, (x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
}

const enc = new TextEncoder();
const STEP = 1 << 18;
/** Feed a string (as UTF-8, a slice at a time, never splitting a surrogate pair) or bytes. */
function feed(sha, piece) {
  if (typeof piece !== 'string') { sha.update(piece); return; }
  for (let i = 0; i < piece.length;) {
    let end = Math.min(piece.length, i + STEP);
    const c = piece.charCodeAt(end - 1);
    if (end < piece.length && c >= 0xd800 && c <= 0xdbff) end++;
    sha.update(enc.encode(piece.slice(i, end)));
    i = end;
  }
}
export function sha256Hex(input) {
  const sha = new Sha256();
  for (const p of Array.isArray(input) ? input : [input]) feed(sha, p instanceof ArrayBuffer ? new Uint8Array(p) : p);
  return sha.hex();
}

const HEAD = 1 << 16;
const asInput = (x) => (typeof x === 'string' ? x : x instanceof Uint8Array ? x : ArrayBuffer.isView(x) ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : new Uint8Array(x));
/** The first part as one character per byte (bytes) or as it is (string): ASCII offsets are the same as in the input. */
function headOf(x) {
  if (typeof x === 'string') return x.slice(0, HEAD);
  let s = '';
  for (let i = 0, n = Math.min(x.length, HEAD); i < n; i += 8192) s += String.fromCharCode.apply(null, x.subarray(i, Math.min(n, i + 8192)));
  return s;
}
const cut = (x, a, b) => (typeof x === 'string' ? x.slice(a, b) : x.subarray(a, b));
const BOM = '(?:\\uFEFF|\\xEF\\xBB\\xBF)?';
const RE_IFC_START = new RegExp('^' + BOM + '\\s*ISO-10303-21\\s*;');
const RE_JSON_START = new RegExp('^' + BOM + '\\s*\\{');
const RE_JSON_OPEN = new RegExp('^' + BOM + '\\{(\\r?\\n)?');
const RE_HEADER = /(?:^|\n)HEADER;(\r?\n)/;
const LINE = { ifc: /^\/\* CadCraft-Checksum: sha256 ([0-9a-f]{64}) \*\/\r?\n/, json: /^ {2}"checksum": "sha256:([0-9a-f]{64})",\r?\n/ };
const RE_IFC_ANY = /^\/\* CadCraft-Checksum: sha256 [0-9a-f]{64} \*\/\r?\n/gm;
export const kindOf = (input) => { const h = headOf(asInput(input)).slice(0, 512); return RE_IFC_START.test(h) ? 'ifc' : RE_JSON_START.test(h) ? 'json' : null; };

/** Where the line belongs: → { at, eol } (character or byte offset just after "HEADER;\n" or "{\n"), else null. */
function place(kind, head) {
  if (kind === 'ifc') { const m = RE_HEADER.exec(head); return m ? { at: m.index + m[0].length, eol: m[1] } : null; }
  const m = RE_JSON_OPEN.exec(head);
  return m ? { at: m[0].length, eol: m[1] || '' } : null;
}

/** What the file says and the two pieces the sum runs over, or { none } when there is no line at its place. */
function read(input) {
  const x = asInput(input), head = headOf(x), kind = kindOf(x);
  const none = { none: { state: 'none', kind, found: null, expected: null } };
  if (!kind) return none;
  const p = place(kind, head);
  if (!p || (kind === 'json' && !p.eol)) return none;
  const m = LINE[kind].exec(head.slice(p.at, p.at + 128));
  if (!m) return none;
  return { kind, found: m[1], pieces: [cut(x, 0, p.at), cut(x, p.at + m[0].length, x.length)] };
}
const said = (q, expected) => ({ state: expected === q.found ? 'match' : 'changed', kind: q.kind, found: q.found, expected });

export function check(input) {
  const q = read(input);
  return q.none || said(q, sha256Hex(q.pieces));
}

/** check for a large file on a page (the same answer, with pauses). */
export async function checkAsync(input, onProgress = null) {
  const q = read(input);
  return q.none || said(q, await hexAsync(q.pieces, onProgress));
}

/** The sum of pieces in slices, with a pause after each, so a page keeps drawing; onProgress(0..1). */
async function hexAsync(pieces, onProgress) {
  const SLICE = 1 << 22, sha = new Sha256(), total = pieces.reduce((n, p) => n + p.length, 0) || 1;
  let done = 0;
  for (const piece of pieces) for (let i = 0; i < piece.length;) {
    let end = Math.min(piece.length, i + SLICE);
    if (typeof piece === 'string' && end < piece.length && (piece.charCodeAt(end - 1) & 0xfc00) === 0xd800) end++;
    feed(sha, cut(piece, i, end));
    done += end - i; i = end;
    onProgress?.(Math.min(1, done / total));
    await new Promise((r) => setTimeout(r, 0));
  }
  return sha.hex();
}

function assemble(x, pieces, line) {
  if (typeof x === 'string') return pieces[0] + line + pieces.slice(1).join('');
  const add = enc.encode(line);
  const out = new Uint8Array(pieces.reduce((n, p) => n + p.length, add.length));
  out.set(pieces[0], 0); out.set(add, pieces[0].length);
  let o = pieces[0].length + add.length;
  for (let i = 1; i < pieces.length; i++) { out.set(pieces[i], o); o += pieces[i].length; }
  return out;
}

/** The pieces of an IFC file around the line's place (older lines in its header cut out), else null. */
function ifcParts(x) {
  const head = headOf(x), p = kindOf(x) === 'ifc' ? place('ifc', head) : null;
  if (!p) return null;
  const endsec = head.indexOf('ENDSEC;', p.at);
  const old = [...head.slice(0, endsec < 0 ? head.length : endsec).matchAll(RE_IFC_ANY)].filter((m) => m.index >= p.at);
  const pieces = [cut(x, 0, p.at)];
  let from = p.at;
  for (const m of old) { pieces.push(cut(x, from, m.index)); from = m.index + m[0].length; }
  pieces.push(cut(x, from, x.length));
  return { pieces, eol: p.eol };
}
const ifcLine = (hex, eol) => '/* CadCraft-Checksum: sha256 ' + hex + ' */' + eol;

/** An IFC file's text or bytes with a fresh checksum line (any older one in its header removed). Not STEP text: returned as it is. */
export function stampIfc(input) {
  const x = asInput(input), q = ifcParts(x);
  return q ? assemble(x, q.pieces, ifcLine(sha256Hex(q.pieces), q.eol)) : input;
}

/** stampIfc for a large file on a page: the same result, hashed in slices with a pause between them; onProgress(0..1). */
export async function stampIfcAsync(input, onProgress = null) {
  const x = asInput(input), q = ifcParts(x);
  return q ? assemble(x, q.pieces, ifcLine(await hexAsync(q.pieces, onProgress), q.eol)) : input;
}

/** A project file's JSON text or bytes with a fresh checksum line. Anything that is not an object with keys: returned as it is. */
export function stampJson(input) {
  const x = asInput(input), head = headOf(x), p = kindOf(x) === 'json' ? place('json', head) : null;
  if (!p) return input;
  const old = p.eol ? LINE.json.exec(head.slice(p.at, p.at + 128)) : null;
  const rest = p.at + (old ? old[0].length : 0);
  if (/^\s*\}/.test(head.slice(rest, rest + 64))) return input;   // {} has no key to stand before
  const eol = p.eol || '\n';
  const pieces = [cut(x, 0, p.at), cut(x, rest, x.length)];
  if (!p.eol) {   // one-line JSON: the line end after "{" is added, and counted like the rest of the file
    if (typeof x === 'string') pieces[0] += eol;
    else { const a = new Uint8Array(p.at + 1); a.set(x.subarray(0, p.at)); a[p.at] = 10; pieces[0] = a; }
  }
  return assemble(x, pieces, '  "checksum": "sha256:' + sha256Hex(pieces) + '",' + eol);
}

/** Stamp by what the input is (IFC or a JSON project); anything else comes back as it is. */
export const stamp = (input) => (kindOf(input) === 'ifc' ? stampIfc(input) : kindOf(input) === 'json' ? stampJson(input) : input);
