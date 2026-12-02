import * as THREE from 'three'
export interface InstrumentRig {
  shell:THREE.Group;tray:THREE.Group;vessel:THREE.Object3D;mount:THREE.Vector3
  animationNode?:THREE.Group;motionAmplitudeM?:number
  door?:THREE.Object3D
  setDisplay?(temperature:number|null,running:boolean):void
}
export function createInstrumentFeedback(rig:InstrumentRig){
  const motion=rig.animationNode??rig.tray,amplitude=rig.motionAmplitudeM??.0012
  const trayRest=motion.position.clone(),homeParent=rig.vessel.parent,homePosition=rig.vessel.position.clone(),homeQuaternion=rig.vessel.quaternion.clone()
  let placed=false,running=false,time=0,placing=1
  const doorOpenAngle=rig.door?rig.door.rotation.y:0
  let doorT=0
  const placeFrom=new THREE.Vector3()
  rig.tray.userData.feedbackKind='teaching_fixture'
  function setState(next:{placed:boolean;running:boolean;setpointC:number|null;reducedMotion?:boolean;animatePlacement?:boolean}):void{
    if(next.placed!==placed){
      placed=next.placed
      if(placed){const world=rig.vessel.getWorldPosition(new THREE.Vector3());motion.add(rig.vessel);placeFrom.copy(motion.worldToLocal(world));placing=next.animatePlacement&&!next.reducedMotion?0:1;rig.vessel.position.copy(placing===1?rig.mount:placeFrom);rig.vessel.quaternion.identity()}
      else{placing=1;homeParent?.add(rig.vessel);rig.vessel.position.copy(homePosition);rig.vessel.quaternion.copy(homeQuaternion)}
    }
    if(next.reducedMotion&&placed){placing=1;rig.vessel.position.copy(rig.mount)}
    running=next.running&&placed&&!next.reducedMotion
    if(!running)motion.position.copy(trayRest)
    rig.setDisplay?.(next.setpointC,running)
  }
  return{setState,isBusy:()=>placing<1,settle(){placing=1;if(placed)rig.vessel.position.copy(rig.mount)},
    update(deltaSeconds:number){
      if(!Number.isFinite(deltaSeconds)||deltaSeconds<0)return
      time+=Math.min(deltaSeconds,.1)
      if(placing<1){placing=Math.min(1,placing+Math.min(deltaSeconds,.1)/.65);rig.vessel.position.lerpVectors(placeFrom,rig.mount,placing*placing*(3-2*placing));rig.vessel.position.y+=Math.sin(placing*Math.PI)*.035}
      // 1.2 mm visual orbital motion at world scale; no housing transform is written.
      if(running){motion.position.x=trayRest.x+Math.sin(time*Math.PI*12)*amplitude;motion.position.z=trayRest.z+Math.cos(time*Math.PI*12)*amplitude}
      else motion.position.copy(trayRest)
      if(rig.door){const target=running?1:0;doorT+=(target-doorT)*Math.min(1,deltaSeconds*4);if(Math.abs(target-doorT)<.01)doorT=target;rig.door.rotation.y=doorOpenAngle*(1-doorT)}
    },
    dispose(){running=false;motion.position.copy(trayRest);if(placed&&homeParent){homeParent.add(rig.vessel);rig.vessel.position.copy(homePosition);rig.vessel.quaternion.copy(homeQuaternion)}},
  }
}
