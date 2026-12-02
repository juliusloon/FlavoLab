import * as THREE from 'three'
import {renderedCameraBounds} from '../scene/cameraBounds.ts'
type AnchorName='mouth'|'tip'|'tipDock'
function coordinates(value:unknown):value is {x:number;y:number;z:number}{
 return !!value&&typeof value==='object'&&'x' in value&&'y' in value&&'z' in value&&[value.x,value.y,value.z].every(v=>typeof v==='number'&&Number.isFinite(v))
}
export function operationAnchor(object:THREE.Object3D,name:AnchorName):THREE.Vector3 {
 object.updateWorldMatrix(true,true)
 const data:unknown=object.userData.operationAnchors
 if(data&&typeof data==='object'&&name in data){const value=(data as Record<string,unknown>)[name];if(coordinates(value))return object.localToWorld(new THREE.Vector3(value.x,value.y,value.z))}
 const box=renderedCameraBounds([object]),point=box.isEmpty()?object.getWorldPosition(new THREE.Vector3()):box.getCenter(new THREE.Vector3())
 if(!box.isEmpty())point.y=name==='tip'?box.min.y:box.max.y
 return point
}
export function localToolTip(object:THREE.Object3D):THREE.Vector3{
 const value:unknown=object.userData.operationAnchors?.tip
 return coordinates(value)?new THREE.Vector3(value.x,value.y,value.z):new THREE.Vector3(0,-.038,0)
}
/** Translate a proxy so its actual tip (not its bounding-box centre) reaches the world anchor. */
export function snapToolToAnchor(proxy:THREE.Object3D,localAnchor:THREE.Vector3,world:THREE.Vector3):void {
 const parent=proxy.parent;if(!parent)return
 parent.updateWorldMatrix(true,false)
 const offset=localAnchor.clone().multiply(proxy.scale).applyQuaternion(proxy.quaternion)
 proxy.position.copy(parent.worldToLocal(world.clone()).sub(offset))
}
