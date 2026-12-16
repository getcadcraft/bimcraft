/* SPDX-License-Identifier: Apache-2.0 */
/**
 * site-map-ui.js — the Site tool's two map actions (0.15 MW.695), through model-ui.js `extend()`:
 *   "Pick on map…"  [data-site-pickmap]     a dialog [data-sitemap-dialog] drawing the person's own map layers (the shared maplayers.js, the ones kept by
 *                   Show › Map layers…; no layer and no tile server is added here); a click gives latitude and longitude, what the model draws is laid on the map at
 *                   true size, and "Use this place" writes the site's latitude and longitude (one undo step). An address can be typed (the Address search add-on).
 *   "Neighboring buildings…"  [data-site-neighbors]   a dialog [data-nearby-dialog]: asks the map buildings source (the Buildings add-on, off until switched on) for the
 *                   buildings round the place, lists them with a box each, and makes the ticked ones masses (site-place.js neighbourOp).
 * Nothing is asked of any server until "Map layers from the internet" is on AND the person presses a button (the tiles of a map on screen; Ask; Find).
 *
 *   mountSiteMap(modelUi, { placeChanged }) → { openPick(), openNearby() }       test hook: window.bimcraftSiteMap
 */
import { createMapLayers } from './maplayers.js';
import { byCode, crsFromEntry, loadCatalog, catalogLoaded } from './crs.js';
import { lonLatToMerc, mercToLonLat } from './basemap.js';
import { sources, runSource } from './site-fetch.js';
import { buildContext, proposals, pick, fromLocal } from './site-context.js';
import * as P from './site-place.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen } from './model-units.js';
import { el } from './ui-util.js';

const MAPS_KEY = 'bimcraft.maps', VIEW_KEY = 'bimcraft.sitemap.view';
const SOURCES = { buildings: { id: 'osm-buildings', addon: 'site-osm-buildings' }, address: { id: 'geocode-osm', addon: 'site-geocode-osm' } };
const readJson = (key) => { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { return {}; } };
const internetOn = () => readJson(MAPS_KEY).internet === true;
const source = (k) => sources().find((s) => s.id === SOURCES[k].id) || null;
const deg = (v) => v.toFixed(6);

export function mountSiteMap(modelUi, { placeChanged = () => {} } = {}) {
  let A = null, told = '';
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const place = () => (A.ed() ? P.readPlace(W()) : null);

  /** The button that opens Show › Map layers… (the dialog is the app's own; ours is closed first). */
  function openLayers(dlg) { dlg.close(); document.querySelector('[data-map-open]')?.click(); }
  const button = (label, attr, fn, cls = 'btn-line btn-sm-cc') => { const b = el('button', { type: 'button', className: cls, [attr]: '' }, label); b.addEventListener('click', fn); return b; };
  /** A source's add-on is off: say so and offer to switch it on (that is the person's choice, kept like any add-on's). */
  function addonOff(kind, again) {
    const p = el('p', { className: 'bc-muted', 'data-sitemap-addon': kind }, t('sitemap.addon.' + kind) + ' ');
    p.append(button(t('sitemap.addon.on'), 'data-sitemap-addon-on', async () => {
      const okNow = await window.ccAddons?.loader.setEnabled(SOURCES[kind].addon, true);
      if (!okNow) { p.textContent = t('sitemap.addon.failed'); return; }
      again();
    }));
    return p;
  }
  function frame(attr, title) {
    document.querySelector('[' + attr + ']')?.remove();
    const dlg = el('dialog', { className: 'bc-dialog bc-sitemap', 'aria-label': title, [attr]: '', 'data-app-own': '' }, el('h2', { className: 'bc-h' }, title));
    dlg.addEventListener('keydown', (e) => e.stopPropagation());
    dlg.addEventListener('close', () => dlg.remove());
    return dlg;
  }

  // ---------------------------------------------------------------------------------------------------- pick on map
  async function openPick() {
    if (!A.ed()) { A.host.status(t('model.sitectx.nomodel'), true); return; }
    if (!catalogLoaded()) await loadCatalog();
    const here = P.readPlace(W()), has = here.lat !== null;
    const saved = readJson(VIEW_KEY);
    const view = has ? { lon: here.lon, lat: here.lat, z: 17 } : Number.isFinite(saved.lat) && Number.isFinite(saved.lon) && Number.isFinite(saved.z) ? { ...saved } : { lon: 0, lat: 20, z: 2 };
    let chosen = has ? { lat: here.lat, lon: here.lon } : null;
    const outline = P.outlineOf(W(), here);

    const dlg = frame('data-sitemap-dialog', t('sitemap.title'));
    const q = el('input', { type: 'text', className: 'bc-input bc-sitemap-q', 'data-sitemap-q': '', placeholder: t('sitemap.q.ph'), 'aria-label': t('sitemap.q') });
    const status = el('p', { className: 'bc-muted', role: 'status', 'aria-live': 'polite', 'data-sitemap-status': '' });
    const canvas = el('canvas', { 'data-sitemap-canvas': '', 'aria-label': t('sitemap.canvas') });
    const attrib = el('div', { className: 'bc-sitemap-attrib' });
    const latIn = el('input', { type: 'text', inputmode: 'decimal', className: 'bc-input bc-num', 'data-sitemap-lat': '', size: '11', value: chosen ? deg(chosen.lat) : '' });
    const lonIn = el('input', { type: 'text', inputmode: 'decimal', className: 'bc-input bc-num', 'data-sitemap-lon': '', size: '11', value: chosen ? deg(chosen.lon) : '' });
    const ok = button(t('sitemap.use'), 'data-sitemap-use', () => {
      const ll = P.parseLatLon(latIn.value + ', ' + lonIn.value);
      if (!ll) { status.textContent = t('sitemap.err.latlon'); return; }
      A.commit(P.setPlaceOp(ll), { label: t('sitemap.undo'), verb: t('model.verb.changed') });
      dlg.close();
      A.host.status(t('sitemap.set', { lat: deg(ll.lat), lon: deg(ll.lon) }));
    }, 'btn-plot btn-sm-cc');
    ok.disabled = !chosen;

    // the map: the person's layers, painted by the same code as everywhere else, in web Mercator
    let ml = null;
    const layersSaved = readJson(MAPS_KEY).layers;
    const haveLayers = Array.isArray(layersSaved) && layersSaved.some((m) => m.visible !== false && m.kind !== 'image');
    const merc = crsFromEntry(byCode(3857));
    let raf = 0;
    const draw = () => {
      raf = 0;
      const w = canvas.clientWidth, h = canvas.clientHeight, dpr = window.devicePixelRatio || 1;
      if (!w || !h) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      ml?.paint(ctx, P.mapTransform(view, w, h), { w, h, dpr });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!chosen) return;
      const at = (en) => { const [lon, lat] = fromLocal(chosen, en[0], en[1]); return P.lonLatToPixel(view, w, h, lon, lat); };
      const line = (pts, close) => { ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = at(p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); if (close) ctx.closePath(); ctx.stroke(); };
      // drawn twice, light under dark, so it reads on a map and on an aerial picture
      for (const [color, wide] of [['#ffffff', 4], ['#c2410c', 2]]) {
        ctx.strokeStyle = color; ctx.lineWidth = wide;
        ctx.setLineDash([]); for (const s of outline.walls) line(s);
        if (outline.site.length) { ctx.setLineDash([6, 4]); line(outline.site, true); }
      }
      ctx.setLineDash([]);
      const [x, y] = at([0, 0]);
      for (const [color, wide] of [['#ffffff', 4], ['#991b1b', 2]]) {
        ctx.strokeStyle = color; ctx.lineWidth = wide;
        ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.moveTo(x - 12, y); ctx.lineTo(x + 12, y); ctx.moveTo(x, y - 12); ctx.lineTo(x, y + 12); ctx.stroke();
      }
    };
    const redraw = () => { if (!raf) raf = requestAnimationFrame(draw); };
    ml = createMapLayers({
      root: dlg, attrib, load: () => readJson(MAPS_KEY), save: () => {}, crs: () => merc, canSetCrs: false,
      invalidate: redraw, say: (s) => { status.textContent = s; }, busy: () => {}, ask: async () => null, refocus: () => {}, fit: () => {},
    });

    const choose = (lat, lon) => { chosen = { lat, lon }; latIn.value = deg(lat); lonIn.value = deg(lon); ok.disabled = false; redraw(); };
    for (const i of [latIn, lonIn]) i.addEventListener('change', () => {
      const ll = P.parseLatLon(latIn.value + ', ' + lonIn.value);
      if (!ll) { status.textContent = t('sitemap.err.latlon'); ok.disabled = true; return; }
      status.textContent = ''; view.lat = ll.lat; view.lon = ll.lon; choose(ll.lat, ll.lon);
    });
    const zoom = (dz, px = canvas.clientWidth / 2, py = canvas.clientHeight / 2) => {
      const w = canvas.clientWidth, h = canvas.clientHeight, z = Math.max(P.MIN_ZOOM, Math.min(P.MAX_ZOOM, view.z + dz));
      const [lon, lat] = P.pixelToLonLat(view, w, h, px, py);   // the point under the pointer stays there
      const [mx, my] = lonLatToMerc(lon, lat), r = P.viewRes(z);
      const [clon, clat] = mercToLonLat(mx - (px - w / 2) * r, my + (py - h / 2) * r);
      view.z = z; view.lon = clon; view.lat = clat; redraw();
    };
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; canvas.setPointerCapture(e.pointerId); const [x, y] = lonLatToMerc(view.lon, view.lat); drag = { px: e.clientX, py: e.clientY, x, y, moved: false }; });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.px, dy = e.clientY - drag.py;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      const r = P.viewRes(view.z), [lon, lat] = mercToLonLat(drag.x - dx * r, drag.y + dy * r);
      view.lon = ((((lon + 180) % 360) + 360) % 360) - 180; view.lat = lat; redraw();
    });
    canvas.addEventListener('pointerup', (e) => {
      const d = drag; drag = null;
      if (!d || d.moved) return;
      const b = canvas.getBoundingClientRect(), [lon, lat] = P.pixelToLonLat(view, b.width, b.height, e.clientX - b.left, e.clientY - b.top);
      status.textContent = ''; choose(lat, lon);
    });
    canvas.addEventListener('pointercancel', () => { drag = null; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const b = canvas.getBoundingClientRect(); zoom(-Math.sign(e.deltaY) * 0.5, e.clientX - b.left, e.clientY - b.top); }, { passive: false });

    const addrBox = el('div', {});
    async function find() {
      status.textContent = '';
      const ll = P.parseLatLon(q.value);
      if (!ll) {
        if (!q.value.trim()) return;
        if (!internetOn()) { status.textContent = t('sitemap.net.off'); return; }
        const src = source('address');
        if (!src) { addrBox.replaceChildren(addonOff('address', () => { addrBox.replaceChildren(); find(); })); return; }
        status.textContent = t('sitemap.finding');
        const r = await runSource(src, { address: q.value });
        if (!dlg.isConnected) return;
        if (!r.ok) { status.textContent = t('sitemap.err.fetch'); return; }
        if (!r.result.point) { status.textContent = t('sitemap.nomatch'); return; }
        status.textContent = r.result.point.label + ' · ' + src.licence;
        view.lat = r.result.point.lat; view.lon = r.result.point.lon; view.z = Math.max(view.z, 18);
        choose(view.lat, view.lon);
        return;
      }
      view.lat = ll.lat; view.lon = ll.lon; view.z = Math.max(view.z, 17); choose(ll.lat, ll.lon);
    }
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } });

    dlg.append(el('p', { className: 'bc-sitemap-row' }, q, button(t('sitemap.find'), 'data-sitemap-find', find)), addrBox);
    if (!haveLayers || !internetOn()) {
      const p = el('p', { className: 'bc-input-err', 'data-sitemap-nomap': '' }, t(haveLayers ? 'sitemap.net.off' : 'sitemap.nolayer') + ' ');
      p.append(button(t('sitemap.layers'), 'data-sitemap-layers', () => openLayers(dlg)));
      dlg.append(p);
    }
    dlg.append(el('div', { className: 'bc-sitemap-map' }, canvas,
      el('div', { className: 'bc-sitemap-zoom' }, button('+', 'data-sitemap-zoomin', () => zoom(1)), button('−', 'data-sitemap-zoomout', () => zoom(-1))), attrib),
      el('p', { className: 'bc-sitemap-row' }, el('label', {}, t('sitemap.lat') + ' ', latIn), el('label', {}, t('sitemap.lon') + ' ', lonIn)),
      status);
    if (!outline.walls.length && !outline.site.length) dlg.append(el('p', { className: 'bc-muted', 'data-sitemap-nooutline': '' }, t('sitemap.nooutline')));
    if (here.mapConversion) dlg.append(el('p', { className: 'bc-muted', 'data-sitemap-georef': '' }, t('sitemap.georef')));
    dlg.append(el('p', { className: 'bc-muted' }, t('sitemap.privacy')),
      el('p', { className: 'bc-lib-actions' }, ok, button(t('model.gp.cancel'), 'data-sitemap-cancel', () => dlg.close())));
    dlg.addEventListener('close', () => { ml.stopAll(); if (raf) cancelAnimationFrame(raf); try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch { /* private window */ } });
    A.root.append(dlg);
    dlg.showModal();
    redraw();
    api.pick = { view, ml, canvas, chosen: () => chosen, redraw };   // for tests
  }

  // ---------------------------------------------------------------------------------------------------- neighboring buildings
  function openNearby() {
    if (!A.ed()) { A.host.status(t('model.sitectx.nomodel'), true); return; }
    const here = P.readPlace(W());
    const dlg = frame('data-nearby-dialog', t('nearby.title'));
    const body = el('div', {});
    dlg.append(body);
    const close = button(t('model.gp.cancel'), 'data-nearby-cancel', () => dlg.close());
    let ctx = null, licence = '';
    const radius = el('input', { type: 'text', className: 'bc-input bc-num', 'data-nearby-radius': '', size: '8', value: fmtLen(150000, A.units()) });
    const unknown = el('input', { type: 'text', className: 'bc-input bc-num', 'data-nearby-height': '', size: '8', value: fmtLen(6000, A.units()) });
    const list = el('div', { className: 'bc-nearby-list', 'data-nearby-list': '' });
    const status = el('p', { className: 'bc-muted', role: 'status', 'aria-live': 'polite', 'data-nearby-status': '' });
    let ticked = new Set(), props = [];
    const height = () => { const mm = parseLen(unknown.value, A.units()); return Number.isFinite(mm) && mm > 0 ? mm / 1000 : 6; };
    const add = button(t('nearby.add'), 'data-nearby-add', () => {
      const kept = pick(props, [...ticked]);
      if (!kept.length) { status.textContent = t('nearby.err.none'); return; }
      A.commit(P.neighbourOp(kept, { origin: ctx.origin, source: licence }), { label: t('nearby.undo'), verb: t('model.verb.added') });
      dlg.close();
      A.host.status(t('nearby.done', { n: kept.length }));
    }, 'btn-plot btn-sm-cc');
    add.disabled = true;
    function draw() {
      list.replaceChildren();
      if (!ctx) return;
      const known = P.knownKeys(W());
      const away = (p) => Math.hypot(p.ring.reduce((s, q) => s + q[0], 0) / p.ring.length, p.ring.reduce((s, q) => s + q[1], 0) / p.ring.length);
      props = proposals(ctx, { defaultHeight: height() }).filter((p) => p.kind === 'building').sort((a, b) => away(a) - away(b));
      for (const p of props) {
        const there = known.has(P.footprintKey(ctx.origin, p.ring));
        const cb = el('input', { type: 'checkbox', 'data-nearby-item': p.id });
        cb.checked = ticked.has(p.id) && !there; cb.disabled = there;
        cb.addEventListener('change', () => { if (cb.checked) ticked.add(p.id); else ticked.delete(p.id); add.disabled = !ticked.size; });
        const text = t('nearby.item', { name: p.name || t('nearby.unnamed'), h: fmtLen(p.height * 1000, A.units()), d: fmtLen(Math.round(away(p)) * 1000, A.units()) })
          + (p.assumed ? ' ' + t('nearby.from.' + (p.assumed === 'levels' ? 'levels' : 'assumed')) : '') + (there ? ' ' + t('nearby.there') : '');
        list.append(el('label', { className: 'bc-nearby-item' }, cb, el('span', {}, text)));
      }
      add.disabled = !ticked.size;
    }
    unknown.addEventListener('change', draw);
    async function ask() {
      const src = source('buildings');
      if (!src || !internetOn()) { render(); return; }
      const mm = parseLen(radius.value, A.units()), r = Math.max(20, Math.min(500, Number.isFinite(mm) && mm > 0 ? mm / 1000 : 150));
      status.textContent = t('nearby.asking');
      const got = await runSource(src, { lat: here.lat, lon: here.lon, radius: r });
      if (!dlg.isConnected) return;
      if (!got.ok) { status.textContent = t('sitemap.err.fetch'); return; }
      try {
        licence = src.licence;
        ctx = buildContext({ origin: { lat: here.lat, lon: here.lon }, radius: r, items: P.buildingItems(got.result.geojson), attribution: [src.licence] });
      } catch { status.textContent = t('sitemap.err.fetch'); return; }
      ticked = new Set();
      draw();
      status.textContent = props.length ? t('nearby.found', { n: props.length }) : t('nearby.nothing');
    }
    function render() {
      body.replaceChildren();
      if (here.lat === null) {
        const p = el('p', { className: 'bc-input-err', 'data-nearby-noplace': '' }, t('nearby.noplace') + ' ');
        p.append(button(t('sitemap.open'), 'data-nearby-pick', () => { dlg.close(); openPick(); }));
        body.append(p, el('p', { className: 'bc-lib-actions' }, close));
        return;
      }
      body.append(el('p', { className: 'bc-muted' }, t('nearby.lead', { lat: deg(here.lat), lon: deg(here.lon) })));
      if (!internetOn()) {
        const p = el('p', { className: 'bc-input-err', 'data-nearby-netoff': '' }, t('sitemap.net.off') + ' ');
        p.append(button(t('sitemap.layers'), 'data-nearby-layers', () => openLayers(dlg)));
        body.append(p);
      }
      if (!source('buildings')) body.append(addonOff('buildings', render));
      const go = button(t('nearby.ask'), 'data-nearby-ask', ask);
      go.disabled = !internetOn() || !source('buildings');
      body.append(el('p', { className: 'bc-sitemap-row' }, el('label', {}, t('nearby.radius') + ' ', radius), el('label', {}, t('nearby.unknown') + ' ', unknown), go),
        status, list, el('p', { className: 'bc-muted' }, t('nearby.privacy')), el('p', { className: 'bc-muted' }, t('nearby.credit')),
        el('p', { className: 'bc-lib-actions' }, add, close));
    }
    render();
    A.root.append(dlg);
    dlg.showModal();
  }

  // ---------------------------------------------------------------------------------------------------- the Site row
  function bindRow() {
    const root = A.root;
    for (const [sel, fn] of [['[data-site-pickmap]', openPick], ['[data-site-neighbors]', openNearby]]) {
      const b = root.querySelector(sel);
      if (b && !b.dataset.bound) { b.dataset.bound = '1'; b.addEventListener('click', () => { fn(); }); }
    }
    let p = null;
    try { p = place(); } catch { p = null; }
    // the 3D view's sun stands over the site's place: told when it changes (set here, undone, redone)
    const key = p && p.lat !== null ? p.lat + ',' + p.lon : '';
    if (key !== told) { told = key; try { placeChanged(); } catch { /* the sun keeps its place */ } }
    const out = root.querySelector('[data-site-latlon]');
    if (!out) return;
    out.textContent = p && p.lat !== null ? t('sitemap.row', { lat: deg(p.lat), lon: deg(p.lon) }) : t('sitemap.row.none');
  }

  const api = { openPick, openNearby };
  A = modelUi.extend({ refresh() { bindRow(); }, toolChanged() { bindRow(); } });
  if (typeof window !== 'undefined') window.bimcraftSiteMap = api;   // for tests
  return api;
}
