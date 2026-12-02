import * as THREE from 'three'
import {heightForVolumeFraction,radiusAtHeight} from './vesselGeometry.ts'
import type {ContainerLedger,DeepReadonly,LabSnapshot} from '../lab/types.ts'
import type {createProfileLiquid} from './liquidMesh.ts'

export interface LiquidBinding {
  containerId:string;runId:string;groupId:string;capacityUl:number;volumeUl:number|null;volumeStatus:string
}
export function liquidBinding(ledger:DeepReadonly<ContainerLedger>|undefined):LiquidBinding|undefined {
  return ledger?{containerId:ledger.id,runId:ledger.runId,groupId:ledger.groupId,capacityUl:ledger.capacityUl,
    volumeUl:ledger.nominalVolumeUl.value,volumeStatus:ledger.nominalVolumeUl.status}:undefined
}
type Liquid=ReturnType<typeof createProfileLiquid>
interface Source {binding:LiquidBinding|undefined;liquid:Liquid;model:THREE.Object3D;occluders?:THREE.Object3D[]}
const sources=new Map<THREE.Object3D,()=>Source|undefined>()
let renderInfo:()=>Record<string,unknown>=()=>({webgl:false,frames:0})
export function registerLiquidDiagnostics(owner:THREE.Object3D,read:()=>Source|undefined):()=>void {
  sources.set(owner,read);return()=>{if(sources.get(owner)===read)sources.delete(owner)}
}
export function installLiquidRenderInfo(read:()=>Record<string,unknown>):()=>void {
  renderInfo=read;return()=>{if(renderInfo===read)renderInfo=()=>({webgl:false,frames:0})}
}
function frozen(value:Record<string,unknown>):Readonly<Record<string,unknown>> {
  const copy=structuredClone(value)
  function freeze(item:unknown){if(item&&typeof item==='object'){Object.values(item).forEach(freeze);Object.freeze(item)}}
  freeze(copy);return copy
}
/** Detached developer diagnostics only. No geometry, dispatch function or mutable ledger escapes. */
export function getLiquidDiagnostics(containerId:string,snapshot:DeepReadonly<LabSnapshot>):Readonly<Record<string,unknown>> {
  const ledger=[...snapshot.containers,...snapshot.sampleLedgers].find(c=>c.id===containerId)
  if(!ledger)return frozen({containerId,status:'container_not_found',render:renderInfo()})
  const binding=liquidBinding(ledger)!,known=binding.volumeStatus==='known'&&binding.volumeUl!==null&&Number.isFinite(binding.volumeUl)&&binding.volumeUl>=0
  const fraction=known&&binding.capacityUl>0?binding.volumeUl!/binding.capacityUl:null
  const source=[...sources.values()].map(read=>read()).find(s=>s?.binding?.containerId===containerId)
  const base={binding,capacity:binding.capacityUl,volume:known?binding.volumeUl:null,fraction,render:renderInfo(),
    state:!known?'unknown':binding.volumeUl===0?'empty':'contains_liquid',rendered:!!source,
    calibration:'integral_profile_normalized_to_bound_capacity',pixelVisibility:'requires_real_WebGL_screenshot'}
  if(!source)return frozen({...base,visibility:{drawEligible:false,reason:'container_not_currently_displayed'},worldHeight:null,materialMode:null})
  const {liquid,model}=source,s=liquid.getSnapshot(),ancestors:Array<{name:string;visible:boolean}>=[]
  for(let p:THREE.Object3D|null=liquid.body;p;p=p.parent)ancestors.push({name:p.name||p.type,visible:p.visible})
  liquid.anchor.updateWorldMatrix(true,true)
  const bottom=liquid.anchor.localToWorld(new THREE.Vector3(0,liquid.table.minY,0))
  const top=liquid.anchor.localToWorld(new THREE.Vector3(0,s.height,0))
  const material=liquid.body.material,clip=material.clippingPlanes?.[0]
  return frozen({...base,boundIds:{containerId:source.binding?.containerId,runId:source.binding?.runId,groupId:source.binding?.groupId},
    displayedFraction:s.fraction,targetFraction:liquid.body.userData.targetFraction??fraction,
    visibility:{mesh:liquid.body.visible,surface:liquid.surface.visible,ancestors,drawEligible:ancestors.every(p=>p.visible)},
    profile:{points:liquid.table.points,minY:liquid.table.minY,maxY:liquid.table.maxY,volumeIntegral:liquid.table.volume},
    worldHeight:known&&s.fraction!==null?top.distanceTo(bottom):null,worldBottom:bottom.toArray(),worldTop:known&&s.fraction!==null?top.toArray():null,
    clippingPlane:clip?{normal:clip.normal.toArray(),constant:clip.constant,distanceToSurface:clip.distanceToPoint(top)}:null,
    materialMode:model.userData.materialMode??'physical',modelCapacityUl:model.userData.capacityUl??null,
    modelFormat:model.userData.physicalFormat??null,
    liquidMaterial:{type:material.type,transparent:material.transparent,opacity:material.opacity,depthWrite:material.depthWrite,depthTest:material.depthTest,transmission:'transmission' in material?material.transmission:0},
  })
}

/** Camera-only inspection bounds, outside the scene. No extra liquid is created or enlarged.
 * The 0/10/50/100 μL cases share one lower-cavity frame, so comparisons preserve scale.
 */
export function liquidFocusBounds(containerId:string):THREE.Box3|null {
  const source=[...sources.values()].map(read=>read()).find(s=>s?.binding?.containerId===containerId)
  if(!source?.binding)return null
  const {liquid,binding}=source,table=liquid.table
  const fraction=Math.min(1,Math.max(100/binding.capacityUl,liquid.getSnapshot().fraction??0))
  // Height is still obtained from the existing integral profile, not linear tube height.
  const h=heightForVolumeFraction(table,fraction)
  const radius=Math.max(...table.points.filter(p=>p.y<=h).map(p=>p.radius),radiusAtHeight(table.points,h))
  const box=new THREE.Box3(),r=Math.max(radius,.001)*1.15
  liquid.anchor.updateWorldMatrix(true,false)
  for(const x of [-r,r])for(const y of [table.minY-.001,h+.001])for(const z of [-r,r])box.expandByPoint(liquid.anchor.localToWorld(new THREE.Vector3(x,y,z)))
  return box
}

/** Explicit teaching section of the holder, never of the liquid. Private clones only. */
export function beginLiquidCutaway(containerId:string):{sectioned:boolean;restore():void} {
  const source=[...sources.values()].map(read=>read()).find(s=>s?.binding?.containerId===containerId)
  const occluders=source?.occluders??[],entries:Array<{mesh:THREE.Mesh;original:THREE.Material|THREE.Material[];shown:THREE.Material|THREE.Material[]}>=[]
  const materials=new Set<THREE.Material>(),world=new THREE.Vector3()
  source?.model.getWorldPosition(world)
  const plane=new THREE.Plane(new THREE.Vector3(0,0,-1),world.z)
  for(const root of occluders)root.traverse(object=>{
    if(!(object instanceof THREE.Mesh))return
    const original=object.material
    const clone=(m:THREE.Material)=>{const copy=m.clone();copy.clippingPlanes=[...(m.clippingPlanes??[]),plane];copy.clipShadows=true;copy.userData.sharedRenderAsset=false;materials.add(copy);return copy}
    const shown=Array.isArray(original)?original.map(clone):clone(original)
    entries.push({mesh:object,original,shown});object.material=shown
  })
  let restored=false
  return{sectioned:entries.length>0,restore(){if(restored)return;restored=true;for(const entry of entries)if(entry.mesh.material===entry.shown)entry.mesh.material=entry.original;materials.forEach(m=>m.dispose())}}
}
