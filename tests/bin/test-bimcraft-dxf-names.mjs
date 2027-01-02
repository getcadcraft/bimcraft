#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-dxf-names.mjs — the names in a DXF (dxf-model.js): a name with letters beyond plain ASCII, which a file before version 2007 holds as
 * \U+XXXX, comes in as it was typed, and an object whose layer is written in other capitals is on the layer the table has.
 *
 *   node bin/test-bimcraft-dxf-names.mjs [--verbose]        (npm test; or node tests/bin/test-bimcraft-dxf-names.mjs from the clone)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');   // in .cc-test (npm test), or straight from the clone (tests/bin)
const VERBOSE = process.argv.includes('--verbose');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const { readDxfModel } = await imp('dxf-model.js');
const { itemsFromDwg } = await imp('libitem.js');

let pass = 0, fail = 0;
const same = (got, want, name) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) { pass++; if (VERBOSE) console.log('  ok  ' + name); } else { fail++; console.log(`  FAIL ${name}\n       wanted: ${w}\n       got:    ${g}`); } };

const g = (...a) => a.join('\n') + '\n';
const section = (name, ...body) => g(0, 'SECTION', 2, name) + body.join('') + g(0, 'ENDSEC');
const layer = (name, color = 1) => g(0, 'LAYER', 2, name, 70, 0, 62, color, 6, 'CONTINUOUS');
const line = (lay) => g(0, 'LINE', 8, lay, 10, 0, 20, 0, 11, 30, 21, 24);
const dxf = (layers, blocks, ents) => section('HEADER', g(9, '$ACADVER', 1, 'AC1015', 9, '$INSUNITS', 70, 1)) + section('TABLES', g(0, 'TABLE', 2, 'LAYER'), ...layers, g(0, 'ENDTAB')) + section('BLOCKS', ...blocks) + section('ENTITIES', ...ents) + g(0, 'EOF');
const block = (name, ...body) => g(0, 'BLOCK', 8, '0', 2, name, 70, 0, 10, 0, 20, 0) + body.join('') + g(0, 'ENDBLK', 8, '0');
const inSpace = (m) => m.blocks.find((b) => b.name === '*Model_Space').entities;

let m = readDxfModel(dxf([layer('W\\U+00E4nde')], [block('St\\U+00FChl', line('W\\U+00E4nde'))], [line('W\\U+00E4nde'), g(0, 'INSERT', 8, 'W\\U+00E4nde', 2, 'St\\U+00FChl', 10, 0, 20, 0)]));
same(m.tables.layers.map((l) => l.name), ['Wände'], 'a layer has the name that was typed');
same(inSpace(m).map((e) => e.layer), ['Wände', 'Wände'], 'and so have the objects on it');
same(m.blocks.some((b) => b.name === 'Stühl'), true, 'and a block');
same(itemsFromDwg(m, { fileName: 'a.dxf' }).items.map((i) => i.name), ['Stühl'], 'a Library item made of that block is named so');

m = readDxfModel(dxf([layer('Walls', -1)], [block('Chair', line('walls'))], [line('WALLS'), line('Walls'), line('Roof')]));
same(inSpace(m).map((e) => e.layer), ['Walls', 'Walls', 'Roof'], 'a layer written in other capitals is the one of the table; one that is not in it stays');
same(m.blocks.find((b) => b.name === 'Chair').entities.map((e) => e.layer), ['Walls'], 'in a block too');
m = readDxfModel(dxf([layer('Walls'), layer('WALLS', 3)], [], [line('Walls'), line('WALLS')]));
same(inSpace(m).map((e) => e.layer), ['Walls', 'WALLS'], 'two layers the table lists apart stay apart');
m = readDxfModel(dxf([layer('W\\U+00E4nde')], [], [line('W\\U+00C4NDE')]));
same(inSpace(m).map((e) => e.layer), ['Wände'], 'both at once');
m = readDxfModel(dxf([layer('0')], [], [g(0, 'DIMENSION', 8, '0', 2, '*D1', 3, 'Ma\\U+00DF', 10, 0, 20, 0, 70, 0), g(0, 'LEADER', 8, '0', 3, 'Ma\\U+00DF', 76, 2, 10, 0, 20, 0, 10, 5, 20, 5), g(0, 'TOLERANCE', 8, '0', 3, 'Ma\\U+00DF', 10, 0, 20, 0, 1, 'x')]));
same(inSpace(m).map((e) => e.style), ['Maß', 'Maß', 'Maß'], 'the dimension style of a dimension, a leader and a tolerance');
m = readDxfModel(dxf([], [], [g(0, 'TEXT', 8, '0', 10, 0, 20, 0, 40, 1, 1, 'C:\\Temp T\\U+00FCr', 7, 'Standard')]));
same(inSpace(m)[0].value, 'C:\\Temp T\\U+00FCr', 'the words of a text are left to what draws them, as before');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
