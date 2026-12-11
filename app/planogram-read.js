/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * planogram-read.js — a retail planogram in the "[2.141]Store / [2.142]Section / [2.143]Fixel / [2.144]Position / [2.145]Product" text format
 * (.pln: quoted CSV records whose schema is declared in the file's own first lines, a line ending in "&" continues on the next) read into
 * solids for BimCraft (0.14 CVT.3 wave 2). Written from the five sample files. Store field "Measurements" 1 = centimeters (0 = inches).
 * A Fixel is a box (X, Y = height, Z = depth, then Height, Width, Depth); a Position is Horizontal x Vertical x Depth_Facings copies of its
 * Product (Height, Width, Depth) set on its fixel: its X / Y / Z are measured from the fixel's corner, Y from the fixel's TOP.
 * Not carried over: colors (the file's color integers), UPC / names beyond the solid's name, labels, orientation or rotation of products.
 *   planogramToSolids(text) → { solids, facts: { sections, fixels, positions, products, boxes }, issues: [{ key, n }] }
 */
import { prism } from './industry-geom.js';

const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
const MAX_BOXES = 40000;

/** Quoted CSV records of one logical line → fields (numbers where unquoted). */
function fields(line) {
  const out = []; let i = 0;
  while (i < line.length) {
    if (line[i] === '"') { let j = i + 1, s = ''; while (j < line.length) { if (line[j] === '"') { if (line[j + 1] === '"') { s += '"'; j += 2; continue; } break; } s += line[j++]; } out.push(s); i = j + 1; if (line[i] === ',') i++; }
    else { let j = line.indexOf(',', i); if (j < 0) j = line.length; const t = line.slice(i, j).trim(); out.push(t === '' ? '' : Number.isFinite(+t) ? +t : t); i = j + 1; }
  }
  return out;
}

export function parsePlanogram(text) {
  const raw = String(text).replace(/^﻿/, '').split(/\r?\n/), lines = [];
  for (let i = 0; i < raw.length; i++) { let l = raw[i]; while (l.endsWith('&') && i + 1 < raw.length) l = l.slice(0, -1) + ',' + raw[++i]; if (l.trim()) lines.push(l); }
  const recs = { Store: [], Section: [], Fixel: [], Position: [], Product: [] }, schemas = {};
  for (const l of lines) {
    const m = /^"\[2\.(\d+)\]([A-Za-z]+)",/.exec(l); if (!m) continue;
    const f = fields(l);
    if (typeof f[1] === 'string' && /^\[2\.\d+\]/.test(f[1])) { schemas[m[2]] = true; continue; }   // schema line: "[2.3410]ID",1,...
    if (recs[m[2]]) recs[m[2]].push(f.slice(1));
  }
  return { recs, hasSchema: Object.keys(schemas).length > 0 };
}

/** x across, depth measured toward the viewer (the file's Z) laid on -y so the front faces the default view, z up. */
function box(solids, x0, depth0, z0, w, d, h) {
  const y1 = -depth0, y0 = -(depth0 + d);
  return prism([[x0, y0], [x0 + w, y0], [x0 + w, y1], [x0, y1]], z0, z0 + h);
}

export function planogramToSolids(text) {
  const { recs, hasSchema } = parsePlanogram(text);
  if (!hasSchema || !recs.Store.length) fail('planogram.err.notplanogram');
  const issues = new Map(), issue = (k) => issues.set(k, (issues.get(k) || 0) + 1);
  const inch = recs.Store[0][2] === 0, U = inch ? 25.4 : 10;   // file unit → mm
  const products = new Map(recs.Product.map((p) => [p[0], { upc: p[1], name: p[2], h: +p[3], w: +p[4], d: +p[5] }]));
  const fixels = new Map(), solids = [];
  const facts = { sections: recs.Section.length, fixels: 0, positions: 0, products: products.size, boxes: 0 };
  // model axes: x across, y = -depth (file Z grows toward the front), z up (file Y)
  for (const f of recs.Fixel) {
    const [id, name, X, Y, Z, H, W, D] = f;
    if (![X, Y, Z, H, W, D].every(Number.isFinite)) { issue('bad'); continue; }
    fixels.set(id, { X, Y, Z, H, W, D });
    const g = box(null, X * U, Z * U, Y * U, W * U, D * U, H * U);
    solids.push({ name: 'Fixture: ' + name, positions: g.positions, indices: g.indices });
    facts.fixels++;
  }
  for (const s of recs.Section) {
    const [id, , plano, X, Y, Z, H, W, D] = s;
    if (![X, Y, Z, H, W, D].every(Number.isFinite)) { issue('bad'); continue; }
    // the section's envelope: 4 thin posts would add noise; keep it as a floor marker
    const g = box(null, X * U, Z * U, -10, W * U, D * U, 10);
    solids.push({ name: 'Section: ' + (plano || id), positions: g.positions, indices: g.indices });
  }
  let left = MAX_BOXES;
  for (const p of recs.Position) {
    const [id, X, Y, Z, nh, nv, nd, , , , label, prod, fix] = p;
    const P = products.get(prod), F = fixels.get(fix);
    if (!P || !F || ![X, Y, Z, nh, nv, nd].every(Number.isFinite)) { issue('missing'); continue; }
    const P3 = [], I3 = [];
    for (let a = 0; a < nh && left > 0; a++) for (let b = 0; b < nv && left > 0; b++) for (let c = 0; c < nd && left > 0; c++) {
      const g = box(null, (F.X + X + a * P.w) * U, (F.Z + Z + c * P.d) * U, (F.Y + F.H + Y + b * P.h) * U, P.w * U * 0.96, P.d * U * 0.96, P.h * U * 0.96);
      const base = P3.length / 3; P3.push(...g.positions); for (const t of g.indices) I3.push(t + base);
      left--; facts.boxes++;
    }
    if (P3.length) solids.push({ name: 'Product: ' + (label || P.name), positions: P3, indices: I3 });
    facts.positions++;
  }
  if (left <= 0) issue('capped');
  if (!solids.length) fail('planogram.err.empty');
  return { solids, facts, issues: [...issues].map(([key, n]) => ({ key, n })) };
}
