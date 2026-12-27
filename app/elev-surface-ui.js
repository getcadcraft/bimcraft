/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-surface-ui.js — MW.706: align a material's surface pattern on a face in an elevation or a section, a plug-in of elev-edit-ui.js.
 * Tool [data-ev-tool=sface] "Align pattern": click a start point on a face that shows a pattern, then click an edge to run along (a
 * line of the drawing, or any second point: the direction from the start point). The start point and angle are kept on the wall,
 * floor or roof, for that face side (surface-pattern.js). The row also types them [data-evsf-x / y / angle] and resets [data-evsf-reset]
 * for the face last picked, or the wall picked with Select. Test hook: window.bimcraftElevSurface = { state, faces() }.
 */
import { el } from './ui-util.js';
import { edgeAngle } from './drafting-pattern.js';
import { insideLoops, viewToFace } from './surface-pattern.js';
import { changeSurfaceOp } from './surface-readers.js';
import { placeFields } from './surface-pattern-ui.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object

const NS = 'http://www.w3.org/2000/svg';
export function mountElevSurface(EV) {
  if (!EV?.plug) return null;
  const T = { face: null, a: null, row: null, holder: null, sig: '' };
  let K = null;
  const A = () => K.A, R = () => K.R;
  const t = (k, v) => A().t(k, v);
  const faces = () => R().view?.surfaces || [];
  const px = () => { const m = R().dlg?.querySelector('[data-ev-svg]')?.getScreenCTM(); return m && m.a > 0 ? 1 / m.a : 10; };
  const say = (m, bad) => K.hintText(m);
  const current = () => {
    const f = faces();
    if (T.face) { const hit = f.find((x) => x.guid === T.face.guid && x.side === T.face.side); if (hit) return hit; }
    const g = R().sel?.wall;
    return g ? f.find((x) => x.guid === g) || null : null;
  };
  const hit = (p) => faces().find((f) => insideLoops(f, p)) || null;
  const edgeNear = (p, tol) => {
    let best = null;
    for (const l of R().view?.lines || []) {
      const dx = l[2] - l[0], dy = l[3] - l[1], L2 = dx * dx + dy * dy;
      if (!(L2 > 0)) continue;
      const u = Math.max(0, Math.min(1, ((p[0] - l[0]) * dx + (p[1] - l[1]) * dy) / L2)), d = Math.hypot(p[0] - l[0] - dx * u, p[1] - l[1] - dy * u);
      if (d <= tol && (!best || d < best.d)) best = { d, seg: [[l[0], l[1]], [l[2], l[3]]] };
    }
    return best?.seg || null;
  };
  const snapPt = (p, tol) => {
    let best = null;
    for (const l of R().view?.lines || []) for (const q of [[l[0], l[1]], [l[2], l[3]]]) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d <= tol && (!best || d < best.d)) best = { d, q }; }
    return best ? best.q : [Math.round(p[0]), Math.round(p[1])];
  };
  const commit = (guid, side, change) => K.commit(changeSurfaceOp([guid], side, change), t('surf.label'));

  function syncRow() {
    if (!T.row) return;
    const has = faces().length > 0;
    T.row.hidden = !has;
    if (!has) { T.holder.replaceChildren(); T.sig = ''; return; }
    const f = current();
    const own = f ? A().S.data?.ownUnits?.byGuid.get(f.guid) || '' : '';   // 0.13 MU.3: the face's element's own units
    const sig = f ? [f.guid, f.side, JSON.stringify(f.at), own].join('|') : '';
    if (sig === T.sig || T.holder.contains(document.activeElement)) return;
    T.sig = sig;
    T.holder.replaceChildren(...(f ? [el('span', { className: 'bc-sub', 'data-evsf-face': f.side }, t('surf.side.' + f.side) + ' ' + String(f.pattern).replace(/^pat:/, '')),
      ...placeFields({ at: f.at, units: own || A().units(), fmt: unitFmt(own, A().units()), run: (c) => commit(f.guid, f.side, c), say, attr: 'data-evsf' })] : [el('span', { className: 'bc-sub' }, t('surf.pick'))]));
  }
  function panel() {
    const btn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-tool': 'sface', 'aria-pressed': 'false', onClick: () => K.setTool('sface') }, el('i', { className: 'bi bi-grid-3x3-gap', 'aria-hidden': 'true' }), ' ' + t('surf.tool'));
    T.holder = el('span', { className: 'bc-evdr-place', 'data-evsf-fields': '' });
    T.row = el('div', { className: 'bc-ev-bar bc-evdr', 'data-evsf-row': '', role: 'group', 'aria-label': t('surf.title'), hidden: true }, btn, T.holder);
    return T.row;
  }
  function down(p, e) {
    if (R().tool !== 'sface' || e.button > 0) return false;
    const tol = 8 * px();
    if (!T.a) {
      const f = hit(p);
      if (!f) { say(t('surf.err.noface')); return true; }
      T.face = { guid: f.guid, side: f.side };
      const q = snapPt(p, tol), uv = viewToFace(f.plane, q);
      if (!uv) { say(t('surf.err.noface')); return true; }
      T.a = { p: q, uv, face: f };
      say(t('surf.hint.edge')); K.draw();
      return true;
    }
    const f = T.a.face, edge = edgeNear(p, tol);
    let angle;
    if (edge) { const u = viewToFace(f.plane, edge[0]), v = viewToFace(f.plane, edge[1]); if (!u || !v) { say(t('surf.err.noface')); return true; } angle = edgeAngle(u, v); }
    else {
      const q = snapPt(p, tol), uv = viewToFace(f.plane, q);
      if (!uv || Math.hypot(uv[0] - T.a.uv[0], uv[1] - T.a.uv[1]) < 10 * px()) return true;
      angle = edgeAngle(T.a.uv, uv);
    }
    const at = T.a.uv.map((v) => Math.round(v * 1000) / 1000);
    T.a = null; T.sig = '';
    commit(f.guid, f.side, { origin: at, angle });
    K.setTool('select');
    return true;
  }
  K = EV.plug({
    panel,
    hint: (tool) => (tool === 'sface' ? t(T.a ? 'surf.hint.edge' : 'surf.hint.start') : null),
    draw: ({ g, vb, fs, Y }) => {
      syncRow();
      if (T.a) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', T.a.p[0]); c.setAttribute('cy', Y(T.a.p[1])); c.setAttribute('r', fs * 0.35); c.setAttribute('class', 'ev-dr-snap'); c.setAttribute('data-evsf-start', ''); g.append(c); }
    },
    down,
    toolChanged: () => { T.a = null; },
    escape: () => { if (!T.a) return false; T.a = null; K.draw(); return true; },
  });
  window.bimcraftElevSurface = { state: T, faces };
  return { state: T };
}
