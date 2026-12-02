import type * as THREE from 'three'
import type {OrbitControls} from 'three/addons/controls/OrbitControls.js'
/** Compatibility port: manual dragging never changes camera position, target or rotation. */
export function createDragFraming(_camera:THREE.PerspectiveCamera,_controls:OrbitControls){
 return{begin(){},advance(_point:THREE.Vector3,_delta:number,_reduced=false){return false},used:()=>0}
}
