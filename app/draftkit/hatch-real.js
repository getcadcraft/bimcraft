/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hatch-real.js — brick and timber hatches at real size (0.12 PLAN2D.6, part 4). DOM-free.
 *
 * The pattern is built from sizes in the DRAWING'S UNITS (a brick 225 long in a millimeter drawing, 8.858 in an inch one), not from a
 * scale factor: the hatch carries the finished lines as `patdef` with pscale 1, plus the sizes in extended data (CADCRAFT_PATREAL) so
 * they can be edited later. Files keep it as an ordinary pattern hatch (the real lines) with the sizes in the xdata.
 *
 * Sizes marked `isDefault` (the standard sizes in DEFAULT_MM) were not read from a cited public source by this build: they are
 * starting values a person changes, and the interface says so. Every size is a number the person types.
 *
 *   BRICK_BONDS = ['stretcher', 'english', 'flemish', 'stack']
 *   DEFAULT_MM                        { brick: { length: 225, height: 75, joint: 10 }, timber: [20, 50, 20, 100] } (module sizes, mm)
 *   defaultReal(kind, mmPerUnit)      → params in drawing units (isDefault: true)
 *   cleanReal(p)                      → a validated copy | null
 *   realLines(p)                      → [{ angle, x, y, dx, dy, dashes }] in drawing units, as hatch.js's patdef
 *   realName(p)                       → 'BRICKSTRETCHER' | 'TIMBER'
 *   realProps(p)                      → the fields a hatch gets: { pattern, pscale: 1, pangle: 0, patdef, xd }
 *   realOf(e) · withReal(e, p)        read / replace the sizes of a hatch
 *
 * Brick: length and height are the coursing module (the brick plus one joint). joint > 0 draws each brick as an outline with a gap of
 * that width; joint 0 draws single joint lines. Timber: the sequence runs gap, board, gap, board ... across the pattern's lines and
 * repeats (an odd count is repeated twice so gaps and boards keep their roles); a board is drawn by its two edges.
 */

export const REAL_APP = 'CADCRAFT_PATREAL';
export const REAL_KINDS = Object.freeze(['brick', 'timber']);
export const BRICK_BONDS = Object.freeze(['stretcher', 'english', 'flemish', 'stack']);
export const DEFAULT_MM = Object.freeze({ brick: Object.freeze({ length: 225, height: 75, joint: 10 }), timber: Object.freeze([20, 50, 20, 100]) });
const MAX_SEQ = 32, MAX_FAMILIES = 64, CHUNK = 200;
const fin = Number.isFinite;
const round = (v) => Math.round(v * 1e9) / 1e9;

export function defaultReal(kind, mmPerUnit = 1) {
  const k = mmPerUnit > 0 ? 1 / mmPerUnit : 1;
  if (kind === 'timber') return { kind: 'timber', seq: DEFAULT_MM.timber.map((v) => round(v * k)), isDefault: true };
  return { kind: 'brick', bond: 'stretcher', length: round(DEFAULT_MM.brick.length * k), height: round(DEFAULT_MM.brick.height * k), joint: round(DEFAULT_MM.brick.joint * k), isDefault: true };
}

export function cleanReal(p) {
  if (!p || typeof p !== 'object') return null;
  if (p.kind === 'timber') {
    const seq = (Array.isArray(p.seq) ? p.seq : []).map(Number);
    if (seq.length < 2 || seq.length > MAX_SEQ || !seq.every((v) => fin(v) && v > 0)) return null;
    return { kind: 'timber', seq, ...(p.isDefault ? { isDefault: true } : {}) };
  }
  if (p.kind !== 'brick') return null;
  const length = +p.length, height = +p.height, joint = +p.joint || 0;
  const bond = BRICK_BONDS.includes(p.bond) ? p.bond : 'stretcher';
  if (!(length > 0) || !(height > 0) || !fin(length) || !fin(height) || !fin(joint) || joint < 0) return null;
  if (joint * 2 >= Math.min(length / 2, height)) return null;   // a joint wider than the brick: nothing left to draw
  return { kind: 'brick', bond, length, height, joint, ...(p.isDefault ? { isDefault: true } : {}) };
}

const L = (angle, x, y, dx, dy, dashes = []) => ({ angle, x: round(x), y: round(y), dx: round(dx), dy: round(dy), dashes: dashes.map(round) });

/** The bricks of one course type: [{ s, len }] contiguous from s0 across the pattern's period P (so P = their lengths added). */
function courseTypes(bond, Lm) {
  if (bond === 'stack') return { P: Lm, types: [[{ s: 0, len: Lm }]] };
  if (bond === 'flemish') return { P: 1.5 * Lm, types: [[{ s: 0, len: Lm }, { s: Lm, len: Lm / 2 }], [{ s: Lm / 4, len: Lm / 2 }, { s: 3 * Lm / 4, len: Lm }]] };
  if (bond === 'english') return { P: Lm, types: [[{ s: 0, len: Lm }], [{ s: Lm / 4, len: Lm / 2 }, { s: 3 * Lm / 4, len: Lm / 2 }]] };
  return { P: Lm, types: [[{ s: 0, len: Lm }], [{ s: Lm / 2, len: Lm }]] };   // stretcher: each course half a brick along
}

function brickLines(p) {
  const { P, types } = courseTypes(p.bond, p.length), H = p.height, j = p.joint, n = types.length, lines = [];
  if (!(j > 0)) {
    lines.push(L(0, 0, 0, 0, H));   // one bed joint line per course
    types.forEach((bricks, ti) => {
      for (const b of bricks) lines.push(L(90, b.s, ti * H, 0, P, n > 1 ? [H, -(n - 1) * H] : []));   // a head joint: this course only
    });
    return lines;
  }
  types.forEach((bricks, ti) => {
    const y0 = ti * H, dyAll = n * H;
    // the brick tops and bottoms: dashes the length of each brick body with a joint gap between
    const dashes = bricks.flatMap((b) => [b.len - j, -j]);
    const x0 = bricks[0].s + j / 2;
    lines.push(L(0, x0, y0 + j / 2, 0, dyAll, dashes), L(0, x0, y0 + H - j / 2, 0, dyAll, dashes));
    // the two sides of each head joint, only as tall as the brick body
    for (const b of bricks) for (const sgn of [-1, 1]) lines.push(L(90, b.s + sgn * j / 2, y0 + j / 2, 0, P, [H - j, -(n * H - H + j)]));
  });
  return lines;
}

function timberLines(p) {
  let seq = p.seq.slice();
  if (seq.length % 2) seq = seq.concat(seq);
  const T = seq.reduce((s, v) => s + v, 0), lines = [];
  let y = 0;
  for (let i = 0; i < seq.length; i++) {
    const gap = i % 2 === 0;
    if (gap) { y += seq[i]; continue; }
    lines.push(L(0, 0, y, 0, T), L(0, 0, y + seq[i], 0, T));   // the two edges of a board
    y += seq[i];
  }
  return lines;
}

export function realLines(p) {
  const c = cleanReal(p);
  if (!c) return null;
  const lines = c.kind === 'timber' ? timberLines(c) : brickLines(c);
  return lines.length && lines.length <= MAX_FAMILIES ? lines : null;
}

export const realName = (p) => (p?.kind === 'timber' ? 'TIMBER' : 'BRICK' + String(p?.bond || 'stretcher').toUpperCase());

function packXd(p) {
  const text = JSON.stringify(p), rows = [];
  for (let i = 0; i < text.length; i += CHUNK) rows.push([1000, text.slice(i, i + CHUNK)]);
  return rows;
}

export function realOf(e) {
  const x = e?.type === 'hatch' ? e.xd?.[REAL_APP] : null;
  if (!Array.isArray(x)) return null;
  try { return cleanReal(JSON.parse(x.map((r) => String(r[1])).join(''))); } catch { return null; }
}

/** The fields that make a hatch of these sizes (spread into a new hatch). null when the sizes make no pattern. */
export function realProps(p) {
  const c = cleanReal(p), lines = c && realLines(c);
  if (!lines) return null;
  const { isDefault, ...store } = c;   // the default mark is for the interface only
  return { pattern: realName(c), pscale: 1, pangle: 0, solid: false, patdef: lines, xd: { [REAL_APP]: packXd(store) } };
}

/** The hatch with its sizes replaced (and its pattern lines worked out again); the hatch as it was when the sizes are not valid. */
export function withReal(e, p) {
  const props = realProps(p);
  if (!props || e?.type !== 'hatch') return e;
  const out = { ...e, ...props, xd: { ...(e.xd || {}), ...props.xd } };
  out.pangle = e.pangle || 0;   // a turned hatch stays turned
  delete out.patlines; delete out.piso;
  return out;
}
