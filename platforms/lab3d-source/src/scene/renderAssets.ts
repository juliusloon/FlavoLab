import * as THREE from 'three'
import { bezierProfile, glassShell, vesselProfile, latheFromProfile, radiusAtHeight, type VesselKind, type RadialPoint } from './vesselGeometry.ts'

export interface LabelText { title: string; subtitle?: string; footer?: string; dark?: boolean }
export function createLabelTexture(text: LabelText): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256
  const ctx=canvas.getContext('2d')
  if(!ctx)return null
  ctx.fillStyle=text.dark?'#142b30':'#fffefa';ctx.fillRect(0,0,512,256)
  ctx.strokeStyle=text.dark?'#45666d':'#c4cdc7';ctx.lineWidth=3;ctx.strokeRect(6,6,500,244)
  ctx.fillStyle=text.dark?'#92dbb7':'#2b6d58';ctx.fillRect(22,26,7,198)
  const fit=(value:string,max:number,start:number)=>{let size=start;do{ctx.font='600 '+size+'px "Noto Sans CJK SC","Microsoft YaHei",sans-serif';if(ctx.measureText(value).width<=max)break;size-=2}while(size>19)}
  ctx.fillStyle=text.dark?'#d6f5e9':'#172623';fit(text.title,430,46);ctx.fillText(text.title,47,93)
  ctx.fillStyle=text.dark?'#8cbcaf':'#4d6258';ctx.font='28px "Noto Sans CJK SC","Microsoft YaHei",sans-serif';ctx.fillText((text.subtitle??'').slice(0,26),47,145)
  ctx.strokeStyle=text.dark?'#355c57':'#d7ded9';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(46,168);ctx.lineTo(470,168);ctx.stroke()
  ctx.fillStyle=text.dark?'#86a99b':'#6b7d71';ctx.font='23px "Noto Sans CJK SC","Microsoft YaHei",sans-serif';ctx.fillText((text.footer??'操作练习').slice(0,27),47,210)
  const texture=new THREE.CanvasTexture(canvas)
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4
  texture.userData.procedural=true
  return texture
}
export function createRenderAssets() {
  const geometries=new Map<string,THREE.BufferGeometry>(),materials=new Map<string,THREE.Material>(),textures=new Map<string,THREE.CanvasTexture|null>()
  let disposed=false
  function geometry<T extends THREE.BufferGeometry>(key:string,make:()=>T):T{
    if(disposed)throw new Error('Render asset pool disposed')
    if(!geometries.has(key)){const value=make();value.userData.sharedRenderAsset=true;geometries.set(key,value)}
    return geometries.get(key) as T
  }
  function material<T extends THREE.Material>(key:string,make:()=>T):T{
    if(disposed)throw new Error('Render asset pool disposed')
    if(!materials.has(key)){const value=make();value.userData.sharedRenderAsset=true;materials.set(key,value)}
    return materials.get(key) as T
  }
  function labelTexture(text:LabelText){
    const key=JSON.stringify(text)
    if(!textures.has(key)){const value=createLabelTexture(text);if(value)value.userData.sharedRenderAsset=true;textures.set(key,value)}
    return textures.get(key)!
  }
  const glass=()=>material('glass-physical',()=>new THREE.MeshPhysicalMaterial({
    color:0xffffff,transmission:1,opacity:1,transparent:false,roughness:0.1,ior:1.5,metalness:0,
    thickness:0.001,attenuationColor:0xeaf9f6,attenuationDistance:1,envMapIntensity:1.2,side:THREE.DoubleSide,
  }))
  const backgroundGlass=()=>material('glass-background',()=>new THREE.MeshStandardMaterial({color:0xe1f0ef,transparent:true,opacity:0.16,roughness:0.18,depthWrite:false,metalness:0}))
  const readableShell=(appearance:'glass'|'polypropylene'|'amber')=>material('readable-shell-'+appearance,()=>new THREE.MeshStandardMaterial({
    color:appearance==='polypropylene'?0x8ca4af:appearance==='amber'?0xb27b36:0x9eb4c0,
    metalness:0,roughness:appearance==='polypropylene'?0.38:0.22,transparent:true,
    opacity:appearance==='polypropylene'?0.23:0.14,depthWrite:false,depthTest:true,side:THREE.FrontSide,
    envMapIntensity:0.35,
  }))
  const metal=(color:THREE.ColorRepresentation=0xc2cdd3)=>material('metal-'+String(color),()=>new THREE.MeshStandardMaterial({color,metalness:0.6,roughness:0.29}))
  const plastic=(color:THREE.ColorRepresentation=0xdee4e2)=>material('plastic-'+String(color),()=>new THREE.MeshStandardMaterial({color,roughness:0.66,metalness:0}))
  function labelMaterial(text:LabelText,screen=false){
    const key='label-'+screen+JSON.stringify(text)
    return material(key,()=>screen?new THREE.MeshBasicMaterial({map:labelTexture(text),color:0xffffff,toneMapped:false}):
      new THREE.MeshStandardMaterial({map:labelTexture(text),color:0xffffff,roughness:0.8,metalness:0,polygonOffset:true,polygonOffsetFactor:-2}))
  }
  return{geometry,material,labelTexture,labelMaterial,glass,backgroundGlass,readableShell,metal,plastic,
    stats:()=>({geometries:geometries.size,materials:materials.size,textures:textures.size}),
    dispose(){if(disposed)return;disposed=true;geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t?.dispose());geometries.clear();materials.clear();textures.clear()},
  }
}
export type RenderAssets=ReturnType<typeof createRenderAssets>
export interface VesselModel { group:THREE.Group; profile:RadialPoint[]; near:THREE.Mesh; far:THREE.Mesh; setQuality(physical:boolean):void;setCapacity(capacityUl:number|null):void }
export function createVessel(assets:RenderAssets,options:{
  name:string;kind:VesselKind;radius:number;height:number;label?:LabelText;capColor?:THREE.ColorRepresentation;quality?:'core'|'background';appearance?:'glass'|'polypropylene'|'amber';closure?:'screw'|'hinged'|'cloth'|'none';clarity?:boolean
}):VesselModel{
  const {name,kind,radius,height}=options,key=kind+'-'+radius+'-'+height+(/vial|standard/.test(name)&&options.closure==='screw'?'-flat-vial':'')
  const profile=kind==='tube'&&/vial|standard/.test(name)&&options.closure==='screw'?bezierProfile([[0,0],[0.9,0.01],[1,0.035],[1,0.78],[0.70,0.86],[0.70,1]].map(([r,y])=>({radius:r*radius,y:y*height}))):vesselProfile(kind,radius,height)
  const group=new THREE.Group();group.name=name
  group.userData={vesselKind:kind,radialSegments:64,origin:'bottom-center',modelId:name,role:'container',sourceKind:'teaching_fixture',appearance:options.appearance??'glass',closure:options.closure??'screw'}
  group.userData.operationAnchors={mouth:{x:0,y:height,z:0}};group.userData.bodyHeight=height;group.userData.bodyRadius=radius
  const body=assets.geometry('shell-'+key,()=>glassShell(profile,Math.max(0.00015,radius*0.045)))
  const appearance=options.appearance??'glass'
  const physical=options.clarity?assets.readableShell(appearance):appearance==='glass'?assets.glass():assets.material('vessel-'+appearance,()=>{
    const material=assets.glass().clone()
    if(appearance==='amber'){material.color.set(0xc18a44);material.attenuationColor.set(0x99551c);material.attenuationDistance=0.025}
    else{material.color.set(0xf3f7f5);material.transmission=0.9;material.ior=1.49;material.thickness=0.0015}
    return material
  })
  const background=appearance==='glass'?assets.backgroundGlass():assets.material('background-'+appearance,()=>{
    const material=assets.backgroundGlass().clone();material.color.set(appearance==='amber'?0xa66d32:0xe6eceb);return material
  })
  const near=new THREE.Mesh(body,physical),far=new THREE.Mesh(body,background)
  near.name=name+'_glass';far.name=name+'_background_glass'
  group.add(near,far)
  group.userData.materialMode=options.clarity?'teaching_clarity':'physical'
  if(options.clarity){
    // 仅用两条克制的轮廓线与瓶口呈现壁厚，不另加外壳或液体。
    const lineMaterial=assets.material('vessel-outline',()=>new THREE.LineBasicMaterial({color:0x617e8c,transparent:true,opacity:0.8,depthWrite:false,depthTest:true}))
    for(const side of [-1,1]){
      const g=assets.geometry('outline-'+key+'-'+side,()=>new THREE.BufferGeometry().setFromPoints(profile.map(p=>new THREE.Vector3(side*(p.radius+Math.max(0.00015,radius*0.045)),p.y,0))))
      const outline=new THREE.Line(g,lineMaterial);outline.name=name+'_wall_profile_'+side;outline.userData.guidanceOnly=true;outline.raycast=()=>{};group.add(outline)
    }
  }
  const neck=profile.at(-1)!.radius
  const closure=options.closure??'screw'
  if(closure==='screw'){
  const capProfile=[{radius:neck*1.11,y:height},{radius:neck*1.13,y:height+height*0.090},{radius:neck*1.02,y:height+height*0.115},{radius:0,y:height+height*0.115}]
  const cap=new THREE.Mesh(assets.geometry('cap-'+key,()=>latheFromProfile(capProfile,64)),assets.plastic(options.capColor??0x426f69))
  const closureGroup=new THREE.Group();closureGroup.name=name+'_cap';closureGroup.position.y=height;group.add(closureGroup);cap.name=name+'_cap_shell';cap.position.y=-height;cap.castShadow=true;closureGroup.add(cap)
  const ribGeometry=assets.geometry('cap-rib-'+key,()=>new THREE.BoxGeometry(neck*0.08,height*0.080,neck*0.065))
  const ribs=new THREE.InstancedMesh(ribGeometry,assets.plastic(options.capColor??0x426f69),24)
  const transform=new THREE.Object3D()
  for(let i=0;i<24;i++){const theta=i*Math.PI/12;transform.position.set(Math.sin(theta)*neck*1.12,height+height*0.050,Math.cos(theta)*neck*1.12);transform.rotation.y=theta;transform.updateMatrix();ribs.setMatrixAt(i,transform.matrix)}
  ribs.name=name+'_cap_ribs';ribs.position.y=-height;ribs.userData.guidanceOnly=true;closureGroup.add(ribs)
  const liner=new THREE.Mesh(assets.geometry('cap-liner-unit',()=>new THREE.CylinderGeometry(1,1,1,24)),cap.material);liner.scale.set(neck*0.92,height*0.014,neck*0.92);liner.position.y=height*0.01;closureGroup.add(liner)
  const thread=new THREE.Mesh(assets.geometry('neck-thread-unit',()=>new THREE.TorusGeometry(1,0.04,6,32)),assets.backgroundGlass());thread.scale.setScalar(neck*1.01);thread.rotation.x=Math.PI/2;thread.position.y=height*0.985;group.add(thread)
  }else if(closure==='hinged'){
    const hinge=new THREE.Group();hinge.name=name+'_cap_hinge';hinge.position.set(neck*1.05,height,0)
    const lidGeometry=assets.geometry('hinged-lid-'+key,()=>latheFromProfile([{radius:0,y:0},{radius:neck*1.13,y:0},{radius:neck*1.13,y:height*0.045},{radius:0,y:height*0.045}],64))
    const lid=new THREE.Mesh(lidGeometry,physical);lid.name=name+'_hinged_lid';lid.position.x=-neck*1.05;hinge.add(lid)
    const strap=new THREE.Mesh(assets.geometry('hinge-strap-'+key,()=>new THREE.BoxGeometry(neck*0.8,height*0.025,neck*0.35)),assets.plastic(0xdce8e1))
    strap.position.set(-neck*0.15,-height*0.012,0);hinge.add(strap);hinge.userData.role='hinged_closure';group.add(hinge)
    const lip=new THREE.Mesh(assets.geometry('closure-seal-'+key,()=>new THREE.TorusGeometry(neck*0.94,Math.max(0.0003,radius*0.035),8,48)),physical);lip.rotation.x=Math.PI/2;lip.position.set(-neck*1.05,0,0);hinge.add(lip)
    const tab=new THREE.Mesh(assets.geometry('closure-tab-'+key,()=>new THREE.BoxGeometry(neck*0.45,height*0.035,neck*0.65)),physical);tab.position.set(-neck*2.15,height*0.02,0);hinge.add(tab)
  }else if(closure==='cloth'){
    const cloth=assets.material('cloth-closure',()=>new THREE.MeshStandardMaterial({color:0xf8f5e9,roughness:1}))
    const plug=new THREE.Mesh(assets.geometry('cloth-plug-'+key,()=>latheFromProfile([{radius:0,y:height*0.97},{radius:neck*0.94,y:height*0.97},{radius:neck*1.13,y:height*1.045},{radius:0,y:height*1.045}],64)),cloth)
    const stop=new THREE.Group();stop.name=name+'_cloth_stop';stop.position.y=height;plug.position.y=-height;stop.add(plug);group.add(stop)
  }
  if(kind==='tube'){
    for(const [index,f]of [0.42,0.53,0.64].entries()){
      const y=height*f,r=radiusAtHeight(profile,y)+Math.max(0.00015,radius*0.045)+0.0001
      const tick=new THREE.Mesh(assets.geometry('tube-mark-'+key+'-'+index,()=>new THREE.CylinderGeometry(r,r,height*0.006,16,1,true,0.8,0.7)),assets.plastic(0xc4d0d3))
      tick.name=name+'_illustrative_tick_'+index;tick.position.y=y;tick.userData.guidanceOnly=true;tick.userData.notice='示意刻线·无实测刻度';group.add(tick)
    }
  }
  let labelMesh:THREE.Mesh|null=null
  if(options.label){
    const labelBottom=height*(kind==='tube'?0.82:options.clarity?(kind==='flask'?0.62:0.72):0.24),labelTop=height*(kind==='tube'?0.96:options.clarity?(kind==='flask'?0.76:0.86):0.58)
    const label=new THREE.Mesh(assets.geometry('label-wrap-'+key,()=>new THREE.LatheGeometry(Array.from({length:9},(_,i)=>{const y=labelBottom+(labelTop-labelBottom)*i/8;return new THREE.Vector2(radiusAtHeight(profile,y)+Math.max(0.00015,radius*0.045)+0.00006,y)}),24,-0.5,kind==='tube'?0.7:1.9)),assets.labelMaterial(options.label))
    label.name=name+'_label';labelMesh=label;group.add(label)
  }
  let capacity:number|null=null
  const setCapacity=(next:number|null)=>{
    next=next!==null&&Number.isFinite(next)&&next>0?next:null
    if(next===capacity)return
    capacity=next;group.userData.capacityUl=next
    group.userData.physicalFormat=next===null?'capacity_unknown':(next>=1000000?next/1000000+' L':next>=1000?next/1000+' mL':next+' μL')+' 教学容器'
    group.userData.volumeCalibration='profile_integral_normalized_to_ledger_capacity'
    if(labelMesh&&options.label)labelMesh.material=assets.labelMaterial({...options.label,
      subtitle:next===null?'容量待确定':'容量 '+(next>=1000?next/1000+' mL':next+' μL'),
      footer:options.clarity?'教学清晰显示':'按样品记录核对'})
  }
  const setQuality=(physical:boolean)=>{near.visible=options.clarity?true:physical;far.visible=options.clarity?false:!physical}
  setQuality(options.quality!=='background')
  group.userData.modelRole='procedural_vessel'
  return{group,profile,near,far,setQuality,setCapacity}
}
export function disposeUnsharedTree(root:THREE.Object3D):void{
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>()
  root.traverse(object=>{
    if(object instanceof THREE.Mesh||object instanceof THREE.Line){
      if(!object.geometry.userData.sharedRenderAsset)geometries.add(object.geometry)
      for(const m of Array.isArray(object.material)?object.material:[object.material])if(!m.userData.sharedRenderAsset){
        materials.add(m)
        if(m instanceof THREE.MeshStandardMaterial&&m.map&&!m.map.userData.sharedRenderAsset)textures.add(m.map)
      }
    }
  })
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose())
}
