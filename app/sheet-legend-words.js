/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-legend-words.js (MW.1609): English for the lines and hatches of a sheet's legend, until the language files carry the keys (a
 * language file that has the key wins). Translator notes: the legend of a drawing sheet explains what its line styles and fill
 * patterns mean; "cut" = sliced by the plan or section plane; "beyond" = seen past the cut; "hatch" = a pattern of lines that fills
 * an area; "{name}" is a material or a sheet's name; "{n}" is a number.
 */
import { t, has } from './i18n.js';

export const EN = {
  'sleg.legend': 'Legend',
  'sleg.sec.symbols': 'Symbols',
  'sleg.sec.lines': 'Lines',
  'sleg.sec.hatches': 'Hatches',
  'sleg.line.cut-wall': 'Cut wall outline',
  'sleg.line.cut-section': 'Section cut',
  'sleg.line.cut': 'Cut element',
  'sleg.line.symbol': 'Doors, windows and fixtures',
  'sleg.line.thin': 'Door swing and fine detail',
  'sleg.line.hidden': 'Hidden or overhead symbol',
  'sleg.line.beyond': 'Seen beyond the cut',
  'sleg.line.below': 'Below the cut',
  'sleg.line.above': 'Above the cut',
  'sleg.line.under': 'Another level',
  'sleg.line.pale': 'Faded: another phase or not load-bearing',
  'sleg.line.draft': 'Drafting line',
  'sleg.line.region': 'Edge of a hatch region',
  'sleg.line.dim': 'Dimension line',
  'sleg.line.grid': 'Grid or center line',
  'sleg.line.level': 'Level line',
  'sleg.line.center': 'Match line',
  'sleg.line.flood': 'Flood level',
  'sleg.line.ground': 'Ground line',
  'sleg.line.demolish': 'To be demolished',
  'sleg.line.existing': 'Existing work',
  'sleg.line.new': 'New work',
  'sleg.line.link': 'Linked model',
  'sleg.line.membrane': 'Membrane',
  'sleg.line.layer-line': 'Line between wall layers',
  'sleg.line.property': 'Property line',
  'sleg.line.site': 'Setback or site line',
  'sleg.line.eaves': 'Eaves overhead',
  'sleg.fill.wall': 'Wall, cut',
  'sleg.fill.sketch': 'Wall, sketch stage',
  'sleg.fill.floor': 'Floor, cut',
  'sleg.fill.roof': 'Roof, cut',
  'sleg.fill.footing': 'Footing, cut',
  'sleg.fill.column': 'Column, cut',
  'sleg.fill.beam': 'Beam, cut',
  'sleg.fill.ground': 'Ground',
  'sleg.fill.cut': 'Cut element',
  'sleg.fill.surface': 'Surface pattern',
  'sleg.fill.solid': 'Solid fill',
  'sleg.fill.hatch': 'Hatch',
  'sleg.fill.insulation': 'Insulation',
  'sleg.fill.footprint': 'Building footprint',
  'sleg.fill.pat.diagonal': 'Hatch, diagonal',
  'sleg.fill.pat.cross': 'Hatch, crossed',
  'sleg.fill.pat.concrete': 'Hatch, concrete',
  'sleg.fill.pat.insulation': 'Hatch, insulation',
  'sleg.fill.pat.earth': 'Hatch, earth',
  'sleg.set.title': 'Legend',
  'sleg.opt.lines': 'Lines',
  'sleg.opt.lines.tip': 'List the line styles drawn on this sheet in the legend',
  'sleg.opt.fills': 'Hatches',
  'sleg.opt.fills.tip': 'List the fills and hatch patterns drawn on this sheet in the legend',
  'sleg.opt.columns': 'Columns',
  'sleg.opt.columns.auto': 'Auto',
  'sleg.opt.setsheet': 'Legend sheet',
  'sleg.opt.setsheet.tip': 'Add one sheet to the set that lists the symbols, lines and hatches of all its sheets',
  'sleg.opt.each': 'Legend on each sheet',
  'sleg.opt.each.tip': 'Put a legend of symbols, lines and hatches down the right side of each sheet that is made',
};
/** The words of a key: the language file's when it has it, else the English above. */
export function lw(key, fill = {}) {
  if (has(key) || !EN[key]) return t(key, fill);
  return EN[key].replace(/\{(\w+)\}/g, (m, k) => (k in fill ? String(fill[k]) : m));
}
