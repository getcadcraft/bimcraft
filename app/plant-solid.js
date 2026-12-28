/* SPDX-License-Identifier: Apache-2.0 */
/** plant-solid.js — a placed Library plant in BimCraft: the detailed 3D plant of its kind at its own size, part by part in color. */
import { placingItem } from './plants/plants.js';
import { detailedPlant, plantSlugFor, plantLook } from './plants/detail.js';

/** species → { body (mesh, mm), parts (CC-RENDER-PARTS) } | null (no kind for it: the plain stand-in). */
function solid(sp) {
  const m = sp.size.mature;
  const plant = detailedPlant(plantSlugFor({ type: sp.type, form: sp.form, foliage: sp.foliage, h: m.h, s: m.s, botanical: sp.botanical }), 1, plantLook(sp));
  if (!plant) return null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z1 = 0;
  for (const p of plant.parts) for (let i = 0; i < p.positions.length; i += 3) {
    x0 = Math.min(x0, p.positions[i]); x1 = Math.max(x1, p.positions[i]); y0 = Math.min(y0, p.positions[i + 1]); y1 = Math.max(y1, p.positions[i + 1]); z1 = Math.max(z1, p.positions[i + 2]);
  }
  const kx = (m.s * 1000) / Math.max(x1 - x0, y1 - y0, 1), kz = (m.h * 1000) / Math.max(z1, 1), r = (v) => Math.round(v * 10) / 10;
  const positions = [], indices = [], ranges = [];
  for (const p of plant.parts) {
    const base = positions.length / 3, from = indices.length / 3;
    for (let i = 0; i < p.positions.length; i += 3) positions.push(r(p.positions[i] * kx), r(p.positions[i + 1] * kx), r(p.positions[i + 2] * kz));
    for (const v of p.indices) indices.push(base + v);
    ranges.push(`${from}-${indices.length / 3 - 1} ${p.color}`);
  }
  return { body: { type: 'mesh', positions, indices }, parts: ranges.join(';') };
}

export const placingPlant = (item) => placingItem(item, { solid });
