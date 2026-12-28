/* SPDX-License-Identifier: Apache-2.0 */
/**
 * parquet-write-test.mjs: the Parquet writer alone (MW.1325), in Node:  node tools/bimcraft-test/parquet-write-test.mjs
 * [--keep <dir>] also writes the sample files, to open them with another Parquet tool.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readParquet, readThrift } from './parquet-read.mjs';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/bimcraft/dev');
const { parquetTable, thriftBytes } = await import(path.join(APP, 'parquet-write.js'));
const keep = process.argv.includes('--keep') ? process.argv[process.argv.indexOf('--keep') + 1] : null;
let good = 0, bad = 0;
const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond ? ' ' + JSON.stringify(detail) : '')); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const save = (name, bytes) => { if (keep) fs.writeFileSync(path.join(keep, name), bytes); };

console.log('== the Thrift compact bytes, worked by hand');
// field 1 i32 1 → 15 02; field 3 i64 -2 (delta 2, zigzag 3) → 26 03; field 6 "ab" → 38 02 61 62; field 30 i32 64 (delta 24: long form,
// id zigzag 60) → 05 3c 80 01; stop 00
const hand = [0x15, 0x02, 0x26, 0x03, 0x38, 0x02, 0x61, 0x62, 0x05, 0x3c, 0x80, 0x01, 0x00];
const made = [...thriftBytes([[1, 'i32', 1], [3, 'i64', -2], [6, 'str', 'ab'], [30, 'i32', 64]])];
ok(same(made, hand), 'a struct', made);
ok(same([...thriftBytes([[1, 'list', ['i32', [0, 3]]]])], [0x19, 0x25, 0x00, 0x06, 0x00]), 'a short list: size and type in one byte');
const long = [...thriftBytes([[1, 'list', ['i32', Array(15).fill(1)]]])];
ok(same(long.slice(0, 3), [0x19, 0xf5, 15]) && long.length === 19, 'a list of 15: f5 then the size', long);
ok(readThrift(Uint8Array.from(thriftBytes([[3, 'i64', 2 ** 40 + 5]]))).value[3] === 2 ** 40 + 5, 'a number past 32 bits');

console.log('== non-Latin letters and nulls');
const head = ['Id', 'Name', 'Length', 'Mixed', 'Empty', 'Name'];
const rows = [['a1', 'Stěna Ω', 1.5, 2, '', 'x'], ['a2', '壁 — جدار 🧱', '', 'two', null, 'y'], ['a3', '', -0.000001, 3, undefined, ''], ['101', '101', 1e15 + 1, '', '', 'z']];
const bytes = parquetTable(head, rows, { textColumns: [0] });
save('mixed.parquet', bytes);
const r = readParquet(bytes);
ok(r.numRows === 4 && r.version === 1 && r.createdBy, 'four rows');
ok(same(r.names, ['Id', 'Name', 'Length', 'Mixed', 'Empty', 'Name (2)']), 'column names, a repeated one numbered', r.names);
ok(same(r.types, ['string', 'string', 'double', 'string', 'double', 'string']), 'a number column is 64-bit float, a mixed one text', r.types);
ok(same(r.columns[1], ['Stěna Ω', '壁 — جدار 🧱', null, '101']), 'text comes back', r.columns[1]);
ok(same(r.columns[2], [1.5, null, -0.000001, 1e15 + 1]), 'numbers come back exactly, with nulls', r.columns[2]);
ok(same(r.columns[3], ['2', 'two', '3', null]), 'mixed column as text', r.columns[3]);
ok(same(r.columns[4], [null, null, null, null]), 'an all-empty column is all null');

console.log('== 0 rows and 10 000 rows');
const none = parquetTable(['GlobalId', 'Area'], [], { textColumns: [0] });
save('empty.parquet', none);
const z = readParquet(none);
ok(z.numRows === 0 && same(z.names, ['GlobalId', 'Area']) && z.columns.every((c) => c.length === 0), 'an empty table has its schema', z);
const many = Array.from({ length: 10000 }, (_, i) => ['id' + i, i % 3 ? i / 7 : '', i % 1000 < 500 ? 'wall ' + i : '']);
const big = parquetTable(['GlobalId', 'Area', 'Name'], many, { textColumns: [0] });
save('big.parquet', big);
const m = readParquet(big);
ok(m.numRows === 10000 && many.every((row, i) => row.every((v, k) => m.columns[k][i] === (v === '' ? null : v))), '10 000 rows read back the same');
const wide = parquetTable(Array.from({ length: 40 }, (_, i) => 'c' + i), [Array.from({ length: 40 }, (_, i) => i)]);
ok(same(readParquet(wide).columns.map((c) => c[0]), Array.from({ length: 40 }, (_, i) => i)), '40 columns (long list headers)');

console.log('\n' + good + ' passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
