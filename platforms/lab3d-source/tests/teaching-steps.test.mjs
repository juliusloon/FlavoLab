import {confirmTeachingPlan} from './teachingFlowFixture.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createLabStore } from '../src/lab/store.ts'
import { createTeachingReagentLots } from '../src/lab/reagents.ts'
import { getAvailableActions } from '../src/interaction/selection.ts'
import { manipulationState } from '../src/lab/interactionProtocol.ts'
import { getSopDefinition } from '../src/lab/sopDefinitions.ts'
import { getGuideState, getTeachingSteps, GUIDE_ACTION_MAP } from '../src/teaching/steps.ts'
import { renderTaskCard } from '../src/ui/taskCard.ts'
import { renderStepTimeline } from '../src/ui/stepTimeline.ts'
import { guideDisabledReason } from '../src/ui/language.ts'

let serial=0
function fixture(){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun('R1_standard','teaching_fixture')
 const ctx={runId:run.id,groupId:run.groupIds[0]}
 const send=(type,payload,id='guide-test-'+ ++serial)=>store.dispatch({id,type,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision,payload})
 const ok=r=>assert.equal(r.accepted,true,JSON.stringify(r.issues))
 ok(send('sop.enroll',{version:1}));ok(send('run.transition',{nextPhase:'assembling'}));ok(send('interaction.enroll',{version:1}))
 const view=preparation=>getGuideState(store.getSnapshot(),ctx,preparation)
 function aspirate(role,volume){
  const s=store.getSnapshot(),c=s.containers.find(c=>c.groupId===ctx.groupId),lot=s.reagentLots.find(l=>l.id==='sop-R1_standard-'+role)
  if(lot.activities.length&&!manipulationState(s,ctx).retrieved.includes(lot.id))ok(send('interaction.retrieve',{groupId:ctx.groupId,lotId:lot.id}))
  return send('interaction.aspirate',{containerId:c.id,lotId:lot.id,volumeUl:volume,expectedLedgerRevision:c.revision,expectedStockVolumeUl:lot.availableVolumeUl})
 }
 function dispense(id){
  const p=manipulationState(store.getSnapshot(),ctx).pending
  const {operationId,planVersion:_,...addition}=p
  return send('ledger.add',{...addition,aspirationOperationId:operationId},id)
 }
 function dose(role,volume){ok(aspirate(role,volume));ok(dispense())}
 function prepare(control=false){
  for(const [role,v]of [['buffer',10],['quercetin',10],['sucrose',20],['udp',5],...(!control?[['ugt',5],['sus',5]]:[]),['water',20],['water',20],['water',5],...(control?[['water',10]]:[])])dose(role,v)
  const c=store.getSnapshot().containers.find(c=>c.groupId===ctx.groupId)
  ok(send('ledger.mix',{containerId:c.id}));ok(send('interaction.place',{groupId:ctx.groupId,deviceId:'R1_incubator'}))
  ok(send('sop.conditions',{groupId:ctx.groupId,temperatureC:35,ph:7.5,equipmentPlaced:true,note:'Explicit teaching test'}))
 }
 return{store,run,ctx,send,ok,view,aspirate,dispense,dose,prepare}
}
test('five route declarations reuse existing SOP and distinguish local preparation from committed substeps',()=>{
 for(const mode of ['R1_standard','R1_fed_batch','R2_hydrolysis','R3_shake_flask','R3_fermenter']){
  const sop=getSopDefinition(mode),steps=getTeachingSteps(mode)
  assert.deepEqual(steps.slice(0,sop.steps.length).map(s=>s.id),sop.steps.map(s=>s.id))
  assert.ok(steps.every(s=>s.routeMode===mode&&s.doneWhen.dispatchTypes.length))
  for(const small of steps.flatMap(s=>s.smallSteps)){
   assert.ok(small.actionId)
   if(['choose','volume','reference'].includes(small.id))assert.equal(small.doneWhen,null)
   else assert.ok(small.doneWhen.dispatchTypes.length)
  }
 }
})
test('all coarse action IDs exist in the unchanged available-actions interface',()=>{
 const f=fixture(),snapshot=structuredClone(f.store.getSnapshot()),ids=new Set()
 for(const phase of ['draft','assembling','configuring','ready','running']){
  snapshot.runs[0].phase=phase
  for(const entityId of ['reaction','equipment','sample-rack','hplc','reagent:sop-R1_standard-buffer'])
   for(const action of getAvailableActions(snapshot,{...f.ctx,entityId}))ids.add(action.id)
 }
 for(const binding of Object.values(GUIDE_ACTION_MAP))assert.ok(ids.has(binding.actionId),binding.actionId)
})
test('selection and range only alter the current instruction, never facts or completion count',()=>{
 const f=fixture(),before=f.store.getSnapshot()
 assert.equal(f.view().currentSmallStepId,'choose')
 const chosen=f.view({selectedEntityId:'reagent:sop-R1_standard-buffer',volumeUl:null})
 assert.equal(chosen.currentSmallStepId,'volume')
 const ranged=f.view({selectedEntityId:'pipette',volumeUl:10})
 assert.equal(ranged.currentSmallStepId,'aspirate');assert.equal(ranged.completedCount,0)
 assert.equal(ranged.primaryAction.intent.intent.command,'aspirate')
 assert.equal(ranged.primaryAction.intent.intent.lotId,'sop-R1_standard-buffer')
 assert.deepEqual(f.store.getSnapshot(),before)
})
test('accepted aspiration advances to dispense but earns no completed formulation step',()=>{
 const f=fixture(),before=f.store.getSnapshot()
 f.ok(f.aspirate('buffer',10))
 const view=f.view()
 assert.equal(view.currentSmallStepId,'dispense');assert.equal(view.completedCount,0)
 assert.equal(view.primaryAction.actionId,'reaction.add')
 assert.deepEqual(f.store.getSnapshot().containers,before.containers)
 assert.deepEqual(f.store.getSnapshot().reagentLots,before.reagentLots)
})
test('rejected aspiration and stale revision cannot advance the guide or mutate facts',()=>{
 const f=fixture(),before=f.store.getSnapshot(),guide=f.view()
 assert.equal(f.aspirate('quercetin',10).accepted,false)
 assert.deepEqual(f.store.getSnapshot(),before);assert.deepEqual(f.view(),guide)
 assert.equal(f.store.dispatch({id:'guide-stale',type:'interaction.place',runId:f.run.id,expectedRevision:0,payload:{groupId:f.ctx.groupId,deviceId:'R1_incubator'}}).accepted,false)
 assert.deepEqual(f.view(),guide)
})
test('only accepted dispense completes the buffer step, and replay cannot add another tick',()=>{
 const f=fixture();f.ok(f.aspirate('buffer',10));f.ok(f.dispense('guide-one-dispense'))
 const snapshot=f.store.getSnapshot(),guide=f.view(),step=guide.steps.find(s=>s.id==='buffer')
 assert.equal(step.status,'complete');assert.deepEqual(step.receiptIds,['guide-one-dispense']);assert.equal(guide.completedCount,1)
 const envelope=snapshot.operationHistory.find(o=>o.action.id==='guide-one-dispense').action
 f.ok(f.store.dispatch(envelope));assert.deepEqual(f.view(),guide);assert.deepEqual(f.store.getSnapshot(),snapshot)
})
test('fabricated visual or ledger values without successful operation receipts earn no completion',()=>{
 const f=fixture();f.dose('buffer',10)
 const altered=structuredClone(f.store.getSnapshot())
 altered.operationHistory=altered.operationHistory.filter(o=>o.action.type!=='ledger.add')
 const guide=getGuideState(altered,f.ctx,{selectedEntityId:'reaction',volumeUl:10})
 assert.notEqual(guide.steps.find(s=>s.id==='buffer').status,'complete')
 assert.equal(guide.completedCount,0)
})
test('group switching, invalid context and reset cannot reuse another context completion',()=>{
 const f=fixture();f.dose('buffer',10);assert.equal(f.view().completedCount,1)
 f.ctx.groupId=f.run.groupIds[1];assert.equal(f.view().completedCount,0)
 assert.equal(getGuideState(f.store.getSnapshot(),{runId:f.run.id,groupId:'missing'}).enabled,false)
 f.ctx.groupId=f.run.groupIds[0];f.ok(f.store.resetRun(f.run.id))
 assert.equal(f.view().completedCount,0);assert.equal(f.view().primaryAction.intent.command,'restart')
})
test('legal no-enzyme control is explicitly skipped and never guided to add enzyme',()=>{
 const f=fixture();f.ctx.groupId=f.run.groupIds[1]
 assert.equal(f.view().steps.find(s=>s.id==='enzymes').status,'skipped')
 for(const [role,v]of [['buffer',10],['quercetin',10],['sucrose',20],['udp',5]])f.dose(role,v)
 const guide=f.view({selectedEntityId:'reaction',volumeUl:5})
 assert.equal(guide.currentStepId,'conditions')
 assert.notEqual(guide.primaryAction?.intent.intent?.command,'retrieve')
})
test('both groups require accepted conditions and startup remains incomplete until successful Start',()=>{
 const f=fixture();f.prepare()
 assert.equal(f.view().primaryAction.intent.kind,'group')
 f.ctx.groupId=f.run.groupIds[1];f.prepare(true)
 assert.equal(f.view().currentSmallStepId,'event');confirmTeachingPlan(f.store,f.run.id)
 assert.equal(f.view().currentSmallStepId,'audit');assert.equal(f.view().primaryAction.enabled,true)
 assert.equal(f.view().primaryAction.actionId,'conditions.enter')
 f.ok(f.send('run.transition',{nextPhase:'configuring'}));f.ok(f.send('run.transition',{nextPhase:'ready'}))
 assert.equal(f.view().currentSmallStepId,'start')
 assert.notEqual(f.view().steps.find(s=>s.id==='start').status,'complete')
 f.ok(f.send('run.transition',{nextPhase:'running'}))
 assert.equal(f.view().steps.find(s=>s.id==='start').status,'complete')
 assert.equal(f.view().currentStepId,'sampling')
})
test('extra actual sample opens independent processing without completing required sampling; a panel is not evidence',()=>{
 const f=fixture();f.prepare();f.ctx.groupId=f.run.groupIds[1];f.prepare(true)
 confirmTeachingPlan(f.store,f.run.id)
 for(const nextPhase of ['configuring','ready','running'])f.ok(f.send('run.transition',{nextPhase}))
 const source=f.store.getSnapshot().containers.find(c=>c.groupId===f.ctx.groupId)
 f.ok(f.send('sample.quickCollect',{sourceContainerId:source.id,volumeUl:100}))
 const guide=f.view()
 assert.notEqual(guide.steps.find(s=>s.id==='sampling').status,'complete')
 assert.equal(guide.currentStepId,'sampling')
 assert.equal(guide.primaryAction.intent.command,'jump')
 assert.notEqual(guide.steps.find(s=>s.id==='processing').status,'complete')
})
test('task card and timeline escape text, expose keyboard buttons and never encode a completion command',()=>{
 const f=fixture(),guide=f.view()
 const html=renderTaskCard({...guide,title:'<script>bad</script>'},{groupLabel:'完整反应组',teachingPlan:true})
 assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('教学计划'))
 assert.ok(html.includes('data-guide-action'));assert.ok(html.includes('前往当前操作位'))
 assert.ok(!html.includes('data-command='))
 const timeline=renderStepTimeline(guide)
 assert.ok(timeline.includes('aria-current="step"'));assert.ok(timeline.includes('disabled'))
 assert.ok(!timeline.includes('data-command='));assert.ok(!timeline.includes('dispatch'))
 assert.match(guideDisabledReason('先填写反应体积与器材'),/开始本路线/)
})
test('main dock is not clipped in immersive WebGL and HUD hooks reuse the existing subscription',()=>{
 const css=readFileSync(new URL('../src/ui/practicalHud.css',import.meta.url),'utf8')
 assert.ok(!css.includes('clip-path:inset(50%)'))
 assert.match(css,/\[data-dock-actions\]\s*\{\s*position:\s*relative;\s*width:\s*auto;\s*height:\s*auto/)
 const hud=readFileSync(new URL('../src/ui/practicalHud.ts',import.meta.url),'utf8')
 assert.match(hud,/data-guide-steps/);assert.match(hud,/data-guide-task/)
 assert.match(hud,/const unsubscribe=store.subscribe/)
 assert.ok(!hud.includes('createLabStore('))
})

test('an unrelated successful addition cannot certify another SOP role',()=>{
 const f=fixture();f.dose('buffer',10);f.dose('quercetin',10)
 const snapshot=structuredClone(f.store.getSnapshot())
 snapshot.operationHistory=snapshot.operationHistory.filter(o=>!(o.action.type==='ledger.add'&&o.action.payload.lotId==='sop-R1_standard-buffer'))
 const guide=getGuideState(snapshot,f.ctx)
 assert.notEqual(guide.steps.find(s=>s.id==='buffer').status,'complete')
 assert.equal(guide.completedCount,0)
})
test('binding identity changes after a committed revision or a group switch',()=>{
 const f=fixture(),before=f.view({selectedEntityId:'pipette',volumeUl:10}).primaryAction.id
 f.ok(f.aspirate('buffer',5));f.ok(f.send('interaction.discard',{groupId:f.ctx.groupId}))
 assert.notEqual(f.view({selectedEntityId:'pipette',volumeUl:10}).primaryAction.id,before)
 f.ctx.groupId=f.run.groupIds[1]
 assert.notEqual(f.view({selectedEntityId:'pipette',volumeUl:10}).primaryAction.id,before)
})
