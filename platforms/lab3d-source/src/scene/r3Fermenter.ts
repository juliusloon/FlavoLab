import * as THREE from 'three'
import type { ModelBuilder } from './modelPrimitives.ts'

export function createR3Fermenter(b:ModelBuilder,parent:THREE.Object3D){
  const {assets,group,box,cylinder,pipe,mark}=b
  const root=group('R3_fermenter_group',parent);root.position.set(0,0,0);root.visible=false
  root.add(box('R3_fermenter_stand',0.75,0.28,0.67,0,0.14,0,assets.metal(0xb9c5c8)))
  const tank=b.vessel('R3_fermenter_vessel','fermenter',0.23,0.68,'全细胞培养罐',false,{closure:'none',clarity:true});tank.group.position.y=0.31;root.add(tank.group)
  tank.group.userData.businessBinding='current_run_group_primary'
  for(const [i,y]of [0.2925,0.995].entries()){
    const flange=cylinder('R3_flange_'+i,0.268,0.035,assets.metal(0xb2c0c4),48);flange.position.y=y;root.add(flange)
    const bolt=assets.geometry('flange-bolt',()=>new THREE.CylinderGeometry(0.009,0.009,0.018,8))
    root.add(b.instances('R3_flange_bolts_'+i,bolt,assets.metal(0x71868e),Array.from({length:12},(_,j)=>({position:new THREE.Vector3(Math.sin(j*Math.PI/6)*0.247,y+0.0265,Math.cos(j*Math.PI/6)*0.247)}))))
  }
  const drive=group('R3_agitation_system',root)
  const motor=group('R3_fermenter_motor',drive);motor.position.y=1.03
  const housing=cylinder('R3_motor_case',0.090,0.20,assets.metal(0x45565d),32);motor.add(housing)
  motor.add(b.instances('R3_motor_cooling_fins',assets.geometry('motor-fin',()=>new THREE.BoxGeometry(0.008,0.14,0.026)),assets.metal(0x45565d),
    Array.from({length:20},(_,i)=>{const angle=i*Math.PI/10;return{position:new THREE.Vector3(Math.sin(angle)*0.094,0.10,Math.cos(angle)*0.094),rotation:new THREE.Euler(0,angle,0)}})))
  const impeller=group('R3_fermenter_impeller',drive)
  const shaft=cylinder('R3_impeller_shaft',0.008,0.69,assets.metal(0xb5c4c9));shaft.position.y=0.405+0.69/2;impeller.add(shaft)
  for(const [i,y]of [0.46,0.68].entries()){
    impeller.add(box('R3_impeller_blade_x_'+i,0.28,0.014,0.045,0,y,0,assets.metal(0xb7c4c9)))
    impeller.add(box('R3_impeller_blade_z_'+i,0.045,0.014,0.28,0,y,0,assets.metal(0xb7c4c9)))
    const hub=cylinder('R3_impeller_hub_'+i,0.023,0.028);hub.position.y=y-0.014;impeller.add(hub)
  }
  for(const [i,label]of ['pH','DO'].entries()){
    const probe=cylinder('R3_'+label+'_probe',0.006,0.38,assets.metal(0xadbdbd),16)
    probe.position.set(i===0?-0.12:0.12,0.70,0.04);probe.rotation.z=i===0?-0.16:0.16;root.add(probe)
    const port=cylinder('R3_'+label+'_port',0.014,0.028);port.position.set(i===0?-0.17:0.17,1.024,0.04);root.add(port)
  }
  const ventilation=group('R3_ventilation_system',root)
  const air=group('R3_air_inlet',ventilation)
  const filter=cylinder('R3_sterile_air_filter',0.038,0.020,assets.plastic(0xe6eae4),32);filter.rotation.z=Math.PI/2;filter.position.set(-0.38,0.79,0);air.add(filter)
  air.add(pipe('R3_air_filter_to_head',new THREE.CubicBezierCurve3(new THREE.Vector3(-0.39,0.79,0),new THREE.Vector3(-0.45,1.16,0),new THREE.Vector3(-0.13,1.20,-0.07),new THREE.Vector3(-0.10,1.03,-0.07)),0.004))
  air.add(pipe('R3_air_supply',new THREE.CubicBezierCurve3(new THREE.Vector3(-0.40,0.79,0),new THREE.Vector3(-0.57,0.78,0),new THREE.Vector3(-0.60,0.45,0),new THREE.Vector3(-0.52,0.36,0.1)),0.004))
  mark(air,'无菌空气进气组件')
  const exhaust=group('R3_exhaust_condenser',ventilation),coilPoints=Array.from({length:97},(_,i)=>{
    const t=i/96,angle=t*Math.PI*8
    return new THREE.Vector3(0.37+Math.sin(angle)*0.044,0.75+t*0.30,Math.cos(angle)*0.044)
  })
  exhaust.add(pipe('R3_exhaust_serpentine_coil',new THREE.CatmullRomCurve3(coilPoints),0.006,assets.metal(0xb9cdd0),96))
  exhaust.add(pipe('R3_head_to_condenser',new THREE.CubicBezierCurve3(new THREE.Vector3(0.08,1.03,-0.09),new THREE.Vector3(0.1,1.17,-0.09),new THREE.Vector3(0.37,1.17,0.044),coilPoints.at(-1)!),0.005))
  exhaust.add(pipe('R3_exhaust_outlet',new THREE.CubicBezierCurve3(coilPoints[0],new THREE.Vector3(0.39,0.68,0.044),new THREE.Vector3(0.49,0.68,0.06),new THREE.Vector3(0.49,0.57,0.1)),0.005))
  mark(exhaust,'排气冷凝管')

  const control=group('R3_fermenter_control_cabinet',root);control.position.set(0.66,0,-0.49)
  control.add(box('control_cabinet_case',0.35,0.89,0.29,0,0.445,0,assets.plastic(0xd0dade)))
  b.planeLabel(control,'fermenter-control',{title:'BIOREACTOR',subtitle:'pH / DO / 搅拌',footer:'等待设定与测量资料',dark:true},0.27,0.18,new THREE.Vector3(0,0.66,0.148))
  for(let i=0;i<3;i++){
    const knob=cylinder('fermenter_control_dial_'+i,0.021,0.013,assets.plastic(0x344c51));knob.rotation.x=Math.PI/2;knob.position.set(-0.09+i*0.09,0.47,0.153);control.add(knob)
  }
  mark(control,'发酵罐控制柜')
  const feedSystem=group('R3_feed_system',root)
  const feedShelf=group('R3_feed_shelf',feedSystem);feedShelf.position.set(0.99,0,0.02)
  feedShelf.add(box('feed_shelf_top',0.30,0.025,0.94,0,0.3025,0,assets.metal()))
  for(const z of[-0.41,0.41])for(const x of[-0.13,0.13])feedShelf.add(box('feed_shelf_leg',0.024,0.29,0.024,x,0.145,z))
  const feeds=[]
  for(const [i,title]of ['碳源补料（葡萄糖/果糖）','磷酸调节液','氨水调节液'].entries()){
    const height=[0.23,0.28,0.20][i],z=(i-1)*0.30
    const bottle=b.vessel('R3_fermenter_'+['feed','acid','base'][i]+'_bottle','bottle',0.061,height,title,true,{appearance:i===1?'amber':'glass'})
    bottle.group.position.set(0,0.315,z);feedShelf.add(bottle.group);feeds.push(bottle.group)
    const pump=group('R3_peristaltic_pump_'+i,feedSystem);pump.position.set(0.63,0.37,z+0.02)
    pump.add(box('pump_case_'+i,0.12,0.09,0.085,0,0.045,0,assets.plastic(0xd5ded9)))
    const head=cylinder('pump_rotor_'+i,0.034,0.013,assets.plastic(0x4d686b));head.rotation.x=Math.PI/2;head.position.set(0,0.045,0.049);pump.add(head)
    const start=new THREE.Vector3(0.99,0.315+height*1.08,z+0.02),inlet=new THREE.Vector3(0.67,0.415,z+0.075),outlet=new THREE.Vector3(0.59,0.415,z+0.075),port=new THREE.Vector3(-0.08+i*0.08,1.034,-0.12)
    const feedPort=cylinder('R3_feed_port_'+i,0.008,0.025);feedPort.position.set(port.x,1.022,port.z);root.add(feedPort)
    const tubing=assets.plastic([0xe2e8d9,0xb9d3df,0xe1c9bb][i])
    feedSystem.add(pipe('R3_feed_to_pump_'+i,new THREE.CubicBezierCurve3(start,new THREE.Vector3(0.92,0.75,z),new THREE.Vector3(0.74,0.71,z),inlet),0.003,tubing))
    feedSystem.add(pipe('R3_pump_to_tank_'+i,new THREE.CubicBezierCurve3(outlet,new THREE.Vector3(0.53,1.18,z),new THREE.Vector3(0.15,1.25,-0.12),port),0.003,tubing))
    pump.add(pipe('R3_pump_tube_loop_'+i,new THREE.CatmullRomCurve3([new THREE.Vector3(0.04,0.045,0.055),new THREE.Vector3(0.03,0.077,0.059),new THREE.Vector3(-0.03,0.077,0.059),new THREE.Vector3(-0.04,0.045,0.055)]),0.003,tubing,16))
    mark(pump,'蠕动泵 '+(i+1))
  }
  mark(root,'发酵罐系统');mark(tank.group,'发酵罐体','reaction_container')
  return{root,tank,motor,impeller,control,air,exhaust,feedShelf,feeds,feedSystem,drive,ventilation}
}
