/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kind-templates-ui.js (MW.289): view templates of ceiling plans, elevations, sections and 3D views in the dialogs. The record:
 * kind-template-store.js; the operations: kind-templates.js. views-ui.js hands over what it owns (mountKindTemplates(ctx)).
 *   block(key, kind)     the Template / Follow or copy rows of a view's settings dialog [data-kt-template] [data-kt-mode], with
 *                        New template from this view [data-kt-new] (a footer button, value 'newtpl')
 *   askNew(key, before)  the name dialog [data-kt-name-dialog]; `before` = the view's own changes, made in the same undo step
 *   open3d(name)         a saved 3D view's settings [data-kt-3d-dialog]
 *   edit(name)           a template [data-kt-dialog]: its settings, Apply to views [data-kt-apply], Delete [data-kt-delete]
 */
import { readKindTemplates, newTemplateFrom, saveKindTemplate, applyTemplate, deleteKindTemplate, followersOf, templateOfView, viewKeys, sets } from './kind-templates.js';
import { overlayView3d } from './kind-template-store.js';
import { readViews, writeViewsOp } from './views-bim.js';
import { readSectionLines, sectionTitle, scalesFor } from './res-sheets.js';
import { PLAN_DETAILS } from './wall-plan-graphics.js';
import { PHASE_VIEWS } from './phase-scene.js';
import { HAND_KEYS } from './hand-lines.js';
import { LOOKS3D } from './looks3d.js';
import { VIEW_LOOK_VALUES } from './view-looks.js';
import { CUE_DEFAULTS, cleanCue } from './depth-cue.js';
import { fmtLen, parseLen, lenWhy } from './model-units.js';

export function mountKindTemplates(ctx) {
  const { A, el, field, dialog, btn, run, W, chain, displayBlock, designPickers, rangeFields, anyName } = ctx;
  const t = (...a) => A.t(...a);
  const list = () => { try { const w = W(); return w ? readKindTemplates(w) : []; } catch (e) { console.error(e); return []; } };
  const get = (name) => list().find((x) => x.name === name) || null;
  const kindName = (k) => t('model.vt.kind.' + k);
  const later = (fn) => setTimeout(fn, 0);
  const check = (attrs, on) => { const c = el('input', { type: 'checkbox', ...attrs }); c.checked = !!on; return c; };
  const tick = (c, label) => el('label', { className: 'd-block' }, c, ' ', label);
  const select = (attrs, pairs, value) => { const s = el('select', { className: 'select-cc', ...attrs }, ...pairs.map(([v, l]) => el('option', { value: v }, l))); s.value = value; return s; };
  const phasePairs = () => PHASE_VIEWS.map((m) => [m, t('eg59.view.' + m)]);
  const nameOf = (key, views3d) => {
    if (key.startsWith('3d:')) return key.slice(3);
    if (key.startsWith('rcp:')) return (A.S.data?.levels || []).find((l) => 'rcp:' + l.guid === key)?.name || key;
    if (key.startsWith('elevation:')) return t('res.sh.elev.' + key.slice(10));
    const s = readSectionLines(W()).find((x) => 'section:' + x.guid === key);
    return s ? sectionTitle(s) : anyName(key);
  };

  /** Mark settings the template sets (or give them back): the controls go off and each says which template. */
  function lock(nodes, on, name, mark = true) {
    for (const n of nodes.filter(Boolean)) {
      n.querySelector(':scope > [data-tpl-mark]')?.remove();
      const all = n.matches('input, select, button, textarea') ? [n] : [...n.querySelectorAll('input, select, textarea, button:not([data-pj-vdclear]):not([data-pv-vdclear])')];
      for (const c of all) { c.disabled = on; c.title = on ? t('model.vt.mark', { name }) : ''; }
      if (on && mark && !n.matches('input, select, table')) n.append(el('small', { className: 'bc-muted d-block', style: 'font-size:.75rem;font-weight:400', 'data-tpl-mark': '' }, t('model.vt.mark', { name })));
    }
  }

  // ------------------------------------------------------------------------------------------- in a view's settings
  function block(key, kind) {
    const mine = list().filter((x) => x.kind === kind), was = templateOfView(W(), key);
    const sel = select({ 'data-kt-template': '' }, [['', t('model.vt.none')], ...mine.map((x) => [x.name, x.name])], mine.some((x) => x.name === was) ? was : '');
    const mode = select({ 'data-kt-mode': '' }, [['follow', t('model.vt.follow')], ['copy', t('model.vt.copy')]], 'follow');
    const modeRow = field(t('model.vt.mode'), mode);
    const note = el('p', { className: 'bc-muted', 'data-kt-note': '' });
    const chosen = () => mine.find((x) => x.name === sel.value) || null;
    let changed = () => {};
    const sync = () => {
      const x = chosen();
      modeRow.hidden = !x;
      const more = x && ('hand' in x.settings) && (sets(x, 'hand') || sets(x, 'look'));
      note.textContent = !x ? '' : (mode.value === 'copy' ? t('model.vt.note.copy', { name: x.name }) : t('model.vt.note.follow', { name: x.name })) + (more ? ' ' + t('model.vt.note.more') : '');
      changed(x, mode.value);
    };
    sel.addEventListener('change', sync);
    mode.addEventListener('change', sync);
    return {
      nodes: [el('div', { className: 'bc-pv-grid' }, field(t('model.pv.template'), sel), modeRow), note],
      button: () => btn('newtpl', t('model.vt.fromview'), { 'data-kt-new': '' }),
      template: chosen,
      mode: () => mode.value,
      onChange(fn) { changed = fn; sync(); },
      /** The view's own changes, with the template choice in front (one undo step). */
      op(own) {
        const x = chosen();
        const tie = x ? (x.name !== was || mode.value === 'copy' ? applyTemplate(x.name, [key], mode.value) : null) : was ? applyTemplate('', [key]) : null;
        return tie && own ? chain(tie, own) : tie || own;
      },
    };
  }

  function askNew(key, before = null) {
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-kt-name': '', maxLength: 60 });
    dialog({ 'data-kt-name-dialog': '' }, t('model.vt.fromview'), [field(t('model.vt.name'), nm), el('p', { className: 'bc-muted' }, t('model.vt.fromview.note'))],
      [btn('ok', t('model.vt.ok'), { 'data-kt-name-ok': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what !== 'ok') return null;
        const name = nm.value.replace(/\s+/g, ' ').trim();
        if (!name) return t('model.err.vr.name');
        const make = newTemplateFrom(name, key);
        const why = run(before ? chain(before, make) : make, { label: name, verb: t('model.verb.made') });
        return why;
      });
    nm.focus();
  }

  // ------------------------------------------------------------------------------------------- a saved 3D view
  /** The fields of a 3D view (or of a 3D template): values { look, time, phase, pale, explode, designChoice, crop }. */
  function fields3d(v) {
    const look = select({ 'data-kt3-look': '' }, LOOKS3D.map((k) => [k, t('view.look.' + k)]), v.look || 'shaded');
    const time = el('input', { type: 'number', min: 0, max: 24, step: 0.5, className: 'bc-input bc-num', 'data-kt3-time': '', value: String(v.time ?? 12) });
    const phase = select({ 'data-kt3-phase': '' }, phasePairs(), v.phase || 'all'), pale = check({ 'data-kt3-pale': '' }, v.pale);
    const explode = check({ 'data-kt3-explode': '' }, !!v.explode), crop = check({ 'data-kt3-crop': '' }, !!v.crop);
    const soft = check({ 'data-kt3-soft': '' }, v.soft);   // MW.1805
    const dp = designPickers(v.designChoice);
    const has = { explode: v.explode || null, crop: v.crop || null, services: v.services || null };
    const exRow = tick(explode, t('model.vt.explode')), cropRow = tick(crop, t('model.vt.cloudcrop'));
    exRow.hidden = !has.explode; cropRow.hidden = !has.crop;
    const rows = [field(t('model.vt.look'), look), tick(soft, t('view.soft')), field(t('model.vt.time'), time), field(t('model.ph.view'), phase), tick(pale, t('model.ph.pale')), exRow, cropRow];
    const design = el('div', {}, ...dp.nodes);
    return {
      nodes: [...rows, design],
      lockable: [...rows, dp.nodes.length ? design : null],
      fill(x) {
        soft.checked = x.soft === true; look.value = x.look || 'shaded'; time.value = String(x.time ?? 12); phase.value = x.phase || 'all'; pale.checked = x.pale === true;
        has.explode = x.explode || null; has.crop = x.crop || null; has.services = x.services || null;
        explode.checked = !!has.explode; crop.checked = !!has.crop; exRow.hidden = !has.explode; cropRow.hidden = !has.crop;
        for (const s of design.querySelectorAll('select[data-pv-design]')) s.value = x.designChoice?.[s.dataset.pvDesign] || '';
      },
      value: () => ({ look: look.value, soft: soft.checked, time: Number(time.value), phase: phase.value, pale: pale.checked && phase.value !== 'all', explode: explode.checked ? has.explode : null, designChoice: dp.value(), crop: crop.checked ? has.crop : null, services: has.services }),
    };
  }
  function open3d(name) {
    const ed = A.ed();
    if (!ed) return;
    const own = readViews(ed.api, ed.mid).views.find((x) => x.name === name);
    if (!own) return;
    const key = '3d:' + name, K = block(key, '3d'), F = fields3d(own);
    dialog({ 'data-kt-3d-dialog': '' }, t('model.vt.view3d', { name }), [...K.nodes, ...F.nodes],
      [btn('ok', t('model.pv.ok'), { 'data-kt-3d-ok': '' }, true), K.button(), btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what === 'cancel' || !what) return null;
        let mine = null;
        if (!K.template()) {
          const v = F.value(), s = readViews(ed.api, ed.mid);
          const views = s.views.map((x) => {
            if (x.name !== name) return x;
            const { phase, pale, explode, designChoice, crop, template, look, time, soft, ...cam } = x;
            return { ...cam, look: v.look, time: v.time, ...(v.soft ? { soft: true } : {}), ...(v.phase !== 'all' ? { phase: v.phase, pale: v.pale } : {}), ...(v.explode ? { explode: v.explode } : {}), ...(Object.keys(v.designChoice).length ? { designChoice: v.designChoice } : {}), ...(v.crop ? { crop: v.crop } : {}) };
          });
          mine = writeViewsOp({ views, walks: s.walks });
        }
        const op = K.op(mine);
        if (what === 'newtpl') { later(() => askNew(key, op)); return null; }
        return op ? run(op, { label: name, verb: t('model.verb.changed') }) : null;
      });
    K.onChange((x) => {
      lock(F.lockable, false);
      F.fill(x ? overlayView3d({ ...own, template: x.name }, [x]) : own);
      if (x) lock(F.lockable, true, x.name, K.mode() === 'follow');
    });
  }

  // ------------------------------------------------------------------------------------------- a template
  const lineFields = (s) => {
    const hand = select({ 'data-kt-hand': '' }, [['', t('model.vt.hand.own')], ['ruled', t('model.pens.hand.ruled')], ...HAND_KEYS.map((k) => [k, t('model.pens.hand.' + k)])], s.hand?.hand || '');
    const str = el('input', { type: 'range', min: 5, max: 100, step: 5, value: String(Math.round((s.hand?.strength || 0.6) * 100)), 'data-kt-handstr': '', 'aria-label': t('model.pens.hand.strength') });
    const look = select({ 'data-kt-look': '' }, [['', t('model.vt.look.own')], ...VIEW_LOOK_VALUES.map((v) => [v, t(v === 'off' ? 'color.view.off' : 'color.look.' + v)])], s.look?.look || '');
    return {
      nodes: [field(t('model.pens.hand'), hand), field(t('model.pens.hand.strength'), str), field(t('color.view.title'), look)],
      value: () => ({ hand: hand.value ? { hand: hand.value, strength: Number(str.value) / 100 } : null, look: !look.value ? null : s.look?.look === look.value ? s.look : { look: look.value, keepGlass: look.value === 'white' } }),
    };
  };
  const designBlock = (choice) => { const dp = designPickers(choice); return { nodes: dp.nodes, value: dp.value }; };
  /** → { nodes, value() → settings | an error string } for a template of this kind. */
  function templateFields(x) {
    const s = x.settings, U = A.units();
    if (x.kind === '3d') {
      const F = fields3d({ look: s.look.look, soft: s.look.soft === true, time: s.look.time, phase: s.phase.view, pale: s.phase.pale, explode: s.explode, designChoice: s.designChoice, crop: s.crop });
      return { nodes: F.nodes, value: () => { const v = F.value(); return { look: { look: v.look, time: v.time, ...(v.soft ? { soft: true } : {}) }, phase: { view: v.phase, pale: v.pale }, explode: v.explode, designChoice: v.designChoice, crop: v.crop }; } };
    }
    const lines = lineFields(s);
    if (x.kind === 'rcp') {
      const F = rangeFields({ cut: s.cut, top: s.top, bottom: 0, depth: 0, hidden: s.hidden, scale: s.scale, detail: s.detail, ...s.turn, display: s.display }, 'kt', true);
      const under = select({ 'data-kt-underlay': '' }, [['', t('model.pv.underlay.none')], ...(A.S.data?.levels || []).slice().reverse().map((l) => [l.guid, l.name])], s.underlay);
      return {
        nodes: [F.box, field(t('model.pv.underlay'), under), ...lines.nodes],
        value: () => { const v = F.value(); return v ? { cut: v.cut, top: v.top, scale: v.scale, detail: v.detail, hidden: v.hidden, display: v.display, turn: { turnBy: v.turnBy, turnDeg: v.turnDeg }, underlay: under.value, ...lines.value() } : lenWhy(t); },
      };
    }
    const detail = select({ 'data-kt-detail': '' }, PLAN_DETAILS.map((d) => [d, t('model.pv.detail.' + d)]), s.detail);
    const scale = el('input', { type: 'number', min: 0, max: 10000, step: 'any', className: 'bc-input', 'data-kt-scale': '', value: String(s.scale), list: 'bc-kt-scales' });
    const scales = el('datalist', { id: 'bc-kt-scales' }, ...scalesFor(U).map((q) => el('option', { value: String(q.ratio) }, q.label)));
    const crop = el('input', { type: 'text', className: 'bc-input', 'data-kt-crop': '', value: s.crop?.join(', ') || '' });
    const cutPri = x.kind === 'section' ? check({ 'data-kt-cutpri': '' }, s.cutPriority) : null;
    const coRef = check({ 'data-kt-coref': '' }, !s.noSheetRef);   // MW.1486: callout tags name the sheet
    const cue = s.depthCue || CUE_DEFAULTS, cueOn = check({ 'data-kt-cue': '' }, !!s.depthCue);
    const len = (mm, k) => el('input', { type: 'text', className: 'bc-input', value: fmtLen(mm, U), ['data-kt-cue-' + k]: '' });
    const near = len(cue.near, 'near'), far = len(cue.far, 'far'), faint = el('input', { type: 'number', min: 5, max: 100, step: 'any', className: 'bc-input', value: String(cue.faint), 'data-kt-cue-faint': '' });
    const cueRows = el('div', {}, field(t('proj.cue.near'), near), field(t('proj.cue.far'), far), field(t('proj.cue.faint'), faint));
    cueRows.hidden = !s.depthCue; cueOn.addEventListener('change', () => { cueRows.hidden = !cueOn.checked; });
    const vd = displayBlock(s.display, 'kt', false), dp = designBlock(s.designChoice);
    const phase = select({ 'data-kt-phase': '' }, phasePairs(), s.phase.view), pale = check({ 'data-kt-pale': '' }, s.phase.pale);
    return {
      nodes: [field(t('model.pv.detail'), detail), field(t('model.pv.scale'), scale), scales, field(t('proj.crop'), crop), el('p', { className: 'bc-muted' }, t('model.vt.crop.note')),
        cutPri ? tick(cutPri, t('proj.cutpri')) : null, tick(coRef, t('model.pv.sheetref')), tick(cueOn, t('proj.cue')), cueRows, ...vd.nodes, ...dp.nodes, field(t('model.ph.view'), phase), tick(pale, t('model.ph.pale')), ...lines.nodes].filter(Boolean),
      value: () => {
        const text = crop.value.trim(), box = text ? text.split(',').map((q) => (q.trim() ? Number(q.trim()) : NaN)) : null;
        if (box && (box.length !== 4 || !box.every(Number.isFinite) || !(box[2] > box[0] && box[3] > box[1]))) return t('proj.crop_error');
        const c = cueOn.checked ? cleanCue({ near: parseLen(near.value, U), far: parseLen(far.value, U), faint: Number(faint.value) }) : null;
        if (cueOn.checked && !c) return t('proj.cue.error');
        const n = Number(scale.value);
        if (!(n >= 0 && n <= 10000)) return t('model.err.vr.scale');
        return { detail: detail.value, scale: n, crop: box, ...(cutPri ? { cutPriority: cutPri.checked } : {}), noSheetRef: !coRef.checked, depthCue: c, display: vd.value(), designChoice: dp.value(), phase: { view: phase.value, pale: pale.checked }, ...lines.value() };
      },
    };
  }

  function edit(name) {
    const x = get(name);
    if (!x) return;
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-kt-name': '', value: x.name, maxLength: 60 });
    const F = templateFields(x), users = followersOf(W(), name);
    dialog({ 'data-kt-dialog': '', 'data-kt-kind': x.kind }, t('model.vt.edit', { name }),
      [field(t('model.vt.name'), nm), el('p', { className: 'bc-muted', 'data-kt-users': String(users.length) }, t('model.vt.kindusers', { kind: kindName(x.kind), n: users.length })), ...F.nodes],
      [btn('ok', t('model.vt.ok'), { 'data-kt-ok': '' }, true), btn('apply', t('model.vt.apply'), { 'data-kt-apply': '' }), btn('delete', t('model.vt.del.button'), { 'data-kt-delete': '' }), btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what === 'cancel' || !what) return null;
        if (what === 'delete') { later(() => remove(name)); return null; }
        const settings = F.value();
        if (typeof settings === 'string') return settings;
        const clean = nm.value.replace(/\s+/g, ' ').trim();
        const changedName = clean !== x.name, same = !changedName && JSON.stringify(settings) === JSON.stringify(x.settings);
        const why = same ? null : run(saveKindTemplate({ name: clean, kind: x.kind, settings }, x.name), { label: clean, verb: t('model.verb.changed') });
        if (!why && what === 'apply') later(() => askApply(clean));
        return why;
      });
  }
  function askApply(name) {
    const x = get(name);
    if (!x) return;
    const users = new Set(followersOf(W(), name));
    const views = viewKeys(W()).filter((v) => v.kind === x.kind);
    const boxes = views.map((v) => [v.key, check({ 'data-kt-pick': v.key }, false)]);
    const mode = select({ 'data-kt-mode': '' }, [['follow', t('model.vt.follow')], ['copy', t('model.vt.copy')]], 'follow');
    dialog({ 'data-kt-apply-dialog': '' }, t('model.vt.apply.title', { name }),
      [views.length ? el('div', {}, ...boxes.map(([key, c]) => tick(c, nameOf(key) + (users.has(key) ? ' (' + t('model.vt.following') + ')' : '')))) : el('p', { className: 'bc-muted' }, t('model.vt.apply.none')), field(t('model.vt.mode'), mode)],
      [btn('ok', t('model.vt.apply.ok'), { 'data-kt-apply-ok': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what !== 'ok') return null;
        const keys = boxes.filter(([, c]) => c.checked).map(([k]) => k);
        if (!keys.length) return t('model.vt.apply.pick');
        return run(applyTemplate(name, keys, mode.value), { label: name, verb: t('model.verb.changed') });
      });
  }
  function remove(name) {
    const users = followersOf(W(), name).length;
    dialog({ 'data-kt-delete-dialog': '' }, t('model.vt.del.title', { name }), [el('p', {}, users ? t('model.vt.del.ask', { n: users }) : t('model.vt.del.free'))],
      [...(users ? [btn('keep', t('model.vt.del.keep'), { 'data-kt-del-keep': '' }, true), btn('reset', t('model.vt.del.reset'), { 'data-kt-del-reset': '' })] : [btn('keep', t('model.vt.del.button'), { 'data-kt-del-keep': '' }, true)]), btn('cancel', t('model.gp.cancel'))],
      (what) => (what === 'keep' || what === 'reset' ? run(deleteKindTemplate(name, what === 'keep'), { label: name, verb: t('model.verb.deleted') }) : null));
  }

  /** For the Project browser: the templates of these kinds, with how many views follow each. */
  const rows = () => list().map((x) => ({ name: x.name, kind: x.kind, kindName: kindName(x.kind), users: followersOf(W(), x.name).length }));
  return { block, lock, askNew, open3d, edit, askApply, rows, kindName };
}
