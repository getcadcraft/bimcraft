/* SPDX-License-Identifier: Apache-2.0 */
/**
 * parquet-read.mjs: a reader for the tests only (MW.1325): Thrift compact footer, schema, data pages v1, PLAIN, definition
 * levels as the RLE/bit-packed hybrid. Written from the public format description, apart from the writer, so that the two
 * check each other. readParquet(bytes) → { version, numRows, createdBy, names, types, columns: [[value | null]…] }
 */
export function readThrift(bytes, at = 0) {
  let p = at;
  const varint = () => { let v = 0, m = 1, b; do { b = bytes[p++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  const signed = () => { const v = varint(); return v % 2 ? -(v + 1) / 2 : v / 2; };
  const str = () => { const n = varint(), s = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(p, p + n)); p += n; return s; };
  const value = (type) => {
    if (type === 5 || type === 6) return signed();
    if (type === 8) return str();
    if (type === 12) return struct();
    if (type === 9) { const h = bytes[p++]; const n = h >> 4 === 15 ? varint() : h >> 4; return Array.from({ length: n }, () => value(h & 15)); }
    throw new Error('thrift type ' + type);
  };
  const struct = () => {
    const out = {};
    for (let id = 0; ;) {
      const h = bytes[p++];
      if (h === 0) return out;
      if (h === undefined) throw new Error('thrift ran past the end');
      id = h >> 4 ? id + (h >> 4) : signed();
      out[id] = value(h & 15);
    }
  };
  const v = struct();
  return { value: v, end: p };
}

export function readParquet(input) {
  const b = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const magic = (i) => String.fromCharCode(...b.subarray(i, i + 4));
  if (magic(0) !== 'PAR1' || magic(b.length - 4) !== 'PAR1') throw new Error('no PAR1 magic');
  const flen = dv.getUint32(b.length - 8, true), fat = b.length - 8 - flen;
  const foot = readThrift(b, fat);
  if (foot.end !== b.length - 8) throw new Error('footer length is wrong');
  const md = foot.value, schema = md[2], numRows = md[3], groups = md[4];
  if (schema[0][5] !== schema.length - 1) throw new Error('root child count');
  if (groups.length !== 1 || groups[0][3] !== numRows) throw new Error('one row group with every row');
  const names = [], types = [], columns = [];
  let end = 4, total = 0;
  schema.slice(1).forEach((el, k) => {
    const chunk = groups[0][1][k], meta = chunk[3], name = el[4], type = el[1];
    if (meta[3][0] !== name || meta[1] !== type || meta[4] !== 0 || meta[5] !== numRows || meta[6] !== meta[7]) throw new Error('column meta of ' + name);
    if (el[3] !== 1) throw new Error('column not optional: ' + name);
    if (type === 6 && !(el[6] === 0 && el[10] && el[10][1])) throw new Error('string column without the UTF8 type: ' + name);
    if (meta[9] !== end) throw new Error('page offset of ' + name);
    const head = readThrift(b, meta[9]), h = head.value;
    if (h[1] !== 0 || h[2] !== h[3] || h[5][1] !== numRows || h[5][2] !== 0 || h[5][3] !== 3) throw new Error('page header of ' + name);
    let p = head.end;
    end = p + h[3];
    total += end - meta[9];
    if (end - meta[9] !== meta[7]) throw new Error('chunk size of ' + name);
    const levels = [], llen = dv.getUint32(p, true), stop = p + 4 + llen;
    p += 4;
    const varint = () => { let v = 0, m = 1, c; do { c = b[p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; };
    while (p < stop) {
      const r = varint();
      if (r % 2) { for (let i = 0; i < (r - 1) / 2; i++) { const byte = b[p++]; for (let bit = 0; bit < 8; bit++) levels.push((byte >> bit) & 1); } }
      else { const v = b[p++]; for (let i = 0; i < r / 2; i++) levels.push(v); }
    }
    if (levels.length < numRows) throw new Error('levels short in ' + name);
    const values = [];
    for (let i = 0; i < numRows; i++) {
      if (!levels[i]) values.push(null);
      else if (type === 5) { values.push(dv.getFloat64(p, true)); p += 8; }
      else { const n = dv.getUint32(p, true); values.push(new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(p + 4, p + 4 + n))); p += 4 + n; }
    }
    if (p !== end) throw new Error('page length of ' + name);
    names.push(name); types.push(type === 5 ? 'double' : 'string'); columns.push(values);
  });
  if (end !== fat || groups[0][2] !== total) throw new Error('total size');
  return { version: md[1], numRows, createdBy: md[6], names, types, columns };
}

/** A CSV text (quoted fields, CRLF) → rows of strings; the BOM is skipped. */
export function readCsv(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\r' && s[i + 1] === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); i++; }
    else cell += c;
  }
  if (!rows.at(-1).length && !cell) rows.pop(); else rows.at(-1).push(cell);
  return rows;
}

/** Does the Parquet table say what the CSV says? → '' or the first difference. */
export function sameAsCsv(pq, csvText) {
  const [head, ...rows] = readCsv(csvText);
  if (head.length !== pq.names.length) return 'column count ' + head.length + ' / ' + pq.names.length;
  if (head.some((h, i) => h !== pq.names[i])) return 'names ' + head.join('|') + ' / ' + pq.names.join('|');
  if (rows.length !== pq.numRows) return 'row count ' + rows.length + ' / ' + pq.numRows;
  for (let r = 0; r < rows.length; r++) {
    for (let k = 0; k < head.length; k++) {
      const c = rows[r][k], v = pq.columns[k][r];
      const same = v === null ? c === '' : typeof v === 'number' ? c !== '' && Number(c) === v : c === v || c === "'" + v;   // the CSV guards formula-looking text
      if (!same) return 'row ' + r + ' ' + head[k] + ': ' + JSON.stringify(c) + ' / ' + JSON.stringify(v);
    }
  }
  return '';
}
