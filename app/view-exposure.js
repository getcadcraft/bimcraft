/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-exposure.js (MW.1789): what a saved view's render settings ask of a drawing that is not a path traced picture (the 3D view
 * and Walk, a view on a sheet, a presentation or walkthrough video): the exposure in stops, the white balance as a tint and the
 * tone curve. No DOM.
 *
 *   viewDisplay(render) → null (the view keeps no render settings: draw as always) | {stops, wb: [r, g, b], view}
 *     stops  the exposure the pictures use (the slider, plus f-stop, shutter and ISO in camera mode): +1 is twice the light
 *     wb     linear gains on the drawn colours (1, 1, 1 at 6500 K)
 *     view   the tone curve's name (render/pt-post.js VIEWS)
 *   The 3D view uses it through view-render.js screenStep.
 */
import { cameraStops, whiteBalance } from './render/pt-camera.js';
import { cleanPost } from './render/pt-post.js';
import { AP1_TO_REC709, REC709_TO_AP1, mul3 } from './render/pt-spec.js';
import { pickView } from './view-render-store.js';

const r4 = (x) => Math.round(x * 1e4) / 1e4;

export function viewDisplay(render) {
  if (!render) return null;
  const s = pickView(render);   // the file's values are cleaned here
  // the same chain as the live view's (rt-look.js): linear Rec.709 → AP1 → × the white balance gains → Rec.709, applied to white
  const g = whiteBalance(s.whiteBalance || 6500), ap1 = mul3(REC709_TO_AP1, [1, 1, 1]);
  const wb = mul3(AP1_TO_REC709, ap1.map((x, i) => x * g[i])).map((x) => r4(Math.max(0, x)));
  return { stops: r4(cameraStops(s)), wb, view: cleanPost(s.post).view };
}
