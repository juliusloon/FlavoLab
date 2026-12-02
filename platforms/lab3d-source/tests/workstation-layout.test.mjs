import {renderedCameraBounds} from '../src/scene/cameraBounds.ts'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createLabModels} from '../src/scene/labModels.ts'
import {createSceneAdapter} from '../src/lab/sceneAdapter.ts'
import {objectIsVisible,pickSceneEntity} from '../src/interaction/scenePicking.ts'
import {presentedReagentLots} from '../src/interaction/presentedReagents.ts'
import {createLabStore} from '../src/lab/store.ts'
import {createAdditionPresets} from '../src/interaction/presets.ts'
const modes=['R1_standard','R1_fed_batch','R2_hydrolysis','R3_shake_flask','R3_fermenter']
let serial=0
function enroll(store,mode){const run=store.createRun(mode,'teaching_fixture');send(store,run,'sop.enroll',{version:1});return run}
function send(store,run,type,payload){return store.dispatch({id:'layout-'+ ++serial,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision,type,payload})}
function view(store,run,group=run.groupIds[0]){const s=store.getSnapshot(),container=s.containers.find(c=>c.runId===run.id&&c.groupId===group);return{contextKey:run.id+'|'+group,mode:run.routeMode,liquidFraction:container.nominalVolumeUl.value/container.capacityUl,bottles:presentedReagentLots(s,run.id).map(l=>({entityId:'reagent:'+l.id,label:l.reagentId,color:'#a4c1a8',schematic:true,recommended:false,presentation:l.activities.length?'enzyme_tube':'bottle'}))}}
function setup(){const scene=new T.Scene(),models=createLabModels(scene),camera=new T.PerspectiveCamera(45,1.4,.025,100);camera.position.set(2,2,3);const controls={target:new T.Vector3(),enableDamping:true,update(){camera.lookAt(this.target);camera.updateMatrixWorld()}}
 const practical={staticTargets:models.staticTargets,liquids:models.liquids,assets:models.assets,devices:models.devices,rotor:models.impeller,enzymeRack:models.enzymeRack}
 const adapter=createSceneAdapter({scene,camera,controls,groups:models.groups,highlights:models.highlights,layout:models.layout,practical})
 return{scene,models,camera,controls,adapter,close(){adapter.dispose();models.dispose()}}
}
function projectedBox(camera,object){
 object.updateWorldMatrix(true,true);const b=renderedCameraBounds([object]);if(b.isEmpty())return
 for(const x of[b.min.x,b.max.x])for(const y of[b.min.y,b.max.y])for(const z of[b.min.z,b.max.z]){
  const p=new T.Vector3(x,y,z).project(camera)
  assert.ok(Number.isFinite(p.x)&&Math.abs(p.x)<.999,object.name+' cropped x '+p.x)
  assert.ok(Number.isFinite(p.y)&&Math.abs(p.y)<.999,object.name+' cropped y '+p.y)
  assert.ok(p.z>-1&&p.z<1,object.name+' clipped depth '+p.z)
 }
}
test('each visible apparatus has a route-scoped name, operation and evidence; unsupported accessories are absent',()=>{
 const x=setup(),{models:m,adapter,scene}=x
 for(const mode of modes){
  adapter.showMode(mode)
  for(const item of adapter.getSceneItems()){
   const object=m.layout.object(mode,item.id)
   assert.ok(objectIsVisible(object),item.id)
   assert.ok(item.label&&item.use&&item.action&&item.source)
   assert.equal(object.userData.label,item.label)
  }
  assert.equal(m.analysisGroup.visible,true)
  assert.equal(m.groups.r1.visible,mode.startsWith('R1_'));assert.equal(m.groups.r2.visible,mode==='R2_hydrolysis')
  assert.equal(m.assemblies.common.ice.visible,mode.startsWith('R1_')||mode==='R2_hydrolysis')
  assert.equal(m.assemblies.analysis.prep.visible,mode==='R2_hydrolysis')
  assert.equal(m.assemblies.analysis.quench.visible,mode==='R1_standard')
  assert.equal(m.assemblies.shake.cleanBench.visible,mode.startsWith('R3_'))
 }
 for(const name of ['bench_centrifuge','vortex_mixer','TLC_development_chamber','R3_spectrophotometer','R3_cuvette','utility_side_bench','ice_enzyme_tube_0'])assert.equal(scene.getObjectByName(name),undefined)
 assert.equal(m.assemblies.common.sampleRack,m.assemblies.analysis.vials)
 x.close()
})
test('all named views frame every target corner on desktop and narrow screens without changing experimental facts',()=>{
 const x=setup(),store=createLabStore()
 for(const mode of modes){
  const run=enroll(store,mode);x.adapter.showMode(mode);x.adapter.syncPracticalObjects(view(store,run))
  const before=store.getSnapshot()
  for(const aspect of[.35,1.3,2.2]){
   x.camera.aspect=aspect
   for(const v of x.adapter.getViewpoints()){
    x.adapter.setViewpoint(v.id)
    assert.equal(x.adapter.getCurrentView().id,v.id)
    for(const id of v.entityIds){
     const object=id==='reagents'?x.scene.getObjectByName('practical_reagent_station'):x.models.layout.object(mode,id)
     if(object&&objectIsVisible(object)&&!new T.Box3().setFromObject(object).isEmpty())projectedBox(x.camera,object)
    }
   }
  }
  assert.equal(x.controls.enableDamping,true)
  assert.deepEqual(store.getSnapshot(),before)
 }
 x.close()
})
test('single-tube closeups use a short fit distance and resize refits preserve the selected item',()=>{
 const x=setup(),store=createLabStore(),run=enroll(store,'R1_standard')
 x.adapter.showMode(run.routeMode);x.adapter.syncPracticalObjects(view(store,run))
 x.adapter.focusEntity('reaction');const tubeDistance=x.camera.position.distanceTo(x.controls.target)
 assert.ok(tubeDistance<.5)
 x.adapter.focusEntity('hplc');assert.ok(x.camera.position.distanceTo(x.controls.target)>tubeDistance*3)
 x.camera.aspect=.3;x.adapter.refitView();assert.equal(x.adapter.getCurrentView().id,'object:hplc');projectedBox(x.camera,x.models.assemblies.analysis.hplc)
 x.close()
})
test('enzyme lots exist once as ice-box tubes, remain individually pickable and additions use original stock',()=>{
 const store=createLabStore(),run=enroll(store,'R1_standard'),x=setup()
 send(store,run,'run.transition',{nextPhase:'assembling'})
 x.adapter.showMode(run.routeMode);x.adapter.syncPracticalObjects(view(store,run))
 const tubes=x.models.assemblies.common.ice.children.filter(o=>o.userData.presentation==='enzyme_tube')
 assert.equal(tubes.length,2)
 for(const tube of tubes){
  assert.equal(tube.userData.vesselKind,'tube')
  assert.equal(x.scene.getObjectByName('practical_reagent_station').children.some(o=>o.userData.lotId===tube.userData.lotId),false)
 }
 const t=tubes[0];t.updateWorldMatrix(true,true)
 const center=new T.Box3().setFromObject(t).getCenter(new T.Vector3()),camera=new T.PerspectiveCamera(40,1,.001,10)
 camera.position.copy(center).add(new T.Vector3(0,.08,.12));camera.lookAt(center)
 const targets=[...x.models.staticTargets,...tubes.map(o=>({entityId:o.userData.entityId,object:o}))]
 assert.equal(pickSceneEntity(camera,{x:0,y:0},targets),t.userData.entityId)
 for(const [role,volume]of [['buffer',10],['quercetin',10],['sucrose',20],['udp',5],['ugt',5]]){
  const action=createAdditionPresets(store.getSnapshot(),{runId:run.id,groupId:run.groupIds[0]},'sop-R1_standard-'+role,'ice-dose-'+ ++serial).find(p=>p.volumeUl===volume).action
  assert.ok(action);assert.equal(store.dispatch(action).accepted,true)
 }
 const snapshot=store.getSnapshot(),stock=snapshot.reagentLots.find(l=>l.id==='sop-R1_standard-ugt')
 assert.equal(stock.availableVolumeUl,9999995)
 assert.equal(snapshot.containers.find(c=>c.groupId===run.groupIds[1]).nominalVolumeUl.value,0)
 x.adapter.syncPracticalObjects(view(store,run));assert.equal(x.models.assemblies.common.ice.children.filter(o=>o.userData.presentation==='enzyme_tube').length,2)
 x.close()
})
test('route switches replace ice-box contents and never retain tubes from the previous run',()=>{
 const store=createLabStore(),x=setup(),runs=modes.map(mode=>enroll(store,mode))
 for(let cycle=0;cycle<3;cycle++)for(const run of runs){
  const before=store.getSnapshot();x.adapter.showMode(run.routeMode);x.adapter.syncPracticalObjects(view(store,run))
  const tubes=x.models.assemblies.common.ice.children.filter(o=>o.userData.presentation==='enzyme_tube')
  assert.equal(tubes.length,run.routeMode.startsWith('R1_')?2:run.routeMode==='R2_hydrolysis'?1:0)
  assert.ok(tubes.every(t=>t.userData.lotId.startsWith('sop-'+run.routeMode+'-')))
  assert.deepEqual(store.getSnapshot(),before)
 }
 x.close();assert.equal(x.scene.children.length,0)
})
test('R1 DMSO is supplied by its substrate carrier; R2 keeps the separate DMSO reagent and phases follow the paper',()=>{
 const store=createLabStore(),x=setup()
 for(const mode of modes){
  const run=enroll(store,mode),lots=presentedReagentLots(store.getSnapshot(),run.id)
  assert.equal(lots.some(l=>l.id==='sop-'+mode+'-dmso'),mode==='R2_hydrolysis')
  x.adapter.showMode(mode)
  assert.equal(x.models.assemblies.analysis.bottles.length,2)
  const labels=x.models.assemblies.analysis.bottles.map(b=>b.userData.label)
  assert.match(labels.join(' '),mode.startsWith('R1_')?/甲醇.*蒸馏水/:mode==='R2_hydrolysis'?/TFA.*乙腈/:/硼酸.*乙腈/)
 }
 x.close()
})
test('main operation footprints and distant stations do not collide',()=>{
 const x=setup(),m=x.models
 const bb=o=>{o.updateWorldMatrix(true,true);return new T.Box3().setFromObject(o)}
 const separate=(a,b)=>{const u=bb(a),v=bb(b);assert.ok(u.max.x<v.min.x||v.max.x<u.min.x||u.max.z<v.min.z||v.max.z<u.min.z,a.name+' overlaps '+b.name)}
 const c=m.assemblies.common
 separate(c.ice,c.pipette);separate(c.ice,c.tips);separate(c.pipette,c.tips)
 separate(m.assemblies.r1.mixer.root,c.ice)
 separate(m.assemblies.r2.heaterBlock,m.assemblies.analysis.prep)
 separate(m.assemblies.r2.filter,m.assemblies.analysis.prep)
 separate(m.assemblies.analysis.hplc,m.assemblies.fermenter.root)
 separate(m.assemblies.shake.cleanBench,c.bench)
 x.close()
})
