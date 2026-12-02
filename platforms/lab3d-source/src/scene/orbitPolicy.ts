import * as THREE from 'three'
import type {OrbitControls} from 'three/addons/controls/OrbitControls.js'
export const frontalStepDirection=()=>new THREE.Vector3(0,.42,1)
export function applyOrbitMode(controls:OrbitControls,locked:boolean,distance?:number){
 controls.enableRotate=!locked;controls.enablePan=!locked;controls.enableZoom=true;controls.screenSpacePanning=!locked
 controls.minDistance=locked&&distance?Math.max(.18,distance*.48):.18
 controls.maxDistance=locked&&distance?Math.max(controls.minDistance+.05,distance*1.4):12
 controls.touches=locked?{TWO:THREE.TOUCH.DOLLY_PAN}:{ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN}
}
export function configureOrbitFeel(controls:OrbitControls){
 controls.enableDamping=true;controls.dampingFactor=.10;controls.rotateSpeed=.55;controls.zoomSpeed=.6;controls.panSpeed=.5
 controls.minPolarAngle=.35;controls.maxPolarAngle=1.48
 // Wheel zoom remains enabled. Middle mouse / Shift+left pan only in free view.
 controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.PAN}
 applyOrbitMode(controls,false)
}
