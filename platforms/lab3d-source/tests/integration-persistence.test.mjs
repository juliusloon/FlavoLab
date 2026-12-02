import assert from 'node:assert/strict'
import test from 'node:test'
import { createLabStore } from '../src/lab/store.ts'
import { createTeachingReagentLots } from '../src/lab/reagents.ts'
import { serializeLabState, restoreLabState, LAB_STORAGE_KEY } from '../src/lab/persistence.ts'
import { readLocalLab, createLocalPersistence } from '../src/lab/localPersistence.ts'
import { emptyProcessingParameters } from '../src/lab/sampleProtocols.ts'
import { createCalibrationPolicy } from '../src/lab/calibration.ts'
import { createOperationId } from '../src/lab/ids.ts'
import { createTimelineScheduler } from '../src/lab/timelineScheduler.ts'
import { buildAdvisorContext } from '../src/advisor/context.ts'
import { createAdvisorClient, StaleAdvisorReplyError } from '../src/advisor/client.ts'
let sequence=0
const snap=s=>s.getSnapshot()
function send(s,r,type,payload,id='integration-'+ ++sequence){
  return s.dispatch({id,runId:r.id,type,payload,expectedRevision:snap(s).runs.find(x=>x.id===r.id).revision})
}
function ok(r){assert.equal(r.accepted,true,JSON.stringify(r.issues));return r}
function ready(mode='R1_standard'){
  const store=createLabStore({reagentLots:createTeachingReagentLots()})
  const run=store.createRun(mode,'teaching_fixture')
  ok(send(store,run,'run.transition',{nextPhase:'assembling'}))
  for(const groupId of run.groupIds){
    const c=snap(store).containers.find(c=>c.groupId===groupId)
    const lot=snap(store).reagentLots.find(l=>l.id==='teaching-water')
    ok(send(store,run,'ledger.add',{containerId:c.id,lotId:lot.id,volumeUl:100,
      expectedLedgerRevision:c.revision,expectedStockVolumeUl:lot.availableVolumeUl}))
    ok(send(store,run,'ledger.mix',{containerId:c.id}))
    ok(send(store,run,'group.prepare',{groupId,preparation:{containerReady:true,substratePresent:true,
      conditionsConfigured:true,enzymePresent:!mode.startsWith('R3_')&&groupId.endsWith('complete'),
      cellsPresent:mode.startsWith('R3_')&&groupId.endsWith('complete')}}))
  }
  ok(send(store,run,'run.transition',{nextPhase:'configuring'}))
  ok(send(store,run,'run.transition',{nextPhase:'ready'}))
  return{store,run,source:snap(store).containers.find(c=>c.groupId===run.groupIds[0])}
}
function collect(store,run,source,volumeUl=20){
  const id='plan-integration-'+ ++sequence
  ok(send(store,run,'sample.plan',{sourceContainerId:source.id,samplingMode:'serial',volumeUl,capacityUl:2000,plannedAtMs:null},id))
  const sampleId='sample:'+id
  ok(send(store,run,'sample.collect',{sampleId}))
  return sampleId
}
const clone=v=>JSON.parse(JSON.stringify(v))
function roundtrip(store,context=null){
  const document=clone(serializeLabState(snap(store),context))
  const restored=restoreLabState(document)
  assert.equal(restored.accepted,true,JSON.stringify(restored.issues))
  return{document,restored,reopened:createLabStore({initialState:document})}
}
test('complete structural roundtrip restores all five route contexts with isolated containers',()=>{
  const {store,run}=ready()
  for(const mode of ['R1_fed_batch','R2_hydrolysis','R3_shake_flask','R3_fermenter'])store.createRun(mode,'teaching_fixture')
  const context={runId:run.id,groupId:run.groupIds[1]}
  const {restored,reopened}=roundtrip(store,context)
  assert.deepEqual(restored.context,context)
  assert.equal(snap(reopened).runs.length,5)
  assert.equal(snap(reopened).containers.filter(c=>c.runId===run.id)[0].nominalVolumeUl.value,100)
  assert.ok(snap(reopened).containers.filter(c=>c.runId!==run.id).every(c=>c.nominalVolumeUl.value===0))
})
test('refresh freezes main and sample clocks, no wall-date catchup, resumes with new monotonic baseline',()=>{
  const {store,run,source}=ready('R2_hydrolysis')
  ok(send(store,run,'run.transition',{nextPhase:'running'}))
  store.advanceTimelines(1000)
  const id=collect(store,run,source)
  ok(send(store,run,'sample.startQuench',{sampleId:id,protocolId:'r2_heat',methanolLotId:null,methanolVolumeUl:null}))
  store.advanceSampleProcessing(500)
  const before=snap(store),{reopened,document}=roundtrip(store)
  document.savedAt='2000-01-01T00:00:00.000Z'
  const ancient=createLabStore({initialState:document})
  assert.equal(snap(ancient).clocks[0].virtualElapsedMs,before.clocks[0].virtualElapsedMs)
  assert.equal(snap(reopened).clocks[0].status,'paused')
  assert.equal(snap(reopened).samples[0].processingClock.status,'paused')
  assert.match(snap(reopened).clocks[0].pauseReason,/离线时间不补算/)
  let now=1000000
  const scheduler=createTimelineScheduler(reopened,()=>now)
  now+=500000;scheduler.tick()
  assert.equal(snap(reopened).clocks[0].virtualElapsedMs,before.clocks[0].virtualElapsedMs)
  ok(send(reopened,run,'timeline.control',{command:'resume'}))
  now+=100;scheduler.tick()
  assert.equal(snap(reopened).clocks[0].virtualElapsedMs,before.clocks[0].virtualElapsedMs+12000)
  assert.equal(snap(reopened).samples[0].processingClock.elapsedMs,before.samples[0].processingClock.elapsedMs)
  scheduler.dispose()
})
test('completed feed and durable action receipt cannot execute again after refresh',()=>{
  const {store,run,source}=ready('R1_fed_batch')
  const version=snap(store).runs[0].planVersion+1
  ok(send(store,run,'timeline.plan',{pausePolicy:'pause_on_due',events:[{
    id:'persisted-feed',runId:run.id,type:'feed',dueAtMs:60000,targetId:source.id,
    actionSpecification:{planVersion:version,lotId:'teaching-sugar',volumeUl:5},
    dependencies:[],sameTimeOrder:1,sourceKind:'teaching_fixture',
  }]}))
  ok(send(store,run,'run.transition',{nextPhase:'running'}))
  store.advanceTimelines(1000000)
  const action={id:'durable-feed',type:'timeline.execute',runId:run.id,expectedRevision:snap(store).runs[0].revision,
    payload:{eventId:'persisted-feed',planVersion:version}}
  const receipt=ok(store.dispatch(action)),{reopened}=roundtrip(store)
  const before=snap(reopened)
  assert.deepEqual(reopened.dispatch(action),receipt)
  assert.deepEqual(snap(reopened),before)
  assert.equal(send(reopened,run,'timeline.execute',action.payload).accepted,false)
  assert.deepEqual(snap(reopened),before)
  assert.equal(before.timelineEvents[0].status,'completed')
  assert.equal(before.containers.find(c=>c.id===source.id).nominalVolumeUl.value,105)
  assert.equal(before.reagentLots.find(l=>l.id==='teaching-sugar').availableVolumeUl,9995)
})
test('due and in-progress sample stays pending through refresh and never becomes completed by viewing',()=>{
  const {store,run,source}=ready()
  const version=snap(store).runs[0].planVersion+1
  ok(send(store,run,'timeline.plan',{pausePolicy:'pause_on_due',events:[{
    id:'persisted-sample',runId:run.id,type:'sample',dueAtMs:60000,targetId:source.id,
    actionSpecification:{planVersion:version,volumeUl:20},dependencies:[],sameTimeOrder:1,sourceKind:'teaching_fixture',
  }]}))
  ok(send(store,run,'run.transition',{nextPhase:'running'}));store.advanceTimelines(30000)
  ok(send(store,run,'timeline.begin',{eventId:'persisted-sample',planVersion:version}))
  const {reopened}=roundtrip(store)
  assert.equal(snap(reopened).timelineEvents[0].status,'in_progress')
  assert.equal(snap(reopened).samples[0].status,'planned')
  assert.equal(snap(reopened).clocks[0].virtualElapsedMs,60000)
  ok(send(reopened,run,'timeline.control',{command:'resume'}))
  assert.equal(snap(reopened).clocks[0].status,'waiting_action')
  ok(send(reopened,run,'timeline.execute',{eventId:'persisted-sample',planVersion:version}))
  assert.equal(snap(reopened).samples[0].collectedAtMs,60000)
  assert.equal(snap(reopened).containers.find(c=>c.id===source.id).nominalVolumeUl.value,80)
})
test('malformed saves, dangerous keys, nonfinite values, invalid schema and scene objects are rejected atomically',()=>{
  const {store}=ready(),valid=serializeLabState(snap(store)),before=snap(store)
  for(const bad of [
    null,{}, {...valid,schemaVersion:99},{...valid,savedAt:'yesterday-ish'},
    {...valid,payload:{snapshot:{...valid.payload.snapshot,runs:'bad'},context:null}},
    {...valid,payload:{...valid.payload,scene:{visible:true}}},
    {...valid,payload:{snapshot:{...valid.payload.snapshot,dom:()=>{}},context:null}},
    {...valid,payload:{snapshot:{...valid.payload.snapshot,clocks:[{...valid.payload.snapshot.clocks[0],virtualElapsedMs:Infinity}]},context:null}},
    JSON.parse('{"schemaVersion":1,"savedAt":"2026-11-06","payload":{"__proto__":{}}}'),
  ]){
    assert.equal(restoreLabState(bad).accepted,false)
    assert.deepEqual(snap(store),before)
  }
})
test('nested types, cross-run references, duplicate identities, incorrect units and tampered balances are refused',()=>{
  const {store}=ready(),valid=clone(serializeLabState(snap(store)))
  const corruptions=[
    s=>s.groups[0].preparation.enzymePresent='yes',
    s=>s.containers[0].runId='other',
    s=>s.containers.push(clone(s.containers[0])),
    s=>s.containers[0].nominalVolumeUl.unit='mL',
    s=>s.containers[0].nominalVolumeUl.value=77,
    s=>s.reagentLots[0].solvents[0].volumeFraction=2,
    s=>s.runs[0].revision++,
    s=>s.operationHistory[1].action.type='execute_arbitrary_code',
  ]
  for(const corrupt of corruptions){
    const bad=clone(valid);corrupt(bad.payload.snapshot)
    assert.equal(restoreLabState(bad).accepted,false,corrupt.toString())
    assert.throws(()=>createLabStore({initialState:bad}),TypeError)
  }
})
test('oversized add and sample rejection remain atomic, including durable journal and exported receipt count',()=>{
  const {store,run,source}=ready()
  ok(send(store,run,'run.transition',{nextPhase:'configuring'}))
  const before=snap(store)
  assert.equal(send(store,run,'ledger.add',{containerId:source.id,lotId:'teaching-water',volumeUl:1000,
    expectedLedgerRevision:source.revision,expectedStockVolumeUl:9800}).accepted,false)
  assert.deepEqual(snap(store),before)
  ok(send(store,run,'run.transition',{nextPhase:'ready'}))
  ok(send(store,run,'run.transition',{nextPhase:'running'}))
  const id='oversized-'+ ++sequence
  ok(send(store,run,'sample.plan',{sourceContainerId:source.id,samplingMode:'serial',volumeUl:101,capacityUl:2000,plannedAtMs:null},id))
  const planned=snap(store)
  assert.equal(send(store,run,'sample.collect',{sampleId:'sample:'+id}).accepted,false)
  assert.deepEqual(snap(store),planned)
  const {reopened}=roundtrip(store)
  assert.equal(reopened.exportRunSummary(run.id).operations.length,planned.runs[0].revision)
})
test('R1 full workflow exports no-data analysis gaps and fivefold record without a fake result',()=>{
  const {store,run,source}=ready()
  ok(send(store,run,'run.transition',{nextPhase:'running'}))
  const sampleId=collect(store,run,source,100)
  ok(send(store,run,'sample.startQuench',{sampleId,protocolId:'r1_standard_methanol',methanolLotId:'teaching-methanol',methanolVolumeUl:400}))
  ok(send(store,run,'sample.completeQuench',{sampleId}))
  ok(send(store,run,'sample.ready',{sampleId}));ok(send(store,run,'sample.handoff',{sampleId}))
  ok(send(store,run,'analysis.gap',{sampleId,category:'calibration',description:'课程未提供同方法的标曲依据。'}))
  const before=snap(store),summary=store.exportRunSummary(run.id)
  assert.equal(summary.sampleLineage[0].record.nominalDilutionFactor.value,5)
  assert.equal(summary.handoffs[0].chromatogram,null);assert.equal(summary.handoffs[0].concentration,null)
  assert.equal(summary.signals.length,0);assert.equal(summary.calibrations.length,0);assert.equal(summary.calculations.length,0)
  assert.ok(summary.issues.some(i=>i.ruleId==='calibration.missing'))
  assert.equal(summary.evidenceGaps.length,1)
  assert.ok(summary.dataSources.teaching_fixture.includes(run.id))
  assert.equal(summary.dataSources.observation.length,0)
  summary.identity.phase='aborted';assert.deepEqual(snap(store),before)
  roundtrip(store)
})
test('R2 sample completes independent heat timer and ordered processing while main reaction runs',()=>{
  const {store,run,source}=ready('R2_hydrolysis')
  ok(send(store,run,'run.transition',{nextPhase:'running'}))
  const id=collect(store,run,source)
  ok(send(store,run,'sample.startQuench',{sampleId:id,protocolId:'r2_heat',methanolLotId:null,methanolVolumeUl:null}))
  store.advanceTimelines(1000)
  const elapsed=snap(store).clocks[0].virtualElapsedMs
  store.advanceSampleProcessing(15000)
  ok(send(store,run,'sample.completeQuench',{sampleId:id}))
  for(const stepType of ['extraction','freeze_dry','methanol_reconstitution','filter_0_45um'])
    ok(send(store,run,'sample.process',{sampleId:id,stepType,parameters:emptyProcessingParameters()}))
  ok(send(store,run,'sample.ready',{sampleId:id}));ok(send(store,run,'sample.handoff',{sampleId:id}))
  const summary=store.exportRunSummary(run.id)
  assert.equal(summary.identity.phase,'running');assert.equal(summary.clock.status,'running')
  assert.equal(summary.clock.virtualElapsedMs,elapsed)
  assert.equal(summary.processingSteps.length,4)
  assert.equal(summary.sampleLineage[0].qualification.quantitativeEligible,false)
  assert.ok(summary.issues.some(i=>i.ruleId==='sample.temperature_unobserved'))
  assert.equal(summary.sampleLineage[0].record.volumeUl.value,null)
  roundtrip(store)
})
test('sample split preserves parent provenance and restores inherited processing chain',()=>{
  const {store,run,source}=ready('R2_hydrolysis')
  ok(send(store,run,'run.transition',{nextPhase:'running'}))
  const id=collect(store,run,source)
  ok(send(store,run,'sample.startQuench',{sampleId:id,protocolId:'r2_heat',methanolLotId:null,methanolVolumeUl:null}))
  store.advanceSampleProcessing(15000);ok(send(store,run,'sample.completeQuench',{sampleId:id}))
  ok(send(store,run,'sample.split',{sampleId:id,volumeUl:5},'split-persisted'))
  const {reopened}=roundtrip(store)
  const summary=reopened.exportRunSummary(run.id)
  assert.equal(summary.sampleLineage[1].record.parentSampleId,id)
  assert.equal(summary.sampleLineage[0].record.volumeUl.value,15)
  assert.equal(summary.sampleLineage[1].record.volumeUl.value,5)
})
test('no curve still preserves imported raw signal and null injection result after restore',()=>{
  const {store,run,source}=ready()
  ok(send(store,run,'run.transition',{nextPhase:'running'}))
  const sampleId=collect(store,run,source)
  const document={schemaVersion:1,id:'explicit-teaching-raw',sampleId,methodId:'teacher-test-only',sourceKind:'teaching_fixture',
    sourceReference:'Explicit automated teaching test, not an instrument observation',timeUnit:'min',signalUnit:'mAU',peakAreaUnit:'mAU*min',
    maxContinuousGap:null,segments:[{id:'recorded-test-points',points:[{retentionTime:0,signal:2},{retentionTime:1,signal:4}]}],
    peaks:[{id:'peak',analyteId:'quercetin',retentionTime:null,startTime:null,endTime:null,peakArea:1300,
      integrationSource:'manual_import',integrationEvidenceRef:'explicit test area'}]}
  ok(send(store,run,'analysis.importSignal',{document,expectedVersion:null}))
  ok(send(store,run,'analysis.calculate',{signalId:document.id,peakId:'peak',calibrationId:null}))
  const {reopened}=roundtrip(store),summary=reopened.exportRunSummary(run.id)
  assert.equal(summary.signals[0].segments[0].points.length,2)
  assert.equal(summary.calculations[0].record.injectionResult.value,null)
  assert.equal(summary.calculations[0].record.capabilities.canShowSignal,true)
  assert.equal(summary.calculations[0].record.capabilities.canQuantifyInjection,false)
})
test('untrusted saved qualification flags are recomputed and cannot grant quantitation',()=>{
  const {store,run,source}=ready('R2_hydrolysis')
  ok(send(store,run,'run.transition',{nextPhase:'running'}))
  const id=collect(store,run,source)
  const document=clone(serializeLabState(snap(store)))
  document.payload.snapshot.samples[0].quantitativeBlockers=[]
  const restored=restoreLabState(document)
  assert.equal(restored.accepted,true)
  assert.ok(restored.snapshot.samples[0].quantitativeBlockers.length>0)
  const cyclic=clone(document)
  cyclic.payload.snapshot.samples[0].parentSampleId=id
  assert.equal(restoreLabState(cyclic).accepted,false)
})
test('local storage throttle saves during continuous ticks; quota failure preserves in-memory facts and old save',()=>{
  const {store,run}=ready()
  let text=null,timer=null,writes=0,fail=false
  const storage={getItem:()=>text,setItem:(_key,v)=>{if(fail)throw Error('quota');text=v;writes++}}
  const service=createLocalPersistence({store,storage,getContext:()=>({runId:run.id,groupId:run.groupIds[0]}),
    initialStatus:readLocalLab(storage).status,setTimer:fn=>{assert.equal(timer,null);timer=fn;return 1},
    clearTimer:()=>{timer=null}})
  service.scheduleSave();service.scheduleSave();service.scheduleSave()
  const fire=timer;timer=null;fire()
  assert.equal(writes,1);assert.equal(readLocalLab(storage).restored.accepted,true)
  const old=text,before=snap(store);fail=true
  assert.equal(service.saveNow(true),false)
  assert.equal(text,old);assert.deepEqual(snap(store),before)
  assert.equal(service.getStatus().state,'unavailable')
  service.dispose()
})
test('invalid local JSON is retained until explicit save, never silently overwritten',()=>{
  const {store}=ready()
  let text='{broken',writes=0
  const storage={getItem:()=>text,setItem:(_key,v)=>{text=v;writes++}}
  const loaded=readLocalLab(storage)
  assert.equal(loaded.status.state,'invalid')
  const service=createLocalPersistence({store,storage,getContext:()=>null,initialStatus:loaded.status})
  service.scheduleSave();assert.equal(service.saveNow(),false);assert.equal(writes,0)
  assert.equal(service.saveNow(true),true);assert.equal(writes,1)
  assert.equal(JSON.parse(text).schemaVersion,1)
  service.dispose()
})
test('restored revision changes invalidate pending advisor and never alter experiment facts',async()=>{
  const {store,run}=ready()
  const context=buildAdvisorContext({snapshot:snap(store),runId:run.id,requestId:'restore-advisor',triggerType:'user_help'})
  let release
  const waiting=createAdvisorClient({proxyUrl:'/hint',baseUrl:'http://lab.test/',getCurrentRunRevision:()=>snap(store).runs[0].revision,
    fetchImpl:()=>new Promise(resolve=>{release=resolve})}).requestHint(context)
  ok(send(store,run,'run.transition',{nextPhase:'running'}))
  const before=snap(store)
  release(new Response('{}'))
  await assert.rejects(waiting,StaleAdvisorReplyError)
  assert.deepEqual(snap(store),before)
  const {reopened}=roundtrip(store)
  const fallback=await createAdvisorClient().requestHint(buildAdvisorContext({snapshot:snap(reopened),runId:run.id,requestId:'fresh',triggerType:'user_help'}))
  assert.equal(fallback.delivery.mode,'rule')
  assert.equal(snap(reopened).clocks[0].status,'paused')
})

test('explicit teaching calibration roundtrip preserves current result, then version change restores stale null',()=>{
  // Pure numerical fixture in an isolated test Store; no sample signal/curve is
  // inserted into the running application or presented as instrument data.
  const {store,run,source}=ready()
  ok(send(store,run,'run.transition',{nextPhase:'running'}))
  const sampleId=collect(store,run,source,100)
  ok(send(store,run,'sample.startQuench',{sampleId,protocolId:'r1_standard_methanol',methanolLotId:'teaching-methanol',methanolVolumeUl:400}))
  ok(send(store,run,'sample.completeQuench',{sampleId}))
  ok(send(store,run,'sample.ready',{sampleId}));ok(send(store,run,'sample.handoff',{sampleId}))
  const document={schemaVersion:1,id:'numerical-fixture-only',sampleId,methodId:'test-method',sourceKind:'teaching_fixture',
    sourceReference:'Automated arithmetic fixture only, not a measured signal',timeUnit:'min',signalUnit:'mAU',
    peakAreaUnit:'mAU*min',maxContinuousGap:null,segments:[],
    peaks:[{id:'p',analyteId:'test-analyte',retentionTime:null,startTime:null,endTime:null,peakArea:1300,
      integrationSource:'manual_import',integrationEvidenceRef:'explicit teaching arithmetic area'}]}
  ok(send(store,run,'analysis.importSignal',{document,expectedVersion:null}))
  const curve={id:'calibration-fixture-only',analyteId:'test-analyte',methodId:'test-method',
    points:[0,1,2].map(concentrationMm=>({concentrationMm,peakArea:1000*concentrationMm+50})),
    sourceKind:'teaching_fixture',sourceReference:'Explicit arithmetic fixture A=1000C+50, not literature or measured calibration',
    peakAreaUnit:'mAU*min',concentrationUnit:'mM',policy:createCalibrationPolicy()}
  ok(send(store,run,'calibration.save',{document:curve,expectedVersion:null}))
  ok(send(store,run,'calibration.approve',{calibrationId:curve.id,expectedVersion:1}))
  ok(send(store,run,'analysis.calculate',{signalId:document.id,peakId:'p',calibrationId:curve.id}))
  const {document:saved,reopened}=roundtrip(store)
  assert.equal(snap(reopened).analysisResults[0].status,'current')
  assert.ok(Math.abs(snap(reopened).analysisResults[0].injectionResult.value-1.25)<1e-10)
  for(const tamper of [
    s=>s.analysisResults[0].injectionResult.value=99,
    s=>s.calibrations[1].slope=2000,
    s=>s.analysisResults[0].dataChannel='student_measurement',
  ]){
    const bad=clone(saved);tamper(bad.payload.snapshot)
    assert.equal(restoreLabState(bad).accepted,false)
  }
  const next={...curve,points:curve.points.map(p=>({...p,peakArea:p.concentrationMm*2000+50}))}
  ok(send(store,run,'calibration.save',{document:next,expectedVersion:2}))
  const {reopened:stale}=roundtrip(store)
  assert.equal(snap(stale).analysisResults[0].status,'stale')
  assert.equal(snap(stale).analysisResults[0].injectionResult.value,null)
  assert.equal(snap(stale).analysisResults[0].capabilities.canQuantifyInjection,false)
  assert.ok(stale.exportRunSummary(run.id).calculations[0].reportIssues.some(i=>i.ruleId==='report.analysis_stale_or_missing'))
})
test('completed event without a matching successful operation is not restorable',()=>{
  const {store,run,source}=ready()
  const version=snap(store).runs[0].planVersion+1
  ok(send(store,run,'timeline.plan',{pausePolicy:'pause_on_due',events:[{
    id:'must-have-operation',runId:run.id,type:'feed',dueAtMs:60000,targetId:source.id,
    actionSpecification:{planVersion:version,lotId:'teaching-sugar',volumeUl:5},
    dependencies:[],sameTimeOrder:1,sourceKind:'teaching_fixture',
  }]}))
  ok(send(store,run,'run.transition',{nextPhase:'running'}));store.advanceTimelines(500)
  const saved=clone(serializeLabState(snap(store)))
  Object.assign(saved.payload.snapshot.timelineEvents[0],{status:'completed',actualExecutedAtMs:60000,
    executionOperationId:'imaginary-success',delayMs:0})
  assert.equal(restoreLabState(saved).accepted,false)
})
test('UI and scheduler operation IDs remain unique without wall timestamps or sequence resets',()=>{
  const ids=Array.from({length:500},()=>createOperationId('sample-ui'))
  assert.equal(new Set(ids).size,ids.length)
  assert.ok(ids.every(id=>id.startsWith('sample-ui-')&&id.length>30))
})
