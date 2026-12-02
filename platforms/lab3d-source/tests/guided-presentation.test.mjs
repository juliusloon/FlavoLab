import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createGuidedCamera} from '../src/scene/guidedCamera.ts'
import {createTeachingHighlight} from '../src/scene/teachingHighlight.ts'
import {createGuidedSceneAdapter} from '../src/scene/guidedScene.ts'
import {createDragGuidance} from '../src/interaction/dragGuidance.ts'
import {registerPresentationPort,getPresentationPort} from '../src/interaction/presentationPort.ts'
import {createControlSurface} from '../src/interaction/sceneControls.ts'
import {createInSceneLayer} from '../src/interaction/inSceneLayer.ts'
import {createRenderAssets} from '../src/scene/renderAssets.ts'
import {createLabStore} from '../src/lab/store.ts'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
import {studentRejection,presentedControlLabel} from '../src/ui/language.ts'
import {renderTaskCard} from '../src/ui/taskCard.ts'
import {getGuideState} from '../src/teaching/steps.ts'

const controls=()=>({target:new T.Vector3(),enableDamping:true,update(){}})
function box(name='target'){
 const object=new T.Mesh(new T.BoxGeometry(.1,.2,.1),new T.MeshStandardMaterial({color:0xffffff}))
 object.name=name;return object
}
test('camera tween is visual, lasts about 900ms, and manual pause survives later automatic steps',()=>{
 const camera=new T.PerspectiveCamera(45,1,.01,100),orbit=controls(),object=box()
 camera.position.set(2,2,3);const original=camera.position.clone(),flight=createGuidedCamera(camera,orbit)
 assert.equal(flight.fly([object],{automatic:true,reducedMotion:false}),true)
 assert.deepEqual(camera.position,original)
 flight.update(.1);assert.notDeepEqual(camera.position,original);assert.equal(flight.isFlying(),true)
 for(let i=0;i<9;i++)flight.update(.1)
 assert.equal(flight.isFlying(),false)
 flight.pause();const stopped=camera.position.clone();object.position.x=1
 assert.equal(flight.fly([object],{automatic:true,reducedMotion:false}),false)
 flight.update(.2);assert.deepEqual(camera.position,stopped)
 assert.equal(flight.fly([object],{automatic:false,reducedMotion:true}),true)
 assert.equal(flight.isFlying(),false);assert.notDeepEqual(camera.position,stopped)
 flight.dispose()
})
test('target highlighting preserves original shared materials without dimming',()=>{
 const scene=new T.Scene(),a=box('a'),b=box('b'),background=box('background')
 b.material=a.material;scene.add(a,b,background)
 const shared=a.material,highlight=createTeachingHighlight(scene),targets=[{entityId:'a',object:a},{entityId:'b',object:b}]
 highlight.update(targets,a,0,false)
 assert.equal(highlight.target(),a);assert.equal(a.material,shared);assert.equal(b.material,shared)
 assert.equal(b.material.opacity,1);assert.equal(background.material.opacity,1)
 const dim=b.material;highlight.beforeUpdate();assert.equal(b.material,shared)
 highlight.update(targets,a,.2,false);assert.equal(b.material,dim)
 highlight.update(targets,b,.4,true);assert.equal(b.material,shared);assert.equal(a.material.opacity,1)
 assert.equal(scene.children.filter(o=>o.name==='teaching_unique_highlight').length,1)
 highlight.dispose();assert.equal(a.material,shared);assert.equal(b.material,shared)
})
test('nested active enzyme is not dimmed with its non-target ice-box ancestor',()=>{
 const scene=new T.Scene(),ice=new T.Group(),enzyme=box('enzyme'),shell=box('ice-shell');ice.add(enzyme,shell);scene.add(ice)
 const material=enzyme.material,highlight=createTeachingHighlight(scene)
 highlight.update([{entityId:'ice-box',object:ice},{entityId:'enzyme',object:enzyme}],enzyme,0,true)
 assert.equal(enzyme.material,material);assert.equal(shell.material.opacity,1)
 highlight.dispose();assert.equal(shell.material.opacity,1)
})
test('scene wrapper interrupts automatic camera on wheel and unregisters its presentation listeners',()=>{
 const scene=new T.Scene(),object=box(),camera=new T.PerspectiveCamera(45,1,.01,100),canvas=new EventTarget(),orbit=controls()
 camera.position.set(2,2,3);scene.add(object)
 const remove=registerPresentationPort(scene,{objectFor:()=>object,targets:()=>[{entityId:'reaction',object}],controls:()=>[],activateControl:()=>({accepted:false,message:'no',targetId:'reaction',ruleIds:[]})})
 let disposed=0
 const base={showMode(){},resetCamera(){},highlightObject(){},dispose(){disposed++}}
 const adapter=createGuidedSceneAdapter(base,{scene,camera,controls:orbit,canvas})
 adapter.setTeachingGuide({enabled:true,stepKey:'one',targetId:'reaction',reducedMotion:false});adapter.updatePracticalVisuals(.1)
 canvas.dispatchEvent(new Event('wheel'));const stopped=camera.position.clone()
 adapter.setTeachingGuide({enabled:true,stepKey:'two',targetId:'reaction',reducedMotion:false});adapter.updatePracticalVisuals(.2)
 assert.deepEqual(camera.position,stopped)
 adapter.focusEntity('reaction');adapter.updatePracticalVisuals(.2);assert.notDeepEqual(camera.position,stopped)
 adapter.dispose();remove();assert.equal(disposed,1);assert.equal(getPresentationPort(scene),undefined)
})
test('presentation registry cleanup cannot remove a newer HMR registration',()=>{
 const scene=new T.Scene(),port={objectFor:()=>null,targets:()=>[],controls:()=>[],activateControl:()=>({accepted:false,message:'no',targetId:'reaction',ruleIds:[]})}
 const old=registerPresentationPort(scene,port),next={...port};const remove=registerPresentationPort(scene,next)
 old();assert.equal(getPresentationPort(scene),next);remove();assert.equal(getPresentationPort(scene),undefined)
})
test('drag paths never mutate supplied geometry positions or create experiment facts',()=>{
 const scene=new T.Scene(),visual=createDragGuidance(scene),point=new T.Vector3(1,1,0),source=new T.Vector3(0,1,0),original=point.clone()
 visual.preview({active:true,sourceId:'pipette',source,targetId:'reaction',hints:[{id:'reaction',point,radius:.04}]})
 assert.equal(visual.isActive(),true);assert.deepEqual(point,original);assert.deepEqual(source,new T.Vector3(0,1,0))
 visual.clear();assert.equal(visual.isActive(),false);visual.dispose();assert.equal(scene.children.length,0)
})
test('control descriptors preserve the exact intent for the HTML equivalent, including disabled reasons',()=>{
 const camera=new T.PerspectiveCamera(),root=new T.Group(),surface=createControlSurface(camera)
 const intent={kind:'temperature',value:36,contextKey:'run|group'}
 surface.begin();surface.set({id:'temperature-plus',label:'温度+',parent:root,position:new T.Vector3(),width:.04,height:.02,intent,enabled:false,reason:'本步先完成配制',ownerId:'equipment'});surface.end()
 const control=surface.describe()[0]
 assert.deepEqual(control.intent,intent);assert.equal(control.enabled,false);assert.equal(control.reason,'本步先完成配制')
 assert.equal(presentedControlLabel('device-start','Start'),'启动恒温设备')
 surface.dispose()
})
test('selected fermenter sliders have render-independent text equivalents; stale or disabled controls never reach intent listeners',()=>{
 const scene=new T.Scene(),eq=new T.Group();scene.add(eq)
 const assets=createRenderAssets(),camera=new T.PerspectiveCamera(),layer=createInSceneLayer({scene,camera,assets,objectFor:id=>id==='equipment'?eq:null,targets:()=>[{entityId:'equipment',object:eq}],select(){}})
 const view={contextKey:'run|group',phase:'assembling',enabled:true,routeMode:'R3_fermenter',selectedEntity:'reaction',selectedLotId:null,selectedSampleId:null,volumeUl:null,volumes:[10,50,100],temperatureC:37,ph:7,rpm:600,pending:false,placed:true,retrievedLotIds:[],samples:[],duePumpId:null,report:'无数据',guidance:{enabled:true,targetId:'equipment',smallStepId:'commit',recommendedLotIds:[],reducedMotion:true}}
 layer.sync(view)
 assert.equal(eq.getObjectByName('cabinet_ph_slider').visible,false)
 assert.equal(eq.getObjectByName('cabinet_rpm_slider').visible,false)
 let floating=false;scene.traverse(o=>{if(o.name.startsWith('scene_control_')||o.name==='in_scene_popup')floating=true})
 assert.equal(floating,false)
 layer.sync({...view,selectedEntity:'equipment'})
 assert.equal(eq.getObjectByName('cabinet_ph_slider').visible,true)
 scene.traverse(o=>{if(o.name.startsWith('scene_control_')||o.name==='in_scene_popup')floating=true})
 assert.equal(floating,false)
 layer.sync(view)
 const descriptors=layer.describe();assert.ok(descriptors.some(c=>c.id==='equivalent-ph-1'))
 let calls=0;layer.onIntent(()=>{calls++;return{accepted:true,message:'local',targetId:'equipment',ruleIds:[]}})
 assert.equal(layer.activateControl('temperature-plus','stale-context').accepted,false);assert.equal(calls,0)
 assert.equal(layer.activateControl('device-start',view.contextKey).accepted,false);assert.equal(calls,0)
 assert.equal(layer.activateControl('temperature-plus',view.contextKey).accepted,true);assert.equal(calls,1)
 layer.dispose();assets.dispose()
})
test('error copy is three human-readable lines and does not expose rule IDs or long internal identities',()=>{
 const text=studentRejection('sop.order run-0123456789abcdef 未满足','sop.order','请先加入缓冲液。')
 assert.deepEqual(Object.keys(text),['situation','reason','next'])
 assert.doesNotMatch(Object.values(text).join(' '),/sop\.order|run-0123456789abcdef/)
 assert.match(text.next,/缓冲液/)
})
test('presentation frames and text alternatives cannot complete steps or change the Store',()=>{
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun('R1_standard','teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]},before=store.getSnapshot()
 const scene=new T.Scene(),object=box();scene.add(object)
 const camera=new T.PerspectiveCamera(),flight=createGuidedCamera(camera,controls()),highlight=createTeachingHighlight(scene)
 flight.fly([object],{automatic:true,reducedMotion:false})
 for(let i=0;i<20;i++){flight.update(.05);highlight.update([{entityId:'reaction',object}],object,i*.05,false)}
 const guide=getGuideState(store.getSnapshot(),ctx),card=renderTaskCard(guide,{groupLabel:'完整反应组',teachingPlan:true,controls:[{id:'device-start',label:'Start',enabled:false,intent:{kind:'command',command:'start'}}]})
 assert.match(card,/data-presented-control/);assert.match(card,/启动恒温设备/)
 assert.equal(guide.completedCount,0);assert.deepEqual(store.getSnapshot(),before)
 flight.dispose();highlight.dispose()
})
test('dropping an enzyme onto HPLC is rejected before retrieval or any stock change',()=>{
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun('R1_standard','teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]}
 const send=(type,payload)=>store.dispatch({id:'guided-drop-'+Math.random(),type,runId:run.id,expectedRevision:store.getSnapshot().runs[0].revision,payload})
 for(const [type,payload]of [['sop.enroll',{version:1}],['run.transition',{nextPhase:'assembling'}],['interaction.enroll',{version:1}]])assert.equal(send(type,payload).accepted,true)
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>'reaction',getSelectedSampleId:()=>null,selectEntity(){},selectSample(){},onOutcome(){},onChange(){}})
 const before=store.getSnapshot(),result=session.perform({kind:'drop',entityId:'reagent:sop-R1_standard-ugt',targetId:'hplc'})
 assert.equal(result.accepted,false);assert.match(result.message,/冰盒旁/);assert.deepEqual(store.getSnapshot(),before)
})

test('P0-A camera owns updates during flight, restores damping and bounds small-object distance',()=>{
 const camera=new T.PerspectiveCamera(45,1,.01,100),object=box()
 object.scale.setScalar(.01);camera.position.set(2,2,3)
 let updates=0
 const orbit={target:new T.Vector3(),enableDamping:true,update(){updates++}},flight=createGuidedCamera(camera,orbit)
 flight.fly([object],{automatic:true,reducedMotion:false})
 const count=updates;assert.equal(orbit.enableDamping,false)
 flight.updateControls();assert.equal(updates,count)
 for(let i=0;i<10;i++)flight.update(.1)
 assert.equal(orbit.enableDamping,true);assert.ok(camera.position.distanceTo(orbit.target)>=.18-1e-8)
 assert.equal(flight.fly([object],{automatic:false,reducedMotion:false}),false)
 flight.updateControls();assert.ok(updates>count)
 flight.dispose()
})
test('P0-A glass and liquid keep their own transparency and depth-write attributes',()=>{
 const scene=new T.Scene(),a=box(),glass=box()
 glass.material=new T.MeshPhysicalMaterial({opacity:.82,transparent:true,depthWrite:false,transmission:.9})
 scene.add(a,glass)
 const original=glass.material,highlight=createTeachingHighlight(scene)
 for(let i=0;i<5;i++)highlight.update([{entityId:'reaction',object:a},{entityId:'glass',object:glass}],a,i*.1,false)
 assert.equal(glass.material,original);assert.equal(original.opacity,.82);assert.equal(original.depthWrite,false);assert.equal(original.transmission,.9)
 highlight.dispose();assert.equal(glass.material,original)
})
