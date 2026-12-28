/* SPDX-License-Identifier: Apache-2.0 */
/**
 * marker-name-ui.js (0.14 MW.488): the name of a section line, an elevation marker or a callout typed on the plan, at the marker.
 * Select tool: a double-click on the name (the number or letter in an elevation marker's circle, a section line's letter at an end,
 * a callout's tag) puts a text box there; Enter keeps, Esc leaves it as it was, clicking away keeps. F2 does the same for the marker
 * selected (a section line or elevation marker) or the one last clicked (a callout). The rename is the SAME op Properties and the
 * Project browser use (changeSectionLine, saveCallout: marker-names.js markerRename), one undo step; the browser, the view's tab and
 * its title on a sheet read the model, so they follow. A name another view of that kind already has is refused with the reason and the
 * box stays open. The four built-in elevation marks (north, east, south, west) are not in the file and keep their names.
 * Hooks used by mui-walls.js (the plan's pointer): markerAt(p, e) → is a marker's name here (a single click waits a moment, so a
 * double-click can win); selectDbl(p, e). Test hook: window.bimcraftMarkerNames = { list(), edit(kind, id), state }.
 */
import { readSectionLines, sectionTitle } from './res-sheets.js';
import { readCallouts } from './views-model.js';
import { ModelWriter } from './model-write.js';
import { markerNameCheck, markerRename, MARKER_MAX } from './marker-names.js';
import { el } from './ui-util.js';

export function mountMarkerNames(modelUi) {
  const R = { last: null, box: null };
  let A = null;
  const t = (...a) => A.t(...a);
  const W = () => { const ed = A.ed(); return ed ? new ModelWriter(ed.W, ed.api, ed.mid) : null; };

  /** Every marker whose name is drawn on the plan now: { kind, id, key, name, at, half } (at and half in plan mm). */
  function markers() {
    const pv = A.pv(), sc = pv?.scene, w = W();
    if (!A.S.on || !sc || !w) return [];
    const out = [], kb = A.kb(), tol = pv.pxToMm(12);
    try {
      const secs = readSectionLines(w).filter((s) => s.storey === A.S.level && !s.hidden);   // MW.1649
      for (const r of sc.rooms || []) {
        if (typeof r.key !== 'number' || !r.at) continue;   // a key is the model's key base + the element's id (kb(), a number)
        const sl = secs.find((s) => kb + s.id === r.key);
        if (sl && !out.some((o) => o.key === r.key && Math.hypot(o.at[0] - r.at[0], o.at[1] - r.at[1]) < 1)) out.push({ kind: sl.kind, id: sl.guid, key: r.key, name: sl.name, at: r.at, half: Math.max(250, tol) });
      }
      const cos = readCallouts(w);
      for (const s of sc.symbols || []) {
        const c = s.callout && s.arcs?.[0] ? cos.find((x) => x.id === s.callout) : null;
        if (c) out.push({ kind: 'callout', id: c.id, key: null, name: c.name, at: s.arcs[0].c, half: Math.max(s.arcs[0].r * 1.15, tol) });
      }
    } catch (e) { return []; }
    return out;
  }
  const near = (m, p) => (m.kind === 'callout' ? Math.hypot(p[0] - m.at[0], p[1] - m.at[1]) <= m.half : Math.abs(p[0] - m.at[0]) <= m.half && Math.abs(p[1] - m.at[1]) <= m.half);
  const pick = (p) => markers().find((m) => near(m, p)) || null;

  function close() { const b = R.box; R.box = null; if (b?.el.isConnected) b.el.remove(); }
  function itemsOf(kind) {
    const w = W();
    if (!w) return [];
    if (kind === 'callout') return readCallouts(w).map((c) => ({ id: c.id, name: c.name }));
    return readSectionLines(w).filter((s) => s.kind === kind).map((s) => ({ id: s.guid, name: s.name }));
  }
  /** Keep what is typed: true = done (kept, or nothing changed); false = refused (the box stays). */
  function keep(m, text) {
    const r = markerNameCheck(m.kind, itemsOf(m.kind), m.id, text);
    if (r.key) { A.host.status(t(r.key, { name: r.name }), true); return false; }
    if (r.name === m.name) return true;
    let why = null;
    try {
      const label = m.kind === 'callout' ? r.name : sectionTitle({ kind: m.kind, name: r.name });
      A.commit(markerRename(m.kind, m.id, r.name), { label, verb: t('model.verb.changed'), onError: (e, msg) => { why = msg; } });
    } catch (e) { why = e.key ? t(e.key) : String(e.message || e); }
    if (why) { A.host.status(why, true); return false; }
    A.host.status(t('model.mk.renamed', { name: r.name }), false);
    return true;
  }
  /** The text box over the marker's name. */
  function edit(m) {
    close();
    const pv = A.pv();
    if (!pv || !m) return false;
    const sp = pv.toScreen(m.at), r = pv.canvas.getBoundingClientRect();
    const inp = el('input', { type: 'text', className: 'bc-input', value: m.name, maxLength: MARKER_MAX[m.kind] || 60, 'aria-label': t('model.mk.label'), 'data-mk-edit': m.kind, 'data-mk-id': m.id });
    inp.style.cssText = 'position:fixed;z-index:60;width:8rem;transform:translate(-50%,-50%);left:' + Math.round(r.left + sp.x) + 'px;top:' + Math.round(r.top + sp.y) + 'px';
    let done = false;
    const end = (ok) => {
      if (done) return;
      if (ok && !keep(m, inp.value)) { inp.setAttribute('aria-invalid', 'true'); inp.classList.add('is-invalid'); return; }
      done = true; close();
    };
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); end(true); }
      else if (e.key === 'Escape') { e.preventDefault(); end(false); }
    });
    inp.addEventListener('input', () => { inp.removeAttribute('aria-invalid'); inp.classList.remove('is-invalid'); });
    inp.addEventListener('blur', () => { if (!done) { if (inp.getAttribute('aria-invalid') === 'true') { done = true; close(); } else end(true); } });
    document.body.append(inp);
    R.box = { el: inp, m };
    inp.focus(); inp.select();
    return true;
  }

  A = modelUi.extend({
    markerAt(p) { const m = A.S.tool === 'select' ? pick(p) : null; if (m) R.last = { kind: m.kind, id: m.id }; return !!m; },
    selectDbl(p) { const m = A.S.tool === 'select' ? pick(p) : null; return m ? edit(m) : false; },
    refresh() { if (R.box && !R.box.el.isConnected) R.box = null; },
  });

  // F2: the selected marker (a section line or an elevation marker), else the one last clicked
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'F2' || e.altKey || e.ctrlKey || e.metaKey || !A.S.on || A.S.tool !== 'select') return;
    if (e.target?.closest?.('input, textarea, select, [contenteditable="true"], dialog') || document.querySelector('dialog[open]')) return;
    const all = markers(), kb = A.kb();
    const sel = (A.selectedKeys?.() || []).filter((k) => typeof k === 'number' && all.some((x) => x.key === k));
    let m = sel.length === 1 ? all.find((x) => x.key === sel[0]) : null;
    if (!m && R.last) m = all.find((x) => x.kind === R.last.kind && x.id === R.last.id);
    if (!m) return;
    e.preventDefault(); e.stopPropagation();
    edit(m);
  }, true);

  const api = { list: () => markers().map((m) => ({ kind: m.kind, id: m.id, name: m.name, at: m.at })), edit: (kind, id) => edit(markers().find((m) => m.kind === kind && m.id === id)), state: R };
  if (typeof window !== 'undefined') window.bimcraftMarkerNames = api;
  return api;
}
