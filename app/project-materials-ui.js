/* SPDX-License-Identifier: Apache-2.0 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { readMaterials, saveMaterial, FILLS, materialBackground } from './project-materials.js';
import { fmtLen, parseLen } from './model-units.js';
import { readPatterns, patKey, isPatKey, nameOfKey } from './hatch-patterns.js';   // MW.658
import { openPatterns } from './hatch-patterns-ui.js';   // MW.658
import * as F from './favourite-materials.js';   // MW.687
import { offers, optionLabel, starButton, openFavourites, copyName, words } from './favourite-materials-ui.js';   // MW.687
export function openMaterialLibrary(A,onClose=()=>{}, {createNew=false}={}) {
  const editor=A.ed(); if(!editor) return;
  const writer=()=>new ModelWriter(editor.W,editor.api,editor.mid);
  const t_fav=(k,v)=>A.t(k,v);
  const t=k=>A.t('materials.'+k.replace(/[A-Z]/g,c=>'_'+c.toLowerCase()));   // field names are camelCase, language keys snake_case
  const button=(text,fn,props={})=>el('button',{type:'button',className:'btn-line btn-sm-cc',onClick:fn,...props},text);
  const error=el('p',{className:'bc-error',role:'alert'}), fields=el('div'), picker=el('select',{className:'bc-input','aria-label':t('select')});
  const dlg=el('dialog',{className:'bc-dialog bc-fam-dlg','aria-label':t('title'),'data-material-library':''});
  let selected, draft, controls, dirty=false, saved=null, offer=null;
  const favRow=el('p',{'data-matfav-row-actions':''});   // MW.687: the star, "update the favourite", and the favourites list
  // MW.658: the cut fill list is the built-in fills, then the project's own patterns
  const lib=()=>{try{return readPatterns(writer());}catch(e){return [];}};
  const fillOptions=()=>[...FILLS.map(f=>el('option',{value:f},t('fill.'+f))),...lib().map(p=>el('option',{value:patKey(p.name)},p.name))];
  const fillPart=v=>isPatKey(v)?{fill:'diagonal',pattern:nameOfKey(v)}:{fill:v,pattern:undefined};
  function load(id) {
    const list=offers(readMaterials(writer()),lib());selected=id && list.some(o=>o.material.id===id)?id:list[0]?.material.id;   // favourites first
    picker.replaceChildren(...list.map(o=>el('option',{value:o.material.id,selected:o.material.id===selected},optionLabel(o))));
    offer=list.find(o=>o.material.id===selected);
    draft=structuredClone(offer.material);dirty=false;draw();
  }
  function drawFav() {
    const manage=button(t_fav('matfav.manage'),()=>openFavourites({root:A.root,download:(n,text,type)=>A.host.download(n,text,type),onClose:()=>{if(!dlg.isConnected)return;if(dirty){drawFav();return;}load(selected);}}),{'data-matfav-open':''});
    const parts=[];
    if(offer && selected) {
      const m=offer.material, stale=offer.inProject && !offer.fav && F.staleFavourite(m,F.list(),lib());
      parts.push(starButton(!!offer.fav,m.name,()=>favAct(()=>offer.fav?F.remove(offer.fav.favId):F.put(F.fromMaterial(m,lib(),F.freeFavId(m.id,F.list())))),{'data-matfav-star':''}));
      if(stale) parts.push(button(t_fav('matfav.update',{name:F.nameOfRecord(stale)}),()=>favAct(()=>F.put(F.fromMaterial(m,lib(),stale.favId))),{'data-matfav-update':''}));
      if(!offer.inProject) parts.push(el('span',{className:'bc-muted','data-matfav-not-here':''},t_fav('matfav.not_here')));
    }
    favRow.replaceChildren(...parts,manage);
  }
  async function favAct(fn) {
    if(dirty) {error.textContent=t('unsaved');return;}
    try {await fn();if(dlg.isConnected) load(selected);} catch(e) {error.textContent=words(e.message);}
  }
  function newMaterial() {
    if(dirty) {error.textContent=t('unsaved');return;}
    selected=null;picker.selectedIndex=-1;offer=null;
    draft={id:'material-'+crypto.randomUUID(),name:t('newName'),category:'',defaultThickness:12.7,color:'#d8d3c4',fill:'solid',fillColor:'#555555',notes:''};
    draw();dirty=true;
  }
  function draw() {
    controls={};fields.replaceChildren();error.textContent='';
    for(const key of ['name','category','defaultThickness','color','fill','fillColor','surfacePattern','surfaceScale','surfaceColor','notes']) {
      if(key.startsWith('surface')) {   // MW.706: the surface pattern: drawn on faces seen in elevations and sections
        const c=key==='surfacePattern'?el('select',{className:'bc-input'},el('option',{value:''},t('surfaceNone')),...['diagonal','cross','earth'].map(k=>el('option',{value:k},A.t('model.dr.pat.'+k))),...lib().map(p=>el('option',{value:patKey(p.name)},p.name)))
          :el('input',{className:'bc-input',type:key==='surfaceColor'?'color':'text',maxlength:8});
        c.value=key==='surfacePattern'?(draft.surfacePattern||''):key==='surfaceScale'?String(draft.surfaceScale??1):(draft.surfaceColor||'#333333');
        c.setAttribute('aria-label',t(key));controls[key]=c;c.setAttribute('data-material-'+key.replace(/[A-Z]/g,x=>'-'+x.toLowerCase()),'');
        c.addEventListener('input',()=>{dirty=true;});
        fields.append(el('label',{className:'bc-dlg-field'},t(key),c));
        continue;
      }
      const value=key==='defaultThickness'?fmtLen(draft[key],A.units()):key==='fill'&&draft.pattern?patKey(draft.pattern):draft[key];
      const c=key==='fill'?el('select',{className:'bc-input'},...fillOptions(),draft.pattern&&!lib().some(p=>p.name===draft.pattern)?el('option',{value:patKey(draft.pattern)},draft.pattern):null):el(key==='notes'?'textarea':'input',{className:'bc-input',type:key==='color'||key==='fillColor'?'color':'text',value,'aria-label':t(key),maxlength:key==='notes'?2000:100});
      c.value=value;
      c.setAttribute('aria-label',t(key));controls[key]=c;
      c.addEventListener('input',()=>{dirty=true;sample();});
      fields.append(el('label',{className:'bc-dlg-field'},t(key),c));
      if(key==='fill') fields.append(el('p',{},button(A.t('pat.open'),()=>openPatterns(A,{selected:draft.pattern||'',onClose:name=>{const was=c.value;c.replaceChildren(...fillOptions());c.value=name?patKey(name):was;if(c.value!==was)dirty=true;sample();}}),{'data-material-patterns':''})));
      if(key==='defaultThickness') fields.append(el('small',{className:'bc-muted'},t('zeroHint')));
    }
    fields.append(el('div',{'data-material-swatch':'',style:'height:50px;border:1px solid #888'}));sample();drawFav();
  }
  function sample() { const swatch=fields.querySelector('[data-material-swatch]');if(swatch) swatch.style.background=materialBackground({color:controls.color.value,...fillPart(controls.fill.value),patternLines:isPatKey(controls.fill.value)?lib().find(p=>p.name===nameOfKey(controls.fill.value))?.lines || (draft.pattern===nameOfKey(controls.fill.value)?draft.patternLines:null):null,fillColor:controls.fillColor.value}); }
  picker.addEventListener('change',()=>{
    if(dirty) {picker.value=selected || '';error.textContent=t('unsaved');return;}
    load(picker.value);
  });
  const save=button(t('save'),()=>{
    try {
      if(A.ed()!==editor) throw new Error(A.t('assembly.changed'));
      const input={...draft,...Object.fromEntries(Object.entries(controls).map(([k,c])=>[k,k==='defaultThickness'?(c.value===fmtLen(draft[k],A.units())?draft[k]:parseLen(c.value,A.units())):c.value]))};
      Object.assign(input,fillPart(input.fill));   // MW.658
      delete input.patternLines;
      const fav=offer && !offer.inProject ? offer.fav : null, shown=draft.pattern, changed=dirty;   // MW.687: a favourite not in the project yet is copied in first
      save.disabled=true;
      A.commit(ed=>{if(ed!==editor) throw new Error(A.t('assembly.changed'));const w=writer();let material;const result=w.run(w=>{const copied=fav && F.adoptMaterial(w,fav,copyName);if(copied && !changed) material=copied;else material=saveMaterial(w,copied?{...input,id:copied.id,pattern:input.pattern && input.pattern===shown?copied.pattern:input.pattern}:input);return [];});saved=material;dlg.close();return result;},{label:input.name,verb:A.t('model.verb.changed'),onError:e=>{save.disabled=false;error.textContent=e.message;}});
    }catch(e){save.disabled=false;error.textContent=e.message;}
  },{'data-material-save':''});
  dlg.append(el('h2',{className:'bc-h'},t('title')),el('p',{className:'bc-muted'},t('defaults')),picker,favRow,
    el('p',{},button(t('new'),newMaterial),button(t('duplicate'),()=>{if(dirty){error.textContent=t('unsaved');return;}draft={...draft,id:'material-'+crypto.randomUUID(),name:draft.name+' copy'};offer=null;selected=null;picker.selectedIndex=-1;draw();dirty=true;})),fields,error,
    el('p',{className:'bc-lib-actions'},button(t('cancel'),()=>dlg.close()),save));
  dlg.addEventListener('keydown',e=>e.stopPropagation());dlg.addEventListener('close',()=>{dlg.remove();onClose(saved);});
  try {load();if(createNew) newMaterial();else F.load().then(()=>{if(dlg.isConnected && !dirty) load(selected);}).catch(()=>{});} catch(e) {error.textContent=e.message;save.disabled=true;picker.disabled=true;fields.replaceChildren();for(const b of dlg.querySelectorAll('button')) if(b.textContent!==t('cancel')) b.disabled=true;}
  A.root.append(dlg);dlg.showModal();
}
