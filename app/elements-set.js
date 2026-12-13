/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * elements-set.js — 0.14 MW.511 lane 1: elements_set, the tool that changes a name (Name, Description, ObjectType, Tag) or ONE property
 * value on MANY elements in one call, as ONE undo step "Assistant: set X on N elements". The elements come as a list of GlobalIds or a
 * filter (the shape elements_find takes; its own matcher, findKeys, finds them). dryRun: true says what would change (the count and the
 * first 50 elements, value before and after) and changes nothing. What cannot take the change is listed in `skipped` with the reason
 * element_set gives for one element, in the same words.
 *
 *   elementsSetTool({ env, E, productIds, FILTERS }) → one tool definition (agents.js adds it to modelTools)
 *     env = the modelTools env (ed(), busy(), index() → the property index or null, refresh())
 *
 * The property of each element is found through ONE lookup built for the call (the element → property sets map and the type map are
 * read once), not one scan of the model per element. A property set that several elements share is copied for an element by IfcEditor
 * (copy-on-write, as element_set does) when it changes.
 */
import { EDITABLE_ATTRS } from './ifc-edit.js';
import { ids as idsOf, val } from './ifc-util.js';
import { findKeys } from './bim-agent.js';
import { snapshotModel, changeOpening } from './model-ops.js';
import { swapWallType, swapList } from './wall-typeswap.js';
import { DOOR_TYPES, WINDOW_TYPES, openingType, openingTypeName } from './model-openings.js';
import { ModelWriter } from './model-write.js';
import { mergeJournals } from './trust-agents.js';
import { moveToLevel, setMaterial, planMove, planMaterial } from './model-relevel.js';   // 0.15 MW.619
import { readLevels } from './model-levels.js';
import { readMaterials } from './project-materials.js';
import { planSize, setSizes, SIZE_FIELDS } from './elements-size.js';   // 0.15 MW.619 resume

export const MAX_ELEMENTS = 20000;
const PREVIEW = 50;

/** One lookup of "where is property `name` of element `id`" for a whole call; the same order and answer as propRef in agents.js. */
function resolver(ed) {
  const api = ed.api, mid = ed.mid, lc = (x) => String(x ?? '').toLowerCase();
  ed.index();
  const own = new Map();   // element id → [property set ids] (in the order propRef walks them)
  for (const [psetId, rels] of ed.relsByPset) {
    for (const rid of rels) for (const h of api.GetLine(mid, rid, false).RelatedObjects || []) { if (!own.has(h.value)) own.set(h.value, []); own.get(h.value).push(psetId); }
  }
  const typeOf = new Map();   // element id → type id
  for (const rid of idsOf(api, mid, 'IFCRELDEFINESBYTYPE')) {
    const rel = api.GetLine(mid, rid, false);
    if (rel.RelatingType) for (const h of rel.RelatedObjects || []) typeOf.set(h.value, rel.RelatingType.value);
  }
  const psets = new Map();   // property set id → { name, props: [{ propId, name, single }] }
  const pset = (psetId) => {
    let p = psets.get(psetId);
    if (p === undefined) {
      const ps = api.GetLine(mid, psetId, false);
      p = ps && ps.HasProperties ? { name: val(ps.Name), props: ps.HasProperties.map((h) => { const x = api.GetLine(mid, h.value, false); return x ? { propId: h.value, name: val(x.Name), single: !!x.NominalValue } : null; }).filter(Boolean) } : null;
      psets.set(psetId, p);
    }
    return p;
  };
  const look = (psetId, fromType, set, name) => {
    const p = pset(psetId);
    if (!p || (set && lc(p.name) !== lc(set))) return null;
    const x = p.props.find((q) => lc(q.name) === lc(name));
    return x ? { psetId, propId: x.propId, fromType, setName: p.name, propName: x.name, single: x.single } : null;
  };
  return (id, set, name) => {
    for (const psetId of own.get(id) || []) { const r = look(psetId, false, set, name); if (r) return r; }
    const ty = typeOf.get(id);
    if (ty !== undefined) for (const h of api.GetLine(mid, ty, false)?.HasPropertySets || []) { const r = look(h.value, true, set, name); if (r) return r; }
    return null;
  };
}

export function elementsSetTool({ env, E, productIds, FILTERS }) {
  const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
  /** typeName: a wall type (swapped as Properties › Wall type does, one op), or a door or window type (changeOpening each, journals merged). Others are skipped. */
  const typeChange = async (ed, guids, P, a) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid), snap = snapshotModel(ed), ask = String(a.typeName).trim().toLowerCase();
    const walls = new Map(snap.walls.map((x) => [x.guid, x])), opens = new Map(snap.openings.map((x) => [x.guid, x]));
    const wt = swapList(w, snap.walls.map((x) => x.guid)).find((r) => r.key.toLowerCase() === ask || String(r.name).toLowerCase() === ask);
    const ot = [...DOOR_TYPES, ...WINDOW_TYPES].find((r) => r.key.toLowerCase() === ask || String(openingTypeName(r) || '').toLowerCase() === ask);
    if (!wt && !ot) throw new Error('No type "' + a.typeName + '". Wall types: ' + swapList(w, []).map((r) => r.key).join(', ') + '. Door and window types: ' + [...DOOR_TYPES, ...WINDOW_TYPES].map((r) => r.key).join(', ') + '. Nothing changed.');
    const kind = wt ? 'wall' : ot.kind, skipped = [], plan = [];
    for (const g of guids) {
      if (!P.has(g)) { skipped.push({ guid: g, reason: 'No element with GlobalId ' + g + '.' }); continue; }
      const x = kind === 'wall' ? walls.get(g) : opens.get(g);
      if (!x || (kind !== 'wall' && x.kind !== kind)) { skipped.push({ guid: g, reason: 'not built for this kind: a ' + kind + ' type ("' + a.typeName + '") is set on ' + kind + 's drawn with BimCraft\'s tools only.' }); continue; }
      plan.push({ guid: g, same: x.typeKey === (wt ? wt.key : ot.key), before: x.typeKey, after: wt ? wt.key : ot.key });
    }
    return { kind, key: wt ? wt.key : ot.key, plan, skipped };
  };
  return {
    name: 'elements_set', group: 'edit', rollbackPreview: true, title: 'Set a name or property on many elements',
    description: 'Change one thing on many elements in one call, as ONE undo step ("Assistant: set X on N elements"): an attribute (Name, Description, ObjectType, Tag), or one property value by its name (and set name, when two sets have it). Give the elements as guids (at most ' + MAX_ELEMENTS + ') or as a filter (class, storey, name, property, rules, mode: the same as elements_find). The value keeps the property\'s IFC type. Elements that cannot take the change are not changed and come back in `skipped` with the reason (the reasons element_set gives): a value that is not a single value, a property of the element\'s type (needs type: true), no such property, an element that is not in the model. dryRun: true changes nothing and returns the count and the first ' + PREVIEW + ' elements with the value before and after. The person must not be in the middle of a command.',
    inputSchema: obj({
      guids: { description: 'GlobalIds of the elements (or give filter).', type: 'array', items: { type: 'string', minLength: 1, maxLength: 64 }, minItems: 1, maxItems: MAX_ELEMENTS },
      filter: { description: 'Which elements, as elements_find takes it (or give guids).', ...obj({ ...FILTERS }) },
      typeName: { description: 'Instead of an attribute or property: set the type, by key or name: a wall type (wall_types_list), a door or window type. Only walls, doors and windows drawn with BimCraft\'s tools take it; any other element is skipped with "not built for this kind". A door or window type goes on doors or windows only, a wall type on walls only. The GlobalIds stay.', type: 'string', minLength: 1, maxLength: 100 },
      level: { description: 'Instead of an attribute or property: move the elements to this level (its name or GlobalId; levels_list). Walls (with their doors and windows), columns, beams, drawn floors, placed library items and devices, stairs, ramps, railings and roof planes move (stairs and ramps only with keep offset); any other element is skipped with the reason. Pinned elements and elements already there are skipped too. `keep` says what stays the same.', type: 'string', minLength: 1, maxLength: 100 },
      keep: { description: 'With level: height (the default) keeps each element at the same height in the building, its offset from the new level changes; offset keeps its offset from its level, so it moves up or down with the level and a top that follows the level above follows the level the same number up.', type: 'string', enum: ['height', 'offset'], default: 'height' },
      material: { description: 'Instead of an attribute or property: set this project material (its name or id, from the project\'s materials) as the material of the elements, with its colour. Elements whose material is made of layers by their type (walls, typed floors) are skipped: change their type.', type: 'string', minLength: 1, maxLength: 100 },
      size: { description: 'Instead of an attribute or property: set sizes in millimetres, each by the same change Properties makes: a wall\'s height; a door\'s or window\'s width and height (a window\'s sill too); a niche\'s width and height; a column\'s or beam\'s width and depth (a round column: diameter); a drawn floor\'s thickness. Elements whose size comes from their type or section (a typed wall\'s or floor\'s thickness, a steel section), elements of another kind, and sizes under the least Properties takes are skipped with the reason. The GlobalIds stay.', ...obj(Object.fromEntries(SIZE_FIELDS.map((k) => [k, { type: 'number', minimum: 0, maximum: 100000 }]))) },
      attribute: { description: 'Which attribute to change: Name, Description, ObjectType or Tag.', type: 'string', enum: EDITABLE_ATTRS },
      set: { description: 'Name of the property set that holds the property.', type: 'string', maxLength: 255 },
      property: { description: 'Name of the property to set.', type: 'string', minLength: 1, maxLength: 255 },
      value: { description: 'The new value; null removes the attribute or empties the property.', type: ['string', 'number', 'boolean', 'null'] },
      type: { description: 'true changes the property of the elements\' type instead of the element (default false).', type: 'boolean', default: false },
      dryRun: { description: 'true = say what would change, change nothing.', type: 'boolean', default: false },
    }),
    run: async (a) => {
      const ed = E();
      if ([a.attribute, a.property, a.typeName, a.level, a.material, a.size].filter(Boolean).length !== 1) throw new Error('Give an attribute, a property, a typeName, a level, a material or a size, one of them.');
      if (!a.guids === !a.filter) throw new Error('Give the elements: guids or filter, one of them.');
      if (env.busy?.()) throw new Error('The person is ' + env.busy() + ': try again when they finish.');
      const P = productIds(ed);
      let guids;
      if (a.guids) guids = [...new Set(a.guids)];
      else {
        const ix = env.index?.();
        if (!ix) throw new Error('A filter needs the model\'s property index, which this window does not have: give guids.');
        const keys = findKeys(ix, a.filter);
        if (!keys) throw new Error('The filter says nothing: give class, storey, name, property or rules.');
        guids = keys.map((k) => ix.value('guid', k - ix.keyBase)).filter(Boolean);
      }
      if (guids.length > MAX_ELEMENTS) throw new Error(guids.length + ' elements match: at most ' + MAX_ELEMENTS + ' in one call. Narrow the filter. Nothing changed.');
      if (!guids.length) throw new Error('No element matches. Nothing changed.');
      if (a.size) {   // 0.15 MW.619 resume: sizes, by the ops Properties uses
        const w = new ModelWriter(ed.W, ed.api, ed.mid);
        let pl;
        try { pl = planSize(w, { guids, size: a.size }); } catch (e) { throw new Error(e.key === 'sizes.err.range' ? 'size ' + e.field + ' must be from ' + e.min + ' to ' + e.max + ' mm. Nothing changed.' : e.key === 'sizes.err.field' ? 'No size "' + e.field + '". Sizes: ' + SIZE_FIELDS.join(', ') + '. Nothing changed.' : 'Give at least one size (' + SIZE_FIELDS.join(', ') + '). Nothing changed.'); }
        if (a.dryRun) return { dryRun: true, changed: 0, wouldChange: pl.would.length, unchanged: pl.same, skipped: pl.skipped, preview: pl.would.slice(0, PREVIEW) };
        if (!pl.would.length) return { changed: 0, unchanged: pl.same, skipped: pl.skipped, undo: null };
        const text = 'set size on ' + pl.would.length + (pl.would.length === 1 ? ' element' : ' elements');
        let res = null;
        const mk = setSizes({ guids: pl.would.map((x) => x.guid), size: a.size });
        await env.apply(text, (editor) => { res = mk(editor); return res; });
        return { changed: res.changed.length, unchanged: pl.same, skipped: [...pl.skipped, ...res.skipped], undo: 'Assistant: ' + text };
      }
      if (a.level || a.material) {   // 0.15 MW.619: move to a level / set the material
        const w = new ModelWriter(ed.W, ed.api, ed.mid);
        let levelGuid = null, matId = null;
        if (a.level) {
          const ask = String(a.level).trim().toLowerCase(), lv = readLevels(w).find((l) => l.guid === a.level || l.name.toLowerCase() === ask);
          if (!lv) throw new Error('No level "' + a.level + '". Levels: ' + readLevels(w).map((l) => l.name).join(', ') + '. Nothing changed.');
          levelGuid = lv.guid;
        } else {
          const ask = String(a.material).trim().toLowerCase(), m = readMaterials(w).find((x) => x.id === a.material || x.name.toLowerCase() === ask);
          if (!m) throw new Error('No project material "' + a.material + '". Materials: ' + readMaterials(w).map((x) => x.name).join(', ') + '. Nothing changed.');
          matId = m.id;
        }
        const plan = a.level ? planMove(w, { guids, level: levelGuid, keep: a.keep === 'offset' ? 'offset' : 'height' }) : planMaterial(w, { guids, material: matId });
        const why = (x) => ({ ...x, reason: ({ same: 'already on that level', none: 'No element with this GlobalId.', kind: 'not an element that can be moved to a level', pinned: 'pinned', layers: 'its material is made of layers by its type: change its type', height: 'it stands on its level\'s floor and has no offset to keep a height with: use keep offset' })[x.why] || x.why });
        if (a.dryRun) return { dryRun: true, changed: 0, wouldChange: plan.would.length, skipped: plan.skipped.map(why), preview: plan.would.slice(0, PREVIEW) };
        if (!plan.would.length) return { changed: 0, skipped: plan.skipped.map(why), undo: null };
        const text = a.level ? 'move ' + plan.would.length + (plan.would.length === 1 ? ' element' : ' elements') + ' to level ' + a.level : 'set material ' + a.material + ' on ' + plan.would.length + (plan.would.length === 1 ? ' element' : ' elements');
        let res = null;
        const mk = a.level ? moveToLevel({ guids: plan.would.map((x) => x.guid), level: levelGuid, keep: a.keep === 'offset' ? 'offset' : 'height' }) : setMaterial({ guids: plan.would.map((x) => x.guid), material: matId });
        await env.apply(text, (editor) => { res = mk(editor); return res; });
        return { changed: a.level ? res.moved.length : res.changed.length, skipped: [...plan.skipped, ...res.skipped].map(why), undo: 'Assistant: ' + text };
      }
      if (a.typeName) {
        const T = await typeChange(ed, guids, P, a), todoT = T.plan.filter((p) => !p.same);
        if (a.dryRun) return { dryRun: true, changed: 0, wouldChange: todoT.length, unchanged: T.plan.length - todoT.length, skipped: T.skipped, preview: todoT.slice(0, PREVIEW).map((p) => ({ guid: p.guid, before: p.before, after: p.after })) };
        if (!todoT.length) return { changed: 0, unchanged: T.plan.length, skipped: T.skipped, undo: null };
        const text = 'set type ' + T.key + ' on ' + todoT.length + (todoT.length === 1 ? ' element' : ' elements');
        if (T.kind === 'wall') await env.apply(text, swapWallType(todoT.map((p) => p.guid), T.key));
        else {
          await env.apply(text, (editor) => {
            let journal = null;
            for (const p of todoT) journal = mergeJournals(journal, changeOpening(p.guid, { typeKey: T.key })(editor).journal);
            return { id: null, ids: [], journal };
          });
        }
        return { changed: todoT.length, unchanged: T.plan.length - todoT.length, skipped: T.skipped, undo: 'Assistant: ' + text };
      }
      if (a.value === undefined) throw new Error('Give the value (null removes it).');
      const what = a.attribute || null;
      const find = a.property ? resolver(ed) : null;
      const plan = [], skipped = [];
      let label = what;
      for (const guid of guids) {
        const id = P.get(guid);
        if (!id) { skipped.push({ guid, reason: 'No element with GlobalId ' + guid + '.' }); continue; }
        try {
          if (what) {
            const line = ed.api.GetLine(ed.mid, id, false), cur = line[what] && line[what].value !== undefined ? line[what].value : null;
            const next = a.value === null || a.value === undefined || String(a.value).trim() === '' ? null : String(a.value);
            plan.push({ guid, id, before: cur, after: next, same: next === cur });
          } else {
            const ref = find(id, a.set, a.property);
            if (!ref) throw new Error('Element ' + guid + ' has no property "' + a.property + '"' + (a.set ? ' in "' + a.set + '"' : '') + '.');
            if (!ref.single) throw new Error(ref.setName + '.' + ref.propName + ' is not a single value (a list, an enumeration or a table): it cannot be set here.');
            if (ref.fromType && !a.type) throw new Error(ref.setName + '.' + ref.propName + ' belongs to the element\'s type: setting it changes every element of that type. Pass type: true to do that.');
            const nom = ed.api.GetLine(ed.mid, ref.propId, false).NominalValue;
            const typed = ed.typedValue(nom, a.value === null ? '' : String(a.value));
            label = label || ref.setName + '.' + ref.propName;
            plan.push({ guid, id, ref, before: nom.value, after: typed.value, same: typed.value === nom.value });
          }
        } catch (e) { skipped.push({ guid, reason: String(e?.message || e) }); }
      }
      const todo = plan.filter((p) => !p.same);
      const show = (v) => (v === undefined ? null : v);
      if (a.dryRun) {
        return { dryRun: true, changed: 0, wouldChange: todo.length, unchanged: plan.length - todo.length, skipped,
          preview: todo.slice(0, PREVIEW).map((p) => ({ guid: p.guid, before: show(p.before), after: show(p.after) })), ...(todo.length > PREVIEW ? { previewOf: PREVIEW } : {}) };
      }
      if (!todo.length) return { changed: 0, unchanged: plan.length, skipped, undo: null };
      const mark = ed.changes.length;
      for (const p of todo) {
        if (what) ed.setAttribute(p.id, what, a.value);
        else ed.setProperty(p.id, p.ref, a.value === null ? '' : String(a.value));
      }
      const text = 'Assistant: set ' + (label || 'value') + ' on ' + todo.length + (todo.length === 1 ? ' element' : ' elements');
      const step = ed.group(mark, text);
      if (step) step.label = text;
      env.refresh?.();   // once, at the end: the Changes list, Save as IFC and the Properties panel follow
      return { changed: todo.length, unchanged: plan.length - todo.length, skipped, undo: step ? text : null };
    },
  };
}
