/* SPDX-License-Identifier: Apache-2.0 */
/**
 * opening-preview.js — the picture of a door or window in its wall that you can click (MW.86). No DOM: opening-preview-ui.js draws it.
 *
 *   previewModel(opening, wall, type?)   → null (no picture: a Library door or window with its own body, or an unknown type) or
 *        { kind, typeKey, op, wall: {t, len, extSide}, view: [x0, y0, x1, y1], band: [x0, y0, x1, y1], plan: symbol, front, zones }
 *        plan  = the same openingSymbol() the plan view draws, here in the wall's own frame (wall along +x, its left face up, y up, mm)
 *        front = { w, h, rects, marks, arrows }  the opening seen from the side it swings to (or its frame side), mm, z up
 *        zones = [{ id, box: [x0, y0, x1, y1], sets: { hand?, face? }, label: [lang keys], current, ghost: symbol }]
 *   zoneAt(model, x, y)                  → the smallest zone holding the plan point (wall frame), or null
 *   applyZone(opening, zone)             → the change object the Flip buttons pass to run({ hand, face }) (only what differs), or null
 *   mixedZone(openings, zone)            → same, for a selection: the keys at least one of them would change
 *   neighbour(model, id, dir)            → the id of the zone next to it going 'left' | 'right' | 'up' | 'down' (the same id when none)
 *
 * The picture is drawn from openingSymbol(): each zone's ghost is that function run with the zone's `sets`, so the picture and
 * the plan view cannot disagree. The wall is taken as straight (a curved wall shows as its chord).
 */
import { openingSymbol, openingType, handKind, DOOR_TYPES, WINDOW_TYPES } from './model-openings.js';
import { blades, pivotAt, hasGlass, tiltTurnMarks } from './opening-kinds.js';   // 0.14 MW.221

const IN = 25.4;
const FRAME = 1.5 * IN;

/** What a click on the plan can set for a type: 'swing' (hinge end × swing side), 'doubleswing', 'slide' (opens to), 'face' (one face), 'casement'. */
export function zoneKind(type) {
  if (!type) return null;
  if (type.kind === 'door') {
    if (type.leaves === 1 || type.sidelites) return 'swing';
    if (type.leaves === 2 || type.bifold || type.garage) return 'face';
    if (type.slide || type.pocket || type.barn) return 'slide';
    return 'face';
  }
  return type.casement ? 'casement' : 'face';
}

const same = (op, sets) => Object.entries(sets).every(([k, v]) => (op[k] === v) || (k === 'hand' && v === 'a' && !op.hand));
const box = (a, b, c, d) => [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];

/** The mean position along the wall of what a pocket or barn door leaves dashed (where it slides to), to tell which hand opens to the start end. */
function slidesTo(op, wall, hand) {
  const sym = openingSymbol({ ...op, hand }, wall);
  const xs = (sym.dashed || []).flatMap((s) => [s[0], s[2]]);
  if (!xs.length) return hand === 'b' ? 1 : -1;
  const mid = op.offset + op.width / 2;
  return xs.reduce((s, x) => s + x, 0) / xs.length < mid ? -1 : 1;
}

export function previewModel(opening, wall, type) {
  if (!opening || !wall || opening.library || opening.lib || opening.typeKey === 'win-roof') return null;
  type = type || openingType(opening.typeKey) || (opening.kind === 'door' ? DOOR_TYPES[0] : WINDOW_TYPES[0]);
  if (!type) return null;
  const kind = opening.kind === 'window' ? 'window' : 'door';
  const W = opening.width, t = wall.t, s = opening.face === 'right' ? -1 : 1;
  const x0 = opening.offset, x1 = x0 + W, mid = x0 + W / 2;
  const op = { kind, typeKey: type.key, width: W, height: opening.height, sill: opening.sill || 0, hand: opening.hand === 'b' ? 'b' : 'a', face: s < 0 ? 'right' : 'left', offset: x0, ...(opening.detail ? { detail: opening.detail } : {}) };
  const pad = Math.max(W * 0.55, 400);
  const lw = { a: [0, 0], b: [x1 + pad, 0], t, len: x1 + pad };   // the wall in its own frame, straight
  const sym = (sets) => openingSymbol({ ...op, ...sets }, lw);
  const reach = Math.max(W * 0.95, 500);
  const zones = [];
  const add = (id, bx, sets, label, ghostSets) => zones.push({ id, box: bx, sets, label, current: same(op, sets), ghost: sym(ghostSets || sets) });
  const faceZones = (ext, lab) => {
    add('f-left', box(x0, 0, x1, t / 2 + ext), { face: 'left' }, [lab + '.left']);
    add('f-right', box(x0, -t / 2 - ext, x1, 0), { face: 'right' }, [lab + '.right']);
  };
  const zk = zoneKind(type);
  if (zk === 'swing') {
    for (const face of ['left', 'right']) for (const hand of ['a', 'b']) {
      const bx = hand === 'a' ? [x0, mid] : [mid, x1];
      add('q-' + hand + '-' + face, face === 'left' ? box(bx[0], 0, bx[1], reach) : box(bx[0], -reach, bx[1], 0), { hand, face }, ['opv.hinge.' + hand, 'opv.swing.' + face]);
    }
  } else if (zk === 'slide') {
    // sliding doors: left half = the hand that opens to the start end; a pocket or barn door is asked, so the picture agrees with its plan symbol
    const leftHand = (type.pocket || type.barn) ? (slidesTo(op, lw, 'a') < 0 ? 'a' : 'b') : 'a';
    const rightHand = leftHand === 'a' ? 'b' : 'a';
    add('s-' + leftHand, box(x0, -t, mid, t), { hand: leftHand }, ['opv.opens.' + leftHand]);
    add('s-' + rightHand, box(mid, -t, x1, t), { hand: rightHand }, ['opv.opens.' + rightHand]);
  } else if (zk === 'casement') {
    const out = Math.max(W * 0.5, 300);
    for (const hand of ['a', 'b']) {
      const bx = hand === 'a' ? [x0, mid] : [mid, x1];
      add('h-' + hand, s > 0 ? box(bx[0], t / 2, bx[1], t / 2 + out) : box(bx[0], -t / 2 - out, bx[1], -t / 2), { hand }, ['opv.hinge.' + hand]);
    }
    add('f-left', box(x0, 0, x1, t / 2), { face: 'left' }, ['opv.frame.left']);
    add('f-right', box(x0, -t / 2, x1, 0), { face: 'right' }, ['opv.frame.right']);
  } else if (kind === 'window') {
    faceZones(Math.max(W * 0.3, 250), 'opv.frame');
  } else {
    faceZones(reach / 2, 'opv.swing');
  }
  // the extent to draw: the wall band with some wall each side, and the swing out to either side
  const ys = zones.flatMap((z) => [z.box[1], z.box[3]]).concat([-t / 2 - 150, t / 2 + 150]);
  const view = [Math.max(0, x0 - pad), Math.min(...ys), x1 + pad, Math.max(...ys)];
  return { kind, typeKey: type.key, op, wall: { t, len: wall.len ?? lw.len, extSide: wall.extSide === 'right' ? 'right' : 'left' }, view, band: [view[0], -t / 2, view[2], t / 2], plan: sym({}), front: frontView(op, type, s), zones };
}

/** The opening seen from the side it swings to (a window: its frame side), mm, z up. Marks are the opening marks (apex at the hinge); arrows say where a slider goes. */
export function frontView(op, type, s) {
  const W = op.width, H = op.height, f = Math.min(FRAME, W / 6);
  const fx = (ox) => (s > 0 ? W - ox : ox);   // looking at the wall from +y the wall's x runs right to left
  const R = (a, b, c, d) => [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
  const out = { w: W, h: H, rects: [R(0, 0, W, H)], marks: [], arrows: [] };
  const hingeMarks = (hxOrig, far0, far1) => { const h = fx(hxOrig); out.marks.push([fx(far0), 0, h, H / 2], [fx(far1), H, h, H / 2]); };
  if (op.kind === 'door') {
    out.rects.push(R(f, 0, W - f, H - f));
    if (type.garage) { const n = op.detail?.panels || 4; for (let i = 1; i < n; i++) out.rects.push(R(f, (H - f) * i / n, W - f, (H - f) * i / n)); }
    else if (type.revolving) { const n = op.detail?.wings === 3 ? 3 : 4; for (let k = 0; k < n; k++) { const x = W / 2 + (W / 2 - 40) * Math.cos((n === 3 ? Math.PI / 2 : Math.PI / 4) + 2 * Math.PI * k / n); out.rects.push(R(Math.min(x, W / 2), 0, Math.max(x, W / 2), H - 120)); } }
    else if (type.leaves === 2) { out.rects.push(R(f, 0, W / 2, H - f), R(W / 2, 0, W - f, H - f)); out.marks.push([fx(W / 2), 0, fx(f), H / 2], [fx(W / 2), H - f, fx(f), H / 2], [fx(W / 2), 0, fx(W - f), H / 2], [fx(W / 2), H - f, fx(W - f), H / 2]); }
    else if (type.slide) { out.rects.push(R(f, 0, W / 2 + 25, H - f), R(W / 2 - 25, 0, W - f, H - f)); out.arrows.push(op.hand === 'b' ? [fx(W * 0.7), H / 2, fx(W * 0.9), H / 2] : [fx(W * 0.3), H / 2, fx(W * 0.1), H / 2]); }
    else if (type.pocket || type.barn) { out.rects.push(R(f, 0, W - f, H - f)); out.arrows.push(op.hand === 'b' ? [fx(W * 0.4), H / 2, fx(W * 0.8), H / 2] : [fx(W * 0.6), H / 2, fx(W * 0.2), H / 2]); }
    else if (type.bifold) { for (let i = 0; i < 4; i++) out.rects.push(R(f + (W - 2 * f) * i / 4, 0, f + (W - 2 * f) * (i + 1) / 4, H - f)); }
    else {
      const sl = type.sidelites ? Math.min(type.sidelites, W / 4) : 0;
      out.rects.push(R(f + sl + f, 0, W - f - sl - f, H - f));
      if (type.louvred) { const { n, pitch } = blades(180, H - f - 120, op.detail); for (let i = 0; i < n; i++) out.rects.push(R(f + 80, 180 + pitch * (i + 0.5), W - f - 80, 180 + pitch * (i + 0.5))); }
      if (type.pivot) { const off = pivotAt(W, op.detail), px = op.hand === 'b' ? W - f - off : f + off; out.rects.push(R(px, 0, px, H - f)); }
      const hx = op.hand === 'b' ? W - f - sl - f : f + sl + f, far = op.hand === 'b' ? f + sl + f : W - f - sl - f;
      hingeMarks(hx, far, far);
    }
  } else {
    const wf = Math.min(2 * IN, W / 6), g = [wf, wf, W - wf, H - wf];
    out.rects.push(R(...g));
    if (type.stile) out.rects.push(R(W / 2, g[1], W / 2, g[3]));
    else if (type.rail) out.rects.push(R(g[0], H / 2, g[2], H / 2));
    if (type.louvred) { const { n, pitch } = blades(wf, H - wf, op.detail); for (let i = 0; i < n; i++) out.rects.push(R(wf, wf + pitch * (i + 0.5), W - wf, wf + pitch * (i + 0.5))); }
    if (hasGlass(type)) for (let k = 1; k <= (op.detail?.barsAcross || 0); k++) { const z = g[1] + (g[3] - g[1]) * k / (op.detail.barsAcross + 1); out.rects.push(R(g[0], z, g[2], z)); }
    if (hasGlass(type)) for (let k = 1; k <= (op.detail?.barsUp || 0); k++) { const x = g[0] + (g[2] - g[0]) * k / (op.detail.barsUp + 1); out.rects.push(R(x, g[1], x, g[3])); }
    if (type.tiltturn) for (const [a, b, c, d] of tiltTurnMarks(op).slice(2)) out.marks.push([fx(a), b, fx(c), d]);
    if (type.casement) { const hx = op.hand === 'b' ? W - wf : wf, far = op.hand === 'b' ? wf : W - wf; hingeMarks(hx, far, far); }
    if (type.awning) out.marks.push([fx(wf), g[1], fx(W / 2), g[3]], [fx(W - wf), g[1], fx(W / 2), g[3]]);
  }
  return out;
}

export function zoneAt(model, x, y) {
  let best = null, area = Infinity;
  for (const z of model?.zones || []) {
    const [a, b, c, d] = z.box;
    if (x < a || x > c || y < b || y > d) continue;
    const ar = (c - a) * (d - b);
    if (ar < area) { best = z; area = ar; }
  }
  return best;
}

/** What this zone changes on one opening: the same object the Flip buttons pass to run(); null when it already is that way. */
export function applyZone(opening, zone) {
  if (!zone) return null;
  const ch = {};
  for (const [k, v] of Object.entries(zone.sets)) {
    const now = k === 'hand' ? (opening.hand === 'b' ? 'b' : 'a') : opening[k];
    if (now !== v) ch[k] = v;
  }
  return Object.keys(ch).length ? ch : null;
}

/** For a selection of openings of one kind: the keys of the zone at least one of them would change (every one is set to the zone's values). */
export function mixedZone(openings, zone) {
  if (!zone) return null;
  const ch = {};
  for (const o of openings) { const c = applyZone(o, zone); if (c) for (const k of Object.keys(c)) ch[k] = zone.sets[k]; }
  return Object.keys(ch).length ? ch : null;
}

/** The zone next to `id` in a direction ('left' | 'right' | 'up' | 'down'; plan frame, up = the wall's left face), by the centres of the boxes. */
export function neighbour(model, id, dir) {
  const zs = model?.zones || [];
  const cur = zs.find((z) => z.id === id) || zs[0];
  if (!cur) return null;
  const c = (z) => [(z.box[0] + z.box[2]) / 2, (z.box[1] + z.box[3]) / 2];
  const [cx, cy] = c(cur);
  const v = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }[dir];
  if (!v) return cur.id;
  let best = null, score = Infinity;
  for (const z of zs) {
    if (z === cur) continue;
    const [x, y] = c(z), dx = x - cx, dy = y - cy, along = dx * v[0] + dy * v[1];
    if (along <= 1e-6) continue;
    const across = Math.abs(dx * v[1]) + Math.abs(dy * v[0]);
    const sc = along + across * 2;
    if (sc < score) { best = z; score = sc; }
  }
  return (best || cur).id;
}
export { handKind };
