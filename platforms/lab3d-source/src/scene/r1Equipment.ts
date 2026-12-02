import { ensureInteractionLayers } from '../interaction/interactionLayers.ts'
import * as THREE from 'three'
import type { ModelBuilder } from './modelPrimitives.ts'
import type { InstrumentRig } from './instrumentMotion.ts'

export function createR1Equipment(b:ModelBuilder,parent:THREE.Object3D){
  const root=b.group('R1_equipment',parent)
  const tube=b.vessel('R1_standard_tube','tube',.0058,.045,'微量反应管',false,{appearance:'polypropylene',closure:'hinged',clarity:true});tube.group.position.set(.12,.80,.16);root.add(tube.group)
  tube.group.userData={...tube.group.userData,role:'reaction_container',reactionVolumeUl:100,physicalFormat:'capacity_from_bound_ledger',businessBinding:'current_run_group_primary'}
  const mixer=b.instrument('R1_incubator',root,.44,-.19)
  b.mark(mixer.root,'恒温混匀仪');b.mark(mixer.shell,'混匀仪外壳','stationary_housing');b.mark(mixer.tray,'加热混匀模块','moving_tray')
  const rig:InstrumentRig={shell:mixer.shell,tray:mixer.tray,animationNode:ensureInteractionLayers(mixer.tray).animation,vessel:tube.group,mount:new THREE.Vector3(0,.007,0),setDisplay:mixer.setDisplay}
  return{root,tube,mixer,rig}
}
