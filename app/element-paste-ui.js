/* SPDX-License-Identifier: Apache-2.0 */
/**
 * element-paste-ui.js — the page's side of copying drawn elements between models (MW.813; drawn-clip.js does the work):
 * what of the pick can be copied, Paste (on the level in view), Paste in place, the Paste to levels dialog and the result line.
 * Mounted from model-ui.js; edit-menu-ui.js keeps the clip and calls MS.drawnPicked() and MS.pasteDrawn().
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { collectDrawn, pasteDrawn } from './drawn-clip.js';
import { openingType, openingTypeName } from './model-openings.js';
import { ModelWriter } from './model-write.js';
import { fmtLen } from './model-units.js';

const KINDS = ['walls', 'openings', 'niches', 'columns', 'beams', 'floors', 'ceilings', 'stairs', 'ramps', 'railings', 'roofs', 'placed'];

export function mountElementPaste(ctx) {
  const { MS, S, root, host, ed, commit, picked, passesEdit, selectedKeys, show, exts } = ctx;
  let last = '', lastBad = false;
  const say = (text, bad) => host.status(text, bad);

  /** The drawn elements among the pick → { data, left (picked things that cannot go) } | null when the pick holds none. */
  MS.drawnPicked = () => {
    if (!ed()) return null;
    const p = picked(), keys = selectedKeys();
    if (!p.count || passesEdit(p)) return null;   // only placed library items: bimcraft.js copies those
    const spec = { walls: p.walls, openings: p.openings, columns: [], beams: [], floors: [], ceilings: [], stairs: [], ramps: [], railings: [], roofs: [], placed: [] };
    let left = Math.max(0, keys.length - p.count);
    for (const d of p.derived) {
      if (d.kind === 'floor') spec.floors.push(d.guid);
      else if (d.kind === 'ceiling') spec.ceilings.push(d.guid);
      else if (d.kind === 'roof') spec.roofs.push(d.guid);   // MW.1064
      else if (d.kind !== 'room') left++;
    }
    for (const q of p.ext) {
      if (q.it.kind === 'column') spec.columns.push(q.it.guid);
      else if (q.it.kind === 'beam') spec.beams.push(q.it.guid);
      else if (q.it.kind === 'stair') spec.stairs.push(q.it.guid);   // MW.1064
      else if (q.it.kind === 'ramp') spec.ramps.push(q.it.guid);
      else if (q.it.kind === 'railing') spec.railings.push(q.it.guid);
      else if (q.it.kind === 'family' && q.it.e?.points) spec.placed.push(q.it.guid);   // MW.1657
      else left++;
    }
    const data = collectDrawn(new ModelWriter(ed().W, ed().api, ed().mid), spec);
    return data ? { data, left } : null;
  };

  const skipLine = (x) => {
    const size = x.width ? ' ' + fmtLen(x.width, S.units) + ' × ' + fmtLen(x.height, S.units) : '';
    const type = x.kind === 'door' || x.kind === 'window' ? openingTypeName(openingType(x.typeKey) || { key: x.typeKey }) : t('copylv.kind.' + x.kind);
    return t(x.why === 'cannot' ? 'drawnclip.skip.cannot' : 'copylv.skip.' + x.why, { what: type + size, level: x.level });
  };
  function report(r) {
    const out = [];
    const parts = r.perLevel.map((l) => {
      const c = KINDS.filter((k) => l[k]).map((k) => t('copylv.n.' + k, { n: l[k] }));
      return c.length ? t('copylv.level', { name: l.name, what: c.join(', ') }) : '';
    }).filter(Boolean);
    out.push(parts.length ? t('drawnclip.done', { levels: parts.join('; ') }) : t('drawnclip.err.nothing'));
    for (const u of r.used) out.push(t('drawnclip.used', { from: u.from, to: u.to }));
    for (const name of r.kept) out.push(t('drawnclip.kept', { name }));
    if (r.beside) out.push(t('drawnclip.beside'));
    for (const x of r.skipped) out.push(skipLine(x));
    if (r.above.length) out.push(t('drawnclip.above', { names: [...new Set(r.above)].join(', ') }));
    if (r.library) out.push(t('drawnclip.library', { n: r.library }));
    if (r.keptHeight) out.push(t('copylv.kept', { n: r.keptHeight }));
    return out.join(' ');
  }
  const bad = (r) => r.skipped.length > 0 || r.above.length > 0 || r.library > 0 || r.kept.length > 0;

  function run(clip, spec, sameModel, extra = '') {
    let go;
    try { go = pasteDrawn(clip.data, { ...spec, sameModel }); } catch (e) { say(t('model.err.failed', { why: e.message || e }), true); return false; }
    let told = false;
    commit((editor) => {
      const res = go(editor);
      if (!told) { told = true; last = report(res) + (extra ? ' ' + extra : ''); lastBad = bad(res) || !!extra; queueMicrotask(() => say(last, lastBad)); }
      return res;
    }, { label: t('drawnclip.label', { n: clip.count }), verb: t('drawnclip.verb'), onError: (err, why) => say(err.report ? report(err.report) : why, true) });
    return true;
  }

  function ready() {
    if (!S.on) show(true);
    if (S.on && S.data?.levels.length) return true;
    say(t('drawnclip.err.nolevel'), true);
    return false;
  }

  /** The chooser of levels of this model, shared by Paste to levels and Insert from a model file: { node, boxes, chosen() }. */
  MS.levelChooser = (onChange) => {
    const boxes = S.data.levels.map((l) => ({ l, box: el('input', { type: 'checkbox', value: l.guid, 'data-paste-level': l.name }) }));
    const node = el('div', { className: 'bc-ctl-list', role: 'group', 'aria-label': t('copylv.levels') },
      ...boxes.slice().reverse().map((b) => el('label', { className: 'bc-check' }, b.box, el('span', {}, b.l.name))));
    node.addEventListener('change', () => onChange?.());
    return { node, boxes, chosen: () => boxes.filter((b) => b.box.checked).map((b) => b.l.guid) };
  };
  MS.drawnReport = (r) => report(r);
  MS.drawnRun = (clip, spec, sameModel, extra) => (ready() ? run(clip, spec, sameModel, extra) : false);

  function levelsDialog(clip, sameModel) {
    const ok = el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-paste-ok': '', disabled: true }, t('drawnclip.dialog.ok'));
    const chooser = MS.levelChooser(() => { ok.disabled = !chooser.chosen().length; });
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-paste-h', 'data-paste-dialog': '' },
      el('form', { method: 'dialog' },
        el('h2', { className: 'bc-h', id: 'bc-paste-h' }, t('drawnclip.dialog.title')),
        el('p', {}, clip.file ? t('drawnclip.dialog.what', { n: clip.count, file: clip.file }) : t('drawnclip.dialog.what.nofile', { n: clip.count })),
        chooser.node,
        el('p', { className: 'bc-muted' }, t('drawnclip.dialog.rules')),
        el('p', { className: 'bc-lib-actions' }, ok, el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('model.gp.cancel')))));
    dlg.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'ok') return;
      run(clip, { mode: 'levels', levels: chooser.chosen() }, sameModel);
    });
    dlg.addEventListener('close', () => dlg.remove());
    root.append(dlg);
    dlg.showModal();
  }

  /** `how`: 'view' (on the level in view), 'place' (paste in place) or 'levels' (the dialog). `sameModel`: the clip is this model's. */
  MS.pasteDrawn = (clip, how, sameModel) => {
    if (!ready()) return false;
    if (how === 'levels') { levelsDialog(clip, sameModel); return true; }
    if (how === 'place') return run(clip, { mode: 'place' }, sameModel);
    const view = S.data.levels.find((l) => l.id === S.level) || S.data.levels[0];
    return run(clip, { mode: 'levels', levels: [view.guid] }, sameModel);
  };

  exts.push({ settled: () => { if (last) { say(last, lastBad); last = ''; } } });   // the reload writes over the status line: said again
}
