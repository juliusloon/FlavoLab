import * as THREE from 'three'
import {fitStationCamera} from './stationCamera.ts'
import {defaultCameraSafeArea,type CameraSafeArea} from './cameraBounds.ts'
export function projectedOccupancy(camera:THREE.PerspectiveCamera,box:THREE.Box3){
 const lo=new THREE.Vector2(Infinity,Infinity),hi=new THREE.Vector2(-Infinity,-Infinity)
 for(const x of[box.min.x,box.max.x])for(const y of[box.min.y,box.max.y])for(const z of[box.min.z,box.max.z]){
  const p=new THREE.Vector3(x,y,z).project(camera);lo.min(p);hi.max(p)
 }
 return{width:(hi.x-lo.x)/2,height:(hi.y-lo.y)/2}
}
export function fitOperationCamera(camera:THREE.PerspectiveCamera,objects:readonly THREE.Object3D[],direction:THREE.Vector3,safe:CameraSafeArea=defaultCameraSafeArea){
 const fit=fitStationCamera(camera,objects,direction,1.18,safe)
 return fit?{...fit,occupancy:projectedOccupancy(camera,fit.box)}:null
}
