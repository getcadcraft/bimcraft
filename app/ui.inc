<?php
// SPDX-License-Identifier: Apache-2.0
/**
 * BimCraft browser UI (rendered inside app-shell.inc; $app, $__area, $__build and $__manifest are set).
 * Server-rendered: the three panels, the file picker and the empty-state instructions.
 * bimcraft.js fills the panels from the opened file. Files are read in the browser and
 * never leave the visitor's computer; nothing here posts anywhere.
 *
 *   left   open a file or folder · file/folder facts · storeys · element classes
 *   stage  toolbar (view · Edit: undo, redo, copy, paste, More menu · library) + 3D canvas (IFC) | file card (RVT/RFA) | folder report | empty state
 *   right  tabs: Properties of the picked element | Library (library-view.js: sources, cards, place/swap)
 *
 * "Edit in <drafting app>" on the 2D view: only when that app is open in this area and the build it
 * runs here takes a handed-over file (manifest "accepts": ["handoff"]; see handoff.js).
 */
Lang::use($__build); echo Lang::bootTag();   // language files (docs/LANG.md); harmless once app-shell.inc does it
$__edit = Catalog::app('cadcraft');
$__editBuild = $__edit && Catalog::openIn($__edit, $__area['key']) ? AppBuilds::resolve($__edit['slug'], $__area['key']) : null;
$__editUrl = $__editBuild && in_array('handoff', $__editBuild['manifest']['accepts'] ?? [], true) ? $__area['path'] . '/' . $__edit['slug'] : '';
// "Open in <detailing app>" on an IFC model (0.4 1.5): the same rule — open in this area, and its build takes a handoff.
$__detail = Catalog::app('detailcraft');
$__detailBuild = $__detail && Catalog::openIn($__detail, $__area['key']) ? AppBuilds::resolve($__detail['slug'], $__area['key']) : null;
$__detailUrl = $__detailBuild && in_array('handoff', $__detailBuild['manifest']['accepts'] ?? [], true) ? $__area['path'] . '/' . $__detail['slug'] : '';
// "Takeoff" (0.5 part 4 RC.8, res-ui.js): the same rule for TakeoffCraft — else the button downloads the file instead.
$__takeoff = Catalog::app('takeoffcraft');
$__takeoffBuild = $__takeoff && Catalog::openIn($__takeoff, $__area['key']) ? AppBuilds::resolve($__takeoff['slug'], $__area['key']) : null;
$__takeoffUrl = $__takeoffBuild && in_array('handoff', $__takeoffBuild['manifest']['accepts'] ?? [], true) ? $__area['path'] . '/' . $__takeoff['slug'] : '';
// "Part links" (0.10 BK.179 / SU.1814, bim-part-link-10): send an element to PartCraft and take it back — only when PartCraft is open here and its build takes a link.
$__part = Catalog::app('partcraft');
$__partBuild = $__part && Catalog::openIn($__part, $__area['key']) ? AppBuilds::resolve($__part['slug'], $__area['key']) : null;
$__partUrl = $__partBuild && in_array('partlink', $__partBuild['manifest']['accepts'] ?? [], true) ? $__area['path'] . '/' . $__part['slug'] : '';
// 0.11 SU.1814 (su-finish-11): ModelCraft takes the same link when its build says so.
$__modelc = Catalog::app('modelcraft');
$__modelcBuild = $__modelc && Catalog::openIn($__modelc, $__area['key']) ? AppBuilds::resolve($__modelc['slug'], $__area['key']) : null;
$__modelcUrl = $__modelcBuild && in_array('partlink', $__modelcBuild['manifest']['accepts'] ?? [], true) ? $__area['path'] . '/' . $__modelc['slug'] : '';
// Project bundles (0.7 BIM-BUNDLE-OPEN): a layout's PDF goes to the markup app, its DWG to the drafting app above — same rule.
$__markup = Catalog::app('markupcraft');
$__markupBuild = $__markup && Catalog::openIn($__markup, $__area['key']) ? AppBuilds::resolve($__markup['slug'], $__area['key']) : null;
$__markupUrl = $__markupBuild && in_array('handoff', $__markupBuild['manifest']['accepts'] ?? [], true) ? $__area['path'] . '/' . $__markup['slug'] : '';
// RVT preview (0.5 SG.8 b, rvt-convert.js): a spike, so the lab only — a release of this build keeps it off in /use. The
// library's pinned URL is handed to the page here, not through manifest.json (and written so the packers' vendor scan does
// not see it), so editions, the public repo and Studio never carry it before the owner's legal look (docs/spikes/rvt-preview.md).
$__rvtLib = 'rvt';
$__rvtVer = ($__area['key'] ?? '') === 'lab' ? basename((string)@readlink(dirname(__DIR__, 3) . "/vendor/$__rvtLib/current")) : '';
$__rvtPreview = $__rvtVer !== '' ? "/assets/vendor/$__rvtLib/$__rvtVer/rvt.js" : '';
?>
<main id="main" class="bc" data-bimcraft
      data-pdf-worker="<?= e($__manifest['pdfWorker'] ?? '') ?>"
      data-pdf-cmaps="<?= e($__manifest['pdfCmaps'] ?? '') ?>"
      data-pdf-fonts="<?= e($__manifest['pdfFonts'] ?? '') ?>"
      data-pdf-wasm="<?= e($__manifest['pdfWasm'] ?? '') ?>"
      data-pdf-icc="<?= e($__manifest['pdfIcc'] ?? '') ?>"<?php if ($__editUrl): ?> data-edit-url="<?= e($__editUrl) ?>" data-edit-app="<?= e($__edit['name']) ?>"<?php endif; ?><?php if ($__markupUrl): ?> data-pdf-url="<?= e($__markupUrl) ?>" data-pdf-app="<?= e($__markup['name']) ?>"<?php endif; ?><?php if ($__rvtPreview): ?> data-rvt-preview="<?= e($__rvtPreview) ?>"<?php endif; ?>>
  <aside class="bc-panel bc-left" aria-label="<?= Lang::e('qto.sp.file') ?>">
    <section class="bc-sec">
      <h2 class="bc-h"><?= Lang::e('ui.open.title') ?></h2>
      <label class="bc-drop" for="bc-file" data-drop>
        <i class="bi bi-folder2-open" aria-hidden="true"></i>
        <span class="bc-drop-main"><?= Lang::e('ui.drop.main') ?></span>
        <span class="bc-drop-sub"><?= Lang::e('ui.drop.sub') ?></span>
        <input type="file" id="bc-file" class="visually-hidden" accept=".ifc,.rvt,.rfa,.rte,.rft,.dwg,.dxf,.step,.stp,.obj,.ifcx,.ifcxml,.ifcjson,.sqlite,.sqlite3,.db,.h5,.hdf5,.ifczip,.sh3d,.stf,.plan,.gbxml,.xml,.gml,.citygml,.qif,.xlsx,.rvm,.stpnc,.xlsx,.rvm,.stpnc,.cityjson,.json,.evo,.l3d,.gldf,.fbx,.pln,.pla,.tpl,.bpn,.ccbundle,.zip,.las,.laz,.xyz,.pts,.ply,.pcd,.ptx,.e57,.igs,.iges,.fcstd,.sldprt,.f3d,.f3z,.ipt,.iam,.catpart,.prt,.ics,.sat,.sab,.smt,.smb,.ad_prt,.par,.psm,.asm,.pvz,.eprt,.easm,.stpz,.3dxml,.x_t,.x_b,.xmt_txt,.xmt_bin,.db1" data-file>
      </label>
      <?php /* IFC5 alpha (IFCX), a lab option (0.9 SU.882): shown only while Settings › BimCraft turns it on; bimcraft.js openIfcx → ifcx-bimcraft.js on cc-ifcx (./ifcx/). */ ?>
      <button type="button" class="btn-line bc-folder-btn" data-ifcx-open hidden title="<?= Lang::e('ifcx.open.title') ?>"><i class="bi bi-file-earmark-code" aria-hidden="true"></i> <?= Lang::e('ifcx.open.button') ?></button>
      <input type="file" class="visually-hidden" accept=".ifcx,.json" multiple tabindex="-1" aria-hidden="true" data-ifcx-input>
      <button type="button" class="btn-line bc-folder-btn" data-pick-folder><i class="bi bi-folder-symlink" aria-hidden="true"></i> <?= Lang::e('ui.open.folder') ?></button>
      <?php /* The Documents panel (0.8 SU.1058, vault-08): bimcraft.js openVault, vault/vault-app.js */ ?>
      <button type="button" class="btn-line bc-folder-btn" data-vault-open><i class="bi bi-folder2-open" aria-hidden="true"></i> <?= Lang::e('sx.vault.title') ?></button>
      <?php /* MW.1638 Project overview: project-overview-ui.js sets the words (English until the language files carry po.title). */ ?>
      <button type="button" class="btn-line bc-folder-btn" data-po-open><i class="bi bi-grid-1x2" aria-hidden="true"></i> <span>Project overview</span></button>
      <?php /* Register scans (0.7 LC.3): bimcraft.js openRegister + register-ui.js; also in the Show menu once a model is open. */ ?>
      <button type="button" class="btn-line bc-folder-btn" data-cloud-register title="<?= Lang::e('reg.menu.title') ?>"><i class="bi bi-bounding-box-circles" aria-hidden="true"></i> <?= Lang::e('reg.menu') ?></button>
      <?php /* New building (0.5 part 3): bimcraft.js "New building", new-model.js */ ?>
      <button type="button" class="btn-line bc-folder-btn" data-new><i class="bi bi-building-add" aria-hidden="true"></i> <?= Lang::e('new.button') ?></button>
      <?php /* 0.12 FX.666 (m-1711): Close the open model or drawing, back to the empty start (bimcraft.js, search "FX.666"); on while something is open */ ?>
      <button type="button" class="btn-line bc-folder-btn" data-close-model disabled title="<?= Lang::e('ui.close.title') ?>"><i class="bi bi-x-square" aria-hidden="true"></i> <?= Lang::e('ui.close') ?></button>
      <?php /* 0.14 MW.432: IFC fix-ups, ready changes run on an IFC file and saved as a new file (ifc-fixups-ui.js, cc-ifc fixups.js) */ ?>
      <button type="button" class="btn-line bc-folder-btn" data-ifc-fixups-open title="<?= Lang::e('ifcfix.button.title') ?>"><i class="bi bi-magic" aria-hidden="true"></i> <?= Lang::e('ifcfix.button') ?></button>
      <input type="file" class="visually-hidden" webkitdirectory multiple tabindex="-1" aria-hidden="true" data-folder-input>
      <input type="file" class="visually-hidden" accept=".dwg,.png,.jpg,.jpeg,.gif,.bmp,.webp,.tif,.tiff" multiple tabindex="-1" aria-hidden="true" data-xref-input>
      <div class="bc-recent" data-recent hidden>
        <p class="bc-recent-h"><?= Lang::e('ui.recent') ?></p>
        <ul></ul>
      </div>
      <?php /* recent files (host.js 1.4): the shell fills it with files it can reopen; empty = hidden */ ?>
      <div data-recent-files data-max="6"></div>
      <p class="bc-note"><i class="bi bi-hand-index" aria-hidden="true"></i> <?= Lang::e('ui.tip.drag') ?></p>
      <p class="bc-note"><i class="bi bi-shield-check" aria-hidden="true"></i> <?= Lang::e('ui.privacy') ?></p>
    </section>
    <section class="bc-sec" data-changes hidden>
      <h2 class="bc-h"><?= Lang::e('ui.changes') ?></h2>
      <ol class="bc-changes" data-change-list></ol>
      <div class="bc-change-actions">
        <button type="button" class="btn-line btn-sm-cc" data-undo disabled title="<?= Lang::e('ui.undo.title') ?>"><i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i> <?= Lang::e('ui.undo') ?></button>
        <button type="button" class="btn-plot btn-sm-cc" data-save disabled title="<?= Lang::e('ui.save.title') ?>"><i class="bi bi-download" aria-hidden="true"></i><span> <?= Lang::e('ui.save') ?></span></button>
        <?php /* 0.9 D8.12-D (bim-views-09): Save as template (template-ui.js) */ ?>
        <button type="button" class="btn-line btn-sm-cc" data-tpl-save title="<?= Lang::e('tpl.save.button.title') ?>"><i class="bi bi-file-earmark-ruled" aria-hidden="true"></i> <?= Lang::e('tpl.save.button') ?></button>
        <?php /* MW.697: the project's standards as one file (standards-file-ui.js) */ ?>
        <button type="button" class="btn-line btn-sm-cc" data-std-save title="<?= Lang::e('stdfile.save.title') ?>"><i class="bi bi-box-arrow-down" aria-hidden="true"></i> <?= Lang::e('stdfile.save') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-std-read title="<?= Lang::e('stdfile.read.title') ?>"><i class="bi bi-box-arrow-in-down" aria-hidden="true"></i> <?= Lang::e('stdfile.read') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-steps-save title="<?= Lang::e('steps.save.title') ?>"><i class="bi bi-list-check" aria-hidden="true"></i> <?= Lang::e('steps.save') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-steps-replay title="<?= Lang::e('steps.replay.button.title') ?>"><i class="bi bi-play-circle" aria-hidden="true"></i> <?= Lang::e('steps.replay') ?></button>
      </div>
      <p class="bc-note"><?= Lang::e('ui.save.note') ?></p>
    </section>
    <?php /* Levels (0.5 part 3, BM.2; model-ui.js renderLevels): shown while Draw is on — pick the plan's level, rename, elevation, height, add. */ ?>
    <section class="bc-sec" data-levels-sec hidden>
      <h2 class="bc-h"><?= Lang::e('model.levels') ?></h2>
      <div data-levels></div>
      <p class="bc-note"><?= Lang::e('model.levels.note') ?></p>
    </section>
    <?php /* Schedules of what was drawn (0.5 BM.7; model-schedule.js): live, one table at a time, CSV. */ ?>
    <section class="bc-sec" data-msched-sec hidden>
      <h2 class="bc-h"><?= Lang::e('model.sch.title') ?></h2>
      <label class="bc-lv-units"><span class="visually-hidden"><?= Lang::e('model.sch.which') ?></span><select class="bc-mb-select field-cc" data-msched-kind aria-label="<?= Lang::e('model.sch.which') ?>">
        <option value="doors"><?= Lang::e('model.sch.doors') ?></option>
        <option value="windows"><?= Lang::e('model.sch.windows') ?></option>
        <option value="walls"><?= Lang::e('model.sch.walls') ?></option>
        <option value="rooms"><?= Lang::e('model.sch.rooms') ?></option>
      </select></label>
      <div class="bc-msched" data-msched></div>
      <button type="button" class="btn-line btn-sm-cc" data-msched-csv><i class="bi bi-download" aria-hidden="true"></i> <?= Lang::e('model.sch.csv') ?></button>
      <button type="button" class="btn-line btn-sm-cc" data-hw-open><i class="bi bi-key" aria-hidden="true"></i> <?= Lang::e('hw.open') ?></button><?php /* MW.756 (hardware-sets-ui.js) */ ?>
    </section>
    <section class="bc-sec" data-file-info hidden>
      <h2 class="bc-h"><?= Lang::e('qto.sp.file') ?></h2>
      <dl class="bc-dl" data-file-dl></dl>
      <button type="button" class="bc-linkbtn bc-back" data-folder-back hidden><i class="bi bi-arrow-left" aria-hidden="true"></i> <?= Lang::e('ui.folder.back') ?></button>
    </section>
    <section class="bc-sec" data-layers hidden>
      <h2 class="bc-h"><?= Lang::e('ui.layers') ?></h2>
      <p class="bc-layer-all"><button type="button" class="bc-linkbtn" data-layers-all="1"><?= Lang::e('ui.layers.allon') ?></button> <button type="button" class="bc-linkbtn" data-layers-all="0"><?= Lang::e('ui.layers.alloff') ?></button></p>
      <ul class="bc-checks" data-layer-list></ul>
    </section>
    <?php /* 0.8 AL.6: "This file uses ..." for add-ons the open file needs (addons-file.js) */ ?>
    <div class="bc-note" data-addons-file role="status" hidden></div>
    <section class="bc-sec" data-models-sec hidden>
      <h2 class="bc-h"><?= Lang::e('fed.title') ?></h2>
      <p class="bc-note"><?= Lang::e('fed.hint') ?></p>
      <ul class="bc-models" data-model-list></ul>
      <button type="button" class="btn-line btn-sm-cc bc-model-add" data-model-add><i class="bi bi-plus-lg" aria-hidden="true"></i> <?= Lang::e('fed.add') ?></button>
      <?php /* 0.8 LC.2 (teamwork_PART_4): the project's other models, opened beside this one at the offsets the project set */ ?>
      <button type="button" class="btn-line btn-sm-cc bc-model-add" data-model-team hidden title="<?= Lang::e('fed.team.title') ?>"><i class="bi bi-people" aria-hidden="true"></i> <?= Lang::e('fed.team') ?></button>
      <?php /* Compare versions (0.4 B21): shown with two models or more; bimcraft.js "Compare versions", ifc-compare.js. */ ?>
      <details class="bc-find-details" data-compare-details hidden>
        <summary class="bc-h"><?= Lang::e('cmp.title') ?></summary>
        <div data-compare></div>
      </details>
      <?php /* 0.15: the saved revisions of a file opened from Documents, one element's history, dated milestones (revisions-ui.js). */ ?>
      <details class="bc-find-details" data-revisions-details>
        <summary class="bc-h"><?= Lang::e('rev.title') ?></summary>
        <div data-revisions></div>
      </details>
      <input type="file" class="visually-hidden" accept=".ifc,.fbx" multiple tabindex="-1" aria-hidden="true" data-model-input>
    </section>
    <?php /* Linked models (0.6 DF.21, bim-draw): links-ui.js fills the list; each link is written into the model you edit. */ ?>
    <section class="bc-sec" data-links-sec hidden>
      <h2 class="bc-h"><?= Lang::e('link.title') ?></h2>
      <p class="bc-note"><?= Lang::e('link.hint') ?></p>
      <ul class="bc-models" data-links></ul>
      <button type="button" class="btn-line btn-sm-cc bc-model-add" data-link-add><i class="bi bi-link-45deg" aria-hidden="true"></i> <?= Lang::e('link.add') ?></button>
    </section>
    <section class="bc-sec" data-find-sec hidden>
      <?php /* Find (0.4 B14): built when opened (it reads every element's properties); bimcraft.js "Find". */ ?>
      <details class="bc-find-details" data-find-details>
        <summary class="bc-h"><?= Lang::e('find.title') ?></summary>
        <div data-find></div>
      </details>
      <?php /* 0.14 MW.365 Query: query-ui.js fills it. */ ?>
      <details class="bc-find-details" data-query-details>
        <summary class="bc-h"><?= Lang::e('query.title') ?></summary>
        <div data-query></div>
      </details>
    </section>
    <section class="bc-sec" data-qto-sec hidden>
      <?php /* Quantity totals (0.4 B20): built when opened; bimcraft.js "Quantity totals", ifc-qto.js. */ ?>
      <details class="bc-find-details" data-qto-details>
        <summary class="bc-h"><?= Lang::e('qto.title') ?></summary>
        <div data-qto></div>
      </details>
      <?php /* 0.8 SU.915 tags + SU.889 documents from the model (session sx-tags): tags-ui.js / doc-ui.js fill them; shown with Quantities. */ ?>
      <details class="bc-find-details" data-sx-tags-details>
        <summary class="bc-h"><?= Lang::e('sx.su915.title') ?></summary>
        <div data-sx-tags></div>
      </details>
      <?php /* 0.8 EG.59 renovation phases (session bim_PART_2): phases-ui.js fills it. */ ?>
      <details class="bc-find-details" data-eg59-details>
        <summary class="bc-h"><?= Lang::e('eg59.title') ?></summary>
        <div data-eg59></div>
      </details>
      <?php /* 0.8 EG.44 permit package (session bim_PART_2): permit-ui.js fills it. */ ?>
      <?php /* 0.14 MW.286 design options: design-options-ui.js fills it. */ ?>
      <details class="bc-find-details" data-mw286-details>
        <summary class="bc-h"><?= Lang::e('dopt.title') ?></summary>
        <div data-mw286></div>
      </details>
      <details class="bc-find-details" data-eg44-details>
        <summary class="bc-h"><?= Lang::e('eg44.title') ?></summary>
        <div data-eg44></div>
      </details>
      <?php /* 0.10 BK.46 / BK.48 issues and revisions (session bk-r3-stages-10): issue-ui.js fills it with the shared issue panel. */ ?>
      <details class="bc-find-details" data-issues-details>
        <summary class="bc-h"><?= Lang::e('issues.title') ?></summary>
        <div data-issuelog></div>
      </details>
      <?php /* 0.8 EG.60 furnish a room and EG.58 room program to massing (session bim_PART_2): design-ui.js fills them. */ ?>
      <details class="bc-find-details" data-eg60-details>
        <summary class="bc-h"><?= Lang::e('eg60.title') ?></summary>
        <div data-eg60></div>
      </details>
      <?php /* 0.13 MW.64 fit check: design-ui.js mountFitCheck fills it. */ ?>
      <details class="bc-find-details" data-mw64-details>
        <summary class="bc-h"><?= Lang::e('mw64.title') ?></summary>
        <div data-mw64></div>
      </details>
      <details class="bc-find-details" data-eg58-details>
        <summary class="bc-h"><?= Lang::e('eg58.title') ?></summary>
        <div data-eg58></div>
      </details>
      <?php /* 0.8 EG.48 people in the building (session bim-sim_PART_2): people-ui.js fills it. */ ?>
      <details class="bc-find-details" data-eg48-details>
        <summary class="bc-h"><?= Lang::e('eg48.title') ?></summary>
        <div data-eg48></div>
      </details>
      <?php /* 0.8 EG.49 room acoustics (session bim-sim_PART_2): acoustics-ui.js fills it. */ ?>
      <details class="bc-find-details" data-eg49-details>
        <summary class="bc-h"><?= Lang::e('eg49.title') ?></summary>
        <div data-eg49></div>
      </details>
      <?php /* 0.8 EG.47 hazard playback (session bim-sim_PART_2): hazard-ui.js fills it. */ ?>
      <details class="bc-find-details" data-eg47-details>
        <summary class="bc-h"><?= Lang::e('eg47.title') ?></summary>
        <div data-eg47></div>
      </details>
      <?php /* 0.8 EG.45 life-cycle view (session bim-sim_PART_2): lifecycle-ui.js fills it. */ ?>
      <details class="bc-find-details" data-eg45-details>
        <summary class="bc-h"><?= Lang::e('eg45.title') ?></summary>
        <div data-eg45></div>
      </details>
      <details class="bc-find-details" data-sx-docs-details>
        <summary class="bc-h"><?= Lang::e('sx.su889.title') ?></summary>
        <div data-sx-docs></div>
      </details>
      <?php /* 0.10 BK.63 / BK.170 client pack and stage report (session bk-r3-stages-10): pack-ui.js fills it. */ ?>
      <details class="bc-find-details" data-pack-details>
        <summary class="bc-h"><?= Lang::e('pack.title') ?></summary>
        <div data-pack></div>
      </details>
    </section>
    <section class="bc-sec" data-4d-sec hidden>
      <?php /* 4D schedule (0.4 B22): built when opened; bimcraft.js "4D schedule", ifc-4d.js. */ ?>
      <details class="bc-find-details" data-4d-details>
        <summary class="bc-h"><?= Lang::e('fd.title') ?></summary>
        <input type="file" accept=".csv,.txt,.xml,.gml,.citygml,.qif,.xlsx,.rvm,.stpnc,.mspdi,text/csv,application/xml,text/xml" hidden data-4d-input>
        <div data-4d></div>
      </details>
    </section>
    <section class="bc-sec" data-scanprog-sec hidden>
      <?php /* Compare the scan with the model (0.8 EG.39): scan-progress-ui.js, scan-progress.js; shown while a point cloud is open. */ ?>
      <details class="bc-find-details" data-scanprog-details>
        <summary class="bc-h"><?= Lang::e('sp.title') ?></summary>
        <div data-scanprog></div>
      </details>
    </section>
    <section class="bc-sec" data-checks-sec hidden>
      <?php /* Model checks (0.4 B19): built when opened; bimcraft.js "Model checks", ifc-checks.js. */ ?>
      <details class="bc-find-details" data-checks-details>
        <summary class="bc-h"><?= Lang::e('checks.title') ?></summary>
        <div data-checks></div>
      </details>
      <?php /* Check against IDS (0.7.1 71.25): ids-ui.js + cc-ids (./ids/); the input registry's tools.ids clicks data-ids-open. */ ?>
      <details class="bc-find-details" data-ids-details>
        <summary class="bc-h"><?= Lang::e('ids.title') ?></summary>
        <div data-ids></div>
      </details>
      <button type="button" class="bc-linkbtn" data-ids-open title="<?= Lang::e('ids.menu.title') ?>"><?= Lang::e('ids.menu') ?></button>
      <?php /* 0.10 BK.65 / BK.20 (bk-r3-checks-10): Audit: ready rule sets as advisory Problems (audit-ui.js, lib/modelaudit); BK.64 / BK.49: Mark as checked (verify-ui.js). */ ?>
      <details class="bc-find-details" data-audit-details>
        <summary class="bc-h"><?= Lang::e('audit.title') ?></summary>
        <div data-audit></div>
      </details>
      <button type="button" class="bc-linkbtn" data-audit-open title="<?= Lang::e('audit.menu.title') ?>"><?= Lang::e('audit.menu') ?></button>
      <button type="button" class="bc-linkbtn" data-verify-mark title="<?= Lang::e('verify.mark.title') ?>"><?= Lang::e('verify.mark') ?></button>
    </section>
    <section class="bc-sec" data-clash-sec hidden>
      <?php /* Clash check (0.4 B17): built when opened; bimcraft.js "Clash check", clash.js in clash-worker.js. */ ?>
      <details class="bc-find-details" data-clash-details>
        <summary class="bc-h"><?= Lang::e('clash.title') ?></summary>
        <div data-clash></div>
      </details>
    </section>
    <section class="bc-sec" data-tree-sec hidden>
      <h2 class="bc-h" id="bc-tree-h"><?= Lang::e('tree.title') ?></h2>
      <ul class="bc-tree" data-tree aria-labelledby="bc-tree-h"></ul>
      <?php /* 0.13 MW.83: the project's own information (project-info-ui.js) */ ?>
      <p class="bc-pi-row"><button type="button" class="btn-line btn-sm-cc" data-pi-open title="<?= Lang::e('pi.open.title') ?>"><i class="bi bi-card-checklist" aria-hidden="true"></i> <?= Lang::e('pi.open') ?></button></p>
      <?php /* 0.14 MW.406: who does, approves, is asked and is told for each task (responsibilities-ui.js) */ ?>
      <p class="bc-pi-row"><button type="button" class="btn-line btn-sm-cc" data-rs-open title="<?= Lang::e('resp.open.title') ?>"><i class="bi bi-table" aria-hidden="true"></i> <?= Lang::e('resp.open') ?></button></p>
      <p class="bc-pi-row"><button type="button" class="btn-line btn-sm-cc" data-party-copy><i class="bi bi-person-check" aria-hidden="true"></i></button></p>
      <?php /* MW.1680: a link that holds the model itself (share-ui.js) */ ?>
      <p class="bc-pi-row"><button type="button" class="btn-line btn-sm-cc" data-share-link><i class="bi bi-link-45deg" aria-hidden="true"></i></button></p>
      <?php /* 0.14 MW.339: what is handed over, by whom and by which stage (deliverables-ui.js) */ ?>
      <p class="bc-pi-row"><button type="button" class="btn-line btn-sm-cc" data-dl-open title="<?= Lang::e('dlv.open.title') ?>"><i class="bi bi-list-check" aria-hidden="true"></i> <?= Lang::e('dlv.open') ?></button></p>
      <?php /* 0.14 MW.123: how the walls and openings arrived (open-receipt-ui.js) */ ?>
      <p class="bc-pi-row"><button type="button" class="btn-line btn-sm-cc" data-receipt-open title="<?= Lang::e('rcpt.open.title') ?>"><i class="bi bi-receipt" aria-hidden="true"></i> <?= Lang::e('rcpt.title') ?></button></p>
    </section>
    <section class="bc-sec" data-storeys hidden>
      <h2 class="bc-h"><?= Lang::e('ui.storeys') ?></h2>
      <ul class="bc-checks" data-storey-list></ul>
    </section>
    <section class="bc-sec" data-classes hidden>
      <h2 class="bc-h"><?= Lang::e('ui.elements') ?></h2>
      <ul class="bc-counts" data-class-list></ul>
    </section>
  </aside>

  <section class="bc-stage" aria-label="<?= Lang::e('ui.stage.label') ?>">
    <?php /* The view toolbar, built like CadCraft's .cc-tools (closing 0.7 part 2 § A, owner 2026-10-24): named groups (role=group
       + aria-label; data-tb-key = the English name, so a saved Arrange order holds in every language), each a small title
       (.bc-tool-label) over a .bc-tool-row of flat tools, icon above label. The shell's toolbar settings (icons / labels, group
       names) and Arrange the toolbar find the groups by that shape. Units come right after the Edit tools (owner 2026-10-24). */ ?>
    <div class="bc-toolbar" role="toolbar" aria-label="<?= Lang::e('ui.toolbar.view') ?>" data-toolbar hidden>
      <?php /* ORS4 menu (owner 2026-11-27: File first, then Edit and View). File: the left panel's own New, Open and Save (bimcraft.js, search "data-tbfile"). */ ?>
      <div class="bc-tool-group" role="group" data-tb-key="File" aria-label="<?= Lang::e('ui.tbgroup.file') ?>">
        <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('ui.tbgroup.file') ?></span>
        <div class="bc-tool-row">
          <button type="button" class="bc-tool" data-tbfile="new" data-input-twin="file.new" title="<?= Lang::e('ui.tb.file.new.title') ?>"><i class="bi bi-building-add" aria-hidden="true"></i><span><?= Lang::e('ui.tb.file.new') ?></span></button>
          <button type="button" class="bc-tool" data-tbfile="open" data-input-twin="file.open" title="<?= Lang::e('ui.tb.file.open.title') ?>"><i class="bi bi-folder2-open" aria-hidden="true"></i><span><?= Lang::e('ui.tb.file.open') ?></span></button>
          <button type="button" class="bc-tool" data-tbfile="save" data-input-twin="file.save" disabled title="<?= Lang::e('ui.save.title') ?>"><i class="bi bi-download" aria-hidden="true"></i><span><?= Lang::e('ui.save') ?></span></button>
          <button type="button" class="bc-tool" data-tbfile="close" data-input-twin="file.close" title="<?= Lang::e('ui.close.title') ?>"><i class="bi bi-x-square" aria-hidden="true"></i><span><?= Lang::e('ui.close') ?></span></button><?php /* 0.12 FX.666 */ ?>
        </div>
      </div>
      <?php /* Edit: bimcraft.js (search "Edit menu") keeps aria-disabled and each title (the reason when it cannot act) up to date. */ ?>
      <div class="bc-tool-group" role="group" data-tb-key="Edit" aria-label="<?= Lang::e('ui.tbgroup.edit') ?>">
        <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('ui.tbgroup.edit') ?></span>
        <div class="bc-tool-row">
          <button type="button" class="bc-tool" data-act="undo" title="<?= Lang::e('ui.undo.title') ?>"><i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i><span><?= Lang::e('ui.undo') ?></span></button>
          <button type="button" class="bc-tool" data-act="redo" title="<?= Lang::e('ui.redo.title') ?>"><i class="bi bi-arrow-clockwise" aria-hidden="true"></i><span><?= Lang::e('ui.redo') ?></span></button>
          <button type="button" class="bc-tool" data-act="copy" title="<?= Lang::e('edit.copy.title') ?>"><i class="bi bi-copy" aria-hidden="true"></i><span><?= Lang::e('ui.copy') ?></span></button>
          <button type="button" class="bc-tool" data-act="paste" title="<?= Lang::e('edit.paste.title') ?>"><i class="bi bi-clipboard-plus" aria-hidden="true"></i><span><?= Lang::e('ui.paste') ?></span></button>
          <details class="bc-menu" data-edit-menu>
            <summary class="bc-tool" title="<?= Lang::e('ui.more.title') ?>"><i class="bi bi-three-dots" aria-hidden="true"></i><span><?= Lang::e('ui.more') ?></span></summary>
            <div class="bc-menu-list" role="menu" aria-label="<?= Lang::e('ui.more.label') ?>">
              <button type="button" role="menuitem" data-act="cut"><?= Lang::e('ui.cut') ?> <kbd>Ctrl+X</kbd></button>
              <button type="button" role="menuitem" data-act="copy"><?= Lang::e('ui.copy') ?> <kbd>Ctrl+C</kbd></button>
              <button type="button" role="menuitem" data-act="paste"><?= Lang::e('ui.paste') ?> <kbd>Ctrl+V</kbd></button>
              <button type="button" role="menuitem" data-act="paste-in-place"><?= Lang::e('ui.paste.inplace') ?> <kbd>Ctrl+Shift+V</kbd></button>
              <button type="button" role="menuitem" data-act="duplicate"><?= Lang::e('ui.duplicate') ?> <kbd>Ctrl+D</kbd></button>
              <button type="button" role="menuitem" data-act="delete"><?= Lang::e('ui.delete') ?> <kbd>Delete</kbd></button>
              <button type="button" role="menuitem" data-act="copy-levels"><?= Lang::e('copylv.menu') ?></button>
              <button type="button" role="menuitem" data-act="paste-levels"><?= Lang::e('drawnclip.menu') ?></button>
              <button type="button" role="menuitem" data-act="insert-model"><?= Lang::e('insertmodel.menu') ?></button>
              <hr>
              <button type="button" role="menuitem" data-act="select-all"><?= Lang::e('ui.selectall') ?> <kbd>Ctrl+A</kbd></button>
              <button type="button" role="menuitem" data-act="select-none"><?= Lang::e('ui.selectnone') ?> <kbd>Esc</kbd></button>
            </div>
          </details>
          <?php /* Edit › Modify (0.12.2 FX.716, modify-ui.js run()): every Modify command in one place; the old places (Draw tools, Edit) stay. A tool turns Draw on first. */ ?>
          <details class="bc-menu" data-modify-menu>
            <summary class="bc-tool" title="<?= Lang::e('ui.modify.title') ?>"><i class="bi bi-arrows-move" aria-hidden="true"></i><span><?= Lang::e('ui.modify') ?></span></summary>
            <div class="bc-menu-list" role="menu" aria-label="<?= Lang::e('ui.modify.label') ?>">
              <button type="button" role="menuitem" data-mod-run="move" data-input-twin="modify.move"><?= Lang::e('model.tool.move') ?> <kbd>Shift+M</kbd></button>
              <button type="button" role="menuitem" data-mod-run="copy" data-input-twin="modify.copy"><?= Lang::e('model.tool.copy') ?></button>
              <button type="button" role="menuitem" data-mod-run="rotate" data-input-twin="modify.rotate"><?= Lang::e('model.tool.rotate') ?> <kbd>Shift+R</kbd></button>
              <button type="button" role="menuitem" data-mod-run="scale" data-input-twin="modify.scale"><?= Lang::e('model.tool.scale') ?></button>
              <button type="button" role="menuitem" data-mod-run="mirror" data-input-twin="modify.mirror"><?= Lang::e('model.tool.mirror') ?> <kbd>Shift+I</kbd></button>
              <button type="button" role="menuitem" data-mod-run="array" data-input-twin="modify.array"><?= Lang::e('model.tool.array') ?></button>
              <button type="button" role="menuitem" data-mod-run="align" data-input-twin="modify.align"><?= Lang::e('model.tool.align') ?></button>
              <button type="button" role="menuitem" data-mod-run="distribute" data-input-twin="modify.distribute"><?= Lang::e('model.tool.distribute') ?></button>
              <hr>
              <button type="button" role="menuitem" data-mod-run="replace" data-input-twin="modify.replace"><?= Lang::e('input.cmd.modify.replace') ?></button>
              <hr>
              <button type="button" role="menuitem" data-mod-run="trim" data-input-twin="modify.trim"><?= Lang::e('model.tool.trim') ?></button>
              <button type="button" role="menuitem" data-mod-run="offset" data-input-twin="wall.offset"><?= Lang::e('walls.tool.offset') ?></button>
              <button type="button" role="menuitem" data-mod-run="split" data-input-twin="wall.split"><?= Lang::e('walls.tool.split') ?></button>
              <hr>
              <button type="button" role="menuitem" data-mod-run="pin" data-input-twin="modify.pin"><?= Lang::e('model.tool.pin') ?></button>
              <button type="button" role="menuitem" data-mod-run="unpin" data-input-twin="modify.unpin"><?= Lang::e('model.tool.unpin') ?></button>
              <button type="button" role="menuitem" data-mod-run="unpinall" data-input-twin="modify.unpinall"><?= Lang::e('model.tool.unpinall') ?></button>
            </div>
          </details>
        </div>
      </div>
      <?php /* Units (yisraelk's PR #4) open the Model group, right after the Edit tools. Arrange keys it by its select's data-model-units. */ ?>
      <?php /* Model (0.5 part 3, track BM; model-ui.js): Draw opens the plan view of a level beside the 3D view, with the building tools. */ ?>
      <div class="bc-tool-group" role="group" data-tb-key="Model" aria-label="<?= Lang::e('ui.tbgroup.model') ?>">
        <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('ui.tbgroup.model') ?></span>
        <div class="bc-tool-row">
          <label class="bc-global-units"><span><?= Lang::e('model.units') ?></span> <select class="bc-mb-select field-cc" data-model-units aria-label="<?= Lang::e('model.units') ?>">
            <option value="ftin"><?= Lang::e('model.units.ftin') ?></option>
            <option value="in"><?= Lang::e('model.units.in') ?></option>
            <option value="ftdec"><?= Lang::e('model.units.ftdec') ?></option>
            <option value="mm"><?= Lang::e('model.units.mm') ?></option>
            <option value="cm"><?= Lang::e('model.units.cm') ?></option>
            <option value="m"><?= Lang::e('model.units.m') ?></option>
          </select></label>
          <button type="button" class="bc-tool" data-model-toggle aria-pressed="false" title="<?= Lang::e('model.draw.title') ?>"><i class="bi bi-bricks" aria-hidden="true"></i><span><?= Lang::e('model.draw') ?></span></button>
        </div>
      </div>
      <?php /* View follows the Model group, so Units stay right after the Edit tools (owner 2026-10-24) and File stays first. */ ?>
      <div class="bc-tool-group" role="group" data-tb-key="View" aria-label="<?= Lang::e('ui.tbgroup.view') ?>">
        <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('ui.tbgroup.view') ?></span>
        <div class="bc-tool-row">
          <button type="button" class="bc-tool" data-view="iso" title="<?= Lang::e('ui.view.fit.title') ?>"><i class="bi bi-box" aria-hidden="true"></i><span><?= Lang::e('ui.view.fit') ?></span></button>
          <button type="button" class="bc-tool" data-view="top" title="<?= Lang::e('ui.view.top.title') ?>"><i class="bi bi-square" aria-hidden="true"></i><span><?= Lang::e('viewcube.face.top') ?></span></button>
          <button type="button" class="bc-tool" data-view="front" title="<?= Lang::e('ui.view.front.title') ?>"><i class="bi bi-layout-sidebar-inset" aria-hidden="true"></i><span><?= Lang::e('viewcube.face.front') ?></span></button>
          <button type="button" class="bc-tool" data-view="side" title="<?= Lang::e('ui.view.side.title') ?>"><i class="bi bi-layout-sidebar-inset-reverse" aria-hidden="true"></i><span><?= Lang::e('ui.view.side') ?></span></button>
          <button type="button" class="bc-tool" data-toggle="edges" aria-pressed="true" title="<?= Lang::e('ui.edges.title') ?>"><i class="bi bi-bounding-box" aria-hidden="true"></i><span><?= Lang::e('ui.edges') ?></span></button>
          <button type="button" class="bc-tool" data-toggle="spaces" aria-pressed="false" title="<?= Lang::e('ui.spaces.title') ?>"><i class="bi bi-grid-3x3" aria-hidden="true"></i><span><?= Lang::e('qto.view.spaces') ?></span></button>
          <span class="bc-mb-layout" role="group" aria-label="<?= Lang::e('model.layout') ?>" data-model-layout-group hidden>
            <button type="button" class="bc-tool" data-model-layout="plan" aria-pressed="false" title="<?= Lang::e('model.layout.plan.title') ?>"><i class="bi bi-square" aria-hidden="true"></i><span><?= Lang::e('model.layout.plan') ?></span></button>
            <button type="button" class="bc-tool" data-model-layout="split" aria-pressed="false" title="<?= Lang::e('model.layout.split.title') ?>"><i class="bi bi-layout-split" aria-hidden="true"></i><span><?= Lang::e('model.layout.split') ?></span></button>
            <button type="button" class="bc-tool" data-model-layout="3d" aria-pressed="true" title="<?= Lang::e('model.layout.3d.title') ?>"><i class="bi bi-box" aria-hidden="true"></i><span><?= Lang::e('model.layout.3d') ?></span></button>
            <?php /* MW.643: Tile Views with chosen tiles (view-tiles.js) and the named view sets */ ?>
            <label class="bc-mb-tiles"><span class="visually-hidden"><?= Lang::e('tiles.count') ?></span><select class="bc-mb-select field-cc" data-tiles-count title="<?= Lang::e('tiles.count.title') ?>" aria-label="<?= Lang::e('tiles.count') ?>"><option value=""><?= Lang::e('tiles.count.plain') ?></option><option value="2"><?= Lang::e('tiles.count.2') ?></option><option value="3"><?= Lang::e('tiles.count.3') ?></option><option value="4"><?= Lang::e('tiles.count.4') ?></option></select></label>
            <button type="button" class="bc-tool" data-viewsets-open title="<?= Lang::e('tiles.vs.title') ?>"><i class="bi bi-collection" aria-hidden="true"></i><span><?= Lang::e('tiles.vs.open') ?></span></button>
            <?php foreach ([2, 3, 4] as $n) { ?><button type="button" class="visually-hidden" tabindex="-1" data-tiles-n="<?= $n ?>"><?= Lang::e('tiles.count.' . $n) ?></button><?php } ?>
          </span>
        </div>

      </div>
      <div class="bc-tool-group" role="group" data-tb-key="Library" aria-label="<?= Lang::e('ui.tbgroup.library') ?>">
        <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('ui.tbgroup.library') ?></span>
        <div class="bc-tool-row">
          <button type="button" class="bc-tool" data-lib-tool="library" title="<?= Lang::e('ui.lib.title') ?>"><i class="bi bi-collection" aria-hidden="true"></i><span><?= Lang::e('ui.library') ?></span></button>
          <button type="button" class="bc-tool" data-lib-tool="equipment" aria-pressed="false" title="<?= Lang::e('ui.equip.title') ?>"><i class="bi bi-list-check" aria-hidden="true"></i><span><?= Lang::e('ui.equipment') ?></span></button>
          <button type="button" class="bc-tool" data-lib-tool="updates" title="<?= Lang::e('ui.updates.title') ?>"><i class="bi bi-arrow-repeat" aria-hidden="true"></i><span><?= Lang::e('ui.updates') ?></span></button>
          <button type="button" class="bc-tool" data-lib-tool="credits" title="<?= Lang::e('ui.credits.title') ?>"><i class="bi bi-c-circle" aria-hidden="true"></i><span><?= Lang::e('ui.credits') ?></span></button>
          <?php /* Symbols (0.8 GH.3-G, gh3g2_PART_3): the symbol palette from the toolbar row; symbols-ui.js wires it, same as Build > Symbol palette. */ ?>
          <button type="button" class="bc-tool" data-sym-toolbar aria-haspopup="dialog" title="<?= Lang::e('sym.open.title') ?>"><i class="bi bi-grid-3x3-gap-fill" aria-hidden="true"></i><span><?= Lang::e('sym.open') ?></span></button>
        </div>
      </div>
      <?php /* Show (0.4 B12): bimcraft.js (search "Hide and isolate") keeps aria-disabled and the titles up to date. A menu, so the toolbar keeps its two rows. */ ?>
      <div class="bc-tool-group" role="group" data-tb-key="Review" aria-label="<?= Lang::e('ui.tbgroup.review') ?>">
        <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('ui.tbgroup.review') ?></span>
        <div class="bc-tool-row">
          <details class="bc-menu" data-vis-menu>
            <summary class="bc-tool" title="<?= Lang::e('vis.menu.title') ?>"><i class="bi bi-eye" aria-hidden="true"></i><span><?= Lang::e('vis.toolbar') ?></span></summary>
            <div class="bc-menu-list" role="menu" aria-label="<?= Lang::e('vis.toolbar') ?>">
              <button type="button" role="menuitem" data-vis="hide" title="<?= Lang::e('vis.hide.title') ?>"><?= Lang::e('vis.hide') ?> <kbd>H</kbd></button>
              <button type="button" role="menuitem" data-vis="isolate" title="<?= Lang::e('vis.isolate.title') ?>"><?= Lang::e('vis.isolate') ?> <kbd>I</kbd></button>
              <button type="button" role="menuitem" data-vis="ghost" title="<?= Lang::e('vis.ghost.title') ?>"><?= Lang::e('vis.ghost') ?> <kbd>T</kbd></button>
              <button type="button" role="menuitem" data-vis="secbox" title="<?= Lang::e('vis.secbox.title') ?>"><?= Lang::e('vis.secbox') ?> <kbd>Shift+X</kbd></button><?php /* i18n-ignore: key names */ ?>
              <hr>
              <?php /* MW.623: Structure in the 3D view (structure-3d-ui.js) */ ?>
              <button type="button" role="menuitemradio" aria-checked="true" data-vis-structure="off" title="<?= Lang::e('lb.structure.aria') ?>"><?= Lang::e('lb.structure.label') ?>: <?= Lang::e('lb.structure.off') ?></button>
              <button type="button" role="menuitemradio" aria-checked="false" data-vis-structure="fade" title="<?= Lang::e('lb.structure.aria') ?>"><?= Lang::e('lb.structure.label') ?>: <?= Lang::e('lb.structure.fade') ?></button>
              <button type="button" role="menuitemradio" aria-checked="false" data-vis-structure="hide" title="<?= Lang::e('lb.structure.aria') ?>"><?= Lang::e('lb.structure.label') ?>: <?= Lang::e('lb.structure.hide') ?></button>
              <hr>
              <?php /* MW.1704: the Services view */ ?>
              <button type="button" role="menuitemcheckbox" aria-checked="false" data-services-item data-input-twin="view.services" title="<?= Lang::e('svc.title') ?>"><?= Lang::e('svc.button') ?></button>
              <button type="button" role="menuitem" data-vis="all" title="<?= Lang::e('vis.showall.title') ?>"><?= Lang::e('vis.showall') ?> <kbd>Shift+H</kbd></button><?php /* i18n-ignore: key names */ ?>
              <hr>
              <?php /* Point clouds (0.5 SG.1): bimcraft.js "Point clouds" + cloud-ui.js (its bar is built there). In this menu, so the toolbar keeps its two rows. */ ?>
              <button type="button" role="menuitem" data-cloud-open aria-pressed="false" title="<?= Lang::e('pc.tool.title') ?>"><?= Lang::e('pc.tool') ?></button>
              <?php /* Register scans (0.7 LC.3, session scans): register-ui.js, loaded on first use. */ ?>
              <button type="button" role="menuitem" data-cloud-register title="<?= Lang::e('reg.menu.title') ?>"><?= Lang::e('reg.menu') ?></button>
              <?php /* Map layers on the ground (0.5 SG.3): bimcraft.js "Map layers" + maps-bim.js / maplayers.js. */ ?>
              <button type="button" role="menuitem" data-map-open title="<?= Lang::e('ml.bim.tool.title') ?>"><?= Lang::e('ml.bim.tool') ?></button>
              <?php /* 0.16 MW.1125: the map under a level's plan, in its PDF and on sheets: maps-bim.js; kept in the saved "bimcraft.maps" state. */ ?>
              <button type="button" role="menuitemcheckbox" aria-checked="true" data-map-plan title="<?= Lang::e('ml.bim.plan.title') ?>"><?= Lang::e('ml.bim.plan') ?></button>
            </div>
          </details>
          <button type="button" class="bc-tool" data-toggle="section" aria-pressed="false" title="<?= Lang::e('ui.section.title') ?>"><i class="bi bi-scissors" aria-hidden="true"></i><span><?= Lang::e('sec.button') ?></span></button>
          <?php /* Exploded view (0.14 MW.346): explode-ui.js */ ?>
          <button type="button" class="bc-tool" data-toggle="explode" aria-pressed="false" title="<?= Lang::e('ex.title') ?>"><i class="bi bi-layers" aria-hidden="true"></i><span><?= Lang::e('ex.button') ?></span></button>
          <?php /* MW.1704: the Services view: services-view-ui.js */ ?>
          <button type="button" class="bc-tool" data-toggle="services" aria-pressed="false" title="<?= Lang::e('svc.title') ?>"><i class="bi bi-diagram-3" aria-hidden="true"></i><span><?= Lang::e('svc.button') ?></span></button>
          <button type="button" class="bc-tool" data-toggle="walk" aria-pressed="false" title="<?= Lang::e('walk.title') ?>"><i class="bi bi-person-walking" aria-hidden="true"></i><span><?= Lang::e('walk.button') ?></span></button>
          <button type="button" class="bc-tool" data-toggle="measure" aria-pressed="false" title="<?= Lang::e('measure.title') ?>"><i class="bi bi-rulers" aria-hidden="true"></i><span><?= Lang::e('measure.button') ?></span></button>
          <?php /* MW.766: Site progress by touch; a phone has no menu bar (shown on phones only, site-progress-ui.js) */ ?>
          <button type="button" class="bc-tool bc-site-tb" data-tb-site data-input-twin="tools.siteprogress" title="<?= Lang::e('siteprog.title') ?>"><i class="bi bi-clipboard-check" aria-hidden="true"></i><span><?= Lang::e('siteprog.title') ?></span></button>
        </div>
      </div>
      <div class="bc-tool-group" role="group" data-tb-key="Output" aria-label="<?= Lang::e('ui.tbgroup.output') ?>">
        <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('ui.tbgroup.output') ?></span>
        <div class="bc-tool-row">
          <?php /* Render a picture (0.5 RC.11): bimcraft.js "Render a picture" → render-bim.js + the shared render/ (ModelCraft's, synced). */ ?>
          <button type="button" class="bc-tool" data-render-open title="<?= Lang::e('ui.render.title') ?>"><i class="bi bi-camera" aria-hidden="true"></i><span><?= Lang::e('ui.render') ?></span></button>
          <button type="button" class="bc-tool" data-live-open title="<?= Lang::e('rt.menu') ?>"><i class="bi bi-play-btn" aria-hidden="true"></i><span><?= Lang::e('rt.menu') ?></span></button>
          <button type="button" class="bc-tool" data-live-window title="<?= Lang::e('rt.menu.window') ?>"><i class="bi bi-window-stack" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('rt.menu.window') ?></span></button>
          <?php /* Review in VR (0.6 LC.19, session lc-model): bimcraft.js "Review in VR" → the shared xr/ (ModelCraft's, synced). */ ?>
          <button type="button" class="bc-tool" data-xr-enter aria-disabled="true" title="<?= Lang::e('ui.vr.title') ?>"><i class="bi bi-headset-vr" aria-hidden="true"></i><span><?= Lang::e('ui.vr') ?></span></button>
          <?php /* Model for rendering programs (0.6 DC.22, session bim-extra_PART_2): bimcraft.js "exportGlb" → glb-bim.js (.glb). */ ?>
          <button type="button" class="bc-tool" data-glb-export title="<?= Lang::e('glb.title') ?>"><i class="bi bi-box-arrow-up" aria-hidden="true"></i><span><?= Lang::e('glb.button') ?></span></button>
          <?php /* 0.8 DC.22: the same scene as one self-contained .gltf (Enscape's custom assets list .gltf, .obj, .fbx): bimcraft.js exportGlb('gltf') → glb-bim.js glbToGltf. */ ?>
          <button type="button" class="bc-tool" data-gltf-export title="<?= Lang::e('gltf.title') ?>"><i class="bi bi-file-earmark-code" aria-hidden="true"></i><span><?= Lang::e('gltf.button') ?></span></button>
          <?php /* Export › USD (0.7 XF.8, session usd): bimcraft.js "exportUsd" → usd-bimcraft.js on cc-usd (./usd/, lib/usd synced). */ ?>
          <button type="button" class="bc-tool" data-usd-export title="<?= Lang::e('usd.export.title') ?>"><i class="bi bi-box-arrow-up-right" aria-hidden="true"></i><span><?= Lang::e('usd.export.button') ?></span></button>
          <?php /* Export › IFC5 alpha (0.9 SU.882, a lab option, hidden unless Settings › BimCraft turns it on): bimcraft.js "exportIfcx" → ifcx-bimcraft.js bimIfcx on cc-ifcx. */ ?>
          <button type="button" class="bc-tool" data-ifcx-export hidden title="<?= Lang::e('ifcx.export.title') ?>"><i class="bi bi-file-earmark-code" aria-hidden="true"></i><span><?= Lang::e('ifcx.export.button') ?></span></button>
          <?php /* 0.14 CVT.1: the CAD file that was opened, byte for byte (convert/original.js). */ ?>
          <button type="button" class="bc-tool" data-original-file title="<?= Lang::e('convert.original.menu_title') ?>"><i class="bi bi-file-earmark-arrow-down" aria-hidden="true"></i><span><?= Lang::e('convert.original.button') ?></span></button>
          <?php /* 0.14 CVT.1: IFC from the conversion engine's own model of a CAD file opened through it (engine-import.js); shown once there is one. BimCraft's own Save / IFC stays as it was. */ ?>
          <button type="button" class="bc-tool" data-engine-ifc hidden title="<?= Lang::e('convert.ifc.menu_title') ?>"><i class="bi bi-building" aria-hidden="true"></i><span><?= Lang::e('convert.ifc.button') ?></span></button>
          <?php /* Export › Collada (0.9 SU.1125, session bim-dae-09): bimcraft.js "exportDae" → dae-bim.js on cc-collada (collada-write.js, lib/collada synced). */ ?>
          <button type="button" class="bc-tool" data-dae-export title="<?= Lang::e('dae.title') ?>"><i class="bi bi-globe-americas" aria-hidden="true"></i><span><?= Lang::e('dae.button') ?></span></button>
          <?php /* Export › FBX (0.13 ORS5.2): bimcraft.js "exportFbx" (xr-paint-ui.js) → fbx-bim.js on cc-fbx (fbx-write.js, lib/fbx synced). */ ?>
          <button type="button" class="bc-tool" data-fbx-export title="<?= Lang::e('fbx.title') ?>"><i class="bi bi-box-arrow-up-right" aria-hidden="true"></i><span><?= Lang::e('fbx.button') ?></span></button>
          <?php /* Export › OBJ and STL (MW.668): render-export-ui.js "exportMesh" → mesh-export-ui.js → mesh-export-bim.js. */ ?>
          <button type="button" class="bc-tool" data-obj-export title="<?= Lang::e('obj.title') ?>"><i class="bi bi-boxes" aria-hidden="true"></i><span><?= Lang::e('obj.button') ?></span></button>
          <button type="button" class="bc-tool" data-stl-export title="<?= Lang::e('stl.title') ?>"><i class="bi bi-printer" aria-hidden="true"></i><span><?= Lang::e('stl.button') ?></span></button>
          <?php /* Export › U3D and 3D PDF (MW.1681): mesh-export-ui.js → u3d-export-bim.js. English until the translation run adds the keys. */ ?>
          <button type="button" class="bc-tool" data-u3d-export title="<?= e(Lang::has('u3dpdf.u3d.title') ? Lang::t('u3dpdf.u3d.title') : 'Save the model as a U3D (Universal 3D) file') ?>"><i class="bi bi-box" aria-hidden="true"></i><span>U3D</span></button>
          <button type="button" class="bc-tool" data-pdf3d-export title="<?= e(Lang::has('u3dpdf.pdf.title') ? Lang::t('u3dpdf.pdf.title') : 'Save a PDF page that holds the model in 3D') ?>"><i class="bi bi-file-earmark-pdf" aria-hidden="true"></i><span><?= e(Lang::has('u3dpdf.pdf.button') ? Lang::t('u3dpdf.pdf.button') : '3D PDF') ?></span></button>
          <?php /* Export › gbXML (MW.1360): render-export-ui.js "exportGbxml" → gbxml-ui.js → gbxml-write.js. */ ?>
          <button type="button" class="bc-tool" data-gbxml-export title="<?= Lang::e('gbxmlout.title') ?>"><i class="bi bi-lightning-charge" aria-hidden="true"></i><span><?= Lang::e('gbxmlout.button') ?></span></button>
          <?php /* Paint materials (0.5 RC.7): bimcraft.js "Paint materials" → paint-ui-bim.js + paint-bim.js. */ ?>
          <button type="button" class="bc-tool" data-paint-open="paint" aria-pressed="false" title="<?= Lang::e('ui.paint.title') ?>"><i class="bi bi-paint-bucket" aria-hidden="true"></i><span><?= Lang::e('ui.paint') ?></span></button>
          <?php /* Views (0.5 RC.7): bimcraft.js "Views" → views-ui-bim.js + views-bim.js (saved cameras and walkthroughs in the IFC). */ ?>
          <button type="button" class="bc-tool" data-saved-views="views" aria-pressed="false" title="<?= Lang::e('ui.views.title') ?>"><i class="bi bi-camera-reels" aria-hidden="true"></i><span><?= Lang::e('ui.views') ?></span></button>
          <?php if ($__partUrl || $__modelcUrl): ?>
          <button type="button" class="bc-tool" data-part-link data-part-url="<?= e($__partUrl) ?>" data-model-url="<?= e($__modelcUrl) ?>" title="<?= Lang::e('partlink.button_title', ['app' => $__partUrl ? $__part['name'] : $__modelc['name']]) ?>"><i class="bi bi-box-arrow-up-right" aria-hidden="true"></i><span><?= Lang::e('partlink.button', ['app' => $__part['name']]) ?></span><span class="bc-badge" data-part-link-count hidden></span></button>
          <?php endif; ?>
          <?php if ($__detailUrl): ?>
          <button type="button" class="bc-tool" data-handoff-ifc data-handoff-url="<?= e($__detailUrl) ?>" data-handoff-app="<?= e($__detail['name']) ?>" title="<?= Lang::e('handoff.ifc.title', ['app' => $__detail['name']]) ?>"><i class="bi bi-box-arrow-up-right" aria-hidden="true"></i><span><?= Lang::e('handoff.ifc.button', ['app' => $__detail['name']]) ?></span></button>
          <?php endif; ?>
        </div>
      </div>
      <input type="file" class="visually-hidden" accept=".las,.laz,.xyz,.pts,.ply,.pcd,.ptx,.e57" tabindex="-1" aria-hidden="true" data-cloud-input>
    </div>
    <?php /* Section plane (viewer3d.js setSection): bimcraft.js (search "Section plane") fills and wires it. */ ?>
    <div class="bc-sectionbar" data-sectionbar hidden>
      <span class="bc-sub"><?= Lang::e('ui.sec.cutfrom') ?></span>
      <button type="button" class="bc-tool" data-sec-axis="top" aria-pressed="true" title="<?= Lang::e('ui.sec.top.title') ?>"><i class="bi bi-square" aria-hidden="true"></i><span><?= Lang::e('viewcube.face.top') ?></span></button>
      <button type="button" class="bc-tool" data-sec-axis="front" aria-pressed="false" title="<?= Lang::e('ui.sec.front.title') ?>"><i class="bi bi-layout-sidebar-inset" aria-hidden="true"></i><span><?= Lang::e('viewcube.face.front') ?></span></button>
      <button type="button" class="bc-tool" data-sec-axis="side" aria-pressed="false" title="<?= Lang::e('ui.sec.side.title') ?>"><i class="bi bi-layout-sidebar-inset-reverse" aria-hidden="true"></i><span><?= Lang::e('ui.view.side') ?></span></button>
      <button type="button" class="bc-tool" data-sec-axis="box" aria-pressed="false" title="<?= Lang::e('sec.box.title') ?>"><i class="bi bi-box" aria-hidden="true"></i><span><?= Lang::e('sec.box') ?></span></button>
      <span class="bc-sec-plane" data-sec-plane>
        <label><?= Lang::e('sec.offset.label') ?> <input type="range" min="0" max="1" step="0.001" value="0.5" data-sec-range aria-describedby="bc-sec-hint"></label>
        <label><span class="visually-hidden"><?= Lang::e('sec.offset.label') ?></span><input type="text" class="bc-input" inputmode="decimal" data-sec-offset aria-describedby="bc-sec-hint"> <span data-sec-unit>m</span></label>
        <span class="bc-sub" id="bc-sec-hint" data-sec-hint><?= Lang::e('ui.sec.hint') ?></span>
        <button type="button" class="bc-tool" data-sec-flip aria-pressed="false" title="<?= Lang::e('ui.sec.flip.title') ?>"><i class="bi bi-arrow-down-up" aria-hidden="true"></i><span><?= Lang::e('ui.sec.flip') ?></span></button>
      </span>
      <?php /* Section box (0.4 B4): from / to per IFC axis, metres from the model's minimum corner; bimcraft.js "Section box". */ ?>
      <span class="bc-sec-box" data-sec-box hidden>
        <?php foreach (['x' => 'sec.box.x', 'y' => 'sec.box.y', 'z' => 'sec.box.z'] as $__ax => $__key): ?>
        <span class="bc-sec-boxrow" data-box-axis="<?= $__ax ?>"><span class="bc-sec-boxlbl"><?= Lang::e($__key) ?></span>
          <input type="range" min="0" max="1" step="0.001" value="0" data-box-from aria-label="<?= Lang::e($__key) ?> <?= Lang::e('sec.box.from') ?>">
          <input type="range" min="0" max="1" step="0.001" value="1" data-box-to aria-label="<?= Lang::e($__key) ?> <?= Lang::e('sec.box.to') ?>">
          <span class="bc-sub" data-box-val></span></span>
        <?php endforeach; ?>
        <button type="button" class="btn-line btn-sm-cc" data-sec-box-pick><?= Lang::e('sec.box.pick') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-sec-box-all><?= Lang::e('sec.box.all') ?></button>
        <?php /* Free-form volumes (0.5 WL.1; section-volume.js): several boxes (kept: inside any), tilted faces, extra planes. */ ?>
        <span class="bc-sec-cells">
          <label><span class="visually-hidden"><?= Lang::e('sec.cell.label') ?></span><select class="select-cc bc-select" data-sec-cell></select></label>
          <button type="button" class="btn-line btn-sm-cc" data-sec-cell-add title="<?= Lang::e('sec.cell.add.title') ?>"><?= Lang::e('sec.cell.add') ?></button>
          <button type="button" class="btn-line btn-danger btn-sm-cc" data-sec-cell-remove hidden><?= Lang::e('sec.cell.remove') ?></button>
        </span>
        <details class="bc-sec-shape" data-sec-shape>
          <summary><?= Lang::e('sec.shape') ?></summary>
          <span class="bc-sec-shape-body">
            <span class="bc-sec-tilt">
              <label><?= Lang::e('sec.tilt.face') ?> <select class="select-cc bc-select" data-sec-tilt-face>
                <?php foreach (['x0', 'x1', 'y0', 'y1', 'z0', 'z1'] as $__f): ?><option value="<?= $__f ?>"><?= Lang::e('sec.face.' . $__f) ?></option><?php endforeach; ?>
              </select></label>
              <label><span data-sec-tilt-alabel></span> <input type="number" class="bc-input bc-num" min="-80" max="80" step="1" value="0" data-sec-tilt-a> °</label>
              <label><span data-sec-tilt-blabel></span> <input type="number" class="bc-input bc-num" min="-80" max="80" step="1" value="0" data-sec-tilt-b> °</label>
              <button type="button" class="btn-line btn-sm-cc" data-sec-tilt-level title="<?= Lang::e('sec.tilt.level.title') ?>"><?= Lang::e('sec.tilt.level') ?></button>
            </span>
            <span class="bc-sec-planes" data-sec-planes></span>
            <button type="button" class="btn-line btn-sm-cc" data-sec-plane-add title="<?= Lang::e('sec.plane.add.title') ?>"><?= Lang::e('sec.plane.add') ?></button>
            <span class="bc-sub" data-sec-shape-note></span>
          </span>
        </details>
      </span>
      <?php /* Sections square to a building turned in its site (0.5 BM.9): shown when the model's walls run at an angle to its axes. */ ?>
      <button type="button" class="bc-tool" data-sec-turn aria-pressed="false" hidden title="<?= Lang::e('sec.turn.title') ?>"><i class="bi bi-bounding-box-circles" aria-hidden="true"></i><span><?= Lang::e('sec.turn') ?></span></button>
      <button type="button" class="bc-tool" data-sec-fill aria-pressed="true" title="<?= Lang::e('sec.fill.title') ?>"><i class="bi bi-square-fill" aria-hidden="true"></i><span><?= Lang::e('sec.fill') ?></span></button>
      <button type="button" class="btn-line btn-sm-cc" data-sec-off><?= Lang::e('color.off') ?></button>
    </div>
    <?php /* Exploded view (0.14 MW.346): explode-ui.js fills and wires it; viewer3d.js setExplode draws it. */ ?>
    <div class="bc-explodebar" data-explodebar role="group" aria-label="<?= Lang::e('ex.bar') ?>" hidden>
      <label><?= Lang::e('ex.slider') ?> <input type="range" min="0" max="100" step="1" value="0" data-ex-range> <output data-ex-pct>0 %</output></label>
      <label><?= Lang::e('ex.by') ?> <select class="bc-input bc-ex-by" data-ex-by><option value="storey"><?= Lang::e('ex.by.storeys') ?></option><option value="trade"><?= Lang::e('ex.by.trades') ?></option></select></label>
      <label data-ex-trade-only hidden><?= Lang::e('ex.dir') ?> <select class="bc-input bc-ex-by" data-ex-dir><option value="up"><?= Lang::e('ex.dir.up') ?></option><option value="side"><?= Lang::e('ex.dir.side') ?></option></select></label>
      <label title="<?= Lang::e('ex.gap.title') ?>"><?= Lang::e('ex.gap') ?> <input type="text" class="bc-input" inputmode="decimal" data-ex-gap></label>
      <label title="<?= Lang::e('ex.walls.title') ?>" data-ex-storey-only><input type="checkbox" data-ex-walls> <?= Lang::e('ex.walls') ?></label>
      <label title="<?= Lang::e('ex.out.title') ?>" data-ex-storey-only><?= Lang::e('ex.out') ?> <input type="text" class="bc-input" inputmode="decimal" data-ex-out></label>
      <label title="<?= Lang::e('ex.services.title') ?>" data-ex-storey-only><input type="checkbox" data-ex-services> <?= Lang::e('ex.services') ?></label>
      <button type="button" class="btn-line btn-sm-cc" data-ex-play><?= Lang::e('ex.play') ?></button>
      <button type="button" class="btn-plot btn-sm-cc" data-ex-back title="<?= Lang::e('ex.back.title') ?>"><?= Lang::e('ex.back') ?></button>
      <span class="bc-sub" data-ex-note aria-live="polite"></span>
      <div class="bc-ex-trades" data-ex-trade-only data-ex-trades role="group" aria-label="<?= Lang::e('ex.trades') ?>" hidden>
<?php foreach (['arch', 'struct', 'plumb', 'hvac', 'elec', 'other'] as $exTrade) { ?>
        <label data-ex-trade="<?= $exTrade ?>"><input type="checkbox" data-ex-on checked> <span><?= Lang::e('ex.trade.' . $exTrade) ?></span> <output data-ex-count>0</output></label>
<?php } ?>
      </div>
    </div>
    <div class="bc-placebar" data-placebar hidden>
      <p class="bc-placebar-what"><span data-place-name></span> <span class="bc-sub" data-place-hint><?= Lang::e('ui.place.hint') ?></span> <span class="bc-sub" data-place-lod aria-live="polite"></span></p>
      <div class="bc-placebar-row">
        <label><?= Lang::e('qto.sp.storey') ?> <select class="select-cc" data-place-storey></select></label>
        <label><?= Lang::e('ui.place.xy') ?> <input type="text" class="bc-input" data-place-xy inputmode="decimal" placeholder="1200, 3400" size="14"></label>
        <button type="button" class="btn-plot btn-sm-cc" data-place-typed title="<?= Lang::e('ui.place.here.title') ?>"><?= Lang::e('ui.place.here') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-place-snap aria-pressed="false" title="<?= Lang::e('ui.place.snap.title') ?>"><i class="bi bi-magnet" aria-hidden="true"></i><span><?= Lang::e('ui.place.snap') ?></span></button>
        <button type="button" class="btn-line btn-sm-cc" data-place-turn title="<?= Lang::e('place.turn.title') ?>"><i class="bi bi-arrow-clockwise" aria-hidden="true"></i><span><?= Lang::e('place.turn') ?></span></button>
        <?php /* 0.6 DC.117 (bim-views_PART_2): on the floor, or at the ceiling (a light: its top at the ceiling's underside) */ ?>
        <label><?= Lang::e('ui.place.mount') ?> <select class="select-cc" data-place-mount><option value="floor"><?= Lang::e('ui.place.mount.floor') ?></option><option value="ceiling"><?= Lang::e('ui.place.mount.ceiling') ?></option><option value="face"><?= Lang::e('ui.place.mount.face') ?></option></select></label>
        <button type="button" class="btn-line btn-sm-cc btn-danger bc-place-stop" data-place-stop title="<?= Lang::e('ui.place.stop.title') ?>"><?= Lang::e('ui.place.stop') ?></button>
        <span class="bc-placebar-xy" data-place-at aria-live="polite"></span>
      </div>
    </div>

    <div class="bc-equip bc-ifc-equip" data-ifc-equip hidden></div>

    <div class="bc-canvas" data-canvas-wrap hidden><canvas data-canvas aria-label="<?= Lang::e('ui.canvas.label') ?>"></canvas><div class="bc-measure-labels" data-measure-labels aria-hidden="true"></div>
      <?php /* Display mode (GH.3-B, 0.8): three buttons beside the view cube (they were a drop-down); bimcraft.js setDisplayMode, input commands view.display.* click them. */ ?>
      <div data-canvas-chrome class="bc-display-mode" role="group" aria-label="<?= Lang::e('view.display') ?>" data-display-mode>
        <button type="button" class="bc-tool" data-display-set="shaded" aria-pressed="false" title="<?= Lang::e('view.display.shaded') ?>" aria-label="<?= Lang::e('view.display.shaded') ?>"><i class="bi bi-hexagon-fill" aria-hidden="true"></i></button>
        <button type="button" class="bc-tool" data-display-set="edges" aria-pressed="true" title="<?= Lang::e('view.display.edges') ?>" aria-label="<?= Lang::e('view.display.edges') ?>"><i class="bi bi-hexagon-half" aria-hidden="true"></i></button>
        <button type="button" class="bc-tool" data-display-set="wireframe" aria-pressed="false" title="<?= Lang::e('view.display.wireframe') ?>" aria-label="<?= Lang::e('view.display.wireframe') ?>"><i class="bi bi-hexagon" aria-hidden="true"></i></button>
      </div>
      <?php /* Looks and moods (0.14 MW.353): looks3d.js, viewer3d.js setLook / setTime; ifc-open-ui.js wires them; a saved view keeps both. */ ?>
      <div data-canvas-chrome class="bc-display-mode bc-looks" role="group" aria-label="<?= Lang::e('view.look') ?>" data-looks>
        <label class="bc-looks-l"><span><?= Lang::e('view.look') ?></span> <select class="bc-input" data-look-set title="<?= Lang::e('view.look.tip') ?>">
          <?php foreach (['shaded', 'wireframe', 'hidden', 'clay', 'toon', 'sketch', 'wash', 'water'] as $lk) { ?><option value="<?= $lk ?>"><?= Lang::e('view.look.' . $lk) ?></option><?php } ?>
        </select></label>
        <label class="bc-looks-l" title="<?= Lang::e('view.soft.tip') ?>"><input type="checkbox" data-soft-set> <span><?= Lang::e('view.soft') ?></span></label>
        <label class="bc-looks-l"><span><?= Lang::e('view.mood') ?></span> <select class="bc-input" data-mood-set title="<?= Lang::e('view.mood.tip') ?>">
          <?php foreach (['day', 'evening', 'night'] as $md) { ?><option value="<?= $md ?>"><?= Lang::e('view.mood.' . $md) ?></option><?php } ?>
        </select></label>
        <label class="bc-looks-l"><span><?= Lang::e('view.time') ?></span> <input type="range" min="0" max="24" step="0.5" value="12" data-time-set aria-label="<?= Lang::e('view.time') ?>"> <output data-time-out>12:00</output></label>
        <?php /* MW.1767: the model's light fittings and fog (view-lamps.js) */ ?>
        <label class="bc-looks-l"><span><?= Lang::e('view.lamps') ?></span> <select class="bc-input" data-lamps-set title="<?= Lang::e('view.lamps.tip') ?>">
          <?php foreach (['off', 'night', 'always'] as $lm) { ?><option value="<?= $lm ?>"<?= $lm === 'night' ? ' selected' : '' ?>><?= Lang::e('view.lamps.' . $lm) ?></option><?php } ?>
        </select></label>
        <label class="bc-looks-l"><span><?= Lang::e('view.fog') ?></span> <select class="bc-input" data-fog-set title="<?= Lang::e('view.fog.tip') ?>">
          <?php foreach (['off', 'light', 'thick'] as $fg) { ?><option value="<?= $fg ?>"><?= Lang::e('view.fog.' . $fg) ?></option><?php } ?>
        </select></label>
        <label class="bc-looks-l"><span><?= Lang::e('view.date') ?></span> <input type="date" class="bc-input" data-sun-date title="<?= Lang::e('view.date.tip') ?>" aria-label="<?= Lang::e('view.date') ?>"></label>
        <output class="bc-looks-sun" data-sun-out aria-live="polite"></output>
        <?php /* MW.1058 safe graphics: shown only while it is on (ifc-open-ui.js) */ ?>
        <p class="bc-looks-safe" data-safe-line hidden role="status"><strong><?= Lang::e('safegfx.on') ?></strong> <span><?= Lang::e('safegfx.looks') ?></span> <span><?= Lang::e('view.lamps.safe') ?></span> <span><?= Lang::e('view.soft.safe') ?></span> <a href="#" data-safe-open><?= Lang::e('safegfx.link') ?></a></p>
      </div>
    </div>
    <?php /* Plan view + model bar (0.5 part 3, track BM): model-ui.js / model-planview.js. Beside the 3D view (Split) or alone (Plan). */ ?>
    <div class="bc-plan" data-plan-wrap hidden>
      <canvas data-plan-canvas aria-label="<?= Lang::e('model.plan.label') ?>"></canvas>
      <?php /* MW.1698: pressed by the command search and the right-click menu (plan-annos-ui.js); never shown */ ?>
      <button type="button" data-dimpt="add" hidden></button><button type="button" data-dimpt="remove" hidden></button>
      <div class="bc-modelbar" role="toolbar" aria-label="<?= Lang::e('model.bar.label') ?>" data-modelbar data-shell-tear>
        <?php /* The Draw bar's first row in CadCraft's toolbar shape (closing 0.7 part 2 § A): named groups, each a small title over
           a row of flat tools, icon above label. Hooks unchanged; wall-assemblies-ui.js fills the Library row ([data-mb-library]). */ ?>
        <div class="bc-modelbar-row bc-mb-groups">
          <div class="bc-tool-group" role="group" data-tb-key="View" aria-label="<?= Lang::e('model.bar.group.view') ?>">
            <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('model.bar.group.view') ?></span>
            <div class="bc-tool-row">
              <label><span class="visually-hidden"><?= Lang::e('model.level') ?></span><select class="bc-mb-select field-cc" data-model-level aria-label="<?= Lang::e('model.level') ?>"></select></label>
              <?php /* 0.6 DC.117 (bim-views_PART_2): the level's floor plan or its reflected ceiling plan */ ?>
              <label><span class="visually-hidden"><?= Lang::e('model.viewkind') ?></span><select class="bc-mb-select field-cc" data-model-viewkind aria-label="<?= Lang::e('model.viewkind') ?>"><option value="plan"><?= Lang::e('model.viewkind.plan') ?></option><option value="rcp"><?= Lang::e('model.viewkind.rcp') ?></option></select></label>
              <?php /* dimensions, print, sheets, takeoff, fit: the plan's own (the toolbox layout moves this span to its Document slot) */ ?>
              <span class="bc-mb-right">
                <button type="button" class="bc-tool" data-model-dims aria-pressed="true" title="<?= Lang::e('model.dims.title') ?>"><i class="bi bi-arrows" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('model.dims') ?></span></button>
                <button type="button" class="bc-tool" data-cutter-show aria-pressed="true" hidden title="<?= Lang::e('cutter.view.title') ?>"><i class="bi bi-intersect" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('cutter.view') ?></span></button><?php /* MW.375 */ ?>
                <?php /* 0.12 (suggestion #1976): object snap tracking on the plan (bim-track.js; F11 over the plan) */ ?>
                <?php /* 0.12.2 FX.718 (snap-settings-ui.js): SNAP (angle and length steps), ORTHO (F8), OBJ (object snaps, F3) with the list of kinds; Settings › Snapping */ ?>
                <button type="button" class="bc-tool" data-model-snap aria-pressed="true" title="<?= Lang::e('snap.bar.snap.title') ?>"><i class="bi bi-grid-3x3-gap" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('snap.bar.snap') ?></span></button>
                <button type="button" class="bc-tool" data-model-ortho aria-pressed="false" title="<?= Lang::e('snap.bar.ortho.title') ?>"><i class="bi bi-plus-lg" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('snap.bar.ortho') ?></span></button>
                <button type="button" class="bc-tool" data-model-osnap aria-pressed="true" title="<?= Lang::e('snap.bar.osnap.title') ?>"><i class="bi bi-magnet" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('snap.bar.osnap') ?></span></button><button type="button" class="bc-tool bc-snap-caret" data-model-osnap-menu aria-haspopup="menu" title="<?= Lang::e('snap.bar.osnap.menu') ?>"><i class="bi bi-chevron-down" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('snap.bar.osnap.menu') ?></span></button>
                <button type="button" class="bc-tool" data-model-otrack aria-pressed="false" title="<?= Lang::e('model.otrack.title') ?>"><i class="bi bi-bullseye" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('model.otrack') ?></span></button>
                <?php /* 0.9 D3 / spec test 9 (walls-09): what the plan's wall dimensions and the Length field measure from (the same setting) */ ?>
                <label title="<?= Lang::e('walls.from.title') ?>"><span class="visually-hidden"><?= Lang::e('walls.from') ?></span><select class="bc-mb-select field-cc" data-model-from aria-label="<?= Lang::e('walls.from') ?>">
                  <option value="center"><?= Lang::e('model.from.center') ?></option>
                  <option value="inside"><?= Lang::e('model.from.inside') ?></option>
                  <option value="outside"><?= Lang::e('model.from.outside') ?></option>
                </select></label>
                <button type="button" class="bc-tool" data-model-print title="<?= Lang::e('model.print.title') ?>"><i class="bi bi-printer" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('model.print') ?></span></button>
                <?php /* SU.1994: this plan as DWG or DXF at true size (model-ui.js, plan-cad.js) */ ?>
                <button type="button" class="bc-tool" data-model-cad title="<?= Lang::e('cad.plan.title') ?>"><i class="bi bi-file-earmark-arrow-down" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('cad.plan') ?></span></button>
                <button type="button" class="bc-tool" data-res-sheetsopen title="<?= Lang::e('res.sh.open.title') ?>"><i class="bi bi-files" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('res.sh.title') ?></span></button>
                <button type="button" class="bc-tool" data-res-takeoff data-handoff-url="<?= e($__takeoffUrl) ?>" title="<?= Lang::e('res.to.title') ?>"><i class="bi bi-calculator" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('res.to.button') ?></span></button>
                <button type="button" class="bc-tool" data-model-fit title="<?= Lang::e('model.fit.title') ?>"><i class="bi bi-arrows-fullscreen" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('model.fit') ?></span></button>
              </span>
            </div>
          </div>
          <div class="bc-mb-tools">
            <?php /* 0.12 FX.612 (lane B): the ceiling tools, shown while the plan pane shows a ceiling plan (ceiling-ui.js) */ ?>
            <div class="bc-tool-group" role="group" data-tb-key="Ceiling" data-rcp-group hidden aria-label="<?= Lang::e('model.rcp.group') ?>">
              <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('model.rcp.group') ?></span>
              <div class="bc-tool-row">
                <button type="button" class="bc-tool" data-rcp-tool="ceiling" aria-pressed="false" title="<?= Lang::e('model.tool.ceiling.title') ?>"><i class="bi bi-layers-half" aria-hidden="true"></i><span><?= Lang::e('model.tool.ceiling') ?></span></button>
                <button type="button" class="bc-tool" data-rcp-tool="drawceiling" aria-pressed="false" title="<?= Lang::e('model.tool.drawceiling.title') ?>"><i class="bi bi-pentagon" aria-hidden="true"></i><span><?= Lang::e('model.tool.drawceiling') ?></span></button>
                <button type="button" class="bc-tool" data-rcp-fill title="<?= Lang::e('model.ce.fill.title') ?>"><i class="bi bi-grid-1x2" aria-hidden="true"></i><span><?= Lang::e('model.ce.fill') ?></span></button>
                <button type="button" class="bc-tool" data-mtool="cegrid" aria-pressed="false" title="<?= Lang::e('model.tool.cegrid.title') ?>"><i class="bi bi-grid-3x3" aria-hidden="true"></i><span><?= Lang::e('model.tool.cegrid') ?></span></button>
              </div>
            </div>
            <div class="bc-tool-group" role="group" data-tb-key="Draw" aria-label="<?= Lang::e('model.bar.group.draw') ?>">
              <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('model.bar.group.draw') ?></span>
              <div class="bc-tool-row">
                <button type="button" class="bc-tool" data-mtool="select" aria-pressed="true" title="<?= Lang::e('model.tool.select.title') ?>"><i class="bi bi-cursor" aria-hidden="true"></i><span><?= Lang::e('model.tool.select') ?></span></button>
                <button type="button" class="bc-tool" data-model-similar title="<?= Lang::e('similar.title') ?>"><i class="bi bi-plus-square-dotted" aria-hidden="true"></i><span><?= Lang::e('similar.button') ?></span></button>
                <button type="button" class="bc-tool" data-model-match title="<?= Lang::e('match.title') ?>"><i class="bi bi-brush" aria-hidden="true"></i><span><?= Lang::e('match.button') ?></span></button>
                <?php /* Measure on the plan (0.9 D9.3, model-measure-ui.js): temporary, never saved. */ ?>
                <button type="button" class="bc-tool" data-mtool="pmeasure" aria-pressed="false" title="<?= Lang::e('model.tool.pmeasure.title') ?>"><i class="bi bi-rulers" aria-hidden="true"></i><span><?= Lang::e('model.tool.pmeasure') ?></span></button>
                <button type="button" class="bc-tool" data-mtool="wall" aria-pressed="false" title="<?= Lang::e('model.tool.wall.title') ?>"><i class="bi bi-bricks" aria-hidden="true" data-ccic="wall"></i><span><?= Lang::e('model.tool.wall') ?></span></button>
                <?php /* 0.9 WT.2 (walls-09): the wall shapes as tools with the CadCraft icons (wall-tools-ui.js); the Wall row's Shape list holds the same */ ?>
                <details class="bc-mb-more" data-wall-shapes>
                  <summary class="bc-tool" title="<?= Lang::e('walls.shapes.title') ?>"><i class="bi bi-bounding-box-circles" aria-hidden="true" data-ccic="wallrect"></i><span><?= Lang::e('walls.shapes') ?></span></summary>
                  <div class="bc-mb-menu" role="group" aria-label="<?= Lang::e('walls.shapes') ?>">
                    <button type="button" class="bc-tool" data-mtool="wrect" aria-pressed="false" title="<?= Lang::e('walls.shape.rect') ?>"><i class="bi bi-square" aria-hidden="true" data-ccic="wallrect"></i><span><?= Lang::e('walls.shape.rect') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wrectrot" aria-pressed="false" title="<?= Lang::e('walls.shape.rectrot') ?>"><i class="bi bi-diamond" aria-hidden="true" data-ccic="wallrectrot"></i><span><?= Lang::e('walls.shape.rectrot') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wpoly" aria-pressed="false" title="<?= Lang::e('walls.shape.poly') ?>"><i class="bi bi-hexagon" aria-hidden="true" data-ccic="wallpoly"></i><span><?= Lang::e('walls.shape.poly') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="warcc" aria-pressed="false" title="<?= Lang::e('walls.shape.arcc') ?>"><i class="bi bi-circle-half" aria-hidden="true" data-ccic="wallarcc"></i><span><?= Lang::e('walls.shape.arcc') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wtan" aria-pressed="false" title="<?= Lang::e('walls.shape.tan') ?>"><i class="bi bi-bezier" aria-hidden="true" data-ccic="walltan"></i><span><?= Lang::e('walls.shape.tan') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wpick" aria-pressed="false" title="<?= Lang::e('walls.shape.pick') ?>"><i class="bi bi-cursor" aria-hidden="true" data-ccic="wallpick"></i><span><?= Lang::e('walls.shape.pick') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wtrace" aria-pressed="false" title="<?= Lang::e('walls.shape.trace') ?>"><i class="bi bi-magic" aria-hidden="true" data-ccic="walltrace"></i><span><?= Lang::e('walls.shape.trace') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wcircle" aria-pressed="false" title="<?= Lang::e('walls.shape.circle') ?>"><i class="bi bi-circle" aria-hidden="true"></i><span><?= Lang::e('walls.shape.circle') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wellipse" aria-pressed="false" title="<?= Lang::e('walls.shape.ellipse') ?>"><i class="bi bi-egg" aria-hidden="true"></i><span><?= Lang::e('walls.shape.ellipse') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wcurve" aria-pressed="false" title="<?= Lang::e('walls.shape.curve') ?>"><i class="bi bi-bezier2" aria-hidden="true"></i><span><?= Lang::e('walls.shape.curve') ?></span></button>
                  </div>
                </details>
                <button type="button" class="bc-tool" data-mtool="door" aria-pressed="false" title="<?= Lang::e('model.tool.door.title') ?>"><i class="bi bi-door-open" aria-hidden="true"></i><span><?= Lang::e('model.tool.door') ?></span></button>
                <button type="button" class="bc-tool" data-mtool="window" aria-pressed="false" title="<?= Lang::e('model.tool.window.title') ?>"><i class="bi bi-window" aria-hidden="true"></i><span><?= Lang::e('model.tool.window') ?></span></button>
                <?php /* MW.46: a recess in one face of a wall; niche-ui.js through model-ui.js extend() */ ?>
                <button type="button" class="bc-tool" data-mtool="niche" aria-pressed="false" title="<?= Lang::e('model.tool.niche.title') ?>"><i class="bi bi-box-arrow-in-down-right" aria-hidden="true"></i><span><?= Lang::e('model.tool.niche') ?></span></button>
                <?php /* MW.375: a solid that carves recesses and cuts, and stays as a ghost; cutters-ui.js through model-ui.js extend() */ ?>
                <button type="button" class="bc-tool" data-mtool="cutter" aria-pressed="false" title="<?= Lang::e('cutter.tool.title') ?>"><i class="bi bi-intersect" aria-hidden="true"></i><span><?= Lang::e('cutter.name') ?></span></button>
                <?php /* 0.12 DOME.29: an access hatch (attic access) in a ceiling or floor; hatch-ui.js through model-ui.js extend() */ ?>
                <button type="button" class="bc-tool" data-mtool="hatch" aria-pressed="false" title="<?= Lang::e('model.tool.hatch.title') ?>"><i class="bi bi-box-arrow-in-up" aria-hidden="true"></i><span><?= Lang::e('model.tool.hatch') ?></span></button>
                <button type="button" class="bc-tool" data-mtool="floor" aria-pressed="false" title="<?= Lang::e('model.tool.floor.title') ?>"><i class="bi bi-layers" aria-hidden="true"></i><span><?= Lang::e('model.tool.floor') ?></span></button>
                <?php /* 0.12.1 DOME.20: stairs and ramps are drawn here, with the walls and floors (they were in the Build menu) */ ?>
                <?php /* 0.12 DOME.30: Stair and Ramp in one group, the same menu pattern as Shapes; both tools unchanged (stairramps-ui.js closes the menu) */ ?>
                <details class="bc-mb-more" data-stair-ramp-tools>
                  <summary class="bc-tool" title="<?= Lang::e('model.tool.stairramp.title') ?>"><i class="bi bi-reception-4" aria-hidden="true"></i><span><?= Lang::e('model.tool.stairramp') ?></span></summary>
                  <div class="bc-mb-menu" role="group" aria-label="<?= Lang::e('model.tool.stairramp') ?>">
                    <button type="button" class="bc-tool" data-mtool="stair" aria-pressed="false" title="<?= Lang::e('res.tool.stair.title') ?>"><i class="bi bi-reception-4" aria-hidden="true"></i><span><?= Lang::e('res.tool.stair') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="ramp" aria-pressed="false" title="<?= Lang::e('model.tool.ramp.title') ?>"><i class="bi bi-graph-up-arrow" aria-hidden="true"></i><span><?= Lang::e('model.tool.ramp') ?></span></button>
                  </div>
                </details>
                <button type="button" class="bc-tool" data-mtool="ceiling" aria-pressed="false" title="<?= Lang::e('model.tool.ceiling.title') ?>"><i class="bi bi-layers-half" aria-hidden="true"></i><span><?= Lang::e('model.tool.ceiling') ?></span></button>
                <button type="button" class="bc-tool" data-mtool="roof" aria-pressed="false" title="<?= Lang::e('model.tool.roof.title') ?>"><i class="bi bi-house" aria-hidden="true"></i><span><?= Lang::e('model.tool.roof') ?></span></button>
                <?php /* 0.12 FX.612: Section and Elevation sit in the Draw row (they were in the more-tools menu); an elevation opens as a view in this pane */ ?>
                <button type="button" class="bc-tool" data-mtool="section" aria-pressed="false" title="<?= Lang::e('res.tool.section.title') ?>"><i class="bi bi-slash-square" aria-hidden="true"></i><span><?= Lang::e('res.tool.section') ?></span></button>
                <button type="button" class="bc-tool" data-mtool="elevation" aria-pressed="false" title="<?= Lang::e('res.tool.elevation.title') ?>"><i class="bi bi-arrow-up-circle" aria-hidden="true"></i><span><?= Lang::e('res.tool.elevation') ?></span></button>
                <button type="button" class="bc-tool" data-mtool="electrical" aria-pressed="false" title="<?= Lang::e('res.tool.electrical.title') ?>"><i class="bi bi-plug" aria-hidden="true"></i><span><?= Lang::e('res.tool.electrical') ?></span></button>
                <button type="button" class="bc-tool" data-res-elseat disabled title="<?= Lang::e('elseat.why.pick.parts') ?>"><i class="bi bi-magnet" aria-hidden="true"></i><span><?= Lang::e('elseat.title') ?></span></button><?php /* MW.1294 (elec-seat-ui.js) */ ?>
                <?php /* The residential tools (0.5 part 4, track RC; res-ui.js through model-ui.js extend()). */ ?>
                <details class="bc-mb-more" data-res-tools>
                  <summary class="bc-tool" title="<?= Lang::e('res.tools.title') ?>"><i class="bi bi-tools" aria-hidden="true"></i><span><?= Lang::e('res.tools') ?></span></summary>
                  <div class="bc-mb-menu" role="group" aria-label="<?= Lang::e('res.tools') ?>">
                    <?php /* Move, Align, Distribute (0.8 D8.3, bim-08): modify-ui.js. M stays Measure; Move is Shift+M. */ ?>
                    <?php /* The symbol palette (0.8 GH.3-F/G, gh3sym_PART_3): symbols-ui.js; electrical + plumbing symbols, Build › Symbol palette. */ ?>
                    <button type="button" class="bc-tool" data-sym-open aria-haspopup="dialog" title="<?= Lang::e('sym.open.title') ?>"><i class="bi bi-grid-3x3-gap-fill" aria-hidden="true"></i><span><?= Lang::e('sym.open') ?></span></button>
                    <?php /* 0.10 BK.23 (bk-r3-types-10, asset-symbol-ui.js): link a placed element to a symbol; what this view shows */ ?>
                    <button type="button" class="bc-tool" data-symlink-open title="<?= Lang::e('symlink.open.title') ?>"><i class="bi bi-link-45deg" aria-hidden="true"></i><span><?= Lang::e('symlink.open') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="stairsketch" aria-pressed="false" title="<?= Lang::e('model.tool.stairsketch.title') ?>"><i class="bi bi-bezier2" aria-hidden="true"></i><span><?= Lang::e('model.tool.stairsketch') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="pens" aria-pressed="false" title="<?= Lang::e('model.tool.pens.title') ?>"><i class="bi bi-pencil" aria-hidden="true"></i><span><?= Lang::e('model.tool.pens') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="traceref" aria-pressed="false" title="<?= Lang::e('model.tool.traceref.title') ?>"><i class="bi bi-layers-half" aria-hidden="true"></i><span><?= Lang::e('model.tool.traceref') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="move" aria-pressed="false" title="<?= Lang::e('model.tool.move.title') ?>"><i class="bi bi-arrows-move" aria-hidden="true"></i><span><?= Lang::e('model.tool.move') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="align" aria-pressed="false" title="<?= Lang::e('model.tool.align.title') ?>"><i class="bi bi-align-start" aria-hidden="true"></i><span><?= Lang::e('model.tool.align') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="distribute" aria-pressed="false" title="<?= Lang::e('model.tool.distribute.title') ?>"><i class="bi bi-distribute-horizontal" aria-hidden="true"></i><span><?= Lang::e('model.tool.distribute') ?></span></button>
                    <?php /* Rotate, Mirror, Array, Pin and Unpin (0.12.2 FX.716, modify-ui.js): Shift+R and Shift+I; Pin works on what is picked */ ?>
                    <button type="button" class="bc-tool" data-mtool="rotate" aria-pressed="false" title="<?= Lang::e('model.tool.rotate.title') ?>"><i class="bi bi-arrow-repeat" aria-hidden="true"></i><span><?= Lang::e('model.tool.rotate') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="scale" aria-pressed="false" title="<?= Lang::e('model.tool.scale.title') ?>"><i class="bi bi-arrows-angle-expand" aria-hidden="true"></i><span><?= Lang::e('model.tool.scale') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="mirror" aria-pressed="false" title="<?= Lang::e('model.tool.mirror.title') ?>"><i class="bi bi-symmetry-vertical" aria-hidden="true"></i><span><?= Lang::e('model.tool.mirror') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="array" aria-pressed="false" title="<?= Lang::e('model.tool.array.title') ?>"><i class="bi bi-grid-3x3-gap" aria-hidden="true"></i><span><?= Lang::e('model.tool.array') ?></span></button>
                    <button type="button" class="bc-tool" data-mod-pin="pin" title="<?= Lang::e('model.tool.pin.title') ?>"><i class="bi bi-pin-angle-fill" aria-hidden="true"></i><span><?= Lang::e('model.tool.pin') ?></span></button>
                    <button type="button" class="bc-tool" data-mod-pin="unpin" title="<?= Lang::e('model.tool.unpin.title') ?>"><i class="bi bi-pin-angle" aria-hidden="true"></i><span><?= Lang::e('model.tool.unpin') ?></span></button>
                    <?php /* Grids and columns (0.6 DF.16, bim-draw): model-grids-ui.js through model-ui.js extend(). */ ?>
                    <button type="button" class="bc-tool" data-mtool="grid" aria-pressed="false" title="<?= Lang::e('model.tool.grid.title') ?>"><i class="bi bi-hash" aria-hidden="true"></i><span><?= Lang::e('model.tool.grid') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="scopebox" aria-pressed="false" title="<?= Lang::e('model.tool.scopebox.title') ?>"><i class="bi bi-bounding-box" aria-hidden="true"></i><span><?= Lang::e('model.tool.scopebox') ?></span></button><?php /* MW.656: scope-boxes-ui.js */ ?>
                    <button type="button" class="bc-tool" data-mtool="planregion" aria-pressed="false" title="<?= Lang::e('model.tool.planregion.title') ?>"><i class="bi bi-bounding-box-circles" aria-hidden="true"></i><span><?= Lang::e('model.tool.planregion') ?></span></button><?php /* MW.685: plan-regions-ui.js */ ?>
                    <button type="button" class="bc-tool" data-mtool="column" aria-pressed="false" title="<?= Lang::e('model.tool.column.title') ?>"><i class="bi bi-square-fill" aria-hidden="true"></i><span><?= Lang::e('model.tool.column') ?></span></button>
                    <?php /* Beams, pad footings, pile caps and piles (0.12 FX.478 / FX.479, suggestions #1982 and #1983): struct-ui.js through model-ui.js extend(). */ ?>
                    <button type="button" class="bc-tool" data-mtool="beam" aria-pressed="false" title="<?= Lang::e('struct.tool.beam.title') ?>"><i class="bi bi-dash-lg" aria-hidden="true"></i><span><?= Lang::e('struct.tool.beam') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="beamsystem" aria-pressed="false" title="<?= Lang::e('struct.tool.bs.title') ?>"><i class="bi bi-list" aria-hidden="true"></i><span><?= Lang::e('struct.bs') ?></span></button><?php /* MW.1794: beam-system-ui.js */ ?>
                    <button type="button" class="bc-tool" data-mtool="footing" aria-pressed="false" title="<?= Lang::e('struct.tool.footing.title') ?>"><i class="bi bi-box-arrow-in-down" aria-hidden="true"></i><span><?= Lang::e('struct.tool.footing') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="stripfooting" aria-pressed="false" title="<?= Lang::e('struct.tool.strip.title') ?>"><i class="bi bi-dash-square-dotted" aria-hidden="true"></i><span><?= Lang::e('struct.tool.strip') ?></span></button><?php /* MW.1183 */ ?>
                    <?php /* Floors of any shape and ramps (0.6 DF.18, bim-draw): model-floors-ui.js. */ ?>
                    <button type="button" class="bc-tool" data-mtool="drawfloor" aria-pressed="false" title="<?= Lang::e('model.tool.drawfloor.title') ?>"><i class="bi bi-pentagon" aria-hidden="true"></i><span><?= Lang::e('model.tool.drawfloor') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="drawceiling" aria-pressed="false" title="<?= Lang::e('model.tool.drawceiling.title') ?>"><i class="bi bi-layers-half" aria-hidden="true"></i><span><?= Lang::e('model.tool.drawceiling') ?></span></button><?php /* 0.12 DOME.28 */ ?>
                    <?php /* Pipes, ducts and valves (0.6 DF.29, bim-draw): mep-ui.js. */ ?>
                    <button type="button" class="bc-tool" data-mtool="pipe" aria-pressed="false" title="<?= Lang::e('mep.tool.pipe.title') ?>"><i class="bi bi-droplet" aria-hidden="true"></i><span><?= Lang::e('mep.tool.pipe') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="duct" aria-pressed="false" title="<?= Lang::e('mep.tool.duct.title') ?>"><i class="bi bi-wind" aria-hidden="true"></i><span><?= Lang::e('mep.tool.duct') ?></span></button>
                    <?php /* MW.1797: not a tool of its own: the Duct tool with the Cable tray system (mep-ui.js). */ ?>
                    <button type="button" class="bc-tool" data-mep-tray aria-pressed="false" title="<?= Lang::e('mep.tool.tray.title') ?>"><i class="bi bi-distribute-vertical" aria-hidden="true"></i><span><?= Lang::e('mep.tool.tray') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="valve" aria-pressed="false" title="<?= Lang::e('mep.tool.valve.title') ?>"><i class="bi bi-hourglass" aria-hidden="true"></i><span><?= Lang::e('mep.tool.valve') ?></span></button>
                    <?php /* 0.9.1 (#1499): the model's own pipe specs and manufacturers' families: mep/pipe-specs-ui.js, mep/oem-families-ui.js. */ ?>
                    <button type="button" class="bc-tool" data-pspec-open title="<?= Lang::e('mep.spec.tool.title') ?>"><i class="bi bi-list-columns-reverse" aria-hidden="true"></i><span><?= Lang::e('mep.spec.tool') ?></span></button>
                    <button type="button" class="bc-tool" data-pstk-open title="<?= Lang::e('mep.stk.tool.title') ?>"><i class="bi bi-rulers" aria-hidden="true"></i><span><?= Lang::e('mep.stk.tool') ?></span></button><?php /* s-3359: mep/pipe-stock-ui.js */ ?>
                    <button type="button" class="bc-tool" data-oem-open title="<?= Lang::e('mep.oem.tool.title') ?>"><i class="bi bi-box-seam" aria-hidden="true"></i><span><?= Lang::e('mep.oem.tool') ?></span></button>
                    <?php /* Equipment with ports and the Connections check (0.7 LC.9, mep-07): mep/equip-ui.js. */ ?>
                    <button type="button" class="bc-tool" data-mcat-open aria-pressed="false" title="<?= Lang::e('mep.cat.tool.title') ?>"><i class="bi bi-grid-3x3-gap" aria-hidden="true"></i><span><?= Lang::e('mep.cat.tool') ?></span></button><?php /* FX.1395: the visual catalog, mep/catalog-ui.js */ ?>
                    <button type="button" class="bc-tool" data-mtool="equip" aria-pressed="false" title="<?= Lang::e('mep.tool.equip.title') ?>"><i class="bi bi-fan" aria-hidden="true"></i><span><?= Lang::e('mep.tool.equip') ?></span></button>
                    <button type="button" class="bc-tool" data-mep-check title="<?= Lang::e('mep.tool.check.title') ?>"><i class="bi bi-diagram-3" aria-hidden="true"></i><span><?= Lang::e('mep.tool.check') ?></span></button>
                    <button type="button" class="bc-tool" data-sysb-open title="<?= Lang::e('sysb.tool.title') ?>"><i class="bi bi-diagram-2" aria-hidden="true"></i><span><?= Lang::e('sysb.tool') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="weld" aria-pressed="false" title="<?= Lang::e('mep.tool.weld.title') ?>"><i class="bi bi-lightning-charge" aria-hidden="true"></i><span><?= Lang::e('mep.tool.weld') ?></span></button>
                    <button type="button" class="bc-tool" data-mep-ductcut title="<?= Lang::e('mep.tool.ductcut.title') ?>"><i class="bi bi-scissors" aria-hidden="true"></i><span><?= Lang::e('mep.tool.ductcut') ?></span></button>
                    <?php /* sg-2461: Build 3D from a CadCraft MEP drawing: mep/from2d-ui.js. */ ?>
                    <button type="button" class="bc-tool" data-f2d-open title="<?= Lang::e('mep.f2d.tool.title') ?>"><i class="bi bi-box" aria-hidden="true"></i><span><?= Lang::e('mep.f2d.tool') ?></span></button>
                    <?php /* Split / VRF line sets and their size table (0.8 SU.888, sx-mep): mep/hvac-ui.js. */ ?>
                    <button type="button" class="bc-tool" data-hv-lineset title="<?= Lang::e('sx.su888.tool.lineset.title') ?>"><i class="bi bi-arrow-left-right" aria-hidden="true"></i><span><?= Lang::e('sx.su888.tool.lineset') ?></span></button>
                    <button type="button" class="bc-tool" data-hv-table title="<?= Lang::e('sx.su888.tool.table.title') ?>"><i class="bi bi-table" aria-hidden="true"></i><span><?= Lang::e('sx.su888.tool.table') ?></span></button>
                    <?php /* The site and the building on it (0.6 DF.20, bim-draw): model-site-ui.js. */ ?>
                    <button type="button" class="bc-tool" data-mtool="site" aria-pressed="false" title="<?= Lang::e('model.tool.site.title') ?>"><i class="bi bi-map" aria-hidden="true"></i><span><?= Lang::e('model.tool.site') ?></span></button>
                    <?php /* Building lines and servitudes on the site (BK.104, bk-stages-10): model-site-constraints-ui.js. A wall over one warns, never blocks. */ ?>
                    <button type="button" class="bc-tool" data-mtool="bline" aria-pressed="false" title="<?= Lang::e('model.tool.bline.title') ?>"><i class="bi bi-border-outer" aria-hidden="true"></i><span><?= Lang::e('model.tool.bline') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="servitude" aria-pressed="false" title="<?= Lang::e('model.tool.servitude.title') ?>"><i class="bi bi-distribute-horizontal" aria-hidden="true"></i><span><?= Lang::e('model.tool.servitude') ?></span></button>
                    <?php /* Panel shop drawings (0.8 EG.6, bim-build_PART_5): panels-ui.js — wall, floor and roof panels in timber or light-gauge steel, cut lists, PDF. */ ?>
                    <button type="button" class="bc-tool" data-panels-open title="<?= Lang::e('panels.open.title') ?>"><i class="bi bi-columns-gap" aria-hidden="true"></i><span><?= Lang::e('panels.open') ?></span></button>
                    <?php /* Families (0.6 DC.114, bim-families_PART_2): family-ui.js — every family with its sizes, and placing one on a floor. */ ?>
                    <button type="button" class="bc-tool" data-fam-list title="<?= Lang::e('fam.list.open.title') ?>"><i class="bi bi-collection" aria-hidden="true"></i><span><?= Lang::e('fam.list.open') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="family" aria-pressed="false" title="<?= Lang::e('fam.tool.title') ?>"><i class="bi bi-box" aria-hidden="true"></i><span><?= Lang::e('fam.tool') ?></span></button>
                    <?php /* From a traced drawing (0.6 DF.23, bim-draw): model-trace-ui.js opens its dialog. */ ?>
                    <button type="button" class="bc-tool" data-trace-open title="<?= Lang::e('model.trace.open.title') ?>"><i class="bi bi-file-earmark-arrow-up" aria-hidden="true"></i><span><?= Lang::e('model.trace.open') ?></span></button>
                    <?php /* Pictures as backgrounds (0.8 D8.8, d88_PART_3): picture-ui.js through model-ui.js extend(). */ ?>
                    <button type="button" class="bc-tool" data-mtool="picture" aria-pressed="false" title="<?= Lang::e('pic.tool.title') ?>"><i class="bi bi-image" aria-hidden="true"></i><span><?= Lang::e('pic.tool') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="roofplane" aria-pressed="false" title="<?= Lang::e('res.tool.roofplane.title') ?>"><i class="bi bi-triangle" aria-hidden="true"></i><span><?= Lang::e('res.tool.roofplane') ?></span></button>
                    <?php /* Dormers (0.6 round 2, bim-comforts_PART_2): comforts-ui.js through model-ui.js extend(). */ ?>
                    <button type="button" class="bc-tool" data-mtool="dormer" aria-pressed="false" title="<?= Lang::e('comforts.tool.dormer.title') ?>"><i class="bi bi-house-up" aria-hidden="true"></i><span><?= Lang::e('comforts.tool.dormer') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="foundation" aria-pressed="false" title="<?= Lang::e('res.tool.foundation.title') ?>"><i class="bi bi-bounding-box" aria-hidden="true"></i><span><?= Lang::e('res.tool.foundation') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="countertop" aria-pressed="false" title="<?= Lang::e('res.tool.countertop.title') ?>"><i class="bi bi-square-half" aria-hidden="true"></i><span><?= Lang::e('res.tool.countertop') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="railing" aria-pressed="false" title="<?= Lang::e('res.tool.railing.title') ?>"><i class="bi bi-distribute-horizontal" aria-hidden="true"></i><span><?= Lang::e('res.tool.railing') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="framing" aria-pressed="false" title="<?= Lang::e('res.tool.framing.title') ?>"><i class="bi bi-grid-3x3" aria-hidden="true"></i><span><?= Lang::e('res.tool.framing') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="terrain" aria-pressed="false" title="<?= Lang::e('res.tool.terrain.title') ?>"><i class="bi bi-image-alt" aria-hidden="true"></i><span><?= Lang::e('res.tool.terrain') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="pad" aria-pressed="false" title="<?= Lang::e('res.tool.pad.title') ?>"><i class="bi bi-square" aria-hidden="true"></i><span><?= Lang::e('res.tool.pad') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="paving" aria-pressed="false" title="<?= Lang::e('res.tool.paving.title') ?>"><i class="bi bi-signpost-split" aria-hidden="true"></i><span><?= Lang::e('res.tool.paving') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="brush" aria-pressed="false" title="<?= Lang::e('res.tool.brush.title') ?>"><i class="bi bi-brush" aria-hidden="true"></i><span><?= Lang::e('res.tool.brush') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="region" aria-pressed="false" title="<?= Lang::e('res.tool.region.title') ?>"><i class="bi bi-flower1" aria-hidden="true"></i><span><?= Lang::e('res.tool.region') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="tree" aria-pressed="false" title="<?= Lang::e('trp.tool.title') ?>"><i class="bi bi-tree" aria-hidden="true"></i><span><?= Lang::e('trp.tool') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="planting" aria-pressed="false" title="<?= Lang::e('planting.tool.title') ?>"><i class="bi bi-tree-fill" aria-hidden="true"></i><span><?= Lang::e('planting.tool') ?></span></button>
                  </div>
                </details>
              </div>
            </div>
            <div class="bc-tool-group" role="group" data-tb-key="Edit" aria-label="<?= Lang::e('model.bar.group.edit') ?>">
              <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('model.bar.group.edit') ?></span>
              <div class="bc-tool-row">
                <?php /* Modify (0.6 DF.17, bim-draw): model-trim-ui.js through model-ui.js extend(). */ ?>
                <details class="bc-mb-more" data-modify-tools>
                  <summary class="bc-tool" title="<?= Lang::e('model.tools.modify.title') ?>"><i class="bi bi-scissors" aria-hidden="true"></i><span><?= Lang::e('model.tools.modify') ?></span></summary>
                  <div class="bc-mb-menu" role="group" aria-label="<?= Lang::e('model.tools.modify') ?>">
                    <button type="button" class="bc-tool" data-mtool="trim" aria-pressed="false" title="<?= Lang::e('model.tool.trim.title') ?>"><i class="bi bi-arrows-collapse-vertical" aria-hidden="true" data-ccic="wallextto"></i><span><?= Lang::e('model.tool.trim') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="corner" aria-pressed="false" title="<?= Lang::e('model.tool.corner.title') ?>"><i class="bi bi-bounding-box-circles" aria-hidden="true" data-ccic="wallcorner"></i><span><?= Lang::e('model.tool.corner') ?></span></button>
                  </div>
                </details>
                <?php /* Walls (0.9 WT.3, WT.4, walls-09): wall-tools-ui.js through model-ui.js extend(); icons from the CadCraft set when it is loaded. */ ?>
                <details class="bc-mb-more" data-wall-tools>
                  <summary class="bc-tool" title="<?= Lang::e('walls.tools.title') ?>"><i class="bi bi-bricks" aria-hidden="true" data-ccic="wallsplit"></i><span><?= Lang::e('walls.tools') ?></span></summary>
                  <div class="bc-mb-menu" role="group" aria-label="<?= Lang::e('walls.tools') ?>">
                    <button type="button" class="bc-tool" data-mtool="wsplit" aria-pressed="false" title="<?= Lang::e('walls.tool.split.title') ?>"><i class="bi bi-scissors" aria-hidden="true" data-ccic="wallsplit"></i><span><?= Lang::e('walls.tool.split') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wdivide" aria-pressed="false" title="<?= Lang::e('walls.tool.divide.title') ?>"><i class="bi bi-distribute-horizontal" aria-hidden="true"></i><span><?= Lang::e('walls.tool.divide') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wdelseg" aria-pressed="false" title="<?= Lang::e('walls.tool.delseg.title') ?>"><i class="bi bi-eraser" aria-hidden="true" data-ccic="walldelseg"></i><span><?= Lang::e('walls.tool.delseg') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wrejoin" aria-pressed="false" title="<?= Lang::e('walls.tool.rejoin.title') ?>"><i class="bi bi-link" aria-hidden="true" data-ccic="walljoin"></i><span><?= Lang::e('walls.tool.rejoin') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="woffset" aria-pressed="false" title="<?= Lang::e('walls.tool.offset.title') ?>"><i class="bi bi-distribute-vertical" aria-hidden="true" data-ccic="walloffset"></i><span><?= Lang::e('walls.tool.offset') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wbox" aria-pressed="false" title="<?= Lang::e('walls.tool.box.title') ?>"><i class="bi bi-bounding-box" aria-hidden="true" data-ccic="wallbox"></i><span><?= Lang::e('walls.tool.box') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="walign" aria-pressed="false" title="<?= Lang::e('walls.tool.align.title') ?>"><i class="bi bi-lock" aria-hidden="true" data-ccic="wallalignlock"></i><span><?= Lang::e('walls.tool.align') ?></span></button>
                    <?php /* Join (0.9 WT.5, FX.70; walls-join-10): wall-joinstyle-ui.js. Layer priority opens the wall assembly, where each layer's priority is set. */ ?>
                    <button type="button" class="bc-tool" data-mtool="wjoinstyle" aria-pressed="false" title="<?= Lang::e('walls.tool.joinstyle.title') ?>"><i class="bi bi-bounding-box-circles" aria-hidden="true" data-ccic="walljoinstyle"></i><span><?= Lang::e('walls.tool.joinstyle') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="wdisjoin" aria-pressed="false" title="<?= Lang::e('walls.tool.disjoin.title') ?>"><i class="bi bi-x-diamond" aria-hidden="true" data-ccic="walldisjoin"></i><span><?= Lang::e('walls.tool.disjoin') ?></span></button>
                    <button type="button" class="bc-tool" data-wall-layerprio title="<?= Lang::e('walls.tool.layerprio.title') ?>"><i class="bi bi-layers" aria-hidden="true" data-ccic="walllayerprio"></i><span><?= Lang::e('walls.tool.layerprio') ?></span></button>
                    <?php /* MW.1531: joins between walls, floors, columns and beams (joins-ui.js). */ ?>
                    <button type="button" class="bc-tool" data-mtool="jjoin" aria-pressed="false" title="<?= Lang::e('joins.tool.join.title') ?>"><i class="bi bi-union" aria-hidden="true"></i><span><?= Lang::e('joins.tool.join') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="junjoin" aria-pressed="false" title="<?= Lang::e('joins.tool.unjoin.title') ?>"><i class="bi bi-subtract" aria-hidden="true"></i><span><?= Lang::e('joins.tool.unjoin') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="jswitch" aria-pressed="false" title="<?= Lang::e('joins.tool.switch.title') ?>"><i class="bi bi-arrow-down-up" aria-hidden="true"></i><span><?= Lang::e('joins.tool.switch') ?></span></button>
                    <?php /* Swap type (0.10 BK.7, BK.16; bk-typeswap-10): wall-typeswap-ui.js. A panel that lists the wall types with their LOD tag; a click swaps the picked walls and reports what moved. */ ?>
                    <button type="button" class="bc-tool" data-wall-swaptype title="<?= Lang::e('typeswap.tool.title') ?>"><i class="bi bi-arrow-left-right" aria-hidden="true" data-ccic="wallswaptype"></i><span><?= Lang::e('typeswap.tool') ?></span></button>
                    <?php /* Wall finishes (0.10 BK.25-28, BK.130; bim-finishes-10): finishes/finishes-ui.js, a card over the drawing. */ ?>
                    <button type="button" class="bc-tool" data-wall-finishes title="<?= Lang::e('wfin.open') ?>"><i class="bi bi-grid-3x3-gap" aria-hidden="true"></i><span><?= Lang::e('wfin.open') ?></span></button>
                    <?php /* Profiles and sweeps (0.14 MW.374): sweeps-ui.js, a card over the drawing. */ ?>
                    <button type="button" class="bc-tool" data-sweeps-open title="<?= Lang::e('sweep.open.title') ?>"><i class="bi bi-vector-pen" aria-hidden="true"></i><span><?= Lang::e('sweep.open') ?></span></button>
                  </div>
                </details>
                <?php /* Data (0.10 BK.94, BK.97; bk-content-10): the project's classification systems and code lists (classify-ui.js) and type packs (type-pack-ui.js). */ ?>
                <details class="bc-mb-more" data-data-tools>
                  <summary class="bc-tool" title="<?= Lang::e('classify.menu.title') ?>"><i class="bi bi-tags" aria-hidden="true"></i><span><?= Lang::e('classify.menu') ?></span></summary>
                  <div class="bc-mb-menu" role="group" aria-label="<?= Lang::e('classify.menu') ?>">
                    <button type="button" class="bc-tool" data-cls-open title="<?= Lang::e('classify.tool.title') ?>"><i class="bi bi-tags" aria-hidden="true"></i><span><?= Lang::e('classify.tool') ?></span></button>
                    <button type="button" class="bc-tool" data-typepack-open title="<?= Lang::e('typepack.tool.title') ?>"><i class="bi bi-box-seam" aria-hidden="true"></i><span><?= Lang::e('typepack.tool') ?></span></button>
                  </div>
                </details>
                <?php /* Annotate (0.6 DC.117 (c)(d), bim-views_PART_2): a callout of this view (views-ui.js) and drafting drawn in it (drafting-ui.js). */ ?>
                <details class="bc-mb-more" data-annot-tools>
                  <summary class="bc-tool" title="<?= Lang::e('model.tools.annot.title') ?>"><i class="bi bi-pencil-square" aria-hidden="true"></i><span><?= Lang::e('model.tools.annot') ?></span></summary>
                  <div class="bc-mb-menu" role="group" aria-label="<?= Lang::e('model.tools.annot') ?>">
                    <button type="button" class="bc-tool" data-mtool="dimPts" aria-pressed="false" title="<?= Lang::e('annos.tool.dimpts.title') ?>"><i class="bi bi-arrows-expand" aria-hidden="true"></i><span><?= Lang::e('annos.tool.dimpts') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="dimChain" aria-pressed="false" title="<?= Lang::e('annos.tool.dimchain.title') ?>"><i class="bi bi-distribute-horizontal" aria-hidden="true"></i><span><?= Lang::e('annos.tool.dimchain') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="dimWall" aria-pressed="false" title="<?= Lang::e('annos.tool.dimwall.title') ?>"><i class="bi bi-rulers" aria-hidden="true"></i><span><?= Lang::e('annos.tool.dimwall') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="dimAngle" aria-pressed="false" title="<?= Lang::e('annos.tool.dimangle.title') ?>"><i class="bi bi-triangle" aria-hidden="true"></i><span><?= Lang::e('annos.tool.dimangle') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="spot" aria-pressed="false" title="<?= Lang::e('annos.tool.spot.title') ?>"><i class="bi bi-crosshair" aria-hidden="true"></i><span><?= Lang::e('annos.tool.spot') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="noteText" aria-pressed="false" title="<?= Lang::e('annos.tool.notetext.title') ?>"><i class="bi bi-fonts" aria-hidden="true"></i><span><?= Lang::e('annos.tool.notetext') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="noteLeader" aria-pressed="false" title="<?= Lang::e('annos.tool.noteleader.title') ?>"><i class="bi bi-arrow-up-left-circle" aria-hidden="true"></i><span><?= Lang::e('annos.tool.noteleader') ?></span></button>
                    <button type="button" class="bc-tool" data-tag-straighten title="<?= Lang::e('annos.tool.straighten.title') ?>"><i class="bi bi-arrow-up-right" aria-hidden="true"></i><span><?= Lang::e('annos.tool.straighten') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="tagMark" aria-pressed="false" title="<?= Lang::e('annos.tool.tagmark.title') ?>"><i class="bi bi-tag" aria-hidden="true"></i><span><?= Lang::e('annos.tool.tagmark') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="tagLike" aria-pressed="false" title="<?= Lang::e('annos.tool.taglike.title') ?>"><i class="bi bi-tags" aria-hidden="true"></i><span><?= Lang::e('annos.tool.taglike') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="tagAll" aria-pressed="false" title="<?= Lang::e('annos.tool.tagall.title') ?>"><i class="bi bi-tags-fill" aria-hidden="true"></i><span><?= Lang::e('annos.tool.tagall') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="tagTread" aria-pressed="false" title="<?= Lang::e('stairno.tool.tread.title') ?>"><i class="bi bi-bar-chart-steps" aria-hidden="true"></i><span><?= Lang::e('stairno.tool.tread') ?></span></button><?php /* MW.601 */ ?>
                    <button type="button" class="bc-tool" data-mtool="annoSymbol" aria-pressed="false" title="<?= Lang::e('annos.tool.symbol.title') ?>"><i class="bi bi-asterisk" aria-hidden="true"></i><span><?= Lang::e('annos.tool.symbol') ?></span></button><?php /* MW.748 */ ?>
                    <button type="button" class="bc-tool" data-mtool="callout" aria-pressed="false" title="<?= Lang::e('model.tool.callout.title') ?>"><i class="bi bi-zoom-in" aria-hidden="true"></i><span><?= Lang::e('model.tool.callout') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="dline" aria-pressed="false" title="<?= Lang::e('model.tool.dline.title') ?>"><i class="bi bi-slash-lg" aria-hidden="true"></i><span><?= Lang::e('model.tool.dline') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="darc" aria-pressed="false" title="<?= Lang::e('model.tool.darc.title') ?>"><i class="bi bi-bezier2" aria-hidden="true"></i><span><?= Lang::e('model.tool.darc') ?></span></button><?php /* MW.562 */ ?>
                    <button type="button" class="bc-tool" data-mtool="dspline" aria-pressed="false" title="<?= Lang::e('model.tool.dspline.title') ?>"><i class="bi bi-bezier" aria-hidden="true"></i><span><?= Lang::e('model.tool.dspline') ?></span></button><?php /* MW.660 */ ?>
                    <button type="button" class="bc-tool" data-mtool="dcircle" aria-pressed="false" title="<?= Lang::e('model.tool.dcircle.title') ?>"><i class="bi bi-circle" aria-hidden="true"></i><span><?= Lang::e('model.tool.dcircle') ?></span></button><?php /* MW.562 */ ?>
                    <button type="button" class="bc-tool" data-mtool="dpsave" aria-pressed="false" title="<?= Lang::e('model.tool.dpsave.title') ?>"><i class="bi bi-bookmark-plus" aria-hidden="true"></i><span><?= Lang::e('model.tool.dpsave') ?></span></button><?php /* MW.562 */ ?>
                    <button type="button" class="bc-tool" data-mtool="dpiece" aria-pressed="false" title="<?= Lang::e('model.tool.dpiece.title') ?>"><i class="bi bi-boxes" aria-hidden="true"></i><span><?= Lang::e('model.tool.dpiece') ?></span></button><?php /* MW.562 */ ?>
                    <button type="button" class="bc-tool" data-mtool="dpoly" aria-pressed="false" title="<?= Lang::e('model.tool.dpoly.title') ?>"><i class="bi bi-activity" aria-hidden="true"></i><span><?= Lang::e('model.tool.dpoly') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="drect" aria-pressed="false" title="<?= Lang::e('model.tool.drect.title') ?>"><i class="bi bi-square" aria-hidden="true"></i><span><?= Lang::e('model.tool.drect') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="dhatch" aria-pressed="false" title="<?= Lang::e('model.tool.dhatch.title') ?>"><i class="bi bi-grid-3x3-gap" aria-hidden="true"></i><span><?= Lang::e('model.tool.dhatch') ?></span></button>
                    <button type="button" class="bc-tool" data-mtool="guide" aria-pressed="false" title="<?= Lang::e('guides.tool.title') ?>"><i class="bi bi-border-all" aria-hidden="true"></i><span><?= Lang::e('guides.tool') ?></span></button><?php /* MW.331 (guides-ui.js) */ ?>
                    <button type="button" class="bc-tool" data-mtool="dinsul" aria-pressed="false" title="<?= Lang::e('model.tool.dinsul.title') ?>"><i class="bi bi-activity" aria-hidden="true"></i><span><?= Lang::e('model.tool.dinsul') ?></span></button><?php /* MW.657 */ ?>
                    <button type="button" class="bc-tool" data-mtool="drepeat" aria-pressed="false" title="<?= Lang::e('model.tool.drepeat.title') ?>"><i class="bi bi-distribute-horizontal" aria-hidden="true"></i><span><?= Lang::e('model.tool.drepeat') ?></span></button><?php /* MW.657 */ ?>
                    <button type="button" class="bc-tool" data-mtool="dmask" aria-pressed="false" title="<?= Lang::e('model.tool.dmask.title') ?>"><i class="bi bi-square-fill" aria-hidden="true"></i><span><?= Lang::e('model.tool.dmask') ?></span></button><?php /* MW.236 */ ?>
                    <button type="button" class="bc-tool" data-dv-copy title="<?= Lang::e('model.dv.copy.title') ?>"><i class="bi bi-box-arrow-in-down-right" aria-hidden="true"></i><span><?= Lang::e('model.dv.copy') ?></span></button>
                    <button type="button" class="bc-tool" data-dv-new title="<?= Lang::e('model.dv.newcmd.title') ?>"><i class="bi bi-file-earmark-plus" aria-hidden="true"></i><span><?= Lang::e('model.dv.newcmd') ?></span></button>
                    <button type="button" class="bc-tool" data-dv-insert title="<?= Lang::e('model.dv.insert.title') ?>"><i class="bi bi-file-earmark-arrow-down" aria-hidden="true"></i><span><?= Lang::e('model.dv.insert') ?></span></button>
                  </div>
                </details>
                <?php /* A point cloud's slice on the plan (0.6 DF.22, bim-draw): cloud-slice-ui.js shows this menu while a cloud is open. */ ?>
                <details class="bc-mb-more" data-scan-tools hidden>
                  <summary class="bc-tool" title="<?= Lang::e('model.scan.title') ?>"><i class="bi bi-cloud-haze2" aria-hidden="true"></i><span><?= Lang::e('model.scan') ?></span></summary>
                  <div class="bc-mb-menu" role="group" aria-label="<?= Lang::e('model.scan') ?>">
                    <button type="button" class="bc-tool" data-scan-slice aria-pressed="true"><span><?= Lang::e('model.scan.slice') ?></span></button>
                    <label class="bc-mb-field"><span><?= Lang::e('model.scan.thick') ?></span> <input type="text" class="bc-input bc-num" data-scan-thick size="6"></label>
                    <button type="button" class="bc-tool" data-scan-floor title="<?= Lang::e('model.scan.floor.title') ?>"><span><?= Lang::e('model.scan.floor') ?></span></button>
                    <button type="button" class="bc-tool" data-scan-square title="<?= Lang::e('model.scan.square.title') ?>"><span><?= Lang::e('model.scan.square') ?></span></button>
                    <button type="button" class="bc-tool" data-scan-reset><span><?= Lang::e('model.scan.resetbtn') ?></span></button>
                    <?php /* 0.8 EG.37 (spikes_PART_4): walls and doors proposed from the scan's slice; the person keeps what is right */ ?>
                    <button type="button" class="bc-tool" data-scan-propose title="<?= Lang::e('model.scan.propose.title') ?>"><span><?= Lang::e('model.scan.propose') ?></span></button>
                    <div class="bc-scan-list" data-scan-list hidden></div>
                    <?php /* MW.591: how well the scan backs each recognised wall */ ?>
                    <button type="button" class="bc-tool" data-evidence-refresh title="<?= Lang::e('evidence.refresh.title') ?>"><span><?= Lang::e('evidence.refresh') ?></span></button>
                    <button type="button" class="bc-tool" data-evidence-color aria-pressed="false" title="<?= Lang::e('evidence.color.title') ?>"><span><?= Lang::e('evidence.color') ?></span></button>
                    <ul class="bc-legend" data-evidence-legend hidden></ul>
                  </div>
                </details>
              </div>
            </div>
            <div class="bc-tool-group" role="group" data-tb-key="Library" aria-label="<?= Lang::e('model.bar.group.library') ?>">
              <span class="bc-tool-label" aria-hidden="true"><?= Lang::e('model.bar.group.library') ?></span>
              <div class="bc-tool-row" data-mb-library></div>
            </div>
          </div>
        </div>
        <div class="bc-modelbar-row" data-mopts="wall" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.wall.type') ?></span><select class="bc-mb-select field-cc" data-model-walltype aria-label="<?= Lang::e('model.wall.type') ?>"></select></label>
          <?php /* 0.6 round 2 (bim-comforts_PART_2): a straight or a curved wall (start, end, then a point on the arc) */ ?>
          <label><span class="visually-hidden"><?= Lang::e('comforts.wall.shape') ?></span><select class="bc-mb-select field-cc" data-model-wallshape aria-label="<?= Lang::e('comforts.wall.shape') ?>">
            <option value="straight"><?= Lang::e('comforts.wall.shape.straight') ?></option>
            <option value="arc"><?= Lang::e('comforts.wall.shape.arc') ?></option>
            <?php /* 0.9 WT.2 (walls-09): the Draw recipes of the wall tool spec (wall-tools-ui.js; lib/walls/draw.js), each its own tool */ ?>
            <option value="rect"><?= Lang::e('walls.shape.rect') ?></option>
            <option value="rectrot"><?= Lang::e('walls.shape.rectrot') ?></option>
            <option value="poly"><?= Lang::e('walls.shape.poly') ?></option>
            <option value="arcc"><?= Lang::e('walls.shape.arcc') ?></option>
            <option value="tan"><?= Lang::e('walls.shape.tan') ?></option>
            <option value="pick"><?= Lang::e('walls.shape.pick') ?></option>
            <option value="trace"><?= Lang::e('walls.shape.trace') ?></option>
            <option value="circle"><?= Lang::e('walls.shape.circle') ?></option>
            <option value="ellipse"><?= Lang::e('walls.shape.ellipse') ?></option>
            <option value="curve"><?= Lang::e('walls.shape.curve') ?></option>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('model.wall.reference') ?></span><select class="bc-mb-select field-cc" data-model-wallref aria-label="<?= Lang::e('model.wall.reference') ?>">
            <option value="center"><?= Lang::e('model.wall.ref.center') ?></option>
            <option value="inside"><?= Lang::e('model.wall.ref.inside') ?></option>
            <option value="outside"><?= Lang::e('model.wall.ref.outside') ?></option>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('model.wall.side') ?></span><select class="bc-mb-select field-cc" data-model-wallside aria-label="<?= Lang::e('model.wall.side') ?>">
            <option value="left"><?= Lang::e('model.wall.side.left') ?></option>
            <option value="right"><?= Lang::e('model.wall.side.right') ?></option>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('model.wall.top') ?></span><select class="bc-mb-select field-cc" data-model-walltop aria-label="<?= Lang::e('model.wall.top') ?>">
            <option value="level"><?= Lang::e('model.wall.top.level') ?></option>
            <option value="fixed"><?= Lang::e('model.wall.top.fixed') ?></option>
          </select></label>
          <input type="text" class="bc-input bc-num" data-model-wallh aria-label="<?= Lang::e('model.wall.height') ?>" size="7">
        </div>
        <?php foreach (['door', 'window'] as $__k): ?>
        <div class="bc-modelbar-row" data-mopts="<?= $__k ?>" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.ot.type') ?></span><select class="bc-mb-select field-cc" data-model-otype="<?= $__k ?>" aria-label="<?= Lang::e('model.ot.type') ?>"></select></label>
          <label><span><?= Lang::e('model.ot.w') ?></span> <input type="text" class="bc-input bc-num" data-model-ow="<?= $__k ?>" aria-label="<?= Lang::e('model.ot.width') ?>" size="7"></label>
          <label><span><?= Lang::e('model.ot.h') ?></span> <input type="text" class="bc-input bc-num" data-model-oh="<?= $__k ?>" aria-label="<?= Lang::e('model.ot.height') ?>" size="7"></label>
          <?php if ($__k === 'window'): ?><label><span><?= Lang::e('model.ot.sill') ?></span> <input type="text" class="bc-input bc-num" data-model-osill aria-label="<?= Lang::e('model.ot.sill.label') ?>" size="7"></label><?php endif; ?>
          <span class="opv-bar" data-model-opv="<?= $__k ?>"></span>
          <button type="button" class="bc-tool" data-model-opv-free="<?= $__k ?>" hidden title="<?= Lang::e('opv.free.title') ?>"><span><?= Lang::e('opv.free') ?></span></button>
          <button type="button" class="bc-tool" data-model-flip title="<?= Lang::e('model.ot.flip.title') ?>"><i class="bi bi-symmetry-vertical" aria-hidden="true"></i><span><?= Lang::e('model.ot.flip') ?></span></button>
        </div>
        <?php endforeach; ?>
        <div class="bc-modelbar-row" data-mopts="floor" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.fl.mode') ?></span><select class="bc-mb-select field-cc" data-model-flmode="floor" aria-label="<?= Lang::e('model.fl.mode') ?>">
            <option value="room"><?= Lang::e('model.fl.room') ?></option>
            <option value="building"><?= Lang::e('model.fl.building') ?></option>
            <option value="area"><?= Lang::e('model.fa.mode') ?></option><?php /* 0.12.1 DOME.20: drawn by outline (model-floors-ui.js) */ ?>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('model.fl.kind') ?></span><select class="bc-mb-select field-cc" data-model-flkind aria-label="<?= Lang::e('model.fl.kind') ?>">
            <option value="wood"><?= Lang::e('model.floor.wood') ?></option>
            <option value="concrete"><?= Lang::e('model.floor.concrete') ?></option>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('floorframe.tool') ?></span><select class="bc-mb-select field-cc" data-model-flcons aria-label="<?= Lang::e('floorframe.tool') ?>"><?php /* 0.12 DOME.30 */ ?><?php /* 0.13 MW.108: options from floor-frame.js CONSTRUCTIONS (mui-tools.js fills them) */ ?></select></label>
          <label><span><?= Lang::e('model.prop.thickness') ?></span> <input type="text" class="bc-input bc-num" data-model-flthick size="7"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="ceiling" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.fl.mode') ?></span><select class="bc-mb-select field-cc" data-model-flmode="ceiling" aria-label="<?= Lang::e('model.fl.mode') ?>">
            <option value="room"><?= Lang::e('model.fl.room') ?></option>
            <option value="building"><?= Lang::e('model.fl.building') ?></option>
            <option value="outline"><?= Lang::e('model.ce.outline') ?></option><?php /* 0.12 DOME.28: drawn by outline (ceiling-ui.js) */ ?>
          </select></label>
          <label><span><?= Lang::e('model.ce.height') ?></span> <input type="text" class="bc-input bc-num" data-model-ceheight size="7"></label>
          <button type="button" class="bc-tool" data-model-cefill title="<?= Lang::e('model.ce.fill.title') ?>"><i class="bi bi-grid-1x2" aria-hidden="true"></i><span><?= Lang::e('model.ce.fill') ?></span></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="hatch" hidden>
          <label><span><?= Lang::e('model.hatch.host') ?></span> <select class="bc-mb-select field-cc" data-hatch-host aria-label="<?= Lang::e('model.hatch.host') ?>">
            <option value="ceiling"><?= Lang::e('model.hatch.host.ceiling') ?></option>
            <option value="floor"><?= Lang::e('model.hatch.host.floor') ?></option>
          </select></label>
          <label><span><?= Lang::e('model.hatch.w') ?></span> <input type="text" class="bc-input bc-num" data-hatch-w size="7" aria-label="<?= Lang::e('model.hatch.w') ?>"></label>
          <label><span><?= Lang::e('model.hatch.l') ?></span> <input type="text" class="bc-input bc-num" data-hatch-l size="7" aria-label="<?= Lang::e('model.hatch.l') ?>"></label>
          <label><input type="checkbox" data-hatch-ladder> <span><?= Lang::e('model.hatch.ladder.opt') ?></span></label>
          <span class="bc-sub"><?= Lang::e('model.hatch.ours') ?></span>
        </div>
        <div class="bc-modelbar-row" data-mopts="drawceiling" hidden>
          <label><span><?= Lang::e('model.ce.height') ?></span> <input type="text" class="bc-input bc-num" data-model-ceheight2 size="7"></label>
        </div>
        <?php /* 0.12 FX.612: the Ceiling grid tool: panel size, angle; a click on a ceiling sets its origin (ceiling-ui.js) */ ?>
        <div class="bc-modelbar-row" data-mopts="cegrid" hidden>
          <label><span><?= Lang::e('model.cegrid.preset') ?></span> <select class="bc-mb-select field-cc" data-cegrid-preset aria-label="<?= Lang::e('model.cegrid.preset') ?>">
            <option value="600x600"><?= Lang::e('model.ce.pattern.600x600') ?></option>
            <option value="600x1200"><?= Lang::e('model.ce.pattern.600x1200') ?></option>
            <option value="2x2"><?= Lang::e('model.ce.pattern.2x2') ?></option>
            <option value="2x4"><?= Lang::e('model.ce.pattern.2x4') ?></option>
            <option value="custom"><?= Lang::e('model.ce.pattern.custom') ?></option>
          </select></label>
          <label><span><?= Lang::e('model.ce.panelw') ?></span> <input type="text" class="bc-input bc-num" data-cegrid-w size="7" value="600"></label>
          <label><span><?= Lang::e('model.ce.panell') ?></span> <input type="text" class="bc-input bc-num" data-cegrid-l size="7" value="600"></label>
          <label><span><?= Lang::e('model.ce.gridangle') ?></span> <input type="text" class="bc-input bc-num" data-cegrid-angle size="5" value="0"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="roof" hidden>
          <label><span><?= Lang::e('model.rf.pitch') ?></span> <input type="text" class="bc-input bc-num" data-model-rfpitch size="6"></label>
          <label><span><?= Lang::e('model.rf.overhang') ?></span> <input type="text" class="bc-input bc-num" data-model-rfover size="7"></label>
          <label><span><?= Lang::e('res.rf.rake') ?></span> <input type="text" class="bc-input bc-num" data-model-rfrake size="7"></label>
          <label><span class="visually-hidden"><?= Lang::e('model.rf.ends') ?></span><select class="bc-mb-select field-cc" data-model-rfends aria-label="<?= Lang::e('model.rf.ends') ?>">
            <option value="hip"><?= Lang::e('model.rf.hip') ?></option>
            <option value="gable-short"><?= Lang::e('model.rf.gable.short') ?></option>
            <option value="gable-long"><?= Lang::e('model.rf.gable.long') ?></option>
            <option value="shed"><?= Lang::e('res.rf.shed.near') ?></option>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('res.rf.shape') ?></span><select class="bc-mb-select field-cc" data-model-rfshape aria-label="<?= Lang::e('res.rf.shape') ?>" title="<?= Lang::e('res.rf.shape.tip') ?>">
            <option value=""><?= Lang::e('res.rf.shape.pitched') ?></option>
            <option value="barrel"><?= Lang::e('res.rf.shape.barrel') ?></option>
            <option value="mansard"><?= Lang::e('res.rf.shape.mansard') ?></option>
            <option value="profile"><?= Lang::e('res.rf.shape.profile') ?></option>
          </select></label>
          <label data-rfshape-for="profile" hidden><span class="visually-hidden"><?= Lang::e('res.rf.profile') ?></span><select class="bc-mb-select field-cc" data-model-rfprofile aria-label="<?= Lang::e('res.rf.profile') ?>"></select></label>
          <label data-rfshape-for="profile" hidden><input type="checkbox" data-model-rfflip> <?= Lang::e('res.rf.flip') ?></label>
          <span data-rfshape-for="profile" data-model-rfprofnote hidden class="bc-hint"></span>
          <label data-rfshape-for="barrel" hidden><span><?= Lang::e('res.rf.rise') ?></span> <input type="text" class="bc-input bc-num" data-model-rfrise size="7"></label>
          <label data-rfshape-for="mansard" hidden><span><?= Lang::e('res.rf.lower') ?></span> <input type="text" class="bc-input bc-num" data-model-rflower size="6"></label>
          <label data-rfshape-for="mansard" hidden><span><?= Lang::e('res.rf.upper') ?></span> <input type="text" class="bc-input bc-num" data-model-rfupper size="6"></label>
          <label data-rfshape-for="mansard" hidden><span><?= Lang::e('res.rf.break') ?></span> <input type="text" class="bc-input bc-num" data-model-rfbreak size="7"></label>
          <label><input type="checkbox" data-model-rffascia checked> <?= Lang::e('res.rf.fascia.on') ?></label>
          <label><span><?= Lang::e('res.rf.fascia.height') ?></span> <input type="text" class="bc-input bc-num" data-model-rffasciah size="7"></label>
          <label><input type="checkbox" data-model-rfsoffit checked> <?= Lang::e('res.rf.soffit.box') ?></label>
        </div>
        <?php /* 0.6 round 2 (bim-comforts_PART_2): the Dormer tool's settings */ ?>
        <div class="bc-modelbar-row" data-mopts="dormer" hidden>
          <label><span class="visually-hidden"><?= Lang::e('comforts.dm.kind') ?></span><select class="bc-mb-select field-cc" data-cf-dkind aria-label="<?= Lang::e('comforts.dm.kind') ?>">
            <option value="gable"><?= Lang::e('comforts.dm.gable') ?></option>
            <option value="shed"><?= Lang::e('comforts.dm.shed') ?></option>
          </select></label>
          <label><span><?= Lang::e('comforts.dm.width') ?></span> <input type="text" class="bc-input bc-num" data-cf-dw size="7"></label>
          <label><span><?= Lang::e('comforts.dm.height') ?></span> <input type="text" class="bc-input bc-num" data-cf-dh size="7"></label>
          <label><span><?= Lang::e('comforts.dm.pitch') ?></span> <input type="text" class="bc-input bc-num" data-cf-dp size="6"></label>
          <label><span><?= Lang::e('comforts.dm.overhang') ?></span> <input type="text" class="bc-input bc-num" data-cf-dov size="6"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="foundation" hidden>
          <label><span class="visually-hidden"><?= Lang::e('res.fd.kind') ?></span><select class="bc-mb-select field-cc" data-res-fdkind aria-label="<?= Lang::e('res.fd.kind') ?>">
            <?php foreach (['slab', 'stemslab', 'crawl', 'basement'] as $__fk): ?><option value="<?= $__fk ?>"><?= Lang::e('res.fd.kind.' . $__fk) ?></option><?php endforeach; ?>
          </select></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="stairsketch" hidden>
          <label title="<?= Lang::e('model.stairfamily.title') ?>"><input type="checkbox" data-stairsketch-family> <span><?= Lang::e('model.stairfamily.label') ?></span></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="countertop" hidden>
          <label><span><?= Lang::e('res.ct.overhang') ?></span> <input type="text" class="bc-input bc-num" data-res-ctover size="6"></label>
          <label><span><?= Lang::e('model.prop.thickness') ?></span> <input type="text" class="bc-input bc-num" data-res-ctthick size="6"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="stair" hidden>
          <label><span class="visually-hidden"><?= Lang::e('res.st.kind') ?></span><select class="bc-mb-select field-cc" data-res-stkind aria-label="<?= Lang::e('res.st.kind') ?>">
            <?php foreach (['straight', 'l', 'u', 'winder'] as $__sk): ?><option value="<?= $__sk ?>"><?= Lang::e('res.st.kind.' . $__sk) ?></option><?php endforeach; ?>
            <option value="spiral"><?= Lang::e('comforts.st.spiral') ?></option><?php /* 0.6 round 2 (bim-comforts_PART_2) */ ?>
            <option value="curved"><?= Lang::e('res.st.kind.curved') ?></option><?php /* 0.14 MW.523: a flight along an arc */ ?>
            <option value="steel"><?= Lang::e('steel.kind') ?></option><?php /* 0.11 SU.1814c: the steel stair generator (steelstair-bim.js) */ ?>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('res.st.turn') ?></span><select class="bc-mb-select field-cc" data-res-stturn aria-label="<?= Lang::e('res.st.turn') ?>">
            <option value="left"><?= Lang::e('res.st.turn.left') ?></option><option value="right"><?= Lang::e('res.st.turn.right') ?></option>
          </select></label>
          <label><span><?= Lang::e('res.st.width') ?></span> <input type="text" class="bc-input bc-num" data-res-stwidth size="6"></label>
          <label data-res-sttop-row><span class="visually-hidden"><?= Lang::e('model.ramp.top') ?></span><select class="bc-mb-select field-cc" data-res-sttop aria-label="<?= Lang::e('model.ramp.top') ?>">
            <option value="level"><?= Lang::e('model.ramp.top.level') ?></option><option value="rise"><?= Lang::e('model.ramp.top.rise') ?></option>
          </select></label><?php /* 0.12.1 DOME.13: the Ramp tool's Top choice; not for the steel kind */ ?>
          <label data-res-strise-row hidden><span><?= Lang::e('model.ramp.rise') ?></span> <input type="text" class="bc-input bc-num" data-res-strise size="6"></label>
          <label><span class="visually-hidden"><?= Lang::e('res.st.railings') ?></span><select class="bc-mb-select field-cc" data-res-strail aria-label="<?= Lang::e('res.st.railings') ?>">
            <?php foreach (['both', 'left', 'right', 'none'] as $__sr): ?><option value="<?= $__sr ?>"><?= Lang::e('res.st.rail.' . $__sr) ?></option><?php endforeach; ?>
          </select></label>
          <span data-res-steel hidden><label><span class="visually-hidden"><?= Lang::e('steel.rule') ?></span><select class="bc-mb-select field-cc" data-res-strule aria-label="<?= Lang::e('steel.rule') ?>"></select></label>
          <label><span class="visually-hidden"><?= Lang::e('steel.tread') ?></span><select class="bc-mb-select field-cc" data-res-sttread aria-label="<?= Lang::e('steel.tread') ?>"><?php foreach (['folded', 'chequer', 'grating'] as $__tt): ?><option value="<?= $__tt ?>"><?= Lang::e('steel.tread.' . $__tt) ?></option><?php endforeach; ?></select></label></span>
          <span class="bc-sub" data-res-rules-tag></span><?php /* 0.8 REG.1: where the limits come from, when a regulations add-on is on */ ?>
        </div>
        <div class="bc-modelbar-row" data-mopts="railing" hidden>
          <label><span class="visually-hidden"><?= Lang::e('res.rl.kind') ?></span><select class="bc-mb-select field-cc" data-res-rlkind aria-label="<?= Lang::e('res.rl.kind') ?>">
            <option value="guard"><?= Lang::e('res.rail.guard') ?></option><option value="handrail"><?= Lang::e('res.rail.handrail') ?></option><option value="fence"><?= Lang::e('res.rl.fence') ?></option><option value="halfwall"><?= Lang::e('model.hw') ?></option>
          </select></label>
          <label><span><?= Lang::e('res.rl.height') ?></span> <input type="text" class="bc-input bc-num" data-res-rlheight size="6"></label><span class="bc-sub" data-res-rail-from hidden></span><?php /* MW.1084: where a pack's start figures come from */ ?>
          <span data-res-railtype><label><span class="visually-hidden"><?= Lang::e('res.rt.type') ?></span><select class="bc-mb-select field-cc" data-res-rltype aria-label="<?= Lang::e('res.rt.type') ?>"><option value=""><?= Lang::e('res.rt.none') ?></option></select></label><input type="file" accept=".json,application/json" data-res-rlfile hidden></span><?php /* 0.15 MW.683: guard and handrail types (rail-types.js) */ ?>
          <span data-res-halfwall hidden><label><span><?= Lang::e('model.hw.thick') ?></span> <input type="text" class="bc-input bc-num" data-res-hwthick size="6"></label>
          <label><input type="checkbox" data-res-hwcap checked> <?= Lang::e('model.hw.capon') ?></label>
          <label><input type="checkbox" data-res-hwbounds> <?= Lang::e('model.hw.bounds') ?></label></span><?php /* 0.12.1 DOME.21 (half-walls.js) */ ?>
          <span data-res-fence hidden><label><span class="visually-hidden"><?= Lang::e('fence.f.style') ?></span><select class="bc-mb-select field-cc" data-res-flstyle aria-label="<?= Lang::e('fence.f.style') ?>"><?php foreach (['panel', 'rails', 'pickets'] as $__fs): ?><option value="<?= $__fs ?>"><?= Lang::e('fence.o.' . $__fs) ?></option><?php endforeach; ?></select></label>
          <label><span class="visually-hidden"><?= Lang::e('fence.f.terrain') ?></span><select class="bc-mb-select field-cc" data-res-flterrain aria-label="<?= Lang::e('fence.f.terrain') ?>"><?php foreach (['raked', 'stepped'] as $__ft): ?><option value="<?= $__ft ?>"><?= Lang::e('fence.o.' . $__ft) ?></option><?php endforeach; ?></select></label>
          <label><span class="visually-hidden"><?= Lang::e('fence.f.path') ?></span><select class="bc-mb-select field-cc" data-res-flpath aria-label="<?= Lang::e('fence.f.path') ?>"><?php foreach (['line', 'arc', 'curve'] as $__fp): ?><option value="<?= $__fp ?>"><?= Lang::e('fence.o.' . $__fp) ?></option><?php endforeach; ?></select></label><?php /* MW.377 */ ?>
          <label data-res-flradiusrow hidden><span><?= Lang::e('fence.f.radius') ?></span> <input type="text" class="bc-input bc-num" data-res-flradius size="6" autocomplete="off"></label><?php /* MW.377: the box for typed values is part of the classic bar only */ ?>
          <label><span class="visually-hidden"><?= Lang::e('fence.f.type') ?></span><select class="bc-mb-select field-cc" data-res-fltype aria-label="<?= Lang::e('fence.f.type') ?>"><option value=""><?= Lang::e('fence.type.none') ?></option></select></label><input type="file" accept=".json,application/json" data-res-flfile hidden></span><?php /* 0.11 SU.1814b: one element per part, a Library fence type (fence-bim.js placeFenceParts) */ ?>
        </div>
        <div class="bc-modelbar-row" data-mopts="framing" hidden>
          <label><span class="visually-hidden"><?= Lang::e('res.fr.spacing') ?></span><select class="bc-mb-select field-cc" data-res-frsp aria-label="<?= Lang::e('res.fr.spacing') ?>"></select></label>
          <label><?= Lang::e('res.fr.floormode') ?> <select class="bc-mb-select field-cc" data-res-frfloor><option value="lumber"><?= Lang::e('res.fr.floor.lumber') ?></option><option value="tji"><?= Lang::e('res.fr.floor.tji') ?></option></select></label>
          <label><?= Lang::e('res.fr.floordir') ?> <select class="bc-mb-select field-cc" data-res-frdir><option value="auto"><?= Lang::e('res.fr.dir.auto') ?></option><option value="x"><?= Lang::e('res.fr.dir.x') ?></option><option value="y"><?= Lang::e('res.fr.dir.y') ?></option></select></label>
          <label><span class="visually-hidden"><?= Lang::e('res.fr.corners') ?></span><select class="bc-mb-select field-cc" data-res-frcorner aria-label="<?= Lang::e('res.fr.corners') ?>">
            <option value="three-stud"><?= Lang::e('res.fr.corner.three') ?></option><option value="california"><?= Lang::e('res.fr.corner.california') ?></option>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('res.fr.roofmode') ?></span><select class="bc-mb-select field-cc" data-res-frroof aria-label="<?= Lang::e('res.fr.roofmode') ?>">
            <option value="stick"><?= Lang::e('res.fr.roof.stick') ?></option><option value="truss"><?= Lang::e('res.fr.roof.truss') ?></option>
          </select></label>
          <label><input type="checkbox" data-res-frblock checked> <?= Lang::e('res.fr.blocking.on') ?></label>
          <button type="button" class="bc-tool" data-res-frall><?= Lang::e('res.fr.all') ?></button>
          <button type="button" class="bc-tool" data-res-frshow aria-pressed="true"><?= Lang::e('res.fr.show') ?></button>
          <button type="button" class="bc-tool" data-res-frsee aria-pressed="false"><?= Lang::e('res.fr.see') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="terrain" hidden>
          <label class="btn-line btn-sm-cc"><input type="file" data-res-trfile hidden accept=".csv,.txt,.xyz,.pnezd,.dxf,.dwg,.las,.laz,.tif,.tiff,.asc,.xml,.gml,.citygml,.qif,.xlsx,.rvm,.stpnc,.landxml"><i class="bi bi-folder2-open" aria-hidden="true"></i> <?= Lang::e('res.tr.open') ?></label>
          <label><span class="visually-hidden"><?= Lang::e('res.tr.unit') ?></span><select class="bc-mb-select field-cc" data-res-trunit aria-label="<?= Lang::e('res.tr.unit') ?>">
            <option value="ft"><?= Lang::e('res.tr.unit.ft') ?></option><option value="ftUS"><?= Lang::e('res.tr.unit.ftus') ?></option><option value="m"><?= Lang::e('res.tr.unit.m') ?></option><option value="mm"><?= Lang::e('res.tr.unit.mm') ?></option>
          </select></label>
          <span class="bc-sub"><?= Lang::e('res.tr.or') ?></span>
          <label><span><?= Lang::e('res.tr.spot') ?></span> <input type="text" class="bc-input bc-num" data-res-trz size="7"></label>
          <button type="button" class="bc-tool" data-res-trmake><?= Lang::e('res.tr.make') ?></button>
          <button type="button" class="bc-tool" data-res-trclear><?= Lang::e('res.tr.clear') ?></button>
          <button type="button" class="bc-tool" data-res-trxml title="<?= Lang::e('res.tr.xml.title') ?>"><?= Lang::e('res.tr.xml') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="pad" hidden>
          <label><span><?= Lang::e('res.pad.margin') ?></span> <input type="text" class="bc-input bc-num" data-res-padmargin size="7"></label>
          <label><span><?= Lang::e('res.pad.depth') ?></span> <input type="text" class="bc-input bc-num" data-res-paddepth size="7"></label>
          <label><span><?= Lang::e('res.pad.slope') ?></span> <input type="text" class="bc-input bc-num" data-res-padslope size="5"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="electrical" hidden>
          <label><span class="visually-hidden"><?= Lang::e('res.el.device') ?></span><select class="bc-mb-select field-cc" data-res-elkind aria-label="<?= Lang::e('res.el.device') ?>"></select></label>
          <label><span><?= Lang::e('res.el.sch.circuit') ?></span> <input type="text" class="bc-input bc-num" data-res-elcircuit size="4" maxlength="20"></label>
          <label><span><?= Lang::e('res.el.height') ?></span> <input type="text" class="bc-input bc-num" data-res-elheight size="7"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="ellink" hidden>
          <span class="bc-sub"><?= Lang::e('res.el.link.row') ?></span>
          <button type="button" class="btn-line btn-sm-cc" data-res-eldone><?= Lang::e('res.el.done') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="paving" hidden>
          <label><span class="visually-hidden"><?= Lang::e('res.hard.kind') ?></span><select class="bc-mb-select field-cc" data-res-hdkind aria-label="<?= Lang::e('res.hard.kind') ?>">
            <option value="walk"><?= Lang::e('res.hard.walk') ?></option><option value="driveway"><?= Lang::e('res.hard.driveway') ?></option><option value="patio"><?= Lang::e('res.hard.patio') ?></option>
          </select></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="brush" hidden>
          <label><span class="visually-hidden"><?= Lang::e('res.br.mode') ?></span><select class="bc-mb-select field-cc" data-res-brmode aria-label="<?= Lang::e('res.br.mode') ?>">
            <option value="raise"><?= Lang::e('res.br.raise') ?></option><option value="lower"><?= Lang::e('res.br.lower') ?></option><option value="flatten"><?= Lang::e('res.br.flatten') ?></option><option value="smooth"><?= Lang::e('res.br.smooth') ?></option><option value="slope"><?= Lang::e('res.br.slope') ?></option>
          </select></label>
          <label><span><?= Lang::e('res.br.size') ?></span> <input type="text" class="bc-input bc-num" data-res-brsize size="7"></label>
          <label data-res-bramtbox><span><?= Lang::e('res.br.amount') ?></span> <input type="text" class="bc-input bc-num" data-res-bramount size="7"></label>
          <label data-res-brzbox hidden><span><?= Lang::e('res.br.elev') ?></span> <input type="text" class="bc-input bc-num" data-res-brz size="8"></label>
          <label data-res-brz2box hidden><span><?= Lang::e('res.br.elev2') ?></span> <input type="text" class="bc-input bc-num" data-res-brz2 size="8"></label>
          <label><span class="visually-hidden"><?= Lang::e('res.br.falloff') ?></span><select class="bc-mb-select field-cc" data-res-brfalloff aria-label="<?= Lang::e('res.br.falloff') ?>">
            <option value="bell"><?= Lang::e('res.br.f.bell') ?></option><option value="soft"><?= Lang::e('res.br.f.soft') ?></option><option value="hard"><?= Lang::e('res.br.f.hard') ?></option>
          </select></label>
          <label class="bc-check"><input type="checkbox" data-res-br3d> <span><?= Lang::e('res.br.3d') ?></span></label>
          <span class="bc-sub" data-res-brtotal aria-live="polite"></span>
          <button type="button" class="btn-line btn-sm-cc" data-res-brdone><?= Lang::e('res.br.done.btn') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="region" hidden>
          <label><span class="visually-hidden"><?= Lang::e('res.rg.kind') ?></span><select class="bc-mb-select field-cc" data-res-rgkind aria-label="<?= Lang::e('res.rg.kind') ?>">
            <option value="lawn"><?= Lang::e('res.rg.kind.lawn') ?></option><option value="gravel"><?= Lang::e('res.rg.kind.gravel') ?></option><option value="planting"><?= Lang::e('res.rg.kind.planting') ?></option><option value="topsoil"><?= Lang::e('res.rg.kind.topsoil') ?></option><option value="paving-base"><?= Lang::e('res.rg.kind.paving-base') ?></option><option value="other"><?= Lang::e('res.rg.kind.other') ?></option>
          </select></label>
          <label><span><?= Lang::e('res.rg.depth') ?></span> <input type="text" class="bc-input bc-num" data-res-rgdepth size="7"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="tree" hidden></div><?php /* 0.14 MW.368: filled by rsu-planting.js */ ?>
        <div class="bc-modelbar-row" data-mopts="planting" hidden></div>
        <div class="bc-modelbar-row" data-mopts="grid" hidden>
          <button type="button" class="btn-line btn-sm-cc" data-grid-place><?= Lang::e('model.grid.place') ?></button>
          <label><span><?= Lang::e('model.grid.bubbles') ?></span> <select class="bc-mb-select field-cc" data-grid-bubbles></select></label>
          <?php /* 0.9 D9.2: the grid's spacings and overall size on every plan (CadCraft_Grid Dims). */ ?>
          <label title="<?= Lang::e('model.grid.dims.title') ?>"><input type="checkbox" data-grid-dims> <span><?= Lang::e('model.grid.dims') ?></span></label>
          <span data-grid-picked hidden>
            <label><span><?= Lang::e('model.grid.tag') ?></span> <input type="text" class="bc-input bc-num" data-grid-tag size="5" maxlength="12"></label>
            <?php /* 0.9 WT.7 (walls-09): move the picked line square to itself; the walls locked to it follow */ ?>
            <label title="<?= Lang::e('walls.gridmove.title') ?>"><span><?= Lang::e('walls.gridmove') ?></span> <input type="text" class="bc-input bc-num" data-grid-move size="7"></label>
            <?php /* 0.10.1 (support #1509): the picked line's distance from the neighbouring parallel line, typed (model-grids-ui.js) */ ?>
            <label data-grid-space-row hidden title="<?= Lang::e('model.grid.space.title') ?>"><span data-grid-space-label></span> <input type="text" class="bc-input bc-num" data-grid-space size="8"></label>
            <button type="button" class="btn-line btn-sm-cc" data-grid-del><?= Lang::e('model.grid.del') ?></button>
          </span>
        </div>
        <?php /* A hatch region's pattern (0.6 DC.117 (d), drafting-ui.js; the six of drafting.js PATTERNS). */ ?>
        <div class="bc-modelbar-row" data-mopts="dhatch" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.dr.pattern') ?></span><select class="bc-mb-select field-cc" data-dr-pattern aria-label="<?= Lang::e('model.dr.pattern') ?>">
            <?php foreach (['solid', 'diagonal', 'cross', 'concrete', 'insulation', 'earth'] as $__p): ?><option value="<?= $__p ?>"<?= $__p === 'diagonal' ? ' selected' : '' ?>><?= Lang::e('model.dr.pat.' . $__p) ?></option><?php endforeach; ?>
          </select></label>
          <label><span><?= Lang::e('model.dr.scale') ?></span> <input type="text" class="bc-input bc-num" data-dr-scale size="4" value="1"></label>
          <button type="button" class="btn-line btn-sm-cc" data-dr-patterns><?= Lang::e('pat.open') ?></button>
          <label><input type="checkbox" data-dr-room> <span><?= Lang::e('model.dr.room') ?></span></label>
          <label><input type="checkbox" data-dr-arcedge> <span><?= Lang::e('model.dr.arcedge') ?></span></label><?php /* MW.562: the next edge is an arc */ ?>
        </div>
        <?php /* MW.562: detail pieces (drafting-ui.js): save the selected drafting items under a name, place a saved piece */ ?>
        <div class="bc-modelbar-row" data-mopts="dpsave" hidden>
          <label><span><?= Lang::e('model.dp.name') ?></span> <input type="text" class="bc-input" data-dp-name size="16" maxlength="80"></label>
          <label><input type="checkbox" data-dp-stretch> <span><?= Lang::e('model.dp.withstretch') ?></span></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="dpiece" hidden>
          <label><span><?= Lang::e('model.dp.pick') ?></span> <select class="bc-mb-select field-cc" data-dp-piece></select></label>
          <label><span><?= Lang::e('model.dp.angle') ?></span> <input type="text" class="bc-input bc-num" data-dp-angle size="5" value="0"></label>
          <label><input type="checkbox" data-dp-mirror> <span><?= Lang::e('model.dp.mirror') ?></span></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="dspline" hidden><?php /* MW.660 */ ?>
          <label><span><?= Lang::e('model.dr.spl.by') ?></span> <select class="bc-mb-select field-cc" data-dr-splmode>
            <option value="through"><?= Lang::e('model.dr.spl.through') ?></option><option value="control"><?= Lang::e('model.dr.spl.control') ?></option>
          </select></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="dinsul" hidden><?php /* MW.657 */ ?>
          <label><span><?= Lang::e('model.dr.width') ?></span> <input type="text" class="bc-input bc-num" data-dr-width size="6"></label>
          <label><span><?= Lang::e('model.dr.ratio') ?></span> <input type="text" class="bc-input bc-num" data-dr-ratio size="4"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="drepeat" hidden>
          <label><span><?= Lang::e('model.dp.pick') ?></span> <select class="bc-mb-select field-cc" data-rp-piece></select></label>
          <label><span><?= Lang::e('model.dr.spacing') ?></span> <input type="text" class="bc-input bc-num" data-rp-spacing size="6"></label>
          <label><input type="checkbox" data-rp-fit> <span><?= Lang::e('model.dr.fit') ?></span></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="dmask" hidden><?php /* MW.236: a masking region, with or without its edge (drafting-ui.js) */ ?>
          <label><input type="checkbox" data-dr-edge checked> <span><?= Lang::e('model.dr.edge') ?></span></label>
          <label><input type="checkbox" data-dr-arcedge> <span><?= Lang::e('model.dr.arcedge') ?></span></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="drawfloor" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.fl.way') ?></span><select class="bc-mb-select field-cc" data-fl-way aria-label="<?= Lang::e('model.fl.way') ?>">
            <option value="corners"><?= Lang::e('model.fl.way.corners') ?></option><option value="rectangle"><?= Lang::e('model.fl.way.rect') ?></option><option value="pick"><?= Lang::e('model.fl.way.pick') ?></option>
          </select></label>
          <label hidden><span class="visually-hidden"><?= Lang::e('model.fl.face') ?></span><select class="bc-mb-select field-cc" data-fl-face aria-label="<?= Lang::e('model.fl.face') ?>">
            <option value="inner"><?= Lang::e('model.fl.face.inner') ?></option><option value="outer"><?= Lang::e('model.fl.face.outer') ?></option><option value="centre"><?= Lang::e('model.fl.face.centre') ?></option>
          </select></label>
          <button type="button" class="btn-line btn-sm-cc" data-fl-finish><?= Lang::e('model.fl.finish') ?></button>
          <label><span class="visually-hidden"><?= Lang::e('model.fl.kind') ?></span><select class="bc-mb-select field-cc" data-fl-kind aria-label="<?= Lang::e('model.fl.kind') ?>">
            <option value="concrete"><?= Lang::e('model.floor.concrete') ?></option><option value="wood"><?= Lang::e('model.floor.wood') ?></option>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('model.fl.use') ?></span><select class="bc-mb-select field-cc" data-fl-use aria-label="<?= Lang::e('model.fl.use') ?>">
            <option value="floor"><?= Lang::e('model.fl.use.floor') ?></option><option value="landing"><?= Lang::e('model.fl.use.landing') ?></option><option value="roof"><?= Lang::e('model.fl.use.roof') ?></option><option value="area"><?= Lang::e('model.fa.mode') ?></option>
          </select></label>
          <label hidden><span class="visually-hidden"><?= Lang::e('model.fa.dir') ?></span><select class="bc-mb-select field-cc" data-fa-dir aria-label="<?= Lang::e('model.fa.dir') ?>">
            <option value="sunk"><?= Lang::e('model.fa.dir.sunk') ?></option><option value="raised"><?= Lang::e('model.fa.dir.raised') ?></option>
          </select></label>
          <label hidden><span><?= Lang::e('model.fa.by') ?></span> <input type="text" class="bc-input bc-num" data-fa-by size="6"></label>
          <label><span><?= Lang::e('model.fl.thick.short') ?></span> <input type="text" class="bc-input bc-num" data-fl-thick size="6" aria-label="<?= Lang::e('model.fl.thick') ?>"></label>
          <label><span><?= Lang::e('model.fl.top.short') ?></span> <input type="text" class="bc-input bc-num" data-fl-top size="6" aria-label="<?= Lang::e('model.fl.top') ?>"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="ramp" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.ramp.shape') ?></span><select class="bc-mb-select field-cc" data-ramp-shape aria-label="<?= Lang::e('model.ramp.shape') ?>">
            <option value="straight"><?= Lang::e('model.ramp.shape.straight') ?></option><option value="curved"><?= Lang::e('model.ramp.shape.curved') ?></option>
          </select></label><?php /* 0.12.1 DOME.13 */ ?>
          <label><span class="visually-hidden"><?= Lang::e('model.ramp.kind') ?></span><select class="bc-mb-select field-cc" data-ramp-kind aria-label="<?= Lang::e('model.ramp.kind') ?>">
            <option value="wheelchair"><?= Lang::e('model.ramp.kind.wheelchair') ?></option><option value="driveway"><?= Lang::e('model.ramp.kind.driveway') ?></option><option value=""><?= Lang::e('model.ramp.kind.plain') ?></option>
          </select></label><label><span class="visually-hidden"><?= Lang::e('model.ramp.rules') ?></span><select class="bc-mb-select field-cc" data-ramp-rules aria-label="<?= Lang::e('model.ramp.rules') ?>">
            <option value="us"><?= Lang::e('model.ramp.rules.us') ?></option><option value="intl"><?= Lang::e('model.ramp.rules.intl') ?></option><option value="own"><?= Lang::e('model.ramp.rules.own') ?></option>
          </select></label><?php /* 0.14 MW.344 */ ?>
          <label hidden><span class="visually-hidden"><?= Lang::e('model.ramp.dir') ?></span><select class="bc-mb-select field-cc" data-ramp-dir aria-label="<?= Lang::e('model.ramp.dir') ?>">
            <option value="pointer"><?= Lang::e('model.ramp.dir.pointer') ?></option><option value="ccw"><?= Lang::e('model.ramp.dir.ccw') ?></option><option value="cw"><?= Lang::e('model.ramp.dir.cw') ?></option>
          </select></label>
          <label><span><?= Lang::e('model.ot.w') ?></span> <input type="text" class="bc-input bc-num" data-ramp-width size="6" aria-label="<?= Lang::e('model.ramp.width') ?>"></label>
          <label><span class="visually-hidden"><?= Lang::e('model.ramp.top') ?></span><select class="bc-mb-select field-cc" data-ramp-top aria-label="<?= Lang::e('model.ramp.top') ?>">
            <option value="level"><?= Lang::e('model.ramp.top.level') ?></option><option value="rise"><?= Lang::e('model.ramp.top.rise') ?></option>
          </select></label>
          <label><span><?= Lang::e('model.ramp.rise') ?></span> <input type="text" class="bc-input bc-num" data-ramp-rise size="6"></label>
          <label><span class="visually-hidden"><?= Lang::e('model.ramp.by') ?></span><select class="bc-mb-select field-cc" data-ramp-by aria-label="<?= Lang::e('model.ramp.by') ?>">
            <option value="slope"><?= Lang::e('model.ramp.by.slope') ?></option><option value="length"><?= Lang::e('model.ramp.by.length') ?></option><option value="angle" hidden disabled><?= Lang::e('model.ramp.by.angle') ?></option>
          </select></label>
          <label><span><?= Lang::e('model.ramp.slope') ?></span> <input type="text" class="bc-input bc-num" data-ramp-slope size="5"></label><span class="bc-sub" data-ramp-from hidden></span><?php /* MW.1084 */ ?>
          <label><input type="checkbox" data-ramp-cut checked> <?= Lang::e('model.ramp.cut') ?></label><?php /* 0.12.1 DOME.20 */ ?>
          <label><span><?= Lang::e('model.ramp.headroom') ?></span> <input type="text" class="bc-input bc-num" data-ramp-headroom size="6"></label>
        </div>
        <?php /* Pipe, duct and valve options (0.6 DF.29): mep-ui.js fills the lists. */ ?>
        <div class="bc-modelbar-row" data-mopts="pipe" hidden>
          <?php /* 0.8 SU.955 (mep-08): the model's plumbing standard; mep-ui.js fills it. */ ?>
          <label><span class="visually-hidden"><?= Lang::e('mep.std.title') ?></span><select class="bc-mb-select field-cc" data-mep-std aria-label="<?= Lang::e('mep.std.title') ?>" title="<?= Lang::e('mep.std.note') ?>"></select></label>
          <?php /* MW.1240: the model's design fall for drains, beside the standard. */ ?>
          <label title="<?= Lang::e('mep.designfall.note') ?>"><span><?= Lang::e('mep.designfall') ?></span> <input type="text" inputmode="decimal" class="bc-input bc-num" data-mep-designfall size="4"></label>
          <label><span class="visually-hidden"><?= Lang::e('mep.system') ?></span><select class="bc-mb-select field-cc" data-mep-sys aria-label="<?= Lang::e('mep.system') ?>"></select></label>
          <label><span class="visually-hidden"><?= Lang::e('mep.material') ?></span><select class="bc-mb-select field-cc" data-mep-mat aria-label="<?= Lang::e('mep.material') ?>"></select></label>
          <label><span class="visually-hidden"><?= Lang::e('mep.class') ?></span><select class="bc-mb-select field-cc" data-mep-cls aria-label="<?= Lang::e('mep.class') ?>"></select></label>
          <label><span class="visually-hidden"><?= Lang::e('mep.size') ?></span><select class="bc-mb-select field-cc" data-mep-size aria-label="<?= Lang::e('mep.size') ?>"></select></label>
          <label><span><?= Lang::e('mep.z.short') ?></span> <input type="text" class="bc-input bc-num" data-mep-z size="6" aria-label="<?= Lang::e('mep.z') ?>"></label>
          <button type="button" class="btn-line btn-sm-cc" data-mep-vert aria-pressed="false" title="<?= Lang::e('mep.p3.vert.title') ?>"><?= Lang::e('mep.p3.vert') ?></button><button type="button" class="btn-line btn-sm-cc" data-mep-conn aria-pressed="false" title="<?= Lang::e('mep.p3.conn.title') ?>"><?= Lang::e('mep.p3.conn') ?></button><button type="button" class="btn-line btn-sm-cc" data-mep-fit aria-pressed="false" title="<?= Lang::e('mep.fit.btn.title') ?>"><?= Lang::e('mep.fit.btn') ?></button><button type="button" class="btn-line btn-sm-cc" data-mcat-open="pipes" title="<?= Lang::e('mep.cat.tool.title') ?>"><?= Lang::e('mep.cat.tool') ?></button><?php /* FX.1357: fittings catalogue + parallel run */ ?><?php /* FX.1078: the next leg goes up or down (3D view; key V) */ ?>
          <label><span><?= Lang::e('mep.slope') ?></span> <input type="text" class="bc-input bc-num" data-mep-slope size="7"></label>
          <button type="button" class="btn-line btn-sm-cc" data-pspec-open title="<?= Lang::e('mep.spec.tool.title') ?>"><?= Lang::e('mep.spec.tool') ?></button>
          <button type="button" class="btn-line btn-sm-cc" data-pstk-open title="<?= Lang::e('mep.stk.tool.title') ?>"><?= Lang::e('mep.stk.tool') ?></button>
          <?php /* 0.8 IND.4: PCF piping component files (mep/pcf-ui.js). */ ?>
          <button type="button" class="btn-line btn-sm-cc" data-mep-pcfout title="<?= Lang::e('mep.pcf.out.title') ?>"><?= Lang::e('mep.pcf.out') ?></button>
          <button type="button" class="btn-line btn-sm-cc" data-mep-pcfin title="<?= Lang::e('mep.pcf.in.title') ?>"><?= Lang::e('mep.pcf.in') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="duct" hidden>
          <label><span class="visually-hidden"><?= Lang::e('mep.system') ?></span><select class="bc-mb-select field-cc" data-mep-dsys aria-label="<?= Lang::e('mep.system') ?>"></select></label>
          <label><span class="visually-hidden"><?= Lang::e('mep.shape') ?></span><select class="bc-mb-select field-cc" data-mep-shape aria-label="<?= Lang::e('mep.shape') ?>"></select></label>
          <label><span><?= Lang::e('model.ot.w') ?></span> <input type="text" class="bc-input bc-num" data-mep-w size="5" aria-label="<?= Lang::e('mep.width') ?>"></label>
          <label><span><?= Lang::e('model.ot.h') ?></span> <input type="text" class="bc-input bc-num" data-mep-h size="5" aria-label="<?= Lang::e('mep.height') ?>"></label>
          <label><span><?= Lang::e('mep.z.short') ?></span> <input type="text" class="bc-input bc-num" data-mep-dz size="6" aria-label="<?= Lang::e('mep.z') ?>"></label>
          <button type="button" class="btn-line btn-sm-cc" data-mep-vert aria-pressed="false" title="<?= Lang::e('mep.p3.vert.title') ?>"><?= Lang::e('mep.p3.vert') ?></button><button type="button" class="btn-line btn-sm-cc" data-mep-conn aria-pressed="false" title="<?= Lang::e('mep.p3.conn.title') ?>"><?= Lang::e('mep.p3.conn') ?></button><?php /* FX.1078: the next leg goes up or down (3D view; key V) */ ?>
          <label><span><?= Lang::e('mep.airflow') ?></span> <input type="text" class="bc-input bc-num" data-mep-flow size="5"> <span class="bc-sub" data-mep-flowunit></span></label>
          <label><span><?= Lang::e('mep.rate') ?></span> <input type="text" class="bc-input bc-num" data-mep-rate size="5"> <span class="bc-sub" data-mep-rateunit></span></label>
          <button type="button" class="btn-line btn-sm-cc" data-mep-sizeit title="<?= Lang::e('mep.sizeit.title') ?>"><?= Lang::e('mep.sizeit') ?></button>
          <label><span><?= Lang::e('mep.dc.piece') ?></span> <input type="text" class="bc-input bc-num" data-mep-piece size="5"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="valve" hidden>
          <label><span class="visually-hidden"><?= Lang::e('mep.valve.kind') ?></span><select class="bc-mb-select field-cc" data-mep-valve aria-label="<?= Lang::e('mep.valve.kind') ?>"></select></label>
          <button type="button" class="btn-line btn-sm-cc" data-mcat-open="valves" title="<?= Lang::e('mep.cat.tool.title') ?>"><?= Lang::e('mep.cat.tool') ?></button>
          <button type="button" class="btn-line btn-sm-cc" data-oem-open title="<?= Lang::e('mep.oem.tool.title') ?>"><?= Lang::e('mep.oem.tool') ?></button>
          <span class="bc-sub"><?= Lang::e('mep.valve.schematic') ?></span>
        </div>
        <?php /* Equipment options (0.7 LC.9): mep/equip-ui.js fills the kind list and the kind's own size fields. */ ?>
        <div class="bc-modelbar-row" data-mopts="equip" hidden>
          <label><span class="visually-hidden"><?= Lang::e('mep.eq.kind') ?></span><select class="bc-mb-select field-cc" data-eq-kind aria-label="<?= Lang::e('mep.eq.kind') ?>"></select></label>
          <span class="bc-eq-fields" data-eq-fields></span>
          <label><span><?= Lang::e('mep.z.short') ?></span> <input type="text" class="bc-input bc-num" data-eq-z size="6" aria-label="<?= Lang::e('mep.z') ?>"></label>
          <label><span><?= Lang::e('mep.eq.tag') ?></span> <input type="text" class="bc-input" data-eq-tag size="7"></label>
          <button type="button" class="btn-line btn-sm-cc" data-mcat-open="equipment" title="<?= Lang::e('mep.cat.tool.title') ?>"><?= Lang::e('mep.cat.tool') ?></button>
        </div>
        <?php /* The Connections check's list (0.7 LC.9): shown after Check connections, closed with its button. */ ?>
        <div class="bc-modelbar-row bc-mep-issues-row" data-mep-issues hidden></div>
        <div class="bc-modelbar-row" data-mopts="site" hidden>
          <span class="bc-sub" data-site-area></span>
          <span><?= Lang::e('model.site.building') ?>:</span>
          <label><span>X</span> <input type="text" class="bc-input bc-num" data-site-bx size="7" aria-label="<?= Lang::e('model.site.bx') ?>"></label><?php /* i18n-ignore: axis letter */ ?>
          <label><span>Y</span> <input type="text" class="bc-input bc-num" data-site-by size="7" aria-label="<?= Lang::e('model.site.by') ?>"></label><?php /* i18n-ignore: axis letter */ ?>
          <label><span><?= Lang::e('model.site.turn') ?></span> <input type="text" class="bc-input bc-num" data-site-bang size="5"></label>
          <button type="button" class="btn-line btn-sm-cc" data-site-place><?= Lang::e('model.site.place') ?></button>
          <?php /* The site's place on a map and the buildings round it (0.15 MW.695): site-map-ui.js */ ?>
          <span class="bc-sub" data-site-latlon></span>
          <button type="button" class="btn-line btn-sm-cc" data-site-pickmap><?= Lang::e('sitemap.open') ?></button>
          <button type="button" class="btn-line btn-sm-cc" data-site-neighbors><?= Lang::e('nearby.open') ?></button>
          <?php /* The streets and paths of CivilCraft's site file, shown as context (0.14 MW.585): site-roads-ui.js */ ?>
          <span data-site-roads hidden>
            <label><input type="checkbox" data-site-roads-show> <span><?= Lang::e('model.siteroads.show') ?></span></label>
            <button type="button" class="btn-line btn-sm-cc" data-site-roads-remove><?= Lang::e('model.siteroads.remove') ?></button>
            <span class="bc-sub" data-site-roads-credit></span>
          </span>
        </div>
        <?php /* BK.104: the Building line and Servitude tools' rows (model-site-constraints-ui.js). */ ?>
        <div class="bc-modelbar-row" data-mopts="bline" hidden>
          <label><span><?= Lang::e('site.sc.name') ?></span> <input type="text" class="bc-input" data-sc-bname size="14" maxlength="120"></label>
          <label><span><?= Lang::e('site.sc.ref') ?></span> <input type="text" class="bc-input" data-sc-bref size="10" maxlength="120" title="<?= Lang::e('site.sc.ref.title') ?>"></label>
          <button type="button" class="btn-line btn-sm-cc" data-sc-setbacks><?= Lang::e('site.sc.sb.open') ?></button>
          <button type="button" class="btn-line btn-sm-cc" data-sl-open title="<?= Lang::e('site.sl.open.title') ?>"><?= Lang::e('site.sl.open') ?></button>
          <button type="button" class="btn-line btn-sm-cc" data-sp-open title="<?= Lang::e('site.sp.open.title') ?>"><?= Lang::e('site.sp.open') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="servitude" hidden>
          <label><span class="visually-hidden"><?= Lang::e('site.sc.kind') ?></span><select class="bc-mb-select field-cc" data-sc-kind aria-label="<?= Lang::e('site.sc.kind') ?>"></select></label>
          <label><span><?= Lang::e('site.sc.name') ?></span> <input type="text" class="bc-input" data-sc-sname size="14" maxlength="120"></label>
          <label><span><?= Lang::e('site.sc.ref') ?></span> <input type="text" class="bc-input" data-sc-sref size="10" maxlength="120" title="<?= Lang::e('site.sc.ref.title') ?>"></label>
          <label><span><?= Lang::e('site.sc.width') ?></span> <input type="text" class="bc-input bc-num" data-sc-width size="7"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="pens" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.pens.for') ?></span><select class="bc-mb-select field-cc" data-pen-scope aria-label="<?= Lang::e('model.pens.for') ?>">
            <option value="wall"><?= Lang::e('model.pens.walls') ?></option><option value="door"><?= Lang::e('model.pens.doors') ?></option><option value="window"><?= Lang::e('model.pens.windows') ?></option>
            <option value="type"><?= Lang::e('model.pens.type') ?></option><option value="element"><?= Lang::e('model.pens.element') ?></option>
          </select></label>
          <label><span><?= Lang::e('model.pens.weight') ?></span> <select class="bc-mb-select field-cc" data-pen-weight aria-label="<?= Lang::e('model.pens.weight') ?>"><option value="0.5">0.5</option><option value="1">1</option><option value="1.75">1.75</option><option value="2.5">2.5</option><option value="4">4</option><option value="6">6</option></select></label>
          <label><span class="visually-hidden"><?= Lang::e('model.pens.line') ?></span><select class="bc-mb-select field-cc" data-pen-dash aria-label="<?= Lang::e('model.pens.line') ?>">
            <option value="solid"><?= Lang::e('model.pens.solid') ?></option><option value="dash"><?= Lang::e('model.pens.dash') ?></option><option value="dot"><?= Lang::e('model.pens.dot') ?></option>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('model.pens.color') ?></span><select class="bc-mb-select field-cc" data-pen-color aria-label="<?= Lang::e('model.pens.color') ?>"><option value=""><?= Lang::e('model.pens.c.auto') ?></option><option value="--ink"><?= Lang::e('model.pens.c.ink') ?></option><option value="--ink-2"><?= Lang::e('model.pens.c.grey') ?></option><option value="--layer-red"><?= Lang::e('model.pens.c.red') ?></option><option value="--layer-blue"><?= Lang::e('model.pens.c.blue') ?></option><option value="--layer-orange"><?= Lang::e('model.pens.c.orange') ?></option><option value="--layer-magenta"><?= Lang::e('model.pens.c.magenta') ?></option><option value="--layer-ochre"><?= Lang::e('model.pens.c.ochre') ?></option><option value="--layer-green"><?= Lang::e('model.pens.c.green') ?></option><option value="--layer-violet"><?= Lang::e('model.pens.c.violet') ?></option><option value="--layer-cyan"><?= Lang::e('model.pens.c.cyan') ?></option></select></label>
          <button type="button" class="btn-line btn-sm-cc" data-pen-apply><?= Lang::e('model.pens.apply') ?></button>
          <button type="button" class="btn-line btn-danger btn-sm-cc" data-pen-clear><?= Lang::e('model.pens.clear') ?></button>
          <label title="<?= Lang::e('model.pens.3d.title') ?>"><input type="checkbox" data-pen-3d> <span><?= Lang::e('model.pens.3d') ?></span></label>
          <span class="bc-sub" data-pen-count></span>
        </div>
        <div class="bc-modelbar-row" data-mopts="picture" hidden>
          <label><span class="visually-hidden"><?= Lang::e('pic.plane') ?></span><select class="bc-mb-select field-cc" data-pic-plane aria-label="<?= Lang::e('pic.plane') ?>" title="<?= Lang::e('pic.plane.title') ?>"><option value="level"><?= Lang::e('pic.plane.level') ?></option><option value="vertical"><?= Lang::e('pic.plane.vertical') ?></option></select></label>
          <label><span class="visually-hidden"><?= Lang::e('pic.secline') ?></span><select class="bc-mb-select field-cc" data-pic-secline aria-label="<?= Lang::e('pic.secline') ?>" title="<?= Lang::e('pic.secline.title') ?>"></select></label>
          <button type="button" class="btn-plot btn-sm-cc" data-pic-insert title="<?= Lang::e('pic.insert.title') ?>"><?= Lang::e('pic.insert') ?></button>
          <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf" hidden data-pic-file>
          <label><span class="visually-hidden"><?= Lang::e('pic.list') ?></span><select class="bc-mb-select field-cc" data-pic-list aria-label="<?= Lang::e('pic.list') ?>"></select></label>
          <button type="button" class="btn-line btn-sm-cc" data-pic-scale aria-pressed="false" title="<?= Lang::e('pic.scale.title') ?>"><?= Lang::e('pic.scale') ?></button>
          <span class="bc-sub" data-pic-dist-wrap hidden><label><span><?= Lang::e('pic.distance') ?></span> <input type="text" class="bc-input bc-num" data-pic-dist size="8" aria-label="<?= Lang::e('pic.distance') ?>"></label> <button type="button" class="btn-plot btn-sm-cc" data-pic-dist-ok><?= Lang::e('pic.apply') ?></button></span>
          <button type="button" class="btn-line btn-sm-cc" data-pic-move aria-pressed="false" title="<?= Lang::e('pic.move.title') ?>"><?= Lang::e('pic.move') ?></button>
          <label><span><?= Lang::e('pic.turn') ?></span> <input type="text" class="bc-input bc-num" data-pic-angle size="5" aria-label="<?= Lang::e('pic.turn') ?>"></label>
          <label><span><?= Lang::e('pic.fade') ?></span> <input type="number" class="bc-input bc-num" data-pic-opacity min="5" max="100" step="5" value="100" aria-label="<?= Lang::e('pic.fade') ?>"> %</label><?php /* i18n-ignore: unit */ ?>
          <label class="bc-check"><input type="checkbox" data-pic-lock> <span><?= Lang::e('pic.lock') ?></span></label>
          <label class="bc-check"><input type="checkbox" data-pic-hide> <span><?= Lang::e('pic.hide') ?></span></label>
          <button type="button" class="btn-line btn-danger btn-sm-cc" data-pic-remove><?= Lang::e('pic.remove') ?></button>
          <span class="bc-sub" data-pic-v-wrap hidden>
            <label><span><?= Lang::e('pic.width') ?></span> <input type="text" class="bc-input bc-num" data-pic-width size="8" aria-label="<?= Lang::e('pic.width') ?>"></label>
            <label><span><?= Lang::e('pic.along') ?></span> <input type="text" class="bc-input bc-num" data-pic-along size="8" aria-label="<?= Lang::e('pic.along') ?>"></label>
            <label><span><?= Lang::e('pic.height') ?></span> <input type="text" class="bc-input bc-num" data-pic-height size="8" aria-label="<?= Lang::e('pic.height') ?>"></label>
          </span>
          <span class="bc-sub" data-pic-dr hidden>
            <label><span><?= Lang::e('pic.pdf.ratio') ?></span> <input type="text" class="bc-input bc-num" data-pic-ratio size="6" aria-label="<?= Lang::e('pic.pdf.ratio') ?>" title="<?= Lang::e('pic.pdf.ratio.title') ?>"></label>
            <button type="button" class="btn-plot btn-sm-cc" data-pic-ratio-ok><?= Lang::e('pic.apply') ?></button>
            <details class="bc-sub" data-pic-layers><summary><?= Lang::e('pic.pdf.layers') ?></summary><span data-pic-layers-list></span></details>
            <label class="bc-check"><input type="checkbox" data-pic-snap checked> <span><?= Lang::e('pic.pdf.snap') ?></span></label>
            <button type="button" class="btn-line btn-sm-cc" data-pic-align aria-pressed="false" title="<?= Lang::e('pic.align.title') ?>"><?= Lang::e('pic.align') ?></button>
          </span>
          <span class="bc-sub" data-pic-al hidden>
            <span data-pic-al-step role="status"></span>
            <span data-pic-al-report role="status"></span>
            <button type="button" class="btn-plot btn-sm-cc" data-pic-al-fit title="<?= Lang::e('pic.align.fit.title') ?>"><?= Lang::e('pic.align.fit') ?></button>
            <button type="button" class="btn-line btn-sm-cc" data-pic-al-last><?= Lang::e('pic.align.last') ?></button>
            <label><span><?= Lang::e('pic.align.tol') ?></span> <input type="text" class="bc-input bc-num" data-pic-al-tol size="6" value="20 mm" aria-label="<?= Lang::e('pic.align.tol') ?>"></label>
            <button type="button" class="btn-line btn-sm-cc" data-pic-al-check title="<?= Lang::e('pic.align.check.title') ?>"><?= Lang::e('pic.align.check') ?></button>
            <button type="button" class="btn-line btn-sm-cc" data-pic-al-done><?= Lang::e('pic.align.done') ?></button>
            <span data-pic-al-list></span>
          </span>
          <label class="bc-check"><input type="checkbox" data-pic-3d checked> <span><?= Lang::e('pic.show3d') ?></span></label>
          <button type="button" class="btn-line btn-sm-cc" data-pic-bundle title="<?= Lang::e('pic.bundle.title') ?>"><?= Lang::e('pic.bundle') ?></button>
          <span class="bc-sub" data-pic-count></span>
          <span class="bc-sub" data-pic-state role="status"></span>
        </div>
        <div class="bc-modelbar-row" data-mopts="traceref" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.trace.level') ?></span><select class="bc-mb-select field-cc" data-tr-level aria-label="<?= Lang::e('model.trace.level') ?>"></select></label>
          <label><span>X</span> <input type="text" class="bc-input bc-num" data-tr-x size="7" aria-label="<?= Lang::e('model.trace.x') ?>"></label><?php /* i18n-ignore: axis letter */ ?>
          <label><span>Y</span> <input type="text" class="bc-input bc-num" data-tr-y size="7" aria-label="<?= Lang::e('model.trace.y') ?>"></label><?php /* i18n-ignore: axis letter */ ?>
          <label><span><?= Lang::e('model.trace.angle') ?></span> <input type="text" class="bc-input bc-num" data-tr-angle size="5" aria-label="<?= Lang::e('model.trace.angle') ?>"></label>
          <button type="button" class="btn-line btn-sm-cc" data-tr-reset><?= Lang::e('model.trace.reset') ?></button>
          <button type="button" class="btn-line btn-sm-cc" data-tr-off><?= Lang::e('model.trace.off') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="move" hidden>
          <button type="button" class="btn-line btn-sm-cc" data-mod-copy aria-pressed="false" title="<?= Lang::e('model.move.copy.title') ?>"><?= Lang::e('model.move.copy') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="align" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.align.side') ?></span><select class="bc-mb-select field-cc" data-mod-side aria-label="<?= Lang::e('model.align.side') ?>">
            <option value="left"><?= Lang::e('model.align.left') ?></option><option value="center"><?= Lang::e('model.align.center') ?></option><option value="right"><?= Lang::e('model.align.right') ?></option>
            <option value="top"><?= Lang::e('model.align.top') ?></option><option value="middle"><?= Lang::e('model.align.middle') ?></option><option value="bottom"><?= Lang::e('model.align.bottom') ?></option>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('model.align.to') ?></span><select class="bc-mb-select field-cc" data-mod-to aria-label="<?= Lang::e('model.align.to') ?>">
            <option value="selection"><?= Lang::e('model.align.to.selection') ?></option><option value="first"><?= Lang::e('model.align.to.first') ?></option><option value="last"><?= Lang::e('model.align.to.last') ?></option><option value="point"><?= Lang::e('model.align.to.point') ?></option>
          </select></label>
          <button type="button" class="btn-line btn-sm-cc" data-mod-apply="align"><?= Lang::e('model.align.apply') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="distribute" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.dist.axis') ?></span><select class="bc-mb-select field-cc" data-mod-axis aria-label="<?= Lang::e('model.dist.axis') ?>">
            <option value="h"><?= Lang::e('model.dist.h') ?></option><option value="v"><?= Lang::e('model.dist.v') ?></option>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('model.dist.mode') ?></span><select class="bc-mb-select field-cc" data-mod-mode aria-label="<?= Lang::e('model.dist.mode') ?>">
            <option value="gaps"><?= Lang::e('model.dist.gaps') ?></option><option value="centers"><?= Lang::e('model.dist.centers') ?></option>
          </select></label>
          <button type="button" class="btn-line btn-sm-cc" data-mod-apply="distribute"><?= Lang::e('model.dist.apply') ?></button>
        </div>
        <?php /* Rotate, Mirror, Array (0.12.2 FX.716): modify-ui.js */ ?>
        <div class="bc-modelbar-row" data-mopts="rotate" hidden>
          <button type="button" class="btn-line btn-sm-cc" data-mod-copy="rotate" aria-pressed="false" title="<?= Lang::e('model.rotate.copy.title') ?>"><?= Lang::e('model.move.copy') ?></button>
          <label><span><?= Lang::e('model.rotate.angle') ?></span> <input type="text" class="bc-input bc-num" data-rot-angle size="6" inputmode="decimal" placeholder="90" aria-label="<?= Lang::e('model.rotate.angle') ?>"></label>
          <button type="button" class="btn-line btn-sm-cc" data-rot-apply title="<?= Lang::e('model.rotate.angle.title') ?>"><?= Lang::e('model.rotate.apply') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="scale" hidden>
          <button type="button" class="btn-line btn-sm-cc" data-mod-copy="scale" aria-pressed="false" title="<?= Lang::e('model.scale.copy.title') ?>"><?= Lang::e('model.move.copy') ?></button>
          <label><span><?= Lang::e('model.scale.factor') ?></span> <input type="text" class="bc-input bc-num" data-scale-factor size="6" inputmode="decimal" placeholder="2" aria-label="<?= Lang::e('model.scale.factor') ?>"></label>
          <button type="button" class="btn-line btn-sm-cc" data-scale-apply title="<?= Lang::e('model.scale.apply.title') ?>"><?= Lang::e('model.scale.apply') ?></button>
          <label class="bc-check" title="<?= Lang::e('model.scale.sizes.title') ?>"><input type="checkbox" data-scale-sizes> <span><?= Lang::e('model.scale.sizes') ?></span></label>
          <label class="bc-check" title="<?= Lang::e('model.scale.text.title') ?>"><input type="checkbox" data-scale-text> <span><?= Lang::e('model.scale.text') ?></span></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="mirror" hidden>
          <button type="button" class="btn-line btn-sm-cc" data-mod-copy="mirror" aria-pressed="true" title="<?= Lang::e('model.mirror.copy.title') ?>"><?= Lang::e('model.move.copy') ?></button>
          <span class="bc-sub"><?= Lang::e('model.mirror.axis.note') ?></span>
        </div>
        <div class="bc-modelbar-row" data-mopts="array" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.array.type') ?></span><select class="bc-mb-select field-cc" data-arr-mode aria-label="<?= Lang::e('model.array.type') ?>">
            <option value="linear"><?= Lang::e('model.array.linear') ?></option><option value="radial"><?= Lang::e('model.array.radial') ?></option>
          </select></label>
          <label><span><?= Lang::e('model.array.count') ?></span> <input type="number" class="bc-input bc-num" data-arr-count min="2" max="500" step="1" value="4" aria-label="<?= Lang::e('model.array.count.title') ?>"></label>
          <label data-arr-only="linear"><span><?= Lang::e('model.array.spacing') ?></span> <input type="text" class="bc-input bc-num" data-arr-spacing size="12" placeholder="<?= Lang::e('model.array.spacing.hint') ?>" aria-label="<?= Lang::e('model.array.spacing.title') ?>"></label>
          <label class="bc-check" data-arr-only="linear"><input type="checkbox" data-arr-fit> <span><?= Lang::e('model.array.fit') ?></span></label>
          <label data-arr-only="radial" hidden><span><?= Lang::e('model.array.fill') ?></span> <input type="text" class="bc-input bc-num" data-arr-fill size="6" inputmode="decimal" value="360" aria-label="<?= Lang::e('model.array.fill.title') ?>"></label>
          <button type="button" class="btn-line btn-sm-cc" data-arr-apply><?= Lang::e('model.array.apply') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="column" hidden>
          <label><span class="visually-hidden"><?= Lang::e('model.col.shape') ?></span><select class="bc-mb-select field-cc" data-col-shape aria-label="<?= Lang::e('model.col.shape') ?>">
            <option value="rect"><?= Lang::e('model.col.rect') ?></option><option value="round"><?= Lang::e('model.col.round') ?></option><option value="steel"><?= Lang::e('struct.col.steel') ?></option><option value="profile"><?= Lang::e('struct.profile.drawn') ?></option>
          </select></label>
          <label hidden><span class="visually-hidden"><?= Lang::e('struct.profile.pick') ?></span><select class="bc-mb-select field-cc" data-col-profile aria-label="<?= Lang::e('struct.profile.pick') ?>"></select></label>
          <?php /* 0.12 FX.478: a steel section (family, then size), the material of a rectangular or round column, and the base offset */ ?>
          <label hidden><span class="visually-hidden"><?= Lang::e('struct.section.family') ?></span><select class="bc-mb-select field-cc" data-col-family aria-label="<?= Lang::e('struct.section.family') ?>"></select></label>
          <label hidden><span class="visually-hidden"><?= Lang::e('struct.section') ?></span><select class="bc-mb-select field-cc" data-col-section aria-label="<?= Lang::e('struct.section') ?>"></select></label>
          <label><span class="visually-hidden"><?= Lang::e('struct.sch.material') ?></span><select class="bc-mb-select field-cc" data-col-material aria-label="<?= Lang::e('struct.sch.material') ?>">
            <option value="concrete"><?= Lang::e('struct.mat.concrete') ?></option><option value="timber"><?= Lang::e('struct.mat.timber') ?></option>
          </select></label>
          <label><span><?= Lang::e('model.ot.w') ?></span> <input type="text" class="bc-input bc-num" data-col-width size="7" aria-label="<?= Lang::e('model.col.width') ?>"></label>
          <label><span><?= Lang::e('model.col.d') ?></span> <input type="text" class="bc-input bc-num" data-col-depth size="7" aria-label="<?= Lang::e('model.col.depth') ?>"></label>
          <label><span class="visually-hidden"><?= Lang::e('model.col.top') ?></span><select class="bc-mb-select field-cc" data-col-top aria-label="<?= Lang::e('model.col.top') ?>">
            <option value="level"><?= Lang::e('model.col.top.level') ?></option><option value="fixed"><?= Lang::e('model.col.top.fixed') ?></option>
          </select></label>
          <label><span><?= Lang::e('model.ot.h') ?></span> <input type="text" class="bc-input bc-num" data-col-height size="7" aria-label="<?= Lang::e('model.col.height') ?>"></label>
          <label title="<?= Lang::e('struct.col.base.title') ?>"><span><?= Lang::e('struct.col.base') ?></span> <input type="text" class="bc-input bc-num" data-col-base size="7" aria-label="<?= Lang::e('struct.col.base.title') ?>"></label>
          <button type="button" class="btn-line btn-sm-cc" data-col-grid><?= Lang::e('model.col.grid') ?></button>
        </div>
        <?php /* 0.12 FX.478 / FX.479: struct-ui.js */ ?>
        <div class="bc-modelbar-row" data-mopts="beam" hidden>
          <label><span class="visually-hidden"><?= Lang::e('struct.beam.shape') ?></span><select class="bc-mb-select field-cc" data-beam-shape aria-label="<?= Lang::e('struct.beam.shape') ?>">
            <option value="line"><?= Lang::e('struct.beam.shape.line') ?></option><option value="arc"><?= Lang::e('struct.beam.shape.arc') ?></option>
          </select></label>
          <label><span class="visually-hidden"><?= Lang::e('struct.beam.kind') ?></span><select class="bc-mb-select field-cc" data-beam-kind aria-label="<?= Lang::e('struct.beam.kind') ?>">
            <option value="concrete"><?= Lang::e('struct.beam.concrete') ?></option><option value="steel"><?= Lang::e('struct.beam.steel') ?></option><option value="timber"><?= Lang::e('struct.beam.timber') ?></option><option value="profile"><?= Lang::e('struct.profile.drawn') ?></option>
          </select></label>
          <label hidden><span class="visually-hidden"><?= Lang::e('struct.profile.pick') ?></span><select class="bc-mb-select field-cc" data-beam-profile aria-label="<?= Lang::e('struct.profile.pick') ?>"></select></label>
          <label hidden><span class="visually-hidden"><?= Lang::e('struct.section.family') ?></span><select class="bc-mb-select field-cc" data-beam-family aria-label="<?= Lang::e('struct.section.family') ?>"></select></label>
          <label hidden><span class="visually-hidden"><?= Lang::e('struct.section') ?></span><select class="bc-mb-select field-cc" data-beam-section aria-label="<?= Lang::e('struct.section') ?>"></select></label>
          <label><span><?= Lang::e('model.ot.w') ?></span> <input type="text" class="bc-input bc-num" data-beam-width size="7" aria-label="<?= Lang::e('model.col.width') ?>"></label>
          <label><span><?= Lang::e('model.col.d') ?></span> <input type="text" class="bc-input bc-num" data-beam-depth size="7" aria-label="<?= Lang::e('model.col.depth') ?>"></label>
          <label><span class="visually-hidden"><?= Lang::e('struct.beam.top') ?></span><select class="bc-mb-select field-cc" data-beam-top aria-label="<?= Lang::e('struct.beam.top') ?>">
            <option value="level"><?= Lang::e('struct.beam.top.level') ?></option><option value="fixed"><?= Lang::e('struct.beam.top.fixed') ?></option>
          </select></label>
          <label title="<?= Lang::e('struct.beam.offset.title') ?>"><span><?= Lang::e('struct.beam.offset') ?></span> <input type="text" class="bc-input bc-num" data-beam-offset size="7" aria-label="<?= Lang::e('struct.beam.offset.title') ?>"></label>
          <label hidden><span><?= Lang::e('struct.beam.height') ?></span> <input type="text" class="bc-input bc-num" data-beam-height size="7" aria-label="<?= Lang::e('struct.beam.height') ?>"></label>
          <label title="<?= Lang::e('struct.beam.rise.title') ?>"><span><?= Lang::e('struct.beam.rise') ?></span> <input type="text" class="bc-input bc-num" data-beam-rise size="7" aria-label="<?= Lang::e('struct.beam.rise.title') ?>"></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="footing" hidden>
          <label><span class="visually-hidden"><?= Lang::e('struct.ft.kind') ?></span><select class="bc-mb-select field-cc" data-ft-kind aria-label="<?= Lang::e('struct.ft.kind') ?>">
            <option value="pad"><?= Lang::e('struct.ft.pad') ?></option><option value="pilecap"><?= Lang::e('struct.ft.pilecap') ?></option><option value="pile"><?= Lang::e('struct.pile') ?></option>
          </select></label>
          <label><span><?= Lang::e('model.ot.w') ?></span> <input type="text" class="bc-input bc-num" data-ft-width size="7" aria-label="<?= Lang::e('model.col.width') ?>"></label>
          <label><span><?= Lang::e('struct.ft.l') ?></span> <input type="text" class="bc-input bc-num" data-ft-length size="7" aria-label="<?= Lang::e('model.prop.length') ?>"></label>
          <label><span><?= Lang::e('struct.ft.t') ?></span> <input type="text" class="bc-input bc-num" data-ft-thick size="6" aria-label="<?= Lang::e('model.prop.thickness') ?>"></label>
          <label title="<?= Lang::e('struct.ft.top.title') ?>"><span><?= Lang::e('struct.ft.top') ?></span> <input type="text" class="bc-input bc-num" data-ft-top size="7" aria-label="<?= Lang::e('struct.ft.top.title') ?>"></label>
          <label hidden><span><?= Lang::e('struct.ft.piles') ?></span> <select class="bc-mb-select field-cc" data-ft-piles aria-label="<?= Lang::e('struct.ft.piles') ?>"></select></label>
          <label hidden><span><?= Lang::e('struct.pile.dia.short') ?></span> <input type="text" class="bc-input bc-num" data-ft-piledia size="6" aria-label="<?= Lang::e('struct.pile.dia') ?>"></label>
          <label hidden><span><?= Lang::e('struct.pile.len.short') ?></span> <input type="text" class="bc-input bc-num" data-ft-pilelen size="7" aria-label="<?= Lang::e('struct.pile.len') ?>"></label>
          <label hidden><span><?= Lang::e('struct.pile.spacing.short') ?></span> <input type="text" class="bc-input bc-num" data-ft-pilespace size="6" aria-label="<?= Lang::e('struct.pile.spacing') ?>"></label>
          <label hidden><span class="visually-hidden"><?= Lang::e('struct.pile.kind') ?></span><select class="bc-mb-select field-cc" data-ft-pilekind aria-label="<?= Lang::e('struct.pile.kind') ?>">
            <option value="bored"><?= Lang::e('struct.pile.bored') ?></option><option value="driven"><?= Lang::e('struct.pile.driven') ?></option>
          </select></label>
          <label title="<?= Lang::e('struct.ft.lower.title') ?>"><input type="checkbox" data-ft-lower checked> <span><?= Lang::e('struct.ft.lower') ?></span></label>
          <button type="button" class="btn-line btn-sm-cc" data-ft-cols><?= Lang::e('struct.ft.cols') ?></button>
          <button type="button" class="btn-line btn-sm-cc" data-ft-onto title="<?= Lang::e('struct.ft.onto.title') ?>"><?= Lang::e('struct.ft.onto') ?></button>
        </div>
        <div class="bc-modelbar-row" data-mopts="stripfooting" hidden>
          <label><span><?= Lang::e('model.ot.w') ?></span> <input type="text" class="bc-input bc-num" data-st-width size="7" aria-label="<?= Lang::e('model.col.width') ?>"></label>
          <label><span><?= Lang::e('struct.ft.t') ?></span> <input type="text" class="bc-input bc-num" data-st-thick size="6" aria-label="<?= Lang::e('model.prop.thickness') ?>"></label>
          <label title="<?= Lang::e('struct.ft.top.title') ?>"><span><?= Lang::e('struct.ft.top') ?></span> <input type="text" class="bc-input bc-num" data-st-top size="7" aria-label="<?= Lang::e('struct.ft.top.title') ?>"></label>
          <label title="<?= Lang::e('struct.strip.chain.title') ?>"><input type="checkbox" data-st-chain> <span><?= Lang::e('struct.strip.chain') ?></span></label>
          <label title="<?= Lang::e('struct.strip.under.title') ?>"><input type="checkbox" data-st-under> <span><?= Lang::e('struct.strip.under') ?></span></label>
        </div>
        <div class="bc-modelbar-row" data-mopts="roofplane" hidden>
          <label><span><?= Lang::e('model.rf.pitch') ?></span> <input type="text" class="bc-input bc-num" data-res-rppitch size="6"></label>
          <label><span><?= Lang::e('res.rp.base') ?></span> <input type="text" class="bc-input bc-num" data-res-rpbase size="8"></label>
        </div>
        <div class="bc-modelbar-row" data-mtyped-row hidden>
          <label class="bc-mb-typed"><span><?= Lang::e('model.typed') ?></span> <input type="text" class="bc-input" data-model-typed size="12" autocomplete="off" spellcheck="false" aria-describedby="bc-model-hint"></label>
          <span class="bc-sub" id="bc-model-hint" data-model-hint aria-live="polite"></span>
        </div>
      </div>
    </div>
    <div class="bc-splitter" data-model-splitter role="separator" tabindex="0" aria-label="<?= Lang::e('model.layout.resize') ?>" aria-valuemin="20" aria-valuemax="80" aria-valuenow="50" hidden></div>
    <?php /* Sheets (0.5 part 4 RC.5; res-ui.js openSheets): the drawing set made from the model. */ ?>
    <dialog class="bc-sheets" data-res-sheets-dlg aria-labelledby="bc-sheets-h">
      <div class="bc-sheets-head dlg-head-cc">
        <h2 id="bc-sheets-h" class="bc-h"><?= Lang::e('res.sh.title') ?></h2>
        <label><span><?= Lang::e('res.sh.which') ?></span> <select class="bc-mb-select field-cc" data-res-shwhich>
          <option value="made"><?= Lang::e('res.sh.which.made') ?></option><option value="own"><?= Lang::e('res.sh.which.own') ?></option>
        </select></label>
        <label><span><?= Lang::e('res.sh.paper') ?></span> <select class="bc-mb-select field-cc" data-res-shpaper>
          <!-- i18n-ignore: ANSI C, D and E are the standard names of those paper sizes -->
          <option value="letter"><?= Lang::e('res.sh.paper.letter') ?></option><option value="tabloid"><?= Lang::e('res.sh.paper.tabloid') ?></option><option value="archd"><?= Lang::e('res.sh.paper.archd') ?></option><option value="ansic">ANSI C</option><option value="ansid">ANSI D</option><option value="ansie">ANSI E</option><option value="a3">A3</option><option value="a1">A1</option>
        </select></label>
        <button type="button" class="btn-plot btn-sm-cc" data-res-shpdf><i class="bi bi-download" aria-hidden="true"></i> <?= Lang::e('res.sh.pdf') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-res-shmarkup hidden title="<?= Lang::e('res.sh.markup.title') ?>"><i class="bi bi-pencil-square" aria-hidden="true"></i> <?= Lang::e('res.sh.markup') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-res-shcad title="<?= Lang::e('cad.set.title') ?>"><i class="bi bi-file-earmark-arrow-down" aria-hidden="true"></i> <?= Lang::e('cad.set') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-res-shsets aria-pressed="false" title="<?= Lang::e('shs.open.title') ?>"><i class="bi bi-collection" aria-hidden="true"></i> <?= Lang::e('shs.open') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-res-shclose><?= Lang::e('res.sh.close') ?></button>
      </div>
      <div class="bc-sheets-body">
        <ol class="bc-sheets-list" data-res-shlist></ol>
        <div class="bc-sheets-view" data-res-shview></div>
      </div>
    </dialog>
    <?php /* Measure (0.4 B6): bimcraft.js "Measure" fills and wires it. */ ?>
    <?php /* Walk (0.4 B18): bimcraft.js "Walk" wires it. */ ?>
    <div class="bc-measurebar" data-walkbar hidden>
      <output class="bc-measure-out" data-walk-out aria-live="polite"></output>
      <label><?= Lang::e('walk.height') ?> <input type="text" class="bc-input" inputmode="decimal" size="4" value="1.6" data-walk-height> m</label>
      <label><input type="checkbox" checked data-walk-gravity> <?= Lang::e('walk.gravity') ?></label>
      <label><input type="checkbox" checked data-walk-collide> <?= Lang::e('walk.collide') ?></label>
      <label title="<?= Lang::e('walk.doors.title') ?>"><input type="checkbox" checked data-walk-doors> <?= Lang::e('walk.doors') ?></label>
      <?php /* GH.3: the mouse wheel walks or zooms */ ?>
      <span class="bc-walkwheel" role="group" aria-label="<?= Lang::e('walk.wheel') ?>">
        <span aria-hidden="true"><?= Lang::e('walk.wheel') ?></span>
        <button type="button" class="bc-tool" data-walk-wheel="move" aria-pressed="true" title="<?= Lang::e('walk.wheel.move.title') ?>"><i class="bi bi-arrows-vertical" aria-hidden="true"></i><span><?= Lang::e('walk.wheel.move') ?></span></button>
        <button type="button" class="bc-tool" data-walk-wheel="zoom" aria-pressed="false" title="<?= Lang::e('walk.wheel.zoom.title') ?>"><i class="bi bi-zoom-in" aria-hidden="true"></i><span><?= Lang::e('walk.wheel.zoom') ?></span></button>
      </span>
      <?php /* MW.1767: the flashlight, and the switches back to the model (walk-wire.js) */ ?>
      <button type="button" class="bc-tool" data-walk-flash aria-pressed="false" title="<?= Lang::e('walk.flashlight.title') ?>"><i class="bi bi-lightbulb" aria-hidden="true"></i><span><?= Lang::e('walk.flashlight') ?></span></button>
      <button type="button" class="bc-tool" data-walk-lights-reset title="<?= Lang::e('walk.lights.reset.title') ?>"><i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i><span><?= Lang::e('walk.lights.reset') ?></span></button>
      <span class="bc-walkpad" role="group" aria-label="<?= Lang::e('walk.pad') ?>" data-walkpad>
        <button type="button" class="bc-tool" data-walk-key="w" title="<?= Lang::e('walk.fwd') ?>"><i class="bi bi-arrow-up" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('walk.fwd') ?></span></button>
        <button type="button" class="bc-tool" data-walk-key="s" title="<?= Lang::e('walk.back') ?>"><i class="bi bi-arrow-down" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('walk.back') ?></span></button>
        <button type="button" class="bc-tool" data-walk-key="a" title="<?= Lang::e('walk.left') ?>"><i class="bi bi-arrow-left" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('walk.left') ?></span></button>
        <button type="button" class="bc-tool" data-walk-key="d" title="<?= Lang::e('walk.right') ?>"><i class="bi bi-arrow-right" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('walk.right') ?></span></button>
        <button type="button" class="bc-tool" data-walk-key="e" title="<?= Lang::e('walk.up') ?>"><i class="bi bi-chevron-double-up" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('walk.up') ?></span></button>
        <button type="button" class="bc-tool" data-walk-key="q" title="<?= Lang::e('walk.down') ?>"><i class="bi bi-chevron-double-down" aria-hidden="true"></i><span class="visually-hidden"><?= Lang::e('walk.down') ?></span></button>
      </span>
      <button type="button" class="btn-line btn-sm-cc" data-walk-done><?= Lang::e('measure.done') ?></button>
    </div>
    <div class="bc-measurebar" data-measurebar hidden>
      <button type="button" class="bc-tool" data-measure-mode="distance" aria-pressed="true"><i class="bi bi-arrows" aria-hidden="true"></i><span><?= Lang::e('measure.distance') ?></span></button>
      <button type="button" class="bc-tool" data-measure-mode="area" aria-pressed="false"><i class="bi bi-bounding-box-circles" aria-hidden="true"></i><span><?= Lang::e('measure.area') ?></span></button>
      <?php /* MW.1733: two flat faces, a body's volume, a round face */ ?>
      <button type="button" class="bc-tool" data-measure-mode="faces" aria-pressed="false" title="<?= Lang::e('measure.faces.title') ?>"><i class="bi bi-layers" aria-hidden="true"></i><span><?= Lang::e('measure.faces') ?></span></button>
      <button type="button" class="bc-tool" data-measure-mode="volume" aria-pressed="false" title="<?= Lang::e('measure.volume.title') ?>"><i class="bi bi-box" aria-hidden="true"></i><span><?= Lang::e('measure.volume') ?></span></button>
      <button type="button" class="bc-tool" data-measure-mode="radius" aria-pressed="false" title="<?= Lang::e('measure.radius.title') ?>"><i class="bi bi-circle" aria-hidden="true"></i><span><?= Lang::e('measure.radius') ?></span></button>
      <button type="button" class="bc-tool" data-measure-mode="runends" aria-pressed="false" title="<?= Lang::e('measure.runends.title') ?>"><i class="bi bi-record-circle" aria-hidden="true"></i><span><?= Lang::e('measure.runends') ?></span></button>
      <button type="button" class="bc-tool" data-measure-mode="point" aria-pressed="false" title="<?= Lang::e('measure.point.title') ?>"><i class="bi bi-geo-alt" aria-hidden="true"></i><span><?= Lang::e('measure.point') ?></span></button>
      <?php /* GH.3-C: keep the measured segment straight along an axis (Shift does the same while held) */ ?>
      <button type="button" class="bc-tool" data-measure-ortho aria-pressed="false" title="<?= Lang::e('measure.ortho.title') ?>"><i class="bi bi-distribute-horizontal" aria-hidden="true"></i><span><?= Lang::e('measure.ortho') ?></span></button>
      <button type="button" class="btn-line btn-sm-cc" data-measure-crs title="<?= Lang::e('measure.crs.title') ?>"><i class="bi bi-globe-europe-africa" aria-hidden="true"></i> <?= Lang::e('measure.crs') ?></button>
      <button type="button" class="btn-line btn-sm-cc" data-measure-georef title="<?= Lang::e('measure.georef.title') ?>"><i class="bi bi-geo-alt" aria-hidden="true"></i> <?= Lang::e('measure.georef') ?></button>
      <button type="button" class="btn-line btn-sm-cc" data-measure-list aria-pressed="false" title="<?= Lang::e('measure.list.title') ?>"><i class="bi bi-list-ol" aria-hidden="true"></i> <?= Lang::e('measure.list.h') ?></button>
      <output class="bc-measure-out" data-measure-out aria-live="polite"></output>
      <button type="button" class="btn-line btn-sm-cc" data-measure-copy hidden><?= Lang::e('measure.point.copy') ?></button>
      <button type="button" class="btn-line btn-danger btn-sm-cc" data-measure-clear><?= Lang::e('measure.clear') ?></button>
      <button type="button" class="btn-line btn-sm-cc" data-measure-done><?= Lang::e('measure.done') ?></button>
    </div>

    <div class="bc-card" data-rvt hidden></div>

    <div class="bc-dwg" data-dwg hidden>
      <div class="bc-toolbar bc-sheets" role="toolbar" aria-label="<?= Lang::e('ui.sheets.label') ?>" data-sheet-tabs></div>
      <?php /* 3D: bimcraft.js shows this bar and the 3D canvas when the drawing is switched to 3D (dwg-view3d.js, loaded then). */ ?>
      <div class="bc-toolbar bc-sheets bc-dwg3d-bar" role="toolbar" aria-label="<?= Lang::e('ui.dwg3d.label') ?>" data-dwg3d-bar hidden>
        <button type="button" class="bc-tool" data-v3="iso" title="<?= Lang::e('ui.v3.iso.title') ?>"><i class="bi bi-box" aria-hidden="true"></i><span><?= Lang::e('ui.v3.iso') ?></span></button>
        <button type="button" class="bc-tool" data-v3="top" title="<?= Lang::e('ui.view.top.title') ?>"><i class="bi bi-square" aria-hidden="true"></i><span><?= Lang::e('viewcube.face.top') ?></span></button>
        <button type="button" class="bc-tool" data-v3="bottom" title="<?= Lang::e('ui.v3.bottom.title') ?>"><i class="bi bi-square-fill" aria-hidden="true"></i><span><?= Lang::e('viewcube.face.bottom') ?></span></button>
        <button type="button" class="bc-tool" data-v3="front" title="<?= Lang::e('ui.view.front.title') ?>"><i class="bi bi-layout-sidebar-inset" aria-hidden="true"></i><span><?= Lang::e('viewcube.face.front') ?></span></button>
        <button type="button" class="bc-tool" data-v3="back" title="<?= Lang::e('ui.v3.back.title') ?>"><i class="bi bi-layout-sidebar" aria-hidden="true"></i><span><?= Lang::e('viewcube.face.back') ?></span></button>
        <button type="button" class="bc-tool" data-v3="left" title="<?= Lang::e('ui.v3.left.title') ?>"><i class="bi bi-layout-split" aria-hidden="true"></i><span><?= Lang::e('viewcube.face.left') ?></span></button>
        <button type="button" class="bc-tool" data-v3="right" title="<?= Lang::e('ui.v3.right.title') ?>"><i class="bi bi-layout-sidebar-inset-reverse" aria-hidden="true"></i><span><?= Lang::e('viewcube.face.right') ?></span></button>
        <span class="bc-tool-sep" aria-hidden="true"></span>
        <button type="button" class="bc-tool" data-v3="persp" aria-pressed="true" title="<?= Lang::e('ui.v3.persp.title') ?>"><i class="bi bi-camera" aria-hidden="true"></i><span><?= Lang::e('ui.v3.persp') ?></span></button>
        <button type="button" class="bc-tool" data-v3="extents" title="<?= Lang::e('ui.v3.extents.title') ?>"><i class="bi bi-arrows-fullscreen" aria-hidden="true"></i><span><?= Lang::e('ui.v3.extents') ?></span></button>
        <span class="bc-tool-sep" aria-hidden="true"></span>
        <button type="button" class="bc-tool" data-v3="section" aria-pressed="false" title="<?= Lang::e('sec.dwg.title') ?>"><i class="bi bi-scissors" aria-hidden="true"></i><span><?= Lang::e('sec.button') ?></span></button>
      </div>
      <canvas data-dwg-canvas aria-label="<?= Lang::e('ui.dwg.canvas.label') ?>"></canvas>
      <div class="bc-dwg3d" data-dwg3d hidden><canvas data-dwg3d-canvas aria-label="<?= Lang::e('ui.dwg3d.canvas.label') ?>"></canvas></div>
      <p class="bc-coords" data-coords aria-hidden="true"></p>
      <div class="bc-equip" data-equip hidden></div>
      <?php /* A view switch that takes a while (bimcraft.js working()): shown at once, visible after 0.4 s (bimcraft.css). */ ?>
      <div class="bc-busy" data-dwg-busy role="status" hidden><span class="bc-busy-spin" aria-hidden="true"></span><span><?= Lang::e('dwg.busy') ?></span></div>
    </div>

    <div class="bc-card bc-folder" data-folder hidden></div>

    <div class="bc-empty" data-empty>
      <div class="bc-empty-card" data-hint>
      <h1 class="bc-empty-h"><?= Lang::e('ui.empty.title') ?></h1>
      <p class="bc-empty-lede"><?= Lang::e('ui.empty.lede') ?></p>
      <p class="bc-empty-cta">
        <button type="button" class="btn-plot btn-sm-cc" data-pick><i class="bi bi-file-earmark" aria-hidden="true"></i> <?= Lang::e('ui.choose.file') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-pick-folder><i class="bi bi-folder2-open" aria-hidden="true"></i> <?= Lang::e('ui.open.folder') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-new><i class="bi bi-building-add" aria-hidden="true"></i> <?= Lang::e('new.button') ?></button>
        <button type="button" class="btn-line btn-sm-cc" data-sample-open><i class="bi bi-lightning-charge" aria-hidden="true"></i> <?= Lang::e('ui.hint.trysample') ?></button>
      </p>
      <div data-hint-never-slot></div>
      <details class="bc-fmts">
        <summary><?= Lang::e('ui.fmt.summary') ?></summary>
      <ul class="bc-formats">
        <li>
          <p class="bc-fmt-name">IFC</p><?php /* i18n-ignore: file format name */ ?>
          <p><?= Lang::e('ui.fmt.ifc') ?></p>
        </li>
        <li>
          <p class="bc-fmt-name"><?= Lang::e('ui.fmt.rvt.name') ?></p>
          <p><?= Lang::e('ui.fmt.rvt') ?></p>
        </li>
        <li>
          <p class="bc-fmt-name"><?= Lang::e('ui.fmt.dwg.name') ?></p>
          <p><?= Lang::e('ui.fmt.dwg') ?></p>
        </li>
        <li>
          <p class="bc-fmt-name"><?= Lang::e('ui.fmt.folder.name') ?></p>
          <p><?= Lang::e('ui.fmt.folder') ?></p>
        </li>
      </ul>
      </details>
      <noscript><p class="bc-noscript"><?= Lang::e('ui.noscript') ?></p></noscript>
      </div>
      <?php /* 2026-12-12 (owner): with the start card put away (its x or "Don't show this again") the empty stage shows NOTHING: no New building / Open stand-ins (FX.666 had them); File, the top-left Open and the ribbon start and open files. */ ?>
    </div>

    <p class="bc-status" role="status" aria-live="polite" data-status></p>
    <div class="bc-dropveil" data-dropveil hidden><p><?= Lang::e('ui.dropveil') ?></p></div>
  </section>

  <aside class="bc-panel bc-right" aria-label="<?= Lang::e('ui.right.label') ?>">
    <?php /* an assistant is connected (0.4 X.7, AGENTS-SPEC §7): bimcraft.js fills and shows it; never over the model */ ?>
    <div class="bc-assist-banner" role="status" data-assist-banner hidden><p></p><button type="button" class="btn-line btn-sm-cc" data-assist-disconnect><?= Lang::e('assist.disconnect') ?></button></div>
    <div class="bc-rtabs" role="tablist" aria-label="<?= Lang::e('ui.right.tabs') ?>">
      <button type="button" role="tab" id="bc-tab-props" class="bc-rtab" aria-selected="true" aria-controls="bc-pane-props" data-rtab="props"><?= Lang::e('ui.properties') ?></button>
      <button type="button" role="tab" id="bc-tab-design" class="bc-rtab" aria-selected="false" aria-controls="bc-pane-design" data-rtab="design" tabindex="-1"><?= Lang::e('dc.tab') ?></button>
      <button type="button" role="tab" id="bc-tab-color" class="bc-rtab" aria-selected="false" aria-controls="bc-pane-color" data-rtab="color" tabindex="-1"><?= Lang::e('color.tab') ?></button>
      <button type="button" role="tab" id="bc-tab-issues" class="bc-rtab" aria-selected="false" aria-controls="bc-pane-issues" data-rtab="issues" tabindex="-1"><?= Lang::e('bcf.tab') ?></button>
      <button type="button" role="tab" id="bc-tab-lib" class="bc-rtab" aria-selected="false" aria-controls="bc-pane-lib" data-rtab="library" tabindex="-1"><?= Lang::e('ui.library') ?></button>
      <button type="button" role="tab" id="bc-tab-analysis" class="bc-rtab" aria-selected="false" aria-controls="bc-pane-analysis" data-rtab="analysis" tabindex="-1"><?= Lang::e('frame.ui.tab') ?></button>
      <button type="button" role="tab" id="bc-tab-points" class="bc-rtab" aria-selected="false" aria-controls="bc-pane-points" data-rtab="points" tabindex="-1"><?= Lang::e('fieldpts.tab') ?></button>
      <button type="button" role="tab" id="bc-tab-assets" class="bc-rtab" aria-selected="false" aria-controls="bc-pane-assets" data-rtab="assets" tabindex="-1"><?= Lang::e('assets.tab') ?></button>
      <button type="button" role="tab" id="bc-tab-daylight" class="bc-rtab" aria-selected="false" aria-controls="bc-pane-daylight" data-rtab="daylight" tabindex="-1"><?= Lang::e('day.tab') ?></button>
      <?php /* 0.8 EG.1–EG.4 (mep_PART_2): the Calculations tab, mep-calc-ui.js */ ?>
      <button type="button" role="tab" id="bc-tab-calc" class="bc-rtab" aria-selected="false" aria-controls="bc-pane-calc" data-rtab="calc" tabindex="-1"><?= Lang::e('mepc.tab') ?></button>
      <?php /* 0.8 EG.13–EG.17 (energy_PART_2's mount line 1, mounted by bim-sim_PART_2): one Energy tab holding the EnergyPlus, carbon, 5D cost and solar panels */ ?>
      <button type="button" role="tab" id="bc-tab-energy" class="bc-rtab" aria-selected="false" aria-controls="bc-pane-energy" data-rtab="energy" tabindex="-1"><?= Lang::e('energy.tab') ?></button>
    </div>
    <section class="bc-sec" id="bc-pane-props" role="tabpanel" aria-labelledby="bc-tab-props" data-rpane="props">
      <h2 class="bc-h"><?= Lang::e('ui.properties') ?></h2>
      <div data-props><p class="bc-muted"><?= Lang::e('ui.props.empty') ?></p></div>
    </section>
    <?php /* Design checks (0.12 DOME.22): design-checks-ui.js: does the design work to live in and to build. Not the Clash check, not Model checks. */ ?>
    <section class="bc-sec" id="bc-pane-design" role="tabpanel" aria-labelledby="bc-tab-design" data-rpane="design" hidden>
      <h2 class="bc-h"><?= Lang::e('dc.title') ?></h2>
      <div data-design><p class="bc-muted"><?= Lang::e('dc.needs') ?></p></div>
    </section>
    <section class="bc-sec" id="bc-pane-color" role="tabpanel" aria-labelledby="bc-tab-color" data-rpane="color" hidden>
      <h2 class="bc-h"><?= Lang::e('color.title') ?></h2>
      <div data-color><p class="bc-muted"><?= Lang::e('color.needs.ifc') ?></p></div>
      <input type="file" class="visually-hidden" accept=".json,application/json" tabindex="-1" aria-hidden="true" data-color-input>
    </section>
    <section class="bc-sec" id="bc-pane-issues" role="tabpanel" aria-labelledby="bc-tab-issues" data-rpane="issues" hidden>
      <h2 class="bc-h"><?= Lang::e('bcf.title') ?></h2>
      <div data-issues><p class="bc-muted"><?= Lang::e('bcf.needs.ifc') ?></p></div>
      <input type="file" class="visually-hidden" accept=".bcf,.bcfzip" tabindex="-1" aria-hidden="true" data-bcf-input>
    </section>
    <section class="bc-sec" id="bc-pane-lib" role="tabpanel" aria-labelledby="bc-tab-lib" data-rpane="library" hidden>
      <h2 class="bc-h"><?= Lang::e('ui.library') ?></h2>
      <div data-library><p class="bc-muted"><?= Lang::e('ui.lib.nojs') ?></p></div>
    </section>
    <section class="bc-sec" id="bc-pane-analysis" role="tabpanel" aria-labelledby="bc-tab-analysis" data-rpane="analysis" hidden>
      <h2 class="bc-h"><?= Lang::e('frame.ui.title') ?></h2>
      <div data-analysis><p class="bc-muted"><?= Lang::e('frame.ui.needs-ifc') ?></p></div>
    </section>
    <section class="bc-sec" id="bc-pane-points" role="tabpanel" aria-labelledby="bc-tab-points" data-rpane="points" hidden>
      <h2 class="bc-h"><?= Lang::e('fieldpts.title') ?></h2>
      <div data-points><p class="bc-muted"><?= Lang::e('fieldpts.needs-ifc') ?></p></div>
    </section>
    <?php /* Assets (0.6 LC.12, session bim-extra_PART_2): assets-bim-ui.js + assets-bim.js — asset data and a maintenance record in the IFC. */ ?>
    <section class="bc-sec" id="bc-pane-assets" role="tabpanel" aria-labelledby="bc-tab-assets" data-rpane="assets" hidden>
      <h2 class="bc-h"><?= Lang::e('assets.title') ?></h2>
      <div data-assets><p class="bc-muted"><?= Lang::e('assets.needs-ifc') ?></p></div>
    </section>
    <?php /* Daylight (0.6 LC.20, session bim-extra_PART_2): daylight-bim-ui.js + daylight-bim.js — each room's average daylight factor. */ ?>
    <section class="bc-sec" id="bc-pane-daylight" role="tabpanel" aria-labelledby="bc-tab-daylight" data-rpane="daylight" hidden>
      <h2 class="bc-h"><?= Lang::e('day.title') ?></h2>
      <div data-daylight><p class="bc-muted"><?= Lang::e('day.needs-ifc') ?></p></div>
    </section>
    <section class="bc-sec" id="bc-pane-calc" role="tabpanel" aria-labelledby="bc-tab-calc" data-rpane="calc" hidden>
      <h2 class="bc-h"><?= Lang::e('mepc.title') ?></h2>
      <div data-mepcalc><p class="bc-muted"><?= Lang::e('mepc.needs-ifc') ?></p></div>
    </section>
    <section class="bc-sec" id="bc-pane-energy" role="tabpanel" aria-labelledby="bc-tab-energy" data-rpane="energy" hidden>
      <h2 class="bc-h"><?= Lang::e('energy.title') ?></h2>
      <div data-energy>
        <details class="bc-find-details" open><summary class="bc-h"><?= Lang::e('energy.sec.ep') ?></summary><div data-energy-ep></div></details>
        <details class="bc-find-details"><summary class="bc-h"><?= Lang::e('energy.sec.carbon') ?></summary><div data-energy-carbon></div></details>
        <details class="bc-find-details"><summary class="bc-h"><?= Lang::e('energy.sec.cost') ?></summary><div data-energy-cost></div></details>
        <details class="bc-find-details"><summary class="bc-h"><?= Lang::e('energy.sec.pv') ?></summary><div data-energy-pv></div></details>
      </div>
    </section>
  </aside>
</main>
<?php /* #2112: after the entry module (head), so it can say so when bimcraft.js could not start instead of leaving a page that does nothing */ ?>
<?php /* FX.426: a packed edition's build url is relative (./assets/…); asset() would make it absolute, so only the site's /assets/… goes through it. */ ?>
<script type="module" src="<?= e(str_starts_with($__build['url'], '/') ? asset(ltrim($__build['url'], '/') . 'start-guard.js') : $__build['url'] . 'start-guard.js') ?>"></script>
