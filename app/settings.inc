<?php
// SPDX-License-Identifier: Apache-2.0
/**
 * settings.inc — BimCraft's own panel of the Settings dialog (core/components/app-settings.inc includes it, as the
 * "BimCraft" tab). bimcraft.js reads and stores the fields (localStorage bimcraft.settings), shows the stored values
 * each time the dialog opens, and resets them on "cc-settings-reset".
 *   bcSpaces  show rooms and spaces (IfcSpace) when a model opens            default off
 *   bcEdges   edges when a model opens: on / small models only / off          default on
 *   bcView    the view a model opens in: Fit / Top / Front / Side            default Fit
 *   Snapping (0.12.2 FX.718): [data-snap-settings], snap-settings-ui.js (localStorage bimcraft.snap; the Studio's defaults cc-snap-studio, Global tab)
 *   bcSnap    wall snap is on when placing or pasting a library item starts   default off
 *   bcPanelFocus  opening a panel section closes the others; a lock keeps one open (0.9 FX.55)   default off
 *   bcCorner  the corner indicator in the 3D views: view cube / axis icon / none   default view cube
 *   bcBoxMargin  room left round the pick by "Section box round the pick", in mm (0.5 WL.2)   default 300
 *   bcGeoCrs  the system Measure › Location gives latitude and longitude in (0.5 WL.4): WGS 84, the file's own datum, or
 *             one of a few common geographic systems (EPSG codes); 0.8 D8.9: "Choose another system…" adds any EPSG system,
 *             UTM zone or one of the person's own as one more option                         default WGS 84
 *   bcWheel2d  the mouse wheel in 2D views: auto (a trackpad swipe pans) / zoom (always zoom at the pointer; m-2739)   default auto
 *   bcPlanDrag  with Select, a left drag on empty plan: pan / window or crossing pick (m-1711)   default pan
 *   bcSpelling  Check spelling as I type: the browser's underlines in boxes for words (MW.404; spelling.js, localStorage bimcraft.spelling)   default on
 *   bcSelbar  Show the edit bar beside the selection (MW.1077; selbar.js, localStorage bimcraft.selbar)   default on
 *   (MW.1618: "3D graphics: Drawn with" is added by safe-gfx.js settingsSwitch; its own keys bimcraft.safeGraphics*)
 *   bcSkipTiny  while the 3D view moves, leave out repeated parts smaller than 4 or 8 pixels, or none (MW.963)   default off
 *   bcIfcx    IFC5 alpha (IFCX) lab option: Open .ifcx and Export (0.9 SU.882)   default off
 *   bcIdsEmbed  Check against IDS: also keep the IDS text inside the IFC (0.7.1 71.25; off: only a reference, the text stays in this browser)
 *   bcAuthor  your name on BCF issues (localStorage bimcraft.author; 0.5 SI.9): signed in, [data-bc-author-account] says
 *             "From your account (<name>)" with "Use another name"; a typed name wins until cleared; not reset
 *   bcAssist, bcAssistRead, bcAssistEdit   AI assistants and scripts (0.4 X.7, AGENTS-SPEC §7): on/off, then which groups
 *             (read on, edit off when first turned on); the Activity list is filled by bimcraft.js        default off
 *   Menus, keys and mouse (0.5 track IP): the shell prints that fieldset first (app-settings.inc, manifest "input") and
 *             assets/js/app-input-ui.js fills it (localStorage bimcraft.input — not reset by "cc-settings-reset")
 *   Working style (0.9 D8.12): presets "Each view its own" / "Shared annotations and pen tables" over four defaults (work-style-ui.js)
 * The dialog is wider, in two columns: the shell's own since IP.6 (app-shell.css .shell-settings-wide).
 */
?>
<?php /* 0.9 D8.12 (bim-views-09): the working style — a preset of D8.12-A…D's defaults, each still changeable (work-style.js, work-style-ui.js).
   Names describe the way of working, never a product. Stored in localStorage bimcraft.workstyle; not reset by "cc-settings-reset" (as the layout). */ ?>
<fieldset data-sec-group="model" data-sec-group-label="<?= Lang::e('set.group.model') ?>" class="shell-set bc-set-wide" data-bc-workstyle-set>
  <legend><?= Lang::e('ws9.legend') ?></legend>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('ws9.preset') ?>">
    <label><input type="radio" name="bcWorkStyle" value="own" data-ws9-preset="own"> <i class="bi bi-files" aria-hidden="true"></i> <?= Lang::e('ws9.own') ?></label>
    <label><input type="radio" name="bcWorkStyle" value="shared" data-ws9-preset="shared"> <i class="bi bi-link-45deg" aria-hidden="true"></i> <?= Lang::e('ws9.shared') ?></label>
    <label><input type="radio" name="bcWorkStyle" value="custom" data-ws9-preset="custom" disabled> <i class="bi bi-sliders" aria-hidden="true"></i> <?= Lang::e('ws9.custom') ?></label>
  </div>
  <p class="shell-hint-text" data-ws9-hint></p>
  <div class="shell-row"><label for="bc-ws9-dup"><?= Lang::e('ws9.dup') ?></label>
    <select id="bc-ws9-dup" class="select-cc" data-ws9="dup"><option value="own"><?= Lang::e('ws9.dup.own') ?></option><option value="linked"><?= Lang::e('ws9.dup.linked') ?></option></select></div>
  <div class="shell-row"><label for="bc-ws9-print"><?= Lang::e('ws9.print') ?></label>
    <select id="bc-ws9-print" class="select-cc" data-ws9="print"><option value="shown"><?= Lang::e('ws9.print.shown') ?></option><option value="table"><?= Lang::e('ws9.print.table') ?></option></select></div>
  <div class="shell-row"><label for="bc-ws9-count"><?= Lang::e('ws9.count') ?></label>
    <select id="bc-ws9-count" class="select-cc" data-ws9="count"><option value="reported"><?= Lang::e('ws9.count.reported') ?></option><option value="drawn"><?= Lang::e('ws9.count.drawn') ?></option></select></div>
  <div class="shell-row"><label for="bc-ws9-start"><?= Lang::e('ws9.start') ?></label>
    <select id="bc-ws9-start" class="select-cc" data-ws9="start"><option value="blank"><?= Lang::e('ws9.start.blank') ?></option><option value="template"><?= Lang::e('ws9.start.template') ?></option></select></div>
  <p class="shell-hint-text"><?= Lang::e('ws9.note') ?></p>
</fieldset>
<?php /* the welcome card's question, changeable here (how-work.js). This browser keeps it as bimcraft.howwork. */ ?>
<fieldset data-sec-group="model" class="shell-set" data-bc-howwork-set>
  <legend><?= Lang::e('set.howwork.legend') ?></legend>
  <div class="shell-row"><label for="bc-howwork"><?= Lang::e('set.howwork.label') ?></label>
    <select id="bc-howwork" name="bcHowWork" class="select-cc"><option value=""><?= Lang::e('set.howwork.none') ?></option><option value="assistant"><?= Lang::e('howwork.assistant') ?></option><option value="model"><?= Lang::e('howwork.model') ?></option><option value="simple"><?= Lang::e('howwork.simple') ?></option><option value="drafting"><?= Lang::e('howwork.drafting') ?></option></select></div>
  <p class="shell-hint-text" data-bc-howwork-what></p>
  <p class="shell-hint-text"><?= Lang::e('set.howwork.hint') ?></p>
  <div class="shell-btns"><button type="button" class="btn-line btn-sm-cc" data-bc-howwork-ask><?= Lang::e('set.howwork.ask') ?></button></div>
</fieldset>
<?php /* 0.9 walls-09: the wall tool's open decisions D2 and D3, as settings (wall-tools-ui.js; localStorage bimcraft.walls, per viewer) */ ?>
<fieldset data-sec-group="model" class="shell-set" data-walls-settings>
  <legend><?= Lang::e('walls.set.legend') ?></legend>
  <p class="shell-hint-text" id="bc-set-wsplit-label"><strong><?= Lang::e('walls.set.split') ?></strong></p>
  <div class="shell-seg" role="radiogroup" aria-labelledby="bc-set-wsplit-label">
    <label><input type="radio" name="bcWallSplit" value="joined"> <?= Lang::e('walls.set.split.joined') ?></label>
    <label><input type="radio" name="bcWallSplit" value="free"> <?= Lang::e('walls.set.split.free') ?></label>
  </div>
  <p class="shell-hint-text" id="bc-set-wfrom-label"><strong><?= Lang::e('walls.from') ?></strong></p>
  <div class="shell-seg" role="radiogroup" aria-labelledby="bc-set-wfrom-label">
    <label><input type="radio" name="bcWallFrom" value="center"> <?= Lang::e('model.from.center') ?></label>
    <label><input type="radio" name="bcWallFrom" value="inside"> <?= Lang::e('model.from.inside') ?></label>
    <label><input type="radio" name="bcWallFrom" value="outside"> <?= Lang::e('model.from.outside') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('walls.set.hint') ?></p>
  <?php /* 0.14 (#2595): wall dimensions on the plan: the picked wall's own (default) or every wall's (wall-tools-ui.js; same localStorage record, `dims`) */ ?>
  <p class="shell-hint-text" id="bc-set-wdims-label"><strong><?= Lang::e('walls.set.dims') ?></strong></p>
  <div class="shell-seg" role="radiogroup" aria-labelledby="bc-set-wdims-label">
    <label><input type="radio" name="bcWallDims" value="selected"> <?= Lang::e('walls.set.dims.sel') ?></label>
    <label><input type="radio" name="bcWallDims" value="all"> <?= Lang::e('walls.set.dims.all') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('walls.set.dims.hint') ?></p>
  <?php /* 0.9 WT.5 (walls-join-10): layer priority at junctions on the plan (wall-joinstyle-ui.js; same localStorage record, `prio`) */ ?>
  <label class="shell-check"><input type="checkbox" name="bcWallPrio" checked> <?= Lang::e('walls.set.prio') ?></label>
  <p class="shell-hint-text"><?= Lang::e('walls.set.prio.hint') ?></p>
  <?php /* 0.10 BK.16 (bk-typeswap-10): the type's LOD tag as a column of the Walls by type schedule (wall-typeswap-ui.js; same localStorage record, `lodcol`) */ ?>
  <label class="shell-check"><input type="checkbox" name="bcWallLodCol"> <?= Lang::e('typeswap.set.lodcol') ?></label>
  <p class="shell-hint-text"><?= Lang::e('typeswap.set.lodcol.hint') ?></p>
  <?php /* 0.10 BK.15 (bk-r3-types-10): sketch-stage walls (type tagged LOD 100 or 200) as one hatched band (element-types-ui.js; same localStorage record, `lodsketch`) */ ?>
  <label class="shell-check"><input type="checkbox" name="bcWallLodSketch" checked> <?= Lang::e('eltype.set.sketch') ?></label>
  <p class="shell-hint-text"><?= Lang::e('eltype.set.sketch.hint') ?></p>
</fieldset>
<?php /* FX.1078 (mep/system-fit.js; localStorage bimcraft.mep): only like joins like for pipes and ducts */ ?>
<fieldset data-sec-group="model" class="shell-set" data-mep-settings>
  <legend><?= Lang::e('mep.fit.set.legend') ?></legend>
  <label class="shell-check"><input type="checkbox" data-mep-joinany> <?= Lang::e('mep.fit.setting') ?></label>
  <p class="shell-hint-text"><?= Lang::e('mep.fit.setting.hint') ?></p>
</fieldset>
<?php /* 0.12.2 FX.718 (snap-settings-ui.js; localStorage bimcraft.snap, and the Studio's cc-snap-studio): what the pointer snaps to in the plan, one list for every tool */ ?>
<fieldset data-sec-group="model" class="shell-set bc-set-wide" data-snap-settings>
  <legend><?= Lang::e('snap.set.legend') ?></legend>
  <p class="shell-hint-text"><?= Lang::e('snap.set.lede') ?></p>
  <label class="shell-check"><input type="checkbox" data-snap-obj> <?= Lang::e('snap.obj') ?></label>
  <p class="shell-hint-text"><?= Lang::e('snap.obj.hint') ?></p>
  <label class="shell-check"><input type="checkbox" data-snap-steps> <?= Lang::e('snap.steps') ?></label>
  <p class="shell-hint-text"><?= Lang::e('snap.steps.hint') ?></p>
  <label class="shell-check"><input type="checkbox" data-snap-ortho> <?= Lang::e('snap.ortho') ?></label>
  <p class="shell-hint-text"><?= Lang::e('snap.ortho.hint') ?></p>
  <label class="shell-check"><input type="checkbox" data-snap-labels> <?= Lang::e('snap.labels') ?></label>
  <p class="shell-hint-text"><?= Lang::e('snap.labels.hint') ?></p>
  <div class="shell-row"><label for="bc-snap-angle"><?= Lang::e('snap.angle') ?></label>
    <select id="bc-snap-angle" class="select-cc" data-snap-angle><option value="studio"></option><?php foreach ([0, 5, 10, 15, 22.5, 30, 45, 90] as $__a): ?><option value="<?= $__a ?>"><?= $__a > 0 ? $__a . '°' : Lang::e('snap.set.off') ?></option><?php endforeach; ?><option value="custom"><?= Lang::e('snap.set.custom') ?></option></select>
    <input type="text" class="bc-input" size="6" data-snap-angle-custom hidden aria-label="<?= Lang::e('snap.angle.custom') ?>"></div>
  <p class="shell-hint-text"><?= Lang::e('snap.angle.hint') ?></p>
  <div class="shell-row"><label for="bc-snap-length"><?= Lang::e('snap.length') ?></label>
    <select id="bc-snap-length" class="select-cc" data-snap-length><option value="auto"><?= Lang::e('snap.length.auto') ?></option><option value="off"><?= Lang::e('snap.set.off') ?></option><option value="custom"><?= Lang::e('snap.length.custom') ?></option></select>
    <input type="text" class="bc-input" size="10" data-snap-length-custom hidden aria-label="<?= Lang::e('snap.length.field') ?>"></div>
  <p class="shell-hint-text"><?= Lang::e('snap.length.hint') ?></p>
  <div class="shell-row"><label for="bc-snap-reach"><?= Lang::e('snap.reach') ?></label>
    <input id="bc-snap-reach" type="text" class="bc-input" size="10" data-snap-reach></div>
  <p class="shell-hint-text"><?= Lang::e('snap.reach.hint') ?></p>
  <div class="shell-row"><label for="bc-snap-track"><?= Lang::e('snap.track') ?></label>
    <select id="bc-snap-track" class="select-cc" data-snap-track><option value="studio"></option><option value="on"><?= Lang::e('snap.set.on') ?></option><option value="off"><?= Lang::e('snap.set.off') ?></option></select></div>
  <p class="shell-hint-text"><?= Lang::e('snap.track.hint') ?></p>
  <p class="shell-hint-text"><strong><?= Lang::e('snap.set.kinds') ?></strong></p>
  <?php foreach (['end', 'mid', 'centre', 'int', 'perp', 'on', 'edge', 'grid', 'scanface', 'cloud'] as $__k): ?>
  <div class="shell-row"><label for="bc-snap-k-<?= $__k ?>"><?= Lang::e('snap.kind.' . $__k) ?></label>
    <select id="bc-snap-k-<?= $__k ?>" class="select-cc" data-snap-kind="<?= $__k ?>"><option value="studio"></option><option value="on"><?= Lang::e('snap.set.on') ?></option><option value="off"><?= Lang::e('snap.set.off') ?></option></select></div>
  <p class="shell-hint-text"><?= Lang::e('snap.kind.' . $__k . '.hint') ?></p>
  <?php endforeach; ?>
</fieldset>
<fieldset data-sec-group="model" class="shell-set">
  <legend><?= Lang::e('set.snap.legend') ?></legend>
  <label class="shell-check"><input type="checkbox" name="bcSnap"> <?= Lang::e('set.snap') ?></label>
  <p class="shell-hint-text"><?= Lang::e('set.snap.hint') ?></p>
</fieldset>
<?php /* MW.651: how far one press of an arrow key moves what is picked (nudge-ui.js; localStorage bimcraft.nudge) */ ?>
<fieldset data-sec-group="model" class="shell-set" data-nudge-settings>
  <legend><?= Lang::e('set.nudge.legend') ?></legend>
  <div class="shell-row"><label for="bc-set-nudge"><?= Lang::e('set.nudge.step') ?></label>
    <input id="bc-set-nudge" type="text" class="bc-input" size="10" data-nudge-step></div>
  <p class="shell-hint-text"><?= Lang::e('set.nudge.hint') ?></p>
</fieldset>
<?php /* m-1711 (owner 2026-11-29): what a left drag on empty space does in the plan with Select; bimcraft.js stores it (planDrag) */ ?>
<fieldset data-sec-group="model" class="shell-set">
  <legend><?= Lang::e('set.plandrag') ?></legend>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('set.plandrag') ?>">
    <label><input type="radio" name="bcPlanDrag" value="pan"> <i class="bi bi-arrows-move" aria-hidden="true"></i> <?= Lang::e('set.plandrag.pan') ?></label>
    <label><input type="radio" name="bcPlanDrag" value="select"> <i class="bi bi-bounding-box" aria-hidden="true"></i> <?= Lang::e('set.plandrag.select') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('set.plandrag.hint') ?></p>
</fieldset>
<?php /* m-2739 (Ivo, 2026-12-12): a mouse whose wheel scrolls smoothly looks like a trackpad and pans; this makes the wheel zoom like CadCraft */ ?>
<fieldset data-sec-group="model" class="shell-set">
  <legend><?= Lang::e('set.wheel2d') ?></legend>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('set.wheel2d') ?>">
    <label><input type="radio" name="bcWheel2d" value="auto"> <i class="bi bi-magic" aria-hidden="true"></i> <?= Lang::e('set.wheel2d.auto') ?></label>
    <label><input type="radio" name="bcWheel2d" value="zoom"> <i class="bi bi-zoom-in" aria-hidden="true"></i> <?= Lang::e('set.wheel2d.zoom') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('set.wheel2d.hint') ?></p>
</fieldset>
<?php /* MW.404: the spelling switch lives in spelling.js (localStorage bimcraft.spelling, on to start); bimcraft.js wires the change */ ?>
<fieldset data-sec-group="model" class="shell-set" data-bc-spell-settings>
  <legend><?= Lang::e('set.spell.legend') ?></legend>
  <label class="shell-check"><input type="checkbox" name="bcSpelling" aria-describedby="bc-set-spell-hint"> <?= Lang::e('set.spell') ?></label>
  <p class="shell-hint-text" id="bc-set-spell-hint"><?= Lang::e('set.spell.hint') ?></p>
  <label class="shell-check"><input type="checkbox" name="bcSelbar" aria-describedby="bc-set-selbar-hint"> <?= Lang::e('set.selbar') ?></label>
  <p class="shell-hint-text" id="bc-set-selbar-hint"><?= Lang::e('set.selbar.hint') ?></p>
</fieldset>
<?php /* MW.1463: an outside service, off to start (classify/dictionary-client.js; localStorage bimcraft.dictionary) */ ?>
<fieldset data-sec-group="model" class="shell-set">
  <legend><?= Lang::e('set.dictionary.legend') ?></legend>
  <label class="shell-check"><input type="checkbox" name="bcDictionary" aria-describedby="bc-set-dictionary-hint"> <?= Lang::e('set.dictionary') ?></label>
  <p class="shell-hint-text" id="bc-set-dictionary-hint"><?= Lang::e('set.dictionary.hint') ?></p>
</fieldset>
<fieldset data-sec-group="views" data-sec-group-label="<?= Lang::e('set.group.views') ?>" class="shell-set">
  <legend><?= Lang::e('set.view') ?></legend>
  <div class="shell-seg bc-set-seg4" role="radiogroup" aria-label="<?= Lang::e('set.view') ?>">
    <label><input type="radio" name="bcView" value="iso"> <i class="bi bi-box" aria-hidden="true"></i> <?= Lang::e('ui.view.fit') ?></label>
    <label><input type="radio" name="bcView" value="top"> <i class="bi bi-square" aria-hidden="true"></i> <?= Lang::e('viewcube.face.top') ?></label>
    <label><input type="radio" name="bcView" value="front"> <i class="bi bi-layout-sidebar-inset" aria-hidden="true"></i> <?= Lang::e('viewcube.face.front') ?></label>
    <label><input type="radio" name="bcView" value="side"> <i class="bi bi-layout-sidebar-inset-reverse" aria-hidden="true"></i> <?= Lang::e('ui.view.side') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('set.view.hint') ?></p>
  <p class="shell-hint-text" id="bc-set-turned-label"><strong><?= Lang::e('set.turned') ?></strong></p>
  <div class="shell-seg" role="radiogroup" aria-labelledby="bc-set-turned-label">
    <label><input type="radio" name="bcTurned" value="square"> <i class="bi bi-bounding-box-circles" aria-hidden="true"></i> <?= Lang::e('set.turned.square') ?></label>
    <label><input type="radio" name="bcTurned" value="placed"> <i class="bi bi-compass" aria-hidden="true"></i> <?= Lang::e('set.turned.placed') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('set.turned.hint') ?></p>
</fieldset>
<fieldset data-sec-group="views" class="shell-set">
  <legend><?= Lang::e('set.corner') ?></legend>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('set.corner') ?>">
    <label><input type="radio" name="bcCorner" value="cube"> <i class="bi bi-box" aria-hidden="true"></i> <?= Lang::e('viewcube.group') ?></label>
    <label><input type="radio" name="bcCorner" value="axes"> <i class="bi bi-arrows-move" aria-hidden="true"></i> <?= Lang::e('set.corner.axes') ?></label>
    <label><input type="radio" name="bcCorner" value="none"> <i class="bi bi-slash-circle" aria-hidden="true"></i> <?= Lang::e('checks.none') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('set.corner.hint') ?></p>
</fieldset>
<fieldset data-sec-group="views" class="shell-set">
  <legend><?= Lang::e('set.box.legend') ?></legend>
  <div class="shell-row">
    <label for="bc-set-box-margin"><?= Lang::e('set.box.margin') ?></label>
    <span class="bc-set-margin"><input type="number" id="bc-set-box-margin" class="bc-input" name="bcBoxMargin" min="0" max="5000" step="50" inputmode="numeric"> <?= Lang::e('set.box.mm') ?></span>
  </div>
  <p class="shell-hint-text"><?= Lang::e('set.box.hint') ?></p>
</fieldset>
<?php /* MW.963: small repeated parts left out while the 3D view moves (view-motion.js) */ ?>
<fieldset data-sec-group="views" class="shell-set" data-bc-skip-tiny-settings>
  <legend title="<?= Lang::e('set.skiptiny.keys') ?>"><?= Lang::e('set.skiptiny.legend') ?></legend>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('set.skiptiny.legend') ?>">
    <label><input type="radio" name="bcSkipTiny" value="0"> <?= Lang::e('set.skiptiny.off') ?></label>
    <label><input type="radio" name="bcSkipTiny" value="4"> <?= Lang::e('set.skiptiny.4') ?></label>
    <label><input type="radio" name="bcSkipTiny" value="8"> <?= Lang::e('set.skiptiny.8') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('set.skiptiny.hint') ?></p>
</fieldset>
<fieldset data-sec-group="views" class="shell-set">
  <legend><?= Lang::e('set.panelfocus.legend') ?></legend>
  <label class="shell-check"><input type="checkbox" name="bcPanelFocus"> <?= Lang::e('set.panelfocus') ?></label>
  <p class="shell-hint-text"><?= Lang::e('set.panelfocus.hint') ?></p>
</fieldset>
<fieldset data-sec-group="views" class="shell-set">
  <legend><?= Lang::e('set.geo.legend') ?></legend>
  <div class="shell-row">
    <label for="bc-set-geo-crs"><?= Lang::e('set.geo.crs') ?></label>
    <select id="bc-set-geo-crs" class="select-cc" name="bcGeoCrs">
      <option value="4326"><?= Lang::e('set.geo.wgs84') ?></option>
      <option value="file"><?= Lang::e('set.geo.file') ?></option>
      <?php /* i18n-ignore-start: names of geodetic systems, as EPSG writes them */ ?>
      <option value="4258">ETRS89 (EPSG:4258)</option>
      <option value="4269">NAD83 (EPSG:4269)</option>
      <option value="4283">GDA94 (EPSG:4283)</option>
      <option value="7844">GDA2020 (EPSG:7844)</option>
      <option value="4167">NZGD2000 (EPSG:4167)</option>
      <option value="6668">JGD2011 (EPSG:6668)</option>
      <option value="4490">CGCS2000 (EPSG:4490)</option>
      <?php /* i18n-ignore-end */ ?>
    </select>
    <button type="button" class="btn-line btn-sm-cc" data-bc-geo-more><?= Lang::e('set.geo.more') ?></button>
  </div>
  <p class="shell-hint-text"><?= Lang::e('set.geo.hint') ?></p>
</fieldset>
<?php /* 0.7 CU.1 (session compute): what this machine can render with; compute-bim.js fills it from compute/probe.js */ ?>
<fieldset data-sec-group="views" class="shell-set" data-compute-set>
  <legend><?= Lang::e('compute.set.title') ?></legend>
  <p class="shell-hint-text"><strong><?= Lang::e('compute.card.title') ?></strong><br><?= Lang::e('compute.card.lede') ?></p>
  <div data-compute-card><p class="shell-hint-text"><?= Lang::e('compute.card.wait') ?></p></div>
  <?php /* 0.7 CU.7: other computers on the network — filled only inside CadCraft Studio, which can find them (lan-ui.js) */ ?>
  <div data-compute-lan hidden></div>
</fieldset>
<fieldset data-sec-group="files" data-sec-group-label="<?= Lang::e('set.group.files') ?>" class="shell-set" data-bc-settings>
  <legend><?= Lang::e('set.open.legend') ?></legend>
  <label class="shell-check"><input type="checkbox" name="bcSpaces"> <?= Lang::e('ui.spaces.title') ?></label>
  <p class="shell-hint-text"><?= Lang::e('set.spaces.hint') ?></p>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('set.edges.label') ?>">
    <label><input type="radio" name="bcEdges" value="on"> <i class="bi bi-bounding-box" aria-hidden="true"></i> <?= Lang::e('set.edges.on') ?></label>
    <label><input type="radio" name="bcEdges" value="small"> <i class="bi bi-speedometer2" aria-hidden="true"></i> <?= Lang::e('set.edges.small') ?></label>
    <label><input type="radio" name="bcEdges" value="off"> <i class="bi bi-square" aria-hidden="true"></i> <?= Lang::e('set.edges.off') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('set.edges.hint') ?></p>
  <label class="shell-check"><input type="checkbox" name="bcOfferAdopt"> <?= Lang::e('adopt.offer.setting.all') ?></label>
  <p class="shell-hint-text"><?= Lang::e('adopt.offer.setting.hint') ?></p>
</fieldset>
<fieldset data-sec-group="files" class="shell-set">
  <legend><?= Lang::e('set.dwgstart') ?></legend>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('set.dwgstart') ?>">
    <label><input type="radio" name="bcDwgStart" value="3d"> <i class="bi bi-badge-3d" aria-hidden="true"></i> <?= Lang::e('set.dwgstart.3d') ?></label>
    <label><input type="radio" name="bcDwgStart" value="2d"> <i class="bi bi-bounding-box-circles" aria-hidden="true"></i> <?= Lang::e('set.dwgstart.2d') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('set.dwgstart.hint') ?></p>
</fieldset>
<fieldset data-sec-group="files" class="shell-set" data-bc-export-review-settings>
  <legend><?= Lang::e('xrev.set.legend') ?></legend>
  <label class="shell-check"><input type="checkbox" name="bcExportReview"> <?= Lang::e('xrev.setting') ?></label>
  <p class="shell-hint-text"><?= Lang::e('xrev.setting.hint') ?></p>
</fieldset>
<fieldset data-sec-group="files" class="shell-set" data-bc-save-room-settings>
  <legend><?= Lang::e('save.rooms.set.legend') ?></legend>
  <label class="shell-check"><input type="checkbox" name="bcSaveRoomCheck"> <?= Lang::e('save.rooms.set') ?></label>
  <p class="shell-hint-text"><?= Lang::e('save.rooms.set.hint') ?></p>
</fieldset>
<fieldset data-sec-group="files" class="shell-set" data-bc-ids-settings>
  <legend><?= Lang::e('ids.set.legend') ?></legend>
  <label class="shell-check"><input type="checkbox" name="bcIdsEmbed"> <?= Lang::e('ids.set.embed') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ids.set.embed.hint') ?></p>
</fieldset>
<?php /* IFC5 alpha (IFCX), a lab option (0.9 SU.882): bimcraft.js applyIfcxOption shows Open IFC5 alpha and Export › IFC5 alpha. Default off. */ ?>
<fieldset data-sec-group="files" class="shell-set" data-bc-ifcx-settings>
  <legend><?= Lang::e('ifcx.dialog.title') ?></legend>
  <label class="shell-check"><input type="checkbox" name="bcIfcx"> <?= Lang::e('ifcx.set.label') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ifcx.set.hint') ?></p>
</fieldset>
<fieldset data-sec-group="team" data-sec-group-label="<?= Lang::e('set.group.team') ?>" class="shell-set" data-bc-author-set>
  <legend><?= Lang::e('set.author.legend') ?></legend>
  <div data-bc-author-account hidden>
    <p class="shell-hint-text" data-bc-author-from></p>
    <p><button type="button" class="btn-line btn-sm-cc" data-bc-author-other><?= Lang::e('set.author.other') ?></button></p>
  </div>
  <div class="shell-row" data-bc-author-row>
    <label for="bc-set-author"><?= Lang::e('set.author.label') ?></label>
    <input type="text" id="bc-set-author" class="bc-input" name="bcAuthor" maxlength="120" autocomplete="name">
    <button type="button" class="btn-line btn-sm-cc" data-bc-author-mine hidden><?= Lang::e('set.author.mine') ?></button>
  </div>
  <p class="shell-hint-text"><?= Lang::e('set.author.hint') ?></p>
</fieldset>
<fieldset data-sec-group="team" class="shell-set bc-set-wide" data-bc-assist-set>
  <legend><?= Lang::e('set.assist.legend') ?></legend>
  <label class="shell-check"><input type="checkbox" name="bcAssist"> <?= Lang::e('set.assist.on') ?></label>
  <label class="shell-check"><input type="checkbox" name="bcStepJournal"> <?= Lang::e('set.steps.journal') ?></label>
  <p class="shell-hint-text"><?= Lang::e('set.steps.journal.hint') ?></p>
  <p class="shell-hint-text"><?= Lang::e('set.assist.hint') ?></p>
  <p class="shell-hint-text shell-assist-status" data-assist-status role="status"></p>
  <label class="shell-check bc-set-sub"><input type="checkbox" name="bcAssistRead"> <?= Lang::e('set.assist.read') ?></label>
  <label class="shell-check bc-set-sub"><input type="checkbox" name="bcAssistSuggest"> <?= Lang::e('set.assist.suggest') ?></label>
  <label class="shell-check bc-set-sub"><input type="checkbox" name="bcAssistEdit"> <?= Lang::e('set.assist.edit') ?></label>
  <label class="shell-check bc-set-sub"><input type="checkbox" name="bcAssistSave"> <?= Lang::e('set.assist.save') ?></label>
  <label class="shell-check bc-set-sub"><input type="checkbox" name="bcAssistExport"> <?= Lang::e('set.assist.export') ?></label>
  <label class="shell-check bc-set-sub"><input type="checkbox" name="bcAssistInterface"> <?= Lang::e('set.assist.interface') ?></label>
  <details class="bc-assist-log" data-bc-assist-log>
    <summary><?= Lang::e('set.assist.activity') ?></summary>
    <ol></ol>
  </details>
</fieldset>
