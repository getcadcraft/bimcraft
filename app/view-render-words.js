/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English strings of the render settings kept with a saved view (MW.1621), kept here until the translation
   run copies them into lang/en.json; other languages fall back to this English. Read through VW(), which lets t() win when it knows the key. */
import { t, has } from './i18n.js';

export const STRINGS = {
  // Translator: tick box beside "Save view": the new view also remembers exposure, white balance, tone, sun, sky, lens and shadows.
  'views.render.keep': 'Keep render settings',
  // Translator: {name} is a saved view.
  'views.render.saved': 'Saved the render settings in the view {name}.',
  'views.render.cleared': 'The view {name} no longer keeps render settings.',
};
export function VW(key, vars) {
  if (has(key)) return t(key, vars);
  return (STRINGS[key] || key).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
}
