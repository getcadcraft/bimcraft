/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plan-group-ui.js — picking and dragging an add-on's group in the plan with the Select tool (0.12 DOME.18; plan-group-hook.js has the provider's shape).
 *
 *   click on one of its elements (or on bare plan inside its outline)   the whole group is selected (Ctrl, Cmd or Shift: added to the selection)
 *   click on one of its elements while it is selected                   that element alone is selected
 *   press there and drag                                               the group follows: its outline moves, with the distance and what the provider says
 *   let go                                                             the provider writes the move (one undo step) or refuses it, and the status line says which
 *   Esc while dragging                                                 nothing moves
 * A press on anything else (a wall or furniture of your own standing inside the outline, a grip of a picked wall) is left to the tool it belongs to.
 */
import { planGroupProviders } from './plan-group-hook.js';
import { fmtLen } from './model-units.js';

const inLoop = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const inside = (loops, p) => loops.reduce((n, l) => n + (inLoop(l, p[0], p[1]) ? 1 : 0), 0) % 2 === 1;

export function mountPlanGroups(modelUi) {
  let A = null;
  const G = { drag: null, swallow: false };

  function groupsHere() {
    const out = [], level = A.level();
    if (!level || A.S.tool !== 'select' || A.S.kind === 'rcp' || A.S.callout) return out;
    for (const pr of planGroupProviders()) {
      let list = [];
      try { list = pr.groups(level.guid) || []; } catch (e) { console.warn('plan group provider failed:', e); }
      for (const g of list) out.push({ ...g, pr });
    }
    return out;
  }
  const keysOf = (g) => g.ids.map((id) => A.kb() + id);
  /** The group a press at plan point p belongs to: the one whose element is under the pointer, else (on bare plan) the one whose outline holds p. */
  function groupAt(p, e) {
    const list = groupsHere();
    if (!list.length) return null;
    const wall = A.gripWall?.();
    if (wall) { const tol = A.pv().pxToMm(9), mid = [(wall.a[0] + wall.b[0]) / 2, (wall.a[1] + wall.b[1]) / 2]; if ([wall.a, wall.b, mid].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol)) return null; }
    const hit = e && e.clientX !== undefined ? A.pv().hit(e.clientX, e.clientY) : null;
    if (hit !== null && hit !== undefined) return list.find((g) => keysOf(g).includes(hit)) || null;
    const here = list.filter((g) => inside(g.loops, p));
    // where outlines overlap (joined groups), the one whose middle is nearest
    const off = (g) => { const l = g.loops[0]; let x = 0, y = 0; for (const q of l) { x += q[0]; y += q[1]; } return Math.hypot(p[0] - x / l.length, p[1] - y / l.length); };
    return here.sort((a, b) => off(a) - off(b))[0] || null;
  }
  const shift = (d, p) => { const r = Math.max(1, A.round() || 1); return [Math.round((p[0] - d.from[0]) / r) * r, Math.round((p[1] - d.from[1]) / r) * r]; };
  const cancel = () => { if (!G.drag) return false; G.drag = null; A.S.drag = null; A.drawOverlay(); return true; };

  window.addEventListener('keydown', (e) => { if (G.drag && e.key === 'Escape') { cancel(); e.preventDefault(); e.stopImmediatePropagation(); } }, true);

  A = modelUi.extend({
    down(p, e) {
      G.swallow = false;
      if (A.ask('gripAt', p, e)) return false;   // 2026-11-29 (DOME.36): a grip of the picked part (a floor's corner or edge) is that part's: it reshapes it, it does not drag the whole group
      const g = groupAt(p, e);
      if (!g) return false;
      G.drag = { g, from: p.slice(), by: [0, 0], said: null, add: !!(e && (e.ctrlKey || e.metaKey || e.shiftKey)), moved: false };
      return true;
    },
    drag(p) {
      const d = G.drag;
      if (!d) return;
      d.by = shift(d, p);
      d.moved = d.moved || Math.hypot(p[0] - d.from[0], p[1] - d.from[1]) > A.pv().pxToMm(4);
      try { d.said = d.moved && d.g.pr.preview ? d.g.pr.preview(d.g.key, d.by[0], d.by[1]) : null; } catch (err) { d.said = { bad: true, note: String((err && err.message) || err) }; }
      d.at = p;
    },
    up(p, e, { moved, cancel: dropped }) {
      const d = G.drag;
      G.drag = null;
      if (!d || dropped) { A.drawOverlay(); return; }
      if (moved <= 4) {   // a click: the whole group is picked; a click on one of its parts while it is picked (or while one of its parts is) picks that part alone
        const keys = keysOf(d.g), cur = new Set(A.selectedKeys());
        const hit = e && e.clientX !== undefined ? A.pv().hit(e.clientX, e.clientY) : null;
        const inGroup = !!cur.size && (cur.size === 1 ? keys.includes([...cur][0]) : cur.size === keys.length && keys.every((k) => cur.has(k)));
        if (!d.add && inGroup && keys.includes(hit)) { A.host.select([hit]); G.swallow = true; return; }
        if (d.add) { const had = keys.every((k) => cur.has(k)); for (const k of keys) had ? cur.delete(k) : cur.add(k); A.host.select([...cur]); } else A.host.select(keys);
        A.host.status(A.t('model.group.picked', { name: d.g.name }));
        G.swallow = true;   // the click that follows the press has been dealt with
        return;
      }
      const by = shift(d, p);
      A.drawOverlay();
      if (!by[0] && !by[1]) return;
      Promise.resolve(d.g.pr.move(d.g.key, by[0], by[1])).then((r) => { if (r && r.message) setTimeout(() => A.host.status(r.message, !!r.refused), r.refused ? 0 : 600); }).catch((err) => A.host.status(String((err && err.message) || err), true));
    },
    selectClick() { if (G.swallow) { G.swallow = false; return true; } return false; },
    toolChanged() { G.drag = null; },
    escape() { return cancel(); },
    overlay(o) {
      const d = G.drag;
      if (!d || !d.moved) return;
      for (const l of d.g.loops) for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; o.lines.push([a[0] + d.by[0], a[1] + d.by[1], b[0] + d.by[0], b[1] + d.by[1]]); }
      o.hud = { p: d.at || d.from, text: fmtLen(Math.hypot(d.by[0], d.by[1]), A.units()) + (d.said && d.said.note ? '\n' + d.said.note : '') };
    },
  });
  if (typeof window !== 'undefined') window.bimcraftPlanGroups = { state: G, here: () => groupsHere().map((g) => ({ key: g.key, name: g.name, loops: g.loops, ids: g.ids })), screen: (pt) => { const r = A.pv().canvas.getBoundingClientRect(), q = A.pv().toScreen(pt); return { x: r.left + q.x, y: r.top + q.y }; } };   // for tests
  return { state: G };
}
