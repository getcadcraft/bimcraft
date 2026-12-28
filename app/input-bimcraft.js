/* SPDX-License-Identifier: Apache-2.0 */
/**
 * input-bimcraft.js — BimCraft's command registry for the shell's input engine (0.5 track IP: IP.1 here, IP.2 moved the
 * engine to assets/js/app-input.js + app-input-ui.js; manifest "input": "input-bimcraft.js"). DOM-free data, plus
 * hooks() which runs only on the page (docs/apps/app-input.md).
 *
 * COMMANDS: one entry per command the toolbar, the left panel or a key gives today.
 *   id        stable id (saved in people's own profiles and export files — never rename one)
 *   group     for the Customize list
 *   icon      Bootstrap Icons class
 *   sel       the button the shell (app-input-ui.js) clicks to run it (the app's own button: one code path for every style)
 *   draw      the button lives in Draw's model bar: hooks().prepare turns Draw on first
 *   defKeys   the keys BimCraft has without any profile (bimcraft.js / model-ui.js handlers) — the CadCraft style
 *   fixed     keys nobody can take or move (Delete, Esc)
 *   keyOnly / optional   needs no menu place / exists only in some areas (the DetailCraft hand-off)
 * Labels are text keys `input.cmd.<id>` in lang/en.json.
 *
 * STYLES: CadCraft (today's toolbar), Home design, BIM ribbon, Drafting classic, Viewer (0.5 IP.3: open and check models). Named for a way of working, never for
 * a product (trademark rule). Menu, tab and panel labels are text keys `input.m.*`.
 */

import { setMouse } from './input-mouse.js';
import './project-overview-words.js';   // MW.1638: the command's label
import './tabs-words.js';   // MW.1683: the tab commands' labels
import './share-words.js';   // MW.1680: the command's label
import './dim-points-words.js';   // MW.1698: the commands' labels
import { noModel, startBuilding } from './start-building.js';   // 2026-12-12: draw immediately

const C = (id, group, icon, sel, more = {}) => ({ id, group, icon, sel, label: 'input.cmd.' + id, defKeys: [], ...more });

export const COMMANDS = [
  C('file.open', 'file', 'bi-folder2-open', '[data-file]'),
  C('file.folder', 'file', 'bi-folder-symlink', '.bc-left [data-pick-folder]'),
  C('file.documents', 'file', 'bi-folder2-open', '[data-vault-open]', { label: 'sx.vault.title' }),   // 0.8 SU.1058 (vault-08): check out / in, revisions, release states
  C('file.overview', 'file', 'bi-grid-1x2', '[data-po-open]', { label: 'po.title' }),   // MW.1638: File › Project overview (project-overview-ui.js)
  C('file.responsibilities', 'file', 'bi-table', '[data-rs-open]'),   // 0.14 MW.406: File › Responsibilities (responsibilities-ui.js)
  C('file.projectinfo', 'file', 'bi-card-checklist', '[data-pi-open]'),   // 0.13 MW.83: File › Project information (project-info-ui.js)
  C('file.party-copy', 'file', 'bi-person-check', '[data-party-copy]'),   // MW.1639: File › Save a copy for a party… (party-ui.js)
  C('file.new-tab', 'file', 'bi-plus-square', '[data-tab-new]'),   // MW.1683: project tabs (model-tabs-ui.js)
  C('file.open-tab', 'file', 'bi-folder-plus', '[data-tab-open]'),
  C('file.duplicate-tab', 'file', 'bi-files', '[data-tab-dup]'),
  C('view.side-by-side', 'view', 'bi-layout-split', '[data-tab-view-side]'),
  C('file.share-link', 'file', 'bi-link-45deg', '[data-share-link]'),   // MW.1680: File › Copy a link with the model (share-ui.js)
  C('file.receipt', 'file', 'bi-receipt', '[data-receipt-open]'),   // 0.14 MW.123: File › Opening receipt (open-receipt-ui.js)
  C('file.new', 'file', 'bi-building-add', '.bc-left [data-new]'),
  C('file.save', 'file', 'bi-download', '[data-save]', { defKeys: ['Ctrl+S'] }),
  C('file.standards-save', 'file', 'bi-box-arrow-down', '[data-std-save]'),   // MW.697: File › Save standards, Read standards (standards-file-ui.js)
  C('file.standards-read', 'file', 'bi-box-arrow-in-down', '[data-std-read]'),
  C('file.steps-save', 'file', 'bi-list-check', '[data-steps-save]', { label: 'steps.save' }),   // File › Save steps file, Replay a steps file (steps-ui.js)
  C('file.steps-replay', 'file', 'bi-play-circle', '[data-steps-replay]', { label: 'steps.replay' }),
  C('file.close', 'file', 'bi-x-square', '.bc-left [data-close-model]'),   // 0.12 FX.666 (m-1711): close the open model or drawing (back to the empty start)
  C('file.print', 'file', 'bi-printer', '[data-model-print]', { draw: true }),
  C('file.plan-cad', 'file', 'bi-file-earmark-arrow-down', '[data-model-cad]', { draw: true, label: 'cad.plan.ask' }),   // SU.1994
  C('edit.undo', 'edit', 'bi-arrow-counterclockwise', '[data-toolbar] [data-act="undo"]', { defKeys: ['Ctrl+Z'] }),
  C('edit.redo', 'edit', 'bi-arrow-clockwise', '[data-toolbar] [data-act="redo"]', { defKeys: ['Ctrl+Y', 'Ctrl+Shift+Z'] }),
  C('edit.cut', 'edit', 'bi-scissors', '[data-edit-menu] [data-act="cut"]', { defKeys: ['Ctrl+X'] }),
  C('edit.copy', 'edit', 'bi-copy', '[data-edit-menu] [data-act="copy"]', { defKeys: ['Ctrl+C'] }),
  C('edit.paste', 'edit', 'bi-clipboard-plus', '[data-edit-menu] [data-act="paste"]', { defKeys: ['Ctrl+V'] }),
  C('edit.paste-in-place', 'edit', 'bi-clipboard-check', '[data-edit-menu] [data-act="paste-in-place"]', { defKeys: ['Ctrl+Shift+V'] }),
  C('edit.create-similar', 'edit', 'bi-plus-square-dotted', '[data-model-similar]', { draw: true, defKeys: ['Shift+C'], label: 'similar.button' }),   // MW.45: the drawing tool of the picked element, with its settings
  C('edit.match-props', 'edit', 'bi-brush', '[data-model-match]', { draw: true, defKeys: ['Shift+P'], label: 'match.button' }),   // MW.244
  C('edit.copy-levels', 'edit', 'bi-layers', '[data-edit-menu] [data-act="copy-levels"]', { label: 'copylv.menu' }),   // MW.244
  C('edit.paste-levels', 'edit', 'bi-clipboard-plus', '[data-edit-menu] [data-act="paste-levels"]', { label: 'drawnclip.menu' }),   // MW.813
  C('edit.insert-model', 'edit', 'bi-clipboard-plus', '[data-edit-menu] [data-act="insert-model"]', { label: 'insertmodel.menu' }),   // MW.1064
  C('edit.duplicate', 'edit', 'bi-files', '[data-edit-menu] [data-act="duplicate"]', { defKeys: ['Ctrl+D'] }),
  C('edit.delete', 'edit', 'bi-trash', '[data-edit-menu] [data-act="delete"]', { defKeys: ['Delete'], fixed: true }),
  C('edit.select-all', 'edit', 'bi-check2-all', '[data-edit-menu] [data-act="select-all"]', { defKeys: ['Ctrl+A'] }),
  C('edit.select-none', 'edit', 'bi-x-square', '[data-edit-menu] [data-act="select-none"]', { defKeys: ['Escape'], fixed: true }),
  // 0.12.2 FX.718 (snap-settings-ui.js): the plan bar's switches under the ids the shell's status bar toggles look for (snap, ortho, osnap, track); F3 / F8 as CadCraft; F11 is the tracking key over the plan (model-ui.js)
  C('snap', 'aids', 'bi-grid-3x3-gap', '[data-model-snap]', { keyOnly: true }),
  C('ortho', 'aids', 'bi-plus-lg', '[data-model-ortho]', { keyOnly: true, defKeys: ['F8'] }),
  C('osnap', 'aids', 'bi-magnet', '[data-model-osnap]', { keyOnly: true, defKeys: ['F3'] }),
  C('track', 'aids', 'bi-bullseye', '[data-model-otrack]', { keyOnly: true }),
  C('model.draw', 'model', 'bi-bricks', '[data-model-toggle]'),
  C('model.select', 'model', 'bi-cursor', '[data-mtool="select"]', { draw: true, defKeys: ['V'] }),
  C('model.wall', 'model', 'bi-bricks', '[data-mtool="wall"]', { draw: true, defKeys: ['W'] }),
  // 0.9 WT.2-WT.4 (walls-09): the wall tool's commands (ids = the DU.1 icon set's wall.* ids, so layouts show the CadCraft icons)
  C('wall.rect', 'model', 'bi-square', '[data-mtool="wrect"]', { draw: true }),
  C('wall.rectrot', 'model', 'bi-diamond', '[data-mtool="wrectrot"]', { draw: true }),
  C('wall.polygon', 'model', 'bi-hexagon', '[data-mtool="wpoly"]', { draw: true }),
  C('wall.arccentre', 'model', 'bi-circle-half', '[data-mtool="warcc"]', { draw: true }),
  C('wall.arctangent', 'model', 'bi-bezier', '[data-mtool="wtan"]', { draw: true }),
  C('wall.pick', 'model', 'bi-cursor', '[data-mtool="wpick"]', { draw: true }),
  C('wall.trace', 'model', 'bi-magic', '[data-mtool="wtrace"]', { draw: true }),
  C('wall.circle', 'model', 'bi-circle', '[data-mtool="wcircle"]', { draw: true }),   // 0.14 MW.264: walls on a circle, an ellipse, a curve
  C('wall.ellipse', 'model', 'bi-egg', '[data-mtool="wellipse"]', { draw: true }),
  C('wall.curve', 'model', 'bi-bezier2', '[data-mtool="wcurve"]', { draw: true }),
  C('wall.split', 'model', 'bi-scissors', '[data-mtool="wsplit"]', { draw: true }),
  C('wall.delsegment', 'model', 'bi-eraser', '[data-mtool="wdelseg"]', { draw: true }),
  C('wall.connect', 'model', 'bi-link', '[data-mtool="wrejoin"]', { draw: true }),
  C('wall.offset', 'model', 'bi-distribute-vertical', '[data-mtool="woffset"]', { draw: true }),
  C('wall.boxstretch', 'model', 'bi-bounding-box', '[data-mtool="wbox"]', { draw: true }),
  C('wall.alignlock', 'model', 'bi-lock', '[data-mtool="walign"]', { draw: true }),
  // 0.9 WT.5 / FX.70 (walls-join-10): the Join tools (ids = the DU.1 icon set's: walljoinstyle, walldisjoin, walllayerprio)
  C('wall.joinstyle', 'model', 'bi-bounding-box-circles', '[data-mtool="wjoinstyle"]', { draw: true }),
  C('wall.disallow', 'model', 'bi-x-diamond', '[data-mtool="wdisjoin"]', { draw: true }),
  C('wall.layerpriority', 'model', 'bi-layers', '[data-wall-layerprio]', { draw: true }),
  // MW.1531: joins between walls, floors, columns and beams (joins-ui.js)
  C('join.join', 'model', 'bi-union', '[data-mtool="jjoin"]', { draw: true }),
  C('join.unjoin', 'model', 'bi-subtract', '[data-mtool="junjoin"]', { draw: true }),
  C('join.switch', 'model', 'bi-arrow-down-up', '[data-mtool="jswitch"]', { draw: true }),
  C('wall.swaptype', 'model', 'bi-arrow-left-right', '[data-wall-swaptype]', { draw: true }),   // 0.10 BK.7 / BK.16 (bk-typeswap-10)
  // 0.10 BK.94 / BK.97 (bk-content-10): the project's classification and type packs (the model bar's Data menu)
  C('model.classification', 'model', 'bi-tags', '[data-cls-open]', { draw: true }),
  C('model.typepacks', 'model', 'bi-box-seam', '[data-typepack-open]', { draw: true }),
  // 0.9 WT.6 (walls-shape-10): the Shape tools as commands (wall-shape-view-ui.js adds their buttons to the Walls menu)
  C('wall.attach', 'model', 'bi-arrow-bar-up', '[data-mtool="wsattach"]', { draw: true }),
  C('wall.profile', 'model', 'bi-bezier2', '[data-mtool="wsprofile"]', { draw: true }),
  C('wall.slant', 'model', 'bi-slash-lg', '[data-mtool="wsslant"]', { draw: true }),
  C('wall.opening', 'model', 'bi-bounding-box-circles', '[data-mtool="wsopen"]', { draw: true }),
  C('modify.make-editable', 'model', 'bi-unlock', '[data-adopt-run="picked"]'),   // MW.767 (wall-adopt-ui.js)
  C('modify.make-editable-level', 'model', 'bi-unlock-fill', '[data-adopt-run="level"]'),
  C('opening.todoor', 'model', 'bi-door-open', '[data-op-change="door"]', { draw: true }),   // MW.266: wall opening <-> door / window (wall-opening-ui.js)
  C('opening.towindow', 'model', 'bi-window', '[data-op-change="window"]', { draw: true }),
  C('sheet.selection', 'file', 'bi-file-earmark-plus', '[data-es-open]', { draw: true }),   // MW.1649 (element-sheet-ui.js)
  C('section.addjog', 'model', 'bi-bar-chart-steps', '[data-sec-jog="add"]', { draw: true }),   // MW.491: jogged section lines (rsu-sheets.js)
  C('section.removejogs', 'model', 'bi-dash-lg', '[data-sec-jog="remove"]', { draw: true }),
  C('display.halftone', 'model', 'bi-circle-half', '[data-vd="halftone"]', { draw: true }),   // MW.486: Display in this view (view-display-ui.js)
  C('display.seethrough', 'model', 'bi-eye', '[data-vd="seethrough"]', { draw: true }),
  C('display.normal', 'model', 'bi-circle', '[data-vd="normal"]', { draw: true }),
  C('opening.toopening', 'model', 'bi-bounding-box', '[data-op-change="opening"]', { draw: true }),
  C('model.door', 'model', 'bi-door-open', '[data-mtool="door"]', { draw: true, defKeys: ['D'] }),
  C('model.window', 'model', 'bi-window', '[data-mtool="window"]', { draw: true, defKeys: ['N'] }),
  C('model.niche', 'model', 'bi-box-arrow-in-down-right', '[data-mtool="niche"]', { draw: true }),   // MW.46 (niche-ui.js)
  C('model.hardware', 'model', 'bi-key', '[data-hw-open]', { draw: true, label: 'hw.open' }),   // MW.756 (hardware-sets-ui.js)
  C('model.cutter', 'model', 'bi-intersect', '[data-mtool="cutter"]', { draw: true, label: 'cutter.name' }),   // MW.375 (cutters-ui.js)
  C('model.solid', 'model', 'bi-box', '[data-mtool="solid"]', { draw: true, label: 'solid.name' }),   // MW.1658 (solids-ui.js)
  C('model.floor', 'model', 'bi-layers', '[data-mtool="floor"]', { draw: true }),
  C('model.ceiling', 'model', 'bi-layers-half', '[data-mtool="ceiling"]', { draw: true }),
  C('model.roof', 'model', 'bi-house', '[data-mtool="roof"]', { draw: true }),
  // the residential tools in Draw's Build menu, the drawing set and the takeoff (0.5 part 4 track RC, session bim-residential)
  C('build.stairsketch', 'model', 'bi-bezier2', '[data-mtool="stairsketch"]', { draw: true }),   // 0.8 SU.1055
  C('model.pens', 'model', 'bi-pencil', '[data-mtool="pens"]', { draw: true }),   // 0.8 SU.1055
  C('model.traceref', 'model', 'bi-layers-half', '[data-mtool="traceref"]', { draw: true }),   // 0.8 SU.1055
  C('model.levels', 'model', 'bi-layers', '[data-lv-addmany]', { draw: true }),   // 0.9 FX.55: LEVEL / LEVELS opens Add levels… (the Levels panel's dialog)
  C('model.picture', 'model', 'bi-image', '[data-mtool="picture"]', { draw: true }),   // 0.8 D8.8: pictures as backgrounds
  C('modify.move', 'model', 'bi-arrows-move', '[data-mtool="move"]', { draw: true, defKeys: ['Shift+M'] }),   // 0.8 D8.3: M stays Measure
  C('modify.align', 'model', 'bi-align-start', '[data-mtool="align"]', { draw: true }),
  C('modify.distribute', 'model', 'bi-distribute-horizontal', '[data-mtool="distribute"]', { draw: true }),
  // 0.12.2 FX.716 (modify-ui.js): Rotate, Mirror, Array, Copy by two points, Pin, Unpin, Unpin all. Keys: Shift+R and Shift+I (R and I alone stay turn-a-placed-item and Insert).
  C('modify.rotate', 'model', 'bi-arrow-repeat', '[data-mtool="rotate"]', { draw: true, defKeys: ['Shift+R'] }),
  C('modify.scale', 'model', 'bi-arrows-angle-expand', '[data-mtool="scale"]', { draw: true, defKeys: ['Shift+S'] }),   // MW.612: Scale about a base point
  C('modify.mirror', 'model', 'bi-symmetry-vertical', '[data-mtool="mirror"]', { draw: true, defKeys: ['Shift+I'] }),
  C('modify.array', 'model', 'bi-grid-3x3-gap', '[data-mtool="array"]', { draw: true }),
  C('modify.copy', 'model', 'bi-copy', '[data-modify-menu] [data-mod-run="copy"]', { draw: true }),
  C('modify.replace', 'model', 'bi-arrow-left-right', '[data-modify-menu] [data-mod-run="replace"]', { draw: true }),   // FX.1326: Replace… (replace-ui.js); the same icon as Swap type
  C('modify.pin', 'model', 'bi-pin-angle-fill', '[data-mod-pin="pin"]'),
  C('modify.unpin', 'model', 'bi-pin-angle', '[data-mod-pin="unpin"]'),
  C('modify.unpinall', 'model', 'bi-pin-angle', '[data-modify-menu] [data-mod-run="unpinall"]'),
  C('build.roofplane', 'model', 'bi-triangle', '[data-mtool="roofplane"]', { draw: true }),
  C('build.dormer', 'model', 'bi-house-up', '[data-mtool="dormer"]', { draw: true }),   // 0.6 round 2 (bim-comforts_PART_2)
  C('build.foundation', 'model', 'bi-bricks', '[data-mtool="foundation"]', { draw: true }),
  C('build.stair', 'model', 'bi-ladder', '[data-mtool="stair"]', { draw: true }),
  C('build.railing', 'model', 'bi-border-outer', '[data-mtool="railing"]', { draw: true }),
  C('build.countertop', 'model', 'bi-columns-gap', '[data-mtool="countertop"]', { draw: true }),
  C('build.framing', 'model', 'bi-grid-3x3-gap', '[data-mtool="framing"]', { draw: true }),
  C('build.panels', 'model', 'bi-columns-gap', '[data-panels-open]', { draw: true }),   // 0.8 EG.6: panel shop drawings, timber or light-gauge steel
  C('build.electrical', 'model', 'bi-plug', '[data-mtool="electrical"]', { draw: true }),
  C('build.seatdevices', 'model', 'bi-magnet', '[data-res-elseat]', { draw: true, label: 'elseat.title' }),   // MW.1294 (elec-seat-ui.js): placed devices onto a linked model's walls
  // i18n-ignore: CSS, selector, class name or search keywords: no words a person reads (words-11)
  C('build.symbols', 'model', 'bi-grid-3x3-gap-fill', '[data-sym-open], [data-sym-toolbar]', { draw: true }),   // 0.8 GH.3-F/G (symbols-ui.js): the symbol palette
  C('build.symbollink', 'model', 'bi-link-45deg', '[data-symlink-open]', { draw: true }),   // 0.10 BK.23 (bk-r3-types-10, asset-symbol-ui.js): link a placed element to a symbol
  C('build.terrain', 'model', 'bi-globe', '[data-mtool="terrain"]', { draw: true }),
  C('build.terrainbrush', 'model', 'bi-brush', '[data-mtool="brush"]', { draw: true, label: 'res.tool.brush' }),   // MW.626: Shape ground, in the right-click menu on the ground
  C('build.pad', 'model', 'bi-square-half', '[data-mtool="pad"]', { draw: true }),
  C('build.paving', 'model', 'bi-signpost-split', '[data-mtool="paving"]', { draw: true }),
  C('build.section', 'model', 'bi-slash-square', '[data-mtool="section"]', { draw: true }),
  C('build.elevation', 'model', 'bi-arrow-up-circle', '[data-mtool="elevation"]', { draw: true }),   // 0.10 BT.10: an elevation marker
  C('file.sheets', 'file', 'bi-files', '[data-res-sheetsopen]', { draw: true }),
  C('tools.takeoff', 'tools', 'bi-calculator', '[data-res-takeoff]', { draw: true }),
  C('view.plan', 'view', 'bi-square', '[data-model-layout="plan"]'),
  C('view.split', 'view', 'bi-layout-split', '[data-model-layout="split"]'),
  C('view.3d', 'view', 'bi-box', '[data-model-layout="3d"]'),
  C('view.tiles2', 'view', 'bi-layout-split', '[data-tiles-n="2"]'),   // MW.643: Tile Views with chosen tiles, and view sets
  C('view.tiles3', 'view', 'bi-columns-gap', '[data-tiles-n="3"]'),
  C('view.tiles4', 'view', 'bi-grid', '[data-tiles-n="4"]'),
  C('view.viewsets', 'view', 'bi-collection', '[data-viewsets-open]'),
  C('view.planfit', 'view', 'bi-arrows-fullscreen', '[data-model-fit]', { draw: true }),
  C('view.selbar-focus', 'view', 'bi-three-dots', '[data-selbar-focus]', { keyOnly: true, defKeys: ['Alt+B'] }),   // MW.1077 (selbar-ui.js): focus on the edit bar beside the selection
  C('view.dims', 'view', 'bi-arrows', '[data-model-dims]', { draw: true }),
  C('view.fit', 'view', 'bi-box', '[data-toolbar] [data-view="iso"]', { defKeys: ['F'] }),
  C('view.problems', 'view', 'bi-exclamation-triangle', '[data-problems-open]', { defKeys: ['Ctrl+Shift+M'], keyOnly: true, optional: true }),   // 0.7.1: the shell's Problems panel (rebindable; docs/0.8-PROBLEMS-SPEC.md)
  C('view.top', 'view', 'bi-square', '[data-toolbar] [data-view="top"]'),
  C('view.front', 'view', 'bi-layout-sidebar-inset', '[data-toolbar] [data-view="front"]'),
  C('view.side', 'view', 'bi-layout-sidebar-inset-reverse', '[data-toolbar] [data-view="side"]'),
  C('view.edges', 'view', 'bi-bounding-box', '[data-toolbar] [data-toggle="edges"]'),
  // GH.3-B (0.8 round 3): the display modes, three buttons beside the view cube (the old drop-down is gone)
  C('view.display.shaded', 'view', 'bi-hexagon-fill', '[data-display-set="shaded"]', { label: 'view.display.shaded' }),
  C('view.display.edges', 'view', 'bi-hexagon-half', '[data-display-set="edges"]', { label: 'view.display.edges' }),
  C('view.display.wireframe', 'view', 'bi-hexagon', '[data-display-set="wireframe"]', { label: 'view.display.wireframe' }),
  C('view.spaces', 'view', 'bi-grid-3x3', '[data-toolbar] [data-toggle="spaces"]'),
  C('view.section', 'view', 'bi-scissors', '[data-toolbar] [data-toggle="section"]', { defKeys: ['X'] }),
  C('view.secbox', 'view', 'bi-box', '[data-vis="secbox"]', { defKeys: ['Shift+X'] }),
  C('view.walk', 'view', 'bi-person-walking', '[data-toolbar] [data-toggle="walk"]'),
  C('view.render', 'view', 'bi-camera', '[data-render-open]'),   // 0.5 RC.11 (session render)
  C('view.live', 'view', 'bi-play-btn', '[data-live-open]', { label: 'rt.menu' }),   // 0.7 RT.3 (session realtime): the live view
  C('view.livewindow', 'view', 'bi-window-stack', '[data-live-window]', { label: 'rt.menu.window' }),   // 0.7 RT.3: the live view in its own window
  C('view.vr', 'view', 'bi-headset-vr', '[data-xr-enter]'),   // 0.6 LC.19 (session lc-model)
  C('file.glb', 'file', 'bi-box-arrow-up', '[data-glb-export]'),
  C('file.gltf', 'file', 'bi-file-earmark-code', '[data-gltf-export]'),   // 0.8 DC.22: .gltf for Enscape's asset library   // 0.6 DC.22 (session bim-extra_PART_2)
  C('file.usd', 'file', 'bi-box-arrow-up-right', '[data-usd-export]'),   // 0.7 XF.8 (session usd)
  C('file.original', 'file', 'bi-file-earmark-arrow-down', '[data-original-file]'),   // 0.14 CVT.1: the opened CAD file, byte for byte
  C('file.ifc-engine', 'file', 'bi-building', '[data-engine-ifc]', { optional: true }),   // 0.14 CVT.1: IFC from the conversion engine's model of an opened file
  C('file.fbx', 'file', 'bi-box-arrow-up-right', '[data-fbx-export]'),   // 0.13 ORS5.2: FBX .fbx
  C('file.obj', 'file', 'bi-boxes', '[data-obj-export]'),   // MW.668: OBJ with MTL
  C('file.stl', 'file', 'bi-printer', '[data-stl-export]'),   // MW.668: binary STL
  C('file.u3d', 'file', 'bi-box', '[data-u3d-export]'),   // MW.1681: Universal 3D
  C('file.pdf3d', 'file', 'bi-file-earmark-pdf', '[data-pdf3d-export]'),   // MW.1681: a PDF page with the model in 3D
  C('file.gbxml', 'file', 'bi-lightning-charge', '[data-gbxml-export]'),   // MW.1360: gbXML for energy programs
  C('file.dae', 'file', 'bi-globe-americas', '[data-dae-export]'),   // 0.9 SU.1125 (session bim-dae-09): Collada .dae / Google Earth .kmz
  C('tools.paint', 'tools', 'bi-paint-bucket', '[data-paint-open]'),   // 0.5 RC.7 (session render)
  C('view.views', 'view', 'bi-camera-reels', '[data-saved-views]'),   // 0.5 RC.7 (session render)
  C('vis.hide', 'show', 'bi-eye-slash', '[data-vis="hide"]', { defKeys: ['H'] }),
  C('vis.isolate', 'show', 'bi-bullseye', '[data-vis="isolate"]', { defKeys: ['I'] }),
  C('vis.ghost', 'show', 'bi-transparency', '[data-vis="ghost"]', { defKeys: ['T'] }),
  C('vis.all', 'show', 'bi-eye', '[data-vis="all"]', { defKeys: ['Shift+H'] }),
  C('view.cloud', 'show', 'bi-cloud-haze2', '[data-cloud-open]'),
  C('view.register', 'show', 'bi-bounding-box-circles', '[data-toolbar] [data-cloud-register]', { label: 'reg.menu' }),   // 0.7 LC.3 (session scans): Register scans…   // i18n-ignore: a CSS selector
  C('view.maps', 'show', 'bi-map', '[data-map-open]'),
  C('view.structure.off', 'show', 'bi-eye', '[data-vis-structure="off"]'),   // FX.1157: the 3D view's Structure choices and the Explode and Map under plans buttons are commands, so every style's menus reach them
  C('view.structure.fade', 'show', 'bi-eye', '[data-vis-structure="fade"]'),
  C('view.structure.hide', 'show', 'bi-eye-slash', '[data-vis-structure="hide"]'),
  C('view.explode', 'show', 'bi-layers', '[data-toggle="explode"]'),
  C('view.services', 'show', 'bi-diagram-3', '[data-toggle="services"]'),   // MW.1704: the Services view
  C('view.mapplan', 'show', 'bi-map', '[data-map-plan]', { label: 'ml.bim.plan' }),
  C('tools.measure', 'tools', 'bi-rulers', '[data-toolbar] [data-toggle="measure"]', { defKeys: ['M'] }),
  C('tools.runends', 'tools', 'bi-record-circle', '[data-measure-runends-open]', { optional: true }),   // 0.14 MW.302 (walk-measure-ui.js, run-ends.js): Measure between the ends of pipe, duct and tray runs
  C('measure.list', 'tools', 'bi-list-ol', '[data-measure-list-open]', { optional: true }),   // MW.1702 (measure-list-ui.js): the kept measurements
  C('library.open', 'library', 'bi-collection', '[data-lib-tool="library"]'),
  C('library.equipment', 'library', 'bi-list-check', '[data-lib-tool="equipment"]'),
  C('library.updates', 'library', 'bi-arrow-repeat', '[data-lib-tool="updates"]'),
  C('library.credits', 'library', 'bi-c-circle', '[data-lib-tool="credits"]'),
  C('tools.handoff', 'tools', 'bi-box-arrow-up-right', '[data-handoff-ifc]', { optional: true }),
  C('tools.part-link', 'tools', 'bi-box-arrow-up-right', '[data-part-link]', { optional: true }),   // 0.10 SU.1814: part links to PartCraft
  C('file.ifcx', 'file', 'bi-file-earmark-code', '[data-ifcx-export]', { optional: true }),   // IFC5 alpha export: shown only where the model can be exported
  C('tools.ids', 'tools', 'bi-clipboard2-check', '[data-ids-open]', { optional: true }),   // 0.7.1 71.25: Check against IDS… (ids-ui.js)
  // 0.10 BK.65 / BK.20 / BK.64 (bk-r3-checks-10): the audit (audit-ui.js) and Mark as checked (verify-ui.js)
  C('tools.clash', 'tools', 'bi-intersect', '[data-clash-details] > summary', { optional: true, keyOnly: true }),   // ORS5.3: the Clash check panel (rule sets, groups, saved results); keyOnly = no menu place, it is in the left panel
  C('tools.audit', 'tools', 'bi-clipboard2-pulse', '[data-audit-open]', { optional: true }),
  C('tools.dashboard', 'tools', 'bi-speedometer2', '[data-dash-open]', { optional: true }),   // MW.576 (model-dashboard-ui.js): figures, snapshots, targets and a page to share
  C('tools.numberrules', 'tools', 'bi-123', '[data-nr-open]', { optional: true }),   // 0.14 MW.291 (number-rules-ui.js): marks from a pattern, a counting order and a scope
  C('tools.ownpsets', 'tools', 'bi-ui-checks', '[data-ops-open]', { optional: true }),   // 0.14 MW.497 (own-psets-ui.js): property sets of your own
  C('tools.sharedread', 'tools', 'bi-file-earmark-arrow-up', '[data-ops-spreadopen]', { optional: true }),   // MW.1339 (own-psets-ui.js): the shared parameter text file
  C('tools.sharedwrite', 'tools', 'bi-file-earmark-arrow-down', '[data-ops-spwriteopen]', { optional: true }),
  C('tools.typetable', 'tools', 'bi-file-earmark-spreadsheet', '[data-fam-odsopen]', { optional: true }),   // MW.1339 (family-ui.js): a family's type table from .ods
  C('tools.fee-time', 'tools', 'bi-stopwatch', '[data-fee-open]', { optional: true }),   // 0.13 MW.115 (fee-time-ui.js): the hours of each work stage against its fee
  C('tools.appraisal', 'tools', 'bi-cash-coin', '[data-appr-open]', { optional: true }),   // 0.14 MW.132 (appraisal-ui.js): cost, value, profit and break-even land from typed rates
  C('tools.markchecked', 'tools', 'bi-patch-check', '[data-verify-mark]', { optional: true }),
  C('tools.siteprogress', 'tools', 'bi-clipboard-check', '[data-site-open]', { optional: true }),   // 0.14 MW.510 (site-progress-ui.js): mark elements Not started, Started or Done with a date
  C('tools.workstatus', 'tools', 'bi-calendar2-check', '[data-wstat-open]', { optional: true }),   // MW.1665 (work-status-ui.js): color by status, cost or dates, from a status file or the model
  C('app.settings', 'app', 'bi-gear', '[data-settings-open]', { defKeys: ['Ctrl+,'], keyOnly: true }),
  C('app.palette', 'app', 'bi-search', '[data-palette-open]', { defKeys: ['Ctrl+K'], keyOnly: true }),
  C('app.help', 'app', 'bi-question-circle', '[data-help-open]', { defKeys: ['F1'], keyOnly: true }),
  C('app.about', 'app', 'bi-info-circle', '[data-about-open]', { keyOnly: true }),   // ABT.1: opens the shell's About dialog
  // 0.10 BK.126 (bk-shell-10): the Draw bar's remaining tools as commands, so every tool button is one (keys, menu styles, ribbons and
  // layouts all bind to it); labels are the buttons' own (model.tool.*, mep.tool.*, fam.tool)
  C('model.grid', 'model', 'bi-grid-3x3', '[data-mtool="grid"]', { draw: true, label: 'model.tool.grid' }),
  C('model.column', 'model', 'bi-pause', '[data-mtool="column"]', { draw: true, label: 'model.tool.column' }),
  C('model.beam', 'model', 'bi-dash-lg', '[data-mtool="beam"]', { draw: true, label: 'struct.tool.beam' }),   // 0.12 FX.478
  C('model.beamsystem', 'model', 'bi-list', '[data-mtool="beamsystem"]', { draw: true, label: 'struct.bs' }),   // MW.1794
  C('model.footing', 'model', 'bi-box-arrow-in-down', '[data-mtool="footing"]', { draw: true, label: 'struct.tool.footing' }),   // 0.12 FX.479
  C('model.stripfooting', 'model', 'bi-dash-square-dotted', '[data-mtool="stripfooting"]', { draw: true, label: 'struct.tool.strip' }),   // MW.1183
  C('model.floorbyoutline', 'model', 'bi-pentagon', '[data-mtool="drawfloor"]', { draw: true, label: 'model.tool.drawfloor' }),
  C('model.ramp', 'model', 'bi-triangle-half', '[data-mtool="ramp"]', { draw: true, label: 'model.tool.ramp' }),
  C('model.hatch', 'model', 'bi-box-arrow-in-up', '[data-mtool="hatch"]', { draw: true, label: 'model.tool.hatch' }),   // 0.12 DOME.29
  C('model.ceilingbyoutline', 'model', 'bi-layers-half', '[data-mtool="drawceiling"]', { draw: true, label: 'model.tool.drawceiling' }),   // 0.12 DOME.28
  C('modify.trim', 'model', 'bi-scissors', '[data-mtool="trim"]', { draw: true, label: 'model.tool.trim' }),
  C('modify.corner', 'model', 'bi-arrow-90deg-right', '[data-mtool="corner"]', { draw: true, label: 'model.tool.corner' }),
  C('model.callout', 'model', 'bi-chat-square', '[data-mtool="callout"]', { draw: true, label: 'model.tool.callout' }),
  C('model.scopebox', 'model', 'bi-bounding-box', '[data-mtool="scopebox"]', { draw: true, label: 'model.tool.scopebox' }),   // MW.656
  C('model.planregion', 'model', 'bi-bounding-box-circles', '[data-mtool="planregion"]', { draw: true, label: 'model.tool.planregion' }),   // MW.685
  C('tools.pmeasure', 'model', 'bi-rulers', '[data-mtool="pmeasure"]', { draw: true, label: 'model.tool.pmeasure' }),
  C('site.outline', 'model', 'bi-map', '[data-mtool="site"]', { draw: true, label: 'model.tool.site' }),
  C('site.buildingline', 'model', 'bi-border-outer', '[data-mtool="bline"]', { draw: true, label: 'model.tool.bline' }),
  C('site.servitude', 'model', 'bi-signpost', '[data-mtool="servitude"]', { draw: true, label: 'model.tool.servitude' }),
  C('draft.line', 'model', 'bi-slash-lg', '[data-mtool="dline"]', { draw: true, label: 'model.tool.dline' }),
  C('draft.arc', 'model', 'bi-bezier2', '[data-mtool="darc"]', { draw: true, label: 'model.tool.darc' }),   // MW.562
  C('draft.spline', 'model', 'bi-bezier', '[data-mtool="dspline"]', { draw: true, label: 'model.tool.dspline' }),   // MW.660
  C('draft.circle', 'model', 'bi-circle', '[data-mtool="dcircle"]', { draw: true, label: 'model.tool.dcircle' }),
  C('draft.guide', 'model', 'bi-border-all', '[data-mtool="guide"]', { draw: true, label: 'guides.tool' }),   // 0.14 MW.331 (guides-ui.js): endless construction lines on the plan
  C('draft.polyline', 'model', 'bi-bezier', '[data-mtool="dpoly"]', { draw: true, label: 'model.tool.dpoly' }),
  C('draft.rectangle', 'model', 'bi-square', '[data-mtool="drect"]', { draw: true, label: 'model.tool.drect' }),
  C('draft.hatch', 'model', 'bi-grid-3x3-gap', '[data-mtool="dhatch"]', { draw: true, label: 'model.tool.dhatch' }),
  C('draft.mask', 'model', 'bi-square-fill', '[data-mtool="dmask"]', { draw: true, label: 'model.tool.dmask' }),   // MW.236: masking region and drafting views
  C('draft.insulation', 'model', 'bi-activity', '[data-mtool="dinsul"]', { draw: true, label: 'model.tool.dinsul' }),   // MW.657
  C('draft.repeat', 'model', 'bi-distribute-horizontal', '[data-mtool="drepeat"]', { draw: true, label: 'model.tool.drepeat' }),
  C('draft.copytoview', 'model', 'bi-box-arrow-in-down-right', '[data-dv-copy]', { draw: true, label: 'model.dv.copy' }),
  C('draft.newview', 'model', 'bi-file-earmark-plus', '[data-dv-new]', { draw: true, label: 'model.dv.newcmd' }),
  C('draft.insertviews', 'model', 'bi-file-earmark-arrow-down', '[data-dv-insert]', { draw: true, label: 'model.dv.insert' }),
  C('mep.pipe', 'model', 'bi-dash-lg', '[data-mtool="pipe"]', { draw: true, label: 'mep.tool.pipe' }),
  C('mep.duct', 'model', 'bi-distribute-horizontal', '[data-mtool="duct"]', { draw: true, label: 'mep.tool.duct' }),
  C('draw.tray', 'model', 'bi-distribute-vertical', '[data-mep-tray]', { draw: true, label: 'mep.tool.tray' }),   // MW.1797 (mep-ui.js)
  C('mep.valve', 'model', 'bi-hourglass', '[data-mtool="valve"]', { draw: true, label: 'mep.tool.valve' }),
  C('mep.weld', 'model', 'bi-record-circle', '[data-mtool="weld"]', { draw: true, label: 'mep.tool.weld' }),
  C('mep.equipment', 'model', 'bi-box', '[data-mtool="equip"]', { draw: true, label: 'mep.tool.equip' }),
  C('mep.catalog', 'model', 'bi-grid-3x3-gap', '[data-mcat-open=""]', { label: 'mep.cat.tool' }),
  C('model.family', 'model', 'bi-box-seam', '[data-mtool="family"]', { draw: true, label: 'fam.tool' }),
  // 0.12.2 FX.717 (message fixes, suggestion 2350; plan-annos-ui.js): dimensions between any points, chains, angles, spot levels, text and leaders
  C('annot.dim', 'model', 'bi-arrows-expand', '[data-mtool="dimPts"]', { draw: true }),
  C('annot.chain', 'model', 'bi-distribute-horizontal', '[data-mtool="dimChain"]', { draw: true }),
  C('annot.wallchain', 'model', 'bi-rulers', '[data-mtool="dimWall"]', { draw: true }),
  C('annot.angle', 'model', 'bi-triangle', '[data-mtool="dimAngle"]', { draw: true }),
  C('annot.addpoint', 'model', 'bi-plus-circle', '[data-dimpt="add"]', { draw: true, keyOnly: true }),   // MW.1698: on a picked plan dimension (command search, right-click menu)
  C('annot.removepoint', 'model', 'bi-dash-circle', '[data-dimpt="remove"]', { draw: true, keyOnly: true }),
  C('annot.spot', 'model', 'bi-crosshair', '[data-mtool="spot"]', { draw: true }),
  C('annot.text', 'model', 'bi-fonts', '[data-mtool="noteText"]', { draw: true }),
  C('annot.leader', 'model', 'bi-arrow-up-left-circle', '[data-mtool="noteLeader"]', { draw: true }),
  C('annot.leader.straighten', 'model', 'bi-arrow-up-right', '[data-tag-straighten]', { draw: true }),   // MW.1706 (tag-arrange-ui.js)
  C('annot.tagmark', 'model', 'bi-tag', '[data-mtool="tagMark"]', { draw: true, label: 'annos.tool.tagmark' }),   // 0.14 MW.85
  C('annot.taglike', 'model', 'bi-tags', '[data-mtool="tagLike"]', { draw: true, label: 'annos.tool.taglike' }),
  C('annot.tagall', 'model', 'bi-tags-fill', '[data-mtool="tagAll"]', { draw: true, label: 'annos.tool.tagall' }),   // 0.14 MW.85: tag every untagged door, window and wall in the view
  C('annot.tagtread', 'model', 'bi-bar-chart-steps', '[data-mtool="tagTread"]', { draw: true, label: 'stairno.tool.tread' }),   // MW.601
  C('wall.refdimension', 'model', 'bi-arrows', '[data-mtool="wallDimension"]', { draw: true, label: 'dimension.title' }),
  // 0.10 (bk-tools-a-10): rooms, areas, openings through floors, model groups (spaces-ui.js adds the buttons to the Rooms menu of the Draw bar)
  C('room.draw', 'model', 'bi-bounding-box-circles', '[data-mtool="drawroom"]', { draw: true, label: 'roomdraw.tool.drawroom' }),   // 0.14 MW.265 (room-draw-ui.js)
  C('room.join', 'model', 'bi-union', '[data-mtool="joinrooms"]', { draw: true, label: 'roomdraw.tool.joinrooms' }),
  C('room.finishwalls', 'model', 'bi-border-inner', '[data-mtool="finishwalls"]', { draw: true, label: 'roomdraw.tool.finishwalls' }),
  C('room.place', 'model', 'bi-door-open', '[data-mtool="room"]', { draw: true, label: 'spaces.tool.room' }),
  C('room.separator', 'model', 'bi-distribute-horizontal', '[data-mtool="roomsep"]', { draw: true, label: 'spaces.tool.roomsep' }),
  C('room.tag', 'model', 'bi-tag', '[data-mtool="tagroom"]', { draw: true, label: 'spaces.tool.tagroom' }),
  C('area.place', 'model', 'bi-bounding-box', '[data-mtool="area"]', { draw: true, label: 'spaces.tool.area' }),
  C('area.boundary', 'model', 'bi-border-outer', '[data-mtool="areabound"]', { draw: true, label: 'spaces.tool.areabound' }),
  C('area.tag', 'model', 'bi-tags', '[data-mtool="tagarea"]', { draw: true, label: 'spaces.tool.tagarea' }),
  C('room.taglike', 'model', 'bi-tag-fill', '[data-mtool="taglike"]', { draw: true, label: 'spaces.tool.taglike' }),   // 0.14 MW.85 (tag-like.js, spaces-ui.js)
  C('opening.shaft', 'model', 'bi-box-arrow-down', '[data-mtool="shaft"]', { draw: true, label: 'spaces.tool.shaft' }),
  C('opening.vertical', 'model', 'bi-square', '[data-mtool="vopening"]', { draw: true, label: 'spaces.tool.vopening' }),
  C('group.model', 'model', 'bi-collection', '[data-mtool="mgroup"]', { draw: true, label: 'spaces.tool.mgroup' }),
  // 0.10 (bk-tools-b-10): curtain systems (curtain-ui.js) and the work plane with what is drawn on it (workplane-ui.js); the buttons are in the Build menu of the Draw bar
  C('curtain.system', 'model', 'bi-grid-1x2', '[data-mtool="curtain"]', { draw: true, label: 'curtain.tool.curtain' }),
  C('curtain.grid', 'model', 'bi-grid-3x3', '[data-mtool="curtaingrid"]', { draw: true, label: 'curtain.tool.curtaingrid' }),
  C('curtain.mullion', 'model', 'bi-distribute-vertical', '[data-mtool="mullion"]', { draw: true, label: 'curtain.tool.mullion' }),
  C('model.byface', 'model', 'bi-box', '[data-mtool="byface"]', { draw: true, label: 'curtain.tool.byface' }),
  C('workplane.set', 'model', 'bi-grid-3x3', '[data-mtool="workplane"]', { draw: true, label: 'wp.tool.workplane' }),
  C('workplane.show', 'model', 'bi-eye', '[data-wp-show]', { draw: true, label: 'wp.tool.show' }),
  C('workplane.reference', 'model', 'bi-border-center', '[data-mtool="refplane"]', { draw: true, label: 'wp.tool.refplane' }),
  C('workplane.viewer', 'model', 'bi-aspect-ratio', '[data-wp-viewer]', { draw: true, label: 'wp.tool.viewer' }),
  C('model.text', 'model', 'bi-badge-3d', '[data-mtool="modeltext"]', { draw: true, label: 'wp.tool.modeltext' }),
  C('model.line', 'model', 'bi-slash-lg', '[data-mtool="modelline"]', { draw: true, label: 'wp.tool.modelline' }),
];
export const GROUPS = ['file', 'edit', 'model', 'view', 'show', 'tools', 'library', 'aids', 'app'];   // 0.12.2 FX.718: 'aids' = the plan bar's snap switches

// CadCraft's own keys = the registry's (what the app does with no profile at all)
const DEFAULT_KEYS = Object.fromEntries(COMMANDS.filter((c) => c.defKeys.length && !c.fixed).map((c) => [c.id, c.defKeys.slice()]));
const CTRL_KEYS = Object.fromEntries(Object.entries(DEFAULT_KEYS).filter(([, k]) => k.every((x) => /^(Ctrl|F\d)/.test(x))));

const m = (label, items) => ({ label: 'input.m.' + label, items });
// a panel is [label, items, extra?]: extra = the 0.7 RIBBON-COMPACT fields (mixed, more) of app-input.js
const tab = (label, panels) => ({ label: 'input.m.' + label, panels: panels.map(([l, items, extra]) => ({ label: 'input.m.' + l, items, ...(extra || {}) })) });
const lg = (id) => ({ id, size: 'lg' }), sm = (id) => ({ id, size: 'sm' });   // 0.8 RIBBON-COMPACT rest (shell-08)

// 0.10 (bk-tools-a-10): the Rooms menu's tools, placed with the Draw bar's other tools in every menu style
const ROOMS_DRAW = ['room.place', 'room.separator', 'room.tag', 'area.place', 'area.boundary', 'area.tag', 'opening.shaft', 'opening.vertical', 'model.cutter', 'model.solid', 'group.model', 'room.draw', 'room.join', 'room.finishwalls', 'room.taglike'];
// 0.10 (bk-tools-b-10): curtain systems and the work plane tools, placed in every menu style
const CURTAIN_DRAW = ['curtain.system', 'curtain.grid', 'curtain.mullion', 'model.byface'];
const PLANE_DRAW = ['workplane.set', 'workplane.show', 'workplane.reference', 'workplane.viewer', 'model.text', 'model.line'];
// 0.10 BK.126: the Draw bar's other tools, placed once in every menu style
const MORE_DRAW = ['model.grid', 'model.scopebox', 'model.planregion', 'model.column', 'model.beam', 'model.beamsystem', 'model.footing', 'model.stripfooting', 'model.floorbyoutline', 'model.ramp', 'modify.trim', 'modify.corner', 'model.callout', 'tools.pmeasure', 'site.outline', 'site.buildingline', 'site.servitude', 'draft.line', 'draft.arc', 'draft.circle', 'draft.polyline', 'draft.spline', 'draft.insulation', 'draft.repeat', 'draft.guide', 'draft.rectangle', 'draft.hatch', 'draft.mask', 'draft.copytoview', 'draft.newview', 'draft.insertviews', 'mep.pipe', 'mep.duct', 'draw.tray', 'mep.valve', 'mep.weld', 'mep.equipment', 'model.family', 'wall.refdimension'];
const FILE_MENU = ['file.new', 'file.open', 'file.new-tab', 'file.open-tab', 'file.duplicate-tab', 'file.folder', 'file.documents', 'file.overview', 'file.projectinfo', 'file.responsibilities', 'file.receipt', '-', 'file.save', 'file.party-copy', 'file.share-link', 'file.standards-save', 'file.standards-read', 'file.steps-save', 'file.steps-replay', 'file.plan-cad', 'file.print', 'file.dae', 'file.obj', 'file.stl', 'file.u3d', 'file.pdf3d', 'file.gbxml', 'file.original', 'file.ifc-engine', '-', 'file.close', '-', 'app.settings', 'app.palette', 'app.help', 'app.about'];   // file.dae: File › Export Collada (0.9 SU.1125); file.plan-cad: Save the plan as DWG or DXF (SU.1994)
// 0.12.2 FX.716: every Modify command in one menu (Move and the others keep their old places too)
const MODIFY_MENU = ['modify.move', 'modify.copy', 'modify.rotate', 'modify.scale', 'modify.mirror', 'modify.array', 'modify.align', 'modify.distribute', '-', 'modify.trim', 'wall.offset', 'wall.split', '-', 'modify.replace', 'opening.todoor', 'opening.towindow', 'opening.toopening', 'modify.make-editable', 'modify.make-editable-level', '-', 'modify.pin', 'modify.unpin', 'modify.unpinall'];
const ANNOT_MENU = ['annot.dim', 'annot.chain', 'annot.wallchain', 'annot.angle', '-', 'annot.spot', 'annot.text', 'annot.leader', 'annot.leader.straighten', 'annot.tagmark', 'annot.taglike', 'annot.tagall', 'annot.tagtread', '-', 'wall.refdimension', 'view.dims', 'tools.measure', 'tools.runends', 'measure.list'];   // 0.12.2 FX.717: every annotation command in one menu
const EDIT_MENU = ['edit.undo', 'edit.redo', '-', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.paste-in-place', 'edit.duplicate', 'edit.create-similar', 'edit.match-props', 'edit.copy-levels', 'edit.paste-levels', 'edit.insert-model', 'edit.delete', '-', 'edit.select-all', 'edit.select-none'];

// 2026-12-12 (owner: "I typed RO (rotate) but it does not rotate"): the typed words are the editing styles' ALL: before, only Drafting had them, so a layout whose style was another one fell back to fuzzy label matching (RO -> Join rooms).
const TYPED = {
  'tools.sharedread': ['SHAREDREAD'], 'tools.sharedwrite': ['SHAREDWRITE'], 'tools.typetable': ['TYPETABLE'],   // MW.1339
    'model.wall': ['WALL', 'WA'], 'model.door': ['DOOR', 'DR'], 'model.window': ['WINDOW', 'WIN'], 'model.floor': ['FLOOR', 'SLAB'],
    'model.ceiling': ['CEILING'], 'model.roof': ['ROOF'], 'model.cutter': ['CUTTER'], 'model.solid': ['SOLID'], 'model.select': ['SELECT'], 'model.draw': ['DRAW', 'MODEL'],
    'build.stairsketch': ['STAIRSKETCH', 'SKETCHSTAIR'], 'model.pens': ['PENS', 'LINEWEIGHT'], 'model.traceref': ['TRACE', 'TRACEREF'], 'model.levels': ['LEVEL', 'LEVELS', 'STOREY', 'STOREYS'], 'model.picture': ['PICTURE', 'BACKGROUND'], 'modify.move': ['MOVE'], 'modify.align': ['ALIGN', 'AL'], 'modify.distribute': ['DISTRIBUTE', 'DISTR'],
    'modify.rotate': ['ROTATE', 'RO'], 'modify.scale': ['SCALE', 'SC'], 'modify.mirror': ['MIRROR', 'MI'], 'modify.array': ['ARRAY', 'AR'], 'modify.copy': ['COPY', 'CO'], 'modify.pin': ['PIN'], 'modify.replace': ['REPLACE'], 'modify.unpin': ['UNPIN'], 'modify.unpinall': ['UNPINALL'], 'modify.trim': ['TRIM', 'TR', 'EXTEND'], 'wall.offset': ['OFFSET', 'O'], 'wall.split': ['SPLITWALL', 'BREAK'], 'wall.circle': ['WALLCIRCLE'], 'wall.ellipse': ['WALLELLIPSE'], 'wall.curve': ['WALLCURVE'],
    'draw.tray': ['CABLETRAY', 'TRAY'], 'room.draw': ['DRAWROOM'], 'room.join': ['JOINROOMS'], 'room.finishwalls': ['FINISHWALLS'], 'room.taglike': ['TAGLIKE'], 'draft.guide': ['GUIDE', 'GUIDELINE', 'CONSTRUCTIONLINE', 'XLINE'], 'model.planregion': ['PLANREGION'],
    'edit.undo': ['U', 'UNDO'], 'edit.redo': ['REDO'], 'edit.copy': ['COPYCLIP'], 'edit.cut': ['CUTCLIP'], 'edit.paste': ['PASTECLIP'],
    'edit.paste-in-place': ['PASTEORIG'], 'edit.duplicate': ['DUPLICATE', 'DUP'], 'edit.delete': ['ERASE', 'E'], 'edit.select-all': ['SELECTALL', 'AI_SELALL'],
    'annot.dim': ['DIM', 'DIMLINEAR', 'DIMALIGNED'], 'annot.chain': ['DIMCHAIN', 'DIMCONTINUE'], 'annot.wallchain': ['DIMWALL'], 'annot.angle': ['DIMANGLE', 'DIMANG'], 'annot.spot': ['SPOT', 'SPOTLEVEL'], 'annot.text': ['TEXT', 'MTEXT', 'DTEXT'], 'annot.leader': ['LEADER', 'QLEADER'], 'annot.leader.straighten': ['STRAIGHTEN', 'STRAIGHTENLEADERS'], 'annot.tagmark': ['TAGMARK', 'DOORTAG', 'TAG'], 'annot.taglike': ['TAGLIKEMARK', 'TAGLIKETHIS'], 'annot.tagall': ['TAGALL', 'TAGUNTAGGED', 'TAGMATERIAL'], 'annot.tagtread': ['TAGTREAD', 'TAGSTEP'], 'view.dims': ['DIMS', 'DIMSHOW'], 'tools.measure': ['DIST', 'DI', 'MEASURE'], 'view.fit': ['ZOOM', 'Z', 'ZE'], 'view.top': ['TOP'], 'view.front': ['FRONT'],
    'view.side': ['SIDE'], 'view.3d': ['3D'], 'view.plan': ['PLAN'], 'view.split': ['SPLIT', 'VPORTS'], 'view.section': ['SECTION', 'SECTIONPLANE'],
    'view.secbox': ['SECTIONBOX'], 'view.services': ['SERVICES', 'SERVICESVIEW'], 'view.walk': ['WALK', '3DWALK'], 'view.render': ['RENDER'], 'view.live': ['LIVEVIEW'], 'view.vr': ['VR'], 'file.glb': ['GLB'], 'file.gltf': ['GLTFOUT'], 'file.usd': ['USDOUT', 'USD'], 'file.dae': ['COLLADA', 'DAEOUT', 'KMZOUT'], 'file.fbx': ['FBXOUT', 'FBX'], 'file.obj': ['OBJOUT'], 'file.stl': ['STLOUT'], 'file.u3d': ['U3DOUT'], 'file.pdf3d': ['3DPDFOUT', 'PDF3D'], 'file.gbxml': ['GBXMLOUT', 'GBXML'], 'tools.paint': ['PAINT', 'MATERIALS'], 'view.views': ['VIEWS', 'VIEW'], 'view.edges': ['EDGES'], 'view.spaces': ['SPACES', 'ROOMS'],
    'vis.hide': ['HIDEOBJECTS', 'HIDE'], 'vis.isolate': ['ISOLATEOBJECTS', 'ISOLATE'], 'vis.ghost': ['GHOST'], 'vis.all': ['UNISOLATEOBJECTS', 'UNHIDE'],
    'library.open': ['INSERT', 'I', 'LIBRARY'], 'library.equipment': ['EQUIPMENT'], 'library.updates': ['UPDATES'], 'library.credits': ['CREDITS'],
    'file.new': ['NEW'], 'file.open': ['OPEN'], 'file.folder': ['OPENFOLDER'], 'file.documents': ['DOCUMENTS', 'VAULT'], 'file.overview': ['PROJECT', 'OVERVIEW'], 'file.save': ['SAVE', 'QSAVE', 'SAVEAS'], 'file.print': ['PLOT', 'PRINT'], 'file.standards-save': ['SAVESTANDARDS', 'STANDARDSOUT'], 'file.standards-read': ['READSTANDARDS', 'STANDARDSIN'], 'file.steps-save': ['SAVESTEPS'], 'file.steps-replay': ['REPLAYSTEPS'],
    'app.settings': ['OPTIONS', 'SETTINGS'], 'app.help': ['HELP'], 'view.cloud': ['POINTCLOUD'], 'view.maps': ['MAP'], 'tools.handoff': ['DETAILCRAFT'], 'tools.ids': ['IDS', 'IDSCHECK'], 'tools.audit': ['AUDIT'], 'tools.dashboard': ['DASHBOARD'], 'tools.markchecked': ['MARKCHECKED'], 'tools.siteprogress': ['SITEPROGRESS'], 'tools.workstatus': ['WORKSTATUS'],
    'build.roofplane': ['ROOFPLANE'], 'build.dormer': ['DORMER'], 'build.foundation': ['FOUNDATION', 'FOOTING'], 'build.stair': ['STAIR'], 'build.railing': ['RAILING'], 'build.countertop': ['COUNTERTOP'],
    'build.framing': ['FRAMING', 'FRAME'], 'build.panels': ['PANELS', 'PANELDRAW'], 'build.electrical': ['ELECTRICAL', 'ELINSTALL'], 'build.seatdevices': ['SEATDEVICES'], 'build.symbols': ['SYMBOLS', 'SYMBOL'], 'build.symbollink': ['SYMBOLLINK'], 'build.terrain': ['TERRAIN', 'TOPO'], 'build.pad': ['PAD'], 'build.paving': ['PAVING'],
    'build.section': ['SECTIONLINE'], 'build.elevation': ['ELEVATION', 'ELEVATIONMARK'], 'file.sheets': ['SHEETS', 'SHEETSET', 'PUBLISH'], 'sheet.selection': ['SHEETSEL', 'SELECTIONSHEET'], 'tools.takeoff': ['TAKEOFF'], 'file.receipt': ['RECEIPT', 'OPENINGRECEIPT', 'IMPORTREPORT'], 'tools.runends': ['RUNENDS', 'ENDMEASURE', 'MEASUREENDS'], 'tools.numberrules': ['NUMBERRULE', 'NUMBERBYRULE', 'RENUMBER', 'MARKS'], 'tools.fee-time': ['FEETIME', 'TIME', 'TIMESHEET', 'HOURS', 'FEE', 'BUDGET', 'STAGE'],
};

export const STYLES = {
  cadcraft: {
    format: 'cadcraft-input', version: 1, id: 'cadcraft', name: 'input.style.cadcraft', builtin: true, layout: 'toolbar',
    typed: TYPED,
    keys: DEFAULT_KEYS,
    mouse: { wheel: 1, zoomSpeed: 1, pan2d: ['middle', 'right'], orbit3d: null },   // null: each 3D view as it is
  },
  home: {
    format: 'cadcraft-input', version: 1, id: 'home', name: 'input.style.home', builtin: true, layout: 'menubar',
    typed: TYPED,
    menus: [
      m('file', [...FILE_MENU.slice(0, 9), 'file.sheets', 'sheet.selection', ...FILE_MENU.slice(9)]),
      m('edit', EDIT_MENU),
      m('modify', MODIFY_MENU),
      m('build', ['model.draw', 'model.levels', '-', 'model.select', 'model.wall', 'model.door', 'model.window', 'model.niche', 'model.hardware', 'model.cutter', 'model.solid', '-', 'model.floor', 'model.ceiling', 'model.ceilingbyoutline', 'model.hatch', 'model.roof', '-', 'build.roofplane', 'build.dormer', 'build.foundation', 'build.stair', 'build.railing', 'build.countertop', 'build.framing', 'build.panels', 'build.electrical', 'build.seatdevices', 'mep.catalog', 'build.symbols', 'build.symbollink', '-', 'build.terrain', 'build.pad', 'build.paving', '-', 'build.section', 'build.elevation', '-', 'build.stairsketch', 'model.pens', 'model.traceref', 'model.picture', 'modify.move', 'modify.align', 'modify.distribute', '-', ...MORE_DRAW]),
      m('walls', ['wall.rect', 'wall.rectrot', 'wall.polygon', 'wall.arccentre', 'wall.arctangent', 'wall.pick', 'wall.trace', 'wall.circle', 'wall.ellipse', 'wall.curve', 'wall.split', 'wall.delsegment', 'wall.connect', 'wall.offset', 'wall.boxstretch', 'wall.alignlock', 'wall.joinstyle', 'wall.disallow', 'wall.layerpriority', 'join.join', 'join.unjoin', 'join.switch', 'wall.swaptype', 'wall.attach', 'wall.profile', 'wall.slant', 'wall.opening']),   // 0.10: the wall tools in a menu of their own (Build went over the 80-item limit)
      m('rooms', ROOMS_DRAW),   // 0.10 (bk-tools-a-10): a menu of its own (Build is near the 80-item limit)
      m('curtain', CURTAIN_DRAW), m('workplane', PLANE_DRAW),   // 0.10 (bk-tools-b-10): curtain systems; the work plane and what is drawn on it
      m('library', ['library.open', 'library.equipment', 'library.updates', 'library.credits']),
      m('3d', ['view.3d', 'view.split', 'view.viewsets', '-', 'view.fit', 'view.top', 'view.front', 'view.side', '-', 'view.walk', 'view.views', 'view.section', 'section.addjog', 'section.removejogs', 'view.secbox', 'view.structure.off', 'view.structure.fade', 'view.structure.hide', 'view.explode', 'view.services', 'view.mapplan', '-', 'view.render', 'view.live', 'view.livewindow', 'view.vr', 'file.glb', 'file.gltf', 'file.usd', 'file.dae', 'file.fbx', 'file.obj', 'file.stl', 'file.u3d', 'file.pdf3d', 'file.gbxml', 'file.original', 'file.ifc-engine']),
      m('annotation', ANNOT_MENU),
      m('cad', ['view.dims', 'tools.measure', 'tools.runends', 'measure.list']),
      m('tools', ['tools.paint', 'build.terrainbrush', '-', 'tools.takeoff', 'tools.numberrules', 'tools.ownpsets', 'tools.fee-time', 'tools.appraisal', 'tools.handoff', 'tools.ids', 'tools.audit', 'tools.dashboard', 'tools.markchecked', 'tools.siteprogress', 'tools.workstatus', 'view.cloud', 'view.register', 'view.maps', '-', 'model.classification', 'model.typepacks']),   // 0.10 BK.94 / BK.97: here because Build is at the 80-item limit
      m('view', ['view.side-by-side', 'view.plan', 'view.planfit', 'view.tiles2', 'view.tiles3', 'view.tiles4', '-', 'view.edges', 'view.display.shaded', 'view.display.edges', 'view.display.wireframe', 'display.halftone', 'display.seethrough', 'display.normal', 'view.spaces', '-', 'vis.hide', 'vis.isolate', 'vis.ghost', 'vis.all']),
    ],
    bar: ['model.select', '-', 'model.wall', 'model.door', 'model.window', 'model.floor', 'model.roof', '-', 'view.plan', 'view.split', 'view.3d', '-', 'edit.undo', 'edit.redo', 'library.open'],
    labels: { 'model.select': 'input.lbl.home.select', 'model.draw': 'input.lbl.home.draw', 'library.open': 'input.lbl.home.library', 'view.3d': 'input.lbl.home.3d', 'view.plan': 'input.lbl.home.plan', 'library.equipment': 'input.lbl.home.equipment' },
    keys: { ...DEFAULT_KEYS, 'library.open': ['Ctrl+L'], 'view.3d': ['F9'], 'view.plan': ['F10'], 'view.split': ['F11'] },
    mouse: { wheel: 1, zoomSpeed: 1, pan2d: ['right', 'middle'], orbit3d: { left: 'orbit', middle: 'pan', right: 'pan' } },
  },
  ribbon: {
    format: 'cadcraft-input', version: 1, id: 'ribbon', name: 'input.style.ribbon', builtin: true, layout: 'ribbon',
    typed: TYPED,
    menus: [m('file', FILE_MENU)],
    quick: ['file.open', 'file.save', 'edit.undo', 'edit.redo'],
    tabs: [
      tab('architecture', [['select', [lg('model.select'), sm('modify.move'), sm('modify.rotate'), sm('modify.mirror')]], ['build',   // 2026-12-12 (owner: "there should be a rotate icon tool"): Move, Rotate and Mirror beside Select on the first tab, not only on Modify
     [lg('model.wall'), sm('model.door'), sm('model.window'), sm('model.floor')], { more: ['model.niche', 'model.hardware', 'model.cutter', 'model.solid', 'model.ceiling', 'model.ceilingbyoutline', 'model.hatch', 'model.roof', 'wall.rect', 'wall.rectrot', 'wall.polygon', 'wall.arccentre', 'wall.arctangent', 'wall.pick', 'wall.trace', 'wall.circle', 'wall.ellipse', 'wall.curve', 'wall.split', 'wall.delsegment', 'wall.connect', 'wall.offset', 'wall.boxstretch', 'wall.alignlock', 'wall.joinstyle', 'wall.disallow', 'wall.layerpriority', 'join.join', 'join.unjoin', 'join.switch', 'wall.swaptype', 'model.classification', 'model.typepacks', 'wall.attach', 'wall.profile', 'wall.slant', 'wall.opening'] }], ['residential', [lg('build.roofplane'), sm('build.dormer'), sm('build.foundation'), sm('build.stair')], { more: ['build.railing', 'build.countertop', 'build.framing', 'build.panels', 'build.electrical', 'build.seatdevices', 'mep.catalog', 'build.symbols', 'build.symbollink'] }], ['site', [lg('build.terrain'), sm('build.pad'), sm('build.paving'), sm('build.terrainbrush')]], ['model', ['model.draw', 'model.levels'], { more: MORE_DRAW }], ['rooms', [lg('room.place'), sm('room.separator'), sm('room.tag')], { more: ROOMS_DRAW.slice(3) }], ['curtain', [lg('curtain.system'), sm('curtain.grid'), sm('curtain.mullion')], { more: ['model.byface'] }], ['workplane', [lg('workplane.set'), sm('workplane.show'), sm('workplane.reference')], { more: ['workplane.viewer', 'model.text', 'model.line'] }]]),
      tab('insert', [['library', [lg('library.open'), sm('library.equipment'), sm('library.updates'), sm('library.credits')]], ['open', ['file.open', 'file.folder', 'file.documents', 'file.new']], ['link', ['tools.handoff', 'view.cloud', 'view.register', 'view.maps']]]),
      tab('annotate', [['dimension', [lg('annot.dim'), sm('annot.chain'), sm('annot.wallchain'), sm('annot.angle')], { more: ['wall.refdimension', 'view.dims', 'tools.measure', 'tools.runends', 'measure.list'] }], ['notes', [lg('annot.text'), sm('annot.leader'), sm('annot.spot')], { more: ['annot.leader.straighten', 'annot.tagmark', 'annot.taglike', 'annot.tagall', 'annot.tagtread'] }], ['sections', ['build.section', 'section.addjog', 'section.removejogs', 'build.elevation']]]),
      tab('modify', [['arrange', [lg('modify.move'), sm('modify.rotate'), sm('modify.scale'), sm('modify.mirror'), sm('modify.align')], { more: ['modify.copy', 'modify.array', 'modify.distribute', 'modify.trim', 'wall.offset', 'wall.split', 'modify.replace', 'opening.todoor', 'opening.towindow', 'opening.toopening', 'modify.make-editable', 'modify.make-editable-level', 'model.traceref', 'build.stairsketch', 'model.pens', 'model.picture'] }], ['pin', [lg('modify.pin'), sm('modify.unpin'), sm('modify.unpinall')]], ['clipboard', ['edit.cut', 'edit.copy', 'edit.paste', 'edit.paste-in-place', 'edit.duplicate', 'edit.create-similar', 'edit.match-props', 'edit.copy-levels', 'edit.paste-levels', 'edit.insert-model', 'edit.delete']], ['selection', ['edit.select-all', 'edit.select-none']]]),
      tab('view', [['views', ['view.plan', 'view.split', 'view.3d', 'view.tiles2', 'view.tiles3', 'view.tiles4', 'view.viewsets', 'view.planfit', 'view.side-by-side']], ['navigate', ['view.fit', 'view.top', 'view.front', 'view.side', 'view.walk', 'view.views']], ['graphics', ['view.edges', 'view.display.shaded', 'view.display.edges', 'view.display.wireframe', 'display.halftone', 'display.seethrough', 'display.normal', 'view.spaces', 'view.section', 'view.secbox']], ['visibility', ['vis.hide', 'vis.isolate', 'vis.ghost', 'vis.all', 'view.structure.off', 'view.structure.fade', 'view.structure.hide', 'view.explode', 'view.services', 'view.mapplan']]]),
      tab('output', [['print', ['file.print', 'file.sheets', 'file.save'], { more: ['sheet.selection'] }], ['render', ['tools.paint', 'view.render', 'view.live', 'view.livewindow', 'view.vr', 'file.glb', 'file.gltf', 'file.usd', 'file.dae', 'file.fbx', 'file.obj', 'file.stl', 'file.u3d', 'file.pdf3d', 'file.gbxml', 'file.original', 'file.ifc-engine']], ['quantities', ['tools.takeoff']]]),
    ],
    labels: { 'model.select': 'input.lbl.ribbon.select', 'view.3d': 'input.lbl.ribbon.3d', 'view.plan': 'input.lbl.ribbon.plan' },
    keys: {
      ...CTRL_KEYS,
      'model.select': ['M D'], 'model.wall': ['W A'], 'model.door': ['D R'], 'model.window': ['W N'], 'model.floor': ['F L'],
      'model.ceiling': ['C L'], 'model.roof': ['R F'], 'view.dims': ['D I'], 'tools.measure': ['M E'], 'view.section': ['S C'],
      'view.secbox': ['B X'], 'vis.hide': ['H H'], 'vis.isolate': ['H I'], 'vis.ghost': ['H G'], 'vis.all': ['H R'],
      'view.fit': ['Z F'], 'view.3d': ['3 D'], 'view.plan': ['P L'], 'view.walk': ['W K'],
    },
    mouse: { wheel: 1, zoomSpeed: 1, pan2d: ['middle'], orbit3d: { left: 'none', middle: 'pan', right: 'none' } },
  },
  drafting: {
    format: 'cadcraft-input', version: 1, id: 'drafting', name: 'input.style.drafting', builtin: true, layout: 'ribbon', commandLine: true,
    menus: [m('file', FILE_MENU)],
    quick: ['file.new', 'file.open', 'file.save', 'file.print', 'edit.undo', 'edit.redo'],
    tabs: [
      tab('home', [['draw', [lg('model.wall'), sm('model.door'), sm('model.window'), sm('model.floor')], { more: ['model.niche', 'model.hardware', 'model.cutter', 'model.solid', 'model.ceiling', 'model.ceilingbyoutline', 'model.hatch', 'model.roof', 'wall.rect', 'wall.rectrot', 'wall.polygon', 'wall.arccentre', 'wall.arctangent', 'wall.pick', 'wall.trace', 'wall.circle', 'wall.ellipse', 'wall.curve', 'wall.split', 'wall.delsegment', 'wall.connect', 'wall.offset', 'wall.boxstretch', 'wall.alignlock', 'wall.joinstyle', 'wall.disallow', 'wall.layerpriority', 'join.join', 'join.unjoin', 'join.switch', 'wall.swaptype', 'model.classification', 'model.typepacks', 'wall.attach', 'wall.profile', 'wall.slant', 'wall.opening'] }], ['residential', [lg('build.roofplane'), sm('build.dormer'), sm('build.foundation'), sm('build.stair')], { more: ['build.railing', 'build.countertop', 'build.framing', 'build.panels', 'build.electrical', 'build.seatdevices', 'mep.catalog', 'build.symbols', 'build.symbollink', 'build.terrain', 'build.terrainbrush', 'build.pad', 'build.paving', 'build.section', 'section.addjog', 'section.removejogs', 'build.elevation'] }], ['modify', [lg('modify.move'), sm('modify.rotate'), sm('modify.mirror'), sm('model.select')], { more: ['modify.copy', 'modify.scale', 'modify.array', 'modify.align', 'modify.distribute', 'modify.trim', 'wall.offset', 'opening.todoor', 'opening.towindow', 'opening.toopening', 'modify.replace', 'modify.make-editable', 'modify.make-editable-level', 'modify.pin', 'modify.unpin', 'modify.unpinall', 'build.stairsketch', 'model.pens', 'model.traceref', 'model.picture', 'edit.copy', 'edit.paste', 'edit.duplicate', 'edit.create-similar', 'edit.match-props', 'edit.copy-levels', 'edit.paste-levels', 'edit.insert-model', 'edit.delete'] }], ['annotation', ['view.dims', 'tools.measure']], ['levels', ['model.draw', 'model.levels'], { more: MORE_DRAW }], ['rooms', [lg('room.place'), sm('room.separator'), sm('room.tag')], { more: ROOMS_DRAW.slice(3) }], ['curtain', [lg('curtain.system'), sm('curtain.grid'), sm('curtain.mullion')], { more: ['model.byface'] }], ['workplane', [lg('workplane.set'), sm('workplane.show'), sm('workplane.reference')], { more: ['workplane.viewer', 'model.text', 'model.line'] }]]),
      tab('annotate', [['dimension', [lg('annot.dim'), sm('annot.chain'), sm('annot.wallchain'), sm('annot.angle')], { more: ['wall.refdimension', 'view.dims', 'tools.measure', 'tools.runends', 'measure.list'] }], ['notes', [lg('annot.text'), sm('annot.leader'), sm('annot.spot')], { more: ['annot.leader.straighten', 'annot.tagmark', 'annot.taglike', 'annot.tagall', 'annot.tagtread'] }]]),
      tab('insert', [['block', [lg('library.open'), sm('library.equipment'), sm('library.updates'), sm('library.credits')]], ['reference', ['tools.handoff', 'view.cloud', 'view.register', 'view.maps']]]),
      tab('view', [['viewports', ['view.plan', 'view.split', 'view.3d', 'view.tiles2', 'view.tiles3', 'view.tiles4', 'view.viewsets', 'view.planfit', 'view.side-by-side']], ['navigate', ['view.fit', 'view.top', 'view.front', 'view.side', 'view.walk', 'view.views']], ['visual', ['view.edges', 'view.display.shaded', 'view.display.edges', 'view.display.wireframe', 'display.halftone', 'display.seethrough', 'display.normal', 'view.spaces', 'view.section', 'view.secbox', 'view.structure.off', 'view.structure.fade', 'view.structure.hide', 'view.explode', 'view.services', 'view.mapplan', 'vis.hide', 'vis.isolate', 'vis.ghost', 'vis.all']]]),
      tab('output', [['plot', ['file.print', 'file.sheets', 'file.save'], { more: ['sheet.selection'] }], ['render', ['tools.paint', 'view.render', 'view.live', 'view.livewindow', 'view.vr', 'file.glb', 'file.gltf', 'file.usd', 'file.dae', 'file.fbx', 'file.obj', 'file.stl', 'file.u3d', 'file.pdf3d', 'file.gbxml', 'file.original', 'file.ifc-engine']], ['quantities', ['tools.takeoff']], ['clipboard', ['edit.cut', 'edit.paste-in-place', 'edit.select-all', 'edit.select-none']]]),
    ],
    labels: { 'library.open': 'input.lbl.drafting.insert', 'file.print': 'input.lbl.drafting.plot', 'view.3d': 'input.lbl.drafting.3d' },
    keys: { ...CTRL_KEYS },
    typed: TYPED,
    mouse: { wheel: 1, zoomSpeed: 1, pan2d: ['middle'], orbit3d: { left: 'none', middle: 'pan', right: 'none' } },
  },
  // 0.5 IP.3 (session input-apps): for people who only open and check models — the checking tools up front, the
  // authoring tools tucked in one Model menu at the end; no family (IP.4's four families each keep their own member)
  viewer: {
    format: 'cadcraft-input', version: 1, id: 'viewer', name: 'input.style.viewer', builtin: true, layout: 'menubar',
    menus: [
      m('file', ['file.open', 'file.new-tab', 'file.open-tab', 'file.duplicate-tab', 'file.folder', 'file.documents', 'file.overview', 'file.projectinfo', 'file.responsibilities', 'file.receipt', '-', 'file.save', 'file.party-copy', 'file.share-link', 'file.standards-save', 'file.standards-read', 'file.steps-save', 'file.steps-replay', 'file.plan-cad', 'file.print', 'file.sheets', 'sheet.selection', 'file.dae', 'file.obj', 'file.stl', 'file.u3d', 'file.pdf3d', 'file.gbxml', 'file.original', 'file.ifc-engine', '-', 'file.close', '-', 'app.settings', 'app.palette', 'app.help', 'app.about']),
      m('view', ['view.fit', 'view.top', 'view.front', 'view.side', 'view.side-by-side', '-', 'view.3d', 'view.plan', 'view.split', 'view.tiles2', 'view.tiles3', 'view.tiles4', 'view.viewsets', 'view.planfit', '-', 'view.walk', 'view.views', 'view.render', 'view.live', 'view.livewindow', 'view.vr', 'file.glb', 'file.gltf', 'file.usd', 'file.dae', 'file.fbx', 'file.obj', 'file.stl', 'file.u3d', 'file.pdf3d', 'file.gbxml', 'file.original', 'file.ifc-engine', '-', 'view.edges', 'view.display.shaded', 'view.display.edges', 'view.display.wireframe', 'display.halftone', 'display.seethrough', 'display.normal', 'view.spaces']),
      m('show', ['vis.hide', 'vis.isolate', 'vis.ghost', 'vis.all', '-', 'view.section', 'view.secbox', 'view.structure.off', 'view.structure.fade', 'view.structure.hide', 'view.explode', 'view.services', 'view.mapplan', '-', 'view.cloud', 'view.register', 'view.maps']),
      m('check', ['tools.measure', 'tools.runends', 'measure.list', 'view.dims', '-', 'library.equipment', 'library.updates', 'library.credits', '-', 'tools.takeoff', 'tools.numberrules', 'tools.fee-time', 'tools.appraisal', 'tools.handoff', '-', 'tools.ids', 'tools.audit', 'tools.dashboard', 'tools.markchecked', 'tools.siteprogress', 'tools.workstatus']),
      m('edit', EDIT_MENU),
      m('modify', MODIFY_MENU),
      m('model', ['file.new', 'model.draw', 'model.levels', '-', 'model.select', 'model.wall', 'wall.rect', 'wall.rectrot', 'wall.polygon', 'wall.arccentre', 'wall.arctangent', 'wall.pick', 'wall.trace', 'wall.circle', 'wall.ellipse', 'wall.curve', 'wall.split', 'wall.delsegment', 'wall.connect', 'wall.offset', 'wall.boxstretch', 'wall.alignlock', 'wall.joinstyle', 'wall.disallow', 'wall.layerpriority', 'join.join', 'join.unjoin', 'join.switch', 'wall.swaptype', 'model.classification', 'model.typepacks', 'wall.attach', 'wall.profile', 'wall.slant', 'wall.opening', 'model.door', 'model.window', 'model.niche', 'model.hardware', 'model.cutter', 'model.solid', 'model.floor', 'model.ceiling', 'model.ceilingbyoutline', 'model.hatch', 'model.roof', '-', 'build.roofplane', 'build.dormer', 'build.foundation', 'build.stair', 'build.railing', 'build.countertop', 'build.framing', 'build.panels', 'build.electrical', 'build.seatdevices', 'mep.catalog', 'build.symbols', 'build.symbollink', '-', 'build.terrain', 'build.terrainbrush', 'build.pad', 'build.paving', 'build.section', 'section.addjog', 'section.removejogs', 'build.elevation', '-', 'build.stairsketch', 'model.pens', 'model.traceref', 'model.picture', 'modify.move', 'modify.align', 'modify.distribute', '-', 'library.open', 'tools.paint', '-', 'tools.ids']),
      m('annotation', ['annot.dim', 'annot.chain', 'annot.wallchain', 'annot.angle', '-', 'annot.spot', 'annot.text', 'annot.leader', 'annot.leader.straighten', 'annot.tagmark', 'annot.taglike', 'annot.tagall', 'annot.tagtread']),   // 0.12.2 FX.717; the three tag commands 2026-12-10 (test-app-input)
      m('draw', [...MORE_DRAW, ...ROOMS_DRAW, ...CURTAIN_DRAW, ...PLANE_DRAW]),   // 0.10 BK.126: a menu of its own (the Model menu is at the 80-item limit)
    ],
    bar: ['file.open', 'file.folder', '-', 'view.fit', 'view.top', 'view.front', 'view.side', '-', 'view.section', 'tools.measure', '-', 'vis.hide', 'vis.isolate', 'vis.ghost', 'vis.all', '-', 'view.walk'],
    labels: { 'model.draw': 'input.lbl.viewer.draw' },
    keys: { ...DEFAULT_KEYS },
    mouse: { wheel: 1, zoomSpeed: 1, pan2d: ['middle', 'right'], orbit3d: null },
  },
};
// 0.14 MW.363 (two key sets, keys only: the menu layout is the default style's): named by the kind of program, never for a product.
// 'bldg-keys': two-letter keys for people who come from another building modeler; 'pushpull-keys': single letters for people who come from a push and pull modeler.
// Delete stays the Delete key in all of them (a fixed command takes no other key). Each assigns only what is listed here (plus the Ctrl and F keys every style keeps); Settings lists them before they are chosen. A person's own styles keep their own keys.
const BLDG_KEYS = {
  'model.select': ['S E'], 'model.wall': ['W L'], 'model.door': ['D R'], 'model.window': ['W D'], 'model.floor': ['S L'], 'model.ceiling': ['C G'], 'model.roof': ['R O'],
  'model.column': ['C O'], 'model.beam': ['B M'], 'build.stair': ['S T'], 'build.railing': ['R L'], 'model.levels': ['L V'], 'room.draw': ['R M'],
  'modify.move': ['M V'], 'modify.copy': ['C P'], 'modify.rotate': ['R T'], 'modify.mirror': ['M R'], 'modify.scale': ['S C'], 'modify.align': ['A L'], 'modify.trim': ['T R'], 'modify.array': ['A Y'],
  'edit.duplicate': ['D P'], 'annot.leader.straighten': ['L S'], 'annot.dim': ['D M'], 'annot.text': ['T X'], 'tools.measure': ['M S'],
  'view.plan': ['P N'], 'view.3d': ['T D'], 'view.fit': ['Z E'], 'view.section': ['S N'], 'vis.hide': ['H D'], 'vis.isolate': ['I S'], 'vis.all': ['S A'],
};
const PUSHPULL_KEYS = {
  'model.line': ['L'], 'wall.rect': ['R'], 'wall.circle': ['C'], 'wall.arccentre': ['A'], 'wall.offset': ['F'], 'model.wall': ['W'], 'model.door': ['D'], 'model.window': ['N'],
  'modify.move': ['M'], 'modify.rotate': ['Q'], 'modify.scale': ['S'], 'tools.paint': ['B'], 'tools.measure': ['T'], 'annot.dim': ['J'], 'annot.text': ['X'],
  'view.fit': ['Z'], 'vis.hide': ['H'], 'vis.isolate': ['I'], 'view.section': ['U'], 'model.floor': ['G'], 'model.roof': ['O'],
};
STYLES.bldgkeys = { format: 'cadcraft-input', version: 1, id: 'bldgkeys', name: 'input.style.bldgkeys', builtin: true, layout: 'toolbar', keys: { ...CTRL_KEYS, ...BLDG_KEYS }, mouse: { ...STYLES.cadcraft.mouse } };
STYLES.pushpullkeys = { format: 'cadcraft-input', version: 1, id: 'pushpullkeys', name: 'input.style.pushpullkeys', builtin: true, layout: 'toolbar', keys: { ...CTRL_KEYS, ...PUSHPULL_KEYS }, mouse: { ...STYLES.cadcraft.mouse } };
// 0.16 MW.1155 (two more key sets, keys only): 'draft-keys' for people who come from a drafting program, 'mesh-keys' for people who come from a mesh modeler.
// Drafting: a first key of a pair is never also a single key of the set (so M is only the start of M V and M I, T of T R and T X), W starts a wall (the nearest free letter).
// Mesh: number keys 1, 3, 7 and the period are bindable (the word Home reads as four letter keys in the shared key code, so Fit is the period key) here; Wall, Door and Window take the free letters W, D and N. The Ctrl and F keys stay.
const DRAFT_KEYS = {
  'model.line': ['L'], 'modify.move': ['M V'], 'modify.copy': ['C O'], 'modify.rotate': ['R O'], 'modify.mirror': ['M I'], 'modify.scale': ['S C'], 'modify.trim': ['T R'],
  'wall.offset': ['O'], 'annot.dim': ['D I'], 'annot.text': ['T X'], 'view.fit': ['Z E'], 'model.wall': ['W'],
};
const MESH_KEYS = {
  'modify.move': ['G'], 'modify.rotate': ['R'], 'modify.scale': ['S'], 'edit.duplicate': ['Shift+D', 'Ctrl+D'], 'vis.hide': ['H'], 'vis.all': ['Alt+H'],
  'view.front': ['1'], 'view.side': ['3'], 'view.top': ['7'], 'view.fit': ['.'], 'model.wall': ['W'], 'model.door': ['D'], 'model.window': ['N'],
};
STYLES.draftkeys = { format: 'cadcraft-input', version: 1, id: 'draftkeys', name: 'input.style.draftkeys', builtin: true, layout: 'toolbar', keys: { ...CTRL_KEYS, ...DRAFT_KEYS }, mouse: { ...STYLES.cadcraft.mouse } };
STYLES.meshkeys = { format: 'cadcraft-input', version: 1, id: 'meshkeys', name: 'input.style.meshkeys', builtin: true, layout: 'toolbar', keys: { ...CTRL_KEYS, ...MESH_KEYS }, mouse: { ...STYLES.cadcraft.mouse } };
// 0.16 MW.1786 (a fifth key set, keys only): for people who come from a building modeler that works with Ctrl and a letter and the function keys.
// The default style's keys stay for everything not named here (that kind of program gives the drawing tools no keys). Ctrl+D is Move here, so Duplicate
// takes Ctrl+Alt+D; Ctrl+K is Scale, so Find a command takes Ctrl+Alt+K; F3 is the 3D view, so the object snap switch has no key in this set.
const MODBLDG_KEYS = {
  'modify.move': ['Ctrl+D'], 'modify.copy': ['Ctrl+Shift+D'], 'modify.rotate': ['Ctrl+E'], 'modify.mirror': ['Ctrl+M'], 'modify.array': ['Ctrl+U'], 'modify.scale': ['Ctrl+K'],
  'edit.duplicate': ['Ctrl+Alt+D'], 'app.palette': ['Ctrl+Alt+K'], 'view.plan': ['F2'], 'view.3d': ['F3'], 'view.fit': ["Ctrl+'"], 'tools.measure': ['M'],
};
const { osnap: _noOsnap, ...MODBLDG_BASE } = DEFAULT_KEYS;
STYLES.modbldgkeys = { format: 'cadcraft-input', version: 1, id: 'modbldgkeys', name: 'input.style.modbldgkeys', builtin: true, layout: 'toolbar', keys: { ...MODBLDG_BASE, ...MODBLDG_KEYS }, mouse: { ...STYLES.cadcraft.mouse } };
export const STYLE_ORDER = ['cadcraft', 'home', 'ribbon', 'drafting', 'viewer', 'bldgkeys', 'pushpullkeys', 'draftkeys', 'meshkeys', 'modbldgkeys'];

/** IP.4: each style's family ("use this style in every app"). */
export const FAMILY = { cadcraft: 'own', home: 'menus', ribbon: 'ribbon', drafting: 'classic' };
/** Where a person's styles are kept (IP.1's key: their styles stay). */
export const STORE = 'bimcraft.input';

/**
 * The page side the shell asks for (app-input-ui.js): the toolbar, why a command can't run, Draw turned on first for the
 * plan's tools, the keys a running tool keeps, and the mouse handed to the views (input-mouse.js). bimcraft.js sets
 * window.ccInputHooks = { status, download, busy } (placing or walking keeps its letter keys).
 */
export function hooks({ root, t }) {
  // MW.363: the words other programs use for these commands (palette-words.json; command id → words) for Find a command
  fetch(new URL('./palette-words.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((m) => { if (m && window.ccPalette) window.ccPalette.setWords(m); }).catch(() => {});
  const drawOn = () => root.querySelector('[data-model-toggle]')?.getAttribute('aria-pressed') === 'true';
  const toggle = () => root.querySelector('[data-model-toggle]');
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  // 2026-12-12 (owner: "I should be able to draw immediately - perhaps the create new modal needs to show"): with nothing open, a DRAWING tool (a [data-mtool]
  // command: Wall, Door, Window, Floor ...) is not greyed out; picking it opens the New building dialog and, once the building exists, goes on into the tool.
  const isTool = (c) => !!c.draw && c.group === 'model' && /^\[data-(mtool=|mep-tray\])/.test(c.sel || '');
  return {
    toolbar: () => root.querySelector('[data-toolbar]'),
    why(c, b, generic) {
      if (c.id === 'app.about' && !b && document.querySelector('[data-about]')) return '';   // ABT.1: the shell's About button exists only inside the Help panel; the event opens the same dialog
      if (isTool(c) && noModel(root)) return '';   // owner rule 2026-12-12: pick a drawing tool, the New building dialog starts the building (prepare)
      if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return generic(c, b);
      let hid = b.closest('[hidden]');
      // Owner 2026-11-27: Open, Open a folder, Documents and New building live in the File panel. A layout may close that panel or keep it in a tab that is
      // not showing (.ws-model-slot[hidden]); their own buttons are then hidden but still work when a ribbon, menu or key presses them, so a hidden
      // CONTAINER of the panel's section is no reason. The section itself, or anything inside it, hidden by the app still is.
      const fileSec = c.group === 'file' ? b.closest('.bc-left .bc-sec') : null;
      if (hid && fileSec && hid !== fileSec && hid.contains(fileSec)) hid = null;
      if (hid && !(c.draw && hid.matches('[data-plan-wrap], [data-plan-wrap] *'))) return hid.matches('[data-toolbar]') ? t('input.why.model') : t('shell.input.why.off');
      if (c.draw && !drawOn() && (!toggle() || toggle().closest('[hidden]'))) return t('input.why.model');
      return '';
    },
    async prepare(c) {
      if (c.id === 'app.about' && !document.querySelector('[data-about-open]')) { window.dispatchEvent(new CustomEvent('cc-about-open')); return ''; }
      if (isTool(c) && noModel(root)) { const r = await startBuilding(root, t); if (r) return r; }
      if (!c.draw || drawOn()) return '';
      if (window.bimcraftMarks3d?.takes(c.sel?.match(/^\[data-mtool="(\w+)"\]$/)?.[1])) return '';   // MW.1398: with the plan closed, the mark commands work in the 3D view
      toggle()?.click();
      await frame();
      return drawOn() ? '' : t('input.why.model');
    },
    // a running tool keeps its own keys: digits for typed lengths, H with the door and window tools
    keepKey(combo, plain) {
      const st = window.bimcraftPlan?.state, tool = st?.on ? st.tool : 'select';
      // 2026-10-24: Esc ends a running Draw tool (or its chain) — the engine's fixed Esc (Select none) took it first, in every layout
      if (combo === 'Escape' && st?.on && (tool !== 'select' || st.chain)) return true;
      // 0.10 (bk-tools-a-10): Enter finishes and Backspace steps back an outline being sketched (Shaft, Vertical Opening, Floor by outline, a separator's chain), in every layout
      if ((combo === 'Enter' || combo === 'Backspace') && st?.on && tool !== 'select') return true;
      return plain && tool !== 'select' && (/^[0-9]$/.test(combo) || (tool === 'wcurve' && combo === 'C') || ((tool === 'door' || tool === 'window') && combo === 'H'));
    },
    mouse: (m) => setMouse(m),
  };
}
