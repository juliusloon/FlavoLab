import {createDeliveryFeedback} from '../scene/deliveryFeedback.ts'
import {createLiquidTween} from '../scene/liquidTween.ts'
import {ensureInteractionLayers} from './interactionLayers.ts'
import * as THREE from 'three'
import {createPipetteFeedback} from '../scene/pipetteFeedback.ts'
import {createOperationFeedback} from '../scene/operationFeedback.ts'
import {createProfileLiquid} from '../scene/liquidMesh.ts'
import type {AcceptedVisualReceipt} from '../scene/operationFeedback.ts'
import type {DemoRequest,VisualActionPort} from './choreographyTypes.ts'
import {aborted,delayAction} from './operationOrchestrator.ts'
/** 纯视觉动作库：不持有 Store、intent 或 dispatch 端口。 */
export function createActionChoreography(options:{
 scene:THREE.Scene;objectFor(id:string):THREE.Object3D|null
 liquid():ReturnType<typeof createProfileLiquid>|undefined
 accept(receipt:AcceptedVisualReceipt):void;busy():boolean;settle():void
 tick(delta:number):void;setSpeed(speed:1|2):void
 reduced():boolean;headless():boolean
}):VisualActionPort&{update(delta:number):void;dispose():void}{
 let speed:1|2=1
 let disposed=false
 let cleanup:(()=>void)|null=null
 let demoTick:((delta:number)=>void)|null=null
 async function until(check:()=>boolean,signal:AbortSignal,tick?:(delta:number)=>void){
  let elapsed=0
  while(check()){
   if(disposed||signal.aborted)throw aborted()
   if(elapsed>30000)throw new Error('动作演示未及时结束，请停止后重试；已接受的记录保留。')
   if(options.headless()){
    (tick??options.tick)(0.1)
    elapsed+=100
    await delayAction(0,signal)
   }
   else{
    await delayAction(16,signal)
    elapsed+=16
   }
  }
  if(signal.aborted||disposed)throw aborted()
 }
 async function demo(request:DemoRequest,signal:AbortSignal){
  await until(options.busy,signal)
  const root=new THREE.Group()
  root.name='unrecorded_action_demonstration'
  root.userData.guidanceOnly=true
  root.userData.notice='动作演示·不计入实验'
  options.scene.add(root)
  const proxies:THREE.Mesh[]=[]
  const profiles=new WeakMap<THREE.Object3D,{profile:Array<{radius:number;y:number}>;bottomY:number}>()
  const level=createLiquidTween()
  const hidden=new Map<THREE.Object3D,boolean>()
  const ownedLiquids:Array<ReturnType<typeof createProfileLiquid>>=[]
  let delivery:ReturnType<typeof createDeliveryFeedback>|null=null
  let pipette:ReturnType<typeof createPipetteFeedback>|null=null
  let feedback:ReturnType<typeof createOperationFeedback>|null=null
  let cleaned=false
  const clean=()=>{
   if(cleaned)return
   cleaned=true
   delivery?.dispose()
   pipette?.dispose()
   feedback?.dispose()
   level.dispose()
   ownedLiquids.forEach(l=>l.dispose())
   for(const p of proxies){p.geometry.dispose();(p.material as THREE.Material).dispose()}
   hidden.forEach((visible,object)=>{object.visible=visible})
   hidden.clear()
   root.removeFromParent()
   // 克隆网格与活场景共享不可变资产，绝不可 dispose 这些共享资产。
   demoTick=null
   if(cleanup===clean)cleanup=null
  }
  cleanup=clean
  function clone(id:string){
   const object=options.objectFor(id)
   if(!object)return null
   object.updateWorldMatrix(true,true)
   const originalBody=object.getObjectByName('practical_liquid')
   const shape=originalBody instanceof THREE.Mesh&&originalBody.geometry instanceof THREE.LatheGeometry?{profile:originalBody.geometry.parameters.points.slice(1).filter((p,i,points)=>i===0||p.y>points[i-1].y).map(p=>({radius:p.x,y:p.y})),bottomY:originalBody.parent?.position.y??0}:null
   const copy=object.clone(true),remove:THREE.Object3D[]=[]
   copy.traverse(n=>{if(['liquid_anchor','teaching_pipette_tip','teaching_liquid_ripple'].includes(n.name))remove.push(n)})
   remove.forEach(n=>n.removeFromParent())
   if(shape)profiles.set(copy,shape)
   object.matrixWorld.decompose(copy.position,copy.quaternion,copy.scale)
   copy.visible=true
   root.add(copy)
   hidden.set(object,object.visible)
   object.visible=false
   return copy
  }
  function liquid(object:THREE.Object3D|null,fraction:number){
   if(!object)return undefined
   const original=options.liquid()
   const shape=profiles.get(object)
   const profile=shape?.profile??original?.table.points??[{radius:0.006,y:0},{radius:0.006,y:0.04}]
   const l=createProfileLiquid({profile,bottomY:shape?.bottomY??original?.getSnapshot().bottomY??0,color:request.transfer?.color??'#b8d9ed'})
   l.setFraction(fraction)
   object.add(l.anchor)
   ownedLiquids.push(l)
   return l
  }
  try{
   const vessel=clone(request.sourceId?.startsWith('sample:')?request.sourceId:'reaction')
   const vesselLiquid=liquid(vessel,request.kind==='transfer'?0:0.35)
   let pulse=0
   if(request.kind==='transfer'){
    const gunRoot=clone('pipette')
    const gun=gunRoot?.getObjectByName('pipette_1')??gunRoot
    const box=clone('tip-box')
    const source=request.sourceId?clone(request.sourceId):null
    if(gun)proxies.push(ensureInteractionLayers(gun).position)
    const stock=liquid(source,0.55)
    delivery=createDeliveryFeedback({scene:root,target:()=>vessel,liquid:()=>vesselLiquid,reduced:options.reduced})
    delivery.reset('illustration')
    pipette=createPipetteFeedback({pipette:()=>gun,tipBox:()=>box,source:()=>source,vessel:()=>vessel,sourceLiquid:()=>stock,onDemoDispense:transfer=>delivery?.demonstrate('reaction',transfer),reduced:options.reduced})
    level.setTarget(0,true)
    demoTick=delta=>{
     pipette?.update(delta*speed)
     level.update(delta*speed)
     vesselLiquid?.setFraction(level.getSnapshot().fraction)
     stock?.updatePlane()
     delivery?.update(delta*speed)
    }
    pipette.sync('demonstration',false,false)
    pipette.sync('demonstration',true,false)
    await until(pipette.isBusy,signal,d=>demoTick?.(d))
    pipette.demonstrate('aspirate',request.transfer)
    await until(pipette.isBusy,signal,d=>demoTick?.(d))
    pipette.demonstrate('addition',request.transfer)
    // 仅为无量纲示意，绝不代表真实样品体积或浓度。
    level.setTarget(0.35,options.reduced())
    await until(()=>pipette!.isBusy()||level.getSnapshot().playing||!!delivery?.isBusy(),signal,d=>demoTick?.(d))
   }else if(request.kind==='mix'){
    if(vessel)proxies.push(ensureInteractionLayers(vessel).position)
    feedback=createOperationFeedback({vessel:()=>vessel,pipette:()=>null,liquid:()=>vesselLiquid,running:()=>false,reducedMotion:options.reduced})
    demoTick=delta=>feedback?.update(delta*speed)
    feedback.demonstrate('mix')
    await until(feedback.isBusy,signal,d=>demoTick?.(d))
   }else{
    const target=clone(request.targetId),rest=vessel?.position.clone()
    const destination=target?new THREE.Box3().setFromObject(target).getCenter(new THREE.Vector3()):rest
    demoTick=delta=>{
     pulse=Math.min(1,pulse+Math.min(delta*speed,0.1)/0.8)
     if(vessel&&rest&&destination&&!options.reduced())vessel.position.lerpVectors(rest,destination,THREE.MathUtils.smoothstep(pulse,0,1))
     vesselLiquid?.updatePlane()
    }
    await until(()=>pulse<1,signal,d=>demoTick?.(d))
   }
  }finally{clean()}
 }
 return{
  accept(receipt){if(!disposed)options.accept(receipt)},
  wait:signal=>until(options.busy,signal),
  demo,
  update(delta){if(!disposed&&Number.isFinite(delta)&&delta>=0)demoTick?.(delta)},
  cancel(){
   cleanup?.()
   options.settle()
  },
  setSpeed(value){
   speed=value
   options.setSpeed(value)
  },
  dispose(){
   if(disposed)return
   disposed=true
   cleanup?.()
   options.settle()
   options.setSpeed(1)
  },
 }
}
