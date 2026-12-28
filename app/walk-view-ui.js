/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-view-ui.js (MW.1789): the walkthrough video's choice "Use the settings of view: (none) / <saved views>", in the shared
 * Render video dialog (its `extra` slot).
 *
 *   walkViewControl(choice, base) → {extra, settings(), display()}
 *     choice = {views() → saved views, get() → name | '', set(name)} (views-ui-bim.js walkView) | null (no control)
 *     base = this browser's render settings; settings() = the chosen view's laid over them; display() = view-exposure.js
 *     viewDisplay of the chosen view, null = none (the video as before)
 */
import { t } from './i18n.js';
import { overlaySettings } from './view-render.js';
import { pickView } from './view-render-store.js';
import { viewDisplay } from './view-exposure.js';

export function walkViewControl(choice, base) {
  const chosen = () => (choice ? choice.views().find((v) => v.name === choice.get()) || null : null);
  const settings = () => { const r = chosen()?.render; return r ? overlaySettings(base, pickView(r)) : base; };
  const display = () => viewDisplay(chosen()?.render);
  if (!choice) return { extra: undefined, settings, display };
  const set = document.createElement('fieldset'), legend = document.createElement('legend'), label = document.createElement('label');
  const select = document.createElement('select'), note = document.createElement('p');
  set.dataset.walkViewSet = '';
  legend.textContent = t('walkview.h');
  select.className = 'select-cc';
  select.dataset.walkView = '';
  select.append(new Option(t('walkview.none'), ''), ...choice.views().map((v) => new Option(v.name, v.name)));
  select.value = chosen()?.name || '';
  note.className = 'cc-render-note';
  note.setAttribute('role', 'status');
  const say = () => { const v = chosen(); note.textContent = !v ? '' : v.render ? t('walkview.uses') : t('walkview.nosettings'); };
  select.addEventListener('change', () => { choice.set(select.value); say(); });
  set.addEventListener('change', (e) => e.stopPropagation());   // not one of the dialog's own choices
  label.append(t('walkview.use'), ' ', select);
  set.append(legend, label, note);
  say();
  return { extra: { el: set, sync: () => '', block: () => false, busy: (on) => { select.disabled = on; }, audio: async () => null }, settings, display };
}
