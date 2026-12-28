/* SPDX-License-Identifier: Apache-2.0 */
import { ids } from './ifc-util.js';
import { readRecordPset, parseRecord, recordError } from './record-contract.js';
import { PLAN_DETAILS } from './wall-plan-graphics.js';
import { op } from './model-ops.js';
import { readSectionLines } from './res-sheets.js';
import { cleanCue } from './depth-cue.js';   // MW.685
import { cleanDisplay, isEmptyDisplay } from './view-display.js';   // MW.486
import { cleanChoice } from './design-options.js';   // MW.286
import { cleanPhaseView } from './phase-scene.js';   // MW.548
import { followed, overlayProjected } from './kind-template-store.js';   // MW.289

export const PROJECTED_PSET='CadCraft_ProjectedViews';
export const PROJECTED_DEFAULTS=Object.freeze({version:1,detail:'coarse',scale:0,crop:null,cutPriority:true});
const validKey=k=>/^section:[0-3][0-9A-Za-z_$]{21}$|^elevation:(north|east|south|west)$/.test(k);
/** MW.1649: the elements a view is limited to (a sheet of chosen elements) and whether it shows their overall sizes; none = no field. */
export function cleanOnly(only,overall) {
  const list=Array.isArray(only)?only.filter(g=>typeof g==='string'&&g).slice(0,5000):[];
  return list.length?{only:list,...(overall===true?{overall:true}:{})}:{};
}
function validate(v) {
  if(!PLAN_DETAILS.includes(v.detail)||typeof v.scale!=='number'||!Number.isFinite(v.scale)||v.scale<0||v.scale>10000||!(v.crop===null||(Array.isArray(v.crop)&&v.crop.length===4&&v.crop.every(Number.isFinite)&&v.crop[2]>v.crop[0]&&v.crop[3]>v.crop[1])))throw recordError('projected','corrupt');
  const {display:shown,designChoice:picked,phase:ph,pale,only,overall,...rest}=v, phase=cleanPhaseView(ph), display=cleanDisplay(shown), designChoice=cleanChoice(picked);   // MW.286: the design option of each set this view shows   // MW.486: halftone / see-through of this view alone; none = no field
  return {...rest,...(phase!=='all'?{phase,...(pale===true?{pale:true}:{})}:{}),...(designChoice?{designChoice}:{}),...(isEmptyDisplay(display)?{}:{display}),cutPriority:v.cutPriority!==false,depthCue:cleanCue(v.depthCue),floodLine:v.floodLine!==false,...cleanOnly(only,overall)};   // MW.495: a record from before has none: on; MW.685: depth cueing, none = off
}
function records(w) {return readRecordPset(w,ids(w.api,w.mid,'IFCPROJECT')[0],PROJECTED_PSET,'projected');}
/** The view's settings as used: its own, with the template it follows laid over them (MW.289). */
export function readProjectedView(w,key) {
  const own=readOwnProjectedView(w,key);
  if(own.issue)return own;
  const t=followed(w,key);
  return t?validate(overlayProjected(own,t)):own;
}
export function readOwnProjectedView(w,key) {
  try {
    if(!validKey(key))throw recordError('projected','corrupt');
    const ps=records(w);
    return ps&&Object.hasOwn(ps,key)?validate(parseRecord(ps[key],'projected',false)):{...PROJECTED_DEFAULTS};
  }catch(e){return {...PROJECTED_DEFAULTS,issue:e.message};}
}
export function setProjectedView(key,changes) {
  return op(w=>setProjectedIn(w,key,changes));
}
/** MW.289: the same inside another op. Only the view's own record is changed, never the template it follows. */
export function setProjectedIn(w,key,changes) {
    if(!validKey(key))throw recordError('projected','corrupt');
    const ps=records(w);
    // Refuse to rewrite any unknown/corrupt record in this scoped container.
    for(const [k,raw]of Object.entries(ps||{})){if(!validKey(k))throw recordError('projected','corrupt');validate(parseRecord(raw,'projected',false));}
    if(key.startsWith('section:')&&!readSectionLines(w).some(s=>s.guid===key.slice(8)))throw recordError('projected','missing');
    const next=validate({...readOwnProjectedView(w,key),...changes,version:1});
    if(Object.hasOwn(changes,'version')&&changes.version!==1)throw recordError('projected','unsupported');
    const id=ids(w.api,w.mid,'IFCPROJECT')[0];
    w.upsertPset(id,PROJECTED_PSET,[[key,'IFCTEXT',JSON.stringify({version:1,detail:next.detail,scale:next.scale,crop:next.crop,...(next.cutPriority===false?{cutPriority:false}:{}),...(next.floodLine===false?{floodLine:false}:{}),...(next.depthCue?{depthCue:next.depthCue}:{}),...(next.display?{display:next.display}:{}),...(next.designChoice?{designChoice:next.designChoice}:{}),...(next.phase?{phase:next.phase,...(next.pale?{pale:true}:{})}:{}),...(next.noSheetRef===true?{noSheetRef:true}:{}),...cleanOnly(next.only,next.overall)})]]);
    return {id,ids:[]};
}
export const projectedBox=v=>v.crop?{x0:v.crop[0],y0:v.crop[1],x1:v.crop[2],y1:v.crop[3]}:null;
