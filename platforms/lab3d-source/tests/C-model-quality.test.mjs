import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createLabModels} from '../src/scene/labModels.ts'
import {modelStats} from '../src/scene/modelStats.ts'
import {createRenderAssets} from '../src/scene/renderAssets.ts'
import {createLiveScreen} from '../src/scene/liveScreen.ts'
import {createInSceneLayer} from '../src/interaction/inSceneLayer.ts'
test('C segmented pipette, clean tip sockets and rack supports remain decorative descendants of existing targets',()=>{
 const scene=new T.Scene(),m=createLabModels(scene),a=m.assemblies.common
 for(const name of ['pipette_grip_rings_0','pipette_nozzle_collar_0','pipette_display_bezel_0','tip_box_socket_plate','sample_rack_lower_bores']){
  const part=scene.getObjectByName(name);assert.ok(part,name);assert.equal(part.userData.guidanceOnly,true);assert.equal(m.staticTargets.some(t=>t.object===part),false);assert.ok(!new T.Box3().setFromObject(part).isEmpty())
 }
 assert.equal(a.tips.getObjectByName('tip_box_socket_plate').count,24)
 assert.equal(a.pipette.getObjectByName('pipette_thumb_button_0').position.y,.17)
 assert.equal(a.pipette.getObjectByName('pipette_1').position.y,.012)
 m.dispose()
})
test('C microtube has a realistic readable aspect ratio, uncalibrated ticks and the original single liquid profile',()=>{
 const m=createLabModels(new T.Scene()),tube=m.assemblies.r1.tube
 const aspect=tube.profile.at(-1).y/(Math.max(...tube.profile.map(p=>p.radius))*2)
 assert.ok(aspect>=3.3&&aspect<=4.5);assert.equal(tube.group.userData.materialMode,'teaching_clarity')
 assert.equal(tube.near.geometry.type,'LatheGeometry');assert.equal(tube.near.geometry.parameters.segments,64)
 assert.equal(m.liquids.get('R1_standard').profile,tube.profile)
 for(let i=0;i<3;i++){const tick=tube.group.getObjectByName('R1_standard_tube_illustrative_tick_'+i);assert.equal(tick.userData.guidanceOnly,true);assert.match(tick.userData.notice,/无实测刻度/)}
 m.dispose()
})
test('C physical glass retains B3 optics; background is restrained and housings are matte plastic',()=>{
 const a=createRenderAssets();for(const [key,value]of Object.entries({transmission:1,opacity:1,roughness:.1,ior:1.5}))assert.equal(a.glass()[key],value)
 assert.equal(a.backgroundGlass().opacity,.16);assert.equal(a.backgroundGlass().depthWrite,false)
 assert.equal(a.plastic().roughness,.66);assert.equal(a.plastic().metalness,0)
 const s=createLiveScreen(384,768,'light');s.update(['10 μL','待排液']);assert.equal(s.material.toneMapped,false);assert.deepEqual(s.material.userData.text,['10 μL','待排液'])
 s.dispose();a.dispose()
})
test('C pipette screen reads same volume and pending state, has no independent pick target or experiment effect',()=>{
 const scene=new T.Scene(),m=createLabModels(scene),camera=new T.PerspectiveCamera(),layer=createInSceneLayer({scene,camera,assets:m.assets,objectFor:id=>m.layout.object('R1_standard',id),targets:()=>m.staticTargets,select(){}})
 const view={contextKey:'test',enabled:true,phase:'assembling',routeMode:'R1_standard',selectedEntity:'pipette',selectedLotId:null,selectedSampleId:null,volumeUl:null,volumes:[],temperatureC:25,ph:7.5,rpm:null,pending:false,placed:false,retrievedLotIds:[],samples:[],report:'尚无数据',duePumpId:null}
 layer.sync(view);const screen=m.assemblies.common.pipette.getObjectByName('pipette_label_0')
 assert.deepEqual(screen.material.userData.text,['--','微量移液器 P20／P200（≤200 μL）','教学示意·非实测']);assert.equal(screen.userData.guidanceOnly,true)
 layer.sync({...view,volumeUl:10,pending:true});assert.deepEqual(screen.material.userData.text,['10 μL','待排液','教学示意·非实测'])
 assert.equal(m.staticTargets.some(t=>t.object===screen),false);layer.dispose();m.dispose()
})
test('C total triangles/materials stay bounded and shared assets release exactly once',()=>{
 const scene=new T.Scene(),m=createLabModels(scene),stats=modelStats(scene),a=m.assemblies.common
 assert.ok(stats.triangles<331784*1.08,JSON.stringify(stats));assert.ok(stats.materials<=120,JSON.stringify(stats))
 const geometry=a.pipette.getObjectByName('pipette_grip_rings_0').geometry,material=a.pipette.getObjectByName('pipette_display_bezel_0').material
 let g=0,mat=0;geometry.addEventListener('dispose',()=>g++);material.addEventListener('dispose',()=>mat++)
 for(const mode of ['R1_standard','R2_hydrolysis','R3_shake_flask','R3_fermenter','R1_standard'])m.layout.applyMode(mode)
 m.dispose();m.dispose();assert.equal(g,1);assert.equal(mat,1)
})
