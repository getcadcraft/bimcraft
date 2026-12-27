/* SPDX-License-Identifier: Apache-2.0 */
/**
 * detail-file-ui.js — "Save as a detail file" of a callout (FX.854; views-ui.js has the buttons in the callout's dialog). The
 * elements that reach into the callout's rectangle, from just under its level to just over the next one, are written to their
 * own IFC file (detail-file.js) and saved, or handed to DetailCraft in a new tab. The open model is not changed.
 *
 *   calloutDetail(A, callout, level, turn = 0) → { name, bytes, count }   A = model-ui's api; level = the callout's level;
 *       turn = degrees its view is turned on the page. Throws with a key: detailfile.err.none | detailfile.err.model
 */
import { viewerToPlan } from './model-plan.js';
import { modelTriangles } from './res-views.js';
import { viewCrop, turnPt } from './plan-turn.js';
import { tidyForExport } from './ifc-export-tidy.js';
import { elementsInBox, extractDetail } from './detail-file.js';

const BELOW = 600, ABOVE = 600;   // mm: the floor under the level, and what sits on the walls' tops

export function calloutDetail(A, callout, level, turn = 0) {
  const e = A.ed(), model = A.host.model(), ifc = A.host.ifc?.(), world = A.storeyMatrix(level.id);
  if (!e || !model || !ifc || !world) throw Object.assign(new Error('detailfile.err.model'), { key: 'detailfile.err.model' });
  const levels = A.S.data.levels, i = levels.findIndex((l) => l.id === level.id), next = levels[i + 1];
  const height = next ? next.elevation - level.elevation : level.height || 3000;
  const elements = modelTriangles(model, viewerToPlan(ifc.api.GetCoordinationMatrix(model.modelID), world));
  if (turn) for (const { tris } of elements) for (let k = 0; k < tris.length; k += 3) [tris[k], tris[k + 1]] = turnPt([tris[k], tris[k + 1]], turn);
  const keys = elementsInBox(elements, { crop: viewCrop(callout.crop, turn), z0: -BELOW, z1: height + ABOVE });
  const out = extractDetail(e.save(), keys.map((k) => k - (model.keyBase || 0)));
  const base = String(A.host.fileName?.() || 'model').replace(/\.(ifc|ifczip|rvt|rfa|rte)$/i, '');
  const name = (base + ' - ' + callout.name + ' detail').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.ifc';
  return { name, bytes: tidyForExport(out.bytes).bytes, count: out.count };
}
