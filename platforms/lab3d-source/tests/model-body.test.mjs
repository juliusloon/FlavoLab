import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createLabStore} from '../src/lab/store.ts'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
import {getPresentedControls} from '../src/interaction/controlPresentation.ts'
import {operationVisuals} from '../src/interaction/operationVisuals.ts'
import {createEntityRegistry} from '../src/interaction/entityRegistry.ts'
import {magneticDropTarget} from '../src/interaction/dropMagnet.ts'
import {operationAnchor,snapToolToAnchor} from '../src/interaction/operationAnchors.ts'
import {pickSceneEntity,pointerNdc} from '../src/interaction/scenePicking.ts'
import {createControlSurface} from '../src/interaction/sceneControls.ts'
import {createPipetteFeedback} from '../src/scene/pipetteFeedback.ts'
import {createDeliveryFeedback} from '../src/scene/deliveryFeedback.ts'
import {createProfileLiquid} from '../src/scene/liquidMesh.ts'
import {createLabModels} from '../src/scene/labModels.ts'
import {createPracticalScene} from '../src/interaction/practicalScene.ts'
import {getPresentationPort} from '../src/interaction/presentationPort.ts'
import {toolForVolume,transferToolLabel} from '../src/interaction/transferPreparation.ts'
let seq=0
function fixture(mode='R1_standard'){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun(mode,'teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]}
 const ui={selected:'reagent:sop-'+mode+'-'+(mode.startsWith('R3_')?'medium':'buffer')}
 const send=(type,payload,id='body-'+ ++seq,revision=store.getSnapshot().runs.find(r=>r.id===run.id).revision)=>store.dispatch({id,type,runId:run.id,expectedRevision:revision,payload})
 for(const [type,payload]of [['sop.enroll',{version:1}],['run.transition',{nextPhase:'assembling'}],['interaction.enroll',{version:1}]])assert.equal(send(type,payload).accepted,true)
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>ui.selected,getSelectedSampleId:()=>null,selectEntity:id=>ui.selected=id,selectSample(){},onOutcome(){},onChange(){}})
 const ok=r=>{assert.equal(r.accepted,true,r.message??JSON.stringify(r.issues));return r}
 const perform=i=>session.perform(i),cmd=(command,extra={})=>perform({kind:'command',command,...extra})
 function prepare(volume=10,role=mode.startsWith('R3_')?'medium':'buffer'){
  ui.selected='reagent:sop-'+mode+'-'+role;ok(perform({kind:'volume',value:volume}));ok(perform({kind:'tip',command:'replace'}))
  for(const entityId of [ui.selected,'reaction'])ok(perform({kind:'handling',command:'open',entityId}))
 }
 return{store,run,ctx,ui,send,session,perform,ok,cmd,prepare,c:()=>store.getSnapshot().containers.find(c=>c.groupId===ctx.groupId),lot:()=>store.getSnapshot().reagentLots.find(l=>'reagent:'+l.id===ui.selected)}
}
test('model preparation is disposable view state and cannot complete a formulation step or change Store facts',()=>{
 const f=fixture(),before=f.store.getSnapshot();f.prepare()
 assert.deepEqual(f.store.getSnapshot(),before);assert.equal(f.session.getView().pending,false)
 assert.ok(f.session.getView().preparation.openEntityIds.includes('reaction'))
})
test('missing clean tip, closed source and closed target each reject without a partial stock/container update',()=>{
 const f=fixture();f.ok(f.perform({kind:'volume',value:10}));let before=f.store.getSnapshot()
 assert.match(f.cmd('aspirate').message,/枪头/);assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.perform({kind:'tip',command:'attach'}));assert.match(f.cmd('aspirate').message,/打开.*盖/);assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.perform({kind:'handling',command:'open',entityId:f.ui.selected}));f.ok(f.cmd('aspirate'));before=f.store.getSnapshot()
 assert.match(f.cmd('dispense').message,/打开.*盖/);assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.perform({kind:'handling',command:'open',entityId:'reaction'}));f.ok(f.cmd('dispense'));assert.equal(f.c().nominalVolumeUl.value,10)
})
test('aspiration is an optimistic pending intent with no stock debit; dispense emits exactly one accepted addition receipt',()=>{
 const f=fixture();f.prepare();const before=f.store.getSnapshot(),stock=f.lot().availableVolumeUl,receipts=[]
 const unsub=f.store.subscribeActions(o=>{if(o.accepted&&!o.replayed)receipts.push(...operationVisuals(f.store.getSnapshot(),f.ctx,o.actionId))})
 f.ok(f.cmd('aspirate'));assert.deepEqual(f.store.getSnapshot().containers,before.containers);assert.equal(f.lot().availableVolumeUl,stock)
 const pending=f.store.getSnapshot();assert.equal(f.cmd('aspirate').accepted,false);assert.deepEqual(f.store.getSnapshot(),pending)
 f.ok(f.cmd('dispense'));const committed=f.store.getSnapshot();assert.equal(f.lot().availableVolumeUl,stock-10);assert.equal(f.c().nominalVolumeUl.value,10)
 assert.equal(f.cmd('dispense').accepted,false);assert.deepEqual(f.store.getSnapshot(),committed)
 const op=committed.operationHistory.findLast(o=>o.action.type==='ledger.add');assert.equal(f.store.dispatch(op.action).accepted,true);assert.deepEqual(f.store.getSnapshot(),committed)
 assert.equal(receipts.filter(r=>r.kind==='addition').length,1);unsub()
})
test('a contaminated tip cannot move to another reagent until explicitly replaced; tool selection preserves the chosen batch',()=>{
 const f=fixture();f.prepare();f.ok(f.cmd('aspirate'));f.ok(f.cmd('dispense'))
 f.ui.selected='reagent:sop-R1_standard-quercetin';f.ok(f.perform({kind:'volume',value:10}));f.ok(f.perform({kind:'handling',command:'open',entityId:f.ui.selected}))
 const before=f.store.getSnapshot();assert.match(f.cmd('aspirate').message,/另一试剂|更换/);assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.perform({kind:'tip',command:'replace'}));f.ui.selected='pipette';assert.equal(f.session.getView().selectedLotId,'sop-R1_standard-quercetin');f.ok(f.cmd('aspirate'))
})
test('wrong reagent, excess amount and foreign target/context cannot alter balance, stock or successful receipt count',()=>{
 const f=fixture();f.prepare(50);let before=f.store.getSnapshot();assert.equal(f.cmd('aspirate').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 f.ui.selected='reagent:sop-R1_standard-quercetin';f.ok(f.perform({kind:'volume',value:10}));f.ok(f.perform({kind:'handling',command:'open',entityId:f.ui.selected}))
 before=f.store.getSnapshot();assert.equal(f.cmd('aspirate').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 assert.equal(f.perform({kind:'drop',entityId:'pipette',targetId:'hplc'}).accepted,false)
 assert.equal(f.perform({kind:'command',command:'aspirate',contextKey:'old|context'}).accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
})
test('stock/ledger revision changes between aspiration and dispense remain atomic; discard preserves stock',()=>{
 const f=fixture();f.prepare();f.ok(f.cmd('aspirate'))
 f.ok(f.send('ledger.mix',{containerId:f.c().id}));const before=f.store.getSnapshot()
 assert.equal(f.cmd('dispense').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.cmd('discard'));assert.deepEqual(f.store.getSnapshot().reagentLots,before.reagentLots);assert.deepEqual(f.store.getSnapshot().containers,before.containers)
})
test('R2/R3 large amounts select appropriate tools, never one huge micropipette aspiration',()=>{
 assert.equal(toolForVolume(200),'micropipette');assert.equal(toolForVolume(1000),'graduated_pipette');assert.equal(toolForVolume(500000),'teaching_dispenser')
 for(const [mode,volume]of [['R2_hydrolysis',1000],['R3_shake_flask',1000],['R3_fermenter',500000]]){
  const f=fixture(mode);f.prepare(volume);assert.equal(f.session.getView().preparation.tool,toolForVolume(volume));f.ok(f.cmd('aspirate'));f.ok(f.cmd('dispense'));assert.equal(f.c().nominalVolumeUl.value,volume)
 }
 assert.match(transferToolLabel('teaching_dispenser'),/教学.*非微量移液器/)
})
test('text descriptors and model controls share explicit cap/tip guards and cannot complete steps by selection',()=>{
 const f=fixture();f.ok(f.perform({kind:'volume',value:10}))
 let controls=getPresentedControls(f.session.getView());assert.equal(controls.find(c=>c.id==='popup-source-aspirate').enabled,false)
 const before=f.store.getSnapshot()
 for(const id of ['pipette-tip','cap-reaction','cap-reagent:sop-R1_standard-buffer']){const c=getPresentedControls(f.session.getView()).find(c=>c.id===id);f.ok(f.perform(c.intent))}
 controls=getPresentedControls(f.session.getView());assert.equal(controls.find(c=>c.id==='popup-source-aspirate').enabled,true);assert.deepEqual(f.store.getSnapshot(),before)
})
test('Raycaster ignores decorative liquid/highlight/label helpers and resolves nested semantic identity',()=>{
 const camera=new T.PerspectiveCamera(45,1,.01,10);camera.position.set(0,0,2);camera.lookAt(0,0,0)
 const root=new T.Group(),body=new T.Mesh(new T.BoxGeometry(.1,.1,.1));root.add(body)
 const sheen=new T.Mesh(new T.BoxGeometry(.2,.2,.2));sheen.position.z=.3;sheen.userData.guidanceOnly=true;root.add(sheen)
 const label=new T.Mesh(new T.BoxGeometry(.2,.2,.2));label.name='bottle_label';label.position.z=.5;root.add(label)
 assert.equal(pickSceneEntity(camera,{x:0,y:0},[{entityId:'source',object:root}]),'source')
 root.visible=false;assert.equal(pickSceneEntity(camera,{x:0,y:0},[{entityId:'source',object:root}]),null)
 const p=pointerNdc({getBoundingClientRect:()=>({left:100,top:50,width:400,height:200})},300,150);assert.deepEqual(p,new T.Vector2(0,0))
})
test('transparent walls do not block explicitly registered embedded device controls',()=>{
 const camera=new T.PerspectiveCamera(45,1,.01,10);camera.position.set(0,0,2);camera.lookAt(0,0,0)
 const root=new T.Group(),wall=new T.Mesh(new T.BoxGeometry(.2,.2,.02),new T.MeshPhysicalMaterial({transmission:1,opacity:1}));wall.position.z=.2;root.add(wall)
 const surface=createControlSurface(camera)
 surface.begin();surface.set({id:'embedded',ownerId:'device',label:'确认',parent:root,position:new T.Vector3(),width:.1,height:.1,intent:{kind:'command',command:'commit'},enabled:true});surface.end()
 assert.equal(surface.hit(new T.Vector2(0,0)).id,'embedded');surface.dispose()
})
test('operation-anchor snap handles rotated/scaled ancestors without moving the base model',()=>{
 const base=new T.Group();base.position.set(.3,.8,-.2);base.rotation.y=1;base.scale.set(1.4,.7,1.2)
 const proxy=new T.Group();proxy.rotation.z=.2;base.add(proxy);const origin=base.position.clone(),anchor=new T.Vector3(0,-.038,0),world=new T.Vector3(.7,.9,.5)
 snapToolToAnchor(proxy,anchor,world);assert.ok(proxy.localToWorld(anchor.clone()).distanceTo(world)<1e-10);assert.deepEqual(base.position,origin)
})
test('magnet uses bounded enter/leave thresholds and only registered legal anchors',()=>{
 const camera=new T.PerspectiveCamera(45,1,.01,10);camera.position.set(0,0,2);camera.lookAt(0,0,0)
 const hints=[{id:'reaction',point:new T.Vector3(),radius:.005}]
 assert.equal(magneticDropTarget(camera,new T.Vector2(.02,0),hints,1000,800),'reaction')
 assert.equal(magneticDropTarget(camera,new T.Vector2(.047,0),hints,1000,800),null)
 assert.equal(magneticDropTarget(camera,new T.Vector2(.047,0),hints,1000,800,'reaction'),'reaction')
 assert.equal(magneticDropTarget(camera,new T.Vector2(.09,0),hints,1000,800,'reaction'),null)
 assert.equal(magneticDropTarget(camera,new T.Vector2(0,0),[],1000,800),null)
})
test('pipette accepted motion includes immersion, fill, exit, target insertion, discharge and return without modifying stock illustration',()=>{
 const gun=new T.Group(),source=new T.Group(),target=new T.Group(),scene=new T.Scene();source.position.set(.3,.8,0);target.position.set(.6,.8,0);gun.position.y=.8;scene.add(gun,source,target)
 source.userData.operationAnchors={mouth:{x:0,y:.12,z:0}};target.userData.operationAnchors={mouth:{x:0,y:.06,z:0}}
 const liquid=createProfileLiquid({profile:[{radius:.01,y:0},{radius:.01,y:.1}]});source.add(liquid.anchor);liquid.setFraction(.5)
 const delivered=[],f=createPipetteFeedback({pipette:()=>gun,tipBox:()=>null,source:()=>source,vessel:()=>target,sourceLiquid:()=>liquid,reduced:()=>false,onDispense:r=>delivered.push(r.id)})
 f.sync('ctx',true,false);const transfer={lotId:'source',volumeUl:10,scaleUl:50,color:'#4caebc'},phases=[]
 f.play({id:'asp',accepted:true,contextKey:'ctx',kind:'aspirate',transfer})
 for(let i=0;i<100;i++){f.update(.02);const s=f.getSnapshot();phases.push(s.motionPhase);if(s.motionPhase==='aspirating'){assert.ok(Math.abs(s.tipWorld[0]-.3)<1e-8);assert.ok(Math.abs(s.tipWorld[1]-(.8+.05-.001))<1e-5)}}
 for(const phase of ['align_source','dip','aspirating','withdraw'])assert.ok(phases.includes(phase))
 assert.equal(liquid.getSnapshot().fraction,.5);assert.equal(f.getSnapshot().liquid,.2)
 f.play({id:'add',accepted:true,contextKey:'ctx',kind:'addition',targetId:'reaction',transfer})
 const addPhases=[];for(let i=0;i<100;i++){f.update(.02);addPhases.push(f.getSnapshot().motionPhase)}
 for(const phase of ['align_target','insert_target','dispensing','withdraw_target','return'])assert.ok(addPhases.includes(phase))
 assert.deepEqual(delivered,['add']);assert.equal(f.getSnapshot().liquid,0);f.dispose();liquid.dispose()
})
test('cancelled accepted delivery settles exactly once with no later success stream and no fake rollback',()=>{
 const target=new T.Group(),scene=new T.Scene();scene.add(target)
 const delivery=createDeliveryFeedback({scene,target:()=>target,liquid:()=>undefined,reduced:()=>false}),gun=new T.Group()
 const f=createPipetteFeedback({pipette:()=>gun,tipBox:()=>null,vessel:()=>target,reduced:()=>false,onDispense:delivery.play,onSettled:delivery.settle})
 delivery.reset('ctx');f.sync('ctx',true,false);const r={id:'accepted-add',accepted:true,contextKey:'ctx',kind:'addition',targetId:'reaction',transfer:{lotId:'x',volumeUl:10,scaleUl:50,color:'#55bbaa'}}
 f.play(r);f.update(.02);f.interrupt();for(let i=0;i<50;i++){f.update(.02);delivery.update(.02)}
 assert.equal(delivery.getSnapshot().streamVisible,false);assert.deepEqual(delivery.getSnapshot().completed,[r.id]);f.play(r);f.interrupt();assert.deepEqual(delivery.getSnapshot().completed,[r.id]);f.dispose();delivery.dispose()
})
test('cancelled/replayed scene receipt cannot freeze the original ledger-driven liquid or create a second mesh',()=>{
 const f=fixture(),scene=new T.Scene(),models=createLabModels(scene),camera=new T.PerspectiveCamera(),practical=createPracticalScene({scene,camera,staticTargets:models.staticTargets,liquids:models.liquids,assets:models.assets,devices:models.devices})
 const sync=()=>practical.sync({contextKey:f.ctx.runId+'|'+f.ctx.groupId,mode:'R1_standard',bottles:[],liquidFraction:f.c().nominalVolumeUl.value/f.c().capacityUl,inScene:f.session.getView()})
 sync();f.prepare();f.ok(f.cmd('aspirate'));f.ok(f.cmd('dispense'));sync()
 const op=f.store.getSnapshot().operationHistory.findLast(o=>o.action.type==='ledger.add'),r=operationVisuals(f.store.getSnapshot(),f.ctx,op.action.id)[0],port=getPresentationPort(scene),before=f.store.getSnapshot()
 port.operationFeedback(r);port.operationFeedback(r);port.actions.cancel();for(let i=0;i<20;i++)practical.update(.1)
 const root=models.liquids.get('R1_standard').object,body=root.getObjectByName('practical_liquid');assert.equal(body.userData.displayFraction,.05);assert.equal(root.getObjectsByProperty('name','practical_liquid').length,1);assert.deepEqual(f.store.getSnapshot(),before);practical.dispose();models.dispose()
})
test('semantic child-mesh identity follows the current group and ambiguous model names never guess a reagent lot',()=>{
 const f=fixture(),registry=createEntityRegistry(),child={userData:{},parent:{userData:{entityId:'reaction'}}}
 const first=registry.fromSceneHit(f.store.getSnapshot(),f.ctx,child);f.ctx.groupId=f.run.groupIds[1]
 const second=registry.fromSceneHit(f.store.getSnapshot(),f.ctx,child);assert.notEqual(first.containerId,second.containerId);assert.equal(registry.fromSceneObject(f.store.getSnapshot(),f.ctx,'reagent_tray'),null)
 assert.equal(registry.resolve(f.store.getSnapshot(),f.ctx,'pipette').kind,'tool')
})

test('restored pending business intent cannot pretend a disposable tip survived reload',()=>{
 const f=fixture();f.prepare();f.ok(f.cmd('aspirate'))
 const fresh=createInSceneSession({store:f.store,getContext:()=>f.ctx,getSelectedEntity:()=>f.ui.selected,getSelectedSampleId:()=>null,selectEntity:id=>f.ui.selected=id,selectSample(){},onOutcome(){},onChange(){}})
 const before=f.store.getSnapshot();assert.equal(fresh.getView().pending,true);assert.equal(fresh.getView().tipAttached,false)
 assert.equal(fresh.perform({kind:'command',command:'dispense'}).accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 assert.equal(fresh.perform({kind:'command',command:'discard'}).accepted,true)
 assert.deepEqual(f.store.getSnapshot().containers,before.containers);assert.deepEqual(f.store.getSnapshot().reagentLots,before.reagentLots)
})
test('delivery stream starts at the actual nozzle captured when accepted discharge starts',()=>{
 const scene=new T.Scene(),target=new T.Group();scene.add(target)
 const origin=new T.Vector3(.02,.09,-.01),d=createDeliveryFeedback({scene,target:()=>target,liquid:()=>undefined,reduced:()=>false})
 d.reset('ctx');d.play({id:'flow',accepted:true,contextKey:'ctx',kind:'addition',transfer:{lotId:'x',volumeUl:10,scaleUl:50,color:'#55bbaa'}},origin);d.update(.02)
 const stream=scene.getObjectByName('teaching_delivery_stream');assert.equal(stream.visible,true)
 // Cylinder endpoints in the direction of the captured nozzle and target surface.
 const end=stream.localToWorld(new T.Vector3(0,-.5,0));assert.ok(end.distanceTo(origin)<1e-9)
 d.dispose()
})
