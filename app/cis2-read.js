/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * cis2-read.js — a CIS/2 steel file (CIMsteel Integration Standards, ISO 10303 STRUCTURAL_FRAME_SCHEMA, the .stp text file) read into solids for
 * BimCraft (0.14 CVT.3 lane D). Written from the public CIS/2 LPM/6 schema names and the files themselves; the STEP text is read with the shared
 * Part 21 scanner (./ifc/step.js). Each linear structural member (ASSEMBLY_DESIGN_STRUCTURAL_MEMBER_LINEAR, tied to its ELEMENT_CURVE_SIMPLE
 * lines by ASSEMBLY_MAP) is drawn as a bar between its start and end nodes, in its section (SECTION_PROFILE name, e.g. W10x45, IPE 300,
 * HSS8x8x1/2, UB 305x165x40, L4x4x1/4, 200x100x6 RHS) as a plain I, box, angle, channel or round shape SIZED FROM THE NAME, turned by the
 * member's roll angle. One mesh element per member.
 * Not read: the old CIS/2 LPM/5 form (ELEMENT / POINT / ELT_NODE_CONNECTIVITY), connections, bolts, plates and welds, material and grade, loads
 * and analysis results, cambers, cut-backs, exact catalogue section properties.
 *   cis2ToSolids(bytes) → { solids, facts: { members, elements, nodes, unit }, issues: [{ key, n }] }
 */
import { scanStep, parseParams, parseComplex } from './ifc/step.js';
import { sweep } from './industry-geom.js';

const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
const UNITS = { FOOT: 304.8, FEET: 304.8, INCH: 25.4, METRE: 1000, METER: 1000, MILLIMETRE: 1, MILLIMETER: 1, CENTIMETRE: 10, CENTIMETER: 10 };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

const IN = 25.4;
const frac = (s) => { s = String(s).trim(); const m = /^(\d+)-(\d+)\/(\d+)$|^(\d+)\/(\d+)$/.exec(s); if (m) return m[1] ? +m[1] + m[2] / m[3] : m[4] / m[5]; return parseFloat(s); };

/** Section outline (mm; u across, v up) from a profile name; a rough shape sized from the name. */
export function sectionOf(name) {
  const s = String(name || '').trim();
  const I = (d, b, tf, tw) => [[-b / 2, -d / 2], [b / 2, -d / 2], [b / 2, -d / 2 + tf], [tw / 2, -d / 2 + tf], [tw / 2, d / 2 - tf], [b / 2, d / 2 - tf], [b / 2, d / 2], [-b / 2, d / 2], [-b / 2, d / 2 - tf], [-tw / 2, d / 2 - tf], [-tw / 2, -d / 2 + tf], [-b / 2, -d / 2 + tf]];
  const box = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  let m;
  if ((m = /^(?:W|M|S|HP)\s*(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)/.exec(s))) {   // AISC wide flange, depth in inches
    const d = +m[1] * IN, b = d * Math.min(0.9, Math.max(0.45, 1 - 0.025 * +m[1]));
    return { poly: I(d, b, Math.max(6, d * 0.07), Math.max(5, d * 0.04)), kind: 'I' };
  }
  if ((m = /^(?:HSS|TS|RHS|SHS)\s*(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)/.exec(s))) return { poly: box(+m[2] * IN, +m[1] * IN), kind: 'box' };
  if ((m = /^HSS\s*(\d+(?:\.\d+)?)\s*[xX]/.exec(s))) return { poly: box(+m[1] * IN, +m[1] * IN), kind: 'box' };
  if ((m = /^(\d+)\s*[xX]\s*(\d+)\s*[xX]\s*[\d.]+\s*(?:RHS|SHS|CHS)?$/i.exec(s)) && /RHS|SHS/i.test(s)) return { poly: box(+m[2], +m[1]), kind: 'box' };
  if ((m = /^(?:UB|UC|UKB|UKC|PFC)\s*(\d+)\s*[xX]\s*(\d+)/.exec(s))) { const d = +m[1], b = +m[2]; return { poly: I(d, b, Math.max(6, d * 0.05), Math.max(5, d * 0.03)), kind: 'I' }; }
  if ((m = /^IPE\s*(\d+)/i.exec(s))) { const d = +m[1]; return { poly: I(d, d * 0.5, d * 0.06, d * 0.04), kind: 'I' }; }
  if ((m = /^(?:HE[ABM]|HD|HP)\s*(\d+)/i.exec(s))) { const d = +m[1]; return { poly: I(d, Math.min(d, 300), d * 0.06, d * 0.035), kind: 'I' }; }
  if ((m = /^L\s*([\d.\/-]+)\s*[xX]\s*([\d.\/-]+)\s*[xX]\s*([\d.\/-]+)/.exec(s))) {
    const a = frac(m[1]) * IN, b = frac(m[2]) * IN, t = Math.max(4, frac(m[3]) * IN);
    if (a > 0 && b > 0) return { poly: [[-b / 2, -a / 2], [b / 2, -a / 2], [b / 2, -a / 2 + t], [-b / 2 + t, -a / 2 + t], [-b / 2 + t, a / 2], [-b / 2, a / 2]], kind: 'L' };
  }
  if ((m = /^(?:C|MC)\s*(\d+(?:\.\d+)?)\s*[xX]/.exec(s)) || (m = /^(?:UPN|UPE)\s*(\d+)/i.exec(s))) {
    const d = /^(?:UPN|UPE)/i.test(s) ? +m[1] : +m[1] * IN, b = d * 0.4, t = Math.max(5, d * 0.05);
    return { poly: [[-b / 2, -d / 2], [b / 2, -d / 2], [b / 2, -d / 2 + t], [-b / 2 + t, -d / 2 + t], [-b / 2 + t, d / 2 - t], [b / 2, d / 2 - t], [b / 2, d / 2], [-b / 2, d / 2], [-b / 2, -d / 2]].slice(0, 8), kind: 'C' };
  }
  if ((m = /^(?:PIPE|CHS|O)\s*(\d+(?:\.\d+)?)/i.exec(s))) { const D = /^(?:PIPE)/i.test(s) ? +m[1] * IN : +m[1]; const poly = []; for (let i = 0; i < 16; i++) poly.push([D / 2 * Math.cos(2 * Math.PI * i / 16), D / 2 * Math.sin(2 * Math.PI * i / 16)]); return { poly, kind: 'round' }; }
  return null;
}

export function cis2ToSolids(bytes) {
  let ix;
  try { ix = scanStep(bytes); } catch (e) { fail('cis2.err.step'); }
  if (!/STRUCTURAL_FRAME_SCHEMA/i.test(String(ix.schema || '') + ' ' + (ix.header ? JSON.stringify(ix.header) : ''))) {
    const head = new TextDecoder().decode(bytes.subarray(0, 4000));
    if (!/STRUCTURAL_FRAME_SCHEMA/i.test(head)) fail('cis2.err.notcis2');
  }
  const byId = new Map();
  const typeOf = (i) => ix.names[ix.types[i]];
  const need = new Set(['NODE', 'CARTESIAN_POINT', 'ELEMENT_CURVE_SIMPLE', 'ELEMENT_NODE_CONNECTIVITY', 'SECTION_PROFILE', 'ASSEMBLY_MAP', 'ASSEMBLY_DESIGN_STRUCTURAL_MEMBER_LINEAR', 'PLANE_ANGLE_MEASURE_WITH_UNIT']);
  let unitMm = 1, legacy = 0;
  for (let i = 0; i < ix.count; i++) {
    const ty = typeOf(i);
    if (ty && need.has(ty)) byId.set(ix.ids[i], { ty, p: parseParams(bytes, ix.starts[i], ix.ends[i]) });
    else if (ty === 'ELT_NODE_CONNECTIVITY' || ty === 'ELEMENT') legacy++;
    else if (ty === '') {
      try {
        const parts = parseComplex(bytes, ix.starts[i], ix.ends[i]);
        if (parts.some((q) => q.type === 'LENGTH_UNIT')) { const cd = parts.find((q) => q.type === 'CONTEXT_DEPENDENT_UNIT'); const nm = cd && cd.params && String(cd.params[0] || '').toUpperCase(); if (UNITS[nm]) unitMm = UNITS[nm]; }
      } catch (e) { /* not a unit */ }
    }
  }
  if (!byId.size) fail(legacy ? 'cis2.err.legacy' : 'cis2.err.empty');
  const ref = (v) => (v && typeof v === 'object' && v.ref !== undefined ? byId.get(v.ref) : null);
  const pointOfNode = (nodeRec) => { const pr = nodeRec && ref(nodeRec.p[1]); const c = pr && pr.p[1]; return Array.isArray(c) && c.length >= 3 ? [c[0] * unitMm, c[1] * unitMm, (c[2] || 0) * unitMm] : null; };
  // element → start / end node from the connectivity records (index 1 start, 2 end)
  const ends = new Map();
  for (const r of byId.values()) {
    if (r.ty !== 'ELEMENT_NODE_CONNECTIVITY') continue;
    const el = r.p[3] && r.p[3].ref, node = ref(r.p[2]);
    if (!el || !node) continue;
    const e = ends.get(el) || {}; e[/end/i.test(String(r.p[1] || '')) ? 'e' : 's'] = pointOfNode(node); ends.set(el, e);
  }
  const memberOf = new Map();   // element id → member record
  for (const r of byId.values()) {
    if (r.ty !== 'ASSEMBLY_MAP') continue;
    const m = ref(r.p[0]);
    if (m && m.ty === 'ASSEMBLY_DESIGN_STRUCTURAL_MEMBER_LINEAR') for (const e of r.p[1] || []) if (e && e.ref) memberOf.set(e.ref, m);
  }
  const solids = [], issues = new Map();
  const issue = (k) => issues.set(k, (issues.get(k) || 0) + 1);
  const facts = { members: 0, elements: 0, nodes: [...byId.values()].filter((r) => r.ty === 'NODE').length, unit: Object.keys(UNITS).find((k) => UNITS[k] === unitMm) || 'mm' };
  const seen = new Map();
  for (const [id, r] of byId) {
    if (r.ty !== 'ELEMENT_CURVE_SIMPLE') continue;
    const e = ends.get(id);
    if (!e || !e.s || !e.e) { issue('noends'); continue; }
    const L = Math.hypot(...sub(e.e, e.s));
    if (!(L > 0)) { issue('noends'); continue; }
    const sp = ref(r.p[5]);
    const profName = sp && (sp.p[2] && String(sp.p[2]).trim() || String(sp.p[1] || '').trim());
    let sec = profName ? sectionOf(profName) : null;
    if (!sec) { issue('profiles'); sec = { poly: [[-75, -75], [75, -75], [75, 75], [-75, 75]], kind: 'box' }; }
    const a = unit(sub(e.e, e.s));
    let up = Math.abs(a[2]) > 0.99 ? [1, 0, 0] : [0, 0, 1];
    let v = unit(sub(up, scale(a, dot(up, a))));
    let u = unit(cross(a, v));
    const ang = ref(r.p[6]); const roll = ang && ang.p[0] && typeof ang.p[0].value === 'number' ? ang.p[0].value * Math.PI / 180 : 0;
    if (roll) { const c = Math.cos(roll), s = Math.sin(roll); const u2 = add(scale(u, c), scale(v, s)), v2 = add(scale(v, c), scale(u, -s)); u = u2; v = v2; }
    const g = sweep(sec.poly, e.s, e.e, u, v);
    const m = memberOf.get(id);
    const mark = (m && String(m.p[1] || '').trim()) || String(r.p[0] || '').trim() || 'Member';
    const label = mark + (profName ? ' ' + profName : '');
    const n = (seen.get(label) || 0) + 1; seen.set(label, n);
    solids.push({ name: n > 1 ? label + ' (' + n + ')' : label, positions: g.positions, indices: g.indices });
    facts.elements++;
  }
  facts.members = new Set([...memberOf.values()]).size;
  if (!solids.length) fail('cis2.err.empty');
  return { solids, facts, issues: [...issues].map(([key, n]) => ({ key, n })) };
}
