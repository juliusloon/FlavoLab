import { ensureInteractionLayers } from '../interaction/interactionLayers.ts'
import type { InstrumentRig } from './instrumentMotion.ts'
import * as THREE from 'three'
import type { ModelBuilder } from './modelPrimitives.ts'

export function createFilterAssembly(b:ModelBuilder){
  const root=b.group('syringe_filter_assembly')
  const sample=b.vessel('filtration_receiving_tube','tube',.011,.055,'滤液接收管',true,{closure:'none'}).group
  root.add(sample)
  const barrel=b.vessel('filter_syringe_barrel','tube',.012,.075,'过滤注射器',true,{appearance:'polypropylene',closure:'none'}).group
  barrel.position.y=.091;root.add(barrel)
  const filter=b.cylinder('syringe_membrane_filter',.022,.009,b.assets.plastic(0xe5e9dc),32);filter.position.y=.070;root.add(filter)
  const outlet=b.cylinder('filter_luer_outlet',.0025,.02,b.assets.plastic(0xe1e5d9));outlet.position.y=.052;root.add(outlet)
  const inlet=b.cylinder('filter_luer_inlet',.003,.014,b.assets.plastic(0xe1e5d9));inlet.position.y=.079;root.add(inlet)
  const rod=b.cylinder('syringe_plunger',.003,.055,b.assets.plastic(0xe6eae5));rod.position.y=.153;root.add(rod)
  root.add(b.box('syringe_thumb_pad',.04,.004,.018,0,.210,0,b.assets.plastic(0xe5eae5)))
  root.add(b.box('syringe_finger_flange',.045,.003,.014,0,.163,0,b.assets.plastic(0xe5eae5)))
  b.mark(root,'注射器与膜过滤器','pretreatment');root.userData.filterPoreUm=.45;root.userData.businessBinding='unassigned'
  return root
}
export function createR2Equipment(b:ModelBuilder,parent:THREE.Object3D){
  const {assets,group,box,holePlate,planeLabel,mark}=b
  const root=group('R2_equipment',parent);root.visible=false
  const waterBath=group('R2_water_bath',root);waterBath.position.set(.36,.775,-.18)
  waterBath.add(box('R2_bath_base',.36,.025,.29,0,.0125,0,assets.plastic(0xc2cdd3)))
  for(const x of[-.168,.168])waterBath.add(box('R2_bath_side',.024,.115,.29,x,.070,0,assets.plastic(0xc2cdd3)))
  for(const z of[-.132,.132])waterBath.add(box('R2_bath_end',.312,.115,.026,0,.070,z,assets.plastic(0xc2cdd3)))
  waterBath.add(box('R2_stainless_tank_floor',.310,.005,.235,0,.029,0,assets.metal(0xc0ced0),false))
  for(const x of[-.153,.153])waterBath.add(box('R2_inner_wall',.004,.084,.235,x,.073,0,assets.metal()))
  const water=new THREE.Mesh(assets.geometry('bath-water-surface',()=>new THREE.PlaneGeometry(.30,.225)),assets.material('bath-water',()=>new THREE.MeshStandardMaterial({color:0x598fa6,transparent:true,opacity:.45,roughness:.25,depthWrite:false,side:THREE.DoubleSide})))
  water.name='R2_bath_water';water.rotation.x=-Math.PI/2;water.position.y=.094;water.userData.role='utility_water_illustration';waterBath.add(water)
  const support=holePlate('R2_bath_support',.30,.23,[{x:-.07,z:0,radius:.0092},{x:.07,z:0,radius:.0092}]);const carrier=group('R2_bath_carrier',waterBath);carrier.position.y=.139;carrier.add(support)
  planeLabel(waterBath,'R2_bath_label',{title:'WATER BATH',subtitle:'水浴设定',footer:'非实测温度',dark:true},.19,.043,new THREE.Vector3(0,.063,.147))
  mark(waterBath,'恒温水浴锅')
  const tube=b.vessel('R2_15ml_conical_tube','tube',.0080,.110,'15 mL 水解反应管',false,{capColor:0x40789e,appearance:'polypropylene',closure:'screw',clarity:true});tube.group.position.set(.12,.80,.16);root.add(tube.group)
  tube.group.userData.businessBinding='current_run_group_primary'
  const heaterBlock=group('R2_heater_block',root);heaterBlock.position.set(.43,.775,-.13)
  heaterBlock.add(box('heater-case',.20,.075,.19,0,.0375,0,assets.metal(0xc7d0cc)))
  const holes=[-.045,.045].flatMap(x=>[-.035,.035].map(z=>({x,z,radius:.012})))
  const plate=holePlate('R2_quench_bores',.18,.16,holes);plate.position.y=.083;heaterBlock.add(plate)
  const warm=assets.material('heater-well-indicator',()=>new THREE.MeshStandardMaterial({color:0x7b4c46,emissive:0x6e2017,emissiveIntensity:.12,roughness:.7}))
  const wellGeometry=assets.geometry('heater-well-bottom',()=>new THREE.CylinderGeometry(.011,.011,.003,16))
  heaterBlock.add(b.instances('R2_well_temperature_illustration',wellGeometry,warm,holes.map(h=>({position:new THREE.Vector3(h.x,.075,h.z)}))))
  planeLabel(heaterBlock,'heater-label',{title:'100°C',subtitle:'样品终止设定',footer:'30 min · 流程计时',dark:true},.15,.038,new THREE.Vector3(0,.037,.097))
  mark(heaterBlock,'干浴加热块');heaterBlock.userData.heatIndicator='illustration_only'
  const filter=createFilterAssembly(b);filter.position.set(3.33,.775,.18);root.add(filter)
  heaterBlock.position.set(3.00,.775,.18)
  const rig:InstrumentRig={shell:waterBath,tray:carrier,animationNode:ensureInteractionLayers(carrier).animation,motionAmplitudeM:0,vessel:tube.group,mount:new THREE.Vector3(-.07,-.02,0)}
  return{root,waterBath,tube,heaterBlock,filter,rig}
}
