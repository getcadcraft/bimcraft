/* SPDX-License-Identifier: Apache-2.0 */
/**
 * projecting-styles.js: named styles for projecting windows (0.16 MW.1140). A style is a name for the figures of a box, bay or bow
 * (kind, out, side angle or panes, seat, head, overhang, frame, glass, sill board), without the window's own width and height. Kept
 * in the project (IfcProject, property set CadCraft_ProjectingStyles, one JSON text: an older build ignores it). A window keeps its
 * own full figures and the style's id beside them (`project.style`), so an older build draws it as it looks. Millimetres everywhere.
 *
 *   cleanPStyle(raw)               → { id, name, figures } or null (a name is needed, the figures must fit a wide window)
 *   applyPStyle(style, win, wall)  → { project, cut: [figure names], why }: the style fitted to this window; project null + why when none fits
 *   updatePStyle(style, project)   → the style with the figures of that window's project
 *   styleUsers(styleId, windows)   → the windows whose project follows the style
 *   freePName(name, styles), newPStyleId(styles)
 *   readPStyles(w) / writePStyles(w, list)  throw { key } on a record they cannot read
 * Pure but for readPStyles / writePStyles (they use the writer). No DOM.
 */
import { keepFigures, refusal, fitProject, STYLE_ID } from './projecting-window.js';
import { cleanName, NAME_MAX } from './opening-styles.js';
import { ids } from './ifc-util.js';

export const PSTYLES_PSET = 'CadCraft_ProjectingStyles';
export const PSTYLES_VERSION = 1, PSTYLES_MAX = 100;
const WIDE = { width: 6000, height: 3000 };   // a style is checked on a window wide and tall enough for any of its figures

export function cleanPStyle(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = cleanName(raw.name), figures = keepFigures(raw.figures);
  if (!name || !figures || refusal(figures, WIDE)) return null;
  return { id: typeof raw.id === 'string' && STYLE_ID.test(raw.id) ? raw.id : '', name, figures };
}

export function freePName(name, styles) {
  const used = new Set(styles.map((s) => s.name.toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) { const c = cleanName(name.slice(0, NAME_MAX - 6) + ' (' + n + ')'); if (!used.has(c.toLowerCase())) return c; }
}
export function newPStyleId(styles) {
  const have = new Set(styles.map((s) => s.id));
  for (let n = styles.length + 1; ; n++) if (!have.has('pstyle-' + n)) return 'pstyle-' + n;
}

/** The style on a window: figures kept from the style, cut to what the window fits. `cut` names the figures that changed. */
export function applyPStyle(style, win, wall) {
  const want = { ...style.figures, style: style.id }, fit = fitProject(want, win, wall);
  if (!fit.project) return { project: null, cut: [], why: refusal(want, win, wall) };
  const cut = ['out', 'panes', 'angle'].filter((k) => fit.project[k] !== undefined && want[k] !== fit.project[k]);
  return { project: fit.project, cut, why: null, from: cut.map((k) => want[k]) };
}
export function updatePStyle(style, project) {
  const figures = keepFigures(project);
  return figures ? { ...style, figures } : style;
}
export const styleUsers = (styleId, windows) => windows.filter((o) => o.kind === 'window' && !o.library && o.project?.style === styleId);

const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null;
const fail = (key) => Object.assign(new Error(key), { key });
export function readPStyles(w) {
  const pid = projectId(w), raw = pid ? w.readPset(pid, PSTYLES_PSET)?.Styles : undefined;
  if (raw === undefined || raw === null || raw === '') return [];
  let doc;
  try { doc = JSON.parse(String(raw)); } catch { throw fail('pstyle.err.corrupt'); }
  if (!doc || doc.version !== PSTYLES_VERSION || !Array.isArray(doc.styles)) throw fail('pstyle.err.corrupt');
  const out = [], seen = new Set();
  for (const r of doc.styles) { const s = cleanPStyle(r); if (s && s.id && !seen.has(s.id)) { seen.add(s.id); out.push(s); } }
  return out;
}
export function writePStyles(w, styles) {
  const pid = projectId(w);
  if (!pid) throw fail('pstyle.err.noproject');
  if (styles.length > PSTYLES_MAX) throw fail('pstyle.err.many');
  w.upsertPset(pid, PSTYLES_PSET, [['Styles', 'IFCTEXT', JSON.stringify({ version: PSTYLES_VERSION, styles })]]);
}
