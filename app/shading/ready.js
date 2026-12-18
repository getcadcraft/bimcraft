/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shading/ready.js — ready-made node materials. No DOM.
 *
 *   READY = ['terrain']
 *   readyGraph(id, name) → graph | null
 *     terrain: green where the ground is flat, gray where it is steep (from 25° to 35°), white above the snow line
 *     (1.9 m to 2.1 m above the object's origin: the Smoothstep node's B and C)
 */
import { newGraph, outputNode } from './graph.js';
import { defaultValues, defaultParams } from './nodes.js';

export const READY = Object.freeze(['terrain']);

export function readyGraph(id, name) {
  if (id !== 'terrain') return null;
  const g = newGraph(name), out = outputNode(g);
  out.x = 900; out.values.specular_roughness = 0.9;
  const node = (nid, type, x, y, values = {}, params = {}) => g.nodes.push({ id: nid, type, x, y, values: { ...defaultValues(type), ...values }, params: { ...defaultParams(type), ...params } });
  node(2, 'slope', 40, 40);
  node(3, 'height', 40, 300, {}, { min: 0, max: 4 });
  node(4, 'math', 300, 40, { b: 25, c: 35 }, { op: 'smoothstep' });
  node(5, 'math', 300, 300, { b: 1.9, c: 2.1 }, { op: 'smoothstep' });
  node(6, 'mix', 520, 40, { a: '#4f7a2a', b: '#7d7d7d' });
  node(7, 'mix', 700, 180, { b: '#f4f6f8' });
  const link = (a, ao, b, bi) => g.links.push({ from: [a, ao], to: [b, bi] });
  link(2, 'angle', 4, 'a');
  link(3, 'meters', 5, 'a');
  link(4, 'value', 6, 'fac');
  link(6, 'color', 7, 'a');
  link(5, 'value', 7, 'fac');
  link(7, 'color', out.id, 'base_color');
  return g;
}
