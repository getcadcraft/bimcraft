/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-save-unit.js: the length unit a file is saved in (Save as IFC › Length unit). DOM-free.
 * The rewrite itself is the change-unit fix-up (ifc/fixups.js); areas, volumes and values with their own unit keep theirs.
 *
 *   UNITS                              '' (as the file), 'mm', 'cm', 'm', 'in', 'ft'
 *   keyOfMm(mm) → key | ''             a unit key from millimeters per file unit
 *   unitOfBytes(bytes) → key | null    the unit a file states (null: none, or one not in the list)
 *   inUnit(bytes, unit, name) → { bytes, changed, from, to } | { error: code }   the open model is never touched
 */
import { Doc, lengthUnit, run } from './ifc/fixups.js';

export const UNITS = Object.freeze(['', 'mm', 'cm', 'm', 'in', 'ft']);
const MM = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
export const keyOfMm = (mm) => Object.keys(MM).find((k) => Math.abs(MM[k] - mm) < 1e-6) || '';

export function unitOfBytes(bytes) {
  try { return lengthUnit(new Doc(bytes))?.key ?? null; } catch (e) { return null; }
}
export function inUnit(bytes, unit, name = 'model.ifc') {
  if (!unit) return { bytes, changed: false, from: null, to: null };
  if (!UNITS.includes(unit)) return { error: 'fixup.unit.badunit' };
  const r = run('change-unit', [{ name, bytes }], { unit });
  if (!r.ok) return { error: r.refused?.code || 'fixup.unreadable' };
  if (r.none || !r.files.length) return { bytes, changed: false, from: unit, to: unit };
  return { bytes: r.files[0].bytes, changed: true, from: r.plan.lines.find((l) => l.code === 'fixup.unit.change')?.from ?? null, to: unit };
}
