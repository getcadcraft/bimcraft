/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors, QIF names and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * qif-read.js — a QIF document (Quality Information Framework, ANSI / DMSC QIF 2 and 3, the .qif / .QIF XML file) read for BimCraft
 * (0.14 CVT.3 lane D). Written from the public QIF XML schema names and the sample files at github.com/QualityInformationFramework/qif-community
 * (Boost licence). Two things come out:
 *   - a LISTING of the characteristics: each *CharacteristicDefinition / *Nominal / *Item / *Measurement joined by id into a row
 *     (name, kind, nominal, tolerance, measured, pass / fail), so PMI-only files (nominals + tolerances) and results files (measured values) both list;
 *   - solids for the feature nominals that have a place in space: cylinders (axis + diameter), planes (location + normal), points, circles,
 *     spheres and lines, as small primitives named by the feature.
 * Not read: the part's B-rep faces and PMI annotation layout (display plane, text), measurement plans and resources, statistics, units other
 * than millimeters (a LinearUnit with a meter / inch conversion factor is applied), datum reference frame detail, uncertainty.
 *   qifToModel(text) → { rows: [{ name, kind, nominal, tolerance, measured, status }], solids, facts: { characteristics, measured, features, pass, fail, version }, issues }
 */
import { parseXml } from './interop/xml.js';
import { prism } from './industry-geom.js';

const local = (t) => String(t).replace(/^[^:]+:/, '');
const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
const kids = (n, t) => n.children.filter((c) => local(c.tag) === t);
const first = (n, t) => kids(n, t)[0] || null;
const text = (n, t) => { const c = n && first(n, t); return c ? c.text.trim() : ''; };
const nums = (s) => String(s || '').trim().split(/\s+/).map(Number).filter((x) => Number.isFinite(x));
const fmt = (v) => (Number.isFinite(+v) ? String(+(+v).toFixed(5)) : String(v || ''));
const KIND = (tag) => local(tag).replace(/Characteristic(Definition|Nominal|Item|Measurement)$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');

export function qifToModel(xml) {
  let root;
  try { root = parseXml(xml); } catch (e) { fail('qif.err.xml', { why: e && e.message }); }
  if (local(root.tag) !== 'QIFDocument') fail('qif.err.root');
  const byId = new Map();
  const index = (n) => { if (n.attrs.id !== undefined) byId.set(n.attrs.id, n); for (const c of n.children) index(c); };
  index(root);
  let k = 1;
  const lu = (function find(n) { if (local(n.tag) === 'LinearUnit') return n; for (const c of n.children) { const r = find(c); if (r) return r; } return null; })(root);
  if (lu) { const f = parseFloat(text(lu, 'UnitConversion') && text(first(lu, 'UnitConversion'), 'Factor')); const nm = (text(lu, 'SIUnitName') + text(lu, 'UnitName')).toLowerCase(); if (Number.isFinite(f) && f > 0) k = f * (/meter|metre/.test(nm) ? 1000 : 1) / (/meter|metre/.test(nm) ? 1 : 1); else if (/meter|metre/.test(nm)) k = 1000; else if (/inch/.test(nm)) k = 25.4; }
  if (k !== 1 && !(k > 0)) k = 1;

  const ofKind = (suffix) => [...byId.values()].filter((n) => local(n.tag).endsWith(suffix));
  const defs = ofKind('CharacteristicDefinition'), noms = ofKind('CharacteristicNominal'), items = ofKind('CharacteristicItem'), meas = ofKind('CharacteristicMeasurement');
  const idOf = (n, tag) => { const c = n && first(n, tag); return c ? c.text.trim() || text(c, 'Id') : ''; };
  const nomOfDef = new Map(), itemsOfNom = new Map(), measOfItem = new Map();
  for (const n of noms) { const d = idOf(n, 'CharacteristicDefinitionId'); if (d) (nomOfDef.get(d) || nomOfDef.set(d, []).get(d)).push(n); }
  for (const i of items) { const nm = idOf(i, 'CharacteristicNominalId'); if (nm) (itemsOfNom.get(nm) || itemsOfNom.set(nm, []).get(nm)).push(i); }
  for (const m of meas) { const i = idOf(m, 'CharacteristicItemId'); if (i) (measOfItem.get(i) || measOfItem.set(i, []).get(i)).push(m); }
  const tolOf = (d) => {
    const t = first(d, 'Tolerance');
    if (t) { const mx = text(t, 'MaxValue'), mn = text(t, 'MinValue'); if (mx || mn) return (mn ? fmt(mn) : '') + ' / +' + (mx ? fmt(mx) : ''); }
    const tv = text(d, 'ToleranceValue'); if (tv) return '± ' + fmt(tv);
    const z = text(d, 'MaxValue'); return z ? '≤ ' + fmt(z) : '';
  };
  const rows = [];
  let pass = 0, fail_ = 0, measured = 0;
  const nameOf = (n) => text(n, 'Name') || text(n, 'Designator') || text(n, 'CharacteristicDesignator') || '';
  for (const d of defs) {
    const kind = KIND(d.tag);
    const nl = nomOfDef.get(d.attrs.id) || [];
    const tol = tolOf(d);
    const dname = nameOf(d);
    const emit = (nm, it, ms) => {
      const status = ms.length ? ms.map((m) => text(first(m, 'Status') || m, 'CharacteristicStatusEnum')).filter(Boolean).join(', ') : '';
      const value = ms.map((m) => text(m, 'Value')).filter(Boolean).map(fmt).join(', ');
      if (value) measured++;
      if (/PASS/i.test(status)) pass++; else if (/FAIL/i.test(status)) fail_++;
      rows.push({ name: (it && nameOf(it)) || (nm && nameOf(nm)) || dname || kind, kind, nominal: nm ? fmt(text(nm, 'TargetValue')) : '', tolerance: tol, measured: value, status });
    };
    if (!nl.length) { emit(null, null, []); continue; }
    for (const nm of nl) {
      const its = itemsOfNom.get(nm.attrs.id) || [];
      if (!its.length) emit(nm, null, []);
      else for (const it of its) emit(nm, it, measOfItem.get(it.attrs.id) || []);
    }
  }
  // feature nominals with a place in space
  const solids = [];
  const defOfFeature = (f) => byId.get(idOf(f, 'FeatureDefinitionId'));
  let features = 0;
  const NAMEFEAT = (f) => text(f, 'FeatureName') || (defOfFeature(f) && text(defOfFeature(f), 'FeatureName')) || KIND2(f.tag) + ' ' + f.attrs.id;
  const KIND2 = (t) => local(t).replace(/FeatureNominal$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
  for (const f of ofKind('FeatureNominal')) {
    const t = local(f.tag).replace(/FeatureNominal$/, '');
    const def = defOfFeature(f);
    const diam = parseFloat(text(f, 'Diameter')) || parseFloat(text(def, 'Diameter')) || parseFloat(text(def, 'NominalDiameter')) || 0;
    const ax = first(f, 'Axis');
    const loc = nums(text(f, 'Location') || text(f, 'Center') || (ax && text(ax, 'AxisPoint')));
    const dir = nums(text(f, 'Normal') || (ax && text(ax, 'Direction')) || text(f, 'Direction'));
    if (loc.length < 3) continue;
    const c = [loc[0] * k, loc[1] * k, loc[2] * k];
    const d = dir.length >= 3 ? dir : [0, 0, 1];
    const L = Math.hypot(d[0], d[1], d[2]) || 1, a = [d[0] / L, d[1] / L, d[2] / L];
    // a frame (u, v) across the axis
    const pick = Math.abs(a[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const u0 = [a[1] * pick[2] - a[2] * pick[1], a[2] * pick[0] - a[0] * pick[2], a[0] * pick[1] - a[1] * pick[0]]; const ul = Math.hypot(...u0) || 1; const u = u0.map((x) => x / ul);
    const v = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
    let poly = null, len = 0;
    if (/^(Cylinder|Circle|Cone|Sphere)$/.test(t)) {
      const r = (diam || 10) / 2 * k; const n = 16; poly = [];
      for (let i = 0; i < n; i++) { const an = 2 * Math.PI * i / n; poly.push([r * Math.cos(an), r * Math.sin(an)]); }
      len = t === 'Circle' ? Math.max(0.5 * k, r * 0.05) : t === 'Sphere' ? r * 2 : (parseFloat(text(f, 'Length')) || parseFloat(text(def, 'Length')) || (diam || 10) * 2) * k;
    } else if (/^(Plane|OppositeParallelPlanes|OppositeAngledPlanes)$/.test(t)) { const h = 15 * k; poly = [[-h, -h], [h, -h], [h, h], [-h, h]]; len = 0.2 * k; }
    else if (/^Point$/.test(t)) { const h = 1.5 * k; poly = [[-h, -h], [h, -h], [h, h], [-h, h]]; len = 3 * k; }
    else if (/^Line$/.test(t)) { const h = 0.5 * k; poly = [[-h, -h], [h, -h], [h, h], [-h, h]]; len = 30 * k; }
    if (!poly) continue;
    const half = len / 2, p0 = [c[0] - a[0] * half, c[1] - a[1] * half, c[2] - a[2] * half], p1 = [c[0] + a[0] * half, c[1] + a[1] * half, c[2] + a[2] * half];
    const pos = [];
    for (const e of [p0, p1]) for (const [x, y] of poly) pos.push(e[0] + u[0] * x + v[0] * y, e[1] + u[1] * x + v[1] * y, e[2] + u[2] * x + v[2] * y);
    // reuse prism's capping by building it on a flat polygon then mapping: simple fan caps (convex shapes)
    const n = poly.length, ind = [];
    for (let i = 1; i + 1 < n; i++) { ind.push(0, i + 1, i, n, n + i, n + i + 1); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; ind.push(i, j, n + j, i, n + j, n + i); }
    solids.push({ name: NAMEFEAT(f), positions: pos, indices: ind });
    features++;
  }
  if (!rows.length && !solids.length) fail('qif.err.empty');
  return { rows, solids, facts: { characteristics: rows.length, measured, features, pass, fail: fail_, version: root.attrs.versionQIF || '' }, issues: [] };
}
