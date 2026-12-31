/* SPDX-License-Identifier: Apache-2.0 */
/**
 * replace-ui.js: Replace… (0.16 FX.1326, request s-2962), through model-ui.js extend(); mounted by draw-wire.js.
 *
 *   The command modify.replace (Modify menu [data-mod-run="replace"], the command list, the right-click menu) opens ONE dialog for what is
 *   picked: doors and windows (any door type, any window type, a plain wall opening), furniture pieces (another starter furniture family),
 *   and hands walls to Swap type (wall-typeswap-ui.js). With nothing it can replace, it says why in the status line.
 *   The right-click menu's own entries come from the registry (rclick-context.js): this module registers the 'replace' provider.
 *   Model side: element-replace.js (one undo step, many at once). After a replace the new elements are the pick, Properties shows them and the
 *   status line says what was done.
 * Test hook: window.bimcraftReplace = { kindOf(key), open(), change(kind), apply(...), describe() }.
 */
import { replaceOpenings, replaceFurniture, replaceTypes, resolveType, targetSize, FURNITURE_FAMILIES } from './element-replace.js';
import { registerRclick, allOf } from './rclick-context.js';
import { readFamilyElements, familyWriter } from './family-ops.js';
import { familyFor } from './family-model.js';
import { starterRecipe } from './family-starters.js';
import { ModelWriter } from './model-write.js';
import { lenMark } from './model-units.js';
import { el } from './ui-util.js';

/** Replace one opening's type from anywhere (also Change to door / window of wall-opening-ui.js): the pick becomes the new elements. */
export function applyOpenings(A, guids, spec, { quiet = false } = {}) {
  const t = (k, v) => A.t(k, v);
  let rep = null;
  const run = replaceOpenings(guids, { ...spec, sizeName: A.sizeName });
  A.commit((ed) => { const r = run(ed); rep = r.replaced; return r; }, {
    label: t('replace.label'), verb: t('model.verb.changed'),
    reselect: () => { const to = new Set((rep || []).map((x) => x.to)); return (A.S.data?.openings || []).filter((o) => to.has(o.guid)).map((o) => A.kb() + o.id); },
  });
  if (!rep || quiet) return rep;
  const doors = rep.filter((x) => x.wasKind === 'door').length, wins = rep.filter((x) => x.wasKind === 'window').length;
  const src = doors && wins ? 'openings' : doors ? 'door' : 'window';
  const first = rep[0], fmt = (x) => lenMark(x.width, A.units()) + ' × ' + lenMark(x.height, A.units());
  const text = spec.kind === 'opening' ? t('replace.done.opening.' + src, { n: rep.length, size: fmt(first) }) : t('replace.done.' + src, { n: rep.length, name: first.name, size: fmt(first) });
  setTimeout(() => A.host.status(text), 0);
  return rep;
}

export function mountReplace(modelUi) {
  let A = null;
  const t = (k, v) => A.t(k, v);
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  let cache = { data: null, map: new Map() };
  /** What a picked key is when it is furniture (rclick: mui-layout.js asks for keys it does not know): { kind: 'furniture', id, guid, family } | null. */
  function furnitureMap() {
    if (cache.data === A.S.data) return cache.map;
    const map = new Map(), w = W();
    if (w) { try { familyWriter(w); for (const e of readFamilyElements(w)) if (FURNITURE_FAMILIES.includes(e.family)) map.set(A.kb() + e.id, { kind: 'furniture', id: e.id, guid: e.guid, family: e.family, storey: e.storey }); } catch (e) { console.error(e); } }
    cache = { data: A.S.data, map };
    return map;
  }
  const kindOf = (key) => furnitureMap().get(key) || null;
  /** The pick as rows { kind, id, guid, key }. */
  function pickRows() {
    const out = [];
    for (const k of A.selectedKeys()) {
      const o = (A.S.data?.openings || []).find((x) => A.kb() + x.id === k);
      if (o) { out.push({ kind: o.kind === 'window' ? 'window' : 'door', id: o.id, guid: o.guid, key: k, o }); continue; }
      const wl = (A.S.data?.walls || []).find((x) => A.kb() + x.id === k);
      if (wl) { out.push({ kind: 'wall', id: wl.id, guid: wl.guid, key: k }); continue; }
      const f = furnitureMap().get(k);
      out.push(f ? { ...f, key: k } : { kind: 'other', key: k });
    }
    return out;
  }
  /** What the pick can be replaced as: { group: 'door' | 'window' | 'openings' | 'wall' | 'furniture', rows } | { why: key }. */
  function describe(rows = pickRows()) {
    if (!rows.length) return { why: 'replace.pick' };
    const kinds = new Set(rows.map((r) => r.kind));
    if (kinds.size === 1 && kinds.has('wall')) return { group: 'wall', rows };
    if (kinds.size === 1 && kinds.has('furniture')) return { group: 'furniture', rows };
    if ([...kinds].every((k) => k === 'door' || k === 'window')) return { group: kinds.size === 2 ? 'openings' : [...kinds][0], rows };
    return { why: 'replace.mixed' };
  }

  // ------------------------------------------------------------------------------------------------ the dialog
  let dlg = null;
  const sizeText = (rows, opt, w) => {
    const walls = A.S.data?.walls || [];
    const tos = rows.map((r) => {
      try {
        const o = r.o, wall = walls.find((x) => x.id === o.wall);
        const type = opt.kind === 'opening' ? null : resolveType(w, opt.kind, opt.key)?.type;
        return targetSize({ ...o, kind: o.kind }, wall, opt.kind, type);
      } catch (e) { return { err: e.key || e.message }; }
    });
    if (tos.some((x) => x.err)) return { err: t(tos.find((x) => x.err).err) };
    const f = (x) => (opt.kind === 'window' ? t('replace.size.sill', { w: lenMark(x.width, A.units()), h: lenMark(x.height, A.units()), sill: lenMark(x.sill, A.units()) }) : t('replace.size', { w: lenMark(x.width, A.units()), h: lenMark(x.height, A.units()) }));
    const same = tos.every((x) => f(x) === f(tos[0]));
    return { text: same ? f(tos[0]) : t('replace.size.varies') };
  }
  function furnitureSize(key) {
    const r = starterRecipe(key), v = (n) => (r?.params || []).find((p) => p.key === n)?.value;
    const [w, d, h] = ['Width', 'Depth', 'Height'].map(v);
    return w && d ? [w, d, h].filter(Boolean).map((x) => lenMark(x, A.units())).join(' × ') : '';
  }
  function title(set) {
    const n = set.rows.length;
    return t('replace.title.' + set.group, { n });
  }
  function dialog(set) {
    if (dlg?.isConnected) dlg.close();
    const w = W(), rows = set.rows;
    const options = [];   // { group, kind, key, name, text, err }
    if (set.group === 'furniture') {
      for (const key of FURNITURE_FAMILIES) options.push({ group: 'furniture', kind: 'furniture', key, name: familyFor(w, key)?.name || starterRecipe(key)?.name || key, text: furnitureSize(key) });
    } else {
      for (const k of ['door', 'window']) for (const ty of replaceTypes(w, k)) options.push({ group: k, kind: k, key: ty.key, name: ty.name, ...sizeText(rows, { kind: k, key: ty.key }, w) });
      options.push({ group: 'opening', kind: 'opening', key: '', name: t('replace.wallopening'), ...sizeText(rows, { kind: 'opening' }, w) });
    }
    const heads = { door: 'replace.group.door', window: 'replace.group.window', opening: 'replace.group.opening', furniture: 'replace.group.furniture' };
    const box = el('div', { className: 'bc-replace-body', 'data-replace-list': '' });
    let chosen = null, ok = null;
    for (const g of [...new Set(options.map((o) => o.group))]) {
      const fs = el('fieldset', { className: 'bc-replace-group', 'data-replace-group': g }, el('legend', {}, t(heads[g])));
      for (const o of options.filter((x) => x.group === g)) {
        const input = el('input', { type: 'radio', name: 'bcReplaceTo', value: o.kind + ':' + o.key, 'data-replace-type': o.key || o.kind, disabled: !!o.err });
        input.addEventListener('change', () => { chosen = o; ok.disabled = false; });
        fs.append(el('label', { className: 'bc-replace-row' + (o.err ? ' is-off' : '') }, input, el('span', { className: 'bc-replace-name' }, ' ' + o.name), el('span', { className: 'bc-muted bc-replace-size', 'data-replace-size': '' }, ' ' + (o.err || o.text || ''))));
      }
      box.append(fs);
    }
    const err = el('p', { className: 'bc-input-err', role: 'alert', 'data-replace-err': '' });
    ok = el('button', { type: 'submit', className: 'btn-plot btn-xs-cc', value: 'ok', 'data-replace-ok': '', disabled: true }, t('replace.ok'));
    dlg = el('dialog', { className: 'bc-dialog bc-dlg-parts', 'aria-labelledby': 'bc-replace-h', 'data-replace-dialog': '' },
      el('form', { method: 'dialog' },
        el('div', { className: 'dlg-head-cc' }, el('h2', { className: 'bc-h', id: 'bc-replace-h' }, title(set)),
          el('button', { type: 'button', className: 'btn-icon-cc', 'aria-label': t('dialog.close'), onClick: () => dlg.close() }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }))),
        el('div', { className: 'dlg-body-cc' }, el('p', { className: 'bc-muted' }, t('replace.lede.' + (set.group === 'furniture' ? 'furniture' : 'openings'))), box, err),
        el('div', { className: 'dlg-foot-cc' }, ok, el('button', { type: 'submit', className: 'btn-line btn-xs-cc', value: 'cancel', 'data-replace-cancel': '' }, t('replace.cancel')))));
    dlg.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'ok' || !chosen) return;
      const guids = rows.map((r) => r.guid);
      if (set.group === 'furniture') replaceFurnitureUi(guids, chosen);
      else applyOpenings(A, guids, { kind: chosen.kind, typeKey: chosen.key || null });
    });
    dlg.addEventListener('close', () => { dlg?.remove(); dlg = null; });
    A.root.append(dlg);
    dlg.showModal();
    return dlg;
  }
  function replaceFurnitureUi(guids, opt) {
    let rep = null;
    const run = replaceFurniture(guids, opt.key);
    A.commit((ed) => { const r = run(ed); rep = r.replaced; return r; }, {
      label: t('replace.label'), verb: t('model.verb.changed'),
      reselect: () => { const to = new Set((rep || []).map((x) => x.to)); const w = W(); if (!w) return null; familyWriter(w); return readFamilyElements(w).filter((e) => to.has(e.guid)).map((e) => A.kb() + e.id); },
    });
    if (rep) setTimeout(() => A.host.status(t('replace.done.furniture', { n: rep.length, name: opt.name })), 0);
  }

  /** The command: the dialog for the pick, Swap type for walls, or the reason in the status line. */
  function open() {
    if (!A.ed()) return false;
    const set = describe();
    if (set.why) { A.host.status(t(set.why), true); return false; }
    if (set.group === 'wall') { if (window.bimcraftTypeSwap) { window.bimcraftTypeSwap.open(); return true; } A.host.status(t('replace.mixed'), true); return false; }
    dialog(set);
    return true;
  }
  /** Change to door / window of the picked doors and windows: the first type of that kind, no dialog. */
  function change(kind) {
    const set = describe();
    if (set.why || !['door', 'window', 'openings'].includes(set.group)) { A.host.status(t('wshape.change.pick'), true); return false; }
    applyOpenings(A, set.rows.map((r) => r.guid), { kind, typeKey: null });
    return true;
  }

  A = modelUi.extend({});
  // the right-click entry: only when Replace… applies to EVERY picked element (a mixed pick offers what they all share)
  registerRclick('replace', (c) => (!c.empty && (allOf(c, ['door', 'window']) || allOf(c, ['wall']) || allOf(c, ['furniture'])) ? { group: 'context', ids: ['modify.replace'] } : []), { order: 10 });
  if (typeof window !== 'undefined') window.bimcraftReplace = { kindOf, open, change, apply: (guids, spec) => applyOpenings(A, guids, spec), describe: () => describe() };
  return {};
}
