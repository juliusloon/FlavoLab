import * as THREE from 'three'
import {pdPourPivot,pdFlaskMouth,pdPourPose} from './wetCatalystStation.ts'
/** Enclose the entire angular sweep, not just centre samples. For either end
 * of an interval the nearest angular distance is at most maxSpeed*dt/2.
 * A point at radius r moves at most r*angle. Boxes include 2 mm extra clearance. */
export function pdPourSweeps(localShape:THREE.Box3,frame:THREE.Matrix4,segments=96,pivot=pdPourPivot,mouth=pdFlaskMouth):THREE.Box3[]{
 const corners:THREE.Vector3[]=[]
 for(const x of [localShape.min.x,localShape.max.x])for(const y of [localShape.min.y,localShape.max.y])for(const z of [localShape.min.z,localShape.max.z])corners.push(new THREE.Vector3(x,y,z))
 const radius=Math.max(...corners.map(p=>p.distanceTo(new THREE.Vector3(0,mouth,0))))
 const speed=2.1*Math.PI,scale=Math.max(...new THREE.Vector3().setFromMatrixScale(frame).toArray())
 const expansion=radius*speed/(segments*2)*scale+.002
 const at=(t:number)=>{const pose=pdPourPose(t,pivot,mouth);return corners.map(p=>p.clone().applyQuaternion(pose.quaternion).add(pose.position).applyMatrix4(frame))}
 return Array.from({length:segments},(_,i)=>new THREE.Box3().setFromPoints([...at(i/segments),...at((i+1)/segments)]).expandByScalar(expansion))
}
