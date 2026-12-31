/* SPDX-License-Identifier: Apache-2.0 */
/**
 * match-props.js — Match properties: one element's type and settings written onto others of the same kind. No DOM:
 * node bin/test-bimcraft.mjs --matchcopy runs it; match-props-ui.js is the pointer tool.
 *
 *   MATCH_FIELDS[kind]            the things that can be carried, each with a tick in the tool
 *   sourceFor(element, levels)    → { kind, values } | { refuse: <lang key> }  (the reader Create similar uses: create-similar.js)
 *   changeFor(src, target, ticks, levels) → what to change on this target, or null when it already is the same
 *   matchOp(src, guids, ticks)    → one model change (one undo step) for every guid; its result says what happened:
 *                                   { changed, same, nofit, other, library }
 */
import { similarFor } from './create-similar.js';
import { op, afterWallMoveFor, settleFor, afterOpeningsFor } from './model-ops.js';
import { readLevels } from './model-levels.js';
import { readWalls, updateWall, regenAttached } from './model-walls.js';
import { readOpenings, updateOpening } from './model-openings.js';
import { readDerived, updateDerived, syncDerived } from './model-slabs.js';
import { readColumns, remakeColumn } from './model-columns.js';
import { readBeams, remakeBeam } from './model-beams.js';
import { holdPlan } from './wall-tools.js';
import { pinGuard } from './pin-core.js';

export const MATCH_FIELDS = {
  wall: ['type', 'height', 'location', 'base'],
  door: ['type', 'width', 'height'],
  window: ['type', 'width', 'height', 'sill'],
  floor: ['type', 'thickness'],
  column: ['type', 'size', 'height', 'base'],
  beam: ['type', 'size', 'height'],
};
const EPS = 0.01;   // mm: closer than this is the same
const differs = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) > EPS : JSON.stringify(a ?? null) !== JSON.stringify(b ?? null));

/** The levels a top is up from its element's own level (0 = it has a fixed height). */
function topUp(e, levels) {
  if (!e.topLevel) return 0;
  const me = levels.findIndex((l) => l.id === e.storey), top = levels.findIndex((l) => l.guid === e.topLevel);
  return me >= 0 && top > me ? top - me : 0;
}
/** The level `up` levels above a storey, or null. */
export function levelUp(levels, storey, up) {
  const i = levels.findIndex((l) => l.id === storey);
  return i >= 0 && up > 0 ? levels[i + up] || null : null;
}

export function sourceFor(element, levels = []) {
  const r = similarFor(element);
  if (r.refuse) return r;
  const e = element, kind = e.kind;
  let v;
  if (kind === 'wall') v = { typeKey: e.typeKey, up: topUp(e, levels), topOffset: e.topOffset || 0, height: e.height, justification: e.justification, baseOffset: e.baseOffset || 0 };
  else if (kind === 'door' || kind === 'window') {
    const values = { ...(e.values || {}) };
    delete values.Width; delete values.Height;
    v = { typeKey: e.typeKey, family: e.family || e.typeKey, values, detail: e.detail || null, width: e.width, height: e.height, sill: e.sill };
  } else if (kind === 'floor') v = { floorKind: e.floorKind, typeKey: e.typeKey || '', frame: e.frame || null, thickness: e.thickness };
  else if (kind === 'column') v = { shape: e.shape, section: e.section || '', material: e.material, width: e.width, depth: e.depth, up: topUp(e, levels), topOffset: e.topOffset || 0, height: e.h, baseOffset: e.baseOffset || 0 };
  else v = { shape: e.shape, section: e.section || '', material: e.material, width: e.width, depth: e.depth, up: topUp(e, levels), topOffset: e.topOffset || 0, height: e.top };
  return { kind, guid: e.guid, values: v };
}

/** A top as the source has it, for a target on its own level: the level the same number up, else the source's height. */
function topChange(v, t, levels, now) {
  const nt = levelUp(levels, t.storey, v.up);
  if (nt) return t.topLevel === nt.guid && !differs(t.topOffset || 0, v.topOffset) ? null : { topLevel: nt.guid, topOffset: v.topOffset };
  return !t.topLevel && !differs(now, v.height) ? null : { topLevel: '', height: v.height };
}

export function changeFor(src, t, ticks, levels) {
  const v = src.values, on = (f) => ticks[f] !== false && MATCH_FIELDS[src.kind].includes(f), ch = {};
  const put = (k, val, cur) => { if (val !== undefined && val !== null && differs(val, cur)) ch[k] = val; };
  if (src.kind === 'wall') {
    if (on('type')) put('typeKey', v.typeKey || undefined, t.typeKey);
    if (on('height')) {
      const top = topChange(v, t, levels, t.height);
      if (top) { if (top.topLevel) Object.assign(ch, top); else ch.height = top.height; }   // a fixed height clears the top level (updateWall)
    }
    if (on('location')) put('justification', v.justification, t.justification);
    if (on('base')) put('baseOffset', v.baseOffset, t.baseOffset);
  } else if (src.kind === 'door' || src.kind === 'window') {
    let type = false;
    if (on('type')) {
      const values = { ...(t.values || {}) };
      delete values.Width; delete values.Height;
      type = differs(v.family, t.family || t.typeKey) || differs(v.typeKey, t.typeKey) || Object.keys(v.values).some((k) => differs(v.values[k], values[k])) || (!!v.detail && differs(v.detail, t.detail));
      if (type) { ch.typeKey = v.typeKey; ch.family = v.family; ch.values = { ...v.values }; if (v.detail) ch.detail = v.detail; }
    }
    if (on('width')) put('width', v.width, t.width);
    if (on('height')) put('height', v.height, t.height);
    if (on('sill') && src.kind === 'window') put('sill', v.sill, t.sill);
    if (type) { ch.width ??= t.width; ch.height ??= t.height; }   // another family would else bring its own default size
  } else if (src.kind === 'floor') {
    if (on('type')) {
      if (v.typeKey) put('typeKey', v.typeKey, t.typeKey || '');
      else {
        if (t.typeKey) ch.typeKey = '';
        put('kind', v.floorKind, t.kind);
        if (differs(v.frame, t.frame || null)) ch.frame = v.frame;
      }
    }
    // a layered type gives its floor's thickness
    const typed = ch.typeKey !== undefined ? ch.typeKey : t.typeKey;
    if (on('thickness') && !typed) put('thickness', v.thickness, t.thickness);
  } else {
    if (on('type')) {
      put('shape', v.shape, t.shape);
      put('material', v.material, t.material);
      if (v.shape === 'steel') put('section', v.section, t.section);
    }
    const shape = ch.shape || t.shape;
    if (on('size') && shape !== 'steel') { put('width', v.width, t.width); if (shape !== 'round') put('depth', v.depth, t.depth); }
    if (on('height')) { const top = topChange(v, t, levels, src.kind === 'column' ? t.h : t.top); if (top) Object.assign(ch, top, top.topLevel ? {} : { topOffset: 0 }); }
    if (on('base') && src.kind === 'column') put('baseOffset', v.baseOffset, t.baseOffset);
  }
  return Object.keys(ch).length ? ch : null;
}

const FITS = new Set(['model.err.nofit', 'model.err.clearrun', 'model.err.tootall', 'model.err.small']);

export function matchOp(src, guids, ticks) {
  const want = [...new Set(guids)].filter((g) => g !== src.guid), tk = { ...ticks };
  return op((w) => {
    const out = { changed: 0, same: 0, nofit: 0, other: 0, library: 0, ids: [], id: null };
    const levels = readLevels(w), walls = readWalls(w);
    const done = (id) => { out.changed++; out.ids.push(id); out.id ??= id; };
    if (src.kind === 'wall') {
      const ops0 = readOpenings(w, null, walls), touched = new Set(), storeys = new Set();
      let retyped = false;
      for (const g of want) {
        const t = walls.find((x) => x.guid === g);
        if (!t) { out.other++; continue; }
        const ch = changeFor(src, t, tk, levels);
        if (!ch) { out.same++; continue; }
        // the location line is written after the rest: a new type then thickens about the target's own line, and naming
        // another location line moves nothing
        const { justification, ...rest } = ch;
        const was = readWalls(w), r = Object.keys(rest).length ? updateWall(w, g, rest) : { guids: [g] };
        if (justification) updateWall(w, g, { justification });
        if (ch.typeKey) {   // locks hold, as when one wall is changed (changeWall)
          const now = readWalls(w), moved = new Map(r.guids.map((x) => [x, now.find((y) => y.guid === x)]).filter(([, y]) => y).map(([x, y]) => [x, { a: y.a, b: y.b }]));
          for (const [g2, m] of holdPlan(w, was, moved, [g])) if (!moved.has(g2)) { updateWall(w, g2, { a: m.a, b: m.b }, { carryJoined: false }); r.guids.push(g2); }
        }
        retyped ||= !!ch.typeKey;
        for (const x of r.guids) touched.add(x);
        storeys.add(t.storey);
        done(t.id);
      }
      if (touched.size) { afterWallMoveFor(w, walls, ops0, [...touched], retyped); settleFor(w, storeys, [...touched]); }
    } else if (src.kind === 'door' || src.kind === 'window') {
      const all = readOpenings(w, null, walls), hosts = new Set();
      for (const g of want) {
        const t = all.find((x) => x.guid === g);
        if (!t || t.kind !== src.kind) { out.other++; continue; }
        if (t.library) { out.library++; continue; }
        const ch = changeFor(src, t, tk, levels);
        if (!ch) { out.same++; continue; }
        pinGuard(w, t.id);
        // updateOpening refuses before it writes anything, so one that does not fit is left as it was
        try { for (const h of updateOpening(w, g, ch, { clear: true }).walls) hosts.add(h); } catch (e) { if (!FITS.has(e.key)) throw e; out.nofit++; continue; }
        done(t.id);
      }
      if (hosts.size) afterOpeningsFor(w, [...hosts]);
    } else if (src.kind === 'floor') {
      const floors = readDerived(w).floors, storeys = new Set();
      for (const g of want) {
        const t = floors.find((x) => x.guid === g);
        if (!t) { out.other++; continue; }
        const ch = changeFor(src, t, tk, levels);
        if (!ch) { out.same++; continue; }
        pinGuard(w, t.id);
        updateDerived(w, g, ch);
        storeys.add(t.storey);
        done(t.id);
      }
      for (const st of storeys) syncDerived(w, st);
      if (storeys.size) regenAttached(w);
    } else {
      const list = src.kind === 'column' ? readColumns(w) : readBeams(w), remake = src.kind === 'column' ? remakeColumn : remakeBeam;
      for (const g of want) {
        const t = list.find((x) => x.guid === g);
        if (!t) { out.other++; continue; }
        const ch = changeFor(src, t, tk, levels);
        if (!ch) { out.same++; continue; }
        pinGuard(w, t.id);
        remake(w, { ...t, ...ch });
        done(t.id);
      }
    }
    return out;
  });
}
