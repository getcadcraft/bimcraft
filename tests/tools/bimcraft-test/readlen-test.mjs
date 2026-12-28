#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// readlen-test.mjs — MW.1780: what a length box reads (bimcraft/dev/model-units.js readLen, parseLen, parseTyped) and why it refuses.
//   node tools/bimcraft-test/readlen-test.mjs
import assert from 'node:assert/strict';
const M = await import(new URL('../../public_html/assets/apps/bimcraft/dev/model-units.js', import.meta.url));
const IN = 25.4, FT = 304.8;
let n = 0;
const ok = (u, text, mm, opt) => { const r = M.readLen(text, u, { comma: false, ...opt }); n++; assert.ok(r.ok, u + ' ' + text + ' refused: ' + r.code); assert.ok(Math.abs(r.mm - mm) < 1e-6, u + ' ' + text + ' = ' + r.mm + ', not ' + mm); };
const no = (u, text, code, opt) => { const r = M.readLen(text, u, { comma: false, ...opt }); n++; assert.equal(r.ok, false, u + ' ' + text + ' read as ' + r.mm); assert.equal(r.code, code, u + ' ' + text); };

// millimetres
ok('mm', '2400/3', 800); ok('mm', '1200 + 45mm', 1245); ok('mm', '1200+45', 1245); ok('mm', '6"', 6 * IN); ok('mm', '-500', -500); ok('mm', '+500', 500);
ok('mm', '2\' 6 1/2"', 774.7); ok('mm', "12'-6\"", 3810); ok('mm', '2*450mm', 900); ok('mm', '450mm*2', 900); ok('mm', '(1200+300)/2', 750);
ok('mm', '1.5m - 200', 1300); ok('mm', '3 m', 3000); ok('mm', '2.5 dm', 250); ok('mm', '-(100+50)', -150); ok('mm', '1200 × 2', 2400); ok('mm', '900 ÷ 3', 300);
ok('mm', '1,200', 1200); ok('mm', '12,000', 12000); ok('mm', '0,500', 0.5); ok('mm', '1,5', 1.5); ok('mm', '  3200  ', 3200); ok('mm', '−40', -40); ok('mm', '-6"', -6 * IN);
// a decimal comma where the display language writes one
ok('mm', '1,200', 1.2, { comma: true }); ok('m', '2,5', 2500, { comma: true }); ok('m', '1,5 + 0,5', 2000, { comma: true });
// metres, centimetres
ok('m', '3', 3000); ok('m', '6 1/2', 6500); ok('m', '1.2+300mm', 1500); ok('cm', '30', 300); ok('cm', '30+5mm', 305);
// decimal feet and inches
ok('ftdec', '6 1/2', 6.5 * FT); ok('ftdec', '1/2', 0.5 * FT); ok('ftdec', '-6 1/2', -6.5 * FT); ok('ftdec', '10+6"', 10.5 * FT); ok('in', '6 1/2', 6.5 * IN); ok('in', "2'+3", 27 * IN);
// feet and inches
ok('ftin', "12'-6\"", 3810); ok('ftin', "12' 6\"", 3810); ok('ftin', "12'6", 3810); ok('ftin', "2'-6 1/2\"", 30.5 * IN); ok('ftin', '6', 6 * IN); ok('ftin', '6 1/2', 6.5 * IN);
ok('ftin', "-0'6\"", -6 * IN); ok('ftin', "-2' 6\"", -30 * IN); ok('ftin', "+2'", 2 * FT); ok('ftin', "2' + 6\"", 30 * IN); ok('ftin', "24' - 6'", 18 * FT); ok('ftin', "(2'+3')/2", 2.5 * FT);
ok('ftin', "3*2'", 6 * FT); ok('ftin', '4+7/16', (4 + 7 / 16) * IN); ok('ftin', '2*6', 12 * IN); ok('ftin', '3/4"', 0.75 * IN); ok('ftin', '1200mm', 1200);
// each refusal
no('ftin', "2' + 6", 'ambiguous'); no('ftin', '1200mm + 45', 'ambiguous'); no('ftin', "(2'+6)*2", 'ambiguous'); no('ftin', "6 - 2'", 'ambiguous');
no('mm', 'abc', 'syntax'); no('mm', '12 +', 'syntax'); no('mm', '(12', 'syntax'); no('mm', '2**3', 'syntax'); ok('mm', '--5', 5); no('mm', 'sin(3)', 'syntax'); no('mm', '2/2m', 'syntax');
no('mm', '', 'empty'); no('mm', '5 xx', 'unit'); no('mm', '3 kg', 'unit'); no('mm', '1200 + 5 zz', 'unit'); no('mm', '5/0', 'zero'); no('mm', '100/(2-2)', 'zero'); no('mm', '2m*3m', 'area'); no('mm', '(5mm)*(5mm)', 'area');
// arithmetic off (table cells and filters): 1-2 stays text, one length still reads
no('mm', '1-2', 'syntax', { math: false }); no('mm', '2+3', 'syntax', { math: false }); ok('mm', '-25', -25, { math: false }); ok('ftin', "1'-2\"", 14 * IN, { math: false });
assert.ok(Number.isNaN(M.parseLen('1-2', 'mm', { math: false }))); assert.equal(M.parseLen('2400/3', 'mm'), 800); assert.ok(Number.isNaN(M.parseLen('abc', 'mm'))); n += 3;
// the refusal's line
M.parseLen('5 xx', 'mm'); assert.deepEqual(M.lenWhyKey(), { key: 'model.err.length.unit', vars: { unit: 'xx' } });
M.parseLen('5', 'mm'); assert.equal(M.lenWhyKey().key, 'model.err.length'); n += 2;
const box = M.boxReader((k) => k);
assert.equal(box('12\'', 'm').value, 3.6576); assert.equal(box('6', 'm').value, 6); assert.equal(box('1cm+2', 'mm').value, 12); assert.equal(box('x', 'mm').why, 'model.err.length.syntax'); n += 4;
// typed while drawing: sums only where the drawing box asks for them
assert.deepEqual(M.parseTyped('1200 + 45mm', 'mm', { math: true }), { kind: 'len', len: 1245 }); assert.equal(M.parseTyped('1200 + 45mm', 'mm'), null);
assert.deepEqual(M.parseTyped('@1200,-300', 'mm', { math: true }), { kind: 'rel', dx: 1200, dy: -300 }); assert.deepEqual(M.parseTyped('2400/3<30', 'mm', { math: true }), { kind: 'polar', len: 800, angle: 30 }); n += 4;
console.log('readlen: ' + n + ' checks passed');
