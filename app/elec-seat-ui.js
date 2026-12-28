/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elec-seat-ui.js — MW.1294 / MW.1482: Seat on a linked model's walls. The picked parts, already placed (fixtures, radiators, terminals,
 * ceiling and wall devices, furniture, pipes and ducts), go to the nearest wall face of ONE linked model the person chooses, within a reach,
 * in one undo step (res-seat.js seatParts; the assistant's parts_seat does the same).
 * Where a person finds it: the button beside the Electrical tool [data-res-elseat] (command build.seatdevices) and the picked device's properties.
 * The button is off, with the reason as its tooltip, while no part is picked or no linked model is loaded.
 * Hooks for tests: [data-res-elseat-dialog], [data-elseat-kinds], [data-elseat-link], [data-elseat-reach], [data-elseat-gap],
 * [data-elseat-pipe], [data-elseat-duct], [data-elseat-go].
 */
import { el } from './ui-util.js';
import { parseLen, fmtLen } from './model-units.js';
import { ModelWriter } from './model-write.js';
import { SEAT_REACH } from './res-elec.js';
import { seatables, planSeatParts, seatParts, SEAT_GAP, SEAT_CLEARANCE } from './res-seat.js';
import { loadedLinks, linkWallsAt } from './link-source.js';

const KINDS = ['fixture', 'radiator', 'terminal', 'equipment', 'ceiling', 'device', 'furniture', 'part', 'pipe', 'duct'];

export function mountElecSeat({ modelUi, A, R, t, L }) {
  const withUnit = (mm) => fmtLen(mm, A.units(), { unit: true });
  const buttons = () => A.root.querySelectorAll('[data-res-elseat]');
  const writer = () => { const ed = A.ed(); return new ModelWriter(ed.W, ed.api, ed.mid); };
  let known = null;   // the model's parts, read once until the model changes
  /** The picked parts, from the keys picked in the views. */
  function picked() {
    const keys = new Set(A.host.viewer?.()?.selection || []), k = A.kb();
    if (!keys.size || A.ed()?.mid == null) return [];
    known ||= seatables(writer());
    return known.filter((s) => s.ids.some((id) => keys.has(k + id)));
  }
  const reason = () => (!picked().length ? t('elseat.why.pick.parts') : !loadedLinks().length ? t('elseat.why.link') : '');
  function update() {
    let why = '';
    try { why = reason(); } catch (e) { why = t('elseat.why.pick.parts'); }
    for (const b of buttons()) { b.disabled = !!why; b.title = why || t('elseat.tip.parts'); }
  }
  const changed = () => { known = null; update(); };
  const settled = () => new Promise((done) => { const tick = () => { const S = A.S; if (S && !S.busy && !S.reloading && !(S.queue || []).length && A.ed()?.mid != null) done(); else setTimeout(tick, 30); }; setTimeout(tick, 0); });

  let last = { link: '', reach: SEAT_REACH.start, gap: SEAT_GAP.start, pipe: SEAT_CLEARANCE.pipe, duct: SEAT_CLEARANCE.duct };
  function open() {
    known = null;
    const why = reason();
    if (why) { A.host.status(why, true); return; }
    const list = picked(), guids = list.map((s) => s.guid), links = loadedLinks();
    const sel = el('select', { className: 'field-cc', 'data-elseat-link': '' }, ...links.map((l) => el('option', { value: l.id }, l.name)));
    sel.value = links.some((l) => l.id === last.link) ? last.link : links[0].id;
    const bad = el('p', { className: 'bc-note', role: 'alert' });
    const row = (label, control) => el('p', {}, el('label', {}, el('span', {}, label + ' '), control));
    const fields = [];
    const len = (key, label, range, hook) => {
      const input = el('input', { type: 'text', className: 'bc-input bc-num', size: 8, value: withUnit(last[key]), [hook]: '' });
      fields.push({ key, label, range, input });
      return row(label, input);
    };
    const counts = el('ul', { 'data-elseat-kinds': '' }, ...KINDS.filter((k) => list.some((s) => s.kind === k)).map((k) => el('li', {}, t('elseat.kind.' + k, { n: list.filter((s) => s.kind === k).length }))));
    const has = (k) => list.some((s) => s.kind === k);
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-elseat-h', 'data-res-elseat-dialog': '' });
    const form = el('form', {},
      el('h2', { className: 'bc-h', id: 'bc-elseat-h' }, t('elseat.title')),
      counts, row(t('elseat.link'), sel),
      len('reach', t('elseat.reach'), SEAT_REACH, 'data-elseat-reach'),
      len('gap', t('elseat.gap'), SEAT_GAP, 'data-elseat-gap'),
      has('pipe') ? len('pipe', t('elseat.clear.pipe'), SEAT_CLEARANCE, 'data-elseat-pipe') : null,
      has('duct') ? len('duct', t('elseat.clear.duct'), SEAT_CLEARANCE, 'data-elseat-duct') : null,
      el('p', { className: 'bc-note' }, t('elseat.note.parts')),
      has('device') ? el('p', { className: 'bc-note' }, t('elseat.note.device')) : null, bad,
      el('p', { className: 'bc-lib-actions' },
        el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', 'data-elseat-go': '' }, t('elseat.go')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-elseat-cancel': '' }, t('model.gp.cancel'))));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const next = { ...last, link: sel.value };
      for (const f of fields) {
        const mm = parseLen(f.input.value.trim(), A.units());
        if (!(mm >= f.range.min - 1e-6 && mm <= f.range.max + 1e-6)) { bad.textContent = t('elseat.len.err', { what: f.label, min: withUnit(f.range.min), max: withUnit(f.range.max) }); f.input.focus(); return; }
        next[f.key] = mm;
      }
      last = next;
      dlg.close();
      seat(guids, next).catch((err) => { console.error(err); A.host.status(t('model.err.failed', { why: err.message || err }), true); });
    });
    form.querySelector('[data-elseat-cancel]').addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => dlg.remove());
    dlg.append(form);
    A.root.append(dlg);
    dlg.showModal();
  }
  /** The sentence after seating: how many and how far they moved, what was left and why, and the circuits to look at again. */
  function sentence(plan) {
    const moved = plan.seated.map((x) => x.moved_mm), n = plan.seated.length;
    const out = [n ? t('elseat.done', { n, from: L(Math.min(...moved)), to: withUnit(Math.max(...moved)) }) : t('elseat.done.none')];
    const count = (why) => plan.left.filter((x) => why.includes(x.why)).length;
    for (const [why, key] of [[['reach'], 'elseat.left.reach'], [['angle'], 'elseat.left.angle'], [['bent'], 'elseat.left.bent'], [['pinned'], 'elseat.left.pinned'], [['hosted'], 'elseat.left.hosted'], [['tear'], 'elseat.left.tear'], [['ceiling'], 'elseat.left.ceiling'], [['gone', 'level'], 'elseat.left.other']]) if (count(why)) out.push(t(key, { n: count(why) }));
    if (plan.writes.devices.some((x) => x.d.circuit)) out.push(t('elseat.circuits'));
    return out.join(' ');
  }
  async function seat(guids, { link, reach, gap, pipe, duct }) {
    await settled();
    const ed = A.ed(), wallsOf = (storey, id) => linkWallsAt(new ModelWriter(ed.W, ed.api, ed.mid), storey, id);
    const opts = { link, reach, gap, clearance: { pipe, duct }, wallsOf };
    const plan = planSeatParts(writer(), guids, opts);
    const left = new Set(plan.left.map((x) => x.guid));
    /** The parts left where they were are picked (all of the picked ones when every one was seated). */
    const keys = () => { const k = A.kb(), want = left.size ? left : new Set(guids); return seatables(writer()).filter((s) => want.has(s.guid)).flatMap((s) => (s.type === 'run' ? s.ids.slice(1) : s.ids).map((id) => k + id)); };
    if (plan.writes.devices.length || plan.writes.parts.length || plan.writes.runs.size) {
      A.commit(seatParts(guids, opts), { label: t('elseat.verb.parts'), verb: t('model.verb.moved'), reselect: keys });
      await settled();
    } else A.host.select(keys());
    A.host.status(sentence(plan), false, true);
    changed();
  }
  for (const b of buttons()) b.addEventListener('click', () => open());
  modelUi.extend({ picked: update, refresh: changed, toolChanged: update });
  update();
  return { open, update, reason };
}
