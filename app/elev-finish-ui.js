/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-finish-ui.js: wall finishes on the face seen in an elevation or a section (0.13 BK.26 and BK.28, session bim-13), a plug-in of elev-edit-ui.js
 * (the same one wall-shape-view-ui.js uses). The rules are lib/finishes (dev/finishes/lib/), the reading and writing dev/finishes/wall-finishes.js;
 * this file only reads clicks and draws.
 *   BK.26  Finish zone [data-ev-tool=finish]: two clicks on a wall face (opposite corners) put a finish zone there: along the wall and up from its base,
 *          measured on the face the view looks at. The finish type is the one in [data-evfin-type]. One undo step, as the Wall finishes panel's own change.
 *   BK.28  The set-out is drawn on the face: every finish zone of a face the view looks at is shaded (group [data-evfin-zone]) and a tile finish shows its
 *          tiles up to the cut line: the whole tiles and the cut ones apart (paths [data-evfin-whole], [data-evfin-cut]), a diagonal pattern as turned tiles.
 *          [data-evfin-show] turns the drawing off.
 * Test hook: window.bimcraftElevFinish = { state, zones() }.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import * as F from './finishes/wall-finishes.js';
import * as M from './finishes/lib/model.js';
import { surfaces } from './finishes/lib/schedule.js';

const CSS = `.bc-ev-stage .ev-fin-zone { fill: color-mix(in srgb, var(--action) 14%, transparent); stroke: var(--action); stroke-width: 1; vector-effect: non-scaling-stroke; pointer-events: none; }
.bc-ev-stage .ev-fin-tile { fill: none; stroke: var(--ink-2, #666); stroke-width: .6; vector-effect: non-scaling-stroke; pointer-events: none; }
.bc-ev-stage .ev-fin-cut { fill: color-mix(in srgb, var(--action) 30%, transparent); stroke: var(--ink, #111); stroke-width: .8; vector-effect: non-scaling-stroke; pointer-events: none; }
.bc-ev-bar .bc-evfin { display: inline-flex; gap: .3rem; align-items: center; }`;

export function mountElevFinish(modelUi) {
  const EV = typeof window !== 'undefined' ? window.bimcraftElevEdit : null;
  if (!EV?.plug) return null;
  if (!document.getElementById('bc-evfin-css')) { const st = document.createElement('style'); st.id = 'bc-evfin-css'; st.textContent = CSS; document.head.append(st); }
  const T = { a: null, type: '', show: true, memo: null };
  const NS = 'http://www.w3.org/2000/svg';
  const S = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); return n; };
  let K = null;
  const A = () => K.A, R = () => K.R;
  const t = (k, v) => A().t(k, v);
  const W = () => (A().ed() ? new ModelWriter(A().ed().W, A().ed().api, A().ed().mid) : null);
  const viewKind = () => R().F?.kind;
  const ok = () => R().dlg && (viewKind() === 'elevation' || viewKind() === 'section');

  /** What the file holds now, read once per state of the model: the document, the wall rows, the zones with their tiles. */
  function read() {
    const w = W(), ed = A().ed();
    if (!w || !ed) return null;
    const tag = ed.mid + ':' + (ed.changes?.length ?? 0);
    if (T.memo?.tag === tag) return T.memo;
    const doc = F.readWallFinishes(w);
    let rows = null, S2 = null;
    if (doc.faces.length) { rows = F.wallRows(w); S2 = surfaces(doc, rows.walls, { list: true }); }
    T.memo = { tag, w, doc, rows, S: S2 };
    return T.memo;
  }
  /** The face of a wall item that looks at the viewer: the one whose outward side is against the way the view looks. */
  const faceOf = (it) => (((-it.u[1]) * R().F.dir[0] + it.u[0] * R().F.dir[1]) < 0 ? 'left' : 'right');
  const toX = (it, s) => it.xa + it.along * s;
  const itemAt = (p) => R().items.walls.filter((q) => p[0] >= q.x0 && p[0] <= q.x1 && p[1] >= q.y0 && p[1] <= q.y1).sort((x, y) => (x.x1 - x.x0) * (x.y1 - x.y0) - (y.x1 - y.x0) * (y.y1 - y.y0))[0] || null;

  function evDraw({ g, Y }) {
    const b = R().dlg?.querySelector('[data-ev-tool="finish"]'); if (b) b.disabled = !ok();
    const sel = R().dlg?.querySelector('[data-evfin-type]');
    if (!ok()) return;
    const D = read();
    if (sel && D) {
      const want = D.doc.types.map((x) => x.id + ':' + x.name).join('|');
      if (sel.dataset.evfinSig !== want) { sel.dataset.evfinSig = want; sel.replaceChildren(...D.doc.types.map((x) => el('option', { value: x.id }, x.name))); if (!D.doc.types.some((x) => x.id === T.type)) T.type = D.doc.types[0]?.id || ''; }
      sel.value = T.type;
    }
    if (!T.show || !D?.S) return;
    const items = new Map(R().items.walls.map((q) => [q.guid, q]));
    const layer = S('g', { 'data-evfin': '' });
    for (const r of D.S.rows) {
      const it = items.get(r.wall);
      if (!it || r.lost || !(r.net > 0) || r.face !== faceOf(it)) continue;
      const box = (q) => ({ x: Math.min(toX(it, q.s0), toX(it, q.s1)), w: Math.abs(toX(it, q.s1) - toX(it, q.s0)), y: it.y0 + q.v1, h: q.v1 - q.v0 });
      const zg = S('g', { 'data-evfin-zone': r.id, 'data-evfin-type-name': r.typeName });
      for (const q of r.pieces) { const bx = box(q); zg.append(S('rect', { class: 'ev-fin-zone', x: bx.x, y: Y(bx.y), width: Math.max(1, bx.w), height: Math.max(1, bx.h) })); }
      const tl = r.tiles?.list;
      if (tl?.length) {
        let whole = '', cutd = '';
        const drawPoly = (poly) => 'M' + poly.map((q) => toX(it, q[0]).toFixed(1) + ' ' + Y(it.y0 + q[1]).toFixed(1)).join('L') + 'Z';
        for (const tile of tl) {
          const parts = tile.parts || r.pieces.map((pc) => { const i = { s0: Math.max(tile.rect.s0, pc.s0), s1: Math.min(tile.rect.s1, pc.s1), v0: Math.max(tile.rect.v0, pc.v0), v1: Math.min(tile.rect.v1, pc.v1) }; return i.s1 - i.s0 > 1e-6 && i.v1 - i.v0 > 1e-6 ? [[i.s0, i.v0], [i.s1, i.v0], [i.s1, i.v1], [i.s0, i.v1]] : null; }).filter(Boolean);
          for (const p of parts) { if (tile.cut) cutd += drawPoly(p); else whole += drawPoly(p); }
        }
        if (whole) zg.append(S('path', { class: 'ev-fin-tile', d: whole, 'data-evfin-whole': String(r.tiles.whole) }));
        if (cutd) zg.append(S('path', { class: 'ev-fin-cut', d: cutd, 'data-evfin-cut': String(r.tiles.cut) }));
      }
      layer.append(zg);
    }
    g.append(layer);
  }

  const say = (key, fill) => K.hintText(t(key, fill));
  function down(p) {
    if (R().tool !== 'finish') return false;
    if (!ok()) return true;
    const D = read();
    if (!D) return true;
    if (!D.doc.types.length) { say('evfin.err.notype'); return true; }
    const it = itemAt(p);
    if (!it) { say('evfin.err.wall'); T.a = null; return true; }
    const face = faceOf(it), s = (p[0] - it.xa) * it.along, v = p[1] - it.y0;
    if (!T.a) { T.a = { guid: it.guid, face, s, v }; say('evfin.hint.2'); return true; }
    const a = T.a; T.a = null;
    if (a.guid !== it.guid || a.face !== face) { say('evfin.err.same'); return true; }
    const w = W(), rows = D.rows || F.wallRows(w), info = F.wallFaceInfo(w, it.guid, face, rows);
    if (!info) { say('evfin.err.curved'); return true; }
    const type = T.type || D.doc.types[0].id;
    let z;
    try { z = M.zoneFromCorners([[a.s, a.v], [s, v]], info.geom); } catch (e) { say('evfin.err.small'); return true; }
    const name = t('evfin.zone.name', { n: (D.doc.faces.find((f) => f.wall === it.guid && f.face === face)?.zones.length || 0) + 1 });
    K.commit(F.wallFinishOp((d) => M.withZone(d, it.guid, face, { ...z, kind: 'custom', type, name })), t('evfin.what'));
    T.memo = null;
    say('evfin.hint.1');
    return true;
  }
  function move(p) {
    if (R().tool !== 'finish' || !T.a || !ok()) return false;
    const ghost = R().dlg?.querySelector('[data-ev-ghost]'), it = R().items.walls.find((q) => q.guid === T.a.guid);
    if (!ghost || !it) return false;
    const x0 = toX(it, T.a.s), y0 = it.y0 + T.a.v;
    ghost.replaceChildren(S('rect', { class: 'ev-ghost', x: Math.min(x0, p[0]), y: -Math.max(y0, p[1]), width: Math.abs(p[0] - x0), height: Math.abs(p[1] - y0) }));
    return true;
  }

  K = EV.plug({
    buttons: ({ setTool, icon }) => {
      const sel = el('select', { className: 'select-cc', 'data-evfin-type': '', 'aria-label': t('evfin.type') });
      sel.addEventListener('change', () => { T.type = sel.value; });
      const show = el('input', { type: 'checkbox', 'data-evfin-show': '', checked: T.show });
      show.addEventListener('change', () => { T.show = show.checked; K.draw(); });
      return [el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-tool': 'finish', 'aria-pressed': 'false', title: t('evfin.tool.title'), onClick: () => setTool('finish') }, icon('bi-brush'), ' ' + t('evfin.tool')),
        el('span', { className: 'bc-evfin' }, sel, el('label', {}, show, ' ' + t('evfin.show')))];
    },
    hint: (tool) => (tool === 'finish' ? t(T.a ? 'evfin.hint.2' : 'evfin.hint.1') : null),
    draw: evDraw, down, move,
    toolChanged: () => { T.a = null; },
    escape: () => { if (R().tool === 'finish' && T.a) { T.a = null; say('evfin.hint.1'); return true; } return false; },
  });
  if (typeof window !== 'undefined') window.bimcraftElevFinish = { state: T, zones: () => (read()?.S?.rows || []).map((r) => ({ id: r.id, face: r.face, net: r.net, tiles: r.tiles ? { whole: r.tiles.whole, cut: r.tiles.cut } : null })) };
  return { state: T };
}
