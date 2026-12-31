/* SPDX-License-Identifier: Apache-2.0 */
/**
 * color-ui.js: bimcraft.js's 12 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountColorBy(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { propertyIndex, propertyIndexAsync, schemeOf, applyScheme, readScheme, colorBy } from './ifc-props.js';
import { fileVersion, SLICE_ELEMENTS } from './ifc-util.js';
import { lookBy, lookSchemeOf, applyLookScheme } from './looks.js';
import * as WebIFC from './ifc/api.js';
import { t } from './i18n.js';
import { el, num } from './ui-util.js';

export function mountColorBy(ctx) {
  const { ST, ui, status, syncVis, download } = ctx;

  const theme = () => (document.documentElement.dataset.space === 'model' ? 'dark' : 'light');
  function index() {
    if (!ST.propIx && ST.model) ST.propIx = propertyIndex(WebIFC, ST.ifc.api, ST.model.modelID, ST.model);
    return ST.propIx;
  }
  /**
   * FX.1315: the index for work nobody is waiting for (the view filters' timer, a saved look coming back). The index when it is there;
   * else null, and it is read in slices and kept for index() — dropped if the model is edited, closed or replaced, or index() is
   * asked for meanwhile. A small model is read at once.
   */
  let warming = null;   // { model, version }
  function warm() {
    const model = ST.model, api = ST.ifc?.api;
    if (ST.propIx || !model || !api) return ST.propIx;
    if (!(model.elements > SLICE_ELEMENTS)) return index();
    const version = fileVersion(api, model.modelID);
    if (version < 0 || (warming?.model === model && warming.version === version)) return null;   // < 0: closed, the next model is on its way
    const job = warming = { model, version };
    const alive = () => warming === job && !ST.propIx && ST.model === model && fileVersion(api, model.modelID) === version;
    propertyIndexAsync(WebIFC, api, model.modelID, model, { alive }).then(
      (ix) => { if (warming === job) warming = null; if (ix) ST.propIx = ix; },
      (e) => { if (alive()) console.warn('the property index was not read:', e); });   // i18n-ignore: a console note (the job stays, so it is not tried again for this model as it is)
    return null;
  }
  const fieldLabel = (f) => (f.group ? f.label : t('color.field.' + f.id));
  // the 3D view and the open plan take the same colours: the plan listens for this event (model-planview.js reads the legend)
  const paint = (m) => { ST.viewer?.setColors(m); window.dispatchEvent(new Event('bimcraft-look')); };
  // MW.63: the 3D view's look is kept in the model (view-looks-ui.js): saved when the person changes it, not when it is restored
  const keep3d = () => {
    const vl = window.bimcraftViewLooks;
    if (!vl) return;
    if (isLook(ST.colorField) && ST.colorLegend) vl.save3d({ look: ST.colorLegend.look, keepGlass: ST.colorLegend.look === 'white' ? ST.colorLegend.keepGlass : false, ...(ST.colorScheme?.look ? { scheme: ST.colorScheme } : {}) });
    else vl.save3d(null);
  };
  const isLook = (id) => typeof id === 'string' && id.startsWith('look:');
  const valueLabel = (v) => (ST.colorField === 'cls' ? String(v).replace(/^Ifc/, '') : v);   // classes read as elsewhere: "Wall"
  function renderColor() {
    if (!ui.color) return;
    if (ST.mode !== 'ifc' || !ST.model) { ui.color.replaceChildren(el('p', { className: 'bc-muted' }, t('color.needs.ifc'))); return; }
    if (ui.color.closest('[data-rpane]').hidden && !ST.colorField) return;   // built when the tab is first shown
    const ix = index();
    const sel = el('select', { className: 'select-cc', 'data-color-field': '' },
      el('option', { value: '', className: 'select-placeholder' }, t('color.field.choose')));
    sel.append(el('optgroup', { label: t('color.group.looks') }, ['white', 'pastel'].map((k) => el('option', { value: 'look:' + k }, t('color.look.' + k)))));
    const groups = new Map();
    for (const f of ix.fields) { const g = f.group || t('color.group.element'); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(f); }
    for (const [g, fs] of groups) sel.append(el('optgroup', { label: g }, fs.map((f) => el('option', { value: f.id }, fieldLabel(f) + ' (' + num(f.count) + ')'))));
    if (ST.colorField === 'scale:loads') sel.append(el('option', { value: 'scale:loads' }, ST.colorLegend?.what || ''));
    sel.value = ST.colorField;
    sel.classList.toggle('is-empty', !ST.colorField);
    sel.addEventListener('change', () => { if (sel.value) applyColor(sel.value); else colorOff(); });
    const off = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-color-off': '', disabled: !ST.colorField, onClick: colorOff }, t('color.off'));
    const kids = [el('p', { className: 'bc-muted' }, t('color.intro')), el('div', { className: 'bc-color-pick' }, el('label', {}, t('color.field'), sel), off)];
    // MW.63: the look of the view in front (a plan, an elevation or a section): its own, kept in the model
    const vl = window.bimcraftViewLooks, vk = vl?.openKey?.();
    kids.push(el('div', { className: 'bc-color-view', 'data-color-view': '' },
      el('label', {}, vk ? t('color.view.of', { view: vl.openName(vk) }) : t('color.view.title'), vk ? vl.control(vk) : el('select', { className: 'select-cc', disabled: true, 'data-view-look': '' }, el('option', {}, t('color.view.same')))),
      el('p', { className: 'bc-muted' }, t(vk ? 'color.view.note' : 'color.view.none'))));
    if (window.bimcraftViewFilters) kids.push(window.bimcraftViewFilters.host());   // MW.876: the view's Filters list
    // schemes (0.5 WL.5): save the colors as a file, open one a teammate saved
    kids.push(el('div', { className: 'bc-color-scheme' },
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-color-save': '', disabled: !ST.colorField || !ST.colorLegend, title: t('color.scheme.save.title'), onClick: saveScheme }, el('i', { className: 'bi bi-download', 'aria-hidden': 'true' }), ' ', t('color.scheme.save')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-color-open': '', title: t('color.scheme.open.title'), onClick: () => ui.colorInput.click() }, el('i', { className: 'bi bi-folder2-open', 'aria-hidden': 'true' }), ' ', t('color.scheme.open'))));
    if (ST.colorScheme && ST.colorLegend?.missing) kids.push(el('p', { className: 'bc-card-alert', 'data-color-missing': '' }, t('color.scheme.missing', { field: schemeFieldLabel(ST.colorScheme) })));
    if (ST.colorField && ST.colorLegend) {
      if (ST.colorLegend.look === 'white') kids.push(el('label', { className: 'bc-check' }, el('input', { type: 'checkbox', checked: !!ST.colorLegend.keepGlass, 'data-look-glass': '', onChange: (e) => setGlass(e.target.checked) }), ' ', t('color.look.glass')));
      if (ST.colorLegend.kind === 'scale') kids.push(el('p', { className: 'bc-muted', 'data-scale-head': '' }, t('color.scale.head', { what: ST.colorLegend.what, min: num(Math.round(ST.colorLegend.min * 10) / 10), max: num(Math.round(ST.colorLegend.max * 10) / 10), unit: ST.colorLegend.unit })));
      if (ST.colorLegend.kind === 'range') kids.push(el('p', { className: 'bc-muted' }, t(ST.colorScheme ? 'color.ranges.scheme' : 'color.ranges')));
      if (ST.colorScheme) kids.push(el('p', { className: 'bc-muted', 'data-color-scheme-note': '' }, t('color.scheme.note')));
      kids.push(el('ul', { className: 'bc-legend', 'data-legend': '' }, ST.colorLegend.legend.map((l, i) => {
        const name = l.kind ? t('color.kind.' + l.kind) : ST.colorLegend.look === 'white' ? t('color.look.white') : l.none ? t(ST.colorLegend.kind === 'scale' ? 'color.scale.none' : 'color.none') : l.outside ? t('color.scheme.outside', { n: typeof l.other === 'number' ? l.other : l.count }) : l.other ? t('color.other', { n: l.other }) : valueLabel(l.label);
        const pick = el('input', { type: 'color', className: 'bc-sw-pick', value: l.color, 'aria-label': t('color.scheme.pick', { value: name }), 'data-legend-color': String(i) });
        pick.addEventListener('change', () => recolor(i, pick.value));
        return el('li', { className: l.count ? '' : 'is-empty' }, pick,
          el('button', { type: 'button', 'aria-pressed': ST.picked.has(i) ? 'true' : 'false', 'data-legend-row': String(i), disabled: !l.count, onClick: (e) => isolateValue(i, e.ctrlKey || e.metaKey || e.shiftKey) },
            el('span', { className: 'bc-lv' + (l.none || l.other ? ' is-muted' : '') }, name),
            el('span', { className: 'n' }, num(l.count))));
      })));
    }
    ui.color.replaceChildren(...kids);
  }
  const schemeFieldLabel = (sc) => (sc.field.group ? sc.field.group + ' › ' + (sc.field.label || sc.field.id) : t('color.field.' + sc.field.id));
  /** Change one row's color: the legend becomes this model's own scheme (kept over themes and edits, ready to save). */
  function recolor(i, color) {
    if (isLook(ST.colorField) && ST.colorLegend) {   // a look: the changed legend is a look scheme, kept over themes
      const lg = ST.colorLegend.legend.map((l, j) => (j === i ? { ...l, color } : l));
      ST.colorScheme = lookSchemeOf({ ...ST.colorLegend, legend: lg });
      ST.colorLegend = applyLookScheme(index(), ST.colorScheme);
      paint(ST.colorLegend.colorOf);
      renderColor();
      keep3d();
      status(t('color.scheme.changed'), false, true);
      return;
    }
    const ix = index(), f = ix.fields.find((x) => x.id === ST.colorField) || ST.colorScheme?.field;
    if (!f || !ST.colorLegend) return;
    const legend = ST.colorLegend.legend.map((l, j) => (j === i ? { ...l, color } : l));
    ST.colorScheme = schemeOf({ ...ST.colorLegend, legend }, f);
    ST.colorLegend = applyScheme(ix, ST.colorScheme);
    paint(ST.colorLegend.colorOf);
    renderColor();
    status(t('color.scheme.changed'), false, true);
  }
  function setGlass(on) {
    if (!isLook(ST.colorField)) return;
    ST.lookGlass = on;
    if (ST.colorScheme) ST.colorScheme = { ...ST.colorScheme, keepGlass: on };
    ST.colorLegend = ST.colorScheme ? applyLookScheme(index(), ST.colorScheme) : lookBy(index(), 'white', { theme: theme(), keepGlass: on });
    paint(ST.colorLegend.colorOf);
    keep3d();
    renderColor();
  }
  function saveScheme() {
    if (!ST.colorField || !ST.colorLegend) return;
    if (isLook(ST.colorField)) {
      const sc = ST.colorScheme || lookSchemeOf(ST.colorLegend);
      const name = t('color.look.' + sc.look) + ' colors.json';   // i18n-ignore: file name
      download(name, JSON.stringify(sc, null, 2) + '\n', 'application/json');
      status(t('color.scheme.saved', { name }), false, true);
      return;
    }
    const ix = index(), f = ix.fields.find((x) => x.id === ST.colorField) || ST.colorScheme?.field;
    const sc = ST.colorScheme || schemeOf(ST.colorLegend, f);
    const name = (fieldLabel(f) || 'colors').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) + ' colors.json';   // i18n-ignore: file name
    download(name, JSON.stringify(sc, null, 2) + '\n', 'application/json');
    status(t('color.scheme.saved', { name }), false, true);
  }
  async function openScheme(file) {
    if (ST.mode !== 'ifc' || !ST.model) return;
    if (file.size > 2e6) { status(t('color.scheme.bad'), true); return; }
    const r = readScheme(await file.text());
    if (!r.ok) { status(t('color.scheme.bad'), true); return; }
    if (ST.fdOn) ctx.fdClear(true);
    ST.colorScheme = r.scheme;
    if (r.scheme.look) {
      ST.colorField = 'look:' + r.scheme.look;
      ST.colorLegend = applyLookScheme(index(), r.scheme);
      ST.picked = new Set();
      paint(ST.colorLegend.colorOf);
      keep3d();
      renderColor();
      status(t('color.look.opened', { name: t('color.look.' + r.scheme.look) }));
      return;
    }
    ST.colorField = r.scheme.field.id;
    ST.colorLegend = applyScheme(index(), ST.colorScheme);
    ST.picked = new Set();
    paint(ST.colorLegend.colorOf);
    renderColor();
    if (ST.colorLegend.missing) status(t('color.scheme.missing', { field: schemeFieldLabel(ST.colorScheme) }), true);
    else status(t('color.scheme.opened', { field: schemeFieldLabel(ST.colorScheme), n: ST.colorLegend.legend.filter((l) => l.count && !l.none && !l.outside).length }) + (ST.colorLegend.unmatched ? ' ' + t('color.scheme.unmatched', { n: ST.colorLegend.unmatched }) : ''));
  }
  function applyColor(fid, quiet = false) {
    if (ST.fdOn) ctx.fdClear(true);   // one painting at a time: 4D, Compare or Color by
    const ix = index();
    if (isLook(fid)) {
      const keep = quiet && ST.colorScheme?.look === fid.slice(5);   // a quiet re-apply (the model was rebuilt after an edit) keeps the colors the person changed
      ST.colorField = fid; if (!keep) ST.colorScheme = null;
      ST.colorLegend = keep ? applyLookScheme(ix, ST.colorScheme) : lookBy(ix, fid.slice(5), { theme: theme(), keepGlass: ST.lookGlass !== false });
      ST.picked = new Set();
      paint(ST.colorLegend.colorOf);
      if (!quiet) keep3d();
      renderColor();
      if (!quiet) status(t('color.look.done', { name: t('color.look.' + fid.slice(5)) }));
      return;
    }
    const f = ix.fields.find((x) => x.id === fid);
    if (!f) { colorOff(); return; }
    ST.colorField = fid;
    if (quiet && ST.colorScheme?.field?.id === fid) {   // re-applied after an edit: the changed colors stay
      ST.colorLegend = applyScheme(ix, ST.colorScheme); ST.picked = new Set(); paint(ST.colorLegend.colorOf); renderColor();
      return;
    }
    ST.colorScheme = null;   // choosing a field starts from its own colors again
    const c = colorBy(ix, fid, { theme: theme() });
    ST.colorLegend = c;
    ST.picked = new Set();
    paint(c.colorOf);
    renderColor();
    if (!quiet) status(t('color.done', { field: fieldLabel(f), n: c.legend.filter((l) => !l.none).length }));
  }
  /**
   * MW.350: a number scale (scale-color.js scaleBy) over rooms: the loads panel hands it in. Rooms are hidden volumes, so Spaces is switched on
   * for the time it shows and the fabric is drawn see-through; Off puts both back. `rooms` = the keys of every room (with or without a value).
   */
  function applyScale(c, { rooms = [], what = '' } = {}) {
    ST.colorField = 'scale:loads'; ST.colorScheme = null; ST.colorLegend = { ...c, what }; ST.picked = new Set(); ST.scaleRooms = rooms;
    if (ST.viewer && !ST.viewer.spacesOn) { ST.scaleSpaces = true; ST.viewer.setSpacesVisible(true); document.querySelector('[data-toggle="spaces"]')?.setAttribute('aria-pressed', 'true'); }
    if (ST.viewer && rooms.length) { ST.viewer.vis.isolate(rooms, { ghost: true }); ST.viewer.applyVisibility(); ctx.treeView?.sync(); syncVis(); }
    paint(c.colorOf);
    renderColor();
  }
  function colorOff() {
    const wasScale = ST.colorField === 'scale:loads';
    ST.colorField = ''; ST.colorLegend = null; ST.picked = new Set(); ST.colorScheme = null;
    if (wasScale && ST.viewer) {
      ST.viewer.vis.showAll(); ST.viewer.applyVisibility(); ctx.treeView?.sync(); syncVis();
      if (ST.scaleSpaces) { ST.scaleSpaces = false; ST.viewer.setSpacesVisible(false); document.querySelector('[data-toggle="spaces"]')?.setAttribute('aria-pressed', 'false'); }
    }
    window.dispatchEvent(new Event('bimcraft-scale-off'));
    paint(null);
    keep3d();
    renderColor();
    status(t('color.cleared'));
  }
  function isolateValue(i, add) {
    const l = ST.colorLegend.legend[i];
    if (add) { if (ST.picked.has(i)) ST.picked.delete(i); else ST.picked.add(i); } else ST.picked = new Set([i]);
    const keys = [...ST.picked].flatMap((j) => ST.colorLegend.legend[j].keys);
    if (keys.length) ST.viewer.vis.isolate(keys); else if (ST.colorField === 'scale:loads' && ST.scaleRooms?.length) ST.viewer.vis.isolate(ST.scaleRooms, { ghost: true }); else ST.viewer.vis.showAll();
    ST.viewer.applyVisibility();
    ctx.treeView.sync();
    syncVis();
    renderColor();
    status(t('color.isolated', { n: keys.length, value: l.kind ? t('color.kind.' + l.kind) : ST.colorLegend.look === 'white' ? t('color.look.white') : l.none ? t(ST.colorLegend.kind === 'scale' ? 'color.scale.none' : 'color.none') : l.other ? t('color.other', { n: l.other }) : valueLabel(l.label) }));
  }

  /** A saved look comes back with the model (view-looks-ui.js): no write, no status line. */
  function restore(spec) {
    if (ST.mode !== 'ifc' || !ST.model || ST.colorField || !spec || !['white', 'pastel'].includes(spec.look)) return false;
    let ix;
    try { ix = index(); } catch (e) { return false; }
    if (!ix) return false;
    ST.colorField = 'look:' + spec.look; ST.lookGlass = spec.keepGlass !== false;
    ST.colorScheme = spec.scheme || null;
    ST.colorLegend = spec.scheme ? applyLookScheme(ix, spec.scheme) : lookBy(ix, spec.look, { theme: theme(), keepGlass: ST.lookGlass });
    ST.picked = new Set();
    paint(ST.colorLegend.colorOf);
    renderColor();
    return true;
  }
  return { theme, index, warm, fieldLabel, renderColor, recolor, openScheme, applyColor, colorOff, restore, applyScale };
}
