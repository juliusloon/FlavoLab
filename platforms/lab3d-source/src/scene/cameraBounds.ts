import * as THREE from 'three'
import {objectIsVisible} from '../interaction/scenePicking.ts'

export interface CameraSafeArea {left:number;right:number;top:number;bottom:number}
export const defaultCameraSafeArea:CameraSafeArea={left:0.06,right:0.06,top:0.10,bottom:0.10}
/** 仅渲染几何参与取景；不可见的拾取父节点可能含真实子节点。 */
export function renderedCameraBounds(objects:readonly THREE.Object3D[]):THREE.Box3 {
 const box=new THREE.Box3(),instance=new THREE.Matrix4()
 function visit(node:THREE.Object3D){
  if(!node.visible)return
  const ignored=node.userData.cameraIgnore===true||node.userData.guidanceOnly===true||/^(unrecorded_action_demonstration|in_scene_popup|teaching_|closeup_context_bounds)/.test(node.name)
  if(ignored&&!node.userData.cameraFramingOnly)return
  if(('isMesh' in node&&node.isMesh===true)&&!node.userData.interactionProxy&&!/(?:_label|label_|_proxy|_helper|_hitbox)/i.test(node.name)){
   const mesh=node as THREE.Mesh
   const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material]
   if(materials.some(m=>m.visible&&m.colorWrite&&(!m.transparent||m.opacity>0))){
    mesh.geometry.computeBoundingBox()
    const b=mesh.geometry.boundingBox
    if(b){
     if('isInstancedMesh' in mesh&&mesh.isInstancedMesh===true){const instanced=mesh as THREE.InstancedMesh;for(let i=0;i<instanced.count;i++){instanced.getMatrixAt(i,instance);box.union(b.clone().applyMatrix4(node.matrixWorld.clone().multiply(instance)))}}
     else box.union(b.clone().applyMatrix4(node.matrixWorld))
    }
   }
  }
  for(const child of node.children)visit(child)
 }
 for(const root of objects){
  root.updateWorldMatrix(true,true)
  if(!objectIsVisible(root))continue
  visit(root)
 }
 return box
}
/** 网格面板在画布之外；仅预留实际重叠的 HUD 矩形。 */
export function cameraSafeArea(canvas:HTMLCanvasElement):CameraSafeArea {
 const safe={...defaultCameraSafeArea}
 if(!canvas.getBoundingClientRect||!canvas.ownerDocument)return safe
 const r=canvas.getBoundingClientRect();if(r.width<=0||r.height<=0)return safe
 for(const selector of ['#record-notebook','#action-dock','#session-bar']){
  const el=canvas.ownerDocument.querySelector<HTMLElement>(selector)
  if(!el||el.hidden||el.inert)continue
  const b=el.getBoundingClientRect(),w=Math.min(r.right,b.right)-Math.max(r.left,b.left),h=Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)
  if(w<=1||h<=1)continue
  if(selector==='#record-notebook'&&b.right>=r.right-1)safe.right=Math.max(safe.right,(r.right-b.left)/r.width+0.02)
  if(selector==='#action-dock'&&b.bottom>=r.bottom-1)safe.bottom=Math.max(safe.bottom,(r.bottom-b.top)/r.height+0.02)
  if(selector==='#session-bar'&&b.top<=r.top+1)safe.top=Math.max(safe.top,(b.bottom-r.top)/r.height+0.02)
 }
 for(const k of ['left','right','top','bottom'] as const)safe[k]=THREE.MathUtils.clamp(safe[k],0,0.40)
 return safe
}
/** 包围盒八角点生成器（x/y/z 各取 min/max），供相机取景投影复用。 */
export function* boxCorners(box:THREE.Box3):Generator<THREE.Vector3>{
 for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])yield new THREE.Vector3(x,y,z)
}
export function boundsInsideCamera(camera:THREE.PerspectiveCamera,box:THREE.Box3,safe=defaultCameraSafeArea):boolean {
 if(box.isEmpty())return false
 camera.updateMatrixWorld()
 for(const corner of boxCorners(box)){
  const p=corner.project(camera)
  if(p.z<=-1||p.z>=1||p.x<-1+2*safe.left||p.x>1-2*safe.right||p.y<-1+2*safe.bottom||p.y>1-2*safe.top)return false
 }
 return true
}
