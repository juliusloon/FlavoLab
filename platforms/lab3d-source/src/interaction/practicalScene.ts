import {createTransferTools} from '../scene/transferTools.ts'
import {registerLiquidDiagnostics,type LiquidBinding} from '../scene/liquidDiagnostics.ts'
import {createDeliveryFeedback} from '../scene/deliveryFeedback.ts'
import {createActionChoreography} from './actionChoreography.ts'
import {defaultLiquidColor} from './liquidPalette.ts'
import {Group as TweenGroup,Tween,Easing} from '@tweenjs/tween.js'
import {createOperationFeedback} from '../scene/operationFeedback.ts'
import {createInoculationFeedback} from '../scene/inoculationFeedback.ts'
import {registerPresentationPort} from './presentationPort.ts'
import { createInSceneLayer } from './inSceneLayer.ts'
import type { InSceneView } from './inSceneTypes.ts'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import * as THREE from 'three'
import type { RouteMode } from '../lab/types.ts'
import { attachScenePicking, objectIsVisible, type PickTarget, type SceneHover } from './scenePicking.ts'
import { createRenderAssets, createVessel, disposeUnsharedTree, type RenderAssets, type VesselModel } from '../scene/renderAssets.ts'
import { createProfileLiquid } from '../scene/liquidMesh.ts'
import { createLiquidTween } from '../scene/liquidTween.ts'
import { createInstrumentFeedback, type InstrumentRig } from '../scene/instrumentMotion.ts'
import { createHoverFeedback } from '../scene/hoverFeedback.ts'
import type { RadialPoint } from '../scene/vesselGeometry.ts'

export interface SceneBottle { entityId:string;label:string;color:string;recommended:boolean;schematic?:boolean;presentation?:'bottle'|'enzyme_tube' }
export interface PracticalSceneView {
  contextKey:string;mode:RouteMode;bottles:SceneBottle[];liquidFraction:number|null
  liquidBinding?:LiquidBinding
  liquidColor?:string
  inScene?:InSceneView
  deviceState?:{placed:boolean;running:boolean;setpointC:number|null}
}
export interface ProjectedEntity {entityId:string;label:string;x:number;y:number;visible:boolean}
export interface LiquidTarget {object:THREE.Object3D;radius:number;bottomY:number;height:number;profile?:readonly RadialPoint[];setCapacity?(capacityUl:number|null):void;color?:THREE.ColorRepresentation}
// 为旧标量工具的调用方保留；实际液面已改用自持 Tween 组。
export function advanceLiquidLevel(current:number,target:number,deltaSeconds:number):number{
  if(![current,target,deltaSeconds].every(Number.isFinite)||deltaSeconds<0)return current
  const result=current+(target-current)*(1-Math.exp(-Math.min(deltaSeconds,0.1)/0.18))
  return Math.abs(result-target)<0.0001?target:result
}
export function createPracticalScene(options:{
  scene:THREE.Scene;camera:THREE.PerspectiveCamera;canvas?:HTMLCanvasElement
  staticTargets:Array<PickTarget&{label:string}>;liquids:ReadonlyMap<RouteMode,LiquidTarget>
  assets?:RenderAssets;devices?:ReadonlyMap<RouteMode,InstrumentRig>;rotor?:THREE.Object3D
  enzymeRack?:{root:THREE.Group;slots:readonly THREE.Vector3[]};orbit?:OrbitControls
}){
  const assets=options.assets??createRenderAssets(),ownsAssets=!options.assets,station=new THREE.Group()
  station.name='practical_reagent_station'
  station.position.y=0.79
  const bottles=new Map<string,{object:THREE.Group;label:string;model:VesselModel;liquid:ReturnType<typeof createProfileLiquid>}>()
  const viewClickListeners=new Set<(id:string|null)=>void>(),dragSelectionListeners=new Set<(id:string)=>void>()
  const pickListeners=new Set<(id:string)=>void>(),hoverListeners=new Set<(event:SceneHover&{label:string})=>void>()
  const hover=createHoverFeedback(),tween=createLiquidTween(),levels=new Map<RouteMode,ReturnType<typeof createProfileLiquid>>()
  const shared=new Map<THREE.Object3D,ReturnType<typeof createProfileLiquid>>()
  const liquidDiagnosticsDisposers:Array<()=>void>=[]
  let boundLiquid:LiquidBinding|undefined
  const deviceByRig=new Map<InstrumentRig,ReturnType<typeof createInstrumentFeedback>>(),devices=new Map<RouteMode,ReturnType<typeof createInstrumentFeedback>>()
  for(const [route,rig]of options.devices??[]){
    let controller=deviceByRig.get(rig)
    if(!controller){controller=createInstrumentFeedback(rig);deviceByRig.set(rig,controller)}
    devices.set(route,controller)
  }
  let mode:RouteMode='R1_standard',contextKey='',bottleSignature='',selectedId:string|null=null,disposed=false,qualityTime=0
  const enzymeTweens=new TweenGroup(),enzymeTargets=new Map<string,THREE.Vector3>()
  let enzymeTime=0
  let reducedMotion=false,visualSpeed:1|2=1
  let deviceState={placed:false,running:false,setpointC:null as number|null}
  const cart=new THREE.Group()
  cart.name='fermenter_reagent_cart'
  cart.visible=false
  const top=new THREE.Mesh(assets.geometry('cart-top',()=>new THREE.BoxGeometry(1.05,0.035,0.55)),assets.metal(0xc8d6d2))
  top.position.set(-0.25,0.75,0.26)
  cart.add(top)
  for(const x of[-0.7,0.2])for(const z of[0.06,0.46]){
    const leg=new THREE.Mesh(assets.geometry('cart-leg',()=>new THREE.BoxGeometry(0.035,0.73,0.035)),assets.metal(0xc8d6d2))
    leg.position.set(x,0.365,z)
    cart.add(leg)
  }
  options.scene.add(station,cart)
  for(const [route,spec]of options.liquids){
    let liquid=shared.get(spec.object)
    if(!liquid){
      const profile=spec.profile??[{radius:spec.radius,y:0},{radius:spec.radius,y:spec.height}]
      liquid=createProfileLiquid({profile,bottomY:spec.bottomY,color:defaultLiquidColor(route),assets,key:'reactor-'+route})
      spec.object.add(liquid.anchor);shared.set(spec.object,liquid)
      const registeredLiquid=liquid
      liquidDiagnosticsDisposers.push(registerLiquidDiagnostics(spec.object,()=>levels.get(mode)===registeredLiquid?{binding:boundLiquid,liquid:registeredLiquid,model:spec.object}:undefined))
    }
    levels.set(route,liquid)
  }
  let inScene:ReturnType<typeof createInSceneLayer>|null=null
  const transferTools=createTransferTools(options.scene,assets)
  let transferTool:'micropipette'|'graduated_pipette'|'teaching_dispenser'='micropipette'
  const targets=():PickTarget[]=>[...options.staticTargets.filter(t=>t.entityId!=='pipette'||transferTool==='micropipette'),...(transferTools.object()?[{entityId:'pipette',object:transferTools.object()!}]:[]),...[...bottles].map(([entityId,entry])=>({entityId,object:entry.object})),...(inScene?.samples()??[])]
  const objectFor=(id:string):THREE.Object3D|null=>id==='pipette'&&transferTools.object()?transferTools.object():id==='reagents'?station:id==='injection-tray'?options.scene.getObjectByName('HPLC_injection_tray')??null:targets().find(t=>t.entityId===id&&objectIsVisible(t.object))?.object??null
  const operationFeedback=createOperationFeedback({
    vessel:()=>options.liquids.get(mode)?.object??null,pipette:()=>{const p=objectFor('pipette');return p?.getObjectByName('pipette_1')??p},
    liquid:()=>levels.get(mode),running:()=>deviceState.running,reducedMotion:()=>reducedMotion,
  })
  const additionGates=new Set<string>(),visualReceipts=new Set<string>()
  const delivery=createDeliveryFeedback({scene:options.scene,target:objectFor,liquid:id=>id==='reaction'?levels.get(mode):inScene?.sampleLiquid(id),reduced:()=>reducedMotion})
  const inoculationFeedback=createInoculationFeedback(options.scene)
  const labelFor=(id:string|null)=>id?bottles.get(id)?.label??options.staticTargets.find(t=>t.entityId===id&&objectIsVisible(t.object))?.label??'':''
  function hoverEntity(id:string|null):void{if(!disposed)hover.set(id?objectFor(id):null)}
  inScene=createInSceneLayer({...options,assets,
    onDispense(receipt,origin){additionGates.delete(receipt.id);delivery.play(receipt,origin)},
    onSettled(receipt){additionGates.delete(receipt.id);delivery.settle(receipt);const v=tween.getSnapshot();tween.setTarget(v.known?v.target:null,true);updateLiquid()},
    objectFor,targets,stockLiquidFor:lotId=>bottles.get('reagent:'+lotId)?.liquid,
    select(id){for(const listener of [...dragSelectionListeners])listener(id)}})
  const actions=createActionChoreography({
    scene:options.scene,objectFor,liquid:()=>levels.get(mode),
    accept(receipt){
      if(receipt.accepted!==true||receipt.contextKey!==contextKey||visualReceipts.has(receipt.id))return
      visualReceipts.add(receipt.id)
      if(visualReceipts.size>512)visualReceipts.delete(visualReceipts.values().next().value!)
      if(receipt.kind==='addition'&&receipt.pipette!==false)additionGates.add(receipt.id)
      operationFeedback.play(receipt)
      inScene?.playReceipt(receipt)
      if(receipt.pipette===false)delivery.play(receipt)
      if(receipt.kind==='inoculate')inoculationFeedback.play(objectFor('inoculation'),objectFor('reaction'),reducedMotion)
    },
    busy:()=>delivery.isBusy()||!!inScene?.isAnimating()||operationFeedback.isBusy()||inoculationFeedback.isBusy()||[...deviceByRig.values()].some(c=>c.isBusy())||tween.getSnapshot().playing||enzymeTweens.getAll().some(t=>t.isPlaying()),
    settle(){
      inScene?.settleVisual()
      additionGates.clear()
      delivery.clear()
      deviceByRig.forEach(c=>c.settle())
      const v=tween.getSnapshot()
      tween.setTarget(v.known?v.target:null,true)
      enzymeTweens.removeAll()
      for(const [id,destination]of enzymeTargets)bottles.get(id)?.object.position.copy(destination)
      operationFeedback.reset(contextKey)
      updateLiquid()
    },
    tick:updateVisual,setSpeed(speed){visualSpeed=speed},reduced:()=>reducedMotion,
    headless:()=>!!options.canvas?.ownerDocument?.getElementById('viewport-unavailable'),
  })
  const unregisterPresentation=registerPresentationPort(options.scene,{actions,objectFor,targets,controls:inScene.describe,activateControl:inScene.activateControl,operationFeedback:actions.accept,
    onViewClick(listener){viewClickListeners.add(listener);return()=>{viewClickListeners.delete(listener)}},
    onDragSelection(listener){dragSelectionListeners.add(listener);return()=>{dragSelectionListeners.delete(listener)}},
    focusObjects:inScene.focusObjects})
  const picking=options.canvas?attachScenePicking({canvas:options.canvas,camera:options.camera,getTargets:targets,isBlocked:()=>options.canvas?.dataset.choreographyBusy==='true'||(inScene?.isBlocked()??false),getContextKey:()=>contextKey,
    onPick(id){
      for(const listener of[...pickListeners])listener(id)
      for(const listener of[...viewClickListeners])listener(id)
    },
    onBlank(){for(const listener of[...viewClickListeners])listener(null)},
    onHover(event){
      if(disposed)return
      hoverEntity(event.entityId)
      for(const listener of[...hoverListeners])listener({...event,label:labelFor(event.entityId)})
    },
  }):null
  function updateLiquid():void{
    const visual=tween.getSnapshot(),active=levels.get(mode)
    for(const liquid of shared.values()){
      if(liquid!==active){liquid.setFraction(null)}
    }
    if(!active)return
    active.setFraction(visual.known&&objectIsVisible(active.anchor.parent!)?visual.fraction:null)
    active.body.userData.targetFraction=visual.target
    active.body.userData.contextKey=contextKey
  }
  function sync(view:PracticalSceneView):void{
    if(disposed)return
    const changed=contextKey!==view.contextKey||mode!==view.mode
    if(changed){
      additionGates.clear()
      delivery.reset(view.contextKey)
      enzymeTweens.removeAll()
      enzymeTargets.clear()
      operationFeedback.reset(view.contextKey)
      inScene?.resetVisualDrags()
      hover.clear()
    }
    reducedMotion=view.inScene?.guidance?.reducedMotion??false
    contextKey=view.contextKey
    mode=view.mode
    boundLiquid=view.liquidBinding
    options.liquids.get(mode)?.setCapacity?.(boundLiquid?.capacityUl??null)
    tween.setTarget(view.liquidFraction,changed||reducedMotion)
    if(view.liquidColor)levels.get(mode)?.setColor(view.liquidColor,changed||reducedMotion)
    deviceState=view.deviceState??{placed:false,running:false,setpointC:null}
    const activeDevice=devices.get(mode)
    for(const controller of deviceByRig.values())controller.setState(controller===activeDevice?{...deviceState,reducedMotion,animatePlacement:!changed}:{placed:false,running:false,setpointC:null,reducedMotion})
    station.position.x=mode==='R3_fermenter'?-0.95:0
    station.position.z=mode==='R3_fermenter'?0.05:0
    cart.position.x=station.position.x
    cart.position.z=station.position.z
    cart.visible=mode==='R3_fermenter'
    const signature=JSON.stringify(view.bottles.map(b=>[b.entityId,b.label,b.color,b.schematic,b.presentation]))
    if(signature!==bottleSignature){
      hover.clear()
      for(const entry of bottles.values()){
        entry.liquid.dispose()
        entry.object.removeFromParent()
        disposeUnsharedTree(entry.object)
      }
      bottles.clear()
      bottleSignature=signature
      let bottleIndex=0,enzymeIndex=0
      for(const [index,bottle]of view.bottles.entries()){
        const enzyme=bottle.presentation==='enzyme_tube'&&!!options.enzymeRack
        const title=['槲皮素','芦丁','UDP'].includes(bottle.label)?bottle.label+'母液':bottle.label
        const model=createVessel(assets,{name:'practical_reagent_'+index,kind:enzyme?'tube':'bottle',radius:enzyme?0.009:0.027,height:enzyme?0.043:0.12,capColor:enzyme?0xf5f7ef:bottle.color,closure:enzyme?'hinged':'screw',
          appearance:enzyme?'polypropylene':/槲皮素|芦丁/.test(bottle.label)?'amber':'glass',label:{title,subtitle:bottle.schematic?'模拟试剂':'按批次资料核对',footer:'请勿作为实测读数'}})
        const object=model.group
        object.userData.entityId=bottle.entityId
        object.userData.label=bottle.label
        object.userData.presentation=enzyme?'enzyme_tube':'bottle'
        object.userData.lotId=bottle.entityId.replace(/^reagent:/,'')
        if(enzyme){
          object.position.copy(options.enzymeRack!.slots[enzymeIndex++%options.enzymeRack!.slots.length])
          options.enzymeRack!.root.add(object)
        }
        else{
          object.position.set(-0.43+(bottleIndex%3)*0.16+(Math.floor(bottleIndex/3)%2)*0.08,0,-0.04+Math.floor(bottleIndex/3)*0.18)
          bottleIndex++
          station.add(object)
        }
        const liquid=createProfileLiquid({profile:model.profile,assets,key:enzyme?'stock-enzyme-tube':'stock-bottle',color:bottle.color})
        liquid.body.userData.schematicOnly=true
        // 库存液位只是带标签的教学示意；瓶容量未知，绝不能据此推算定量库存读数。
        liquid.setFraction(null)
        object.add(liquid.anchor)
        bottles.set(bottle.entityId,{object,label:bottle.label,model,liquid})
      }
    }
    let enzymeSlot=0
    for(const bottle of view.bottles){
      const entry=bottles.get(bottle.entityId)
      if(entry){entry.object.userData.recommended=bottle.recommended
        if(entry.object.userData.presentation==='enzyme_tube'&&options.enzymeRack){
          const slot=options.enzymeRack.slots[enzymeSlot++%options.enzymeRack.slots.length]
          const destination=slot.clone()
          if(view.inScene?.retrievedLotIds.includes(String(entry.object.userData.lotId))){destination.y=0.012;destination.z+=0.18}
          const previous=enzymeTargets.get(bottle.entityId)
          if(!previous||!previous.equals(destination)){
            enzymeTargets.set(bottle.entityId,destination)
            if(changed||!previous||reducedMotion)entry.object.position.copy(destination)
            else new Tween(entry.object.position,enzymeTweens).to({x:destination.x,y:destination.y,z:destination.z},400).easing(Easing.Cubic.InOut).start(enzymeTime)
          }}
      }
    }
    updateLiquid()
    qualityTime=1
    transferTool=view.inScene?.preparation?.tool??'micropipette'
    transferTools.sync(transferTool,options.liquids.get(mode)?.object??null,view.inScene?.volumeUl)
    const originalTool=options.staticTargets.find(t=>t.entityId==='pipette')?.object
    if(originalTool)originalTool.visible=transferTool==='micropipette'
    if(view.inScene)inScene?.sync(view.inScene)
  }
  const position=new THREE.Vector3()
  function updateQuality():void{
    let budget=6
    const ordered=[...bottles.entries()].sort(([a,aa],[b,bb])=>Number(b===selectedId)-Number(a===selectedId)||Number(!!bb.object.userData.recommended)-Number(!!aa.object.userData.recommended))
    for(const [,entry]of ordered){
      entry.object.getWorldPosition(position)
      const core=objectIsVisible(entry.object)&&options.camera.position.distanceToSquared(position)<3.7*3.7&&budget>0
      entry.model.setQuality(core)
      if(core)budget--
    }
  }
  function updateVisual(deltaSeconds:number){
    deltaSeconds*=visualSpeed
    if(disposed||!Number.isFinite(deltaSeconds)||deltaSeconds<0)return
    if(!additionGates.size)tween.update(deltaSeconds)
    for(const controller of deviceByRig.values())controller.update(deltaSeconds)
    if(mode==='R3_fermenter'&&deviceState.running&&options.rotor)options.rotor.rotation.y+=Math.min(deltaSeconds,0.1)*5
    enzymeTime+=Math.max(0,Math.min(deltaSeconds,0.1))*1000
    enzymeTweens.update(enzymeTime)
    updateLiquid()
    for(const liquid of shared.values())liquid.updateColor(deltaSeconds,reducedMotion)
    operationFeedback.update(deltaSeconds)
    inScene?.update(deltaSeconds)
    delivery.update(deltaSeconds)
    inoculationFeedback.update(deltaSeconds)
    for(const entry of bottles.values())if(entry.liquid.body.visible)entry.liquid.updatePlane()
    qualityTime+=deltaSeconds
    if(qualityTime>0.2){
      updateQuality()
      qualityTime=0
    }
  }
  return{
    sync,targets,objectFor,hoverEntity,
    onSceneIntent:inScene.onIntent,sceneFeedback:inScene.feedback,describeSceneControls:inScene.describe,
    setSelected(id:string|null){selectedId=id;qualityTime=1},
    onPick(listener:(id:string)=>void){pickListeners.add(listener);return()=>{pickListeners.delete(listener)}},
    onHover(listener:(event:SceneHover&{label:string})=>void){hoverListeners.add(listener);return()=>{hoverListeners.delete(listener)}},
    project():ProjectedEntity[]{
      options.camera.updateMatrixWorld()
      const entries=[...options.staticTargets,...[...bottles].map(([entityId,entry])=>({entityId,object:entry.object,label:entry.label})),...(inScene?.samples()??[])]
      return entries.map(entry=>{
        entry.object.updateWorldMatrix(true,true)
        const center=new THREE.Box3().setFromObject(entry.object).getCenter(new THREE.Vector3()).project(options.camera)
        return{entityId:entry.entityId,label:entry.label,x:(center.x+1)/2,y:(1-center.y)/2,
          visible:objectIsVisible(entry.object)&&center.z>=-1&&center.z<=1&&Math.abs(center.x)<1.1&&Math.abs(center.y)<1.1}
      }).filter((entry,i,all)=>entry.visible&&all.findIndex(e=>e.entityId===entry.entityId&&e.visible)===i)
    },
    update(deltaSeconds:number){updateVisual(deltaSeconds);actions.update(deltaSeconds)},
    dispose(){
      if(disposed)return
      disposed=true
      transferTools.dispose()
      const originalTool=options.staticTargets.find(t=>t.entityId==='pipette')?.object
      if(originalTool)originalTool.visible=true
      actions.dispose()
      delivery.dispose()
      inoculationFeedback.dispose()
      enzymeTweens.removeAll()
      enzymeTargets.clear()
      operationFeedback.dispose()
      unregisterPresentation()
      picking?.dispose()
      inScene?.dispose()
      hover.dispose()
      tween.dispose()
      pickListeners.clear()
      viewClickListeners.clear()
      dragSelectionListeners.clear()
      hoverListeners.clear()
      deviceByRig.forEach(c=>c.dispose())
      liquidDiagnosticsDisposers.forEach(dispose=>dispose())
      for(const liquid of shared.values())liquid.dispose()
      for(const entry of bottles.values()){
        entry.liquid.dispose()
        entry.object.removeFromParent()
        disposeUnsharedTree(entry.object)
      }
      station.removeFromParent()
      cart.removeFromParent()
      disposeUnsharedTree(station)
      disposeUnsharedTree(cart)
      bottles.clear()
      if(ownsAssets)assets.dispose()
    },
  }
}
