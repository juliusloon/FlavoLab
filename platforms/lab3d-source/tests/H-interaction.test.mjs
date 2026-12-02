import {prepareTransfer} from './prepareTransfer.mjs'
import {confirmTeachingPlan} from './teachingFlowFixture.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {resolveDrop,sampleDropActions} from '../src/interaction/dropPolicy.ts'
import {createInSceneLayer} from '../src/interaction/inSceneLayer.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
import {createLabStore} from '../src/lab/store.ts'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import {getSopProgress} from '../src/lab/sop.ts'
import {createRenderAssets} from '../src/scene/renderAssets.ts'
import {createProfileLiquid} from '../src/scene/liquidMesh.ts'
import {createPipetteFeedback} from '../src/scene/pipetteFeedback.ts'
import {createDeliveryFeedback} from '../src/scene/deliveryFeedback.ts'
import {createContextCloseup} from '../src/scene/contextCloseup.ts'
import {applyOrbitMode} from '../src/scene/orbitPolicy.ts'
import {operationVisuals} from '../src/interaction/operationVisuals.ts'
let seq=0
function fixture(mode='R1_standard'){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun(mode,'teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]},ui={selected:'reaction',sample:null}
 const send=(type,payload)=>store.dispatch({id:'H-'+ ++seq,type,runId:run.id,expectedRevision:store.getSnapshot().runs[0].revision,payload})
 const ok=r=>{assert.equal(r.accepted,true,r.message??JSON.stringify(r.issues));return r}
 for(const [type,payload]of [['sop.enroll',{version:1}],['run.transition',{nextPhase:'assembling'}],['interaction.enroll',{version:1}]])ok(send(type,payload))
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>ui.selected,getSelectedSampleId:()=>ui.sample,selectEntity(id){ui.selected=id},selectSample(id){ui.sample=id;ui.selected='sample:'+id},onOutcome(){},onChange(){}})
 function view(){const v=session.getView();v.guidance={enabled:true,targetId:'reaction',smallStepId:'aspirate',recommendedLotIds:getSopProgress(store.getSnapshot(),ctx).recommendedLotIds,reducedMotion:false};v.samples.forEach(sample=>sample.dropActions=sampleDropActions(store.getSnapshot(),ctx,sample.id));return v}
 const command=(command,extra={})=>{if(command==='aspirate')prepareTransfer(session,extra.lotId);return session.perform({kind:'command',command,...extra})}
 function dose(role,volume){const lotId='sop-'+mode+'-'+role;ui.selected='reagent:'+lotId;if(store.getSnapshot().reagentLots.find(l=>l.id===lotId)?.activities.length)ok(command('retrieve',{lotId}));ok(session.perform({kind:'volume',value:volume}));ok(command('aspirate',{lotId}));ok(command('dispense'))}
 function prepare(control=false){
  const doses=mode==='R2_hydrolysis'?[['buffer',1000],['rutin',1000],['dmso',500],...(!control?[['rhamnosidase',200]]:[]),['water',5000],['water',1000],['water',1000],...(!control?[['water',200],['water',100]]:[['water',500]])]:
  mode==='R3_fermenter'?[['medium',500000],['medium',100000],['medium',100000]]:
  [['buffer',10],['quercetin',10],['sucrose',20],['udp',5],...(!control?[['ugt',5],['sus',5]]:[]),['water',20],['water',20],['water',5],...(control?[['water',10]]:[])]
  for(const [r,v]of doses){if(r==='rutin')ok(command('scheme',{percent:5}));dose(r,v)}
  if(mode==='R3_fermenter'&&!control)ok(command('inoculate'))
  for(const c of ['mix','place','reference','commit'])ok(command(c))
 }
 function start(){prepare();ctx.groupId=run.groupIds[1];prepare(true);confirmTeachingPlan(store,run.id);ok(command('audit'));ok(command('start'));ctx.groupId=run.groupIds[0]}
 return{store,run,ctx,ui,send,session,ok,command,dose,view,start}
}
test('H1 ordinary candidate drops select only, illegal locations never reach intent or Store',()=>{
 const f=fixture(),scene=new T.Scene(),assets=createRenderAssets(),ids=['pipette','reaction','equipment','tip-box','reagent:sop-R1_standard-buffer','reagent:sop-R1_standard-quercetin']
 const objects=new Map(ids.map(id=>{const g=new T.Group();g.add(new T.Mesh(new T.BoxGeometry(.05,.1,.05)));scene.add(g);return[id,g]}))
 const layer=createInSceneLayer({scene,camera:new T.PerspectiveCamera(),assets,objectFor:id=>objects.get(id)??null,targets:()=>ids.map(entityId=>({entityId,object:objects.get(entityId)})),select(id){f.ui.selected=id}})
 layer.sync(f.view());let calls=0;layer.onIntent(i=>{calls++;return f.session.perform(i)})
 const before=f.store.getSnapshot(),bindings=layer.describeDraggables()
 assert.ok(bindings.includes('reagent:sop-R1_standard-buffer'));assert.equal(bindings.includes('reagent:sop-R1_standard-quercetin'),false)
 assert.equal(layer.performDrop('reagent:sop-R1_standard-buffer','reaction').accepted,true);assert.equal(f.ui.selected,'reagent:sop-R1_standard-buffer')
 assert.equal(layer.performDrop('reagent:sop-R1_standard-buffer','hplc').accepted,false);assert.equal(calls,0);assert.deepEqual(f.store.getSnapshot(),before)
 layer.dispose();assets.dispose()
})
test('H1 current source, cold handling, stale pending, fixed equipment and preparation gates remain explicit',()=>{
 const f=fixture(),v=f.view()
 assert.equal(resolveDrop(v,'pipette','reaction').kind,'reject')
 assert.equal(resolveDrop(v,'pipette','reagent:sop-R1_standard-quercetin').kind,'reject')
 assert.equal(resolveDrop(v,'reaction','equipment').kind,'reject')
 for(const [r,n]of [['buffer',10],['quercetin',10],['sucrose',20],['udp',5]])f.dose(r,n)
 const e=f.view();assert.equal(resolveDrop(e,'reagent:sop-R1_standard-ugt','reaction',true).kind,'reject')
 const take=resolveDrop(e,'reagent:sop-R1_standard-ugt','workspace',true);assert.equal(take.intent.command,'retrieve')
 f.ok(f.session.perform(take.intent));f.ui.selected='reagent:sop-R1_standard-ugt';f.ok(f.session.perform({kind:'volume',value:5}));f.ok(f.command('aspirate'))
 const pending=f.view();assert.equal(resolveDrop(pending,'pipette','tip-box').kind,'reject')
 f.ok(f.send('ledger.mix',{containerId:f.store.getSnapshot().containers[0].id}))
 assert.equal(resolveDrop(f.view(),'pipette','reaction').kind,'reject')
})
test('H1 sample drop qualification is read-only and raw R2 samples cannot bypass heat or processing',()=>{
 const f=fixture('R2_hydrolysis');f.start();f.ok(f.command('sample',{volumeUl:20}));const id=f.store.getSnapshot().samples.find(p=>p.collectedAtMs!==null).id,before=f.store.getSnapshot()
 assert.equal(resolveDrop(f.view(),'sample:'+id,'hplc').kind,'reject')
 assert.equal(resolveDrop(f.view(),'sample:'+id,'quench').kind,'intent')
 assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.command('quench',{sampleId:id}));assert.equal(resolveDrop(f.view(),'sample:'+id,'hplc').kind,'reject')
 f.store.advanceSampleProcessing(15000,[id]);f.ok(f.command('complete_quench',{sampleId:id}))
 assert.equal(resolveDrop(f.view(),'sample:'+id,'filter').kind,'reject')
 for(const stepType of ['extraction','freeze_dry','methanol_reconstitution','filter_0_45um'])f.ok(f.command('process',{sampleId:id,stepType}))
 assert.equal(resolveDrop(f.view(),'sample:'+id,'hplc').kind,'intent')
 assert.ok(f.store.getSnapshot().samples.find(p=>p.collectedAtMs!==null).quantitativeBlockers.length>0)
})
test('H2 explicit closeup frames original renderable objects without a synthetic table patch',()=>{
 const scene=new T.Scene(),bench=new T.Mesh(new T.BoxGeometry(1,.04,.7)),gun=new T.Group();bench.name='lab_bench';bench.position.y=.76;scene.add(bench,gun)
 const body=new T.Mesh(new T.BoxGeometry(.03,.18,.03));body.position.y=.88;body.name='pipette_1';gun.add(body)
 const position=body.position.clone(),close=createContextCloseup(scene,id=>id==='pipette'?gun:null),objects=close.objects('pipette','R1_standard')
 assert.equal(objects[0],body);assert.equal(objects.length,1);assert.equal(scene.getObjectByName('closeup_context_bounds'),undefined);assert.deepEqual(body.position,position)
 close.dispose()
})
test('H4 locked zoom uses .48d–1.4d while rotate, pan and screen-space pan remain locked',()=>{
 const controls={};applyOrbitMode(controls,true,2)
 assert.equal(controls.minDistance,.96);assert.equal(controls.maxDistance,2.8)
 assert.equal(controls.enableZoom,true);assert.equal(controls.enableRotate,false);assert.equal(controls.enablePan,false);assert.equal(controls.screenSpacePanning,false)
 applyOrbitMode(controls,true,.2);assert.equal(controls.minDistance,.18)
})
function visual(){
 const scene=new T.Scene(),gun=new T.Group(),box=new T.Group(),source=new T.Group(),vessel=new T.Group()
 gun.position.x=-.25;box.position.x=-.5;vessel.position.x=.25;scene.add(gun,box,source,vessel)
 for(const g of [gun,box,source,vessel])g.add(new T.Mesh(new T.BoxGeometry(.04,.1,.04),new T.MeshBasicMaterial()))
 const liquid=createProfileLiquid({profile:[{radius:.01,y:0},{radius:.01,y:.08}]});liquid.setFraction(.3);vessel.add(liquid.anchor)
 const delivery=createDeliveryFeedback({scene,target:()=>vessel,liquid:()=>liquid,reduced:()=>false});delivery.reset('ctx')
 const pipe=createPipetteFeedback({pipette:()=>gun,tipBox:()=>box,source:()=>source,vessel:()=>vessel,target:()=>vessel,reduced:()=>false,onDispense:delivery.play})
 return{scene,gun,box,source,vessel,liquid,delivery,pipe,dispose(){pipe.dispose();delivery.dispose();liquid.dispose()}}
}
test('H3 attachment phases include pauses and return; normal/replacement duration remains 1.4–1.8 seconds',()=>{
 const f=visual();f.pipe.sync('ctx',false,false);f.pipe.sync('ctx',true,false,{tipVisualId:'one'})
 const phases=[],times={}
 for(let i=0;i<190;i++){f.pipe.update(.01);const p=f.pipe.getSnapshot().phase;phases.push(p);times[p]=(times[p]??0)+.01}
 for(const phase of ['lift','move','align','snap','return','attached'])assert.ok(phases.includes(phase),phase)
 assert.ok(times.align>=.4);assert.ok(times.snap>=.26);const end=phases.indexOf('attached')*.01;assert.ok(end>=1.4&&end<=1.8)
 f.pipe.sync('ctx',true,false,{tipVisualId:'two'});assert.equal(f.pipe.getSnapshot().phase,'unload')
 for(let i=0;i<190;i++)f.pipe.update(.01);assert.equal(f.pipe.getSnapshot().phase,'attached');f.dispose()
})
test('H3 reduced motion installs the visual tip immediately and creates no business receipt',()=>{
 const gun=new T.Group(),p=createPipetteFeedback({pipette:()=>gun,tipBox:()=>null,reduced:()=>true,onDispense(){assert.fail('attachment is not dispense')}})
 p.sync('ctx',false,false);p.sync('ctx',true,false);assert.equal(p.getSnapshot().phase,'attached');p.dispose()
})
test('H5 rapid accepted aspiration/addition pairs retain every delivery and replay none',()=>{
 const f=visual(),transfer={lotId:'q',volumeUl:10,scaleUl:50,color:'#e8c87a'}
 f.pipe.sync('ctx',true,false)
 for(const id of ['one','two']){f.pipe.play({id:'asp-'+id,accepted:true,contextKey:'ctx',kind:'aspirate',transfer});f.pipe.play({id:'add-'+id,accepted:true,contextKey:'ctx',kind:'addition',targetId:'reaction',transfer})}
 assert.equal(f.pipe.getSnapshot().queued,4)
 let visible=false,impact=false
 for(let i=0;i<100;i++){f.pipe.update(.1);f.delivery.update(.1);visible||=f.delivery.getSnapshot().streamVisible;impact||=f.delivery.getSnapshot().impactVisible}
 assert.equal(visible,true);assert.equal(impact,true);assert.deepEqual(f.delivery.getSnapshot().completed,['add-one','add-two']);assert.equal(f.pipe.getSnapshot().liquid,0)
 f.pipe.play({id:'add-one',accepted:true,contextKey:'ctx',kind:'addition',transfer});assert.equal(f.pipe.getSnapshot().queued,0)
 assert.equal(f.liquid.getSnapshot().fraction,.3);f.dispose()
})
test('H5 unknown processing quantity gives only a process cue and never invents liquid or volume',()=>{
 const f=visual();f.liquid.setFraction(null);const before=f.liquid.getSnapshot()
 f.delivery.play({id:'unknown',accepted:true,contextKey:'ctx',kind:'process',pipette:false,targetId:'reaction'})
 for(let i=0;i<10;i++){f.delivery.update(.1);assert.equal(f.delivery.getSnapshot().streamVisible,false)}
 assert.deepEqual(f.liquid.getSnapshot(),before);assert.equal(f.liquid.body.visible,false);f.dispose()
})
test('H5 rejects stale/false visual receipts and safely restores the surface after interruption',()=>{
 const f=visual(),receipt={id:'one',accepted:true,contextKey:'ctx',kind:'addition',transfer:{lotId:'x',volumeUl:20,scaleUl:100,color:'#72b9df'}}
 f.delivery.play({...receipt,accepted:false});f.delivery.play({...receipt,contextKey:'old'});assert.equal(f.delivery.isBusy(),false)
 f.delivery.play(receipt);f.delivery.update(.2);f.delivery.update(.1);assert.ok(f.liquid.surface.position.y<f.liquid.getSnapshot().height)
 f.delivery.clear();assert.equal(f.liquid.surface.position.y,f.liquid.getSnapshot().height);assert.equal(f.delivery.isBusy(),false);f.dispose()
})
test('H5 accepted projection matches actual sample/termination identities; rejected or foreign operations cannot animate',()=>{
 const f=fixture();f.start();f.ok(f.command('sample',{volumeUl:100}));let s=f.store.getSnapshot(),id=s.samples.find(p=>p.collectedAtMs!==null).collectionOperationId,before=s
 let r=operationVisuals(s,f.ctx,id);assert.equal(r[0].targetId,'sample:'+s.samples.find(p=>p.collectedAtMs!==null).id);assert.equal(r[0].transfer.volumeUl,100);assert.equal(r[0].pipette,false)
 assert.deepEqual(operationVisuals(s,{...f.ctx,groupId:f.run.groupIds[1]},id),[]);assert.deepEqual(operationVisuals(s,f.ctx,'missing'),[]);assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.command('quench',{sampleId:s.samples.find(p=>p.collectedAtMs!==null).id}));s=f.store.getSnapshot();id=s.operationHistory.at(-1).action.id
 r=operationVisuals(s,f.ctx,id);assert.equal(r[0].transfer.volumeUl,400);assert.equal(r[0].targetId,'sample:'+s.samples.find(p=>p.collectedAtMs!==null).id)
})
test('H5 R2 missing reconstitution parameters and R3 unknown cell amount do not become quantified streams',()=>{
 const r2=fixture('R2_hydrolysis');r2.start();r2.ok(r2.command('sample',{volumeUl:20}));const id=r2.store.getSnapshot().samples.find(p=>p.collectedAtMs!==null).id
 r2.ok(r2.command('quench',{sampleId:id}));r2.store.advanceSampleProcessing(15000,[id]);r2.ok(r2.command('complete_quench',{sampleId:id}))
 for(const stepType of ['extraction','freeze_dry','methanol_reconstitution'])r2.ok(r2.command('process',{sampleId:id,stepType}))
 const s=r2.store.getSnapshot(),receipts=operationVisuals(s,r2.ctx,s.operationHistory.at(-1).action.id)
 assert.equal(receipts[0].kind,'process');assert.equal(receipts[0].transfer,undefined);assert.ok(s.samples.find(p=>p.collectedAtMs!==null).quantitativeBlockers.length>0)
 const r3=fixture('R3_fermenter');r3.dose('medium',500000);r3.dose('medium',100000);r3.dose('medium',100000);r3.ok(r3.command('inoculate'))
 const t=r3.store.getSnapshot(),r=operationVisuals(t,r3.ctx,t.operationHistory.at(-1).action.id);assert.equal(r[0].kind,'inoculate');assert.equal(r[0].transfer,undefined);assert.equal(t.analysisResults.length,0)
})

test('H5 manual interruption keeps accepted active and queued deliveries, while a context switch drops old visuals',()=>{
 const f=visual(),transfer={lotId:'q',volumeUl:10,scaleUl:50,color:'#e8c87a'}
 f.pipe.sync('ctx',true,false)
 f.pipe.play({id:'active',accepted:true,contextKey:'ctx',kind:'addition',transfer});f.pipe.update(.01)
 f.pipe.play({id:'waiting',accepted:true,contextKey:'ctx',kind:'addition',transfer})
 f.pipe.interrupt();for(let i=0;i<20;i++)f.delivery.update(.1)
 assert.deepEqual(f.delivery.getSnapshot().completed,['active','waiting']);assert.equal(f.pipe.getSnapshot().queued,0)
 f.pipe.play({id:'old-group',accepted:true,contextKey:'ctx',kind:'addition',transfer});f.pipe.update(.01);f.pipe.sync('different-group',true,false)
 for(let i=0;i<20;i++){f.pipe.update(.1);f.delivery.update(.1)}
 assert.deepEqual(f.delivery.getSnapshot().completed,['active','waiting']);f.dispose()
})

test('H5 due feeds in all routes project only the exact accepted execution receipt and current group',()=>{
 for(const mode of ['R1_fed_batch','R2_hydrolysis','R3_fermenter']){
  const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun(mode,'teaching_fixture')
  const send=(type,payload,id='H-feed-'+ ++seq)=>store.dispatch({id,type,payload,runId:run.id,expectedRevision:store.getSnapshot().runs[0].revision})
  const ok=r=>assert.equal(r.accepted,true,JSON.stringify(r.issues))
  ok(send('run.transition',{nextPhase:'assembling'}))
  for(const group of store.getSnapshot().groups){
   const c=store.getSnapshot().containers.find(v=>v.groupId===group.id),lot=store.getSnapshot().reagentLots.find(l=>l.id==='teaching-water')
   ok(send('ledger.add',{containerId:c.id,lotId:lot.id,volumeUl:100,expectedLedgerRevision:c.revision,expectedStockVolumeUl:lot.availableVolumeUl}))
   ok(send('ledger.mix',{containerId:c.id}))
   ok(send('group.prepare',{groupId:group.id,preparation:{containerReady:true,substratePresent:true,conditionsConfigured:true,enzymePresent:!mode.startsWith('R3_')&&group.kind==='complete',cellsPresent:mode.startsWith('R3_')&&group.kind==='complete'}}))
  }
  ok(send('run.transition',{nextPhase:'configuring'}));ok(send('run.transition',{nextPhase:'ready'}))
  const container=store.getSnapshot().containers[0],version=store.getSnapshot().runs[0].planVersion+1,event={id:'feed',runId:run.id,type:'feed',dueAtMs:1000,targetId:container.id,actionSpecification:{planVersion:version,lotId:'teaching-sugar',volumeUl:5,label:'补料练习',assignmentKind:'teacher_task'},dependencies:[],sameTimeOrder:0,status:'scheduled',actualExecutedAtMs:null,executionOperationId:null,sourceKind:'teaching_fixture'}
  ok(send('timeline.plan',{events:[event],pausePolicy:'pause_on_due'}));ok(send('run.transition',{nextPhase:'running'}));store.advanceTimelines(10)
  const ctx={runId:run.id,groupId:container.groupId},before=store.getSnapshot()
  assert.deepEqual(operationVisuals(before,ctx,'not-executed'),[])
  const action={id:'completed-feed',type:'timeline.execute',runId:run.id,expectedRevision:before.runs[0].revision,payload:{eventId:event.id,planVersion:version}}
  ok(store.dispatch(action));const after=store.getSnapshot(),r=operationVisuals(after,ctx,action.id)
  assert.equal(r.length,1);assert.equal(r[0].transfer.volumeUl,5);assert.equal(r[0].pipette,false);assert.equal(r[0].targetId,'reaction')
  assert.deepEqual(operationVisuals(after,{...ctx,groupId:run.groupIds[1]},action.id),[])
  ok(store.dispatch(action));assert.deepEqual(store.getSnapshot(),after)
  const mismatched=structuredClone(after);mismatched.timelineEvents[0].executionOperationId='some-other-operation'
  assert.deepEqual(operationVisuals(mismatched,ctx,action.id),[])
 }
})
