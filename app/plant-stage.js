/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plant-stage.js — "Show planting at" in BimCraft: one choice for the project, kept in the model (IfcProject, set
 * CadCraft_ProjectPlanting.ShowAt), and which elements are plants of the plant list. Pictures and hand-offs resize those
 * (render-bim.js); the model itself keeps the sizes it was placed at. No DOM.
 */
import { ids, val } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { readPlants, stageScale, yearsRange, STAGES } from './plants/plants.js';

export const STAGE_PSET = 'CadCraft_ProjectPlanting';
let SPECIES = null;   // Map key → species, once loaded

/** The plant list: the Library's when reachable, else the bundled one. Call before a picture is made. */
export async function loadSpecies() {
  if (SPECIES) return SPECIES;
  try {
    const seed = readPlants(await (await fetch(new URL('./plants/plants-seed.json', import.meta.url))).json()).library.species;
    let all = seed;
    try { const { loadPlants } = await import('./plants/plants-live.js'); all = (await loadPlants({ seed })).species; } catch { /* the bundled list */ }
    SPECIES = new Map(all.map((s) => [s.key, s]));
  } catch { return new Map(); }
  return SPECIES;
}

/** { object id → { set name → { property: value } } } for the sets named in `names`. */
function setsNamed(api, mid, names) {
  const out = new Map();
  for (const rid of ids(api, mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = api.GetLine(mid, rid, false), d = r?.RelatingPropertyDefinition?.value;
    const ps = d ? api.GetLine(mid, d, false) : null, name = ps ? val(ps.Name) : '';
    if (!names.includes(name)) continue;
    const props = {};
    for (const h of ps.HasProperties || []) { const p = api.GetLine(mid, h.value, false); if (p?.Name) props[val(p.Name)] = val(p.NominalValue); }
    for (const h of r.RelatedObjects || []) { if (!out.has(h.value)) out.set(h.value, {}); out.get(h.value)[name] = props; }
  }
  return out;
}

/** The elements that are plants of the list: Map id → { sp, from: the size it was placed at }. */
export function plantElements(api, mid, species = SPECIES) {
  const out = new Map();
  if (!species) return out;
  for (const [id, sets] of setsNamed(api, mid, ['CadCraft_SourceAttributes', 'CadCraft_Tree'])) {
    const src = sets.CadCraft_SourceAttributes, sp = species.get(String(src?.['CC-PLANT-KEY'] || sets.CadCraft_Tree?.Species || ''));
    if (sp) out.set(id, { sp, from: src?.['CC-PLANT-SIZE'] === 'plant' ? 'plant' : 'mature' });
  }
  return out;
}
/** Map id → { s, h }: what each plant is multiplied by to show it at `stage`. */
export const plantScales = (api, mid, stage) => new Map([...plantElements(api, mid)].map(([id, p]) => [id, stageScale(p.sp, stage, p.from)]));
export const stageYears = (plants) => ({ young: yearsRange(plants.map((p) => p.sp), 'young'), established: yearsRange(plants.map((p) => p.sp), 'established') });

export function readStage(api, mid) {
  const id = ids(api, mid, 'IFCPROJECT')[0];
  const v = setsNamed(api, mid, [STAGE_PSET]).get(id)?.[STAGE_PSET]?.ShowAt;
  return STAGES.includes(v) ? v : 'mature';
}
/** A model change (IfcEditor.modelChange) that keeps the choice in the file. */
export function stageOp(stage) {
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => { const id = ids(ed.api, ed.mid, 'IFCPROJECT')[0]; w.upsertPset(id, STAGE_PSET, [['ShowAt', 'IFCLABEL', STAGES.includes(stage) ? stage : 'mature']]); return { id }; });
  };
}
