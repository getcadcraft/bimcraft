/* SPDX-License-Identifier: Apache-2.0 */
/**
 * beam-grips-ui.js — grips on a picked beam in the plan (0.14 MW.419). Mounted by struct-ui.js (`mountBeamGrips(modelUi, R)`) through the
 * same extension hooks the floor grips use (`down`, `drag`, `up`, `overlay`, `selectClick`, `gripAt`). The Select tool, one beam picked:
 *   square grip at each end   drag: that end moves (snaps as the Beam tool does); a curved beam keeps its bulge, so the arc follows.
 *   round grip mid-beam       drag: the beam bends through the pointer (a straight beam becomes an arc, a curved one changes its radius);
 *                             drag it back onto the line between the ends and the beam is straight again.
 * A drag that cannot be built (an arc that turns more than three quarters of a circle) shows why and is refused on release.
 * One drag = one undo step (A.commit → changeBeam). Esc cancels. Also exports beamArcShape, the outline of a beam along an arc.
 */
import { beamArcPoints, changeBeam } from './model-beams.js';
import { bulgeThrough, BULGE_MAX, arcMid, arcLength, wallGeom } from './model-arcs.js';
import { fmtLen } from './model-units.js';

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** A beam along an arc: its outline (the centre line moved half the width to each side) and its centre line as segments. */
export function beamArcShape(a, b, bulge, width) {
  const c = beamArcPoints(a, b, bulge), h = width / 2, left = [], right = [];
  c.forEach((p, i) => {
    const p0 = c[Math.max(0, i - 1)], p1 = c[Math.min(c.length - 1, i + 1)], L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1, n = [-(p1[1] - p0[1]) / L * h, (p1[0] - p0[0]) / L * h];
    left.push([p[0] + n[0], p[1] + n[1]]); right.push([p[0] - n[0], p[1] - n[1]]);
  });
  return { poly: [...left, ...right.reverse()], centre: c.slice(1).map((p, i) => [c[i][0], c[i][1], p[0], p[1]]) };
}
const straightPoly = (a, b, width) => {
  const L = D(a, b) || 1, n = [-(b[1] - a[1]) / L * width / 2, (b[0] - a[0]) / L * width / 2];
  return [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]];
};
const shapeOf = (a, b, bulge, width) => (bulge ? beamArcShape(a, b, bulge, width).poly : straightPoly(a, b, width));

export function mountBeamGrips(modelUi, R) {
  let A = null;
  const G = { drag: null, swallow: false };
  const t = (...a) => A.t(...a);
  const tol = (px) => A.pv().pxToMm(px);

  /** The picked beam of the level shown, when exactly one thing is picked and the Select tool is on. */
  function cur() {
    if (!A || A.S.tool !== 'select' || !A.pv() || A.S.kind === 'rcp') return null;
    const keys = A.selectedKeys();
    if (keys.length !== 1) return null;
    const k = A.kb();
    return R.beams.find((b) => !b.systemPart && b.storey === A.S.level && k + b.id === keys[0]) || null;   // MW.1794: a system's beam has no grips of its own
  }
  const gripsOf = (b) => [{ p: b.a, kind: 'a' }, { p: b.b, kind: 'b' }, { p: b.bulge ? arcMid(b.a, b.b, b.bulge) : [(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2], kind: 'mid' }];

  /** What the beam becomes with the pointer at p: { a, b, bulge, err, snap }. */
  function solve(d, p, e) {
    const b = d.beam;
    if (d.kind === 'mid') {
      const sn = A.snapAt(p, e), q = sn.p, g = bulgeThrough(b.a, q, b.b);
      const bulge = Math.abs(g) < 1e-4 ? 0 : g;
      return { a: b.a, b: b.b, bulge, snap: sn.kind && sn.kind !== 'free' ? sn : null, err: Math.abs(bulge) > BULGE_MAX ? 'struct.err.beam.arc' : null };
    }
    const other = d.kind === 'a' ? b.b : b.a, sn = A.snapFrom(p, e, other), q = sn.p;
    const a2 = d.kind === 'a' ? q : b.a, b2 = d.kind === 'b' ? q : b.b;
    return { a: a2, b: b2, bulge: b.bulge, snap: sn.kind && sn.kind !== 'free' ? sn : null, err: D(a2, b2) < 100 ? 'struct.err.beam.short' : null };
  }
  const hit = (b, p, e) => { const px = e && e.pointerType === 'touch' ? 24 : 9; return gripsOf(b).filter((x) => D(p, x.p) <= tol(px)).sort((x, y) => D(p, x.p) - D(p, y.p))[0] || null; };
  const cancel = () => { if (!G.drag) return; G.drag = null; A.S.drag = null; A.drawOverlay(); };

  window.addEventListener('keydown', (e) => {
    if (G.drag && e.key === 'Escape') { cancel(); e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  A = modelUi.extend({
    gripAt(p, e) { const b = cur(); return !!(b && hit(b, p, e)); },
    down(p, e) {
      G.swallow = false;
      const b = cur();
      if (!b) return false;
      const g = hit(b, p, e);
      if (!g) return false;
      G.drag = { kind: g.kind, beam: b, from: p, at: null };
      A.host.status(t(g.kind === 'mid' ? 'struct.grip.mid' : 'struct.grip.end'));
      return true;
    },
    drag(p, e) { const d = G.drag; if (d) d.at = solve(d, p, e); },
    up(p, e, { moved, cancel: cc }) {
      const d = G.drag;
      if (!d) return;
      const b = cur();
      G.drag = null;
      if (cc || !b) { A.drawOverlay(); return; }
      G.swallow = moved <= 4;
      if (moved <= 4) { A.drawOverlay(); return; }
      const r = d.at || solve(d, p, e);
      if (r.err) { A.host.status(t(r.err), true); A.drawOverlay(); return; }
      A.commit(changeBeam(b.guid, { a: r.a, b: r.b, bulge: r.bulge }), { label: t('struct.beam'), verb: t('model.verb.moved'), select: [A.kb() + b.id] });
    },
    selectClick() { if (G.swallow) { G.swallow = false; return true; } return false; },
    toolChanged() { G.drag = null; },
    overlay(o) {
      const b = cur();
      if (!b) return;
      const d = G.drag;
      if (!d) { o.grips = [...(o.grips || []), ...gripsOf(b).map((g) => ({ p: g.p, kind: g.kind === 'mid' ? 'mid' : 'end' }))]; return; }
      const r = d.at;
      if (!r) return;
      o.walls.push(shapeOf(r.a, r.b, r.bulge, b.width));
      const g = r.bulge ? wallGeom({ a: r.a, b: r.b, bulge: r.bulge }) : null, U = A.units();
      o.hud = { p: d.kind === 'mid' ? (r.bulge ? arcMid(r.a, r.b, r.bulge) : [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2]) : (d.kind === 'a' ? r.a : r.b),
        text: r.err ? t(r.err) : fmtLen(r.bulge ? arcLength(r.a, r.b, r.bulge) : D(r.a, r.b), U) + (g?.arc ? '  R ' + fmtLen(g.arc.R, U) : '') };
      if (r.snap) o.snap = { p: r.snap.p, kind: r.snap.kind };
    },
  });
  if (typeof window !== 'undefined') window.bimcraftBeamGrips = { state: G, gripsOf: () => { const b = cur(); return b ? gripsOf(b) : []; } };   // for tests
  return { state: G };
}
