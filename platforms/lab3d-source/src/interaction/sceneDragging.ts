import {snapToolToAnchor} from './operationAnchors.ts'
import {magneticDropTarget} from './dropMagnet.ts'
import {Easing,Group,Tween} from '@tweenjs/tween.js'
import type {DragHint,DragPreview} from './dragGuidance.ts'
import * as THREE from 'three'
import {DragControls} from 'three/addons/controls/DragControls.js'
import type {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {objectIsVisible,isSelectableHit,pointerNdc,pickSceneEntity,type PickTarget} from './scenePicking.ts'
import type {InSceneIntent,SceneOutcome} from './inSceneTypes.ts'
import type {ControlSpec} from './sceneControls.ts'
export interface DragBinding {id:string;base:THREE.Object3D;proxy:THREE.Mesh;anchor?:THREE.Vector3;followView?:boolean;slide?:(position:THREE.Vector3)=>InSceneIntent}
export function createSceneDragging(options:{
 canvas:HTMLCanvasElement
 camera:THREE.PerspectiveCamera
 orbit:OrbitControls
 getContextKey():string
 getBindings():DragBinding[]
 getTargets():PickTarget[]
 canTouchDrag?(id:string):boolean
 getDropHints?(id:string):DragHint[]
 onPreview?(state:DragPreview):void
 reducedMotion?():boolean
 onControlRejected?(message:string):void
 onDrop?(id:string,target:string|null):SceneOutcome
 hitControl(ndc:THREE.Vector2):ControlSpec|null
 select(id:string):void
 emit(intent:InSceneIntent):SceneOutcome
}){
 const {canvas,camera,orbit}=options,drag=new DragControls([],camera,canvas),abort=new AbortController()
 drag.enabled=false
 drag.recursive=false
 drag.transformGroup=false
 let binding:DragBinding|null=null
 let blocked=false
 let canceling=false
 let activeContext=''
 let pointer=0
 let startX=0
 let startY=0
 let lastX=0
 let lastY=0
 let moved=false
 let control:ControlSpec|null=null
 const returns=new Map<THREE.Object3D,{tween:Tween<THREE.Vector3>;target:THREE.Vector3}>()
 const tweens=new Group()
 let lastAction='idle'
 let outsideNotified=false
 let magnetId:string|null=null
 let visualTime=0
 let hints:DragHint[]=[]
 let active=false
 let replaying=false
 let orbitBefore=true
 let pressType='mouse'
 const releaseTimers=new Set<ReturnType<typeof setTimeout>>()
 function releaseLater(){
  const id=pointer,timer=setTimeout(()=>{
   releaseTimers.delete(timer)
   try{if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)}catch{}
  },0)
  releaseTimers.add(timer)
 }
 const pointers=new Set<number>()
 function cameraOperation(kind:string){canvas.dispatchEvent(new CustomEvent('lab:camera-operation',{detail:{kind}}))}
 const original=new THREE.Vector3()
 const ndc=new THREE.Vector2()
 const ray=new THREE.Raycaster()
 const zones:Array<{target:PickTarget;box:THREE.Box3}>=[]
 function coords(event:PointerEvent){
  lastX=event.clientX
  lastY=event.clientY
  const p=pointerNdc(canvas,lastX,lastY)
  if(p)ndc.copy(p)
 }
 function clearPreview(){magnetId=null;options.onPreview?.({active:false,sourceId:'',source:new THREE.Vector3(),targetId:null,hints:[]})}
 function finishReturns(){
  for(const [object,entry]of returns){
   entry.tween.stop()
   object.position.copy(entry.target)
  }
  returns.clear()
 }
 function restore(animate=false){
  queueMicrotask(()=>{blocked=false})
  if(binding){
   const proxy=binding.proxy,target=original.clone()
   if(animate&&!options.reducedMotion?.()){
    const tween=new Tween(proxy.position,tweens).to({x:target.x,y:target.y,z:target.z},240).easing(Easing.Cubic.Out).onComplete(()=>returns.delete(proxy)).start(visualTime)
    returns.set(proxy,{tween,target})
   }else proxy.position.copy(target)
  }
  binding=null
  active=false
  drag.objects=[]
  drag.enabled=false
  orbit.enabled=orbitBefore
  clearPreview()
  try{if(canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer)}catch{}
 }
 function inside(object:THREE.Object3D,ancestor:THREE.Object3D){for(let node:THREE.Object3D|null=object;node;node=node.parent)if(node===ancestor)return true;return false}
 function dropTarget(){
  if(!binding||Math.abs(ndc.x)>1||Math.abs(ndc.y)>1)return null
  camera.updateMatrixWorld()
  ray.setFromCamera(ndc,camera)
  const rect=canvas.getBoundingClientRect(),magnet=magneticDropTarget(camera,ndc,hints.filter(h=>h.id==='workspace'||zones.some(z=>z.target.entityId===h.id)),rect.width,rect.height,magnetId)
  magnetId=magnet
  if(magnet)return magnet
  for(const hit of ray.intersectObjects(zones.map(z=>z.target.object),true)){
   if(!isSelectableHit(hit)||inside(hit.object,binding.base))continue
   const zone=zones.find(z=>inside(hit.object,z.target.object))
   if(zone)return zone.target.entityId
  }
  return null
 }
 function beginDrag(){
  if(!binding||active)return
  lastAction='dragging:'+binding.id
  cameraOperation('drag-start')
  outsideNotified=false
  active=true
  blocked=true
  orbit.enabled=false
  drag.objects=[binding.proxy]
  drag.enabled=true
  if(!binding.slide)options.select(binding.id)
 }
 canvas.addEventListener('pointerdown',event=>{
  if(canvas.dataset.choreographyBusy==='true'){
   if(binding||control)cancel()
   event.preventDefault()
   event.stopImmediatePropagation()
   return
  }
  if(replaying)return
  pointers.add(event.pointerId)
  if(pointers.size>1){
   cancel()
   return
  }
  if(event.button!==0)return
  finishReturns()
  blocked=false
  control=null
  coords(event)
  startX=lastX
  startY=lastY
  moved=false
  pointer=event.pointerId
  pressType=event.pointerType
  activeContext=options.getContextKey()
  orbitBefore=orbit.enabled
  control=options.hitControl(ndc)
  if(control){
   lastAction='control:'+control.id
   blocked=true
   try{canvas.setPointerCapture(pointer)}catch{}
   event.preventDefault()
   event.stopImmediatePropagation()
   return
  }
  const bindings=options.getBindings().filter(b=>objectIsVisible(b.base))
  bindings.forEach(b=>b.proxy.updateWorldMatrix(true,false))
  camera.updateMatrixWorld()
  ray.setFromCamera(ndc,camera)
  // 先解析可见的语义网格；重叠的包围代理绝不能抢走其他工具的手势。
  const sliderHit=ray.intersectObjects(bindings.filter(b=>b.slide).map(b=>b.proxy),false)[0]
  const picked=pickSceneEntity(camera,ndc,options.getTargets())
  binding=sliderHit?bindings.find(b=>b.proxy===sliderHit.object)??null:bindings.find(b=>b.id===picked)??null
  // 触摸先选中器材；之后在已选工具上的手势才可拖动，空白或未选中的手势用于旋转视角。
  if(binding&&pressType==='touch'&&!binding.slide&&orbit.enableRotate!==false&&!options.canTouchDrag?.(binding.id))binding=null
  if(!binding){
   lastAction='no-binding'
   return
  }
  lastAction='pressed:'+binding.id
  original.copy(binding.proxy.position)
  if(pressType!=='touch'||options.canTouchDrag?.(binding.id))orbit.enabled=false
  zones.length=0
  for(const target of options.getTargets().filter(t=>objectIsVisible(t.object)&&!inside(t.object,binding!.base))){
   target.object.updateWorldMatrix(true,true)
   zones.push({target,box:new THREE.Box3().setFromObject(target.object)})
  }
  hints=options.getDropHints?.(binding.id)??[]
  if(binding.slide)beginDrag()
  try{canvas.setPointerCapture(pointer)}catch{}
 },{capture:true,signal:abort.signal})
 canvas.addEventListener('pointermove',event=>{
  if(canvas.dataset.choreographyBusy==='true'){
   if(binding||control)cancel()
   return
  }
  if(replaying||event.pointerId!==pointer)return
  coords(event)
  moved ||= Math.hypot(lastX-startX,lastY-startY)>5
  if(binding&&!active&&moved){
   if(activeContext!==options.getContextKey()){
    cancel()
    return
   }
   beginDrag()
   // 手势确认为拖动后，才把原始 pointerdown 补发给 DragControls。
   replaying=true
   try{canvas.dispatchEvent(new PointerEvent('pointerdown',{pointerId:pointer,pointerType:pressType,clientX:startX,clientY:startY,button:0,buttons:1,bubbles:true}))}
   finally{replaying=false}
  }
 },{capture:true,signal:abort.signal})
 canvas.addEventListener('pointerup',event=>{
  if(canvas.dataset.choreographyBusy==='true'){
   pointers.delete(event.pointerId)
   if(binding||control)cancel()
   event.preventDefault()
   event.stopImmediatePropagation()
   return
  }
  if(replaying)return
  pointers.delete(event.pointerId)
  if(event.pointerId!==pointer)return
  coords(event)
  moved ||= Math.hypot(lastX-startX,lastY-startY)>5
  if(control){
   event.preventDefault()
   event.stopImmediatePropagation()
   if(!moved&&activeContext===options.getContextKey()){
    if(control.enabled){
     cameraOperation('control')
     options.emit({...control.intent,contextKey:activeContext})
    }
    else options.onControlRejected?.(control.reason??'当前操作尚未开放，请先完成本步准备。')
   }
   control=null
   queueMicrotask(()=>{blocked=false})
   releaseLater()
   return
  }
  if(binding&&!active){
   binding=null
   drag.objects=[]
   drag.enabled=false
   orbit.enabled=orbitBefore
   releaseLater()
  }
 },{capture:true,signal:abort.signal})
 drag.addEventListener('drag',()=>{
  if(active&&(Math.abs(ndc.x)>1||Math.abs(ndc.y)>1)&&!outsideNotified){
   outsideNotified=true
   options.onControlRejected?.('器材已移出操作区域，请移回发光落点；按 Esc 可取消本次拖动。')
  }
  if(binding&&active&&moved&&!binding.slide&&activeContext===options.getContextKey()){
   const target=dropTarget(),hint=hints.find(h=>h.id===target)
   if(hint){
    if(binding.anchor)snapToolToAnchor(binding.proxy,binding.anchor,hint.point.clone().add(new THREE.Vector3(0,0.015,0)))
    else binding.proxy.position.copy(binding.base.worldToLocal(hint.point.clone().add(new THREE.Vector3(0,0.004,0))))
   }
   options.onPreview?.({active:true,sourceId:binding.id,source:binding.proxy.getWorldPosition(new THREE.Vector3()),targetId:dropTarget(),hints})
  }
  if(active&&binding?.slide&&activeContext===options.getContextKey())options.emit({...binding.slide(binding.proxy.position),contextKey:activeContext})
 })
 drag.addEventListener('dragend',()=>{
  queueMicrotask(()=>{
   blocked=false
   cameraOperation('drag-end')
  })
  const current=binding
  if(!current)return
  if(canvas.dataset.choreographyBusy==='true'||canceling||!moved||activeContext!==options.getContextKey()){
   restore()
   return
  }
  if(current.slide){
   binding=null
   active=false
   drag.objects=[]
   drag.enabled=false
   orbit.enabled=orbitBefore
   return
  }
  const targetId=dropTarget()
  lastAction='drop:'+current.id+'->'+targetId
  clearPreview()
  const result=options.onDrop?options.onDrop(current.id,targetId):options.emit({kind:'drop',entityId:current.id,targetId,contextKey:activeContext})
  if(result.accepted&&current.id==='pipette'&&targetId){
   // 保留捕获的偏移／锚点摆放；已接受回执的动画由动画节点负责。
   binding=null
   active=false
   drag.objects=[]
   drag.enabled=false
   orbit.enabled=orbitBefore
   return
  }
  restore(true)
 })
 function cancel(){
  queueMicrotask(()=>cameraOperation('drag-end'))
  finishReturns()
  clearPreview()
  control=null
  canceling=true
  if(binding&&active){
   drag.enabled=true
   canvas.dispatchEvent(new Event('pointerleave'))
  }
  restore()
  pointers.clear()
  pointer=0
  canceling=false
  blocked=true
 }
 canvas.addEventListener('wheel',()=>{if(binding||control)cancel()},{capture:true,passive:true,signal:abort.signal})
 const doc=canvas.ownerDocument,win=doc?.defaultView
 win?.addEventListener('blur',cancel,{signal:abort.signal})
 doc?.addEventListener('visibilitychange',()=>{if(doc.hidden)cancel()},{signal:abort.signal})
 win?.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&(binding||control)){
   event.preventDefault()
   cancel()
  }
 },{signal:abort.signal})
 canvas.addEventListener('lostpointercapture',()=>{if(binding&&active)cancel()},{signal:abort.signal})
 canvas.addEventListener('pointercancel',event=>{
  pointers.delete(event.pointerId)
  cancel()
 },{capture:true,signal:abort.signal})
 return{
  getSnapshot:()=>({lastAction,pressedPointers:pointers.size,binding:binding?.id??null,active,moved,magnetId,controlId:control?.id??null}),
  isBlocked:()=>blocked,
  cancel,
  update(delta:number){
   if(Number.isFinite(delta)&&delta>=0){
    visualTime+=Math.min(delta,0.25)*1000
    tweens.update(visualTime)
   }
  },
  dispose(){
   cancel()
   releaseTimers.forEach(clearTimeout)
   releaseTimers.clear()
   pointers.clear()
   tweens.removeAll()
   abort.abort()
   drag.dispose()
   orbit.enabled=orbitBefore
  }
 }
}
