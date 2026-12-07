import * as THREE from 'three'
import type { ModelBuilder } from './modelPrimitives.ts'
import { bezierProfile, latheFromProfile } from './vesselGeometry.ts'

export function createCommonAssets(b:ModelBuilder,parent:THREE.Object3D){
  const {assets,group,box,holePlate,cylinder,planeLabel,mark}=b
  const bench=group('public_lab_bench',parent)
  bench.add(box('lab_bench',1.7,0.055,0.88,0,0.7475,0,assets.plastic(0x334955)))
  bench.add(box('bench_front_edge',1.68,0.018,0.02,0,0.72,0.43,assets.metal(0x263c46)))
  for(const x of[-0.73,0.73])for(const z of[-0.34,0.34])bench.add(box('bench_leg',0.045,0.72,0.045,x,0.36,z,assets.metal(0x9eadae)))
  const reagentTray=group('reagent_tray',bench);reagentTray.position.set(-0.27,0.775,0.07)
  reagentTray.add(box('reagent_tray_base',0.61,0.012,0.40,0,0.006,0,assets.plastic(0x42666b)))
  const sampleRack=group('sample_rack',bench);sampleRack.position.set(0.58,0.785,0.16)
  const rackHoles=[-0.075,0,0.075].flatMap(x=>[-0.045,0.045].map(z=>({x,z,radius:0.012})))
  sampleRack.userData.holes=rackHoles
  sampleRack.add(box('sample_rack_base',0.25,0.006,0.19,0,0.003,0,assets.plastic(0xb4c9bf)))
  for(const x of [-0.116,0.116])for(const z of [-0.081,0.081])sampleRack.add(box('rack_pillar',0.009,0.034,0.009,x,0.023,z,assets.plastic(0xb4c9bf)))
  const rackPlate=holePlate('sample_rack_bores',0.25,0.19,rackHoles)
  const lower=holePlate('sample_rack_lower_bores',0.25,0.19,rackHoles);lower.position.y=0.020;lower.userData.guidanceOnly=true;sampleRack.add(lower)
  rackPlate.position.y=0.04;sampleRack.add(rackPlate);mark(sampleRack,'样品架','sample_rack')
  for(const [i,h] of rackHoles.entries()){
    const rim=new THREE.Mesh(new THREE.TorusGeometry(0.0125,0.0006,8,32),assets.plastic(0xb4c9bf));rim.rotation.x=Math.PI/2;rim.position.set(h.x,0.0484,h.z);sampleRack.add(rim)
    const number=planeLabel(sampleRack,'well-number-'+i,{title:String(i+1)},0.017,0.012,new THREE.Vector3(h.x,0.0486,h.z+0.021));number.rotation.x=-Math.PI/2
  }

  const ice=group('enzyme_ice_box',bench);ice.position.set(-0.40,0.775,-0.30)
  ice.add(box('ice_box_body',0.30,0.055,0.22,0,0.0275,0,assets.plastic(0xb4dce8)))
  const icePlate=holePlate('ice_box_wells',0.278,0.198,[-0.085,0,0.085].flatMap(x=>[-0.047,0.047].map(z=>({x,z,radius:0.014}))))
  icePlate.position.y=0.061;ice.add(icePlate)
  mark(ice,'酶液冰盒');ice.userData.businessBinding='current_route_reagent_lots'
  planeLabel(ice,'ice-box-label',{title:'酶液冰盒',subtitle:'点击盒内酶管选择',footer:'按批次加样'},0.20,0.04,new THREE.Vector3(0,0.027,0.112))

  const pipette=group('adjustable_pipette',bench);pipette.position.set(-0.72,0.775,0.25)
  pipette.add(box('pipette_stand',0.19,0.012,0.12,0,0.006,0,assets.metal()))
  for(let i=0;i<2;i++){
    const handle=group('pipette_'+(i+1),pipette);handle.position.set(i===0?-0.045:0.045,0.012,0);handle.scale.setScalar(i===0?1:0.88)
    const profile=bezierProfile([{radius:0.002,y:0},{radius:0.004,y:0.025},{radius:0.008,y:0.045},{radius:0.011,y:0.065},{radius:0.013,y:0.145},{radius:0.009,y:0.171}])
    const body=new THREE.Mesh(assets.geometry('pipette-contour',()=>latheFromProfile(profile,64)),assets.plastic(0xe9ede9));body.name='pipette_body_'+i;handle.add(body)
    const button=cylinder('pipette_thumb_button_'+i,0.009,0.016,assets.plastic(i===0?0xc6b448:0x5e9cb7));button.position.y=0.17;handle.add(button)
    const ejector=cylinder('pipette_tip_ejector_'+i,0.008,0.006,assets.plastic(0x57777e));ejector.position.y=0.039;handle.add(ejector)
    handle.add(box('pipette_eject_lever_'+i,0.004,0.09,0.006,0.015,0.105,0,assets.metal()))
    const gripGeometry=assets.geometry('pipette-grip-ring',()=>new THREE.TorusGeometry(0.0121,0.0006,4,24))
    const grip=b.instances('pipette_grip_rings_'+i,gripGeometry,assets.plastic(0xc5d0d4),[0.063,0.071,0.079].map(y=>({position:new THREE.Vector3(0,y,0),rotation:new THREE.Euler(Math.PI/2,0,0)})));grip.userData.guidanceOnly=true;handle.add(grip)
    const collar=cylinder('pipette_nozzle_collar_'+i,0.0045,0.012,assets.plastic(0x52636c));collar.position.y=0.012;collar.userData.guidanceOnly=true;handle.add(collar)
    const bezel=box('pipette_display_bezel_'+i,0.032,0.052,0.003,0,0.109,0.0145,assets.plastic(0x475b62));bezel.userData.guidanceOnly=true;handle.add(bezel)
    const display=planeLabel(handle,'pipette_label_'+i,{title:i===0?'P20':'P200',subtitle:i===0?'0–20 μL':'20–200 μL',footer:'教学模型'},0.027,0.046,new THREE.Vector3(0,0.109,0.0165));display.userData.guidanceOnly=true
    handle.userData.operationAnchors={tip:{x:0,y:-0.038,z:0}}
    mark(handle,i===0?'移液器 P20（0–20 μL）':'移液器 P200（20–200 μL）','pipette')
  }
  mark(pipette,'移液器套装 P20／P200','pipette')

  const glassRack=group('graduated_pipette_rack',bench);glassRack.position.set(-0.72,0.775,-0.30)
  glassRack.add(box('graduated_rack_base',0.13,0.012,0.07,0,0.006,0,assets.plastic(0x8fa3ad)))
  glassRack.add(box('graduated_rack_post',0.012,0.20,0.012,-0.05,0.10,0,assets.metal()))
  glassRack.add(box('graduated_rack_arm',0.11,0.008,0.05,-0.005,0.185,0,assets.metal()))
  for(let i=0;i<2;i++){
    const tube=cylinder('graduated_pipette_'+(i===0?'5ml':'10ml'),0.0045,i===0?0.22:0.26,assets.readableShell('glass'))
    tube.position.set(0.01+i*0.045,0.012,0);glassRack.add(tube)
    const band=cylinder('graduated_pipette_band_'+i,0.0052,0.012,assets.plastic(i===0?0x5a9ec8:0x67a567))
    band.position.set(0.01+i*0.045,i===0?0.20:0.24,0);glassRack.add(band)
  }
  const glassLabel=planeLabel(glassRack,'graduated_rack_label',{title:'刻度移液管',subtitle:'5 mL／10 mL',footer:'免枪头'},0.12,0.03,new THREE.Vector3(0.01,0.045,0.04));glassLabel.userData.guidanceOnly=true
  mark(glassRack,'刻度移液管 5／10 mL（免枪头）','pipette')

  const tips=group('pipette_tip_box',bench);tips.position.set(-0.72,0.775,-0.07)
  tips.add(box('tip_box_base',0.25,0.025,0.17,0,0.0125,0,assets.plastic(0xd4e0da)))
  const lid=box('tip_box_lid',0.256,0.003,0.176,0,0.093,-0.03,b.acrylic());lid.rotation.x=-0.55;lid.userData.guidanceOnly=true;tips.add(lid)
  const socketTray=box('tip_box_socket_tray',0.24,0.008,0.16,0,0.059,0,assets.plastic(0xe1e8e9));socketTray.userData.guidanceOnly=true;tips.add(socketTray)
  const socketGeometry=assets.geometry('tip-box-socket-rim',()=>new THREE.RingGeometry(0.0048,0.0065,16))
  const sockets=b.instances('tip_box_socket_plate',socketGeometry,assets.plastic(0x61737c),Array.from({length:24},(_,i)=>({position:new THREE.Vector3(-0.09+(i%6)*0.036,0.0631,-0.05+Math.floor(i/6)*0.033),rotation:new THREE.Euler(-Math.PI/2,0,0)})))
  sockets.userData.guidanceOnly=true;tips.add(sockets)
  const tipLabel=planeLabel(tips,'tip_box_label',{title:'洁净枪头盒'},0.15,0.025,new THREE.Vector3(0,0.025,0.087));tipLabel.userData.guidanceOnly=true
  const poses=Array.from({length:24},(_,i)=>({position:new THREE.Vector3(-0.09+(i%6)*0.036,0.027,-0.05+Math.floor(i/6)*0.033)}))
  const tipGeometry=assets.geometry('pipette-tip',()=>latheFromProfile([{radius:0.0008,y:0},{radius:0.004,y:0.032},{radius:0.0048,y:0.038}],24))
  for(const [i,color]of [0xe0c24d,0x5a9ec8].entries())tips.add(b.instances('tips_'+i,tipGeometry,assets.plastic(color),poses.filter((_,j)=>j%2===i)))
  tips.userData.operationAnchors={tipDock:{x:-0.09,y:0.066,z:-0.05}}
  mark(tips,'枪头盒','consumable')

  const enzymeSlots=[-0.085,0,0.085].flatMap(x=>[-0.047,0.047].map(z=>new THREE.Vector3(x,0.048,z)))
  return{bench,reagentTray,sampleRack,pipette,ice,tips,enzymeSlots}
}
