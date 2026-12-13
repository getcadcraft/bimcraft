/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-gutters-ui.js — the "Pick eaves" and "Place outlet" parts of a roof's Rainwater section in Properties (0.15 MW.613), and the pure helpers under them.
 *   eaveList(plan, set) → [{ edge, a, b, len }]        every eave run of the roof (before the picked edges choose among them)
 *   nearestGutter(plan, set, p, reach) → { edge, t, at: [x, y], dist } | null   the point of a gutter nearest a plan point (mm), within reach
 *   mountGutterPicks(c) adds the rows: c = { gt, plan, S, host, t, el, field, run, drawOverlay, roofType: { key, save } | null, wlId }
 */
import { gutterRuns } from './res-gutters.js';

const FASCIA_T = 38.1;   // the fascia board's thickness the gutter hangs outside of (res-gutters.js)

export function eaveList(plan, set) {
  return gutterRuns(plan, { ...set, edges: 'all' }).map((r) => ({ edge: r.edge, a: r.a, b: r.b, len: r.len }));
}

export function nearestGutter(plan, set, p, reach = 800) {
  let best = null;
  for (const r of gutterRuns(plan, set)) {
    const off = FASCIA_T + set.width / 2, ax = r.a[0] + r.out[0] * off, ay = r.a[1] + r.out[1] * off, dx = r.u[0], dy = r.u[1];
    const s = Math.min(r.len, Math.max(0, (p[0] - ax) * dx + (p[1] - ay) * dy)), x = ax + dx * s, y = ay + dy * s, dist = Math.hypot(p[0] - x, p[1] - y);
    if (dist <= reach && (!best || dist < best.dist)) best = { edge: r.edge, t: Math.round((s / r.len) * 10000) / 10000, at: [x, y], dist };
  }
  return best;
}

export function mountGutterPicks({ gt, plan, S, host, t, el, field, run, drawOverlay, roofType, fmtLen, wlId }) {
  if (!plan || plan.error) return;
  const eaves = eaveList(plan, gt);
  if (!eaves.length) return;
  const chosen = new Set(gt.edges === 'all' ? eaves.map((e) => e.edge) : gt.edges);
  const hi = (e, on) => { S.hiEdge = on && wlId === S.level ? [e.a[0], e.a[1], e.b[0], e.b[1]] : null; drawOverlay(); };
  const list = el('ol', { className: 'bc-rf-edges', 'data-mp-rfguteaves': '' }, ...eaves.map((e, i) => {
    const cb = el('input', { type: 'checkbox', checked: chosen.has(e.edge), 'data-mp-rfguteave': String(e.edge), 'aria-label': t('gut.eave', { n: i + 1, len: fmtLen(e.len) }) });
    cb.addEventListener('change', () => {
      const next = new Set(chosen);
      if (cb.checked) next.add(e.edge); else next.delete(e.edge);
      if (!next.size) { host.status(t('gut.err.noeave'), true); cb.checked = true; return; }
      run({ gutters: { edges: eaves.every((x) => next.has(x.edge)) ? 'all' : [...next].sort((a, b) => a - b) } });
    });
    const li = el('li', { 'data-mp-rfguteaverow': String(e.edge) }, el('label', {}, cb, ' ' + t('gut.eave', { n: i + 1, len: fmtLen(e.len) })));
    li.addEventListener('mouseenter', () => hi(e, true)); li.addEventListener('mouseleave', () => hi(e, false));
    return li;
  }));
  field(t('gut.eaves'), list);
  // Place outlet: the next click in the plan, on a gutter, puts an outlet there (its gutter falls to it and a downpipe stands there)
  const btn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mp-rfgutoutlet': '' }, t('gut.outlet.place'));
  const stop = () => { if (S.placeHook?.__gutters) S.placeHook = null; window.removeEventListener('keydown', onKey, true); btn.setAttribute('aria-pressed', 'false'); S.hiEdge = null; drawOverlay(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); stop(); host.status(t('gut.outlet.cancel')); } };
  btn.setAttribute('aria-pressed', 'false');
  btn.addEventListener('click', () => {
    if (S.placeHook?.__gutters) { stop(); return; }
    let hover = null;
    S.placeHook = {
      __gutters: true,
      move(p) { hover = nearestGutter(plan, gt, p); },
      click(p) {
        const h = nearestGutter(plan, gt, p);
        if (!h) { host.status(t('gut.outlet.miss'), true); return; }
        stop();
        run({ gutters: { outlets: [...(gt.outlets || []), { edge: h.edge, t: h.t }] } });
      },
      overlay(o) { if (hover) { const r = 150, [x, y] = hover.at; o.lines.push([x - r, y, x + r, y], [x, y - r, x, y + r]); } },
    };
    window.addEventListener('keydown', onKey, true);
    btn.setAttribute('aria-pressed', 'true');
    host.status(t('gut.outlet.hint'));
  });
  const clr = el('button', { type: 'button', className: 'btn-line btn-sm-cc', hidden: !(gt.outlets || []).length, 'data-mp-rfgutclear': '' }, t('gut.outlet.clear'));
  clr.addEventListener('click', () => run({ gutters: { outlets: [] } }));
  field(t('gut.outlets'), el('span', {}, btn, ' ', clr), el('span', { className: 'bc-sub', 'data-mp-rfgutoutlets': String((gt.outlets || []).length) }, ' ' + ((gt.outlets || []).length ? t('gut.outlet.count', { n: gt.outlets.length }) : t('gut.outlet.ends'))));
  if (roofType) {
    const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mp-rfguttype': '' }, t('gut.type.save'));
    b.addEventListener('click', () => roofType.save());
    field(t('gut.type'), b, el('span', { className: 'bc-sub' }, ' ' + t('gut.type.note', { name: roofType.name })));
  }
}
