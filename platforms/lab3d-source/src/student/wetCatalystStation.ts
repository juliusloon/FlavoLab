import * as THREE from 'three'
import type {Physical} from './direct.ts'
type Part={id:string;object:THREE.Object3D;label:string;movable?:boolean;floor?:number}
// All coordinates are in the existing hood's local frame (metres).
export const pdPourPivot=new THREE.Vector3(.24,.289,.08)
export const pdFlaskMouth=.0595
export function pdPourPose(phase:number,pivot=pdPourPivot,mouth=pdFlaskMouth){
 const angle=2.1*Math.sin(Math.PI*THREE.MathUtils.clamp(phase,0,1))
 const quaternion=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),angle)
 return {position:pivot.clone().sub(new THREE.Vector3(0,mouth,0).applyQuaternion(quaternion)),quaternion}
}
/** Open gravity funnel, Celite pad, receiver and separate wet-metal waste.
 * Geometry illustrates flow; it is not a volumetric or recovery measurement. */
export function createWetCatalystStation(){
 const group=new THREE.Group();group.name='wet-catalyst-filtration';group.position.y=.002 // align the kit with the existing bench top above the hood liner
 const parts:Part[]=[],geos:THREE.BufferGeometry[]=[],labels:Array<{texture:THREE.Texture;material:THREE.Material}>=[]
 const glass=new THREE.MeshPhysicalMaterial({color:0xd7efea,transparent:true,opacity:.33,depthWrite:false,side:THREE.DoubleSide})
 const metal=new THREE.MeshStandardMaterial({color:0x83a69c,metalness:.5,roughness:.4}),white=new THREE.MeshStandardMaterial({color:0xe8e6d4}),wet=new THREE.MeshStandardMaterial({color:0x404d45}),product=new THREE.MeshStandardMaterial({color:0xcdb75e,transparent:true,opacity:.65}),water=new THREE.MeshStandardMaterial({color:0x82b8bf,transparent:true,opacity:.5}),dark=new THREE.MeshStandardMaterial({color:0x31564b})
 const mesh=(name:string,geo:THREE.BufferGeometry,mat:THREE.Material,at:number[],owner:THREE.Object3D=group)=>{geos.push(geo);const m=new THREE.Mesh(geo,mat);m.name=name;m.position.fromArray(at);owner.add(m);return m}
 const cylinder=(name:string,r:number,h:number,at:number[],mat:THREE.Material,owner=group,open=false)=>mesh(name,new THREE.CylinderGeometry(r,r,h,40,1,open),mat,at,owner)
 const register=(id:string,object:THREE.Object3D,label:string,movable=false,floor?:number)=>{if(!object.parent)group.add(object);parts.push({id:'chem:pd:'+id,object,label,movable,floor});return object}
 function label(text:string,at:number[],owner:THREE.Object3D=group,width=.063){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;const ctx=canvas.getContext('2d')!;ctx.fillStyle='#f4f2df';ctx.fillRect(0,0,256,64);ctx.fillStyle='#254e43';ctx.font='bold 27px sans-serif';ctx.textAlign='center';ctx.fillText(text,128,42,246)
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const material=new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide});labels.push({texture,material});const l=mesh('label-'+text,new THREE.PlaneGeometry(width,.016),material,at,owner);l.userData.guidanceOnly=true
 }
 const receiver=new THREE.Group();receiver.name='pd-product-receiver';receiver.position.set(.24,.048,.08);group.add(receiver)
 const profile=[new THREE.Vector2(0,0),new THREE.Vector2(.023,0),new THREE.Vector2(.025,.003),new THREE.Vector2(.025,.050),new THREE.Vector2(.010,.073),new THREE.Vector2(.010,.095)]
 mesh('pd-receiver-open-glass',new THREE.LatheGeometry(profile,48),glass,[0,0,0],receiver)
 const filtrate=cylinder('pd-product-liquid',.022,.022,[0,.014,0],product,receiver)
 label('产物滤液',[0,.039,.026],receiver,.055);register('receiver',receiver,'本组产物滤液接收瓶',true)
 const funnel=new THREE.Group();funnel.name='pd-wet-filter-assembly';funnel.position.set(.24,.17,.08);group.add(funnel)
 mesh('pd-open-funnel',new THREE.LatheGeometry([new THREE.Vector2(.003,-.060),new THREE.Vector2(.003,-.028),new THREE.Vector2(.027,.020)],48),glass,[0,0,0],funnel)
 const bed=cylinder('pd-wet-celite-bed',.014,.004,[0,-.014,0],white,funnel)
 const cake=cylinder('pd-wet-catalyst-cake',.013,.003,[0,-.0105,0],wet,funnel)
 register('bed',bed,'预润湿硅藻土滤层与接收瓶');register('funnel',funnel,'湿滤层组件',true)
 // Side stand and ring support avoid a plate through the glass funnel.
 mesh('pd-filter-stand-base',new THREE.BoxGeometry(.09,.005,.09),metal,[.16,.050,.08])
 cylinder('pd-filter-support-rod',.0025,.23,[.135,.1675,.08],metal)
 mesh('pd-filter-clamp-arm',new THREE.BoxGeometry(.087,.005,.009),metal,[.185,.151,.08])
 const ring=mesh('pd-filter-support-ring',new THREE.TorusGeometry(.00975,.002,12,40),metal,[.24,.151,.08]);ring.rotation.x=Math.PI/2
 const pour=register('pour-seat',new THREE.Group(),'手持倒液位置（不作为台面承托）',false,0);pour.position.copy(pdPourPose(0).position)
 // The waste contains water before use. Its open neck is wider than the stem.
 const jar=new THREE.Group();jar.name='dedicated-wet-palladium-waste';jar.position.set(.41,.048,.08);group.add(jar)
 mesh('pd-waste-open-wall',new THREE.LatheGeometry([new THREE.Vector2(0,0),new THREE.Vector2(.031,0),new THREE.Vector2(.033,.003),new THREE.Vector2(.033,.103),new THREE.Vector2(.026,.115)],48),glass,[0,0,0],jar)
 cylinder('pd-waste-water',.030,.064,[0,.035,0],water,jar)
 const wasteSolid=cylinder('pd-collected-wet-solid',.026,.007,[0,.008,0],wet,jar)
 label('含钯／含水',[0,.078,.0335],jar)
 const cap=cylinder('pd-waste-lid',.029,.011,[.46,.0535,.18],dark);register('waste-lid',cap,'含钯废物瓶盖',true)
 const wasteSeat=register('waste-seat',new THREE.Group(),'含水专用废物瓶上方的过滤组件位',false,0);wasteSeat.position.set(.41,.205,.08)
 const close=register('waste-close',new THREE.Group(),'专用含水废物瓶口',false,0);close.position.set(.41,.1685,.08)
 const filterRest=register('filter-rest',new THREE.Group(),'冲洗后过滤组件支架',false,0);filterRest.position.set(.47,.185,-.11)
 const restRing=mesh('pd-clean-filter-ring',new THREE.TorusGeometry(.00975,.002,12,40),metal,[.47,.166,-.11]);restRing.rotation.x=Math.PI/2
 cylinder('pd-clean-filter-support',.0025,.12,[.42,.108,-.11],metal)
 mesh('pd-clean-filter-arm',new THREE.BoxGeometry(.038,.004,.008),metal,[.439,.166,-.11])
 const productRest=register('product-rest',new THREE.Group(),'同组产物滤液后续纯化交接位',false,0);productRest.position.set(.24,.048,.235)
 mesh('pd-product-rest-pad',new THREE.BoxGeometry(.064,.001,.066),metal,[.24,.0475,.235]);label('待纯化',[.24,.055,.271])
 function washBottle(id:string,title:string,x:number,z:number){
  const bottle=new THREE.Group();bottle.position.set(x,.048,z);group.add(bottle)
  cylinder('pd-'+id+'-body',.020,.063,[0,.033,0],glass,bottle,true);cylinder('pd-'+id+'-bottom',.019,.002,[0,.001,0],glass,bottle)
  const fluid=cylinder('pd-'+id+'-liquid',.017,.030,[0,.019,0],id==='water'?water:product,bottle)
  cylinder('pd-'+id+'-lid',.021,.008,[0,.068,0],dark,bottle)
  const curve=new THREE.CatmullRomCurve3([[0,.071,0],[0,.096,0],[.023,.102,0]].map(a=>new THREE.Vector3(...a)))
  mesh('pd-'+id+'-nozzle',new THREE.TubeGeometry(curve,16,.002,8,false),white,[0,0,0],bottle)
  label(title,[0,.040,.021],bottle,.043);register(id,bottle,title+'洗瓶（按住沿指定流路冲洗）',true)
  return {bottle,fluid}
 }
 const rinse=washBottle('rinse','本组洗液',.15,.235),aqueous=washBottle('water','去离子水',.41,.235)
 for(const [id,at] of [['rinse-seat',[.18,.14,.08]],['water-seat',[.35,.17,.08]],['rinse-rest',[.15,.048,.235]],['water-rest',[.41,.048,.235]]] as const){const seat=register(id,new THREE.Group(),id.endsWith('rest')?'洗瓶台面归位':'手持洗瓶出液位置',false,0);seat.position.set(at[0],at[1],at[2])}
 register('flush',mesh('pd-flush-control',new THREE.BoxGeometry(.025,.015,.025),dark,[.475,.06,.08]),'湿滤饼冲洗操作点')
 const incoming=cylinder('pd-incoming-stream',.0008,1,[0,0,0],product);incoming.visible=false
 const outgoing=cylinder('pd-filtrate-stream',.0007,1,[0,0,0],product);outgoing.visible=false
 function stream(mesh:THREE.Mesh,from:THREE.Vector3,to:THREE.Vector3,show:boolean){mesh.visible=show;if(!show)return;const delta=to.clone().sub(from);mesh.position.copy(from).add(to).multiplyScalar(.5);mesh.scale.y=delta.length();mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize())}
 let current:Physical|null=null
 function update(p:Physical,visible:boolean){
  current=p;group.visible=visible;if(!visible)return
  const has=(tag:string)=>!!p.processed['pd:'+tag],pending=p.pending?.source,phase=Math.max(0,Math.min(1,1-(p.busyUntil-Date.now())/2500))
  const pouring=p.pending?.motion==='wet-catalyst-pour'
  const washing=pending==='chem:pd:rinse',watering=pending==='chem:pd:water'||pending==='chem:pd:flush'
  const collected=has('filtered')?1:pouring?phase:0
  filtrate.visible=collected>0;filtrate.scale.y=Math.max(.001,collected);filtrate.position.y=.003+.011*collected
  cake.visible=has('filtered')&&!has('disposed');bed.visible=!has('disposed')
  wasteSolid.visible=has('disposed');cap.visible=true
  rinse.fluid.visible=!has('rinsed');aqueous.fluid.visible=true
  // Wash bottles remain upright; their defined nozzle streams are qualitative.
  const local=(object:THREE.Object3D,point:THREE.Vector3)=>group.worldToLocal(object.localToWorld(point))
  const from=local(watering?aqueous.bottle:rinse.bottle,new THREE.Vector3(.023,.102,0))
  const mouth=local(funnel,new THREE.Vector3(0,.020,0))
  stream(incoming,pouring?pdPourPivot.clone():from,mouth,pouring&&phase>.22&&phase<.78||washing||watering)
  const lower=local(funnel,new THREE.Vector3(0,-.060,0))
  stream(outgoing,lower,p.locations['chem:pd:funnel']==='chem:pd:waste-seat'?jar.position.clone().add(new THREE.Vector3(0,.07,0)):local(receiver,new THREE.Vector3(0,.04,0)),pouring&&phase>.25&&phase<.8||washing||watering)
 }
 function animate(flask:THREE.Object3D){
  const p=current;if(!group.visible||!p||p.pending?.motion!=='wet-catalyst-pour')return
  const phase=Math.max(0,Math.min(1,1-(p.busyUntil-Date.now())/2500)),pose=pdPourPose(phase)
  const world=group.localToWorld(pose.position);flask.position.copy(flask.parent!.worldToLocal(world));flask.quaternion.copy(pose.quaternion)
 }
 return {group,parts,update,animate,diagnostics:()=>({visible:group.visible,pouring:current?.pending?.motion==='wet-catalyst-pour',funnel:funnel.getWorldPosition(new THREE.Vector3()).toArray(),receiver:receiver.getWorldPosition(new THREE.Vector3()).toArray(),incoming:incoming.visible,outgoing:outgoing.visible,cakeWet:!current?.processed['pd:disposed'],wasteWater:true}),dispose(){geos.forEach(g=>g.dispose());labels.forEach(l=>{l.texture.dispose();l.material.dispose()});[glass,metal,white,wet,product,water,dark].forEach(m=>m.dispose())}}
}
