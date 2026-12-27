/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sunshade-ui.js — the Sunshade part of a window's Properties (0.13 MW.113): Kind (None, Canopy, Fins, Louvres), the figures of the kind,
 * the Latitude (from the project's place, else typed and kept in the window's CadCraft_Sunshade set), Work out, and three read-outs.
 * mountSunshade(modelUi) adds an extension whose `openingProps(window, kit)` mui-props.js calls for one picked window.
 * The engine is sunshade.js; the model is model-openings.js (updateOpening with `shade`); every change is one undo step (changeOpening).
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { fmtLen, isMetric } from './model-units.js';
import { SHADE_KINDS, SHADE_DEFAULTS, cleanShade, noonSun, wallOutAzimuth, needed } from './sunshade.js';

const FIELDS = { canopy: ['projection', 'thickness', 'above', 'past'], fins: ['depth', 'thickness', 'count'], louvres: ['blade', 'spacing', 'tilt', 'standoff', 'thickness'] };

export function mountSunshade(modelUi) {
  let A = null;
  const U = () => A.units();
  const L = (mm) => fmtLen(mm, U());
  /** What the read-outs say for window o in its wall: { lat, from, sun, need, why } (lat null: no place and none typed). */
  function work(o, data) {
    const sh = o.shade, site = data.site || null;
    const lat = Number.isFinite(sh?.latitude) ? sh.latitude : site?.lat;
    if (!Number.isFinite(lat)) return { lat: null, from: null };
    const wall = data.walls.find((x) => x.id === o.wall);
    const s = { lat, lon: site?.lon ?? 0, north: site?.north };
    const sun = noonSun(s);
    const need = sh && wall ? needed(sh, o, sun, wallOutAzimuth(wall, o.face, s)) : null;
    return { lat, from: Number.isFinite(sh?.latitude) ? 'typed' : 'site', sun, need };
  }
  const ext = {
    openingProps(o, kit) {
      const F = kit.len || L;   // 0.13 MU.3: the window's own units
      if (o.kind !== 'window' || o.library) return;
      const data = A.S.data, sh = o.shade, { rows, field, select, button } = kit;
      const run = (shade) => kit.run({ shade });
      const textInput = (value, attr, onVal, valid) => {
        const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 7, value: String(value), [attr]: '' });
        i.addEventListener('change', () => { const v = Number(String(i.value).replace(',', '.')); if (i.value.trim() === '' || !valid(v)) { A.host.status(t('model.err.length'), true); i.value = i.defaultValue; return; } onVal(v); });
        i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } });
        return i;
      };
      rows.push(el('dt', { className: 'bc-mp-wide bc-mp-head', 'data-mp-shade-head': '' }, t('shade.title')), el('dd', { className: 'bc-mp-wide' }, ''));
      field(t('shade.kind'), select([['none', t('shade.kind.none')], ...SHADE_KINDS.map((k) => [k, t('shade.kind.' + k)])], sh ? sh.kind : 'none', 'data-mp-shade-kind', (v) => {
        if (v === 'none') run(null);
        else run({ ...(v === sh?.kind ? sh : { kind: v }), ...(Number.isFinite(sh?.latitude) ? { latitude: sh.latitude } : {}) });
      }));
      if (!sh) return;
      const imperial = !isMetric(U());
      const d = SHADE_DEFAULTS(imperial)[sh.kind];
      for (const f of FIELDS[sh.kind]) {
        const label = t('shade.f.' + f);
        if (f === 'count') field(label, textInput(sh.count, 'data-mp-shade-count', (v) => run({ ...sh, count: Math.round(v) }), (v) => Number.isFinite(v) && v >= 2 && v <= 50));
        else if (f === 'tilt') field(label, textInput(sh.tilt, 'data-mp-shade-tilt', (v) => run({ ...sh, tilt: v }), (v) => Number.isFinite(v) && v >= 0 && v <= 60));
        else field(label, kit.lenInput(sh[f] ?? d[f], 'data-mp-shade-' + f, (mm) => run({ ...sh, [f]: mm }), { min: 1 }));
      }
      const w = work(o, data);
      const site = data.site;
      field(t('shade.lat'), textInput(Number.isFinite(sh.latitude) ? sh.latitude : (site ? Math.round(site.lat * 100) / 100 : ''), 'data-mp-shade-lat', (v) => run({ ...sh, latitude: v }), (v) => Number.isFinite(v) && Math.abs(v) <= 90),
        el('span', { className: 'bc-sub' }, ' ' + (site && !Number.isFinite(sh.latitude) ? t('shade.lat.site') : Number.isFinite(sh.latitude) ? t('shade.lat.typed') : t('shade.lat.none'))));
      const say = (key, extra) => rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-shade-out': key }, extra));
      const note = (key, txt) => say(key, txt);
      if (w.lat === null) note('nolat', t('shade.r.nolat'));
      else {
        const june = w.sun.month === 6;
        note('sun', t('shade.r.sun', { day: t(june ? 'shade.day.june' : 'shade.day.dec'), alt: (Math.round(w.sun.altitude * 10) / 10).toFixed(1) }));
        const n = w.need;
        if (n?.why === 'not-lit') note('notlit', t('shade.r.notlit', { day: t(june ? 'shade.day.june' : 'shade.day.dec') }));
        else if (n?.why === 'fins') note('fins', t('shade.r.fins'));
        else if (n && n.fill !== undefined) {
          note('need', t('shade.r.need', { v: F(n.fill) }));
          note('shaded', t('shade.r.shaded', { v: n.reaches ? t('shade.yes') : t('shade.no') }));
        }
        if (n?.why === 'ok' || n?.why === 'fins') {
          const gate = sh.kind === 'fins';
          if (!gate) field('', button(t('shade.work'), 'data-mp-shade-work', () => {
            const key = sh.kind === 'canopy' ? 'projection' : 'blade';
            run({ ...sh, [key]: n.fill });
          }));
        }
      }
      rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-shade-note': '' }, t('shade.note')));
    },
  };
  A = modelUi.extend(ext);
  return { ext };
}
