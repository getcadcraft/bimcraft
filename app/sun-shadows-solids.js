/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — IFC class names; no words. */
/**
 * sun-shadows-solids.js (MW.320): everything of the built model that can throw a shadow, as triangles in one level's plan axes (mm) with z
 * measured from the ground (elevation 0). DOM-free.
 *   collectSolids(model, { M, elevation, classOf, keyBase }) → { tris: Float64Array (9 numbers a triangle), flat: [{ z, tri }] }
 *       model = the viewer's (batches: positions, indices, elems), M = viewer → level plan (model-plan.js viewerToPlan), elevation = that level's.
 *       flat = the level upward faces of floors and roofs: the surfaces a higher part can cast onto.
 */
export const NOT_SOLID = /^IFC(SPACE|SITE|GEOGRAPHICELEMENT|OPENINGELEMENT|ANNOTATION|GRID|VIRTUALELEMENT|EARTHWORKS)/i;
const RECEIVES = /^IFC(SLAB|ROOF)/i;

export function collectSolids(model, { M, elevation = 0, classOf = model?.classOf, keyBase = model?.keyBase || 0 } = {}) {
  const tris = [], flat = [];
  for (const b of model?.batches || []) {
    if (b.space) continue;
    const P = b.positions, I = b.indices, E = b.elems;
    const n = P.length / 3, V = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      V[i * 3] = M[0] * x + M[4] * y + M[8] * z + M[12];
      V[i * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13];
      V[i * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14] + elevation;
    }
    for (let r = 0; r < E.ids.length; r++) {
      const cls = String(classOf?.get(E.ids[r] - keyBase) || '');
      if (NOT_SOLID.test(cls)) continue;
      const receives = RECEIVES.test(cls);
      for (let t = E.t0[r], te = E.t0[r] + E.tn[r]; t < te; t++) {
        const a = I[t * 3] * 3, c = I[t * 3 + 1] * 3, d = I[t * 3 + 2] * 3;
        const za = V[a + 2], zc = V[c + 2], zd = V[d + 2];
        if (Math.max(za, zc, zd) <= 0) continue;   // under the ground
        tris.push(V[a], V[a + 1], za, V[c], V[c + 1], zc, V[d], V[d + 1], zd);
        if (receives && Math.abs(za - zc) < 1 && Math.abs(za - zd) < 1 && (V[c] - V[a]) * (V[d + 1] - V[a + 1]) - (V[c + 1] - V[a + 1]) * (V[d] - V[a]) > 1) flat.push({ z: za, tri: [[V[a], V[a + 1]], [V[c], V[c + 1]], [V[d], V[d + 1]]] });
      }
    }
  }
  return { tris: Float64Array.from(tris), flat };
}
