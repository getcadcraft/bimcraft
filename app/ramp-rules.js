/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ramp-rules.js — the rule sets a ramp is checked against, and the two ramp kinds (0.14 MW.344). No DOM, no model: pure data and
 * checks, run in Node by bin/test-bimcraft.mjs --draw06 --only mw344.
 *
 * Every figure is a PLANNING VALUE to check against the code that applies where you build: the published standards differ by
 * edition, region and use, and these are our reading of their summaries. The source of each set is worded in the lang file, `sourceKey`.
 * This is data, kept as a plain module beside the ramp code (a JSON file would need a fetch in the browser; Node and the app
 * both import this one the same way).
 *
 * A rule set: { slope (run per 1 of rise: 12 = 1:12, the steepest allowed), flightRise (mm, the greatest rise of one flight),
 *   landing (mm, the least landing length), width (mm, the least clear width), handrailRise (mm: handrails when the rise is over
 *   this), handrailLength (mm: or when the ramp is longer than this; 0 = not by length), edge (mm, edge protection height) }.
 * "Your own" is edited by the person and kept in the model on each ramp that uses it (CadCraft_Ramp, Own*).
 *
 * Kinds (presets of the one ramp element; IFC keeps IfcRamp with the kind in ObjectType):
 *   '' (none)      a ramp made before kinds: checked for its slope against the first set, its parts unchanged
 *   'wheelchair'   starts at 1:12, landings, clear width from the rule set, handrails both sides when the rule set asks for them, edge kerb
 *   'driveway'     starts at 1:8, one run with an easing at each end at half the slope, no handrails, checked only against the
 *                  steepest slope typed with the kind (`driveMax`, run per rise)
 *
 *   RULE_SETS · OWN_START · KINDS · DRIVE_START · ruleSetOf(id) · rulesFor(spec) → values · isKind(k)
 *   handrailsNeeded(values, rise, run) → boolean
 *   rampChecks(spec, layout, rise) → [{ rule, measured, allowed, unit: 'ratio' | 'mm', ok }]  (all of them; `failed` filters)
 *   failedChecks(…) → only the broken ones · rampVerdict(…) → { ok, rules: all, failed }
 */
const IN = 25.4;

export const RULE_SETS = [
  {
    id: 'us', nameKey: 'model.ramp.rules.us',
    values: { slope: 12, flightRise: 30 * IN, landing: 60 * IN, width: 36 * IN, handrailRise: 6 * IN, handrailLength: 0, edge: 2 * IN },
    sourceKey: 'model.ramp.rules.source.us',
  },
  {
    id: 'intl', nameKey: 'model.ramp.rules.intl',
    values: { slope: 12, flightRise: 500, landing: 1200, width: 1000, handrailRise: 150, handrailLength: 0, edge: 100 },
    sourceKey: 'model.ramp.rules.source.intl',
  },
  {
    id: 'own', nameKey: 'model.ramp.rules.own', own: true,
    values: { slope: 12, flightRise: 30 * IN, landing: 60 * IN, width: 36 * IN, handrailRise: 6 * IN, handrailLength: 0, edge: 2 * IN },
    sourceKey: 'model.ramp.rules.source.own',
  },
];
/** The values "Your own" starts from (a copy: the first set). */
export const OWN_START = { ...RULE_SETS[0].values };
export const KINDS = ['wheelchair', 'driveway'];
export const DRIVE_START = { slope: 8, driveMax: 8, easing: 1000 };   // run per rise; easing length at each end, mm

export const isKind = (k) => KINDS.includes(k);
export const ruleSetOf = (id) => RULE_SETS.find((s) => s.id === id) || RULE_SETS[0];
export const RULE_FIELDS = ['slope', 'flightRise', 'landing', 'width', 'handrailRise', 'handrailLength', 'edge'];

/** The values a ramp is checked against: its own set (spec.own) for "own", else the named set; the first set when none is named. */
export function rulesFor(spec) {
  const id = spec?.ruleSet || 'us';
  if (id === 'own') {
    const o = { ...OWN_START }, src = spec.own || {};
    for (const k of RULE_FIELDS) if (Number.isFinite(Number(src[k])) && src[k] !== null && src[k] !== '') o[k] = Number(src[k]);
    return o;
  }
  return { ...ruleSetOf(id).values };
}

export const handrailsNeeded = (v, rise, run) => rise > v.handrailRise + 1e-9 || (v.handrailLength > 0 && run > v.handrailLength + 1e-9);

const E = 1e-6;
/**
 * Each rule of the ramp's rule set measured against the layout (rampLayout's result) and the total rise.
 * Slope is run per rise: a smaller number is steeper, so "ok" means measured >= allowed.
 */
export function rampChecks(spec, L, rise) {
  const out = [];
  if (!L || L.error || L.curve) return out;
  const kind = isKind(spec.kind) ? spec.kind : '';
  if (kind === 'driveway') {
    const lim = Number(spec.driveMax) > 0 ? Number(spec.driveMax) : DRIVE_START.driveMax;
    out.push({ rule: 'slope', measured: L.slope, allowed: lim, unit: 'ratio', ok: L.slope >= lim - E });
    return out;
  }
  const v = rulesFor(spec);
  out.push({ rule: 'slope', measured: L.slope, allowed: v.slope, unit: 'ratio', ok: L.slope >= v.slope - E });
  if (kind !== 'wheelchair') return out;   // a ramp made before kinds: its slope only, as before
  const flights = L.pieces.filter((p) => p.kind === 'flight'), lands = L.pieces.filter((p) => p.kind === 'landing');
  const tall = Math.max(0, ...flights.map((p) => p.z1 - p.z0));
  out.push({ rule: 'flight_rise', measured: tall, allowed: v.flightRise, unit: 'mm', ok: tall <= v.flightRise + 0.5 });
  if (lands.length) { const sh = Math.min(...lands.map((p) => p.s1 - p.s0)); out.push({ rule: 'landing', measured: sh, allowed: v.landing, unit: 'mm', ok: sh >= v.landing - 0.5 }); }
  out.push({ rule: 'width', measured: spec.width, allowed: v.width, unit: 'mm', ok: spec.width >= v.width - 0.5 });
  return out;
}
export const failedChecks = (spec, L, rise) => rampChecks(spec, L, rise).filter((c) => !c.ok);
export function rampVerdict(spec, L, rise) { const rules = rampChecks(spec, L, rise); return { ok: rules.every((c) => c.ok), rules, failed: rules.filter((c) => !c.ok) }; }
