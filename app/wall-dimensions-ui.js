/* SPDX-License-Identifier: Apache-2.0 */
import { nc } from './assembly-words.js';
import { hasCore } from './wall-assemblies.js';
import { CORELESS_LINE } from './model-walls.js';
import { itemHidden } from './design-options.js';   // MW.286
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { WALL_REFERENCES, readWallDimensions, referencePoint, resolveDimension, squareDimension, saveWallDimension, saveWallDimensions, removeWallDimensions } from './wall-dimensions.js';
import { planAutoDimensions } from './autodim.js';   // 0.8 EG.20
import { wallGeom } from './model-arcs.js';
import { fmtLen, parseTyped, UNITS } from './model-units.js';
import { readAllDims, setDimUnits, mixedNote, dimFmt, altFields } from './dim-units.js';   // 0.13 MU.1: units per dimension
import { altOf, readDrawingAlt } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { dimensionMove } from './walls/modify.js';   // 0.9 WT.3 (walls-09): edit by dimension
import { addHold, removeHolds, readHolds, makeEqual, setEqShow } from './wall-tools.js';   // 0.9 WT.3: Lock dimension
import { changeWallsBy } from './model-ops.js';
import { squareMove } from './wall-square.js';
import { refUnits, unitFmt, dimUnitsOf } from './object-units.js';   // 0.13 MU.3: an element's own units
import { refKind, plainPair, refPoint, refLine } from './wall-dim-refs.js';   // MW.542: grid lines, columns, openings, wall ends
import { dimContext, followOf, setPairValue } from './wall-dim-holds.js';
import { wallFaces, faceLabel } from './wall-faces.js';   // FX.1266: Tab steps through the faces of the wall under the pointer
export function mountWallDimensions(modelUi) {
  let currentContext=null, currentView=null;
  let A, items=[], eqDims=new Map(), drawingAlt='', refs=[], hover=null, at=null, editing=null, tab=null;   // tab: { wall, idx } while Tab chose a face of the wall under the pointer
  let reference='coreExterior', axis='x';
  const t=(k,v)=>A.t('dimension.'+k,v), L=n=>fmtLen(n,A.units());
  const level=()=>A.S.data?.levels.find(l=>l.id===A.S.level);
  // 0.9 D8.12-A: a linked duplicate shows (and adds to) its source's dimensions: views-ui.js viewKey() says whose
  const view=()=>globalThis.bimcraftViews?.api?.viewKey?.()||(A.S.callout?'callout:'+A.S.callout:(A.S.kind==='rcp'?'rcp:':'plan:')+level()?.guid);
  const walls=()=>A.S.data?.walls || [];
  const wallHolds=()=>{try{const ed=A.ed();return ed?readHolds(new ModelWriter(ed.W,ed.api,ed.mid)):[];}catch(e){return [];}};
  const label=r=>t('ref.'+r.toLowerCase());
  const faceName=(ref)=>faceLabel((k,v)=>A.t(k,v),walls().find(w=>w.guid===ref.wall),ref.reference);
  // MW.542: what else can be measured to: grid lines, columns, doors and windows of the level (read once per change)
  let dctx=null;
  const ctx=()=>{if(dctx)return dctx;const ed=A.ed();if(!ed)return {grids:[],columns:[],openings:[]};const w=new ModelWriter(ed.W,ed.api,ed.mid);return dctx=dimContext(w,A.S.level);};
  const resolve=d=>resolveDimension(d,walls(),plainPair(d.refs)?null:ctx());
  const describe=ref=>{const k=refKind(ref);
    if(k==='grid')return t('ref.grid',{tag:ref.grid});
    if(k==='column')return t('ref.column');
    if(k==='opening')return t(ctx().openings.find(o=>o.guid===ref.opening)?.kind==='window'?'ref.window':'ref.door');
    const wall=walls().find(w=>w.guid===ref.wall), name=wall?.typeName || t('missingwall');
    return (k==='end'?t('ref.end'):faceName(ref))+' · '+name;};
  const pointOf=ref=>{const k=refKind(ref);return k==='wall'?referencePoint(ref,walls()):refPoint(ref,walls().filter(w=>w.storey===A.S.level),ctx());};
  const lineDist=(p,a,b)=>{const u=[b[0]-a[0],b[1]-a[1]],L=Math.hypot(u[0],u[1])||1,k=Math.max(0,Math.min(1,((p[0]-a[0])*u[0]+(p[1]-a[1])*u[1])/(L*L)));return Math.hypot(a[0]+u[0]*k-p[0],a[1]+u[1]*k-p[1]);};
  /** FX.1266: the wall whose body the pointer is over (its faces are reachable with Tab) → { wall, station } | null */
  function wallUnder(p) {
    const px=A.pv()?.pxToMm(8)||80, visible=new Set((A.pv()?.scene.walls||[]).map(w=>w.guid));
    let best=null, distance=Infinity;
    for(const w of walls().filter(w=>w.storey===A.S.level&&visible.has(w.guid))){
      const g=wallGeom(w), s=Math.max(0,Math.min(1,g.param(p).s/g.L)), q=referencePoint({wall:w.guid,reference:'center',station:s},[w]);
      if(!q)continue;
      const d=Math.hypot(q[0]-p[0],q[1]-p[1]);
      if(d<=w.t/2+px && d<distance){best={wall:w,station:s};distance=d;}
    }
    return best;
  }
  function pickRef(p) {
    if(tab){const u=wallUnder(p), f=u&&u.wall.guid===tab.wall?wallFaces(u.wall)[tab.idx]:null;
      if(f)return {wall:u.wall.guid,reference:f.reference,station:u.station};
      tab=null;}
    let best=null, distance=Infinity;
    const c=ctx(), px=n=>A.pv()?.pxToMm(n)||n*10;
    for(const col of c.columns){const r=Math.max(col.width||0,col.depth||col.width||0)/2; if(Math.hypot(col.at[0]-p[0],col.at[1]-p[1])<=Math.max(r,px(8)))return {column:col.guid};}
    for(const o of c.openings){const wall=walls().find(w=>w.guid===o.wallGuid);if(!wall||wall.bulge)continue;
      const g=wallGeom(wall),q=g.param(p),s=q.s;
      if(s<o.offset||s>o.offset+o.width||lineDist(p,wall.a,wall.b)>Math.max(wall.t/2,px(8)))continue;
      const k=(s-o.offset)/o.width;return {opening:o.guid,at:k<1/3?'a':k>2/3?'b':'c'};}
    const visible = new Set((A.pv()?.scene.walls || []).map(w=>w.guid));
    for(const w of walls().filter(w=>w.storey===A.S.level && visible.has(w.guid))) {
      const g=wallGeom(w), param=g.param(p), station=Math.max(0,Math.min(1,param.s/g.L));
      let ref={wall:w.guid,reference,station}, q=referencePoint(ref,[w]);
      if(!q && CORELESS_LINE[reference] && w.assembly && !hasCore(w.assembly)) { ref={...ref,reference:CORELESS_LINE[reference]}; q=referencePoint(ref,[w]); }   // a type with no core: its finish face
      if(!q) continue;
      const d=Math.hypot(q[0]-p[0],q[1]-p[1]);
      if(d<distance && d<Math.max(A.pv()?.pxToMm(14)||100,w.t/2)) {best=ref;distance=d;}
    }
    for(const x of c.grids){const d=lineDist(p,x.a,x.b);if(d<px(10)&&d<distance-1){best={grid:x.tag,near:[p[0],p[1]]};distance=d;}}
    return best;
  }
  function candidate(p, pair=refs) {
    const d=resolve({refs:pair,axis:plainPair(pair)?axis:'aligned',offset:0,storey:A.S.level});
    if(d.status!=='ok') return null;
    const n=[-(d.b[1]-d.a[1])/d.value,(d.b[0]-d.a[0])/d.value];
    const off=(p[0]-d.a[0])*n[0]+(p[1]-d.a[1])*n[1];
    const was=items.find(x=>x.guid===editing), alt=altOf(was,drawingAlt,A.units());   // a rebind previews in its own units
    return {...d,off,offset:off,alt,text:dimFmt(was?.units,A.units(),alt)(d.value)};
  }
  function hint() {const h=A.root.querySelector('[data-model-hint]');if(h)h.textContent=t(refs.length===2?'hint.offset':refs.length===1?'hint.second':'hint.any');}
  function reset(){refs=[];hover=null;at=null;editing=null;tab=null;}
  function choose(p) {
    if(refs.length<2) {
      let r=pickRef(p);if(!r){A.host.status(t('pickany'),true);return;}
      if(refs.length===1 && !plainPair([refs[0],r])) {   // MW.542: measured square to the line; a wall picked with its door or window means that end of the wall
        const pair=[refs[0],r], o=pair.findIndex(x=>refKind(x)==='opening');
        if(o>=0){const other=pair[1-o], op=ctx().openings.find(x=>x.guid===pair[o].opening);
          if(refKind(other)!=='wall'||other.wall!==op?.wallGuid){A.host.status(A.t('walls.err.dimpair'),true);return;}
          pair[1-o]={wall:other.wall,reference:'center',station:other.station<0.5?0:1,end:true};
        } else if(pair.every(x=>refKind(x)==='column')){A.host.status(A.t('walls.err.dimpair'),true);return;}
        if(!candidate(p,pair)){A.host.status(t('coincident'),true);return;}
        refs=pair;tab=null;axis='aligned';axisSelect.value=axis;hint();return;
      }
      if(refs.length===1) {   // 0.10.1 (support #1509): two parallel walls are measured square to them, whatever Direction says
        const fit=squareDimension([refs[0],r],axis,walls());r=fit.refs[1];
        if(fit.axis!==axis){axis=fit.axis;axisSelect.value=axis;A.host.status(t('autodir',{dir:t('axis.'+axis)}),false,true);}
      }
      if(refs.length===1 && !candidate(p,[refs[0],r])) {A.host.status(t('coincident'),true);return;}
      refs.push(r);tab=null;hint();return;
    }
    const d=candidate(p);if(!d) return;
    const was=items.find(x=>x.guid===editing);   // rebound to other things: its units and second unit stay
    const spec={guid:editing,refs:structuredClone(refs),axis:plainPair(refs)?axis:'aligned',offset:d.off,view:view(),level:level().guid,units:was?.units,alt:was?.alt};
    A.commit(saveWallDimension(spec),{label:t('title'),verb:A.t('model.verb.drew')});reset();hint();
  }
  function startEdit(d){A.setTool('wallDimension');editing=d.guid;axis=d.axis;axisSelect.value=axis;hint();}
  function props(selected,k) {
    const ds=selected.map(s=>items.find(d=>d.guid===s.guid)).filter(Boolean);if(!ds.length)return null;
    if(ds.length>1){ // MW.542: Make equal / Remove equal for a chain of reference dimensions
      const eq=wallHolds().filter(h=>h.kind==='eq'&&ds.some(d=>h.dims.includes(d.guid)));
      if(eq.length){k.field(t('eq.show'),k.select([['eq',t('eq.show.eq')],['value-eq',t('eq.show.valueeq')]],eq[0].show==='value-eq'?'value-eq':'eq','data-mp-eqshow',v=>A.commit(setEqShow(eq[0].id,v),k.one(t('title')))));k.field('',k.button(t('eq.remove'),'data-mp-eqremove',()=>A.commit(removeHolds(eq.map(h=>h.id)),k.one(t('title')))));}
      else k.field('',k.button(t('eq.make'),'data-mp-eqmake',()=>{try{A.commit(makeEqual(ds.map(d=>d.guid)),{...k.one(t('title')),verb:A.t('model.verb.moved')});}catch(e){A.host.status(A.t(e.key||'walls.err.eqchain'),true);}}));
      return {title:t('title')};
    }
    if(ds.length===1){const d=ds[0],r=resolve(d), plain=plainPair(d.refs);
      // 0.9 WT.3 Edit by dimension (spec test 4, FX.58): typing the value moves the wall of the second reference square to itself, the
      // first reference holds and the joined walls follow; Lock dimension (the Hold block) keeps the value through later edits
      const holds=wallHolds(), eqHold=holds.find(h=>h.kind==='eq'&&h.dims.includes(d.guid)), lock=holds.find(h=>h.kind==='dim'&&h.dim===d.guid)||eqHold, same=plain&&d.refs[0].wall===d.refs[1].wall;
      const given=dimUnitsOf({refs:d.refs},A.S.data), du=d.units?'':given;   // 0.13 MU.3: the units of what it measures; du = they apply
      if(r.status==='ok' && !d.issue){
        const v=k.lenInput(r.value,'data-mp-dimvalue',mm=>{
          if(lock){A.host.status(A.t('walls.err.held'),true);A.renderProps();return;}
          if(same){A.host.status(A.t('walls.dim.samewall'),true);A.renderProps();return;}
          if(!plain){A.commit(setPairValue(d.guid,mm),{...k.one(t('title')),verb:A.t('model.verb.moved')});return;}
          const mover=walls().find(w=>w.guid===d.refs[1].wall), dd=mover?dimensionMove(r,mm,mover):null;
          if(dd===null||!Number.isFinite(dd)){A.host.status(A.t('walls.dim.nomove'),true);A.renderProps();return;}
          A.commit(changeWallsBy(mover.guid,ws=>squareMove(ws,mover.guid,dd)),{...k.one(t('title')),verb:A.t('model.verb.moved')});
        },{min:1,units:du||undefined});
        v.title=A.t('walls.dim.edit'); if(lock) v.disabled=true;
        if(eqHold){k.field(t('eq.state'),el('span',{},t('eq.note')));k.field(t('eq.show'),k.select([['eq',t('eq.show.eq')],['value-eq',t('eq.show.valueeq')]],eqHold.show==='value-eq'?'value-eq':'eq','data-mp-eqshow',v=>A.commit(setEqShow(eqHold.id,v),k.one(t('title')))));k.field('',k.button(t('eq.remove'),'data-mp-eqremove',()=>A.commit(removeHolds([eqHold.id]),k.one(t('title')))));}
        k.field(t('value'),v);
        const c=el('input',{type:'checkbox',checked:!!lock&&!eqHold,'data-mp-dimlock':''});
        if(eqHold) c.disabled=true;
        c.addEventListener('change',()=>A.commit(c.checked?addHold({kind:'dim',dim:d.guid}):removeHolds([lock.id]),k.one(t('title'))));
        k.field('',el('label',{},c,' '+A.t('walls.dim.lock')));
        if(!plain){const ed=A.ed(), f=lock?.pair?{follow:lock.follow}:ed?followOf(new ModelWriter(ed.W,ed.api,ed.mid),d):{};
          k.field('',el('p',{'data-mp-dimfollow':''},f.err?A.t(f.err):t(lock?'follows':'wouldfollow',{el:describe(d.refs[f.follow])})));}
      } else k.field(t('value'),el('span',{},r.status==='ok'?unitFmt(du,A.units(),L)(r.value):t('status.'+r.status)));
      if(d.issue || ['unsupported','corrupt'].includes(r.status)){k.field('',el('p',{role:'alert'},A.t('contract.recovery')));return {title:t('title')};}
      for(let i=0;i<2;i++)k.field(t(i?'second':'first'),el('span',{},describe(d.refs[i])));
      k.field(t('offset'),k.lenInput(d.offset,'data-mp-dimoffset',mm=>A.commit(saveWallDimension({...d,offset:mm,level:level().guid}),k.one(t('title'))),{any:true}));
      { // 0.13 MU.1: this dimension's own units; asks first when the drawing would start mixing units
        const ed=A.ed(), recs=ed?readAllDims(new ModelWriter(ed.W,ed.api,ed.mid)):[];
        const opts=[['',given?A.t('objunits.follow'):A.t('mixu.drawing',{u:A.t('model.units.'+A.units())})],...UNITS.map(u=>[u,A.t('model.units.'+u)])];
        k.field(A.t('mixu.units'),k.select(opts,UNITS.includes(d.units)?d.units:'','data-mp-dimunits',v=>setDimUnits({A,t:A.t,recs,rec:d,units:v,save:u=>{const n={...d,level:level().guid};if(u)n.units=u;else delete n.units;A.commit(saveWallDimension(n),k.one(t('title')));}})));
        altFields({A,t:A.t,k,rec:d,drawingAlt,save:v=>{const n={...d,level:level().guid};if(v)n.alt=v;else delete n.alt;A.commit(saveWallDimension(n),k.one(t('title')));}});   // 0.13 MU.2
        const note=mixedNote({A,t:A.t,el,recs}); if(note) k.field('',note);
      }
      k.field('',k.button(t('rebind'),'data-mp-dimrebind',()=>startEdit(d)));
    }
    return {title:t('title')};
  }
  const extension={tools:['wallDimension'],hint:()=> 'dimension.hint.any',typed:(name,text)=>{
      if(text===undefined) return true;
      const q=parseTyped(text,A.units(), { math: true });
      if(q?.kind!=='abs'){A.host.status(t('coordinates'),true);return false;}
      choose([q.x,q.y]);A.drawOverlay();return true;
    },classes:/^IfcAnnotation$/i,
    refresh(){dctx=null;const context=A.ed()?.model; if(currentContext!==context || currentView!==view()){reset();currentContext=context;currentView=view();}const ed=A.ed();items=ed?readWallDimensions(new ModelWriter(ed.W,ed.api,ed.mid)):[];drawingAlt=ed?readDrawingAlt(new ModelWriter(ed.W,ed.api,ed.mid)):'';eqDims=new Map(wallHolds().filter(h=>h.kind==='eq').flatMap(h=>h.dims.map(g=>[g,h])));},
    ownKeys(set,k){for(const d of items)set.add(k+d.id);},
    scene(scene){if([...(A.viewRange()?.hiddenClasses||[])].some(c=>c.toLowerCase()==='ifcannotation'))return;
      for(const d of items.filter(d=>d.view===view()&&!itemHidden(d,A.viewRange()?.designHidden))){const r=resolve(d);if(r.status!=='ok')continue;
        const eq=eqDims.get(d.guid), alt=eq&&eq.show!=='value-eq'?'':altOf(d,drawingAlt,A.units()), F=dimFmt(d.units,A.units(),alt);   // 0.13 MU.2: a bare EQ writes no number
        (scene.dims ||= []).push({...r,key:A.kb()+d.id,alt,text:eq?(eq.show==='value-eq'?F(r.value)+' '+t('eq'):t('eq')):F(r.value)});}
      // Missing hosts remain discoverable in the list; never display a stale numeric measurement.
      // 0.13 MU.3: a dimension with no units of its own is written in those of the elements at its two ends
      const byGuid=A.S.data?.ownUnits?.byGuid;
      if(byGuid?.size) for(const x of scene.dims||[]){const d=items.find(i=>A.kb()+i.id===x.key); if(!d||d.units)continue;
        const u=refUnits(d.refs[0],d.refs[1],A.S.data,byGuid), eq=eqDims.get(d.guid); if(!u||u===A.units()||(eq&&eq.show!=='value-eq'))continue;
        x.units=u; x.text=x.text.replace(L(x.value),dimFmt(u,A.units())(x.value));}
    },
    pick(key){const d=items.find(d=>A.kb()+d.id===key);return d?{guid:d.guid,label:t('title')}:null;},props,
    remove(selected){return removeWallDimensions(selected.map(s=>s.guid));},
    move(p){at=p;hover=refs.length<2?pickRef(p):null;},click(p){choose(p);},
    // FX.1266: Tab (Shift+Tab back) steps through the faces of the wall under the pointer: outside face, layer boundaries, core faces, inside face, centerlines
    key(e){
      if(e.key!=='Tab'||A.S.tool!=='wallDimension'||refs.length>1||!at)return false;
      const u=wallUnder(at), faces=u?wallFaces(u.wall):[];
      if(faces.length<2)return false;
      let i=tab&&tab.wall===u.wall.guid?tab.idx:faces.findIndex(f=>f.reference===(hover&&refKind(hover)==='wall'&&hover.wall===u.wall.guid?hover.reference:reference));
      i=((i<0?0:i)+(e.shiftKey?-1:1)+faces.length)%faces.length;
      tab={wall:u.wall.guid,idx:i};hover=pickRef(at);
      A.host.status(t('tabface',{face:faceLabel((k,v)=>A.t(k,v),u.wall,faces[i].reference),i:i+1,n:faces.length}));
      A.drawOverlay();
      return true;
    },
    overlay(o){for(const r of refs){const q=pointOf(r);if(q)o.points.push(q);}if(hover&&refKind(hover)!=='wall'){const q=pointOf(hover);if(q){o.snap={p:q,kind:'free'};o.hud={p:q,text:describe(hover)};
        if(refKind(hover)==='grid'){const l=ctx().grids.find(x=>x.tag===hover.grid);if(l)o.lines.push([...l.a,...l.b]);}}}
      else if(hover){const q=referencePoint(hover,walls());if(q){o.snap={p:q,kind:'free'};o.hud={p:q,text:faceName(hover)+(tab?'':(wallFaces(walls().find(w=>w.guid===hover.wall)).length>3?' · '+t('tabmore'):''))};
        const wall=walls().find(w=>w.guid===hover.wall);
        const samples=wall.bulge?32:1;
        for(let i=0;i<samples;i++){
          const a=referencePoint({...hover,station:i/samples},[wall]),b=referencePoint({...hover,station:(i+1)/samples},[wall]);
          o.lines.push([...a,...b]);
        }
      }}
      if(refs.length===2 && at){const d=candidate(at);if(d)o.dims.push(d);}},
    toolChanged(){reset();},escape(){if(A.S.tool!=='wallDimension')return false;const had=refs.length||editing;reset();return !!had;}   // only its own picks: Esc ends any other tool, and this one once nothing is picked (2026-10-24: it took every Esc)
  };
  A=modelUi.extend(extension);
  const optionSelect=(choices,current,change)=>{const s=el('select',{className:'bc-mb-select field-cc'},...choices.map(([v,text])=>el('option',{value:v,selected:v===current},text)));s.addEventListener('change',()=>change(s.value));return s;};
  const refSelect=optionSelect(WALL_REFERENCES.map(r=>[r,label(r)]),reference,v=>{reference=v;});refSelect.setAttribute('aria-label',t('reference'));
  const axisSelect=optionSelect(['x','y','aligned'].map(r=>[r,t('axis.'+r)]),axis,v=>{axis=v;refs=[];hint();});axisSelect.setAttribute('aria-label',t('direction'));
  const menu=A.root.querySelector('[data-annot-tools] .bc-mb-menu');
  menu?.append(el('button',{type:'button',className:'bc-tool','data-mtool':'wallDimension'},t('title')),
    el('button',{type:'button',className:'bc-tool',onClick:showList},t('list')));
  A.root.querySelector('[data-mopts="wall"]')?.after(el('div',{className:'bc-modelbar-row','data-mopts':'wallDimension',hidden:true},el('label',{},t('reference')+' ',refSelect),el('label',{},t('direction')+' ',axisSelect)));
  menu?.querySelector('[data-mtool="wallDimension"]')?.addEventListener('click',()=>{menu.closest('details').open=false;});
  // 0.8 EG.20: dimension the plan by rules (autodim.js) — overall, rows along the outside, doors and windows; one undo step
  const autoBtn=el('button',{type:'button',className:'bc-tool','data-autodim':'',title:t('auto.title')},t('auto'));
  menu?.append(autoBtn);
  autoBtn.addEventListener('click',()=>{menu.closest('details').open=false;autoDialog();});
  const planFor=o=>planAutoDimensions({walls:A.S.data?.walls||[],openingRows:A.S.data?.openings||[],level:A.S.level,view:view(),existing:items.filter(d=>d.view===view()&&!d.issue).map(d=>({refs:d.refs,axis:d.axis})),...o});
  function autoDialog(){
    if(!A.ed()||!A.S.data||A.S.kind!=='plan'||!level()){A.host.status(t('auto.noplan'),true);return;}
    const opt={overall:true,chains:true,openings:true,core:false};
    const box=(k)=>{const i=el('input',{type:'checkbox',checked:opt[k],'data-autodim-opt':k});i.addEventListener('change',()=>{opt[k]=i.checked;sum();});return el('label',{className:'bc-mb-field'},i,' ',t('auto.'+k));};
    const say=el('p',{role:'status','data-autodim-say':''});
    const go=el('button',{type:'button',className:'btn-plot btn-sm-cc','data-autodim-go':''},t('auto.go'));
    const dlg=el('dialog',{className:'bc-dialog','aria-label':t('auto')},el('h2',{},t('auto')),el('p',{},t('auto.lede')),box('overall'),box('chains'),box('openings'),box('core'),say);
    let plan=null;
    function sum(){plan=planFor({...opt,level:level().id});const c=plan.counts;go.disabled=!plan.specs.length;say.textContent=plan.specs.length?t('auto.sum',{overall:c.overall,chain:c.chain,skipped:c.skipped}):(c.skipped?t('auto.already'):t('auto.nothing'));const bare=plan.notes.find(x=>x.code==='autodim.nocore');if(bare)say.textContent+=' '+nc('wall.nocore.dims',{n:bare.n});}
    go.addEventListener('click',()=>{sum();if(!plan.specs.length)return;A.commit(saveWallDimensions(plan.specs.map(({kind,side,...sp})=>({...sp,level:level().guid}))),{label:t('auto'),verb:A.t('model.verb.drew')});dlg.close();A.host.status(t('auto.done',{n:plan.specs.length}),false,true);});
    const cancel=el('button',{type:'button',className:'btn-line btn-sm-cc',onClick:()=>dlg.close()},t('close'));
    dlg.append(el('p',{},go,' ',cancel));dlg.addEventListener('close',()=>dlg.remove());A.root.append(dlg);sum();dlg.showModal();
  }
  modelUi.extend({}); // Bind the newly inserted tool button through the normal tool dispatcher.
  function showList(){
    const dlg=el('dialog',{className:'bc-dialog','aria-label':t('list')},el('h2',{},t('list')));
    const list=items.filter(d=>d.issue || d.view===view());
    if(!list.length)dlg.append(el('p',{},t('empty')));
    for(const d of list){const r=resolve(d);
      if(d.issue || ['unsupported','corrupt'].includes(r.status)){dlg.append(el('p',{role:'alert'},d.guid+' · '+t('status.'+r.status)+' '+A.t('contract.recovery')));continue;}
      dlg.append(el('p',{},el('span',{},describe(d.refs[0])+' → '+describe(d.refs[1])+' · '+(r.status==='ok'?unitFmt(dimUnitsOf(d,A.S.data),A.units(),L)(r.value):t('status.'+r.status))+' '),
      el('button',{type:'button',className:'btn-line btn-sm-cc',onClick:()=>{dlg.close();A.setTool('select');A.host.select([A.kb()+d.id]);}},t('properties')),
      el('button',{type:'button',className:'btn-line btn-sm-cc',onClick:()=>{dlg.close();startEdit(d);}},t('rebind')),
      el('button',{type:'button',className:'btn-line btn-danger btn-sm-cc',onClick:()=>{A.commit(removeWallDimensions([d.guid]),{label:t('title'),verb:A.t('model.verb.changed')});dlg.close();}},t('delete'))));}
    dlg.append(el('button',{type:'button',className:'btn-line btn-sm-cc',onClick:()=>dlg.close()},t('close')));dlg.addEventListener('close',()=>dlg.remove());A.root.append(dlg);dlg.showModal();
  }
}
