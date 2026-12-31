/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mui-schedules.js: model-ui.js's 4 bindings for this topic, moved out of mountModel() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountMuiSchedules(ctx) is called once by mountModel(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountModel() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { gutterSchedule } from './res-gutter-schedule.js';   // 0.15 MW.613
import { loopsOf } from './model-ops.js';
import { t } from './i18n.js';
import { fmtLen, fmtArea, unitMark, isMetric } from './model-units.js';
import { rules } from './rules-hook.js';
import { schedules } from './model-schedule.js';
import { roomUseSchedule } from './area-schemes.js';   // MW.1024
import { USE_PSET } from './load-takedown-read.js';
import { numbersOf } from './element-numbers.js';   // MW.492
import { readStyle } from './work-style.js';
import { assemblySchedules } from './assembly-schedule.js';
import { ModelWriter } from './model-write.js';
import { el } from './ui-util.js';
import { typeName } from './model-walls.js';
import { materialBackground } from './project-materials.js';
import { mergeSchedules } from './imported-docs.js';   // #1993
import { lenFor } from './object-units.js';   // 0.13 MU.3: units per object
import { openedSchedules, openedSizes } from './imported-host.js';
import { furnitureSchedule, withModelColumns } from './schedule-model-cells.js';   // MW.860
import { envelopeFor, decorateEnvelope, ENV } from './envelope-schedule-ui.js';   // 0.14 MW.326
import { roomLoadsFor, roomLoadsDetailFor, decorateRoomLoads } from './room-loads-ui.js';   // 0.15 MW.617
import { deliverableSchedules } from './deliverables.js';   // 0.14 MW.339

export function mountMuiSchedules(mc) {
  const { ui, S, exts, PR, ed, kb, projectWallType, host } = mc;

  // 0.7.1 → 0.8 (docs/0.8-PROBLEMS-SPEC.md § Regulations): the regulations add-on's check as a live source of the shell's Problems (manifest
  // "problems") — re-checked a moment after each edit (the store's debounce and budget), gone when the add-on is switched off; core BimCraft
  // knows no regulations, it only asks the provider (rules-hook.js problems). Draw's stairs and rooms are found again by GlobalId (problemKeys).
  function rulesCtx() {
    const loops = new Map();
    for (const l of S.data?.levels || []) if ((S.data.derived?.spaces || []).some((x) => x.storey === l.id)) loops.set(l.id, l.id === S.level && S.loops ? S.loops : loopsOf(ed(), l.id));
    const levelName = (id) => S.data?.levels.find((l) => l.id === id)?.name || '';
    return { snap: S.data, loops, stairs: exts.flatMap((x) => x.ruleStairs?.() || []), levelName, stairWord: t('res.stair'), fmtLen: (mm) => fmtLen(mm, S.units) };
  }
  function regsSource() {
    const P = window.ccProblems, p = rules();
    if (!P || typeof p?.problems !== 'function') { PR.src?.dispose(); PR.src = null; return; }
    PR.src ||= P.source({
      id: 'bimcraft.regs', kind: 'regulation', label: t('problems.src.regs'), debounceMs: 400,
      run: () => {
        if (!S.on || !S.data || !ed()) return null;   // Draw off: what was found stays until it is on again
        const ctx = rulesCtx(), k = kb();
        PR.keys.clear();
        for (const sp of S.data.derived?.spaces || []) if (sp.guid) PR.keys.set(sp.guid, [k + sp.id]);
        for (const st of ctx.stairs) if (st.guid && st.id != null) PR.keys.set(st.guid, [k + st.id]);
        return rules()?.problems?.(ctx) || [];
      },
    });
    PR.src.invalidate();
  }

  /** MW.492: the element numbers of the walls (a model that cannot be read gives none: the column is then left out). */
  function numberMap() {
    try { return ed() && ed().mid != null && S.data ? numbersOf(new ModelWriter(ed().W, ed().api, ed().mid), [...S.data.walls, ...S.data.openings].map((x) => x.id)) : null; } catch (e) { return null; }
  }
  function scheduleData() {
    const loops = new Map();
    for (const l of S.data?.levels || []) if ((S.data.derived?.spaces || []).some((x) => x.storey === l.id)) loops.set(l.id, l.id === S.level && S.loops ? S.loops : loopsOf(ed(), l.id));
    const all = schedules(S.data, loops, { fmtLen: (mm) => fmtLen(mm, S.units), fmtArea: (mm2) => fmtArea(mm2, S.units), t, unit: unitMark(S.units), countBy: readStyle().count, numbers: numberMap() });   // 0.9 D8.12-C; MW.492
    if (ed() && ed().mid != null) Object.assign(all, assemblySchedules(new ModelWriter(ed().W, ed().api, ed().mid)));   // tests-10: an editor with no IFC model open yet (mid null) has no assemblies to list; the writer threw "No IFC model is open with id null" on every scene build
    // 0.8 REG.1: the model against the building regulations a regulations add-on says are in force (core knows none)
    {
      const levelName = (id) => S.data?.levels.find((l) => l.id === id)?.name || '';
      const sc = rules()?.schedule?.({ snap: S.data, loops, stairs: exts.flatMap((x) => x.ruleStairs?.() || []), levelName, stairWord: t('res.stair'), fmtLen: (mm) => fmtLen(mm, S.units) });
      if (sc && typeof sc.key === 'string') all[sc.key] = sc;
    }
    try { const gs = gutterSchedule(S.data?.derived?.roofs, S.data?.levels || [], { fmtLen: (mm) => fmtLen(mm, S.units), units: S.units, t }); if (gs) all.gutters = gs; } catch (e) { console.error(e); }   // 0.15 MW.613: the Gutters and downpipes schedule
    for (const x of exts) Object.assign(all, x.schedules?.() || {});   // extensions' schedules (res-ui.js: the lumber cut list)
    // #1993 (after the extensions: quantities-ui.js gives its own Walls by type): a model opened from another program has its own doors, windows, walls and rooms (IfcSpace): they are listed too (imported-docs.js)
    try {
      const skip = new Set([...(S.data?.walls || []), ...(S.data?.openings || []), ...(S.data?.derived?.spaces || [])].map((x) => x.id));
      const L = (mm) => fmtLen(mm, S.units), A2 = (mm2) => fmtArea(mm2, S.units);
      const own = S.data?.ownUnits;   // MU.3
      mergeSchedules(all, openedSchedules(host, { skip, levels: S.data?.levels || [], fmtLen: L, fmtArea: A2, units: S.units, own }), { fmtLen: L, fmtArea: A2, t, lenOf: lenFor(own, S.units, L) });
    } catch (e) { console.error(e); }
    // MW.860: the furniture schedule, then the material and size columns (after the opened file's rows are in)
    if (ed() && ed().mid != null && S.data) {
      const o = { t, fmtLen: (mm) => fmtLen(mm, S.units), unit: unitMark(S.units), levels: S.data.levels };
      try { all.furniture = furnitureSchedule(ed(), { ...o, shapeOf: (ids) => openedSizes(host, ids) }); } catch (e) { console.error(e); }
      try { withModelColumns(all, ed(), o); } catch (e) { console.error(e); }
    }
    try { const e = envelopeFor(host, { fmtArea: (mm2) => fmtArea(mm2, S.units) }); all.envelope = e; } catch (e) { console.error(e); }   // 0.14 MW.326: the Envelope schedule, from the loads' own rows
    try { all.roomloads = roomLoadsFor(host, { fmtArea: (mm2) => fmtArea(mm2, S.units), fahrenheit: !isMetric(S.units) }); } catch (e) { console.error(e); }   // 0.15 MW.617: the Room loads schedule
    try { all.roomloadsdetail = roomLoadsDetailFor(host); } catch (e) { console.error(e); }   // MW.1288
    try { if (ed() && ed().mid != null) Object.assign(all, deliverableSchedules(new ModelWriter(ed().W, ed().api, ed().mid), { t })); } catch (e) { console.error(e); }   // 0.14 MW.339: the deliverables list and matrix, to place on a sheet
    for (const x of exts) x.scheduleColumns?.(all);   // 0.10 BK.94: optional classification columns (classify-ui.js)
    // MW.1024: the Rooms schedule says each room's use (the one the load takedown reads) and adds the area per use
    try {
      if (all.rooms && ed() && ed().mid != null) {
        const w = new ModelWriter(ed().W, ed().api, ed().mid);
        all.rooms = roomUseSchedule(all.rooms, (id) => w.readPset(id, USE_PSET)?.OccupancyType, (mm2) => fmtArea(mm2, S.units), { use: t('spaces.f.use'), none: t('spaces.use.none'), sum: (u) => t('spaces.sum.use', { use: u }) });
      }
    } catch (e) { console.error(e); }
    return all;
  }
  function renderSchedule() {
    if (!ui.sched || !S.on || !S.data) return;
    const all = scheduleData(), sc = all[S.sched];
    ui.sched.parentElement?.querySelector(':scope > [data-cc-block]')?.remove();   // MW.1473: the Room loads checked mark under the box
    for (const key of ['assemblies','materialLegend']) if (!ui.schedKind.querySelector('option[value="'+key+'"]')) ui.schedKind.append(el('option', {value:key}, all[key].title));
    for (const key of ['wfaces', 'wfacetotals', 'wfacerooms', 'sweeps', 'sofas', 'gutters']) if (all[key] && !ui.schedKind.querySelector('option[value="'+key+'"]')) ui.schedKind.append(el('option', {value:key}, all[key].title));   // 0.11 BK.130: the wall-face finish schedules (only when the file has wall finishes)
    if (all.groundregions?.rows.length && !ui.schedKind.querySelector('option[value="groundregions"]')) ui.schedKind.append(el('option', { value: 'groundregions' }, all.groundregions.title));   // MW.1655
    if (all.furniture && !ui.schedKind.querySelector('option[value="furniture"]')) ui.schedKind.append(el('option', { value: 'furniture', 'data-furniture': '' }, t('model.sch.furniture')));   // MW.860
    if (!ui.schedKind.querySelector('option[value="roomloads"]')) ui.schedKind.append(el('option', { value: 'roomloads', 'data-roomloads': '' }, t('rl.title')));   // 0.15 MW.617
    if (!ui.schedKind.querySelector('option[value="roomloadsdetail"]')) ui.schedKind.querySelector('option[value="roomloads"]').after(el('option', { value: 'roomloadsdetail', 'data-roomloadsdetail': '' }, t('rl.detail.title')));   // MW.1288
    if (!ui.schedKind.querySelector('option[value="envelope"]')) ui.schedKind.append(el('option', { value: 'envelope', 'data-envelope': '' }, t('env.title')));   // 0.14 MW.326
    if (all.regs && !ui.schedKind.querySelector('option[value="regs"]')) ui.schedKind.append(el('option', {value:'regs', 'data-rules': ''}, all.regs.title));   // 0.8 REG.1: the regulations add-on's entry
    if (!sc) return;
    // a row picks what it lists
    const k = kb();
    const xs = exts.find((x) => x.scheduleKeys && (x.schedules?.() || {})[S.sched]);
    const keysOf = (i) => {
      if (sc.rowInfo || S.sched === 'regs') return [];
      if (xs) return xs.scheduleKeys(S.sched, i) || [];
      if (S.sched === 'furniture') return (sc.ids?.[i] || []).map((id) => k + id);   // MW.860
      if (S.sched === 'roomloads' || S.sched === 'roomloadsdetail') return sc.ids?.[i] ? [k + sc.ids[i][0]] : [];
      if (S.sched === 'envelope') return [];
      if (S.sched === 'gutters') return sc.ids?.[i] != null ? [k + sc.ids[i]] : [];   // MW.613: the roof's first part picks the roof
      if (S.sched === 'doors' || S.sched === 'windows') { const kind = S.sched === 'doors' ? 'door' : 'window'; const list = S.data.openings.filter((o) => o.kind === kind); const byRow = sc.rows[i][0]; const o = list.find((x) => x.mark === byRow); return o ? [k + o.id] : []; }
      if (S.sched === 'walls') { const name = sc.rows[i][0]; return S.data.walls.filter((w) => (projectWallType(w.typeKey) ? typeName(projectWallType(w.typeKey)) : w.typeName) === name).map((w) => k + w.id); }
      const sp = (S.data.derived?.spaces || []).find((x) => x.number === sc.rows[i][0]); return sp ? [k + sp.id] : [];
    };
    const table = el('table', {}, el('thead', {}, el('tr', {}, ...sc.head.map((h) => el('th', {}, h)))),
      el('tbody', {}, ...sc.rows.map((r, i) => {
        const info=sc.rowInfo?.[i], group=info?.group;
        const tr = el('tr', { 'data-msched-row': String(i) }, ...r.map((c,j) => {
          const td=el(group?'th':'td', { ...(group?{colSpan:sc.head.length}:{}), style:sc.rowInfo?'white-space:pre-wrap;overflow-wrap:anywhere;max-width:260px;min-width:50px':'' }, c);
          if(S.sched==='materialLegend'&&j===0&&info?.swatch){const m=info.swatch;td.append(el('span', {title:m.kind,'aria-label':m.kind+' symbol',style:`display:block;width:30px;height:14px;border:1px ${m.kind==='missing'?'dashed':'solid'} #777;${m.kind==='membrane'?`height:0;border:0;border-top:3px dashed ${m.color};`:m.kind==='material'?'background:'+materialBackground(m)+';':''}`}));}
          return td;
        }));
        if(!sc.rowInfo)tr.addEventListener('click', () => host.select(keysOf(i)));
        else if(info?.place){tr.style.cursor='pointer';tr.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('bimcraft-plan-at',{detail:info.place})));}   // MW.1491: a regulations row about a door or ramp goes to it
        return tr;
      })),
      sc.total ? el('tfoot', {}, el('tr', {}, ...sc.head.map((_, i) => el('td', {}, sc.total[i] ?? '')))) : null);
    const expand=sc.rowInfo?el('button',{type:'button',className:'btn-line btn-sm-cc','data-schedule-expand':'',onClick:()=>{
      const full=table.cloneNode(true);full.style='width:100%;min-width:900px';
      const dlg=el('dialog',{className:'bc-dialog','data-schedule-expanded':'',style:'width:min(1240px,96vw);max-width:1240px'},
        el('h2',{},sc.title),el('p',{className:'bc-muted'},sc.note),
        el('div',{style:'max-height:70vh;overflow:auto'},full),
        el('button',{type:'button',className:'btn-line btn-sm-cc','data-schedule-close':'',onClick:()=>dlg.close()},t('model.sch.close')));
      dlg.addEventListener('close',()=>dlg.remove());dlg.addEventListener('keydown',e=>e.stopPropagation());host.root.append(dlg);dlg.showModal();
    }},t('model.sch.full')):null;
    ui.sched.replaceChildren(...(sc.note?[el('p',{className:'bc-muted','data-schedule-note':''},sc.note)]:[]),...(expand?[expand]:[]), sc.rows.length ? table : el('p', { className: 'bc-muted' }, t('model.sch.none')));
    for (const x of exts) x.scheduleRendered?.(S.sched, sc, ui.sched);   // 0.10 BK.149 / BK.142 (schedule-layouts-ui.js): the office layout, set-ups, figure links
    if (S.sched === 'roomloads' || S.sched === 'roomloadsdetail') decorateRoomLoads(sc, ui.sched, { host, rerender: () => renderSchedule() });   // 0.15 MW.617
    if (S.sched === 'envelope') decorateEnvelope(sc, ui.sched, { host, fmtArea: (mm2) => fmtArea(mm2, S.units), rerender: () => renderSchedule() });   // 0.14 MW.326: after the layouts drew the table
  }

  // 0.14 MW.326: the loads panel's "Envelope schedule" / "Show in schedule": Draw on, this schedule picked, filtered to a room when one was named
  globalThis.addEventListener?.('cc-bimcraft-envelope', (ev) => {
    if (!S.on && ui.toggle) ui.toggle.click();
    if (!S.on) return;
    ENV.filter = { level: '', kind: '', facing: '', room: String(ev.detail?.room ?? '') };
    S.sched = 'envelope';
    renderSchedule();
    if (ui.schedKind) ui.schedKind.value = 'envelope';
    ui.schedSec?.scrollIntoView?.({ block: 'nearest' });
  });
  // 0.16: linked rooms read, or the loaded links changed: the Room loads schedule follows
  globalThis.addEventListener?.('cc-bimcraft-links', () => { if (S.on && S.sched === 'roomloads') renderSchedule(); });
  // 0.15 MW.617: the loads panel's "Room loads": Draw on, this schedule picked
  globalThis.addEventListener?.('cc-bimcraft-roomloads', () => {
    if (!S.on && ui.toggle) ui.toggle.click();
    if (!S.on) return;
    S.sched = 'roomloads';
    renderSchedule();
    if (ui.schedKind) ui.schedKind.value = 'roomloads';
    ui.schedSec?.scrollIntoView?.({ block: 'nearest' });
  });
  return { regsSource, scheduleData, renderSchedule };
}
