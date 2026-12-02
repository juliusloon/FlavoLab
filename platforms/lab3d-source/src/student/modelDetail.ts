import * as THREE from 'three'
import type { ModelBuilder } from '../scene/modelPrimitives.ts'

/** Manufactured detail follows functional geometry; never creates a second interaction shell. */
export function refineBenchModels(b:ModelBuilder, m:Record<string,any>){
 const a=b.assets
 const metal=a.metal(0xaab6bf),white=a.plastic(0xe1e6e9),blue=a.plastic(0x486c90),rubber=b.rubber()
 const box=(p:THREE.Object3D,n:string,w:number,h:number,d:number,x:number,y:number,z:number,mat=metal)=>{const o=b.box(n,w,h,d,x,y,z,mat);p.add(o);return o}
 const ring=(p:THREE.Object3D,n:string,r:number,t:number,y:number,mat=metal)=>{const o=new THREE.Mesh(new THREE.TorusGeometry(r,t,8,48),mat);o.name=n;o.rotation.x=Math.PI/2;o.position.y=y;p.add(o);return o}
 const cylinder=(p:THREE.Object3D,n:string,r:number,h:number,x:number,y:number,z:number,mat=metal)=>{const o=b.cylinder(n,r,h,mat,48);o.position.set(x,y,z);p.add(o);return o}
 // Machined block: deep open bores with a bottom, seated in a hollow enclosure.
 const mixer=m.r1
 mixer.shell.getObjectByName('R1_incubator_case')?.removeFromParent()
 box(mixer.shell,'mixer-left',.018,.115,.24,-.146,.0575,0,white);box(mixer.shell,'mixer-right',.018,.115,.24,.146,.0575,0,white)
 box(mixer.shell,'mixer-front',.275,.115,.018,0,.0575,.111,white);box(mixer.shell,'mixer-back',.275,.115,.018,0,.0575,-.111,white)
 mixer.tray.getObjectByName('R1_incubator_bored_plate')?.removeFromParent();mixer.tray.getObjectByName('R1_incubator_well_bases')?.removeFromParent()
 const holes=[-.075,0,.075].flatMap(x=>[-.044,.044].map(z=>({x,z,radius:.008})));holes.push({x:0,z:0,radius:.008})
 const block=b.holePlate('precision-thermal-block',.275,.195,holes);block.scale.z=4.125;block.position.y=-.025;mixer.tray.add(block)
 box(mixer.tray,'thermal-well-bottom',.275,.003,.195,0,-.029,0,metal)
 for(const [i,h]of holes.entries()){
   const rim=ring(mixer.tray,'chamfered-bore-'+i,.0083,.0005,.0084);rim.position.x=h.x;rim.position.z=h.z
   const number=b.planeLabel(mixer.tray,'thermal-number-'+i,{title:String(i+1)},.013,.009,new THREE.Vector3(h.x,.009,h.z+.018));number.rotation.x=-Math.PI/2
 }
 for(const x of [-.125,.125])for(const z of [-.085,.085])cylinder(mixer.shell,'rubber-foot',.012,.008,x,.002,z,rubber)
 box(mixer.shell,'block-release-lever',.038,.013,.018,0,.11,.13,blue)
 // Physical syringe barrel and Luer connections with an attached piston seal.
 const filter=m.filter
 const syringe=m.syringe as THREE.Mesh
 syringe.geometry=new THREE.CylinderGeometry(.009,.009,.12,48,1,true)
 ring(syringe,'barrel-mouth',.009,.0007,.06,a.readableShell('polypropylene'))
 box(filter,'finger-flange',.040,.003,.017,0,.210,0,white)
 for(let i=0;i<11;i++)box(filter,'syringe-graduation-'+i,i%5===0?.010:.006,.0006,.0007,.001,.105+i*.009,.009,blue)
 const nozzle=cylinder(filter,'luer-barrel-nozzle',.0038,.012,0,.092,0,white);nozzle.geometry=new THREE.CylinderGeometry(.0038,.0038,.012,32,1,true)
 // The outlet belongs to each disposable filter, so attaching it cannot hit a fixed outlet.
 ring(m.filterDisk,'filter-weld-seam',.0132,.0007,0,white)
 const seal=cylinder(m.piston,'piston-rubber-seal',.0078,.006,0,-.14,0,rubber)
 seal.userData.guidanceOnly=true
 box(m.piston,'piston-cross-rib',.009,.13,.002,0,-.07,0,white)
 box(m.piston,'piston-thumb-rest',.031,.003,.019,0,.004,0,white)
 const collar=ring(filter,'syringe-clamp',.0105,.002,.19,blue);box(filter,'clamp-screw',.012,.009,.012,-.027,.19,.012,blue)
 collar.userData.guidanceOnly=true
 // Controls, handles, seals and service seams on the active fixed instruments.
 for(const [name,obj]of [['waterbath',m.r2],['shaker',m.shaker.root],['hplc',m.hplc],['quench',m.quench]] as const){
   for(const x of [-.12,.12])for(const z of [-.09,.09])cylinder(obj,name+'-level-foot',.012,.008,x,.004,z,rubber)
 }
 for(const x of [-.145,.145])box(m.r2,'bath-lifting-handle',.009,.035,.055,x,.15,0,blue)
 for(const x of [-.207,.207])box(m.shaker.shell,'door-gasket',.005,.28,.006,x,.22,.205,rubber)
 box(m.shaker.shell,'door-top-gasket',.42,.005,.006,0,.36,.205,rubber)
 for(let i=0;i<2;i++){
   box(m.hplc,'module-seam',.35,.002,.003,0,.195+i*.12,.162,rubber)
   box(m.hplc,'module-door',.20,.068,.003,.045,.245+i*.12,.163,white)
   box(m.hplc,'module-handle',.027,.006,.010,.115,.245+i*.12,.17,blue)
   for(let j=0;j<9;j++)box(m.hplc,'vent-slot',.013,.002,.002,-.13+j*.033,.282+i*.12,.163,rubber)
 }
 box(m.hplc,'drawer-rail-left',.006,.006,.29,-.15,.025,.01,metal);box(m.hplc,'drawer-rail-right',.006,.006,.29,.15,.025,.01,metal)
 for(const x of [-.027,.027])box(m.vortex,'vortex-foot',.025,.008,.025,x,.002,.04,rubber)
 // Hollow insulated ice box leaves the inserted tubes inside a real cavity.
 m.common.ice.getObjectByName('ice_box_body')?.removeFromParent()
 box(m.common.ice,'ice-box-bottom',.30,.008,.22,0,.004,0,white)
 for(const x of [-.143,.143])box(m.common.ice,'ice-insulated-wall',.014,.055,.22,x,.0275,0,blue)
 for(const z of [-.103,.103])box(m.common.ice,'ice-insulated-end',.272,.055,.014,0,.0275,z,blue)
 // Tip tray has actual apertures, not printed rings over a solid plate.
 m.common.tips.getObjectByName('tip_box_socket_tray')?.removeFromParent()
 const tipHoles=Array.from({length:24},(_,i)=>({x:-.09+(i%6)*.036,z:-.05+Math.floor(i/6)*.033,radius:.0052}))
 const tipPlate=b.holePlate('tip-tray-real-bores',.24,.16,tipHoles);tipPlate.position.y=.055;m.common.tips.add(tipPlate)
}
