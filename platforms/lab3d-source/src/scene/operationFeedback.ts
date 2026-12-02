import type {LiquidTransferVisual} from '../interaction/liquidPalette.ts'
import * as THREE from 'three'
import {ensureInteractionLayers} from '../interaction/interactionLayers.ts'
import type {createProfileLiquid} from './liquidMesh.ts'
export interface AcceptedVisualReceipt {id:string;accepted:true;contextKey:string;kind:'aspirate'|'addition'|'mix'|'discard'|'process'|'inoculate';targetId?:string;sourceId?:string;pipette?:boolean;transfer?:LiquidTransferVisual}
/** Receipts only trigger visual motion. No completion callback or experiment clock. */
export function createOperationFeedback(options:{
  vessel():THREE.Object3D|null;pipette():THREE.Object3D|null
  liquid():ReturnType<typeof createProfileLiquid>|undefined;running():boolean;reducedMotion():boolean
}){
  const ring=new THREE.Mesh(new THREE.RingGeometry(.76,1,40),new THREE.MeshBasicMaterial({color:0xd9fff2,transparent:true,opacity:.25,side:THREE.DoubleSide,depthWrite:false}))
  ring.name='teaching_liquid_ripple';ring.rotation.x=-Math.PI/2;ring.visible=false;ring.userData.guidanceOnly=true;ring.renderOrder=3
  const seen=new Set<string>()
  let time=0,mixRemaining=0,pulseRemaining=0,waveRemaining=0,context='',disposed=false
  let mixNode:THREE.Object3D|null=null,pulseNode:THREE.Object3D|null=null
  const mixRest=new THREE.Quaternion(),pulseRest=new THREE.Vector3(1,1,1)
  function restore(){if(mixNode)mixNode.quaternion.copy(mixRest);if(pulseNode)pulseNode.scale.copy(pulseRest);mixNode=pulseNode=null}
  function reset(nextContext:string){restore();context=nextContext;mixRemaining=pulseRemaining=waveRemaining=0;ring.visible=false;ring.removeFromParent()}
  function play(receipt:AcceptedVisualReceipt){
    if(disposed||receipt.accepted!==true||receipt.contextKey!==context||seen.has(receipt.id))return
    seen.add(receipt.id);if(seen.size>512)seen.delete(seen.values().next().value!)
    startFeedback(receipt.kind)
  }
  function startFeedback(kind:AcceptedVisualReceipt['kind']){
    if(kind==='mix'){
      if(mixNode)mixNode.quaternion.copy(mixRest)
      const vessel=options.vessel();mixNode=vessel?ensureInteractionLayers(vessel).animation:null
      if(mixNode)mixRest.copy(mixNode.quaternion)
      mixRemaining=.8;waveRemaining=.8
    }else if(kind==='aspirate'){
      if(pulseNode)pulseNode.scale.copy(pulseRest)
      const p=options.pipette();pulseNode=p?ensureInteractionLayers(p).animation:null
      if(pulseNode)pulseRest.copy(pulseNode.scale)
      pulseRemaining=.45
    }else if(kind==='addition')waveRemaining=.55
  }

  return{reset,play,demonstrate(kind:'mix'){startFeedback(kind)},isBusy:()=>mixRemaining>0||pulseRemaining>0||waveRemaining>0,
    update(delta:number){
      if(disposed||!Number.isFinite(delta)||delta<0)return
      const d=Math.min(delta,.1);time+=d
      mixRemaining=Math.max(0,mixRemaining-d);pulseRemaining=Math.max(0,pulseRemaining-d);waveRemaining=Math.max(0,waveRemaining-d)
      const reduced=options.reducedMotion()
      if(mixNode){mixNode.quaternion.copy(mixRest);if(mixRemaining>0&&!reduced)mixNode.rotateZ(Math.sin(time*32)*.035*mixRemaining/.8)}
      if(pulseNode){pulseNode.scale.copy(pulseRest);if(pulseRemaining>0&&!reduced)pulseNode.scale.multiplyScalar(1+Math.sin(Math.PI*pulseRemaining/.45)*.025)}
      const liquid=options.liquid(),sample=liquid?.getSnapshot(),active=!!liquid&&sample?.fraction!==null&&(sample?.fraction??0)>0&&(options.running()||waveRemaining>0)&&!reduced
      ring.visible=active
      if(liquid&&active){
        if(ring.parent!==liquid.anchor)liquid.anchor.add(ring)
        ring.position.y=sample!.height+.0003;ring.scale.setScalar(liquid.surface.scale.x*(.65+.18*Math.sin(time*9)))
        ring.material.opacity=.12+.12*(.5+.5*Math.sin(time*9))
      }
      liquid?.updatePlane()
    },
    getSnapshot:()=>({mixing:mixRemaining>0,pulsing:pulseRemaining>0,waving:waveRemaining>0,running:options.running()}),
    dispose(){if(disposed)return;disposed=true;restore();ring.removeFromParent();ring.geometry.dispose();ring.material.dispose();seen.clear()},
  }
}
