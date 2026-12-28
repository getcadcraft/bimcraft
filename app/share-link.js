/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: codes and numbers only; share-ui.js and the start path put them in the person's words. */
/**
 * share-link.js (MW.1680): a link that holds the model itself. DOM-free: the app (share-ui.js, the start path), the assistant tools and
 * the Node test (bin/test-embed-bim.mjs) load it.
 *
 * The model is the IFC text the app saves, packed with deflate and written in base64url after the address's own '#'. A browser never
 * sends that part to a server.
 *
 *   #m1=<version>.<bytes>.<chars>.<name>.<data>
 *       version  format version of what follows (1)
 *       bytes    the IFC's length before packing
 *       chars    the length of <data>, so a cut link says how much is missing
 *       name     the file name, UTF-8, base64url
 *       data     the raw-deflate stream of the IFC, base64url
 *
 * packLink(bytes, name)        → '#m1=…'
 * linkKind(hash)               → null (not such a link) or the key's number ('1', or a later one this build cannot read)
 * readHeader(hash)             → { version, bytes, chars, name, data }        throws ShareError
 * openLink(hash, { before })   → { bytes: Uint8Array, name }                  throws ShareError; `before` = characters of the address before '#'
 * makeLink(base, fragment) · snippet(link) · lengthClass(n)
 */

export const KEY = 'm1';
export const VERSION = 1;
/** Most a link may unpack to, in bytes. A stream that goes on is stopped: a hostile link cannot fill the memory. */
export const MAX_UNPACKED = 20 * 1024 * 1024;
/** Longest link the command makes, in characters. */
export const MAX_LINK = 1500000;
/** Up to here a link works everywhere; up to the second, in browsers but some chat and mail programs cut it. */
export const EVERYWHERE = 2000;
export const BROWSERS = 32000;
export const MAX_NAME = 255;

export class ShareError extends Error {
  /** code: 'cut' | 'version' | 'bad' | 'toobig'; `more`: { have, need } for a cut link, { size } for one too big. */
  constructor(code, more = {}) { super('share link: ' + code); this.name = 'ShareError'; this.code = code; Object.assign(this, more); }
}

const CHUNK = 0x8000;
export function toBase64Url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += CHUNK) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromBase64Url(text) {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) throw new ShareError('bad');
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Run `bytes` through a (de)compression stream, stopping as soon as more than `max` bytes have come out. */
async function through(bytes, stream, max = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { reader.cancel().catch(() => { /* the stream is dropped */ }); throw new ShareError('bad'); }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** A file name with no folder and no control characters, at most 255 characters; 'model.ifc' when nothing is left. */
export function cleanName(name) {
  const n = String(name || '').replace(/[\u0000-\u001f\u007f\\/]/g, '').trim().slice(0, MAX_NAME);
  return !n ? 'model.ifc' : /\.ifc$/i.test(n) ? n : n.replace(/\.[^.]{1,12}$/, '') + '.ifc';
}

export async function packLink(bytes, name) {
  const data = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(String(bytes));
  if (data.length > MAX_UNPACKED) throw new ShareError('toobig', { size: data.length });
  const packed = toBase64Url(await through(data, new CompressionStream('deflate-raw')));
  return '#' + KEY + '=' + VERSION + '.' + data.length + '.' + packed.length + '.' + toBase64Url(new TextEncoder().encode(cleanName(name))) + '.' + packed;
}

export function linkKind(hash) {
  const m = /^#m([0-9]{1,3})=/.exec(String(hash || ''));
  return m ? m[1] : null;
}

export function readHeader(hash, before = 0) {
  const h = String(hash || '');
  const kind = linkKind(h);
  if (kind === null) throw new ShareError('bad');
  if (kind !== '1') throw new ShareError('version');
  const p = h.slice(h.indexOf('=') + 1).split('.');
  if (p[0] !== String(VERSION)) { if (/^[0-9]+$/.test(p[0]) && p.length > 1) throw new ShareError('version'); throw new ShareError('cut'); }
  if (p.length < 5) throw new ShareError('cut');   // cut inside the header: how much is missing is not known
  if (p.length > 5 || !/^[0-9]{1,12}$/.test(p[1]) || !/^[0-9]{1,12}$/.test(p[2])) throw new ShareError('bad');
  const bytes = Number(p[1]), chars = Number(p[2]), data = p[4];
  if (bytes > MAX_UNPACKED) throw new ShareError('toobig', { size: bytes });
  if (data.length < chars) throw new ShareError('cut', { have: before + h.length, need: before + h.length + (chars - data.length) });
  if (data.length > chars) throw new ShareError('bad');
  let name;
  try { name = new TextDecoder('utf-8', { fatal: true }).decode(fromBase64Url(p[3])); } catch { throw new ShareError('bad'); }
  return { version: VERSION, bytes, chars, name: cleanName(name), data };
}

export async function openLink(hash, { before = 0 } = {}) {
  const head = readHeader(hash, before);
  let out;
  try { out = await through(fromBase64Url(head.data), new DecompressionStream('deflate-raw'), head.bytes); } catch (e) { throw e instanceof ShareError ? e : new ShareError('bad'); }
  if (out.length !== head.bytes) throw new ShareError('bad');
  return { bytes: out, name: head.name };
}

/** The whole address: `base` is the app's page (no query, no '#'). `embed=view` lets the same link sit in a frame on an allowed site. */
export const makeLink = (base, fragment) => String(base).replace(/[?#].*$/, '') + '?embed=view' + fragment;

/** One frame tag, with the attributes the help of the framed model gives. The link holds only base64url and dots: nothing to escape but '&'. */
export const snippet = (link) => '<iframe src="' + String(link).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '" allow="fullscreen"></iframe>';

/** 'everywhere' · 'browsers' · 'paste' (browsers only, pasted by hand) · 'over' (the command refuses). */
export const lengthClass = (n) => (n <= EVERYWHERE ? 'everywhere' : n <= BROWSERS ? 'browsers' : n <= MAX_LINK ? 'paste' : 'over');
