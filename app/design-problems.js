/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-problems.js — the Design checks findings (design-checks-ui.js, with the add-ons' own) as entries for the top bar's Problems flag (0.12 DOME.23).
 * Host-free and DOM-free: bin/test-bimcraft.mjs --design.
 *
 * They are their own group there ("Design checks"), counted beside the flag's number and never added to the errors, warnings or notes: the shell lists
 * every source whose id ends in `.designchecks` apart (assets/js/app-problems.js). They are not Model checks and not the Clash check.
 *
 *   DESIGN_SOURCE_ID                           'bimcraft.designchecks'
 *   designProblems(findings, { t, label(guid) → name }) → [problem]   findings = [{ id, level ('act' | 'look' | 'ok'), title, why, figures?, guids?, fix?: { label } }]
 *     0.14 MW.595: the entry's text ends with what the finding rests on (basis.text, or "basis not given"). 'ok' findings are left out. The id is the finding's own (kind + the element's id), so it stays the same between runs and languages.
 *     severity is always 'note': the group is separate, and the finding's own level is said in its words ("Act on" / "Look at").
 */
export const DESIGN_SOURCE_ID = 'bimcraft.designchecks';

export function designProblems(findings, { t = (k) => k, label = () => '' } = {}) {
  const out = [], seen = new Set();
  for (const f of findings || []) {
    if (!f || f.level === 'ok' || !f.id || seen.has(f.id)) continue;
    seen.add(f.id);
    const guids = [...new Set((f.guids || []).filter(Boolean))].slice(0, 50);
    const figures = (f.figures || []).length ? ' ' + f.figures.join('; ') + '.' : '';
    out.push({
      id: f.id, code: 'design.' + String(f.id).split(':')[0].split('.')[0].slice(0, 40), severity: 'note',
      text: t('dc.level.' + (f.level === 'act' ? 'act' : 'look')) + ': ' + f.title + '. ' + (f.why || '') + figures + ' ' + (f.basis && f.basis.text ? f.basis.text : t('dc.basis.none')) + '.',
      about: guids.map((g) => { const l = label(g); return l ? { kind: 'element', id: g, label: String(l) } : { kind: 'element', id: g }; }),
      ...(f.fix ? { fixes: [{ id: 'fix', action: 'run', text: String(f.fix.label || '') }] } : {}),
    });
  }
  return out;
}
