import { ensureInteractionLayers } from '../interaction/interactionLayers.ts'
import * as THREE from 'three'
import type { ModelBuilder } from './modelPrimitives.ts'
import type { InstrumentRig } from './instrumentMotion.ts'

export function createR3ShakeFlask(b:ModelBuilder,parent:THREE.Object3D){
  const {assets,group,box,mark}=b
  const root=group('R3_shake_flask_group',parent);root.visible=false
  const flask=b.vessel('R3_flask','flask',0.051,0.148,'培养摇瓶',false,{closure:'cloth',clarity:true});flask.group.position.set(0.12,0.79,0.16);root.add(flask.group)
  flask.group.userData.businessBinding='current_run_group_primary'
  const shaker=b.instrument('R3_shaker',root,0.42,-0.20,true)
  for(const name of ['R3_shaker_case','R3_shaker_skirt'])shaker.shell.getObjectByName(name)?.removeFromParent()
  for(const name of ['R3_shaker_panel_recess','R3_shaker_setpoint','R3_shaker_control_knob','R3_shaker_screws','R3_shaker_status_led']){
    shaker.shell.getObjectByName(name)?.removeFromParent()
  }
  const vents=shaker.shell.getObjectByName('R3_shaker_vents');if(vents)vents.scale.x=0.242/0.156
  for(const part of [...shaker.tray.children])if(part.name==='R3_shaker_clamp')part.removeFromParent()
  shaker.shell.add(box('R3_shaker_white_base',0.48,0.07,0.40,0,0.035,0,assets.plastic(0xc2cdd3)))
  for(const x of[-0.228,0.228])shaker.shell.add(box('R3_shaker_side_wall',0.024,0.30,0.40,x,0.22,0,assets.plastic(0xc2cdd3)))
  shaker.shell.add(box('R3_shaker_back',0.432,0.30,0.018,0,0.22,-0.191,assets.plastic(0xc2cdd3)))
  shaker.shell.add(box('R3_shaker_roof',0.48,0.020,0.40,0,0.38,0,assets.plastic(0xc2cdd3)))
  for(const name of ['R3_shaker_bored_plate','R3_shaker_well_bases'])shaker.tray.getObjectByName(name)?.removeFromParent()
  shaker.tray.add(b.holePlate('R3_shaker_bored_plate',0.42,0.32,[-0.10,0.10].flatMap(x=>[-0.07,0.07].map(z=>({x,z,radius:0.052})))))
  for(const cx of[-0.10,0.10])for(const cz of[-0.07,0.07])for(const side of[-1,1])shaker.tray.add(box('R3_flask_spring_clamp',0.010,0.035,0.06,cx+side*0.0625,0.021,cz,assets.metal(0x8eabae)))
  const door=group('R3_shaker_door_hinge',shaker.shell);door.position.set(-0.229,0.08,0.205);door.rotation.y=-Math.PI/5
  door.add(box('R3_shaker_glass_door',0.43,0.28,0.006,0.215,0.14,0,b.acrylic(),false))
  door.add(box('R3_shaker_door_handle',0.011,0.09,0.02,0.399,0.14,0.016,assets.plastic(0x41615e)))
  const rig:InstrumentRig={shell:shaker.shell,tray:shaker.tray,animationNode:ensureInteractionLayers(shaker.tray).animation,vessel:flask.group,mount:new THREE.Vector3(0,0.010,0),door,setDisplay:shaker.setDisplay}
  mark(shaker.root,'恒温摇床');mark(shaker.tray,'摇瓶夹具托盘','moving_tray')

  const cleanBench=group('R3_clean_bench',root);cleanBench.position.set(-2.55,0,0)
  cleanBench.add(box('clean_bench_worktop',1.05,0.035,0.50,0,0.7575,0,assets.metal(0xcbd5d5)))
  for(const x of[-0.46,0.46])for(const z of[-0.20,0.20])cleanBench.add(box('clean_bench_leg',0.035,0.74,0.035,x,0.37,z))
  cleanBench.add(box('clean_bench_rear',1.05,0.68,0.026,0,1.10,-0.237,assets.metal(0xd0d9d6)))
  for(const x of[-0.513,0.513])cleanBench.add(box('clean_bench_side',0.024,0.68,0.50,x,1.10,0,assets.metal(0xd0d9d6)))
  cleanBench.add(box('clean_bench_filter_hood',1.05,0.10,0.50,0,1.45,0,assets.plastic(0xe3e9e5)))
  cleanBench.add(box('clean_bench_glass_sash',1.00,0.32,0.006,0,1.205,0.242,b.acrylic(),false))
  cleanBench.add(box('clean_bench_opening_rail',1.00,0.012,0.016,0,1.04,0.246,assets.metal()))
  const grille=assets.geometry('hood-grille-slot',()=>new THREE.BoxGeometry(0.035,0.004,0.14))
  cleanBench.add(b.instances('clean_bench_air_grille',grille,assets.plastic(0x71827b),Array.from({length:20},(_,i)=>({position:new THREE.Vector3(-0.456+i*0.048,1.397,-0.12)}))))
  b.planeLabel(cleanBench,'clean_bench_label',{title:'无菌操作区',subtitle:'超净工作台',footer:'按无菌操作规程'},0.28,0.06,new THREE.Vector3(0,1.45,0.255))
  mark(cleanBench,'无菌超净台');cleanBench.userData.frontOpeningHeightM=0.265

  return{root,flask,shaker,rig,cleanBench}
}
