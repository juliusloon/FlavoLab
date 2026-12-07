import * as THREE from 'three'
import { createLiveScreen } from '../scene/liveScreen.ts'
import type { PresentedControl } from './presentationPort.ts'
import type { InSceneIntent } from './inSceneTypes.ts'
import {objectIsVisible} from './scenePicking.ts'
export interface ControlSpec {id:string;label:string;parent:THREE.Object3D;position:THREE.Vector3;width:number;height:number;intent:InSceneIntent;enabled:boolean;reason?:string;ownerId?:string;emphasized?:boolean}
export function createControlSurface(camera:THREE.Camera){
 const controls=new Map<string,{mesh:THREE.Mesh;screen:ReturnType<typeof createLiveScreen>;spec:ControlSpec}>()
 const geometry=new Map<string,THREE.PlaneGeometry>()
 const ray=new THREE.Raycaster()
 let visible=new Set<string>()
 let disposed=false
 let time=0
 return{
  begin(){visible=new Set()},
  set(spec:ControlSpec){
   if(disposed)return
   visible.add(spec.id)
   let c=controls.get(spec.id)
   if(!c){
    const key=spec.width+'|'+spec.height
    if(!geometry.has(key))geometry.set(key,new THREE.PlaneGeometry(spec.width,spec.height))
    const screen=createLiveScreen()
    const mesh=new THREE.Mesh(geometry.get(key)!,screen.material)
    mesh.name='scene_control_'+spec.id
    mesh.renderOrder=110
    mesh.material.depthTest=false
    mesh.material.depthWrite=false
    c={mesh,screen,spec}
    controls.set(spec.id,c)
   }
   if(c.mesh.parent!==spec.parent)spec.parent.add(c.mesh)
   c.screen.material.depthTest=spec.parent.name!=='in_scene_popup'
   c.screen.material.side=spec.parent.name==='in_scene_popup'?THREE.DoubleSide:THREE.FrontSide
   c.mesh.position.copy(spec.position)
   c.mesh.visible=true
   c.spec=spec
   c.screen.material.opacity=spec.enabled?1:0.55
   c.screen.material.transparent=!spec.enabled
   c.mesh.userData.controlId=spec.id
   c.mesh.userData.guidanceOnly=true
   c.mesh.userData.label=spec.label
   c.screen.update(spec.enabled?[spec.label]:[spec.label,spec.reason??'请先完成本步准备'])
   c.mesh.updateWorldMatrix(true,false)
  },
  end(){for(const [id,c]of controls)c.mesh.visible=visible.has(id)},
  hit(ndc:THREE.Vector2){
   camera.updateMatrixWorld()
   ray.setFromCamera(ndc,camera)
   const active=[...controls.values()].filter(c=>c.mesh.visible&&objectIsVisible(c.mesh))
   active.forEach(c=>c.mesh.updateWorldMatrix(true,false))
   const hit=ray.intersectObjects(active.map(c=>c.mesh),false)[0]
   return hit?controls.get(String(hit.object.userData.controlId))?.spec??null:null
  },
  objectsFor(ownerId:string){return [...controls.values()].filter(c=>c.spec.ownerId===ownerId&&c.mesh.visible&&objectIsVisible(c.mesh)).map(c=>c.mesh)},
  describe():PresentedControl[]{return [...controls.values()].filter(c=>c.mesh.visible&&objectIsVisible(c.mesh)).map(c=>({id:c.spec.id,label:c.spec.label,enabled:c.spec.enabled,reason:c.spec.reason,disabledReason:c.spec.reason,ownerId:c.spec.ownerId,emphasized:c.spec.emphasized,intent:{...c.spec.intent}}))},
  update(delta:number,reduced:boolean){
   if(Number.isFinite(delta)&&delta>=0)time+=Math.min(delta,0.25)
   for(const c of controls.values()){
    const active=c.spec.emphasized&&c.spec.enabled
    c.screen.material.color.set(active?'#b8f4d9':'#ffffff')
    c.screen.material.opacity=c.spec.enabled?(active&&!reduced?0.88+0.12*Math.cos(time*Math.PI*2/2.4):1):0.55
    c.screen.material.transparent=c.screen.material.opacity<1
   }
  },
  dispose(){
   if(disposed)return
   disposed=true
   for(const c of controls.values()){
    c.mesh.removeFromParent()
    c.screen.dispose()
   }
   controls.clear()
   geometry.forEach(g=>g.dispose())
   geometry.clear()
  },
 }
}
