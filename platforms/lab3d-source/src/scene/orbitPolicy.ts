import * as THREE from 'three'
import type {OrbitControls} from 'three/addons/controls/OrbitControls.js'
export const frontalStepDirection=()=>new THREE.Vector3(0,0.42,1)
export function applyOrbitMode(controls:OrbitControls,locked:boolean,distance?:number){
 controls.enableRotate=!locked
 controls.enablePan=!locked
 controls.enableZoom=true
 controls.screenSpacePanning=!locked
 controls.minDistance=locked&&distance?Math.max(0.18,distance*0.48):0.18
 controls.maxDistance=locked&&distance?Math.max(controls.minDistance+0.05,distance*1.4):12
 controls.touches=locked?{TWO:THREE.TOUCH.DOLLY_PAN}:{ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN}
}
export function configureOrbitFeel(controls:OrbitControls){
 controls.enableDamping=true
 controls.dampingFactor=0.10
 controls.rotateSpeed=0.55
 controls.zoomSpeed=0.6
 controls.panSpeed=0.5
 controls.minPolarAngle=0.35
 controls.maxPolarAngle=1.48
 // 滚轮缩放保持启用；中键 / Shift+左键平移仅在自由视图生效。
 controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.PAN}
 applyOrbitMode(controls,false)
}
