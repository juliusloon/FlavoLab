import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createVessel, type RenderAssets, type VesselModel } from './renderAssets.ts'
export function createModelBuilder(assets:RenderAssets){
  const vessels:Array<VesselModel&{background:boolean}>=[]
  function vessel(name:string,kind:'bottle'|'tube'|'flask'|'fermenter',radius:number,height:number,title:string,background=false,options:{appearance?:'glass'|'polypropylene'|'amber';closure?:'screw'|'hinged'|'cloth'|'none';capColor?:THREE.ColorRepresentation;clarity?:boolean}={}){
    const value=createVessel(assets,{name,kind,radius,height,label:{title,subtitle:background?'分析与样品准备':'模拟操作',footer:'按样品与试剂资料核对'},quality:background?'background':'core',capColor:options.capColor??(kind==='flask'?0xe4dfcc:0x55776e),...options})
    vessels.push({...value,background});return value
  }
  function group(name:string,parent?:THREE.Object3D){const value=new THREE.Group();value.name=name;value.userData={modelId:name,origin:'bottom-center',role:'illustration',sourceKind:'teaching_fixture'};parent?.add(value);return value}
  function box(name:string,w:number,h:number,d:number,x:number,y:number,z:number,material:THREE.Material=assets.metal(),rounded=true){
    const key='box-'+[w,h,d,rounded].join('-')
    const geometry=assets.geometry(key,()=>rounded?new RoundedBoxGeometry(w,h,d,2,Math.min(w,h,d)*.12):new THREE.BoxGeometry(w,h,d))
    const value=new THREE.Mesh(geometry,material);value.name=name;value.position.set(x,y,z);value.castShadow=true;value.receiveShadow=true;return value
  }
  function planeLabel(parent:THREE.Object3D,name:string,text:{title:string;subtitle?:string;footer?:string;dark?:boolean},w:number,h:number,position:THREE.Vector3){
    const mesh=new THREE.Mesh(assets.geometry('plane-'+w+'-'+h,()=>new THREE.PlaneGeometry(w,h)),assets.labelMaterial(text,true))
    mesh.name=name;mesh.position.copy(position);mesh.userData.guidanceOnly=true;parent.add(mesh);return mesh
  }
  function holePlate(name:string,w:number,d:number,holes:Array<{x:number;z:number;radius:number}>,circular=false){
    const shape=new THREE.Shape(),r=Math.min(.009,w*.1,d*.1)
    if(circular)shape.absarc(0,0,Math.min(w,d)/2,0,Math.PI*2,false)
    else{shape.moveTo(-w/2+r,-d/2);shape.lineTo(w/2-r,-d/2);shape.quadraticCurveTo(w/2,-d/2,w/2,-d/2+r)
    shape.lineTo(w/2,d/2-r);shape.quadraticCurveTo(w/2,d/2,w/2-r,d/2);shape.lineTo(-w/2+r,d/2);shape.quadraticCurveTo(-w/2,d/2,-w/2,d/2-r);shape.lineTo(-w/2,-d/2+r);shape.quadraticCurveTo(-w/2,-d/2,-w/2+r,-d/2)}
    for(const h of holes){const path=new THREE.Path();path.absarc(h.x,-h.z,h.radius,0,Math.PI*2,true);shape.holes.push(path)}
    const geometry=assets.geometry('plate-'+name,()=>new THREE.ExtrudeGeometry(shape,{depth:.008,bevelEnabled:false,steps:1,curveSegments:16}))
    const value=new THREE.Mesh(geometry,assets.metal(0xb9c6cb));value.name=name;value.rotation.x=-Math.PI/2;value.castShadow=true;return value
  }
  function instrument(name:string,parent:THREE.Object3D,x:number,z:number,shake=false){
    const root=group(name,parent);root.position.set(x,.785,z)
    const shell=group(name+'_shell',root),tray=group(name+'_tray',root)
    shell.add(box(name+'_case',.31,.115,.24,0,.0575,0,assets.plastic(shake?0xc2cdd3:0xc2cdd3)))
    shell.add(box(name+'_skirt',.30,.019,.23,0,.012,0,assets.plastic(0x263c46)))
    shell.add(box(name+'_panel_recess',.255,.048,.006,0,.045,.122,assets.plastic(0x1c3439)))
    const display=planeLabel(shell,name+'_setpoint',{title:'SET -- °C',subtitle:'设备设定',footer:'非实测值',dark:true},.145,.035,new THREE.Vector3(-.035,.046,.126))
    const knob=new THREE.Mesh(assets.geometry('control-knob',()=>new THREE.CylinderGeometry(.012,.013,.012,32)),assets.metal(0x53696d))
    knob.name=name+'_control_knob';knob.rotation.x=Math.PI/2;knob.position.set(.098,.047,.132);shell.add(knob)
    const vents=new THREE.InstancedMesh(assets.geometry('vent-slot',()=>new THREE.BoxGeometry(.0015,.004,.052)),assets.plastic(0x536569),12)
    const dummy=new THREE.Object3D()
    for(let i=0;i<12;i++){dummy.position.set((i<6?-1:1)*.156,.025+(i%6)*.011,0);dummy.updateMatrix();vents.setMatrixAt(i,dummy.matrix)}
    vents.name=name+'_vents';shell.add(vents)
    const screws=new THREE.InstancedMesh(assets.geometry('device-screw',()=>new THREE.CylinderGeometry(.002,.002,.001,12)),assets.metal(0x71868a),4)
    for(let i=0;i<4;i++){dummy.position.set(i%2?-.133:.133,.048+(i<2?-.029:.029),.127);dummy.rotation.set(Math.PI/2,0,0);dummy.updateMatrix();screws.setMatrixAt(i,dummy.matrix)}
    screws.name=name+'_screws';shell.add(screws)
    const led=new THREE.Mesh(assets.geometry('led',()=>new THREE.SphereGeometry(.003,12,8)),assets.material(name+'-led-off',()=>new THREE.MeshStandardMaterial({color:0x6d837c,roughness:.4})))
    led.name=name+'_status_led';led.position.set(-.125,.045,.129);shell.add(led)
    tray.position.y=.124
    const holes=shake?[{x:0,z:0,radius:.041}]:[-.075,0,.075].flatMap(hx=>[-.044,.044].map(hz=>({x:hx,z:hz,radius:name==='R1_incubator'?.008:.016})))
    // The centre mount receives the current business group's vessel.
    if(!shake)holes.push({x:0,z:0,radius:name==='R1_incubator'?.008:.016})
    tray.add(holePlate(name+'_bored_plate',.28,.2,holes))
    const darkBase=box(name+'_well_bases',.27,.008,.19,0,-.01,0,assets.plastic(0x294044),false);tray.add(darkBase)
    if(shake){
      for(const xx of [-.055,.055])tray.add(box(name+'_clamp',.013,.026,.06,xx,.018,0,assets.metal(0x8c9d9f)))
    }
    let displayKey=''
    const setDisplay=(temperature:number|null,running:boolean)=>{
      const key=temperature+'|'+running
      if(key===displayKey)return;displayKey=key
      display.material=assets.labelMaterial({title:temperature===null?'SET -- °C':'SET '+temperature+' °C',subtitle:running?'运行 · 模拟反馈':'设备设定',footer:'非实测值',dark:true},true)
      led.material=running?assets.material(name+'-led-on',()=>new THREE.MeshStandardMaterial({color:0x8bc8a8,emissive:0x357454,emissiveIntensity:.6})):assets.material(name+'-led-off',()=>new THREE.MeshStandardMaterial({color:0x6d837c,roughness:.4}))
    }
    return{root,shell,tray,setDisplay}
  }

  function cylinder(name:string,r:number,h:number,material:THREE.Material=assets.metal(),segments=24){
    const geometry=assets.geometry('cylinder-'+r+'-'+h+'-'+segments,()=>new THREE.CylinderGeometry(r,r,h,segments))
    const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.position.y=h/2;mesh.castShadow=true;return mesh
  }
  function pipe(name:string,curve:THREE.Curve<THREE.Vector3>,radius=.003,material:THREE.Material=assets.plastic(0xe5eeea),segments=24){
    const mesh=new THREE.Mesh(assets.geometry('pipe-'+name,()=>new THREE.TubeGeometry(curve,segments,radius,6,false)),material)
    mesh.name=name;mesh.userData={role:'tubing',sourceKind:'teaching_fixture'};return mesh
  }
  function instances(name:string,geometry:THREE.BufferGeometry,material:THREE.Material,poses:Array<{position:THREE.Vector3;rotation?:THREE.Euler}>){
    const mesh=new THREE.InstancedMesh(geometry,material,poses.length),dummy=new THREE.Object3D();mesh.name=name
    poses.forEach((pose,i)=>{dummy.position.copy(pose.position);dummy.rotation.copy(pose.rotation??new THREE.Euler());dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)})
    mesh.castShadow=true;return mesh
  }
  const acrylic=()=>assets.material('acrylic',()=>new THREE.MeshStandardMaterial({color:0xe4f3f4,transparent:true,opacity:.22,roughness:.12,metalness:0,depthWrite:false,side:THREE.DoubleSide}))
  const rubber=()=>assets.material('rubber',()=>new THREE.MeshStandardMaterial({color:0x253137,roughness:.92}))
  function mark(root:THREE.Object3D,label:string,role='equipment'){root.userData={...root.userData,label,role,origin:'bottom-center',sourceKind:'teaching_fixture'};return root}
  return{assets,vessels,vessel,group,box,planeLabel,holePlate,instrument,cylinder,pipe,instances,acrylic,rubber,mark}
}
export type ModelBuilder=ReturnType<typeof createModelBuilder>
