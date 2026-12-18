/* SPDX-License-Identifier: Apache-2.0 */
/**
 * georef-place.js — where an added model goes when both it and the first model say where they are on the map (federation-ui.js). DOM-free.
 * A georeference here is what ifc-geo.js readGeoref() returns with kind 'map': `matrix` takes file units (Z up) to map units, `mapUnitM`
 * turns those into meters. The added model's points go file → map (its own conversion) → file of the first model (that conversion undone),
 * so its position, turn about up and scale all come across. Column-major 4 × 4, 64-bit; the viewer is Y up, in meters, and each model was
 * loaded with its own coordination matrix C (web-ifc's COORDINATE_TO_ORIGIN), which is undone first.
 *
 *   sameSystem(a, b)              → may the two conversions' eastings and northings be compared?
 *   frameByCoordinates(refC, a, b) → the frame of the model with georeference b inside the scene of the first model (coordination matrix
 *                                    refC, georeference a). A frame takes a model's own viewer coordinates (before its coordination matrix)
 *                                    to the scene, so it stands where refC stands for a model placed without coordinates. null when either
 *                                    georeference cannot be used
 *   placeInFrame(frame, C, rot, offset) → the scene matrix: the model's coordination matrix C undone, the frame applied, turned `rot` degrees
 *                                    (counterclockwise in plan) about the model's own file origin, then moved by offset [x, y, z] in meters,
 *                                    IFC axes (Z up)
 */
import { mul4, inv4 } from './ifc-util.js';

const YUP = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1];   // file (x, y, z) Z up → viewer (x, z, −y)
const scaling = (s) => [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1];
const move = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];

const nameOf = (g) => String(g?.crs?.name ?? '').replace(/\s+/g, '').toUpperCase();

export function sameSystem(a, b) {
  const x = a?.crs?.code, y = b?.crs?.code;
  if (x && y) return x === y;
  const n = nameOf(a), m = nameOf(b);
  return !n || !m || n === m;
}

/** file units (Z up) → map meters. */
const toMap = (g) => mul4(scaling(g.mapUnitM), g.matrix);

export function frameByCoordinates(refC, a, b) {
  if (a?.kind !== 'map' || b?.kind !== 'map' || !sameSystem(a, b)) return null;
  if (!(a.fileUnitM > 0) || !(b.fileUnitM > 0)) return null;
  // the two map origins are subtracted first, so millions of meters of eastings and northings do not eat the last digits
  const A = toMap(a), B = toMap(b), o = [A[12], A[13], A[14]];
  const near = (M) => mul4(move(-o[0], -o[1], -o[2]), M);
  const back = inv4(near(A));
  if (!back) return null;
  const files = mul4(back, near(B));   // b's file units → a's file units
  const F = mul4(refC, mul4(YUP, mul4(scaling(a.fileUnitM), mul4(files, mul4(scaling(1 / b.fileUnitM), inv4(YUP))))));
  return F.every(Number.isFinite) ? F : null;
}

export function placeInFrame(frame, C, rot = 0, offset = [0, 0, 0]) {
  const [dx, dy, dz] = offset;
  let M = mul4(frame, inv4(C));
  if (rot) {
    const r = rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    const R = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];   // about the viewer's up (Y)
    const [x, y, z] = [frame[12], frame[13], frame[14]];   // where the model's file origin lands
    M = mul4(move(x, y, z), mul4(R, mul4(move(-x, -y, -z), M)));
  }
  return mul4(move(dx, dz, -dy), M);
}
