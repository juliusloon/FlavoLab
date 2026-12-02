import * as THREE from 'three'
import type { ModelBuilder } from './modelPrimitives.ts'

export function createR3Fermenter(b:ModelBuilder,parent:THREE.Object3D){
  const {assets,group,box,cylinder,pipe,mark}=b
  const root=group('R3_fermenter_group',parent);root.position.set(0,0,0);root.visible=false
  root.add(box('R3_fermenter_stand',.75,.28,.67,0,.14,0,assets.metal(0xb9c5c8)))
  const tank=b.vessel('R3_fermenter_vessel','fermenter',.23,.68,'全细胞培养罐',false,{closure:'none',clarity:true});tank.group.position.y=.31;root.add(tank.group)
  tank.group.userData.businessBinding='current_run_group_primary'
  for(const [i,y]of [.2925,.995].entries()){
    const flange=cylinder('R3_flange_'+i,.268,.035,assets.metal(0xb2c0c4),48);flange.position.y=y;root.add(flange)
    const bolt=assets.geometry('flange-bolt',()=>new THREE.CylinderGeometry(.009,.009,.018,8))
    root.add(b.instances('R3_flange_bolts_'+i,bolt,assets.metal(0x71868e),Array.from({length:12},(_,j)=>({position:new THREE.Vector3(Math.sin(j*Math.PI/6)*.247,y+.0265,Math.cos(j*Math.PI/6)*.247)}))))
  }
  const drive=group('R3_agitation_system',root)
  const motor=group('R3_fermenter_motor',drive);motor.position.y=1.03
  const housing=cylinder('R3_motor_case',.090,.20,assets.metal(0x45565d),32);motor.add(housing)
  motor.add(b.instances('R3_motor_cooling_fins',assets.geometry('motor-fin',()=>new THREE.BoxGeometry(.008,.14,.026)),assets.metal(0x45565d),
    Array.from({length:20},(_,i)=>{const angle=i*Math.PI/10;return{position:new THREE.Vector3(Math.sin(angle)*.094,.10,Math.cos(angle)*.094),rotation:new THREE.Euler(0,angle,0)}})))
  const impeller=group('R3_fermenter_impeller',drive)
  const shaft=cylinder('R3_impeller_shaft',.008,.69,assets.metal(0xb5c4c9));shaft.position.y=.405+.69/2;impeller.add(shaft)
  for(const [i,y]of [.46,.68].entries()){
    impeller.add(box('R3_impeller_blade_x_'+i,.28,.014,.045,0,y,0,assets.metal(0xb7c4c9)))
    impeller.add(box('R3_impeller_blade_z_'+i,.045,.014,.28,0,y,0,assets.metal(0xb7c4c9)))
    const hub=cylinder('R3_impeller_hub_'+i,.023,.028);hub.position.y=y-.014;impeller.add(hub)
  }
  for(const [i,label]of ['pH','DO'].entries()){
    const probe=cylinder('R3_'+label+'_probe',.006,.38,assets.metal(0xadbdbd),16)
    probe.position.set(i===0?-.12:.12,.70,.04);probe.rotation.z=i===0?-.16:.16;root.add(probe)
    const port=cylinder('R3_'+label+'_port',.014,.028);port.position.set(i===0?-.17:.17,1.024,.04);root.add(port)
  }
  const ventilation=group('R3_ventilation_system',root)
  const air=group('R3_air_inlet',ventilation)
  const filter=cylinder('R3_sterile_air_filter',.038,.020,assets.plastic(0xe6eae4),32);filter.rotation.z=Math.PI/2;filter.position.set(-.38,.79,0);air.add(filter)
  air.add(pipe('R3_air_filter_to_head',new THREE.CubicBezierCurve3(new THREE.Vector3(-.39,.79,0),new THREE.Vector3(-.45,1.16,0),new THREE.Vector3(-.13,1.20,-.07),new THREE.Vector3(-.10,1.03,-.07)),.004))
  air.add(pipe('R3_air_supply',new THREE.CubicBezierCurve3(new THREE.Vector3(-.40,.79,0),new THREE.Vector3(-.57,.78,0),new THREE.Vector3(-.60,.45,0),new THREE.Vector3(-.52,.36,.1)),.004))
  mark(air,'无菌空气进气组件')
  const exhaust=group('R3_exhaust_condenser',ventilation),coilPoints=Array.from({length:97},(_,i)=>{
    const t=i/96,angle=t*Math.PI*8
    return new THREE.Vector3(.37+Math.sin(angle)*.044,.75+t*.30,Math.cos(angle)*.044)
  })
  exhaust.add(pipe('R3_exhaust_serpentine_coil',new THREE.CatmullRomCurve3(coilPoints),.006,assets.metal(0xb9cdd0),96))
  exhaust.add(pipe('R3_head_to_condenser',new THREE.CubicBezierCurve3(new THREE.Vector3(.08,1.03,-.09),new THREE.Vector3(.1,1.17,-.09),new THREE.Vector3(.37,1.17,.044),coilPoints.at(-1)!),.005))
  exhaust.add(pipe('R3_exhaust_outlet',new THREE.CubicBezierCurve3(coilPoints[0],new THREE.Vector3(.39,.68,.044),new THREE.Vector3(.49,.68,.06),new THREE.Vector3(.49,.57,.1)),.005))
  mark(exhaust,'排气冷凝管')

  const control=group('R3_fermenter_control_cabinet',root);control.position.set(.66,0,-.49)
  control.add(box('control_cabinet_case',.35,.89,.29,0,.445,0,assets.plastic(0xd0dade)))
  b.planeLabel(control,'fermenter-control',{title:'BIOREACTOR',subtitle:'pH / DO / 搅拌',footer:'等待设定与测量资料',dark:true},.27,.18,new THREE.Vector3(0,.66,.148))
  for(let i=0;i<3;i++){
    const knob=cylinder('fermenter_control_dial_'+i,.021,.013,assets.plastic(0x344c51));knob.rotation.x=Math.PI/2;knob.position.set(-.09+i*.09,.47,.153);control.add(knob)
  }
  mark(control,'发酵罐控制柜')
  const feedSystem=group('R3_feed_system',root)
  const feedShelf=group('R3_feed_shelf',feedSystem);feedShelf.position.set(.99,0,.02)
  feedShelf.add(box('feed_shelf_top',.30,.025,.94,0,.3025,0,assets.metal()))
  for(const z of[-.41,.41])for(const x of[-.13,.13])feedShelf.add(box('feed_shelf_leg',.024,.29,.024,x,.145,z))
  const feeds=[]
  for(const [i,title]of ['碳源补料（葡萄糖/果糖）','磷酸调节液','氨水调节液'].entries()){
    const height=[.23,.28,.20][i],z=(i-1)*.30
    const bottle=b.vessel('R3_fermenter_'+['feed','acid','base'][i]+'_bottle','bottle',.061,height,title,true,{appearance:i===1?'amber':'glass'})
    bottle.group.position.set(0,.315,z);feedShelf.add(bottle.group);feeds.push(bottle.group)
    const pump=group('R3_peristaltic_pump_'+i,feedSystem);pump.position.set(.63,.37,z+.02)
    pump.add(box('pump_case_'+i,.12,.09,.085,0,.045,0,assets.plastic(0xd5ded9)))
    const head=cylinder('pump_rotor_'+i,.034,.013,assets.plastic(0x4d686b));head.rotation.x=Math.PI/2;head.position.set(0,.045,.049);pump.add(head)
    const start=new THREE.Vector3(.99,.315+height*1.08,z+.02),inlet=new THREE.Vector3(.67,.415,z+.075),outlet=new THREE.Vector3(.59,.415,z+.075),port=new THREE.Vector3(-.08+i*.08,1.034,-.12)
    const feedPort=cylinder('R3_feed_port_'+i,.008,.025);feedPort.position.set(port.x,1.022,port.z);root.add(feedPort)
    const tubing=assets.plastic([0xe2e8d9,0xb9d3df,0xe1c9bb][i])
    feedSystem.add(pipe('R3_feed_to_pump_'+i,new THREE.CubicBezierCurve3(start,new THREE.Vector3(.92,.75,z),new THREE.Vector3(.74,.71,z),inlet),.003,tubing))
    feedSystem.add(pipe('R3_pump_to_tank_'+i,new THREE.CubicBezierCurve3(outlet,new THREE.Vector3(.53,1.18,z),new THREE.Vector3(.15,1.25,-.12),port),.003,tubing))
    pump.add(pipe('R3_pump_tube_loop_'+i,new THREE.CatmullRomCurve3([new THREE.Vector3(.04,.045,.055),new THREE.Vector3(.03,.077,.059),new THREE.Vector3(-.03,.077,.059),new THREE.Vector3(-.04,.045,.055)]),.003,tubing,16))
    mark(pump,'蠕动泵 '+(i+1))
  }
  mark(root,'发酵罐系统');mark(tank.group,'发酵罐体','reaction_container')
  return{root,tank,motor,impeller,control,air,exhaust,feedShelf,feeds,feedSystem,drive,ventilation}
}
