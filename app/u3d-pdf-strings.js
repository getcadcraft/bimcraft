/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English strings of Export › U3D and Export › 3D PDF (MW.1681), kept here until the translation run copies them
   into lang/en.json; other languages fall back to this English. Read through UP(), which lets t() win when it knows the key.
   {n} counts, {name} a file name, {views} how many named views the page holds, {date} the day it was made. */
import { t, has } from './i18n.js';

export const STRINGS = {
  'mesh.dialog.u3d': 'Export U3D',
  'mesh.dialog.u3d.note': 'A Universal 3D file: every element by its name, under its level, with the colors and the see-through of the 3D view. Meters, Y up. Textures, line work and properties are not written.',
  'mesh.dialog.pdf3d': 'Export 3D PDF',
  'mesh.dialog.pdf3d.note': 'A one-page PDF that holds the model in 3D, with the view on screen and the saved 3D views. Turning the model needs a PDF reader that shows 3D; other readers show the still picture.',
  'u3dpdf.paper': 'Paper',
  'u3dpdf.paper.letter': 'Letter',
  'u3dpdf.paper.a4': 'A4',
  'u3dpdf.paper.tabloid': '11 × 17',
  'u3dpdf.paper.a3': 'A3',
  'u3dpdf.orient': 'Orientation',
  'u3dpdf.orient.landscape': 'Landscape',
  'u3dpdf.orient.portrait': 'Portrait',
  'u3dpdf.onopen': 'Start the 3D view when the page opens',
  'u3dpdf.view.screen': 'View on screen',
  'u3dpdf.line.date': '{date}',
  'u3dpdf.line.units': '3D model in meters, Y up. A reader without 3D shows the still picture.',
  'u3dpdf.u3d.done': 'Saved {name}: {n} elements, {levels} levels, {tris} triangles.',
  'u3dpdf.pdf.done': 'Saved {name}: {n} elements and {views} 3D views.',
  'u3dpdf.pdf.nopicture': 'Saved {name} without a still picture: the 3D view could not be drawn. Readers without 3D show an empty box.',
};

export function UP(key, fills = {}) {
  if (has(key)) return t(key, fills);
  const s = STRINGS[key];
  return s === undefined ? key : s.replace(/\{([A-Za-z_]+)\}/g, (m, k) => (fills[k] !== undefined && fills[k] !== null ? String(fills[k]) : m));
}
