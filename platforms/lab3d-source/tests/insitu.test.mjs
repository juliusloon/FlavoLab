import {prepareTransfer} from './prepareTransfer.mjs'
import {confirmTeachingPlan} from './teachingFlowFixture.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createLabStore} from '../src/lab/store.ts'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import {manipulationState} from '../src/lab/interactionProtocol.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
import {createCalibrationPolicy} from '../src/lab/calibration.ts'
import {serializeLabState,restoreLabState} from '../src/lab/persistence.ts'
import {ensureInteractionLayers,createErrorFeedback} from '../src/interaction/interactionLayers.ts'
import {createLabModels} from '../src/scene/labModels.ts'
import {createPracticalScene} from '../src/interaction/practicalScene.ts'
import {createInstrumentFeedback} from '../src/scene/instrumentMotion.ts'
let serial=0
function fixture(mode='R1_standard'){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun(mode,'teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]},ui={selected:'reaction',sampleId:null,outcomes:[]}
 const send=(type,payload,id='scene-test-'+ ++serial)=>store.dispatch({id,type,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision,payload})
 assert.equal(send('sop.enroll',{version:1}).accepted,true);assert.equal(send('run.transition',{nextPhase:'assembling'}).accepted,true);assert.equal(send('interaction.enroll',{version:1}).accepted,true)
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>ui.selected,getSelectedSampleId:()=>ui.sampleId,selectEntity(id){ui.selected=id},selectSample(id){ui.sampleId=id;ui.selected='sample:'+id},onOutcome(o){ui.outcomes.push(o)},onChange(){}})
 const command=(command,extra={})=>{if(command==='aspirate')prepareTransfer(session,extra.lotId);return session.perform({kind:'command',command,...extra})}
 const ok=result=>{assert.equal(result.accepted,true,result.message??JSON.stringify(result));return result}
 function dose(role,volume){
  const lotId='sop-'+mode+'-'+role;ui.selected='reagent:'+lotId
  if(store.getSnapshot().reagentLots.find(l=>l.id===lotId)?.activities.length&&!manipulationState(store.getSnapshot(),ctx).retrieved.includes(lotId))ok(command('retrieve',{lotId}))
  ok(session.perform({kind:'volume',value:volume}));ok(command('aspirate',{lotId}));ok(command('dispense'))
 }
 function prepare(control=false){
  const doses=mode==='R2_hydrolysis'?[['buffer',1000],['rutin',1000],['dmso',500],...(!control?[['rhamnosidase',200]]:[]),['water',5000],['water',1000],['water',1000],...(!control?[['water',200],['water',100]]:[['water',500]])]:
   mode==='R3_fermenter'?[['medium',500000],['medium',100000],['medium',100000]]:
   [['buffer',10],['quercetin',10],['sucrose',20],['udp',5],...(!control?[['ugt',5],['sus',5]]:[]),['water',20],['water',20],['water',5],...(control?[['water',10]]:[])]
  for(const [role,v]of doses){if(role==='rutin')ok(command('scheme',{percent:5}));dose(role,v)}
  if(mode==='R3_fermenter'&&!control)ok(command('inoculate'))
  ok(command('mix'));ok(command('place'));ok(command('reference'));ok(command('commit'))
 }
 function start(){prepare(false);ctx.groupId=run.groupIds[1];prepare(true);confirmTeachingPlan(store,run.id);ok(command('audit'));ok(command('start'));ctx.groupId=run.groupIds[0]}
 function collect(volume=100){ok(command('sample',{volumeUl:volume}));ui.sampleId=store.getSnapshot().samples.at(-1).id;ui.selected='sample:'+ui.sampleId;return ui.sampleId}
 return{store,run,ctx,ui,session,send,command,ok,dose,prepare,start,collect}
}
test('aspiration is a pending intent; one committed dispense is atomic, idempotent, and cannot be replayed as another operation',()=>{
 const f=fixture(),lotId='sop-R1_standard-buffer',container=f.store.getSnapshot().containers[0]
 f.ui.selected='reagent:'+lotId;f.ok(f.session.perform({kind:'volume',value:10}))
 const before=f.store.getSnapshot();f.ok(f.command('aspirate',{lotId}))
 assert.deepEqual(f.store.getSnapshot().containers,before.containers);assert.deepEqual(f.store.getSnapshot().reagentLots,before.reagentLots)
 const pending=manipulationState(f.store.getSnapshot(),f.ctx).pending
 const envelope={id:'one-dispense',type:'ledger.add',runId:f.run.id,expectedRevision:f.store.getSnapshot().runs[0].revision,payload:{containerId:container.id,lotId,volumeUl:10,expectedLedgerRevision:container.revision,expectedStockVolumeUl:10000000,aspirationOperationId:pending.operationId}}
 assert.equal(f.store.dispatch(envelope).accepted,true);const after=f.store.getSnapshot()
 assert.equal(after.containers[0].nominalVolumeUl.value,10)
 assert.equal(f.store.dispatch(envelope).accepted,true);assert.deepEqual(f.store.getSnapshot(),after)
 assert.equal(f.store.dispatch({...envelope,id:'forged-repeat',expectedRevision:after.runs[0].revision}).accepted,false)
 assert.deepEqual(f.store.getSnapshot(),after)
})
test('SOP order, teaching cold handling, stale transfer proofs and old revisions cannot change inventory or containers',()=>{
 const f=fixture(),before=f.store.getSnapshot()
 f.ok(f.session.perform({kind:'volume',value:5}))
 assert.equal(f.command('aspirate',{lotId:'sop-R1_standard-ugt'}).accepted,false)
 assert.deepEqual(f.store.getSnapshot(),before)
 for(const [role,v]of [['buffer',10],['quercetin',10],['sucrose',20],['udp',5]])f.dose(role,v)
 f.ui.selected='reagent:sop-R1_standard-ugt';f.ok(f.session.perform({kind:'volume',value:5}))
 const s=f.store.getSnapshot()
 assert.equal(f.command('aspirate',{lotId:'sop-R1_standard-ugt'}).accepted,false)
 assert.match(f.ui.outcomes.at(-1).message,/冰盒/);assert.deepEqual(f.store.getSnapshot(),s)
 f.ok(f.command('retrieve',{lotId:'sop-R1_standard-ugt'}));f.ok(f.command('aspirate',{lotId:'sop-R1_standard-ugt'}))
 const pending=manipulationState(f.store.getSnapshot(),f.ctx).pending
 const bad=f.send('ledger.add',{...pending,volumeUl:10,aspirationOperationId:pending.operationId})
 assert.equal(bad.accepted,false)
 const frozen=f.store.getSnapshot();assert.equal(f.send('ledger.add',{...pending,aspirationOperationId:'wrong'}).accepted,false);assert.deepEqual(f.store.getSnapshot(),frozen)
 assert.equal(f.store.dispatch({id:'stale',type:'interaction.discard',runId:f.run.id,expectedRevision:0,payload:{groupId:f.ctx.groupId}}).accepted,false)
 assert.deepEqual(f.store.getSnapshot(),frozen)
})
test('direct legacy addition cannot bypass an enrolled immersive workflow; discard preserves stock',()=>{
 const f=fixture(),s=f.store.getSnapshot(),c=s.containers[0]
 assert.equal(f.send('ledger.add',{containerId:c.id,lotId:'sop-R1_standard-buffer',volumeUl:10,expectedLedgerRevision:c.revision,expectedStockVolumeUl:10000000}).accepted,false)
 assert.deepEqual(f.store.getSnapshot(),s)
 f.ok(f.session.perform({kind:'volume',value:10}));f.ok(f.command('aspirate',{lotId:'sop-R1_standard-buffer'}));f.ok(f.command('discard'))
 assert.deepEqual(f.store.getSnapshot().containers,s.containers);assert.deepEqual(f.store.getSnapshot().reagentLots,s.reagentLots)
 assert.equal(manipulationState(f.store.getSnapshot(),f.ctx).pending,null)
})
test('proposal knobs never count as saved conditions; wrong placement or temperature cannot start a run',()=>{
 const f=fixture(),before=f.store.getSnapshot()
 f.ok(f.session.perform({kind:'temperature',value:35}));assert.deepEqual(f.store.getSnapshot(),before)
 assert.equal(f.command('commit').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 assert.equal(f.command('place').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 assert.equal(f.command('start').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 f.prepare(false);assert.equal(f.command('audit').accepted,false)
 assert.equal(f.store.getSnapshot().runs[0].phase,'assembling')
})
test('complete and legal no-enzyme groups finish immersive R1 without requiring control-group enzymes',()=>{
 const f=fixture();f.start();const s=f.store.getSnapshot()
 assert.equal(s.runs[0].phase,'running');assert.equal(s.clocks[0].status,'running')
 assert.equal(s.groups.find(g=>g.kind==='no_enzyme').preparation.enzymePresent,false)
 assert.deepEqual(s.containers.map(c=>c.nominalVolumeUl.value),[100,100])
 assert.equal(f.session.perform({kind:'temperature',value:30}).accepted,false)
 assert.equal(f.store.getSnapshot().runs[0].phase,'running')
})
test('group switch invalidates an in-flight drag instead of redirecting it to another container',()=>{
 const f=fixture(),key=f.ctx.runId+'|'+f.ctx.groupId
 f.ctx.groupId=f.run.groupIds[1];const before=f.store.getSnapshot()
 assert.equal(f.session.perform({kind:'drop',entityId:'pipette',targetId:'reaction',contextKey:key}).accepted,false)
 assert.deepEqual(f.store.getSnapshot(),before)
})
test('R2 rejects a raw sample at HPLC, independently times 30 minutes, and preserves missing quantitative preparation evidence',()=>{
 const f=fixture('R2_hydrolysis');f.start();const sampleId=f.collect(20),before=f.store.getSnapshot()
 assert.equal(f.session.perform({kind:'drop',entityId:'sample:'+sampleId,targetId:'hplc'}).accepted,false)
 assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.session.perform({kind:'drop',entityId:'sample:'+sampleId,targetId:'quench'}))
 const heating=f.store.getSnapshot();assert.equal(f.command('complete_quench',{sampleId}).accepted,false);assert.deepEqual(f.store.getSnapshot(),heating)
 f.ok(f.command('sample_speed',{sampleId}));f.store.advanceSampleProcessing(15000,[sampleId]);f.ok(f.command('complete_quench',{sampleId}))
 assert.equal(f.store.getSnapshot().clocks[0].status,'running')
 const noChain=f.store.getSnapshot();assert.equal(f.command('handoff',{sampleId}).accepted,false);assert.deepEqual(f.store.getSnapshot(),noChain)
 for(const stepType of ['extraction','freeze_dry','methanol_reconstitution','filter_0_45um'])f.ok(f.command('process',{sampleId,stepType}))
 f.ok(f.command('handoff',{sampleId}))
 const done=f.store.getSnapshot();assert.equal(done.analysisHandoffs[0].quantitativeEligible,false);assert.equal(done.samples.find(p=>p.collectedAtMs!==null).location,'hplc')
 assert.equal(done.rawChromatograms.length,0);assert.equal(done.analysisResults.length,0)
})
test('R1 sample injection records an evidence gap without fabricating peak area, signal or concentration',()=>{
 const f=fixture();f.start();const id=f.collect(100);f.ok(f.command('quench',{sampleId:id}));f.ok(f.command('complete_quench',{sampleId:id}));f.ok(f.command('handoff',{sampleId:id}))
 f.ok(f.command('inject',{sampleId:id}));const s=f.store.getSnapshot()
 assert.equal(s.rawChromatograms.length,0);assert.equal(s.analysisResults.length,0);assert.equal(s.analysisEvidenceGaps.length,1)
 assert.match(f.session.getView().report,/缺少原始信号/);assert.match(f.session.getView().report,/不可显示/)
 f.ok(f.command('inject',{sampleId:id}));assert.deepEqual(f.store.getSnapshot(),s)
})
test('explicit imported peak area stays visible without calibration and quantifies only after an approved compatible curve',()=>{
 const f=fixture();f.start();const sampleId=f.collect(100);for(const command of ['quench','complete_quench','handoff'])f.ok(f.command(command,{sampleId}))
 const raw={schemaVersion:1,id:'explicit-test-signal',sampleId,methodId:'explicit-method',sourceKind:'teaching_fixture',sourceReference:'Explicit test input only; not generated student or literature data',timeUnit:'min',signalUnit:'mAU',peakAreaUnit:'mAU*min',maxContinuousGap:null,segments:[],peaks:[{id:'peak',analyteId:'isoquercitrin',retentionTime:null,startTime:null,endTime:null,peakArea:1300,integrationSource:'manual_import',integrationEvidenceRef:'Explicit arithmetic test area 1300'}]}
 assert.equal(f.send('analysis.importSignal',{document:raw,expectedVersion:null}).accepted,true)
 f.ok(f.command('inject',{sampleId}));assert.equal(f.store.getSnapshot().analysisResults.at(-1).injectionResult.value,null);assert.match(f.session.getView().report,/1300/);assert.match(f.session.getView().report,/缺失标曲/)
 const calibration={id:'explicit-test-calibration',analyteId:'isoquercitrin',methodId:'explicit-method',points:[0,1,2].map(concentrationMm=>({concentrationMm,peakArea:1000*concentrationMm+50})),sourceKind:'teaching_fixture',sourceReference:'Explicit arithmetic fixture A=1000C+50',peakAreaUnit:'mAU*min',concentrationUnit:'mM',policy:createCalibrationPolicy()}
 assert.equal(f.send('calibration.save',{document:calibration,expectedVersion:null}).accepted,true)
 assert.equal(f.send('calibration.approve',{calibrationId:calibration.id,expectedVersion:1}).accepted,true)
 f.ok(f.command('inject',{sampleId}));assert.equal(f.store.getSnapshot().analysisResults.at(-1).injectionResult.value,1.25)
 assert.equal(f.store.getSnapshot().rawChromatograms.length,1)
 assert.match(f.session.getView().report,/进样液浓度 1.25 mM/);assert.match(f.session.getView().report,/教学数据/)
 const group=f.ctx.groupId
 f.ctx.groupId=f.run.groupIds[1];f.collect(100)
 assert.doesNotMatch(f.session.getView().report,/1.25|1300/);assert.match(f.session.getView().report,/尚无/)
 f.ctx.groupId=group;f.ui.sampleId=sampleId
 assert.equal(f.send('calibration.save',{document:calibration,expectedVersion:2}).accepted,true)
 assert.equal(f.store.getSnapshot().analysisResults.at(-1).status,'stale')
 assert.match(f.session.getView().report,/过期/);assert.doesNotMatch(f.session.getView().report,/1.25/)
 f.ok(f.command('inject',{sampleId}))
 assert.equal(f.store.getSnapshot().analysisResults.at(-1).injectionResult.value,null)
 assert.match(f.session.getView().report,/缺失标曲/)
})
test('persisted pending transfers restore as uncommitted intentions and cannot automatically repeat additions',()=>{
 const f=fixture();f.ok(f.session.perform({kind:'volume',value:10}));f.ok(f.command('aspirate',{lotId:'sop-R1_standard-buffer'}))
 const serialized=serializeLabState(f.store.getSnapshot()),restored=restoreLabState(serialized)
 assert.equal(restored.accepted,true,restored.issues.map(i=>i.message).join(';'))
 const store=createLabStore({initialState:serialized}),m=manipulationState(store.getSnapshot(),f.ctx)
 assert.ok(m.pending);assert.equal(store.getSnapshot().containers[0].nominalVolumeUl.value,0)
 const {operationId,planVersion:_,...p}=m.pending
 assert.equal(store.dispatch({id:'restored-dispense',type:'ledger.add',runId:f.run.id,expectedRevision:store.getSnapshot().runs[0].revision,payload:{...p,aspirationOperationId:operationId}}).accepted,true)
 assert.equal(store.getSnapshot().containers[0].nominalVolumeUl.value,10)
})
test('reset clears manipulation proofs while retaining the teaching protocol and consumed inventory audit',()=>{
 const f=fixture();f.dose('buffer',10);const stock=f.store.getSnapshot().reagentLots.find(l=>l.id==='sop-R1_standard-buffer').availableVolumeUl
 assert.equal(f.store.resetRun(f.run.id).accepted,true)
 const state=manipulationState(f.store.getSnapshot(),f.ctx)
 assert.equal(state.enabled,true);assert.equal(state.pending,null);assert.deepEqual(state.retrieved,[]);assert.equal(state.placed,false)
 assert.equal(f.store.getSnapshot().reagentLots.find(l=>l.id==='sop-R1_standard-buffer').availableVolumeUl,stock)
})
test('feedback and device motion write separate layers and restore the original liquid color',()=>{
 const scene=new T.Scene(),tray=new T.Group(),housing=new T.Group(),tube=new T.Group();scene.add(tray,housing,tube)
 tube.add(new T.Mesh(new T.ConeGeometry(.01,.05,16),new T.MeshStandardMaterial({color:0xa2cbbc})))
 const liquid=new T.Mesh(new T.CylinderGeometry(.005,.005,.02),new T.MeshPhysicalMaterial({color:0x73be9d}));liquid.name='practical_liquid';tube.add(liquid)
 const rig=ensureInteractionLayers(tube),trayRig=ensureInteractionLayers(tray),base=tube.position.clone(),drag=rig.position.position.clone(),original=liquid.material.color.clone(),shell=housing.matrix.clone()
 const feedback=createErrorFeedback(),motion=createInstrumentFeedback({shell:housing,tray,animationNode:trayRig.animation,vessel:tube,mount:new T.Vector3(0,.01,0)})
 motion.setState({placed:true,running:true,setpointC:35});feedback.flash(tube)
 assert.notDeepEqual(liquid.material.color,original)
 for(let i=0;i<12;i++){feedback.update(.08);motion.update(.08)}
 assert.deepEqual(liquid.material.color,original);assert.deepEqual(rig.position.position,drag);assert.deepEqual(housing.matrix,shell)
 assert.notEqual(trayRig.animation.position.length(),0);assert.equal(rig.feedback.position.length(),0)
 motion.dispose();feedback.dispose();assert.deepEqual(tube.position,base)
})
test('actual sample models use sample IDs and physical controls remain backed by cleaned Store data',()=>{
 const f=fixture();f.start();const id=f.collect(20),scene=new T.Scene(),models=createLabModels(scene),camera=new T.PerspectiveCamera(45,1,.01,50)
 models.layout.applyMode('R1_standard')
 const practical=createPracticalScene({scene,camera,staticTargets:models.staticTargets,liquids:models.liquids,assets:models.assets,devices:models.devices,enzymeRack:models.enzymeRack})
 practical.sync({contextKey:f.ctx.runId+'|'+f.ctx.groupId,mode:'R1_standard',bottles:[],liquidFraction:1,inScene:f.session.getView()})
 const sample=practical.objectFor('sample:'+id);assert.ok(sample);assert.equal(sample.userData.sampleId,id)
 const names=practical.describeSceneControls().map(c=>c.id)
 assert.ok(names.includes('device-start'));assert.ok(names.includes('hplc-inject'))
 practical.dispose();models.dispose();assert.equal(scene.children.length,0)
})

test('fermenter pH and agitation sliders remain proposals until the 37°C / pH7 / valid agitation checks pass',()=>{
 const f=fixture('R3_fermenter')
 for(const volume of [500000,100000,100000])f.dose('medium',volume)
 f.ok(f.command('inoculate'));f.ok(f.command('mix'));f.ok(f.command('place'));f.ok(f.command('reference'))
 f.ok(f.session.perform({kind:'rpm',value:300}));const before=f.store.getSnapshot()
 assert.equal(f.command('commit').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.session.perform({kind:'rpm',value:700}));f.ok(f.session.perform({kind:'ph',value:6.8}))
 assert.equal(f.command('commit').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.session.perform({kind:'ph',value:7}));f.ok(f.command('commit'))
 const condition=f.store.getSnapshot().operationHistory.findLast(o=>o.action.type==='sop.conditions').action.payload
 assert.equal(condition.agitationRpm,700);assert.equal(condition.temperatureC,37);assert.equal(condition.ph,7)
})
function eventFor(f,type,lotId=null,pumpId=null){
 const s=f.store.getSnapshot(),run=s.runs[0],container=s.containers.find(c=>c.groupId===f.run.groupIds[0])
 return{id:'teacher-scene-'+type,runId:run.id,type,dueAtMs:1000,targetId:type==='endpoint'?run.id:container.id,
  actionSpecification:{planVersion:run.planVersion+1,...(lotId?{lotId,volumeUl:100}:{}),...(pumpId?{pumpId}:{}),label:'显式教师测试任务，不是文献自动计划'},dependencies:[],sameTimeOrder:1,status:'scheduled',actualExecutedAtMs:null,executionOperationId:null,sourceKind:'teaching_fixture',delayMs:null,skipReason:null}
}
test('only the matching due pump can commit feed, and its UV cue does not replay when a completed event is restored',()=>{
 const f=fixture('R3_fermenter');f.prepare(false);f.ctx.groupId=f.run.groupIds[1];f.prepare(true);f.ok(f.command('audit'));f.ctx.groupId=f.run.groupIds[0]
 const event=eventFor(f,'feed','teaching-quercetin','R3_peristaltic_pump_0')
 confirmTeachingPlan(f.store,f.run.id,{events:[event],requiredGroupIds:[f.ctx.groupId]});f.ok(f.command('start'))
 const scene=new T.Scene(),models=createLabModels(scene),camera=new T.PerspectiveCamera(45,1,.01,50);models.layout.applyMode('R3_fermenter')
 const practical=createPracticalScene({scene,camera,staticTargets:models.staticTargets,liquids:models.liquids,assets:models.assets,devices:models.devices,rotor:models.impeller})
 const sync=()=>practical.sync({contextKey:f.ctx.runId+'|'+f.ctx.groupId,mode:'R3_fermenter',bottles:[],liquidFraction:.5,inScene:f.session.getView()})
 sync();const line=models.assemblies.fermenter.feedSystem.getObjectByName('R3_feed_to_pump_0'),original=line.material
 f.store.advanceTimelines(1000);const due=f.store.getSnapshot()
 assert.equal(f.command('pump',{pumpId:'R3_peristaltic_pump_1'}).accepted,false);assert.deepEqual(f.store.getSnapshot(),due)
 f.ok(f.command('pump',{pumpId:'R3_peristaltic_pump_0'}));sync()
 assert.equal(f.store.getSnapshot().containers.find(c=>c.groupId===f.ctx.groupId).nominalVolumeUl.value,700100)
 assert.equal(f.store.getSnapshot().timelineEvents[0].status,'completed');assert.notEqual(line.material,original)
 const complete=f.store.getSnapshot();assert.equal(f.command('pump',{pumpId:'R3_peristaltic_pump_0'}).accepted,false);assert.deepEqual(f.store.getSnapshot(),complete)
 for(let i=0;i<42;i++)practical.update(.1);assert.equal(line.material,original)
 practical.dispose();models.dispose()
})
test('a planned endpoint targets the run and cannot be replaced by an early visual stop',()=>{
 const f=fixture();f.prepare(false);f.ctx.groupId=f.run.groupIds[1];f.prepare(true);f.ok(f.command('audit'));f.ctx.groupId=f.run.groupIds[0]
 confirmTeachingPlan(f.store,f.run.id,{events:[eventFor(f,'endpoint')],requiredGroupIds:[f.ctx.groupId]});f.ok(f.command('start'))
 const before=f.store.getSnapshot();assert.equal(f.command('finish').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 f.store.advanceTimelines(1000);f.ok(f.command('event'));f.store.advanceTimelines(1000);assert.equal(f.session.getView().dueEventType,'endpoint');f.ok(f.command('event'))
 assert.equal(f.store.getSnapshot().runs[0].phase,'finished')
})

test('an empty nominal draft with no ledger or due event still produces a safe scene view',()=>{
 const store=createLabStore(),run=store.createRun('R1_standard'),ctx={runId:run.id,groupId:run.groupIds[0]}
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>'reaction',getSelectedSampleId:()=>null,selectEntity(){},selectSample(){},onOutcome(){},onChange(){}})
 const view=session.getView();assert.equal(view.enabled,false);assert.equal(view.dueEventLotId,null);assert.equal(view.dueEventType,null)
 assert.equal(view.pending,false);assert.equal(view.samples.length,0)
})
test('a failed start audit cannot partially move the run into condition-setting',()=>{
 const f=fixture();f.prepare(false);f.ctx.groupId=f.run.groupIds[1];f.prepare(true)
 const group=f.store.getSnapshot().groups.find(g=>g.id===f.ctx.groupId)
 assert.equal(f.send('group.prepare',{groupId:group.id,preparation:{...group.preparation,conditionsConfigured:false}}).accepted,true)
 const before=f.store.getSnapshot();assert.equal(f.command('audit').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
})
test('empty-tube red feedback uses a private clone and does not tint another container sharing the glass',()=>{
 const material=new T.MeshPhysicalMaterial({transmission:1,color:0xffffff}),geometry=new T.CylinderGeometry(.01,.01,.05)
 const a=new T.Group(),b=new T.Group(),left=new T.Mesh(geometry,material),right=new T.Mesh(geometry,material);left.name='one_glass';right.name='two_glass';a.add(left);b.add(right)
 const feedback=createErrorFeedback(),color=material.color.clone();feedback.flash(a)
 assert.notEqual(left.material,material);assert.equal(right.material,material);assert.deepEqual(material.color,color)
 for(let i=0;i<9;i++)feedback.update(.1)
 assert.equal(left.material,material);assert.deepEqual(material.color,color);feedback.dispose();geometry.dispose();material.dispose()
})

test('reset discards prior device proposals and saved conditions rather than silently reusing an old setpoint',()=>{
 const f=fixture();f.prepare(false)
 assert.equal(f.session.getView().temperatureC,35)
 assert.equal(f.store.resetRun(f.run.id).accepted,true)
 const view=f.session.getView()
 assert.equal(view.temperatureC,25);assert.equal(view.volumeUl,null);assert.equal(view.placed,false);assert.equal(view.pending,false)
})
