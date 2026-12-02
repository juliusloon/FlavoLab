import assert from 'node:assert/strict'
import {withBrowser} from './browserHarness.mjs'
await withBrowser('H-drops-closeup-feedback',async a=>{
 await a.begin();if(await a.evaluate('JSON.stringify(!document.querySelector(".teaching-tour").hidden)'))await a.click('.teaching-tour button:last-of-type')
 const main=await a.snapshot()
 await a.click('[data-camera-zoom="in"]');await a.click('[data-camera-zoom="out"]');assert.deepEqual(await a.snapshot(),main)
 await a.evaluate(`(async()=>{
 const T=await import('/node_modules/three/build/three.module.js'),{OrbitControls}=await import('/node_modules/three/examples/jsm/controls/OrbitControls.js')
 const {createLabStore}=await import('/src/lab/store.ts'),{createTeachingReagentLots}=await import('/src/lab/reagents.ts'),{getSopProgress}=await import('/src/lab/sop.ts')
 const {createInSceneSession}=await import('/src/interaction/inSceneSession.ts'),{createInSceneLayer}=await import('/src/interaction/inSceneLayer.ts'),{createRenderAssets}=await import('/src/scene/renderAssets.ts'),{createProfileLiquid}=await import('/src/scene/liquidMesh.ts'),{createDeliveryFeedback}=await import('/src/scene/deliveryFeedback.ts'),{operationVisuals}=await import('/src/interaction/operationVisuals.ts'),{applyOrbitMode}=await import('/src/scene/orbitPolicy.ts')
 const canvas=document.createElement('canvas');canvas.width=600;canvas.height=400;canvas.style.cssText='position:fixed;left:30px;top:100px;width:600px;height:400px;background:#eef5f1;touch-action:none;z-index:20000';document.body.append(canvas)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1.5,.005,30),orbit=new OrbitControls(camera,canvas),assets=createRenderAssets()
 camera.position.set(0,.45,1.25);orbit.target.set(0,.06,0);orbit.update();applyOrbitMode(orbit,true,camera.position.distanceTo(orbit.target))
 const positions=[['pipette',-.27],['reagent:sop-R1_standard-buffer',-.06],['reaction',.18],['hplc',.43],['reagent:sop-R1_standard-quercetin',-.47]],objects=new Map(),bodies=new Map()
 for(const [id,x]of positions){const root=new T.Group(),body=new T.Mesh(new T.BoxGeometry(.04,.1,.04),new T.MeshBasicMaterial());body.position.y=.05;root.position.x=x;root.add(body);scene.add(root);objects.set(id,root);bodies.set(id,body)}
 const liquid=createProfileLiquid({profile:[{radius:0,y:0},{radius:.016,y:.025},{radius:.016,y:.085}]});objects.get('reaction').add(liquid.anchor);liquid.setFraction(0)
 const delivery=createDeliveryFeedback({scene,target:id=>objects.get(id)??null,liquid:id=>id==='reaction'?liquid:undefined,reduced:()=>false})
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun('R1_standard','teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]};let sequence=0,selected='reaction',layer=null
 const ok=r=>{if(!r.accepted)throw Error(r.message??JSON.stringify(r.issues));return r}
 for(const [type,payload]of [['sop.enroll',{version:1}],['run.transition',{nextPhase:'assembling'}],['interaction.enroll',{version:1}]])ok(store.dispatch({id:'H-enroll-'+ ++sequence,type,payload,runId:run.id,expectedRevision:store.getSnapshot().runs[0].revision}))
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>selected,getSelectedSampleId:()=>null,selectEntity(id){selected=id},selectSample(){},onOutcome(){},onChange(){sync()}})
 const key=session.getView().contextKey;delivery.reset(key)
 function sync(){if(!layer)return;const v=session.getView();v.guidance={enabled:true,targetId:'reaction',smallStepId:'aspirate',recommendedLotIds:getSopProgress(store.getSnapshot(),ctx).recommendedLotIds,reducedMotion:false};layer.sync(v);const c=store.getSnapshot().containers.find(c=>c.groupId===ctx.groupId);liquid.setFraction(c.nominalVolumeUl.value===null?null:c.nominalVolumeUl.value/c.capacityUl)}
 layer=createInSceneLayer({scene,camera,canvas,orbit,assets,objectFor:id=>objects.get(id)??null,targets:()=>positions.map(([entityId])=>({entityId,object:objects.get(entityId)})),select(id){selected=id;sync()},onDispense:delivery.play})
 let emitted=0,rejected=0;canvas.addEventListener('lab:presentation-rejected',()=>rejected++)
 layer.onIntent(intent=>{emitted++;const before=store.getSnapshot().operationHistory.length,r=session.perform(intent);sync();for(const op of store.getSnapshot().operationHistory.slice(before))for(const receipt of operationVisuals(store.getSnapshot(),ctx,op.action.id)){layer.playReceipt(receipt);if(receipt.pipette===false)delivery.play(receipt)}return r})
 sync()
 function point(world){camera.updateMatrixWorld();scene.updateMatrixWorld(true);const p=world.clone().project(camera),r=canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2}}
 const snapshot=()=>store.getSnapshot(),pose=()=>({camera:camera.position.toArray(),target:orbit.target.toArray()})
 const fixture={snapshot,pose,camera,orbit,layer,session,liquid,delivery,objects,get selected(){return selected},get emitted(){return emitted},get rejected(){return rejected},
 points(id,target){const hint=layer.dropHints(id).find(h=>h.id===target);scene.updateMatrixWorld(true);return{from:point(bodies.get(id).getWorldPosition(new T.Vector3())),to:hint?point(hint.point):point(bodies.get(target).getWorldPosition(new T.Vector3()))}},
 finish(n=60){const seen=[];for(let i=0;i<n;i++){layer.update(.1);delivery.update(.1);seen.push(delivery.getSnapshot())}return seen},
 choose(id){selected=id;sync()},volume(n){ok(session.perform({kind:'volume',value:n}));sync()},
 dispose(){layer.dispose();delivery.dispose();liquid.dispose();assets.dispose();orbit.dispose();canvas.remove()}}
 window.__H=fixture;return JSON.stringify(true)
 })()`)
 async function drag(id,target,during){
  const p=await a.evaluate('JSON.stringify(window.__H.points('+JSON.stringify(id)+','+JSON.stringify(target)+'))')
  await a.at(p.from.x,p.from.y,[{type:'pointerDown',button:0},{type:'pointerMove',x:Math.round(p.from.x+9),y:Math.round(p.from.y),duration:80,origin:'viewport'},{type:'pointerMove',x:Math.round(p.to.x),y:Math.round(p.to.y),duration:180,origin:'viewport'}])
  if(during)await during()
  await a.at(p.to.x,p.to.y,[{type:'pointerUp',button:0}])
 }
 const initial=await a.evaluate('JSON.stringify(window.__H.snapshot())'),pose=await a.evaluate('JSON.stringify(window.__H.pose())')
 await drag('reagent:sop-R1_standard-buffer','reaction',async()=>{await a.evaluate('JSON.stringify(window.__H.finish(3))');assert.deepEqual(await a.evaluate('JSON.stringify(window.__H.pose())'),pose)})
 await a.evaluate('JSON.stringify(window.__H.finish())')
 assert.deepEqual(await a.evaluate('JSON.stringify(window.__H.snapshot())'),initial)
 assert.equal(await a.evaluate('JSON.stringify(window.__H.selected)'),'reagent:sop-R1_standard-buffer')
 assert.equal(await a.evaluate('JSON.stringify(window.__H.emitted)'),0)
 await drag('reagent:sop-R1_standard-buffer','hplc');await a.evaluate('JSON.stringify(window.__H.finish())')
 assert.deepEqual(await a.evaluate('JSON.stringify(window.__H.snapshot())'),initial);assert.equal(await a.evaluate('JSON.stringify(window.__H.emitted)'),0);assert.equal(await a.evaluate('JSON.stringify(window.__H.rejected)'),1)
 let streamCount=0
 for(const role of ['buffer','quercetin']){
  await a.evaluate('JSON.stringify((window.__H.choose("reagent:sop-R1_standard-'+role+'"),window.__H.volume(10),true))')
  const before=await a.evaluate('JSON.stringify(window.__H.snapshot())')
  await drag('pipette','reagent:sop-R1_standard-'+role);await a.evaluate('JSON.stringify(window.__H.finish(40))')
  const pending=await a.evaluate('JSON.stringify(window.__H.snapshot())')
  assert.deepEqual(pending.containers,before.containers);assert.deepEqual(pending.reagentLots,before.reagentLots);assert.equal(await a.evaluate('JSON.stringify(window.__H.session.getView().pending)'),true);assert.equal(await a.evaluate('JSON.stringify(window.__H.session.getView().volumeUl)'),10)
  await drag('pipette','reaction');const frames=await a.evaluate('JSON.stringify(window.__H.finish(40))');assert.ok(frames.some(s=>s.streamVisible));assert.ok(frames.some(s=>s.impactVisible));streamCount++
 }
 const end=await a.evaluate('JSON.stringify(window.__H.snapshot())')
 assert.equal(end.containers.find(c=>c.groupId===end.runs[0].groupIds[0]).nominalVolumeUl.value,20)
 assert.equal(await a.evaluate('JSON.stringify(window.__H.delivery.getSnapshot().completed.length)'),2)
 assert.deepEqual(await a.evaluate('JSON.stringify(window.__H.pose())'),pose)
 await a.evaluate('JSON.stringify((window.__H.dispose(),true))');assert.deepEqual(await a.snapshot(),main)
 await a.evaluate(`(async()=>{
 const T=await import('/node_modules/three/build/three.module.js'),{OrbitControls}=await import('/node_modules/three/examples/jsm/controls/OrbitControls.js'),{createGuidedSceneAdapter}=await import('/src/scene/guidedScene.ts'),{registerPresentationPort}=await import('/src/interaction/presentationPort.ts'),{configureOrbitFeel}=await import('/src/scene/orbitPolicy.ts')
 const canvas=document.createElement('canvas');canvas.style.cssText='position:fixed;left:30px;top:100px;width:600px;height:400px;z-index:20000';document.body.append(canvas)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1.5,.01,30),orbit=new OrbitControls(camera,canvas);configureOrbitFeel(orbit);camera.position.set(0,1.5,2)
 const bench=new T.Mesh(new T.BoxGeometry(1.5,.04,.6));bench.name='lab_bench';bench.position.y=.76;scene.add(bench)
 const entries=[['pipette',-.4,.04],['reaction',.1,.05],['equipment',.35,.2],['reagent:q',-.15,.1],['tip-box',-.45,.1]],objects=new Map()
 for(const [id,x,size]of entries){const o=new T.Mesh(new T.BoxGeometry(size,size*2,size));o.position.set(x,.78+size,0);scene.add(o);objects.set(id,o)}
 const remove=registerPresentationPort(scene,{objectFor:id=>objects.get(id)??null,targets:()=>entries.map(([entityId])=>({entityId,object:objects.get(entityId)})),controls:()=>[],activateControl:()=>({accepted:false,message:'no business port',targetId:'equipment',ruleIds:[]})})
 const adapter=createGuidedSceneAdapter({showMode(){},resetCamera(){},highlightObject(){},dispose(){}},{scene,camera,controls:orbit,canvas}),state={enabled:true,stepKey:'dose',targetId:'reaction',smallStepId:'volume',recommendedLotIds:['q'],reducedMotion:false}
 const sync=()=>adapter.syncPracticalObjects({contextKey:'isolated',mode:'R1_standard',bottles:[],liquidFraction:0,inScene:{phase:'assembling',selectedEntity:'pipette'}})
 sync();adapter.setTeachingGuide(state);adapter.prepareOperation()
 const advance=(n=20)=>{for(let i=0;i<n;i++){adapter.updateCameraControls();adapter.updatePracticalVisuals(.05)}}
 advance();const stepDistance=camera.position.distanceTo(orbit.target),models=entries.map(([id])=>objects.get(id).position.toArray())
 adapter.focusEntity('pipette')
 window.__HC={adapter,camera,orbit,canvas,state,sync,advance,stepDistance,models,positions:()=>entries.map(([id])=>objects.get(id).position.toArray()),pose:()=>({camera:camera.position.toArray(),target:orbit.target.toArray(),d:camera.position.distanceTo(orbit.target)}),dispose(){adapter.dispose();remove();orbit.dispose();canvas.remove()}}
 return JSON.stringify(true)
 })()`)
 const start=await a.evaluate('JSON.stringify(window.__HC.pose())')
 await a.evaluate('JSON.stringify((window.__HC.advance(20),true))')
 const detail=await a.evaluate('JSON.stringify(window.__HC.pose())')
 assert.ok(detail.d<await a.evaluate('JSON.stringify(window.__HC.stepDistance)'));assert.notDeepEqual(detail.camera,start.camera)
 assert.match(await a.evaluate('JSON.stringify(window.__HC.adapter.getCurrentView().label)'),/近看/)
 await a.evaluate('JSON.stringify((window.__HC.adapter.zoomView(1),window.__HC.advance(20),true))')
 const zoomed=await a.evaluate('JSON.stringify(window.__HC.pose())');assert.ok(Math.abs(zoomed.d-Math.max(.18,detail.d*.8))<1e-7);assert.deepEqual(zoomed.target,detail.target)
 await a.evaluate('JSON.stringify((window.__HC.sync(),window.__HC.adapter.setTeachingGuide(window.__HC.state),window.__HC.advance(20),true))');assert.deepEqual(await a.evaluate('JSON.stringify(window.__HC.pose())'),zoomed)
 await a.evaluate('JSON.stringify((window.__HC.adapter.zoomView(-1),window.__HC.advance(20),window.__HC.adapter.returnToStep(),window.__HC.advance(20),true))')
 assert.ok(Math.abs((await a.evaluate('JSON.stringify(window.__HC.pose())')).d-await a.evaluate('JSON.stringify(window.__HC.stepDistance)'))<1e-7)
 assert.deepEqual(await a.evaluate('JSON.stringify(window.__HC.positions())'),await a.evaluate('JSON.stringify(window.__HC.models)'))
 await a.evaluate('JSON.stringify((window.__HC.dispose(),true))');assert.deepEqual(await a.snapshot(),main)
 console.log(JSON.stringify({contextualCloseup:true,toolbarZoomNoFacts:true,radialZoomPersists:true,returnToStep:true,modelsNeverMoved:true,candidateDragSelectsOnly:true,invalidDropNoIntent:true,dragCameraStable:true,actualAspirationNoDebit:true,twoAcceptedStreams:streamCount,mainStoreUntouched:true,gpuVerified:false}))
})
