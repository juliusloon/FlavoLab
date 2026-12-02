import {liquidFocusBounds,beginLiquidCutaway} from './liquidDiagnostics.ts'
import {createContextCloseup} from './contextCloseup.ts'
import type {DemoRequest} from '../interaction/choreographyTypes.ts'
import type {AcceptedVisualReceipt} from './operationFeedback.ts'
import * as THREE from 'three'
import type {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import type {SceneAdapter} from '../lab/sceneAdapter.ts'
import type {PresentedControl} from '../interaction/presentationPort.ts'
import {getPresentationPort} from '../interaction/presentationPort.ts'
import type {SceneOutcome,InSceneView} from '../interaction/inSceneTypes.ts'
import {objectIsVisible} from '../interaction/scenePicking.ts'
import {createGuidedCamera,type CameraPose} from './guidedCamera.ts'
import {createTeachingHighlight} from './teachingHighlight.ts'
import {getStepStationView,getStationViews} from './workstationPlan.ts'
import {applyOrbitMode,frontalStepDirection} from './orbitPolicy.ts'
import {boundsInsideCamera,cameraSafeArea,renderedCameraBounds} from './cameraBounds.ts'
import {fitOperationCamera} from './operationFraming.ts'
import type {CameraMode,CameraRequest} from './cameraPolicy.ts'
export type {CameraMode,CameraRequest} from './cameraPolicy.ts'

export interface TeachingVisualState {enabled:boolean;stepKey:string;targetId:string|null;reducedMotion:boolean;stepId?:string|null;smallStepId?:string|null;recommendedLotIds?:readonly string[]}
export interface TeachingSceneAdapter extends SceneAdapter {
 requestCamera(request:CameraRequest):void
 cancelCamera(reason:string):void
 getCameraState():Readonly<{mode:CameraMode;contextKey:string;stationId:string;flying:boolean;dragging:boolean;entityIds:readonly string[];cancelReason:string|null}>
 onViewClick(listener:(id:string|null)=>void):()=>void
 onDragSelection(listener:(id:string)=>void):()=>void
 focusOverview():void
 prepareOperation():void
 freeCameraView():void
 returnToStep():void
 zoomView(direction:-1|1):void
 cameraMode():'locked'|'free_look'|'free'
 waitForAction(signal:AbortSignal):Promise<void>
 demonstrateAction(request:DemoRequest,signal:AbortSignal):Promise<void>
 cancelActionVisuals():void
 setActionSpeed(speed:1|2):void
 showOperationFeedback(receipt:AcceptedVisualReceipt):void
 focusLiquid(containerId:string):void
 updateCameraControls():void
 setTeachingGuide(state:TeachingVisualState):void
 projectTeachingTarget():{x:number;y:number;visible:boolean}|null
 getPresentedControls():PresentedControl[]
 activatePresentedControl(id:string,contextKey:string):SceneOutcome
}

/** One arbiter, one flight owner; this module has no dispatch or clock port. */
export function createGuidedSceneAdapter(base:SceneAdapter,options:{scene:THREE.Scene;camera:THREE.PerspectiveCamera;controls:OrbitControls;canvas:HTMLCanvasElement}):TeachingSceneAdapter{
 const {scene,camera,controls,canvas}=options,flight=createGuidedCamera(camera,controls),highlight=createTeachingHighlight(scene),abort=new AbortController()
 let state:TeachingVisualState={enabled:false,stepKey:'',targetId:null,reducedMotion:false},disposed=false,elapsed=0
 let currentMode:Parameters<SceneAdapter['showMode']>[0]='R1_standard',contextKey='',view:InSceneView|undefined
 let mode:CameraMode='overview',gesture=false,interacting=false,hasOperation=false,stationId='',lastStepStation='',cancelReason:string|null=null
 let requestSerial=0,lastFitAspect=camera.aspect
 let activeIds:string[]=[],focusId:string|null=null,lastRequestKey='',clearCutaway=()=>{}
 let inspectionReturn:{pose:CameraPose;mode:CameraMode;stationId:string;entityIds:string[];contextKey:string}|null=null
 const pointers=new Set<number>(),resolve=(id:string|null)=>id?getPresentationPort(scene)?.objectFor(id)??null:null
 const closeup=createContextCloseup(scene,id=>resolve(id))
 const liquidFrame=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial())
 liquidFrame.userData.cameraFramingOnly=true
 const preparing=()=>!view||['draft','assembling','configuring','ready'].includes(view.phase)
 const reduced=()=>state.reducedMotion||(canvas.ownerDocument?.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches??false)
 function endInspection(){
  clearCutaway();clearCutaway=()=>{}
  if(canvas.dataset)canvas.dataset.liquidSection='false'
  canvas.dispatchEvent(new CustomEvent('lab:liquid-section',{bubbles:true,detail:{sectioned:false}}))
 }
 function plan(){
  const sample=view?.samples?.find(s=>s.id===view?.selectedSampleId)
  return getStepStationView({smallStepId:state.smallStepId??(state.targetId==='equipment'?'commit':null),stepId:state.stepId,targetId:state.targetId,
   recommendedLotIds:state.recommendedLotIds??[],selectedEntityId:view?.selectedEntity,routeMode:currentMode,
   sampleId:sample?.id,sampleStatus:sample?.status,sampleNextStep:sample?.nextStep,dueEventType:view?.dueEventType})
 }
 function objectsFor(ids:readonly string[]){
  const port=getPresentationPort(scene)
  return [...new Set(ids.flatMap(id=>id==='liquid-inspection'?[liquidFrame]:port?.focusObjects?.(id)??(resolve(id)?[resolve(id)!]:[])))].filter(objectIsVisible)
 }
 function overviewIds(){
  // Explicit route registry only; never all visible scene targets (the shared HPLC stays independent).
  const spec=base.getViewpoints?.().find(v=>v.id==='overview')??getStationViews(currentMode).find(v=>v.id==='overview')!
  return spec.entityIds.filter(id=>!!resolve(id))
 }
 function publish(){
  const locked=mode==='step_locked'&&!gesture
  applyOrbitMode(controls,locked,locked&&!flight.isFlying()?Math.max(.18,camera.position.distanceTo(controls.target)):undefined)
  if(flight.isFlying())controls.maxDistance=100
  if(gesture){controls.enabled=false;controls.enableZoom=false;controls.enableRotate=false;controls.enablePan=false}
  if(canvas.dataset){canvas.dataset.cameraLocked=String(mode==='step_locked');canvas.dataset.cameraViewing=String(mode==='free'||mode==='inspect');canvas.dataset.cameraMode=mode}
 }
 function cancelCamera(reason:string){
  requestSerial++;flight.pause();cancelReason=reason;lastRequestKey=''
  publish()
 }
 function rememberInspection(){
  if(mode!=='inspect')inspectionReturn={pose:flight.getPose(),mode,stationId,entityIds:[...activeIds],contextKey}
 }
 function requestCamera(request:CameraRequest){
  if(disposed||request.contextKey!==contextKey||gesture||interacting)return
  const ids=[...new Set(request.entityIds)],key=contextKey+'|'+request.mode+'|'+ids.join('|')
  if(request.reason==='step-enter'&&stationId===plan().id&&hasOperation)return
  if(request.reason!=='resize'&&request.reason!=='user-return'&&key===lastRequestKey)return
  const objects=objectsFor(ids);if(!objects.length||renderedCameraBounds(objects).isEmpty())return
  requestSerial++
  if(request.reason==='resize'){
   const oldAspect=lastFitAspect;lastFitAspect=camera.aspect
   if(Math.abs(oldAspect-camera.aspect)<.001)return
   if(flight.isFlying())cancelCamera('resize')
   const box=renderedCameraBounds(objects),safe=cameraSafeArea(canvas)
   if(boundsInsideCamera(camera,box,safe))return
   const direction=camera.position.clone().sub(controls.target).normalize(),scratch=camera.clone(),old=camera.clone()
   old.aspect=oldAspect;old.updateProjectionMatrix()
   const previous=fitOperationCamera(old,objects,direction,safe),fit=fitOperationCamera(scratch,objects,direction,safe)
   if(!previous||!fit)return
   // Preserve the student's magnification ratio, including an intentional detail crop.
   const ratio=Math.max(1,fit.distance/previous.distance)
   if(ratio<1.001)return
   const target=controls.target.clone(),distance=camera.position.distanceTo(target)*ratio
   flight.flyPose({position:target.clone().addScaledVector(direction,distance),target,zoom:camera.zoom},{reducedMotion:true,onArrive:publish})
   publish();return
  }
  lastFitAspect=camera.aspect
  if(request.mode==='inspect')rememberInspection()
  else{endInspection();inspectionReturn=null}
  mode=request.mode;activeIds=ids;focusId=request.mode==='inspect'?ids[0]??null:null
  if(request.mode==='step_locked'){stationId=plan().id;lastStepStation=stationId;hasOperation=true}
  else if(request.mode==='overview')stationId='overview'
  else if(request.mode==='transfer_follow')stationId='transport'
  cancelReason=null;lastRequestKey=key
  publish()
  flight.fly(objects,{automatic:false,reducedMotion:reduced(),direction:request.mode==='inspect'&&ids[0]==='liquid-inspection'?new THREE.Vector3(0,.03,1):frontalStepDirection(),
   safeArea:cameraSafeArea(canvas),durationMs:900,onArrive:publish})
  publish()
 }
 function prepareOperation(){
  if(!hasOperation&&preparing())requestCamera({reason:'step-enter',mode:'step_locked',entityIds:plan().entityIds,contextKey})
  // Revisions, volume presets and repeated accepted operations never reclaim student zoom.
 }
 function returnToStep(){
  if(gesture||interacting||disposed)return
  const previous=inspectionReturn,station=plan()
  if(previous&&previous.contextKey===contextKey&&previous.stationId===lastStepStation&&previous.stationId===station.id){
   endInspection();inspectionReturn=null;mode=previous.mode;stationId=previous.stationId;activeIds=[...previous.entityIds];focusId=null;lastRequestKey=''
   publish();flight.flyPose(previous.pose,{reducedMotion:reduced(),onArrive:publish});publish();return
  }
  requestCamera({reason:'user-return',mode:preparing()?'step_locked':'free',entityIds:station.entityIds,contextKey})
  stationId=station.id;lastStepStation=station.id;hasOperation=true
 }
 function manual(){if(!gesture)cancelCamera('manual-input')}
 canvas.addEventListener('pointerdown',event=>{manual();pointers.add(event.pointerId);interacting=true},{capture:true,signal:abort.signal})
 for(const name of ['pointerup','pointercancel'] as const)canvas.addEventListener(name,event=>{pointers.delete(event.pointerId);interacting=pointers.size>0;if(name==='pointercancel')cancelCamera('pointer-cancel')},{capture:true,signal:abort.signal})
 canvas.addEventListener('wheel',event=>{
  if(gesture){event.preventDefault();event.stopImmediatePropagation();return}
  manual()
 },{capture:true,passive:false,signal:abort.signal})
 canvas.addEventListener('lab:camera-operation',event=>{
  const kind=(event as CustomEvent<{kind:string}>).detail?.kind
  if(kind==='drag-start'){flight.stop();gesture=true;publish()}
  else if(kind==='drag-end'){gesture=false;controls.enabled=true;publish()}
  // Control clicks and selections are deliberately camera-neutral.
 },{signal:abort.signal})
 const doc=canvas.ownerDocument,win=doc?.defaultView
 win?.addEventListener('blur',()=>{interacting=false;pointers.clear();gesture=false;controls.enabled=true;cancelCamera('blur')},{signal:abort.signal})
 doc?.addEventListener('visibilitychange',()=>{if(doc.hidden){interacting=false;pointers.clear();gesture=false;controls.enabled=true;cancelCamera('hidden')}},{signal:abort.signal})
 function focusOverview(){requestCamera({reason:'user-return',mode:'overview',entityIds:overviewIds(),contextKey})}
 function focusEntity(id:string){
  // Explicit inspection only. Ordinary picking never calls this port.
  if(!closeup.objects(id,currentMode).length)return
  requestCamera({reason:'inspect',mode:'inspect',entityIds:[id],contextKey})
 }
 return{
  ...base,requestCamera,cancelCamera,prepareOperation,returnToStep,focusOverview,focusEntity,
  getCameraState:()=>Object.freeze({mode,contextKey,stationId,flying:flight.isFlying(),dragging:gesture,entityIds:Object.freeze([...activeIds]),cancelReason}),
  focusLiquid(containerId){
   if(gesture||interacting)return
   const box=liquidFocusBounds(containerId);if(!box)return
   rememberInspection();endInspection()
   const section=beginLiquidCutaway(containerId);clearCutaway=section.restore
   if(canvas.dataset)canvas.dataset.liquidSection=String(section.sectioned)
   canvas.dispatchEvent(new CustomEvent('lab:liquid-section',{bubbles:true,detail:{sectioned:section.sectioned}}))
   liquidFrame.position.copy(box.getCenter(new THREE.Vector3()));liquidFrame.scale.copy(box.getSize(new THREE.Vector3()));liquidFrame.updateMatrixWorld(true)
   requestCamera({reason:'inspect',mode:'inspect',entityIds:['liquid-inspection'],contextKey})
  },
  zoomView(direction){if(gesture||interacting)return;cancelCamera('zoom-button');flight.zoomBy(direction===1?.8:1.25,controls.minDistance,controls.maxDistance,reduced());publish()},
  freeCameraView(){if(gesture)return;cancelCamera('free-view');endInspection();mode='free';publish()},
  cameraMode:()=>mode==='step_locked'?'locked':mode==='free'||mode==='inspect'?'free_look':'free',
  onViewClick(listener){return getPresentationPort(scene)?.onViewClick?.(listener)??(()=>{})},
  onDragSelection(listener){return getPresentationPort(scene)?.onDragSelection?.(listener)??(()=>{})},
  waitForAction(signal){return getPresentationPort(scene)?.actions?.wait(signal)??Promise.resolve()},
  async demonstrateAction(request:DemoRequest,signal:AbortSignal){
   // Long automatic transport uses one corridor fit including its destination and reference,
   // never a second tracker. Manual dragging cannot enter this mode.
   if(['place','quench','process','handoff'].includes(request.kind)&&!reduced())
    requestCamera({reason:'transport',mode:'transfer_follow',entityIds:[request.sourceId??'reaction',request.targetId],contextKey})
   const ownContext=contextKey,ownSerial=requestSerial
   const cancel=()=>{if(contextKey===ownContext&&requestSerial===ownSerial)cancelCamera('action-cancel')};signal.addEventListener('abort',cancel,{once:true})
   try{await(getPresentationPort(scene)?.actions?.demo(request,signal)??Promise.reject(new Error('场景尚未准备好，请稍后重试动作演示。')))}
   finally{signal.removeEventListener('abort',cancel);if(contextKey===ownContext&&requestSerial===ownSerial)cancelCamera('transport-end')}
  },
  cancelActionVisuals(){cancelCamera('action-cancel');getPresentationPort(scene)?.actions?.cancel()},
  setActionSpeed(speed){getPresentationPort(scene)?.actions?.setSpeed(speed)},
  showOperationFeedback(receipt){getPresentationPort(scene)?.operationFeedback?.(receipt)},
  updateCameraControls(){if(!gesture)flight.updateControls()},
  setTeachingGuide(next){
   if(disposed)return
   const wasEnabled=state.enabled
   state=next;base.setGuidanceTarget?.(null)
   if(wasEnabled&&!next.enabled){cancelCamera('guide-disabled');mode='free'}
   const station=plan()
   // Running/due events only update guidance. A student must choose "return/go operate".
   if(next.enabled&&hasOperation&&preparing()&&station.id!==lastStepStation&&!gesture&&!interacting){
    requestCamera({reason:'step-enter',mode:'step_locked',entityIds:station.entityIds,contextKey})
   }
   if(!next.enabled){highlight.beforeUpdate();highlight.update([],null,elapsed,next.reducedMotion)}
   publish()
  },
  setGuidanceTarget(){base.setGuidanceTarget?.(null)},
  highlightEntity(){base.highlightEntity?.(null)},
  highlightObject(){base.highlightObject(null)},
  sceneFeedback(result){highlight.beforeUpdate();base.sceneFeedback?.(result)},
  hoverEntity(id){highlight.beforeUpdate();base.hoverEntity?.(id)},
  resetCamera(){focusOverview()},
  setViewpoint(id){
   const station=getStationViews(currentMode).find(v=>v.id===id)
   if(station)requestCamera({reason:'user-return',mode:id==='overview'?'overview':'inspect',entityIds:station.entityIds,contextKey})
  },
  refitView(){if(disposed||gesture||interacting||!activeIds.length)return;requestCamera({reason:'resize',mode,entityIds:[...activeIds],contextKey})},
  showMode(nextMode){
   cancelCamera('route-change');endInspection();inspectionReturn=null;currentMode=nextMode
   mode='overview';hasOperation=false;stationId='';lastStepStation='';activeIds=[];focusId=null;gesture=false;interacting=false;pointers.clear();controls.enabled=true
   state={...state,enabled:false};highlight.beforeUpdate();highlight.update([],null,elapsed,reduced());base.showMode(nextMode)
   focusOverview();publish()
  },
  syncPracticalObjects(next){
   const changed=next.contextKey!==contextKey,wasPreparing=preparing()
   if(changed){cancelCamera('context-change');endInspection();inspectionReturn=null;contextKey=next.contextKey;lastRequestKey='';lastStepStation='';hasOperation=false}
   view=next.inScene
   highlight.beforeUpdate();base.syncPracticalObjects?.(next)
   if(changed&&mode==='overview'){activeIds=overviewIds();focusOverview()}
   if(wasPreparing&&!preparing()){cancelCamera('run-start');mode='free';publish()}
  },
  getCurrentView(){
   if(mode==='inspect')return{id:'detail:'+(focusId??''),label:focusId==='liquid-inspection'?'液面教学近看':String(resolve(focusId)?.userData.label??'器材原位近看')}
   if(mode==='overview')return{id:'overview',label:'本路线全景'}
   if(mode==='transfer_follow')return{id:'transport',label:'自动搬运 · 来源与目标'}
   const station=plan();return{id:stationId||station.id,label:station.label+(mode==='free'?' · 自由查看':'')}
  },
  getPresentedControls:()=>getPresentationPort(scene)?.controls()??[],
  activatePresentedControl(id,key){return getPresentationPort(scene)?.activateControl(id,key)??{accepted:false,message:'当前器材尚未准备好，请按任务重新选择。',targetId:state.targetId??'reaction',ruleIds:[]}},
  projectTeachingTarget(){
   const object=resolve(state.targetId);if(!object||!objectIsVisible(object))return null
   const bounds=renderedCameraBounds([object]);if(bounds.isEmpty())return null
   const center=bounds.getCenter(new THREE.Vector3());center.y=bounds.max.y+.02;camera.updateMatrixWorld();center.project(camera)
   return{x:(center.x+1)/2,y:(1-center.y)/2,visible:center.z>=-1&&center.z<=1&&Math.abs(center.x)<1.2&&Math.abs(center.y)<1.2}
  },
  updatePracticalVisuals(delta){
   highlight.beforeUpdate();base.updatePracticalVisuals?.(delta);if(!gesture)flight.update(delta)
   if(Number.isFinite(delta)&&delta>=0)elapsed+=Math.min(delta,.25)
   highlight.update(getPresentationPort(scene)?.targets()??[],state.enabled?resolve(state.targetId):null,elapsed,reduced())
  },
  dispose(){if(disposed)return;cancelCamera('dispose');disposed=true;endInspection();abort.abort();pointers.clear();flight.dispose();liquidFrame.geometry.dispose();liquidFrame.material.dispose();closeup.dispose();applyOrbitMode(controls,false);controls.enabled=true;highlight.dispose();base.dispose()},
 }
}
