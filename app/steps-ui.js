/* SPDX-License-Identifier: Apache-2.0 */
/**
 * steps-ui.js: the two buttons under Changes (step-journal.js): Save steps file… writes what the tools did in this model; Replay a
 * steps file… runs one on this model through the batch preview (batch-preview.js). Nothing changes before the person's Apply.
 *
 *   mountStepsUi({ root, ed(), status(text, bad), download(blob, name, type), fileName(), commit(run, label, onError), planner, dry(args, inspect), idle() })
 */
import { t } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { readJournal, toStepsFile, readStepsFile, clearOp, MAX_STEPS, MAX_FILE } from './step-journal.js';

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === 'className') n.className = v; else n.setAttribute(k, v); }
  n.append(...kids.filter((x) => x !== null && x !== undefined));
  return n;
};

export function mountStepsUi(ctx) {
  const { root } = ctx;
  let dlg = null;

  const writer = () => { const e = ctx.ed(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const open = (title, attr, ...body) => {
    dlg?.remove();
    const h = 'bc-steps-h';
    dlg = el('dialog', { className: 'bc-dialog bc-steps-dlg', 'aria-labelledby': h, [attr]: '' }, el('h2', { className: 'bc-h', id: h }, title), ...body);
    const d = dlg;
    d.addEventListener('close', () => d.remove());
    root.append(d);
    d.showModal();
    return d;
  };
  const closeButton = () => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-steps-close': '' }, t('dialog.cancel')); b.addEventListener('click', () => dlg.close()); return b; };

  async function save() {
    await ctx.idle();
    const w = writer();
    if (!w) { ctx.status(t('steps.none'), true); return; }
    const { entries, dropped } = readJournal(w);
    const n = entries.length;
    const info = el('p', { 'data-steps-count': String(n) }, n ? t('steps.count', { n }) : t('steps.none'));
    const num = (attr, value) => el('input', { type: 'number', className: 'bc-input field-cc', min: '1', max: String(n), step: '1', value: String(value), [attr]: '', inputmode: 'numeric' });
    const from = num('data-steps-from', Math.max(1, n - MAX_STEPS + 1)), to = num('data-steps-to', n);
    const outside = el('p', { 'data-steps-outside': '', role: 'status' }), long = el('p', { 'data-steps-long': '' }), bad = el('p', { className: 'bc-muted', role: 'alert', 'data-steps-bad': '' });
    const go = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-steps-download': '' }, t('steps.save.go'));
    const clear = el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-steps-clear': '' }, t('steps.clear'));
    let file = null;
    const work = () => {
      const a = Number(from.value), b = Number(to.value);
      const ok = n > 0 && Number.isInteger(a) && Number.isInteger(b) && a >= 1 && b <= n && a <= b && b - a < MAX_STEPS;
      file = ok ? toStepsFile(entries, { from: a, to: b }) : null;
      if (file) file.notes.dropped = dropped;
      bad.textContent = !n || ok ? '' : t('steps.range', { max: MAX_STEPS });
      outside.textContent = file && file.notes.outside ? t('steps.outside', { n: file.notes.outside }) : '';
      long.textContent = file?.notes.notReplayable ? t('steps.long', { n: file.notes.notReplayable.length, tools: file.notes.notReplayable.map((x) => x.tool).join(', ') }) : '';
      go.disabled = !file || !file.steps.length;
    };
    from.addEventListener('input', work); to.addEventListener('input', work);
    go.addEventListener('click', () => {
      const name = (ctx.fileName() || 'model').replace(/\.(?:ifc|ifczip|rvt|rfa|rte)$/i, '') + '.steps.json';
      ctx.download(new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' }), name, 'application/json');
      ctx.status(t('steps.saved', { n: file.steps.length, name }));
      dlg.close();
    });
    clear.disabled = !n;
    clear.addEventListener('click', () => {
      let why = null;
      ctx.commit(clearOp(), t('steps.cleared'), (e) => { why = String(e?.message || e); });
      if (why) { bad.textContent = why; return; }
      ctx.status(t('steps.cleared'));
      dlg.close();
    });
    open(t('steps.save.head'), 'data-steps-save-dialog', info,
      dropped ? el('p', {}, t('steps.dropped', { n: dropped })) : null,
      n ? el('p', { className: 'bc-steps-range' }, el('label', {}, t('steps.from') + ' ', from), ' ', el('label', {}, t('steps.to') + ' ', to)) : null,
      outside, long, bad,
      el('p', { className: 'bc-muted' }, t('steps.byhand')),
      el('p', { className: 'bc-lib-actions' }, go, clear, closeButton()));
    work();
  }

  async function run(text, name) {
    const r = readStepsFile(text);
    if (r.problems.length) {
      const p = r.problems[0];
      const why = t('steps.bad.' + p.code, { n: p.n ?? '', max: MAX_STEPS });
      ctx.status(why, true);
      open(t('steps.replay.title'), 'data-steps-refused', el('p', { role: 'alert' }, why), el('p', {}, t('steps.unchanged')), el('p', { className: 'bc-lib-actions' }, closeButton()));
      return false;
    }
    if (!ctx.planner) { ctx.status(t('steps.no3d'), true); return false; }
    await ctx.idle();
    const args = { steps: r.steps, label: t('steps.replay.label', { name }).slice(0, 100) };
    try {
      await ctx.planner.propose(args, (inspect) => ctx.dry(args, inspect));
      ctx.status(r.skipped?.length ? t('steps.skipped', { n: r.skipped.length, tools: r.skipped.join(', ') }) : t('steps.ready', { n: r.steps.length }), !!r.skipped?.length);
    } catch (e) { console.error(e); ctx.status(t('batchplan.failed', { why: String(e?.message || e) }), true); return false; }
    return true;
  }

  function pick() {
    const input = el('input', { type: 'file', accept: '.json,application/json', hidden: '', 'data-steps-file': '' });
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) return;
      await run(f.size > MAX_FILE ? 'x'.repeat(MAX_FILE + 1) : await f.text(), f.name);
    });
    root.querySelector('[data-steps-file]')?.remove();
    root.append(input);
    input.click();
  }

  root.querySelectorAll('[data-steps-save]').forEach((b) => b.addEventListener('click', () => save()));
  root.querySelectorAll('[data-steps-replay]').forEach((b) => b.addEventListener('click', () => pick()));
  return { save, pick, run };
}
