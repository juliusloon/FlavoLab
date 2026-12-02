import { getStationItems, getStationViews } from './workstationPlan.ts'
import type { StationLayout } from './stationLayout.ts'
import * as THREE from 'three'
import type { RouteMode } from '../lab/types.ts'
import type { LiquidTarget } from '../interaction/practicalScene.ts'
import type { InstrumentRig } from './instrumentMotion.ts'
import { objectIsVisible } from '../interaction/scenePicking.ts'
import { createRenderAssets, disposeUnsharedTree } from './renderAssets.ts'
import { createModelBuilder } from './modelPrimitives.ts'
import { createCommonAssets } from './commonAssets.ts'
import { createR1Equipment } from './r1Equipment.ts'
import { createR2Equipment } from './r2Equipment.ts'
import { createR3ShakeFlask } from './r3ShakeFlask.ts'
import { createR3Fermenter } from './r3Fermenter.ts'
import { createAnalysisEquipment } from './analysisEquipment.ts'

// Composition only: component factories share the original resource pool.
export function createLabModels(scene:THREE.Scene){
  const assets=createRenderAssets(),b=createModelBuilder(assets)
  const common=createCommonAssets(b,scene),r1=createR1Equipment(b,scene),r2=createR2Equipment(b,scene)
  const shake=createR3ShakeFlask(b,scene),fermenter=createR3Fermenter(b,scene),analysis=createAnalysisEquipment(b,scene,common.sampleRack)
  scene.add(shake.cleanBench)
  const groups={bench:common.bench,r1:r1.root,r2:r2.root,shakeFlask:shake.root,fermenter:fermenter.root}
  const liquids=new Map<RouteMode,LiquidTarget>([
    ['R1_standard',{object:r1.tube.group,radius:.0058,bottomY:0,height:.045,profile:r1.tube.profile,setCapacity:r1.tube.setCapacity}],
    ['R1_fed_batch',{object:r1.tube.group,radius:.0058,bottomY:0,height:.045,profile:r1.tube.profile,setCapacity:r1.tube.setCapacity}],
    ['R2_hydrolysis',{object:r2.tube.group,radius:.025,bottomY:0,height:.10,profile:r2.tube.profile,setCapacity:r2.tube.setCapacity}],
    ['R3_shake_flask',{object:shake.flask.group,radius:.051,bottomY:0,height:.148,profile:shake.flask.profile,setCapacity:shake.flask.setCapacity,color:0xe7d596}],
    ['R3_fermenter',{object:fermenter.tank.group,radius:.23,bottomY:0,height:.68,profile:fermenter.tank.profile,setCapacity:fermenter.tank.setCapacity}],
  ])
  const devices=new Map<RouteMode,InstrumentRig>([['R1_standard',r1.rig],['R1_fed_batch',r1.rig],['R3_shake_flask',shake.rig],['R2_hydrolysis',r2.rig]])
  const modes:RouteMode[]=['R1_standard','R1_fed_batch','R2_hydrolysis','R3_shake_flask','R3_fermenter']
  const objects=(mode:RouteMode):Map<string,THREE.Object3D>=>new Map([
    ['work-area',common.bench],['reaction',liquids.get(mode)!.object],
    ['equipment',mode.startsWith('R1_')?r1.mixer.root:mode==='R2_hydrolysis'?r2.waterBath:mode==='R3_shake_flask'?shake.shaker.root:fermenter.control],
    ['sample-rack',common.sampleRack],['injection-tray',analysis.injectionTray],['hplc',analysis.hplc],['pipette',common.pipette],['tip-box',common.tips],['ice-box',common.ice],
    ['quench',mode==='R2_hydrolysis'?r2.heaterBlock:analysis.quench],['prep-station',analysis.prep],['filter',r2.filter],
    ['inoculation',shake.cleanBench],['feed-system',fermenter.feedSystem],['agitation',fermenter.drive],['aeration',fermenter.ventilation],
  ])
  const layout:StationLayout={
    items:getStationItems,views:getStationViews,object:(mode,id)=>objects(mode).get(id)??null,
    applyMode(mode){
      groups.r1.visible=mode.startsWith('R1_');groups.r2.visible=mode==='R2_hydrolysis'
      groups.shakeFlask.visible=mode==='R3_shake_flask';groups.fermenter.visible=mode==='R3_fermenter'
      groups.bench.visible=mode!=='R3_fermenter';common.ice.visible=mode.startsWith('R1_')||mode==='R2_hydrolysis'
      shake.cleanBench.visible=mode.startsWith('R3_');analysis.updateMode(mode)
      for(const item of getStationItems(mode)){const object=objects(mode).get(item.id)!;object.userData.label=item.label;object.userData.stepUse=item.use;object.userData.evidence=item.source}
    },
  }
  const staticTargets:Array<{entityId:string;object:THREE.Object3D;label:string}>=[]
  for(const mode of modes)for(const item of getStationItems(mode)){
    const object=objects(mode).get(item.id)!
    object.userData={...object.userData,label:item.label,stepUse:item.use,evidence:item.source,entityId:item.id}
    if(!staticTargets.some(t=>t.entityId===item.id&&t.object===object))staticTargets.push({entityId:item.id,object,label:item.label})
  }
  const highlights=new Map<string,THREE.Object3D>([
    ['R1_standard_tube',r1.tube.group],['R2_10ml_tube',r2.tube.group],['R3_flask',shake.flask.group],['R3_fermenter_group',fermenter.root],
    ['R1_incubator',r1.mixer.root],['R2_water_bath',r2.waterBath],['R3_shaker',shake.shaker.root],['sample_rack',common.sampleRack],
    ['HPLC_machine',analysis.hplc],['reagent_tray',common.reagentTray],
  ])
  for(const target of staticTargets)target.object.userData.entityId=target.entityId
  const assemblies={common,r1,r2,shake,fermenter,analysis}
  const position=new THREE.Vector3(),roots=[...Object.values(groups),analysis.root,shake.cleanBench]
  layout.applyMode('R1_standard')
  let disposed=false
  return{assets,groups,analysisGroup:analysis.root,staticTargets,liquids,devices,highlights,impeller:fermenter.impeller,heaterBlock:r2.heaterBlock,assemblies,layout,enzymeRack:{root:common.ice,slots:common.enzymeSlots},
    updateQuality(camera:THREE.Camera){
      let remaining=4
      for(const model of [...b.vessels].sort((a,b)=>camera.position.distanceToSquared(a.group.getWorldPosition(new THREE.Vector3()))-camera.position.distanceToSquared(b.group.getWorldPosition(new THREE.Vector3())))){
        model.group.getWorldPosition(position)
        const near=camera.position.distanceToSquared(position)<(model.background?1.5*1.5:3.3*3.3)
        const physical=objectIsVisible(model.group)&&near&&(remaining>0||!model.background&&camera.position.distanceToSquared(position)<1.5*1.5)
        model.setQuality(physical);if(physical)remaining--
      }
    },
    dispose(){if(disposed)return;disposed=true;for(const root of roots){root.removeFromParent();disposeUnsharedTree(root)}assets.dispose()},
  }
}
