/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plantsteel-bim-ui.js: Structure > Pipe rack (0.13 FX.745 P6a, lane plant-steel). A button beside Footing in the Structure toolbar ([data-plant-rack], put there by
 * struct-ui.js through mountRack(A)) opens the Pipe rack window [data-plant-dlg]: the racks already in the file (Edit / Delete) and the rack's numbers (bays, width,
 * tier heights, the four sections, braced bays, the start point and direction on the plan). Place / Apply writes the rack through plantsteel-bim.js: one IfcElementAssembly
 * with an IfcColumn, IfcBeam or IfcMember for each generated member, so Analysis reads the rack. One undo step each.
 * Test hook: window.bimcraftRack = { open, state }.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen } from './model-units.js';
import { unitFmt, assemblyUnits } from './object-units.js';   // 0.13 MU.3: units per object
import { sectionFamilies, sectionNames, sectionLabel, sectionRecord } from './struct-types.js';
import { readPlants, placePlant, changePlant, removePlants, generate } from './plantsteel-bim.js';
import { defaults, clean } from './plantsteel/plantsteel.js';

const familyOf = (name) => sectionRecord(name)?.family || 'IPE';
const spanList = (text, units) => { const out = []; for (const tk of String(text).trim().split(/[\s,;]+/).filter(Boolean)) { const m = /^(\d+)\s*[x*]\s*(.+)$/i.exec(tk); if (m) { const v = parseLen(m[2], units); for (let i = 0; i < Math.min(+m[1], 40); i++) out.push(v); } else out.push(parseLen(tk, units)); } return out; };
// MU.3: a number and its mark are one length ("600 cm 600 cm" is two)
const marked = (text) => String(text).replace(/(\d)\s+(mm|cm|m|in|ft)\b/g, '$1$2');

export function mountRack(A) {
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const levelGuid = () => A.S.data.levels.find((l) => l.id === A.S.level)?.guid;
  const R = { state: null, open: null };
  const foot = A.root.querySelector('[data-mtool="footing"]');
  if (!foot || A.root.querySelector('[data-plant-rack]')) return R;
  const btn = el('button', { type: 'button', className: 'bc-tool', title: t('rack.dlg.title'), 'data-plant-rack': '' }, el('i', { className: 'bi bi-diagram-3', 'aria-hidden': 'true' }), el('span', {}, t('rack.dlg.tool')));
  foot.after(btn);

  function open() {
    const ed = A.ed();
    if (!ed || ed.mid == null || !A.S.data) { A.host.status(t('rack.dlg.nomodel'), true); return; }
    let racks = [];
    try { racks = readPlants(W()).filter((p) => p.kind === 'rack'); } catch (e) { racks = []; }
    const body = el('div', { className: 'bc-plant-body' });
    const msgs = el('ul', { className: 'bc-plant-msgs', 'data-plant-msgs': '', 'aria-live': 'polite' });
    const dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide', 'aria-labelledby': 'bc-plant-h', 'data-plant-dlg': '' },
      el('form', { method: 'dialog', noValidate: true }, el('h2', { className: 'bc-h', id: 'bc-plant-h' }, t('rack.dlg.title2')), body));
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg);
    R.open = dlg;

    function list() {
      const rows = racks.map((p) => el('li', { 'data-plant-row': p.guid },
        el('span', {}, t('rack.dlg.row', { bays: p.rec.bays.length, tiers: p.rec.tiers.length, n: p.parts.length })),
        el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', 'data-plant-edit': p.guid, onclick: () => form(p) }, t('rack.dlg.edit')),
        el('button', { type: 'button', className: 'bc-btn btn-line btn-danger btn-sm-cc', 'data-plant-delete': p.guid, onclick: () => { A.commit(removePlants([p.guid]), { label: t('rack.dlg.tool'), verb: t('model.verb.deleted') }); dlg.close(); } }, t('rack.dlg.delete'))));
      body.replaceChildren(el('p', { className: 'bc-sub' }, t('rack.dlg.lede')), el('ul', { className: 'bc-plant-list' }, ...(rows.length ? rows : [el('li', {}, t('rack.dlg.none'))])),
        el('div', { className: 'bc-dlg-actions' }, el('button', { type: 'button', className: 'bc-btn btn-plot btn-sm-cc', 'data-plant-new': '', onclick: () => form(null) }, t('rack.dlg.new')), el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', onclick: () => dlg.close() }, t('rack.dlg.close'))));
    }

    function form(cur) {
      const rec = cur ? JSON.parse(JSON.stringify(cur.rec)) : defaults('rack', { code: 'EN' });
      if (!cur) { rec.origin = [0, 0, 0]; rec.baseZ = 0; }
      R.state = rec;
      // 0.13 MU.3: a rack with units of its own is read and typed in them
      const units = assemblyUnits(A.S.data?.ownUnits?.byGuid, cur) || A.units(), F = unitFmt(units, A.units(), L);
      const lenIn = (key, get, set, attr) => {
        const i = el('input', { type: 'text', className: 'bc-input', value: F(get()), 'data-plant-field': attr });
        i.addEventListener('change', () => { const v = parseLen(i.value, units); if (Number.isFinite(v)) set(v); i.value = F(get()); update(); });
        return el('label', { className: 'bc-dlg-field' }, t(key), i);
      };
      const listIn = (key, get, set, attr) => {
        const i = el('input', { type: 'text', className: 'bc-input', value: get().map((v) => F(v)).join(' '), 'data-plant-field': attr });
        i.addEventListener('change', () => { const a = spanList(marked(i.value), units); if (a.length && a.every(Number.isFinite)) set(a); i.value = get().map((v) => F(v)).join(' '); update(); });
        return el('label', { className: 'bc-dlg-field' }, t(key), i);
      };
      const secIn = (key, get, set, attr) => {
        const fam = el('select', { className: 'bc-input', 'data-plant-field': attr + '-family' }, ...sectionFamilies().map((f) => el('option', { value: f.id }, f.id)));
        const size = el('select', { className: 'bc-input', 'data-plant-field': attr });
        const fill = (f, v) => { size.replaceChildren(...sectionNames(f).map((n) => el('option', { value: n }, sectionLabel(n)))); if (v && [...size.options].some((o) => o.value === v)) size.value = v; };
        const cs = sectionRecord(get());
        fam.value = cs?.family || familyOf(get()); fill(fam.value, cs?.name);
        fam.addEventListener('change', () => { fill(fam.value, null); set(size.value); update(); });
        size.addEventListener('change', () => { set(size.value); update(); });
        return el('label', { className: 'bc-dlg-field' }, t(key), el('span', { className: 'bc-plant-pair' }, fam, size));
      };
      const sel = (key, options, get, set, attr) => {
        const s = el('select', { className: 'bc-input', 'data-plant-field': attr }, ...options.map(([v, l]) => el('option', { value: v }, l)));
        s.value = String(get());
        s.addEventListener('change', () => { set(s.value); update(); });
        return el('label', { className: 'bc-dlg-field' }, t(key), s);
      };
      const braced = el('input', { type: 'text', className: 'bc-input', value: (rec.braced || []).map((i) => i + 1).join(' '), 'data-plant-field': 'braced' });
      braced.addEventListener('change', () => { rec.braced = braced.value.split(/[\s,;]+/).map(Number).filter((x) => Number.isInteger(x) && x >= 1 && x <= rec.bays.length).map((x) => x - 1); update(); });
      const ang = el('input', { type: 'text', className: 'bc-input', value: String(rec.angle), 'data-plant-field': 'angle' });
      ang.addEventListener('change', () => { const v = Number(ang.value); if (Number.isFinite(v)) rec.angle = v; update(); });
      const out = el('div', { className: 'bc-plant-out', 'data-plant-out': '' });
      const applyBtn = el('button', { type: 'button', className: 'bc-btn btn-plot btn-sm-cc', 'data-plant-apply': '' }, t(cur ? 'rack.dlg.apply' : 'rack.dlg.place'));
      function update() {
        const r = clean(rec);
        if (!r) { out.textContent = t('rack.dlg.bad'); applyBtn.disabled = true; return; }
        const g = generate(r);
        const hard = g.problems.filter((p) => p.code === 'section' || p.code === 'record');
        applyBtn.disabled = !!hard.length;
        out.replaceChildren(el('p', { 'data-plant-count': String(g.stats.members) }, t('rack.dlg.count', { n: g.stats.members, kg: g.stats.kg })),
          ...(g.problems.length ? [el('ul', {}, ...g.problems.map((p) => el('li', {}, t('rack.prob.' + p.code, p.fills))))] : []));
      }
      applyBtn.addEventListener('click', () => {
        for (const i of body.querySelectorAll('input[type="text"]')) i.dispatchEvent(new Event('change'));
        const r = clean(rec);
        if (!r) return;
        const guid = levelGuid();
        if (!guid) { A.host.status(t('model.err.nolevel'), true); return; }
        A.commit(cur ? changePlant(cur.guid, r) : placePlant({ storey: guid, rec: r }), { label: t('rack.dlg.tool'), verb: t(cur ? 'model.verb.changed' : 'model.verb.placed') });
        dlg.close();
      });
      const tierText = rec.tiers.map((x) => F(x.z)).join(' ');
      const tiers = el('input', { type: 'text', className: 'bc-input', value: tierText, 'data-plant-field': 'tiers' });
      tiers.addEventListener('change', () => { const a = spanList(marked(tiers.value), units); if (a.length && a.every((v) => Number.isFinite(v) && v >= 500)) { const sec = rec.tiers[0].beamSection; rec.tiers = a.sort((x, y) => x - y).map((z, i) => ({ z, beamSection: rec.tiers[i]?.beamSection || sec, load: rec.tiers[i]?.load || 0 })); } tiers.value = rec.tiers.map((x) => F(x.z)).join(' '); update(); });
      body.replaceChildren(
        el('p', { className: 'bc-sub' }, t('rack.dlg.level', { level: A.S.data.levels.find((l) => l.id === A.S.level)?.name || '' })),
        el('div', { className: 'bc-plant-grid' },
          listIn('rack.f.bays', () => rec.bays, (a) => { rec.bays = a; rec.braced = (rec.braced || []).filter((i) => i < a.length); braced.value = rec.braced.map((i) => i + 1).join(' '); }, 'bays'),
          lenIn('rack.f.width', () => rec.width, (v) => { rec.width = v; }, 'width'),
          el('label', { className: 'bc-dlg-field' }, t('rack.f.tiers'), tiers),
          lenIn('rack.f.origin.x', () => rec.origin[0], (v) => { rec.origin[0] = v; }, 'x'), lenIn('rack.f.origin.y', () => rec.origin[1], (v) => { rec.origin[1] = v; }, 'y'),
          el('label', { className: 'bc-dlg-field' }, t('rack.f.angle'), ang),
          secIn('rack.f.column', () => rec.columnSection, (v) => { rec.columnSection = v; }, 'column'),
          secIn('rack.f.tier.beam', () => rec.tiers[0].beamSection, (v) => { for (const x of rec.tiers) x.beamSection = v; }, 'beam'),
          secIn('rack.f.longit', () => rec.longit.section, (v) => { rec.longit.section = v; }, 'longit'),
          secIn('rack.f.brace', () => rec.brace.section, (v) => { rec.brace.section = v; }, 'brace'),
          el('label', { className: 'bc-dlg-field' }, t('rack.f.braced'), braced),
          sel('rack.f.pattern', ['X', 'K', 'diag'].map((k) => [k, t('rack.pattern.' + k.toLowerCase())]), () => rec.brace.pattern, (v) => { rec.brace.pattern = v; }, 'pattern'),
          sel('rack.f.bracesides', ['both', 'A', 'B'].map((k) => [k, t('rack.side.' + k.toLowerCase())]), () => rec.braceSides, (v) => { rec.braceSides = v; }, 'sides')),
        out, el('p', { className: 'bc-sub' }, t('rack.dlg.note')),
        el('div', { className: 'bc-dlg-actions' }, el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', 'data-plant-back': '', onclick: list }, t('rack.dlg.back')), el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', onclick: () => dlg.close() }, t('rack.dlg.close')), applyBtn));
      update();
    }
    list();
    dlg.showModal();
    void msgs;
  }
  R.open = null;
  btn.addEventListener('click', open);
  R.openDialog = open;
  if (typeof window !== 'undefined') window.bimcraftRack = R;
  return R;
}
