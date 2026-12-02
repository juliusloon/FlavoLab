import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { createLabStore } from '../src/lab/store.ts'
import { createTeachingReagentLots } from '../src/lab/reagents.ts'
import { createAdditionPresets } from '../src/interaction/presets.ts'
import { pickSceneEntity, createClickGesture } from '../src/interaction/scenePicking.ts'
import { createPracticalScene, advanceLiquidLevel } from '../src/interaction/practicalScene.ts'
import { calculateLedgerReadouts } from '../src/lab/ledger.ts'
let serial=0
function send(store,run,type,payload,id='preset-test-'+ ++serial){
 return store.dispatch({id,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision,type,payload})
}
function setup(){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun('R1_standard','teaching_fixture')
 send(store,run,'sop.enroll',{version:1});send(store,run,'run.transition',{nextPhase:'assembling'})
 const context={runId:run.id,groupId:run.groupIds[0]}
 const presets=(role,ctx=context)=>createAdditionPresets(store.getSnapshot(),ctx,'sop-R1_standard-'+role,'intent-'+ ++serial)
 return{store,run,context,presets}
}
test('fixed addition presets validate SOP and ledger without exposing or mutating balances',()=>{
 const {store,context,presets}=setup(),before=store.getSnapshot()
 const buffer=presets('buffer')
 assert.deepEqual(buffer.map(p=>p.volumeUl),[5,10,20,50])
 assert.equal(buffer.find(p=>p.volumeUl===10).enabled,true)
 assert.equal(buffer.find(p=>p.volumeUl===50).enabled,false)
 assert.equal(presets('quercetin').every(p=>!p.enabled),true)
 assert.deepEqual(store.getSnapshot(),before)
 const addition=buffer.find(p=>p.volumeUl===10).action
 assert.equal(store.dispatch(addition).accepted,true)
 assert.equal(presets('quercetin').find(p=>p.volumeUl===10).enabled,true)
 const c=store.getSnapshot().containers.find(c=>c.groupId===context.groupId)
 assert.equal(c.nominalVolumeUl.value,10)
 assert.equal(c.soluteAmountsNmol.phosphate.value,5000)
})
test('one preset intent executes once, stale intents and unsafe manually forged doses leave state unchanged',()=>{
 const {store,presets}=setup()
 const action=presets('buffer').find(p=>p.volumeUl===5).action
 const other=presets('buffer').find(p=>p.volumeUl===10).action
 const first=store.dispatch(action),after=store.getSnapshot()
 assert.deepEqual(store.dispatch(action),first);assert.deepEqual(store.getSnapshot(),after)
 assert.equal(store.dispatch(other).accepted,false);assert.deepEqual(store.getSnapshot(),after)
 const forged={...action,id:'forged-'+ ++serial,expectedRevision:after.runs.find(r=>r.id===action.runId).revision,payload:{...action.payload,volumeUl:50,expectedLedgerRevision:after.containers.find(c=>c.id===action.payload.containerId).revision}}
 assert.equal(store.dispatch(forged).accepted,false);assert.deepEqual(store.getSnapshot(),after)
})
test('identical reagent models resolve preset destinations from selected run and group identities',()=>{
 const {store,run,context,presets}=setup(),control={...context,groupId:run.groupIds[1]}
 const a=presets('buffer').find(p=>p.volumeUl===10).action,b=presets('buffer',control).find(p=>p.volumeUl===10).action
 assert.notEqual(a.payload.containerId,b.payload.containerId)
 store.dispatch(a)
 assert.equal(store.getSnapshot().containers.find(c=>c.groupId===control.groupId).nominalVolumeUl.value,0)
 assert.equal(store.getSnapshot().containers.find(c=>c.groupId===context.groupId).nominalVolumeUl.value,10)
})
test('ray picking uses registered entity IDs and ignores hidden route ancestors',()=>{
 const camera=new THREE.PerspectiveCamera(45,1,.1,20);camera.position.set(0,0,3);camera.lookAt(0,0,0)
 const scene=new THREE.Scene(),group=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial())
 mesh.name='not-a-run-id';group.add(mesh);scene.add(group)
 const targets=[{entityId:'reagent:quercetin',object:group}]
 assert.equal(pickSceneEntity(camera,{x:0,y:0},targets),'reagent:quercetin')
 group.visible=false
 assert.equal(pickSceneEntity(camera,{x:0,y:0},targets),null)
 group.visible=true;mesh.visible=false
 assert.equal(pickSceneEntity(camera,{x:0,y:0},targets),null)
 mesh.geometry.dispose();mesh.material.dispose()
})
test('dragging, pan button and multitouch gestures never become reagent clicks',()=>{
 const g=createClickGesture()
 g.down(1,10,10,0);assert.equal(g.up(1,12,11),true)
 g.down(1,10,10,0);g.move(1,30,10);g.move(1,10,10);assert.equal(g.up(1,10,10),false)
 g.down(2,10,10,2);assert.equal(g.up(2,10,10),false)
 g.down(1,10,10,0);g.down(2,20,20,0);assert.equal(g.up(1,10,10),false);assert.equal(g.up(2,20,20),false)
 g.down(3,10,10,0);g.cancel();assert.equal(g.up(3,10,10),false)
})
test('liquid surface eases toward committed fraction; context switches snap to their own balance and unknown stays hidden',()=>{
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,100)
 camera.position.set(0,1.5,3);camera.lookAt(0,.8,0)
 const tube=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.25,16),new THREE.MeshBasicMaterial())
 tube.position.y=.8;scene.add(tube)
 const practical=createPracticalScene({scene,camera,staticTargets:[{entityId:'reaction',object:tube,label:'反应管'}],liquids:new Map([['R1_standard',{object:tube,radius:.06,bottomY:-.1,height:.2}],['R1_fed_batch',{object:tube,radius:.06,bottomY:-.1,height:.2}]])})
 const view={contextKey:'run-a|complete',mode:'R1_standard',bottles:[{entityId:'reagent:q',label:'槲皮素',color:'#ddcc77',recommended:true}],liquidFraction:0}
 practical.sync(view);practical.sync({...view,liquidFraction:.5})
 const liquid=tube.getObjectByName('practical_liquid')
 assert.equal(liquid.visible,false)
 practical.update(.1)
 assert.ok(liquid.userData.displayFraction>0&&liquid.userData.displayFraction<.5)
 let previous=liquid.userData.displayFraction
 for(let i=0;i<10;i++){practical.update(.02);assert.ok(liquid.userData.displayFraction>=previous);assert.ok(liquid.userData.displayFraction<=.5);previous=liquid.userData.displayFraction}
 const bottle=practical.project().find(p=>p.entityId==='reagent:q')
 assert.ok(bottle.visible)
 assert.equal(pickSceneEntity(camera,{x:bottle.x*2-1,y:1-bottle.y*2},practical.targets()),'reagent:q')
 practical.sync({...view,contextKey:'run-b|control',liquidFraction:0})
 assert.equal(liquid.visible,false);assert.equal(liquid.userData.displayFraction,0)
 practical.sync({...view,liquidFraction:null});practical.update(.1);assert.equal(liquid.visible,false)
 practical.dispose();assert.equal(scene.getObjectByName('practical_reagent_station'),undefined);assert.equal(tube.getObjectByName('practical_liquid'),undefined)
 assert.equal(advanceLiquidLevel(.2,.5,-1),.2)
 tube.geometry.dispose();tube.material.dispose()
})
test('quick sampling is one atomic transaction, rejects overdraw without planned-sample or event residue',()=>{
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun('R2_hydrolysis','teaching_fixture')
 send(store,run,'run.transition',{nextPhase:'assembling'})
 for(const groupId of run.groupIds){
  let s=store.getSnapshot(),c=s.containers.find(c=>c.groupId===groupId),lot=s.reagentLots.find(l=>l.id==='teaching-water')
  send(store,run,'ledger.add',{containerId:c.id,lotId:lot.id,volumeUl:100,expectedLedgerRevision:c.revision,expectedStockVolumeUl:lot.availableVolumeUl})
  send(store,run,'ledger.mix',{containerId:c.id})
  send(store,run,'group.prepare',{groupId,preparation:{containerReady:true,substratePresent:true,conditionsConfigured:true,enzymePresent:groupId===run.groupIds[0],cellsPresent:false}})
 }
 for(const nextPhase of ['configuring','ready','running'])assert.equal(send(store,run,'run.transition',{nextPhase}).accepted,true)
 const source=store.getSnapshot().containers.find(c=>c.groupId===run.groupIds[0]),before=store.getSnapshot()
 assert.equal(send(store,run,'sample.quickCollect',{sourceContainerId:source.id,volumeUl:101}).accepted,false)
 assert.deepEqual(store.getSnapshot(),before)
 const id='quick-unique',action={id,runId:run.id,type:'sample.quickCollect',expectedRevision:before.runs.find(r=>r.id===run.id).revision,payload:{sourceContainerId:source.id,volumeUl:20}}
 assert.equal(store.dispatch(action).accepted,true)
 const after=store.getSnapshot()
 assert.equal(after.samples.length,1);assert.equal(after.samples[0].status,'collected')
 assert.equal(after.containers.find(c=>c.id===source.id).nominalVolumeUl.value,80)
 assert.equal(after.timelineEvents.length,0)
 assert.equal(store.dispatch(action).accepted,true);assert.deepEqual(store.getSnapshot(),after)
 assert.equal(calculateLedgerReadouts(structuredClone(after.containers.find(c=>c.id===source.id))).nominalVolumeUl.value,80)
})
