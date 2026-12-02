import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createLabStore} from '../src/lab/store.ts'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import {getSopDefinition,sopLotPrefix} from '../src/lab/sopDefinitions.ts'
import {getSopProgress,suggestedSopVolume} from '../src/lab/sop.ts'
import {getTeachingPlan,teachingOrigin,validateTeachingPlanStart} from '../src/lab/teachingPlan.ts'
import {getTeachingSteps,getGuideState,getNextRequiredAction,assessStep,assessWorkflow,assessAnalysis} from '../src/teaching/steps.ts'
import {serializeLabState,restoreLabState} from '../src/lab/persistence.ts'
import {createCalibrationPolicy} from '../src/lab/calibration.ts'
import {emptyProcessingParameters} from '../src/lab/sampleProtocols.ts'
let seq=0
const modes=['R1_standard','R1_fed_batch','R2_hydrolysis','R3_shake_flask','R3_fermenter']
function fixture(mode='R1_standard'){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun(mode,'teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]}
 const send=(type,payload,id='flow-'+ ++seq)=>store.dispatch({id,type,payload,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision})
 const ok=r=>assert.equal(r.accepted,true,JSON.stringify(r.issues))
 ok(send('sop.enroll',{version:1}));ok(send('run.transition',{nextPhase:'assembling'}))
 const source=gid=>store.getSnapshot().containers.find(c=>c.runId===run.id&&c.groupId===gid&&!store.getSnapshot().parallelSources.some(p=>p.containerId===c.id))
 const add=(gid,role)=>{const s=store.getSnapshot(),c=source(gid),lot=s.reagentLots.find(l=>l.id===sopLotPrefix(mode)+role);return send('ledger.add',{containerId:c.id,lotId:lot.id,volumeUl:suggestedSopVolume(s,{runId:run.id,groupId:gid},lot.id),expectedLedgerRevision:c.revision,expectedStockVolumeUl:lot.availableVolumeUl})}
 function prepare(gids=run.groupIds){
  for(const gid of gids){
   for(let n=0;n<30;n++){
    const s=store.getSnapshot(),p=getSopProgress(s,{runId:run.id,groupId:gid})
    if(!p.current)break
    if(p.current.id==='conditions'){
     if(p.remainingVolumeUl>0)ok(add(gid,'water'))
     ok(send('ledger.mix',{containerId:source(gid).id}));const d=getSopDefinition(mode)
     ok(send('sop.conditions',{groupId:gid,temperatureC:d.temperatureC,ph:d.ph,equipmentPlaced:true,note:'显式教学配置；未报告的摇瓶参数保持待确认'}));break
    }
    if(p.current.id==='cells'){ok(send('sop.inoculation',{groupId:gid,strainId:'BS400G',reference:'教学接种身份，数量未知'}));continue}
    if(mode==='R2_hydrolysis'&&p.current.id==='substrates')ok(send('sop.dmso',{groupId:gid,percent:5,basis:'本测试明确采用方法5%，保留0.5%冲突'}))
    const role=p.recommendedLotIds[0].replace(sopLotPrefix(mode),'');ok(add(gid,role))
   }
  }
 }
 function configure({count=3,gids=run.groupIds,status='confirmed',strategy='serial',events:provided,allowExtra=true,feed=true,volume=20,origin=teachingOrigin(mode)}={}){
  const version=store.getSnapshot().runs[0].planVersion+1,events=provided?structuredClone(provided):[]
  function event(type,time,target,spec){return{id:'required-'+ ++seq,runId:run.id,type,dueAtMs:time,targetId:target,actionSpecification:{...spec,planVersion:version,label:'教师配置的必需任务',assignmentKind:'teacher_task'},dependencies:[],sameTimeOrder:events.length+1,status:'scheduled',actualExecutedAtMs:null,executionOperationId:null,delayMs:null,skipReason:null,sourceKind:'teaching_fixture'}}
  if(!provided)for(const gid of gids){
   if(feed&&(mode.startsWith('R3_')||mode==='R1_fed_batch'))events.push(event('feed',500,source(gid).id,{lotId:'teaching-quercetin',volumeUl:1}))
   for(let j=0;j<count;j++)events.push(event('sample',1000+j*1000,source(gid).id,{volumeUl:volume,samplingMode:strategy}))
  }
  events.forEach((e,i)=>{e.sameTimeOrder=i+1;e.actionSpecification.planVersion=version})
  const teachingPlan={version:1,planVersion:version,status,requiredGroupIds:[...gids],requiredEventIds:events.map(e=>e.id),samplingStrategy:strategy,timeOrigin:origin,allowExtraSamples:allowExtra,scheduleSource:'teacher_config',note:'回归测试明确配置，不代表文献时间、真实母液或观测'}
  const result=send('timeline.plan',{events,pausePolicy:'pause_on_due',teachingPlan})
  return{result,events,teachingPlan}
 }
 function start(){for(const nextPhase of ['configuring','ready','running'])ok(send('run.transition',{nextPhase}))}
 function executeNext(){
  let s=store.getSnapshot(),due=s.timelineEvents.filter(e=>['due','in_progress'].includes(e.status)).sort((a,b)=>a.dueAtMs-b.dueAtMs||a.sameTimeOrder-b.sameTimeOrder)[0]
  if(!due){store.advanceTimelines(100000);s=store.getSnapshot();due=s.timelineEvents.filter(e=>['due','in_progress'].includes(e.status)).sort((a,b)=>a.dueAtMs-b.dueAtMs||a.sameTimeOrder-b.sameTimeOrder)[0]}
  assert.ok(due);ok(send('timeline.execute',{eventId:due.id,planVersion:s.runs[0].planVersion}));return due
 }
 const executeAll=()=>{let limit=0;while(store.getSnapshot().timelineEvents.some(e=>e.status==='scheduled'||e.status==='due'||e.status==='in_progress')){assert.ok(++limit<100);executeNext()}}
 return{store,run,ctx,send,ok,source,add,prepare,configure,start,executeNext,executeAll}
}
for(const mode of modes)test('workflow '+mode+' has the exact 8/8/7 steps, validates both groups and restores progress from facts',()=>{
 const f=fixture(mode);assert.equal(getTeachingSteps(mode).length,mode.startsWith('R3_')?7:8)
 f.prepare();f.ok(f.configure().result);f.start()
 const s=f.store.getSnapshot(),control=s.groups.find(g=>g.kind!=='complete'),id=mode.startsWith('R3_')?'cells':'enzymes'
 assert.equal(assessStep(s,{...f.ctx,groupId:control.id},id).status,'skipped')
 assert.equal(control.preparation.enzymePresent,false);assert.equal(control.preparation.cellsPresent,false)
 assert.equal(assessStep(s,f.ctx,'start').status,'completed')
 f.executeNext();assert.notEqual(assessStep(f.store.getSnapshot(),f.ctx,'sampling').status,'completed')
 const saved=serializeLabState(f.store.getSnapshot(),f.ctx),restored=restoreLabState(saved)
 assert.equal(restored.accepted,true,JSON.stringify(restored.issues))
 assert.deepEqual(assessWorkflow(restored.snapshot,f.ctx),assessWorkflow(f.store.getSnapshot(),f.ctx))
 const next=createLabStore({initialState:saved});assert.deepEqual(assessWorkflow(next.getSnapshot(),f.ctx),assessWorkflow(f.store.getSnapshot(),f.ctx))
 assert.equal(next.getSnapshot().clocks[0].status,'paused')
})
test('three required samples: one collection/one completed sample never makes sampling or processing green',()=>{
 const f=fixture('R2_hydrolysis');f.prepare();f.ok(f.configure({gids:[f.ctx.groupId],count:3}).result);f.start();f.executeNext()
 let s=f.store.getSnapshot(),sample=s.samples.find(p=>p.collectedAtMs!==null)
 assert.equal(assessStep(s,f.ctx,'sampling').requiredEvidenceIds.length,3)
 assert.equal(assessStep(s,f.ctx,'sampling').satisfiedEvidenceIds.length,1)
 f.ok(f.send('sample.startQuench',{sampleId:sample.id,protocolId:'r2_heat',methanolLotId:null,methanolVolumeUl:null}))
 f.store.advanceSampleProcessing(15000,[sample.id]);f.ok(f.send('sample.completeQuench',{sampleId:sample.id}))
 for(const stepType of ['extraction','freeze_dry','methanol_reconstitution','filter_0_45um']){
  const p=emptyProcessingParameters();p.note='流程演练；未报告回收率保持未知';if(stepType==='filter_0_45um')p.poreSizeUm=.45;if(stepType==='methanol_reconstitution')p.solventId='methanol'
  f.ok(f.send('sample.process',{sampleId:sample.id,stepType,parameters:p}))
 }
 f.ok(f.send('sample.handoff',{sampleId:sample.id,confirmReady:true}));s=f.store.getSnapshot()
 assert.equal(s.runs[0].phase,'running');assert.notEqual(assessStep(s,f.ctx,'sampling').status,'completed');assert.notEqual(assessStep(s,f.ctx,'processing').status,'completed')
 assert.ok(s.samples.find(p=>p.id===sample.id).quantitativeBlockers.length>0)
})
test('open practice extra sampling cannot replace any required event or planned sample identity',()=>{
 const f=fixture();f.prepare();f.ok(f.configure({gids:[f.ctx.groupId]}).result);f.start()
 f.ok(f.send('sample.quickCollect',{sourceContainerId:f.source(f.ctx.groupId).id,volumeUl:10}))
 const s=f.store.getSnapshot(),a=assessStep(s,f.ctx,'sampling')
 assert.equal(a.satisfiedEvidenceIds.length,0);assert.notEqual(a.status,'completed');assert.equal(s.timelineEvents.filter(e=>e.status==='completed').length,0)
})
test('a confirmed closed plan refuses extra collection atomically, but planned collection remains available',()=>{
 const f=fixture();f.prepare();f.ok(f.configure({gids:[f.ctx.groupId],allowExtra:false}).result);f.start();const before=f.store.getSnapshot()
 assert.equal(f.send('sample.quickCollect',{sourceContainerId:f.source(f.ctx.groupId).id,volumeUl:10}).accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 f.executeNext();assert.equal(assessStep(f.store.getSnapshot(),f.ctx,'sampling').satisfiedEvidenceIds.length,1)
})
for(const mode of ['R3_shake_flask','R3_fermenter'])test(mode+' missing or skipped substrate feed never satisfies running, even after all samples exist',()=>{
 const f=fixture(mode);f.prepare();assert.equal(f.configure({gids:[f.ctx.groupId],count:1,feed:false}).result.accepted,false)
 f.ok(f.configure({gids:[f.ctx.groupId],count:1}).result);f.start();f.store.advanceTimelines(10000)
 const event=f.store.getSnapshot().timelineEvents.find(e=>e.type==='feed');f.ok(f.send('timeline.skip',{eventId:event.id,reason:'明确记录未投料'}))
 f.executeAll();const a=assessStep(f.store.getSnapshot(),f.ctx,'sampling')
 assert.notEqual(a.status,'completed');assert.ok(a.missingReasons.some(m=>/跳过|错过/.test(m)))
})
test('draft with missing strategy is saved but cannot start, including after refresh',()=>{
 const f=fixture();f.prepare();f.ok(f.configure({count:0,status:'draft',strategy:null,origin:null}).result)
 const plan=getTeachingPlan(f.store.getSnapshot(),f.run.id);assert.equal(plan.plan.status,'draft')
 for(const nextPhase of ['configuring','ready'])f.ok(f.send('run.transition',{nextPhase}))
 const before=f.store.getSnapshot();assert.equal(f.send('run.transition',{nextPhase:'running'}).accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 const restored=createLabStore({initialState:serializeLabState(before,f.ctx)})
 assert.ok(validateTeachingPlanStart(restored.getSnapshot(),restored.getSnapshot().runs[0]).length)
 assert.match(getNextRequiredAction(restored.getSnapshot(),f.ctx).label,/计划/)
})
test('route-specific origin is required; seed-culture time cannot silently become reactor time',()=>{
 const f=fixture('R3_fermenter');f.prepare();const before=f.store.getSnapshot()
 assert.equal(f.configure({origin:'culture_inoculation'}).result.accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 assert.equal(teachingOrigin('R3_shake_flask'),'culture_inoculation');assert.equal(teachingOrigin('R3_fermenter'),'fermenter_inoculation')
})
test('only required groups are audited; an unprepared optional group retains identity without blocking start',()=>{
 const f=fixture();f.prepare([f.ctx.groupId]);f.ok(f.configure({gids:[f.ctx.groupId],count:1}).result);f.start()
 const other=f.run.groupIds[1],s=f.store.getSnapshot();assert.equal(s.groups.find(g=>g.id===other).preparation.conditionsConfigured,false)
 assert.equal(assessStep(s,{...f.ctx,groupId:other},'enzymes').status,'skipped')
 assert.equal(s.containers.find(c=>c.groupId===other).nominalVolumeUl.value,0)
})
test('required complete group still cannot start without enzymes; lawful control can start alone without adding any',()=>{
 const f=fixture();f.ok(f.configure({gids:[f.ctx.groupId],count:1}).result)
 f.ok(f.send('run.transition',{nextPhase:'configuring'}));assert.equal(f.send('run.transition',{nextPhase:'ready'}).accepted,false)
 const control=fixture();control.ctx.groupId=control.run.groupIds[1];control.prepare([control.ctx.groupId]);control.ok(control.configure({gids:[control.ctx.groupId],count:1}).result);control.start()
 assert.equal(control.store.getSnapshot().groups[1].preparation.enzymePresent,false)
})
test('recorded gaps, eligible injection and computed result are distinct; calibration changes stale the result',()=>{
 const f=fixture();f.prepare();f.ok(f.configure({gids:[f.ctx.groupId],count:1,volume:100}).result);f.start();f.executeAll()
 let s=f.store.getSnapshot(),sample=s.samples.find(p=>p.collectedAtMs!==null),id=sample.id
 f.ok(f.send('sample.startQuench',{sampleId:id,protocolId:'r1_standard_methanol',methanolLotId:'teaching-methanol',methanolVolumeUl:400}));f.ok(f.send('sample.completeQuench',{sampleId:id}));f.ok(f.send('sample.handoff',{sampleId:id,confirmReady:true}))
 f.ok(f.send('analysis.gap',{sampleId:id,category:'calibration',description:'尚缺同方法已审核标曲'}))
 let a=assessAnalysis(f.store.getSnapshot(),f.run.id)[0];assert.equal(a.status,'evidence_gap_recorded');assert.equal(a.canQuantifyInjection,false)
 const document={schemaVersion:1,id:'flow-signal',sampleId:id,methodId:'flow-method',sourceKind:'teaching_fixture',sourceReference:'显式测试信号，非仪器实测',timeUnit:'min',maxContinuousGap:null,signalUnit:'mAU',peakAreaUnit:'mAU*min',segments:[{id:'explicit-segment',points:[{retentionTime:0,signal:1},{retentionTime:1,signal:3}]}],peaks:[{id:'peak',analyteId:'isoquercitrin',retentionTime:1,startTime:0,endTime:1,peakArea:1300,integrationSource:'manual_import',integrationEvidenceRef:'明确导入的教学峰面积，不自动积分'}]}
 f.ok(f.send('analysis.importSignal',{document,expectedVersion:null}));a=assessAnalysis(f.store.getSnapshot(),f.run.id)[0];assert.equal(a.canShowSignal,true);assert.equal(a.canQuantifyInjection,false)
 const curve={id:'flow-curve',analyteId:'isoquercitrin',methodId:'flow-method',sourceKind:'teaching_fixture',sourceReference:'显式教学测试 A=1000C+50',peakAreaUnit:'mAU*min',concentrationUnit:'mM',policy:createCalibrationPolicy(),points:[{concentrationMm:0,peakArea:50},{concentrationMm:1,peakArea:1050},{concentrationMm:2,peakArea:2050}]}
 f.ok(f.send('calibration.save',{document:curve,expectedVersion:null}));f.ok(f.send('calibration.approve',{calibrationId:curve.id,expectedVersion:1}))
 a=assessAnalysis(f.store.getSnapshot(),f.run.id)[0];assert.equal(a.status,'qualified')
 f.ok(f.send('analysis.calculate',{signalId:document.id,peakId:'peak',calibrationId:curve.id}))
 a=assessAnalysis(f.store.getSnapshot(),f.run.id)[0];assert.equal(a.status,'result_available');assert.equal(a.canBackCalculateReaction,true)
 assert.equal(f.store.getSnapshot().analysisResults[0].injectionResult.value,1.25)
 f.ok(f.send('calibration.save',{document:curve,expectedVersion:2}));a=assessAnalysis(f.store.getSnapshot(),f.run.id)[0];assert.equal(a.status,'stale');assert.equal(a.canQuantifyInjection,false)
 const summary=f.store.exportRunSummary(f.run.id);assert.ok(summary.teachingProgress);assert.ok(summary.evidenceGaps.length)
})
test('viewing, selection, animation declarations and extra groups cannot mint evidence',()=>{
 const f=fixture();const s=f.store.getSnapshot(),before=assessWorkflow(s,f.ctx)
 getGuideState(s,f.ctx,{selectedEntityId:'pipette',volumeUl:10});getNextRequiredAction(s,f.ctx);getTeachingSteps('R1_standard')
 assert.deepEqual(assessWorkflow(f.store.getSnapshot(),f.ctx),before);assert.deepEqual(f.store.getSnapshot(),s)
})
test('plan metadata is structurally checked on import, not trusted as saved completion booleans',()=>{
 const f=fixture();f.prepare();f.ok(f.configure().result);const saved=serializeLabState(f.store.getSnapshot(),f.ctx)
 const action=saved.payload.snapshot.operationHistory.findLast(o=>o.action.type==='timeline.plan')
 action.action.payload.teachingPlan.requiredGroupIds=['foreign-group']
 assert.equal(restoreLabState(saved).accepted,false)
})

test('required analysis reviews are per planned identity; one gap does not review three samples',()=>{
 const f=fixture('R2_hydrolysis');f.prepare();f.ok(f.configure({gids:[f.ctx.groupId]}).result);f.start();f.executeAll()
 const samples=f.store.getSnapshot().samples.filter(p=>p.collectedAtMs!==null)
 f.ok(f.send('analysis.gap',{sampleId:samples[0].id,category:'processing',description:'缺前处理依据'}))
 let a=assessStep(f.store.getSnapshot(),f.ctx,'analysis');assert.equal(a.requiredEvidenceIds.length,3);assert.equal(a.satisfiedEvidenceIds.length,1);assert.notEqual(a.status,'completed')
 for(const sample of samples.slice(1))f.ok(f.send('analysis.gap',{sampleId:sample.id,category:'processing',description:'各样品分别记录缺项'}))
 const reviews=assessAnalysis(f.store.getSnapshot(),f.run.id);assert.ok(reviews.every(r=>r.status==='evidence_gap_recorded'&&!r.canQuantifyInjection))
 assert.notEqual(assessStep(f.store.getSnapshot(),f.ctx,'processing').status,'completed')
})
test('three parallel time points require three independently registered source containers',()=>{
 const f=fixture();f.prepare();const groupId=f.ctx.groupId
 for(let i=0;i<3;i++)f.ok(f.send('sample.parallel',{groupId,lotId:'teaching-water',volumeUl:100,capacityUl:500}))
 const s=f.store.getSnapshot(),sources=s.parallelSources.filter(p=>p.groupId===groupId),version=s.runs[0].planVersion+1
 const events=sources.map((p,i)=>({id:'parallel-'+i,runId:f.run.id,type:'sample',dueAtMs:1000*(i+1),targetId:p.containerId,
 actionSpecification:{planVersion:version,volumeUl:100,samplingMode:'parallel'},dependencies:[],sameTimeOrder:i,status:'scheduled',actualExecutedAtMs:null,executionOperationId:null,sourceKind:'teaching_fixture',delayMs:null,skipReason:null}))
 f.ok(f.configure({gids:[groupId],strategy:'parallel',events}).result);f.start();f.executeNext()
 assert.notEqual(assessStep(f.store.getSnapshot(),f.ctx,'sampling').status,'completed')
 f.executeAll();assert.equal(assessStep(f.store.getSnapshot(),f.ctx,'sampling').status,'completed')
 assert.equal(f.source(groupId).nominalVolumeUl.value,100)
 assert.equal(new Set(f.store.getSnapshot().samples.filter(s=>s.collectedAtMs!==null).map(s=>s.sourceContainerId)).size,3)
 const restored=restoreLabState(serializeLabState(f.store.getSnapshot(),f.ctx));assert.equal(restored.accepted,true,JSON.stringify(restored.issues));assert.equal(assessStep(restored.snapshot,f.ctx,'sampling').status,'completed')
})
test('R2 can quantify imported injection while missing extraction and recovery block reaction back-calculation',()=>{
 const f=fixture('R2_hydrolysis');f.prepare();f.ok(f.configure({gids:[f.ctx.groupId],count:1}).result);f.start();f.executeAll()
 const sample=f.store.getSnapshot().samples.find(s=>s.collectedAtMs!==null),id=sample.id
 const document={schemaVersion:1,id:'r2-flow-signal',sampleId:id,methodId:'r2-method',sourceKind:'teaching_fixture',sourceReference:'显式教学测试数据',timeUnit:'min',signalUnit:'mAU',peakAreaUnit:'mAU*min',maxContinuousGap:null,segments:[{id:'s',points:[{retentionTime:0,signal:1},{retentionTime:1,signal:3}]}],peaks:[{id:'peak',analyteId:'isoquercitrin',retentionTime:null,startTime:null,endTime:null,peakArea:1300,integrationSource:'manual_import',integrationEvidenceRef:'显式面积，非自动积分'}]}
 f.ok(f.send('analysis.importSignal',{document,expectedVersion:null}))
 const curve={id:'r2-curve',analyteId:'isoquercitrin',methodId:'r2-method',sourceKind:'teaching_fixture',sourceReference:'测试A=1000C+50',peakAreaUnit:'mAU*min',concentrationUnit:'mM',policy:createCalibrationPolicy(),points:[0,1,2].map(concentrationMm=>({concentrationMm,peakArea:1000*concentrationMm+50}))}
 f.ok(f.send('calibration.save',{document:curve,expectedVersion:null}));f.ok(f.send('calibration.approve',{calibrationId:curve.id,expectedVersion:1}))
 f.ok(f.send('analysis.calculate',{signalId:document.id,peakId:'peak',calibrationId:curve.id}))
 const a=assessAnalysis(f.store.getSnapshot(),f.run.id)[0];assert.equal(a.canQuantifyInjection,true);assert.equal(a.canBackCalculateReaction,false);assert.equal(a.status,'result_available')
 assert.notEqual(assessStep(f.store.getSnapshot(),f.ctx,'processing').status,'completed')
})

test('a single parallel tube cannot be planned as three independent required samples',()=>{
 const f=fixture();f.prepare();f.ok(f.send('sample.parallel',{groupId:f.ctx.groupId,lotId:'teaching-water',volumeUl:100,capacityUl:500}))
 const s=f.store.getSnapshot(),source=s.parallelSources[0],version=s.runs[0].planVersion+1,before=s
 const events=[1,2,3].map(i=>({id:'reused-'+i,runId:f.run.id,type:'sample',dueAtMs:i*1000,targetId:source.containerId,actionSpecification:{planVersion:version,volumeUl:100,samplingMode:'parallel'},dependencies:[],sameTimeOrder:i,status:'scheduled',actualExecutedAtMs:null,executionOperationId:null,sourceKind:'teaching_fixture',delayMs:null,skipReason:null}))
 assert.equal(f.configure({gids:[f.ctx.groupId],strategy:'parallel',events}).result.accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
})

test('a partial multi-reagent receipt set cannot certify a full enzyme step from edited balances',()=>{
 const f=fixture();f.prepare();const copy=structuredClone(f.store.getSnapshot())
 copy.operationHistory=copy.operationHistory.filter(o=>!(o.action.type==='ledger.add'&&o.action.payload.lotId==='sop-R1_standard-sus'&&o.action.payload.containerId===f.source(f.ctx.groupId).id))
 assert.notEqual(assessStep(copy,f.ctx,'enzymes').status,'completed')
})
