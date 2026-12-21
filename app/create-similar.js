/* SPDX-License-Identifier: Apache-2.0 */
/**
 * create-similar.js — MW.45: "Create similar". From a picked element (as the readers give it) to the drawing tool that makes
 * such an element and the settings that tool should hold. No DOM, no IFC: create-similar-ui.js applies the answer.
 *
 *   similarFor(element)  → { tool, settings, taken: [field ids], kept: [field ids] } | { refuse: <lang key> }
 *   similarForPicked({ elements, foreign, picks })  → the same, for what is picked: one kind of element, nothing from another program
 *
 * `element` is a reader's record plus `kind`: 'wall' (readWalls), 'door' | 'window' (readOpenings), 'floor' (readDerived floors,
 * `floorKind` = its use, `kind` = 'floor'), 'column' (readColumns), 'beam' (readBeams). `settings` are written into the tool's own
 * state under the same names that state uses (S.wall, S.open[kind], S.slab.floor, the column and beam tools' rows).
 * `taken` are what was copied; `kept` are what the element has and the tool has no setting for (so the tool's own value stays).
 */

export const COVERED = ['wall', 'door', 'window', 'floor', 'column', 'beam'];
/** What is not covered (no tool, or no setting to read back): said in the log and on the roadmap row. */
export const NOT_COVERED = ['ceiling', 'roof', 'stair', 'railing', 'pipe', 'duct', 'library item', 'imported element'];

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
const REFERENCE = { interior: 'inside', exterior: 'outside', center: 'center' };

function wall(e) {
  const taken = [], kept = [], s = {};
  if (e.typeKey) { s.typeKey = e.typeKey; taken.push('type'); }
  if (e.topLevel) { s.top = 'level:' + e.topLevel; taken.push('top'); }   // the Wall tool falls back to "next level" when that level is not one it can offer
  else { const h = num(e.fixedHeight) || num(e.height); if (h && h > 100) { s.top = 'fixed'; s.height = h; taken.push('height'); } }
  if (e.justification in REFERENCE) { s.reference = REFERENCE[e.justification]; taken.push('location'); } else kept.push('location');   // core faces, left / right: the tool has no such setting here
  if (e.extSide === 'right' || e.extSide === 'left') { s.side = e.extSide; taken.push('side'); }
  s.shape = e.bulge ? 'arc' : 'straight';
  if (e.half) kept.push('half');
  if (e.shape) kept.push('shape');
  return { tool: 'wall', settings: s, taken, kept };
}
function opening(e) {
  if (e.library) return { refuse: 'similar.err.library' };
  const s = {}, taken = [], kept = [];
  if (e.typeKey) { s.typeKey = e.typeKey; taken.push('type'); }
  const w = num(e.width), h = num(e.height);
  if (w > 0 && h > 0) { s.width = w; s.height = h; taken.push('size'); }
  s.family = String(e.family || e.typeKey || ''); s.values = { ...(e.values || {}) };   // a family's size values go with its type
  if (e.kind === 'window' && num(e.sill) !== null) { s.sill = Math.max(0, num(e.sill)); taken.push('sill'); }
  if (e.hand === 'a' || e.hand === 'b') { s.hand = e.hand; taken.push('hand'); }
  if (e.face === 'left' || e.face === 'right') { s.face = e.face; taken.push('face'); }
  if (e.instance && Object.keys(e.instance).length) kept.push('instance');
  return { tool: e.kind, settings: s, taken, kept };
}
function floor(e) {
  const s = {}, taken = [], kept = [];
  if (e.floorKind) { s.kind = e.floorKind; taken.push('type'); }
  if (num(e.thickness) > 0) { s.thickness = num(e.thickness); taken.push('thickness'); }
  if (e.mode === 'room' || e.mode === 'building') { s.mode = e.mode; taken.push('mode'); }
  s.cons = e.frame ? (e.frame.construction === 'beamblock' ? 'beamblock' : 'framed') : 'slab'; taken.push('construction');   // MW.108
  if (e.typeKey) kept.push('layered');   // a layered element type is chosen by the type list, not here
  return { tool: 'floor', settings: s, taken, kept };
}
function column(e) {
  const s = { shape: e.shape || 'rect' }, taken = ['shape'], kept = [];
  if (s.shape === 'steel') { s.section = e.section; s.material = 'steel'; taken.push('section'); }
  else {
    s.width = num(e.width); taken.push(s.shape === 'round' ? 'diameter' : 'width');
    if (s.shape !== 'round') { s.depth = num(e.depth); taken.push('depth'); }
    s.material = e.material || 'concrete'; taken.push('material');
  }
  s.baseOffset = num(e.baseOffset) || 0;
  if (e.topLevel) { s.top = 'level'; taken.push('top'); }
  else { s.top = 'fixed'; s.height = num(e.height) || num(e.h) || 3000; taken.push('height'); }
  if (num(e.angle)) kept.push('angle');
  return { tool: 'column', settings: s, taken, kept };
}
function beam(e) {
  const steel = e.shape === 'steel', s = { kind: steel ? 'steel' : (e.material === 'timber' ? 'timber' : 'concrete') }, taken = ['material'], kept = [];
  if (steel) { s.section = e.section; taken.push('section'); }
  else { s.width = num(e.width); s.depth = num(e.depth); taken.push('width', 'depth'); }
  if (e.topLevel) { s.top = 'level'; s.topOffset = num(e.topOffset) || 0; taken.push('top'); }
  else { s.top = 'fixed'; s.height = num(e.height) || 3000; taken.push('height'); }
  s.endRise = num(e.endRise) || 0; if (s.endRise) taken.push('slope');   // MW.1083
  return { tool: 'beam', settings: s, taken, kept };
}
const TABLE = { wall, door: opening, window: opening, floor, column, beam };

export function similarFor(element) {
  if (!element || !element.kind) return { refuse: 'similar.err.none' };
  const f = TABLE[element.kind];
  if (!f) return { refuse: 'similar.err.nokind' };
  const r = f(element);
  if (r.refuse) return r;
  for (const k of Object.keys(r.settings)) if (r.settings[k] === undefined || r.settings[k] === null || (typeof r.settings[k] === 'number' && !Number.isFinite(r.settings[k]))) delete r.settings[k];
  return r;
}

/** What is picked: `elements` the tools' own (normalized as above), `foreign` how many picked things are not, `picks` how many were picked. */
export function similarForPicked({ elements = [], foreign = 0, picks = 0 } = {}) {
  if (!picks && !elements.length) return { refuse: 'similar.err.none' };
  if (foreign || !elements.length) return { refuse: 'similar.err.foreign' };
  const kinds = new Set(elements.map((e) => e.kind));
  if (kinds.size > 1) return { refuse: 'similar.err.mixed' };
  return similarFor(elements[0]);
}
