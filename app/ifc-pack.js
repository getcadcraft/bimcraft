/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: file names and developer errors; the words a person reads come from lang/en.json (pack.*, open.ifczip.*). */
/**
 * ifc-pack.js — the other packagings of an IFC file: .ifczip (a zip holding one .ifc or .ifcxml), .ifcxml, JSON, SQLite and HDF5. Used by BimCraft's
 * Open and "Save a copy as", and by `cadcraft info`. DOM-free (CompressionStream / DecompressionStream). Its own small zip code:
 * an IFC file is far larger than the files a BCF zip holds, and only the one entry that is opened is inflated.
 *
 *   await unpackIfcZip(bytes)              → { name, data }              throws { code: 'open.ifczip.broken' | '.none' | '.big' }
 *   await packIfc(kind, bytes, base)       → { data, name, mime, issues }  kind 'ifczip' | 'ifcxml' | 'ifcjson' | 'sqlite' | 'hdf5'; bytes = STEP text of the model
 */
import { crc32 } from './bcf.js';

export const MAX_UNPACKED = 1.5 * 1024 * 1024 * 1024;
const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };

async function pipe(data, stream, limit) {
  const reader = new Blob([data]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) { await reader.cancel(); fail('open.ifczip.big'); }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** A zip holding one deflated file. */
export async function zipOne(name, data) {
  const packed = await pipe(data, new CompressionStream('deflate-raw'), Infinity);
  const n = new TextEncoder().encode(name), crc = crc32(data);
  if (data.length >= 0xffffffff) fail('open.ifczip.big');
  const rec = (sizes) => { const out = new Uint8Array(sizes.reduce((a, s) => a + Math.abs(s[0]), 0)); const dv = new DataView(out.buffer); let at = 0; for (const [len, v] of sizes) { if (len === 2) dv.setUint16(at, v, true); else dv.setUint32(at, v, true); at += len; } return out; };
  const fields = [[2, 20], [2, 0x0800], [2, 8], [2, 0], [2, 0x21], [4, crc], [4, packed.length], [4, data.length], [2, n.length], [2, 0]];
  const local = rec([[4, 0x04034b50], ...fields]);
  const central = rec([[4, 0x02014b50], [2, 20], ...fields, [2, 0], [2, 0], [2, 0], [4, 0], [4, 0]]);
  const cdAt = local.length + n.length + packed.length;
  const end = rec([[4, 0x06054b50], [2, 0], [2, 0], [2, 1], [2, 1], [4, central.length + n.length], [4, cdAt], [2, 0]]);
  return new Uint8Array(await new Blob([local, n, packed, central, n, end]).arrayBuffer());
}

/** The first .ifc or .ifcxml entry of a zip, in the order of its directory. */
export async function unpackIfcZip(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) fail('open.ifczip.broken');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  for (let k = 0; k < count; k++) {
    if (p + 46 > b.length || dv.getUint32(p, true) !== 0x02014b50) fail('open.ifczip.broken');
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const path = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nlen)).replace(/\\/g, '/');
    p += 46 + nlen + xlen + clen;
    const name = path.split('/').pop();
    if (!/\.(ifc|ifcxml)$/i.test(name) || name.startsWith('._') || path.startsWith('__MACOSX/')) continue;
    if (usize > MAX_UNPACKED) fail('open.ifczip.big');
    if (flags & 1 || (method !== 0 && method !== 8) || lho + 30 > b.length || dv.getUint32(lho, true) !== 0x04034b50) fail('open.ifczip.broken');
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    if (start + csize > b.length) fail('open.ifczip.broken');
    const raw = b.subarray(start, start + csize);
    let data;
    if (method === 0) data = raw.slice();
    else {
      try { data = await pipe(raw, new DecompressionStream('deflate-raw'), MAX_UNPACKED); } catch (e) { if (e.code) throw e; fail('open.ifczip.broken'); }
    }
    return { name, data };
  }
  return fail('open.ifczip.none');
}

export async function packIfc(kind, bytes, base) {
  if (kind === 'ifczip') return { data: await zipOne(base + '.ifc', bytes), name: base + '.ifczip', mime: 'application/zip', issues: [] };
  if (kind === 'ifcjson') {
    const { stepToIfcJson } = await import('./ifc/json.js');
    const j = stepToIfcJson(bytes, { name: base });
    return { data: j.data, name: base + '.json', mime: 'application/json', issues: j.issues };
  }
  if (kind === 'sqlite') {
    const { stepToIfcSqlite } = await import('./ifc-sqlite.js');
    const d = await stepToIfcSqlite(bytes);
    return { data: d.data, name: base + '.sqlite', mime: 'application/vnd.sqlite3', issues: d.issues };
  }
  if (kind === 'hdf5') {
    const { stepToIfcHdf5 } = await import('./ifc-hdf5.js');
    const d = await stepToIfcHdf5(bytes);
    return { data: d.data, name: base + '.h5', mime: 'application/x-hdf5', issues: d.issues };
  }
  // IFC2X3 has its own XML form (ifcXML2x3); IFC4 and IFC4x3 share the other one
  const head = new TextDecoder().decode(bytes.subarray(0, 4000));
  const two = /FILE_SCHEMA\s*\(\s*\(\s*'IFC2X3/i.test(head) || (!/FILE_SCHEMA/i.test(head) && /^IFC2X3/i.test((await import('./ifc/step.js')).scanStep(bytes).schema));
  const write = two ? (await import('./ifcxml2x3-write.js')).stepToIfcxml2x3 : (await import('./ifcxml-write.js')).stepToIfcxml;
  const r = write(bytes, { name: base });
  return { data: r.data, name: base + '.ifcxml', mime: 'application/xml', issues: r.issues };
}
