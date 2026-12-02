import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createClickGesture} from '../src/interaction/scenePicking.ts'
import {createGuidedSceneAdapter} from '../src/scene/guidedScene.ts'
import {registerPresentationPort} from '../src/interaction/presentationPort.ts'
test('P1-G click allows at most 5px and rejects moved-back, canceled and multi-pointer gestures',()=>{
 const gesture=createClickGesture()
 gesture.down(1,0,0,0);assert.equal(gesture.up(1,3,4),true)
 gesture.down(1,0,0,0);gesture.move(1,6,0);assert.equal(gesture.up(1,0,0),false)
 gesture.down(1,0,0,0);gesture.down(2,0,0,0);assert.equal(gesture.up(1,0,0),false);assert.equal(gesture.up(2,0,0),false)
 gesture.down(1,0,0,0);gesture.cancel();assert.equal(gesture.up(1,0,0),false)
 gesture.down(1,0,0,2);assert.equal(gesture.up(1,0,0),false)
})
test('P1-G overview and object focus reuse safe flight without altering model transforms',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.01,100),a=new T.Mesh(new T.BoxGeometry(.1,.1,.1)),b=new T.Mesh(new T.BoxGeometry(.1,.1,.1))
 b.position.x=.5;scene.add(a,b);camera.position.set(2,2,3)
 const orbit={target:new T.Vector3(),enableDamping:true,update(){}},canvas=new EventTarget()
 const remove=registerPresentationPort(scene,{objectFor:id=>id==='reaction'?a:b,targets:()=>[{entityId:'reaction',object:a},{entityId:'equipment',object:b}],focusObjects:id=>[id==='reaction'?a:b],controls:()=>[],activateControl:()=>({accepted:false,message:'',targetId:'',ruleIds:[]})})
 const base={showMode(){},resetCamera(){},highlightObject(){},dispose(){},getViewpoints:()=>[{id:'overview',label:'全景',entityIds:['reaction','equipment']}]}
 const adapter=createGuidedSceneAdapter(base,{scene,camera,controls:orbit,canvas})
 const before=a.position.clone();adapter.focusEntity('reaction');for(let i=0;i<10;i++)adapter.updatePracticalVisuals(.1)
 const close=camera.position.clone();adapter.focusOverview();for(let i=0;i<10;i++)adapter.updatePracticalVisuals(.1)
 assert.notDeepEqual(camera.position,close);assert.deepEqual(a.position,before);assert.ok(orbit.target.x>0)
 adapter.dispose();remove()
})
