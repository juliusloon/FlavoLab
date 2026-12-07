import * as THREE from 'three'
import {fitStationCamera} from './stationCamera.ts'
import {boxCorners,defaultCameraSafeArea,type CameraSafeArea} from './cameraBounds.ts'
export function projectedOccupancy(camera:THREE.PerspectiveCamera,box:THREE.Box3){
 const lo=new THREE.Vector2(Infinity,Infinity),hi=new THREE.Vector2(-Infinity,-Infinity)
 for(const corner of boxCorners(box)){
  const p=corner.project(camera);lo.min(p);hi.max(p)
 }
 return{width:(hi.x-lo.x)/2,height:(hi.y-lo.y)/2}
}
export function fitOperationCamera(camera:THREE.PerspectiveCamera,objects:readonly THREE.Object3D[],direction:THREE.Vector3,safe:CameraSafeArea=defaultCameraSafeArea){
 const fit=fitStationCamera(camera,objects,direction,1.18,safe)
 return fit?{...fit,occupancy:projectedOccupancy(camera,fit.box)}:null
}
