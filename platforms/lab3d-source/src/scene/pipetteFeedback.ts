import {renderedCameraBounds} from './cameraBounds.ts'
import {operationAnchor} from '../interaction/operationAnchors.ts'
import type {TransferTool} from '../interaction/transferPreparation.ts'
import {ensureInteractionLayers} from '../interaction/interactionLayers.ts'
import {liquidPalette,tipFillFraction,type LiquidTransferVisual} from '../interaction/liquidPalette.ts'
import * as THREE from 'three'
import {Easing,Group,Tween} from '@tweenjs/tween.js'
import type {AcceptedVisualReceipt} from './operationFeedback.ts'
import type {createProfileLiquid} from './liquidMesh.ts'
export type TipAssemblyPhase='idle'|'unload'|'lift'|'move'|'align'|'snap'|'return'|'attached'
type VisualMotion=Pick<AcceptedVisualReceipt,'kind'|'transfer'|'targetId'>&{receipt?:AcceptedVisualReceipt}&{illustrativeFraction?:number}
interface SyncDetails {resetKey?:string;tipVisualId?:string;pendingLiquid?:LiquidTransferVisual}
/** All state is disposable presentation. No Store, completion callback or business clock. */
export function createPipetteFeedback(options:{
 pipette():THREE.Object3D|null;tipBox():THREE.Object3D|null;reduced():boolean
 toolMode?():TransferTool;onSettled?(receipt:AcceptedVisualReceipt):void;onDispense?(receipt:AcceptedVisualReceipt,origin?:THREE.Vector3):void;onDemoDispense?(transfer?:LiquidTransferVisual):void;target?(id:string):THREE.Object3D|null
 source?(lotId:string):THREE.Object3D|null;vessel?():THREE.Object3D|null;sourceLiquid?(lotId:string):ReturnType<typeof createProfileLiquid>|undefined
}){
 const tip=new THREE.Group();tip.name='teaching_pipette_tip';tip.userData.guidanceOnly=true
 const shell=new THREE.Mesh(new THREE.CylinderGeometry(.004,.00055,.038,32),new THREE.MeshPhysicalMaterial({color:0xd6e3e6,transmission:0,roughness:.22,transparent:true,opacity:.28,depthWrite:false}))
 shell.position.y=-.019;tip.add(shell)
 const sleeve=new THREE.Mesh(new THREE.CylinderGeometry(.0048,.004,.007,24),shell.material);sleeve.position.y=-.001;tip.add(sleeve)
 const liquid=new THREE.Mesh(new THREE.CylinderGeometry(.0027,.0005,1,24),new THREE.MeshPhysicalMaterial({color:liquidPalette.unknown,transparent:true,opacity:.9,roughness:.08,clearcoat:1,depthWrite:false}))
 liquid.name='teaching_tip_liquid';tip.add(liquid)
 const meniscus=new THREE.Mesh(new THREE.CircleGeometry(1,24),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.65,side:THREE.DoubleSide,depthWrite:false}))
 meniscus.rotation.x=-Math.PI/2;tip.add(meniscus)
 const marker=new THREE.Mesh(new THREE.RingGeometry(.006,.009,32),new THREE.MeshBasicMaterial({color:0x35c28e,transparent:true,opacity:.5,side:THREE.DoubleSide,depthWrite:false}))
 marker.name='teaching_tip_slot';marker.rotation.x=-Math.PI/2;marker.visible=false;marker.userData.guidanceOnly=true
 const drop=new THREE.Mesh(new THREE.SphereGeometry(.0018,12,8),new THREE.MeshPhysicalMaterial({color:liquidPalette.unknown,transparent:true,opacity:.9,roughness:.08,clearcoat:1,depthWrite:false}))
 drop.name='teaching_dispense_drop';drop.visible=false;drop.userData.guidanceOnly=true
 const tweens=new Group(),amount={value:0},seen=new Set<string>()
 let clock=0,context='',resetKey='',installed=false,lastPending=false,phase:TipAssemblyPhase='idle',lastTipId='',known=false,targetFraction=0
 let plunger:THREE.Object3D|undefined,pistonHome=.17,pulse=0,dispenseStart=1,motion:THREE.Object3D|null=null,positionNode:THREE.Object3D|null=null
 let motionPhase='idle',queued:VisualMotion[]=[],disposed=false,pendingDelivery:AcceptedVisualReceipt|null=null
 let sourceMouth:THREE.Vector3|null=null
 function level(){
  liquid.scale.y=Math.max(.00001,.032*amount.value);liquid.position.y=-.036+liquid.scale.y/2
  liquid.visible=known&&amount.value>1e-7;meniscus.visible=liquid.visible
  meniscus.position.y=-.036+liquid.scale.y;meniscus.scale.setScalar(.0005+.0022*amount.value)
 }
 function restoreSource(){sourceMouth=null}
 function preserveDelivery(){const receipt=pendingDelivery;pendingDelivery=null;if(receipt)(options.onSettled??options.onDispense)?.(receipt)}
 function stopTracks(){
  tweens.removeAll();restoreSource();marker.visible=false;marker.removeFromParent();drop.visible=false;drop.removeFromParent()
  if(motion)motion.position.set(0,0,0);if(plunger)plunger.position.y=pistonHome
  tip.scale.set(1,1,1);tip.rotation.set(0,0,0);pulse=0;motionPhase='idle'
 }
 function bind(){
  const p=options.pipette();if(!p)return null
  const layers=ensureInteractionLayers(p);motion=layers.animation;positionNode=layers.position
  if(tip.parent!==layers.feedback)layers.feedback.add(tip)
  plunger=p.getObjectByName('pipette_thumb_button_0');return layers
 }
 function move(v:THREE.Vector3,to:THREE.Vector3,ms:number,done:()=>void){
  new Tween(v,tweens).to({x:to.x,y:to.y,z:to.z},ms).easing(Easing.Cubic.InOut).onComplete(done).start(clock)
 }
 function hold(ms:number,done:()=>void){new Tween({t:0},tweens).to({t:1},ms).onComplete(done).start(clock)}
 function attach(replace:boolean){
  preserveDelivery();stopTracks();bind();tip.visible=true;known=false;amount.value=0;level()
  const begin=()=>{
   tip.rotation.set(0,0,0);const box=options.tipBox(),holder=tip.parent
   const world=box?box.localToWorld(new THREE.Vector3(-.09,.066,-.05)):holder!.getWorldPosition(new THREE.Vector3())
   if(box){box.add(marker);marker.position.set(-.09,.067,-.05);marker.visible=true}
   tip.position.copy(holder!.worldToLocal(world.clone()));phase='lift'
   const lift=holder!.worldToLocal(world.clone().add(new THREE.Vector3(0,.026,0)))
   move(tip.position,lift,200,()=>{phase='move';move(tip.position,new THREE.Vector3(0,.055,0),300,()=>{
    phase='align';move(tip.position,new THREE.Vector3(0,.006,0),260,()=>hold(150,()=>{
     phase='snap';move(tip.position,new THREE.Vector3(0,-.002,0),120,()=>hold(150,()=>{
      phase='return';move(tip.position,new THREE.Vector3(),250,()=>{phase='attached';marker.visible=false;marker.removeFromParent()})
     }))
    }))
   })})

  }
  if(options.reduced()){phase='attached';tip.position.set(0,0,0);return}
  if(replace){phase='unload';move(tip.position,new THREE.Vector3(.015,-.06,0),150,begin)}else begin()
 }
 function sync(key:string,nextInstalled:boolean,pending:boolean,details:SyncDetails={}){
  if(disposed)return
  const changed=context!==key||resetKey!==(details.resetKey??''),wasPending=lastPending
  resetKey=details.resetKey??''
  if(changed){pendingDelivery=null;stopTracks();queued.length=0;context=key;installed=nextInstalled;lastTipId=details.tipVisualId??'';bind();tip.visible=installed;tip.position.set(0,0,0);phase=installed?'attached':'idle'}
  bind()
  const replace=nextInstalled&&installed&&!!details.tipVisualId&&details.tipVisualId!==lastTipId
  if(!changed&&nextInstalled&&(!installed||replace))attach(replace)
  if(!nextInstalled){if(installed){preserveDelivery();stopTracks()}tip.visible=false;phase='idle'}
  installed=nextInstalled;lastTipId=details.tipVisualId??lastTipId
  if(changed||!pending&&!wasPending&&!queued.length&&motionPhase==='idle'){
   const fraction=pending?tipFillFraction(details.pendingLiquid?.volumeUl,details.pendingLiquid?.scaleUl):0
   known=fraction!==null;targetFraction=fraction??0;amount.value=targetFraction
   if(details.pendingLiquid)liquid.material.color.set(details.pendingLiquid.color)
   level()
  }
  lastPending=pending
 }
 function finalPose(){
  if(positionNode&&motion){positionNode.position.add(motion.position.clone().multiply(positionNode.scale).applyQuaternion(positionNode.quaternion));motion.position.set(0,0,0)}
  restoreSource();motionPhase='idle'
 }
 function local(world:THREE.Vector3){
  positionNode!.updateWorldMatrix(true,true)
  const offset=positionNode!.worldToLocal(tip.localToWorld(new THREE.Vector3(0,-.038,0))).sub(motion!.position)
  return positionNode!.worldToLocal(world.clone()).sub(offset)
 }
 function fill(to:number,duration:number,done:()=>void){
  new Tween(amount,tweens).to({value:to},duration).easing(Easing.Cubic.InOut).onUpdate(level).onComplete(()=>{amount.value=to;level();done()}).start(clock)
 }
 function start(receipt:VisualMotion){
  preserveDelivery();stopTracks();bind();tip.position.set(0,0,0);tip.visible=installed;phase=installed?'attached':'idle'
  const transfer=receipt.transfer,fraction=receipt.illustrativeFraction??tipFillFraction(transfer?.volumeUl,transfer?.scaleUl)
  known=receipt.kind==='discard'||receipt.kind==='addition'||fraction!==null
  const color=transfer?.color??liquidPalette.unknown;liquid.material.color.set(color);drop.material.color.set(color)
  dispenseStart=Math.max(amount.value,1e-8)
  targetFraction=receipt.kind==='aspirate'?fraction??0:0
  pendingDelivery=receipt.kind==='addition'?receipt.receipt??null:null
  const deliver=()=>{pendingDelivery=null;if(receipt.receipt)options.onDispense?.(receipt.receipt,tip.parent?tip.localToWorld(new THREE.Vector3(0,-.038,0)):undefined);else options.onDemoDispense?.(receipt.transfer)}
  if(options.reduced()||options.toolMode?.()==='teaching_dispenser'){
   if(options.toolMode?.()==='teaching_dispenser')tip.visible=false
   if(receipt.kind==='addition')deliver()
   amount.value=targetFraction;level()
   const destination=receipt.kind==='aspirate'?(transfer?options.source?.(transfer.lotId):null):receipt.kind==='addition'?(receipt.targetId?(options.target?.(receipt.targetId)??options.vessel?.()):options.vessel?.()):null
   if(destination&&motion){const b=new THREE.Box3().setFromObject(destination);const point=b.getCenter(new THREE.Vector3());point.y=b.max.y+.075;motion.position.copy(local(point));finalPose()}
   return
  }
  pulse=.45
  if(receipt.kind==='discard'){motionPhase='dispensing';fill(0,220,()=>{motionPhase='idle'});return}
  const source=receipt.kind==='aspirate'?(transfer?options.source?.(transfer.lotId):null):receipt.targetId?(options.target?.(receipt.targetId)??options.vessel?.()):options.vessel?.()
  if(!source||!motion){if(receipt.kind==='addition')deliver();motionPhase=receipt.kind==='aspirate'?'aspirating':'dispensing';fill(targetFraction,320,()=>{motionPhase='idle'});return}
  source.updateWorldMatrix(true,true)
  const box=renderedCameraBounds([source]);if(box.isEmpty())box.setFromCenterAndSize(source.getWorldPosition(new THREE.Vector3()),new THREE.Vector3(.001,.001,.001));const center=operationAnchor(source,'mouth')
  sourceMouth=center.clone()
  const above=center.clone().add(new THREE.Vector3(0,.04,0))
  if(receipt.kind==='aspirate'){
   motionPhase='align_source'
   move(motion.position,local(above),200,()=>{
    const surface=source.getObjectByName('liquid_meniscus'),point=surface?.visible?surface.getWorldPosition(new THREE.Vector3()):center.clone().add(new THREE.Vector3(0,-.006,0))
    const dip=new THREE.Vector3(center.x,Math.max(box.min.y+.002,point.y-.001),center.z)
    motionPhase='dip';move(motion!.position,local(dip),150,()=>{
     motionPhase='aspirating'
     fill(targetFraction,240+160*(fraction??0),()=>{
      motionPhase='withdraw';move(motion!.position,local(above),180,finalPose)
     })
    })
   })
  }else{
   motionPhase='align_target'
   move(motion.position,local(above),150,()=>{
    motionPhase='insert_target';move(motion!.position,local(center.clone().add(new THREE.Vector3(0,-.002,0))),140,()=>{
    motionPhase='dispensing';deliver();source.add(drop);drop.visible=true
    const startWorld=tip.parent?tip.localToWorld(new THREE.Vector3(0,-.038,0)):center.clone()
    const surface=source.getObjectByName('liquid_meniscus'),endWorld=surface?.visible?surface.getWorldPosition(new THREE.Vector3()):new THREE.Vector3(center.x,box.min.y+.001,center.z)
    drop.position.copy(source.worldToLocal(startWorld));drop.scale.set(1,1.7,1)
    move(drop.position,source.worldToLocal(endWorld),260,()=>{drop.visible=false;drop.removeFromParent()})
    fill(0,260,()=>{motionPhase='withdraw_target';move(motion!.position,local(above),160,()=>{motionPhase='return';move(motion!.position,positionNode!.position.clone().negate(),220,finalPose)})})
    })
   })
  }
 }
 function play(receipt:AcceptedVisualReceipt){
  if(disposed||receipt.pipette===false||receipt.accepted!==true||receipt.contextKey!==context||seen.has(receipt.id)||!['aspirate','addition','discard'].includes(receipt.kind))return
  seen.add(receipt.id);if(seen.size>512)seen.delete(seen.values().next().value!)
  const fraction=receipt.kind==='aspirate'?tipFillFraction(receipt.transfer?.volumeUl,receipt.transfer?.scaleUl):0
  known=fraction!==null;targetFraction=fraction??0
  queued.push({kind:receipt.kind,targetId:receipt.targetId,receipt,transfer:receipt.transfer?{...receipt.transfer}:undefined})
 }
 return{sync,play,
  isBusy:()=>queued.length>0||tweens.getAll().length>0||pulse>0,
  demonstrate(kind:'aspirate'|'addition',transfer?:LiquidTransferVisual){known=true;targetFraction=kind==='aspirate'?tipFillFraction(transfer?.volumeUl,transfer?.scaleUl)??.5:0;queued.push({kind,transfer,illustrativeFraction:transfer?undefined:.5})},
  // Manual trajectories may stop; already accepted deliveries still reach the feedback FIFO.
  interrupt(){preserveDelivery();for(const next of queued)if(next.kind==='addition'&&next.receipt)(options.onSettled??options.onDispense)?.(next.receipt);queued.length=0;stopTracks();amount.value=targetFraction;level();tip.position.set(0,0,0);phase=installed?'attached':'idle'},
  update(delta:number){
   if(disposed||!Number.isFinite(delta)||delta<0)return
   if(queued.length&&!tweens.getAll().some(t=>t.isPlaying())&&pulse<=0){const next=queued.shift()!;start(next)}
   clock+=Math.min(delta,.1)*1000;tweens.update(clock)
   marker.material.opacity=phase==='align'?.8:phase==='snap'?.95:.5
   if(options.reduced()&&(motionPhase!=='idle'||installed&&phase!=='attached')){preserveDelivery();stopTracks();amount.value=targetFraction;tip.position.set(0,0,0);phase=installed?'attached':'idle';level()}
   pulse=Math.max(0,pulse-Math.min(delta,.1))
   const stroke=motionPhase==='aspirating'&&targetFraction>0?1-amount.value/targetFraction:motionPhase==='dispensing'?1-amount.value/dispenseStart:Math.sin(Math.PI*pulse/.45)
   if(plunger)plunger.position.y=pistonHome-(options.reduced()?0:THREE.MathUtils.clamp(stroke,0,1)*.006)
  },
  getSnapshot:()=>({attached:phase==='attached',installed,phase,motionPhase,liquid:known?amount.value:null,targetFraction:known?targetFraction:null,color:'#'+liquid.material.color.getHexString(),context,queued:queued.length,dropVisible:drop.visible,sourceMouth:sourceMouth?.toArray()??null,tipWorld:tip.parent?tip.localToWorld(new THREE.Vector3(0,-.038,0)).toArray():null}),
  dispose(){if(disposed)return;disposed=true;pendingDelivery=null;queued.length=0;stopTracks();tip.removeFromParent();shell.geometry.dispose();shell.material.dispose();sleeve.geometry.dispose();liquid.geometry.dispose();liquid.material.dispose();meniscus.geometry.dispose();meniscus.material.dispose();marker.geometry.dispose();marker.material.dispose();drop.geometry.dispose();drop.material.dispose();seen.clear()},
 }
}
