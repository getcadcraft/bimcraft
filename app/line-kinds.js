/* SPDX-License-Identifier: Apache-2.0 */
/**
 * line-kinds.js (MW.1609): one table of the line kinds the sheet views draw: width (mm on paper), grey (0 black … 1 white), dash and
 * the word key of what the line means (lang sleg.line.<kind>). res-sheets.js takes its widths and dashes from here and marks each line it
 * draws with `lk: <kind>`, so the legend of a sheet (sheet-legend.js) lists the kinds its views really draw, each with the very style
 * drawn (a pen set, a view's pen or a phase's pen changes the sample with the line). A pen or a model's look may change w, g, dash, color.
 */
export const LINE_KINDS = {
  'cut-wall': { w: 0.5, g: 0 },                          // the outline of a cut wall (plan)
  'cut-section': { w: 0.45, g: 0 },                      // the outline of what a section cuts
  cut: { w: 0.25, g: 0 },                                // other things the plan cuts (columns, members)
  symbol: { w: 0.35, g: 0 },                             // doors, windows, fixtures
  thin: { w: 0.18, g: 0 },                               // swings and the finer lines of symbols
  hidden: { w: 0.18, g: 0, dash: [1.5, 1] },             // hidden or symbol dashed
  beyond: { w: 0.18, g: 0 },                             // seen beyond the cut (elevations, sections)
  below: { w: 0.13, g: 0.45 },                           // below the cut (plan)
  above: { w: 0.13, g: 0.45, dash: [2, 1.2] },           // above the cut (plan)
  under: { w: 0.13, g: 0.72 },                           // another level, shown light
  pale: { w: 0.13, g: 0.7 },                             // another phase or a part that carries no load, faded
  draft: { w: 0.25, g: 0 },                              // drafting lines
  region: { w: 0.18, g: 0 },                             // the edge of a hatch region
  dim: { w: 0.13, g: 0 },                                // dimension lines
  grid: { w: 0.13, g: 0.35, dash: [5, 1, 0.6, 1] },      // grid lines (center line)
  level: { w: 0.13, g: 0.25, dash: [4, 0.8, 0.6, 0.8] }, // level lines
  center: { w: 0.5, g: 0, dash: [8, 2, 1, 2] },          // match line
  flood: { w: 0.25, g: 0, dash: [3, 1.5] },              // flood level
  ground: { w: 0.6, g: 0 },                              // ground line
  demolish: { w: 0.25, g: 0, dash: [1.8, 1] },           // to be demolished (the phase pen's own values are used where it has them)
  existing: { w: 0.18, g: 0.5 },                         // existing work (phase pen)
  new: { w: 0.5, g: 0 },                                 // new work (phase pen)
  link: { w: 0.18, g: 0 },                               // a linked model
  membrane: { w: 0.18, g: 0, dash: [1.2, 0.6] },         // a membrane in a wall
  'layer-line': { w: 0.1, g: 0 },                        // the lines between the layers of a wall
  property: { w: 0.6, g: 0, dash: [8, 1.5, 1, 1.5] },    // site plan: the property line
  site: { w: 0.25, g: 0, dash: [3, 1.5] },               // site plan: setbacks and other lines of the site
  eaves: { w: 0.18, g: 0, dash: [2, 1.2] },              // site plan: the eaves overhead
};
export const LINE_ORDER = Object.keys(LINE_KINDS);
/** The style of a kind, to spread into a line item (`{ t: 'line', pts, ...pen('cut-wall') }`). */
export const pen = (kind) => ({ ...LINE_KINDS[kind], lk: kind });
