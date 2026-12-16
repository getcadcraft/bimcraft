/* SPDX-License-Identifier: Apache-2.0 */
// layer-scene.js — a plan scene without the elements of the model layers that are switched off (0.15 BK.128). DOM-free, no imports:
// tools/bimcraft-test/layer-scene-test.mjs runs it in Node. SuperCad Studio's Model layers panel (super-layers-ui.js) names the elements of a
// layer that is off by GlobalId through window.bimcraftLayerSets.off(); the 3D view and the model tree already follow, and this makes the
// 2D plan (screen, sheets, print, DWG through the same scene) follow too.
//
//   layerSceneOf(scene, offGuids, edges) → the same object when nothing in it is off; else a copy without those walls and symbols
//       (a wall by its guid or its home guid, a door, window or other symbol by its guid); `edges(walls)` makes the joined outline again.
export function layerSceneOf(scene, off, edges = null) {
  if (!scene || !off || !off.size) return scene;
  const isOff = (e) => (e.guid && off.has(e.guid)) || (e.homeGuid && off.has(e.homeGuid));
  const walls = (scene.walls || []).filter((w) => !isOff(w)), symbols = (scene.symbols || []).filter((s) => !isOff(s));
  if (walls.length === (scene.walls || []).length && symbols.length === (scene.symbols || []).length) return scene;
  const out = { ...scene, walls, symbols };
  if (scene.wallEdges) {
    const solid = walls.filter((x) => !x.faded && !x.ht && x.seeAlpha == null && !x.pale);
    out.wallEdges = !solid.length ? [] : edges ? edges(solid) : solid.flatMap((w) => w.pieces || [w.poly]).filter((p) => p?.length);
  }
  return out;
}
