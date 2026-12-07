import * as THREE from 'three'
import type {DragHint} from './dragGuidance.ts'
/** 只有传入的语义候选才能吸附；最终守卫仍全部执行。 */
export function magneticDropTarget(camera:THREE.Camera,ndc:THREE.Vector2,hints:readonly DragHint[],width:number,height:number,currentId:string|null=null):string|null{
  if(width<=0||height<=0)return null
  camera.updateMatrixWorld()
  let best:string|null=null
  let distance=Infinity
  for(const hint of hints){
    if(hint.id===null)continue
    const center=hint.point.clone().project(camera)
    if(center.z<-1||center.z>1)continue
    const edge=hint.point.clone().addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0),hint.radius).project(camera)
    const enter=THREE.MathUtils.clamp(Math.abs(edge.x-center.x)*width/2+10,18,36),radius=hint.id===currentId?enter*1.45:enter
    const pixels=Math.hypot((ndc.x-center.x)*width/2,(ndc.y-center.y)*height/2)
    if(hint.id===currentId&&pixels<=radius)return currentId
    if(pixels<=radius&&pixels<distance){
      best=hint.id
      distance=pixels
    }
  }
  return best
}
