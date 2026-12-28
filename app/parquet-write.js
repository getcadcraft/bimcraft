/* SPDX-License-Identifier: Apache-2.0 */
/**
 * parquet-write.js: a small Parquet file writer of our own, written from the public format description (MW.1325). No DOM:
 * tools/bimcraft-test/parquet-write-test.mjs runs it in Node.
 *
 *   parquetTable(head, rows, { textColumns }) → Uint8Array     rows of cells, as a CSV writer takes them
 *   parquetFile(columns, { numRows }) → Uint8Array             columns = [{ name, type: 'string' | 'double', values }]
 *
 * What it writes: "PAR1", one row group, one data page (v1) a column, PLAIN values, no compression; every column is OPTIONAL,
 * so each page starts with its definition levels (bit width 1, RLE runs of the RLE/bit-packed hybrid); an empty cell (null,
 * undefined or '') is a null. The footer is FileMetaData in the Thrift compact protocol. No statistics.
 */
const MAGIC = [80, 65, 82, 49];   // PAR1
const TYPE = { double: 5, string: 6 };   // Type: DOUBLE, BYTE_ARRAY
const PLAIN = 0, RLE = 3, OPTIONAL = 1, UTF8 = 0;
const encoder = new TextEncoder();

/** A growing byte buffer. */
function buffer() {
  let a = new Uint8Array(256), n = 0;
  const room = (k) => { if (n + k <= a.length) return; const b = new Uint8Array(Math.max(a.length * 2, n + k)); b.set(a.subarray(0, n)); a = b; };
  const out = {
    get length() { return n; },
    byte(v) { room(1); a[n++] = v; },
    bytes(v) { room(v.length); a.set(v, n); n += v.length; },
    u32(v) { room(4); new DataView(a.buffer).setUint32(n, v, true); n += 4; },
    f64(v) { room(8); new DataView(a.buffer).setFloat64(n, v, true); n += 8; },
    /** Unsigned LEB128, exact up to 2^53 (no 32-bit shifts). */
    varint(v) { while (v >= 128) { out.byte((v % 128) + 128); v = Math.floor(v / 128); } out.byte(v); },
    done: () => a.slice(0, n),
  };
  return out;
}

// ---- Thrift compact protocol: a struct is [[field id, kind, value]…] in rising id order
const KIND = { i32: 5, i64: 6, str: 8, list: 9, struct: 12 };
const zigzag = (v) => (v >= 0 ? v * 2 : -v * 2 - 1);
function value(out, kind, v) {
  if (kind === 'i32' || kind === 'i64') out.varint(zigzag(v));
  else if (kind === 'str') { const b = encoder.encode(v); out.varint(b.length); out.bytes(b); }
  else if (kind === 'struct') struct(out, v);
  else {   // list: v = [element kind, items]
    const [of, items] = v;
    if (items.length < 15) out.byte(items.length * 16 + KIND[of]);
    else { out.byte(0xf0 + KIND[of]); out.varint(items.length); }
    for (const item of items) value(out, of, item);
  }
}
function struct(out, fields) {
  let last = 0;
  for (const [id, kind, v] of fields) {
    const delta = id - last;
    if (delta > 0 && delta < 16) out.byte(delta * 16 + KIND[kind]);
    else { out.byte(KIND[kind]); out.varint(zigzag(id)); }
    value(out, kind, v);
    last = id;
  }
  out.byte(0);
}
export function thriftBytes(fields) { const out = buffer(); struct(out, fields); return out.done(); }

// ---- pages
const isNull = (v) => v === null || v === undefined || v === '';

/** Definition levels (0 = null, 1 = a value) as RLE runs, with the 4-byte length before them. */
function levels(values, numRows) {
  const runs = buffer();
  for (let i = 0; i < numRows;) {
    const level = isNull(values[i]) ? 0 : 1;
    let j = i + 1;
    while (j < numRows && (isNull(values[j]) ? 0 : 1) === level) j++;
    runs.varint((j - i) * 2); runs.byte(level);
    i = j;
  }
  const out = buffer();
  out.u32(runs.length); out.bytes(runs.done());
  return out.done();
}

/** One column chunk: the page header and the page. */
function chunk(col, numRows) {
  const page = buffer();
  page.bytes(levels(col.values, numRows));
  for (let i = 0; i < numRows; i++) {
    const v = col.values[i];
    if (isNull(v)) continue;
    if (col.type === 'double') page.f64(Number(v));
    else { const b = encoder.encode(String(v)); page.u32(b.length); page.bytes(b); }
  }
  const head = thriftBytes([[1, 'i32', 0], [2, 'i32', page.length], [3, 'i32', page.length],
    [5, 'struct', [[1, 'i32', numRows], [2, 'i32', PLAIN], [3, 'i32', RLE], [4, 'i32', RLE]]]]);
  return { head, data: page.done() };
}

// ---- the file
export function parquetFile(columns, { numRows = columns[0]?.values.length || 0, createdBy = 'BimCraft parquet-write' } = {}) {
  const out = buffer();
  out.bytes(MAGIC);
  let total = 0;
  const chunks = columns.map((col) => {
    const at = out.length, c = chunk(col, numRows), size = c.head.length + c.data.length;
    out.bytes(c.head); out.bytes(c.data);
    total += size;
    return [[2, 'i64', at], [3, 'struct', [[1, 'i32', TYPE[col.type]], [2, 'list', ['i32', [PLAIN, RLE]]], [3, 'list', ['str', [col.name]]], [4, 'i32', 0],
      [5, 'i64', numRows], [6, 'i64', size], [7, 'i64', size], [9, 'i64', at]]]];
  });
  const schema = [[[4, 'str', 'schema'], [5, 'i32', columns.length]], ...columns.map((col) => [[1, 'i32', TYPE[col.type]], [3, 'i32', OPTIONAL], [4, 'str', col.name],
    ...(col.type === 'string' ? [[6, 'i32', UTF8], [10, 'struct', [[1, 'struct', []]]]] : [])])];
  const footer = thriftBytes([[1, 'i32', 1], [2, 'list', ['struct', schema]], [3, 'i64', numRows],
    [4, 'list', ['struct', [[[1, 'list', ['struct', chunks]], [2, 'i64', total], [3, 'i64', numRows]]]]], [6, 'str', createdBy]]);
  out.bytes(footer); out.u32(footer.length); out.bytes(MAGIC);
  return out.done();
}

/** Readers want different column names: a repeated one gets " (2)", " (3)"… */
function uniqueNames(head) {
  const seen = new Set();
  return head.map((h) => {
    const base = String(h);
    let name = base;
    for (let n = 2; seen.has(name); n++) name = base + ' (' + n + ')';
    seen.add(name);
    return name;
  });
}

/**
 * head = [name…], rows = [[cell…]…]. A column is a 64-bit float where every cell that has a value is a number, else text;
 * the columns listed in textColumns (indexes) are text whatever they hold.
 */
export function parquetTable(head, rows, { textColumns = [], createdBy } = {}) {
  const names = uniqueNames(head);
  const columns = names.map((name, k) => {
    const values = rows.map((r) => r[k]);
    const type = !textColumns.includes(k) && values.every((v) => isNull(v) || typeof v === 'number') ? 'double' : 'string';
    return { name, type, values: type === 'string' ? values.map((v) => (typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : v)) : values };
  });
  return parquetFile(columns, { numRows: rows.length, createdBy });
}
