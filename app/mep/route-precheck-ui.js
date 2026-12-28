/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/route-precheck-ui.js — "Before you route" at the top of both route panels (MW.1561): what mep/route-precheck.js finds
 * ([data-pc], [data-pc-status], [data-pc-finding]), the expected numbers typed row by row ([data-pc-exp]), "Take the numbers from
 * the model now" ([data-pc-take]) and "Check again" ([data-pc-again]). Route with findings asks once: [data-pc-anyway] / [data-pc-cancel].
 *
 *   mountPrecheck({ ctx, what: () => 'ducts'|'drain'|'water'|'ref', hot: () => bool }) → { node(), askNode(), guard(run), current(), reset() }
 *   ctx = the route panel's: { t, el, editor(), rerender(), show(express ids), applyData(run, label), status(text, isError) }
 */
import { UT } from '../energy-units-strings.js';   // MW.1617: the room sensor's name
import { precheck, readExpected, writeExpected, setExpected, fromModel } from './route-precheck.js';
import { ModelWriter } from '../model-write.js';
import { op } from '../model-ops.js';

export function mountPrecheck({ ctx, what, hot = () => false }) {
  const t = ctx.t, el = ctx.el;
  const S = { key: null, res: null, ask: null, go: null };
  const writer = () => { const ed = ctx.editor(); return ed ? new ModelWriter(ed.W, ed.api, ed.mid) : null; };
  const stamp = () => { const ed = ctx.editor(); return ed ? [ed, what(), !!hot(), ed.changes[ed.changes.length - 1] ?? null, ed.changes.length] : null; };
  const same = (a, b) => !!a && !!b && a.every((x, i) => x === b[i]);
  /** The check's result, run again only when the model, the system or the hot water choice changed (or `force`). */
  function current(force = false) {
    const k = stamp(), w = writer();
    if (!k || !w) return null;
    if (force || !same(S.key, k)) {
      if (!same(S.key, k)) S.ask = null;
      S.key = k;
      try { S.res = precheck(w, what(), { hot: !!hot() }); }
      catch (e) { S.res = null; ctx.status(String(e.message || e), true); }   // the check never stops the router
    }
    return S.res;
  }

  const kindName = (key) => {
    if (key.startsWith('eq:')) return UT('mep.eq.kind.' + key.slice(3));
    return t('mep.pc.kind.' + key.replace(':', '.'));
  };
  const storeyName = (s, name) => (s === '*' ? t('mep.pc.allstoreys') : name || t('mep.pc.nostorey'));
  const text = (f) => (f.type === 'count'
    ? t('mep.pc.count', { storey: storeyName(f.storey, f.storeyName), kind: kindName(f.key), found: f.found, expected: f.expected })
    : t('mep.pc.noconn.' + f.system, { name: f.name, storey: storeyName(f.storey, f.storeyName) }));

  function save(change, label) {
    const w = writer();
    if (!w) return;
    const rows = change(readExpected(w));
    try { ctx.applyData(op((ww) => { const id = writeExpected(ww, rows); return { id, ids: [] }; }), label); }
    catch (e) { ctx.status(String(e.message || e), true); }
    ctx.rerender();
  }

  function node() {
    const res = current();
    if (!res) return null;
    const kids = [el('h5', { className: 'bc-sub' }, t('mep.pc.title')),
      el('p', { 'data-pc-status': res.ready ? 'ready' : 'findings' }, res.ready ? t('mep.pc.ready') : t('mep.pc.found', { n: res.findings.length }))];
    if (res.findings.length) kids.push(el('ul', { 'data-pc-list': '' }, res.findings.map((f) => {
      const b = el('button', { type: 'button', className: 'btn-link-cc', 'data-pc-finding': f.type, onClick: () => { const list = f.type === 'count' ? f.ids : [f.id]; if (list.length) ctx.show(list); else ctx.status(t('mep.pc.noneleft'), false); } }, text(f));
      return el('li', {}, b);
    })));
    if (res.rows.length) {
      const body = res.rows.map((r) => {
        const i = el('input', { type: 'text', className: 'bc-input', inputMode: 'numeric', size: 3, value: r.expected ?? '', 'data-pc-exp': r.key + '|' + r.storey, 'aria-label': t('mep.pc.expfor', { kind: kindName(r.key), storey: storeyName(r.storey, r.storeyName) }) });
        i.addEventListener('change', () => {
          const s = i.value.trim(), n = s === '' ? null : Number(s);
          if (n !== null && !(Number.isInteger(n) && n >= 0)) { ctx.status(t('mep.pc.badnumber'), true); i.value = r.expected ?? ''; return; }
          save((rows) => setExpected(rows, r.key, r.storey, n), t('mep.pc.undo'));
        });
        return el('tr', { 'data-pc-row': r.key + '|' + r.storey }, el('td', {}, kindName(r.key)), el('td', {}, storeyName(r.storey, r.storeyName)), el('td', { className: 'n' }, String(r.found)), el('td', { className: 'n' }, i));
      });
      kids.push(el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table' },
        el('thead', {}, el('tr', {}, el('th', {}, t('mep.pc.col.kind')), el('th', {}, t('mep.pc.col.storey')), el('th', { className: 'n' }, t('mep.pc.col.found')), el('th', { className: 'n' }, t('mep.pc.col.expected')))),
        el('tbody', {}, body))));
    }
    kids.push(el('div', { className: 'bc-find-row' },
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pc-again': '', onClick: () => { current(true); ctx.rerender(); } }, t('mep.pc.again')),
      res.rows.length ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pc-take': '', onClick: () => { const now = current(true); if (now) save((rows) => fromModel(rows, now), t('mep.pc.undo')); } }, t('mep.pc.take')) : ''));
    return el('div', { 'data-pc': '' }, ...kids);
  }

  /** The question beside the Route button after it was pressed with findings. */
  function askNode() {
    if (!S.ask) return null;
    return el('div', { 'data-pc-ask': '' }, el('p', {}, t('mep.pc.ask', { n: S.ask })), el('div', { className: 'bc-find-row' },
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pc-anyway': '', onClick: () => { const go = S.go; S.ask = null; S.go = null; ctx.rerender(); go?.(); } }, t('mep.pc.anyway')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pc-cancel': '', onClick: () => { S.ask = null; S.go = null; ctx.rerender(); } }, t('mep.pc.cancel'))));
  }
  /** The Route button: run it, unless the check (run again now) has findings; then ask once. */
  function guard(run) {
    const res = current(true);
    if (!res || res.ready) { S.ask = null; run(); return; }
    S.ask = res.findings.length; S.go = run; ctx.rerender();
  }
  const reset = () => { S.ask = null; S.go = null; };
  const findings = () => (current()?.findings || []).map(text);
  return { node, askNode, guard, current, reset, findings };
}
