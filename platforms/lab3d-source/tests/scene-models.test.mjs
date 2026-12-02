import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { bezierProfile, vesselProfile, latheFromProfile, createVolumeTable, heightForVolumeFraction, volumeFractionAtHeight } from '../src/scene/vesselGeometry.ts'
import { createRenderAssets, createVessel } from '../src/scene/renderAssets.ts'
import { createProfileLiquid } from '../src/scene/liquidMesh.ts'
import { createLiquidTween } from '../src/scene/liquidTween.ts'
import { createInstrumentFeedback } from '../src/scene/instrumentMotion.ts'
import { createHoverFeedback } from '../src/scene/hoverFeedback.ts'
import { createLabModels } from '../src/scene/labModels.ts'
import { deriveDeviceState } from '../src/scene/sceneViewState.ts'
import { createPracticalScene } from '../src/interaction/practicalScene.ts'
import { createLabStore } from '../src/lab/store.ts'
import { createAdditionPresets } from '../src/interaction/presets.ts'
const close=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`)

test('Bezier vessel profiles stay monotonic and finite; necks and conical bottoms are geometric',()=>{
 for(const kind of ['bottle','tube','flask','fermenter']){
  const p=vesselProfile(kind,.1,.5),g=latheFromProfile(p)
  assert.equal(g.type,'LatheGeometry');assert.equal(g.parameters.segments,64)
  assert.ok(p.length>30)
  p.forEach((v,i)=>{assert.ok(v.radius>=0&&Number.isFinite(v.radius));if(i)assert.ok(v.y>p[i-1].y)})
  assert.ok([...g.attributes.position.array,...g.attributes.normal.array].every(Number.isFinite))
  if(kind==='bottle')assert.ok(p.at(-1).radius<Math.max(...p.map(p=>p.radius))*.85)
  if(kind==='flask')assert.ok(p.at(-1).radius<Math.max(...p.map(p=>p.radius))*.6)
  if(kind==='tube')assert.ok(p[0].radius<p.at(-1).radius*.05)
  g.dispose()
 }
 assert.throws(()=>bezierProfile([{radius:1,y:0},{radius:1,y:0}]))
})
test('volume inversion is nonlinear for a cone and agrees with exact cylinder arithmetic',()=>{
 const cone=createVolumeTable([{radius:0,y:0},{radius:1,y:1}])
 close(cone.volume,Math.PI/3)
 close(heightForVolumeFraction(cone,.125),.5)
 const cylinder=createVolumeTable([{radius:1,y:0},{radius:1,y:1}])
 close(heightForVolumeFraction(cylinder,.125),.125)
 for(const kind of ['bottle','tube','flask','fermenter']){
  const table=createVolumeTable(vesselProfile(kind,.03,.12))
  for(const f of [0,.0001,.01,.1,.33,.7,.99,1])close(volumeFractionAtHeight(table,heightForVolumeFraction(table,f)),f)
 }
 assert.throws(()=>heightForVolumeFraction(cone,NaN))
 assert.throws(()=>createVolumeTable([{radius:0,y:0},{radius:0,y:1}]))
})
test('all core shells are 64-segment physical glass; shared resources and background quality are explicit',()=>{
 const assets=createRenderAssets(),a=createVessel(assets,{name:'a',kind:'bottle',radius:.03,height:.12,label:{title:'槲皮素母液'}})
 const before=assets.stats(),b=createVessel(assets,{name:'b',kind:'bottle',radius:.03,height:.12,label:{title:'槲皮素母液'}})
 assert.deepEqual(assets.stats(),before);assert.equal(a.near.geometry,b.near.geometry)
 assert.equal(a.near.geometry.parameters.segments,64)
 assert.ok(a.near.material instanceof THREE.MeshPhysicalMaterial)
 for(const [key,value]of Object.entries({transmission:1,opacity:1,roughness:.1,ior:1.5}))assert.equal(a.near.material[key],value)
 assert.equal(assets.metal().metalness,.6)
 a.setQuality(false);assert.equal(a.near.visible,false);assert.equal(a.far.visible,true)
 assert.ok(a.far.material instanceof THREE.MeshStandardMaterial);assert.equal(a.far.material instanceof THREE.MeshPhysicalMaterial,false)
 let count=0;a.near.geometry.addEventListener('dispose',()=>count++)
 assets.dispose();assets.dispose();assert.equal(count,1)
 assert.throws(()=>assets.glass())
})
test('clipped liquid has a fixed bottom, volume-derived surface and correct transformed clip plane',()=>{
 const profile=vesselProfile('tube',.013,.067),liquid=createProfileLiquid({profile,bottomY:.004})
 const root=new THREE.Group();root.position.set(1,2,3);root.rotation.z=.12;root.add(liquid.anchor)
 const original=liquid.body.geometry.attributes.position.array.slice(),bottom=liquid.anchor.position.clone()
 let previous=0
 for(const fraction of [.001,.05,.25,.5,1]){
  liquid.setFraction(fraction);const s=liquid.getSnapshot()
  assert.deepEqual(liquid.anchor.position,bottom);assert.deepEqual(liquid.body.position,new THREE.Vector3())
  assert.deepEqual(liquid.body.scale,new THREE.Vector3(1,1,1));assert.ok(s.height>=previous);previous=s.height
  close(volumeFractionAtHeight(liquid.table,s.height),fraction)
  const world=liquid.anchor.localToWorld(new THREE.Vector3(0,s.height,0))
  close(liquid.body.material.clippingPlanes[0].distanceToPoint(world),0)
  const below=liquid.anchor.localToWorld(new THREE.Vector3(0,s.height-.0001,0))
  assert.ok(liquid.body.material.clippingPlanes[0].distanceToPoint(below)>0)
 }
 assert.deepEqual(liquid.body.geometry.attributes.position.array,original)
 liquid.setFraction(null);assert.equal(liquid.body.visible,false);assert.equal(liquid.surface.visible,false);assert.equal(liquid.getSnapshot().fraction,null)
 liquid.dispose()
})
test('private Tween animation reaches committed targets, handles interruption and hides unknown values',()=>{
 const t=createLiquidTween(400);t.setTarget(0,true);t.setTarget(.8)
 t.update(.1);assert.ok(t.getSnapshot().fraction>0&&t.getSnapshot().fraction<.8)
 const old=t.getSnapshot().fraction;t.setTarget(.3)
 close(t.getSnapshot().fraction,old)
 for(let i=0;i<4;i++)t.update(.1)
 close(t.getSnapshot().fraction,.3);assert.equal(t.getSnapshot().playing,false)
 t.setTarget(.9);t.update(.1);t.setTarget(0,true);close(t.getSnapshot().fraction,0)
 t.setTarget(null);assert.equal(t.getSnapshot().known,false);assert.equal(t.getSnapshot().playing,false)
 t.setTarget(.5);close(t.getSnapshot().fraction,.5)
 const before=t.getSnapshot();t.update(NaN);t.update(-1);assert.deepEqual(t.getSnapshot(),before)
 t.dispose();t.setTarget(.9);assert.equal(t.getSnapshot().fraction,.5)
})
test('1.2mm tray motion moves the mounted tube and never writes the housing transform',()=>{
 const root=new THREE.Group(),shell=new THREE.Group(),tray=new THREE.Group(),tube=new THREE.Group()
 root.add(shell,tray,tube);shell.position.set(.2,.3,.4);tray.position.set(0,.12,0);tube.position.set(.1,.01,.2)
 root.updateMatrixWorld(true);const housing=shell.matrixWorld.clone(),home=tube.position.clone(),rest=tray.position.clone()
 const m=createInstrumentFeedback({shell,tray,vessel:tube,mount:new THREE.Vector3(0,.007,0)})
 m.setState({placed:true,running:true,setpointC:35});assert.equal(tube.parent,tray)
 const p=tube.getWorldPosition(new THREE.Vector3());m.update(.03);root.updateMatrixWorld(true)
 assert.deepEqual(shell.matrixWorld,housing);close(Math.hypot(tray.position.x-rest.x,tray.position.z-rest.z),.0012,1e-10)
 assert.ok(tube.getWorldPosition(new THREE.Vector3()).distanceTo(p)>0)
 m.setState({placed:true,running:false,setpointC:35});assert.deepEqual(tray.position,rest)
 m.setState({placed:false,running:true,setpointC:null});m.update(.1)
 assert.equal(tube.parent,root);assert.deepEqual(tube.position,home);assert.deepEqual(tray.position,rest)
 m.setState({placed:true,running:true,setpointC:35});m.dispose();assert.equal(tube.parent,root);assert.deepEqual(tube.position,home)
})
test('hover creates local emissive feedback and restores pooled materials without brightening neighbours',()=>{
 const material=new THREE.MeshPhysicalMaterial({transmission:1}),geometry=new THREE.BoxGeometry()
 const a=new THREE.Mesh(geometry,material),b=new THREE.Mesh(geometry,material),root=new THREE.Group();root.add(a)
 const hover=createHoverFeedback(),before=material.emissive.clone()
 hover.set(root);const clone=a.material
 assert.notEqual(clone,material);assert.equal(b.material,material);assert.deepEqual(material.emissive,before);assert.ok(clone.emissive.g>before.g)
 hover.set(root);assert.equal(a.material,clone)
 let released=0;clone.addEventListener('dispose',()=>released++)
 hover.set(null);assert.equal(a.material,material);assert.equal(released,1)
 hover.dispose();material.dispose();geometry.dispose()
})
test('model registry retains route names, independent analysis, detailed instruments and bounded physical glass',()=>{
 const scene=new THREE.Scene(),models=createLabModels(scene)
 for(const name of ['R1_standard_tube','R1_incubator_shell','R1_incubator_tray','R1_incubator_bored_plate','R2_heater_block','R2_quench_bores','R3_flask','R3_pH_probe','R3_DO_probe','sample_preparation_station','HPLC_machine'])assert.ok(scene.getObjectByName(name),name)
 assert.equal(models.analysisGroup.parent,scene)
 const camera=new THREE.PerspectiveCamera();camera.position.set(0,1,1);models.updateQuality(camera)
 let physical=0,triangles=0
 scene.traverse(o=>{
  if(o.userData.modelRole==='procedural_vessel')assert.equal(o.userData.radialSegments,64)
  if(o instanceof THREE.Mesh&&o.visible&&o.material instanceof THREE.MeshPhysicalMaterial)physical++
  if(o instanceof THREE.Mesh)triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o instanceof THREE.InstancedMesh?o.count:1)
 })
 assert.ok(physical<=4)
 const stats=models.assets.stats();assert.ok(stats.geometries<210);assert.ok(stats.materials<140) // Six requested equipment modules, still bounded and pooled.
 console.log(JSON.stringify({modelBudget:{...stats,trianglesAllRoutes:triangles,physicalStatic:physical}}))
 models.dispose();assert.equal(scene.children.length,0);assert.deepEqual(models.assets.stats(),{geometries:0,materials:0,textures:0})
})
test('accepted conditions alone drive device placement; resets, group switches and rejected operations cannot forge it',()=>{
 const store=createLabStore(),run=store.createRun('R1_standard','teaching_fixture'),context={runId:run.id,groupId:run.groupIds[0]}
 const original=store.getSnapshot();assert.deepEqual(deriveDeviceState(original,context),{placed:false,running:false,setpointC:null})
 const op={action:{id:'conditions',runId:run.id,type:'sop.conditions',expectedRevision:0,payload:{groupId:context.groupId,equipmentPlaced:true,temperatureC:35}},result:{accepted:true,issues:[],resultingRevision:1}}
 const s=structuredClone(original);s.operationHistory.push({...op,result:{...op.result,accepted:false}})
 assert.equal(deriveDeviceState(s,context).placed,false)
 s.operationHistory.push(op);assert.deepEqual(deriveDeviceState(s,context),{placed:true,running:false,setpointC:35})
 assert.equal(deriveDeviceState(s,{...context,groupId:run.groupIds[1]}).placed,false)
 s.runs.find(r=>r.id===run.id).phase='running';s.clocks.find(c=>c.runId===run.id).status='running'
 assert.equal(deriveDeviceState(s,context).running,true)
 s.clocks.find(c=>c.runId===run.id).status='waiting_action';assert.equal(deriveDeviceState(s,context).running,false)
 s.operationHistory.push({...op,action:{...op.action,type:'run.reset',payload:{}}})
 assert.deepEqual(deriveDeviceState(s,context),{placed:false,running:false,setpointC:null})
 assert.deepEqual(store.getSnapshot(),original)
})
test('model, Tween and tray feedback follow one Store; failed dose and view switches preserve balances',()=>{
 const store=createLabStore(),run=store.createRun('R1_standard','teaching_fixture')
 let id=0
 const send=(type,payload)=>store.dispatch({id:'render-integration-'+ ++id,runId:run.id,type,payload,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision})
 assert.equal(send('sop.enroll',{version:1}).accepted,true);assert.equal(send('run.transition',{nextPhase:'assembling'}).accepted,true)
 const context={runId:run.id,groupId:run.groupIds[0]},scene=new THREE.Scene(),models=createLabModels(scene),camera=new THREE.PerspectiveCamera()
 const practical=createPracticalScene({scene,camera,staticTargets:models.staticTargets,liquids:models.liquids,assets:models.assets,devices:models.devices})
 const view=()=>{const s=store.getSnapshot(),c=s.containers.find(c=>c.groupId===context.groupId);return{contextKey:context.runId+'|'+context.groupId,mode:'R1_standard',bottles:[],liquidFraction:c.nominalVolumeUl.value/c.capacityUl,deviceState:deriveDeviceState(s,context)}}
 practical.sync(view());const action=createAdditionPresets(store.getSnapshot(),context,'sop-R1_standard-buffer','render-dose').find(p=>p.volumeUl===10).action
 assert.equal(store.dispatch(action).accepted,true);practical.sync(view());practical.update(.1)
 const liquid=models.liquids.get('R1_standard').object.getObjectByName('practical_liquid')
 assert.ok(liquid.userData.displayFraction>0&&liquid.userData.displayFraction<.05)
 const before=store.getSnapshot(),c=before.containers.find(c=>c.groupId===context.groupId)
 assert.equal(send('ledger.add',{containerId:c.id,lotId:'sop-R1_standard-buffer',volumeUl:9999,expectedLedgerRevision:c.revision,expectedStockVolumeUl:before.reagentLots.find(l=>l.id==='sop-R1_standard-buffer').availableVolumeUl}).accepted,false)
 assert.deepEqual(store.getSnapshot(),before)
 practical.sync(view());for(let i=0;i<6;i++)practical.update(.1);close(liquid.userData.displayFraction,.05)
 practical.sync({...view(),contextKey:run.id+'|control',liquidFraction:0});assert.equal(liquid.visible,false)
 practical.sync(view());close(liquid.userData.displayFraction,.05)
 assert.deepEqual(store.getSnapshot(),before)
 practical.dispose();models.dispose()
})

test('clearing hover preserves a newly committed device indicator material',()=>{
 const old=new THREE.MeshStandardMaterial(),updated=new THREE.MeshStandardMaterial({color:0x86d3b3})
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(),old),hover=createHoverFeedback()
 hover.set(mesh);const feedback=mesh.material
 let disposed=0;feedback.addEventListener('dispose',()=>disposed++)
 mesh.material=updated
 hover.clear();assert.equal(mesh.material,updated);assert.equal(disposed,1)
 old.dispose();updated.dispose();mesh.geometry.dispose()
})
