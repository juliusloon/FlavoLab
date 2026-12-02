import * as THREE from 'three'
import type {Physical} from './direct.ts'
/** Teaching gas manifold; geometry follows a two-opening balloon apparatus.
 * Source: https://rtong.people.ust.hk/Hydrogenation.pdf pp.1–2.
 * No pressure-rated vessel, measured flow or experimental timing is represented. */
export function createHydrogenationStation(){
 const group=new THREE.Group();group.name='hydrogenation-teaching-manifold'
 const steel=new THREE.MeshStandardMaterial({color:0x8baca4,metalness:.45,roughness:.4}),dark=new THREE.MeshStandardMaterial({color:0x294e49}),glass=new THREE.MeshPhysicalMaterial({color:0xd5eeea,transparent:true,opacity:.35,depthWrite:false,side:THREE.DoubleSide}),blue=new THREE.MeshStandardMaterial({color:0x5b91b8}),green=new THREE.MeshStandardMaterial({color:0x79a98e}),slurry=new THREE.MeshStandardMaterial({color:0x354641})
 const textures:THREE.Texture[]=[],labelMaterials:THREE.Material[]=[]
 const geometries:THREE.BufferGeometry[]=[],parts:Array<{id:string;object:THREE.Object3D;label:string}>=[]
 const mesh=(name:string,geo:THREE.BufferGeometry,mat:THREE.Material,at:number[],owner:THREE.Object3D=group)=>{geometries.push(geo);const o=new THREE.Mesh(geo,mat);o.name=name;o.position.fromArray(at);owner.add(o);return o}
 const valve=(id:string,label:string,at:number[],mat:THREE.Material)=>{const o=mesh('hydrogenation-'+id,new THREE.BoxGeometry(.025,.014,.016),mat,at);parts.push({id:'chem:h2:'+id,object:o,label});return o}
 const line=(name:string,points:number[][],mat=glass)=>mesh(name,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(a=>new THREE.Vector3(...a))),32,.0022,8,false),mat,[0,0,0])
 function label(text:string,at:number[],width=.065){const cv=document.createElement('canvas');cv.width=384;cv.height=96;const ctx=cv.getContext('2d')!;ctx.fillStyle='#f0f1df';ctx.fillRect(0,0,384,96);ctx.fillStyle='#244f43';ctx.font='bold 38px sans-serif';ctx.textAlign='center';ctx.fillText(text,192,61,370);const texture=new THREE.CanvasTexture(cv);texture.colorSpace=THREE.SRGBColorSpace;textures.push(texture);const material=new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide});labelMaterials.push(material);const obj=mesh('label-'+text,new THREE.PlaneGeometry(width,.017),material,at);obj.userData.guidanceOnly=true;return obj}
 // The manifold remains above the working flask mouth (x=-.22,z=-.04,y=.2315).
 mesh('gas-manifold-stand',new THREE.BoxGeometry(.12,.008,.08),steel,[-.41,.055,-.10])
 mesh('gas-manifold-support',new THREE.CylinderGeometry(.003,.003,.34,20),steel,[-.44,.225,-.10])
 const adapter=new THREE.Group();group.add(adapter);adapter.position.set(-.22,.2355,-.04)
 mesh('two-opening-adapter',new THREE.CylinderGeometry(.010,.008,.012,32,1,true),glass,[0,0,0],adapter)
 for(const x of [-.006,.006])mesh('gas-inlet-neck',new THREE.CylinderGeometry(.0025,.0025,.032,20,1,true),glass,[x,.0205,0],adapter)
 const seal=valve('seal','双口气路适配器夹紧杆',[-.305,.260,-.04],steel)
 const carriage=mesh('gas-adapter-carriage',new THREE.BoxGeometry(.086,.007,.014),steel,[-.265,.251,-.04]);mesh('gas-carriage-guide',new THREE.CylinderGeometry(.003,.003,.22,20),steel,[-.31,.257,-.04])
 const clip=mesh('adapter-neck-clamp',new THREE.TorusGeometry(.011,.0018,10,32),green,[0,-.002,0],adapter);clip.rotation.x=Math.PI/2
 const balloon=mesh('isolatable-hydrogen-balloon',new THREE.SphereGeometry(.045,32,20),blue,[-.39,.39,-.06]);balloon.scale.y=1.22
 const hydrogen=valve('hydrogen','氢气气球隔离阀',[-.39,.29,-.015],blue)
 const inert=valve('inert','惰性气体支路阀',[-.10,.29,-.015],green)
 line('balloon-to-isolation-valve',[[-.39,.334,-.06],[-.39,.31,-.04],[-.39,.29,-.015]])
 const hLine=line('closed-hydrogen-manifold',[[-.39,.29,-.015],[-.31,.30,-.07],[-.226,.362,-.04]])
 const nLine=line('inert-supply-manifold',[[-.10,.29,-.015],[-.15,.31,0],[-.214,.362,-.04]])
 mesh('inert-line-source',new THREE.CylinderGeometry(.016,.016,.060,24),green,[-.10,.36,-.06])
 line('inert-source-to-valve',[[-.10,.33,-.06],[-.10,.31,-.04],[-.10,.29,-.015]])
 const purge=valve('purge','真空／气源三通切换阀',[-.02,.235,.025],steel)
 line('purge-branch',[[-.31,.30,-.07],[-.28,.30,.01],[-.02,.235,.025]])
 line('purge-utility-line',[[-.02,.235,.025],[.04,.23,-.08],[.04,.28,-.27]])
 mesh('shared-vacuum-port',new THREE.CylinderGeometry(.009,.009,.012,20),steel,[.04,.28,-.27])
 mesh('wet-catalyst-reservoir',new THREE.CylinderGeometry(.014,.014,.06,32,1,true),glass,[.12,.09,-.04])
 valve('catalyst','预润湿催化剂浆料加入器',[.12,.13,.01],slurry)
 const wetSolid=mesh('wet-catalyst-slurry',new THREE.CylinderGeometry(.012,.012,.024,32),slurry,[.12,.073,-.04])
 const catalystLine=line('wet-catalyst-addition-line',[[.12,.08,-.04],[.08,.30,-.04],[-.214,.272,-.04]],glass)
 const addition=mesh('slurry-flow',new THREE.SphereGeometry(.0025,12,8),slurry,[0,0,0]);addition.visible=false
 const motor=valve('stir','氢解搅拌启停键',[-.28,.085,.077],dark)
 label('H₂ 隔离阀',[-.39,.315,.015]);label('N₂ / Ar',[-.10,.315,.015]);label('真空／气源',[-.02,.259,.047]);label('湿 Pd(OH)₂/C',[.12,.11,-.024],.077)
 mesh('gas-manifold-crossbar',new THREE.BoxGeometry(.35,.005,.008),steel,[-.265,.289,-.029]);for(const x of [-.39,-.10])mesh('valve-support-bracket',new THREE.BoxGeometry(.008,.016,.014),steel,[x,.288,-.025])
 let lift=.09,fromLift=.09,toLift=.09,liftStart=0,lastSealed=false,lastTubeHeight=-1
 function update(p:Physical,visible:boolean){
  group.visible=visible;if(!visible)return
  const f=p.fields,pending=p.pending?.source,phase=1-Math.max(0,Math.min(1,(p.busyUntil-Date.now())/2500))
  const sealed=!!f['h2:sealed'];if(sealed!==lastSealed){fromLift=lift;toLift=sealed?0:.09;liftStart=performance.now();lastSealed=sealed}
  const t=Math.min(1,(performance.now()-liftStart)/400);lift=fromLift+(toLift-fromLift)*(t*t*(3-2*t));adapter.position.y=.2355+lift;adapter.visible=true;carriage.position.y=.251+lift;seal.position.y=.260+lift;seal.rotation.z=sealed?0:Math.PI/2
  const tubeHeight=Math.round(lift*10000);if(tubeHeight!==lastTubeHeight){lastTubeHeight=tubeHeight;for(const [tube,points] of [[hLine,[[-.39,.29,-.015],[-.31,.30,-.07],[-.226,.272+lift,-.04]]],[nLine,[[-.10,.29,-.015],[-.15,.31,0],[-.214,.272+lift,-.04]]]] as Array<[THREE.Mesh,number[][]]>){tube.geometry.dispose();tube.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(a=>new THREE.Vector3(...a))),32,.0022,8,false);geometries.push(tube.geometry)}}
  const evacuating=pending==='chem:h2:purge'&&phase<.5
  hydrogen.rotation.z=(f['h2:hydrogen-on']||f['h2:hydrogen-connected']&&pending==='chem:h2:purge'&&phase>=.5)&&!evacuating?Math.PI/2:0;inert.rotation.z=f['h2:inert-on']&&!evacuating?Math.PI/2:0
  purge.rotation.z=pending==='chem:h2:purge'?(evacuating?-Math.PI/2:Math.PI/2):0
  wetSolid.scale.y=p.processed['h2:wet-catalyst']?.1:pending==='chem:h2:catalyst'?1-phase:1
  addition.visible=pending==='chem:h2:catalyst'
  if(addition.visible){const curve=new THREE.CatmullRomCurve3([[.12,.08,-.04],[.08,.30,-.04],[-.214,.272,-.04]].map(a=>new THREE.Vector3(...a)));addition.position.copy(curve.getPoint(phase))}
  catalystLine.visible=pending==='chem:h2:catalyst';motor.rotation.z=f['h2:stirring']?Math.PI/2:0
 }
 return {group,parts,update,dispose(){geometries.forEach(g=>g.dispose());textures.forEach(t=>t.dispose());labelMaterials.forEach(m=>m.dispose());[steel,dark,glass,blue,green,slurry].forEach(m=>m.dispose())}}
}
