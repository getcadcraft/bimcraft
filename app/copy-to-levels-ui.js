/* SPDX-License-Identifier: Apache-2.0 */
/**
 * copy-to-levels-ui.js — the Copy to levels dialog (copy-to-levels.js does the copying) and the result line with counts per
 * level. Mounted from model-ui.js; Edit › More, the right-click menu and the command edit.copy-levels call MS.copyToLevels().
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { copyToLevels } from './copy-to-levels.js';
import { openingType, openingTypeName } from './model-openings.js';
import { fmtLen } from './model-units.js';

const KINDS = ['walls', 'openings', 'niches', 'columns', 'beams', 'floors', 'ceilings', 'runs', 'placed'];

export function mountCopyToLevels(ctx) {
  const { MS, S, root, host, commit, picked, selectedKeys, show, exts } = ctx;
  let last = '';

  /** The picked things, sorted for copy-to-levels.js. */
  function read() {
    const p = picked(), keys = selectedKeys();
    const spec = { walls: p.walls, openings: p.openings, columns: [], beams: [], floors: [], ceilings: [], runs: [], placed: [] };
    let left = Math.max(0, keys.length - p.count);
    for (const d of p.derived) {
      if (d.kind === 'floor') spec.floors.push(d.guid);
      else if (d.kind === 'ceiling') spec.ceilings.push(d.guid);
      else left++;
    }
    for (const q of p.ext) {
      if (q.it.kind === 'column') spec.columns.push(q.it.guid);
      else if (q.it.kind === 'beam') spec.beams.push(q.it.guid);
      else if (q.it.kind === 'mep') spec.runs.push(q.it.guid);
      else if (q.it.kind === 'family' && q.it.e?.points) spec.placed.push(q.it.guid);   // MW.1657
      else left++;
    }
    const n = spec.walls.length + spec.openings.length + spec.columns.length + spec.beams.length + spec.floors.length + spec.ceilings.length + spec.runs.length + spec.placed.length;
    return { spec, n, left, picks: keys.length };
  }

  const skipLine = (x) => {
    if (x.why === 'layout') return t('copylv.skip.layout', { level: x.level, reason: x.reason ? t(x.reason.key, x.reason.fill || {}) : '' });
    const size = x.width ? ' ' + fmtLen(x.width, S.units) + ' × ' + fmtLen(x.height, S.units) : '';
    const type = x.kind === 'door' || x.kind === 'window' ? openingTypeName(openingType(x.typeKey) || { key: x.typeKey }) : t('copylv.kind.' + x.kind);
    return t('copylv.skip.' + x.why, { what: type + size, level: x.level });
  };
  function report(r, left) {
    const out = [];
    const parts = r.perLevel.map((l) => {
      const c = KINDS.filter((k) => l[k]).map((k) => t('copylv.n.' + k, { n: l[k] }));
      return c.length ? t('copylv.level', { name: l.name, what: c.join(', ') }) : '';
    }).filter(Boolean);
    out.push(parts.length ? t('copylv.done', { levels: parts.join('; ') }) : t('copylv.err.nothing'));
    for (const x of r.skipped) out.push(skipLine(x));
    if (r.kept) out.push(t('copylv.kept', { n: r.kept }));
    if (left) out.push(t('copylv.left', { n: left }));
    if (parts.length) out.push(t('copylv.notcopied'));
    return out.join(' ');
  }
  const say = (text, bad) => host.status(text, bad);

  function copyDialog() {
    if (!S.on) show(true);
    if (!S.on || !S.data) { say(t('copylv.err.none'), true); return false; }
    const r = read();
    if (!r.picks) { say(t('copylv.err.none'), true); return false; }
    if (!r.n) { say(t('copylv.err.foreign'), true); return false; }
    const levels = S.data.levels;
    // the levels the picked elements are on: "above" and "below" are counted from them
    const own = new Set();
    const byGuid = new Map([...S.data.walls, ...S.data.openings, ...(S.data.derived?.floors || []), ...(S.data.derived?.ceilings || [])].map((x) => [x.guid, x.storey]));
    for (const g of [...r.spec.walls, ...r.spec.openings, ...r.spec.floors, ...r.spec.ceilings]) if (byGuid.has(g)) own.add(byGuid.get(g));
    for (const q of picked().ext) { if (q.it.kind === 'mep' && q.it.storey != null) own.add(q.it.storey); const e = q.x.similarSource?.(q.it); if (e) own.add(e.storey); }
    if (!own.size) own.add(S.level);
    const at = levels.map((l, i) => (own.has(l.id) ? i : -1)).filter((i) => i >= 0);
    const lo = Math.min(...at), hi = Math.max(...at);
    const only = own.size === 1 ? [...own][0] : null;   // with one source level, that level is not offered
    const boxes = levels.map((l, i) => {
      const box = el('input', { type: 'checkbox', value: l.guid, 'data-ctl-level': l.name, disabled: l.id === only });
      return { l, i, box };
    });
    if (!boxes.some((b) => !b.box.disabled)) { say(t('copylv.err.onelevel'), true); return false; }
    const note = el('p', { className: 'bc-muted', role: 'status', 'data-ctl-note': '' });
    const ok = el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-ctl-ok': '', disabled: true }, t('copylv.ok'));
    const sync = () => {
      const on = boxes.filter((b) => b.box.checked);
      ok.disabled = !on.length;
      const used = on.filter((b) => S.data.walls.some((w) => w.storey === b.l.id)).map((b) => b.l.name);
      note.textContent = used.length && r.spec.walls.length ? t('copylv.exists', { names: used.join(', ') }) : '';
    };
    const tick = (want) => { for (const b of boxes) b.box.checked = !b.box.disabled && want(b.i); sync(); };
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-ctl-h', 'data-ctl-dialog': '' },
      el('form', { method: 'dialog' },
        el('h2', { className: 'bc-h', id: 'bc-ctl-h' }, t('copylv.title')),
        el('p', {}, t('copylv.what', { n: r.n })),
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ctl-above': '', onClick: () => tick((i) => i > hi) }, t('copylv.above')),
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ctl-below': '', onClick: () => tick((i) => i < lo) }, t('copylv.below'))),
        el('div', { className: 'bc-ctl-list', role: 'group', 'aria-label': t('copylv.levels') },
          ...boxes.slice().reverse().map((b) => el('label', { className: 'bc-check' }, b.box, el('span', {}, b.l.name)))),
        note,
        el('p', { className: 'bc-muted' }, t('copylv.rules')),
        r.spec.runs.length ? el('p', { className: 'bc-muted', 'data-ctl-runs-note': '' }, t('copylv.runs.note')) : null,
        el('p', { className: 'bc-lib-actions' }, ok, el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('model.gp.cancel')))));
    dlg.addEventListener('change', sync);
    dlg.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'ok') return;
      const run = copyToLevels({ ...r.spec, levels: boxes.filter((b) => b.box.checked).map((b) => b.l.guid) });
      let told = false;
      commit((editor) => {
        const res = run(editor);
        if (!told) { told = true; last = report(res, r.left); const bad = res.skipped.length > 0; queueMicrotask(() => say(last, bad)); }
        return res;
      }, { label: t('copylv.label', { n: r.n }), verb: t('model.verb.copied'), onError: (err, why) => say(err.report ? report(err.report, r.left) : why, true) });
    });
    dlg.addEventListener('close', () => dlg.remove());
    root.append(dlg);
    dlg.showModal();
    return true;
  }

  exts.push({ settled: () => { if (last) { say(last); last = ''; } } });   // the reload writes over the status line: said again
  MS.copyToLevels = copyDialog;
  return { copyToLevels: copyDialog };
}
