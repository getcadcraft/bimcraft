/* SPDX-License-Identifier: Apache-2.0 */
/**
 * detail-file-ui.js — "Save as a detail file" of a callout (FX.854; views-ui.js has the button in the callout's dialog). The
 * elements that reach into the callout's rectangle, from just under its level to just over the next one, are written to their
 * own IFC file (detail-file.js) and saved. The open model is not changed.
 *
 *   calloutDetail(A, callout, level, turn = 0) → { name, bytes, count }   A = model-ui's api; level = the callout's level;
 *       turn = degrees its view is turned on the page. Throws with a key: detailfile.err.none | detailfile.err.model
 *   projectedDetail(A, callout, key) → the same for a callout on a section or an elevation (key = 'section:<GlobalId>' | 'elevation:<side>'):
 *       what reaches into its frame within 600 mm of the cut, or of the face seen (detail-view-draw.js nearPlane)
 */
import { viewerToPlan } from './model-plan.js';
import { modelTriangles } from './res-views.js';
import { viewCrop, turnPt } from './plan-turn.js';
import { tidyForExport } from './ifc-export-tidy.js';
import { elementsInBox, extractDetail } from './detail-file.js';
import { ModelWriter } from './model-write.js';
import { viewPlane, nearPlane } from './detail-view-draw.js';

const BELOW = 600, ABOVE = 600;   // mm: the floor under the level, and what sits on the walls' tops
const REACH = 600;   // mm: either side of a section's cut, and behind an elevation's face

const fail = (key) => { throw Object.assign(new Error(key), { key }); };

export function calloutDetail(A, callout, level, turn = 0) {
  const e = A.ed(), model = A.host.model(), ifc = A.host.ifc?.(), world = A.storeyMatrix(level.id);
  if (!e || !model || !ifc || !world) fail('detailfile.err.model');
  const levels = A.S.data.levels, i = levels.findIndex((l) => l.id === level.id), next = levels[i + 1];
  const height = next ? next.elevation - level.elevation : level.height || 3000;
  const elements = modelTriangles(model, viewerToPlan(ifc.api.GetCoordinationMatrix(model.modelID), world));
  if (turn) for (const { tris } of elements) for (let k = 0; k < tris.length; k += 3) [tris[k], tris[k + 1]] = turnPt([tris[k], tris[k + 1]], turn);
  return written(A, callout, elementsInBox(elements, { crop: viewCrop(callout.crop, turn), z0: -BELOW, z1: height + ABOVE }));
}

export function projectedDetail(A, callout, key) {
  const e = A.ed(), model = A.host.model(), ifc = A.host.ifc?.();
  if (!e || !model || !ifc) fail('detailfile.err.model');
  const plane = viewPlane(new ModelWriter(e.W, e.api, e.mid), key);
  if (!plane) fail('model.co.missing');
  return written(A, callout, nearPlane(modelTriangles(model, viewerToPlan(ifc.api.GetCoordinationMatrix(model.modelID), plane.world)), plane, callout.crop, REACH));
}

function written(A, callout, keys) {
  const e = A.ed(), model = A.host.model();
  const out = extractDetail(e.save(), keys.map((k) => k - (model.keyBase || 0)));
  const base = String(A.host.fileName?.() || 'model').replace(/\.(ifc|ifczip|rvt|rfa|rte)$/i, '');
  const name = (base + ' - ' + callout.name + ' detail').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.ifc';
  return { name, bytes: tidyForExport(out.bytes).bytes, count: out.count };
}
