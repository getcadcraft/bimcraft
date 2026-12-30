/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mass-link-ui.js: the "Elements on faces" panel of one building mass (0.15 MW.694; mass-link.js has the model). It is shown in
 * Properties when the mass is picked (model-site-mass-ui.js) and under a massing option's row (mass-options-ui.js):
 *   tick faces (sides, floors, roof), choose the types, Make elements
 *   Update from mass (asks before it overwrites an element changed by hand), the automatic tick, elements whose face is gone
 * massFacesPanel(host, guid): host = { writer() -> ModelWriter | null, run(op, label, done()), status(text, isError), redraw() }.
 * orphanNote(w) -> a paragraph naming the elements whose mass is not in the model any more, or ''.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { readMasses } from './model-site-mass.js';
import { readLevels } from './model-levels.js';
import { massShape, sideFaces, readLinks, orphanLinks, makeOnFaces, planFollow, followMass, setFollow, follows } from './mass-link.js';
import { wallTypes, typeName } from './model-walls.js';
import { elementTypes } from './element-types.js';
import { fmtLen, getDisplayUnits } from './model-units.js';

const state = new Map();   // mass guid -> what is ticked and chosen (kept while the panel is drawn again)
const stateOf = (guid) => { if (!state.has(guid)) state.set(guid, { sides: new Set(), floors: false, roof: false, wall: 'ext-2x6', floor: '', roofType: '' }); return state.get(guid); };

/** Three answers: overwrite the elements changed by hand, keep them, or do nothing. */
function askOverwrite(n) {
  return new Promise((resolve) => {
    const dlg = el('dialog', { className: 'bc-dialog', 'data-masslink-ask': '', 'aria-label': t('masslink.ask.title') });
    let answer = '';
    const btn = (value, key, cls, attr) => el('button', { type: 'button', className: cls + ' btn-sm-cc', [attr]: '', onClick: () => { answer = value; dlg.close(); } }, t(key));
    const keep = btn('keep', 'masslink.ask.keep', 'btn-plot', 'data-masslink-keep');
    dlg.append(el('h2', { className: 'bc-h' }, t('masslink.ask.title')), el('p', {}, t('masslink.ask.line', { n })),
      el('p', { className: 'bc-lib-actions' }, keep, btn('overwrite', 'masslink.ask.overwrite', 'btn-line btn-danger', 'data-masslink-overwrite'), btn('', 'masslink.ask.cancel', 'btn-line', 'data-masslink-cancel')));
    dlg.addEventListener('keydown', (e) => e.stopPropagation());
    dlg.addEventListener('close', () => { dlg.remove(); resolve(answer); });
    document.body.append(dlg);
    dlg.showModal();
    keep.focus();
  });
}

/** What a linked element is called in a list: by the face it was made on. */
function names(w, links) {
  const levels = readLevels(w);
  return links.map((l) => (l.face === 'side' ? t('masslink.name.wall', { n: l.index + 1 }) : l.face === 'roof' ? t('masslink.name.roof') : t('masslink.name.floor', { level: levels.find((x) => x.guid === l.level)?.name || '?' }))).join('; ');
}

export function orphanNote(w) {
  const lost = w ? orphanLinks(w) : [];
  return lost.length ? el('p', { className: 'bc-muted', 'data-masslink-orphans': '' }, t('masslink.orphans', { n: lost.length, list: names(w, lost) })) : '';
}

export function massFacesPanel(host, guid) {
  const w = host.writer();
  const m = w && readMasses(w).find((x) => x.guid === guid);
  if (!m) return el('div', {});
  const S = stateOf(guid), U = getDisplayUnits(), s = massShape(w, m), links = readLinks(w).filter((l) => l.mass === guid || (m.massId && l.massId === m.massId));
  const plan = planFollow(w, guid);
  const box = (checked, attr, label, fn, extra = {}) => { const i = el('input', { type: 'checkbox', [attr]: extra.value ?? '' }); i.checked = checked; i.addEventListener('change', () => fn(i.checked)); return el('label', { className: 'bc-check' }, i, ' ' + label); };
  const select = (attr, label, value, options, fn) => { const sel = el('select', { className: 'bc-input', [attr]: '', 'aria-label': label }, options.map(([v, text]) => el('option', { value: v, selected: v === value }, text))); sel.addEventListener('change', () => fn(sel.value)); return el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, label), sel); };
  const btn = (cls, attr, key, fn) => el('button', { type: 'button', className: cls + ' btn-sm-cc', [attr]: '', onClick: fn }, t(key));
  let slabs = [];
  try { slabs = elementTypes(w, 'floor').map((x) => [x.key, x.name]); } catch (e) { slabs = []; }
  const slabTypes = [['', t('masslink.notype')], ...slabs];
  const faces = s.free ? s.sides : sideFaces(s.pts);   // MW.1366: a freeform mass offers its upright flat faces
  const has = (i) => plan.some((p) => p.face === 'side' && p.index === i && p.status !== 'gone');
  const sideBoxes = faces.map((f) => box(S.sides.has(f.i), 'data-masslink-side', t('masslink.side', { n: f.i + 1, len: fmtLen(f.len, U), dir: t('masslink.dir.' + f.compass) }) + (has(f.i) ? ' ' + t('masslink.has') : ''), (on) => { if (on) S.sides.add(f.i); else S.sides.delete(f.i); }, { value: String(f.i) }));
  const make = () => {
    const o = makeOnFaces(guid, { sides: [...S.sides].filter((i) => i < faces.length), floors: S.floors, roof: S.roof, wallType: S.wall, floorType: S.floor, roofType: S.roofType });
    host.run(o, t('masslink.make.label', { name: m.name }), () => host.status(t('masslink.made', o.info) + (o.info.levels ? ' ' + t('masslink.levels', { n: o.info.levels }) : '') + (o.info.had ? ' ' + t('masslink.had', { n: o.info.had }) : '')));
  };
  const update = async () => {
    const now = planFollow(host.writer(), guid);
    const edited = now.filter((p) => p.status === 'edited').length, ready = now.filter((p) => p.status === 'update').length;
    let overwrite = false;
    if (edited) {
      const a = await askOverwrite(edited);
      if (!a) return;
      overwrite = a === 'overwrite';
    }
    if (!ready && !overwrite) { host.status(t(edited ? 'masslink.kept' : 'masslink.uptodate', { n: edited })); return; }
    const o = followMass(guid, { overwrite });
    host.run(o, t('masslink.update.label', { name: m.name }), () => host.status(t('masslink.updated', { n: o.info.moved }) + (edited && !overwrite ? ' ' + t('masslink.kept', { n: edited }) : '') + (o.info.blocked ? ' ' + t('masslink.blocked', { n: o.info.blocked }) : '')));
  };
  const count = (st) => plan.filter((p) => p.status === st).length;
  const byGuid = new Map(links.map((l) => [l.guid, l]));
  const listOf = (st, key, attr) => { const rows = plan.filter((p) => p.status === st); return rows.length ? el('p', { className: 'bc-muted', [attr]: '' }, t(key, { n: rows.length, list: names(w, rows.map((r) => byGuid.get(r.guid))) })) : ''; };
  const kids = [
    el('h4', { className: 'bc-massopt-set' }, t('masslink.title', { name: m.name })),
    el('p', { className: 'bc-muted' }, t('masslink.intro')),
    ...sideBoxes.map((b) => el('div', {}, b)),
    s.free && s.leaning ? el('p', { className: 'bc-muted', 'data-masslink-leaning': '' }, t('massopt.free.leaning', { n: s.leaning })) : '',
    el('div', {}, box(S.floors, 'data-masslink-floors', t('masslink.floors'), (on) => { S.floors = on; })),
    el('div', {}, box(S.roof, 'data-masslink-roof', t('masslink.roof'), (on) => { S.roof = on; })),
    select('data-masslink-walltype', t('masslink.walltype'), S.wall, wallTypes(w).map((x) => [x.key, typeName(x)]), (v) => { S.wall = v; }),
    select('data-masslink-floortype', t('masslink.floortype'), S.floor, slabTypes, (v) => { S.floor = v; }),
    select('data-masslink-rooftype', t('masslink.rooftype'), S.roofType, slabTypes, (v) => { S.roofType = v; }),
    el('p', { className: 'bc-muted' }, t('masslink.levelsnote')),
    el('div', { className: 'bc-find-row' },
      btn('btn-line', 'data-masslink-all', 'masslink.all', () => { faces.forEach((f) => S.sides.add(f.i)); S.floors = true; S.roof = true; host.redraw(); }),
      btn('btn-plot', 'data-masslink-make', 'masslink.make', make)),
  ];
  if (links.length) {
    kids.push(el('p', { 'data-masslink-count': '' }, t('masslink.count', { n: links.length, update: count('update'), edited: count('edited') })),
      el('div', { className: 'bc-find-row' }, btn('btn-line', 'data-masslink-update', 'masslink.update', update)),
      listOf('gone', 'masslink.gone', 'data-masslink-gone'), listOf('blocked', 'masslink.blockedlist', 'data-masslink-blocked'), listOf('edited', 'masslink.editedlist', 'data-masslink-edited'));
  }
  kids.push(el('div', {}, box(follows(w, m.id), 'data-masslink-auto', t('masslink.auto'), (on) => host.run(setFollow(guid, on), t('masslink.auto.label', { name: m.name }), () => host.status(t(on ? 'masslink.auto.on' : 'masslink.auto.off'))))),
    el('p', { className: 'bc-muted' }, t('masslink.auto.note')));
  return el('div', { className: 'bc-masslink', 'data-masslink': guid }, ...kids);
}
