/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hardware-sets-ui.js — door hardware sets in the page (MW.756), through model-ui.js `extend()`; draw-wire.js mounts it.
 *
 *   mountHardwareSets({ modelUi, t, status }) → { open() }
 *
 * Where a person finds it: Schedules › "Hardware sets…" [data-hw-open] (and the command of that name): the sets and their items,
 * the doors with a tick each (the picked ones start ticked), the two checks, save to and load from a file. Schedules › Hardware
 * schedule [value=hardware] lists the item totals; the door schedule gets a "Hardware set" column. Every change is one undo step.
 * The work is in hardware-sets.js. Test hook: window.bimcraftHardware = { open(), sets(), doors(), checks() }.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import * as H from './hardware-sets.js';

export function mountHardwareSets({ modelUi, t, status }) {
  let A = null;
  const R = { dlg: null, at: '', draft: null, give: '', ticks: new Set(), error: '', said: '', confirm: false };
  const W = () => (A.ed() && A.ed().mid != null ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const on = (node, type, fn) => { node.addEventListener(type, fn); return node; };   // this app's el() wires onClick only
  // The schedules are drawn again with every scene: the sets and doors are read once per state of the model (editor and undo lists).
  let memo = null, state = [];
  const readNow = () => {
    const w = W();
    if (!w) return { sets: [], doors: [] };
    try { return { sets: H.readSets(w), doors: H.readDoors(w) }; } catch (e) { console.error(e); return { sets: [], doors: [] }; }
  };
  const read = () => {
    const e = A.ed(), last = e?.changes?.[e.changes.length - 1];
    const now = [e, e?.changes?.length, e?.undone?.length, last, last?.result];
    if (!memo || now.some((v, i) => v !== state[i])) { memo = readNow(); state = now; }
    return memo;
  };
  const inUse = (d) => d.sets.length > 0 || d.doors.some((x) => x.set);

  /** One change, one undo step; what it refused is said in the dialog. → true when it went in (or waits for the model). */
  function change(makeOp, said) {
    R.error = ''; R.said = '';
    let why = null;
    const onError = (e, text) => { why = e.key ? t(e.key, e.fill || {}) : text || e.message; R.error = why; R.said = ''; render(); };
    try { A.commit(makeOp(), { label: t('hw.title'), verb: t('model.verb.changed'), select: A.selectedKeys(), onError }); }
    catch (e) { onError(e); }
    if (why) return false;
    R.said = said; status(said);
    return true;
  }

  // ------------------------------------------------------------------ the set being edited
  const blank = () => ({ name: '', items: [{ kind: 'hinge', qty: 3, description: '', finish: '' }] });
  function choose(name, sets) {
    const s = sets.find((x) => x.name === name);
    R.at = s ? s.name : '';
    R.draft = s ? { name: s.name, items: s.items.map((i) => ({ ...i })) } : blank();
    R.confirm = false;
  }
  const btn = (attr, text, fn, cls = 'btn-line', more = {}) => el('button', { type: 'button', className: cls + ' btn-sm-cc', [attr]: '', onClick: fn, ...more }, text);
  const field = (value, attr, label, onInput, more = {}) => on(el('input', { className: 'field-cc', value: String(value), [attr]: '', 'aria-label': label, ...more }), 'input', (e) => onInput(e.target.value));

  function editor(sets) {
    const d = R.draft;
    const pick = on(el('select', { className: 'field-cc', 'data-hw-set': '', 'aria-label': t('hw.set') },
      el('option', { value: '' }, t('hw.set.new')), ...sets.map((s) => el('option', { value: s.name }, s.name))), 'change', (e) => { choose(e.target.value, sets); R.error = R.said = ''; render(); });
    pick.value = R.at;
    const rows = d.items.map((it, i) => {
      const kind = on(el('select', { className: 'field-cc', 'data-hw-kind': '', 'aria-label': t('hw.item') }, ...H.ITEM_KINDS.map((k) => el('option', { value: k }, t('hw.kind.' + k)))), 'change', (e) => { it.kind = e.target.value; });
      kind.value = it.kind;
      return el('tr', { 'data-hw-item': String(i) },
        el('td', {}, kind),
        el('td', {}, field(it.qty, 'data-hw-qty', t('hw.qty'), (v) => { it.qty = v.trim() === '' ? NaN : Number(v); }, { type: 'number', min: '1', max: String(H.LIMITS.qty), step: '1', style: 'width:5rem' })),
        el('td', {}, field(it.description, 'data-hw-desc', t('hw.description'), (v) => { it.description = v; }, { maxLength: H.LIMITS.text })),
        el('td', {}, field(it.finish, 'data-hw-finish', t('hw.finish'), (v) => { it.finish = v; }, { maxLength: H.LIMITS.text })),
        el('td', {}, el('button', { type: 'button', className: 'bc-linkbtn', 'data-hw-remove': '', 'aria-label': t('hw.item.remove'), onClick: () => { d.items.splice(i, 1); render(); } }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }))));
    });
    const save = () => {
      const name = d.name.trim();
      if (!name) { R.error = t('hw.err.name'); render(); return; }
      const previous = R.at || null, before = R.at;
      R.at = name.replace(/\s+/g, ' ').slice(0, H.LIMITS.name);   // so the redraw after the change keeps this set
      if (change(() => H.saveSetOp(d, { previous }), t('hw.saved', { name: R.at }))) {
        const { sets: now } = read();
        if (!R.give) R.give = R.at;
        if (now.some((s) => s.name === R.at)) choose(R.at, now);   // else it waits for the model to reload; settled() draws it
      }
      else R.at = before;
      render();
    };
    const remove = () => {
      if (!R.confirm) { R.confirm = true; render(); return; }
      const name = R.at, n = read().doors.filter((x) => x.set.toLowerCase() === name.toLowerCase()).length;
      if (change(() => H.deleteSetOp(name), t('hw.deleted', { name, n }))) choose('', read().sets);
      R.confirm = false;
      render();
    };
    return el('section', { 'data-hw-editor': '' },
      el('div', { className: 'bc-sched-row' }, el('label', { className: 'bc-dlg-field' }, t('hw.set'), ' ', pick),
        el('label', { className: 'bc-dlg-field' }, t('hw.name'), ' ', field(d.name, 'data-hw-name', t('hw.name'), (v) => { d.name = v; }, { maxLength: H.LIMITS.name }))),
      el('div', { style: 'overflow:auto' }, el('table', { className: 'bc-equip-table' },
        el('thead', {}, el('tr', {}, ...['hw.item', 'hw.qty', 'hw.description', 'hw.finish'].map((k) => el('th', {}, t(k))), el('th', {}, ''))),
        el('tbody', {}, ...rows))),
      el('div', { className: 'bc-sched-row' },
        btn('data-hw-add', t('hw.item.add'), () => { d.items.push({ kind: 'lock', qty: 1, description: '', finish: '' }); render(); }),
        btn('data-hw-save', t('hw.save'), save, 'btn-plot'),
        R.at ? btn('data-hw-delete', t(R.confirm ? 'hw.delete.sure' : 'hw.delete'), remove) : null),
      R.confirm ? el('p', { className: 'bc-muted' }, t('hw.delete.about')) : null);
  }

  // ------------------------------------------------------------------ the doors and the checks
  function doorList(sets, doors) {
    const give = on(el('select', { className: 'field-cc', 'data-hw-give': '', 'aria-label': t('hw.give.which') }, ...sets.map((s) => el('option', { value: s.name }, s.name))), 'change', (e) => { R.give = e.target.value; });
    if (!sets.some((s) => s.name === R.give)) R.give = sets[0]?.name || '';
    give.value = R.give;
    const ticked = () => doors.filter((d) => R.ticks.has(d.guid)).map((d) => d.guid);
    const rows = doors.map((d) => el('tr', { 'data-hw-door': d.mark },
      el('td', {}, on(el('input', { type: 'checkbox', 'data-hw-tick': '', 'aria-label': t('hw.door.tick', { mark: d.mark }), checked: R.ticks.has(d.guid) }), 'change', (e) => { if (e.target.checked) R.ticks.add(d.guid); else R.ticks.delete(d.guid); })),
      el('td', {}, d.mark), el('td', {}, d.level), el('td', { 'data-hw-doorset': '' }, d.set), el('td', {}, d.fire)));
    return el('section', { 'data-hw-doors': '' },
      el('h3', { className: 'bc-h' }, t('hw.doors')),
      doors.length ? el('div', { style: 'max-height:30vh;overflow:auto' }, el('table', { className: 'bc-equip-table' },
        el('thead', {}, el('tr', {}, el('th', {}, ''), ...['model.sch.mark', 'model.level', 'hw.col', 'hw.fire'].map((k) => el('th', {}, t(k))))),
        el('tbody', {}, ...rows))) : el('p', { className: 'bc-muted' }, t('hw.nodoors')),
      doors.length ? el('div', { className: 'bc-sched-row' },
        btn('data-hw-all', t('hw.doors.all'), () => { const every = doors.every((d) => R.ticks.has(d.guid)); R.ticks = new Set(every ? [] : doors.map((d) => d.guid)); render(); }),
        sets.length ? give : null,
        sets.length ? btn('data-hw-assign', t('hw.assign'), () => { const g = ticked(); change(() => H.assignOp(g, R.give), t('hw.assigned', { name: R.give, n: g.length })); render(); }, 'btn-plot') : null,
        btn('data-hw-clear', t('hw.clear'), () => { const g = ticked(); change(() => H.assignOp(g, null), t('hw.cleared', { n: g.length })); render(); })) : null,
      el('p', { className: 'bc-muted' }, t('hw.about')));
  }
  function checks(sets, doors) {
    const c = H.checkDoors(doors, sets);
    const line = (kind, list) => (list.length ? el('li', { 'data-hw-check': kind }, t('hw.check.' + kind, { list: H.marks(list) })) : null);
    const all = [line('noset', c.noSet), line('unknown', c.unknown), line('nocloser', c.noCloser)].filter(Boolean);
    return el('section', { 'data-hw-checks': '' }, el('h3', { className: 'bc-h' }, t('hw.checks')),
      all.length ? el('ul', {}, ...all) : el('p', { className: 'bc-muted', 'data-hw-check': 'ok' }, t(doors.length ? 'hw.check.ok' : 'hw.nodoors')));
  }

  // ------------------------------------------------------------------ the file
  function fileRow(sets) {
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-hw-file': '' });
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      const got = f.size > H.LIMITS.file ? { sets: [], errors: [{ key: 'hw.err.file' }] } : H.readSetsFile(await f.text());
      const notes = got.errors.map((e) => t(e.key, e.fill || {})).join(' ');
      if (!got.sets.length) { R.error = notes || t('hw.err.file'); R.said = ''; render(); return; }
      if (change(() => H.loadSetsOp(got.sets), t('hw.loaded', { n: got.sets.length, file: f.name }))) {
        R.error = notes;
        const { sets: now } = read(), show = R.at || got.sets[0].name;
        if (now.some((s) => s.name.toLowerCase() === show.toLowerCase())) choose(now.find((s) => s.name.toLowerCase() === show.toLowerCase()).name, now);
      }
      render();
    });
    return el('div', { className: 'bc-sched-row' },
      btn('data-hw-export', t('hw.file.save'), () => {
        const base = String(A.host.fileName?.() || 'model').replace(/\.ifc$/i, '');
        A.host.download(base + '.hardware.json', H.setsFile(sets), 'application/json');   // i18n-ignore: a file name
      }, 'btn-line', { disabled: !sets.length }),
      btn('data-hw-import', t('hw.file.load'), () => file.click()), file,
      btn('data-hw-close', t('hw.close'), () => R.dlg.close()));
  }

  function render() {
    if (!R.dlg?.open) return;
    const { sets, doors } = read();
    const scroll = R.dlg.scrollTop;
    R.dlg.replaceChildren(el('h2', {}, t('hw.title')),
      ...(R.error ? [el('p', { className: 'bc-input-err', role: 'alert', 'data-hw-error': '' }, R.error)] : []),
      el('p', { className: 'bc-muted', role: 'status', 'data-hw-said': '' }, R.said),
      editor(sets), doorList(sets, doors), checks(sets, doors), fileRow(sets));
    R.dlg.scrollTop = scroll;
  }

  function open() {
    if (!W()) { status(t('model.needs.ifc'), true); return; }
    const { sets, doors } = read();
    const picked = new Set(A.selectedKeys().map((k) => k - A.kb()));
    R.ticks = new Set(doors.filter((d) => picked.has(d.id)).map((d) => d.guid));
    R.error = R.said = '';
    choose(sets.some((s) => s.name === R.at) ? R.at : sets[0]?.name || '', sets);
    R.dlg?.remove();
    R.dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide', 'data-hw-dialog': '' });
    R.dlg.addEventListener('keydown', (e) => e.stopPropagation());
    const dlg = R.dlg;
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg);
    dlg.showModal();
    render();
  }

  /** The schedule's entry shows once the project has a set or a door names one. */
  function listEntry(data) {
    const sel = A.root.querySelector('[data-msched-kind]'), opt = sel?.querySelector('option[value="hardware"]');
    if (sel && !opt && inUse(data)) sel.append(el('option', { value: 'hardware', 'data-hw-sched': '' }, t('hw.sch.title')));
  }

  A = modelUi.extend({
    refresh() { listEntry(read()); render(); },
    settled() { render(); },
    schedules() {
      const d = read();
      if (!inUse(d)) return {};
      const sc = H.hardwareSchedule(d.doors, d.sets, { t });
      return { hardware: sc || { title: t('hw.sch.title'), head: [t('hw.item'), t('hw.description'), t('hw.finish'), t('hw.qty'), t('hw.sch.doors'), t('hw.sch.sets')], rows: [], ids: [], total: null, note: t('hw.sch.empty') } };
    },
    scheduleKeys(kind, i) { if (kind !== 'hardware') return []; const d = read(), sc = H.hardwareSchedule(d.doors, d.sets, { t }); return (sc?.ids?.[i] || []).map((id) => A.kb() + id); },
    scheduleColumns(all) { const d = read(); if (inUse(d)) H.addSetColumn(all, d.doors, t('hw.col')); },
  });
  A.root.querySelector('[data-hw-open]')?.addEventListener('click', () => open());
  const api = { open, sets: () => read().sets, doors: () => read().doors, checks: () => { const d = read(); return H.checkDoors(d.doors, d.sets); } };
  if (typeof window !== 'undefined') window.bimcraftHardware = api;
  return api;
}
