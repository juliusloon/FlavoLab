import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {getStepStationView} from '../src/scene/workstationPlan.ts'
import {fitStationCamera} from '../src/scene/stationCamera.ts'
import {configureOrbitFeel,frontalStepDirection} from '../src/scene/orbitPolicy.ts'
import {createDragFraming} from '../src/scene/dragFraming.ts'
import {createGuidedSceneAdapter} from '../src/scene/guidedScene.ts'
import {registerPresentationPort} from '../src/interaction/presentationPort.ts'
function fixture(){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1.4,.01,100),canvas=Object.assign(new EventTarget(),{dataset:{}}),controls={target:new T.Vector3(),enableDamping:true,update(){}}
 configureOrbitFeel(controls);camera.position.set(1.8,1.7,2)
 const objects=new Map()
 for(const [id,x,z,s]of [['reagent:q',-.4,0,.12],['reagent:sucrose',-.25,.1,.12],['reaction',.12,.16,.067],['pipette',-.72,.25,.19],['tip-box',-.72,-.07,.17],['equipment',.44,-.19,.25],['ice-box',-.4,-.3,.22],['hplc',3,0,.5]]){
  const o=new T.Mesh(new T.BoxGeometry(s,s,s));o.position.set(x,.8+s/2,z);scene.add(o);objects.set(id,o)
 }
 const remove=registerPresentationPort(scene,{objectFor:id=>objects.get(id)??null,focusObjects:id=>objects.has(id)?[objects.get(id)]:[],targets:()=>[...objects].map(([entityId,object])=>({entityId,object})),controls:()=>[],activateControl:()=>({accepted:false,message:'probe',targetId:'reaction',ruleIds:[]})})
 let resets=0
 const adapter=createGuidedSceneAdapter({showMode(){},resetCamera(){resets++},highlightObject(){},dispose(){},getCurrentView:()=>({id:'overview',label:'本组全景'})},{scene,camera,controls,canvas})
 adapter.syncPracticalObjects({contextKey:'run|group',mode:'R1_standard',bottles:[],liquidFraction:0,inScene:{phase:'assembling',selectedEntity:'reagent:q'}})
 const state={enabled:true,stepKey:'one',targetId:'reagent:q',smallStepId:'volume',recommendedLotIds:['q'],reducedMotion:true}
 return{scene,camera,canvas,controls,objects,adapter,state,get resets(){return resets},dispose(){adapter.dispose();remove()}}
}
function fits(camera,objects){
 for(const object of objects){const box=new T.Box3().setFromObject(object);for(const x of[box.min.x,box.max.x])for(const y of[box.min.y,box.max.y])for(const z of[box.min.z,box.max.z]){const p=new T.Vector3(x,y,z).project(camera);assert.ok(Math.abs(p.x)<=1+1e-8&&Math.abs(p.y)<=1+1e-8&&p.z<1&&p.z> -1,JSON.stringify(p))}}
}
test('A3 steps resolve combination stations and Chinese frontal labels without business state',()=>{
 const preparation=getStepStationView({smallStepId:'volume',targetId:'reaction',recommendedLotIds:['q']})
 assert.deepEqual(preparation.entityIds,['reagent:q','reaction','pipette','tip-box']);assert.match(preparation.label,/正面/)
 assert.ok(getStepStationView({smallStepId:'retrieve',targetId:'reagent:ugt',recommendedLotIds:['ugt']}).entityIds.includes('ice-box'))
 assert.deepEqual(getStepStationView({smallStepId:'mix',targetId:'reaction',recommendedLotIds:[]}).entityIds,['reaction','equipment'])
 const selected=getStepStationView({smallStepId:'aspirate',targetId:'reaction',recommendedLotIds:['q'],selectedEntityId:'reagent:sucrose'})
 assert.equal(selected.entityIds[0],'reagent:sucrose')
})
test('A3 frontal corner fitting includes operation area on wide and narrow viewports',()=>{
 const f=fixture(),objects=['reagent:q','reaction','pipette','tip-box'].map(id=>f.objects.get(id))
 for(const aspect of[1.6,.4]){f.camera.aspect=aspect;f.camera.updateProjectionMatrix();const fit=fitStationCamera(f.camera,objects,frontalStepDirection(),1.28);assert.ok(fit.distance>=.18);assert.ok(f.camera.position.z>fit.target.z);assert.ok(f.camera.position.y>fit.target.y);assert.ok(Math.abs(f.camera.position.x-fit.target.x)<1e-9);fits(f.camera,objects)}
 f.dispose()
})
test('A3 route enters overview, explicit operation locks station, and free look survives repeated operations',()=>{
 const f=fixture();f.adapter.setTeachingGuide(f.state);assert.equal(f.adapter.getCameraState().mode,'overview');f.adapter.prepareOperation()
 assert.equal(f.controls.enableRotate,false);assert.equal(f.controls.enablePan,false);assert.equal(f.controls.enableZoom,true)
 assert.equal(f.controls.touches.ONE,undefined);assert.equal(f.canvas.dataset.cameraLocked,'true')
 assert.ok(f.controls.minDistance>=.18);assert.ok(f.controls.maxDistance>f.controls.minDistance)
 assert.match(f.adapter.getCurrentView().label,/正面/)
 f.adapter.freeCameraView();assert.equal(f.adapter.cameraMode(),'free_look');assert.equal(f.controls.enableRotate,true);assert.equal(f.controls.enablePan,true)
 f.camera.position.x+=.3;const manual=f.camera.position.clone();f.adapter.prepareOperation();assert.equal(f.adapter.cameraMode(),'free_look');assert.deepEqual(f.camera.position,manual)
 const position=f.camera.position.clone();f.adapter.setTeachingGuide({...f.state,stepKey:'same-operation',smallStepId:'aspirate'});assert.deepEqual(f.camera.position,position)
 f.adapter.resetCamera('R1_standard');assert.equal(f.resets,0);f.dispose()
})
test('A3 drag suppresses camera requests and selection changes do not queue a later flight',()=>{
 const f=fixture();f.adapter.setTeachingGuide(f.state);f.adapter.prepareOperation();f.adapter.freeCameraView()
 f.canvas.dispatchEvent(new CustomEvent('lab:camera-operation',{detail:{kind:'drag-start'}}))
 const position=f.camera.position.clone()
 f.adapter.syncPracticalObjects({contextKey:'run|group',mode:'R1_standard',bottles:[],liquidFraction:0,inScene:{phase:'assembling',selectedEntity:'reagent:sucrose'}})
 f.adapter.setTeachingGuide({...f.state,stepKey:'two',targetId:'reagent:sucrose',recommendedLotIds:['sucrose']})
 for(let i=0;i<10;i++){f.adapter.updateCameraControls();f.adapter.updatePracticalVisuals(.1)}
 assert.deepEqual(f.camera.position,position);assert.equal(f.adapter.cameraMode(),'free_look')
 f.canvas.dispatchEvent(new CustomEvent('lab:camera-operation',{detail:{kind:'drag-end'}}))
 assert.deepEqual(f.camera.position,position)
 f.adapter.returnToStep()
 f.camera.aspect=.42;f.camera.updateProjectionMatrix();f.adapter.refitView()
 fits(f.camera,['reagent:sucrose','reaction','pipette','tip-box'].map(id=>f.objects.get(id)))
 f.dispose()
})
test('A3 manual drag stays completely still at center and beyond viewport edges',()=>{
 const camera=new T.PerspectiveCamera(45,1,.01,20);camera.position.set(0,0,2);camera.lookAt(0,0,0);camera.updateMatrixWorld()
 const controls={target:new T.Vector3()},framing=createDragFraming(camera,controls),position=camera.position.clone(),target=controls.target.clone()
 framing.begin();for(let i=0;i<100;i++)assert.equal(framing.advance(new T.Vector3(.1,0,0),.1),false)
 assert.deepEqual(camera.position,position);assert.deepEqual(controls.target,target)
 for(let i=0;i<500;i++)framing.advance(new T.Vector3(1,0,0),.1)
 assert.deepEqual(camera.position,position);assert.equal(framing.used(),0);assert.deepEqual(controls.target,target);assert.ok(Math.abs(camera.position.distanceTo(controls.target)-2)<1e-8)
 const end=controls.target.clone();assert.equal(framing.advance(new T.Vector3(1,0,0),.1),false);assert.deepEqual(controls.target,end)
 framing.begin();assert.equal(framing.advance(new T.Vector3(1,0,0),.1,true),false)
})
test('A3 gentle free-mode parameters are explicit and right click never binds pan',()=>{
 const f=fixture();assert.equal(f.controls.dampingFactor,.1);assert.equal(f.controls.rotateSpeed,.55);assert.equal(f.controls.zoomSpeed,.6);assert.equal(f.controls.panSpeed,.5)
 assert.equal(f.controls.mouseButtons.RIGHT,undefined);assert.equal(f.controls.mouseButtons.MIDDLE,T.MOUSE.PAN);assert.equal(f.controls.minPolarAngle,.35);assert.equal(f.controls.maxPolarAngle,1.48)
 f.adapter.setTeachingGuide(f.state);f.adapter.setTeachingGuide({...f.state,enabled:false});assert.equal(f.controls.enableRotate,true);assert.equal(f.controls.enablePan,true);f.dispose()
})
test('A3 camera-only operations cannot move models or manufacture successful business outcomes',()=>{
 const f=fixture(),before=[...f.objects.values()].map(o=>o.position.clone())
 f.adapter.setTeachingGuide(f.state);f.adapter.freeCameraView();f.adapter.returnToStep();f.adapter.focusEntity('equipment')
 assert.deepEqual([...f.objects.values()].map(o=>o.position.clone()),before)
 assert.equal(f.adapter.activatePresentedControl('fake','run|group').accepted,false);f.dispose()
})

test('H4 locked zoom permits close detail crop, stays outside geometry, and interruption remains bounded',()=>{
 const f=fixture();f.adapter.setTeachingGuide(f.state);f.adapter.prepareOperation()
 const axis=f.camera.position.clone().sub(f.controls.target).normalize();f.camera.position.copy(f.controls.target).addScaledVector(axis,f.controls.minDistance);f.camera.lookAt(f.controls.target);f.camera.updateMatrixWorld()
 for(const id of ['reagent:q','reaction','pipette','tip-box'])assert.ok(new T.Box3().setFromObject(f.objects.get(id)).distanceToPoint(f.camera.position)>f.camera.near)
 assert.equal(f.controls.enableRotate,false);assert.equal(f.controls.enablePan,false)
 f.adapter.setTeachingGuide({...f.state,smallStepId:'commit',targetId:'equipment',stepKey:'equipment',reducedMotion:false});f.adapter.updatePracticalVisuals(.1)
 f.canvas.dispatchEvent(new Event('wheel'));assert.ok(f.controls.maxDistance<100);assert.equal(f.controls.enableRotate,false);assert.equal(f.controls.enablePan,false)
 const interrupted=f.camera.position.clone();f.adapter.prepareOperation();for(let i=0;i<12;i++)f.adapter.updatePracticalVisuals(.1)
 assert.deepEqual(f.camera.position,interrupted);f.dispose()
})
