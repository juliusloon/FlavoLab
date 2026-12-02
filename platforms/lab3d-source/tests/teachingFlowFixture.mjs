import assert from 'node:assert/strict'
import {teachingOrigin} from '../src/lab/teachingPlan.ts'
let seq=0
// Explicit teacher-configured test inputs, not literature schedules or prepared stock claims.
export function confirmTeachingPlan(store,runId,{events=[],requiredGroupIds,sampleTimeMs=36000000,sampleVolumeUl=20}={}){
 const s=store.getSnapshot(),run=s.runs.find(r=>r.id===runId),version=run.planVersion+1,groups=requiredGroupIds??run.groupIds
 const all=structuredClone(events)
 function event(type,due,target,spec){
  return{id:'test-required-'+ ++seq,runId,type,dueAtMs:due,targetId:target,actionSpecification:{...spec,planVersion:version,assignmentKind:'teacher_task',label:'明确配置的测试任务'},dependencies:[],sameTimeOrder:all.length+1,status:'scheduled',actualExecutedAtMs:null,executionOperationId:null,delayMs:null,skipReason:null,sourceKind:'teaching_fixture'}
 }
 const endpoint=all.find(e=>e.type==='endpoint')
 for(const gid of groups){
  const c=s.containers.find(c=>c.runId===runId&&c.groupId===gid&&!s.parallelSources.some(p=>p.containerId===c.id))
  if(!all.some(e=>e.type==='sample'&&e.targetId===c.id))all.push(event('sample',endpoint?Math.max(0,endpoint.dueAtMs-1):sampleTimeMs,c.id,{volumeUl:sampleVolumeUl,samplingMode:'serial'}))
  if((run.routeMode==='R1_fed_batch'||run.routeMode.startsWith('R3_'))&&!all.some(e=>e.type==='feed'&&e.targetId===c.id&&s.reagentLots.find(l=>l.id===e.actionSpecification.lotId)?.solutes.some(v=>v.substanceId==='quercetin'))){
   const lot=s.reagentLots.find(l=>l.id==='teaching-quercetin')??s.reagentLots.find(l=>l.id==='sop-'+run.routeMode+'-quercetin')
   assert.ok(lot,'Test fixture needs an explicit quercetin lot')
   all.push(event('feed',Math.max(0,(endpoint?.dueAtMs??sampleTimeMs)-2),c.id,{lotId:lot.id,volumeUl:1}))
  }
 }
 all.forEach((e,i)=>{e.sameTimeOrder=i+1;e.actionSpecification.planVersion=version;if(e.type==='sample')e.actionSpecification.samplingMode='serial'})
 const plan={version:1,planVersion:version,status:'confirmed',requiredGroupIds:[...groups],requiredEventIds:all.map(e=>e.id),samplingStrategy:'serial',timeOrigin:teachingOrigin(run.routeMode),allowExtraSamples:true,scheduleSource:'teacher_config',note:'显式测试计划，时间和体积仅用于回归，不代表文献事件或已配制母液。'}
 const result=store.dispatch({id:'test-confirm-plan-'+ ++seq,type:'timeline.plan',runId,expectedRevision:run.revision,payload:{events:all,pausePolicy:'pause_on_due',teachingPlan:plan}})
 assert.equal(result.accepted,true,JSON.stringify(result.issues));return all
}
