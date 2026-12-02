import type * as THREE from 'three'
import type { RouteMode } from '../lab/types.ts'
import type { StationItem, StationView } from './workstationPlan.ts'
export interface StationLayout {
  applyMode(mode:RouteMode):void
  items(mode:RouteMode):StationItem[]
  views(mode:RouteMode):StationView[]
  object(mode:RouteMode,id:string):THREE.Object3D|null
}
