/* SPDX-License-Identifier: Apache-2.0 */
/**
 * site-roads.js — the streets and paths of CivilCraft's site file as CONTEXT in BimCraft (0.14 MW.585): drawn, never added to the IFC model. DOM-free.
 *
 * The record is what this browser keeps for one project: { v: 1, M: the level's placement (4x4 in mm, column-major), hidden, credit,
 * roads: [{ line: [[x, y]…] in the level's plan mm (the address point is its origin), width (mm), name, estimated }] }.
 *
 *   ROAD_WIDTH_M                                  drawn width when the file gives none
 *   roadRecord(items, { M, attribution }) → record | null           items: the site file's 'road' items (metres)
 *   readRecord(text) → record | null                                untrusted (browser storage): bounded, unknown fields dropped
 *   roadRings(record) → [ring]                    closed flat surfaces in plan mm, all wound the same way (one fill of them is their union)
 *   roadTriangles(ring) → [[x, y], …]             the same surface as triangles, three points each
 */
import { roadStrip } from './site-context.js';

export const ROAD_WIDTH_M = 4;
const MAX_ROADS = 2000, MAX_POINTS = 400;
const fin = (v) => typeof v === 'number' && Number.isFinite(v);

function cleanRoad(r, k) {
  const line = (Array.isArray(r?.line) ? r.line : []).filter((p) => Array.isArray(p) && fin(p[0]) && fin(p[1]) && Math.abs(p[0]) < 1e9 && Math.abs(p[1]) < 1e9).slice(0, MAX_POINTS).map((p) => [p[0] * k, p[1] * k]);
  if (line.length < 2) return null;
  const width = fin(r.width) && r.width > 0 ? r.width * k : (ROAD_WIDTH_M * 1000);
  return { line, width, name: String(r.name ?? '').slice(0, 80), estimated: r.estimated === true };
}
const cleanM = (M) => (Array.isArray(M) && M.length === 16 && M.every(fin) ? M.slice() : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
/** The map's own credit lines for the roads; every line the file carries when none names the map. */
export function creditOf(attribution) {
  const all = (Array.isArray(attribution) ? attribution : []).map((a) => String(a).slice(0, 160)), osm = all.filter((a) => /openstreetmap/i.test(a));
  return (osm.length ? osm : all).slice(0, 4).join('; ').slice(0, 300);
}

export function roadRecord(items, { M, attribution } = {}) {
  const roads = (items || []).filter((i) => !i.kind || i.kind === 'road').slice(0, MAX_ROADS).map((i) => cleanRoad(i, 1000)).filter(Boolean);
  return roads.length ? { v: 1, M: cleanM(M), hidden: false, credit: creditOf(attribution), roads } : null;
}

export function readRecord(text) {
  let o; try { o = JSON.parse(text); } catch { return null; }
  if (!o || o.v !== 1 || !Array.isArray(o.roads)) return null;
  const roads = o.roads.slice(0, MAX_ROADS).map((r) => cleanRoad(r, 1)).filter(Boolean);
  return roads.length ? { v: 1, M: cleanM(o.M), hidden: o.hidden === true, credit: String(o.credit ?? '').slice(0, 300), roads } : null;
}

export const roadRings = (rec) => (rec?.roads || []).map((r) => roadStrip(r.line, r.width / 2)).filter(Boolean);

export function roadTriangles(ring) {
  const n = (ring.length - 1) / 2, out = [];
  for (let i = 0; i + 1 < n; i++) {
    const a = ring[i], b = ring[i + 1], c = ring[2 * n - 2 - i], d = ring[2 * n - 1 - i];   // left i, left i+1, right i+1, right i
    out.push(a, b, c, a, c, d);
  }
  return out;
}
