import assert from 'node:assert/strict'
import {withBrowser} from './browserHarness.mjs'
await withBrowser('in-scene-native-events',async a=>{
 const applicationBefore=await a.snapshot()
 await a.evaluate(`(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {OrbitControls}=await import('/node_modules/three/examples/jsm/controls/OrbitControls.js')
  const {createSceneDragging}=await import('/src/interaction/sceneDragging.ts')
  const {createControlSurface}=await import('/src/interaction/sceneControls.ts')
  const {createLabStore}=await import('/src/lab/store.ts')
  const {createInSceneSession}=await import('/src/interaction/inSceneSession.ts')
  const canvas=document.createElement('canvas');canvas.width=600;canvas.height=400
  canvas.style.cssText='position:fixed;left:30px;top:110px;width:600px;height:400px;z-index:20000;background:#eaf0ed;border:2px solid #537b65;touch-action:none'
  canvas.setAttribute('aria-label','Isolated DragControls pointer probe; no GPU rendering')
  const ctx2=canvas.getContext('2d');ctx2.fillStyle='#294e3c';ctx2.font='17px sans-serif';ctx2.fillText('DragControls pointer / ray probe (no GPU)',25,25)
  document.body.append(canvas)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1.5,.01,20);camera.position.set(0,0,2);camera.lookAt(0,0,0)
  const orbit=new OrbitControls(camera,canvas);orbit.enableDamping=true;orbit.update()
  const base=new T.Group(),proxy=new T.Mesh(new T.BoxGeometry(.12,.14,.12),new T.MeshBasicMaterial({color:0x81b79c}))
  proxy.position.x=-.3;base.add(proxy);scene.add(base)
  const target=new T.Mesh(new T.BoxGeometry(.14,.14,.14),new T.MeshBasicMaterial({color:0xa1b9d0}));target.position.x=.3;scene.add(target)
  const sliderBase=new T.Group(),slider=new T.Mesh(new T.BoxGeometry(.04,.05,.01),new T.MeshBasicMaterial({color:0xa8d2bc}))
  slider.position.set(-.1,-.3,0);sliderBase.add(slider);scene.add(sliderBase)
  const store=createLabStore(),run=store.createRun('R1_standard','teaching_fixture'),context={runId:run.id,groupId:run.groupIds[0]},ui={selected:'pipette'},events=[]
  let serial=0
  for(const [type,payload]of [['sop.enroll',{version:1}],['run.transition',{nextPhase:'assembling'}],['interaction.enroll',{version:1}]])
   store.dispatch({id:'native-setup-'+ ++serial,type,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision,payload})
  const session=createInSceneSession({store,getContext:()=>context,getSelectedEntity:()=>ui.selected,getSelectedSampleId:()=>null,selectEntity(id){ui.selected=id},selectSample(){},onOutcome(){},onChange(){}})
  session.perform({kind:'tip',command:'attach'});for(const entityId of ['reaction','reagent:sop-R1_standard-buffer'])session.perform({kind:'handling',command:'open',entityId})
  const surface=createControlSurface(camera);surface.begin();surface.set({id:'ten',label:'10 μL',parent:scene,position:new T.Vector3(0,.35,0),width:.20,height:.10,intent:{kind:'volume',value:10},enabled:true});surface.end()
  const fixture={scene,camera,orbit,canvas,proxy,target,slider,context,store,session,surface,events,targetId:'reagent:sop-R1_standard-buffer',sliderMode:false}
  fixture.controller=createSceneDragging({canvas,camera,orbit,getContextKey:()=>context.runId+'|'+context.groupId,
   getBindings:()=>fixture.sliderMode?[{id:'slider:ph',base:sliderBase,proxy:slider,slide(p){p.x=Math.max(-.1,Math.min(.1,p.x));p.y=-.3;p.z=0;return{kind:'ph',value:Math.round((6+(p.x+.1)/.2*2)*10)/10}}}]:[{id:'pipette',base,proxy}],
   getTargets:()=>fixture.sliderMode?[]:[{entityId:'pipette',object:base},{entityId:fixture.targetId,object:target}],
   hitControl:surface.hit,select(id){ui.selected=id},emit(intent){events.push(intent);return session.perform(intent)}})
  fixture.point=v=>{camera.updateMatrixWorld();scene.updateMatrixWorld(true);const p=v.clone().project(camera),r=canvas.getBoundingClientRect();return{x:r.left+(p.x+1)/2*r.width,y:r.top+(1-p.y)/2*r.height}}
  fixture.points=()=>({control:fixture.point(new T.Vector3(0,.35,0)),tool:fixture.point(proxy.position),target:fixture.point(target.position),slider:fixture.point(slider.position),sliderMiddle:fixture.point(new T.Vector3(0,-.3,0))})
  fixture.dispose=()=>{fixture.controller.dispose();surface.dispose();orbit.dispose();canvas.remove();scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();if(!Array.isArray(o.material))o.material.dispose()}})}
  window.__inSceneFixture=fixture
  return JSON.stringify(true)
 })()`)
 let p=await a.evaluate('JSON.stringify(window.__inSceneFixture.points())')
 await a.at(p.control.x,p.control.y,[{type:'pointerDown',button:0},{type:'pointerUp',button:0}])
 assert.equal(await a.evaluate('JSON.stringify(window.__inSceneFixture.session.getView().volumeUl)'),10)
 // An interrupted press must release capture and pointer ownership before another native drag.
 await a.at(p.tool.x,p.tool.y,[{type:'pointerDown',button:0}])
 await a.evaluate('JSON.stringify((()=>{window.dispatchEvent(new Event("blur"));return true})())')
 const cancelled=await a.evaluate('JSON.stringify(window.__inSceneFixture.controller.getSnapshot())')
 assert.equal(cancelled.binding,null);assert.equal(cancelled.pressedPointers,0)
 await a.at(p.tool.x,p.tool.y,[{type:'pointerUp',button:0}])
 const cameraBefore=await a.evaluate('JSON.stringify(window.__inSceneFixture.camera.position.toArray())')
 async function drag(from,to){await a.at(from.x,from.y,[{type:'pointerDown',button:0},{type:'pointerMove',x:Math.round(to.x),y:Math.round(to.y),duration:180,origin:'viewport'},{type:'pointerUp',button:0}]);await a.delay(80)}
 await drag(p.tool,p.target)
 let state=await a.evaluate('JSON.stringify({snapshot:window.__inSceneFixture.store.getSnapshot(),view:window.__inSceneFixture.session.getView(),orbit:window.__inSceneFixture.orbit.enabled,events:window.__inSceneFixture.events})')
 assert.equal(state.view.pending,true);assert.equal(state.snapshot.containers[0].nominalVolumeUl.value,0);assert.equal(state.orbit,true)
 assert.equal(state.events.at(-1).kind,'drop')
 await a.evaluate('JSON.stringify((()=>{const f=window.__inSceneFixture;f.targetId="reaction";f.target.position.x=-.28;return true})())')
 p=await a.evaluate('JSON.stringify(window.__inSceneFixture.points())')
 await drag(p.tool,p.target)
 state=await a.evaluate('JSON.stringify({snapshot:window.__inSceneFixture.store.getSnapshot(),view:window.__inSceneFixture.session.getView()})')
 assert.equal(state.view.pending,false);assert.equal(state.snapshot.containers[0].nominalVolumeUl.value,10)
 assert.equal(state.snapshot.reagentLots.find(l=>l.id==='sop-R1_standard-buffer').availableVolumeUl,9999990)
 assert.deepEqual(await a.evaluate('JSON.stringify(window.__inSceneFixture.camera.position.toArray())'),cameraBefore)
 p=await a.evaluate('JSON.stringify(window.__inSceneFixture.points())')
 const prior=state.snapshot
 await a.at(p.tool.x,p.tool.y,[{type:'pointerDown',button:0}])
 await a.evaluate('JSON.stringify((()=>{const f=window.__inSceneFixture;f.context.groupId=f.store.getSnapshot().runs[0].groupIds[1];return true})())')
 await a.at(p.target.x,p.target.y,[{type:'pointerUp',button:0}])
 assert.deepEqual(await a.evaluate('JSON.stringify(window.__inSceneFixture.store.getSnapshot())'),prior)
 await a.evaluate('JSON.stringify((()=>{window.__inSceneFixture.sliderMode=true;return true})())')
 p=await a.evaluate('JSON.stringify(window.__inSceneFixture.points())')
 await drag(p.slider,p.sliderMiddle)
 assert.equal(await a.evaluate('JSON.stringify(window.__inSceneFixture.session.getView().ph)'),7)
 assert.deepEqual(await a.evaluate('JSON.stringify(window.__inSceneFixture.store.getSnapshot())'),prior)
 await a.evaluate('JSON.stringify((()=>{window.__inSceneFixture.dispose();delete window.__inSceneFixture;return true})())')
 assert.deepEqual(await a.snapshot(),applicationBefore)
 console.log(JSON.stringify({nativeRayButton:true,nativeDragAspiration:true,nativeDragDispense:true,orbitUnchanged:true,contextSwitchCancelled:true,nativeSliderProposal:true,blurClearsPointerOwnership:true,noGpuRendering:true}))
})
