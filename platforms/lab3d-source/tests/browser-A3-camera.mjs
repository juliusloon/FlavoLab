import assert from 'node:assert/strict'
import {withBrowser} from './browserHarness.mjs'
await withBrowser('A3-frontal-stations',async a=>{
 await a.begin();if(await a.evaluate('JSON.stringify(!document.querySelector(".teaching-tour").hidden)'))await a.click('.teaching-tour button:last-of-type')
 await a.delay(100)
 await a.click('[data-camera-reset]');await a.delay(1000)
 const facts=await a.snapshot()
 assert.equal(await a.evaluate('JSON.stringify(document.querySelector("#scene-viewport canvas").dataset.cameraLocked)'),'true')
 assert.match(await a.evaluate('JSON.stringify(document.querySelector("[data-current-view]").textContent)'),/正面/)
 await a.click('[data-camera-free]');assert.equal(await a.evaluate('JSON.stringify(document.querySelector("#scene-viewport canvas").dataset.cameraViewing)'),'true')
 await a.click('[data-guide-action]');assert.equal(await a.evaluate('JSON.stringify(document.querySelector("#scene-viewport canvas").dataset.cameraLocked)'),'false')
 await a.click('[data-camera-free]');await a.volume(10)
 assert.equal(await a.evaluate('JSON.stringify(document.querySelector("#scene-viewport canvas").dataset.cameraLocked)'),'false')
 await a.click('[data-camera-reset]');assert.deepEqual(await a.snapshot(),facts)
 await a.command('browsingContext.setViewport',{context:a.context,viewport:{width:390,height:844},devicePixelRatio:1});await a.delay(100)
 assert.match(await a.evaluate('JSON.stringify(document.querySelector("[data-current-view]").textContent)'),/正面/)
 await a.command('browsingContext.setViewport',{context:a.context,viewport:{width:1440,height:900},devicePixelRatio:1})
 // A renderer-free native fixture: real Three.js rays, OrbitControls, pointer and touch events.
 await a.evaluate(`(async()=>{
  const T=await import('/node_modules/three/build/three.module.js'),{OrbitControls}=await import('/node_modules/three/examples/jsm/controls/OrbitControls.js'),{createGuidedSceneAdapter}=await import('/src/scene/guidedScene.ts'),{registerPresentationPort}=await import('/src/interaction/presentationPort.ts'),{createSceneDragging}=await import('/src/interaction/sceneDragging.ts'),{configureOrbitFeel}=await import('/src/scene/orbitPolicy.ts')
  const canvas=document.createElement('canvas');canvas.width=600;canvas.height=400;canvas.style.cssText='position:fixed;left:30px;top:100px;width:600px;height:400px;background:#eef5f1;touch-action:none;z-index:20000';document.body.append(canvas)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1.5,.01,30),orbit=new OrbitControls(camera,canvas);camera.position.set(0,.5,2);configureOrbitFeel(orbit)
  const base=new T.Group(),proxy=new T.Mesh(new T.BoxGeometry(.1,.15,.1),new T.MeshBasicMaterial());base.position.x=-.2;base.add(proxy);scene.add(base)
  const reaction=new T.Mesh(new T.BoxGeometry(.12,.12,.12),new T.MeshBasicMaterial());reaction.position.x=.2;scene.add(reaction)
  const targets=()=>[{entityId:'pipette',object:base},{entityId:'reaction',object:reaction}]
  const remove=registerPresentationPort(scene,{objectFor:id=>id==='pipette'?base:id==='reaction'?reaction:null,targets,controls:()=>[],activateControl:()=>({accepted:false,message:'isolated',targetId:'reaction',ruleIds:[]})})
  const adapter=createGuidedSceneAdapter({showMode(){},resetCamera(){},highlightObject(){},dispose(){}},{scene,camera,controls:orbit,canvas})
  const state={enabled:true,stepKey:'isolated',targetId:'reaction',smallStepId:'volume',recommendedLotIds:[],reducedMotion:true};adapter.setTeachingGuide(state);adapter.prepareOperation()
  const calls={drag:0,drop:0}
  const controller=createSceneDragging({canvas,camera,orbit,getContextKey:()=>'isolated',getBindings:()=>[{id:'pipette',base,proxy}],getTargets:targets,hitControl:()=>null,select(){calls.drag++},emit(){calls.drop++;return{accepted:false,message:'Isolated rejection',targetId:'reaction',ruleIds:[]}}})
  function point(v){camera.updateMatrixWorld();scene.updateMatrixWorld(true);const p=v.clone().project(camera),r=canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2}}
  window.__A3={canvas,camera,orbit,adapter,controller,base,proxy,calls,point:()=>point(proxy.getWorldPosition(new T.Vector3())),pose:()=>({camera:camera.position.toArray(),target:orbit.target.toArray(),quaternion:camera.quaternion.toArray()}),finish(){for(let i=0;i<12;i++){adapter.updateCameraControls();controller.update(.1);adapter.updatePracticalVisuals(.1)}},dispose(){controller.dispose();adapter.dispose();remove();orbit.dispose();canvas.remove()}}
  return JSON.stringify(true)
 })()`)
 const pose=()=>a.evaluate('JSON.stringify(window.__A3.pose())')
 function samePose(a,b){for(const key of ['camera','target','quaternion'])for(let i=0;i<a[key].length;i++)assert.ok(Math.abs(a[key][i]-b[key][i])<1e-12,key+' changed beyond floating-point tolerance')}
 const initial=await pose()
 // Blank one-pointer motion cannot rotate in locked mode.
 await a.at(590,460,[{type:'pointerDown',button:0},{type:'pointerMove',x:530,y:420,duration:120,origin:'viewport'},{type:'pointerUp',button:0}])
 await a.evaluate('JSON.stringify((window.__A3.finish(),true))');samePose(await pose(),initial)
 let point=await a.evaluate('JSON.stringify(window.__A3.point())')
 await a.at(point.x,point.y,[{type:'pointerDown',button:0},{type:'pointerMove',x:Math.round(point.x+35),y:Math.round(point.y),duration:120,origin:'viewport'}])
 await a.evaluate('JSON.stringify((window.__A3.finish(),true))');samePose(await pose(),initial)
 await a.at(point.x+35,point.y,[{type:'pointerUp',button:0}]);await a.evaluate('JSON.stringify((window.__A3.finish(),true))')
 assert.equal(await a.evaluate('JSON.stringify(window.__A3.calls.drop)'),1)
 // Touch can drag apparatus when locked; free look still uses one finger for rotation.
 point=await a.evaluate('JSON.stringify(window.__A3.point())')
 await a.command('input.performActions',{context:a.context,actions:[{type:'pointer',id:'finger',parameters:{pointerType:'touch'},actions:[{type:'pointerMove',x:Math.round(point.x),y:Math.round(point.y),origin:'viewport'},{type:'pointerDown',button:0},{type:'pointerMove',x:Math.round(point.x+35),y:Math.round(point.y),duration:120,origin:'viewport'},{type:'pointerUp',button:0}]}]})
 assert.equal(await a.evaluate('JSON.stringify(window.__A3.calls.drop)'),2)
 await a.evaluate('JSON.stringify((window.__A3.finish(),window.__A3.adapter.freeCameraView(),true))')
 const beforeRight=await pose()
 await a.at(590,460,[{type:'pointerDown',button:2},{type:'pointerMove',x:540,y:420,duration:100,origin:'viewport'},{type:'pointerUp',button:2}])
 await a.evaluate('JSON.stringify((window.__A3.finish(),true))');assert.deepEqual(await pose(),beforeRight)
 const beforeFree=await pose()
 await a.at(590,460,[{type:'pointerDown',button:0},{type:'pointerMove',x:520,y:410,duration:120,origin:'viewport'},{type:'pointerUp',button:0}])
 await a.evaluate('JSON.stringify((window.__A3.finish(),true))');assert.notDeepEqual(await pose(),beforeFree)
 await a.evaluate('JSON.stringify((window.__A3.adapter.returnToStep(),window.__A3.finish(),true))')
 samePose(await pose(),initial)
 const beforePinch=await pose()
 await a.command('input.performActions',{context:a.context,actions:[
 {type:'pointer',id:'pinchA',parameters:{pointerType:'touch'},actions:[{type:'pointerMove',x:470,y:450,origin:'viewport'},{type:'pointerDown',button:0},{type:'pointerMove',x:440,y:450,duration:120,origin:'viewport'},{type:'pointerUp',button:0}]},
 {type:'pointer',id:'pinchB',parameters:{pointerType:'touch'},actions:[{type:'pointerMove',x:550,y:450,origin:'viewport'},{type:'pointerDown',button:0},{type:'pointerMove',x:580,y:450,duration:120,origin:'viewport'},{type:'pointerUp',button:0}]}
 ]})
 await a.evaluate('JSON.stringify((window.__A3.finish(),true))');const afterPinch=await pose()
 for(let i=0;i<3;i++)assert.ok(Math.abs(afterPinch.target[i]-beforePinch.target[i])<1e-8)
 assert.notDeepEqual(afterPinch.camera,beforePinch.camera)
 await a.evaluate('JSON.stringify((window.__A3.adapter.returnToStep(),window.__A3.finish(),true))')
 await a.evaluate('JSON.stringify((window.__A3.dispose(),true))');assert.deepEqual(await a.snapshot(),facts)
 console.log(JSON.stringify({rightDragDoesNotPan:true,lockedPinchNoPan:true,frontalLabel:true,lockedPointerStable:true,centerDragStable:true,lockedTouchDrag:true,freeLookAndReturn:true,operationPreservesFreeView:true,noBusinessChanges:true,noGpuVerified:true}))
})
