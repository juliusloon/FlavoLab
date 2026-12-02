import {pickSceneEntity} from '../src/interaction/scenePicking.ts'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createLabStore} from '../src/lab/store.ts'
import {createLabModels} from '../src/scene/labModels.ts'
import {createPracticalScene} from '../src/interaction/practicalScene.ts'
import {createProfileLiquid} from '../src/scene/liquidMesh.ts'
import {createLiquidTween} from '../src/scene/liquidTween.ts'
import {createSampleModels} from '../src/interaction/sampleModels.ts'
import {visualFill} from '../src/scene/visualFill.ts'
import {liquidBinding,getLiquidDiagnostics,liquidFocusBounds,beginLiquidCutaway} from '../src/scene/liquidDiagnostics.ts'
import {volumeFractionAtHeight} from '../src/scene/vesselGeometry.ts'
let serial=0
function fixture(mode='R1_standard'){
 const store=createLabStore(),run=store.createRun(mode,'teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]}
 const send=(type,payload)=>store.dispatch({id:'visibility-'+ ++serial,type,payload,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision})
 assert.equal(send('sop.enroll',{version:1}).accepted,true);assert.equal(send('run.transition',{nextPhase:'assembling'}).accepted,true)
 const scene=new T.Scene(),models=createLabModels(scene),camera=new T.PerspectiveCamera(45,1.6,.025,100)
 models.layout.applyMode(mode)
 const practical=createPracticalScene({scene,camera,staticTargets:models.staticTargets,liquids:models.liquids,assets:models.assets,devices:models.devices})
 const c=()=>store.getSnapshot().containers.find(c=>c.runId===run.id&&c.groupId===ctx.groupId)
 const view=()=>({contextKey:run.id+'|'+ctx.groupId,mode,bottles:[],liquidFraction:visualFill(c(),'assembling'),liquidBinding:liquidBinding(c())})
 const sync=()=>practical.sync(view())
 const add=volume=>{const s=store.getSnapshot(),container=c(),lot=s.reagentLots.find(l=>l.id==='sop-'+mode+'-'+(mode.startsWith('R3_')?'medium':'buffer'));return send('ledger.add',{containerId:container.id,lotId:lot.id,volumeUl:volume,expectedLedgerRevision:container.revision,expectedStockVolumeUl:lot.availableVolumeUl})}
 const dispose=()=>{practical.dispose();models.dispose()}
 return{store,run,ctx,scene,models,camera,practical,c,view,sync,add,dispose}
}
test('visualFill distinguishes empty, unknown and invalid rather than reconstructing historical inputs',()=>{
 const f=fixture(),c=structuredClone(f.c())
 assert.equal(visualFill(c,'assembling'),0)
 c.nominalVolumeUl.value=null;c.nominalVolumeUl.status='missing';c.transfers=[{direction:'input',volumeUl:100}]
 for(const phase of['draft','assembling','configuring','ready','running','finished'])assert.equal(visualFill(c,phase),null)
 for(const value of[-1,Infinity,NaN,c.capacityUl+1]){c.nominalVolumeUl={...c.nominalVolumeUl,value,status:'known'};assert.equal(visualFill(c,'assembling'),null)}
 f.dispose()
})
test('accepted ledger volume reaches one original reactor liquid with coherent 200-uL R1 binding',()=>{
 const f=fixture();f.sync();assert.equal(f.add(10).accepted,true);f.sync();f.practical.update(.1)
 const body=f.models.assemblies.r1.tube.group.getObjectByName('practical_liquid')
 assert.ok(body.userData.displayFraction>0&&body.userData.displayFraction<.05)
 for(let i=0;i<5;i++)f.practical.update(.1)
 const d=getLiquidDiagnostics(f.c().id,f.store.getSnapshot())
 assert.equal(d.capacity,200);assert.equal(d.volume,10);assert.equal(d.fraction,.05);assert.equal(d.displayedFraction,.05)
 assert.equal(d.modelCapacityUl,200);assert.doesNotMatch(d.modelFormat,/1\.5/);assert.equal(d.materialMode,'teaching_clarity')
 assert.equal(d.visibility.drawEligible,true);assert.ok(Math.abs(d.clippingPlane.distanceToSurface)<1e-10)
 assert.equal(f.models.assemblies.r1.tube.group.getObjectsByProperty('name','practical_liquid').length,1)
 f.dispose()
})
test('R1/R2/flask/fermenter shell quality never substitutes away the readable core wall',()=>{
 const f=fixture()
 for(const vessel of[f.models.assemblies.r1.tube,f.models.assemblies.r2.tube,f.models.assemblies.shake.flask,f.models.assemblies.fermenter.tank]){
  for(const quality of[true,false,true,false]){vessel.setQuality(quality);assert.equal(vessel.near.visible,true);assert.equal(vessel.far.visible,false)}
  assert.equal(vessel.group.userData.materialMode,'teaching_clarity');assert.equal(vessel.near.material.transmission,undefined);assert.equal(vessel.near.material.depthWrite,false)
 }
 f.dispose()
})
test('all five route capacities come from the current SOP ledger, not a stale model label',()=>{
 for(const mode of['R1_standard','R1_fed_batch','R2_hydrolysis','R3_shake_flask','R3_fermenter']){
  const f=fixture(mode);f.sync();const d=getLiquidDiagnostics(f.c().id,f.store.getSnapshot())
  assert.equal(d.volume,0);assert.equal(d.state,'empty');assert.equal(d.displayedFraction,0)
  assert.equal(d.modelCapacityUl,f.c().capacityUl);assert.equal(d.capacity,f.c().capacityUl)
  assert.equal(d.visibility.mesh,false);assert.equal(d.visibility.surface,false)
  f.dispose()
 }
})
test('retargeting a running Tween is continuous, including withdrawal, and unknown-to-known never starts at fake zero',()=>{
 const t=createLiquidTween();t.setTarget(0,true);t.setTarget(.2);t.update(.1);const intermediate=t.getSnapshot().fraction
 t.setTarget(.5);assert.equal(t.getSnapshot().fraction,intermediate)
 let previous=intermediate
 for(let i=0;i<5;i++){t.update(.1);assert.ok(t.getSnapshot().fraction>=previous);previous=t.getSnapshot().fraction}
 assert.equal(previous,.5);t.setTarget(.1)
 for(let i=0;i<5;i++){t.update(.1);assert.ok(t.getSnapshot().fraction<=previous);previous=t.getSnapshot().fraction}
 assert.ok(Math.abs(previous-.1)<1e-10);t.setTarget(null);assert.equal(t.getSnapshot().known,false)
 t.setTarget(.35);assert.equal(t.getSnapshot().fraction,.35);t.dispose()
})
test('world clipping refreshes after late hierarchy transforms, without moving the liquid bottom',()=>{
 const liquid=createProfileLiquid({profile:[{radius:0,y:0},{radius:.006,y:.014},{radius:.006,y:.045}]}),root=new T.Group(),outer=new T.Group()
 outer.add(root);root.add(liquid.anchor);liquid.setFraction(.05)
 const base=liquid.anchor.position.clone(),geometry=liquid.body.geometry
 outer.position.set(1,2,3);outer.rotation.set(.3,.1,-.2);outer.scale.set(1.2,.8,1.1);root.position.y=.2
 liquid.body.onBeforeRender()
 const level=liquid.getSnapshot(),world=liquid.anchor.localToWorld(new T.Vector3(0,level.height,0))
 assert.ok(Math.abs(liquid.body.material.clippingPlanes[0].distanceToPoint(world))<1e-10)
 assert.deepEqual(liquid.anchor.position,base);assert.equal(liquid.body.geometry,geometry)
 assert.ok(Math.abs(volumeFractionAtHeight(liquid.table,level.height)-.05)<1e-7)
 liquid.dispose()
})
test('volume body, meniscus and rim are present without emissive or nested transmission tricks',()=>{
 const l=createProfileLiquid({profile:[{radius:0,y:0},{radius:.01,y:.03},{radius:.01,y:.08}]});l.setFraction(.5)
 assert.equal(l.body.visible,true);assert.equal(l.surface.visible,true);assert.equal(l.body.material.transmission,0);assert.equal(l.body.material.emissive.getHex(),0)
 assert.equal(l.body.material.depthWrite,true);assert.equal(l.body.material.depthTest,true)
 const y=l.surface.geometry.attributes.position
 assert.ok(Array.from({length:y.count},(_,i)=>y.getY(i)).some(v=>v<-.001))
 l.setFraction(0);assert.equal(l.body.visible,false);assert.equal(l.anchor.userData.volumeState,'empty')
 l.setFraction(null);assert.equal(l.anchor.userData.volumeState,'unknown');assert.equal(l.body.userData.displayFraction,null)
 l.dispose()
})
test('switching groups keeps the actual balances and removes old group bindings from the shared vessel',()=>{
 const f=fixture();f.sync();assert.equal(f.add(10).accepted,true);f.sync();for(let i=0;i<5;i++)f.practical.update(.1)
 const id=f.c().id,before=f.store.getSnapshot();f.ctx.groupId=f.run.groupIds[1];f.sync()
 const other=getLiquidDiagnostics(f.c().id,f.store.getSnapshot());assert.equal(other.volume,0);assert.equal(other.displayedFraction,0)
 assert.equal(getLiquidDiagnostics(id,f.store.getSnapshot()).rendered,false)
 f.ctx.groupId=f.run.groupIds[0];f.sync();assert.equal(getLiquidDiagnostics(id,f.store.getSnapshot()).displayedFraction,.05)
 assert.deepEqual(f.store.getSnapshot(),before);f.dispose()
})
test('liquid inspection uses stable 0-to-100-uL framing and cannot fabricate any business fact',()=>{
 const f=fixture();f.sync();const before=f.store.getSnapshot(),empty=liquidFocusBounds(f.c().id)
 assert.ok(empty&&!empty.isEmpty());assert.equal(f.add(10).accepted,true);f.sync();for(let i=0;i<5;i++)f.practical.update(.1)
 assert.deepEqual(liquidFocusBounds(f.c().id),empty)
 assert.equal(before.containers[0].nominalVolumeUl.value,0)
 const after=f.store.getSnapshot();for(let i=0;i<10;i++)liquidFocusBounds(f.c().id)
 assert.deepEqual(f.store.getSnapshot(),after);f.dispose()
})
test('sample volume changes use the same single liquid and interpolate up and down',()=>{
 const scene=new T.Scene(),f=fixture(),rack=new T.Group();scene.add(rack)
 const samples=createSampleModels({scene,assets:f.models.assets,objectFor:()=>rack}),sample={id:'explicit-visual-fixture',label:'样品 01',status:'collected',location:'sample_rack',fraction:.2,quenchElapsedMs:0,quenchDurationMs:null,nextStep:null,binding:{containerId:'sample-fixture-ledger',runId:'fixture',groupId:'fixture',capacityUl:500,volumeUl:100,volumeStatus:'known'}}
 const view={contextKey:'fixture',enabled:true,samples:[sample]}
 samples.sync(view);const liquid=samples.liquid(sample.id);assert.equal(liquid.getSnapshot().fraction,.2)
 sample.fraction=1;sample.binding.volumeUl=500;samples.sync(view);samples.update(.1)
 assert.ok(liquid.getSnapshot().fraction>.2&&liquid.getSnapshot().fraction<1)
 for(let i=0;i<5;i++)samples.update(.1);assert.equal(liquid.getSnapshot().fraction,1)
 sample.fraction=.4;sample.binding.volumeUl=200;samples.sync(view);samples.update(.1)
 assert.ok(liquid.getSnapshot().fraction>.4&&liquid.getSnapshot().fraction<1)
 for(let i=0;i<5;i++)samples.update(.1);assert.equal(liquid.getSnapshot().fraction,.4)
 assert.equal(samples.get(sample.id).getObjectsByProperty('name','practical_liquid').length,1)
 samples.dispose();f.dispose()
})
test('developer diagnostics are detached, frozen and cleaned on disposal',()=>{
 const f=fixture();f.sync();const before=f.store.getSnapshot(),d=getLiquidDiagnostics(f.c().id,before)
 assert.equal(Object.isFrozen(d),true);assert.equal(Object.isFrozen(d.binding),true)
 assert.throws(()=>{d.binding.volumeUl=999});assert.doesNotThrow(()=>JSON.stringify(d));assert.deepEqual(f.store.getSnapshot(),before)
 const id=f.c().id;f.dispose();assert.equal(getLiquidDiagnostics(id,before).rendered,false)
})
test('fermenter lower flange cannot hide the glass cavity bottom',()=>{
 const f=fixture(),root=f.models.assemblies.fermenter.root
 root.updateWorldMatrix(true,true)
 const flange=new T.Box3().setFromObject(root.getObjectByName('R3_flange_0')),tank=f.models.assemblies.fermenter.tank.group
 assert.ok(flange.max.y<=tank.getWorldPosition(new T.Vector3()).y+1e-8)
 const shaft=new T.Box3().setFromObject(root.getObjectByName('R3_impeller_shaft'));assert.ok(shaft.min.y>tank.getWorldPosition(new T.Vector3()).y)
 f.dispose()
})

test('sample-holder cutaway is explicit, private, reversible and never cuts or duplicates the liquid',()=>{
 const f=fixture(),holder=new T.Group(),material=new T.MeshStandardMaterial(),part=new T.Mesh(new T.BoxGeometry(.2,.01,.2),material)
 holder.add(part);f.scene.add(holder)
 const samples=createSampleModels({scene:f.scene,assets:f.models.assets,objectFor:()=>holder})
 const sample={id:'cutaway-fixture',label:'样品',status:'collected',location:'sample_rack',fraction:.02,binding:{containerId:'cutaway-ledger',runId:'fixture',groupId:'fixture',capacityUl:500,volumeUl:10,volumeStatus:'known'}}
 samples.sync({contextKey:'fixture',enabled:true,samples:[sample]})
 const liquid=samples.liquid(sample.id),before=liquid.getSnapshot(),storeBefore=f.store.getSnapshot()
 const section=beginLiquidCutaway('cutaway-ledger');assert.equal(section.sectioned,true)
 assert.notEqual(part.material,material);assert.equal(material.clippingPlanes,null);assert.equal(part.material.clippingPlanes.length,1)
 assert.deepEqual(liquid.getSnapshot(),before);assert.equal(liquid.body.material.clippingPlanes.length,1)
 assert.deepEqual(f.store.getSnapshot(),storeBefore)
 section.restore();section.restore();assert.equal(part.material,material)
 samples.dispose();f.dispose();material.dispose();part.geometry.dispose()
})

test('clipped holder geometry cannot intercept picking of the revealed sample',()=>{
 const camera=new T.PerspectiveCamera(45,1,.01,10);camera.position.set(0,0,2);camera.lookAt(0,0,0)
 const material=new T.MeshStandardMaterial({clippingPlanes:[new T.Plane(new T.Vector3(0,0,-1),0)]})
 const holder=new T.Mesh(new T.PlaneGeometry(1,1),material);holder.position.z=.2
 const sample=new T.Mesh(new T.SphereGeometry(.1,12,8),new T.MeshStandardMaterial());sample.position.z=-.1
 const targets=[{entityId:'rack',object:holder},{entityId:'sample',object:sample}]
 assert.equal(pickSceneEntity(camera,{x:0,y:0},targets),'sample')
 material.clippingPlanes=null;assert.equal(pickSceneEntity(camera,{x:0,y:0},targets),'rack')
 holder.geometry.dispose();material.dispose();sample.geometry.dispose();sample.material.dispose()
})
