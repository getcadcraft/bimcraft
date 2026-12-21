/* SPDX-License-Identifier: Apache-2.0 */
/**
 * clash-record-ui.js: the strip at the head of the Clash check's results that says what the last run covered (MW.441).
 * clash-record.js builds and words the record; this draws it, pins it, selects what was left out and saves it as CSV.
 * mountClashRecord(ctx) is called once by clash-results-ui.js:
 *   gather(run)          what only the open models know about a run (files, levels, elements with no shape), for buildRecord()
 *   ran(record, keys)    a run just finished: the keys left out are kept for this session, so they can be selected
 *   strip()              the node, or null when there is no result
 *   selectionChanged()   another clash was picked: an open strip closes, unless it is pinned
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { ids as lineIds } from './ifc-util.js';
import { describeRecord, recordCsv } from './clash-record.js';
import * as WebIFC from './ifc/api.js';

const PINS = 'bimcraft.clashrec.pin';
const NOT_ELEMENTS = new Set(['IfcSpace', 'IfcOpeningElement']);   // rooms are counted apart, openings are never checked

export function mountClashRecord(ctx) {
  const { ST, status, entryOf, keysOfGuids, readSets } = ctx;
  const S = { open: false, keys: null, at: '' };

  const pins = () => { try { const a = JSON.parse(sessionStorage.getItem(PINS) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const mine = () => String(ST.ifcName || '');
  const pinned = () => pins().includes(mine());
  function pin(on) {
    const list = pins().filter((n) => n !== mine());
    if (on) list.push(mine());
    try { sessionStorage.setItem(PINS, JSON.stringify(list.slice(-50))); } catch (e) { /* this page only */ }
  }

  /** Elements of the classes being checked that are in a file but were not drawn, so no set can hold them. */
  function noShape(classes) {
    const out = [];
    for (const m of ctx.models()) {
      const api = m.ifc?.api, mid = m.model?.modelID, kb = m.model?.keyBase || 0;
      if (!api || mid == null) continue;
      const whole = new Set();   // an element made of parts (a stair, a curtain wall) is checked through its parts
      for (const rid of lineIds(api, mid, 'IFCRELAGGREGATES')) { try { whole.add(api.GetLine(mid, rid, false).RelatingObject.value); } catch (e) { /* a broken relation */ } }
      for (const cls of classes) {
        if (NOT_ELEMENTS.has(cls) || WebIFC[cls.toUpperCase()] === undefined) continue;
        let list = [];
        try { list = lineIds(api, mid, cls.toUpperCase()); } catch (e) { continue; }
        for (const id of list) {
          if (m.model.classOf.has(id) || whole.has(id)) continue;
          let line = null;
          try { line = api.GetLine(mid, id, false); } catch (e) { continue; }
          out.push({ key: kb + id, guid: line?.GlobalId?.value || '', name: String(line?.Name?.value || '#' + id) });
        }
      }
    }
    return out;
  }
  const classOfKey = (k) => { const e = entryOf(k); return e?.model.classOf.get(k - e.model.keyBase) || ''; };
  const guidOf = (k) => { const e = entryOf(k); if (!e) return null; try { return e.ifc.api.GetLine(e.model.modelID, k - e.model.keyBase).GlobalId?.value || null; } catch (err) { return null; } };
  const levelOf = (k) => {
    const e = entryOf(k);
    if (!e) return '';
    const sid = e.model.storeyOf?.get(k - e.model.keyBase);
    return (e.model.storeys || []).find((s) => s.id === sid)?.name || '';
  };

  function gather(run) {
    const def = (value) => {
      const d = { value };
      if (value.startsWith('set:')) { const s = readSets().find((x) => x.name === value.slice(4)); if (s) Object.assign(d, { mode: s.mode, rules: s.rules }); }
      if (/^(link:|links|own)/.test(value)) d.label = run.sources.find((o) => o.value === value)?.label || '';   // MW.1122: the set's label
      if (value.startsWith('host:')) d.label = run.sources.find((o) => o.value === value)?.label || '';
      return d;
    };
    const universe = [];
    for (const m of ctx.models()) if (m.model) for (const [id, c] of m.model.classOf) if (!NOT_ELEMENTS.has(c)) universe.push(m.model.keyBase + id);
    const classes = new Set();
    for (const c of run.checks) for (const s of [c.a, c.b]) { for (const k of s.keys) classes.add(classOfKey(k)); if (s.value.startsWith('cls:')) classes.add(s.value.slice(4)); }
    classes.delete('');
    return {
      checks: run.checks.map((c) => ({ a: { def: def(c.a.value), keys: c.a.keys }, b: { def: def(c.b.value), keys: c.b.keys } })),
      files: ctx.models().filter((m) => m.model).map((m) => ({ name: m.name, size: m.size || 0, mod: m.file?.lastModified ? new Date(m.file.lastModified).toISOString() : '', linked: !!m.link })),
      rules: run.rules, joined: run.joined, dropped: run.dropped, drawn: run.drawn, universe, noShape: noShape(classes), levelOf, guidOf,
    };
  }

  function ran(record, keys) { S.keys = keys; S.at = record.at; }

  function select(rec, reason) {
    const keys = S.keys && S.at === rec.at ? S.keys[reason] || [] : keysOfGuids(rec.out[reason]?.ids || []);
    const seen = keys.filter((k) => classOfKey(k));
    if (!seen.length) { status(t(reason === 'nogeom' ? 'clash.rec.noshape' : 'clash.rec.gone'), true); return; }
    ST.viewer.vis.isolate(seen, { ghost: true });
    ST.viewer.applyVisibility();
    ST.viewer.select(seen);
    ctx.afterPick();
    ctx.showMany();
    ST.viewer.frameKeys(seen);
    ctx.render();
    status(t('clash.rec.selected', { n: seen.length }));
  }

  function save(rec) {
    const name = String(ST.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, '') + ' clash record.csv'; // i18n-ignore: file name of the saved record
    ctx.download(name, new TextEncoder().encode(recordCsv(rec, t)), 'text/csv;charset=utf-8');
    status(t('clash.rec.saved', { file: name }));
  }

  function strip() {
    const result = ctx.result();
    if (!result) return null;
    const rec = result.record;
    if (!rec) return el('p', { className: 'bc-muted', 'data-rec-none': '' }, t('clash.rec.none'));
    const open = S.open || pinned();
    const { summary, sections } = describeRecord(rec, t);
    const head = el('button', { type: 'button', className: 'bc-rec-head', 'aria-expanded': open ? 'true' : 'false', 'data-rec-toggle': '', onClick: () => { S.open = !open; if (open) pin(false); ctx.render(); } },
      el('span', { 'data-rec-summary': '' }, summary), el('i', { className: 'bi bi-chevron-down', 'aria-hidden': 'true' }));   // the caret at the right, turned by CSS when closed
    const buttons = el('div', { className: 'bc-find-row' },
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'aria-pressed': pinned() ? 'true' : 'false', 'data-rec-pin': '', title: t('clash.rec.pin.title'), onClick: () => { const on = !pinned(); pin(on); S.open = open; ctx.render(); } }, t(pinned() ? 'clash.rec.unpin' : 'clash.rec.pin')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rec-save': '', onClick: () => save(rec) }, t('clash.rec.save')));
    // what changed from the run before is shown with the strip closed too
    const changed = sections.find((s) => s.id === 'diff');
    const marked = changed ? el('ul', { className: 'bc-clash-results', 'data-rec-diff': '' }, changed.lines.map((l) => el('li', {}, el('span', { className: 'bc-chip bc-chip-new' }, t('clash.rec.changed')), ' ', l.text))) : null;
    const body = open ? el('div', { 'data-rec-body': '' }, sections.filter((s) => s.id !== 'diff').map((s) => el('div', { 'data-rec-section': s.id },
      el('strong', {}, s.title),
      el('ul', { className: 'bc-clash-results' }, s.lines.map((l) => el('li', {}, l.reason
        ? el('button', { type: 'button', className: 'bc-clash-row', 'data-rec-out': l.reason, onClick: () => select(rec, l.reason) }, el('span', {}, l.text))
        : el('span', {}, l.text))))))) : null;
    return el('div', { className: 'bc-clash', 'data-rec': '', 'data-rec-open': open ? '1' : '0' }, head, buttons, marked, body);
  }

  const selectionChanged = () => { if (!pinned()) S.open = false; };
  return { gather, ran, strip, selectionChanged };
}
