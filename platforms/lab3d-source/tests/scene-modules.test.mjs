import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as THREE from 'three'
import {createLabModels} from '../src/scene/labModels.ts'
import {createPracticalScene} from '../src/interaction/practicalScene.ts'
import {createLabStore} from '../src/lab/store.ts'
const close=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`)
const paths=['R1_standard','R1_fed_batch','R2_hydrolysis','R3_shake_flask','R3_fermenter']
function setup(){const scene=new THREE.Scene(),models=createLabModels(scene);return{scene,models}}
function localBounds(root){
 const copy=root.clone(true);copy.position.set(0,0,0);copy.quaternion.identity();copy.scale.set(1,1,1);copy.updateMatrixWorld(true)
 return new THREE.Box3().setFromObject(copy)
}
function holes(object){return object.geometry.parameters.shapes.holes.length}

test('six model modules preserve equipment identifiers and base-plane origins with interaction metadata',()=>{
 const {scene,models:m}=setup(),a=m.assemblies
 const devices=[a.common.bench,a.common.sampleRack,a.common.ice,a.common.pipette,a.common.tips,
  a.r1.tube.group,a.r1.mixer.root,a.r2.waterBath,a.r2.tube.group,a.r2.heaterBlock,a.r2.filter,
  a.shake.flask.group,a.shake.shaker.root,a.shake.cleanBench,
  a.fermenter.root,a.fermenter.tank.group,a.fermenter.motor,a.fermenter.control,a.fermenter.feedShelf,a.analysis.hplc,a.analysis.vials,a.analysis.prep]
 for(const device of devices){
  assert.equal(device.userData.origin,'bottom-center',device.name)
  assert.equal(device.userData.modelId,device.name);assert.equal(device.userData.sourceKind,'teaching_fixture')
  const bb=localBounds(device);assert.ok(Math.abs(bb.min.y)<1e-6,device.name+' bottom '+bb.min.y)
  assert.ok([bb.min.x,bb.min.y,bb.min.z,bb.max.x,bb.max.y,bb.max.z].every(Number.isFinite))
 }
 assert.equal(m.groups.r1.name,'R1_equipment');assert.equal(m.groups.fermenter.name,'R3_fermenter_group')
 assert.equal(m.analysisGroup.parent,scene)
 m.dispose()
})
test('common consumables retain bored ice rack and tips without duplicate enzyme tubes or unused devices',()=>{
 const {scene,models:m}=setup()
 assert.equal(holes(scene.getObjectByName('ice_box_wells')),6)
 assert.equal(holes(scene.getObjectByName('R1_incubator_bored_plate')),7)
 assert.equal(scene.getObjectByName('tips_0').count,12);assert.equal(scene.getObjectByName('tips_1').count,12)
 assert.notEqual(scene.getObjectByName('tips_0').material,scene.getObjectByName('tips_1').material)
 assert.ok(scene.getObjectByName('pipette_thumb_button_0'));assert.ok(scene.getObjectByName('pipette_tip_ejector_0'))
 assert.equal(m.assemblies.common.ice.userData.businessBinding,'current_route_reagent_lots')
 for(const name of ['ice_enzyme_tube_0','bench_centrifuge','vortex_mixer','TLC_development_chamber','R3_spectrophotometer'])assert.equal(scene.getObjectByName(name),undefined)
 m.dispose()
})
test('container closures and optical materials distinguish microtube, screw glass tube and cloth-sealed flask',()=>{
 const {scene,models:m}=setup(),a=m.assemblies
 assert.equal(a.r1.tube.group.userData.reactionVolumeUl,100)
 assert.ok(scene.getObjectByName('R1_standard_tube_cap_hinge'))
 assert.equal(a.r1.tube.group.userData.materialMode,'teaching_clarity')
 assert.equal(a.r1.tube.near.material.transmission,undefined);assert.equal(a.r1.tube.near.material.roughness,.38)
 assert.equal(scene.getObjectByName('R1_standard_tube_cap'),undefined)
 assert.equal(scene.getObjectByName('R2_15ml_conical_tube_cap_shell').material.color.getHex(),0x40789e)
 assert.ok(scene.getObjectByName('R3_flask_cloth_stop'));assert.equal(scene.getObjectByName('R3_flask_cap'),undefined)
 assert.equal(m.liquids.get('R3_shake_flask').color,0xe7d596)
 scene.traverse(o=>{
  if(o.userData.modelRole==='procedural_vessel'){
   assert.equal(o.userData.radialSegments,64)
   const glass=o.getObjectByName(o.name+'_glass')
   assert.equal(glass.geometry.type,'LatheGeometry');assert.equal(glass.geometry.parameters.segments,64)
   if(o.userData.vesselKind==='bottle')assert.ok(o.getObjectByName(o.name+'_label'),o.name+' label')
  }
 })
 m.dispose()
})
test('R2 and R3 process accessories stay illustrative and do not manufacture observations or sample identities',()=>{
 const store=createLabStore(),before=store.getSnapshot(),{scene,models:m}=setup()
 assert.equal(holes(scene.getObjectByName('R2_quench_bores')),4)
 assert.ok(scene.getObjectByName('R2_bath_water').material.transparent)
 assert.equal(m.assemblies.r2.filter.userData.filterPoreUm,.45)
 assert.equal(m.assemblies.r2.filter.userData.businessBinding,'unassigned')
 assert.equal(scene.getObjectByName('TLC_silica_plate'),undefined)
 assert.ok(scene.getObjectByName('syringe_plunger'));assert.ok(scene.getObjectByName('R3_clean_bench'))
 assert.ok(m.assemblies.shake.cleanBench.userData.frontOpeningHeightM>0)
 assert.equal(scene.getObjectByName('R3_cuvette'),undefined)
 assert.deepEqual(store.getSnapshot(),before)
 m.dispose()
})
test('fermenter hardware and each feed line form matching bottle-pump-port paths',()=>{
 const {scene,models:m}=setup(),f=m.assemblies.fermenter
 for(let i=0;i<2;i++)assert.equal(scene.getObjectByName('R3_flange_bolts_'+i).count,12)
 assert.equal(scene.getObjectByName('R3_motor_cooling_fins').count,20)
 for(let i=0;i<2;i++){assert.ok(scene.getObjectByName('R3_impeller_blade_x_'+i));assert.ok(scene.getObjectByName('R3_impeller_blade_z_'+i))}
 assert.ok(scene.getObjectByName('R3_sterile_air_filter'));assert.ok(scene.getObjectByName('R3_exhaust_serpentine_coil'))
 assert.ok(scene.getObjectByName('R3_pH_probe').rotation.z!==0)
 const heights=f.feeds.map(b=>b.getObjectByName(b.name+'_glass').geometry.boundingBox.max.y)
 assert.equal(new Set(heights).size,3)
 f.root.updateWorldMatrix(true,true)
 for(let i=0;i<3;i++){
  const first=scene.getObjectByName('R3_feed_to_pump_'+i).geometry.parameters.path
  const last=scene.getObjectByName('R3_pump_to_tank_'+i).geometry.parameters.path
  const loop=scene.getObjectByName('R3_pump_tube_loop_'+i).geometry.parameters.path
  const pump=scene.getObjectByName('R3_peristaltic_pump_'+i)
  const inlet=f.root.worldToLocal(pump.localToWorld(loop.getPoint(0)))
  const outlet=f.root.worldToLocal(pump.localToWorld(loop.getPoint(1)))
  close(first.getPoint(1).distanceTo(inlet),0);close(last.getPoint(0).distanceTo(outlet),0)
  const port=scene.getObjectByName('R3_feed_port_'+i)
  close(last.getPoint(1).x,port.position.x);close(last.getPoint(1).z,port.position.z)
  close(first.getPoint(0).x,.99)
  assert.equal(first.type,'CubicBezierCurve3');assert.equal(last.type,'CubicBezierCurve3')
 }
 assert.equal(m.staticTargets.find(t=>t.entityId==='equipment'&&t.object===f.control).label,'发酵控制柜')
 m.dispose()
})
test('floor-standing HPLC uses the two literature phases rather than unused C and D reservoirs',()=>{
 const {scene,models:m}=setup(),a=m.assemblies.analysis
 a.root.updateWorldMatrix(true,true)
 close(new THREE.Box3().setFromObject(a.hplc).min.y,0)
 assert.equal(a.bottles.length,2)
 assert.ok(scene.getObjectByName('HPLC_injection_valve'));assert.ok(scene.getObjectByName('HPLC_observation_window'))
 for(let i=0;i<2;i++){
  const bottle=a.bottles[i],line=scene.getObjectByName('HPLC_PTFE_line_'+i)
  assert.ok(bottle.getObjectByName(bottle.name+'_label'));assert.ok(bottle.getObjectByName(bottle.name+'_cap'))
  assert.equal(line.geometry.type,'TubeGeometry');assert.ok(line.geometry.parameters.radius<.001)
  const capTop=bottle.localToWorld(new THREE.Vector3(0,.14*1.085,0))
  const start=line.localToWorld(line.geometry.parameters.path.getPoint(0))
  close(start.distanceTo(capTop),0)
 }
 assert.equal(a.hplc.userData.sampleBinding,'sample_id_only')
 m.dispose()
})
test('route and group visual cycles reuse pooled resources and leave business state intact',()=>{
 const store=createLabStore(),before=store.getSnapshot(),{scene,models:m}=setup(),camera=new THREE.PerspectiveCamera()
 const practical=createPracticalScene({scene,camera,staticTargets:m.staticTargets,liquids:m.liquids,assets:m.assets,devices:m.devices,rotor:m.impeller})
 const cycle=()=>{for(const mode of paths)for(const group of ['full','control']){
  m.layout.applyMode(mode)
  practical.sync({contextKey:mode+'|'+group,mode,bottles:[],liquidFraction:group==='full'?.2:0})
  practical.update(.1);m.updateQuality(camera);assert.equal(m.analysisGroup.visible,true)
 }}
 cycle();const warm=m.assets.stats()
 for(let i=0;i<10;i++)cycle()
 assert.deepEqual(m.assets.stats(),warm);assert.ok(warm.geometries<220);assert.ok(warm.materials<140)
 assert.deepEqual(store.getSnapshot(),before)
 practical.dispose();m.dispose();m.dispose();assert.equal(scene.children.length,0)
})
