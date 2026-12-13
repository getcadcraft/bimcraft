/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ramp-grips-ui.js — grips on a picked straight ramp in the plan (0.14 MW.344). Mounted by model-floors-ui.js
 * (`mountRampGrips(modelUi, R)`), through the same extension hooks the floor and beam grips use. The Select tool, one straight ramp picked:
 *   round grip mid-ramp        drag: the whole ramp moves (snaps as the other tools do)
 *   square grip at each end    drag: that end moves along the ramp's own line and the length changes; the slope follows (the rise stays).
 *                              Alt held on the press: the slope stays and the rise it climbs changes instead (the level it was set to
 *                              is let go; the rise is typed in mm from then on)
 *   round grip behind the foot drag: the ramp turns about its foot (to the nearest 15° when within 2° of it)
 * A drag that cannot be built (shorter than 300 mm, or a driveway shorter than its two easings) shows why and is refused on release.
 * One drag = one undo step (A.commit → changeRamp). Esc cancels. Curved ramps keep their existing editing (Properties).
 * The maths (`rampGripPoints`, `rampGripSolve`) is pure: bin/test-bimcraft.mjs --draw06 --only mw344.
 */
import { rampLayout, changeRamp } from './model-ramps.js';
import { rulesFor } from './ramp-rules.js';
import { fmtLen } from './model-units.js';

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const MIN_RUN = 300;

/** The grips of a ramp (r from readRamps): { move, foot, top, turn } as plan points; `back` = how far behind the foot the turn grip sits (mm). */
export function rampGripPoints(r, back = 400) {
  const lay = rampLayout(r, r.riseUsed);
  if (lay.error) return null;
  return { move: lay.P(lay.run / 2, 0), foot: lay.P(0, 0), top: lay.P(lay.run, 0), turn: lay.P(-back, 0), lay };
}

/**
 * What the ramp becomes with the pointer at p. kind: 'move' | 'foot' | 'top' | 'turn'; opts: { from (move: where the drag began), alt }.
 * → { ch: the change for changeRamp, layout, err: a language key | null }
 */
export function rampGripSolve(r, kind, p, opts = {}) {
  const a = (r.angle || 0) * Math.PI / 180, u = [Math.cos(a), Math.sin(a)], st = r.start;
  let ch = {};
  if (kind === 'move') {
    const f = opts.from || p;
    ch = { start: [st[0] + p[0] - f[0], st[1] + p[1] - f[1]] };
  } else if (kind === 'turn') {
    let ang = Math.atan2(p[1] - st[1], p[0] - st[0]) * 180 / Math.PI;
    const near = Math.round(ang / 15) * 15;
    ang = Math.abs(ang - near) <= 2 ? near : Math.round(ang * 10) / 10;
    ch = { angle: ang };
  } else {
    const along = (p[0] - st[0]) * u[0] + (p[1] - st[1]) * u[1];
    const run = kind === 'top' ? along : r.runUsed - along;
    if (kind === 'foot') ch.start = [st[0] + u[0] * along, st[1] + u[1] * along];
    if (!(run >= MIN_RUN)) return { ch, layout: null, err: 'model.err.ramp.short' };
    const eff = r.kind === 'wheelchair' ? { maxRise: rulesFor(r).flightRise, landing: rulesFor(r).landing } : r;
    if (!opts.alt) Object.assign(ch, { mode: 'length', length: run });
    else if (r.kind === 'driveway') Object.assign(ch, { mode: 'slope', topLevel: '', rise: (run - (r.easing || 1000)) / r.slope });
    else {
      let rise = 0;
      for (let n = 1; n <= 80 && !rise; n++) { const x = (run - (n - 1) * eff.landing) / r.slope; if (x > 0 && Math.ceil(x / eff.maxRise - 1e-9) === n) rise = x; }
      if (!(rise > 0)) return { ch, layout: null, err: 'model.err.ramp.short' };
      Object.assign(ch, { mode: 'slope', topLevel: '', rise });
    }
  }
  const next = { ...r, ...ch };
  const lay = rampLayout(next, ch.rise ?? r.riseUsed);
  return { ch, layout: lay.error ? null : lay, err: lay.error || null };
}

export function mountRampGrips(modelUi, R) {
  let A = null;
  const G = { drag: null, swallow: false };
  const t = (...a) => A.t(...a);
  const tol = (px) => A.pv().pxToMm(px);

  /** The picked straight ramp of the level shown, when exactly one ramp is picked and the Select tool is on. */
  function cur() {
    if (!A || A.S.tool !== 'select' || !A.pv() || A.S.kind === 'rcp') return null;
    const keys = A.selectedKeys(), k = A.kb();
    if (!keys.length) return null;
    const hit = new Set(keys.map((key) => R.ramps.find((x) => k + x.id === key || x.parts.some((p) => k + p === key))?.guid));
    if (hit.size !== 1) return null;
    const r = R.ramps.find((x) => x.guid === [...hit][0]);
    return r && r.shape !== 'curved' && r.storey === A.S.level ? r : null;
  }
  const gripsOf = (r) => { const g = rampGripPoints(r, tol(26)); return g ? [{ p: g.move, kind: 'move' }, { p: g.foot, kind: 'foot' }, { p: g.top, kind: 'top' }, { p: g.turn, kind: 'turn' }] : []; };
  const hit = (r, p, e) => { const px = e && e.pointerType === 'touch' ? 24 : 9; return gripsOf(r).filter((x) => D(p, x.p) <= tol(px)).sort((x, y) => D(p, x.p) - D(p, y.p))[0] || null; };
  const cancel = () => { if (!G.drag) return; G.drag = null; A.S.drag = null; A.drawOverlay(); };
  const solve = (d, p, e) => {
    const sn = d.kind === 'move' ? A.snapAt(p, e) : { p, kind: 'free' };
    return { ...rampGripSolve(d.ramp, d.kind, sn.p, { from: d.from, alt: d.alt }), snap: sn.kind && sn.kind !== 'free' ? sn : null };
  };

  window.addEventListener('keydown', (e) => {
    if (G.drag && e.key === 'Escape') { cancel(); e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  A = modelUi.extend({
    gripAt(p, e) { const r = cur(); return !!(r && hit(r, p, e)); },
    down(p, e) {
      G.swallow = false;
      const r = cur();
      if (!r) return false;
      const g = hit(r, p, e);
      if (!g) return false;
      G.drag = { kind: g.kind, ramp: r, from: g.p, alt: !!(e && e.altKey), at: null };
      A.host.status(t('model.ramp.grip.' + g.kind));
      return true;
    },
    drag(p, e) { const d = G.drag; if (d) d.at = solve(d, p, e); },
    up(p, e, { moved, cancel: cc }) {
      const d = G.drag;
      if (!d) return;
      const r = cur();
      G.drag = null;
      if (cc || !r) { A.drawOverlay(); return; }
      G.swallow = moved <= 4;
      if (moved <= 4) { A.drawOverlay(); return; }
      const s = d.at || solve(d, p, e);
      if (s.err) { A.host.status(t(s.err), true); A.drawOverlay(); return; }
      A.commit(changeRamp(r.guid, s.ch), { label: t('model.ramp'), verb: t(d.kind === 'move' ? 'model.verb.moved' : 'model.verb.changed'), select: [A.kb() + r.id] });
    },
    selectClick() { if (G.swallow) { G.swallow = false; return true; } return false; },
    toolChanged() { G.drag = null; },
    overlay(o) {
      const r = cur();
      if (!r) return;
      const d = G.drag;
      if (!d) { o.grips = [...(o.grips || []), ...gripsOf(r).map((g) => ({ p: g.p, kind: g.kind === 'move' || g.kind === 'turn' ? 'mid' : 'end' }))]; return; }
      const s = d.at;
      if (!s) return;
      if (s.layout) o.walls.push(s.layout.outline);
      const U = A.units(), lay = s.layout;
      const at = d.kind === 'top' && lay ? lay.P(lay.run, 0) : d.kind === 'foot' && lay ? lay.P(0, 0) : d.kind === 'turn' ? d.ramp.start : lay ? lay.P(lay.run / 2, 0) : d.from;
      o.hud = { p: at, text: s.err ? t(s.err) : lay ? t('model.ramp.grip.hud', { run: fmtLen(lay.run, U), slope: '1:' + Math.round(lay.slope * 10) / 10, angle: Math.round((s.ch.angle ?? d.ramp.angle) * 10) / 10 }) : '' };
      if (s.snap) o.snap = { p: s.snap.p, kind: s.snap.kind };
    },
  });
  if (typeof window !== 'undefined') window.bimcraftRampGrips = { state: G, gripsOf: () => { const r = cur(); return r ? gripsOf(r) : []; } };   // for tests
  return { state: G };
}
