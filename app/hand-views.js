/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hand-views.js — which line style each view of a model is drawn with (MW.69): the file's records read into effectiveHand's context.
 *   handContext(w) → { hands, callouts, templates, templateOf(key), alias(key), isCallout(key), any() }
 * A linked copy draws in its source (view-copies.js); an own copy keeps its own style; a plan takes its view template's, when the
 * template sets one; a callout with none of its own follows its parent view. bin/test-bimcraft.mjs --pens.
 */
import { readViewHands, effectiveHand } from './pens.js';
import { readCallouts, readTemplates, readPlanViews } from './views-model.js';
import { readCopies, annotationKey } from './view-copies.js';
import { readLevels } from './model-levels.js';
import { drawnHand } from './hand-lines.js';

export function handContext(w) {
  const get = (fn, none) => { try { return fn(w) || none; } catch (e) { return none; } };
  const hands = get(readViewHands, new Map()), callouts = get(readCallouts, []), templates = get(readTemplates, []), copies = get(readCopies, []);
  const planViews = get(readPlanViews, new Map()), levels = get(readLevels, []);
  const copyOf = (key) => { const m = /^callout:(.+)$/.exec(key || ''); return m ? copies.find((c) => c.id === m[1]) : null; };
  const alias = (key) => { const c = copyOf(key); return c ? annotationKey(copies, c.id) : key; };
  const templateOf = (key) => {
    const c = copyOf(key);
    if (c) return c.range?.template || '';
    const m = /^plan:(.+)$/.exec(key || ''), lv = m && levels.find((l) => l.guid === m[1]);
    return (lv && planViews.get(lv.id)?.template) || '';
  };
  const ctx = { hands, callouts, templates, templateOf, alias, isCallout: (key) => callouts.some((c) => 'callout:' + c.id === key) };
  ctx.any = () => [...hands.values(), ...templates.map((t) => t.hand)].some((h) => drawnHand(h));
  return ctx;
}
/** The style a view is drawn with, ready for the drawing code: { hand, strength, key } | null (ruled). */
export const handForView = (ctx, key) => drawnHand(effectiveHand(key, ctx));
