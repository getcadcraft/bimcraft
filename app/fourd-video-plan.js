/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fourd-video-plan.js: the frame plan for Save video (0.14 MW.532). Pure, no DOM, tested in Node (bin/test-bimcraft-fourd-video.mjs).
 *
 *   SIZES                          the choices of the dialog
 *   clampSeconds(s)                5..120, default 20
 *   frameCount(seconds, fps)       frames for the length
 *   dayAtFrame(first, last, f, n)  date of frame f of n frames (0..n-1): the first frame is `first`, the last is `last`
 *   BUILD_GROUPS                   the order inside a level
 *   groupOfClass(cls)              the group index of an IFC class name
 *   buildUpSteps(elements)         [{ level, group, keys }] lowest level first; groups with nothing are left out
 *   buildUpAt(steps, f, n)         the keys shown at frame f of n (equal steps of time per group, the last frame shows all)
 *   turnAngle(mode, f, n)          radians turned at frame f of n: 'none' 0, 'quarter' π/2, 'full' 2π at the last frame
 *   captionTasks(tasks, day, max)  up to `max` names of tasks active on `day`
 */
export const SIZES = ['view', '1280x720', '1920x1080'];
export const TURNS = ['none', 'quarter', 'full'];
export const FPS = 25;

export function clampSeconds(s) {
  const n = Math.round(Number(s));
  if (!Number.isFinite(n)) return 20;
  return Math.min(120, Math.max(5, n));
}
export const frameCount = (seconds, fps = FPS) => Math.max(2, Math.round(Number(seconds) * fps));

/** Date for frame f of n frames: first + (last - first) × f / (n - 1), so the first frame is the first date and the last the last. */
export function dayAtFrame(first, last, f, n) {
  if (n <= 1) return last;
  const k = Math.min(1, Math.max(0, f / (n - 1)));
  return Math.round(first + (last - first) * k);
}

export const BUILD_GROUPS = ['structure', 'walls', 'floors', 'openings', 'stairs', 'services', 'rest'];
export function groupOfClass(cls) {
  const c = String(cls || '').toLowerCase();
  if (/^ifc(footing|pile|column|beam|member|reinforcing)/.test(c)) return 0;
  if (/^ifc(wall|curtainwall)/.test(c)) return 1;
  if (/^ifc(slab|roof|covering|ramp|plate)/.test(c)) return 2;
  if (/^ifc(door|window|opening)/.test(c)) return 3;
  if (/^ifc(stair|railing)/.test(c)) return 4;
  if (/^ifc(flow|distribution|duct|pipe|cable|energy|electric|lamp|light|sanitary|fire|air|boiler|chiller|pump|valve|fan|tank|transformer|switch|outlet|sensor|actuator|controller|alarm|communication|audio|medical|motor|unitary|space)/.test(c)) return 5;
  return 6;
}

/** elements: [{ key, level (a number, elevation; null = lowest), cls }]. Steps are in drawing order. */
export function buildUpSteps(elements) {
  const lv = new Map();
  for (const e of elements || []) {
    const L = Number.isFinite(e.level) ? e.level : -Infinity, g = groupOfClass(e.cls);
    if (!lv.has(L)) lv.set(L, Array.from({ length: BUILD_GROUPS.length }, () => []));
    lv.get(L)[g].push(e.key);
  }
  const steps = [];
  for (const L of [...lv.keys()].sort((a, b) => a - b)) lv.get(L).forEach((keys, g) => { if (keys.length) steps.push({ level: L, group: g, keys }); });
  return steps;
}

/** Keys shown at frame f of n: step i appears when f/(n-1) reaches i/steps; the last frame has them all; the first frame has none. */
export function buildUpAt(steps, f, n) {
  const m = steps.length;
  if (!m) return [];
  const k = n <= 1 ? 1 : Math.min(1, Math.max(0, f / (n - 1)));
  const shown = k >= 1 ? m : Math.floor(k * m);
  const out = [];
  for (let i = 0; i < shown; i++) for (const key of steps[i].keys) out.push(key);
  return out;
}

export function turnAngle(mode, f, n) {
  const total = mode === 'full' ? 2 * Math.PI : mode === 'quarter' ? Math.PI / 2 : 0;
  if (!total) return 0;
  return total * (n <= 1 ? 1 : Math.min(1, Math.max(0, f / (n - 1))));
}

export function captionTasks(tasks, day, max = 3) {
  return (tasks || []).filter((t) => day >= t.start && day <= t.finish).slice(0, max).map((t) => String(t.name));
}
