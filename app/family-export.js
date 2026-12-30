/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-export.js (MW.1622): one size of a family saved on its own as GLB or STEP. No DOM: the family's card, the assistant tools
 * (window and headless) and `cadcraft convert` call the same code.
 *
 * The size is built the way the model builds it: a small scratch model (family-ifc.js familyScratch) places it (a door or window in a
 * wall, anything else on the floor), cc-ifc meshes it, and only the family's own element is kept, in the family's own frame
 * (mm, x east, y north, z up; a window stands on z = 0, not at its sill). Colours come from the model the family is in.
 *
 *   await familySizeBodies(scratch, { file, values, colorOf }) → { bodies: [{ name, color, colorName, glass, pos, nor }], triangles, size }
 *   await familyGlb(bodies, title) → bytes   (metres, Y up; one node; parts by colour)
 *   familyStep(bodies, title, date) → bytes  (millimetres, Z up, AP214; a closed body per solid, flat faces)
 *   await exportFromModel(scratch, w, { family, size, sizeGuid, format }) · await exportFromFile(scratch, doc, { family, size, format })
 *     → { bytes, triangles, family, size, sizeChosen, box, fileName, bodies }
 */
import { readFamilies, familyFile } from './family-ops.js';
import { readFamily, evaluateFamily, sizeValues, instanceValues, projectMaterial, STYLES } from './family-model.js';
import { starterRecipe, STARTER_KEYS } from './family-starters.js';
import { readMaterials } from './project-materials.js';
import { isPaperCategory, categoryKeyOf } from './family-categories.js';
import { sceneGlb } from './glb-bim.js';
import { shellsOf, facetedStep } from './convert/faceted.js';
import { FXW } from './family-export-words.js';
import { t } from './i18n.js';

export const FORMATS = ['glb', 'step'];
const fail = (key, fill = {}) => Object.assign(new Error(FXW(key, fill)), { key, fill });
const listed = (names) => names.map((n) => '"' + n + '"').join(', ');
const hexOf = (rgb) => '#' + rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');

/** A safe file name for a family size. */
export const exportFileName = (family, size, format) => (String(family) + ' ' + String(size)).replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) + '.' + format;

/** The colour of a project material in a model (`w`), or of a starter material when there is no model. */
export function colorSource(w) {
  if (w) return (id) => projectMaterial(w, id);
  const map = new Map(readMaterials(null).map((m) => [m.id, m]));
  return (id) => { const m = map.get(id); return m && /^#[0-9a-f]{6}$/i.test(m.color || '') ? { name: m.name || m.id, color: m.color.toLowerCase() } : null; };
}

// one scratch engine holds one model at a time: the sizes are built one after another
const queues = new WeakMap();
const inTurn = (key, fn) => { const next = (queues.get(key) || Promise.resolve()).then(fn, fn); queues.set(key, next.catch(() => {})); return next; };

/** `file`: the family as familyFile() gives it (recipe, `uses` = the families it holds). */
export function familySizeBodies(scratch, args) { return inTurn(scratch, () => build(scratch, args)); }

async function build(scratch, { file, values = {}, colorOf = colorSource(null) }) {
  const read = readFamily(file);
  if (!read.ok) throw fail('fam.export.build', { family: String(file?.name || ''), why: t(read.errors[0].key, read.errors[0].fill) });
  const fam = read.family, family = fam.name;
  const deps = Array.isArray(file.uses) ? file.uses : [];
  const sv = { ...sizeValues(fam, values), ...instanceValues(fam, values) };   // MW.1722: a check builds with the element's own values too
  if (fam.script) {   // a script family is built at these values first
    const { ensureBuilt } = await import('./family-script-run.js');
    const r = await ensureBuilt(fam, sv);
    if (!r.ok) throw fail('fam.export.build', { family, why: t(r.error.key, r.error.fill) });
  }
  const resolve = (k) => { const d = deps.find((u) => u.key === k); if (d) { const q = readFamily(d); return q.ok ? q.family : null; } return starterRecipe(k); };
  const ev = evaluateFamily(fam, sv, { resolve, detail: 'auto', ...(fam.host === 'wall' ? { wallThickness: 184 } : {}) });
  if (!ev.ok) throw fail('fam.export.build', { family, why: t(ev.error.key, ev.error.fill) });
  if (!ev.roots.length) throw fail('fam.export.empty', { family });
  const cuts = ev.roots.some((n) => n.kind === 'bool');

  const r = await scratch.preview(fam, values, { deps });
  if (r.error) throw fail('fam.export.build', { family, why: t(r.error.key, r.error.fill) });
  const api = r.api, mid = r.model.modelID;
  if (cuts && !api.booleans) throw fail('fam.export.cut', { family });
  const C = api.GetCoordinationMatrix(mid), sill = fam.host === 'wall' && fam.kind === 'window' ? 900 : 0;
  const pieces = [];
  const ifc = api.file(mid);
  api.StreamAllMeshes(mid, (fm) => {
    const cls = String(ifc.type(fm.expressID) || '').toUpperCase();
    if (fam.host === 'wall' && /^IFCWALL/.test(cls)) return;   // the wall it sits in is not part of the family
    if (/^IFC(OPENINGELEMENT|SPACE)/.test(cls)) return;
    for (let k = 0; k < fm.geometries.size(); k++) {
      const pg = fm.geometries.get(k), g = api.GetGeometry(mid, pg.geometryExpressID);
      const V = g.GetVertexData(), I = g.GetIndexData(), m = pg.flatTransformation;
      const pos = new Float64Array(I.length * 3), nor = new Float32Array(I.length * 3);
      for (let i = 0; i < I.length; i++) {
        const v = I[i] * 6, x = V[v], y = V[v + 1], z = V[v + 2], nx = V[v + 3], ny = V[v + 4], nz = V[v + 5];
        const at = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
        const dn = [m[0] * nx + m[4] * ny + m[8] * nz, m[1] * nx + m[5] * ny + m[9] * nz, m[2] * nx + m[6] * ny + m[10] * nz];
        const l = Math.hypot(...dn) || 1;
        // the scene is y up and moved to the model's middle: back to the file's own frame in mm
        pos[i * 3] = (at[0] - C[12]) * 1000; pos[i * 3 + 1] = -(at[2] - C[14]) * 1000; pos[i * 3 + 2] = (at[1] - C[13]) * 1000 - sill;
        nor[i * 3] = dn[0] / l; nor[i * 3 + 1] = -dn[2] / l; nor[i * 3 + 2] = dn[1] / l;
      }
      pieces.push({ pos, nor });
    }
  });
  const notes = [...(api.notes(mid)?.keys?.() || [])];
  if (cuts && notes.some((n) => /boolean/i.test(n))) throw fail('fam.export.cut', { family });
  if (notes.some((n) => /could not be built|not drawn/i.test(n)) || pieces.length !== ev.roots.length) throw fail('fam.export.build', { family, why: notes.join('; ') || t('fam.err.expr', { where: '', why: '' }) });

  const leaf = (n) => (n.kind === 'bool' ? leaf(n.a) : n);
  const used = new Map();
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  const bodies = ev.roots.map((n, i) => {
    const s = ev.solids.get(leaf(n).id);
    const mat = n.material ? colorOf(n.material) : null, style = STYLES[n.style] || STYLES.solid;
    let name = s?.name || t(style.name);
    const times = (used.get(name) || 0) + 1;
    used.set(name, times);
    if (times > 1) name += ' ' + times;
    const { pos, nor } = pieces[i];
    for (let k = 0; k < pos.length; k += 3) for (let c = 0; c < 3; c++) { if (pos[k + c] < lo[c]) lo[c] = pos[k + c]; if (pos[k + c] > hi[c]) hi[c] = pos[k + c]; }
    triangles += pos.length / 9;
    return { name, color: mat ? mat.color : hexOf(style.rgb), colorName: mat ? mat.name : t(style.name), glass: !mat && style.tr > 0.3, pos, nor };
  });
  return { bodies, triangles, box: { lo, hi }, size: hi.map((v, c) => +(v - lo[c]).toFixed(3)) };
}

/** GLB: one node named `title`, a part per colour; metres, y up. */
export async function familyGlb(bodies, title) {
  const byColor = new Map();
  for (const b of bodies) {
    const k = b.color + (b.glass ? 'g' : '');
    if (!byColor.has(k)) byColor.set(k, []);
    byColor.get(k).push(b);
  }
  const names = new Map(), looks = {}, items = [];
  for (const list of byColor.values()) {
    const n = list.reduce((a, b) => a + b.pos.length, 0);
    const P = new Float32Array(n), N = new Float32Array(n);
    let o = 0;
    for (const b of list) for (let i = 0; i < b.pos.length; i += 3, o += 3) {
      P[o] = b.pos[i] / 1000; P[o + 1] = b.pos[i + 2] / 1000; P[o + 2] = -b.pos[i + 1] / 1000;
      N[o] = b.nor[i]; N[o + 1] = b.nor[i + 2]; N[o + 2] = -b.nor[i + 1];
    }
    const { color, glass, colorName } = list[0];
    names.set(color, colorName);
    if (glass) looks[color] = 'glass';
    const attrs = { position: { array: P }, normal: { array: N } };
    items.push({ geometry: { getAttribute: (a) => attrs[a], index: null }, matrix: null, look: color });
  }
  const { bytes } = await sceneGlb({ items, looks, defaultColor: '#cccccc' }, { names: { node: title, colour: (hex) => names.get(hex) || hex }, generator: 'BimCraft' });
  return bytes;
}

/** Corners closer than `tol` mm become one point (the mesh's corners are 32-bit numbers in metres: nearly, not exactly, equal). */
function welder(tol = 0.005) {
  const cells = new Map(), cell = tol * 2;
  return (p) => {
    const c = p.map((v) => Math.floor(v / cell));
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const q of cells.get((c[0] + dx) + ',' + (c[1] + dy) + ',' + (c[2] + dz)) || []) if (Math.abs(q[0] - p[0]) <= tol && Math.abs(q[1] - p[1]) <= tol && Math.abs(q[2] - p[2]) <= tol) return q;
    }
    const q = p.map((v) => +v.toFixed(4)), k = c.join(',');
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(q);
    return q;
  };
}

/** The closed shells of the bodies (faceted.js). */
export function familyShells(bodies) {
  return bodies.flatMap((b) => {
    const at = welder(), faces = [];
    for (let i = 0; i < b.pos.length; i += 9) {
      const tri = [0, 3, 6].map((k) => at([b.pos[i + k], b.pos[i + k + 1], b.pos[i + k + 2]]));
      if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) faces.push({ loops: [tri] });
    }
    return shellsOf([{ name: b.name, faces }]);
  });
}

/** STEP: millimetres, z up, a closed body per solid. */
export function familyStep(bodies, title, date = new Date(), family = title) {
  const shells = familyShells(bodies);
  if (!shells.length || shells.some((s) => !s.solid)) throw fail('fam.export.open', { family });
  return new TextEncoder().encode(facetedStep(shells, { name: title, date }));
}

// ---------------------------------------------------------------------------------------------------- picking a family and a size
/** The families a model can save: those with a recipe and solid shapes (not tags, symbols or other programs' types). */
export function exportableFamilies(w) {
  return readFamilies(w).filter((f) => f.fam && f.source !== 'guess' && !isPaperCategory(categoryKeyOf(f.fam)));
}
const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
export function pickFamily(families, name) {
  const all = () => listed(families.map((f) => f.name));
  if (!families.length) throw fail('fam.export.nofamilies');
  if (name === undefined || name === null || name === '') {
    if (families.length === 1) return families[0];
    throw fail('fam.export.whichfamily', { list: all() });
  }
  const f = families.find((x) => x.name === name) || families.find((x) => sameName(x.name, name)) || families.find((x) => x.key === name);
  if (!f) throw fail('fam.export.nofamily', { name, list: all() });
  return f;
}
export function pickSize(family, name, guid = '') {
  if (!family.sizes.length) throw fail('fam.export.nosizes', { family: family.name });
  const all = () => listed(family.sizes.map((z) => z.name));
  if (guid) { const z = family.sizes.find((x) => x.guid === guid); if (z) return z; }
  if (name === undefined || name === null || name === '') return family.sizes[0];
  const z = family.sizes.find((x) => x.name === name) || family.sizes.find((x) => sameName(x.name, name));
  if (!z) throw fail('fam.export.nosize', { family: family.name, name, list: all() });
  return z;
}

async function exportSize(scratch, { file, family, size, chosen, colorOf, format, date }) {
  if (!FORMATS.includes(format)) throw new Error('format: glb or step');
  const built = await familySizeBodies(scratch, { file, values: size.values, colorOf });
  const title = family + ' ' + size.name;
  const bytes = format === 'glb' ? await familyGlb(built.bodies, title) : familyStep(built.bodies, title, date, family);
  return { bytes, format, family, size: size.name, sizeChosen: chosen, triangles: built.triangles, bodies: built.bodies.length, box: built.size, fileName: exportFileName(family, size.name, format) };
}

/** From an open model: `w` a ModelWriter with familyWriter. `family` a name or key; `size` a name, or `sizeGuid`. */
export async function exportFromModel(scratch, w, { family, size, sizeGuid = '', format, date } = {}) {
  const f = pickFamily(exportableFamilies(w), family);
  const z = pickSize(f, size, sizeGuid);
  const file = familyFile(w, f.key);
  return exportSize(scratch, { file, family: file.name || f.name, size: z, chosen: !size && !sizeGuid, colorOf: colorSource(w), format, date });
}

/** The families of a family file (.ccfamily.json) or a library of them (.ccfamilies.json) read as JSON. */
export function familiesOfDocument(doc) {
  const list = doc?.format === 'cadcraft-family-library' ? doc.families : [doc];
  const own = (Array.isArray(list) ? list : []).flatMap((x) => {
    const r = readFamily(x);
    if (!r.ok) return [];
    const uses = [...(Array.isArray(x.uses) ? x.uses : []), ...(Array.isArray(list) ? list : []).filter((y) => y !== x && y?.key && !STARTER_KEYS.includes(y.key))];
    const sizes = (r.family.sizes || []).map((z) => ({ name: z.name, values: z.values, guid: '' }));
    return [{ key: r.family.key, name: r.family.name, fam: r.family, sizes, file: { ...x, uses } }];
  });
  return own;
}

/** From a family file: the colours of starter materials, else of each solid's style (the file does not carry project materials). */
export async function exportFromFile(scratch, doc, { family, size, format, date } = {}) {
  const f = pickFamily(familiesOfDocument(doc), family);
  const z = pickSize(f, size);
  return exportSize(scratch, { file: f.file, family: f.name, size: z, chosen: !size, colorOf: colorSource(null), format, date });
}
