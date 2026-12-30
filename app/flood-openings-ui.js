/* SPDX-License-Identifier: Apache-2.0 */
/**
 * flood-openings-ui.js — MW.1515: the section "Openings near the ground, by the map" of the Hazard panel (hazard-ui.js puts it under the flood playback). Run asks the
 * Swiss federal map service (the add-on Flood maps (Switzerland), off until added; nothing is sent before Run) about each door and window near the ground
 * (flood-openings.js); the list sorts and filters, a row picks the opening in the plan and in 3D, CSV, and the result is kept with the project (a property set on the
 * project; one undo step), shown again with its date and marked old when an opening or the ground changed since.
 *
 *   mountFloodOpenings(host) → { node(), run(rule?) → screen | null, screenOnly(rule), addon() }     host = hazard-ui's host plus { select(ids), planAt(level, at, half), afterEdit() }
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { getDisplayUnits, localizeQuantities } from './model-units.js';
import { sources } from './site-fetch.js';
import { runScreen, rejudge, cleanRule, saveScreenOp, readScreen, isStale, readAnyOpenings } from './flood-openings.js';
import { lengthUnitMm } from './ifc-util.js';

const Q = (s) => localizeQuantities(s, getDisplayUnits());
const RANK = { look: 0, unknown: 1, clear: 2 };
const ADDON = 'site-ch-flood';

export function mountFloodOpenings(host) {
  const box = el('div', { 'data-fo': '' });
  const S = { rule: null, screen: null, stale: false, sort: 'result', only: 'all', busy: false, note: '', picked: '', model: null, mid: null };
  const source = () => sources().find((s) => s.id === 'ch-flood') || null;
  const useHeights = () => sources().some((s) => s.id === 'ch-terrain');

  /** What the project keeps for this model; read again each time, so an undo is followed. */
  function sync() {
    const ed = host.editor();
    if (!ed) { S.screen = null; S.model = null; return; }
    const kept = readScreen(ed), same = S.model === ed && S.mid === ed.mid;
    if (!same) { S.picked = ''; S.note = ''; S.rule = null; }
    S.model = ed; S.mid = ed.mid;
    S.screen = kept || (same && S.screen?.unsaved ? S.screen : null);
    S.rule ||= cleanRule(S.screen?.rule);
    S.stale = false;
    const shown = S.screen;
    if (shown) isStale(shown, ed).then((old) => { if (old && S.screen === shown) { S.stale = true; draw(); } }).catch(() => {});
  }

  function keep(screen) {
    const ed = host.editor();
    S.screen = screen;
    try { ed.modelChange(saveScreenOp(screen), { label: t('eg47.fo.undo'), verb: t('model.verb.changed') }); host.afterEdit?.(); }
    catch (e) { S.screen = { ...screen, unsaved: true }; S.note = t('eg47.fo.notkept'); }
  }

  async function run(rule) {
    const ed = host.editor(), src = source();
    if (!ed || !src || S.busy) return null;
    S.rule = cleanRule(rule || S.rule);
    S.busy = true; S.note = t('eg47.fo.reading'); draw();
    try {
      const screen = await runScreen(ed.api, ed.mid, { rule: S.rule, classAt: src.classAt, useHeights: useHeights(), onProgress: (i, n) => { S.note = t('eg47.fo.progress', { i, n }); const p = box.querySelector('[data-fo-progress]'); if (p) p.textContent = S.note; } });
      S.note = screen.noPlace ? t('eg47.fo.noplace') : ''; S.stale = false;
      keep(screen);
      return screen;
    } catch (e) { S.note = String(e?.message || e); return null; }
    finally { S.busy = false; draw(); }
  }

  const words = (r) => (r.map.state === 'mapped' ? r.map.label : t('eg47.fo.map.' + r.map.state));
  const sillText = (r) => (r.sill === null ? '–' : Q(String(Math.round(r.sill * 100) / 100) + ' m')) + (r.ground === 'storey' ? ' (' + t('eg47.fo.g.storey') + ')' : r.ground === 'none' ? ' (' + t('eg47.fo.g.none') + ')' : '');
  const nameOf = (r) => r.name || t('eg47.fo.kind.' + r.kind);
  function shownRows() {
    const rows = S.screen.rows.filter((r) => S.only === 'all' || r.result === S.only);
    const by = { result: (a, b) => RANK[a.result] - RANK[b.result] || (a.sill ?? 1e9) - (b.sill ?? 1e9), sill: (a, b) => (a.sill ?? 1e9) - (b.sill ?? 1e9), class: (a, b) => (b.map.class ?? -1) - (a.map.class ?? -1), storey: (a, b) => a.storey.localeCompare(b.storey) };
    return rows.sort(by[S.sort]);
  }

  function pick(r) {
    const ed = host.editor();
    if (!ed || r.id === null || r.id === undefined) return;
    S.picked = r.guid;
    host.select?.([r.id]);
    try {
      const o = readAnyOpenings(ed.api, ed.mid).find((x) => x.guid === r.guid), mm = lengthUnitMm(ed.api, ed.mid);
      if (o?.storey) host.planAt?.(o.storey.id, [o.centre[0] * mm, o.centre[1] * mm], 2500);
    } catch (e) { /* no plan for this level */ }
    draw();
  }

  function csv() {
    const esc = (v) => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
    const head = [t('eg47.fo.col.name'), t('eg47.fo.col.storey'), t('eg47.fo.col.sill') + ' (m)', t('eg47.fo.col.map'), t('eg47.fo.col.result'), 'GlobalId', t('eg47.fo.col.asked'), t('eg47.fo.col.source')];   // i18n-ignore: the IFC attribute name
    const lines = [head, ...shownRows().map((r) => [nameOf(r), r.storey, r.sill ?? '', words(r), t('eg47.fo.res.' + r.result), r.guid, S.screen.asked, S.screen.source])];
    host.download((String(host.fileName?.() || 'model').replace(/\.[^.]+$/, '')) + '-openings-flood.csv', '\ufeff' + lines.map((l) => l.map(esc).join(',')).join('\r\n') + '\r\n', 'text/csv');
  }

  const select = (attr, value, options, onChange) => {
    const s = el('select', { className: 'select-cc', style: 'max-width:100%;min-width:10rem', [attr]: '' }, options.map(([v, l]) => el('option', { value: v }, l)));
    s.value = value; s.addEventListener('change', () => onChange(s.value)); return s;
  };
  const label = (text, ctl) => el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, text), ctl);
  const ruled = (change) => {
    S.rule = cleanRule({ ...S.rule, ...change });
    if (S.screen) keep(rejudge(S.screen, S.rule));
    draw();
  };

  function draw() {
    const head = [el('p', { className: 'bc-h' }, t('eg47.fo.title')), el('p', { className: 'bc-muted' }, t('eg47.fo.intro'))];
    const src = source();
    if (!src) {
      const add = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fo-add': '' }, t('eg47.fo.add'));
      add.addEventListener('click', async () => { const done = await window.ccAddons?.loader.setEnabled(ADDON, true); if (!done) { add.textContent = t('eg47.fo.addfailed'); return; } sync(); draw(); });
      head.push(el('p', { className: 'bc-muted', 'data-fo-off': '' }, t('eg47.fo.off')), el('div', { className: 'bc-find-row' }, add));
    } else head.push(el('p', { className: 'bc-muted', 'data-fo-hosts': '' }, t('eg47.fo.hosts', { hosts: src.hosts.join(', ') })), ...(useHeights() ? [el('p', { className: 'bc-muted' }, t('eg47.fo.heights'))] : []));
    const R = S.rule || cleanRule();
    const classes = (src?.layers || []).map((l) => [String(l.class), l.label]);
    const height = el('input', { className: 'bc-input', inputmode: 'decimal', value: String(R.height), 'data-fo-height': '', 'aria-label': t('eg47.fo.height') });
    height.addEventListener('change', () => ruled({ height: height.value }));
    const rows = [...head];
    if (classes.length) rows.push(label(t('eg47.fo.minclass'), select('data-fo-class', String(R.minClass), classes, (v) => ruled({ minClass: v }))));
    rows.push(label(t('eg47.fo.height'), height));
    if (src) {
      const go = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-fo-run': '' }, t('eg47.run'));
      go.disabled = S.busy;
      go.addEventListener('click', () => run());
      rows.push(el('div', { className: 'bc-find-row' }, go));
    }
    rows.push(el('p', { className: 'bc-muted', role: 'status', 'aria-live': 'polite', 'data-fo-progress': '' }, S.note));
    const sc = S.screen;
    if (sc) {
      if (S.stale) rows.push(el('p', { className: 'bc-note', 'data-fo-old': '' }, t('eg47.fo.old', { day: sc.asked })));
      const n = (k) => sc.rows.filter((r) => r.result === k).length;
      rows.push(el('p', { 'data-fo-sum': '' }, t('eg47.fo.sum', { look: n('look'), clear: n('clear'), unknown: n('unknown'), skipped: sc.skipped, requests: sc.requests })));
      rows.push(el('div', { className: 'bc-find-row' },
        label(t('eg47.fo.sort'), select('data-fo-sort', S.sort, ['result', 'sill', 'class', 'storey'].map((k) => [k, t('eg47.fo.sort.' + k)]), (v) => { S.sort = v; draw(); })),
        label(t('eg47.fo.show'), select('data-fo-only', S.only, ['all', 'look', 'unknown', 'clear'].map((k) => [k, k === 'all' ? t('eg47.fo.all') : t('eg47.fo.res.' + k)]), (v) => { S.only = v; draw(); }))));
      rows.push(el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table', 'data-fo-table': '' },
        el('thead', {}, el('tr', {}, ...['name', 'result', 'storey', 'sill', 'map'].map((k) => el('th', {}, t('eg47.fo.col.' + k))))),
        el('tbody', {}, ...shownRows().map((r) => {
          const b = el('button', { type: 'button', style: 'background:none;border:0;padding:0;font:inherit;color:inherit;text-align:start;text-decoration:underline', 'data-fo-pick': r.guid, 'aria-pressed': String(S.picked === r.guid) }, nameOf(r));
          const tr = el('tr', { 'data-fo-row': r.result, style: 'cursor:pointer' }, el('td', {}, b), el('td', {}, el('strong', {}, t('eg47.fo.res.' + r.result))), el('td', {}, r.storey), el('td', {}, sillText(r)), el('td', {}, words(r)));
          tr.addEventListener('click', () => pick(r));
          return tr;
        })))));
      const out = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fo-csv': '' }, t('eg47.fo.csv'));
      out.addEventListener('click', csv);
      rows.push(el('div', { className: 'bc-find-row' }, out), el('p', { className: 'bc-muted', 'data-fo-source': '' }, t('eg47.fo.source', { day: sc.asked, source: sc.source || t('eg47.fo.nosource') })));
      rows.push(el('p', { className: 'bc-muted' }, t('eg47.fo.not')));
    }
    box.replaceChildren(...rows);
  }

  return {
    node() { sync(); draw(); return box; },
    run: async (rule) => { sync(); const r = await run(rule); return r; },
    addon: () => source(),
    /** The assistant's flood_openings_screen: the same run, the model left as it is. */
    screenOnly: (rule) => { const ed = host.editor(); return runScreen(ed.api, ed.mid, { rule: cleanRule(rule), classAt: source().classAt, useHeights: useHeights() }); },
    screen: () => S.screen,
  };
}
