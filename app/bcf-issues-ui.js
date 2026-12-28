/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bcf-issues-ui.js: bimcraft.js's 9 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountBcfIssues(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 * MW.235: the fields (person, due date, priority, labels, type), editing, the filters, several views per issue, BCF 2.1 or 3.0 and
 * Make issues (ST.issuesApi.make(items), called by Check against IDS and the clash results). The rules are in issue-fields.js.
 */
import { ModelWriter } from './model-write.js';   // MW.1639
import { readResponsibilities } from './responsibilities.js';
import { partyControl, lockLine, forPartyChoice } from './party-ui.js';
import { filterTopics } from './party-copy.js';
import { isOthers, partyName } from './party-private.js';
import { tw } from './party-words.js';
import { toIfcPoint, toIfcDir, newGuid, fromIfcPoint, fromIfcDir, writeBcf, readBcf, dueDay, dueStamp } from './bcf.js';
import { isLate, peopleOf, labelsOf, statusesOf, filterSort, editTopic, addView, removeView, moveView, mergeMade } from './issue-fields.js';
import { t } from './i18n.js';
import { bcfIn, bcfOut, mergeTopics } from './issue-markups.js';   // MW.1659: markups drawn over an issue's views
import { mountIssueMarkups } from './issue-markups-ui.js';
import { kw } from './issue-markups-words.js';
import { MAX_PLANES, planeFromPoint } from './section-volume.js';
import { el } from './ui-util.js';
import * as WebIFC from './ifc/api.js';

export function mountBcfIssues(ctx) {
  const { ST, ui, status, guard, afterPick, showProps, models, accountName, authorOf, keepAuthor, clearProps, showMany, entryOf, applySection, sectionOff, download } = ctx;

  // i18n-ignore: the TopicStatus values written to the file; their labels come from the language file
  const STATUSES = [['Open', 'bcf.st.open'], ['In progress', 'bcf.st.progress'], ['Closed', 'bcf.st.closed']];
  // i18n-ignore: the Priority and TopicType values written to the file
  const PRIORITIES = [['Low', 'bcf.pr.low'], ['Normal', 'bcf.pr.normal'], ['High', 'bcf.pr.high'], ['Critical', 'bcf.pr.critical']], TYPES = ['Issue', 'Clash', 'Request', 'Comment'];
  const statusLabel = (v) => { const s = STATUSES.find((x) => x[0] === v); return s ? t(s[1]) : v || ''; };
  const priorityLabel = (v) => { const p = PRIORITIES.find((x) => x[0] === v); return p ? t(p[1]) : v || ''; };
  const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const today = () => { const d = new Date(), two = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); };   // the person's own day
  const me = () => ({ author: authorOf() || accountName() || 'BimCraft', now: nowIso() });
  const pictures = new WeakMap();
  const pictureOf = (snap) => { if (!pictures.has(snap)) pictures.set(snap, URL.createObjectURL(new Blob([snap], { type: snap[0] === 0xff ? 'image/jpeg' : 'image/png' }))); return pictures.get(snap); };
  ST.issueFilter = { person: '', label: '', status: '', due: '', sort: '' };
  ST.issueDraft = null;   // the open editor: { guid, …fields }
  ST.newDraft = null;
  ST.issueView = 0;       // which view of the current issue is on screen
  ST.madeUndo = null;     // Make issues, to take back in one step: { list, said }
  ST.issueColored = false;
  /** GlobalId → key over every open model (built on first use, again after edits). */
  function guidIndex() {
    if (ST.guidKeys) return ST.guidKeys;
    ST.guidKeys = new Map();
    for (const m of models) for (const id of m.model.classOf.keys()) { const g = m.ifc.api.GetLine(m.model.modelID, id).GlobalId?.value; if (g) ST.guidKeys.set(g, m.model.keyBase + id); }
    return ST.guidKeys;
  }
  function guidOf(key) { const e = entryOf(key); if (!e) return null; try { return e.ifc.api.GetLine(e.model.modelID, key - e.model.keyBase).GlobalId?.value || null; } catch (err) { return null; } }
  const frameC = () => ST.refC || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  /** This view as a BCF viewpoint, in the first model's IFC coordinates. */
  function captureViewpoint() {
    const cam = ST.viewer.camera, C = frameC();
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements, dir = [-e[8], -e[9], -e[10]], up = [e[4], e[5], e[6]];
    const v = ST.viewer.vis;
    const guids = (keys) => [...keys].map(guidOf).filter(Boolean);
    const visibility = v.isolated ? { defaultVisible: false, exceptions: guids(v.isolated) } : { defaultVisible: true, exceptions: guids(v.hidden) };
    // BCF holds one convex cut: a free-form volume of several boxes keeps its first (WL.1; the issue form says so)
    const S = ST.viewer.section, planes = S?.groups?.length > 1 ? S.groups[0].map((i) => ST.viewer.clip[i]) : (ST.viewer.clip || []);
    const clipping = planes.map((pl) => {
      const at = pl.normal.clone().multiplyScalar(-pl.constant).toArray();   // the plane's point nearest the origin
      return { location: toIfcPoint(C, at), direction: toIfcDir(C, pl.normal.clone().negate().toArray()) };   // BCF: towards the side cut away
    });
    let snapshot = null;
    try { const url = ST.viewer.snapshot(); const bin = atob(url.split(',')[1]); snapshot = Uint8Array.from(bin, (c) => c.charCodeAt(0)); } catch (err) { snapshot = null; }
    const colors = new Map();
    for (const [key, hex] of ST.viewer.colorMap || []) { const g = guidOf(key); if (!g) continue; const c = String(hex).replace('#', '').toUpperCase(); if (!colors.has(c)) colors.set(c, []); colors.get(c).push(g); }
    return { guid: newGuid(), camera: { kind: 'perspective', viewPoint: toIfcPoint(C, cam.position.toArray()), direction: toIfcDir(C, dir), up: toIfcDir(C, up), fov: cam.fov, aspect: cam.aspect },
      selection: guids(ST.viewer.selection), visibility, coloring: [...colors].filter(([c]) => /^[0-9A-F]{6}$/.test(c)).map(([color, components]) => ({ color, components })), clipping, snapshot };
  }
  /** Put an issue's view back: camera, visibility, pick, colors, section (when it lines up with the model's axes). */
  function showIssue(tp0, at = 0) {
    ST.issueView = Math.max(0, Math.min(at, tp0.viewpoints.length - 1));
    const vp = tp0.viewpoints[ST.issueView];
    ST.currentIssue = tp0.guid;
    if (!vp) { renderIssues(); return; }
    if (vp.view2d) {   // MW.1659: a view of a sheet, plan, section or elevation
      MK.showView(vp.view2d).then((ok) => { if (!ok) status(kw('mk.view.gone'), true); });
      renderIssues();
      return;
    }
    window.bimcraftElevEdit?.close?.();
    ST.modelUi?.need3d?.();   // a view is a camera of the 3D view
    const C = frameC(), idx = guidIndex();
    let missing = 0;
    const keys = (list) => list.map((g) => { const k = idx.get(g); if (k === undefined) missing++; return k; }).filter((k) => k !== undefined);
    const v = ST.viewer.vis;
    v.showAll();
    if (vp.visibility.defaultVisible) v.hide(keys(vp.visibility.exceptions)); else v.isolate(keys(vp.visibility.exceptions));
    ST.viewer.applyVisibility();
    const painted = new Map();
    for (const k of vp.coloring || []) for (const key of keys(k.components)) painted.set(key, '#' + k.color.slice(-6));
    if (painted.size) { ST.viewer.setColors(painted); ST.issueColored = true; } else if (ST.issueColored) { ST.viewer.setColors(null); ST.issueColored = false; }
    ST.viewer.select(keys(vp.selection));
    afterPick();
    if (ST.viewer.selection.size > 1) showMany(); else if (ST.viewer.selection.size) showProps(ST.viewer.selected); else clearProps();
    let clipNote = '';
    if (vp.clipping.length) clipNote = applyBcfClipping(vp.clipping, C) ? '' : t('bcf.clip.skipped');
    else if (ST.cut) sectionOff();
    if (vp.camera) {
      const cam = ST.viewer.camera, c = vp.camera;
      const pos = fromIfcPoint(C, c.viewPoint), dir = fromIfcDir(C, c.direction);
      const center = ST.viewer.box.isEmpty() ? pos : ST.viewer.box.getCenter(cam.position.clone()).toArray();
      const along = Math.max(1, (center[0] - pos[0]) * dir[0] + (center[1] - pos[1]) * dir[1] + (center[2] - pos[2]) * dir[2]);
      if (c.kind === 'orthogonal') {   // no parallel camera here: back off so the same height of the model fills the view
        const d = (c.scale / 2) / Math.tan(cam.fov * Math.PI / 360);
        cam.position.set(pos[0] - dir[0] * d + dir[0] * along, pos[1] - dir[1] * d + dir[1] * along, pos[2] - dir[2] * d + dir[2] * along);
      } else { cam.position.set(...pos); cam.fov = Math.max(10, Math.min(120, c.fov || 60)); }
      cam.updateProjectionMatrix();
      ST.viewer.controls.target.set(cam.position.x + dir[0] * along, cam.position.y + dir[1] * along, cam.position.z + dir[2] * along);
      ST.viewer.controls.update();
      ST.viewer.render();
    }
    renderIssues();
    status(t('bcf.shown', { title: tp0.title || t('bcf.untitled') }) + (missing ? ' ' + t('bcf.missing', { n: missing }) : '') + (clipNote ? ' ' + clipNote : ''));
  }
  /**
   * One plane, or six making a box, along the model's axes → BimCraft's section plane or box. Any other set of planes (up to
   * MAX_PLANES, tilted or not) → a section volume: the whole model's box cut by those planes (WL.1). → false when too many.
   */
  function applyBcfClipping(planes, C) {
    const vplanes = planes.map((p) => ({ at: fromIfcPoint(C, p.location), n: fromIfcDir(C, p.direction).map((x) => -x) }));   // n: towards what is kept
    const axisOf = (n) => { const a = n.map(Math.abs), i = a.indexOf(Math.max(...a)); return a[i] > 0.999 ? i : -1; };
    const lo = ST.viewer.box.min.toArray(), hi = ST.viewer.box.max.toArray();
    if (vplanes.some((p) => axisOf(p.n) < 0) || (vplanes.length !== 1 && vplanes.length !== 6)) {
      if (!vplanes.length || vplanes.length > MAX_PLANES) return false;
      // viewer → IFC from the model's minimum corner: (x, y, z) → (x − lo.x, hi.z − z, y − lo.y); kept normal → outward
      const size = ST.viewer.sizeIfc(), box = { min: [0, 0, 0], max: [...size] };
      const extra = vplanes.map((p) => planeFromPoint([-p.n[0], p.n[2], -p.n[1]], [p.at[0] - lo[0], hi[2] - p.at[2], p.at[1] - lo[1]], box));
      ST.cut = { axis: 'box', cells: [{ box, tilt: {}, planes: extra }], cell: 0 };
      ST.cut.box = ST.cut.cells[0].box;
      applySection();
      return true;
    }
    if (vplanes.length === 1) {
      const p = vplanes[0], i = axisOf(p.n), name = { 1: 'top', 2: 'front', 0: 'side' }[i];
      ST.cut = { axis: name, offset: p.at[i] - lo[i], flip: p.n[i] > 0 };   // SECTION_AXES keep the low side unless flipped
      applySection();
      return true;
    }
    if (vplanes.length === 6) {
      const mn = [...lo], mx = [...hi];
      for (const p of vplanes) { const i = axisOf(p.n); if (p.n[i] > 0) mn[i] = p.at[i]; else mx[i] = p.at[i]; }
      // viewer (x, y up, z) → the box's IFC axes from the model's minimum corner (viewer3d.js setSectionBox)
      ST.cut = { axis: 'box', box: { min: [mn[0] - lo[0], hi[2] - mx[2], mn[1] - lo[1]], max: [mx[0] - lo[0], hi[2] - mn[2], mx[1] - lo[1]] } };
      applySection();
      return true;
    }
    return false;
  }
  // ---- the fields of one issue, for a new one and for the editor
  const draftOf = (tp) => ({ guid: tp?.guid || '', title: tp?.title || '', description: tp?.description || '', status: tp?.status || 'Open', type: tp?.type || 'Issue', priority: tp?.priority || '',
    assignedTo: tp?.assignedTo || '', due: dueDay(tp?.dueDate), labels: [...(tp?.labels || [])], labelText: '', author: authorOf() });
  const bind = (node, d, key) => { node.value = d[key]; node.addEventListener('input', () => { d[key] = node.value; }); node.addEventListener('change', () => { d[key] = node.value; }); return node; };
  const choice = (d, key, list, attrs) => {
    const options = list.some(([v]) => v === d[key]) ? list : [...list, [d[key], d[key]]];   // a value from another program stays choosable
    return bind(el('select', { className: 'select-cc', ...attrs }, options.map(([v, label]) => el('option', { value: v }, label))), d, key);
  };
  const datalist = (id, values) => el('datalist', { id }, values.map((v) => el('option', { value: v })));
  function addLabel(d) {
    for (const l of d.labelText.split(',').map((x) => x.trim()).filter(Boolean)) if (!d.labels.includes(l)) d.labels.push(l.slice(0, 80));
    d.labelText = '';
  }
  function fieldRows(d, textLabel) {
    const title = bind(el('input', { type: 'text', className: 'bc-input', 'data-bcf-f-title': '', maxLength: 200 }), d, 'title');
    const text = bind(el('textarea', { className: 'bc-input', rows: 3, 'data-bcf-f-comment': '', maxLength: 4000 }), d, 'description');
    const person = bind(el('input', { type: 'text', className: 'bc-input', 'data-bcf-f-assigned': '', maxLength: 120, list: 'bc-bcf-people', autocomplete: 'off' }), d, 'assignedTo');
    const due = bind(el('input', { type: 'date', className: 'bc-input', 'data-bcf-f-due': '' }), d, 'due');
    const type = bind(el('input', { type: 'text', className: 'bc-input', 'data-bcf-f-type': '', maxLength: 60, list: 'bc-bcf-types' }), d, 'type');
    const label = bind(el('input', { type: 'text', className: 'bc-input', 'data-bcf-f-label': '', maxLength: 80, list: 'bc-bcf-labels', autocomplete: 'off' }), d, 'labelText');
    const take = () => { addLabel(d); renderIssues(); ui.issues.querySelector('[data-bcf-f-label]')?.focus(); };
    label.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); take(); } });
    return [el('label', {}, t('bcf.f.title'), title), el('label', {}, textLabel, text),
      el('label', {}, t('bcf.f.status'), choice(d, 'status', STATUSES.map(([v, k]) => [v, t(k)]), { 'data-bcf-f-status': '' })),
      el('label', {}, t('bcf.f.assigned'), person), el('label', {}, t('bcf.f.due'), due),
      el('label', {}, t('bcf.f.priority'), choice(d, 'priority', [['', t('bcf.pr.none')], ...PRIORITIES.map(([v, k]) => [v, t(k)])], { 'data-bcf-f-priority': '' })),
      el('label', {}, t('bcf.f.type'), type),
      el('label', {}, t('bcf.f.labels'), el('span', { className: 'bc-find-row' }, label, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-bcf-label-add': '', onClick: take }, t('bcf.f.labels.add')))),
      d.labels.length ? el('p', { className: 'bc-issue-labels' }, d.labels.map((l) => el('span', { className: 'bc-chip', 'data-bcf-label': l }, l,
        el('button', { type: 'button', className: 'bc-forget btn-icon-cc', title: t('bcf.labels.remove', { label: l }), 'aria-label': t('bcf.labels.remove', { label: l }), onClick: () => { d.labels = d.labels.filter((x) => x !== l); renderIssues(); } }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))))) : null,
      datalist('bc-bcf-people', peopleOf(ST.issues)), datalist('bc-bcf-labels', labelsOf(ST.issues)), datalist('bc-bcf-types', TYPES)];
  }
  const fieldsOf = (d, was) => ({ title: d.title.trim(), description: d.description.trim(), status: d.status, type: d.type.trim(), priority: d.priority, labels: d.labels, assignedTo: d.assignedTo.trim(),
    dueDate: was && d.due === dueDay(was.dueDate) ? was.dueDate || '' : dueStamp(d.due) });   // an unchanged day keeps the file's own text

  function newForm() {
    const d = ST.newDraft || (ST.newDraft = draftOf(null));
    const who = bind(el('input', { type: 'text', className: 'bc-input', 'data-bcf-f-author': '', maxLength: 120 }), d, 'author');
    const form = el('form', { className: 'bc-issue-form', 'data-bcf-form': '' }, ...fieldRows(d, t('bcf.f.comment')), el('label', {}, t('bcf.f.author'), who),
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-plot btn-sm-cc' }, t('bcf.f.create')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => { ST.issueForm = false; ST.newDraft = null; renderIssues(); } }, t('bcf.f.cancel'))));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!d.title.trim()) { status(t('bcf.need.title'), true); form.querySelector('[data-bcf-f-title]').focus(); return; }
      keepAuthor(who.value.trim());   // SI.9: the account's own name is not kept as a typed one
      addLabel(d);
      const now = nowIso();
      const vp = MK.capture2d(captureViewpoint());   // MW.1659: a 2D view on screen is what is captured
      const f = fieldsOf(d, null);
      const tp = { guid: newGuid(), ...f, type: f.type || 'Issue', author: who.value.trim() || accountName() || 'BimCraft', created: now, comments: [], viewpoints: [vp] };
      if (f.description) tp.comments.push({ guid: newGuid(), date: now, author: tp.author, text: f.description, viewpoint: vp.guid });
      ST.issues.push(tp);
      ST.issueForm = false; ST.newDraft = null; ST.madeUndo = null;
      ST.currentIssue = tp.guid; ST.issueView = 0;
      renderIssues();
      status(t('bcf.created', { title: tp.title }) + (ST.viewer.section?.groups?.length > 1 ? ' ' + t('bcf.clip.cells') : ''));
    });
    return form;
  }

  /** Swap an issue for its changed copy (issue-fields.js never changes one in place). */
  function put(next) {
    const i = ST.issues.findIndex((x) => x.guid === next.guid);
    if (i < 0) return;
    ST.issues[i] = next;
    ST.madeUndo = null;
    renderIssues();
  }
  // MW.1639: who an issue or a comment is private to; another party's is shown read only
  const writer = () => (ST.editor?.mid != null ? new ModelWriter(ST.editor.W, ST.editor.api, ST.editor.mid) : null);
  const marked = (next) => put({ ...next, modified: nowIso(), modifiedAuthor: me().author });
  function privacyRows(tp) {
    const rows = [];
    const whole = partyControl({ writer, value: tp.privateTo || '', status, label: tw('party.issue'), attr: 'data-party-issue', onChange: (p) => { const next = { ...tp }; if (p) next.privateTo = p; else delete next.privateTo; marked(next); } });
    if (whole) rows.push(whole);
    const list = (tp.comments || []).map((c, i) => {
      const box = partyControl({ writer, value: c.privateTo || '', status, label: tw('party.comment'), attr: 'data-party-comment', onChange: (p) => { const comments = tp.comments.map((x, k) => { if (k !== i) return x; const y = { ...x, guid: x.guid || newGuid() }; if (p) y.privateTo = p; else delete y.privateTo; return y; }); marked({ ...tp, comments }); } });
      return box ? el('li', {}, el('p', { className: 'bc-sub' }, (c.author || '?') + ': ' + c.text), box) : null;
    }).filter(Boolean);
    if (list.length) rows.push(el('ul', { className: 'bc-issue-views', 'data-party-comments': '' }, list));
    return rows;
  }
  const othersIssue = (tp) => { const w = tp.privateTo ? writer() : null; return !!w && isOthers(w, tp.privateTo); };
  function editForm(tp) {
    const d = ST.issueDraft;
    if (othersIssue(tp)) return el('div', { className: 'bc-issue-form', 'data-bcf-edit-form': tp.guid }, lockLine(writer(), tp.privateTo), el('p', { className: 'bc-muted' }, tw('party.readonly', { name: partyName(writer(), tp.privateTo) })), ...privacyRows(tp).slice(1));
    const views = el('ul', { className: 'bc-issue-views', 'data-bcf-views': '' }, tp.viewpoints.map((v, i) => {
      const small = (attr, icon, label, onClick, disabled = false) => el('button', { type: 'button', className: 'bc-forget btn-icon-cc', [attr]: String(i), title: label, 'aria-label': label, disabled, onClick }, el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }));
      return el('li', {},
        el('button', { type: 'button', className: 'bc-linkbtn', 'data-bcf-view-show': String(i), onClick: () => showIssue(tp, i) }, t('bcf.views.one', { i: i + 1 }) + (v.view2d ? ': ' + v.view2d.name : '')),
        small('data-bcf-view-up', 'bi-arrow-up', t('bcf.views.up', { i: i + 1 }), () => { ST.issueView = i - 1; put(moveView(tp, i, -1, me())); }, i === 0),
        small('data-bcf-view-down', 'bi-arrow-down', t('bcf.views.down', { i: i + 1 }), () => { ST.issueView = i + 1; put(moveView(tp, i, 1, me())); }, i === tp.viewpoints.length - 1),
        small('data-bcf-view-remove', 'bi-x', t('bcf.views.remove', { i: i + 1 }), () => { ST.issueView = 0; put(removeView(tp, i, me())); }));
    }));
    const form = el('form', { className: 'bc-issue-form', 'data-bcf-edit-form': tp.guid }, ...fieldRows(d, t('bcf.f.description')),
      ...privacyRows(tp),
      el('p', { className: 'bc-h' }, t('bcf.views.head', { n: tp.viewpoints.length })), views,
      el('p', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-bcf-view-add': '', onClick: () => {
        const next = addView(tp, MK.capture2d(captureViewpoint()), me());
        ST.currentIssue = tp.guid; ST.issueView = next.viewpoints.length - 1;
        put(next);
        status(t('bcf.views.added', { i: next.viewpoints.length, title: tp.title || t('bcf.untitled') }));
      } }, t('bcf.views.add'))),
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', 'data-bcf-edit-save': '' }, t('bcf.f.save')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-bcf-edit-close': '', onClick: () => { ST.issueDraft = null; renderIssues(); } }, t('bcf.f.cancel'))));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!d.title.trim()) { status(t('bcf.need.title'), true); form.querySelector('[data-bcf-f-title]').focus(); return; }
      addLabel(d);
      const next = editTopic(tp, fieldsOf(d, tp), me());
      ST.issueDraft = null;
      if (next === tp) renderIssues(); else { put(next); status(t('bcf.edited', { title: next.title })); }
    });
    return form;
  }

  function filterBar() {
    const f = ST.issueFilter;
    const pick = (key, label, values) => {
      const list = [['', key === 'sort' ? t('bcf.sort.added') : t('bcf.filter.all')], ...values];
      if (!list.some(([v]) => v === f[key])) f[key] = '';
      const sel = el('select', { className: 'select-cc', 'data-bcf-filter': key }, list.map(([v, l]) => el('option', { value: v }, l)));
      sel.value = f[key];
      sel.addEventListener('change', () => { f[key] = sel.value; renderIssues(); ui.issues.querySelector('[data-bcf-filter="' + key + '"]')?.focus(); });
      return el('label', {}, label, sel);
    };
    const own = (values) => values.map((v) => [v, v]);
    return el('div', { className: 'bc-issue-filters', 'data-bcf-filters': '' },
      pick('person', t('bcf.f.assigned'), own([...new Set(ST.issues.map((x) => x.assignedTo).filter(Boolean))].sort())),
      pick('label', t('bcf.f.labels'), own(labelsOf(ST.issues))),
      pick('status', t('bcf.f.status'), statusesOf(ST.issues).map((v) => [v, statusLabel(v)])),
      pick('due', t('bcf.f.due'), [['late', t('bcf.due.late')], ['dated', t('bcf.due.dated')], ['undated', t('bcf.due.undated')]]),
      pick('sort', t('bcf.sort'), [['due', t('bcf.f.due')], ['person', t('bcf.f.assigned')], ['label', t('bcf.f.labels')], ['status', t('bcf.f.status')], ['title', t('bcf.f.title')]]));
  }

  function issueRow(tp) {
    const current = tp.guid === ST.currentIssue, editing = ST.issueDraft?.guid === tp.guid;
    const at = current ? Math.max(0, Math.min(ST.issueView, tp.viewpoints.length - 1)) : 0;
    const snap = tp.viewpoints[at]?.snapshot;
    const day = dueDay(tp.dueDate), late = isLate(tp, today());
    const facts = [tp.assignedTo ? el('span', { 'data-issue-assigned': tp.assignedTo }, t('bcf.assigned', { name: tp.assignedTo })) : null,
      day ? el('span', { 'data-issue-due': day }, t('bcf.due', { date: day })) : null,
      late ? el('span', { className: 'bc-chip bc-chip-late', 'data-issue-late': '' }, t('bcf.late')) : null,
      tp.priority ? el('span', { 'data-issue-priority': tp.priority }, t('bcf.priority', { p: priorityLabel(tp.priority) })) : null,
      ...(tp.labels || []).map((l) => el('span', { className: 'bc-chip', 'data-issue-label': l }, l)),
      tp.privateTo && writer() ? lockLine(writer(), tp.privateTo) : null].filter(Boolean);
    const step = (by, attr, icon, label) => el('button', { type: 'button', className: 'bc-forget btn-icon-cc', [attr]: '', title: label, 'aria-label': label, disabled: at + by < 0 || at + by >= tp.viewpoints.length, onClick: () => showIssue(tp, at + by) }, el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }));
    return el('li', {}, el('div', { className: 'bc-issue' + (current ? ' is-current' : '') + (late ? ' is-late' : ''), 'data-issue': tp.guid },
      snap ? el('img', { src: pictureOf(snap), alt: '' }) : el('span', { className: 'bc-issue-noimg', 'aria-hidden': 'true' }),
      el('div', {}, el('p', { className: 'bc-issue-title' }, el('button', { type: 'button', className: 'bc-linkbtn', 'data-issue-title': tp.guid, onClick: () => showIssue(tp) }, tp.title || t('bcf.untitled'))),
        el('p', { className: 'bc-issue-meta' }, statusLabel(tp.status) + ' · ' + t('bcf.meta', { author: tp.author || '?', date: (tp.created || '').slice(0, 10) })),   // i18n-ignore: a separator
        facts.length ? el('p', { className: 'bc-issue-meta bc-issue-facts' }, facts) : null,
        current && tp.viewpoints.some((v) => v.view2d) ? el('p', { className: 'bc-issue-meta', 'data-issue-views2d': '' }, tp.viewpoints.map((v, i) => (v.view2d ? el('button', { type: 'button', className: 'bc-linkbtn', 'data-issue-view2d': v.view2d.key, onClick: () => showIssue(tp, i) }, v.view2d.name) : null)).filter(Boolean)) : null,   // MW.1659
        el('p', { className: 'bc-issue-btns' },
          el('button', { type: 'button', className: 'btn-line btn-sm-cc bc-issue-show', 'data-issue-show': tp.guid, onClick: () => showIssue(tp) }, t('bcf.show')),
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-issue-edit': tp.guid, 'aria-expanded': String(editing), onClick: () => { ST.issueDraft = editing ? null : draftOf(tp); renderIssues(); } }, t('bcf.edit'))),
        current && tp.viewpoints.length > 1 ? el('p', { className: 'bc-issue-step', 'data-issue-step': String(at) }, step(-1, 'data-view-prev', 'bi-chevron-left', t('bcf.views.prev')), el('span', {}, t('bcf.views.n', { i: at + 1, n: tp.viewpoints.length })), step(1, 'data-view-next', 'bi-chevron-right', t('bcf.views.next'))) : null),
      el('button', { type: 'button', className: 'bc-forget btn-icon-cc', 'aria-label': t('bcf.delete', { title: tp.title }), title: t('bcf.delete', { title: tp.title }), onClick: () => {
        ST.issues = ST.issues.filter((x) => x !== tp); ST.madeUndo = null; if (ST.issueDraft?.guid === tp.guid) ST.issueDraft = null; renderIssues();
      } }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))), current ? MK.row() : null, editing ? editForm(tp) : null);   // MW.1659: the Markup row under the chosen issue
  }

  const bcfVersion = () => { try { return localStorage.getItem('bimcraft.bcf.version') === '3.0' ? '3.0' : '2.1'; } catch (e) { return ST.bcfVersion || '2.1'; } };
  function renderIssues() {
    if (!ui.issues) return;
    if (ST.mode !== 'ifc' || !ST.model) { ui.issues.replaceChildren(el('p', { className: 'bc-muted' }, t('bcf.needs.ifc'))); return; }
    const version = el('select', { className: 'select-cc', 'data-bcf-version': '', 'aria-label': t('bcf.version') }, ['2.1', '3.0'].map((v) => el('option', { value: v }, 'BCF ' + v)));   // i18n-ignore: a format's name
    version.value = bcfVersion();
    version.addEventListener('change', () => { ST.bcfVersion = version.value; try { localStorage.setItem('bimcraft.bcf.version', version.value); } catch (e) { /* this page only */ } });
    const kids = [el('p', { className: 'bc-muted' }, t('bcf.intro')),
      el('div', { className: 'bc-issue-actions' },
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-bcf-new': '', onClick: () => { ST.issueForm = true; ST.issueDraft = null; renderIssues(); ui.issues.querySelector('[data-bcf-f-title]')?.focus(); } }, t('bcf.new')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-bcf-open': '', onClick: () => ui.bcfInput.click() }, t('bcf.open')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-bcf-save': '', disabled: !ST.issues.length, onClick: () => guard(saveIssues) }, t('bcf.save', { n: ST.issues.length })),
        version)];
    {   // MW.1639: "For party" for the issue file: private issues and comments of others are left out
      const choice = forPartyChoice(writer(), 'data-party-bcf');
      const sel = choice.row?.querySelector('select');
      if (sel) { sel.value = ST.bcfForParty || ''; sel.addEventListener('change', () => { ST.bcfForParty = sel.value; }); kids.push(el('p', {}, choice.row)); }
    }
    if (ST.madeUndo) kids.push(el('p', { className: 'bc-note', 'data-bcf-made': '' }, ST.madeUndo.said + ' ',
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-bcf-made-undo': '', onClick: undoMade }, t('bcf.made.undo'))));
    if (ST.issueForm) kids.push(newForm());
    if (!ST.issues.length) kids.push(el('p', { className: 'bc-muted' }, t('bcf.none')));
    else {
      kids.push(filterBar());
      const shown = filterSort(ST.issues, ST.issueFilter, today());
      if (shown.length < ST.issues.length) kids.push(el('p', { className: 'bc-muted', 'data-bcf-filtered': '' }, t('bcf.filter.count', { shown: shown.length, total: ST.issues.length })));
      kids.push(el('ul', { className: 'bc-issues', 'data-issue-list': '' }, shown.map(issueRow)));
    }
    ui.issues.replaceChildren(...kids);
    MK.save();   // MW.1659: the issues are kept in the model
    MK.refreshRows();
  }

  // ---- Make issues (from Check against IDS and the clash results)
  /** A view framed on these elements, with nothing hidden, cut or colored; what was on screen is put back by the caller. */
  function viewOn(components) {
    const idx = guidIndex(), keys = components.map((g) => idx.get(g)).filter((k) => k !== undefined);
    if (!keys.length) return null;
    ST.viewer.select(keys);
    ST.viewer.frameKeys(keys);
    return { ...captureViewpoint(), selection: components };
  }
  function whileFraming(run) {
    const v = ST.viewer, cam = v.camera;
    const was = { position: cam.position.clone(), target: v.controls.target.clone(), near: cam.near, far: cam.far, vis: v.vis.toJSON(), selection: [...(v.selection || [])], colors: v.colorMap };
    v.vis.showAll(); v.applyVisibility();
    if (was.colors) v.setColors(null);
    if (ST.cut) v.setSection(null);
    try { return run(); }
    finally {
      v.vis.load(was.vis); v.applyVisibility();
      if (was.colors) v.setColors(was.colors);
      if (ST.cut) applySection();
      v.select(was.selection);
      cam.position.copy(was.position); v.controls.target.copy(was.target); cam.near = was.near; cam.far = was.far;
      cam.updateProjectionMatrix(); v.controls.update(); v.render();
    }
  }
  /** One issue per item (issue-fields.js), the ones made before updated; one step, taken back with the button. */
  function make(items) {
    if (ST.mode !== 'ifc' || !ST.model) return null;
    if (!items.length) { status(t('bcf.made.nothing')); return null; }
    const before = [...ST.issues];
    const r = whileFraming(() => mergeMade(ST.issues, items, { ...me(), guid: newGuid, view: viewOn }));
    ST.issues = r.topics;
    ST.issueDraft = null;
    const counts = { added: r.added, updated: r.updated, same: r.same };
    const said = t('bcf.made', counts) + (r.removed ? ' ' + t('bcf.made.removed', { n: r.removed }) : '');
    ST.madeUndo = r.added || r.updated || r.removed ? { list: before, said } : null;
    renderIssues();
    status(said + ' ' + t('bcf.made.keep'));
    return r;
  }
  function undoMade() {
    if (!ST.madeUndo) return;
    ST.issues = ST.madeUndo.list;
    ST.madeUndo = null;
    renderIssues();
    status(t('bcf.made.undone'));
  }
  ui.issues?.addEventListener('keydown', (e) => {   // Ctrl+Z with the focus in the Issues pane takes back Make issues first
    if (!ST.madeUndo || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z' || e.target.closest('input, textarea, select')) return;
    e.preventDefault(); e.stopPropagation(); undoMade();
  });
  /** 0.16 MW.1586: findings ([{ title, description, guids }]) saved as a BCF file of their own, one topic each with a view of its elements; the Issues list is not changed. → { n, file } | null */
  async function saveBcfOf(items, what) {
    if (ST.mode !== 'ifc' || !ST.model || !items.length) return null;
    ST.modelUi?.need3d?.();
    const now = new Date().toISOString(), who = me().author;
    const topics = whileFraming(() => items.map((it) => { const vp = viewOn(it.guids); return { guid: newGuid(), title: it.title, description: it.description, status: 'Open', type: 'Issue', author: who, created: now, comments: [], viewpoints: vp ? [vp] : [{ guid: newGuid(), selection: it.guids }] }; }));
    const file = String(models[0]?.name || ST.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, '') + ' ' + String(what).replace(/[\\/:*?"<>|]+/g, ' ') + '.bcf'; // i18n-ignore: file name of the saved BCF
    const proj = ST.ifc.api.GetLineIDsWithType(ST.model.modelID, WebIFC.IFCPROJECT), projGuid = proj.size() ? ST.ifc.api.GetLine(ST.model.modelID, proj.get(0)).GlobalId?.value : null;
    download(file, await writeBcf({ topics: bcfOut(topics), file: { name: models[0]?.name || ST.ifcName, ifcProject: projGuid, date: null }, version: bcfVersion() }), 'application/octet-stream');
    return { n: topics.length, file };
  }
  ST.issuesApi = { make, saveBcf: saveBcfOf };
  async function saveIssues() {
    const proj = ST.ifc.api.GetLineIDsWithType(ST.model.modelID, WebIFC.IFCPROJECT);
    const projGuid = proj.size() ? ST.ifc.api.GetLine(ST.model.modelID, proj.get(0)).GlobalId?.value : null;
    const party = ST.bcfForParty && writer() && readResponsibilities(writer()).parties.some((p) => p.id === ST.bcfForParty) ? ST.bcfForParty : '';   // MW.1639
    const out = party ? filterTopics(ST.issues, party) : { topics: ST.issues, left: { issues: 0, comments: 0 } };
    await MK.pictures(out.topics);   // MW.1659: every view's picture, with its markups
    const bytes = await writeBcf({ topics: bcfOut(out.topics), file: { name: models[0]?.name || ST.ifcName, ifcProject: projGuid, date: null }, version: bcfVersion() });
    const name = (models[0]?.name || ST.ifcName).replace(/\.ifc$/i, '') + ' issues.bcf';
    download(name, bytes, 'application/octet-stream');
    status(t('bcf.saved', { file: name, n: out.topics.length }) + (out.left.issues || out.left.comments ? ' ' + tw('party.bcf.left', out.left) : ''));
  }
  ui.bcfInput?.addEventListener('change', () => {
    const f = ui.bcfInput.files[0];
    ui.bcfInput.value = '';
    if (!f) return;
    guard(async () => {
      let r;
      try { r = await readBcf(new Uint8Array(await f.arrayBuffer())); } catch (e) { throw Object.assign(new Error(t('bcf.unreadable', { file: f.name, why: e.message })), { userFacing: true }); }
      const merged = mergeTopics(ST.issues, bcfIn(r.topics));   // MW.1659: an issue already in the list takes what is new
      ST.issues = merged.list;
      ST.madeUndo = null;
      renderIssues();
      status(t('bcf.read', { n: r.topics.length, file: f.name }) + ' ' + kw('mk.merged', merged) + (r.notes.length ? ' ' + t('bcf.read.notes', { n: r.notes.length, first: r.notes[0] }) : ''));
    });
  });
  window.bimcraftIssues = { list: () => ST.issues.map((x) => ({ guid: x.guid, title: x.title, status: x.status, viewpoints: x.viewpoints.length, assignedTo: x.assignedTo || '', due: dueDay(x.dueDate), labels: x.labels || [], priority: x.priority || '', modified: x.modified || '', modifiedAuthor: x.modifiedAuthor || '', selection: x.viewpoints[0]?.selection || [], description: x.description || '' })), show: (g) => showIssue(ST.issues.find((x) => x.guid === g)), capture: captureViewpoint };   // for tests

  const MK = mountIssueMarkups({ ST, status, renderIssues, frameC, authorOf, accountName, captureViewpoint, root: ctx.root || document, afterEdit: () => ctx.afterEdit?.() });   // MW.1659
  return { guidIndex, guidOf, frameC, renderIssues };
}
