/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mui-props.js: model-ui.js's 6 bindings for this topic, moved out of mountModel() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountMuiProps(ctx) is called once by mountModel(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountModel() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { roofOutline, edgeWallsFor } from './roof-outline.js';   // MW.1654
import { adoptedThickness } from './wall-adopt.js';   // MW.767
import { thicknessText } from './wall-taper.js';   // FX.1069
import { parseLen, fmtAngle, fmtArea, fmtPitch, parsePitch, lenWhy } from './model-units.js';
import { commonUnits, unitFmt } from './object-units.js';   // 0.13 MU.3: the picked elements' own units
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { cleanShowOn, columnLevelsPassed, columnLook, stairLevelsReached, stairLook } from './through-show.js';   // MW.321, MW.711
import { readColumns, setColumnShow, setColumnTypeShow } from './model-columns.js';   // MW.711
import { readStairs, stairHeight, setStairShow } from './res-stair.js';   // MW.711
import { wallTypes, typeName, typeAt, JUSTIFICATIONS, CORELESS_LINE, topLevelChoices, wallLevelsPassed, wallOutlines } from './model-walls.js';
import { hasCore } from './wall-assemblies.js';
import { nc } from './assembly-words.js';
import { changeWalls, changeWall, changeWallsBy, changeOpenings, changeOpening, snapshotModel, changeDerived, loopsOf } from './model-ops.js';
import { adopt } from './favourite-families.js';   // MW.750
import { favouritesFirst, recordFor, copyName } from './favourite-families-ui.js';   // MW.750
import { MEASURE_FROM, GROW, lengthFrom, setLengthGrow, fixedPoint, roomSize, setRoomSize, moveOutward, angleOf, setAngle, squareUp } from './wall-square.js';
import { peersOf } from './design-option-read.js';   // MW.286
import { arcHeight, bulgeFromHeight, BULGE_MAX, wallGeom } from './model-arcs.js';
import { DOOR_TYPES, WINDOW_TYPES, openingTypeName, openingType, handKind } from './model-openings.js';
import { previewModel, mixedZone } from './opening-preview.js';   // MW.86: the clickable picture
import { openingPicture } from './opening-preview-ui.js';
import { openingFamilies, readFamilies, setFamilySize } from './family-ops.js';
import { loopAt, ceilingLoop } from './model-rooms.js';
import { ceilingPanels, gridSpecOf } from './ceiling-grid.js';   // 0.12 FX.612
import { FLOOR_KINDS, CEILING_PATTERNS } from './model-slabs.js';
import { STRETCH_DEFAULTS } from './stretch-ceiling.js';   // MW.55
import { stretchTakeoff } from './stretch-read.js';
import { ModelWriter } from './model-write.js';
import { memberProfiles } from './struct-types.js';   // MW.1054
import { loadBearingOf, setLoadBearing, setTypeDefault, typeDefaults } from './load-bearing.js';   // MW.314
import { relevelBlock } from './relevel-ui.js';   // MW.619
import { keynoteBlock } from './keynote-ui.js';   // MW.1093
import { surfaceBlock } from './surface-pattern-ui.js';   // MW.706
import { objectUnitsBlock } from './object-units-ui.js';   // 0.13 MU.3
import { formatEdges, parseEdges, edgeKinds, presetEdges, edgeWalls, roofGeometry, edgeEntry, keepOverhangs } from './res-roof.js';
import { mountGutterPicks } from './res-gutters-ui.js';   // 0.15 MW.613
import { typeGutters } from './res-gutters-set.js';
import { elementType } from './element-types.js';
import { saveElementType, applyRoofType } from './element-type-ops.js';
import { eavesOfRoof } from './roof-eaves.js';   // 0.16 MW.1708
const gs2 = (run) => (ch) => run(ch);

export function mountMuiProps(ctx) {
  const { MS, S, exts, ed, kb, commit, drawOverlay, famW, projectWallType, sizeName, selectedKeys, faceEnds, picked, pickSnapshot, host, mergeJournals } = ctx;

  // ---- Properties: change a drawn wall, door or window (BM.5) ----
  /**
   * The block Properties shows above the IFC data when the pick is the tools' own: one wall, one door / window, or several
   * of one kind (then only what they share: type, height, size). Every field is one change on Enter or leaving it.
   */
  function propsBlock() {
    const keys = selectedKeys();
    const p = picked();
    if (!p.count || p.count !== keys.length) return null;
    const data = S.on && S.data ? S.data : pickSnapshot();
    const k = kb();
    const walls = data.walls.filter((w) => p.walls.includes(w.guid)), ops = data.openings.filter((o) => p.openings.includes(o.guid));
    const levels = data.levels;
    // 0.13 MU.3: lengths are written and typed in the picked elements' own units when they all have the same ones
    const picks = [...p.walls, ...p.openings, ...p.derived.map((d) => d.guid), ...p.ext.map((q) => q.it.guid)];
    const U = commonUnits(picks.map((g) => data.ownUnits?.byGuid.get(g) || '')) || S.units;
    const L = unitFmt(U, S.units);
    const rows = [];
    const field = (label, input, extra) => rows.push(el('dt', {}, label), el('dd', {}, input, extra || null));
    const lenInput = (value, attr, onLen, { min = 1, allowZero = false, any = false, units = U } = {}) => {
      const i = el('input', { type: 'text', className: 'bc-input bc-num', value: Number.isFinite(value) ? unitFmt(units, S.units)(value) : '', [attr]: '' });
      const go = () => {
        if (i.value === i.defaultValue) return;
        const mm = parseLen(i.value, units);
        if (!Number.isFinite(mm) || (!any && (allowZero ? mm < 0 : mm < min))) { host.status(lenWhy(t), true); i.value = i.defaultValue; return; }
        onLen(mm);
      };
      i.addEventListener('change', go);
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } if (e.key === 'Escape') { i.value = i.defaultValue; i.blur(); } });
      return i;
    };
    const select = (options, value, attr, onPick) => {
      const s2 = el('select', { className: 'bc-mb-select field-cc', [attr]: '' }, ...options.map(([v, label]) => el('option', { value: v, selected: v === value }, label)));
      s2.addEventListener('change', () => onPick(s2.value));
      return s2;
    };
    const button = (label, attr, onClick) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '' }, label); b.addEventListener('click', onClick); return b; };
    const one = (label) => ({ label, verb: t('model.verb.changed'), select: keys });
    let title = '';
    // MW.711: picks of columns and stairs (with or without walls) take Show on levels too
    const shows = !!p.ext.length && !ops.length && p.count === p.ext.length + walls.length && p.ext.every((q) => q.it.kind === 'column' || q.it.kind === 'stair');
    if (shows) {
      const w = new ModelWriter(ed().W, ed().api, ed().mid), guids = new Set(p.ext.map((q) => q.it.guid));
      const columns = readColumns(w), stairs = readStairs(w);
      const cols = columns.filter((c) => guids.has(c.guid)), sts = stairs.filter((s) => guids.has(s.guid));
      const height = (s) => stairHeight(w, s, levels).height + (s.baseOffset || 0);   // MW.1182: the top from the level
      let r = null;
      if (!walls.length && new Set(p.ext.map((q) => q.x)).size === 1) r = p.ext[0].x.props?.(p.ext.map((q) => q.it), { rows, field, lenInput, select, button, one, keys, el, len: L, units: U });
      title = r ? r.title : t('model.elements', { n: p.count });
      // picked on a level where it is drawn 'cut': the same element; its other fields are read here and changed on its own level
      let home = null;
      if (p.count === 1 && cols.length && columnLook(cols[0], S.level, levels, ctx.api.viewRange().cut) === 'cut') home = levels.find((l) => l.id === cols[0].storey);
      if (p.count === 1 && sts.length && sts[0].storey !== S.level) {
        const top = stairHeight(w, sts[0], levels).top;
        if (stairLook(sts[0], S.level, levels, height(sts[0]), top?.id ?? null) === 'cut') home = levels.find((l) => l.id === sts[0].storey);
      }
      if (home) for (const row of rows) for (const x of row.querySelectorAll('input, select, button')) x.disabled = true;
      const items = [
        ...walls.map((x) => ({ kind: 'wall', x, passed: wallLevelsPassed(x, levels) })),
        ...cols.map((x) => ({ kind: 'column', x, passed: columnLevelsPassed(x, levels) })),
        ...sts.map((x) => ({ kind: 'stair', x, passed: stairLevelsReached(x, height(x), levels) })),
      ];
      const added = showFields(items, { levels, field, select, rows, commit, how: one(title) });
      // the column type: every column of the type without a value of its own follows it
      const typeName = cols.length && !walls.length && !sts.length && cols.every((c) => c.typeName === cols[0].typeName) ? cols[0].typeName : '';
      if (typeName) typeShowFields(typeName, columns.filter((c) => c.typeName === typeName), { levels, field, select, rows, commit, how: one(title) });
      if (home) rows.push(el('dt', {}, ''), el('dd', {}, el('span', { className: 'bc-sub' }, t('through.here', { name: home.name }) + ' '), button(t('through.goto', { name: home.name }), 'data-mp-gohome', () => ctx.api.goLevel(home.id))));
      if (!r && !added) return null;
    } else if (p.ext.length) {
      // another module's elements (all of one module): it fills the rows
      const xs = new Set(p.ext.map((q) => q.x));
      if (xs.size !== 1 || p.ext.length !== p.count) return null;
      const r = p.ext[0].x.props?.(p.ext.map((q) => q.it), { rows, field, lenInput, select, button, one, keys, el, len: L, units: U });
      if (!r) return null;
      title = r.title;
    } else if (walls.length && !ops.length) {
      const w0 = walls[0], many = walls.length > 1, guids = walls.map((w) => w.guid);
      // MW.321: a wall picked on a level it runs through (drawn there as 'cut'): the same element, its home level unchanged. Show on / Drawn there as may change here; a move may not.
      const away = !many && w0.storey !== S.level, homeName = away ? levels.find((l) => l.id === w0.storey)?.name || '' : '';
      const commit = away ? (run, meta = {}) => { if (meta.showOnly) return ctx.commit(run, meta); host.status(t('through.err.home', { name: homeName }), true); } : ctx.commit;
      title = many ? t('model.walls', { n: walls.length }) : t('model.wall');
      const sameType = walls.every((w) => w.typeKey === w0.typeKey);
      const typeOpts = wallTypes(famW()).map((x) => [x.key, typeName(x) + ctx.lodTag(x)]);   // 0.10 BK.16: the type's LOD tag
      if (sameType && !typeOpts.some((x) => x[0] === w0.typeKey) && projectWallType(w0.typeKey)) typeOpts.unshift([w0.typeKey, typeName(projectWallType(w0.typeKey))]);
      if (!sameType) typeOpts.unshift(['', t('model.prop.changetype')]);
      field(t('model.wall.type'), select(typeOpts, sameType ? w0.typeKey : '', 'data-mp-type', (v) => { if (v && !ctx.api.ask('swapType', guids, v, one(title))) commit(many ? changeWalls(guids, { typeKey: v }) : changeWall(w0.guid, { typeKey: v }), one(title)); }));   // 0.10 BK.7: wall-typeswap-ui.js swaps and reports what moved
      { const sw = ctx.api.ask('typeSwapBlock', guids); if (sw) rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide' }, sw)); }   // the Swap type list and its report (wall-typeswap-ui.js)
      if (sameType) field('', button(t('assembly.open'), 'data-mp-assembly', () => ctx.api.ask('openAssembly', w0.typeKey, guids)));
      { const st = ctx.api.ask('stackBlock', walls); if (st) rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide' }, st)); }   // MW.823: the stack this wall is a step of (wall-stack-ui.js)
      const above = (w) => { const i = levels.findIndex((l) => l.id === w.storey); return i >= 0 ? levels[i + 1] || null : null; };
      if (!many) {
        // FX.1069: a wall may be thicker at one end: "Thickness" says "300 to 450" for such a wall, and two fields set the start and the end
        const varies = !w0.bulge && w0.assembly?.mayVary !== false;
        field(t('model.prop.thickness'), w0.ts ? el('span', { 'data-mp-thick': '' }, thicknessText(w0, L)) : w0.typeKey.startsWith('wall-im-') ? lenInput(w0.t, 'data-mp-thick', (mm) => commit(adoptedThickness(w0.guid, mm), one(title)), { min: 10 }) : w0.assembly?.custom ? el('span', {}, L(w0.t)) : lenInput(w0.t, 'data-mp-thick', (mm) => { const key = typeAt(w0.typeKey, mm); if (!key) { host.status(t('model.err.thin'), true); return; } commit(changeWall(w0.guid, { typeKey: key }), one(title)); }, { min: 10 }));
        if (varies) {
          field(t('wall.taper.start'), lenInput(w0.ts || w0.t, 'data-mp-tstart', (mm) => commit(changeWall(w0.guid, { taper: { ts: mm, te: w0.te || w0.t } }), one(title)), { min: 10 }));
          field(t('wall.taper.end'), lenInput(w0.te || w0.t, 'data-mp-tend', (mm) => commit(changeWall(w0.guid, { taper: { ts: w0.ts || w0.t, te: mm } }), one(title)), { min: 10 }));
          if (w0.ts) field('', button(t('wall.taper.one'), 'data-mp-tone', () => commit(changeWall(w0.guid, { taper: null }), one(title))));
        } else if (w0.ts || w0.assembly?.mayVary === false) field(t('wall.taper.start'), el('span', { 'data-mp-tlocked': '' }, w0.assembly?.mayVary === false ? t('wall.taper.locked') : t('wall.taper.arc')));
        if (w0.taperIssue) field('', el('span', { className: 'bc-err' }, t(w0.taperIssue)));
        if (w0.bulge) field(t('model.prop.length'), lenInput(w0.len, 'data-mp-len', (mm) => { const u = [(w0.b[0] - w0.a[0]) / w0.len, (w0.b[1] - w0.a[1]) / w0.len]; commit(changeWall(w0.guid, { b: [w0.a[0] + u[0] * mm, w0.a[1] + u[1] * mm] }), one(title)); }, { min: 10 }));
        else {
          // 0.9 FX.22: read and set from the centre line or a face; the joined walls follow and keep their angle
          const from = MEASURE_FROM.includes(S.wallFrom) ? S.wallFrom : 'center', all = peersOf(data.walls, w0), go = (plan) => commit(changeWallsBy(w0.guid, plan), one(title));
          field(t('model.prop.from'), select(MEASURE_FROM.map((m) => [m, t('model.from.' + m)]), from, 'data-mp-from', (v) => { S.wallFrom = v; renderProps(); }));
          // 0.9 FX.67: which side holds when the Length changes (start | end | centre); the fixed side is marked on the plan while the field is in use
          const grow = GROW.includes(S.wallGrow) ? S.wallGrow : 'start';
          const lenIn = lenInput(lengthFrom(all, w0, from), 'data-mp-len', (mm) => go((walls) => setLengthGrow(walls, w0.guid, mm, from, grow)), { min: 10 });
          lenIn.addEventListener('focus', () => { S.fixedMark = fixedPoint(w0, grow); drawOverlay(); });
          lenIn.addEventListener('blur', () => { S.fixedMark = null; drawOverlay(); });
          field(t('model.prop.length'), lenIn);
          field(t('walls.grow'), select(GROW.map((g) => [g, t('walls.grow.' + g)]), grow, 'data-mp-grow', (v) => { S.wallGrow = v; renderProps(); }));
          const room = roomSize(all, w0, from);
          if (room) field(t('model.prop.room'), lenInput(room.value, 'data-mp-room', (mm) => go((walls) => setRoomSize(walls, w0.guid, mm, from)), { min: 10 }));
          const mv = lenInput(NaN, 'data-mp-move', (mm) => { if (mm) go((walls) => moveOutward(walls, w0.guid, mm)); }, { any: true });
          mv.placeholder = t('model.prop.move.hint');
          field(t('model.prop.move'), mv);
          const ang = angleOf(all, w0.guid), ai = el('input', { type: 'text', className: 'bc-input bc-num', value: fmtAngle(ang.deg), 'data-mp-angle': '' });
          ai.addEventListener('change', () => {
            const deg = parseFloat(ai.value);
            if (!Number.isFinite(deg) || (ang.to && !(deg > 0 && deg < 180))) { host.status(t('model.err.angle'), true); ai.value = ai.defaultValue; return; }
            go((walls) => setAngle(walls, w0.guid, deg));
          });
          ai.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ai.blur(); } if (e.key === 'Escape') { ai.value = ai.defaultValue; ai.blur(); } });
          field(t(ang.to ? 'model.prop.angle' : 'model.prop.direction'), ai);
          field('', button(t('model.prop.squareup'), 'data-mp-square', () => {
            if (!squareUp(all, w0.guid).size) { host.status(t('model.square.none')); return; }
            go((walls) => squareUp(walls, w0.guid));
          }));
        }
      }
      // 0.6 round 2: the location line (what stays put when the wall gets thicker or its outside flips)
      const sameJ = walls.every((w) => (w.justification || 'center') === (w0.justification || 'center'));
      const coreless = walls.some((w) => w.assembly && !hasCore(w.assembly));   // no core: no core lines to choose
      const jOpts = JUSTIFICATIONS.filter((j) => !coreless || !CORELESS_LINE[j]).map((j) => [j, t('comforts.just.' + j.toLowerCase())]);
      if (!sameJ) jOpts.unshift(['', t('model.prop.mixed')]);
      const justSel = select(jOpts, sameJ ? (CORELESS_LINE[w0.justification] && coreless ? CORELESS_LINE[w0.justification] : w0.justification || 'center') : '', 'data-mp-just', (v) => { if (v) commit(many ? changeWalls(guids, { justification: v }) : changeWall(w0.guid, { justification: v }), one(title)); });
      if (coreless) justSel.append(el('option', { value: '', disabled: true, 'data-nocore': '' }, nc('wall.nocore.lines')));
      field(t('comforts.prop.just'), justSel);
      // 0.9 FX.60 (wall tool spec: Disallow join, per end): a free end stays free where the wall goes, until it is allowed again
      if (!many) for (const [end, key, attr] of [['a', 'model.prop.joinstart', 'data-mp-join-a'], ['b', 'model.prop.joinend', 'data-mp-join-b']]) {
        field(t(key), select([['on', t('model.join.on')], ['off', t('model.join.off')]], w0.joinOff?.[end] ? 'off' : 'on', attr, (v) => { if (v) commit(changeWall(w0.guid, { joinAllowed: { [end]: v === 'on' } }), one(title)); }));
      }
      const ab = !many ? levels.find((l) => l.guid === w0.topLevel) || null : null, toLevel = walls.every((w) => w.topLevel), fixed = walls.every((w) => !w.topLevel);
      // 0.7 BIM-MLWALL: one wall can go up to any level above it (the nearest is "the level above")
      const choices = !many ? topLevelChoices(levels, w0.storey) : [];
      const topLv = !many && toLevel ? levels.find((l) => l.guid === w0.topLevel) || null : null;
      const topOpts = !many ? [...choices.map((l, i) => ['level:' + l.guid, i === 0 ? t('model.wall.top.level') : t('model.wall.top.upto', { name: l.name })]), ['fixed', t('model.wall.top.fixed')]]
        : [['level', t('model.wall.top.level')], ['fixed', t('model.wall.top.fixed')]];
      if (many ? !toLevel && !fixed : toLevel && !topLv) topOpts.unshift(['', t('model.prop.mixed')]);
      const topVal = many ? (toLevel ? 'level' : fixed ? 'fixed' : '') : topLv ? 'level:' + topLv.guid : toLevel ? '' : 'fixed';
      field(t('model.wall.top'), select(topOpts, topVal, 'data-mp-top', (v) => {
        if (v.startsWith('level:')) commit(changeWall(w0.guid, { topLevel: v.slice(6), topOffset: 0 }), one(title));
        else if (v === 'level') {
          const ch = walls.map((w) => ({ w, a: above(w) }));
          if (ch.some((x) => !x.a)) { host.status(t('model.err.notop'), true); renderProps(); return; }
          commit((editor) => { let r = null; for (const x of ch) r = mergeR(r, changeWall(x.w.guid, { topLevel: x.a.guid, topOffset: 0 })(editor)); return r; }, one(title));
        } else if (v === 'fixed') commit(many ? changeWalls(guids, { height: w0.height }) : changeWall(w0.guid, { height: w0.height }), one(title));
      }));
      field(t('model.wall.height'), lenInput(walls.every((w) => Math.abs(w.height - w0.height) < 0.5) ? w0.height : NaN, 'data-mp-height', (mm) => {
        if (toLevel && !many && ab) commit(changeWall(w0.guid, { topOffset: w0.topOffset + (mm - w0.height) }), one(title));
        else commit(many ? changeWalls(guids, { height: mm }) : changeWall(w0.guid, { height: mm }), one(title));
      }, { min: 100 }), toLevel && ab ? el('span', { className: 'bc-sub' }, ' ' + t('model.prop.tolevel', { name: ab.name })) : null);
      if (!many) {
        field(t('model.prop.base'), lenInput(w0.baseOffset, 'data-mp-base', (mm) => commit(changeWall(w0.guid, { baseOffset: mm }), one(title)), { allowZero: true }));
        field(t('model.prop.outside'), el('span', {}, el('span', {}, t(w0.extSide === 'right' ? 'model.prop.right' : 'model.prop.left') + ' '),
          button(t('model.ot.flip'), 'data-mp-flipside', () => commit(changeWall(w0.guid, { extSide: w0.extSide === 'right' ? 'left' : 'right' }), one(title)))));
        // 0.6 round 2 (bim-comforts_PART_2): how far the middle bows off a straight line (0 = straight; − = to the right)
        field(t('comforts.prop.archeight'), lenInput(arcHeight(w0.a, w0.b, w0.bulge), 'data-mp-arc', (mm) => {
          const bg = bulgeFromHeight(w0.a, w0.b, mm);
          if (!(Math.abs(bg) <= BULGE_MAX)) { host.status(t('comforts.err.arc'), true); renderProps(); return; }
          commit(changeWall(w0.guid, { bulge: Math.abs(bg) < 1e-9 ? 0 : bg }), one(title));
        }, { any: true }), w0.bulge ? el('span', { className: 'bc-sub' }, ' ' + t('comforts.prop.radius', { r: L(wallGeom(w0).arc.R) })) : null);
        rows.push(el('dt', {}, t('model.level')), el('dd', {}, levels.find((l) => l.id === w0.storey)?.name || ''));
        const passed = wallLevelsPassed(w0, levels);
        if (passed.length) rows.push(el('dt', {}, t('model.wall.passes')), el('dd', {}, passed.map((l) => l.name).join(', ')));   // 0.7 BIM-MLWALL
        // 0.9 WT.3 / WT.6 / WT.7: rows other modules add for one wall (locks, grid locks, shape): wall-tools-ui.js, wall-shape-ui.js
        for (const x of exts) { try { x.wallProps?.(w0, { rows, field, lenInput, select, button, one, el, data, title, len: L, units: U }); } catch (e) { console.error(e); } }
      }
      {   // MW.321: Show on levels / Drawn there as: for walls that run up through other levels (several picked: all at once)
        showFields(walls.map((x) => ({ kind: 'wall', x, passed: wallLevelsPassed(x, levels) })), { levels, field, select, rows, commit: (run, meta) => commit(run, { ...meta, showOnly: true }), how: one(title) });
        if (away) rows.push(el('dt', {}, ''), el('dd', {}, el('span', { className: 'bc-sub' }, t('through.here', { name: homeName }) + ' '), button(t('through.goto', { name: homeName }), 'data-mp-gohome', () => ctx.api.goLevel(w0.storey))));
      }
    } else if (ops.length && !walls.length && ops.every((o) => o.kind === ops[0].kind)) {
      const o0 = ops[0], many = ops.length > 1, guids = ops.map((o) => o.guid), door = o0.kind === 'door';
      const types = door ? DOOR_TYPES : WINDOW_TYPES;
      title = many ? t('model.elements', { n: ops.length }) : (o0.name || openingTypeName(openingType(o0.typeKey) || types[0]));
      const run = (ch) => commit(many ? changeOpenings(guids, ch) : changeOpening(o0.guid, ch), one(title));
      const same = (f) => ops.every((o) => Math.abs(o[f] - o0[f]) < 0.5);
      // 0.6 DC.114: the family (the starter kinds and the file's own of this kind), then its sizes
      const sameFam = ops.every((o) => o.family === o0.family);
      const opts = favouritesFirst(famW(), openingFamilies(famW(), o0.kind), (r) => r.host === 'wall' && r.kind === o0.kind).map((x) => [x.key, x.name]);   // MW.750
      if (!sameFam) opts.unshift(['', t('model.prop.changetype')]);
      field(t('fam.family'), select(opts, sameFam ? o0.family : '', 'data-mp-otype', (v) => { if (!v) return; const rec = recordFor(v); if (rec) { const keys = {}; commit(changeOpenings(guids, {}, (w) => ({ family: adopt(w, rec, copyName, keys).key })), one(title)); } else if (openingType(v)) run({ typeKey: v }); else run({ family: v }); }));
      const famUi = exts.find((x) => x.openFamily);   // family-ui.js: the family's dialog (sizes, edit, duplicate)
      if (sameFam && famUi) field('', button(t('fam.open'), 'data-mp-ofam', () => famUi.openFamily(o0.family)));
      if (sameFam) {
        const fs = readFamilies(famW()).find((f) => f.key === o0.family && f.source !== 'guess');
        const sz = (fs?.sizes || []).filter((z) => z.guid);
        const sameSize = ops.every((o) => o.typeId === o0.typeId) && sz.some((z) => z.typeId === o0.typeId);
        const so = sz.map((z) => [z.guid, z.name + ' (' + z.count + ')']);
        if (!sameSize) so.unshift(['', t('fam.size.pick')]);
        field(t('fam.size'), select(so, sameSize ? sz.find((z) => z.typeId === o0.typeId).guid : '', 'data-mp-osize', (v) => { if (v) commit(setFamilySize(guids, v), one(title)); }));
        famUi?.instanceFields?.(ops, { field, len: L, units: U }, one(title));   // 0.7 BIM-FAM-MORE (7): what each door or window sets itself
      }
      const sized = (ch) => run({ ...ch, sizeName: sizeName({ Width: ch.width ?? o0.width, Height: ch.height ?? o0.height }) });
      field(t('model.ot.width'), lenInput(same('width') ? o0.width : NaN, 'data-mp-ow', (mm) => sized({ width: mm }), { min: 100 }));
      field(t('model.ot.height'), lenInput(same('height') ? o0.height : NaN, 'data-mp-oh', (mm) => sized({ height: mm }), { min: 100 }));
      if (!door) field(t('model.ot.sill'), lenInput(same('sill') ? o0.sill : NaN, 'data-mp-osill', (mm) => run({ sill: mm }), { allowZero: true }));
      {   // MW.86: the door or window in its wall: point at where the hinges and the swing go, click to set them (the Flip rows below stay)
        const pw = data.walls.find((w) => w.id === o0.wall);
        const pic = pw && !ops.some((o) => o.library) ? openingPicture({ size: 'props', model: () => previewModel(o0, pw), pick: (z) => { const ch = mixedZone(ops, z); if (ch) run(ch); } }) : null;
        if (pic?.root && !pic.root.hidden) rows.push(el('dt', {}, t('opv.title')), el('dd', {}, pic.root));
      }
      if (!many) {
        const wall = data.walls.find((w) => w.id === o0.wall);
        const [e0, e1] = wall ? faceEndsOf(wall, o0.face) : [0, o0.offset + o0.width];
        field(t('model.prop.fromstart'), lenInput(o0.offset - e0, 'data-mp-ostart', (mm) => run({ offset: e0 + mm }), { allowZero: true }));
        field(t('model.prop.fromend'), lenInput(e1 - o0.offset - o0.width, 'data-mp-oend', (mm) => run({ offset: e1 - mm - o0.width }), { allowZero: true }));
        const hk = handKind(openingType(o0.typeKey));   // 0.6 BIM-F2: only types that have a hand
        if (hk) field(t(hk === 'hinges' ? 'model.prop.hinges' : 'model.prop.opensto'), button(t('model.ot.flip'), 'data-mp-hand', () => run({ hand: o0.hand === 'b' ? 'a' : 'b' })));
        field(t(door ? 'model.prop.swing' : 'model.prop.wface'), button(t('model.ot.flip'), 'data-mp-face', () => run({ face: o0.face === 'right' ? 'left' : 'right' })));
        for (const x of exts) { try { x.openingProps?.(o0, { rows, field, select, button, el, run, lenInput, len: L, units: U }); } catch (e) { console.error(e); } }   // 0.13 MW.113: the Sunshade part (sunshade-ui.js)
      }
      for (const x of exts) { try { x.openingsProps?.(ops, { rows, field, select, button, el, run, lenInput, len: L, units: U }); } catch (e) { console.error(e); } }   // 0.14 MW.563: the Style row, for one or many (opening-styles-ui.js)
    } else if (p.derived.length === 1 && !walls.length && !ops.length) {
      const d = p.derived[0];
      // a roof is picked by one of its parts, which are made again: pick it again by its GlobalId after the reload
      const again = () => { const r = snapshotModel(ed()).derived.roofs.find((x) => x.guid === d.guid); return r?.parts.length ? [kb() + r.parts[0]] : null; };
      // GH.3-D: edits of one roof field in a row (pitch typed twice, fascia nudged) are one undo step
      const run = (ch, extra = {}) => commit(changeDerived([d.guid], ch), { ...one(title), ...(d.kind === 'roof' ? { reselect: again, coalesce: 'roof:' + d.guid + ':' + Object.keys(ch).sort().join(',') } : {}), ...extra });
      const text = (value, attr, onText) => {
        const i = el('input', { type: 'text', className: 'bc-input', value: value || '', maxLength: 120, [attr]: '' });
        i.addEventListener('change', () => { if (i.value.trim() && i.value !== i.defaultValue) onText(i.value.trim()); else i.value = i.defaultValue; });
        i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } if (e.key === 'Escape') { i.value = i.defaultValue; i.blur(); } });
        return i;
      };
      for (const x of exts) { try { x.derivedProps?.(d, { rows, field, select, button, el, run, lenInput, len: L, units: U }); } catch (e) { console.error(e); } }   // 0.10 BK.24 (bk-r3-types-10): the Type row of a floor, ceiling or roof (element-types-ui.js)
      if (d.kind === 'room') {
        title = t('model.room');
        const loops = loopsOf(ed(), d.storey), loop = loopAt(loops.rooms, d.seed);
        field(t('model.room.longname'), text(d.name, 'data-mp-rname', (v) => run({ name: v })));
        field(t('model.room.number'), text(d.number, 'data-mp-rnum', (v) => run({ number: v })));
        if (loop) { rows.push(el('dt', {}, t('model.room.area')), el('dd', { 'data-mp-rarea': '' }, fmtArea(loop.area, S.units)), el('dt', {}, t('model.room.perimeter')), el('dd', {}, L(loop.perimeter))); }
        for (const x of exts) { try { x.roomProps?.(d, { rows, el, loop, button, len: L, units: U }); } catch (e) { console.error(e); } }   // bk-tools-a-10: the room's volume and its tag (spaces-ui.js)
        // 0.6 round 2 (comforts-ui.js): the room's four walls as interior elevations, with their dimensions and tags
        const ie = exts.find((x) => x.openInterior);
        if (ie && loop) field('', button(t('comforts.ie.open'), 'data-mp-intel', () => ie.openInterior(d)));
      } else if (d.kind === 'floor') {
        title = t('model.floor.' + (FLOOR_KINDS.some((k) => k.key === d.floorKind) ? d.floorKind : 'wood'));   // bk-r3-types-10: the floor's own kind (wood | concrete) is floorKind; `kind` says it is a floor
        field(t('model.fl.kind'), select(FLOOR_KINDS.map((k) => [k.key, t('model.floor.' + k.key)]), d.floorKind, 'data-mp-flkind', (v) => run({ kind: v })));
        field(t('model.prop.thickness'), lenInput(d.thickness, 'data-mp-flthick', (mm) => run({ thickness: mm }), { min: 10 }));
        field(t('model.fl.offset'), lenInput(d.offset, 'data-mp-floff', (mm) => run({ offset: mm }), { any: true }));
      } else if (d.kind === 'ceiling') {
        title = t('model.ceiling');
        field(t('model.ce.height'), lenInput(d.height, 'data-mp-ceh', (mm) => run({ height: mm }), { min: 500 }));
        field(t('model.prop.thickness'), lenInput(d.thickness, 'data-mp-cet', (mm) => run({ thickness: mm }), { min: 1 }));
        // MW.55: plain / panel-grid ceiling or stretch ceiling (film strips, seams, profile, corners, platforms)
        field(t('model.ce.kind'), select([['', t('model.ce.kind.panel')], ['stretch', t('model.ce.kind.stretch')]], d.ceilingKind || '', 'data-mp-cekind', (v) => run({ ceilingKind: v })));
        // 0.6 DC.117: the grid a ceiling plan draws on it
        if (d.ceilingKind !== 'stretch') field(t('model.ce.pattern'), select(CEILING_PATTERNS.map((p) => [p.key, t('model.ce.pattern.' + (p.key || 'none'))]), d.pattern || '', 'data-mp-cepat', (v) => run(v === 'custom' && !(d.gridU > 0 && d.gridV > 0) ? { pattern: v, gridU: 600, gridV: 600 } : { pattern: v })));
        // 0.12 FX.612: the suspended grid: custom panel size, angle, origin (picked on the ceiling plan), and the panel count
        if (d.pattern && d.ceilingKind !== 'stretch') {
          const gu = d.gridU > 0 ? d.gridU : 600, gv = d.gridV > 0 ? d.gridV : 600;
          if (d.pattern === 'custom') {
            field(t('model.ce.panelw'), lenInput(gu, 'data-mp-cegu', (mm) => run({ gridU: mm, gridV: gv }), { min: 50 }));
            field(t('model.ce.panell'), lenInput(gv, 'data-mp-cegv', (mm) => run({ gridU: gu, gridV: mm }), { min: 50 }));
          }
          const ai = el('input', { type: 'text', className: 'bc-input bc-num', value: String(Math.round((d.gridAngle || 0) * 1000) / 1000), 'data-mp-cegang': '' });
          ai.addEventListener('change', () => { const a = parseFloat(ai.value); if (Number.isFinite(a)) run({ gridAngle: a }); else { host.status(lenWhy(t), true); ai.value = ai.defaultValue; } });
          ai.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ai.blur(); } });
          field(t('model.ce.gridangle'), ai);
          if (Number.isFinite(d.gridX)) field(t('model.ce.gridorigin'), el('span', { 'data-mp-cegorg': '' }, L(d.gridX) + ', ' + L(d.gridY)), button(t('model.ce.gridreset'), 'data-mp-cegreset', () => run({ gridX: null })));
          try {
            const lp = ceilingLoop(d, loopsOf(ed(), d.storey)), pn = lp ? ceilingPanels(lp.poly, lp.holes || [], gridSpecOf(d)) : null;
            if (pn) rows.push(el('dt', {}, t('model.ce.panels')), el('dd', { 'data-mp-cepanels': '' }, t('model.ce.panels.n', { full: pn.full, cut: pn.cut })));
          } catch (e) { /* no loops yet */ }
        }
        if (d.ceilingKind === 'stretch') {
          // MW.55: the film's settings, then what the layout counts (stretch-ceiling.js says how)
          const fw = d.filmWidth > 0 ? d.filmWidth : STRETCH_DEFAULTS.filmWidth, sh = Number.isFinite(d.shrink) ? d.shrink : STRETCH_DEFAULTS.shrink;
          const bl = d.barLength > 0 ? d.barLength : STRETCH_DEFAULTS.barLength, dp = Number.isFinite(d.drop) ? d.drop : STRETCH_DEFAULTS.drop;
          field(t('model.ce.film'), lenInput(fw, 'data-mp-cefilm', (mm) => run({ filmWidth: mm }), { min: 300 }));
          const si = el('input', { type: 'text', className: 'bc-input bc-num', value: String(Math.round(sh * 1000) / 1000), 'data-mp-ceshrink': '' });
          si.addEventListener('change', () => { const v = parseFloat(si.value); if (Number.isFinite(v) && v >= 0 && v < 50) run({ shrink: v }); else { host.status(t('model.err.ce.shrink'), true); si.value = si.defaultValue; } });
          si.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); si.blur(); } });
          field(t('model.ce.shrink'), si);
          field(t('model.ce.bar'), lenInput(bl, 'data-mp-cebar', (mm) => run({ barLength: mm }), { min: 300 }));
          field(t('model.ce.drop'), lenInput(dp, 'data-mp-cedrop', (mm) => run({ drop: mm }), { allowZero: true }));
          field(t('model.ce.dir'), select([['', t('model.ce.dir.auto')], ['u', t('model.ce.dir.u')], ['v', t('model.ce.dir.v')]], d.direction || '', 'data-mp-cedir', (v) => run({ direction: v })));
          try {
            const e0 = ed(), snap = snapshotModel(e0);
            const sr = stretchTakeoff(new ModelWriter(e0.W, e0.api, e0.mid), snap, (st) => loopsOf(e0, st)).find((x) => x.c.guid === d.guid);
            if (sr?.lay) {
              const y = sr.lay, M2 = (mm2) => fmtArea(mm2, S.units);
              rows.push(el('dt', {}, t('model.st.strips')), el('dd', { 'data-mp-ststrips': '' }, t('model.st.strips.n', { n: y.strips.length, dir: y.dir === 'u' ? t('model.st.dir.u') : t('model.st.dir.v') })));
              rows.push(el('dt', {}, t('model.st.seams')), el('dd', { 'data-mp-stseams': '' }, y.seamLength > 0 ? L(y.seamLength) : t('model.st.noseam')));
              rows.push(el('dt', {}, t('model.st.film')), el('dd', { 'data-mp-stfilm': '' }, t('model.st.film.v', { area: M2(y.filmArea), rect: M2(y.rectArea), pct: String(Math.round(sh * 1000) / 1000) })));
              rows.push(el('dt', {}, t('model.st.profile')), el('dd', { 'data-mp-stprofile': '' }, t('model.st.profile.v', { len: L(y.perimeter), bars: y.bars })));
              rows.push(el('dt', {}, t('model.st.corners')), el('dd', { 'data-mp-stcorners': '' }, t('model.st.corners.v', { inside: y.inside, outside: y.outside })));
              rows.push(el('dt', {}, t('model.st.platforms')), el('dd', { 'data-mp-stplat': '' }, String(sr.platforms)));
              rows.push(el('dt', {}, t('model.st.finished')), el('dd', { 'data-mp-stfin': '' }, L(sr.finished)));
            }
          } catch (e) { /* no loops yet */ }
        }
      } else {
        title = t('model.roof');
        // MW.367: the shape of the roof: pitched, barrel or mansard, with the glazing options
        const sh = d.shape || null;
        const shapeRun = (ch) => run({ shape: ch });
        // FX.1188: a refused change (barrel or glazed on a roof that is not a rectangle, FX.1113) puts the list back to the stored shape
        const shapeBack = (e, why) => { host.status(why, true); shapeSel.value = sh ? sh.kind : ''; };
        const profs = (() => { try { return memberProfiles(new ModelWriter(ed().W, ed().api, ed().mid)); } catch (e) { return []; } })();   // MW.1054
        const shapeSel = select([['', t('res.rf.shape.pitched')], ['barrel', t('res.rf.shape.barrel')], ['mansard', t('res.rf.shape.mansard')], ['profile', t('res.rf.shape.profile')]], sh ? sh.kind : '', 'data-mp-rfshape', (v) => {
          if (!v) { run({ shape: null }, { onError: shapeBack }); return; }
          if (v === 'profile') { if (!profs.length) { shapeBack(null, t('res.rf.profile.none')); return; } run({ shape: { kind: 'profile', profile: profs[0].id } }, { onError: shapeBack }); return; }
          run({ shape: { kind: v } }, { onError: shapeBack });
        });
        field(t('res.rf.shape'), shapeSel);
        if (sh && sh.kind === 'barrel') {
          let spanMm = 0;
          try { const wl0 = data.levels.find((l) => l.guid === d.walls), o0 = wl0 && roofOutline(d, loopsOf(ed(), wl0.id)); if (o0) { const g0 = roofGeometry(o0.poly, edgeKinds(o0.poly, (data.walls || []).filter((x) => x.storey === wl0.id), d), { thickness: d.thickness, plate: 0 }); if (!g0.error) { spanMm = g0.barrel.span; rows.push(el('dt', {}, t('res.rf.radius')), el('dd', { 'data-mp-rfradius': '' }, L(g0.barrel.radius))); rows.push(el('dt', {}, t('res.rf.arc')), el('dd', { 'data-mp-rfarc': '' }, L(g0.arcLength))); rows.push(el('dt', {}, t('res.rp.area')), el('dd', { 'data-mp-rfarea': '' }, fmtArea(g0.area, S.units))); } else rows.push(el('dt', {}, t('model.rf.ends')), el('dd', { className: 'bc-err' }, t(g0.error))); } } catch (e) { /* no outline yet */ }
          field(t('res.rf.rise'), lenInput(sh.rise, 'data-mp-rfrise', (mm) => shapeRun({ rise: mm }), { min: 50 }));
          field(t('res.rf.radius.set'), lenInput(NaN, 'data-mp-rfradiusin', (mm) => { if (!(spanMm > 0) || mm < spanMm / 2) { host.status(t('res.err.barrelradius'), true); return; } shapeRun({ rise: mm - Math.sqrt(mm * mm - spanMm * spanMm / 4) }); }, { min: 50 }), el('span', { className: 'bc-sub' }, ' ' + t('res.rf.radius.note')));
          field(t('res.rf.springs'), select([['long', t('res.rf.springs.long')], ['short', t('res.rf.springs.short')]], sh.springs, 'data-mp-rfsprings', (v) => shapeRun({ springs: v })));
          field(t('res.rf.eaveover'), lenInput(d.overhang, 'data-mp-rfover', (mm) => run({ overhang: mm }), { allowZero: true }));
        }
        if (sh && sh.kind === 'profile') {   // MW.1054: a roof from a drawn profile
          try { const wl0 = data.levels.find((l) => l.guid === d.walls), o0 = wl0 && roofOutline(d, loopsOf(ed(), wl0.id)); if (o0) { const g0 = roofGeometry(o0.poly, edgeKinds(o0.poly, (data.walls || []).filter((x) => x.storey === wl0.id), d), { thickness: d.thickness, plate: 0 }); if (!g0.error) { rows.push(el('dt', {}, t('res.rp.area')), el('dd', { 'data-mp-rfarea': '' }, fmtArea(g0.area, S.units))); rows.push(el('dt', {}, t('res.rf.arc')), el('dd', { 'data-mp-rfarc': '' }, L(g0.arcLength))); } else rows.push(el('dt', {}, t('model.rf.ends')), el('dd', { className: 'bc-err' }, t(g0.error))); } } catch (e) { /* no outline yet */ }
          field(t('res.rf.profile'), select(profs.map((p) => [p.id, p.name]).concat(profs.some((p) => p.id === sh.profile) ? [] : [[sh.profile, sh.profile || '-']]), sh.profile, 'data-mp-rfprofile', (v) => run({ shape: { profile: v } }, { onError: shapeBack })));
          rows.push(el('dt', {}, t('res.rf.rise')), el('dd', { 'data-mp-rfprise': '' }, L(sh.rise)));
          rows.push(el('dt', {}, t('res.rf.drawn')), el('dd', { 'data-mp-rfpwide': '', className: sh.gone ? 'bc-err' : '' }, sh.gone ? t('res.rf.profile.gone') : t('res.rf.drawn.v', { w: L(sh.width) })));
          field(t('res.rf.springs'), select([['long', t('res.rf.springs.long')], ['short', t('res.rf.springs.short')]], sh.springs, 'data-mp-rfsprings', (v) => shapeRun({ springs: v })));
          const fl = el('input', { type: 'checkbox', checked: !!sh.flip, 'data-mp-rfflip': '' });
          fl.addEventListener('change', () => shapeRun({ flip: fl.checked }));
          field(t('res.rf.flip'), el('label', {}, fl, ' ' + t('res.rf.flip.on')));
          field(t('res.rf.eaveover'), lenInput(d.overhang, 'data-mp-rfover', (mm) => run({ overhang: mm }), { allowZero: true }));
          rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub', 'data-mp-rfpnote': '' }, t('res.rf.profile.note')));
        }
        if (sh && sh.kind === 'mansard') {
          const num = (val, attr, fn) => { const i = el('input', { type: 'text', className: 'bc-input bc-num', value: fmtPitch(val, S.units), [attr]: '' }); i.addEventListener('change', () => { const deg = parsePitch(i.value); if (deg > 1 && deg < 89.5) fn(deg); else { host.status(t('model.err.pitch'), true); i.value = i.defaultValue; } }); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } }); return i; };
          field(t('res.rf.lower'), num(sh.lower, 'data-mp-rflower', (deg) => shapeRun({ lower: deg })));
          field(t('res.rf.upper'), num(sh.upper, 'data-mp-rfupper', (deg) => shapeRun({ upper: deg })));
          field(t('res.rf.break'), lenInput(sh.brk, 'data-mp-rfbreak', (mm) => shapeRun({ brk: mm }), { min: 100 }));
          field(t('res.rf.eaveover'), lenInput(d.overhang, 'data-mp-rfover', (mm) => run({ overhang: mm }), { allowZero: true }));   // 0.15 MW.613
        }
        if (sh && sh.kind === 'barrel') {
          const gb = el('input', { type: 'checkbox', checked: sh.barsAlong > 0 && sh.barsAcross > 0, 'data-mp-rfglazed': '' });
          gb.addEventListener('change', () => shapeRun(gb.checked ? { barsAlong: 1000, barsAcross: 1000 } : { barsAlong: 0, barsAcross: 0 }));
          field(t('res.rp.glazed'), el('label', {}, gb, ' ' + t('res.rp.glazed.on')));
          if (sh.barsAlong > 0 && sh.barsAcross > 0) {
            field(t('res.rp.bars.along'), lenInput(sh.barsAlong, 'data-mp-rfbaralong', (mm) => shapeRun({ barsAlong: mm }), { min: 100 }));
            field(t('res.rp.bars.across'), lenInput(sh.barsAcross, 'data-mp-rfbaracross', (mm) => shapeRun({ barsAcross: mm }), { min: 100 }));
            field(t('res.rp.bar.width'), lenInput(sh.barW, 'data-mp-rfbarw', (mm) => shapeRun({ barW: mm }), { min: 5 }));
            field(t('res.rp.bar.depth'), lenInput(sh.barD, 'data-mp-rfbard', (mm) => shapeRun({ barD: mm }), { min: 5 }));
            try { const wl1 = data.levels.find((l) => l.guid === d.walls), o1 = wl1 && roofOutline(d, loopsOf(ed(), wl1.id)); const g1 = o1 && roofGeometry(o1.poly, edgeKinds(o1.poly, (data.walls || []).filter((x) => x.storey === wl1.id), d), { thickness: d.thickness, plate: 0 }); const gz = g1 && g1.barrel?.glass; if (gz) rows.push(el('dt', {}, t('res.rp.panes')), el('dd', { 'data-mp-rfpanes': '' }, t('res.rp.panes.v', { n: gz.count, cols: gz.cols, rows: gz.rows, w: L(gz.paneW), h: L(gz.paneH) }))); } catch (e) { /* none */ }
          }
        }
        const wl = data.levels.find((l) => l.guid === d.walls);
        const ws = wl ? (data.walls || []).filter((w) => w.storey === wl.id) : [];
        const o = wl && roofOutline(d, loopsOf(ed(), wl.id));
        const kinds = o ? edgeKinds(o.poly, ws, d) : [];
        if (!sh) {
        const pi = el('input', { type: 'text', className: 'bc-input bc-num', value: fmtPitch(d.pitch, S.units), 'data-mp-rfpitch': '' });
        pi.addEventListener('change', () => { const deg = parsePitch(pi.value); if (deg > 1 && deg < 80) run({ pitch: deg, edges: formatEdges(new Map([...parseEdges(d.edges)].map(([k, v]) => [k, v.kind === 'pitch' ? { kind: 'pitch', overhang: v.overhang } : v]))) || ' ' }); else { host.status(t('model.err.pitch'), true); pi.value = pi.defaultValue; } });
        pi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); pi.blur(); } });
        field(t('model.rf.pitch'), pi);
        field(t('model.rf.overhang'), lenInput(d.overhang, 'data-mp-rfover', (mm) => run({ overhang: mm }), { allowZero: true }));
        // RC.1: gable overhang, presets incl. shed, plate height, fascia, soffit, and each wall's own setting
        field(t('res.rf.rake'), lenInput(Number.isFinite(d.rake) ? d.rake : d.overhang, 'data-mp-rfrake', (mm) => run({ rake: mm }), { allowZero: true }));
        }
        if (!sh) {
        const sig = kinds.map((k) => k.kind).join(',');
        const custom = kinds.some((k) => k.kind === 'pitch' && Math.abs(k.pitch - d.pitch) > 1e-6);
        const presetSig = (v) => { const m = o && presetEdges(o.poly, edgeWallsFor(d, ws), v, null); return m ? edgeKinds(o.poly, ws, { ...d, edges: formatEdges(m), gables: [] }).map((k) => k.kind).join(',') : null; };
        let cur = '';
        if (!custom) for (const v of ['hip', 'gable-short', 'gable-long']) if (presetSig(v) === sig) { cur = v; break; }
        if (!cur && !custom && kinds.filter((k) => k.kind === 'pitch').length === 1 && kinds.every((k) => k.kind !== 'none')) cur = 'shed';
        field(t('model.rf.ends'), select([['', t('res.rf.custom')], ['hip', t('model.rf.hip')], ['gable-short', t('model.rf.gable.short')], ['gable-long', t('model.rf.gable.long')], ['shed', t('res.rf.shed')]], cur, 'data-mp-rfends', (v) => {
          if (!v) return;
          const m = o ? presetEdges(o.poly, edgeWallsFor(d, ws), v, v === 'shed' ? shedLow(o.poly, kinds) : null) : null;
          if (!m) { host.status(t('model.err.gable4'), true); renderProps(); return; }
          run({ edges: formatEdges(keepOverhangs(m, parseEdges(d.edges))) || ' ', gables: [] });
        }));
        field(t('res.rf.plate'), lenInput(d.plate > 0 ? d.plate : NaN, 'data-mp-rfplate', (mm) => run({ plate: mm }), { allowZero: true }), el('span', { className: 'bc-sub' }, ' ' + t('res.rf.plate.auto')));
        field(t('res.rf.fascia'), lenInput(d.fascia, 'data-mp-rffascia', (mm) => run({ fascia: mm }), { allowZero: true }));
        const so = el('input', { type: 'checkbox', checked: !!d.soffit, 'data-mp-rfsoffit': '' });
        so.addEventListener('change', () => run({ soffit: so.checked }));
        field(t('res.rf.soffit'), el('label', {}, so, ' ' + t('res.rf.soffit.on')));
        // 0.15 MW.613: panes and bars on the planes of a pitched roof (not a barrel: it has its own glazing above)
        if (!(sh && (sh.kind === 'barrel' || sh.kind === 'profile'))) {
          const gz = d.glazing, zcb = el('input', { type: 'checkbox', checked: !!gz, 'data-mp-rfglz': '' });
          zcb.addEventListener('change', () => run({ glazing: zcb.checked ? { on: true, edges: 'all' } : null }));
          field(t('glz.label'), el('label', {}, zcb, ' ' + t('glz.on')));
          if (gz) {
            const gs = (ch) => run({ glazing: ch });
            const pickable = kinds.map((k, i) => [i, k]).filter(([, k]) => k.kind === 'pitch');
            // several planes: a tick per pitched plane (edges = the list of ticked outline edges)
            field(t('glz.planes'), select([['all', t('glz.planes.all')], ['pick', t('glz.planes.pick')]], gz.edges === 'all' ? 'all' : 'pick', 'data-mp-rfglzplanes', (v) => gs({ edges: v === 'all' ? 'all' : (pickable.length ? [pickable[0][0]] : 'all') })));
            if (gz.edges !== 'all') {
              const ticks = el('span', {});
              for (const [i] of pickable) {
                const pc = el('input', { type: 'checkbox', checked: gz.edges.includes(i), 'data-mp-rfglzplane': String(i) });
                pc.addEventListener('change', () => { const set = new Set(gz.edges); if (pc.checked) set.add(i); else set.delete(i); if (!set.size) { pc.checked = true; host.status(t('glz.err.none'), true); return; } gs({ edges: [...set].sort((a, b) => a - b) }); });
                ticks.append(el('label', { style: 'margin-right:.6em;white-space:nowrap' }, pc, ' ' + t('glz.plane.n', { n: i + 1 })));
              }
              field('', ticks);
            }
            field(t('res.rp.bars.along'), lenInput(gz.along, 'data-mp-rfglzalong', (mm) => gs({ along: mm }), { min: 200 }));
            field(t('res.rp.bars.across'), lenInput(gz.across, 'data-mp-rfglzacross', (mm) => gs({ across: mm }), { min: 200 }));
            field(t('res.rp.bar.width'), lenInput(gz.barW, 'data-mp-rfglzbarw', (mm) => gs({ barW: mm }), { min: 10 }));
            field(t('res.rp.bar.depth'), lenInput(gz.barD, 'data-mp-rfglzbard', (mm) => gs({ barD: mm }), { min: 20 }));
          }
        }
        }
        // 0.15 MW.613: gutters along the eaves and a downpipe from each outlet (res-gutters.js): kept with the roof
        {
          const gt = d.gutters, gcb = el('input', { type: 'checkbox', checked: !!gt, 'data-mp-rfgutters': '' });
          gcb.addEventListener('change', () => run({ gutters: gcb.checked ? { on: true } : null }));
          field(t('gut.label'), el('label', {}, gcb, ' ' + t('gut.on')));
          if (gt) {
            const gs = (ch) => run({ gutters: ch });
            field(t('gut.profile'), select([['half', t('gut.profile.half')], ['box', t('gut.profile.box')]], gt.profile, 'data-mp-rfgutprofile', (v) => gs({ profile: v })));
            field(t('gut.width'), lenInput(gt.width, 'data-mp-rfgutwidth', (mm) => gs({ width: mm }), { min: 50 }));
            const fi = el('input', { type: 'text', className: 'bc-input bc-num', value: String(Math.round(gt.fall * 10000) / 100), size: 5, 'data-mp-rfgutfall': '', 'aria-label': t('gut.fall') });
            fi.addEventListener('change', () => { const v = parseFloat(String(fi.value).replace(',', '.')) / 100; if (Number.isFinite(v) && v >= 0 && v <= 0.05) gs({ fall: v }); else { host.status(t('gut.err.fall'), true); fi.value = fi.defaultValue; } });
            fi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fi.blur(); } });
            field(t('gut.fall'), fi, el('span', { className: 'bc-sub' }, ' %'));
            field(t('gut.pipe'), select([['round', t('gut.pipe.round')], ['square', t('gut.pipe.square')]], gt.pipe, 'data-mp-rfgutpipe', (v) => gs({ pipe: v })));
            field(t('gut.pipesize'), lenInput(gt.pipeSize, 'data-mp-rfgutpipesize', (mm) => gs({ pipeSize: mm }), { min: 40 }));
            field(t('gut.to'), select([['ground', t('gut.to.ground')], ...levels.map((l) => [l.guid, l.name])], gt.to, 'data-mp-rfgutto', (v) => gs({ to: v })));
            // the picked eaves, the outlets clicked on a gutter, and the roof type that keeps these settings for new roofs (res-gutters-ui.js)
            let gplan = null;
            try { gplan = o ? roofGeometry(o.poly, kinds, { thickness: d.thickness, fascia: d.fascia, soffit: d.soffit }) : null; } catch (e) { gplan = null; }
            mountGutterPicks({ gt, plan: gplan, S, host, t, el, field, run: gs2(run), drawOverlay, fmtLen: L, wlId: wl?.id });
          }
        }
        // MW.613 / MW.1708: the roof type keeps this roof's eaves and gutters; the type's set goes onto every roof of the type
        if (d.typeKey) {
          const writer = () => new ModelWriter(ed().W, ed().api, ed().mid);
          const tyName = typeName(elementType('roof', d.typeKey, ed()?.mid != null ? writer() : null) || { key: d.typeKey });
          const keep = button(t('gut.type.save'), 'data-mp-rfguttype', () => {
            const ty = elementType('roof', d.typeKey, writer());
            if (!ty) { host.status(t('gut.type.none'), true); return; }
            commit(saveElementType({ ...ty, eaves: eavesOfRoof(d), gutters: typeGutters(d.gutters) }), { label: t('eaves.kept'), verb: t('eaves.kept') });
          });
          const apply = button(t('eaves.apply'), 'data-mp-rfapplytype', () => {
            let rep = null;
            const run0 = applyRoofType(d.typeKey);
            commit((e) => { const r = run0(e); rep = r.rep; return r; }, { label: t('eaves.apply'), verb: t('model.verb.changed') });
            if (rep) host.status(t('eaves.applied', { n: rep.changed, name: tyName }) + (rep.edges ? ' ' + t('eaves.applied.edges', { n: rep.edges }) : ''));
          });
          keep.title = t('eaves.keep.note', { name: tyName });
          apply.title = t('eaves.apply.note', { name: tyName });
          field(t('gut.type'), keep, apply, el('span', { className: 'bc-sub' }, ' ' + t('eaves.keep.note', { name: tyName })));
        }
        field(t('model.prop.thickness'), lenInput(d.thickness, 'data-mp-rfthick', (mm) => run({ thickness: mm }), { min: 10 }));
        if (o && !(sh && (sh.kind === 'barrel' || sh.kind === 'profile'))) {
          // one row per wall under the roof: pitched (its own pitch), gable end, or none (stops flush)
          const guids = edgeWalls(o.poly, edgeWallsFor(d, ws)), map = parseEdges(d.edges);
          const keyAt = (i) => guids[i] || '@' + i;
          // every box of a row changes its wall's entry through here, so one never drops what another set
          const setEdge = (i, patch, box) => {
            const m = new Map(map);
            if (!d.edges && d.gables.length) d.gables.forEach((gi) => m.set(keyAt(gi), { kind: 'gable' }));
            const e = edgeEntry(m.get(keyAt(i)), kinds[i].kind, patch, d.pitch);
            if (e) m.set(keyAt(i), e); else m.delete(keyAt(i));
            run({ edges: formatEdges(m) || ' ', gables: [] }, { coalesce: 'roof:' + d.guid + ':edge:' + box + ':' + i });
          };
          const list = el('ol', { className: 'bc-rf-edges', 'data-mp-rfedges': '' }, ...kinds.map((k, i) => {
            const a = o.poly[i], b = o.poly[(i + 1) % o.poly.length];
            const kind = select([['pitch', t('res.rf.k.pitch')], ['gable', t('res.rf.k.gable')], ['none', t('res.rf.k.none')]], k.kind, 'data-mp-rfedge', (v) => setEdge(i, { kind: v }, 'kind'));
            const ep = el('input', { type: 'text', className: 'bc-input bc-num', value: k.kind === 'pitch' ? fmtPitch(k.pitch, S.units) : '', size: 6, hidden: k.kind !== 'pitch' || !!sh, 'data-mp-rfedgepitch': String(i), 'aria-label': t('model.rf.pitch') });
            ep.addEventListener('change', () => { const deg = parsePitch(ep.value); if (!(deg > 1 && deg < 80)) { host.status(t('model.err.pitch'), true); ep.value = ep.defaultValue; return; } setEdge(i, { kind: 'pitch', pitch: deg }, 'pitch'); });
            ep.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ep.blur(); } });
            // the wall's own overhang: empty = the roof's (at a gable end the gable overhang), shown greyed; a mansard has one for all
            const typed = map.get(keyAt(i))?.overhang;
            const eo = el('input', { type: 'text', className: 'bc-input bc-num', value: Number.isFinite(typed) ? L(typed) : '', placeholder: k.kind === 'none' ? '' : L(k.overhang), size: 6, hidden: k.kind === 'none' || !!sh, 'data-mp-rfedgeover': String(i), 'aria-label': t('res.rf.edgeover'), title: t('res.rf.edgeover') });
            if (Number.isFinite(typed)) eo.placeholder = L(k.kind === 'gable' && Number.isFinite(d.rake) ? d.rake : d.overhang);
            eo.addEventListener('change', () => {
              if (!eo.value.trim()) { setEdge(i, { overhang: undefined }, 'over'); return; }
              const mm = parseLen(eo.value, U);
              if (!(mm >= 0 && mm <= 3000)) { host.status(t('res.rf.err.edgeover', { max: L(3000) }), true); eo.value = eo.defaultValue; return; }
              setEdge(i, { overhang: mm }, 'over');
            });
            eo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); eo.blur(); } if (e.key === 'Escape') { eo.value = eo.defaultValue; eo.blur(); } });
            const li = el('li', { 'data-mp-rfedgerow': String(i) }, el('span', { className: 'bc-sub' }, t('res.rf.edge', { len: L(Math.hypot(b[0] - a[0], b[1] - a[1])) })), ' ', kind, ' ', ep, ' ', eo);
            const hi = (on) => { S.hiEdge = on && wl.id === S.level ? [a[0], a[1], b[0], b[1]] : null; drawOverlay(); };
            li.addEventListener('mouseenter', () => hi(true)); li.addEventListener('mouseleave', () => hi(false));
            kind.addEventListener('focus', () => hi(true)); kind.addEventListener('blur', () => hi(false));
            eo.addEventListener('focus', () => hi(true)); eo.addEventListener('blur', () => hi(false));
            return li;
          }));
          rows.push(el('dt', { className: 'bc-mp-wide' }, t('res.rf.walls')), el('dd', { className: 'bc-mp-wide' }, list));
        }
      }
    } else return null;
    for (const x of exts) { try { x.elementRows?.(keys, { rows, field, button, el }); } catch (e) { console.error(e); } }   // MW.1531: Joined with (joins-ui.js)
    try { loadBearingRows(p.ext.length ? p.ext.map((q) => q.it?.guid || q.it?.GlobalId).filter(Boolean) : keys.length ? (walls.length ? walls.map((x) => x.guid) : []) : [], field, select, one(title), title); } catch (e) { /* MW.314: the field never stops the panel */ }
    return el('section', { className: 'bc-model-props', 'data-model-props': '' },
      el('h3', { className: 'bc-h' }, title), el('dl', { className: 'bc-dl bc-mp-dl' }, ...rows),
      el('p', { className: 'bc-sub' }, t('model.prop.note')));
  }
  /** The ticks of a list of levels; none ticked = the home level only. */
  function levelTicks(levels, chosenList, attr, onSet) {
    const chosen = new Set(chosenList);
    const box = el('span', { className: 'bc-through-levels', 'data-mp-showlist': '' });
    for (const l of levels) {
      const cb = el('input', { type: 'checkbox', checked: chosen.has(l.guid), [attr]: l.guid });
      cb.addEventListener('change', () => { const c = new Set(chosen); if (cb.checked) c.add(l.guid); else c.delete(l.guid); onSet([...c]); });
      box.append(el('label', { className: 'bc-sub' }, cb, ' ' + l.name + ' '));
    }
    return box;
  }
  /**
   * MW.321, MW.711: Show on levels / Drawn there as for picked walls, columns and stairs: [{ kind, x, passed }]. Only those that run
   * through another level show the field; a choice goes to every picked one, in one undo step. → false when none does.
   */
  function showFields(items, { levels, field, select, rows, commit: run, how }) {
    const on = items.filter((i) => i.passed.length);
    if (!on.length) return false;
    const passes = new Set(on.flatMap((i) => i.passed.map((l) => l.guid))), list = levels.filter((l) => passes.has(l.guid));
    const of = (kind) => items.filter((i) => i.kind === kind).map((i) => i.x.guid);
    const set = (ch) => {
      const w = of('wall'), c = of('column'), s = of('stair');
      const ops = [w.length === 1 && items.length === 1 ? changeWall(w[0], ch) : w.length ? changeWalls(w, ch) : null, c.length ? setColumnShow(c, ch) : null, s.length ? setStairShow(s, ch) : null].filter(Boolean);
      run(ops.length === 1 ? ops[0] : (editor) => ops.reduce((r, o) => mergeR(r, o(editor)), null), how);
    };
    const x0 = on[0].x, so = (x) => { const v = cleanShowOn(x.showOn); return Array.isArray(v) ? 'list' : v; };
    const sameOn = on.every((i) => so(i.x) === so(x0)), sameAs = on.every((i) => (i.x.showAs || '') === (x0.showAs || ''));
    const unset = t(on.every((i) => i.kind === 'stair') ? 'through.on.usual' : 'through.on.type');
    const onOpts = [['', unset], ['all', t('through.on.all')], ['home', t('through.on.home')], ['list', t('through.on.list')]];
    if (!sameOn) onOpts.unshift(['mixed', t('model.prop.mixed')]);
    field(t('through.on'), select(onOpts, sameOn ? so(x0) : 'mixed', 'data-mp-showon', (v) => {
      if (v === 'mixed') return;
      set({ showOn: v === 'list' ? [list[0].guid] : v });
    }));
    if (sameOn && so(x0) === 'list') rows.push(el('dt', {}, ''), el('dd', {}, levelTicks(list, cleanShowOn(x0.showOn), 'data-mp-showlevel', (c) => set({ showOn: c }))));
    field(t('through.as'), select([...(sameAs ? [] : [['mixed', t('model.prop.mixed')]]), ['', unset], ['lighter', t('through.as.lighter')], ['cut', t('through.as.cut')], ['outline', t('through.as.outline')]], sameAs ? (x0.showAs || '') : 'mixed', 'data-mp-showas', (v) => { if (v !== 'mixed') set({ showAs: v }); }));
    return true;
  }
  /** MW.711: the same two values on a column type (all its columns: `all`). */
  function typeShowFields(typeName, all, { levels, field, select, rows, commit: run, how }) {
    const passes = new Set(all.flatMap((c) => columnLevelsPassed(c, levels).map((l) => l.guid))), list = levels.filter((l) => passes.has(l.guid));
    if (!list.length) return;
    const set = (ch) => run(setColumnTypeShow(typeName, ch), how);
    const now = all[0].typeShow || {}, v = cleanShowOn(now.showOn), cur = Array.isArray(v) ? 'list' : v;
    rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub' }, t('through.type', { name: typeName, n: all.length })));
    field(t('through.on'), select([['', t('through.type.unset')], ['all', t('through.on.all')], ['home', t('through.on.home')], ['list', t('through.on.list')]], cur, 'data-mp-type-showon', (x) => set({ showOn: x === 'list' ? [list[0].guid] : x })));
    if (cur === 'list') rows.push(el('dt', {}, ''), el('dd', {}, levelTicks(list, v, 'data-mp-type-showlevel', (c) => set({ showOn: c }))));
    field(t('through.as'), select([['', t('through.type.unset')], ['lighter', t('through.as.lighter')], ['cut', t('through.as.cut')], ['outline', t('through.as.outline')]], now.showAs || '', 'data-mp-type-showas', (x) => set({ showAs: x })));
  }
  /**
   * MW.314 (load-bearing.js): the Load-bearing field for walls, floors, slabs, columns and beams, and the default of a wall type.
   * One undo step for the whole pick; "By type" hands an element back to its type's default.
   */
  function loadBearingRows(guids, field, select, how, title) {
    if (!guids.length) return;
    const w = new ModelWriter(ed().W, ed().api, ed().mid), reads = guids.map((g) => { const id = w.byGuid(g); return id ? loadBearingOf(w, id) : null; });
    if (reads.some((r) => !r)) return;
    const first = reads[0], same = reads.every((r) => r.value === first.value && r.source === first.source);
    const word = (v) => (v === true ? t('lb.yes') : v === false ? t('lb.no') : t('lb.unset'));
    const opts = [['yes', t('lb.yes')], ['no', t('lb.no')]];
    const anyType = reads.some((r) => r.source === 'type');
    if (anyType || reads.some((r) => r.source === 'own' && r.typeKey && typeHasDefault(w, r))) opts.push(['type', t('lb.bytype.option')]);
    if (!same) opts.unshift(['', t('lb.mixed')]);
    if (same && first.value === null) opts.unshift(['', t('lb.unset')]);
    const cur = !same ? '' : first.value === null ? '' : first.source === 'type' ? 'type' : first.value ? 'yes' : 'no';
    const pickedValue = (v) => (v === 'yes' ? true : v === 'no' ? false : null);
    const sel = select(opts.map(([v, l]) => [v, v === 'type' && same && first.source === 'type' ? t('lb.bytype', { value: word(first.value) }) : l]), cur, 'data-mp-loadbearing', (v) => {
      if (v === '' ) return;
      ctx.commit(setLoadBearing(guids, pickedValue(v)), { ...how, label: t('lb.changed'), verb: t('lb.verb') });
    });
    field(t('lb.label'), sel);
    // a wall type's default: the walls of the type that were not changed by hand follow it
    const kinds = new Set(reads.map((r) => r.kind)), keys = new Set(reads.map((r) => r.typeKey));
    if (kinds.size === 1 && keys.size === 1 && first.typeKey) {
      const kind = first.kind, tk = first.typeKey, now = typeDefaults(w).get(kind + ':' + tk);
      const dsel = select([['', t('lb.typedefault.none')], ['yes', t('lb.yes')], ['no', t('lb.no')]], now === undefined ? '' : now ? 'yes' : 'no', 'data-mp-lbtype', (v) => {
        ctx.commit(setTypeDefault(kind, tk, v === '' ? null : v === 'yes'), { ...how, label: t('lb.changed'), verb: t('lb.verb') });
      });
      field(t('lb.typedefault'), dsel, el('span', { className: 'bc-sub' }, ' ' + t('lb.typedefault.hint')));
    }
  }
  const typeHasDefault = (w, r) => typeDefaults(w).has(r.kind + ':' + r.typeKey);
  /** A point just outside the roof's current low side (its one pitched edge), else its longest edge: where Shed puts the eave. */
  function shedLow(poly, kinds) {
    const n = poly.length, len = poly.map((p, i) => Math.hypot(poly[(i + 1) % n][0] - p[0], poly[(i + 1) % n][1] - p[1]));
    const p1 = kinds.filter((k) => k.kind === 'pitch').length === 1 ? kinds.findIndex((k) => k.kind === 'pitch') : len.indexOf(Math.max(...len));
    const a = poly[p1], b = poly[(p1 + 1) % n];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }
  /** The face's ends of a wall along it, from the joined outline of its storey's walls. */
  function faceEndsOf(wall, face) {
    if (!S.outlines.has(wall.guid) || wall.storey !== S.level) {
      const here = (S.data?.walls || snapshotModel(ed()).walls).filter((w) => w.storey === wall.storey);
      const o = wallOutlines(here.map((w) => ({ key: w.guid, a: w.a, b: w.b, t: w.t, bulge: w.bulge, off: w.joinOff, ts: w.ts, te: w.te, fix: w.fix })));
      const keep = S.outlines; S.outlines = o; const r = faceEnds(wall, face); S.outlines = keep; return r;
    }
    return faceEnds(wall, face);
  }
  const mergeR = (a, b) => (!a ? b : { ...b, journal: mergeJournals(a.journal, b.journal) });

  function renderProps() { if (MS.propsHost) decorate(MS.propsHost); }
  function decorate(container) {
    MS.propsHost = container;
    container.querySelector('[data-model-props]')?.remove();
    let block = null;
    try { block = propsBlock(); } catch (e) { console.error(e); }
    try { window.bimcraftAdopt?.decorate(container); } catch (e) { console.error(e); }   // MW.767: Make editable, for a picked wall another program wrote
    // 0.12.2 FX.716: Pinned, for anything picked (modify-ui.js pinState / pinPicked): inside the tools' own block when there is one
    container.querySelector('[data-model-pin]')?.remove();
    try {
      const ps = window.bimcraftModify?.pinState?.();
      if (ps && ps.n) {
        const box = el('input', { type: 'checkbox', 'data-model-pin-box': '' });
        box.checked = ps.pinned === ps.n; box.indeterminate = ps.pinned > 0 && ps.pinned < ps.n;
        box.addEventListener('change', () => window.bimcraftModify.pinPicked(box.checked));
        const row = el('label', { className: 'bc-check', 'data-model-pin': '', title: t('model.pin.prop.title'), style: 'display:flex;gap:.5rem;align-items:center;margin:.5rem 0' }, box, el('span', {}, t('model.pin.prop')));
        if (block) block.append(row);
        else { const at = container.querySelector('.bc-prop-name, [data-pick-count]'); if (at) at.after(row); else container.prepend(row); }
      }
    } catch (e) { console.error(e); }
    // MW.45: Create similar: the Wall, Door, ... tool with this element's type and sizes
    container.querySelector('[data-model-similar-row]')?.remove();
    if (S.on && MS.createSimilar && selectedKeys().length) {
      const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-model-similar-btn': '', title: t('similar.title') }, t('similar.button'));
      b.addEventListener('click', () => MS.createSimilar());
      const row = el('p', { 'data-model-similar-row': '', style: 'margin:.5rem 0;display:flex;flex-wrap:wrap;gap:.35rem' }, b); // i18n-ignore: CSS
      if (MS.matchProps) row.append(el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-model-match-btn': '', title: t('match.title'), onClick: () => MS.matchProps() }, t('match.button')));   // MW.244
      const at = container.querySelector('.bc-prop-name, [data-pick-count]');
      if (at) at.after(row); else container.prepend(row);
    }
    // MW.619: Level and material, for anything picked
    container.querySelector('[data-model-relevel]')?.remove();
    try {
      const rb = S.on || MS.pv ? relevelBlock(ctx) : null;
      if (rb) { const at = container.querySelector('[data-model-similar-row], .bc-prop-name, [data-pick-count]'); if (at) at.after(rb); else container.prepend(rb); }
    } catch (e) { console.error(e); }
    // MW.1093: Keynote: picked from the project's keynote table (or Load a keynote file…), for anything picked
    container.querySelector('[data-model-keynote]')?.remove();
    try {
      const kb2 = S.on || MS.pv ? keynoteBlock(ctx) : null;
      if (kb2) { const at = container.querySelector('[data-model-relevel], [data-model-similar-row], .bc-prop-name, [data-pick-count]'); if (at) at.after(kb2); else container.prepend(kb2); }
    } catch (e) { console.error(e); }
    // MW.706: Surface pattern: where a material's pattern sits on the faces of a picked wall, floor or roof
    container.querySelector('[data-model-surface]')?.remove();
    try {
      const sb = S.on || MS.pv ? surfaceBlock(ctx) : null;
      if (sb) { const at = container.querySelector('[data-model-relevel], [data-model-similar-row], .bc-prop-name, [data-pick-count]'); if (at) at.after(sb); else container.prepend(sb); }
    } catch (e) { console.error(e); }
    // 0.13 MU.3: the picked elements' own Units, under their fields
    container.querySelector('[data-model-objunits]')?.remove();
    let ub = null;
    try { ub = S.on || MS.pv ? objectUnitsBlock(ctx) : null; } catch (e) { console.error(e); }
    const after = container.querySelector('[data-model-similar-row], .bc-prop-name, [data-pick-count]');
    for (const node of block ? [ub, block] : [ub]) if (node) { if (after) after.after(node); else container.prepend(node); }
  }

  return { renderProps, decorate };
}
