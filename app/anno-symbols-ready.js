/* SPDX-License-Identifier: Apache-2.0 */
/**
 * anno-symbols-ready.js — ready plan symbols for structural plans, drawn here from general drafting practice. No DOM:
 * bin/test-bimcraft.mjs --annosymbols runs it in Node. Each one becomes an ordinary 'annotation_symbol' family of the project, so it
 * is placed, turned, scaled and edited (family editor, Plan symbol tab) like a symbol the person drew.
 *
 * Sizes are PAPER millimetres round the origin. A symbol whose words differ from placement to placement has the instance text
 * parameter SYMBOL_TEXT ({Text} in its text part): its default is here, what one placed symbol says is kept with the annotation.
 * The family key is fixed per symbol, so it is recognized after a rename and is not added twice.
 *
 *   READY_SETS → [{ key, titleKey, symbols: [{ key, nameKey, textKey?, recipe }] }]
 *   readyRecipe(symbol, t) → family recipe with its name and default text in the person's language (t = key → words)
 *   readyPresent(w) → Set of family keys in the project
 *   addReady(keys, t) → op: the chosen symbols not yet in the project, in one undo step; result.added = how many
 */
import { op } from './model-ops.js';
import { familyIndex } from './family-model.js';
import { importRecipeInto } from './family-ops.js';
import { SYMBOL_TEXT } from './anno-symbols.js';

/* i18n-ignore-start: shapes and field codes (code, not words) */
const line = (id, x0, y0, x1, y1) => ({ id, kind: 'line', x0: String(x0), y0: String(y0), x1: String(x1), y1: String(y1) });
const poly = (id, pts, closed, fill = 'none') => ({ id, kind: 'poly', pts: pts.map((p) => p.map(String)), closed, fill });
const circle = (id, cx, cy, r, fill = 'none') => ({ id, kind: 'circle', cx: String(cx), cy: String(cy), r: String(r), fill });
const words = (id, x, y, h) => ({ id, kind: 'text', x: String(x), y: String(y), h: String(h), text: '{' + SYMBOL_TEXT + '}' });
/** A shaft along x with a filled half arrowhead at each end: up at the right, down at the left. */
const spanAlongX = [line('shaft', -12, 0, 12, 0), poly('head1', [[12, 0], [8.5, 0], [8.5, 1.6]], true, 'solid'), poly('head2', [[-12, 0], [-8.5, 0], [-8.5, -1.6]], true, 'solid')];
const spanAlongY = [line('shaft2', 0, -12, 0, 12), poly('head3', [[0, 12], [0, 8.5], [-1.6, 8.5]], true, 'solid'), poly('head4', [[0, -12], [0, -8.5], [1.6, -8.5]], true, 'solid')];

const symbol = (id, parts, textKey = null) => ({ key: 'ready-str-' + id, nameKey: 'annos.ready.' + id, textKey,
  recipe: { format: 'cadcraft-family', version: 1, key: 'ready-str-' + id, name: id, kind: 'generic', host: 'none', base: '', category: 'annotation_symbol',
    params: textKey ? [{ key: SYMBOL_TEXT, kind: 'text', value: id, instance: true }] : [], solids: [], booleans: [], symbol: { mode: 'symbol', parts } } });

export const READY_SETS = [{ key: 'structural', titleKey: 'annos.ready.set.structural', symbols: [
  symbol('one-way', spanAlongX),
  symbol('two-way', [...spanAlongX, ...spanAlongY]),
  symbol('deck-tag', [...spanAlongX, words('words', 0, 4, 3)], 'annos.ready.text.deck'),
  symbol('area-reinf', [
    poly('bar', [[-7, 2.5], [-10, 2.5], [-10, 0], [10, 0], [10, 2.5], [7, 2.5]], false),
    line('extent', 0, -9, 0, 9), circle('dot1', 0, 9, 0.9, 'solid'), circle('dot2', 0, -9, 0.9, 'solid')]),
  symbol('bar-mark', [circle('ring', 0, 0, 5), words('words', 0, 0, 3), poly('leader', [[-3.54, -3.54], [-7, -7], [-12, -7]], false)], 'annos.ready.text.bar'),
  symbol('top-layer', [poly('mark', [[-3, -2.6], [3, -2.6], [0, 2.6]], true, 'solid'), words('words', 6, 0, 3.5)], 'annos.ready.text.top'),
  symbol('bottom-layer', [poly('mark', [[-3, 2.6], [3, 2.6], [0, -2.6]], true, 'solid'), words('words', 6, 0, 3.5)], 'annos.ready.text.bottom'),
] }];
/* i18n-ignore-end */

const all = () => READY_SETS.flatMap((s) => s.symbols);

export function readyRecipe(sym, t) {
  const r = JSON.parse(JSON.stringify(sym.recipe));
  r.name = t(sym.nameKey);
  if (sym.textKey) r.params[0].value = t(sym.textKey);
  return r;
}
export function readyPresent(w) {
  const groups = familyIndex(w).groups;
  return new Set(all().map((s) => s.key).filter((k) => groups.has(k)));
}
export function addReady(keys, t) {
  const chosen = all().filter((s) => keys.includes(s.key));
  return op((w) => {
    let added = 0;
    for (const s of chosen) {
      if (familyIndex(w).groups.has(s.key)) continue;
      importRecipeInto(w, readyRecipe(s, t));
      added++;
    }
    return { id: null, ids: [], added };
  });
}
