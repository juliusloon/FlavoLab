import * as THREE from 'three'
import {Easing,Group,Tween} from '@tweenjs/tween.js'
import type {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {fitOperationCamera} from './operationFraming.ts'
import type {CameraSafeArea} from './cameraBounds.ts'
export interface CameraPose {position:THREE.Vector3;target:THREE.Vector3;zoom:number}
/** The only animated camera writer. All arbiter modes share this same Tween group. */
export function createGuidedCamera(camera:THREE.PerspectiveCamera,controls:OrbitControls){
 const group=new Group()
 let time=0,paused=false,disposed=false,tween:Tween<{t:number}>|null=null,savedDamping:boolean|null=null
 let previous:readonly THREE.Object3D[]=[],destination=new THREE.Vector3(),target=new THREE.Vector3()
 const getPose=():CameraPose=>({position:camera.position.clone(),target:controls.target.clone(),zoom:camera.zoom})
 function drain(){
  const pose=getPose(),quaternion=camera.quaternion.clone(),damping=controls.enableDamping
  controls.enableDamping=false;controls.update()
  camera.position.copy(pose.position);controls.target.copy(pose.target);camera.quaternion.copy(quaternion);camera.zoom=pose.zoom
  controls.enableDamping=damping;camera.updateMatrixWorld()
 }
 function release(){if(savedDamping!==null){drain();controls.enableDamping=savedDamping;savedDamping=null}}
 function stop(){tween?.stop();tween=null;group.removeAll();release();drain()}
 function flyPose(next:CameraPose,options:{reducedMotion:boolean;durationMs?:number;onArrive?():void}):boolean{
  if(disposed||!next.position.toArray().every(Number.isFinite)||!next.target.toArray().every(Number.isFinite))return false
  stop();destination.copy(next.position);target.copy(next.target)
  savedDamping=controls.enableDamping;controls.enableDamping=false;drain()
  const from=getPose(),state={t:0}
  const apply=()=>{
   camera.position.lerpVectors(from.position,destination,state.t);controls.target.lerpVectors(from.target,target,state.t)
   camera.zoom=THREE.MathUtils.lerp(from.zoom,next.zoom,state.t)
   camera.near=Math.min(.01,Math.max(.001,camera.position.distanceTo(controls.target)*.015))
   camera.lookAt(controls.target);camera.updateProjectionMatrix();camera.updateMatrixWorld()
  }
  if(options.reducedMotion){state.t=1;apply();release();options.onArrive?.();return true}
  tween=new Tween(state,group).to({t:1},options.durationMs??900).easing(Easing.Cubic.InOut).onUpdate(apply).onComplete(()=>{tween=null;release();options.onArrive?.()}).start(time)
  return true
 }
 function fly(objects:readonly THREE.Object3D[],options:{automatic:boolean;reducedMotion:boolean;direction?:THREE.Vector3;durationMs?:number;safeArea?:CameraSafeArea;onArrive?():void}):boolean{
  if(disposed||!objects.length||options.automatic&&paused)return false
  if(!options.automatic)paused=false
  const scratch=camera.clone(),fit=fitOperationCamera(scratch,objects,options.direction??new THREE.Vector3(1,.65,1.3),options.safeArea)
  if(!fit)return false
  const same=previous.length===objects.length&&previous.every((o,i)=>o===objects[i])&&destination.distanceToSquared(scratch.position)<1e-8&&target.distanceToSquared(fit.target)<1e-8
  if(same&&(tween?.isPlaying()||camera.position.distanceToSquared(destination)<1e-6&&controls.target.distanceToSquared(target)<1e-6))return false
  previous=[...objects]
  return flyPose({position:scratch.position,target:fit.target,zoom:1},options)
 }
 function zoomBy(factor:number,min:number,max:number,reduced=false){
  if(disposed||!Number.isFinite(factor)||factor<=0)return
  const pose=getPose(),offset=pose.position.clone().sub(pose.target)
  pose.position.copy(pose.target).add(offset.normalize().multiplyScalar(THREE.MathUtils.clamp(camera.position.distanceTo(controls.target)*factor,min,max)))
  flyPose(pose,{reducedMotion:reduced,durationMs:220})
 }
 return{fly,flyPose,getPose,stop,zoomBy,framingDistance:()=>destination.distanceTo(target),pause(){paused=true;stop()},isPaused:()=>paused,isFlying:()=>tween?.isPlaying()??false,
  updateControls(){if(!disposed&&!tween?.isPlaying())controls.update()},
  update(delta:number){if(!disposed&&Number.isFinite(delta)&&delta>=0){time+=Math.min(delta,.25)*1000;group.update(time)}},
  dispose(){stop();disposed=true;group.removeAll()},
 }
}
