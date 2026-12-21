/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/route-alternatives-ui.js — FX.1357: the routes between two ports as transparent previews in the 3D view, and a small list to switch between them
 * before confirming. Mounted by mep/pipes-3d-ui.js (Connect ports). The engine is mep/route-alternatives.js; nothing here writes the model.
 *
 *   mountAlternatives({ doc, t, L, view, level, onPick }) → { show(alts, od, plan), hide(), pick(i), step(d), current() → alt | null, on() }
 *   show draws every alternative as a faint box tube (grey) and the picked one in green, and lists them in a panel (data-route-alts)
 *   onPick(alt) tells the caller which one is picked (the caller puts its corners in the plan Enter will draw).
 */
const GREEN = '#2a9d6f', GREY = '#8a949e';

/** The eight corners of the box around one leg of a run (bottom 0-3, top 4-7), model mm, for `view.boxes`. */
export function legBox(a, b, half) {
  const lo = [Math.min(a[0], b[0]) - half, Math.min(a[1], b[1]) - half, Math.min(a[2], b[2]) - half], hi = [Math.max(a[0], b[0]) + half, Math.max(a[1], b[1]) + half, Math.max(a[2], b[2]) + half];
  return [[lo[0], lo[1], lo[2]], [hi[0], lo[1], lo[2]], [hi[0], hi[1], lo[2]], [lo[0], hi[1], lo[2]], [lo[0], lo[1], hi[2]], [hi[0], lo[1], hi[2]], [hi[0], hi[1], hi[2]], [lo[0], hi[1], hi[2]]];
}

export function mountAlternatives({ doc, t, L, view, level, onPick }) {
  let alts = null, ix = 0, od = 60, host = null;
  const tt = (k, vars, fb) => { const s = t(k, vars); return s && s !== k ? s : fb; };
  const label = (a) => (a.labels.length ? a.labels.map((l) => tt('mep.alt.' + l, null, l)).join(' + ') : tt('mep.alt.other', null, 'Another route'));
  const row = (a) => tt('mep.alt.row', { len: L(a.length), elbows: a.bends, dp: (a.dp / 1000).toFixed(2), clashes: a.clashes, reach: a.reachPct }, `${L(a.length)} long, ${a.bends} elbows, ${(a.dp / 1000).toFixed(2)} kPa, ${a.clashes} clashes, ${a.reachPct}% in reach`);

  function drawPreview() {
    const V = view();
    if (!V || !alts) return;
    const e0 = level();
    const boxes = [];
    alts.forEach((a, i) => { if (i === ix) return; for (let k = 1; k < a.points.length; k++) boxes.push({ c: legBox([a.points[k - 1][0], a.points[k - 1][1], a.points[k - 1][2] + e0], [a.points[k][0], a.points[k][1], a.points[k][2] + e0], od / 2), color: GREY }); });
    const sel = alts[ix];
    for (let k = 1; k < sel.points.length; k++) boxes.push({ c: legBox([sel.points[k - 1][0], sel.points[k - 1][1], sel.points[k - 1][2] + e0], [sel.points[k][0], sel.points[k][1], sel.points[k][2] + e0], od / 2 + 10), color: GREEN });
    try { V.boxes?.(boxes); } catch { /* no 3D view */ }
  }
  function render() {
    if (!host) {
      host = doc.createElement('div');
      host.setAttribute('data-route-alts', '');
      host.setAttribute('role', 'listbox');
      host.setAttribute('aria-label', tt('mep.alt.title', null, 'Route alternatives'));
      host.style.cssText = 'position:fixed;z-index:60;left:1rem;bottom:1rem;max-width:min(26rem,calc(100vw - 2rem));padding:.5rem;border:1px solid var(--pen-2,#3b4350);border-radius:4px;background:var(--sheet-2,#fff);color:var(--ink,#1d232b);font:13px/1.35 system-ui,sans-serif;box-shadow:var(--card-shadow,0 2px 8px #0003)';
      doc.body.appendChild(host);
    }
    host.hidden = false;
    try { const c = view()?.canvas?.getBoundingClientRect(); if (c && c.width > 200) { host.style.left = Math.round(c.left + 8) + 'px'; host.style.bottom = Math.round(window.innerHeight - c.bottom + 8) + 'px'; host.style.maxWidth = Math.max(220, Math.min(420, Math.round(c.width - 16))) + 'px'; } } catch { /* no 3D view: the corner of the page */ }
    host.replaceChildren();
    const head = doc.createElement('div'); head.style.cssText = 'font-weight:600;margin-bottom:.25rem'; head.textContent = tt('mep.alt.title', null, 'Route alternatives'); host.appendChild(head);
    alts.forEach((a, i) => {
      const b = doc.createElement('button');
      b.type = 'button'; b.className = 'btn-line btn-xs-cc'; b.setAttribute('data-alt', String(i)); b.setAttribute('role', 'option'); b.setAttribute('aria-pressed', i === ix ? 'true' : 'false'); b.setAttribute('aria-selected', i === ix ? 'true' : 'false');
      b.style.cssText = 'display:block;width:100%;text-align:left;margin:.15rem 0;white-space:normal';
      const strong = doc.createElement('strong'); strong.textContent = (i + 1) + '  ' + label(a);
      const rest = doc.createElement('span'); rest.textContent = '  ' + row(a);
      b.append(strong, rest);
      b.addEventListener('click', (e) => { e.stopPropagation(); pick(i); });
      host.appendChild(b);
    });
    const hint = doc.createElement('div'); hint.style.cssText = 'opacity:.75;margin-top:.25rem'; hint.textContent = tt('mep.alt.hint', null, 'Click a route, or press 1 to 5 or Tab, to switch; the green one is drawn when you press Enter.'); host.appendChild(hint);
  }
  function pick(i) {
    if (!alts || i < 0 || i >= alts.length) return false;
    ix = i; render(); drawPreview(); onPick?.(alts[ix], ix); return true;
  }
  return {
    show(list, size) { alts = list && list.length ? list : null; od = size || 60; ix = 0; if (!alts) { this.hide(); return; } render(); drawPreview(); onPick?.(alts[0], 0); },
    hide() { alts = null; if (host) host.hidden = true; try { view()?.boxes?.(null); } catch { /* no 3D view */ } },
    pick, step(d) { return alts ? pick((ix + d + alts.length) % alts.length) : false; },
    current: () => (alts ? alts[ix] : null), on: () => !!alts, redraw: drawPreview,
  };
}
