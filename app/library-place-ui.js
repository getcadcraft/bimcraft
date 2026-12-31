/* SPDX-License-Identifier: Apache-2.0 */
/**
 * library-place-ui.js: bimcraft.js's 28 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountLibraryPlace(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { underlayIds } from './model-trace.js';
import { PSETS, toViewer, fromViewer, snapToWall } from './ifc-place.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { licenseLabel } from './library-view.js';
import { pickStorey, boxFromItem } from './clipboard.js';
import { getDisplayUnits, unitMark, lenMark, parseTyped, fmtLen, parseLen } from './model-units.js';
import { KEY_SPAN } from './ifc-model.js';
import { csvCell } from './util.js';   // shared helpers (0.11 PERF.74)
import { describeItem, describePlaced, compareSides } from './swap-check.js';   // 0.12 SU.1813: what differs before a swap
import { readPorts } from './mep/ports.js';
import { contentNotes } from './content-check.js';   // 0.12 BK.18: the LOD content check on a Library item before it is placed
import { ModelWriter } from './model-write.js';
import { readBlocks, pullFor, pullPlane, joinOp } from './block-connect.js';   // 0.14 MW.447: connectors pull a placed item onto its neighbour
import { cleanConnectors } from './connectors.js';
import { moveItems } from './model-move.js';   // MW.637 lane 2
import { pinGuard } from './pin-core.js';
import { mergeJournals } from './trust-agents.js';
import { mountItemDrag3d } from './item-drag3d.js';
import { current as snapNow } from './snap-core.js';
import { placingPlant } from './plant-solid.js';
import { faceFrame, faceOrigin, boxCorners, tiltDeg, levelFor } from './face-host.js';   // MW.637: hosting on any face

export function mountLibraryPlace(ctx) {
  const { ST, ui, status, frame, guard, fillStoreys, fillClasses, clearProps, checkUpdates, renderIfcEquipment, syncEdit, commitPaste, rememberItem } = ctx;

  /** 2026-11-02 (BIMBro: "button is not working"): a tab asked for from elsewhere (the toolbar's Library) needs its panel on screen —
   *  reopened when it was closed, brought to the front when it shares a dock with another panel. */
  function revealRightPanel() {
    const sp = window.ccShellPanels;
    if (!sp?.panels) return;
    const id = /(?:^|\s)bc-(left|right)(?:\s|$)/.exec(ctx.rPanel.className || '')?.[1] || 'right';
    const st = sp.panels().find((p) => p.id === id);
    if (!st) return;
    if (st.hidden) sp.show(id);
    if (st.showing === false) sp.activate(id);
  }
  /** A workspace layout that moved the right panel's tabs into a palette ("More panels" in Toolbox and info box): select that palette. */
  function revealPaletteOf(node) {
    const slot = node?.closest('.ws-palette-scroll[hidden]');
    if (!slot) return;
    const key = [...slot.attributes].map((a) => a.name).find((n) => /^data-ws-.+-scroll$/.test(n))?.slice(8, -7);
    slot.closest('.ws-palettes')?.querySelector(`[data-ws-lower="${key}"]`)?.click();
  }
  function showTab(name) {
    if (name === 'library' && !ST.libraryLoaded) { ST.libraryLoaded = true; ctx.library.load(); }   // no request until the tab is opened
    // looked up each time: add-ons add tabs of their own (0.5 AO.7) — inside the right panel kept at start, so it works
    // when the panel has moved into the pop-out panels window (another document)
    ctx.rPanel.querySelectorAll('[data-rtab]').forEach((t) => { const on = t.dataset.rtab === name; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; });
    ctx.rPanel.querySelectorAll('[data-rpane]').forEach((p) => { p.hidden = p.dataset.rpane !== name; if (!p.hidden && p.dataset.addon) p.dispatchEvent(new Event('cc-tab-shown')); });
    if (name === 'design') ST.designUi?.shown();   // 0.12 DOME.22 (design-checks-ui.js)
    if (name === 'color') ctx.renderColor();   // after the pane shows: renderColor builds a hidden pane only when coloring
    if (name === 'issues') ctx.renderIssues();
    if (name === 'analysis') ST.analysisUi?.render();
    if (name === 'points') ST.pointsUi?.render();
    if (name === 'assets') ST.assetsUi?.render();
    if (name === 'daylight') ST.daylightUi?.render();
    if (name === 'calc') ST.mepCalcUi?.redraw();
    if (name === 'energy') { ST.mountEnergy?.(); ST.energyUis?.ep?.show?.(); ST.energyUis?.pv?.show?.(); }
  }

  /** The library item behind a picked element: license, attribution, swap, updates. */
  function libraryBlock(id, p) {
    const set = p.sets.find((x) => x.name === PSETS.library) || p.sets.find((x) => x.name === PSETS.library + ' (type)');
    if (!set) return null;
    const v = (n) => set.rows.find((r) => r.name === n)?.value || '';
    const pl = p.sets.find((x) => x.name === PSETS.placement);
    const num_ = pl?.rows.find((r) => r.name === 'ItemNumber')?.value;
    return el('div', { className: 'bc-lib-propblock' },
      el('p', { className: 'bc-h' }, num_ ? t('lib.block.title.no', { no: num_ }) : t('lib.block.title')),
      el('dl', { className: 'bc-dl' },
        el('dt', {}, t('lib.block.license')), el('dd', {}, v('License') ? licenseLabel(v('License')) : t('lib.block.license.none')),
        v('Attribution') ? [el('dt', {}, t('lib.block.attribution')), el('dd', {}, v('Attribution'))] : null,
        el('dt', {}, t('lib.block.from')), el('dd', {}, v('Library') === 'librarycraft' ? 'Library' : v('Library') === 'file' ? (v('SourceFile') ? t('lib.block.from.file.name', { file: v('SourceFile') }) : t('lib.block.from.file')) : v('Library')),   // i18n-ignore: LibraryCraft is a product name
        v('ItemVersion') && v('ItemVersion') !== '0' ? [el('dt', {}, t('lib.block.version')), el('dd', {}, v('ItemVersion'))] : null,
        v('VariantName') ? [el('dt', {}, t('lib.block.variant')), el('dd', { 'data-lib-block-variant': '' }, v('VariantName'))] : null),   // 0.7 W3.19
      pl && ctx.libraryOn ? el('p', { className: 'bc-lib-actions' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-swap': '', onClick: () => {
          ST.swapTarget = { id, name: p.name || t('lib.swap.theitem'), uuid: v('ItemUuid'), version: Number(v('ItemVersion')) || null, variant: v('Variant'), library: v('Library') };   // 0.7 W3.19: the panel lists the item's other variants
          showTab('library');
          ctx.library.render();
          status(t('lib.swap.pick', { name: ST.swapTarget.name }));
        } }, el('i', { className: 'bi bi-arrow-left-right', 'aria-hidden': 'true' }), ' ' + t('lib.swap.button')),
        v('ItemUuid') ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => guard(checkUpdates) }, t('lib.updates.button')) : null) : null);
  }

  const coordMatrix = () => ST.ifc.api.GetCoordinationMatrix(ST.ifc.modelID);

  // 0.14 MW.447: Alt held = place freely (no pull); tracked here because the 3D pointer carries no event
  const setAlt = (on) => { ST.altDown = on; };
  window.addEventListener('keydown', (e) => { if (e.key === 'Alt') setAlt(true); });
  window.addEventListener('keyup', (e) => { if (e.key === 'Alt') setAlt(false); });
  window.addEventListener('blur', () => setAlt(false));
  /** The placed items on the level being placed on, with their connectors and joins (read once per level and placement). */
  function blocksNow() {
    const st = Number(ctx.pb.storey.value), p = ST.placing;
    if (p.blocks && p.blocks.storey === st) return p.blocks.state;
    let state = { items: [], joins: [] };
    try { const ed = ST.editor; state = readBlocks(new ModelWriter(ed.W, ed.api, ed.mid), st); } catch (e) { console.error(e); }
    p.blocks = { storey: st, state };
    return state;
  }

  /** MW.637: every placed item on every level, with its frame (the pull on a face looks across levels). */
  function blocksFace() {
    const p = ST.placing;
    if (p.blocksAll) return p.blocksAll;
    let state = { items: [], joins: [] };
    try { const ed = ST.editor; state = readBlocks(new ModelWriter(ed.W, ed.api, ed.mid)); } catch (e) { console.error(e); }
    return (p.blocksAll = state);
  }

  const faceMode = () => ctx.pb.mount?.value === 'face' && !ST.placing?.paste;   // MW.637
  const storeyElev = () => ST.storeyElevs.get(Number(ctx.pb.storey.value)) ?? 0;
  /** 0.6 DC.117: how far above its storey an item sits: 0 on the floor; at the ceiling, its top at the underside of the ceiling
   *  over the point (model-ui.js ceilingZ), else at the level's height (up to the next storey). */
  function mountZ(item, at) {
    if (ctx.pb.mount?.value !== 'ceiling' || !at) return 0;
    const st = Number(ctx.pb.storey.value), b = localBox(item);
    let top = ST.modelUi?.ceilingZ?.(st, at.x, at.y) ?? null;
    if (top === null) { const e = storeyElev(), next = [...ST.storeyElevs.values()].filter((v) => v > e + 1).sort((a, c) => a - c)[0]; top = next !== undefined ? next - e : 2438.4; }
    return Math.max(0, top - b.z1);
  }

  /** Place an item (from the Library tab), or — with `paste` (a placement clip) — paste a copy where the user clicks. */
  function startPlacing(entry, paste = null) {
    if (ST.mode !== 'ifc' || !ST.editor) { status(t('place.need.ifc'), true); return; }
    // 2026-11-02: a Library door or window goes in with the plan's Door / Window tool: into a wall (the opening cut), or on its own
    if (!paste && (entry?.item?.kind === 'door' || entry?.item?.kind === 'window') && ST.modelUi?.placeLibrary?.(entry)) return;
    const info = ST.editor.placer().info();
    if (!info.storeys.length) { status(t('place.need.storeys'), true); return; }
    ST.storeyElevs = new Map(info.storeys.map((s) => [s.id, s.elevation]));
    // a Library plant's ghost and dialog need its drawing and size; what is kept for Copy stays the item as the Library has it
    const kept = entry.item;
    if (kept?.kind === 'plant') entry = { ...entry, item: placingPlant(kept), kept };
    const keep = ctx.pb.storey.value;
    ctx.pb.storey.replaceChildren(...info.storeys.map((s) => el('option', { value: String(s.id) }, s.name)));
    if (info.storeys.some((s) => String(s.id) === keep)) ctx.pb.storey.value = keep;
    if (paste) {
      // Paste on the storey the copy came from when this model has it (same model, or same name / nearest elevation).
      const st = pickStorey(paste, info.storeys, paste.model === ST.modelTag);
      if (st && st.how !== 'first') ctx.pb.storey.value = String(st.id);
    }
    ST.placing = { entry, rot: paste ? paste.rot : 0, snap: false, faces: null, last: null, at: null, sha: entry.meta.sha256, paste };
    if (ctx.pb.mount) ctx.pb.mount.value = !paste && ST.modelUi?.kind === 'rcp' ? 'ceiling' : 'floor';   // 0.6 DC.117: a ceiling plan on screen = at the ceiling
    if (ctx.settings.snap) {
      ST.placing.faces = ST.editor.placer().wallFaces(Number(ctx.pb.storey.value));
      ST.placing.snap = ST.placing.faces.length > 0;
    }
    ctx.pb.name.textContent = t(paste ? 'place.bar.pasting' : 'place.bar.placing', { name: entry.item.name });
    // 0.12 BK.95: the place dialog says what it is placing: "LOD 300 · IfcDoor · uniclass ..." (or "LOD not stated"), with the advice
    try {
      const lodEl = ui.placebar.querySelector('[data-place-lod]');
      const li = !paste ? window.bimcraftLod?.libraryInfo?.(entry.item) : null;
      const notes = !paste ? contentNotes(entry.item) : [];   // BK.18: a block that tries to redefine the LOD scale, or a LOD off the scale: named, ignored, never blocks
      if (lodEl) lodEl.textContent = [li ? [li.line, li.advice].filter(Boolean).join(' · ') : '', ...notes].filter(Boolean).join(' · ');
      if (notes.length) status(notes.join(' '));
    } catch (e) { /* the LOD panel is not mounted */ }
    ui.placebar.hidden = false;
    if (!paste && entry.storey !== undefined && info.storeys.some((s) => s.id === entry.storey)) ctx.pb.storey.value = String(entry.storey);   // a drop on the plan: the level the plan shows
    pointWhere(!paste && entry.where === 'plan' ? 'plan' : 'model');   // one process; only the pointer's pane differs
    syncPlacebar();
    syncEdit();
    status(t(paste ? (ST.placing.snap ? 'place.start.paste.snap' : 'place.start.paste') : (ST.placing.snap ? 'place.start.snap' : 'place.start'), { name: entry.item.name }));
  }
  /**
   * Where the pointer works while placing: 'model' (the 3D view: a plane at the storey's height, the view turned to the top and the
   * storeys above hidden — what Place in the model always did) or 'plan' (the plan view: a click on the storey in the plan; the 3D view
   * is left as it is). Both end in commitPlace(), the same ghost, snap, X,Y entry, one question and one IFC writing.
   */
  function pointWhere(where) {
    if (!ST.placing) return;
    if (faceMode()) where = 'model';   // a face is picked in the 3D view
    if (where === 'plan' && !ST.modelUi?.ensurePlan?.(Number(ctx.pb.storey.value))) where = 'model';
    ST.placing.where = where;
    if (where === 'plan') {
      if (ST.viewer) { ST.viewer.placing = null; ST.viewer.setGhost(null); }
      planCut(null);   // a switch from 3D: every storey shows again, the plan has its own cut
      const xy = (p, e) => { if (e) setAlt(!!e.altKey); moveGhostXY(p[0], p[1], true); };
      ST.modelUi.setPlaceHook({ move: xy, click: (p, e) => { xy(p, e); if (ST.placing?.at) guard(() => commitPlace(ST.placing.at)); }, overlay: ghostOverlay });
    } else {
      ST.modelUi?.setPlaceHook(null);
      ST.modelUi?.ensure3d?.();
      planCut();
      if (!faceMode()) ST.viewer.view('top');   // on a face the view stays as the person turned it
      ST.viewer.placeY = ctx.toWorld(toViewer(coordMatrix(), [0, 0, storeyElev()]))[1];
      ST.viewer.placing = { face: faceMode(), move: moveGhost, click: (pt) => { moveGhost(pt); if (ST.placing?.at) guard(() => commitPlace(ST.placing.at)); }, refuse: () => status(t('place.face.none'), true) };
    }
    ST.placing.last = null; ST.placing.at = null;
    syncPlacebar();
  }
  /** MW.637: the Mount box changed: move the pointer to where that kind of hosting is picked, and say what it switches off. */
  function mountChanged() {
    if (!ST.placing || faceMode() === !!ST.viewer.placing?.face) return;   // floor ↔ ceiling: nothing to move
    const where = ST.placing.where;
    if (faceMode()) ST.placing.snap = false;
    ST.viewer.setGhost(null);
    pointWhere(where);
    status(faceMode() ? t('place.face.start', { name: ST.placing.entry.item.name }) : t('place.start', { name: ST.placing.entry.item.name }));
  }
  /** The ghost's footprint in the plan (the item's box turned and moved), for the plan view's overlay while placing there. */
  function ghostOverlay(o) {
    const a = ST.placing?.at;
    if (!a || ST.placing.where !== 'plan') return;
    const b = localBox(ST.placing.entry.item), r = a.rot * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
    o.walls.push([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(([lx, ly]) => [a.x + lx * c - ly * sn, a.y + lx * sn + ly * c]));
    o.hud = { p: [a.x, a.y], text: ST.placing.entry.item.name + (a.pull ? '\n' + t('block.pull.to', { name: a.pull.targetName || a.pull.to.connector, connector: a.pull.to.connector }) : '') };
    if (a.pull) o.snap = { p: a.pull.mark, kind: 'connector' };   // the mark on the pair
  }
  function stopPlacing() {
    const was = ST.placing;
    ST.placing = null;
    ST.modelUi?.setPlaceHook(null);
    if (ST.viewer) { ST.viewer.placing = null; ST.viewer.setGhost(null); }
    ui.placebar.hidden = true;
    if (was && ST.model) planCut(null);
    if (was) syncEdit();
  }
  /** While placing, storeys above the chosen one are hidden (a plan cut); their checkboxes follow. null = show all again. */
  function planCut(on = Number(ctx.pb.storey.value)) {
    const elev = on === null || faceMode() ? Infinity :   // MW.637: every face can be picked, the underside of the floor above too
       ST.storeyElevs.get(on) ?? Infinity;
    for (const s of ST.model.storeys) {
      const show = (ST.storeyElevs.get(s.id) ?? -Infinity) <= elev + 1;
      ST.viewer.setStoreyVisible(s.id, show, ctx.cur().mi);
      const box = ui.storeyList.querySelector('[data-storey="' + s.id + '"]');
      if (box) box.checked = show;
    }
  }
  /** GH.3-A: the X, Y box says its unit and shows an example in it (it is typed in the display unit, marks allowed). */
  function syncPlaceUnits() {
    const u = getDisplayUnits(), label = ctx.pb.xy.closest('label');
    if (label && label.firstChild?.nodeType === 3) label.firstChild.nodeValue = t('ui.place.xy.u', { unit: unitMark(u) || 'ft-in' }) + ' ';   // i18n-ignore: a unit symbol
    ctx.pb.xy.placeholder = lenMark(1200, u) + ', ' + lenMark(3400, u);
  }
  function syncPlacebar() {
    if (!ST.placing) return;
    syncPlaceUnits();
    ctx.pb.snap.setAttribute('aria-pressed', ST.placing.snap ? 'true' : 'false');
    const face = faceMode();
    ctx.pb.snap.disabled = ctx.pb.xy.disabled = face;   // MW.637: a wall snap and a typed X, Y name no face
    const here = ui.placebar.querySelector('[data-place-typed]');
    if (here) here.disabled = face;
    const hint = ui.placebar.querySelector('[data-place-hint]');
    if (hint) hint.textContent = t(face ? 'place.face.hint' : 'ui.place.hint');
    const a = ST.placing.at;
    if (face) {
      const u = getDisplayUnits();
      ctx.pb.at.textContent = a?.face ? t(a.pull ? 'place.at.face.pull' : 'place.at.face', { name: a.pull?.targetName || '', connector: a.pull?.to?.connector || '', x: lenMark(a.x, u), y: lenMark(a.y, u), z: lenMark(a.z, u), tilt: Math.round(a.tilt), rot: Math.round(a.rot) }) : t('place.face.none');
      ctx.pb.at.title = ctx.pb.at.textContent;
      return;
    }
    ctx.pb.at.textContent = a ? t(a.pull ? 'place.at.pull' : a.snapped ? 'place.at.wall' : 'place.at', { x: lenMark(a.x, getDisplayUnits()), y: lenMark(a.y, getDisplayUnits()), rot: Math.round(a.rot), name: a.pull?.targetName || '', connector: a.pull?.to?.connector || '' }) : t('place.rot', { rot: Math.round(ST.placing.rot) });
    ctx.pb.at.title = ctx.pb.at.textContent;   // the full readout when it is cut short
  }
  function toggleSnap() {
    if (!ST.placing) return;
    if (faceMode()) { status(t('place.face.nosnap')); return; }
    ST.placing.snap = !ST.placing.snap;
    if (ST.placing.snap && !ST.placing.faces) {
      ST.placing.faces = ST.editor.placer().wallFaces(Number(ctx.pb.storey.value));
      if (!ST.placing.faces.length) { ST.placing.snap = false; status(t('place.nowalls'), true); }
    }
    syncPlacebar();
    moveGhost(ST.placing.last);
  }

  const typedPlace = () => {
    if (!ST.placing) return;
    if (faceMode()) { status(t('place.face.none'), true); return; }
    const typed = parseTyped(ctx.pb.xy.value, getDisplayUnits(), { math: true });   // GH.3-A: typed in the display unit (marks allowed: 2500 mm, 8'-2")
    const m = typed?.kind === 'abs' ? typed : null;
    if (!m) { status(t('place.typed.bad.u', { example: ctx.pb.xy.placeholder }), true); ctx.pb.xy.focus(); return; }   // the box's own example, in the unit it is read in
    const at = { x: m.x, y: m.y, rot: ST.placing.rot, snapped: false };
    ST.placing.at = at; drawGhost(at); syncPlacebar();
    guard(() => commitPlace(at));
  };

  /** Item-local bounds of what the ghost shows: the body, else the plan with a stand-in height (clipboard.js). */
  const localBox = (item) => boxFromItem(item);
  function moveGhost(pt) {
    if (!ST.placing) return;
    if (ST.placing.where === 'plan') { if (pt) moveGhostXY(pt.x, pt.y); else { ST.viewer.setGhost(null); ST.modelUi?.redrawOverlay?.(); } return; }   // `last` holds the plan point
    ST.placing.last = pt;
    if (!pt) { ST.viewer.setGhost(null); return; }
    if (faceMode()) { moveGhostFace(pt); return; }
    const [x, y] = fromViewer(coordMatrix(), ctx.toLocal([pt.x, pt.y, pt.z]));
    moveGhostXY(x, y);
  }
  /** MW.637: the ghost on the picked face (pt.normal): base on the face, Z out of it, turned about the normal by R. */
  function moveGhostFace(pt) {
    if (!pt.normal) return;   // a point kept from before Face was chosen
    const C = coordMatrix(), model = (p) => fromViewer(C, ctx.toLocal(p));
    const P = model([pt.x, pt.y, pt.z]), Q = model([pt.x + pt.normal.x, pt.y + pt.normal.y, pt.z + pt.normal.z]);
    const normal = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]];
    let frame = faceFrame(normal, ST.placing.rot);
    const b = localBox(ST.placing.entry.item);
    let o = faceOrigin(P, frame, b), pull = null;
    // MW.637: a connector of this item within reach of a matching free one on an item in the same plane pulls it there, turned about the normal (Alt: free; a paste never)
    if (!ST.placing.paste && !ST.altDown) {
      const conn = ST.placing.conn ||= cleanConnectors(ST.placing.entry.item.connectors), reach = snapNow().reach;
      if (conn.length && reach > 0) {
        const r = pullPlane(blocksFace(), { guid: null, connectors: conn, origin: o, z: frame.z, turn: ST.placing.rot }, reach);
        if (r) { pull = r; o = r.origin; frame = faceFrame(normal, r.turn); }
      }
    }
    const mid = o[2] + frame.z[2] * (b.z0 + b.z1) / 2;
    const storey = levelFor([...ST.storeyElevs].map(([id, elevation]) => ({ id, elevation })), mid);
    if (storey !== null) ctx.pb.storey.value = String(storey);   // the level the item sits on; the box shows it
    ST.placing.at = { x: o[0], y: o[1], z: o[2] - storeyElev(), worldZ: o[2], rot: pull ? pull.turn : ST.placing.rot, tilt: tiltDeg(frame.z), face: frame, snapped: false, ...(pull ? { pull } : {}) };
    const corners = boxCorners(o, frame, b).map((q) => ctx.toWorld(toViewer(C, q)));
    ST.viewer.setGhost(corners);
    syncPlacebar();
  }
  /** The ghost at model X, Y (mm) — from a 3D pointer or, with fromPlan, a point in the plan view (its level is the storey placed on). */
  function moveGhostXY(x, y, fromPlan = false) {
    if (!ST.placing) return;
    if (fromPlan) {
      const lv = ST.modelUi?.level;
      if (lv !== null && lv !== undefined && String(lv) !== ctx.pb.storey.value && [...ctx.pb.storey.options].some((o) => o.value === String(lv))) {
        ctx.pb.storey.value = String(lv); ST.placing.faces = null; ST.placing.snap = false;
        if (ctx.settings.snap) { ST.placing.faces = ST.editor.placer().wallFaces(lv); ST.placing.snap = ST.placing.faces.length > 0; }
        ST.viewer.placeY = ctx.toWorld(toViewer(coordMatrix(), [0, 0, storeyElev()]))[1];
      }
      ST.placing.last = { x, y };
    }
    let at = { x, y, rot: ST.placing.rot, snapped: false };
    if (ST.placing.snap && ST.placing.faces?.length) {
      const s = snapToWall([x, y], ST.placing.entry.item, ST.placing.faces);
      if (s && s.distance < 3000) at = { x: s.x, y: s.y, rot: s.rot, snapped: true };
    }
    // 0.14 MW.447: a connector of this item within reach of a matching free one on a placed item pulls it there, turned to fit (Alt: free; a typed value never comes here)
    if (!ST.placing.paste && !ST.altDown) {
      const conn = ST.placing.conn ||= cleanConnectors(ST.placing.entry.item.connectors);
      const reach = snapNow().reach;
      if (conn.length && reach > 0) {
        const r = pullFor(blocksNow(), { guid: null, connectors: conn, x: at.x, y: at.y, rot: at.rot, z: 0, storey: null }, reach, 'world');
        if (r) at = { x: r.placement.x, y: r.placement.y, rot: r.placement.rot, snapped: false, pull: r };
      }
    }
    ST.placing.at = at;
    drawGhost(at);
    syncPlacebar();
  }
  function drawGhost(at) {
    const b = localBox(ST.placing.entry.item), r = at.rot * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), z = storeyElev() + (ST.placing.paste ? 0 : mountZ(ST.placing.entry.item, at)), C = coordMatrix();
    const corner = (lx, ly, lz) => ctx.toWorld(toViewer(C, [at.x + lx * c - ly * sn, at.y + lx * sn + ly * c, z + lz]));
    ST.viewer.setGhost([[b.x0, b.y0, b.z0], [b.x1, b.y0, b.z0], [b.x1, b.y1, b.z0], [b.x0, b.y1, b.z0], [b.x0, b.y0, b.z1], [b.x1, b.y0, b.z1], [b.x1, b.y1, b.z1], [b.x0, b.y1, b.z1]].map((q) => corner(...q)));
    if (ST.placing.where === 'plan') ST.modelUi?.redrawOverlay?.();
  }

  async function commitPlace(at) {
    if (ST.placing.paste) { await commitPaste(ST.placing.paste, { storey: Number(ctx.pb.storey.value), x: at.x, y: at.y, rot: at.rot }); return; }
    const { entry } = ST.placing;
    const pl = ST.editor.placer();
    const ask = await askPlacement(entry.item, pl.nextItemNumber());
    if (!ask) return;
    const opts = { storey: Number(ctx.pb.storey.value), x: at.x, y: at.y, rot: at.rot, itemNumber: ask.itemNumber, quantity: ask.quantity, notes: ask.notes,
      library: entry.meta.library, sha256: entry.meta.sha256, sourceFile: entry.meta.sourceFile || '', variant: entry.meta.variant || null, standInHeight: ask.height, z: Number.isFinite(at.pull?.placement?.z) ? at.pull.placement.z : mountZ(entry.item, at), stretch: entry.meta.stretch || [] };
    if (at.face) Object.assign(opts, { axes: { x: at.face.x, z: at.face.z }, worldZ: at.worldZ, z: at.z });   // MW.637: written as the placement's axes
    const r = ST.editor.placeItem(entry.item, opts);
    if (at.pull) {   // 0.14 MW.447: remember the join (item, connector, item, connector) on both items; a second undo step
      try {
        const ed = ST.editor, guid = new ModelWriter(ed.W, ed.api, ed.mid).guidOf(r.id);
        ed.modelChange(joinOp([{ a: { item: guid, connector: at.pull.connector }, b: { item: at.pull.to.item, connector: at.pull.to.connector } }]), { label: entry.item.name, verb: t('block.join.verb') });
      } catch (e) { console.error(e); }
    }
    ST.placing.blocks = null; ST.placing.blocksAll = null;
    rememberItem(entry.kept ? { ...entry, item: entry.kept } : entry);
    await rebuild(r.id);
    ctx.library.registerUse(entry, ST.ifcName);
    status(t(r.typeCreated ? 'place.done' : 'place.done.shared', { name: entry.item.name, no: ask.itemNumber }));
    if (ST.placing) { ST.placing.faces = null; if (ST.placing.snap) ST.placing.faces = ST.editor.placer().wallFaces(Number(ctx.pb.storey.value)); ST.viewer.placing && ST.viewer.setGhost(null); }
  }

  /** 0.12 SU.1813: the swap target against a Library item, before Swap is pressed: compareSides (swap-check.js) | null. */
  function swapCheck(item) {
    const tg = ST.swapTarget;
    if (!tg || !ST.editor || !item) return null;
    try {
      const ed = ST.editor, w = new ModelWriter(ed.W, ed.api, ed.mid), k = w.unitMm;
      const eq = { ...(w.readPset(tg.id, PSETS.equipment) || {}) };
      for (const n of ['Width', 'Depth', 'Height']) if (Number(eq[n]) > 0) eq[n] = Number(eq[n]) * k;
      const line = ed.api.GetLine(ed.mid, tg.id, false);
      const cls = String(ed.api.GetNameFromTypeCode(line.type) || '');
      const ports = readPorts(w).filter((q) => q.owner === tg.id);
      return compareSides(describePlaced({ name: tg.name, cls, equipment: eq, ports }), describeItem(item));
    } catch (e) { console.error(e); return null; }
  }

  async function doSwap(entry) {
    if (!ST.swapTarget) return;
    const tg = ST.swapTarget;
    const r = ST.editor.swapItem(tg.id, entry.item, { library: entry.meta.library, sha256: entry.meta.sha256, sourceFile: entry.meta.sourceFile || '', variant: entry.meta.variant || null, oldName: tg.name });
    ST.swapTarget = null;
    rememberItem(entry);
    await rebuild(tg.id);
    ctx.library.registerUse(entry, ST.ifcName);
    showTab('props');
    status(t('swap.done', { from: tg.name, to: entry.item.name }) + (r.classChanged ? ' ' + t('swap.class', { from: r.classChanged.from, to: r.classChanged.to }) : '')
      + (r.purchase && r.purchase !== 'none' ? ' ' + t('swap.purchase.' + r.purchase) : ''));   // 0.12 SU.1813
  }

  /** Rebuild the model from the editor's bytes (the simplest correct way to show new geometry), camera kept. */
  async function rebuild(selectId) {
    const updating = t('model.updating');
    status(updating);
    const L = window.ccAboutLog, logged = L?.step?.(L.word('shell.actlog.step.rebuild'));   // MW.1481: Help > Activity log
    try { await rebuildNow(selectId); } finally { logged?.end(); if (ui.status.textContent === updating) status(''); }   // 0.6 BIM-F4: not left up after the reload
  }
  async function rebuildNow(selectId) {
    ST.modelUi?.rebuilding();
    await frame();
    window.bimcraftLive?.live?.reloading();   // Studio Live: others' edits wait while the model reloads (live.js)
    const bytes_ = ST.editor.save();
    // the same coordination matrix: cc-ifc centres a model on its first element, which a drawn or edited wall can change —
    // the model would then shift in the scene, away from a point cloud, links and the camera (Discord: scan-to-BIM)
    ST.model = await ST.ifc.load(bytes_, undefined, { keyBase: ST.model.keyBase, coordination: ST.ifc.api.GetCoordinationMatrix(ST.model.modelID) });
    ctx.cur().model = ST.model;
    ST.editor.reindex();
    window.bimcraftLive?.live?.loaded();
    const keys = new Set(); for (const b of [...ST.model.batches, ...(ST.model.markers || [])]) for (const k of b.elems.ids) keys.add(k);
    const mi = ctx.cur().mi;
    for (const id of underlayIds(ST.ifc.api, ST.model.modelID)) keys.add(ST.model.keyBase + id);   // 0.13 FX.884: no mesh, still hideable
    ST.viewer.vis.prune((k) => Math.floor(k / KEY_SPAN) !== mi || keys.has(k));   // hidden / isolated stay so (keys survive a rebuild); deleted ones drop out
    ST.viewer.setModel(ST.model, { keepCamera: true });
    if (ST.cut) ctx.applySection();   // the same cut on the rebuilt model
    if (ST.placing) ST.viewer.placeY = ctx.toWorld(toViewer(coordMatrix(), [0, 0, storeyElev()]))[1];
    fillStoreys(ST.model);
    fillClasses(ST.model);
    ctx.fillTree(true);
    ST.propIx = null;   // values may have changed: read again on the next use
    ST.guidKeys = null;
    ctx.renderFind();
    ST.checkRes = null; ctx.renderChecks();   // results describe the model before the edit
    if (ST.checksArmed) ST.checksSrc?.invalidate();   // 0.7.1 → 0.8: once run, Model checks re-run a moment after each edit for the Problems panel
    ST.adviceSrc?.invalidate();   // 0.10 BK.73: the drawing advice follows the model
    ctx.renderQto();
    if (ST.colorField) ctx.applyColor(ST.colorField, true); else ctx.renderColor();
    if (ST.placing) planCut();
    ctx.renderChanges();
    if (!ui.ifcEquip.hidden) renderIfcEquipment();
    if (selectId !== null && selectId !== undefined) { ST.viewer.select(selectId); await ctx.showProps(selectId); }
    else { ST.selected = null; clearProps(); }
    ST.modelUi?.rebuilt();
    ST.coordsUi?.modelChanged();   // 0.6 DF.15: levels and the site may have moved
    ST.linksUi?.modelChanged();   // 0.6 DF.21: a link added, moved or removed
  }

  /** The one prompt per placement: item number (default next free), quantity, notes, and a stand-in height for a 2D-only item. */
  function askPlacement(item, next) {
    return new Promise((resolve) => {
      const f = (label, input) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), input);
      const no = el('input', { type: 'text', className: 'bc-input', value: next, 'data-ask-number': '', maxLength: 40 });
      const qty = el('input', { type: 'number', className: 'bc-input', value: '1', min: '1', step: '1' });
      const notes = el('input', { type: 'text', className: 'bc-input', maxLength: 200 });
      const h = item.body ? null : el('input', { type: 'text', className: 'bc-input', value: fmtLen(900, getDisplayUnits()), inputMode: 'decimal', 'data-place-height': '' });   // GH.3-A: a length in the display unit
      const err = el('p', { className: 'bc-input-err', role: 'alert' });
      const dlg = el('dialog', { className: 'bc-dialog', 'aria-label': t('place.dlg.title', { name: item.name }) },
        el('form', { method: 'dialog' },
          el('h2', { className: 'bc-h' }, t('place.dlg.title', { name: item.name })),
          f(t('place.dlg.number'), no), f(t('place.dlg.qty'), qty), f(t('place.dlg.notes'), notes),
          h ? f(t('place.dlg.height.u', { unit: unitMark(getDisplayUnits()) || 'ft-in' }), h) : null,   // i18n-ignore: a unit symbol
          err,
          el('p', { className: 'bc-lib-actions' },
            el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok' }, t('place.dlg.ok')),
            el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel', formNoValidate: true }, t('dialog.cancel')))));
      document.body.append(dlg);
      dlg.addEventListener('close', () => {
        dlg.remove();
        if (dlg.returnValue !== 'ok') { resolve(null); return; }
        resolve({ itemNumber: no.value.trim() || next, quantity: Math.max(1, Math.round(Number(qty.value) || 1)), notes: notes.value.trim(), height: h ? Math.max(1, parseLen(h.value, getDisplayUnits()) || 900) : 0 });
      });
      dlg.showModal();
      no.select();
    });
  }

  function dialog(title, body, actions = []) {
    const dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide bc-dlg-parts', 'aria-label': title },
      el('div', { className: 'dlg-head-cc' }, el('h2', { className: 'bc-h' }, title), el('button', { type: 'button', className: 'btn-icon-cc', 'aria-label': t('dialog.close'), title: t('dialog.close'), onClick: () => dlg.close() }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }))),
      el('div', { className: 'dlg-body-cc' }, body),
      el('div', { className: 'dlg-foot-cc' }, ...actions, el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => dlg.close() }, t('dialog.close'))));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    return dlg;
  }
  /** An export (CSV, BCF, …): always a copy — a download in the browser, the shell's own handling on the desktop. */
  function download(name, text, type) { return ctx.fileHost.download(text, name, type); }

  // MW.637 lane 2: a selected placed item is dragged in the 3D view; its connectors pull it onto a neighbor (item-drag3d.js)
  const drag3d = mountItemDrag3d({
    viewer: () => ST.viewer, keyBase: () => ST.model?.keyBase ?? 0, placing: () => !!ST.placing, alt: () => !!ST.altDown, reach: () => snapNow().reach,
    model: (p) => fromViewer(coordMatrix(), ctx.toLocal(p)),
    scene: (q) => ctx.toWorld(toViewer(coordMatrix(), q)),
    status,
    blocks: () => { try { const ed = ST.editor; return ed?.mid == null ? { items: [], joins: [] } : readBlocks(new ModelWriter(ed.W, ed.api, ed.mid)); } catch (e) { console.error(e); return { items: [], joins: [] }; } },
    pinned: (it) => { try { const ed = ST.editor; pinGuard(new ModelWriter(ed.W, ed.api, ed.mid), it.id); return null; } catch (e) { return { key: e.key || 'model.err.failed', fill: e.fill || { why: e.message } }; } },
    async commit(move, join, it) {
      const run = moveItems([move]), op = !join ? run : (ed) => { const r1 = run(ed), r2 = joinOp([join])(ed); return { ...r1, journal: mergeJournals(r1.journal, r2.journal) }; };   // the move and the join: one undo step
      try {
        ST.editor.modelChange(op, { label: it.name || t('comforts.item'), verb: t('model.verb.moved') });
        await rebuild(it.id);
        status(join ? t('item.drag3d.joined', { name: it.name || '' }) : t('item.drag3d.done', { name: it.name || '' }));
      } catch (e) {
        if (!String(e.key || '').startsWith('model.')) console.error(e);
        status(e.key ? t(e.key, e.fill || {}) : t('model.err.failed', { why: e.message || e }), true);
      }
    },
  });

  // MW.637, for tests: aim the 3D camera and read where a model point is on screen, and how the placed items stand (model mm)
  if (typeof window !== 'undefined') {
    const world = (p) => ctx.toWorld(toViewer(coordMatrix(), p));
    window.bimcraftPlacing = {
      look: (eye, target) => { const v = ST.viewer; v.camera.position.set(...world(eye)); v.controls.target.set(...world(target)); v.controls.update(); v.render(); },
      screen: (p) => ST.viewer.project(world(p)),
      blocks: () => { if (ST.editor?.mid == null) return null; const b = readBlocks(new ModelWriter(ST.editor.W, ST.editor.api, ST.editor.mid)); return { joins: b.joins.length, items: b.items.map((i) => ({ guid: i.guid, id: i.id, name: i.name, tilted: i.tilted, o: i.frame?.o, z: i.frame?.z, x: i.frame?.x, connectors: i.connectors.map((c) => ({ name: c.name, x: c.x, y: c.y })) })) }; },
      selection: () => [...(ST.viewer?.selection || [])].map((k) => k - (ST.model?.keyBase ?? 0)),
      camera: () => ST.viewer.camera.position.toArray(),
      drag: () => drag3d.state,
      dragWhy: () => drag3d.why,
      at: () => (ST.placing?.at ? { ...ST.placing.at, pull: !!ST.placing.at.pull } : null),
      items: () => (ST.editor?.mid == null ? [] : ST.editor.placer().placements().map((q) => { const l = ST.editor.api.GetLine(ST.editor.mid, q.id, false), m = ST.editor.api.GetWorldTransformMatrix(ST.editor.mid, l.ObjectPlacement.value), k = ST.editor.placer().unitMm; return { id: q.id, name: q.name, cls: l.constructor.name, storey: q.storey, x: [m[0], m[1], m[2]], z: [m[8], m[9], m[10]], o: [m[12] * k, m[13] * k, m[14] * k] }; })),
    };
  }

  return { revealRightPanel, revealPaletteOf, showTab, libraryBlock, coordMatrix, storeyElev, startPlacing, pointWhere, mountChanged, stopPlacing, planCut, syncPlaceUnits, syncPlacebar, toggleSnap, typedPlace, moveGhost, moveGhostXY, commitPlace, doSwap, swapCheck, rebuild, dialog, download, csvCell };
}
