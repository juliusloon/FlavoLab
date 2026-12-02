import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLabStore } from '../src/lab/store.ts'
import { createTeachingReagentLots } from '../src/lab/reagents.ts'
import { createEntityRegistry } from '../src/interaction/entityRegistry.ts'
import { createSelectionController, getAvailableActions } from '../src/interaction/selection.ts'
import { currentTask, operationEntries, virtualTime } from '../src/ui/practicalHudModel.ts'

let serial=0
function setup(){
  const store=createLabStore({reagentLots:createTeachingReagentLots()})
  const run=store.createRun('R1_standard','teaching_fixture')
  const context={runId:run.id,groupId:run.groupIds[0]}
  const send=(type,payload)=>store.dispatch({id:'hud-test-'+ ++serial,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision,type,payload})
  const add=(groupId,volume)=>{
    const state=store.getSnapshot(),c=state.containers.find(c=>c.groupId===groupId),lot=state.reagentLots.find(l=>l.id==='teaching-water')
    return send('ledger.add',{containerId:c.id,lotId:lot.id,volumeUl:volume,expectedLedgerRevision:c.revision,expectedStockVolumeUl:lot.availableVolumeUl})
  }
  return{store,run,context,send,add}
}
test('notebook task and logs derive from accepted facts, never selection or rejected intent',()=>{
  const {store,context,send,add}=setup()
  assert.match(currentTask(store.getSnapshot(),context),/开始装配/)
  assert.equal(send('run.transition',{nextPhase:'assembling'}).accepted,true)
  assert.equal(add(context.groupId,10).accepted,true)
  const before=store.getSnapshot(),entries=operationEntries(before,context)
  assert.equal(add(context.groupId,10000).accepted,false)
  assert.deepEqual(store.getSnapshot(),before)
  assert.deepEqual(operationEntries(store.getSnapshot(),context),entries)
  assert.match(entries.find(e=>e.text.includes('加入')).text,/10 μL 教学水/)
  assert.match(currentTask(before,context),/混匀/)
})
test('current-group timeline excludes additions and sample plans belonging to other groups',()=>{
  const {store,run,context,send,add}=setup()
  send('run.transition',{nextPhase:'assembling'})
  add(context.groupId,10);add(run.groupIds[1],20)
  const source=store.getSnapshot().containers.find(c=>c.groupId===run.groupIds[1])
  send('sample.plan',{sourceContainerId:source.id,samplingMode:'serial',volumeUl:1,plannedAtMs:null,capacityUl:1000})
  const own=operationEntries(store.getSnapshot(),context)
  assert.equal(own.filter(e=>e.text.includes('加入')).length,1)
  assert.equal(own.some(e=>e.text.includes('取样计划')),false)
  const other=operationEntries(store.getSnapshot(),{...context,groupId:run.groupIds[1]})
  assert.match(other.find(e=>e.text.includes('加入')).text,/20 μL/)
})
test('one shared reaction model resolves to current business container after group or run changes',()=>{
  const {store,run,context}=setup(),registry=createEntityRegistry()
  const a=registry.resolve(store.getSnapshot(),context,'reaction')
  const b=registry.resolve(store.getSnapshot(),{...context,groupId:run.groupIds[1]},'reaction')
  assert.equal(a.sceneObjectName,b.sceneObjectName)
  assert.notEqual(a.containerId,b.containerId)
  const r2=store.createRun('R2_hydrolysis','teaching_fixture')
  const second=registry.resolve(store.getSnapshot(),{runId:r2.id,groupId:r2.groupIds[0]},'reaction')
  assert.notEqual(second.runId,a.runId);assert.notEqual(second.containerId,a.containerId)
})
test('selection changes only highlight and action descriptions; HPLC never creates signal',()=>{
  const {store,context}=setup(),before=store.getSnapshot(),highlights=[]
  const selection=createSelectionController({getSnapshot:()=>store.getSnapshot(),initialContext:context,highlightObject:n=>highlights.push(n)})
  selection.selectEntity('hplc')
  const actions=getAvailableActions(store.getSnapshot(),selection.getSnapshot())
  assert.equal(actions.some(a=>a.id==='hplc.injection'&&a.enabled),false)
  assert.ok(actions.filter(a=>!a.enabled).every(a=>a.disabledReason))
  selection.selectEntity('reaction')
  assert.ok(getAvailableActions(store.getSnapshot(),selection.getSnapshot()).some(a=>a.id==='assembly.begin'))
  assert.deepEqual(store.getSnapshot(),before)
  assert.deepEqual(highlights,['HPLC_machine','R1_standard_tube'])
  selection.dispose()
})
test('real and virtual times remain separate and missing historical wall time stays missing',()=>{
  const {store,context}=setup(),s=structuredClone(store.getSnapshot())
  delete s.operationHistory[0].occurredAt
  s.operationHistory[0].atVirtualMs=3661000
  const entry=operationEntries(s,context)[0]
  assert.equal(entry.wallTime,'时间未记录');assert.equal(entry.virtualTime,'01:01:01')
  assert.equal(virtualTime(3600000),'01:00:00')
})
test('current-run reset preserves other runs, consumed stock and audit receipts',()=>{
  const {store,run,context,send,add}=setup()
  send('run.transition',{nextPhase:'assembling'});add(context.groupId,10)
  const other=store.createRun('R2_hydrolysis','teaching_fixture')
  const state=store.getSnapshot(),otherContainers=state.containers.filter(c=>c.runId===other.id)
  assert.equal(store.resetRun(run.id).accepted,true)
  const after=store.getSnapshot()
  assert.equal(after.containers.find(c=>c.groupId===context.groupId).nominalVolumeUl.value,0)
  assert.equal(after.clocks.find(c=>c.runId===run.id).virtualElapsedMs,0)
  assert.deepEqual(after.containers.filter(c=>c.runId===other.id),otherContainers)
  assert.deepEqual(after.reagentLots,state.reagentLots)
  assert.ok(after.operationHistory.length>state.operationHistory.length)
  assert.ok(after.runs.find(r=>r.id===run.id).revision>state.runs.find(r=>r.id===run.id).revision)
})
