import {prepareTransfer} from './prepareTransfer.mjs'
import {confirmTeachingPlan} from './teachingFlowFixture.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createLabStore} from '../src/lab/store.ts'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
import {getGuideState} from '../src/teaching/steps.ts'
import {presentGuideControls} from '../src/interaction/controlPresentation.ts'
import {getOperationPlan,operationBinding} from '../src/interaction/operationTemplates.ts'
import {createOperationOrchestrator,delayAction} from '../src/interaction/operationOrchestrator.ts'
import {createActionChoreography} from '../src/interaction/actionChoreography.ts'
import {createProfileLiquid} from '../src/scene/liquidMesh.ts'
let serial=0
function fixture(mode='R1_standard',enroll=true){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun(mode,'teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]},ui={selected:'reaction',sample:null},calls=[],rejections=[]
 const send=(type,payload)=>store.dispatch({id:'D3-'+ ++serial,type,runId:run.id,expectedRevision:store.getSnapshot().runs[0].revision,payload})
 assert.equal(send('sop.enroll',{version:1}).accepted,true);assert.equal(send('run.transition',{nextPhase:'assembling'}).accepted,true)
 if(enroll)assert.equal(send('interaction.enroll',{version:1}).accepted,true)
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>ui.selected,getSelectedSampleId:()=>ui.sample,selectEntity(id){ui.selected=id},selectSample(id){ui.sample=id;ui.selected='sample:'+id},onOutcome(){},onChange(){}})
 const guide=()=>presentGuideControls(getGuideState(store.getSnapshot(),ctx,{selectedEntityId:ui.selected,volumeUl:session.getView().volumeUl}),session.getView())
 const plan=()=>{const v=session.getView(),sample=v.samples.find(s=>s.id===v.selectedSampleId);if(v.phase==='running'&&sample&&sample.location!=='hplc')ui.selected='sample:'+sample.id;return getOperationPlan(store.getSnapshot(),ctx,session.getView(),guide())}
 const perform=a=>{calls.push(a);if(a.kind==='select'){ui.selected=a.entityId;return{accepted:true,message:'selected',targetId:a.entityId,ruleIds:[]}}return session.perform(a.intent)}
 let waits=0,demos=0
 const orchestrator=createOperationOrchestrator({
  binding:()=>operationBinding(store.getSnapshot(),ctx,session.getView(),guide()),perform,
  sampleReady(id){const s=session.getView().samples.find(s=>s.id===id);return s?.quenchDurationMs!==null&&s?.quenchElapsedMs>=s?.quenchDurationMs},
  async waitVisual(){waits++},async demo(){demos++},cancelVisual(){},setVisualSpeed(){},onChange(){},onReject(m){rejections.push(m)},pause:async()=>{},
 })
 store.subscribe(orchestrator.observe)
 async function prepare(groupId,automatic=true){
  ctx.groupId=groupId
  for(let i=0;i<80;i++){
   const g=guide()
   if(g.currentSmallStepId==='event'&&g.primaryAction?.intent.command==='timeline'){confirmTeachingPlan(store,run.id);continue}
   if(['other-group','audit','start'].includes(g.currentSmallStepId))return
   if(g.currentSmallStepId==='scheme'){assert.equal(session.perform({kind:'command',command:'scheme',percent:5}).accepted,true);continue}
   const p=plan();assert.equal(p.blockedReason,null,p.blockedReason??g.title)
   if(automatic)assert.equal(await orchestrator.start(p),true,rejections.join('|'))
   else for(const action of p.actions){assert.notEqual(action.kind,'wait_sample');const r=perform(action);assert.equal(r.accepted,true,r.message)}
  }
  assert.fail('Preparation did not reach audit')
 }
 async function start(automatic=true){for(const id of run.groupIds)await prepare(id,automatic);if(automatic)assert.equal(await orchestrator.start(plan()),true,rejections.join('|'));else for(const a of plan().actions)assert.equal(perform(a).accepted,true);ctx.groupId=run.groupIds[0]}
 return{store,run,ctx,ui,send,session,guide,plan,perform,orchestrator,calls,rejections,prepare,start,get waits(){return waits},get demos(){return demos}}
}
function facts(f){const s=f.store.getSnapshot();return{phase:s.runs[0].phase,groups:s.groups.map(g=>({kind:g.kind,preparation:g.preparation})),containers:s.containers.map(c=>({volume:c.nominalVolumeUl,solutes:c.soluteAmountsNmol,solvents:c.solventVolumesUl,activities:c.enzymeActivitiesMu,mixed:c.mixed,revision:c.revision})),stock:s.reagentLots.map(l=>[l.id,l.availableVolumeUl]),signals:s.rawChromatograms,results:s.analysisResults}}
for(const mode of ['R1_standard','R1_fed_batch','R2_hydrolysis','R3_shake_flask','R3_fermenter']){
 test('D3 '+mode+' automatic intents equal manual preparation, including legal control and startup',async()=>{
  const auto=fixture(mode),manual=fixture(mode);await auto.start();await manual.start(false)
  // Timestamps/dependency IDs belong to independent runs; compare numeric facts and quality, not generated identities.
  const normalize=f=>JSON.parse(JSON.stringify(facts(f)),(key,value)=>['dependsOn','asOfVirtualMs'].includes(key)?undefined:value)
  assert.deepEqual(normalize(auto),normalize(manual));assert.equal(auto.store.getSnapshot().runs[0].phase,'running')
  assert.ok(auto.waits>0);assert.equal(auto.store.getSnapshot().rawChromatograms.length,0)
  const control=auto.store.getSnapshot().groups[1]
  assert.equal(control.preparation.enzymePresent,false)
 })
}
test('D3 transfer template uses current lot, legal preset and retrieve before enzyme aspiration',async()=>{
 const f=fixture();const first=f.plan()
 assert.deepEqual(first.actions.map(a=>a.kind==='intent'?a.intent.kind==='command'?a.intent.command:a.intent.kind:a.kind),['select','volume','tip','handling','handling','aspirate','dispense'])
 for(let i=0;i<8&&f.guide().currentSmallStepId!=='retrieve';i++)assert.equal(await f.orchestrator.start(f.plan()),true)
 const plan=f.plan(),commands=plan.actions.filter(a=>a.kind==='intent'&&a.intent.kind==='command').map(a=>a.intent.command)
 assert.ok(commands.indexOf('retrieve')<commands.indexOf('aspirate'));assert.match(plan.actions[0].entityId,/ugt/)
 assert.equal(await f.orchestrator.start(plan),true)
 assert.equal(f.session.getView().pending,false)
})
test('D3 R2 scheme, un-enrolled legacy and missing sample quantities stay manual',async()=>{
 const f=fixture('R2_hydrolysis');assert.equal(await f.orchestrator.start(f.plan()),true)
 assert.match(f.plan().blockedReason,/方案/);const before=f.store.getSnapshot();assert.equal(await f.orchestrator.start(f.plan()),false);assert.deepEqual(f.store.getSnapshot(),before)
 const legacy=fixture('R1_standard',false);assert.match(legacy.plan().blockedReason,/原位操作练习/)
 const r=fixture();await r.start();assert.match(r.plan().blockedReason,/取样|确认|计划|定位/)
})
test('D3 pending restarts with dispense only and cannot re-aspirate or debit twice',async()=>{
 const f=fixture(),p=f.plan();for(const a of p.actions.slice(0,-1))assert.equal(f.perform(a).accepted,true)
 const before=f.store.getSnapshot();assert.equal(f.session.getView().pending,true)
 assert.deepEqual(f.plan().actions.map(a=>a.intent?.command),['dispense'])
 assert.equal(await f.orchestrator.start(f.plan()),true);assert.equal(f.session.getView().pending,false)
 assert.equal(f.store.getSnapshot().containers[0].nominalVolumeUl.value,10)
 assert.equal(f.store.getSnapshot().reagentLots.find(l=>l.id==='sop-R1_standard-buffer').availableVolumeUl,before.reagentLots.find(l=>l.id==='sop-R1_standard-buffer').availableVolumeUl-10)
 const frozen=f.store.getSnapshot();assert.equal(f.session.perform({kind:'command',command:'dispense'}).accepted,false);assert.deepEqual(f.store.getSnapshot(),frozen)
})
test('D3 stale preview stops automatic dispense without changing stock, container or sample',async()=>{
 const f=fixture(),p=f.plan();for(const a of p.actions.slice(0,-1))assert.equal(f.perform(a).accepted,true)
 const group=f.ctx.groupId;f.ctx.groupId=f.run.groupIds[1]
 f.ui.selected='reagent:sop-R1_standard-buffer'
 assert.equal(f.session.perform({kind:'volume',value:10}).accepted,true)
 prepareTransfer(f.session);assert.equal(f.session.perform({kind:'command',command:'aspirate'}).accepted,true)
 assert.equal(f.session.perform({kind:'command',command:'dispense'}).accepted,true)
 f.ctx.groupId=group
 const frozen=f.store.getSnapshot();assert.equal(await f.orchestrator.start(f.plan()),false)
 assert.deepEqual(f.store.getSnapshot(),frozen);assert.equal(f.session.getView().pending,true)
})
test('D3 R1 100+400 is confined to a standard 100uL sample; unknown R3 stabilization blocks',async()=>{
 const f=fixture();await f.start()
 assert.equal(f.session.perform({kind:'command',command:'sample',volumeUl:100}).accepted,true)
 assert.equal(await f.orchestrator.start(f.plan()),true,f.rejections.join('|'))
 const s=f.store.getSnapshot();assert.equal(s.samples.find(p=>p.collectedAtMs!==null).location,'hplc');assert.equal(s.samples.find(p=>p.collectedAtMs!==null).nominalDilutionFactor.value,5);assert.equal(s.rawChromatograms.length,0)
 const small=fixture();await small.start();assert.equal(small.session.perform({kind:'command',command:'sample',volumeUl:20}).accepted,true);assert.match(small.plan().blockedReason,/参数/)
 const r3=fixture('R3_fermenter');await r3.start();assert.equal(r3.session.perform({kind:'command',command:'sample',volumeUl:100}).accepted,true);assert.match(r3.plan().blockedReason,/参数/)
})
test('D3 R2 waits for actual independent heat timer, preserves main run and missing recovery evidence',async()=>{
 const f=fixture('R2_hydrolysis');await f.start();assert.equal(f.session.perform({kind:'command',command:'sample',volumeUl:20}).accepted,true)
 let paused=false
 const runner=createOperationOrchestrator({binding:()=>f.plan().binding,perform:f.perform,
  sampleReady(id){const v=f.session.getView().samples.find(s=>s.id===id);return v.quenchElapsedMs>=v.quenchDurationMs},
  waitVisual:async()=>{},demo:async()=>{},cancelVisual(){},setVisualSpeed(){},onChange(){},onReject:assert.fail,
  async pause(ms){if(ms===200&&!paused){paused=true;const s=f.store.getSnapshot();assert.equal(s.samples.find(p=>p.collectedAtMs!==null).status,'quenching');assert.equal(s.clocks[0].status,'running');assert.equal(s.samples.find(p=>p.collectedAtMs!==null).processingClock.speedMultiplier,120);f.store.advanceSampleProcessing(30*60000,[s.samples.find(p=>p.collectedAtMs!==null).id])}},
 })
 runner.setSpeed(2);assert.equal(await runner.start(f.plan()),true)
 const s=f.store.getSnapshot();assert.equal(paused,true);assert.equal(s.samples.find(p=>p.collectedAtMs!==null).location,'hplc')
 assert.equal(s.samples.find(p=>p.collectedAtMs!==null).processingStepIds.length,4);assert.equal(s.analysisHandoffs[0].quantitativeEligible,false)
 assert.ok(s.samples.find(p=>p.collectedAtMs!==null).quantitativeBlockers.length>0);assert.equal(s.clocks[0].status,'running');assert.equal(s.rawChromatograms.length,0)
})
function engine(overrides={}){
 let binding={scope:'run|group|v1',stage:'step1'},calls=0
 const e=createOperationOrchestrator({binding:()=>binding,perform(){calls++;return{accepted:true,message:'ok',targetId:'reaction',ruleIds:[]}},sampleReady:()=>true,waitVisual:async()=>{},demo:async()=>{},cancelVisual(){},setVisualSpeed(){},onChange(){},onReject(){},pause:async()=>{},...overrides})
 const p={binding:{...binding},label:'test',blockedReason:null,actions:[{kind:'intent',label:'one',targetId:'reaction',intent:{kind:'command',command:'mix'}},{kind:'intent',label:'two',targetId:'reaction',intent:{kind:'command',command:'place'}}],demo:{kind:'mix',targetId:'reaction',label:'demo'}}
 return{e,p,setBinding(value){binding=value},get calls(){return calls}}
}
test('D3 failure stops next action without retry; duplicate start is locked',async()=>{
 let n=0;const f=engine({perform(){n++;return{accepted:false,message:'请先混匀',targetId:'reaction',ruleIds:['debug-only']}}})
 assert.equal(await f.e.start(f.p),false);assert.equal(n,1);assert.equal(f.e.getSnapshot().status,'blocked')
 let unblock;const g=engine({waitVisual:()=>new Promise(r=>{unblock=r})});const first=g.e.start(g.p)
 assert.equal(await g.e.start(g.p),false);g.e.stop();unblock();await first;assert.equal(g.calls,1)
})
test('D3 external context change aborts, own accepted progression does not abort',async()=>{
 let release;const f=engine({waitVisual:()=>new Promise(r=>{release=r})});const active=f.e.start(f.p)
 f.setBinding({scope:'other-group',stage:'step1'});f.e.observe();release();assert.equal(await active,false);assert.equal(f.calls,1)
 const g=engine({perform(){g.setBinding({scope:'run|group|v1',stage:'step2'});g.e.observe();return{accepted:true,message:'ok',targetId:'reaction',ruleIds:[]}}})
 assert.equal(await g.e.start(g.p),true)
})
test('D3 demo never calls intent port, is repeatable and aborts without dispatch',async()=>{
 let count=0;const f=engine({perform(){assert.fail('demo dispatched')},async demo(){count++}})
 assert.equal(f.e.getSnapshot().mode,'manual')
 assert.equal(await f.e.start(f.p,true),true);assert.equal(await f.e.start(f.p,true),true);assert.equal(count,2)
 const controller=new AbortController(),wait=delayAction(1000,controller.signal);controller.abort();await assert.rejects(wait,{name:'AbortError'})
})
test('D3 ghost demos reuse B3 motion without receipts and restore live transforms, materials and liquid',async()=>{
 const scene=new T.Scene(),gun=new T.Group(),source=new T.Group(),vessel=new T.Group(),box=new T.Group()
 for(const [i,o]of [gun,source,vessel,box].entries()){o.position.x=i*.2;const m=new T.Mesh(new T.BoxGeometry(.04,.08,.04),new T.MeshBasicMaterial());o.add(m);scene.add(o)}
 const l=createProfileLiquid({profile:[{radius:.01,y:0},{radius:.01,y:.08}]});l.setFraction(.4);vessel.add(l.anchor)
 const objects={pipette:gun,reagent:source,reaction:vessel,'tip-box':box,equipment:box}
 scene.updateMatrixWorld(true)
 const before=JSON.stringify(scene.toJSON()),state=l.getSnapshot(),controller=new AbortController()
 const port=createActionChoreography({scene,objectFor:id=>objects[id]??null,liquid:()=>l,accept(){assert.fail('demo generated receipt')},busy:()=>false,settle(){},tick(){},setSpeed(){},reduced:()=>false,headless:()=>true})
 await port.demo({kind:'transfer',label:'demo',targetId:'reaction',sourceId:'reagent',transfer:{lotId:'test',volumeUl:10,scaleUl:50,color:'#e8c87a'}},controller.signal)
 assert.equal(JSON.stringify(scene.toJSON()),before);assert.deepEqual(l.getSnapshot(),state)
 const playing=port.demo({kind:'mix',label:'demo',targetId:'reaction'},controller.signal);controller.abort();await assert.rejects(playing,{name:'AbortError'})
 assert.equal(JSON.stringify(scene.toJSON()),before);port.dispose();l.dispose()
})

test('D3 stop during sample wait preserves accepted quench and prevents all later processing',async()=>{
 const f=engine({sampleReady:()=>false,pause:(ms,signal)=>delayAction(ms,signal)})
 f.p.actions=[f.p.actions[0],{kind:'wait_sample',sampleId:'sample',label:'wait',targetId:'quench'},f.p.actions[1]]
 const run=f.e.start(f.p);await delayAction(5,new AbortController().signal);f.e.stop();assert.equal(await run,false);assert.equal(f.calls,1);assert.equal(f.e.getSnapshot().status,'stopped')
})
test('D3 2x changes visual playback only and retains 200ms sample polling',async()=>{
 const intervals=[],speeds=[];let ready=false
 const f=engine({sampleReady:()=>ready,async pause(ms){intervals.push(ms);if(ms===200)ready=true},setVisualSpeed(speed){speeds.push(speed)}})
 f.p.actions=[{kind:'wait_sample',sampleId:'sample',label:'wait',targetId:'quench'},f.p.actions[0]]
 f.e.setSpeed(2);assert.equal(await f.e.start(f.p),true);assert.ok(intervals.includes(200));assert.ok(intervals.includes(125));assert.equal(speeds[0],2);assert.equal(speeds.at(-1),1)
})
test('D3 device entry interpolates to accepted mount, settles on stop and preserves housing',async()=>{
 const {createInstrumentFeedback}=await import('../src/scene/instrumentMotion.ts')
 const scene=new T.Scene(),shell=new T.Group(),tray=new T.Group(),tube=new T.Group();scene.add(shell,tray,tube)
 tube.position.set(.4,.1,0);const home=tube.position.clone(),mount=new T.Vector3(0,.05,0),housing=shell.position.clone()
 const feedback=createInstrumentFeedback({shell,tray,vessel:tube,mount})
 feedback.setState({placed:true,running:false,setpointC:35,animatePlacement:true})
 assert.equal(feedback.isBusy(),true);feedback.update(.1);assert.ok(tube.position.distanceTo(home)>0);assert.ok(tube.position.distanceTo(mount)>0);assert.deepEqual(shell.position,housing)
 feedback.settle();assert.deepEqual(tube.position,mount);assert.equal(feedback.isBusy(),false)
 feedback.setState({placed:false,running:false,setpointC:null});feedback.setState({placed:true,running:false,setpointC:35,animatePlacement:true,reducedMotion:true})
 assert.equal(feedback.isBusy(),false);assert.deepEqual(tube.position,mount);feedback.dispose();assert.deepEqual(tube.position,home)
})
test('D3 sample movement follows saved sample location and cancellation settles at accepted destination',async()=>{
 const {createSampleModels}=await import('../src/interaction/sampleModels.ts'),{createRenderAssets}=await import('../src/scene/renderAssets.ts')
 const scene=new T.Scene(),assets=createRenderAssets(),rack=new T.Group(),quench=new T.Group();quench.position.x=.4;scene.add(rack,quench)
 const models=createSampleModels({scene,assets,objectFor:id=>id==='quench'?quench:rack})
 const view={contextKey:'run|group',enabled:true,samples:[{id:'sample',label:'样品01',location:'rack',status:'collected',fraction:.3}]}
 models.sync(view);const home=models.get('sample').position.clone()
 view.samples[0].status='quenching';models.sync(view);assert.equal(models.isBusy(),true);models.update(.1)
 assert.ok(models.get('sample').position.distanceTo(home)>0)
 models.settle();assert.equal(models.isBusy(),false);assert.ok(models.get('sample').position.x>home.x);models.dispose();assets.dispose()
})

test('D3 manual and automatic sample chain retain equivalent dilution, lineage and quantitative blockers',async()=>{
 for(const mode of ['R1_standard','R2_hydrolysis']){
  const auto=fixture(mode),manual=fixture(mode)
  await auto.start();await manual.start(false)
  const volume=mode==='R1_standard'?100:20
  for(const f of [auto,manual])assert.equal(f.session.perform({kind:'command',command:'sample',volumeUl:volume}).accepted,true)
  const p=auto.plan()
  const runner=createOperationOrchestrator({binding:()=>auto.plan().binding,perform:auto.perform,
   sampleReady(id){const v=auto.session.getView().samples.find(s=>s.id===id);return v.quenchElapsedMs>=v.quenchDurationMs},
   waitVisual:async()=>{},demo:async()=>{},cancelVisual(){},setVisualSpeed(){},onChange(){},onReject:assert.fail,
   async pause(ms){if(ms===200)auto.store.advanceSampleProcessing(15000,[auto.store.getSnapshot().samples.find(p=>p.collectedAtMs!==null).id])},
  })
  assert.equal(await runner.start(p),true)
  for(const a of manual.plan().actions){
   if(a.kind==='wait_sample')manual.store.advanceSampleProcessing(15000,[manual.store.getSnapshot().samples.find(p=>p.collectedAtMs!==null).id])
   else{const result=manual.perform(a);assert.equal(result.accepted,true,result.message)}
  }
  const sampleFacts=f=>{const s=f.store.getSnapshot(),sample=s.samples.find(p=>p.collectedAtMs!==null);return{
   phase:s.runs[0].phase,volume:sample.volumeUl.value,status:sample.status,location:sample.location,
   parent:sample.parentSampleId,collectedVolume:sample.collectedVolumeUl,dilution:sample.nominalDilutionFactor.value,
   steps:s.sampleProcessingSteps.map(p=>p.type),blockers:sample.quantitativeBlockers.map(b=>b.ruleId).sort(),
   qualification:s.analysisHandoffs[0].quantitativeEligible,
   sourceVolume:s.containers[0].nominalVolumeUl.value,stock:s.reagentLots.map(l=>[l.id,l.availableVolumeUl]),
   signals:s.rawChromatograms,results:s.analysisResults,
  }}
  assert.deepEqual(sampleFacts(auto),sampleFacts(manual))
 }
})
