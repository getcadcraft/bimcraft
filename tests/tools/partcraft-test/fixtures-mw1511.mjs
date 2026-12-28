/* SPDX-License-Identifier: Apache-2.0 */
/** fixtures-mw1511.mjs: the parts and the assembly both MW.1511 tests use (tools/cli/test/queue-test.mjs and browser-export-on-save.mjs),
 *  and how their PDF text and DXF entities are counted. P = part.js, A = assembly.js, F = fixtures.mjs (handed in, so the i18n is set up first). */
import zlib from 'node:zlib';

export function block(P, F, name, eos = null, { w = 100, h = 50, depth = 30, drawing = null } = {}) {
  const b = P.newPart(name), { sk } = F.blockSketch(w, h), s1 = P.addFeature(b, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  P.addFeature(b, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth });
  if (eos) b.exportOnSave = eos;
  if (drawing) b.drawing = drawing;
  return b;
}

/** Two sheets and a filled title block. */
export const twoSheets = (status = 'work') => ({ section: null, detail: null, notes: [], rings: true, sheets: [{ id: 's2' }], status: { key: status }, title: { drawnBy: 'R Quayle', number: 'QT-1511', date: '2026-12-24' } });

/** An assembly of two different parts with a save rule. */
export function pair(P, A, F, eos) {
  const asm = A.newAssembly('Pair');
  A.insertPart(asm, block(P, F, 'Base', null, { w: 80, h: 40, depth: 10 }));
  A.insertPart(asm, block(P, F, 'Post', null, { w: 10, h: 10, depth: 40 }), { place: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 30, 0, 1] });
  asm.exportOnSave = eos;
  return asm;
}

/** Every string the PDF draws, in order (content streams unpacked). */
export function pdfText(bytes) {
  const buf = Buffer.from(bytes), s = buf.toString('latin1'), out = [];
  for (const m of s.matchAll(/stream\r?\n/g)) {
    const from = m.index + m[0].length, to = s.indexOf('endstream', from);
    let body = buf.subarray(from, to);
    try { body = zlib.inflateSync(body); } catch { /* not packed */ }
    for (const q of body.toString('latin1').matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)) out.push(q[1]);
  }
  return out;
}
export const pdfPages = (bytes) => (Buffer.from(bytes).toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;

/** { LINE: n, TEXT: n, … } of a DXF's ENTITIES section. */
export function dxfCounts(bytes) {
  const l = Buffer.from(bytes).toString('latin1').split(/\r?\n/).map((x) => x.trim()), n = {};
  let inside = false;
  for (let i = 0; i + 1 < l.length; i += 2) {
    if (l[i] === '2' && l[i + 1] === 'ENTITIES') inside = true;
    else if (inside && l[i] === '0' && l[i + 1] === 'ENDSEC') break;
    else if (inside && l[i] === '0') n[l[i + 1]] = (n[l[i + 1]] || 0) + 1;
  }
  return Object.fromEntries(Object.entries(n).sort());
}
