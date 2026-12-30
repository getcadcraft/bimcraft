/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bundles-wire.js: bimcraft.js's 11 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountBundlesWire(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { mountBundle } from './bundle-view.js';
import { newHandoffId, putHandoff } from './handoff.js';
import { mountAnalysisBim } from './analysis-bim-ui.js';
import * as WebIFC from './ifc/api.js';
import * as THREE from 'three';
import { toViewer } from './ifc-place.js';
import { mountFieldPoints } from './layout-bim-ui.js';
import { mountAssets } from './assets-bim-ui.js';
import { mountTags } from './tags-ui.js';
import { mountFindTable } from './find-table-ui.js';   // MW.610: what Find found, as a table you can type in
import { mountPropsSheet } from './props-sheet-ui.js';   // MW.218: element properties to a spreadsheet and back
import { mountPhases } from './phases-ui.js';
import { mountDesignOptions } from './design-options-ui.js';   // 0.14 MW.286
import { mountPermit } from './permit-ui.js';
import { mountIssues } from './issue-ui.js';
import { mountStages } from './stages/stages-ui.js';
import { IfcModel } from './ifc-model.js';
import { listTemplates, getTemplate } from './template-store.js';
import { readCostSettings, costTotal } from './cost5d.js';
import { ModelWriter } from './model-write.js';
import { mountMepCalc } from './mep-calc-ui.js';
import { t } from './i18n.js';
import { mountEnergyEp } from './energy-ep-ui.js';
import { mountCarbon } from './carbon-ui.js';
import { mountCost5d } from './cost5d-ui.js';
import { costPlan } from './cost5d-ifc.js';   // MW.258: time lines and a file's own cost lines count in the running total
import { mountPv } from './pv-ui.js';
import { carbonTotal, carbonTotalAsync } from './carbon-calc.js';
import { fileVersion, SLICE_ELEMENTS } from './ifc-util.js';
import { scheduleHours } from './shell-mount.js';
import { mountFurnish, mountFitCheck, mountProgram } from './design-ui.js';
import { mountMassOptions } from './mass-options-ui.js';
import { mountAppraisal } from './appraisal-ui.js';   // 0.14 MW.132
import { mountPeople } from './people-ui.js';
import { mountAcoustics } from './acoustics-ui.js';
import { mountHazard } from './hazard-ui.js';
import { mountLifecycle } from './lifecycle-ui.js';
import { mountDaylight } from './daylight-bim-ui.js';
import { mountInterop } from './interop-view.js';

export function mountBundlesWire(ctx) {
  const { ST, ui, status, guard, download, coordMatrix, rebuild, afterEdit, cur, toWorld, open, syncVis, afterPick, index, openIfc, showProps, renderQto, models, clearProps, showMany, rPanel, root } = ctx;

  // ---- Project bundles (0.6 DF.12 (b), session bim-interop; bundle-view.js): views, layouts, property groups ----
  ST.bundleUi = mountBundle({
    panel: ui.info,
    status,
    mode: () => ST.mode,
    openModel: (data, file) => openIfc(data, file, null),
    openFile: (file) => open(file, null, { keepBundle: true }),
    // 0.7 BIM-BUNDLE-OPEN: a layout's DWG to the drafting app, its PDF to the markup app (only where that app is open here and takes a handoff)
    apps: { dwg: root.dataset.editUrl ? { url: root.dataset.editUrl, name: root.dataset.editApp } : null, pdf: root.dataset.pdfUrl ? { url: root.dataset.pdfUrl, name: root.dataset.pdfApp } : null },
    // the tab opens inside the click (pop-up blockers), the file is read from the zip while it loads: handoff.js's own two steps
    handoff: async (app, getFile) => {
      const id = newHandoffId(), tab = window.open(app.url + '?handoff=' + id, '_blank');
      if (!tab) throw Object.assign(new Error('The browser blocked the new tab.'), { code: 'blocked' });   // i18n-ignore: only e.code is shown
      try { await putHandoff(id, await getFile(), 'bimcraft'); } catch (e) { tab.close(); throw e; }
      return tab;
    },
    download,
    viewer: () => ST.viewer,
    model: cur,
    afterVis: syncVis,
  });
  window.bimcraftBundle = ST.bundleUi;   // tests
  // 0.6 LC.4 (analysis-bim-ui.js): frame analysis of the open model's beams, columns and braces — settings kept in the IFC
  ST.analysisUi = mountAnalysisBim({
    pane: rPanel.querySelector('[data-analysis]'), W: WebIFC,
    editor: () => (ST.mode === 'ifc' ? ST.editor : null),
    viewer: () => ST.viewer,
    selection: () => (ST.viewer ? [...ST.viewer.selection] : []),
    select: (keys) => { if (!ST.viewer) return; ST.viewer.select(keys.length ? keys : null); afterPick(); if (ST.viewer.selection.size > 1) showMany(); else if (ST.viewer.selection.size) showProps(ST.viewer.selected); else clearProps(); },
    status: (text, isError) => status(text, isError),
    download,
    fileName: () => ST.ifcName,
    afterEdit,
    place: (p) => toWorld(toViewer(coordMatrix(), p)),
    shown: () => !rPanel.querySelector('[data-rpane="analysis"]')?.hidden,
    setFrameProblems: (list) => { ST.frameProblems = list; ST.frameSet?.(list); },   // 0.8 SU.1056
    setBreakProblems: (list) => { ST.breakProblems = list; ST.breakSet?.(list); },   // 0.8 EG.31: "What breaks first?" findings in the shell's Problems
  });
  window.bimcraftAnalysis = ST.analysisUi;   // tests
  // 0.6 LC.22 (layout-bim-ui.js): field points from the model, written for a total station; as-built points compared
  ST.pointsUi = mountFieldPoints({
    pane: rPanel.querySelector('[data-points]'), W: WebIFC,
    editor: () => (ST.mode === 'ifc' ? ST.editor : null),
    viewer: () => ST.viewer,
    selection: () => (ST.viewer ? [...ST.viewer.selection] : []),
    status: (text, isError) => status(text, isError),
    download,
    fileName: () => ST.ifcName,
    place: (p) => toWorld(toViewer(coordMatrix(), p)),
    shown: () => !rPanel.querySelector('[data-rpane="points"]')?.hidden,
  });
  window.bimcraftPoints = ST.pointsUi;   // tests
  // 0.6 LC.12 (assets-bim-ui.js): the model's assets, their data and a maintenance record, kept in the IFC
  ST.assetsUi = mountAssets({
    pane: rPanel.querySelector('[data-assets]'), W: WebIFC,
    editor: () => (ST.mode === 'ifc' ? ST.editor : null),
    viewer: () => ST.viewer,
    selection: () => (ST.viewer ? [...ST.viewer.selection] : []),
    select: (keys) => { if (!ST.viewer) return; ST.viewer.select(keys.length ? keys : null); afterPick(); if (ST.viewer.selection.size) showProps(ST.viewer.selected); },
    status: (text, isError) => status(text, isError),
    download,
    fileName: () => ST.ifcName,
    saveBundle: () => ST.picturesUi?.saveBundle(),   // 0.10 BK.114: the handover list's Save as a project bundle
    afterEdit,
    shown: () => !rPanel.querySelector('[data-rpane="assets"]')?.hidden,
    storeyName: (id) => String((cur()?.model?.storeys || []).find((s) => s.id === id)?.name || ''),
    today: () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); },
  });
  window.bimcraftAssets = ST.assetsUi;   // tests
  // 0.8 SU.915 + SU.889 (session sx-tags; tags-ui.js, doc-ui.js): tags kept in the IFC, a schedule that reads them, documents from templates
  ST.tagsUi = mountTags({
    root, W: WebIFC,
    editor: () => (ST.mode === 'ifc' ? ST.editor : null),
    model: () => (ST.mode === 'ifc' ? ST.model : null),
    tasks: () => ST.fdTasks || [],   // 0.8 EG.17 (energy_PART_2's mount line 2): the parsed 4D tasks cost5d_check prices
    selection: () => (ST.viewer ? [...ST.viewer.selection] : []),
    select: (keys) => { if (!ST.viewer) return; ST.viewer.select(keys.length ? keys : null); afterPick(); if (ST.viewer.selection.size) showProps(ST.viewer.selected); },
    status: (text, isError) => status(text, isError),
    download,
    fileName: () => ST.ifcName,
    afterEdit: () => { ST.propIx = null; afterEdit(); renderQto(); },   // the Quantities panel and Find see the new CadCraft_Tags values
  });
  window.bimcraftTags = ST.tagsUi;   // tests
  // MW.218: Properties to spreadsheet / from spreadsheet, a bar at the top of the Properties panel (props-sheet-ui.js)
  ST.propsSheetUi = mountPropsSheet({
    root,
    editor: () => (ST.mode === 'ifc' ? ST.editor : null),
    model: () => (ST.mode === 'ifc' ? ST.model : null),
    selection: () => (ST.viewer ? [...ST.viewer.selection] : []),
    status: (text, isError) => status(text, isError),
    download,
    fileName: () => ST.ifcName,
    applied: async (guids, elementIds) => {   // redraw (the plan's tags follow the new marks), then select what changed
      ST.propIx = null;
      await rebuild(null);
      ST.tagsUi?.changed();
      const keys = elementIds.map((id) => ST.model.keyBase + id);
      ST.viewer.select(keys.length ? keys : null); afterPick();
      if (keys.length > 1) showMany(); else if (keys.length) await showProps(keys[0]);
    },
  });
  // MW.610: the Table of Find (find-table-ui.js); its edits go through the property sheet's writer
  ST.findTableUi = mountFindTable({
    root,
    models: () => models,   // the other models of the scene: their found elements are listed, gray
    editor: () => (ST.mode === 'ifc' ? ST.editor : null),
    model: () => (ST.mode === 'ifc' ? ST.model : null),
    selection: () => (ST.viewer ? [...ST.viewer.selection] : []),
    select: (keys) => { if (!ST.viewer) return; ST.viewer.select(keys); afterPick(); if (keys.length) { showProps(keys[0]); try { ST.viewer.frameKeys(keys); } catch (e) { /* no 3D view yet */ } } },
    status: (text, isError) => status(text, isError),
    download,
    fileName: () => ST.ifcName,
    t,
    applied: async (guids, elementIds) => { ST.propIx = null; await rebuild(null); ST.tagsUi?.changed(); },
  });
  window.bimcraftFindTable = ST.findTableUi;   // tests
  // 0.8 EG.59 (bim_PART_2; phases-ui.js): existing / demolish / new in the IFC, phase views, the demolition list
  ST.phasesUi = mountPhases({
    root, W: WebIFC,
    editor: () => (ST.mode === 'ifc' ? ST.editor : null),
    model: () => (ST.mode === 'ifc' ? ST.model : null),
    selection: () => (ST.viewer ? [...ST.viewer.selection] : []),
    status: (text, isError) => status(text, isError),
    download,
    fileName: () => ST.ifcName,
    afterEdit: () => { ST.propIx = null; afterEdit(); renderQto(); },
    applyView: (v) => {
      ST.modelUi?.phaseChanged?.();   // 0.14 MW.548: the plan shows the same phase view
      if (!ST.viewer) return;
      if (ST.servicesView?.on()) { ST.servicesView.phase(v); return; }   // MW.1704: the Services view keeps its pale building
      // MW.548: a phase view goes on top of what you have hidden or isolated, and taking it off gives that back
      const vis = ST.viewer.vis, had = ST.phaseVis, mine = had && vis.isolated && (vis.isolated === had.set || (vis.isolated.size === had.set.size && [...vis.isolated].every((k) => had.set.has(k))));
      if (mine) vis.load(had.before);
      ST.phaseVis = null;
      if (!v) { if (!mine && !(had && vis.isolated)) vis.showAll(); } else {   // an isolate made on top of the phase view stays
        const before = vis.toJSON(), on = (k) => !vis.hidden.has(k) && (!vis.isolated || vis.isolated.has(k)), show = v.show.filter(on);
        vis.isolate(show, { ghost: v.pale === true || v.ghost.length > 0 });   // the rest is see-through when something is to be shown ghosted or pale, else hidden
        ST.phaseVis = { set: vis.isolated, before };
      }
      ST.viewer.applyVisibility(); syncVis();
    },
  });
  window.bimcraftPhases = ST.phasesUi;   // tests
  // 0.14 MW.286 (design-options-ui.js): sets of alternatives for part of the model, one option edited at a time
  ST.designOptionsUi = mountDesignOptions({
    viewer: () => ST.viewer,
    root,
    editor: () => (ST.mode === 'ifc' ? ST.editor : null),
    model: () => (ST.mode === 'ifc' ? ST.model : null),
    selection: () => (ST.viewer ? [...ST.viewer.selection] : []),
    select: (keys) => { if (!ST.viewer) return; ST.viewer.select(keys.length ? keys : null); afterPick(); },
    status: (text, isError) => status(text, isError),
    afterEdit: () => { ST.propIx = null; afterEdit(); return rebuild(null); },
    refreshPlan: () => ST.modelUi?.refresh?.(),   // the plan reads which option it shows again
  });
  // 0.8 EG.44 (bim_PART_2; permit-ui.js): the regulation check, the problems, sheets and forms into one zip with the comments a reviewer is likely to make
  const permitUi = mountPermit({ root, editor: () => (ST.mode === 'ifc' ? ST.editor : null), status: (text, isError) => status(text, isError), download, fileName: () => ST.ifcName, afterEdit });   // afterEdit: BK.109, the checklist's choices are edits (Undo, the changes list)
  root.querySelector('[data-eg44-details]')?.addEventListener('toggle', (e) => { if (e.target.open) permitUi?.render(); });
  window.bimcraftPermit = permitUi;   // tests
  const issuesUi = mountIssues({ root, editor: () => (ST.mode === 'ifc' ? ST.editor : null), model: () => ST.model, index, status: (text, isError) => status(text, isError), download, fileName: () => ST.ifcName, afterEdit,
    select: (keys) => { if (!ST.viewer) return; ST.viewer.select(keys.length ? keys : null); afterPick(); if (ST.viewer.selection.size) showProps(ST.viewer.selected); }, selection: () => (ST.viewer ? [...ST.viewer.selection] : []), openSheet: (id) => ST.viewsUi?.openSheet(id),
    ifc: () => ST.ifc, frame: () => ST.refC, sheetsPdf: (ids) => ST.modelUi?.issueSheets?.(ids), grouping: () => ({ groupBy: ST.qtoGroups || ['cls'], sum: ST.qtoSums }), linked: () => models.filter((m) => m.link).map((m) => m.name),   // MW.888: the issue package
    presetSheets: () => { try { const rows = permitUi?.checklist?.forPackage()?.rows || []; const ids = [...new Set(rows.flatMap((r) => (r.by || []).filter((b) => b.kind === 'sheet').map((b) => b.id)))]; return ids.length ? ids : null; } catch (e) { return null; } } });   // 0.10 BK.46: a submission starts from the sheets the permit package's list is linked to
  root.querySelector('[data-issues-details]')?.addEventListener('toggle', (e) => { if (e.target.open) issuesUi?.render(); });
  // 0.10 stages-10 (landed by bim-core-10): Project stages (brief, options against the brief, type links, shop drawings, site instructions), a section after Issues
  {
    const ixGuid = () => { const ix = index(); return ix ? { ix, g: ix.values('guid') } : null; };
    const stKeysOf = (guids) => { const r = ixGuid(); if (!r) return []; const want = new Set(guids), out = []; for (const [id, g] of r.g) if (want.has(g)) out.push(r.ix.keyBase + id); return out; };
    const stGuidsOf = (keys) => { const r = ixGuid(); if (!r) return []; return keys.map((k) => r.g.get(k - r.ix.keyBase)).filter(Boolean); };
    mountStages({ after: root.querySelector('[data-issues-details]'), editor: () => (ST.mode === 'ifc' ? ST.editor : null), status: (text, isError) => status(text, isError), afterEdit,
      selection: () => stGuidsOf(ST.viewer ? [...ST.viewer.selection] : []), select: (g) => { if (!ST.viewer) return; ST.viewer.select(stKeysOf(g)); afterPick(); if (ST.viewer.selection.size) showProps(ST.viewer.selected); }, download, fileName: () => ST.ifcName, WebIFC, IfcModel,
      openNew: (bytes, name) => openIfc(bytes, new File([bytes], name, { type: 'application/x-step' })), templates: async () => (await listTemplates()), template: (id) => getTemplate(id),
      priceRows: () => { try { return ST.mode === 'ifc' && ST.editor ? readCostSettings(new ModelWriter(ST.editor.W, ST.editor.api, ST.editor.mid)).rows : []; } catch (e) { return []; } },
      changes: (id) => issuesUi?.changes?.(id), issues: () => issuesUi?.history?.()?.issues || [],
      modelUi: () => ST.modelUi, dialogRoot: root });   // MW.1750: the room layout window
  }
  window.bimcraftIssueLog = issuesUi;   // tests   // its own name: window.bimcraftIssues is the BCF issues list (0.4), which this assignment had replaced
  // 0.8 EG.1–EG.4 (mep_PART_2; mep-calc-ui.js): pipe, duct, cable and lighting calculations in a right-panel tab; the sizes that fix a problem apply as ONE undo step
  const calcPane = rPanel.querySelector('[data-mepcalc]');
  // the path of one routed cable, drawn over the model until the panel closes (Calculations › Cables › Show path)
  let cablePath = null;
  const clearCablePath = () => {
    const v = ST.viewer, g = cablePath;
    cablePath = null;
    if (typeof window !== 'undefined') window.bimcraftCablePathDrawn = null;
    if (!g) return;
    g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    g.parent?.remove(g);
    v?.render();
  };
  const drawCablePath = (path) => {
    clearCablePath();
    const v = ST.viewer;
    if (!v) return false;
    const at = (p) => new THREE.Vector3(...toWorld(toViewer(coordMatrix(), p)));
    const radius = at([0, 0, 0]).distanceTo(at([1000, 0, 0])) * 0.03;   // 30 mm in the model's scene units
    const material = new THREE.MeshBasicMaterial({ color: 0xff00c8, depthTest: false, transparent: true, toneMapped: false });
    const group = new THREE.Group(), add = (mesh) => { mesh.renderOrder = 40; group.add(mesh); };
    const pts = path.points.map((q) => at(q.p));
    for (let i = 1; i < pts.length; i++) {
      const d = pts[i].clone().sub(pts[i - 1]), len = d.length();
      if (!len) continue;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), material);
      leg.position.copy(pts[i - 1]).addScaledVector(d, 0.5);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      add(leg);
    }
    for (const p of [pts[0], pts[pts.length - 1], ...path.bends.map((b) => at(b.p))]) { const ball = new THREE.Mesh(new THREE.SphereGeometry(radius * 2, 12, 8), material); ball.position.copy(p); add(ball); }
    v.scene.add(group);
    v.render();
    cablePath = group;
    if (typeof window !== 'undefined') window.bimcraftCablePathDrawn = { points: pts.length, meshes: group.children.length };   // test hook
    return true;
  };
  if (calcPane) {
    ST.mepCalcUi = mountMepCalc(calcPane, {
      w: () => { if (!ST.editor || ST.mode !== 'ifc') throw new Error(t('mepc.needs-ifc')); return new ModelWriter(ST.editor.W, ST.editor.api, ST.editor.mid); },
      apply: async (label, op) => { if (!ST.editor || ST.mode !== 'ifc') throw new Error(t('mepc.needs-ifc')); const r = ST.editor.modelChange(op, { label, verb: t('mepc.verb') }); ST.propIx = null; afterEdit(); renderQto(); ST.modelUi?.edited?.(); return r; },
      get problems() { return window.ccProblems; },   // read when used: the Problems module may load after this pane is mounted
      save: (name, text) => download(name, text, 'text/csv'),
      drawPath: drawCablePath,
      clearPath: clearCablePath,
      show: (guids) => ST.designUi?.show(guids),   // a finding's click: pick those elements and frame them
      highlight: (guids) => { ST.designUi?.show(guids); status(t('elc.out.shown', { n: guids.length })); },   // MW.1299: the devices an outage cuts
      unshow: () => { if (!ST.viewer) return; ST.viewer.select(null); afterPick(); clearProps(); },   // MW.1299: the outage's highlight goes with its last tick
      props: () => { if (ST.viewer?.selection?.size === 1) showProps(ST.viewer.selected); },   // MW.1241: a weight row's click also shows the piece's Properties
      stamp: () => (ST.editor ? [ST.editor, ST.editor.changes.length, ST.editor.changes[ST.editor.changes.length - 1]] : []),   // changes when the model does (edit, undo, another file)
      // MW.452: Color by pressure zone: express ids of parts → '#rrggbb' (null = the file's own colours); the plan takes the same colours
      paint: (m) => { if (!ST.viewer) return; if (!m) ST.viewer.setColors(null); else { if (ST.mode !== 'ifc' || !ST.model) return; ST.propIx = null; const ix = index(); ST.viewer.setColors(new Map([...m].map(([id, col]) => [ix.keyBase + id, col]))); } window.dispatchEvent(new Event('bimcraft-look')); },
    });
    window.bimcraftMepCalc = ST.mepCalcUi;   // tests
  }
  // 0.8 EG.13–EG.17 (energy_PART_2's mount line 1; mounted by bim-sim_PART_2): the EnergyPlus, embodied carbon, 5D cost and solar panes in one Energy tab.
  // They read the model's settings when they are made, so they are made when the tab is shown with a model open, and again for the next model.
  const energyPane = rPanel.querySelector('[data-energy]');
  ST.energyFor = null;
  ST.mountEnergy = () => {
    if (!energyPane || ST.mode !== 'ifc' || !ST.editor || !ST.model || (ST.energyFor === ST.model && ST.energyUis)) return;
    const needIfc = () => { if (!ST.editor || ST.mode !== 'ifc') throw new Error(t('mepc.needs-ifc')); };
    const energyApp = {
      w: () => { needIfc(); return new ModelWriter(ST.editor.W, ST.editor.api, ST.editor.mid); },
      ed: () => { needIfc(); return ST.editor; },
      apply: async (label, op) => { needIfc(); const r = ST.editor.modelChange(op, { label, verb: t('energy.verb') }); ST.propIx = null; afterEdit(); renderQto(); return r; },
      problems: window.ccProblems,
      save: (name, text) => download(name, text, /\.json$/i.test(name) ? 'application/json' : /\.idf$/i.test(name) ? 'text/plain' : /\.ifc$/i.test(name) ? 'application/x-step' : 'text/csv'),
      index: () => (ST.mode === 'ifc' && ST.model ? index() : null),
      tasks: () => ST.fdTasks || [],
    };
    const sub = (k) => { const n = energyPane.querySelector('[data-energy-' + k + ']'); n?.replaceChildren(); return n; };
    const one = (fn, k) => { try { return fn(sub(k), energyApp); } catch (err) { console.warn('energy pane ' + k, err); return null; } };
    ST.energyUis = { ep: one(mountEnergyEp, 'ep'), carbon: one(mountCarbon, 'carbon'), cost: one(mountCost5d, 'cost'), pv: one(mountPv, 'pv') };
    ST.energyFor = ST.model;
    window.bimcraftEnergy = ST.energyUis;   // tests
  };
  // 0.8 EG.30 (energy_PART_2 mount line 3; bim_PART_3): the model's embodied carbon and priced cost feed the shell's running totals. A source says
  // nothing (null) until there is a model with elements (carbon) or a price table (cost); the price table carries no currency, so the total says so.
  {
    const feed = () => {
      const T = window.ccTotals;
      if (!T || feed.done) return;
      feed.done = true;
      const wr = () => (ST.editor && ST.mode === 'ifc' && ST.model ? new ModelWriter(ST.editor.W, ST.editor.api, ST.editor.mid) : null);
      // a big model's figure is worked out in slices after it shows (the total waits meanwhile); a small one's at once
      let big = null;   // { model, version, r } of the big model on screen
      const carbonOf = (w) => {
        if (!(ST.model.elements > SLICE_ELEMENTS || ST.model.triangles > 1000000)) return carbonTotal(w);
        const version = fileVersion(w.api, w.mid);   // FX.1315: a write to the file drops a figure half read, and one already worked out
        if (version < 0) return null;   // closed: the next model is on its way
        if (big?.model !== ST.model || big.version !== version) {
          const job = big = { model: ST.model, version, r: null }, alive = () => big === job && ST.model === job.model && ST.mode === 'ifc' && fileVersion(w.api, w.mid) === version;
          carbonTotalAsync(w, { alive }).then(
            (r) => { if (r) { job.r = r; carbon.invalidate(); } else if (big === job && ST.model === job.model && ST.mode === 'ifc') carbon.invalidate(); },   // dropped by a write: read again
            (e) => { if (alive()) { job.error = e; carbon.invalidate(); } });
        }
        if (big.error) throw big.error;
        return big.r;
      };
      const carbon = T.source({ id: 'bim.carbon', measure: 'carbon', label: t('totals.carbon'), read: () => { const w = wr(); if (!w) return null; const r = carbonOf(w); return !r || r.empty ? null : { value: r.kg, note: r.unmatched || r.missing ? t('totals.carbon.left', { n: r.unmatched + r.missing }) : undefined }; } });
      const cost = T.source({ id: 'bim.cost', measure: 'cost', label: t('totals.cost'), read: () => { const w = wr(); if (!w) return null; const cs = costPlan(w), rows = cs.rows; if (!rows.length && !cs.time.length && !cs.fixed.length) return null; const r = costTotal(w, { rows, time: cs.time, fixed: cs.fixed, matched: ST.fdTasks || [], keyBase: index()?.keyBase || 0 }); return { value: r.cost, currency: cs.shownIn, note: (cs.currencyDefaulted ? t('totals.cost.defaultcur', { cur: cs.shownIn }) : '') + (r.unpriced ? ' ' + t('totals.cost.unpriced', { n: r.unpriced }) : '') }; } });
      const time = T.source({ id: 'bim.time', measure: 'time', label: t('totals.time'), read: () => { const h = scheduleHours(ST.fdTasks); return h === null ? null : { value: h, note: t('totals.time.note') }; } });   // the 4D schedule as working time (shell-mount.js scheduleHours)
      ST.bimTotalsInvalidate = () => { big = null; carbon.invalidate(); cost.invalidate(); time.invalidate(); };
    };
    window.ccTotals ? feed() : document.addEventListener('cc-totals-ready', feed, { once: true });
  }
  // 0.8 EG.60 + EG.58 (bim_PART_2; design-ui.js): furnish a room by rules; a room program into massing options, built as levels, walls and slabs
  const designHost = { root, editor: () => (ST.mode === 'ifc' ? ST.editor : null), frameModel: () => ST.analysisUi?.frameModel?.() || null, viewer: () => ST.viewer, place: (p) => toWorld(toViewer(coordMatrix(), p)), status: (text, isError) => status(text, isError), download, fileName: () => ST.ifcName, afterEdit: () => { ST.propIx = null; afterEdit(); renderQto(); } };
  ST.driveHost = { ...designHost, afterEdit: () => { ST.propIx = null; return guard(() => rebuild(null)); } };   // MW.1600: "Keep it here" after driving a vehicle (the moved shape is drawn again)
  const furnishUi = mountFurnish(designHost), programUi = mountProgram(designHost);
  window.bimcraftFitCheck = mountFitCheck({ ...designHost, plan: () => window.bimcraftPlan?.view || null, select: (ids) => { try { const kb = ST.model?.keyBase || 0; ST.viewer?.select([].concat(ids).map((i) => i + kb)); } catch (e) { /* nothing to pick */ } }, problems: window.ccProblems });   // 0.13 MW.64 (tests: window.bimcraftFitCheck)
  mountMassOptions({ ...designHost, programUi, keyBase: () => (ST.mode === 'ifc' && ST.model ? ST.model.keyBase || 0 : 0), afterEdit: () => { ST.propIx = null; return guard(() => rebuild(null)); } });   // 0.10 BK.44: the list under the program's options (mass-options-ui.js)
  mountAppraisal({ ...designHost, programUi });   // 0.14 MW.132: development appraisal from the person's own rates (appraisal-ui.js); never writes the model
  root.querySelector('[data-eg60-details]')?.addEventListener('toggle', (e) => { if (e.target.open) furnishUi?.render(); });
  window.bimcraftFurnish = furnishUi;
  window.bimcraftProgram = programUi;   // tests
  // 0.8 EG.48 (bim-sim_PART_2; people-ui.js): evacuation and arrivals, queues at doors and stairs, a plan that plays the run
  const peopleUi = mountPeople({ ...designHost, problems: window.ccProblems, planAt: (level, at, half) => ST.modelUi?.centerPlan?.(level, at, half, true) });   // MW.1491: an occupancy row goes to its room
  root.querySelector('[data-eg48-details]')?.addEventListener('toggle', (e) => { if (e.target.open) peopleUi?.render(); });
  window.bimcraftPeople = peopleUi;   // tests
  // 0.8 EG.49 (bim-sim_PART_2; acoustics-ui.js): reverberation by band for each room, a target, and listening through a computed impulse response
  const acousticsUi = mountAcoustics({ ...designHost, problems: window.ccProblems });
  root.querySelector('[data-eg49-details]')?.addEventListener('toggle', (e) => { if (e.target.open) acousticsUi?.render(); });
  window.bimcraftAcoustics = acousticsUi;   // tests
  // 0.8 EG.47 (bim-sim_PART_2; hazard-ui.js): a flood through the rooms, wind on the storeys, an earthquake shaking them
  const hazardUi = mountHazard({ ...designHost, problems: window.ccProblems, planAt: (level, at, half) => ST.modelUi?.centerPlan?.(level, at, half, true),
    select: (ids) => { try { const kb = ST.model?.keyBase || 0, keys = ids.map((i) => i + kb); ST.viewer?.select(keys); ST.viewer?.frameKeys(keys); } catch (e) { /* nothing to pick */ } } });   // MW.1515: a row of the map screen picks its opening in 3D and in the plan
  root.querySelector('[data-eg47-details]')?.addEventListener('toggle', (e) => { if (e.target.open) hazardUi?.render(); });
  window.bimcraftHazard = hazardUi;   // tests
  // 0.8 EG.45 (bim-sim_PART_2; lifecycle-ui.js): what wears out over fifty years and when it is replaced
  const lifecycleUi = mountLifecycle(designHost);
  root.querySelector('[data-eg45-details]')?.addEventListener('toggle', (e) => { if (e.target.open) lifecycleUi?.render(); });
  window.bimcraftLifecycle = lifecycleUi;   // tests
  // 0.6 LC.20 (daylight-bim-ui.js): each room's average daylight factor, the sky angle measured in the model
  ST.daylightUi = mountDaylight({
    pane: rPanel.querySelector('[data-daylight]'), W: WebIFC,
    editor: () => (ST.mode === 'ifc' ? ST.editor : null),
    select: (keys) => { if (!ST.viewer) return; ST.viewer.select(keys.length ? keys : null); afterPick(); },
    status: (text, isError) => status(text, isError),
    download,
    fileName: () => ST.ifcName,
    shown: () => !rPanel.querySelector('[data-rpane="daylight"]')?.hidden,
    storeyName: (id) => String((cur()?.model?.storeys || []).find((s) => s.id === id)?.name || ''),
    afterEdit,   // 0.7 LC.20: typed U-values (energy-bim-ui.js) refresh the model like any edit
    // MW.581: the sun-hours map over the model. FX.1105: its points come from the drawn geometry, so they are already in the viewer's own frame after the
    // coordination shift (x, y, z up); only the axes are swapped here. The shift was applied a second time (toViewer), which put the squares a whole
    // shift away: on the ellipse tower (shift -51.8 m) the squares of one room lay over the wing, 52 m off.
    viewer: () => ST.viewer, place: (p) => toWorld([p[0] / 1000, p[2] / 1000, -p[1] / 1000]),
  });
  window.bimcraftDaylight = ST.daylightUi;   // tests
  // 0.6 DF.12 (c): between two BIM programs (interop-view.js) — the section follows the Models section's own `hidden`
  if (ui.modelsSec) window.bimcraftInterop = mountInterop({
    after: ui.modelsSec, W: WebIFC, models: () => models, active: cur,
    manifest: () => ST.bundleUi?.state()?.manifest || null,
    download,
    status,
  });
}
