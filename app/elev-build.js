/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-build.js — MW.1811: ceilings, curtain walls, ramps and footings picked, changed and typed in an elevation or a section (with elev-edit.js and
 * elev-place.js, which have the other kinds). No DOM: tools/bimcraft-test/elev-build-test.mjs. Every change goes through the kind's own edit
 * (changeDerived, changeCurtain / setLines, changeRamp, changeFooting): no geometry is written here.
 *
 *   readBuild(w) → { curtains, ramps, footings, levels }        what the model holds (curtain walls with their plan ends and heights)
 *   buildInView(F, snap, build, loopsOf) → { ceilings, curtains, ramps, footings }   boxes in the view (x along it, y above its base); a ramp seen
 *                                                                from the side also has its sloped outline (poly)
 *   inPoly(it, p, pad) → is the view point p on the outline (or within pad of it)?
 *   ceilingInView(guid, { y }) → op             y: the underside on the levels' scale (mm): the ceiling's Height above its level
 *   curtainInView(F, guid, grip 'top' | 'base' | 'mid' | 'a' | 'b', { y, dz, dx }) → op
 *   rampInView(guid, { top, base }, { fmt }) → op      heights on the levels' scale; the run in the plan is kept and the ramp's rules decide
 *   footingInView(guid, { top, underside }) → op
 *   removeBuildInView(kind, guid) → op
 *   buildFigures(sel, view, model, ctx) → the click-and-type figures (tempdims-elev.js has the shape)
 * Every op is one undo step. Pinned things refuse with the pin's message.
 */
import { ModelWriter } from './model-write.js';
import { readLevels } from './model-levels.js';
import { changeDerived, removeElements } from './model-ops.js';
import { ceilingLoop } from './model-rooms.js';
import { readCurtains, changeCurtain, removeCurtains, baseOffsetOf, followNo } from './model-curtain.js';
import { fromPlane } from './workplane/plane.js';
import { localOf } from './model-workplane.js';
import { curveOf } from './curtain-arc.js';
import { setLines } from './line-elements.js';
import { readRamps, rampLayout, changeRamp, removeRamps } from './model-ramps.js';
import { failedChecks } from './ramp-rules.js';
import { readFootings, footingPoly, changeFooting, removeFootings } from './model-footings.js';
import { pinGuardGuid } from './pin-core.js';
import { t as tr } from './i18n.js';

export const BUILD_KINDS = Object.freeze(['ceiling', 'curtain', 'ramp', 'footing']);
const SIN10 = Math.sin(10 * Math.PI / 180);
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const safe = (fn) => { try { return fn() || []; } catch (e) { console.error(e); return []; } };
const planned = (plan) => (ed) => plan(new ModelWriter(ed.W, ed.api, ed.mid))(ed);

/** A curtain system's plan ends (level axes), its base and top on the levels' scale, and why its top cannot be dragged ('' = it can). */
function curtainFacts(w, c, level) {
  const us = c.outline.map((p) => p[0]), vs = c.outline.map((p) => p[1]);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
  const P = localOf(w, c.storey).P, at = (u, n = 0) => { const q = P(fromPlane(c.frame, u, v0, n)); return [q[0], q[1]]; };
  const a = at(u0), b = at(u1);
  let line = [a, b];
  const cv = c.bulge ? curveOf(u1 - u0, c.bulge) : null;
  if (cv) line = Array.from({ length: 9 }, (_, i) => { const q = cv.at((u1 - u0) * i / 8), r = P(fromPlane(c.frame, u0 + q[0], v0, q[1])); return [r[0], r[1]]; });
  const upright = c.source === 'line' && Math.abs(c.frame.y[2]) > 0.999;
  const zs = c.outline.map((p) => level.elevation + P(fromPlane(c.frame, p[0], p[1]))[2]);
  const base = upright ? level.elevation + baseOffsetOf(w, c) : Math.min(...zs);
  const top = upright ? base + (v1 - v0) : Math.max(...zs);
  return { u0, u1, v0, v1, a, b, line, base, top, straight: upright && !c.bulge && c.outline.length === 4,
    shaped: c.source !== 'line' || !!c.topProfile || !!c.attachTop || c.outline.length !== 4 };
}

export function readBuild(w) {
  const levels = safe(() => readLevels(w)), lv = new Map(levels.map((l) => [l.id, l]));
  const curtains = [];
  for (const c of safe(() => readCurtains(w))) {
    const l = lv.get(c.storey);
    if (!l) continue;
    try { curtains.push({ guid: c.guid, id: c.id, storey: c.storey, topLevel: c.topLevel || '', topOffset: c.topOffset || 0, half: (c.mullion.depth || 0) / 2, ...curtainFacts(w, c, l) }); } catch (e) { console.error(e); }
  }
  return { curtains, ramps: safe(() => readRamps(w)), footings: safe(() => readFootings(w)), levels };
}

/** Is some of these plan points in the part of the model this view shows? */
function seen(F, pts, half = 0) {
  if (F.kind !== 'section') return true;
  const ds = pts.map((p) => dot([p[0] - F.o[0], p[1] - F.o[1]], F.dir));
  return Math.max(...ds) + half >= -1 && !(F.depth > 0 && Math.min(...ds) - half > F.depth);
}
const boxOf = (F, pts, z0, z1, pad = 0) => {
  const xs = pts.map((p) => dot(p, F.right));
  return { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, y0: z0 - F.base, y1: z1 - F.base };
};

export function buildInView(F, snap, B, loopsOf) {
  const out = { ceilings: [], curtains: [], ramps: [], footings: [] };
  const lv = new Map((B.levels || []).map((l) => [l.id, l]));
  for (const c of snap.derived?.ceilings || []) {
    const l = lv.get(c.storey);
    let lp = null;
    try { lp = ceilingLoop(c, loopsOf(c.storey)); } catch (e) { lp = null; }
    if (!l || !lp?.poly?.length || !seen(F, lp.poly)) continue;
    out.ceilings.push({ guid: c.guid, storey: c.storey, level: l.elevation - F.base, height: c.height, thickness: c.thickness || 0, ...boxOf(F, lp.poly, l.elevation + c.height, l.elevation + c.height + (c.thickness || 0)) });
  }
  for (const c of B.curtains) {
    const l = lv.get(c.storey);
    if (!l || !seen(F, c.line, c.half)) continue;
    const L = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]) || 1, u = [(c.b[0] - c.a[0]) / L, (c.b[1] - c.a[1]) / L];
    const inPlane = c.straight && Math.abs(dot(u, F.dir)) <= SIN10;
    out.curtains.push({ guid: c.guid, storey: c.storey, level: l.elevation - F.base, base: c.base, top: c.top, topLevel: c.topLevel, shaped: c.shaped, inPlane,
      xa: dot(c.a, F.right), xb: dot(c.b, F.right), ...boxOf(F, c.line, c.base, c.top, c.half * Math.abs(dot(u, F.dir))) });
  }
  for (const r of B.ramps) {
    const l = lv.get(r.storey);
    if (!l) continue;
    const rise = r.riseUsed, lay = rampLayout(r, rise);
    if (lay.error || !seen(F, lay.outline)) continue;
    const z0 = l.elevation + (r.base || 0), t = r.thickness || 0;
    const it = { guid: r.guid, storey: r.storey, level: l.elevation - F.base, base: z0, top: z0 + rise, topLevel: r.topLevel || '', ...boxOf(F, lay.outline, z0 - t, z0 + rise) };
    const along = lay.curve || !lay.u ? 0 : dot(lay.u, F.right);
    if (Math.abs(along) > 0.35) {   // seen from the side: the sloped outline
      const top = [];
      for (const pc of lay.pieces) for (const [s, z] of [[pc.s0, pc.z0], [pc.s1, pc.z1]]) top.push([dot(lay.P(s, 0), F.right), z0 + z - F.base]);
      it.poly = [...top, ...top.slice().reverse().map((p) => [p[0], p[1] - t])];
      it.foot = top[0]; it.head = top[top.length - 1];
    } else {   // end on (or curved): the box
      const x = (it.x0 + it.x1) / 2;
      it.foot = [x, z0 - F.base]; it.head = [x, z0 + rise - F.base];
    }
    out.ramps.push(it);
  }
  for (const f of B.footings) {
    const l = lv.get(f.storey);
    if (!l) continue;
    const poly = f.outline || footingPoly(f);
    if (!seen(F, poly)) continue;
    const top = l.elevation + f.top;
    out.footings.push({ guid: f.guid, storey: f.storey, level: l.elevation - F.base, thickness: f.thickness, top: f.top, ...boxOf(F, poly, top - f.thickness, top) });
  }
  return out;
}

export function inPoly(it, p, pad = 0) {
  const P = it.poly;
  if (!P) return p[0] >= it.x0 - pad && p[0] <= it.x1 + pad && p[1] >= it.y0 - pad && p[1] <= it.y1 + pad;
  let inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) inside = !inside;
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, k = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
    if (Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k) <= pad) return true;
  }
  return inside;
}

export function ceilingInView(guid, { y }) {
  return planned((w) => {
    pinGuardGuid(w, guid);
    const id = w.productByGuid(guid), storey = id === null || id === undefined ? null : w.storeyOf().get(id), l = readLevels(w).find((x) => x.id === storey);
    if (!l) refuse('model.err.gone');
    const height = Math.round(y - l.elevation);
    if (!(height >= 100)) refuse('model.err.ev.ceillow');
    return changeDerived([guid], { height });
  });
}

export function curtainInView(F, guid, grip, { y = null, dz = 0, dx = 0 } = {}) {
  return planned((w) => {
    pinGuardGuid(w, guid);
    const c = readCurtains(w).find((x) => x.guid === guid);
    if (!c) refuse('model.err.cw.gone');
    const levels = readLevels(w), me = levels.find((l) => l.id === c.storey);
    if (!me) refuse('model.err.nolevel');
    const f = curtainFacts(w, c, me);
    if (grip === 'a' || grip === 'b') {
      const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) || 1, u = [(f.b[0] - f.a[0]) / L, (f.b[1] - f.a[1]) / L];
      if (!f.straight || Math.abs(dot(u, F.dir)) > SIN10) refuse('model.err.ev.cwplane');
      if (!Number.isFinite(dx) || !dx) refuse('model.err.length');
      const k = dx / dot(u, F.right), move = (p) => [p[0] + u[0] * k, p[1] + u[1] * k];
      const a = grip === 'a' ? move(f.a) : f.a, b = grip === 'b' ? move(f.b) : f.b;
      if (!(dot([b[0] - a[0], b[1] - a[1]], u) >= 200)) refuse('model.err.length');
      return setLines([{ el: { kind: 'curtain', guid, storey: c.storey, a: f.a, b: f.b }, a, b }]);
    }
    if (c.source !== 'line' || Math.abs(c.frame.y[2]) < 0.999) refuse('model.err.cw.topkeep');
    const tied = c.topLevel ? levels.find((l) => l.guid === c.topLevel) : null;
    const height = (H) => {   // a typed height: the rectangle, and level lines by spacing carry on up
      if (!(H >= 100)) refuse('model.err.ev.cwlow');
      const v1 = f.v0 + H, linesV = [...(c.linesV || [])].sort((p, q) => p.at - q.at);
      if (c.spacingV > 1) {
        const m = linesV[0]?.m ?? true;
        for (let at = (linesV.length ? linesV[linesV.length - 1].at : f.v0) + c.spacingV; at < v1 - 1; at += c.spacingV) linesV.push({ at, m });
      }
      return { outline: [[f.u0, f.v0], [f.u1, f.v0], [f.u1, v1], [f.u0, v1]], linesV: linesV.filter((l) => l.at < v1 - 1) };
    };
    if (grip === 'mid') {
      if (!Number.isFinite(dz) || !dz) refuse('model.err.length');
      const ch = { baseOffset: f.base - me.elevation + dz };
      if (tied) Object.assign(ch, { topOffset: (c.topOffset || 0) + dz, hadTopOffset: true });
      return changeCurtain(guid, ch);
    }
    if (f.shaped || followNo(c)) refuse('model.err.ev.cwtop');
    if (!Number.isFinite(y)) refuse('model.err.length');
    if (grip === 'top') {
      if (tied) return changeCurtain(guid, { topOffset: y - tied.elevation, hadTopOffset: true });
      return changeCurtain(guid, height(y - f.base));
    }
    const ch = { baseOffset: y - me.elevation };   // the base moves, the top stays
    if (!tied) Object.assign(ch, height(f.top - y));
    else if (!(tied.elevation + (c.topOffset || 0) - y >= 100)) refuse('model.err.ev.cwlow');
    return changeCurtain(guid, ch);
  });
}

/** The sentence of the first rule the new ramp breaks that the old one did not (or breaks further), or null. Slope is run per rise. */
function ruleBroken(cur, next, rise, fmt) {
  const L = rampLayout(next, rise), was = rampLayout(cur, cur.riseUsed);
  if (L.error) refuse(L.error);
  const old = new Map((was.error ? [] : failedChecks(cur, was, cur.riseUsed)).map((c) => [c.rule, c.measured]));
  const worse = (c) => !old.has(c.rule) || (c.rule === 'slope' ? c.measured < old.get(c.rule) - 1e-6 : c.rule === 'flight_rise' ? c.measured > old.get(c.rule) + 0.5 : c.measured < old.get(c.rule) - 0.5);
  const bad = failedChecks(next, L, rise).find(worse);
  if (!bad) return null;
  const say = (v) => (bad.unit === 'ratio' ? '1:' + Math.round(v * 10) / 10 : fmt(v));
  return { rule: tr('model.ramp.rule.' + bad.rule), is: say(bad.measured), allowed: say(bad.allowed) };
}

export function rampInView(guid, { top = null, base = null } = {}, { fmt = (v) => Math.round(v) + ' mm' } = {}) {
  return planned((w) => {
    pinGuardGuid(w, guid);
    const r = readRamps(w).find((x) => x.guid === guid);
    if (!r) refuse('model.err.ramp.none');
    const levels = readLevels(w), me = levels.find((l) => l.id === r.storey);
    if (!me) refuse('model.err.nolevel');
    const z0 = me.elevation + (r.base || 0), z1 = z0 + r.riseUsed;
    const nz0 = Number.isFinite(base) ? base : z0, nz1 = Number.isFinite(top) ? top : z1;
    const rise = nz1 - nz0, off = Math.round(nz0 - me.elevation);
    if (off < 0) refuse('model.err.ev.rampbase');
    if (!(rise >= 10)) refuse('model.err.ramp.rise');
    const ch = { base: off, rise };
    // the foot, the top end and so the run stay where they are in the plan: the slope is what changes
    if (r.shape === 'curved') Object.assign(ch, { mode: 'angle', sweep: r.sweepUsed || r.sweep });
    else Object.assign(ch, { mode: 'length', length: r.runUsed });
    if (Number.isFinite(top)) {
      const hit = levels.find((l) => Math.abs(l.elevation - nz1) < 1 && l.elevation > me.elevation + off);
      ch.topLevel = hit ? hit.guid : '';
    } else if (r.topLevel) {
      const lt = levels.find((l) => l.guid === r.topLevel);
      if (!lt || Math.abs(lt.elevation - nz1) >= 1) ch.topLevel = '';
    }
    const bad = ruleBroken(r, { ...r, ...ch }, rise, fmt);
    if (bad) refuse('model.err.ev.ramprule', bad);
    return changeRamp(guid, ch);
  });
}

export function footingInView(guid, { top = null, underside = null } = {}) {
  return planned((w) => {
    pinGuardGuid(w, guid);
    const f = readFootings(w).find((x) => x.guid === guid);
    if (!f) refuse('model.err.gone');
    const l = readLevels(w).find((x) => x.id === f.storey);
    if (!l) refuse('model.err.nolevel');
    if (Number.isFinite(underside)) return changeFooting(guid, { thickness: Math.round(l.elevation + f.top - underside) });
    if (!Number.isFinite(top)) refuse('model.err.length');
    return changeFooting(guid, { top: Math.round(top - l.elevation) });
  });
}

export function removeBuildInView(kind, guid) {
  return planned((w) => {
    pinGuardGuid(w, guid);
    if (kind === 'curtain') return removeCurtains([guid]);
    if (kind === 'ramp') return removeRamps([guid]);
    if (kind === 'footing') return removeFootings([guid]);
    return removeElements({ derived: [guid] });
  });
}

/** Click-and-type figures for a picked one. `model.build` = buildInView(…). Lengths are mm. */
export function buildFigures(sel, view, model, ctx) {
  const out = [];
  const kind = BUILD_KINDS.find((k) => sel[k]);
  const it = kind && (model.build?.[kind + 's'] || []).find((x) => x.guid === sel[kind]);
  if (!it) return out;
  const run = (op0) => ctx.run(op0, kind);
  const fig = (id, a, b, off, value, apply, min = -1e7) => out.push({ id, a, b, off, value, text: ctx.fmt(value), min, apply });
  const L = view.base, lv = it.level;
  if (kind === 'ceiling') fig('cheight', [it.x1, lv], [it.x1, it.y0], -2, it.y0 - lv, (mm) => run(ceilingInView(it.guid, { y: lv + L + mm })), 100);
  else if (kind === 'curtain') {
    fig('height', [it.x1, it.y0], [it.x1, it.y1], -2, it.y1 - it.y0, (mm) => run(curtainInView(view, it.guid, 'top', { y: it.base + mm })), 100);
    fig('base', [it.x0, lv], [it.x0, it.y0], 2, it.y0 - lv, (mm) => run(curtainInView(view, it.guid, 'mid', { dz: mm - (it.y0 - lv) })));
  } else if (kind === 'ramp') {
    const [fx, fy] = it.foot, [hx, hy] = it.head;
    fig('top', [hx, lv], [hx, hy], -2, hy - lv, (mm) => run(rampInView(it.guid, { top: lv + L + mm }, { fmt: ctx.fmt })), 10);
    fig('base', [fx, lv], [fx, fy], 2, fy - lv, (mm) => run(rampInView(it.guid, { base: lv + L + mm }, { fmt: ctx.fmt })), 0);
  } else {
    fig('top', [it.x1, lv], [it.x1, it.y1], -2, it.y1 - lv, (mm) => run(footingInView(it.guid, { top: lv + L + mm })));
    fig('depth', [it.x0, it.y0], [it.x0, it.y1], 2, it.y1 - it.y0, (mm) => run(footingInView(it.guid, { underside: it.y1 + L - mm })), 50);
  }
  return out;
}
