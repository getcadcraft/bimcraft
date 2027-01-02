/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/from2d-ui.js — "Build 3D from a drawing…" (sg-2461), through model-ui.js `extend()`; mep-ui.js mounts it.
 *   [data-f2d-open] (MEP ribbon): a small dialog. Choose the CadCraft drawing made with the MEP drafting add-on (a DXF, or a JSON list of
 *   its records), set the height of ducts and of pipes where the drawing has none (default 2700 / 300 mm, in the model's units), read it,
 *   and the dialog says what will be placed and what is skipped and why. Build puts the equipment and runs on the CURRENT level in
 *   ONE undo step. When the level holds parts built from a drawing of this name before, they are updated instead of doubled (a tick
 *   box; unticked places everything again). The box starts unticked, with a warning, when the drawing does not look like the one they
 *   came from. Runs that an update would leave, or has left, unconnected are counted. The reading, the matching and the plan are
 *   mep/from2d.js. Test hook: window.bimcraftFrom2d = { open(), state() }.
 */
import { planFrom2d, buildFrom2d, readBuilt, matchBuilt, entitiesFromModel, entitiesFromJson, unitsMmOf } from './from2d.js';
import { ModelWriter } from '../model-write.js';
import { fmtLen, parseLen, lenWhy } from '../model-units.js';
import { el } from '../ui-util.js';

export function mountFrom2d(modelUi) {
  let A = null, ST = null;
  const t = (...a) => A.t(...a);
  const L = (mm) => fmtLen(mm, A.units());
  const levelGuid = () => A.S.data.levels.find((l) => l.id === A.S.level)?.guid;

  async function readFile(file) {
    const text = await file.text();
    if (/^\s*[{[]/.test(text)) { const e = entitiesFromJson(text); if (!e) throw Object.assign(new Error('mep.f2d.err.json'), { key: 'mep.f2d.err.json' }); return { entities: e, unitsMm: 1 }; }
    const { readDxfModel } = await import('../dxf-model.js');
    const m = readDxfModel(text);
    return { entities: entitiesFromModel(m), unitsMm: unitsMmOf(m) };
  }

  function open() {
    if (!A.ed()) { A.host.status(t('mep.f2d.err.nomodel'), true); return; }
    A.root.querySelector('[data-f2d-dialog]')?.remove();
    const S = ST = { entities: null, unitsMm: 1, zDuct: 2700, zPipe: 300, plan: null, name: '', update: null, matched: null };   // update: null until the box is touched
    const say = el('p', { className: 'bc-muted', role: 'status', 'data-f2d-say': '' }, t('mep.f2d.pick'));
    const err = el('p', { className: 'bc-input-err', role: 'alert', 'data-f2d-err': '' });
    const sum = el('div', { 'data-f2d-sum': '' });
    const file = el('input', { type: 'file', accept: '.dxf,.json', 'data-f2d-file': '', 'aria-label': t('mep.f2d.file') });
    const zin = (key, label, data) => el('label', {}, el('span', {}, label), ' ', el('input', { type: 'text', className: 'bc-input bc-num', size: 8, value: L(S[key]), [data]: '' }));
    const zd = zin('zDuct', t('mep.f2d.zduct'), 'data-f2d-zduct'), zp = zin('zPipe', t('mep.f2d.zpipe'), 'data-f2d-zpipe');
    const build = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', disabled: true, 'data-f2d-build': '' }, t('mep.f2d.build'));
    const cancel = el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel', formnovalidate: true }, t('model.gp.cancel'));
    /** The plan set against what this level already holds from drawings. */
    function match() {
      S.matched = null;
      if (!S.plan) return;
      const e = A.ed(), g = levelGuid();
      const built = e && g ? readBuilt(new ModelWriter(e.W, e.api, e.mid), g) : [];
      S.again = built.some((b) => b.drawing === S.name);
      S.matched = matchBuilt(S.plan, built, S.name, S.update);
    }
    function draw() {
      sum.replaceChildren();
      match();
      const p = S.plan;
      if (!p) { build.disabled = true; return; }
      const s = p.summary, c = S.matched.changes, on = S.update ?? c.known;
      if (S.again) {
        if (!c.known) sum.append(el('p', { 'data-f2d-unsure': '' }, t('mep.f2d.upd.unsure')));
        const box = el('input', { type: 'checkbox', checked: on, 'data-f2d-update': '' });
        box.addEventListener('change', () => { S.update = box.checked; draw(); sum.querySelector('[data-f2d-update]')?.focus(); });
        sum.append(el('p', {}, el('label', {}, box, ' ', t('mep.f2d.upd.check', { name: S.name }))));
      }
      if (S.again && on) {
        sum.append(el('p', { 'data-f2d-changes': c.place + '/' + c.update + '/' + c.same }, t('mep.f2d.upd.counts', { eq: s.equipment, runs: s.runs, place: c.place, update: c.update, same: c.same })));
        if (c.gone) sum.append(el('p', { 'data-f2d-gone': String(c.gone) }, t('mep.f2d.upd.gone', { n: c.gone })));
        const cut = [...S.matched.equipment, ...S.matched.runs].filter((x) => x.cut).length, held = c.held - cut;
        if (held) sum.append(el('p', { 'data-f2d-held': String(held) }, t('mep.f2d.upd.held', { n: held })));
        if (cut) sum.append(el('p', { 'data-f2d-cut': String(cut) }, t('mep.f2d.upd.cut', { n: cut })));
        if (c.loose) sum.append(el('p', { 'data-f2d-loose': String(c.loose) }, t('mep.f2d.upd.loose', { n: c.loose })));
        sum.append(el('p', { className: 'bc-muted', 'data-f2d-heights': '' }, t('mep.f2d.upd.heights')));
      } else {
        sum.append(el('p', { 'data-f2d-count': '' }, t('mep.f2d.summary', { eq: s.equipment, runs: s.runs, pipes: s.pipes, ducts: s.ducts, flex: s.flex, joined: s.joined })));
        if (S.again) sum.append(el('p', { 'data-f2d-copies': '' }, t('mep.f2d.upd.copies')));
      }
      if (c.others.length) sum.append(el('p', { 'data-f2d-others': '' }, t('mep.f2d.upd.others', { names: c.others.join(', ') })));
      if (p.equipment.length && p.equipment.every((e) => !e.handle && !e.uid)) sum.append(el('p', { 'data-f2d-nohandles': '' }, t('mep.f2d.upd.nohandles')));
      if (s.valves) sum.append(el('p', { 'data-f2d-valves': String(s.valves) }, t('mep.f2d.valves', { n: s.valves })));
      if (p.skipped.length) sum.append(el('p', {}, t('mep.f2d.skipped', { n: s.skipped })), el('ul', { 'data-f2d-skipped': '' }, ...p.skipped.map((x) => el('li', {}, x.what + ' ×' + x.n + ': ' + t(x.why)))));
      build.disabled = !(c.place || c.update);
    }
    function replan() {
      err.textContent = '';
      const d = parseLen(zd.querySelector('input').value, A.units()), p = parseLen(zp.querySelector('input').value, A.units());
      if (!Number.isFinite(d) || !Number.isFinite(p) || d < 0 || p < 0) { err.textContent = lenWhy(t); return; }
      S.zDuct = d; S.zPipe = p;
      S.plan = S.entities ? planFrom2d(S.entities, { unitsMm: S.unitsMm, zDuct: d, zPipe: p }) : null;
      draw();
    }
    file.addEventListener('change', async () => {
      err.textContent = '';
      const f = file.files?.[0];
      if (!f) return;
      S.entities = S.plan = null; say.textContent = t('mep.f2d.pick'); draw();   // the drawing before is dropped first: it is never built for this file
      try { const r = await readFile(f); S.entities = r.entities; S.unitsMm = r.unitsMm; S.name = f.name; S.update = null; } catch (e) { err.textContent = t(e.key || 'mep.f2d.err.read', { file: f.name }); return; }
      say.textContent = S.entities.length ? t('mep.f2d.read', { n: S.entities.length, file: f.name }) : t('mep.f2d.none');
      replan();
    });
    zd.addEventListener('change', replan); zp.addEventListener('change', replan);
    build.addEventListener('click', async () => {
      if (!S.matched) return;
      const g = levelGuid();
      if (!g) { err.textContent = t('model.err.nolevel'); return; }
      const n = S.matched.summary, c = S.matched.changes, again = S.again && (S.update ?? c.known), plan = S.matched, name = S.name;
      dlg.close();
      await new Promise((r) => setTimeout(r, 120));   // closing the dialog gives focus back to the page a moment later; other panels refresh on focus and must not meet the model mid-reload
      let refused = false, left = 0;   // a build the model refuses changes nothing: its reason stays, no "done" is said over it
      const run = buildFrom2d(plan, g, name);
      A.commit((ed) => { const r = run(ed); left = r.left; return r; }, { label: t('mep.f2d.label'), verb: t('model.verb.placed'), onError: (e, why) => { refused = true; A.host.status(why, true); } });
      const done = again ? t('mep.f2d.done.upd', { place: c.place, update: c.update, skipped: n.skipped }) : t('mep.f2d.done', { eq: n.equipment, runs: n.runs, skipped: n.skipped });
      if (!refused) A.host.status(left ? done + ' ' + t('mep.f2d.done.loose', { n: left }) : done, left > 0);
    });
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-f2d-h', 'data-f2d-dialog': '' },
      el('form', { method: 'dialog' },
        el('h2', { className: 'bc-h', id: 'bc-f2d-h' }, t('mep.f2d.title')),
        el('p', { className: 'bc-muted' }, t('mep.f2d.note')),
        el('p', {}, file), el('p', {}, zd, ' ', zp), say, sum, err,
        el('p', { className: 'bc-lib-actions' }, build, cancel)));
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg);
    dlg.showModal();
  }

  A = modelUi.extend({ tools: [], refresh() { /* nothing to refresh: a command, no state in the model */ } });
  for (const b of A.root.querySelectorAll('[data-f2d-open]')) if (!b.dataset.bound) { b.dataset.bound = '1'; b.addEventListener('click', () => { const m = b.closest('details'); if (m) m.open = false; open(); }); }
  const api = { open, state: () => ST };
  if (typeof window !== 'undefined') window.bimcraftFrom2d = api;
  return api;
}
