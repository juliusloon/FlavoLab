import * as THREE from 'three'
import {renderedCameraBounds,defaultCameraSafeArea,type CameraSafeArea} from './cameraBounds.ts'
/** Pure fitting on the supplied camera (the arbiter supplies a scratch clone). */
export function fitStationCamera(camera:THREE.PerspectiveCamera,objects:readonly THREE.Object3D[],direction=new THREE.Vector3(1,.65,1.3),padding=1.18,safe:CameraSafeArea=defaultCameraSafeArea){
 const box=renderedCameraBounds(objects);if(box.isEmpty())return null
 const center=box.getCenter(new THREE.Vector3()),forward=direction.clone().normalize()
 if(forward.lengthSq()<.5)forward.set(0,.42,1).normalize()
 const right=new THREE.Vector3().crossVectors(camera.up,forward).normalize(),up=new THREE.Vector3().crossVectors(forward,right).normalize()
 const tanV=Math.tan(THREE.MathUtils.degToRad(camera.fov)/2),tanH=tanV*Math.max(.1,camera.aspect)
 const width=Math.max(.15,1-safe.left-safe.right),height=Math.max(.15,1-safe.top-safe.bottom)
 const cx=safe.left-safe.right,cy=safe.bottom-safe.top
 let distance=Math.max(.18,box.getSize(new THREE.Vector3()).length()*1.6)
 for(const x of[box.min.x,box.max.x])for(const y of[box.min.y,box.max.y])for(const z of[box.min.z,box.max.z]){
  const relative=new THREE.Vector3(x,y,z).sub(center),depth=relative.dot(forward)
  distance=Math.max(distance,depth+padding*Math.abs(relative.dot(right))/(tanH*width),depth+padding*Math.abs(relative.dot(up))/(tanV*height),depth+camera.near*3)
 }
 const target=new THREE.Vector3()
 function apply(){
  target.copy(center).addScaledVector(right,-cx*distance*tanH).addScaledVector(up,-cy*distance*tanV)
  camera.zoom=1;camera.position.copy(target).addScaledVector(forward,distance);camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld()
 }
 for(let i=0;i<12;i++){
  apply();let scale=1
  for(const x of[box.min.x,box.max.x])for(const y of[box.min.y,box.max.y])for(const z of[box.min.z,box.max.z]){
   const p=new THREE.Vector3(x,y,z).project(camera)
   scale=Math.max(scale,Math.abs(p.x-cx)/width,Math.abs(p.y-cy)/height)
  }
  if(scale<=1.00001)break
  distance*=scale*1.02
 }
 apply();return{target,box,distance}
}
