/* SPDX-License-Identifier: Apache-2.0 */
/**
 * workspace-bimcraft.js — BimCraft's adapter for the shell's workspace layout engine (assets/js/app-workspace.js; 0.7 WS.6; maps
 * docs/apps/app-workspace.md and docs/apps/bimcraft-workspace.md). The engine builds the blocks a layout file names; this file fills
 * them with BimCraft's own things and keeps everything only BimCraft has:
 *
 *   ribbon      Doc's ribbon (workspace/catalog.js), each tool run by Doc's commands (workspace/commands.js) or BimCraft's own
 *               buttons (workspace/engine.js); a selected wall adds the Modify | Walls context tab
 *   toolbox     every Draw tool the build has ([data-mtool]), in groups; each clicks the app's own button (Draw on, a plan first)
 *   slots       level (level + plan kind), document (the Draw bar's right side), layout (plan / split / 3D), units, and for the view
 *               bar scale, detail, view range, fit
 *   palettes    properties (view properties, the element's Properties, a new wall's defaults), browser (the Project Browser),
 *               panel (the host panel's own content: the Model palette on the left, the right panel's tabs on the right); the
 *               toolbox layout puts the browser on the right as its navigator (WS.19): a click there opens the view, as in classic
 *   fields      the picked element's main fields for the toolbox layout's info box (WS.20): the first labelled controls of its Properties
 *   views       each level's floor plan and {3D}; 'open' tabs keep a camera per plan (Doc's), 'all' tabs pick the Draw bar's level
 *   walls       Doc's wall placement and type editing (workspace/walls.js), only where the layout has a ribbon
 *
 *   createBimcraftWorkspace(host) → { adapter, api }   host = { root, modelUi, views, commands, props, current, status, statusEl }
 *   api: what bimcraft.js and Doc's commands call (refresh, opened, picked, propertiesChanged, stageChanged, state, activatePlan,
 *        activate3d, openRange, setSettings, fit, selectTool, startWall, editType, editStructure, cancelWall, active, inspect)
 */
import { catalog } from './workspace/catalog.js';
import { availability } from './workspace/availability.js';
import { ENGINE, engineRun } from './workspace/engine.js';
import { noModel, startBuilding } from './start-building.js';   // 2026-12-12 (owner): a drawing tool with nothing open starts a building first
import { node, icon, button } from './workspace/dom.js';
import { fmtLen } from './model-units.js';
import { scalesFor } from './res-sheets.js';
import { mountWallWorkflow, INSTANCE_WALL_FIELDS } from './workspace/walls.js';
import { fieldsIn } from 'cc-workspace';
import { createViewports } from './viewports-bimcraft.js';   // 0.12 FX.306
import { COMMANDS } from './input-bimcraft.js';   // ORS4 menu: the File, Edit and View tools are the registry's commands

// FX.750: every registry command the curated ribbon / toolbox has no tool of its own for sits under the arrow (ribbon) or More button
// (toolbox, tool rows, tool palettes) of its own family. The ids are the input registry's; the adapter runs them through ccInput.
const WALL_DRAW = ['wall.rect', 'wall.rectrot', 'wall.polygon', 'wall.arccentre', 'wall.arctangent', 'wall.pick', 'wall.trace', 'wall.circle', 'wall.ellipse', 'wall.curve'];
const WALL_EDIT = ['wall.split', 'wall.delsegment', 'wall.connect', 'wall.boxstretch', 'wall.alignlock', 'wall.joinstyle', 'wall.disallow', 'wall.layerpriority', 'join.join', 'join.unjoin', 'join.switch', 'wall.swaptype', 'wall.attach', 'wall.profile', 'wall.slant'];
// 2026-12-12 (owner: "there should be a rotate icon tool"): registry commands shown as buttons in a group, beside the catalog's own (stacks of up to three)
const RIBBON_ADD = {
  'architecture/select': [['modify.move', 'modify.rotate', 'modify.mirror']],
  'view/create': [['view.walk']],   // GH.3 (bimcraft#25, owner's OK): Walk was only in the group's list
  'view/graphics': [['view.dims']],   // FX.1062: the plan's Dimensions switch (same one as the plan bar's button and Settings > Walls); the plan bar is hidden in PRO-cad1
};
const RIBBON_MORE = {
  'architecture/select': ['model.select', 'model.draw'],
  'architecture/build': [...WALL_DRAW, 'model.niche', 'model.cutter', 'model.solid', 'model.family', 'model.floorbyoutline', 'model.ceilingbyoutline', 'build.roofplane', 'build.countertop'],
  'architecture/circulation': ['build.stairsketch', 'build.railing'],
  'architecture/datum': ['model.levels'],
  'architecture/work-plane': ['workplane.show', 'workplane.viewer'],
  'structure/structure': ['model.beam', 'model.footing'],
  'systems/electrical': ['build.electrical'],
  'systems/plumbing-and-piping': ['mep.valve', 'mep.weld'],
  'systems/hvac': ['mep.equipment', 'mep.catalog'],
  'insert/import': ['model.picture', 'model.traceref'],
  'insert/load-from-library': ['build.symbols', 'build.symbollink', 'library.equipment', 'library.updates', 'library.credits'],
  'insert/project-libraries': ['build.panels'],
  'annotate/dimension': ['wall.refdimension'],
  'annotate/detail': ['draft.line', 'draft.arc', 'draft.circle', 'draft.polyline', 'draft.guide', 'draft.rectangle', 'draft.hatch', 'draft.mask', 'draft.copytoview', 'draft.newview', 'draft.insertviews', 'model.hatch'],
  'massing-and-site/model-site': ['build.pad', 'build.paving', 'site.outline', 'site.buildingline', 'site.servitude'],
  'view/graphics': ['vis.hide', 'vis.isolate', 'vis.ghost', 'vis.all', 'view.edges', 'view.spaces', 'view.secbox', 'view.dims', 'view.cloud', 'view.maps', 'tools.paint', 'model.pens'],
  'view/create': ['view.plan', 'view.split', 'view.3d', 'view.top', 'view.front', 'view.side', 'view.planfit', 'view.walk', 'view.views', 'view.render', 'build.section'],
  'view/windows': ['view.live', 'view.livewindow', 'view.vr'],
  'manage/inquiry': ['tools.measure', 'tools.pmeasure'],
  'manage/project-resources': ['model.classification', 'model.typepacks'],
  'analyze/structural': ['tools.appraisal'],   // 0.14 MW.132 development appraisal
  'quantification/quantities': ['tools.takeoff', 'tools.fee-time'],   // 0.13 MW.115 time against the fee
  'collaborate/coordinate': ['tools.handoff', 'tools.part-link'],
  'modify/select': ['edit.select-all', 'edit.select-none'],
  'modify/clipboard': ['edit.cut', 'edit.paste', 'edit.paste-in-place', 'edit.duplicate', 'edit.create-similar', 'edit.match-props', 'edit.copy-levels', 'edit.paste-levels', 'edit.insert-model'],   // 0.13 MW.45 create similar; 0.14 MW.244
  'modify/modify': ['modify.trim', 'modify.corner', 'modify.distribute', 'modify.unpin', 'modify.unpinall'],
  'modify/geometry': WALL_EDIT,
  'modify-walls/geometry': WALL_EDIT,
};
const TOOLBOX_MORE = {
  design: ['model.select', 'model.draw', ...WALL_DRAW, ...WALL_EDIT, 'model.niche', 'model.cutter', 'model.solid', 'model.family', 'model.floorbyoutline', 'model.ceilingbyoutline', 'model.beam', 'model.footing', 'build.roofplane', 'build.countertop', 'build.stairsketch', 'build.railing'],
  systems: ['build.electrical', 'mep.valve', 'mep.weld', 'mep.equipment', 'mep.catalog'],
  site: ['build.pad', 'build.paving', 'site.outline', 'site.buildingline', 'site.servitude'],
  document: ['build.section', 'draft.line', 'draft.arc', 'draft.circle', 'draft.polyline', 'draft.guide', 'draft.rectangle', 'draft.hatch', 'draft.mask', 'draft.copytoview', 'draft.newview', 'draft.insertviews', 'model.hatch', 'wall.refdimension', 'model.pens', 'model.traceref', 'model.picture', 'model.levels', 'model.classification', 'model.typepacks', 'build.symbols', 'build.symbollink', 'build.panels', 'workplane.show', 'workplane.viewer'],
  modify: ['modify.trim', 'modify.corner', 'modify.distribute', 'modify.unpin', 'modify.unpinall'],
  edit: ['edit.paste-in-place', 'edit.duplicate', 'edit.create-similar', 'edit.match-props', 'edit.copy-levels', 'edit.paste-levels', 'edit.insert-model', 'edit.select-all', 'edit.select-none'],
  view: ['view.plan', 'view.split', 'view.3d', 'view.front', 'view.side', 'view.planfit', 'view.dims', 'view.edges', 'view.spaces', 'view.secbox', 'view.walk', 'view.views', 'view.render', 'view.live', 'view.livewindow', 'view.vr', 'vis.hide', 'vis.isolate', 'vis.ghost', 'vis.all', 'view.cloud', 'view.maps'],
  tools: ['tools.takeoff', 'tools.fee-time', 'tools.appraisal', 'tools.paint', 'tools.measure', 'tools.pmeasure', 'tools.handoff', 'tools.part-link'],
  library: ['library.equipment', 'library.updates', 'library.credits'],
};

const GROUPS = [
  ['design', ['select', 'wall', 'door', 'window', 'column', 'floor', 'ceiling', 'roof', 'roofplane', 'stair', 'railing', 'ramp', 'family', 'countertop', 'dormer', 'foundation', 'framing']],
  ['systems', ['pipe', 'duct', 'valve', 'equip', 'electrical', 'weld']],
  ['site', ['terrain', 'pad', 'paving', 'site']],
  ['document', ['section', 'callout', 'grid', 'scopebox', 'planregion', 'dline', 'darc', 'dspline', 'dcircle', 'dpoly', 'drect', 'dhatch', 'dinsul', 'drepeat']],
  ['modify', ['trim', 'corner']],
];

export function createBimcraftWorkspace({ root, modelUi, views, commands, props, current, status, statusEl }) {
  const stage = root.querySelector('.bc-stage');
  let engine = null, ctx = null, frame = 0;
  const soon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; engine?.refresh(); }); };
  const A = modelUi.extend({ refresh: soon, settled: soon, toolChanged: soon });
  // FX.1062: the ribbon's Dimensions button is lit from the plan's own switch; Settings > Walls and the plan bar's button change it without a refresh, so watch it
  { const dimsBtn = root.querySelector('[data-model-dims]'); if (dimsBtn) new MutationObserver(soon).observe(dimsBtn, { attributes: true, attributeFilter: ['aria-pressed'] }); }
  const T = (k, v) => A.t(k, v);
  const docked = () => !!engine?.has('ribbon');   // Doc's command layer (ribbon, walls, keys) is on
  const mode = () => ctx?.block('viewtabs')?.mode || null;
  // 0.11 FX.434: a layout with open view tabs keeps the document's views (token, levels, the first {3D} tab) whether or not it has
  // palettes: Drafting has open tabs and a ribbon but no palettes, and opened with "No view is open" (documentToken never set)
  const tracks = (c = ctx) => !!c && (c.has('palettes') || c.block('viewtabs')?.mode === 'open');

  // ---- the document and the views ----
  let documentToken = null, browserView = null, propertyMode = 'view', lastView = null, viewPropsSig = '';
  const cameras = new Map();
  let inGo = false, comingBack = false, told = null;   // comingBack: a project tab is getting its view back (openView below); told: the model the layout's open view tabs are for
  const planView = (l) => ({ id: 'plan:' + l.guid, kind: 'plan', levelId: l.id, guid: l.guid, name: l.name, icon: 'bi-square' });
  const threeView = () => ({ id: '3d:default', kind: '3d', name: mode() === 'all' ? T('tbx.tab.3d') : T('ws.view3d'), icon: 'bi-box' });
  const levels = () => (current().editor && (current().editor === documentToken || !docked()) ? A.S.data?.levels || [] : []);
  // 0.13 BV.2: with open view tabs every view of the building has a tab of its own: each floor plan, each ceiling plan, each elevation and section, the 3D view
  const rcpView = (l) => ({ id: 'rcp:' + l.guid, kind: 'rcp', levelId: l.id, guid: l.guid, name: T('ws.view.rcp', { name: l.name }), icon: 'bi-grid-3x3' });
  const elevView = (e) => ({ id: e.key, kind: e.kind, key: e.key, name: e.name, icon: e.kind === 'section' ? 'bi-slash-square' : 'bi-house' });
  const listViews = () => {
    if (!current().editor) return [];
    const ls = levels();
    if (mode() !== 'open') return [...ls.map(planView), threeView()];   // 'all' tabs mirror the Draw bar: plans and 3D
    let ev = [];
    try { ev = ls.length ? views.elevationViews() : []; } catch (e) { ev = []; }
    return [...ls.map(planView), ...ls.map(rcpView), ...ev.map(elevView), threeView()];
  };
  const viewOf = (id) => listViews().find((v) => v.id === id) || null;
  const drawOn = () => root.querySelector('[data-model-toggle]')?.getAttribute('aria-pressed') === 'true';
  function needDraw() { if (current().editor && !drawOn()) root.querySelector('[data-model-toggle]')?.click(); }
  function rememberCamera() {
    const v = viewOf(lastView), pv = A.pv();
    if ((v?.kind === 'plan' || v?.kind === 'rcp') && pv && !A.ask('elevationKey')) cameras.set(v.id, { cx: pv.cx, cy: pv.cy, turn: pv.turn, scale: pv.scale, fitted: pv.fitted });
  }
  function go(id, how) {
    const v = viewOf(id); if (!v || !current().editor || (snapshot().busy && !comingBack)) return;
    if (how === 'open') {   // Doc's: a tab per opened view, each plan keeps its camera
      rememberCamera(); lastView = id; browserView = v; propertyMode = 'view';
      A.setTool('select');
      inGo = true;
      try {
        if (v.kind === 'elevation' || v.kind === 'section') {   // 0.13 BV.2: a view of its own in the plan pane, edited there (elev-edit-ui.js)
          if (A.ask('elevationKey') !== v.key) { A.activateWorkspaceView(A.S.level ?? levels()[0]?.id ?? null); A.ask('elevationOpen', v.key); }
        } else A.activateWorkspaceView(v.kind === 'plan' || v.kind === 'rcp' ? v.levelId : null, cameras.get(v.id), v.kind === 'rcp' ? 'rcp' : 'plan');
      } finally { inGo = false; }
      views.render();
    } else {   // a tab for every view: the Draw bar's own level and plan / 3D buttons
      if (v.kind === '3d') { needDraw(); root.querySelector('[data-model-layout="3d"]')?.click(); }
      else {
        needDraw();
        const sel = root.querySelector('[data-model-level]');
        if (sel && sel.value !== String(v.levelId)) { sel.value = String(v.levelId); sel.dispatchEvent(new Event('change', { bubbles: true })); }
        if (A.S.layout === '3d') root.querySelector('[data-model-layout="plan"]')?.click();
      }
    }
    soon();
  }
  function currentAll() {
    if (!current().editor) return null;
    if (!drawOn() || A.S.layout === '3d') return '3d:default';
    const l = (A.S.data?.levels || []).find((x) => x.id === A.S.level);
    return l ? 'plan:' + l.guid : '3d:default';
  }
  function snapshot() {
    const c = current(), view = engine?.view() || null;
    return { ...c, document: c.editor, busy: c.busy || !!A.S.busy || !!A.S.reloading, levels: levels(), view,
      settings: view?.kind === 'plan' ? views.workspaceSettings() : null, live: docked(), wall: walls.metadata() };
  }

  // ---- palettes (the ribbon layout's Properties and Project Browser) ----
  const elementProps = node('div', { className: 'ws-element-props' });
  const placementProps = node('div', { className: 'ws-placement-props', 'data-ws-placement-props': '', hidden: true });
  const viewProps = node('div', { className: 'ws-view-props' });
  // MW.86 (owner 2026-12-04): placing a door or window, Properties shows the next one's clickable picture (the options bar keeps a thumbnail)
  const openingProps = node('div', { className: 'ws-opening-props', 'data-ws-opening-props': '', hidden: true });
  const openingPics = {};
  function renderOpeningProps(kind) {
    if (openingProps.dataset.kind === kind) return;
    openingProps.dataset.kind = kind;
    if (!openingPics[kind]) openingPics[kind] = A.openingPictureFor(kind, 'props');
    openingPics[kind].refresh();
    openingProps.replaceChildren(node('h3', { className: 'bc-h' }, T('ws.props.opening.head')), openingPics[kind].root, node('p', { className: 'ws-note' }, T('ws.props.opening.note')));
  }
  const propHeading = node('span', {}, T('ws.props'));
  const unitsSlot = node('div', { className: 'ws-props-units', 'data-ws-units-slot': '' });
  const propsBody = node('div', { className: 'ws-props-body' }, viewProps, elementProps, placementProps, openingProps);
  const optionsExtra = node('div', { className: 'ws-bc-options' });
  const propsHome = document.createComment('workspace: Properties home');   // i18n-ignore: a comment node
  props.before(propsHome);
  const walls = mountWallWorkflow({ root, A, commands, defaults: placementProps, unitsHost: unitsSlot, options: optionsExtra, status });
  const browserEl = () => root.querySelector('[data-pb-sec]');

  // ---- the view bar's controls ----
  function settingsSelect(key) {
    const select = node('select', { 'data-ws-setting': key, 'aria-label': key === 'detail' ? T('ws.detail.level') : T('ws.scale.view') }); select.className = 'field-cc';
    const choices = key === 'detail' ? [['coarse', T('ws.detail.coarse')], ['medium', T('ws.detail.medium')], ['fine', T('ws.detail.fine')]] : [[0, A.t('model.pv.scale.fit')], ...scalesFor(A.units()).map((x) => [x.ratio, x.label])];
    for (const [value, text] of choices) select.append(node('option', { value }, text));
    if (key === 'scale') select.dataset.wsScaleUnits = A.units();
    return select;
  }
  function syncSelect(select, value) {
    if (document.activeElement === select) return;
    if (select.dataset.wsSetting === 'scale' && select.dataset.wsScaleUnits !== A.units()) { const fresh = settingsSelect('scale'); select.replaceChildren(...fresh.options); select.dataset.wsScaleUnits = A.units(); }
    if (![...select.options].some((o) => o.value === String(value))) select.append(node('option', { value }, '1 : ' + value));
    select.value = String(value);
  }
  const detailSelect = settingsSelect('detail'), scaleSelect = settingsSelect('scale');
  // any layout's scale and detail controls (the ribbon layout's view bar, the toolbox layout's quick bar) change the open plan through Doc's commands
  root.addEventListener('change', (e) => { const key = e.target.dataset?.wsSetting; if (key && engine?.layout) commands.execute(key, key === 'scale' ? Number(e.target.value) : e.target.value); });
  const scaleLabel = node('label', {}, T('ws.scale') + ' ', scaleSelect), detailLabel = node('label', {}, T('ws.detail') + ' ', detailSelect);

  // ---- the toolbox ----
  const src = (key) => root.querySelector('[data-modelbar] [data-mtool="' + key + '"], [data-mtool="' + key + '"]');
  const labelOf = (b) => (b?.querySelector('span:not(.visually-hidden)')?.textContent || b?.title || '').trim();
  const known = new Set(GROUPS.flatMap(([, keys]) => keys));
  // ORS4 menu (owner 2026-11-27): File, Edit and View come first in the toolbox, the tool rows and the tool sets. Their tools are the input
  // registry's own commands (ids with a dot; BimCraft's tool keys have none), so they run, grey and name themselves as the menus do.
  const FIRST = [['file', ['file.new', 'file.open', 'file.save']], ['edit', ['edit.undo', 'edit.redo', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.delete']],
    ['view', ['view.fit', 'view.top', 'view.plan', 'view.split', 'view.3d']]];
  // from the registry module, not window.ccInput: the engine checks a layout's tool ids at mount, before the registry has booted
  const regCmd = (id) => (String(id).includes('.') ? COMMANDS.find((c) => c.id === id) || null : null);
  const regEl = (c) => (c.sel ? root.querySelector(c.sel) || document.querySelector(c.sel) : null);

  // ---- Doc's ribbon on BimCraft's tools ----
  const works = (id) => commands.ids.includes(id) || !!ENGINE[id];
  // 0.10 BK.175: the Duncan layout's tool rows list every Draw tool of the build (nothing removed, only arranged), as the toolbox layout does. A tool with a
  // command of its own keeps running through it; one without (Grid, Column, Ramp, Trim, Pipe, Duct and the rest of the Draw bar) is the Draw bar's own button.
  /** The tool's own start (what run did before it could start a building): the ribbon's draw tools, the toolbox buttons, the wall and the engine's mapped tools. */
  const dispatch = async (id, block) => {
    if (viaBar(id, block)) {
      needDraw();
      if (A.S.layout === '3d') root.querySelector('[data-model-layout="plan"]')?.click();
      const s = src(id); if (!s) return;
      s.closest('details:not([open])')?.setAttribute('open', '');
      s.click();
      s.closest('details.bc-mb-more')?.removeAttribute('open');
      return;
    }
    if (commands.ids.includes(id)) return commands.execute(id);
    if (ENGINE[id]) return engineRun(root, ENGINE[id], { activatePlan: () => api.activatePlan(), showModel: () => ctx?.palette('panel'), state: snapshot });
  };
  const settling = () => { const s = snapshot(); return !!s.busy && !s.placing; };   // the model is still being made or updated (not a wall being placed)
  const placement = (id) => id === 'wall' || !!ENGINE[id]?.tool;   // the drawing tools of the ribbon
  const viaBar = (id, block) => block === 'toolbox' || (block === 'toolrows' && !works(id) && !!src(id));
  const ribbon = () => catalog.ribbon.map((r) => ({ tab: r.tab, label: T('ws.tab.' + r.tab), context: !!r.context,
    groups: r.groups.map((g) => ({ id: g.group, label: T('ws.grp.' + g.group), large: g.large, stacks: [...g.stacks, ...(RIBBON_ADD[r.tab + '/' + g.group] || [])], more: RIBBON_MORE[r.tab + '/' + g.group] || [] })) }));   // FX.750: more = the group's arrow
  const isWall = () => snapshot().selection.length === 1 && !!props.querySelector('[data-mp-height]');

  const vp3 = createViewports({ stage, getView: () => current().viewer, getCanvas: () => current().viewer?.canvas.parentElement || null, t: T });
  window.bimcraftViewports = vp3;   // tests: layout, views (1 or 4), active
  const adapter = {
    app: 'bimcraft', root, stage, panels: { left: root.querySelector('.bc-left'), right: root.querySelector('.bc-right') }, status: statusEl,
    t: T, say: status, actions: ['open', 'save', 'undo', 'redo', 'select', 'clear', 'fit'],
    hide: ['[data-modelbar]', '[data-model-hint]'],   // 0.10 BT.11: the plan / 3D divider stays (model-ui.js shows it only while the two are side by side: Tile Views)
    viewports: vp3,   // 0.12 FX.306: the Multi-view style's four views of the model (viewports-bimcraft.js)
    fill: ':is(.bc-canvas, .bc-plan, .bc-dwg)', flow: ':is(.bc-card, .bc-empty)',   // i18n-ignore: selectors
    state() {
      const c = current(), s = snapshot();
      const other = c.mode === 'dwg' || !!root.querySelector('.bc-stage > [data-rvt]:not([hidden]), .bc-stage > [data-folder]:not([hidden])');
      const tool = A.S.tool || 'select';
      return { document: c.editor, name: other ? c.name || '' : c.name || T('ws.noifc'), dirty: s.dirty, fromOther: !!c.fromOther, busy: s.busy, selection: s.selection || [], other,
        tool, toolLabel: tool !== 'select' ? labelOf(src(tool)) || T('tbx.ig.tool') : '',
        // 0.11 UI.25: into ccState. kinds = IFC classes without "Ifc", lower case (wall, door, slab …); mode = plan | 3d | dwg (or other: a Revit file, a folder)
        kinds: c.kindsOf ? c.kindsOf(s.selection || []) : undefined, mode: c.mode === 'dwg' ? 'dwg' : other ? 'other' : !c.editor ? '' : drawOn() && A.S.layout !== '3d' ? 'plan' : '3d' };
    },
    // 0.11 UI.25: ccState.select / reveal / highlight (a Problems line, a schedule row, a test): the viewer's own pick, reveal also frames it
    select: (ids) => !!current().pick?.(window.ccState?.refs(ids) || [], false),
    reveal: (ids) => !!current().pick?.(window.ccState?.refs(ids) || [], true),
    highlight: (ids) => !!current().pick?.(window.ccState?.refs(ids) || [], false),
    endTool() { if (A.S.tool && A.S.tool !== 'select') A.setTool('select'); },
    rowsMore: true,   // FX.750: tool rows add a group's `more` list to the group's More button
    ribbon, contextTab: () => (docked() && isWall() ? 'modify-walls' : null),
    toolbox: () => {
      const extra = [...new Set([...root.querySelectorAll('[data-modelbar] [data-mtool]')].map((b) => b.dataset.mtool))].filter((k) => !known.has(k));
      const first = FIRST.map(([g, ids]) => [g, ids.filter((id) => regCmd(id))]);   // ORS4 menu
      // FX.750: the registry commands with no tool of their own go under their family's More button (tool columns, tool rows, tool palettes)
      const more = (g) => (g === 'file' ? COMMANDS.filter((c) => c.id.startsWith('file.') && !c.keyOnly && !FIRST[0][1].includes(c.id)).map((c) => c.id) : TOOLBOX_MORE[g] || []).filter(regCmd);
      return [...first.map(([g, t]) => [g, t]), ...GROUPS, ['tools', more('tools')], ['library', more('library')], ['more', extra]].map(([g, tools]) => ({ id: g, label: T('tbx.grp.' + g), tools, ...(more(g).length && !['tools', 'library'].includes(g) ? { more: more(g) } : {}) }));
    },
    source: (id) => (regCmd(id) ? regEl(regCmd(id)) : src(id) || null),   // 0.10 BK.33: the Draw bar's own button behind a layout tool (two-stage tooltips read its command)
    tool(id, block) {
      const rc = regCmd(id);
      if (rc) return { label: T(rc.label), icon: rc.icon || 'bi-dot', built: !!regEl(rc) };
      if (viaBar(id, block)) { const s = src(id); return { label: labelOf(s) || id, icon: s?.querySelector('i.bi')?.className.replace(/^bi\s+/, '') || 'bi-square', built: !!s }; }
      const t = catalog.tools[id] || { icon: id === 'fit' ? 'eye' : 'pointer' };
      return { label: T('ws.tool.' + id), icon: icon(t.icon), built: works(id) || ['fit', 'clear'].includes(id) };
    },
    can(id, block) {
      if (!regCmd(id) && placement(id) && (noModel(root) || settling())) return { enabled: true, reason: '' };   // draw immediately: picking it opens the New building dialog; picked while the model settles, it waits (run)
      const loading = !current().editor && settling();   // a file is being read, or a project tab is coming forward (model-tabs-ui.js): there is nothing to open, a refused tool says to wait
      if (regCmd(id)) { if (!window.ccInput) return { enabled: false, reason: T('ws.why.off') }; const why = window.ccInput.why(id); return { enabled: !why, reason: why && loading ? T('ws.why.busy') : why }; }
      if (viaBar(id, block)) {
        const s = src(id), ifc = !!current().editor;
        if (!ifc) return { enabled: false, reason: T(loading ? 'ws.why.busy' : 'tbx.why.ifc') };
        const off = !s || s.disabled || s.getAttribute('aria-disabled') === 'true';
        return { enabled: !off, reason: off ? s?.title || T('ws.why.off') : '' };
      }
      return availability(id, commands, snapshot(), { root, t: T });
    },
    async run(id, block) {
      if (regCmd(id)) return window.ccInput?.run(id);
      let started = false;
      if (placement(id) && noModel(root)) {
        const why = await startBuilding(root, T); if (why) return;   // Cancel in the dialog: nothing was started, nothing to say
        started = true;
      } else if (placement(id) && settling()) started = true;   // owner 2026-12-12 ("had to click the tool twice"): picked while the model is still settling: wait, then start
      if (started) {
        // the new building is still being made ("Updating the model..."): go on into the tool once the engine says it can run
        for (let i = 0; i < 200 && (snapshot().busy || !snapshot().document || !availability(id, commands, snapshot(), { root, t: T }).enabled); i++) await new Promise((r) => setTimeout(r, 100));
        await new Promise((r) => setTimeout(r, 300));
      }
      const r = await dispatch(id, block);
      // owner 2026-12-12 ("I have to go click the icon again"): a new building ends its own set-up on Select, which can land after the tool started: start the tool
      // again until it is the one running (a few tries, then give up quietly)
      if (started) {
        const want = id === 'wall' ? 'wall' : ENGINE[id]?.tool, on = () => A.S.tool === want || (id === 'wall' && walls.metadata().placing);
        for (let i = 0; i < 5; i++) { await new Promise((r2) => setTimeout(r2, 500)); if (on()) break; await dispatch(id, block); }
      }
      return r;
    },
    pressed: (id, block) => (regCmd(id) ? regEl(regCmd(id))?.getAttribute('aria-pressed') === 'true' : viaBar(id, block) && ((src(id)?.getAttribute('aria-pressed') === 'true' && drawOn()) || (id === 'wall' && (A.S.tool === 'wall' || !!walls.metadata().placing)))),   // FX.1170: the Wall tool shows pressed in the Simple column while it is the running tool
    options(s) {
      if (s.other) return { title: T('ws.modify'), text: T('ws.opt.other') };
      const w = walls.metadata(), wallCtx = isWall(), toolOn = A.S.tool && A.S.tool !== 'select' && A.S.tool !== 'wall';
      return { title: w.placing ? T('ws.modify.wall.place') : toolOn ? T('ws.modify.tool') : wallCtx ? T('ws.modify.walls') : T('ws.modify'),
        text: s.busy ? T('ws.opt.busy') : w.placing ? T('ws.opt.wall.place') : toolOn ? '' : wallCtx ? T('ws.opt.wall') : s.document ? T('ws.opt.select') : T('ws.opt.open'),
        cls: [wallCtx ? 'ws-wall-options' : '', w.placing ? 'ws-placing' : ''].filter(Boolean).join(' ') };
    },
    optionsExtra: () => optionsExtra,
    toolOptions(block) {
      const tool = A.S.tool;
      if (!tool || tool === 'select') return null;
      // the options bar is above <main> (outside root) once the row is there: look in the whole page
      if (block === 'options') return tool === 'wall' ? null : document.querySelector('[data-modelbar] [data-mopts="' + tool + '"], [data-ws-tool-options] [data-mopts="' + tool + '"]');
      return document.querySelector('[data-mopts="' + tool + '"]');
    },
    showProperties: () => { if (ctx?.block('palettes')?.lower?.includes('properties')) ctx.palette('properties'); else root.querySelector('[data-rtab="props"]')?.click(); },
    fields: () => fieldsIn(props.querySelector('[data-model-props]') || props),
    slots: {
      level: { label: T('tbx.ig.level'), nodes: () => [root.querySelector('[data-model-level]')?.closest('label'), root.querySelector('[data-model-viewkind]')?.closest('label')].filter(Boolean) },
      document: { label: T('tbx.ig.document'), nodes: () => [root.querySelector('[data-modelbar] .bc-mb-right')].filter(Boolean) },
      layout: { label: '', nodes: () => [root.querySelector('[data-model-layout-group]')].filter(Boolean) },
      units: { label: '', nodes: () => [root.querySelector('.bc-global-units')].filter(Boolean) },
      scale: { label: T('ws.scale'), nodes: () => [scaleLabel] },
      detail: { label: T('ws.detail'), nodes: () => [detailLabel] },
      range: { label: T('ws.tool.range'), nodes: (c) => [c.tool('range', 'viewbar', true)] },
      fit: { label: T('ws.tool.fit'), nodes: (c) => [c.tool('fit', 'viewbar', true)] },
    },
    palettes: {
      properties: { label: T('ws.props'), title: propHeading, actions: [button(T('ws.props.view'), { 'data-ws-view-props': '' })], body: () => propsBody, foot: unitsSlot },
      browser: { label: T('ws.browser'), hint: T('ws.browser.hint'), body: () => browserEl() },
      panel: { label: T('ws.model') },   // in the right panel (the toolbox layout) the shell names it "More panels"
    },
    views: {
      list: listViews, token: () => (told = documentToken), initial: () => '3d:default',
      current: () => (mode() === 'open' ? lastView : currentAll()),
      go: (id, how) => go(id, how),
      empty: (c) => c.tool('three', 'viewbar'),
    },
    toolbar: () => stage.querySelector(':scope > [data-toolbar]') || root.querySelector('[data-toolbar]'),
    escape() {   // Doc's keys turn Esc into "clear the selection": with his ribbon on, Esc first ends a running Draw tool, as in classic
      // FX.774: not only with the ribbon (docked()): a layout with palettes but no ribbon (PRO-cad3) has the engine on (main.ws-active), which switches the app's own classic Esc off (model-ui.js), so nothing ended a running Draw tool there
      if ((!docked() && !engine?.has('palettes')) || !A.S.tool || A.S.tool === 'select' || (A.S.tool === 'wall' && engine?.has('ribbon'))) return false;   // MW.436: Doc's ribbon ends its own Wall tool; Rail, Focus and Duncan have no ribbon, so Esc ends it here
      A.workspaceCancel(false); return true;
    },
    entered(c) {
      ctx = c;
      if (c.has('palettes')) {
        elementProps.append(props);
        if (c.has('ribbon')) walls.setActive(true);   // Doc's wall placement belongs to his ribbon; the toolbox layout keeps the app's own Wall tool
        // the right panel's Properties tab is the Properties palette now: show another of its tabs
        if (root.querySelector('.bc-right [data-rtab="props"]')?.getAttribute('aria-selected') === 'true') root.querySelector('.bc-right [data-rtab]:not([data-rtab="props"]):not([hidden])')?.click();
        opened();
      } else if (tracks(c)) opened();
      if (c.has('toolbox') && current().editor) needDraw();
    },
    leaving(c) {
      if (c.has('palettes')) {
        walls.setActive(false); rememberCamera(); propsHome.after(props); restoreBrowser();
      }
    },
    left(c) { if (c.was && root.querySelector('.bc-right [data-rtab="props"]')) root.querySelector('.bc-right [data-rtab="props"]').click(); ctx = null; },
    resized() { current().viewer?.resize(); A.pv()?.resize(); },
    refresh(c) {
      root.classList.toggle('tbx-noifc', c.has('toolbox') && !current().editor);
      if (!tracks(c)) return;
      if (documentToken !== current().editor && !adapter.state().other) { opened(); return; }
      if (!c.has('palettes')) return;
      const s = snapshot();
      decorateBrowser();
      const opening = !adapter.state().other && (A.S.tool === 'door' || A.S.tool === 'window') && !(propertyMode === 'element' && s.selection.length) ? A.S.tool : null;
      elementProps.hidden = s.wall.placing || !!opening || propertyMode !== 'element' || !s.selection.length;
      viewProps.hidden = s.wall.placing || !!opening || !elementProps.hidden;
      openingProps.hidden = !opening;
      if (opening) renderOpeningProps(opening); else delete openingProps.dataset.kind;
      if (adapter.state().other) { elementProps.hidden = false; viewProps.hidden = true; }
      propHeading.textContent = adapter.state().other ? T('ws.props') : s.wall.placing ? T('ws.props.newwall') : opening ? T('ws.props.new' + opening) : viewProps.hidden ? T('ws.props.element') : T('ws.props.viewh');
      if (!viewProps.hidden) renderViewProperties();
      syncSelect(detailSelect, s.settings?.detail || 'coarse'); syncSelect(scaleSelect, s.settings?.scale || 0);
      for (const sel of [detailSelect, scaleSelect, ...viewProps.querySelectorAll('[data-ws-setting]')]) {
        const a = commands.describe(sel.dataset.wsSetting);
        sel.disabled = !a.enabled; sel.parentElement.title = a.reason; sel.parentElement.setAttribute('tabindex', a.enabled ? '-1' : '0'); sel.parentElement.dataset.wsReason = a.reason;
      }
      walls.refresh(); restrictProperties();
    },
  };

  function opened() {
    const c = current();
    documentToken = c.editor; cameras.clear(); browserView = null; lastView = null;
    if (c.editor && tracks()) { A.prepareWorkspace(); A.setTool('select'); views.render(); lastView = '3d:default'; browserView = threeView(); }
    propertyMode = 'view'; soon();
  }
  function renderViewProperties() {
    const v = browserView || engine?.view(), s = snapshot();
    const setting = v?.kind === 'plan' ? views.workspaceSettings(v.levelId) : null;
    const sig = JSON.stringify([v?.id, setting, s.document?.mid, engine?.view()?.id]);
    if (sig === viewPropsSig || viewProps.contains(document.activeElement)) return;
    viewPropsSig = sig;
    const dl = node('dl', { className: 'ws-view-dl' });
    const row = (label, value) => dl.append(node('dt', {}, label), node('dd', {}, value));
    if (!s.document) { viewProps.replaceChildren(node('p', { className: 'ws-note' }, T('ws.vp.open')), ctx.tool('open', 'properties')); return; }
    if (!v) { viewProps.replaceChildren(node('p', { className: 'ws-note' }, T('ws.vp.pick'))); return; }
    row(T('ws.vp.name'), v.name); row(T('ws.vp.type'), { plan: T('ws.vp.plan'), rcp: T('ws.vp.rcp'), elevation: T('ws.vp.elev'), section: T('ws.vp.section') }[v.kind] || T('ws.vp.3d'));
    row(T('ws.vp.document'), s.name);
    if (v.kind === 'plan') {
      const isActive = engine?.view()?.id === v.id;
      const ds = settingsSelect('detail'), sc = settingsSelect('scale');
      syncSelect(ds, setting?.detail || 'coarse'); syncSelect(sc, setting?.scale || 0);
      row(T('ws.scale.view'), isActive ? sc : '1 : ' + (setting?.scale || T('ws.vp.fit'))); row(T('ws.detail.level'), isActive ? ds : T('ws.detail.' + (setting?.detail || 'coarse'))); row(T('ws.tool.range'), isActive ? ctx.tool('range', 'properties', true) : T('ws.vp.openit'));
      row(T('ws.vp.cut'), fmtLen(setting?.cut ?? 1200, A.units()));
      row(T('ws.vp.top'), setting?.top ? fmtLen(setting.top, A.units()) : T('ws.vp.top.auto'));
      row(T('ws.vp.bottom'), fmtLen(setting?.bottom ?? 0, A.units())); row(T('ws.vp.depth'), fmtLen(setting?.depth ?? 50, A.units()));
      if (setting?.template) row(T('ws.vp.template'), setting.template);
      if (!isActive) for (const control of dl.querySelectorAll('select, button')) { control.disabled = true; control.title = T('ws.vp.openit'); }
    } else if (v.kind === '3d') row(T('ws.tool.range'), T('ws.vp.no3d'));
    viewProps.replaceChildren(node('div', { className: 'ws-prop-identity' }, icon(v.kind === '3d' ? 'cube' : 'plan'), node('strong', {}, v.name)), dl, node('p', { className: 'ws-note' }, T('ws.vp.note')));
  }
  /** The Project Browser in the palette: a {3D} entry, the selected view marked, its summary counting it. */
  function decorateBrowser() {
    const b = browserEl(); if (!b) return;
    const group = b.querySelector('[data-pb-group="3d"]');
    if (group && !group.querySelector('[data-ws-browser-3d]')) {
      const list = group.querySelector('ul') || node('ul'); if (!list.parentNode) group.append(list);
      list.prepend(node('li', {}, button('{3D}', { className: 'bc-pb-go', 'data-ws-browser-3d': '' })));   // i18n-ignore: the default 3D view's name
    }
    if (group) { const summary = group.querySelector('summary'); if (summary) { if (!summary.hasAttribute('data-ws-original-summary')) summary.dataset.wsOriginalSummary = summary.textContent; summary.textContent = A.t('model.pb.views3d') + ' (' + (1 + group.querySelectorAll('[data-pb-3d]').length) + ')'; } }
    for (const x of b.querySelectorAll('[data-pb-plan], [data-ws-browser-3d]')) {
      const v = x.hasAttribute('data-ws-browser-3d') ? threeView() : levels().map(planView).find((y) => y.guid === x.dataset.pbPlan);
      x.classList.toggle('ws-browser-selected', !!v && browserView?.id === v.id);
      x.setAttribute('aria-current', engine?.view()?.id === v?.id ? 'page' : 'false');
    }
  }
  function restoreBrowser() {
    const b = browserEl(); if (!b) return;
    b.querySelector('[data-ws-browser-3d]')?.closest('li')?.remove();
    for (const s of b.querySelectorAll('[data-ws-original-summary]')) { s.textContent = s.dataset.wsOriginalSummary; delete s.dataset.wsOriginalSummary; }
    for (const x of props.querySelectorAll('[data-ws-wall-label]')) { x.textContent = x.dataset.wsWallLabel; delete x.dataset.wsWallLabel; }
  }
  function restrictProperties() {
    // every property keeps its own action (ours: nothing is read-only that is editable in classic); a wall's assembly button reads
    // "Edit Type…" and opens Doc's type dialog (walls.js)
    for (const input of props.querySelectorAll('input, select, button, textarea')) {
      const wall = docked() && input.matches(INSTANCE_WALL_FIELDS) && walls.metadata().supported;
      if (wall && input.matches('[data-mp-assembly]') && !input.hasAttribute('data-ws-wall-label')) { input.dataset.wsWallLabel = input.textContent; input.textContent = T('ws.edittype'); }
      if (wall && input.matches('[data-mp-height], [data-mp-base]')) input.setAttribute('aria-label', input.matches('[data-mp-height]') ? T('ws.wall.height') : T('ws.wall.base'));
    }
    for (const dd of props.querySelectorAll('dd')) {
      const label = dd.previousElementSibling?.textContent;
      if (label) for (const i of dd.querySelectorAll('input, select')) if (!i.hasAttribute('aria-label')) i.setAttribute('aria-label', label);
    }
  }
  // the Project Browser's view entries: a click shows the view's properties, a double-click or Enter opens it (Doc's)
  const inBrowser = (e) => docked() && ctx?.has('palettes') && browserEl()?.contains(e.target);
  root.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-ws-view-props]') && ctx?.has('palettes')) { if (A.S.tool === 'wall') A.setTool('select'); browserView = engine?.view(); propertyMode = 'view'; viewPropsSig = ''; soon(); return; }
    // the navigator (toolbox layout): plans open as in classic; the {3D} entry the palette adds opens the 3D view
    if (!docked() && ctx?.has('palettes') && e.target.closest?.('[data-ws-browser-3d]') && browserEl()?.contains(e.target)) { e.preventDefault(); ctx.open('3d:default'); return; }
    // 0.13 BV.2 / BV.3: with open view tabs a click on a ceiling plan, elevation or section row of the Project browser opens it in a tab of its own, for editing
    const vb = e.target.closest?.('button[data-pb-rcp], button[data-pb-elev], button[data-pb-section]'); // i18n-ignore: CSS selector
    if (vb && ctx && mode() === 'open' && !snapshot().busy && browserEl()?.contains(vb)) {
      const id = vb.dataset.pbRcp ? 'rcp:' + vb.dataset.pbRcp : vb.dataset.pbElev ? 'elevation:' + vb.dataset.pbElev : 'section:' + vb.dataset.pbSection;
      if (viewOf(id)) { e.preventDefault(); e.stopImmediatePropagation(); ctx.open(id); return; }
    }
    if (!inBrowser(e)) return;
    const b = e.target.closest('button'); if (!b || !(b.dataset.pbPlan || b.hasAttribute('data-ws-browser-3d') || b.dataset.pbRange)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (b.dataset.pbRange) { if (!snapshot().busy) views.openRange(b.dataset.pbRange); return; }
    if (b.dataset.pbPlan && A.ask('elevationKey')) { openFromBrowser(b); return; }   // FX.731: an elevation covers the plan pane: a click on a floor plan row opens that plan (the pane has nothing else to show)
    browserView = b.hasAttribute('data-ws-browser-3d') ? threeView() : levels().map(planView).find((v) => v.guid === b.dataset.pbPlan);
    propertyMode = 'view'; viewPropsSig = ''; soon();
  }, true);
  const openFromBrowser = (b) => ctx?.open(b.hasAttribute('data-ws-browser-3d') ? '3d:default' : 'plan:' + b.dataset.pbPlan);
  root.addEventListener('dblclick', (e) => { if (!inBrowser(e)) return; const b = e.target.closest('[data-pb-plan], [data-ws-browser-3d]'); if (!b) return; e.preventDefault(); e.stopImmediatePropagation(); openFromBrowser(b); }, true);
  root.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || !inBrowser(e)) return; const b = e.target.closest('[data-pb-plan], [data-ws-browser-3d]'); if (!b) return; e.preventDefault(); e.stopImmediatePropagation(); openFromBrowser(b); }, true);
  new MutationObserver(() => soon()).observe(props, { childList: true });
  // 0.13 BV.2: an elevation opened from a mark on the plan (or closed with "Back to the plan") and the Draw bar's plan / ceiling plan switch keep the tabs in step
  const levelGuid = () => (A.S.data?.levels || []).find((x) => x.id === A.S.level)?.guid || null;
  // MW.73: views-ui.js asks whether view tabs are on (opening several placed views of a sheet: a tab each, or the first only)
  A.root.addEventListener('bc-views-tabs', (e) => { if (e.detail) e.detail.open = !!ctx && mode() === 'open' && !!documentToken; });
  A.root.addEventListener('bc-elev-view', (e) => {
    if (inGo || !ctx || mode() !== 'open' || !documentToken) return;
    const key = e.detail?.key;
    if (key) { if (lastView !== key && viewOf(key)) ctx.open(key); }
    else if (/^(elevation|section):/.test(lastView || '')) { const g = levelGuid(); if (g) ctx.open((A.S.kind === 'rcp' ? 'rcp:' : 'plan:') + g); }
  });
  A.root.addEventListener('change', (e) => {
    if (!e.target.matches?.('[data-model-viewkind]') || inGo || !ctx || mode() !== 'open' || !/^(plan|rcp):/.test(lastView || '')) return;
    const g = levelGuid(), id = g ? (A.S.kind === 'rcp' ? 'rcp:' : 'plan:') + g : null;
    if (id && id !== lastView) setTimeout(() => { if (viewOf(id)) ctx?.open(id); }, 0);
  });

  /** Open the settings dialog of the plan, ceiling plan, elevation or section in front; false in the 3D view. */
  function viewSettings() {
    const v = engine?.view();
    if (v?.kind === 'plan' || v?.kind === 'rcp') {
      const own = A.S.callout && views.copies().find((c) => c.id === A.S.callout && c.mode === 'own');
      views.openRange(v.guid, v.kind, own ? own.id : null);
      return true;
    }
    if (v?.kind === 'elevation' || v?.kind === 'section') { views.openProjected(v.key); return true; }
    return false;
  }
  const api = {
    get active() { return docked(); },
    get tabs() { return tracks(); },   // this layout shows views as tabs (with or without a ribbon)
    attach(e) { engine = e; },
    refresh: soon, stageChanged: soon, opened: () => { if (tracks()) opened(); else soon(); }, state: snapshot,
    propertiesChanged: soon,
    picked() { if (!snapshot().busy) { propertyMode = current().selection.length ? 'element' : 'view'; if (propertyMode === 'view') browserView = engine?.view(); viewPropsSig = ''; } soon(); },
    inspect: () => { const s = snapshot(); return { active: docked(), layout: engine?.layout || null, document: s.document ? s.name : null, busy: s.busy, dirty: s.dirty, selection: s.selection, view: s.view, settings: s.settings, propertyMode }; },
    selectTool: () => { A.setTool('select'); status(T('ws.select.hint')); },
    activatePlan(levelGuid) {
      const ls = levels();
      const level = ls.find((l) => l.guid === levelGuid) || ls.find((l) => l.id === A.S.level) || ls.find((l) => Math.abs(l.elevation) < 1) || ls[0];
      if (level) ctx?.open('plan:' + level.guid);
    },
    // owner 2026-12-04: a NEW building opens on its floor plan. New runs inside the busy guard, and go() ignores a view while busy, so wait for it to end (10 s at most)
    activatePlanWhenReady() {
      const doc = current().editor; let n = 0;
      const tryIt = () => { if (!doc || current().editor !== doc) return; if (snapshot().busy || !levels().length) { if (++n < 100) setTimeout(tryIt, 100); return; } api.activatePlan(); };
      setTimeout(tryIt, 0);
    },
    activate3d: () => ctx?.open('3d:default'),
    // MW.1683: the view a tab shows, and going back to it. Only a layout with open view tabs keeps one here; in the others the plan's own state says it all.
    // The project tab coming forward is itself what keeps the app busy, so go() does not wait for that.
    currentView: () => (ctx && mode() === 'open' ? lastView : null),
    // viewsReady: the layout starts its open view tabs again at {3D} for another model, some frames after it opened, and a view opened before that is lost.
    viewsReady: () => mode() !== 'open' || (told === documentToken && documentToken === current().editor),
    openView: (id) => { if (!viewOf(id)) return; comingBack = true; try { ctx?.open(id); } finally { comingBack = false; } },
    openRange: () => { const v = engine?.view(); if (v?.kind === 'plan') views.openRange(v.guid); else if (v?.kind === 'rcp') views.openRange(v.guid, 'rcp'); },
    setSettings: (patch) => { const why = views.setWorkspaceSettings(patch); if (why) status(why, true); soon(); },
    // the 3D view has no list of categories of its own: its filters on the Color tab color or hide elements
    visibility() {
      if (viewSettings()) return;
      root.querySelector('[data-rtab="color"]')?.click();
      requestAnimationFrame(() => root.querySelector('[data-view-filters-host]')?.scrollIntoView({ block: 'nearest' }));
      status(T('ws.vg.3d'));
    },
    templates() {
      if (viewSettings()) { document.querySelector('dialog[open] :is([data-pv-template], [data-kt-template])')?.focus(); return; }
      if (ctx?.has('palettes') && ctx.block('palettes')?.lower?.includes('browser')) ctx.palette('browser');
      const group = browserEl()?.querySelector('[data-pb-group="tpl"]');
      if (group) { group.open = true; group.scrollIntoView({ block: 'nearest' }); group.querySelector('[data-pb-newtpl]')?.focus({ preventScroll: true }); }
      status(T('ws.vt.3d'));
    },
    fit: () => { const k = engine?.view()?.kind; if (k === 'plan' || k === 'rcp') A.fitPlan(); else if (k === '3d' || !k) current().viewer?.view('iso'); },
    startWall: () => walls.start(), editType: () => walls.editType(), editStructure: () => walls.editStructure(),
    cancelWall: (finish) => { A.workspaceCancel(finish); soon(); },
  };
  window.ccState?.adapt?.(adapter);   // 0.11 UI.25: kinds, mode, view and the Problems counts publish into ccState
  return { adapter, api };
}
