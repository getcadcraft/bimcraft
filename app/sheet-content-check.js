/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-content-check.js: the drawings on your sheets checked against the model (MW.1790). No page parts and no model reading:
 * sheet-content-read.js hands in what each placed view shows, this file says what is wrong with it
 * (tools/bimcraft-test/sheet-content-check-test.mjs runs it in Node).
 *
 *   checkSteps({ sheets: [{ id, number, title, facts() → [view] }], placed: Set of view keys on any sheet })
 *       a generator that yields { done, total, findings } after each sheet and returns the findings. Stopping = not asking
 *       for the next step: what was yielded is what was checked.
 *   view = { i, key, title, marks: [{ target, guid, name, what }], openings: [{ guid, kind, label, tagged }],
 *            orphans: [{ what: 'planmark' | 'viewmark' | 'dim', ref, label }], rooms: [{ guid, name, number, auto }],
 *            hidden: [guid], hiddenFix: { level, kind } | null, ratio, own, tagFix: (guid, kind) → fix | null }
 *   finding = { id, rule, sheet, number, viewIndex, viewKey, view, about: [guid], level: 'fix' | 'note', key, params, fix | null }
 *   id is rule | sheet | view | element, so a list can keep its place.
 */
export const RULES = ['mark-unplaced', 'untagged', 'tag-orphan', 'room-unnamed', 'hidden-one', 'scale-differs'];

const finding = (ctx, rule, element, { about = [], level = 'fix', params = {}, fix = null, key = null }) => ({
  id: [rule, ctx.sheet.id, ctx.view.key, element].join('|'), rule, sheet: ctx.sheet.id, number: ctx.sheet.number || ctx.sheet.title || ctx.sheet.id,
  viewIndex: ctx.view.i, viewKey: ctx.view.key, view: ctx.view.title || ctx.view.key, about, level,
  key: 'shs.check.f.' + (key || rule), params: { view: ctx.view.title || ctx.view.key, ...params }, fix,
});

/** One rule each: (ctx { sheet, view, placed, seen: Set }) → findings. `seen` keeps one line for a thing several views show. */
export const contentRules = {
  'mark-unplaced'(ctx) {
    return (ctx.view.marks || []).filter((m) => !ctx.placed.has(m.target)).map((m) => finding(ctx, 'mark-unplaced', m.target, {
      about: m.guid ? [m.guid] : [], params: { name: m.name }, fix: { kind: 'place', target: m.target, sheet: ctx.sheet.id }, key: 'mark-unplaced.' + (m.what || 'section'),
    }));
  },
  untagged(ctx) {
    return (ctx.view.openings || []).filter((o) => !o.tagged).map((o) => finding(ctx, 'untagged', o.guid, {
      about: [o.guid], params: { name: o.label }, fix: ctx.view.tagFix ? ctx.view.tagFix(o.guid, o.kind) : null, key: 'untagged.' + o.kind,
    }));
  },
  'tag-orphan'(ctx) {
    const out = [];
    for (const o of ctx.view.orphans || []) {
      const once = o.what + ':' + o.ref;
      if (ctx.seen.has(once)) continue;
      ctx.seen.add(once);
      out.push(finding(ctx, 'tag-orphan', o.ref, { about: o.about || [], params: { name: o.label || '' }, fix: { kind: 'delete', what: o.what, ref: o.ref }, key: 'tag-orphan.' + o.what }));
    }
    return out;
  },
  'room-unnamed'(ctx) {
    const out = [];
    for (const r of ctx.view.rooms || []) {
      const noName = !String(r.name || '').trim() || !!r.auto, noNumber = !String(r.number || '').trim();
      if (!noName && !noNumber) continue;
      const which = noName && noNumber ? 'both' : noName ? 'name' : 'number';
      out.push(finding(ctx, 'room-unnamed', r.guid, { about: [r.guid], params: { name: [r.number, r.name].filter((x) => String(x || '').trim()).join(' ') }, key: 'room-unnamed.' + which }));
    }
    return out;
  },
  'hidden-one'(ctx) {
    const h = ctx.view.hidden || [];
    if (!h.length) return [];
    return [finding(ctx, 'hidden-one', 'hidden', { about: h.slice(0, 200), level: 'note', params: { n: h.length }, fix: ctx.view.hiddenFix ? { kind: 'show', ...ctx.view.hiddenFix } : null })];
  },
  'scale-differs'(ctx) {
    const { ratio, own } = ctx.view;
    if (!(ratio > 0) || !(own > 0) || Math.abs(ratio - own) < 1e-6) return [];
    return [finding(ctx, 'scale-differs', 'scale', { params: { placed: ratio, own }, fix: { kind: 'scale', sheet: ctx.sheet.id, index: ctx.view.i, ratio: own } })];
  },
};

export function* checkSteps({ sheets = [], placed = new Set() } = {}) {
  const findings = [], seen = new Set(), total = sheets.length;
  for (let n = 0; n < total; n++) {
    const sheet = sheets[n];
    for (const view of sheet.facts()) for (const rule of RULES) findings.push(...contentRules[rule]({ sheet, view, placed, seen }));
    yield { done: n + 1, total, findings };
  }
  return findings;
}

/** The whole check at once (tools and the command line). */
export function checkAll(input) {
  const g = checkSteps(input);
  let r;
  while (!(r = g.next()).done);
  return r.value;
}
