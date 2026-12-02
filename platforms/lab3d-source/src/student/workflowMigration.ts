import {routeById} from './routes.ts'
import {upgradeDmsoWorkingSolution} from './workingSolutionMigration.ts'
import type { RouteSession } from './types.ts'
import type { Physical } from './direct.ts'
type Saved = RouteSession & {legacyOperationAudits?:Array<{version:number;stepIndex:number;physical:Physical}>;physical?:Physical;workflowVersion?:number;legacyFilterResume?:Physical;legacyFilterDone?:boolean;checkpoints?:Array<{step:string;state:Saved}>}
function preserveDetachedFilter(v:Saved,p=v.physical){
 if(!p||p.cursor%9!==8||!/^r1-filter:1$|^r2-filter:|^chem-b-filter:/.test(p.key))return
 const event=[...p.events].reverse().find(e=>e.source.startsWith('filter:membrane:')&&e.target==='filter-waste')
 if(event)v.legacyFilterSampleId=event.source.slice('filter:membrane:'.length)
}
export function migrateWorkflow(s:RouteSession):RouteSession {
 const v=s as Saved
 if((v.workflowVersion??0)>=14)return s
 if(v.workflowVersion===12){upgradeDmsoWorkingSolution(v);v.workflowVersion=13;return migrateWorkflow(s)}
 if(v.workflowVersion===13){
  if(v.routeId==='chem-synthesis'&&v.planId==='scheme-2002'&&v.started){
   v.legacyChemicalOperations=true
   const oldStep=v.stepIndex
   if(oldStep>=10)v.stepIndex=oldStep+4
   if(!v.complete&&[0,1,2,6,7,9].includes(oldStep)&&v.physical){
    const p=v.physical
    ;(v.legacyOperationAudits??=[]).push({version:13,stepIndex:v.stepIndex,physical:structuredClone(p)})
    p.cursor=0;p.fields={};p.busyUntil=0;p.pending=null;p.held=null;p.dock=null;p.locations['chem:flask']='chem:flask-rest';v.actionIndex=0
    const clear=oldStep===0?/^(chem:heat:|feed:chem:feed:(quercetin|ph2ccl2)$)/:oldStep===1?/^column:chem-a-isolate:/:oldStep===2?/^feed:chem:feed:(protected|dmf|donor|k2co3)$/:oldStep===6?/^column:chem-a-6:/:oldStep===7?/^(h2:|deac:|pd:|column:chem-a-9:|feed:chem:feed:(meoh|naome|resin)$)/:/^(nmr:|feed:chem:feed:nmr-solid$)/
    for(const key of Object.keys(p.processed))if(clear.test(key))delete p.processed[key]
    v.log.push({kind:'action',text:'本步实体操作已更新：从本步开始重新准备。旧操作状态另行留档，原记录保留；未补记新的投料、分离或测量结果。'})
   }
  }
  v.checkpoints?.forEach(c=>{migrateWorkflow(c.state);if(c.state.routeId==='chem-synthesis'&&c.state.planId==='scheme-2002'){const id=routeById(c.state.routeId,c.state.planId).steps[c.state.stepIndex].id;if(c.step!==id)Object.assign(c,{legacyStep:c.step,step:id})}});v.workflowVersion=14;return s
 }
 if(v.workflowVersion===11){
  if(v.started&&!v.complete)preserveDetachedFilter(v)
  v.checkpoints?.forEach(c=>migrateWorkflow(c.state))
  v.workflowVersion=12;return migrateWorkflow(s)
 }
 if(v.workflowVersion===10){
  if(v.routeId==='chem-acid'&&v.started&&!v.complete&&v.stepIndex<2){
   v.started=false;v.stepIndex=0;v.actionIndex=0;v.retrieved=false;v.tipAttached=false;v.aspirated=false;v.cycleDispensed=false;v.opened=false;v.repetition=0;v.needsReset=false;v.volumeText='';delete v.physical;delete v.checkpoints
   v.log.push({kind:'action',text:'配液顺序已更新：先加入芦丁储液，再加入本组酸液。本组从配液开始，旧记录保留。'})
  }
  v.workflowVersion=11;return migrateWorkflow(s)
 }
 if(v.workflowVersion===9){
  if(v.routeId==='chem-synthesis'&&!v.planId&&v.started){
   const oldIdentify=9,oldReport=10
   if(v.stepIndex===oldReport)v.stepIndex++
   if(v.stepIndex===oldIdentify&&v.physical){v.physical.key='';v.physical.cursor=0;v.physical.pending=null;v.physical.busyUntil=0}
   v.checkpoints=v.checkpoints?.filter(entry=>entry.step!=='chem-a-identify').map(entry=>({step:entry.step,state:migrateWorkflow(entry.state)}))
  }
  v.workflowVersion=11
  return migrateWorkflow(s)
 }
 if(v.started&&(v.routeId==='chem-synthesis'||v.routeId==='chem-acid')){
  v.started=false;v.complete=false;v.stepIndex=0;v.actionIndex=0;v.sampleCount=0
  v.hplcStage='settings';v.needsReset=false
  delete v.physical;delete v.checkpoints
  v.log.push({kind:'action',text:'已保留旧版操作记录。新版化学流程从样品准备开始。'})
 }
 if((v.workflowVersion??0)<8&&v.routeId==='R2'){
  for(const c of v.checkpoints??[]){migrateWorkflow(c.state);c.step=c.state.stepIndex===18?'r2-tlc':c.state.stepIndex===19?'r2-filter':c.step}
  const p=(v as Saved&{physical?:Physical}).physical
  if(v.stepIndex===18){
   if(v.actionIndex===0&&p)v.legacyFilterResume=structuredClone(p)
   else v.legacyFilterDone=true
   v.stepIndex=18;v.actionIndex=0
   if(p){p.key='';p.cursor=0;p.pending=null;p.busyUntil=0}
  }else if(v.stepIndex===19){
   v.stepIndex=18;v.actionIndex=0;v.legacyFilterDone=true
   if(p){p.key='';p.cursor=0;p.pending=null;p.busyUntil=0}
  }
 }
 v.workflowVersion=11
 return migrateWorkflow(s)
}
export function finishTlcMigration(s:RouteSession,p:Physical):void{
 const v=s as Saved
 if(v.legacyFilterDone){v.stepIndex=20;v.actionIndex=0;v.log.push({kind:'action',text:'沿用旧存档已完成的过滤与装载记录。'});delete v.legacyFilterDone}
 else if(v.legacyFilterResume){const events=p.events;Object.assign(p,v.legacyFilterResume);p.events=events;delete v.legacyFilterResume;preserveDetachedFilter(v,p)}
}

/** Course-only compatibility from the earlier chemistry sequence. Current
 * operation revisions resume exactly; the old reset must never run on v14. */
export function restoreCourseSession(s:RouteSession):RouteSession {
 const previousVersion=s.workflowVersion??0,needsRevision=s.routeId==='chem-synthesis'&&s.chemicalRevision!==2
 migrateWorkflow(s)
 if(needsRevision){
  const v=s as Saved,p=v.physical
  if(previousVersion<14&&p){
   const step=routeById(s.routeId,s.planId).steps[s.stepIndex]?.id
   if(step&&['chem-a-isolate','chem-a-protect3','chem-a-7','chem-a-9'].includes(step)){p.cursor=0;p.pending=null;p.busyUntil=0}
   if(p.processed['chem:a:protected'])p.processed['chem:a:identified']=[...p.processed['chem:a:protected'],'沿用旧记录的中间体结构参照']
  }
  s.chemicalRevision=2
 }
 return s
}
