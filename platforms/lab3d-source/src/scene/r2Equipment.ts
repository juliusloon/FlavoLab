import { ensureInteractionLayers } from '../interaction/interactionLayers.ts'
import type { InstrumentRig } from './instrumentMotion.ts'
import * as THREE from 'three'
import type { ModelBuilder } from './modelPrimitives.ts'

export function createFilterAssembly(b:ModelBuilder){
  const root=b.group('syringe_filter_assembly')
  const sample=b.vessel('filtration_receiving_tube','tube',0.011,0.055,'滤液接收管',true,{closure:'none'}).group
  root.add(sample)
  const barrel=b.vessel('filter_syringe_barrel','tube',0.012,0.075,'过滤注射器',true,{appearance:'polypropylene',closure:'none'}).group
  barrel.position.y=0.091;root.add(barrel)
  const filter=b.cylinder('syringe_membrane_filter',0.022,0.009,b.assets.plastic(0xe5e9dc),32);filter.position.y=0.070;root.add(filter)
  const outlet=b.cylinder('filter_luer_outlet',0.0025,0.02,b.assets.plastic(0xe1e5d9));outlet.position.y=0.052;root.add(outlet)
  const inlet=b.cylinder('filter_luer_inlet',0.003,0.014,b.assets.plastic(0xe1e5d9));inlet.position.y=0.079;root.add(inlet)
  const rod=b.cylinder('syringe_plunger',0.003,0.055,b.assets.plastic(0xe6eae5));rod.position.y=0.153;root.add(rod)
  root.add(b.box('syringe_thumb_pad',0.04,0.004,0.018,0,0.210,0,b.assets.plastic(0xe5eae5)))
  root.add(b.box('syringe_finger_flange',0.045,0.003,0.014,0,0.163,0,b.assets.plastic(0xe5eae5)))
  b.mark(root,'注射器与膜过滤器','pretreatment');root.userData.filterPoreUm=0.45;root.userData.businessBinding='unassigned'
  return root
}
export function createR2Equipment(b:ModelBuilder,parent:THREE.Object3D){
  const {assets,group,box,holePlate,planeLabel,mark}=b
  const root=group('R2_equipment',parent);root.visible=false
  const waterBath=group('R2_water_bath',root);waterBath.position.set(0.36,0.775,-0.18)
  waterBath.add(box('R2_bath_base',0.36,0.025,0.29,0,0.0125,0,assets.plastic(0xc2cdd3)))
  for(const x of[-0.168,0.168])waterBath.add(box('R2_bath_side',0.024,0.115,0.29,x,0.070,0,assets.plastic(0xc2cdd3)))
  for(const z of[-0.132,0.132])waterBath.add(box('R2_bath_end',0.312,0.115,0.026,0,0.070,z,assets.plastic(0xc2cdd3)))
  waterBath.add(box('R2_stainless_tank_floor',0.310,0.005,0.235,0,0.029,0,assets.metal(0xc0ced0),false))
  for(const x of[-0.153,0.153])waterBath.add(box('R2_inner_wall',0.004,0.084,0.235,x,0.073,0,assets.metal()))
  const water=new THREE.Mesh(assets.geometry('bath-water-surface',()=>new THREE.PlaneGeometry(0.30,0.225)),assets.material('bath-water',()=>new THREE.MeshStandardMaterial({color:0x598fa6,transparent:true,opacity:0.45,roughness:0.25,depthWrite:false,side:THREE.DoubleSide})))
  water.name='R2_bath_water';water.rotation.x=-Math.PI/2;water.position.y=0.094;water.userData.role='utility_water_illustration';waterBath.add(water)
  const support=holePlate('R2_bath_support',0.30,0.23,[{x:-0.07,z:0,radius:0.0092},{x:0.07,z:0,radius:0.0092}]);const carrier=group('R2_bath_carrier',waterBath);carrier.position.y=0.139;carrier.add(support)
  planeLabel(waterBath,'R2_bath_label',{title:'WATER BATH',subtitle:'水浴设定',footer:'非实测温度',dark:true},0.19,0.043,new THREE.Vector3(0,0.063,0.147))
  mark(waterBath,'恒温水浴锅')
  const tube=b.vessel('R2_15ml_conical_tube','tube',0.0080,0.110,'15 mL 水解反应管',false,{capColor:0x40789e,appearance:'polypropylene',closure:'screw',clarity:true});tube.group.position.set(0.12,0.80,0.16);root.add(tube.group)
  tube.group.userData.businessBinding='current_run_group_primary'
  const heaterBlock=group('R2_heater_block',root)
  heaterBlock.add(box('heater-case',0.20,0.075,0.19,0,0.0375,0,assets.metal(0xc7d0cc)))
  const holes=[-0.045,0.045].flatMap(x=>[-0.035,0.035].map(z=>({x,z,radius:0.012})))
  const plate=holePlate('R2_quench_bores',0.18,0.16,holes);plate.position.y=0.083;heaterBlock.add(plate)
  const warm=assets.material('heater-well-indicator',()=>new THREE.MeshStandardMaterial({color:0x7b4c46,emissive:0x6e2017,emissiveIntensity:0.12,roughness:0.7}))
  const wellGeometry=assets.geometry('heater-well-bottom',()=>new THREE.CylinderGeometry(0.011,0.011,0.003,16))
  heaterBlock.add(b.instances('R2_well_temperature_illustration',wellGeometry,warm,holes.map(h=>({position:new THREE.Vector3(h.x,0.075,h.z)}))))
  planeLabel(heaterBlock,'heater-label',{title:'100°C',subtitle:'样品终止设定',footer:'30 min · 流程计时',dark:true},0.15,0.038,new THREE.Vector3(0,0.037,0.097))
  mark(heaterBlock,'干浴加热块');heaterBlock.userData.heatIndicator='illustration_only'
  const filter=createFilterAssembly(b);filter.position.set(3.33,0.775,0.18);root.add(filter)
  heaterBlock.position.set(3.00,0.775,0.18)
  const rig:InstrumentRig={shell:waterBath,tray:carrier,animationNode:ensureInteractionLayers(carrier).animation,motionAmplitudeM:0,vessel:tube.group,mount:new THREE.Vector3(-0.07,-0.02,0)}
  return{root,waterBath,tube,heaterBlock,filter,rig}
}
