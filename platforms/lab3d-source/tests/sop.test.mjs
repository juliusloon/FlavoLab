import {confirmTeachingPlan} from './teachingFlowFixture.mjs'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLabStore } from '../src/lab/store.ts'
import { getSopDefinition, sopLotPrefix } from '../src/lab/sopDefinitions.ts'
import { getSopProgress, suggestedSopVolume, validateSopStart, selectableLots } from '../src/lab/sop.ts'
import { serializeLabState, restoreLabState } from '../src/lab/persistence.ts'
let serial=0
function setup(mode='R1_standard'){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun(mode,'teaching_fixture')
 const send=(type,payload,id='sop-test-'+ ++serial)=>store.dispatch({id,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision,type,payload})
 assert.equal(send('sop.enroll',{version:1}).accepted,true)
 assert.equal(send('run.transition',{nextPhase:'assembling'}).accepted,true)
 const context=groupId=>({runId:run.id,groupId})
 const add=(groupId,role,volume)=>{
   const s=store.getSnapshot(),c=s.containers.find(c=>c.groupId===groupId),lot=s.reagentLots.find(l=>l.id===sopLotPrefix(mode)+role)
   const v=volume??suggestedSopVolume(s,context(groupId),lot.id)
   return send('ledger.add',{containerId:c.id,lotId:lot.id,volumeUl:v,expectedLedgerRevision:c.revision,expectedStockVolumeUl:lot.availableVolumeUl})
 }
 function finish(groupId){
   let p=getSopProgress(store.getSnapshot(),context(groupId)),guard=0
   while(p.current&&p.current.id!=='conditions'&&++guard<20){
     if(p.current.id==='cells'){
       assert.equal(send('sop.inoculation',{groupId,strainId:'BS400G',reference:'教学情境接种记录，细胞量未知'}).accepted,true)
     }else{
       if(mode==='R2_hydrolysis'&&p.current.id==='substrates')assert.equal(send('sop.dmso',{groupId,percent:5,basis:'课程明确采用方法与图注5%'}).accepted,true)
       const role=p.recommendedLotIds.map(id=>id.replace(sopLotPrefix(mode),''))[0]
       assert.ok(role,JSON.stringify(p))
       const result=add(groupId,role)
       assert.equal(result.accepted,true,JSON.stringify(result.issues))
     }
     p=getSopProgress(store.getSnapshot(),context(groupId))
   }
   if(p.remainingVolumeUl>0)assert.equal(add(groupId,'water').accepted,true)
   const c=store.getSnapshot().containers.find(c=>c.groupId===groupId)
   assert.equal(send('ledger.mix',{containerId:c.id}).accepted,true)
   const def=getSopDefinition(mode)
   assert.equal(send('sop.conditions',{groupId,temperatureC:def.temperatureC,ph:def.ph,equipmentPlaced:true,note:def.ph===null?'摇瓶pH及转速待教师确认；模拟流程练习':''}).accepted,true)
   assert.equal(getSopProgress(store.getSnapshot(),context(groupId)).ready,true)
 }
 return{store,run,send,add,finish,context}
}
test('R1 steps require committed quantities, block skipped order and ignore checkbox-only claims',()=>{
 const {store,run,send,add,context}=setup(),groupId=run.groupIds[0]
 const before=store.getSnapshot()
 assert.equal(add(groupId,'ugt',5).accepted,false)
 assert.deepEqual(store.getSnapshot(),before)
 assert.equal(getSopProgress(before,context(groupId)).stepNumber,1)
 assert.equal(add(groupId,'buffer',5).accepted,true)
 assert.equal(getSopProgress(store.getSnapshot(),context(groupId)).stepNumber,1)
 assert.equal(add(groupId,'buffer',5).accepted,true)
 assert.equal(getSopProgress(store.getSnapshot(),context(groupId)).stepNumber,2)
 send('group.prepare',{groupId,preparation:{containerReady:true,substratePresent:true,conditionsConfigured:true,enzymePresent:true,cellsPresent:false}})
 assert.ok(validateSopStart(store.getSnapshot(),store.getSnapshot().runs.find(r=>r.id===run.id)).length)
 const frozen=store.getSnapshot()
 assert.equal(add(groupId,'quercetin',11).accepted,false)
 assert.deepEqual(store.getSnapshot(),frozen)
})
for(const mode of ['R1_standard','R1_fed_batch','R2_hydrolysis','R3_shake_flask','R3_fermenter']){
 test(mode+' completes current group and lawful control through Store with an explicit confirmed test plan and no generated signals',()=>{
  const {store,run,send,finish,context}=setup(mode)
  for(const groupId of run.groupIds)finish(groupId)
  const s=store.getSnapshot(),control=s.groups.find(g=>g.runId===run.id&&g.kind!=='complete')
  const steps=getSopProgress(s,context(control.id)).steps
  assert.ok(steps.some(x=>x.status==='skipped'))
  assert.equal(control.preparation.enzymePresent,false);assert.equal(control.preparation.cellsPresent,false)
  assert.equal(send('run.transition',{nextPhase:'configuring'}).accepted,true)
  assert.equal(send('run.transition',{nextPhase:'ready'}).accepted,true)
  assert.deepEqual(store.getSnapshot().timelineEvents,[])
  confirmTeachingPlan(store,run.id)
  assert.equal(send('run.transition',{nextPhase:'running'}).accepted,true)
  const after=store.getSnapshot()
  assert.equal(after.clocks.find(c=>c.runId===run.id).status,'running')
  assert.deepEqual(after.rawChromatograms,[]);assert.deepEqual(after.analysisResults,[]);assert.ok(after.timelineEvents.length>=run.groupIds.length)
  if(mode.startsWith('R3_'))assert.ok(after.containers.filter(c=>c.runId===run.id).every(c=>c.compositionStatus==='reaction_unknown'))
 })
}
test('R2 DMSO variants require an explicit choice, not an invented maximum',()=>{
 const {store,run,send,add,context}=setup('R2_hydrolysis'),groupId=run.groupIds[0]
 add(groupId,'buffer')
 const before=store.getSnapshot()
 assert.equal(add(groupId,'rutin',1000).accepted,false)
 assert.deepEqual(store.getSnapshot(),before)
 send('sop.dmso',{groupId,percent:0.5,basis:'课程采用结果段0.5%，原文冲突保留'})
 assert.equal(suggestedSopVolume(store.getSnapshot(),context(groupId),sopLotPrefix('R2_hydrolysis')+'dmso'),50)
 assert.equal(add(groupId,'dmso',50).accepted,true)
 const after=store.getSnapshot()
 assert.equal(send('sop.dmso',{groupId,percent:5,basis:'改用5%'}).accepted,false)
 assert.deepEqual(store.getSnapshot(),after)
})
test('SOP resumes from journal and ledger, reset clears completion and keeps evidence types isolated',()=>{
 const {store,run,add,context}=setup()
 add(run.groupIds[0],'buffer')
 const state=serializeLabState(store.getSnapshot(),context(run.groupIds[0]))
 const restored=restoreLabState(state)
 assert.equal(restored.accepted,true,JSON.stringify(restored.issues))
 assert.equal(getSopProgress(restored.snapshot,context(run.groupIds[0])).stepNumber,2)
 const next=createLabStore({initialState:state})
 const before=next.getSnapshot()
 assert.equal(next.resetRun(run.id).accepted,true)
 assert.equal(getSopProgress(next.getSnapshot(),context(run.groupIds[0])).stepNumber,1)
 assert.deepEqual(next.getSnapshot().reagentLots,before.reagentLots)
 const normal=next.createRun('R1_standard')
 assert.equal(selectableLots(next.getSnapshot(),normal.id).some(l=>l.sourceKind==='teaching_fixture'),false)
})
