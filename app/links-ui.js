/* SPDX-License-Identifier: Apache-2.0 */
/**
 * links-ui.js — linked models on screen (0.6 DF.21, session `bim-draw`): the Links section `[data-links-sec]` of the left
 * panel, loading and placing each link (another IFC shown by reference beside the model you edit, through bimcraft.js's
 * federation entries flagged `link`), reloading it when its file changes, unloading it, and its cut on the plan for the Draw
 * tools to snap to. The links themselves (document references + placements) are model-links.js, written into the model
 * you edit (one undo step each).
 *
 *   const L = mountLinks(modelUi, { root, fed, fileHost, status })
 *     fed = { add(file, { link }) → entry | null, remove(entry), models(), host(), setMatrix(entry, M), viewer(), refresh() }
 *   L.modelChanged()   the model you edit was opened or reloaded: its links read again (and loaded ones kept)
 * Per link row `[data-link=<id>]`: `[data-link-load]` (Load… / Reload), `[data-link-unload]`, `[data-link-place]` (file | map |
 * points), `[data-link-remove]`; `[data-link-add]` links another model. Test hook: window.bimcraftLinks = { state, api }.
 */
import { readLinks, addLink, changeLink, removeLink, mapMatrix, pairsMatrix, I4 } from './model-links.js';
import { readGeoref } from './ifc-geo.js';
import { lengthUnitMm, mul4, inv4, apply4 } from './ifc-util.js';
import { viewerToPlan, planCut } from './model-plan.js';
import { ModelWriter } from './model-write.js';
import { el } from './ui-util.js';
import { setLinkProvider, linkWallsAt } from './link-source.js';   // 0.12 FX.481 (/suggest #1990): the loaded links' rooms and walls for the lighting check, the load check and wall devices
import { syncLinkedDevices, linkedDevicesOff } from './res-elec.js';
import { lookFor, cleanLook, isAsIs, kindOfClass, penOf, readLinkLooks, setLinkLook, LINK_STYLES, LINK_KINDS } from './link-look.js';   // MW.322: a look per link and view

const POLL_MS = 4000;
const YUP = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1], S = (k) => [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1];

export function mountLinks(modelUi, o) {
  const R = { links: [], loaded: new Map(), fixed: new Map(), picking: null, cut: null, cutKey: '', vl: new Map(), draft: null, open: null, groups: [] };   // loaded: id → { ent, hf, stamp, changed }
  let A = null, timer = 0;
  const t = (...a) => A.t(...a);
  const sec = o.root.querySelector('[data-links-sec]');
  const host = () => o.fed.host();
  const W = () => { const h = host(); return h ? new ModelWriter(h.editor.W, h.ifc.api, h.model.modelID) : null; };
  // FX.481: what the loaded links give to the tools that read rooms and walls. A reader over each LINKED model (never written to), with the
  // link's placement; devices that sit on a linked wall follow it when the link is reloaded or placed somewhere else (one undo step with the move).
  const entry = (id, m = null) => {
    const L = R.loaded.get(id), link = R.links.find((x) => x.id === id), h = host();
    if (!L || !link || !h || !L.ent?.ifc?.api || !L.ent.model) return null;
    const le = L.ent.editor;   // every open model has an editor of its own (federation-ui.js); a link's is only ever read
    L.reader ||= le ? new ModelWriter(le.W, le.api, le.mid) : new ModelWriter(h.editor.W, L.ent.ifc.api, L.ent.model.modelID);
    return { id, name: link.name, m: m || link.m, w: L.reader };
  };
  setLinkProvider(() => [...R.loaded.keys()].map((id) => entry(id)).filter(Boolean));
  const wallsOfLinks = (id = null, m = null) => (storey, linkId) => { const e = id && linkId === id ? entry(id, m) : entry(linkId); const w = W(); return e && w ? linkWallsAt(w, storey, [e]) : []; };
  /** A change of a link's placement that takes the devices on its walls along (one step). */
  const withDevices = (id, m, opFn) => (ed) => {
    const r1 = opFn(ed);
    let r2 = null;
    try { r2 = syncLinkedDevices(wallsOfLinks(id, m))(ed); } catch (e) { r2 = null; }
    return r2?.moved ? { ...r1, journal: A.mergeJournals(r1.journal, r2.journal) } : r1;
  };
  function rehost(name) {
    const w = W();
    if (!w) return;
    let n = 0;
    try { n = linkedDevicesOff(w, wallsOfLinks()); } catch (e) { n = 0; }
    if (n) A.commit(syncLinkedDevices(wallsOfLinks()), { label: t('link.rehost', { n, file: name }), verb: t('model.verb.moved') });
  }
  /** The model's file mm → the scene. */
  function F() {
    const h = host(), v = o.fed.viewer();
    const C = [...h.ifc.api.GetCoordinationMatrix(h.model.modelID)];
    return mul4(v.modelMatrix(h.mi), mul4(C, mul4(YUP, S(0.001))));   // mm in (Z up), the scene's metres out (Y up)
  }
  function read() {
    const w = W();
    R.links = w ? readLinks(w) : [];
    try { R.vl = w ? readLinkLooks(w) : new Map(); } catch (e) { R.vl = new Map(); }
    R.cutKey = '';
    apply3d();   // MW.622: the 3D view follows the looks
    for (const id of [...R.loaded.keys()]) if ((!R.links.some((l) => l.id === id) && !R.fixed.has(id)) || !o.fed.models().includes(R.loaded.get(id).ent)) { stopOne(id); R.fixed.delete(id); }
    render();
  }
  /**
   * MW.622: a link's look in the 3D view (its entry for the view key '3d', else its default): Hidden leaves the model out, Pale is see-through (at least 70 %),
   * a see-through share is applied as set. One color, one pen and line weights are drawing looks: they do not apply in 3D. A model the person hid in the models list stays hidden.
   */
  function apply3d() {
    const v = o.fed.viewer();
    if (!v?.setModelSeeThrough) return;
    for (const [id, L] of R.loaded) {
      const link = R.links.find((x) => x.id === id);
      if (!link || !L?.ent) continue;
      const look = lookOf(link, '3d'), mi = L.ent.mi;
      if (L.ent.visible !== false) v.setModelVisible(mi, look.show);
      v.setModelSeeThrough(mi, look.show ? (look.style === 'pale' ? Math.max(look.seeThrough, 70) : look.seeThrough) : 0);
    }
  }
  function stopOne(id) {
    const L = R.loaded.get(id);
    if (!L) return;
    if (o.fed.models().includes(L.ent)) o.fed.remove(L.ent);
    R.loaded.delete(id);
  }
  /** Where the link goes in the scene: its own viewer coordinates → its file mm → the model's file mm (m) → the scene. Made
   *  from the current coordination matrices of both (a model's changes after a reload; see bimcraft.js placementOf). */
  function place(id) {
    const L = R.loaded.get(id), link = R.fixed.get(id) || R.links.find((x) => x.id === id);
    if (!L || !link) return;
    const Cl = [...L.ent.ifc.api.GetCoordinationMatrix(L.ent.model.modelID)];
    o.fed.setMatrix(L.ent, mul4(F(), mul4(link.m, inv4(mul4(Cl, mul4(YUP, S(0.001)))))));
    R.cutKey = '';
    if (A.S.on) A.refresh();   // the plan cuts the link again
  }
  async function load(link) {
    let hf;
    try { [hf] = await o.fileHost.openFile({ types: [{ description: 'IFC', extensions: ['.ifc'] }] }); } catch (e) { hf = null; }   // i18n-ignore: OS file type
    if (!hf) return;
    const file = await hf.file();
    stopOne(link.id);
    const ent = await o.fed.add(new File([file], hf.name, { lastModified: hf.lastModified || Date.now() }), { link: { id: link.id } });
    if (!ent) return;
    R.loaded.set(link.id, { ent, hf, stamp: hf.lastModified || file.lastModified || 0, changed: false });
    if (hf.name !== link.location) A.commit(changeLink(link.id, { location: hf.name }), { label: link.name, verb: t('model.verb.changed') });
    place(link.id);
    poll();
    render();
  }
  async function reload(id) {
    const L = R.loaded.get(id), link = R.links.find((x) => x.id === id);
    if (!L || !link) return;
    let file;
    try { file = await L.hf.file(); } catch (e) { file = null; }
    if (L.hf.handle && typeof L.hf.handle.getFile === 'function') { try { file = await L.hf.handle.getFile(); } catch (e) { /* the handle went: ask */ } }
    if (!file) { load(link); return; }
    stopOne(id);
    const ent = await o.fed.add(new File([file], L.hf.name, { lastModified: file.lastModified }), { link: { id } });
    if (!ent) return;
    R.loaded.set(id, { ent, hf: L.hf, stamp: file.lastModified || 0, changed: false });
    place(id);
    o.status(t('link.reloaded', { file: L.hf.name }), false, true);
    render();
    rehost(L.hf.name);   // FX.481: devices on this link's walls go where the walls are now
  }
  /** Files changed on disk (a browser file handle, or the desktop's file): reloaded by themselves. */
  function poll() {
    if (timer) return;
    timer = setInterval(async () => {
      if (!R.loaded.size) { clearInterval(timer); timer = 0; return; }
      for (const [id, L] of R.loaded) {
        if (!L.hf.handle || typeof L.hf.handle.getFile !== 'function') continue;
        let f = null;
        try { f = await L.hf.handle.getFile(); } catch (e) { f = null; }
        if (f && f.lastModified > L.stamp) await reload(id);
      }
    }, POLL_MS);
  }
  async function setMode(link, mode) {
    if (mode === 'points') { startPoints(link); return; }
    let m = I4.slice();
    if (mode === 'map') {
      const L = R.loaded.get(link.id), h = host();
      if (!L) { o.status(t('link.load.first'), true); return; }
      m = mapMatrix(readGeoref(h.ifc.api, h.model.modelID), readGeoref(L.ent.ifc.api, L.ent.model.modelID), lengthUnitMm(h.ifc.api, h.model.modelID), lengthUnitMm(L.ent.ifc.api, L.ent.model.modelID));
      if (!m) { o.status(t('link.nomap'), true); render(); return; }
    }
    A.commit(withDevices(link.id, m, changeLink(link.id, { mode, m })), { label: link.name, verb: t('model.verb.moved') });
  }
  /** Two pairs of points picked in the 3D view: a point of the link, then where it goes in the model; twice. */
  function startPoints(link) {
    const L = R.loaded.get(link.id), v = o.fed.viewer();
    if (!L || !v) { o.status(t('link.load.first'), true); return; }
    R.picking = { link, pairs: [], half: null };
    const step = () => o.status(t(R.picking.half ? 'link.pts.host' : R.picking.pairs.length ? 'link.pts.link2' : 'link.pts.link1'));
    step();
    v.measuring = {
      move: () => {},
      click: (x, y) => {
        const h = v.measureAt ? v.measureAt(x, y) : v.hitAt(x, y);
        const pt = h?.point, key = h?.key ?? h?.id ?? null;
        if (!pt) return;
        const Fi = inv4(F()), fileMm = apply4(Fi, pt[0], pt[1], pt[2]);
        const P = R.picking;
        if (!P.half) {
          const linkM = R.links.find((x) => x.id === P.link.id).m;   // the link's own coordinates of that point
          P.half = apply4(inv4(linkM), fileMm[0], fileMm[1], fileMm[2]);
        } else { P.pairs.push([P.half, fileMm]); P.half = null; }
        void key;
        if (P.pairs.length === 2) {
          v.measuring = null;
          const m = pairsMatrix(P.pairs);
          R.picking = null;
          A.commit(withDevices(P.link.id, m, changeLink(P.link.id, { mode: 'points', m })), { label: P.link.name, verb: t('model.verb.moved') });
          o.status(t('link.pts.done', { file: P.link.name }), false, true);
          return;
        }
        step();
      },
    };
  }

  // ---- MW.322: the eye, Look… and the look editor of a link row
  const redraw = () => { R.cutKey = ''; setTimeout(() => { if (A.S.on) A.refresh(); render(); try { o.fed.refresh(); } catch (e) { /* no viewer yet */ } }, 0); };   // after the field's own change/blur has finished
  const setView = (link, look, key = viewKey()) => { if (!key) { o.status(t('link.look.noview'), true); return; } A.commit(setLinkLook(key, link.id, look), { label: link.name, verb: t('model.verb.changed') }); };
  function lookRow(link) {
    const key = viewKey(), own = ownLook(link.id, key), look = lookOf(link, key);
    return el('div', { className: 'bc-link-look', 'data-link-look-row': link.id },
      el('button', { type: 'button', className: 'btn-icon-cc', 'data-link-eye': link.id, 'aria-pressed': look.show ? 'true' : 'false', title: t(look.show ? 'link.look.hide' : 'link.look.show'), 'aria-label': t(look.show ? 'link.look.hide' : 'link.look.show'),
        onClick: () => setView(link, { ...lookOf(link, key), show: !look.show }) }, el('i', { className: 'bi ' + (look.show ? 'bi-eye' : 'bi-eye-slash'), 'aria-hidden': 'true' })),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-link-look': link.id, onClick: () => { R.open = R.open === link.id ? null : link.id; R.draft = R.open ? { id: link.id, look: { ...lookOf(link, key) } } : null; redraw(); } }, t('link.look.open')),
      own ? el('span', { className: 'bc-sub', 'data-link-badge': link.id, title: t('link.look.badge.hint') }, t('link.look.badge')) : null);
  }
  function lookEditor(link) {
    const d = R.draft && R.draft.id === link.id ? R.draft : (R.draft = { id: link.id, look: { ...lookOf(link) } }), L = d.look;
    const upd = (patch) => { d.look = { ...d.look, ...patch }; redraw(); };
    const sel = (name, value, opts, on) => { const x = el('select', { className: 'select-cc', 'data-link-f': name }, ...opts.map(([v, txt]) => el('option', { value: v, selected: v === value }, txt))); x.addEventListener('change', () => on(x.value)); return x; };
    const num = (name, value, min, max, step, on) => { const x = el('input', { type: 'number', className: 'input-cc', 'data-link-f': name, min, max, step, value }); x.addEventListener('change', () => on(Number(x.value))); return x; };
    const field = (label, ctl) => el('label', { className: 'bc-link-field' }, el('span', {}, label), ctl);
    const col = el('input', { type: 'color', 'data-link-f': 'color', value: L.color }); col.addEventListener('input', () => upd({ color: col.value }));
    const table = L.weights === 'table' ? el('div', { className: 'bc-link-table', 'data-link-table': '' }, ...LINK_KINDS.map((k) => {
      const row = L.table?.[k];
      return field(t('link.kind.' + k), num('w-' + k, row ? row.cut : '', 0.05, 2, 0.01, (v) => { const tb = { ...L.table }; if (Number.isFinite(v) && v > 0) tb[k] = { cut: v, view: v }; else delete tb[k]; upd({ table: tb }); }));
    })) : null;
    const to = el('div', { className: 'bc-link-copy', 'data-link-copy': '', hidden: true });
    const views = () => { let v = []; try { v = globalThis.bimcraftViews?.api?.elevationViews?.() || []; } catch (e) { v = []; } return [...(A.S.data?.levels || []).map((l) => ({ key: 'plan:' + l.guid, name: l.name })), ...v.map((x) => ({ key: x.key, name: x.name })), { key: '3d', name: t('link.look.view3d') }].filter((x) => x.key !== viewKey()); };
    return el('div', { className: 'bc-link-editor', 'data-link-editor': link.id },
      field(t('link.look.style'), sel('style', L.style, LINK_STYLES.map((v) => [v, t('link.look.style.' + v)]), (v) => upd({ style: v }))),
      L.style === 'color' || L.style === 'pen' ? field(t('link.look.color'), col) : null,
      L.style === 'pen' ? field(t('link.look.pen'), num('pen', L.pen, 0.05, 2, 0.01, (v) => upd({ pen: v }))) : null,
      field(t('link.look.see'), num('see', L.seeThrough, 0, 100, 5, (v) => upd({ seeThrough: v }))),
      field(t('link.look.weights'), sel('weights', L.weights, [['model', t('link.look.weights.model')], ['table', t('link.look.weights.table')]], (v) => upd({ weights: v }))),
      table,
      el('div', { className: 'bc-link-actions' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-link-apply': link.id, onClick: () => { setView(link, d.look); R.open = null; R.draft = null; redraw(); } }, t('link.look.apply')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-link-default': link.id, onClick: () => { A.commit(changeLink(link.id, { look: d.look }), { label: link.name, verb: t('model.verb.changed') }); } }, t('link.look.default')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-link-copyto': link.id, onClick: () => { to.hidden = !to.hidden; if (!to.hidden) to.replaceChildren(...views().map((x) => el('label', {}, el('input', { type: 'checkbox', 'data-link-copy-view': x.key }), ' ' + x.name)), el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-link-copy-go': link.id, onClick: () => { const ticked = [...to.querySelectorAll('[data-link-copy-view]:checked')].map((c) => c.getAttribute('data-link-copy-view')); for (const k of ticked) setView(link, d.look, k); to.hidden = true; } }, t('link.look.copy.go'))); } }, t('link.look.copy')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-link-reset': link.id, onClick: () => { setView(link, null); R.open = null; R.draft = null; redraw(); } }, t('link.look.reset')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-link-cancel': link.id, onClick: () => { R.open = null; R.draft = null; redraw(); } }, t('link.look.cancel'))),
      to);
  }

  function render() {
    if (!sec) return;
    sec.hidden = !host();
    const list = sec.querySelector('[data-links]');
    if (!list) return;
    list.replaceChildren(...R.links.map((link) => {
      const L = R.loaded.get(link.id);
      const state = L ? t('link.state.loaded') : t('link.state.unloaded');
      const mode = el('select', { className: 'select-cc', 'data-link-place': link.id, 'aria-label': t('link.place') },
        ...['file', 'map', 'points'].map((m) => el('option', { value: m, selected: m === link.mode }, t('link.mode.' + m))));
      mode.addEventListener('change', () => setMode(link, mode.value));
      return el('li', { className: 'bc-link', 'data-link': link.id },
        el('div', { className: 'bc-model-row' }, el('span', { className: 'bc-model-name', title: link.location }, link.name), el('span', { className: 'bc-sub', 'data-link-state': '' }, state)),
        lookRow(link),
        R.open === link.id ? lookEditor(link) : null,
        el('div', { className: 'bc-link-actions' },
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-link-load': link.id, onClick: () => (L ? reload(link.id) : load(link)) }, t(L ? 'link.reload' : 'link.load')),
          L ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-link-unload': link.id, onClick: () => { stopOne(link.id); render(); o.fed.refresh(); } }, t('link.unload')) : null,
          el('label', {}, el('span', { className: 'visually-hidden' }, t('link.place')), mode),
          el('button', { type: 'button', className: 'bc-forget btn-icon-cc', title: t('link.remove', { file: link.name }), 'aria-label': t('link.remove', { file: link.name }), 'data-link-remove': link.id,
            onClick: () => { stopOne(link.id); A.commit(removeLink(link.id), { label: link.name, verb: t('model.verb.deleted') }); } }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))));
    }));
  }
  /** Link another model: written into the model, then loaded. */
  async function addNew() {
    let hf;
    try { [hf] = await o.fileHost.openFile({ types: [{ description: 'IFC', extensions: ['.ifc'] }] }); } catch (e) { hf = null; }   // i18n-ignore: OS file type
    if (!hf) return;
    R.pendingFile = hf;
    A.commit(addLink({ name: hf.name, location: hf.path || hf.name, mode: 'file' }), { label: hf.name, verb: t('model.verb.added') });
  }

  // MW.322: the look of each link in the view shown
  const viewKey = () => globalThis.bimcraftViews?.api?.viewKey?.() || (A.S.on && A.S.level ? (A.S.kind === 'rcp' ? 'rcp:' : 'plan:') + ((A.S.data?.levels || []).find((l) => l.id === A.S.level)?.guid || '') : (o.fed.viewer() ? '3d' : null));   // MW.622: with no plan shown the look is the 3D view's
  const ownLook = (id, key = viewKey()) => R.vl.get(key)?.[id] || null;
  const lookOf = (link, key = viewKey()) => (R.draft && R.draft.id === link.id ? cleanLook(R.draft.look) : lookFor(link, ownLook(link.id, key)));
  const lookSig = () => R.links.map((l) => JSON.stringify(lookOf(l))).join('|');
  // the plan: each loaded link cut at the level's cut height (thin lines), and snapped to
  function linkCut() {
    if (!A.S.on || !R.loaded.size) return null;
    const h = host(), v = o.fed.viewer(), ed = A.ed();
    if (!h || !v || !ed) return null;
    const w = ed.placer(), st = w.api.GetLine(w.mid, A.S.level, false);
    const Mw = st?.ObjectPlacement ? w.api.GetWorldTransformMatrix(w.mid, st.ObjectPlacement.value) : I4;
    const SW = Mw.slice(); SW[12] *= w.unitMm; SW[13] *= w.unitMm; SW[14] *= w.unitMm;
    const toPlan = mul4(viewerToPlan([...h.ifc.api.GetCoordinationMatrix(h.model.modelID)], SW), inv4(v.modelMatrix(h.mi)));
    const key = A.S.level + ':' + viewKey() + ':' + lookSig() + ':' + [...R.loaded.values()].map((L) => L.ent.mi + ':' + v.modelMatrix(L.ent.mi).map((x) => Math.round(x * 1e6)).join(',')).join('|');
    if (key === R.cutKey) return R.cut;
    const segs = [], groups = [];
    for (const [id, L] of R.loaded) {
      if (L.ent.visible === false) continue;
      const link = R.links.find((x) => x.id === id), look = link ? lookOf(link) : lookFor(null, null);
      if (!look.show) continue;   // hidden in this view: not drawn, not snapped to (memory kept; the rooms and loads still read it)
      const M = mul4(toPlan, v.modelMatrix(L.ent.mi));
      const storeys = new Set(L.ent.model.batches.map((b) => b.storey));
      const classOf = L.ent.model.classOf;
      for (const sid of storeys) {
        const c = planCut(L.ent.model, { M, storey: sid, cutZ: 1200, edges: false });
        const byKind = new Map();
        for (const [k, s] of c.cut) {
          segs.push(...s);
          const kind = look.weights === 'table' ? kindOfClass(classOf?.get(k - (L.ent.model.keyBase || 0))) : 'other';
          byKind.set(kind, [...(byKind.get(kind) || []), ...s]);
        }
        for (const [kind, ss] of byKind) {
          const p = penOf(look, kind, true);
          groups.push({ key: -2, segs: ss, link: { name: link.name, kind }, ...(isAsIs({ ...look, show: true }) || (look.style === 'asis' && p.mm === null) ? {} : { ll: { pale: look.style === 'pale', color: look.style === 'color' || look.style === 'pen' ? look.color : null, mm: p.mm } }) });
        }
      }
    }
    R.cutKey = key; R.cut = segs; R.groups = groups;
    return segs;
  }

  A = modelUi.extend({
    refresh() { read(); },
    scene(sc) { const segs = linkCut(); if (segs?.length) sc.below.push(...R.groups); },
    snapCtx(ctx) {
      const segs = linkCut();
      if (!segs?.length) return;
      const lines = [], pts = [];
      for (let i = 0; i + 3 < segs.length; i += 4) { lines.push({ a: [segs[i], segs[i + 1]], b: [segs[i + 2], segs[i + 3]] }); pts.push([segs[i], segs[i + 1]], [segs[i + 2], segs[i + 3]]); }
      ctx.lines = [...(ctx.lines || []), ...lines];
      ctx.points = [...(ctx.points || []), ...pts];
    },
  });
  sec?.querySelector('[data-link-add]')?.addEventListener('click', () => addNew());
  const api = {
    modelChanged() {
      read();
      // a link just added: load the file that was chosen for it
      if (R.pendingFile) {
        const hf = R.pendingFile; R.pendingFile = null;
        const link = R.links.find((l) => l.location === (hf.path || hf.name) && !R.loaded.has(l.id));
        if (link) (async () => {
          const file = await hf.file();
          const ent = await o.fed.add(new File([file], hf.name, { lastModified: hf.lastModified || Date.now() }), { link: { id: link.id } });
          if (!ent) return;
          R.loaded.set(link.id, { ent, hf, stamp: hf.lastModified || file.lastModified || 0, changed: false });
          place(link.id); poll(); render(); apply3d();
        })();
      }
      for (const id of R.loaded.keys()) place(id);   // a moved link (its placement changed): placed again
      apply3d();
    },
    loaded: () => [...R.loaded.keys()],
    /** 0.15: the files the loaded links were read from, by link id (a milestone finds them in the project folder). */
    loadedFiles: () => new Map([...R.loaded].filter(([, L]) => o.fed.models().includes(L.ent) && L.ent.file).map(([id, L]) => [id, L.ent.file])),
    /** 0.15: a milestone's copy of a linked model, placed as it was then; nothing is written into the model. */
    async showFixed(link, file) {
      stopOne(link.id);
      const ent = await o.fed.add(file, { link: { id: link.id } });
      if (!ent) return;
      R.fixed.set(link.id, link);
      R.loaded.set(link.id, { ent, hf: { name: link.name, file: async () => file }, stamp: 0, changed: false });
      place(link.id); render(); apply3d(); o.fed.refresh();
    },
    look: (id) => { const l = R.links.find((x) => x.id === id); return l ? lookOf(l) : null; },   // MW.322 (tests)
    groups: () => { linkCut(); return R.groups; },
    /** 0.15 MW.622: the loaded links for drawings made from the model (sections, elevations): { id, name, model, rel (the link's viewer → the model's viewer), look(viewKey) }; sheets multiply rel by the model's viewer → plan matrix. */
    viewMatrices: () => {
      const h = host(), v = o.fed.viewer();
      if (!h || !v) return [];
      const Vh = inv4(v.modelMatrix(h.mi)), out = [];
      for (const [id, L] of R.loaded) {
        const link = R.links.find((x) => x.id === id);
        if (!link || !L?.ent?.model) continue;
        out.push({ id, name: link.name, model: L.ent.model, hidden: L.ent.visible === false, rel: mul4(Vh, v.modelMatrix(L.ent.mi)), look: (key) => lookOf(link, key) });
      }
      return out;
    },
    entries: () => [...R.loaded.keys()].map((id) => entry(id)).filter(Boolean),   // FX.481 (tests)
  };
  if (typeof window !== 'undefined') window.bimcraftLinks = { state: R, api };   // for tests
  return api;
}
