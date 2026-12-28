/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ids-results-ui.js (MW.1608): the results part of Model › Check against IDS: under each specification its objects (failed first),
 * filters over them, the model colored by pass or fail (3D and plan, never saved), and Save report (HTML, XLSX, PDF).
 * The pure parts are ids-view.js and ids-report.js.
 *
 *   mountIdsResults({ t, el, session, host, status }) → { node, update(view), off(), around(run) }
 *     host.ifc()            the open IFC (to name the passed objects)
 *     host.keyBase()        key of an object = keyBase + express id
 *     host.viewer()         the 3D view or null (setColors, baseColors, select)
 *     host.keys()           the element keys the 3D view draws
 *     host.busy()           true while Color by, Compare or 4D colors the model
 *     host.plan()           the plan view or null (render)
 *     host.pick(ids)        select these objects and zoom to them
 *     host.modelName()      the file's name, for the report
 *     host.download(data, name, type)
 */
import { Model } from './ids/access.js';
import { iw } from './ids-words.js';
import { REQ_KINDS, IDS_RED, IDS_GREEN, IDS_GREY, noFilter, filterOn, idsRows, filterRows, idsColors } from './ids-view.js';

const PAGE = 50, MORE = 200;
const FONT = '../../../vendor/liberation-sans/2.1.5/LiberationSans-Regular.ttf';

export function mountIdsResults({ t, el, session, host, status = () => {} }) {
  const filter = noFilter();
  let result = null, groups = [], shown = null, view = null, saving = false;
  const limit = new Map();   // specification index → rows drawn
  const paint = { on: false, was: null, ours: null, counts: null, note: '' };

  // ---- filters (made once, so the text box keeps the caret while the list changes)
  const field = (label, control) => el('label', { className: 'bc-ids-filter' }, iw(label), ' ', control);
  const specSel = el('select', { className: 'select-cc', 'data-ids-f': 'spec' });
  const resSel = el('select', { className: 'select-cc', 'data-ids-f': 'result' }, ...['all', 'failed', 'passed'].map((v) => el('option', { value: v }, iw(v === 'all' ? 'idsview.all' : 'idsview.result.' + v))));
  const reqSel = el('select', { className: 'select-cc', 'data-ids-f': 'req' }, el('option', { value: '' }, iw('idsview.all')), ...REQ_KINDS.map((k) => el('option', { value: k }, iw('idsview.kind.' + k))));
  const textBox = el('input', { type: 'search', className: 'bc-input', 'data-ids-f': 'text', autocomplete: 'off', spellcheck: 'false' });
  const bar = el('div', { className: 'bc-find-row', 'data-ids-filters': '' }, field('idsview.filter.spec', specSel), field('idsview.filter.result', resSel), field('idsview.filter.req', reqSel), field('idsview.filter.text', textBox));
  const tools = el('div', { 'data-ids-tools': '' });
  const list = el('div', { 'data-ids-list': '' });
  const node = el('div', { 'data-ids-results': '' }, tools, bar, list);
  const changedFilter = () => {
    filter.spec = specSel.value; filter.result = resSel.value; filter.req = reqSel.value; filter.text = textBox.value;
    limit.clear(); apply(); drawTools(); drawList(); repaint();
  };
  for (const c of [specSel, resSel, reqSel]) c.addEventListener('change', changedFilter);
  let typing = 0;
  textBox.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(changedFilter, 150); });

  function apply() { shown = filterRows(groups, filter); }
  function take(r) {
    if (r === result) return;
    result = r;
    if (!r) { groups = []; shown = null; return; }
    let m = null;
    try { const f = host.ifc(); m = f ? new Model(f) : null; } catch (e) { m = null; }
    const cache = new Map();
    const label = (id) => { let l = cache.get(id); if (!l) { l = m ? m.label(id) : { cls: '', name: '', guid: '' }; cache.set(id, l); } return l; };
    groups = idsRows(r, { reqKinds: (session.state.ids?.specs || []).map((s) => s.requirements.map((f) => f.kind)), label });
    const names = r.specs.map((s) => s.name || '#' + (s.index + 1));
    specSel.replaceChildren(el('option', { value: '' }, iw('idsview.all')), ...names.map((n, i) => el('option', { value: String(i) }, n)));
    if (Number(filter.spec) >= names.length) filter.spec = '';
    specSel.value = filter.spec;
    apply();
  }

  // ---- the list
  const rowNode = (g, r) => el('li', { 'data-ids-obj': r.result, 'data-id': String(r.id) },
    el('button', { type: 'button', className: 'bc-linkbtn', onClick: () => host.pick([r.id]) }, el('span', { className: 'bc-muted' }, r.cls + ' '), r.name || iw('idsview.noname')),
    el('span', { className: r.result === 'failed' ? 'n' : 'ok' }, ' ' + iw('idsview.result.' + r.result)),
    ...r.facets.map((f) => el('div', { className: 'bc-muted', 'data-ids-why': '' }, (f.text || '') + (f.found?.length ? ' (' + iw('idsview.found', { found: f.found.join(', ') }) + ')' : ''))));

  function objects(g) {
    const n = limit.get(g.index) || PAGE;
    const ul = el('ul', { className: 'bc-ids-objs' }, g.rows.slice(0, n).map((r) => rowNode(g, r)));
    const out = [ul];
    if (g.rows.length > n) out.push(el('button', { type: 'button', className: 'bc-linkbtn', 'data-ids-showmore': '', onClick: () => { limit.set(g.index, n + MORE); drawList(); } }, iw('idsview.showmore', { n: Math.min(MORE, g.rows.length - n) })));
    if (g.spec.more) out.push(el('p', { className: 'bc-note', 'data-ids-cut': '' }, iw('idsview.more', { n: g.spec.more, kept: g.spec.failures.length })));
    return out;
  }

  function drawList() {
    if (!view?.specs.length) { list.replaceChildren(); return; }
    const items = view.specs.map((s, i) => {
      const g = shown?.groups.find((x) => x.index === i) || null;
      if (result && filter.spec !== '' && !g) return null;
      return el('li', { 'data-ids-spec': s.status },
        el('div', { className: 'bc-check-head' }, el('span', {}, s.name), el('span', { className: s.status === 'pass' ? 'ok' : 'n' }, t('ids.spec.' + s.status))),
        el('span', { className: 'bc-muted' }, s.line), s.mismatch ? el('span', { className: 'bc-muted' }, ' ' + s.mismatch) : null,
        g && shown.active ? el('div', { className: 'bc-muted', 'data-ids-listed': '' }, iw('idsview.shown.spec', { failed: g.failed, passed: g.passed })) : null,
        ...(g ? objects(g) : []));
    });
    list.replaceChildren(
      shown ? el('p', { 'data-ids-shown': '', 'data-failed': String(shown.failed), 'data-passed': String(shown.passed) }, iw('idsview.shown', { failed: shown.failed, passed: shown.passed }), shown.failed + shown.passed ? '' : ' — ' + iw('idsview.none')) : '',
      el('ul', { className: 'bc-checks-res', 'data-ids-specs': '' }, items));
  }

  // ---- colors in the model: 3D through setColors (the way Site progress does it), the plan through window.bimcraftIdsLook (mui-layout.js asks it)
  const redraw = () => host.plan()?.render();
  if (typeof window !== 'undefined') window.bimcraftIdsLook = () => (paint.on && paint.ours ? { look: 'ids', colorOf: paint.ours, keepPicked: true } : null);
  function repaint() {
    const v = host.viewer();
    if (!paint.on || !v || !result) return;
    if (host.busy()) { drop('idsview.color.busy'); return; }
    if (v.baseColors && v.baseColors !== paint.ours && paint.ours) { drop('idsview.color.taken'); return; }
    if (!paint.ours) paint.was = v.baseColors || null;
    const { map, counts } = idsColors({ result, shown, keyBase: host.keyBase(), keys: host.keys() });
    paint.ours = map; paint.counts = counts;
    v.setColors(map);
    redraw();
    drawTools();
  }
  /** Stop painting because someone else colors the model: their colors stay. */
  function drop(why) {
    paint.on = false; paint.ours = null; paint.was = null; paint.counts = null; paint.note = iw(why);
    status(paint.note);
    redraw();
    drawTools();
  }
  /** Take our colors off and put back what was there. */
  function off() {
    if (!paint.on) { paint.note = ''; return; }
    const v = host.viewer();
    if (v && (!v.baseColors || v.baseColors === paint.ours)) v.setColors(paint.was);
    paint.on = false; paint.ours = null; paint.was = null; paint.counts = null; paint.note = '';
    redraw();
    drawTools();
  }
  function toggle() {
    if (paint.on) { off(); return; }
    paint.note = '';
    if (host.busy()) { paint.note = iw('idsview.color.busy'); status(paint.note); drawTools(); return; }
    paint.on = true;
    repaint();
  }
  /** Run something that pictures the model (an issue's view) without our colors on it. */
  async function around(run) {
    const v = host.viewer();
    const lift = paint.on && v && v.baseColors === paint.ours;
    if (lift) { v.setColors(paint.was); paint.on = false; }
    try { return await run(); }
    finally { if (lift) { paint.on = true; paint.ours = null; repaint(); } }
  }
  if (typeof window !== 'undefined') window.addEventListener('bimcraft-look', () => setTimeout(repaint, 0));

  // ---- the report
  async function save(format, everything) {
    if (!result || saving) return;
    saving = true; drawTools(); status(iw('idsview.saving'));
    try {
      await new Promise((ok) => setTimeout(ok, 30));
      const out = await buildReport({ result, groups, filter: everything ? noFilter() : { ...filter }, info: session.state.ids?.info || {}, model: host.modelName(), file: session.state.record?.name || '', format });
      host.download(out.data, out.name, out.type);
      status(iw('idsview.saved', { name: out.name }));
    } catch (e) {
      status(iw('idsview.save.failed', { msg: String(e?.message || e) }));
    } finally { saving = false; drawTools(); }
  }

  let everything = false;
  function drawTools() {
    if (!result) { tools.replaceChildren(); return; }
    const key = (color, text, name) => el('span', { 'data-ids-key': name }, el('span', { className: 'bc-site-sw', style: 'background:' + color, 'aria-hidden': 'true' }), ' ' + text + ' ');
    const btn = (fmt) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ids-save': fmt, disabled: saving, onClick: () => save(fmt, everything) }, fmt.toUpperCase());
    const all = el('input', { type: 'checkbox', 'data-ids-everything': '', checked: everything });
    all.addEventListener('change', () => { everything = all.checked; });
    tools.replaceChildren(
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ids-color': '', 'aria-pressed': paint.on ? 'true' : 'false', onClick: toggle }, iw(paint.on ? 'idsview.color.off' : 'idsview.color')),
        paint.on && paint.counts ? el('span', { 'data-ids-keys': '' }, key(IDS_RED, iw('idsview.color.key.fail', { n: paint.counts.fail }), 'fail'), key(IDS_GREEN, iw('idsview.color.key.pass', { n: paint.counts.pass }), 'pass'), key(IDS_GREY, iw('idsview.color.key.other', { n: paint.counts.other }), 'other')) : null),
      paint.note ? el('p', { className: 'bc-note', role: 'alert', 'data-ids-colornote': '' }, paint.note) : paint.on ? el('p', { className: 'bc-muted' }, iw('idsview.color.about')) : null,
      el('div', { className: 'bc-find-row' }, el('span', {}, iw('idsview.save') + ':'), btn('html'), btn('xlsx'), btn('pdf'),
        filterOn(filter) ? el('label', {}, all, ' ' + iw('idsview.save.everything')) : null));
  }

  return {
    node, off, around,
    /** After a check, an edit, a draft preview: the session's view and result. */
    update(v) {
      view = v;
      const r = session.state.result;
      take(r);
      bar.hidden = !r; tools.hidden = !r;
      drawTools(); drawList();
      if (paint.on && r) {
        repaint();
        setTimeout(repaint, 600);   // an edit rebuilds the 3D view a moment later: new elements get their color then
      }
    },
    state: () => ({ filter: { ...filter }, on: paint.on, counts: paint.counts, colors: paint.ours, failed: shown?.failed ?? 0, passed: shown?.passed ?? 0 }),   // tests
  };
}

/** The report of a check result as { data, name, type }; used by the panel and by the assistant's ids_check. groups null = made from the result. */
export async function buildReport({ result, groups = null, filter = noFilter(), info = {}, model = '', file = '', format = 'html' }) {
  const R = await import('./ids-report.js');
  const all = groups || idsRows(result);
  const picked = filterRows(all, filter);
  const data = R.reportData({ result, groups: picked.groups, filter: picked.active ? filter : null, info, model, file, w: iw });
  const base = (String(model || 'model').replace(/\.ifc(zip|xml)?$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'model') + '-ids-report';
  if (format === 'xlsx') return { data: await R.reportXlsx(data, iw), name: base + '.xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  if (format === 'pdf') {
    const [{ docPdfFonts }, { readTtf }] = await Promise.all([import('./report/doc-pdf.js'), import('./report/pdf-font.js')]);
    const fontBytes = async () => { const res = await fetch(new URL(FONT, import.meta.url)); if (!res.ok) throw new Error('font ' + res.status); return new Uint8Array(await res.arrayBuffer()); };
    const out = await R.reportPdf(data, iw, { docPdfFonts, readTtf, fontBytes });
    return { data: out.bytes, name: base + '.pdf', type: 'application/pdf', pages: out.pages };
  }
  return { data: R.reportHtml(data, iw, (typeof document !== 'undefined' && document.documentElement.lang) || 'en'), name: base + '.html', type: 'text/html' };
}
