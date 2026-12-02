import type {VisualActionPort} from './choreographyTypes.ts'
import type {AcceptedVisualReceipt} from '../scene/operationFeedback.ts'
import type { Object3D, Scene } from 'three'
import type { InSceneIntent, SceneOutcome } from './inSceneTypes.ts'
import type { PickTarget } from './scenePicking.ts'

export interface PresentedControl {
  id:string; label:string; enabled:boolean; reason?:string; disabledReason?:string
  ownerId?:string; emphasized?:boolean; intent:InSceneIntent
}
export interface PracticalPresentationPort {
  actions?:VisualActionPort
  onViewClick?(listener:(id:string|null)=>void):()=>void
  onDragSelection?(listener:(id:string)=>void):()=>void
  focusObjects?(id:string):Object3D[]
  operationFeedback?(receipt:AcceptedVisualReceipt):void
  objectFor(id:string):Object3D|null
  targets():PickTarget[]
  controls():PresentedControl[]
  activateControl(id:string,contextKey:string):SceneOutcome
}
/** Geometry-only registry. No experiment state, inventory or subscriptions live here. */
// Vite may import timestamped copies; share only this weak geometry registry.
const key=Symbol.for('isoquercitrin.practical-presentation-ports')
const scope=globalThis as typeof globalThis&{[key]?:WeakMap<Scene,PracticalPresentationPort>}
const ports=scope[key]??(scope[key]=new WeakMap<Scene,PracticalPresentationPort>())
export function registerPresentationPort(scene:Scene,port:PracticalPresentationPort):()=>void {
  ports.set(scene,port)
  return()=>{if(ports.get(scene)===port)ports.delete(scene)}
}
export function getPresentationPort(scene:Scene):PracticalPresentationPort|undefined{return ports.get(scene)}
