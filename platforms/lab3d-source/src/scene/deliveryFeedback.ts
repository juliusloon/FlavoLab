import {renderedCameraBounds} from './cameraBounds.ts'
import * as THREE from 'three'
import type {AcceptedVisualReceipt} from './operationFeedback.ts'
import type {LiquidTransferVisual} from '../interaction/liquidPalette.ts'
import type {createProfileLiquid} from './liquidMesh.ts'
interface Motion {key:string;targetId:string;transfer?:LiquidTransferVisual;origin?:THREE.Vector3}
export function createDeliveryFeedback(options:{scene:THREE.Object3D;target(id:string):THREE.Object3D|null;liquid(id:string):ReturnType<typeof createProfileLiquid>|undefined;reduced():boolean}){
 const root=new THREE.Group();root.name='teaching_delivery_feedback';root.userData.guidanceOnly=true;options.scene.add(root)
 const stream=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,12,1,true),new THREE.MeshPhysicalMaterial({color:0xd5eee9,transparent:true,opacity:.8,roughness:.08,clearcoat:1,depthWrite:false}))
 const ring=new THREE.Mesh(new THREE.RingGeometry(.62,1,32),new THREE.MeshBasicMaterial({color:0xeafff6,transparent:true,opacity:.3,side:THREE.DoubleSide,depthWrite:false}))
 stream.name='teaching_delivery_stream';ring.name='teaching_delivery_impact';stream.userData.guidanceOnly=ring.userData.guidanceOnly=true
 ring.rotation.x=-Math.PI/2;root.add(stream,ring);stream.visible=ring.visible=false
 const queue:Motion[]=[],seen=new Set<string>(),completed:string[]=[]
 let active:Motion|null=null,time=0,sequence=0,context='',disposed=false
 let surface:ReturnType<typeof createProfileLiquid>|undefined
 function restore(){if(surface){surface.surface.position.y=surface.getSnapshot().height;surface=undefined}stream.visible=ring.visible=false}
 function clear(){queue.length=0;active=null;restore()}
 function begin(){active=queue.shift()??null;time=0;surface=active?options.liquid(active.targetId):undefined}
 return{
  reset(key:string){clear();context=key},
  play(receipt:AcceptedVisualReceipt,origin?:THREE.Vector3){
   if(disposed||receipt.accepted!==true||receipt.contextKey!==context||seen.has(receipt.id)||!['addition','process'].includes(receipt.kind))return
   seen.add(receipt.id);if(seen.size>512)seen.delete(seen.values().next().value!)
   queue.push({key:receipt.id,targetId:receipt.targetId??'reaction',transfer:receipt.transfer?{...receipt.transfer}:undefined,origin:origin?.clone()})
  },
  settle(receipt:AcceptedVisualReceipt){
   if(disposed||receipt.accepted!==true||receipt.contextKey!==context)return
   if(active?.key===receipt.id){active=null;restore()}
   for(let i=queue.length-1;i>=0;i--)if(queue[i].key===receipt.id)queue.splice(i,1)
   seen.add(receipt.id)
   if(!completed.includes(receipt.id))completed.push(receipt.id)
  },
  // Zero-receipt visual primitive used only by isolated D3 demonstration models.
  demonstrate(targetId:string,transfer?:LiquidTransferVisual){if(!disposed)queue.push({key:'illustration-'+ ++sequence,targetId,transfer})},
  clear,isBusy:()=>!!active||queue.length>0,
  update(delta:number){
   if(disposed||!Number.isFinite(delta)||delta<0)return
   if(!active)begin();if(!active)return
   time+=Math.min(delta,.1);root.userData.notice=active.transfer?'有色入液·教学示意·非实测':'流程反馈·数量待确认';const target=options.target(active.targetId)
   if(!target||options.reduced()||time>=.65){restore();completed.push(active.key);if(completed.length>512)completed.shift();active=null;return}
   target.updateWorldMatrix(true,true);const box=renderedCameraBounds([target]);if(box.isEmpty())box.setFromCenterAndSize(target.getWorldPosition(new THREE.Vector3()),new THREE.Vector3(.001,.001,.001));const center=box.getCenter(new THREE.Vector3())
   const state=surface?.getSnapshot(),quantified=!!active.transfer&&Number.isFinite(active.transfer.volumeUl)&&active.transfer.volumeUl>0
   const end=surface?.surface.visible?surface.surface.getWorldPosition(new THREE.Vector3()):new THREE.Vector3(center.x,box.min.y+.001,center.z)
   const mouth=surface?.anchor.localToWorld(new THREE.Vector3(0,surface.table.maxY,0));if(mouth){center.x=mouth.x;center.z=mouth.z}
   const top=Math.max(end.y+.008,(mouth?.y??box.max.y)+.025)
   stream.visible=quantified&&time<.4
   if(stream.visible){stream.material.color.set(active.transfer!.color);const start=active.origin??new THREE.Vector3(center.x,top,center.z),direction=end.clone().sub(start),distance=direction.length();stream.position.copy(start).add(end).multiplyScalar(.5);stream.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());stream.scale.set(.0009,Math.max(.001,distance),.0009)}
   const impact=time>.12,known=!!surface&&state?.fraction!==null&&(state?.fraction??0)>0
   ring.visible=impact
   ring.position.set(center.x,known?end.y+.0003:box.max.y+.004,center.z)
   const radius=known?surface!.surface.scale.x:Math.max(.008,Math.min(.08,box.getSize(new THREE.Vector3()).x*.35))
   ring.scale.setScalar(radius*(.65+.45*time/.65));ring.material.opacity=.3*(1-time/.65)
   if(quantified&&surface&&known){surface.surface.position.y=Math.max(surface.table.minY+.00001,state!.height-.0006*Math.sin(Math.PI*Math.min(1,time/.65)))}
  },
  getSnapshot:()=>({queue:queue.map(q=>q.key),activeId:active?.key??null,streamVisible:stream.visible,impactVisible:ring.visible,completed:[...completed]}),
  dispose(){if(disposed)return;disposed=true;clear();root.removeFromParent();stream.geometry.dispose();stream.material.dispose();ring.geometry.dispose();ring.material.dispose();seen.clear()},
 }
}
