/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mui-tools.js: model-ui.js's 20 bindings for this topic, moved out of mountModel() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountMuiTools(ctx) is called once by mountModel(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountModel() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { isDraftingId } from './drafting-views.js';   // MW.236
/** MW.236: what works on a page with no model: selecting, drafting, drawn dimensions and text, measuring. */
export const DRAFTING_TOOLS = ['select', 'dline', 'darc', 'dcircle', 'dpoly', 'drect', 'dhatch', 'dmask', 'dmove', 'dalign', 'dpsave', 'dpiece', 'dinsul', 'drepeat', 'dspline', 'trim', 'wsplit', 'dimPts', 'dimChain', 'dimAngle', 'dimAddPt', 'dimRemPt', 'noteText', 'noteLeader', 'pmeasure', 'pens'];
import { t } from './i18n.js';
import { topLevelChoices, wallTypes, typeName, typeThickness, wallType } from './model-walls.js';
import { el } from './ui-util.js';
import { fmtLen, parseLen, parsePitch, fmtPitch, fmtArea, lenWhy } from './model-units.js';
import { handKind, openingType, libraryBase, openingTypeName, ROOF_WINDOW } from './model-openings.js';
import { previewModel } from './opening-preview.js';   // MW.86: the picture in the Door and Window options
import { openingPicture } from './opening-preview-ui.js';
import { openingFamilies, familyWriter, readFamilies } from './family-ops.js';
import { favouritesFirst, recordFor, recordSizes } from './favourite-families-ui.js';   // MW.750
import { resolve as resolveFavourite } from './favourite-families.js';   // MW.750
import { familyFor, sizeValues, sizeKey } from './family-model.js';
import { ModelWriter } from './model-write.js';
import { elementType } from './element-types.js';   // 0.16 MW.1708: the Roof tool takes the chosen type's eaves
import { CONSTRUCTIONS, startFloor } from './floor-frame.js';   // 0.12 DOME.30
import { isMetric } from './display-units.js';
import { snapshotModel, changeDerived, placeFloor, placeCeiling, placeRoof } from './model-ops.js';
import { FLOOR_KINDS } from './model-slabs.js';
import { formatEdges, parseEdges, ROOF_DEFAULTS, presetEdges, roofGeometry, edgeKinds } from './res-roof.js';
import { loopAt, labelPoint } from './model-rooms.js';
import { memberProfiles } from './struct-types.js';   // MW.1054: the project's drawn profiles for a roof from a profile
import { sectionOfProfile } from './res-roofcurved.js';
import { inPoly } from './model-plan.js';
import { libraryFrame } from './ifc-place.js';

export function mountMuiTools(ctx) {
  const { MS, root, ui, S, exts, extTool, ed, kb, endChain, drawOverlay, commit, host } = ctx;

  // ---- tools ----
  /** MW.236: in a drafting view the model's tools are off: their buttons say so (aria-disabled) and choosing one says why. */
  function markDraftingTools() {
    const dv = isDraftingId(S.callout);
    for (const b of ui.tools) {
      const off = dv && !DRAFTING_TOOLS.includes(b.dataset.mtool);
      if (off) b.setAttribute('aria-disabled', 'true'); else if (b.classList.contains('bc-dv-off')) b.removeAttribute('aria-disabled');   // only what this set
      b.classList.toggle('bc-dv-off', off);
    }
  }
  function setTool(name) {
    markDraftingTools();
    if (isDraftingId(S.callout) && !DRAFTING_TOOLS.includes(name)) { host.status(t('model.dv.nomodeltool'), true); name = 'select'; }
    if (S.libFor && name !== S.libFor) { delete S.open[S.libFor]?.lib; S.libFor = null; try { fillOpeningOpts(); } catch (e) { /* the options row is not up yet */ } }   // 2026-11-02: another tool puts a Library door / window down
    S.tool = name;
    for (const b of ui.tools) b.setAttribute('aria-pressed', b.dataset.mtool === name ? 'true' : 'false');
    const xw = extTool(name);   // 0.9 WT.2 (wall-tools-ui.js): the wall recipes (rectangle, polygon, arcs, pick, trace) use the Wall row too
    if (ui.wallOpts) ui.wallOpts.hidden = name !== 'wall' && !(typeof xw?.wallRow === 'function' ? xw.wallRow(name) : xw?.wallRow);
    if (ui.wallShape) ui.wallShape.value = xw?.wallShape?.(name) || S.wall.shape;
    for (const [k, row] of Object.entries(ui.oOpts)) if (row) row.hidden = name !== k;
    for (const k of ['floor', 'ceiling', 'roof']) { const row = root.querySelector(`[data-mopts="${k}"]`); if (row) row.hidden = name !== k; }
    for (const row of root.querySelectorAll('[data-mopts]')) if (!['wall', 'door', 'window', 'floor', 'ceiling', 'roof'].includes(row.dataset.mopts)) row.hidden = row.dataset.mopts !== name;
    const xt = extTool(name);
    S.hover = null;
    if (ui.typedRow) ui.typedRow.hidden = name === 'select';
    const typedLabel = ui.typed?.closest('label');
    if (typedLabel) typedLabel.hidden = name === 'floor' || name === 'ceiling' || name === 'roof' || (xt && !xt.typed?.(name));
    if (MS.pv) MS.pv.dragPan = name === 'select';
    ui.canvas.classList.toggle('is-drawing', name !== 'select');
    if (ui.hint) ui.hint.textContent = xt ? t(xt.hint?.(name) || 'res.hint.' + name) : t(name === 'wall' && S.wall.shape === 'arc' ? 'comforts.hint.arcwall' : 'model.hint.' + name);
    endChain();
    for (const x of exts) x.toolChanged?.(name);
  }

  /** 0.7 BIM-MLWALL: where the walls being drawn end up: the level above, a level further up ('level:<GlobalId>'), or a fixed height. */
  function drawTop(above) {
    const m = /^level:(.+)$/.exec(S.wall.top || '');
    const far = m && topLevelChoices(S.data.levels, S.level).find((l) => l.guid === m[1]);
    if (far) return { topLevel: far.guid };
    return S.wall.top !== 'fixed' && above ? { topLevel: above.guid } : { height: S.wall.top === 'fixed' ? S.wall.height : ctx.level()?.height || 2438.4 };
  }
  /** The Wall tool's "up to" list: the level above, each level further up (a wall through several levels), a fixed height. */
  function fillTopOpts() {
    if (!ui.wallTop) return;
    const up = topLevelChoices(S.data.levels, S.level);
    const opts = [['level', t('model.wall.top.level')], ...up.slice(1).map((l) => ['level:' + l.guid, t('model.wall.top.upto', { name: l.name })]), ['fixed', t('model.wall.top.fixed')]];
    if (!opts.some((o) => o[0] === S.wall.top)) S.wall.top = 'level';
    ui.wallTop.replaceChildren(...opts.map(([v, label]) => el('option', { value: v, selected: v === S.wall.top }, label)));
    ui.wallH.hidden = S.wall.top !== 'fixed';
  }
  function fillWallOpts() {
    fillTopOpts();
    if (!ui.wallType) { if (ui.wallH && document.activeElement !== ui.wallH) ui.wallH.value = fmtLen(S.wall.height, S.units); return; }
    const types = wallTypes(famW());
    if (!types.some(x => x.key === S.wall.typeKey)) S.wall.typeKey = types[0].key;
    const signature = types.map(x => x.key + ':' + typeName(x) + ':' + typeThickness(x) + ':' + (x.lod || '')).join('|');
    if (ui.wallType.dataset.signature !== signature) {
      ui.wallType.dataset.signature = signature;
      ui.wallType.replaceChildren(...types.map((x) => el('option', { value: x.key, selected: x.key === S.wall.typeKey }, typeName(x) + ' (' + fmtLen(typeThickness(x), S.units) + ')' + ctx.lodTag(x))));   // 0.10 BK.16: + the type's LOD tag
    }
    if (document.activeElement !== ui.wallType) ui.wallType.value = S.wall.typeKey;
    if (ui.wallType.dataset.bound) { if (ui.wallH && document.activeElement !== ui.wallH) ui.wallH.value = fmtLen(S.wall.height, S.units); return; }
    ui.wallType.dataset.bound = '1';
    ui.wallType.addEventListener('change', () => { endChain(); S.wall.typeKey = ui.wallType.value; drawOverlay(); });
    for (const [input, key] of [[ui.wallRef, 'reference'], [ui.wallSide, 'side'], [ui.wallShape, 'shape']]) input?.addEventListener('change', () => {
      // 0.9 WT.2: the other shapes are recipes (wall-tools-ui.js), each its own tool behind this one list
      if (key === 'shape' && !['straight', 'arc'].includes(input.value)) { const xs = exts.find((x) => x.shapeTool?.(input.value)); if (xs) { endChain(); setTool(xs.shapeTool(input.value)); } return; }
      if (key === 'shape' && S.tool !== 'wall') { S.wall.shape = input.value; setTool('wall'); return; }
      endChain(); S.wall[key] = input.value; if (ui.hint && S.tool === 'wall') ui.hint.textContent = t(S.wall.shape === 'arc' ? 'comforts.hint.arcwall' : 'model.hint.wall'); drawOverlay(); });
    ui.wallTop.addEventListener('change', () => { S.wall.top = ui.wallTop.value; ui.wallH.hidden = S.wall.top !== 'fixed'; });   // 'level' | 'level:<guid>' | 'fixed'
    ui.wallH.addEventListener('change', () => { const mm = parseLen(ui.wallH.value, S.units); if (mm > 100) { S.wall.height = mm; host.status(t('model.wall.height') + ': ' + fmtLen(mm, S.units)); } else host.status(lenWhy(t), true); ui.wallH.value = fmtLen(S.wall.height, S.units); });
    ui.wallH.hidden = S.wall.top !== 'fixed';
    ui.wallH.value = fmtLen(S.wall.height, S.units);
  }

  // ---- MW.86: the picture of the next door or window (the options bar's thumbnail and pop-out, the Properties palette while placing) ----
  const openPics = { door: new Set(), window: new Set() }, openShow = {};
  /** The next door / window of the tool in a wall, as opening-preview.js draws it (null for a Library one, which has its own body). */
  function nextOpeningModel(kind) {
    const o = S.open[kind];
    return !o || o.lib ? null : previewModel({ kind, typeKey: o.typeKey, width: o.width, height: o.height, sill: o.sill || 0, hand: o.hand, face: o.face || 'left', offset: o.width * 0.8 }, { t: 203.2, len: o.width * 2.6, extSide: 'left' });
  }
  function pickNextOpening(kind, z) {
    const o = S.open[kind];
    if (z.sets.hand) o.hand = z.sets.hand; if (z.sets.face) o.face = z.sets.face;
    if (S.hover && S.tool === kind) S.hover.hand = o.hand;
    drawOverlay();
    if (openShow[kind]) openShow[kind](); else S.openPic?.[kind]?.();
  }
  /** One picture of the next door / window, kept up to date with the tool: size 'props' | 'bar' | 'pop' | 'thumb' → { root, refresh, svg }. */
  function openingPictureFor(kind, size = 'props') {
    const pic = openingPicture({ size, model: () => nextOpeningModel(kind), pick: (z) => pickNextOpening(kind, z) });
    openPics[kind].add(pic.refresh);
    return pic;
  }
  /** The options bar's slot: a small button showing the picture (not clickable itself) and the full picture in a pop-out under it. */
  function barThumb(kind) {
    const thumb = openingPictureFor(kind, 'thumb');
    thumb.svg.setAttribute('tabindex', '-1'); thumb.svg.setAttribute('aria-hidden', 'true'); thumb.svg.removeAttribute('role');
    const btn = el('button', { type: 'button', className: 'opv-tbtn', title: t('opv.thumb.title'), 'aria-expanded': 'false', 'data-model-opv-thumb': kind }, thumb.root);
    const pop = el('div', { className: 'opv-popout', role: 'dialog', 'aria-label': t('opv.title'), hidden: true, 'data-model-opv-pop': kind });
    const big = openingPictureFor(kind, 'pop');
    pop.append(big.root);
    const place = () => { const r = btn.getBoundingClientRect(); pop.style.left = Math.max(4, Math.min(r.left, window.innerWidth - pop.offsetWidth - 4)) + 'px'; pop.style.top = (r.bottom + 4) + 'px'; };
    const outside = (e) => { if (!pop.contains(e.target) && !btn.contains(e.target)) close(); };
    // Esc closes the pop-out only (the tool stays on): caught first, on window in the capture phase, as plan-group-ui.js does
    const esc = (e) => { if (e.key === 'Escape' && !pop.hidden) { e.preventDefault(); e.stopImmediatePropagation(); close(); btn.focus({ preventScroll: true }); } };
    function close() {
      if (pop.hidden) return;
      pop.hidden = true; btn.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', esc, true); window.removeEventListener('resize', close);
    }
    function open() {
      document.body.append(pop);   // fixed, outside the bar: the options row clips what hangs below it
      big.refresh(); pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); place();
      document.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', esc, true); window.addEventListener('resize', close);
      big.svg.focus({ preventScroll: true });
    }
    btn.addEventListener('click', () => (pop.hidden ? open() : close()));
    // the thumbnail hides with the picture (a Library door or window has none); the pop-out closes when the tool changes
    openPics[kind].add(() => { btn.hidden = thumb.root.hidden; if (btn.hidden || S.tool !== kind) close(); });
    return btn;
  }

  function fillOpeningOpts() {
    for (const kind of ['door', 'window']) {
      const sel = root.querySelector(`[data-model-otype="${kind}"]`), wIn = root.querySelector(`[data-model-ow="${kind}"]`), hIn = root.querySelector(`[data-model-oh="${kind}"]`);
      if (!sel) continue;
      const o = S.open[kind], sill = kind === 'window' ? root.querySelector('[data-model-osill]') : null;
      // 2026-12-04: the docked layouts move the options row above <main>, outside root: look in the whole page too (workspace-bimcraft.js toolOptions)
      const inPage = (sel) => root.querySelector(sel) || document.querySelector(sel);
      const flipBtn = inPage(`[data-mopts="${kind}"] [data-model-flip]`);
      const show = () => {
        if (document.activeElement !== wIn) wIn.value = fmtLen(o.width, S.units); if (document.activeElement !== hIn) hIn.value = fmtLen(o.height, S.units); if (sill && document.activeElement !== sill) sill.value = fmtLen(o.sill, S.units);
        // 0.6 BIM-F2: a type with no hand (fixed, hung, picture, double doors) has nothing to flip
        // MW.86: the picture of the door or window in a wall: a click sets the hand (and the side) of the next one placed
        const slot = inPage(`[data-model-opv="${kind}"]`), freeBtn = inPage(`[data-model-opv-free="${kind}"]`);
        openShow[kind] = show;
        S.openPic = S.openPic || {};
        if (slot && !S.openPic[kind]) {
          S.openPic[kind] = () => { for (const r of openPics[kind]) r(); };
          // 2026-12-04 (owner): the options bar holds a thumbnail the bar's height, a fixed width so Flip never moves; a click opens the full picture under it
          slot.replaceChildren(barThumb(kind));
          if (freeBtn) freeBtn.addEventListener('click', () => { delete S.open[kind].face; drawOverlay(); openShow[kind](); });
        }
        S.openPic[kind]?.();   // every picture of it: the bar's thumbnail and pop-out, the Properties palette's
        if (freeBtn) freeBtn.hidden = !o.face;
        const hk = handKind(openingType(o.typeKey));
        if (flipBtn) { flipBtn.hidden = !hk; flipBtn.title = t(hk === 'hinges' ? 'model.ot.flip.title' : 'model.ot.flip.slide.title'); }
        // 2026-11-02: holding a Library door / window, the list names it and its size can't be typed (it is the size it was made)
        let libOpt = sel.querySelector('option[value="__lib"]');
        if (o.lib) {
          if (!libOpt) { libOpt = el('option', { value: '__lib' }); sel.prepend(libOpt); }
          libOpt.textContent = t('model.lib.option', { name: o.lib.item.name });
          sel.value = '__lib';
        } else if (libOpt) { libOpt.remove(); sel.value = o.family || o.typeKey; }
        const lst = o.lib?.stretch || [];
        if (wIn) wIn.disabled = !!o.lib && !lst.includes('x');
        if (hIn) hIn.disabled = !!o.lib && !lst.includes('z');
        const zs = root.querySelector(`[data-model-osize="${kind}"]`); if (zs) zs.disabled = !!o.lib;
      };
      // 0.6 DC.114: the list is the families of that kind (the starter kinds, then the file's own), and beside it their sizes
      // MW.750: favourites first; a chosen favourite that has been copied in is now the project's family
      const held = recordFor(o.family);
      if (held && famW()) { const got = resolveFavourite(famW(), held); if (got.inProject) o.family = got.key; }
      const own = [...openingFamilies(famW(), kind), ...(kind === 'window' ? [{ key: ROOF_WINDOW.key, name: openingTypeName(ROOF_WINDOW) }] : [])];
      const fams = favouritesFirst(famW(), own, (r) => r.host === 'wall' && r.kind === kind), sig = fams.map((f) => f.key + '=' + f.name).join('|');
      if (sel.dataset.sig !== sig) {
        sel.dataset.sig = sig;
        if (!fams.some((f) => f.key === (o.family || o.typeKey))) { o.family = o.typeKey; o.values = {}; }
        sel.replaceChildren(...fams.map((x) => el('option', { value: x.key, selected: x.key === (o.family || o.typeKey) }, x.name)));
      }
      let sizeSel = root.querySelector(`[data-model-osize="${kind}"]`);
      if (!sizeSel) {
        sizeSel = el('select', { className: 'bc-mb-select field-cc', 'data-model-osize': kind, 'aria-label': t('fam.size'), title: t('fam.size') });
        sel.closest('label').after(el('label', {}, el('span', { className: 'visually-hidden' }, t('fam.size')), sizeSel));
        sizeSel.addEventListener('change', () => {
          const z = toolSizes(kind).find((x) => x.key === sizeSel.value);
          if (z) { o.values = { ...z.values }; o.width = z.values.Width; o.height = z.values.Height; show(); drawOverlay(); }
        });
      }
      if (!sel.dataset.bound) {
        sel.dataset.bound = '1';
        sel.addEventListener('change', () => {
          const key = sel.value, ty = openingType(key);
          if (key === '__lib') return;
          delete o.lib;   // a type of ours: the Library door the tool held is put down
          if (S.libFor === kind) S.libFor = null;
          if (ty) { Object.assign(o, { typeKey: ty.key, family: ty.key, values: {}, width: ty.width, height: ty.height }); if (kind === 'window') o.sill = ty.sill; }
          else {
            const fam = recordFor(key)?.family || familyFor(famW(), key);
            if (!fam) return;
            const first = toolSizes(kind, key)[0], v = first ? first.values : sizeValues(fam, {});
            Object.assign(o, { typeKey: fam.base, family: key, values: { ...v }, width: v.Width, height: v.Height });
          }
          show(); drawOverlay();
        });
        const len = (input, key, min) => input.addEventListener('change', () => {
          if (o.lib && key !== 'sill' && !o.lib.stretch.includes(key === 'width' ? 'x' : 'z')) { host.status(t('model.lib.fixed', { name: o.lib.item.name }), true); show(); return; }   // a Library door / window is the size it was made, unless the Library lets that size be stretched
          const mm = parseLen(input.value, S.units); if (mm >= min) o[key] = mm; else host.status(lenWhy(t), true); show(); drawOverlay();
        });
        len(wIn, 'width', 100); len(hIn, 'height', 100); if (sill) len(sill, 'sill', 0);
      }
      const sizes = toolSizes(kind), cur = sizes.find((z) => near(z.values.Width, o.width) && near(z.values.Height, o.height) && Object.entries(z.values).every(([k, v]) => k === 'Width' || k === 'Height' || o.values?.[k] === undefined || near(o.values[k], v)));
      sizeSel.replaceChildren(el('option', { value: '' }, t('fam.size.typed')), ...sizes.map((z) => el('option', { value: z.key }, z.name)));
      sizeSel.value = cur ? cur.key : '';
      show();
    }
    for (const b of root.querySelectorAll('[data-model-flip]')) if (!b.dataset.bound) { b.dataset.bound = '1'; b.addEventListener('click', () => flipHand()); }
  }
  /** A writer on the open model for the family lists (null without one). */
  function famW() { if (!ed()) return null; try { const w = new ModelWriter(ed().W, ed().api, ed().mid); familyWriter(w); return w; } catch (e) { return null; } }   // 0.7: null too while the model is being rebuilt (a pointer move then asked for it)
  function projectWallType(key) { return wallType(key, famW()); }
  const near = (a, b) => Math.abs(a - b) < 0.5;
  /** The sizes the tool offers for its family (the file's sizes of it, then its own default when the file has none). */
  function toolSizes(kind, key = S.open[kind].family || S.open[kind].typeKey) {
    const w = famW(), rec = recordFor(key);   // MW.750
    const fam = rec?.family || familyFor(w, key);
    if (!fam) return [];
    const fs = rec ? { sizes: recordSizes(rec) } : w ? readFamilies(w).find((f) => f.key === key && f.source !== 'guess') : null;
    const out = (fs?.sizes || []).map((z) => ({ key: z.guid || 'legacy:' + sizeKey(fam, z.values), name: z.name, values: sizeValues(fam, z.values) }));
    const dv = sizeValues(fam, {});
    if (!out.some((z) => sizeKey(fam, z.values) === sizeKey(fam, dv))) out.push({ key: 'default', name: sizeName(dv) + ' ' + t('fam.size.default'), values: dv });
    return out;
  }
  /** A new size's name in the units the person works in ("3'-0\" × 6'-8\""). */
  const sizeName = (v) => fmtLen(v.Width, S.units) + ' × ' + fmtLen(v.Height, S.units);
  function fillSlabOpts() {
    const fl = S.slab.floor, ce = S.slab.ceiling, rf = S.slab.roof;
    const selectedRoof = () => S.data?.derived?.roofs.find((r) => r.parts.some((p) => ctx.selectedKeys().includes(kb() + p)));
    const editSelectedRoof = (changes) => {
      const r = selectedRoof();
      if (!r) return;
      const again = () => { const next = snapshotModel(ed()).derived.roofs.find((x) => x.guid === r.guid); return next?.parts.length ? [kb() + next.parts[0]] : null; };
      commit(changeDerived([r.guid], changes), { label: t('model.roof'), verb: t('model.verb.changed'), reselect: again });
    };
    const bind = (sel, fn) => { const e = root.querySelector(sel); if (e && !e.dataset.bound) { e.dataset.bound = '1'; e.addEventListener('change', () => { fn(e); drawOverlay(); }); } return e; };
    const len = (e, key, obj, min) => { const mm = parseLen(e.value, S.units); if (mm >= min) obj[key] = mm; else host.status(lenWhy(t), true); e.value = fmtLen(obj[key], S.units); };
    bind('[data-model-flmode="floor"]', (e) => { fl.mode = e.value; });
    bind('[data-model-flmode="ceiling"]', (e) => { ce.mode = e.value; });
    const consList = root.querySelector('[data-model-flcons]');   // 0.13 MW.108: the choices come from floor-frame.js, as in Properties
    if (consList && !consList.options.length) consList.append(...CONSTRUCTIONS.map(([v, key]) => Object.assign(document.createElement('option'), { value: v, textContent: t(key) })));
    const cons = bind('[data-model-flcons]', (e) => {   // 0.12 DOME.30: the construction of the floor to be placed (the starting figures; Properties changes them)
      fl.cons = e.value;
      const start = startFloor(fl.cons, isMetric(S.units));
      if (start.frame) { fl.kind = start.kind; fl.thickness = start.thickness; }
      const th = root.querySelector('[data-model-flthick]'); if (th) { th.value = fmtLen(fl.thickness, S.units); th.disabled = fl.cons === 'beamblock'; }
      const kd = root.querySelector('[data-model-flkind]'); if (kd) kd.value = fl.kind;
    });
    if (cons && document.activeElement !== cons) cons.value = CONSTRUCTIONS.some(([v]) => v === fl.cons) ? fl.cons : 'slab';
    bind('[data-model-flkind]', (e) => { fl.kind = e.value; fl.thickness = fl.cons === 'beamblock' ? fl.thickness : FLOOR_KINDS.find((x) => x.key === e.value)?.t || fl.thickness; const th = root.querySelector('[data-model-flthick]'); if (th) th.value = fmtLen(fl.thickness, S.units); });
    const th = bind('[data-model-flthick]', (e) => len(e, 'thickness', fl, 10));
    const ch = bind('[data-model-ceheight]', (e) => len(e, 'height', ce, 500));
    const pi = bind('[data-model-rfpitch]', (e) => { const d = parsePitch(e.value); if (d > 1 && d < 80) { rf.pitch = d; editSelectedRoof({ pitch: d, edges: formatEdges(new Map([...parseEdges(selectedRoof()?.edges)].map(([k, v]) => [k, v.kind === 'pitch' ? { kind: 'pitch', overhang: v.overhang } : v]))) || ' ' }); } else host.status(t('model.err.pitch'), true); e.value = fmtPitch(rf.pitch, S.units); });
    const ov = bind('[data-model-rfover]', (e) => { const mm = parseLen(e.value, S.units); if (mm >= 0) rf.overhang = mm; else host.status(lenWhy(t), true); e.value = fmtLen(rf.overhang, S.units); });
    bind('[data-model-rfends]', (e) => { rf.ends = e.value; });
    // MW.367: barrel and mansard roofs from the Roof tool: the shape, and the numbers it needs
    const shp = bind('[data-model-rfshape]', (e) => { rf.shape = e.value; fillSlabOpts(); });
    const rfNum = (sel, key, kind) => { const x = bind(sel, (e) => { if (kind === 'deg') { const d = parsePitch(e.value); if (d > 1 && d < 89.5) rf[key] = d; else host.status(t('model.err.pitch'), true); e.value = fmtPitch(rf[key], S.units); } else len(e, key, rf, 50); }); if (x && document.activeElement !== x) x.value = kind === 'deg' ? fmtPitch(rf[key], S.units) : fmtLen(rf[key], S.units); };
    rfNum('[data-model-rfrise]', 'rise'); rfNum('[data-model-rflower]', 'lower', 'deg'); rfNum('[data-model-rfupper]', 'upper', 'deg'); rfNum('[data-model-rfbreak]', 'brk');
    if (shp) { shp.value = rf.shape || ''; for (const g of root.querySelectorAll('[data-rfshape-for]')) g.hidden = g.dataset.rfshapeFor !== rf.shape; const pe = root.querySelector('[data-model-rfends]'); if (pe) pe.disabled = rf.shape === 'barrel' || rf.shape === 'profile'; }
    // MW.1054: the picker of the project's profiles, Flip, and the line that says what to do when there is none
    const prList = (() => { try { return ed() && ed().mid != null ? memberProfiles(new ModelWriter(ed().W, ed().api, ed().mid)) : []; } catch (e) { return []; } })();
    const rpf = bind('[data-model-rfprofile]', (e) => { rf.profile = e.value; });
    if (rpf) {
      if (!rf.profile || !prList.some((p) => p.id === rf.profile)) rf.profile = prList[0]?.id || '';
      const key = prList.map((p) => p.id + p.name).join('|');
      if (rpf.dataset.n !== key) { rpf.dataset.n = key; rpf.replaceChildren(...prList.map((p) => el('option', { value: p.id }, p.name))); }
      rpf.value = rf.profile;
      const note = root.querySelector('[data-model-rfprofnote]'); if (note) note.textContent = prList.length ? '' : t('res.rf.profile.none');
    }
    const rfl = bind('[data-model-rfflip]', (e) => { rf.flip = e.checked; }); if (rfl) rfl.checked = !!rf.flip;
    const fa = bind('[data-model-rffascia]', (e) => { rf.fascia = e.checked; rf.soffit = e.checked; const so = root.querySelector('[data-model-rfsoffit]'); if (so) so.checked = e.checked; editSelectedRoof({ fascia: e.checked ? ROOF_DEFAULTS.fascia : 0, soffit: e.checked }); });
    if (fa) fa.checked = rf.fascia;
    // MW.1708: gable overhang (empty = as the overhang), fascia height, soffit; a roof type's eaves fill them
    takeTypeEaves(rf);
    if (fa) fa.checked = rf.fascia;
    const rk = bind('[data-model-rfrake]', (e) => { const v = e.value.trim(), mm = v === '' ? null : parseLen(v, S.units); if (mm === null || mm >= 0) rf.rake = mm; else host.status(lenWhy(t), true); e.value = rf.rake == null ? '' : fmtLen(rf.rake, S.units); });
    if (rk && document.activeElement !== rk) rk.value = rf.rake == null ? '' : fmtLen(rf.rake, S.units);
    const fh = bind('[data-model-rffasciah]', (e) => { const mm = parseLen(e.value, S.units); if (mm >= 0) { rf.fascia = mm > 0; rf.fasciaH = mm > 0 ? mm : null; const c = root.querySelector('[data-model-rffascia]'); if (c) c.checked = rf.fascia; } else host.status(lenWhy(t), true); e.value = fmtLen(rf.fascia ? rf.fasciaH ?? ROOF_DEFAULTS.fascia : 0, S.units); });
    if (fh && document.activeElement !== fh) fh.value = fmtLen(rf.fascia ? rf.fasciaH ?? ROOF_DEFAULTS.fascia : 0, S.units);
    const so = bind('[data-model-rfsoffit]', (e) => { rf.soffit = e.checked; }); if (so) so.checked = !!rf.soffit;
    if (ce.height === null && ctx.level()) ce.height = Math.max(2000, (ctx.levelAbove() ? ctx.levelAbove().elevation - ctx.level().elevation : ctx.level().height) - 304.8);
    // MW.108: a beam-and-block floor is as thick as its beams, blocks and topping make it, so the box shows that and is not typed in
    if (fl.cons === 'beamblock') fl.thickness = startFloor('beamblock', isMetric(S.units)).thickness;
    if (th) th.disabled = fl.cons === 'beamblock';
    if (th && document.activeElement !== th) th.value = fmtLen(fl.thickness, S.units);
    if (ch && document.activeElement !== ch) ch.value = fmtLen(ce.height ?? 2438.4, S.units);
    if (pi && document.activeElement !== pi) pi.value = fmtPitch(rf.pitch, S.units);
    if (ov && document.activeElement !== ov) ov.value = fmtLen(rf.overhang, S.units);
  }
  /** The Roof tool's per-wall settings for its choice (RC.1 presets: hip, gables on the short / long sides — four-sided
   *  outlines only —, shed with its low side nearest `at`), as stored text, or null when it can't. */
  function roofEdges(poly, ends, at, storey = S.level, walls = ctx.wallsOn(storey)) {
    const m = presetEdges(poly, walls, ends, at);
    return m ? formatEdges(m) : null;
  }
  const profileShape = (rf) => {   // MW.1054: the line of the chosen profile (null = none: the roof tool then refuses with a message)
    let p = null; try { p = ed() && ed().mid != null ? memberProfiles(new ModelWriter(ed().W, ed().api, ed().mid)).find((x) => x.id === rf.profile) : null; } catch (e) { p = null; }
    const r = p ? sectionOfProfile(p.loops[0]) : { error: 'res.err.profilegone' };
    return { kind: 'profile', profile: rf.profile || '', flip: !!rf.flip, ...(r.error ? {} : { section: r.section, width: r.width }) };
  };
  const shapeOf = (rf) => (rf.shape === 'profile' ? profileShape(rf) : rf.shape === 'barrel' ? { kind: 'barrel', rise: rf.rise } : rf.shape === 'mansard' ? { kind: 'mansard', lower: rf.lower, upper: rf.upper, brk: rf.brk } : null);
  const roofOpts = (rf) => ({ thickness: ROOF_DEFAULTS.thickness, fascia: rf.fascia ? (rf.fasciaH ?? ROOF_DEFAULTS.fascia) : 0, soffit: !!rf.soffit, ...(rf.rake != null ? { rake: rf.rake } : {}) });
  // MW.1708: the chosen roof type's eaves fill the tool's boxes when it is chosen (and again when the type's own eaves change), not on
  // every refresh: what the person types over them stays. A type with no eaves leaves the boxes alone.
  const toolType = () => {
    const key = ctx.api.ask('newElementType', 'roof') || '';
    try { return key && ed() && ed().mid != null ? elementType('roof', key, new ModelWriter(ed().W, ed().api, ed().mid)) : null; } catch (e) { return null; }
  };
  function takeTypeEaves(rf) {
    const ty = toolType(), e = ty?.eaves || null, sig = e ? ty.key + JSON.stringify(e) : '';
    if (sig === rf.eavesSig) return false;
    rf.eavesSig = sig;
    if (!e) return false;
    if (e.overhang != null) rf.overhang = e.overhang;
    if (e.rake != null) rf.rake = e.rake;
    if (e.fasciaHeight != null) { rf.fascia = e.fasciaHeight > 0; rf.fasciaH = e.fasciaHeight > 0 ? e.fasciaHeight : null; }
    if (e.soffit != null) rf.soffit = e.soffit;
    return true;
  }
  root.addEventListener('change', (ev) => { if (ev.target.matches?.('[data-eltype-new="roof"]')) fillSlabOpts(); });
  /** What the Floor, Ceiling or Roof tool would cover at p: the room or the building outline round it. */
  function hoverSlab(p, tool) {
    if (!S.loops) return null;
    const mode = tool === 'roof' ? 'building' : S.slab[tool].mode;
    const loop = loopAt(mode === 'building' ? S.loops.outlines : S.loops.rooms, p);
    return loop ? { loop, mode, seed: p } : null;
  }
  function slabPreview(h, tool, o) {
    if (tool === 'roof' && takeTypeEaves(S.slab.roof)) fillSlabOpts();
    o.walls.push(h.loop.poly);
    let text = fmtArea(Math.abs(h.loop.area), S.units);
    if (tool === 'roof') {
      const rf = S.slab.roof, g = roofEdges(h.loop.poly, rf.ends, h.seed);
      const plan = g !== null ? roofGeometry(h.loop.poly, edgeKinds(h.loop.poly, ctx.wallsHere(), { pitch: rf.pitch, overhang: rf.overhang, edges: g, shape: shapeOf(rf) }), roofOpts(rf)) : { error: 'model.err.gable4' };
      if (plan.error) text = t(plan.error);
      else {
        o.symbols.push({ dashed: plan.eave.map((p, i) => [p[0], p[1], plan.eave[(i + 1) % plan.eave.length][0], plan.eave[(i + 1) % plan.eave.length][1]]), thin: plan.ridge });
        text = (rf.shape ? t('res.rf.shape.' + rf.shape) : fmtPitch(rf.pitch, S.units)) + '  ' + fmtArea(plan.area, S.units);
      }
    }
    o.hud = { p: labelPoint(h.loop.poly), text };
  }
  function placeSlab(h, tool) {
    const st = ctx.level().guid;
    if (tool === 'floor') { const f = S.slab.floor, start = startFloor(f.cons, isMetric(S.units), h.loop.poly); commit(placeFloor({ storey: st, seed: h.seed, mode: f.mode, kind: f.kind, thickness: f.cons === 'beamblock' ? start.thickness : f.thickness, frame: start.frame, typeKey: ctx.api.ask('newElementType', 'floor') || '' }), { label: t('model.floor.' + f.kind), verb: t('model.verb.placed') }); }
    else if (tool === 'ceiling') { const c = S.slab.ceiling; commit(placeCeiling({ storey: st, seed: h.seed, mode: c.mode, height: c.height, thickness: c.thickness, typeKey: ctx.api.ask('newElementType', 'ceiling') || '' }), { label: t('model.ceiling'), verb: t('model.verb.placed') }); }
    else {
      if (takeTypeEaves(S.slab.roof)) fillSlabOpts();
      const rf = S.slab.roof, g = roofEdges(h.loop.poly, rf.ends, h.seed);
      if (g === null) { host.status(t('model.err.gable4'), true); return; }
      // These walls already carry a roof: change that one to the new settings instead of putting a second roof over it
      // (2026-10-24: a hip roof and a gable roof on the same walls cut through each other — fascia, gables, stray lines).
      const had = S.data?.derived?.roofs.find((r) => r.walls === st && r.seed && inPoly(r.seed[0], r.seed[1], h.loop.poly));
      const gHad = had?.points ? roofEdges(had.points, rf.ends, h.seed, st, []) ?? '' : g;   // MW.1654: its own outline: the ends go on its edges
      if (had) { commit(changeDerived(had.guid, { pitch: rf.pitch, overhang: rf.overhang, edges: gHad, gables: [], shape: shapeOf(rf), ...roofOpts(rf) }), { label: t('model.roof'), verb: t('model.verb.changed') }); return; }
      commit(placeRoof({ storey: st, seed: h.seed, pitch: rf.pitch, overhang: rf.overhang, edges: g, shape: shapeOf(rf), ...roofOpts(rf), ...(rf.rake == null && toolType()?.eaves?.rake != null ? { rake: rf.overhang } : {}), typeKey: ctx.api.ask('newElementType', 'roof') || '' }), { label: t('model.roof'), verb: t('model.verb.placed') });
    }
  }
  /**
   * 2026-11-02: a Library door / window put down away from any wall stands on its own (an IfcDoor / IfcWindow on the level), its
   * width along X and its middle at the click; a wall drawn through it later takes it in (model-openings.js adoptLibraryOpenings).
   */
  function placeFree(p, kind) {
    const o = S.open[kind], item = o.lib.item, f = libraryFrame(item.body);
    if (!f) { host.status(t('model.err.libopening'), true); return; }
    const rot = f.turn;   // a door drawn along Y is turned so its width runs along X
    const c = f.turn ? [f.dy, f.width / 2 - f.dx] : [f.width / 2 - f.dx, -f.dy];   // its middle in its own axes (the frame turned back)
    const a = rot * Math.PI / 180, cr = [c[0] * Math.cos(a) - c[1] * Math.sin(a), c[0] * Math.sin(a) + c[1] * Math.cos(a)];
    const z = kind === 'window' ? o.sill : 0;
    commit((editor) => {
      const r = editor.placer().place(item, { storey: S.level, x: p[0] - cr[0], y: p[1] - cr[1], rot, z, itemNumber: editor.placer().nextItemNumber(), ...o.lib.opts });
      editor.reindex();
      return { journal: r.journal, id: r.id, ids: [r.id] };
    }, { label: item.name, verb: t('model.verb.placed') });
    libraryPlaced(item.name, 'model.lib.free');
  }
  /** 2026-11-02 (BIMBro: "delete doesn't work"): one Library item per Place — back to Select, so the next click picks it (it used to place a
   *  second one on top of the first, and Delete then had nothing picked). */
  function libraryPlaced(name, key = 'model.lib.placed') {
    setTool('select');
    host.status(t(key, { name }));
  }
  /** 2026-11-02: the Library's Place on a door or window item: the plan's Door / Window tool takes it (its size is the item's). */
  function placeLibrary(entry) {
    const item = entry?.item, kind = item?.kind;
    if (kind !== 'door' && kind !== 'window') return false;
    const f = libraryFrame(item.body);
    if (!f) { host.status(t('model.err.libopening'), true); return true; }
    if (!S.on) ctx.show(true);
    const o = S.open[kind];
    const stretch = Array.isArray(entry.meta?.stretch) ? entry.meta.stretch : [];   // 2026-11-02: the axes the Library lets it be stretched along
    Object.assign(o, { lib: { item, stretch, opts: { library: entry.meta?.library || 'librarycraft', sha256: entry.meta?.sha256 || '', sourceFile: entry.meta?.sourceFile || '', stretch } }, typeKey: libraryBase(kind, f.width), family: '', values: {}, width: f.width, height: f.height, hand: 'a' });
    S.libFor = kind;
    setTool(kind);
    fillOpeningOpts();
    host.status(t('model.lib.start', { name: item.name, size: fmtLen(f.width, S.units) + ' × ' + fmtLen(f.height, S.units) }));
    return true;
  }
  function flipHand() {
    const o = S.open[S.tool];
    if (!o || !handKind(openingType(o.typeKey))) return;
    o.hand = o.hand === 'b' ? 'a' : 'b';
    if (S.hover) S.hover.hand = o.hand;
    S.openPic?.[S.tool]?.();   // MW.86: the picture follows
    drawOverlay();
  }

  return { setTool, drawTop, fillWallOpts, fillOpeningOpts, famW, projectWallType, sizeName, fillSlabOpts, hoverSlab, slabPreview, placeSlab, placeFree, libraryPlaced, placeLibrary, flipHand, openingPictureFor, markDraftingTools };
}
