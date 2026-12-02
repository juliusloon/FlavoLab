import {prepareTransfer} from './prepareTransfer.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createGuidedSceneAdapter} from '../src/scene/guidedScene.ts'
import {registerPresentationPort} from '../src/interaction/presentationPort.ts'
import {renderedCameraBounds,boundsInsideCamera} from '../src/scene/cameraBounds.ts'
import {getStepStationView} from '../src/scene/workstationPlan.ts'
import {fitStationCamera} from '../src/scene/stationCamera.ts'
import {createLabModels} from '../src/scene/labModels.ts'
import {createLabStore} from '../src/lab/store.ts'
import {createPracticalScene} from '../src/interaction/practicalScene.ts'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
import {liquidBinding} from '../src/scene/liquidDiagnostics.ts'
import {visualFill} from '../src/scene/visualFill.ts'
function fixture({motion=false}={}){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1.4,.01,100),win=new EventTarget(),doc=Object.assign(new EventTarget(),{defaultView:win,hidden:false})
 const canvas=Object.assign(new EventTarget(),{dataset:{},ownerDocument:doc})
 const controls={target:new T.Vector3(),enableDamping:true,enabled:true,update(){}}
 camera.position.set(2,2,3)
 const objects=new Map()
 for(const [id,x,z,s]of [['reagent:q',-.4,0,.12],['reagent:b',-.25,.1,.12],['reaction',.12,.16,.045],['pipette',-.72,.25,.19],['tip-box',-.72,-.07,.17],['equipment',.44,-.19,.25],['sample-rack',2.2,0,.2],['quench',2.4,.1,.22],['prep-station',2.6,.1,.25],['filter',2.8,.1,.18],['hplc',3.2,0,.5],['feed-system',.6,0,.3]]){
  const o=new T.Mesh(new T.BoxGeometry(s,s,s));o.position.set(x,.8+s/2,z);scene.add(o);objects.set(id,o)
 }
 const port={objectFor:id=>objects.get(id)??null,focusObjects:id=>objects.has(id)?[objects.get(id)]:[],targets:()=>[...objects].map(([entityId,object])=>({entityId,object})),controls:()=>[],activateControl:()=>({accepted:false,message:'未满足操作条件',targetId:'reaction',ruleIds:[]})}
 const remove=registerPresentationPort(scene,port)
 let baseCameraCalls=0
 const forbidden=()=>{baseCameraCalls++;throw Error('base camera escaped arbitration')}
 const adapter=createGuidedSceneAdapter({showMode(){},resetCamera:forbidden,refitView:forbidden,focusEntity:forbidden,setViewpoint:forbidden,highlightObject(){},dispose(){}},{scene,camera,controls,canvas})
 let live={phase:'assembling',selectedEntity:'reagent:q',samples:[],selectedSampleId:null}
 const state={enabled:true,stepKey:'one',targetId:'reagent:q',smallStepId:'volume',stepId:'buffer',recommendedLotIds:['q'],reducedMotion:!motion}
 function sync(changes={},ctx='run|group'){live={...live,...changes};adapter.syncPracticalObjects({contextKey:ctx,mode:'R1_standard',bottles:[],liquidFraction:0,inScene:live})}
 sync();adapter.setTeachingGuide(state)
 function finish(){for(let i=0;i<12;i++){adapter.updateCameraControls();adapter.updatePracticalVisuals(.1)}}
 const pose=()=>({p:camera.position.toArray(),t:controls.target.toArray(),q:camera.quaternion.toArray()})
 return{scene,camera,controls,canvas,win,doc,objects,adapter,state,port,sync,finish,pose,get baseCameraCalls(){return baseCameraCalls},dispose(){adapter.dispose();remove()}}
}
test('camera lifecycle starts at route overview, uses an explicit operation station, and delegates no base camera writers',()=>{
 const f=fixture();f.adapter.showMode('R1_standard');f.sync();f.adapter.setTeachingGuide(f.state)
 assert.equal(f.adapter.getCameraState().mode,'overview')
 f.adapter.prepareOperation();assert.equal(f.adapter.getCameraState().mode,'step_locked')
 const ids=f.adapter.getCameraState().entityIds
 for(const id of ['reaction','pipette','reagent:q'])assert.ok(ids.includes(id))
 f.adapter.focusEntity('quench');f.adapter.returnToStep();f.adapter.setViewpoint('analysis');f.adapter.resetCamera('R1_standard');f.adapter.refitView()
 assert.equal(f.baseCameraCalls,0);f.dispose()
})
test('ledger rerenders, source selection, presets and accepted liquid feedback never reset student zoom',()=>{
 const f=fixture();f.adapter.prepareOperation();f.adapter.zoomView(1)
 const pose=f.pose()
 for(let i=0;i<12;i++){
  f.sync({selectedEntity:i%2?'pipette':'reagent:b'})
  f.adapter.setTeachingGuide({...f.state,stepKey:'revision-'+i,smallStepId:i%2?'aspirate':'dispense'})
  f.adapter.prepareOperation();f.adapter.showOperationFeedback({accepted:true,id:'add-'+i,contextKey:'run|group',kind:'addition'})
 }
 assert.deepEqual(f.pose(),pose);f.dispose()
})
test('a different preparation workstation flies once; repeated notifications and wheel interruption do not pull back',()=>{
 const f=fixture({motion:true});f.adapter.prepareOperation();f.finish()
 f.adapter.setTeachingGuide({...f.state,targetId:'equipment',smallStepId:'commit'})
 assert.equal(f.adapter.getCameraState().flying,true);f.adapter.updatePracticalVisuals(.1)
 f.canvas.dispatchEvent(new Event('wheel'));const pose=f.pose()
 for(let i=0;i<20;i++){f.adapter.setTeachingGuide({...f.state,targetId:'equipment',smallStepId:'commit',stepKey:'repeat-'+i});f.adapter.prepareOperation();f.adapter.updatePracticalVisuals(.1)}
 assert.deepEqual(f.pose(),pose);assert.equal(f.adapter.getCameraState().flying,false);f.dispose()
})
test('drag locks position, orientation, target and wheel even across resize, inspect and new step requests',()=>{
 const f=fixture({motion:true});f.adapter.prepareOperation();f.finish()
 f.canvas.dispatchEvent(new CustomEvent('lab:camera-operation',{detail:{kind:'drag-start'}}));const pose=f.pose()
 f.adapter.setTeachingGuide({...f.state,targetId:'equipment',smallStepId:'commit'})
 f.camera.aspect=.4;f.camera.updateProjectionMatrix()
 const wheel=new Event('wheel',{cancelable:true});f.canvas.dispatchEvent(wheel)
 f.adapter.zoomView(1);f.adapter.focusEntity('hplc');f.adapter.focusOverview();f.adapter.returnToStep();f.adapter.refitView()
 for(let i=0;i<30;i++){f.adapter.updateCameraControls();f.adapter.updatePracticalVisuals(.1)}
 assert.deepEqual(f.pose(),pose);assert.equal(wheel.defaultPrevented,true);assert.equal(f.controls.enabled,false)
 f.canvas.dispatchEvent(new CustomEvent('lab:camera-operation',{detail:{kind:'drag-end'}}));f.finish()
 assert.deepEqual(f.pose(),pose);assert.equal(f.controls.enabled,true);f.dispose()
})
test('inspection is original-location only and explicit return restores exact previous station pose and zoom',()=>{
 const f=fixture();f.adapter.prepareOperation();f.adapter.zoomView(1)
 const before=f.pose(),models=[...f.objects.values()].map(o=>o.position.toArray())
 f.adapter.focusEntity('reaction');assert.equal(f.adapter.getCameraState().mode,'inspect');assert.notDeepEqual(f.pose(),before)
 f.adapter.returnToStep();assert.deepEqual(f.pose(),before)
 assert.deepEqual([...f.objects.values()].map(o=>o.position.toArray()),models);f.dispose()
})
test('running/due event prompts do not fly until explicit return, and R2 heater, processing and HPLC are separate stations',()=>{
 const f=fixture();f.adapter.prepareOperation();f.sync({phase:'running'});f.adapter.freeCameraView();const before=f.pose()
 f.adapter.setTeachingGuide({...f.state,stepId:'sampling',smallStepId:'event',targetId:'reaction'})
 f.adapter.prepareOperation();f.finish();assert.deepEqual(f.pose(),before)
 f.adapter.returnToStep();assert.equal(f.adapter.getCameraState().stationId,'sampling')
 f.adapter.showMode('R2_hydrolysis');f.sync({phase:'running',selectedSampleId:'s',samples:[{id:'s',status:'collected',nextStep:'extraction'}]})
 f.adapter.setTeachingGuide({...f.state,stepId:'processing',smallStepId:'process',targetId:'sample-rack'})
 f.adapter.returnToStep();assert.equal(f.adapter.getCameraState().stationId,'quench-heat');const heat=f.pose()
 f.sync({samples:[{id:'s',status:'quenched',nextStep:'extraction'}]});f.adapter.returnToStep()
 assert.equal(f.adapter.getCameraState().stationId,'processing');assert.notDeepEqual(f.pose(),heat)
 f.adapter.setTeachingGuide({...f.state,stepId:'analysis',smallStepId:'analysis',targetId:'hplc'});f.adapter.returnToStep()
 assert.equal(f.adapter.getCameraState().stationId,'analysis');assert.ok(f.adapter.getCameraState().entityIds.includes('hplc'));f.dispose()
})
test('render bounds ignore invisible ancestors, giant labels, zero-opacity proxy and helper geometry, but keep real proxy children',()=>{
 const root=new T.Group(),body=new T.Mesh(new T.BoxGeometry(.04,.1,.04)),proxy=new T.Mesh(new T.BoxGeometry(200,200,200),new T.MeshBasicMaterial({opacity:0,transparent:true,colorWrite:false}))
 proxy.userData.interactionProxy=true;proxy.add(body);root.add(proxy)
 const helper=new T.Mesh(new T.BoxGeometry(1000,1000,1000));helper.userData.guidanceOnly=true;root.add(helper)
 const label=new T.Mesh(new T.BoxGeometry(500,500,500));label.name='vessel_label';root.add(label)
 const hidden=new T.Group();hidden.visible=false;hidden.add(new T.Mesh(new T.BoxGeometry(300,300,300)));root.add(hidden)
 const b=renderedCameraBounds([root]);assert.ok(b.getSize(new T.Vector3()).length()<.12)
 root.visible=false;assert.equal(renderedCameraBounds([body]).isEmpty(),true)
})
test('camera safe-area corner fit honors asymmetric HUD margins on narrow and desktop viewports',()=>{
 const mesh=new T.Mesh(new T.BoxGeometry(.3,.4,.2)),safe={left:.08,right:.32,top:.13,bottom:.25}
 for(const aspect of[.4,1.4,2.1]){
  const c=new T.PerspectiveCamera(45,aspect,.01,100)
  const fit=fitStationCamera(c,[mesh],new T.Vector3(0,.42,1),1.18,safe)
  assert.ok(boundsInsideCamera(c,fit.box,safe));assert.ok(fit.box.distanceToPoint(c.position)>c.near)
 }
})
test('all five actual route models have bounded overview; fermenter excludes the public bench and analysis station',()=>{
 const scene=new T.Scene(),models=createLabModels(scene)
 for(const mode of ['R1_standard','R1_fed_batch','R2_hydrolysis','R3_shake_flask','R3_fermenter']){
  models.layout.applyMode(mode)
  const spec=models.layout.views(mode).find(v=>v.id==='overview'),objects=spec.entityIds.map(id=>models.layout.object(mode,id)).filter(Boolean),b=renderedCameraBounds(objects)
  assert.equal(b.isEmpty(),false)
  const c=new T.PerspectiveCamera(45,1.4,.01,100),fit=fitStationCamera(c,objects)
  assert.ok(boundsInsideCamera(c,fit.box))
  if(mode==='R3_fermenter'){assert.equal(spec.entityIds.includes('work-area'),false);assert.ok(b.getSize(new T.Vector3()).x<3);assert.ok(b.max.x<2)}
 }
 models.dispose()
})
test('resize preserves fitting poses and relative user magnification; identical resize cannot restart a flight',()=>{
 const f=fixture();f.adapter.prepareOperation();const before=f.pose()
 f.adapter.refitView();assert.deepEqual(f.pose(),before)
 f.adapter.zoomView(1);const distance=f.camera.position.distanceTo(f.controls.target)
 f.camera.aspect=.45;f.camera.updateProjectionMatrix();f.adapter.refitView()
 assert.ok(f.camera.position.distanceTo(f.controls.target)>=distance)
 const resized=f.pose();f.adapter.refitView();assert.deepEqual(f.pose(),resized)
 f.adapter.setTeachingGuide({...f.state,stepKey:'after-resize'});assert.deepEqual(f.pose(),resized);f.dispose()
})
test('context tokens reject old requests; route changes, cancellation and blur leave no old camera Tween',()=>{
 const f=fixture({motion:true});f.adapter.prepareOperation();f.adapter.updatePracticalVisuals(.1)
 f.adapter.showMode('R2_hydrolysis');f.sync({},'new|group')
 f.adapter.cancelCamera('test');const before=f.pose()
 f.adapter.requestCamera({reason:'inspect',mode:'inspect',entityIds:['hplc'],contextKey:'run|group'});f.finish();assert.deepEqual(f.pose(),before)
 f.adapter.focusEntity('hplc');assert.equal(f.adapter.getCameraState().flying,true)
 f.win.dispatchEvent(new Event('blur'));const blur=f.pose();f.finish();assert.deepEqual(f.pose(),blur);assert.equal(f.adapter.getCameraState().flying,false)
 f.dispose()
})
test('reduced motion makes explicit camera changes immediate and never starts a transport animation',()=>{
 const f=fixture();f.adapter.prepareOperation();assert.equal(f.adapter.getCameraState().flying,false)
 f.adapter.focusEntity('hplc');assert.equal(f.adapter.getCameraState().flying,false)
 f.adapter.returnToStep();assert.equal(f.adapter.getCameraState().flying,false);f.dispose()
 const os=fixture({motion:true});os.win.matchMedia=()=>({matches:true});os.adapter.showMode('R1_standard');assert.equal(os.adapter.getCameraState().flying,false);os.adapter.prepareOperation();assert.equal(os.adapter.getCameraState().flying,false);os.dispose()
})
test('old automatic action cleanup cannot stop the newer route camera flight',async()=>{
 const f=fixture({motion:true});let complete
 f.port.actions={demo:()=>new Promise(r=>{complete=r}),cancel(){},wait:()=>Promise.resolve(),setSpeed(){},accept(){}}
 const action=f.adapter.demonstrateAction({kind:'handoff',label:'演示',sourceId:'reaction',targetId:'hplc'},new AbortController().signal)
 f.adapter.showMode('R2_hydrolysis');f.sync({},'new|group');f.adapter.focusEntity('equipment')
 assert.equal(f.adapter.getCameraState().flying,true)
 complete();await action
 assert.equal(f.adapter.getCameraState().flying,true);f.dispose()
})
test('real Store additions and liquid inspection/return preserve facts, identity, cumulative volume and experiment clock',()=>{
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun('R1_standard','teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]}
 let serial=0,selected='reagent:sop-R1_standard-buffer'
 const send=(type,payload)=>store.dispatch({id:'camera-'+ ++serial,type,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision,payload})
 for(const [type,payload]of [['sop.enroll',{version:1}],['run.transition',{nextPhase:'assembling'}],['interaction.enroll',{version:1}]])assert.equal(send(type,payload).accepted,true)
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>selected,getSelectedSampleId:()=>null,selectEntity:id=>selected=id,selectSample(){},onOutcome(){},onChange(){}})
 const scene=new T.Scene(),models=createLabModels(scene),camera=new T.PerspectiveCamera(45,1.4,.01,100),canvas=Object.assign(new EventTarget(),{dataset:{}}),controls={target:new T.Vector3(),enableDamping:true,update(){}}
 camera.position.set(2,2,3)
 const practical=createPracticalScene({scene,camera,staticTargets:models.staticTargets,liquids:models.liquids,assets:models.assets,devices:models.devices,enzymeRack:models.enzymeRack})
 const adapter=createGuidedSceneAdapter({showMode:m=>models.layout.applyMode(m),resetCamera(){throw Error('escaped')},highlightObject(){},syncPracticalObjects:practical.sync,updatePracticalVisuals:practical.update,dispose:practical.dispose,getViewpoints:()=>models.layout.views('R1_standard')},{scene,camera,controls,canvas})
 const c=()=>store.getSnapshot().containers.find(c=>c.groupId===ctx.groupId)
 const sync=()=>adapter.syncPracticalObjects({contextKey:ctx.runId+'|'+ctx.groupId,mode:'R1_standard',bottles:[],liquidFraction:visualFill(c()),liquidBinding:liquidBinding(c()),inScene:session.getView()})
 sync();adapter.setTeachingGuide({enabled:true,stepKey:'buffer',smallStepId:'volume',targetId:'reaction',reducedMotion:true,recommendedLotIds:[]});adapter.prepareOperation();adapter.zoomView(1)
 const pose=()=>({p:camera.position.toArray(),t:controls.target.toArray()});const zoom=pose()
 assert.equal(session.perform({kind:'tip',command:'attach'}).accepted,true)
 for(const role of ['buffer','quercetin','sucrose']){
  selected='reagent:sop-R1_standard-'+role
  assert.equal(session.perform({kind:'volume',value:10}).accepted,true)
  {prepareTransfer(session);const result=session.perform({kind:'command',command:'aspirate',lotId:selected.slice(8)});assert.equal(result.accepted,true,result.message)}
  assert.equal(session.perform({kind:'command',command:'dispense'}).accepted,true)
  sync();adapter.prepareOperation()
 }
 assert.equal(c().nominalVolumeUl.value,30);assert.deepEqual(pose(),zoom)
 const before=store.getSnapshot()
 adapter.focusLiquid(c().id);assert.equal(adapter.getCameraState().mode,'inspect');adapter.returnToStep();assert.deepEqual(pose(),zoom)
 assert.deepEqual(store.getSnapshot(),before)
 adapter.dispose();models.dispose()
})
