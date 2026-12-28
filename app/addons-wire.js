/* SPDX-License-Identifier: Apache-2.0 */
/**
 * addons-wire.js: bimcraft.js's 3 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountAddonsWire(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { toViewer, fromViewer } from './ifc-place.js';
import { lookCommand } from './view-lamps.js';   // MW.1767
import { startAddons } from './addons/bimcraft-api.js';
import { saveTarget } from './save-target.js';   // MW.969: api.app.saveTarget
import { mountPlanPick } from './plan-pick-ui.js';   // 0.12.1 DOME.19: api.planPick
import { createCommands } from './workspace/commands.js';
import { t } from './i18n.js';
import { createBimcraftWorkspace } from './workspace-bimcraft.js';
import { mountWorkspaces } from 'cc-workspace';
import { mountAddonDev } from './addon-dev-ui.js';   // 0.12 #1997: Settings › Add-ons: developer mode switch, assistant-tool grants
import { bundledOnly } from './addons/trust.js';

export function mountAddonsWire(ctx) {
  const { ST, ui, status, guard, redo, act, classOfId, showTab, afterEdit, addonSelection, tagLast, renderAddonExports, saveIfc, undo, entryOf, cur, open, unsavedIn, openHost, fileHost, IFC_TYPES, afterPick, showProps, keysOfGuid, clearProps, showMany, library, root } = ctx;

  // ---- Add-ons (0.5 AO.7; addons/bimcraft-api.js is session `addons`' module, docs/ADDONS-SPEC.md §5.7). BimCraft runs its
  // own loader (manifest "addons": "own"): add-ons get the open IFC model, the pick, one-undo-step edits, commands, sections
  // in Properties, tabs on the right, importers (a file → IFC) and exporters (buttons beside Save as IFC). An add-on that
  // fails never stops BimCraft. ----
  // Only when the manifest says "addons": "own": then app-shell.inc prints no #cc-addons and the shell's generic loader stays
  // away. Until then the shell's loader runs as before and this stays off (the build needs its addons/index.json first).
  // 0.7 API 1.1 (mep-07): an add-on's model.write goes through the Draw module as the assistant tools' edits do (agents.js): the
  // plan and the 3D view follow, a click made while the model reloads waits its turn; a refusal rejects the add-on's promise
  const addonDraw = ST.modelUi ? ST.modelUi.extend({ tools: [] }) : null;
  const planPick = ST.modelUi ? mountPlanPick(ST.modelUi) : null;   // 0.12.1 DOME.19: points picked on the plan for an add-on
  async function addonWrite(run, meta) {
    if (!ST.editor || ST.mode !== 'ifc') throw new Error('no IFC model is open');   // i18n-ignore: an add-on's error
    if (!addonDraw) { const r = ST.editor.modelChange(run, { label: meta.label, verb: '', ...(meta.by ? { by: meta.by } : {}) }); afterEdit(); return r; }
    const settle = async () => { const t0 = Date.now(); while ((addonDraw.S.busy || addonDraw.S.reloading || addonDraw.S.queue?.length) && Date.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 50)); };
    await settle();
    let res = null, err = null;
    // the add-on's own throw rejects its promise; the Draw module only shows it on the status line (a keyed refusal, not a fault)
    addonDraw.commit((ed) => { try { res = run(ed); return res; } catch (e) { err = e; throw Object.assign(new Error('model.err.failed'), { key: 'model.err.failed', fill: { why: meta.label + ': ' + (e.message || e) } }); } }, { label: meta.label, verb: '', ...(meta.by ? { by: meta.by } : {}) });
    if (err) throw err;
    await settle();
    return res;
  }
  // 2026-11-25 (WN.16): the shell's loader tag only keeps BimCraft's own loader from starting when that tag is BimCraft's. Inside SuperCad Studio the tag is Super's own
  // (app supercadcraft), and the old test (any tag) left a mounted BimCraft with no loader at all: its add-ons were never listed or switchable there.
  const shellTagIsMine = (() => { try { const tg = document.getElementById('cc-addons'); return !!tg && JSON.parse(tg.textContent || '{}').app === 'bimcraft'; } catch (e) { return !!document.getElementById('cc-addons'); } })();
  if (!shellTagIsMine && !document.body.classList.contains('embed-frame')) startAddons({   // MW.1214, MW.1673: no add-on runs in a frame
    editor: () => (ST.mode === 'ifc' ? ST.editor : null),
    model: () => (ST.mode === 'ifc' && ST.model ? ST.ifc : null),
    loadResult: () => (ST.mode === 'ifc' && ST.model ? ST.model : null),   // 0.11 SU.1816: the batches, for api.model.triangles
    name: () => ST.ifcName,
    selection: addonSelection,
    select: (ids, also = []) => {
      if (!ST.viewer || ST.mode !== 'ifc' || !ST.model) return;
      const key = (id) => (ST.model.keyBase || 0) + Number(id);
      ST.viewer.select(ids.map(key), { also: also.map(key) });
      afterPick();
      if (ST.viewer.selection.size > 1) showMany(); else if (ST.viewer.selection.size) showProps(ST.viewer.selected); else clearProps();
    },
    // 0.14 MW.219 (api.model.frame): zoom to elements, opening the 3D view beside the plan when only the plan is shown (as Design checks' Show does)
    frame: (ids) => {
      if (!ST.viewer || ST.mode !== 'ifc' || !ST.model || !ids.length) return;
      ST.modelUi?.need3d?.();
      ST.viewer.frameKeys(ids.map((id) => (ST.model.keyBase || 0) + Number(id)));
    },
    // 0.12 DOME.11 (api.model.setVisible): the person's own Hide / Show through the viewer's visibility (assistants-wire.js has the viewer, the Model list and the guid index)
    setVisible: (guids, on) => (typeof window.bimcraftSetVisible === 'function' ? window.bimcraftSetVisible(guids, on) : 0),
    afterEdit: (label) => { tagLast(label); afterEdit(); },
    versionOf: (id) => { try { return window.ccAddonsFile?.stamp({}, [id])?.addons?.[id] || ''; } catch (e) { return ''; } },   // 0.8 AL.6: the account's version of the add-on, else its manifest's
    planPick,
    // MW.1684 (api.walk, walk-game-view.js): the 3D view, the model and the places of its axes
    walkEnv: {
      viewer: () => ST.viewer,
      editor: () => (ST.mode === 'ifc' && ST.model ? ST.editor : null),
      coordMatrix: () => ctx.coordMatrix(),
      toWorld: (p) => ctx.toWorld(p),
      toLocal: (p) => ctx.toLocal(p),
      look: (spec) => { if (!ST.viewer || ST.mode !== 'ifc' || !ST.model) throw new Error('look: open an IFC model first'); return lookCommand(ST.viewer, spec); },   // MW.1767: api.walk.look
    },
    // FX.1355 (api.model.zoneCells): an add-on's flat coloured cells over the 3D view; corners in the model's own mm
    zoneCells: (cells, layer) => {
      if (!ST.viewer || ST.mode !== 'ifc' || !ST.model) return false;
      if (cells?.length) ST.modelUi?.need3d?.();
      const C = ctx.coordMatrix();
      ST.viewer.setZoneCells(cells?.length ? cells.map((c) => ({ color: c.color, label: c.label, pts: c.pts.map((p) => ctx.toWorld(toViewer(C, p))) })) : null, layer);
      return true;
    },
    // FX.1355 (api.model.flowPaths): moving air along an add-on's paths; points in the model's own mm
    flowPaths: (paths, layer) => {
      if (!ST.viewer || ST.mode !== 'ifc' || !ST.model) return false;
      if (paths?.length) ST.modelUi?.need3d?.();
      const C = ctx.coordMatrix();
      ST.viewer.setFlowPaths(paths?.length ? paths.map((p) => p.map((q) => [...ctx.toWorld(toViewer(C, q)), q[3], q[4]])) : null, layer);
      return true;
    },
    // MW.1500 (api.model.pickPoint): the next click on the 3D view → { point, normal } in the model's own mm; Esc or a new pick ends it with null
    pickPoint: ({ signal } = {}) => new Promise((resolve) => {
      const v = ST.viewer;
      if (!v || ST.mode !== 'ifc' || !ST.model || signal?.aborted) { resolve(null); return; }
      ST.modelUi?.need3d?.();
      const end = (hit) => { if (v.walkPick === take) v.walkPick = null; document.removeEventListener('keydown', key, true); signal?.removeEventListener('abort', off); resolve(hit); };
      const off = () => end(null);
      const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(null); } };
      const take = (point, hit) => {
        if (!point || !hit) return;   // a click beside the model: keep waiting
        const C = ctx.coordMatrix(), at = fromViewer(C, ctx.toLocal(point));
        let normal = null;
        if (hit.normal) { const q = fromViewer(C, ctx.toLocal(point.map((x, i) => x + hit.normal[i]))); const d = q.map((x, i) => x - at[i]), l = Math.hypot(...d); if (l > 0) normal = d.map((x) => x / l); }
        end({ point: at, normal });
      };
      v.walkPick = take;
      document.addEventListener('keydown', key, true);
      signal?.addEventListener('abort', off);
    }),
    write: addonWrite,   // 0.7 API 1.1 (mep-07): model.write, one undo step through the Draw module
    draw: addonDraw ? {   // api.draw (PR getcadcraft/bimcraft#22): the assistant's Draw tools for an add-on with the "draw" permission
      ed: () => (ST.mode === 'ifc' ? ST.editor : null),
      apply: (label, run, prefix = '', by = null) => addonWrite(run, { label: prefix + label, ...(by ? { by } : {}) }),
    } : null,
    appEnv: addonDraw ? {   // api.app (MW.969): plan views, sheets, schedules and files for an add-on with "views" or "export"
      tools: () => ST.appTools || [],
      sheetsPdf: (ids) => addonDraw.ask('issueSheetsPdf', ids),
      sheetFacts: (sheet) => addonDraw.ask('sheetFacts', sheet),
      schedules: () => addonDraw.schedules(),
      units: () => addonDraw.units(),
      fileName: () => ST.ifcName,
      saveTarget: (spec) => saveTarget(fileHost, spec),
    } : null,
    status: (text) => status(text),
    later: async (fn) => { while (ST.busy) await new Promise((r) => setTimeout(r, 200)); await guard(fn); },   // MW.867: what a hidden add-on job ends with, once the app is free
    openIfc: (bytes, name, shownAs = null) => open(new File([bytes], name), null, { shownAs }),   // shownAs: the source file's own name (owner 2026-12-14: a .rvt stays .rvt until Save as IFC)
    find: (sel) => root.querySelector(sel),
    showTab: (k) => showTab(k || 'props'),
    control: fileHost.control,   // 0.12 #1997 (API 1.6 tools.add): add-on assistant tools, only for the add-ons the person granted
  }).then((a) => {
    ST.addons = a;
    try { mountAddonDev(a, { bundled: bundledOnly() }); } catch (e) { console.warn('add-on settings:', e); }   // i18n-ignore: a console note
    // the Open picker offers the add-ons' importer extensions too (the picker filters by accept)
    const baseAccept = ui.file.getAttribute('accept') || '';
    const sync = () => { renderAddonExports(); const ext = [...new Set(a.importers().flatMap((x) => x.extensions || []))]; ui.file.setAttribute('accept', [baseAccept, ...ext].filter(Boolean).join(',')); };
    a.onChange(sync); sync();
  })
    .catch((e) => console.warn('add-ons did not start:', e));   // i18n-ignore: a console note

  // The docked-ribbon workspace (Doc's F28; Settings › Global › Layout › Workspace). Both startup paths call this same mount
  // after every extension is installed; workspace.js switches itself on when it is the chosen layout.
  if (ST.modelUi && ST.planViews && (!document.body.classList.contains('embed-look') || document.body.classList.contains('embed-can-edit'))) {   // MW.1214: no ribbon or saved layout in a frame that only looks (MW.1673: one that can switch to edit has them, hidden while it looks)
    ST.coreCommands = createCommands({
      t,
      state: () => ST.workspace?.state() || {
        document: ST.mode === 'ifc' ? ST.editor : null, busy: ST.busy, dirty: unsavedIn(ST.editor), fromOther: (!!ST.ifcName && !/\.ifc$/i.test(ST.ifcName)) || !!ST.saveUnit?.differs(),
        canUndo: !!ST.editor?.changes.length, canRedo: !!ST.editor?.canRedo,
        selection: ST.viewer ? [...ST.viewer.selection] : [], levels: [], view: null,
      },
      explain: (why) => status(why),
      actions: {
        open: () => fileHost.kind === 'desktop'
          ? guard(async () => { const [hf] = await fileHost.openFile({ types: IFC_TYPES }); await openHost(hf); })
          : ui.file.click(),
        save: () => guard(saveIfc), undo, redo,
        select: () => ST.workspace.selectTool(),
        clear: () => act('select-none'),
        three: () => ST.workspace.activate3d(), plan: () => ST.workspace.activatePlan(),
        range: () => ST.workspace.openRange(),
        detail: (detail) => ST.workspace.setSettings({ detail }), scale: (scale) => ST.workspace.setSettings({ scale }),
        fit: () => ST.workspace.fit(),
        visibility: () => ST.workspace.visibility(), templates: () => ST.workspace.templates(),
        wall: async () => {   // owner 2026-12-04: from the 3D view (a new building, an opened file) the lowest floor plan opens first, then the wall starts
          if (ST.workspace.state().view?.kind !== 'plan') { ST.workspace.activatePlan(); await new Promise((r) => requestAnimationFrame(() => r())); }
          ST.workspace.startWall();
        }, assembly: () => ST.workspace.editType(), structure: () => ST.workspace.editStructure(),
        cancel: () => ST.workspace.cancelWall(false), finish: () => ST.workspace.cancelWall(true),
      },
    });
    const wsCurrent = () => ({ editor: ST.mode === 'ifc' ? ST.editor : null, name: ST.mode === 'dwg' ? ST.dwgOpen?.fileName || '' : ST.ifcName, busy: ST.busy || !!ST.placing, placing: !!ST.placing,
      dirty: unsavedIn(ST.editor), fromOther: ST.mode === 'ifc' && ((!!ST.ifcName && !/\.ifc$/i.test(ST.ifcName)) || !!ST.saveUnit?.differs()), canUndo: !!ST.editor?.changes.length, canRedo: !!ST.editor?.canRedo,
      selection: ST.viewer ? [...ST.viewer.selection] : [], viewer: ST.viewer, mode: ST.mode, pick: wsPick, kindsOf: wsKinds });
    // 0.11 UI.25 (ccState): refs → viewer keys (a key number, 'key:<n>', or an IFC GlobalId as a Problems line has it), and the IFC class words of a selection
    function wsKeys(refs) {
      const out = [];
      for (const r of refs) { const n = Number(r.id); if ((r.kind === 'key' || !r.kind) && r.id !== '' && Number.isInteger(n) && entryOf(n)) out.push(n); else out.push(...keysOfGuid(r.id)); }
      return [...new Set(out)];
    }
    function wsPick(refs, frame) {
      if (!ST.viewer || ST.mode !== 'ifc') return false;
      const keys = wsKeys(refs); if (!keys.length) return false;
      ST.viewer.select(keys); afterPick(); if (keys.length > 1) showMany(); else showProps(keys[0]);
      if (frame) ST.viewer.frameKeys(keys);
      return true;
    }
    function wsKinds(keys) {
      return [...new Set(keys.map((k) => { const e = entryOf(k); const c = e === cur() ? classOfId(k - ST.model.keyBase) : e?.model.classOf.get(k - e.model.keyBase); return c ? String(c).replace(/^Ifc/, '').toLowerCase() : ''; }).filter(Boolean))];
    }
    // the layouts (Settings › Global › Layout): the shell's engine builds a layout file's blocks, workspace-bimcraft.js fills them
    const bw = createBimcraftWorkspace({ root, modelUi: ST.modelUi, views: ST.planViews, commands: ST.coreCommands, props: ui.props, current: wsCurrent, status, statusEl: ui.status });
    ST.workspace = bw.api;
    const engine = mountWorkspaces(bw.adapter);
    bw.api.attach(engine); engine.refresh();
    window.bimcraftWorkspace = Object.freeze({ snapshot: ST.workspace.inspect, commands: () => ST.coreCommands.ids.map(ST.coreCommands.describe), engine });
    ST.toolbox = { refresh: () => engine.refresh() };
    window.bimcraftToolbox = Object.freeze({ get active() { return engine.has('toolbox'); }, refresh: () => engine.refresh(),
      use: (on) => window.ccShellWorkspace?.set(on ? 'toolbox' : 'standard'), inspect: () => engine.inspect() });   // for tests and the console
  } else document.documentElement.removeAttribute('data-cc-ws-boot');   // no layouts without the Draw extension: show the page (app-shell.inc)

  // ?library=<uuid>: open the panel on that item.
  const deep = new URLSearchParams(location.search).get('library');
  if (ctx.libraryOn && deep && /^[0-9a-f-]{36}$/i.test(deep)) { ST.libraryLoaded = true; showTab('library'); library.open(deep); }
}
