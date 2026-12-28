/* SPDX-License-Identifier: Apache-2.0 */
/**
 * relevel-ui.js — 0.15 MW.619: the "Level and material" block of Properties for any pick: move the picked elements to another level
 * (keeping the height in the building or the offset from the level) and set their material from the project materials. model-relevel.js
 * does the work; mui-props.js decorate() draws this block under the pick's name. Elements that cannot take the change are named in the
 * status line with the reason.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { moveToLevel, setMaterial, planMove, planMaterial } from './model-relevel.js';
import { readMaterials } from './project-materials.js';
import { offers, optionLabel, copyName } from './favourite-materials-ui.js';   // MW.687
import { readPatterns } from './hatch-patterns.js';   // MW.687
import { ModelWriter } from './model-write.js';
import { val } from './ifc-util.js';
import { readFixturePorts } from './mep-model.js';   // MW.1279

/** "2 pinned, 1 not found": the reasons of what was left alone, counted. */
export function skipText(skipped) {
  const by = new Map();
  const fills = new Map();
  for (const s of skipped) { by.set(s.why, (by.get(s.why) || 0) + 1); if (s.fill) fills.set(s.why, s.fill); }
  return [...by].map(([why, n]) => t('relevel.skipn', { n, why: t(why.includes('.') ? why : 'relevel.skip.' + why, fills.get(why)) })).join('; ');
}
export function doneText(kind, r, name) {
  const n = kind === 'move' ? r.moved.length : r.changed.length;
  const parts = [t(kind === 'move' ? 'relevel.done' : 'relevel.matdone', { n, level: name, name })];
  if (r.skipped.length) parts.push(t('relevel.skipped', { list: skipText(r.skipped) }));
  return parts.join(' ');
}
/** MW.1279: "1 item and 3 run parts moved. Open end left at Tee #100012 on Level 1." */
export function branchDoneText(r, openName) {
  const parts = [t('relevel.branch.done', { items: r.moved.length, parts: r.branchParts })];
  for (const o of r.openAt || []) parts.push(t('relevel.branch.open', { name: openName(o), level: o.level }));
  if (r.skipped.length) parts.push(t('relevel.skipped', { list: skipText(r.skipped) }));
  return parts.join(' ');
}

export function relevelBlock(ctx) {
  const { S, ed, kb, commit, selectedKeys, host, pickSnapshot } = ctx;
  const keys = selectedKeys();
  if (!keys.length) return null;
  const e = ed();
  if (!e?.api) return null;
  const guids = keys.map((k) => { const l = e.api.GetLine(e.mid, k - kb(), false); return l?.GlobalId ? val(l.GlobalId) : null; }).filter(Boolean);
  if (!guids.length) return null;
  const data = S.on && S.data ? S.data : pickSnapshot();
  const levels = (data?.levels || []).slice().sort((a, b) => b.elevation - a.elevation);
  if (levels.length < 1) return null;
  let mats = [], patterns = [];
  try { mats = readMaterials(new ModelWriter(e.W, e.api, e.mid)).filter((m) => m.category !== 'Membrane'); } catch (err) { mats = []; }
  try { patterns = readPatterns(new ModelWriter(e.W, e.api, e.mid)); } catch (err) { /* a damaged record: the plain fill */ }
  const offered = mats.length ? offers(mats, patterns).filter((o) => o.material.category !== 'Membrane') : [];   // MW.687: favourites first
  const say = (text, bad) => host.status(text, bad);
  const run = (kind, fn, label, name, extra, plan) => {
    if (plan && !(plan.would.length)) { say(t('relevel.err.nothing') + ' ' + t('relevel.skipped', { list: skipText(plan.skipped) }), true); return; }   // nothing to do: said, no empty undo step
    let told = false;
    commit((editor) => {
      const r = fn(editor);
      if (!told) { told = true; queueMicrotask(() => say(r.branchParts ? branchDoneText(r, openName) : doneText(kind, r, name), r.skipped.length > 0)); }
      return r;
    }, { label, verb: t(kind === 'move' ? 'relevel.verb.moved' : 'relevel.verb.material'), onError: (err, why) => say(err.report?.skipped?.length ? t(err.key) + ' ' + t('relevel.skipped', { list: skipText(err.report.skipped) }) : why, true), ...extra });
  };
  const openName = (o) => {
    const now = ed();
    if (!o.id || !now) return o.name || t('relevel.branch.tee');
    let n = '';
    try { n = new ModelWriter(now.W, now.api, now.mid).readPset(o.id, 'CadCraft_ElementNumber')?.Number || ''; } catch (err) { /* no number */ }
    return (o.name || t('relevel.branch.tee')) + (n ? ' #' + n : '');
  };
  // MW.1279: "With its branch" is offered when a picked element has a pipe or duct connected to it
  let connected = false;
  try {
    const picked = new Set(keys.map((k) => k - kb()));
    connected = readFixturePorts(new ModelWriter(e.W, e.api, e.mid)).some((p) => p.connected && picked.has(p.owner));
  } catch (err) { connected = false; }
  const branchBox = connected ? el('input', { type: 'checkbox', 'data-relevel-branch': '' }) : null;
  const lvSel = el('select', { className: 'bc-input', 'data-relevel-level': '', 'aria-label': t('relevel.level') }, el('option', { value: '' }, t('relevel.pick')), ...levels.map((l) => el('option', { value: l.guid }, l.name)));
  const keepSel = el('select', { className: 'bc-input', 'data-relevel-keep': '', 'aria-label': t('relevel.keep') },
    el('option', { value: 'height' }, t('relevel.keep.height')), el('option', { value: 'offset' }, t('relevel.keep.offset')));
  const moveBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-relevel-move': '', title: t('relevel.move.title') }, t('relevel.move'));
  moveBtn.addEventListener('click', () => {
    const lv = levels.find((l) => l.guid === lvSel.value);
    if (!lv) { say(t('relevel.err.pick'), true); return; }
    const withBranch = !!branchBox?.checked;
    const plan = planMove(new ModelWriter(e.W, e.api, e.mid), { guids, level: lv.guid, keep: keepSel.value, withBranch });
    // with a branch nothing is half moved: one refusal stops it all
    const no = withBranch && plan.skipped.filter((x) => x.why.startsWith('branch.') || x.why === 'relevel.err.nowall');
    if (no && no.length) { say(t('relevel.err.nothing') + ' ' + t('relevel.skipped', { list: skipText(no) }), true); return; }
    run('move', moveToLevel({ guids, level: lv.guid, keep: keepSel.value, withBranch }), t('relevel.label', { n: guids.length, level: lv.name }), lv.name, null, plan);
  });
  const matSel = el('select', { className: 'bc-input', 'data-relevel-material': '', 'aria-label': t('relevel.material') },
    el('option', { value: '' }, t('relevel.material.pick')), ...offered.map((o) => el('option', { value: o.material.id }, optionLabel(o))));
  const matBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-relevel-setmat': '', title: t('relevel.setmat.title') }, t('relevel.setmat'));
  matBtn.addEventListener('click', () => {
    const o = offered.find((x) => x.material.id === matSel.value), m = o?.material;
    if (!m) { say(t('relevel.err.pickmat'), true); return; }
    run('material', setMaterial({ guids, material: m.id, favourite: o.inProject ? null : o.fav, copyName }), t('relevel.matlabel', { n: guids.length }), m.name, null, planMaterial(new ModelWriter(e.W, e.api, e.mid), { guids, material: m.id, offered: m }));
  });
  const row = (label, ...c) => el('div', { style: 'display:flex;flex-wrap:wrap;gap:.35rem;align-items:center;margin:.25rem 0' }, el('span', { className: 'bc-sub' }, label), ...c);   // i18n-ignore: CSS
  branchBox?.addEventListener('change', () => { keepSel.disabled = branchBox.checked; if (branchBox.checked) keepSel.value = 'offset'; });
  return el('div', { 'data-model-relevel': '', style: 'margin:.5rem 0' }, el('strong', {}, t('relevel.title')),   // i18n-ignore: CSS
    row(t('relevel.level'), lvSel, keepSel, moveBtn),
    ...(branchBox ? [row('', el('label', { title: t('relevel.branch.title') }, branchBox, ' ', t('relevel.branch')))] : []), row(t('relevel.material'), matSel, matBtn));
}
