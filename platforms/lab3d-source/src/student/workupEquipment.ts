import * as THREE from 'three'
/** Structural teaching reference: BUCHI R-300 (drive, open bath, vapor duct,
 * condenser, receiver). This is not a dimension-certified digital twin. */
export function createWorkupEquipment(){
 const group=new THREE.Group();group.name='chemical-workup-bench';group.position.set(1.16,.05,.02)
 const geos:THREE.BufferGeometry[]=[],mats:THREE.Material[]=[]
 const metal=new THREE.MeshStandardMaterial({color:0xa8beb8,metalness:.5,roughness:.35}),body=new THREE.MeshStandardMaterial({color:0xe0e8e3,roughness:.5}),dark=new THREE.MeshStandardMaterial({color:0x315c54,roughness:.45}),glass=new THREE.MeshPhysicalMaterial({color:0xc4e6e3,transparent:true,opacity:.32,depthWrite:false,side:THREE.DoubleSide}),liquid=new THREE.MeshStandardMaterial({color:0xd5be70,transparent:true,opacity:.7})
 mats.push(metal,body,dark,glass,liquid)
 const add=(geo:THREE.BufferGeometry,mat:THREE.Material,parent=group)=>{geos.push(geo);const mesh=new THREE.Mesh(geo,mat);parent.add(mesh);return mesh}
 const box=(w:number,h:number,d:number,x:number,y:number,z:number,mat=body)=>{const mesh=add(new THREE.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);return mesh}
 const cylinder=(r:number,h:number,x:number,y:number,z:number,mat=metal,open=false,parent=group)=>{const mesh=add(new THREE.CylinderGeometry(r,r,h,48,1,open),mat,parent);mesh.position.set(x,y,z);return mesh}
 box(1.02,.04,.58,0,-.02,0,metal)
 for(const x of [-.46,.46])for(const z of [-.23,.23])box(.03,.54,.03,x,-.29,z,metal)
 box(.18,.032,.22,.20,.016,-.05,body);box(.026,.48,.04,.22,.26,-.10,metal)
 const bath=cylinder(.105,.09,-.05,.045,.10,metal,true)
 const water=cylinder(.097,.004,-.05,.060,.10,new THREE.MeshStandardMaterial({color:0x82b5b9,transparent:true,opacity:.5}));mats.push(water.material)
 cylinder(.105,.006,-.05,.003,.10,metal)
 const drive=new THREE.Group();drive.position.set(.12,.29,.10);group.add(drive)
 const axis=new THREE.Group();axis.rotation.z=-Math.PI/3;drive.add(axis)
 const motor=add(new THREE.CylinderGeometry(.038,.038,.10,40),body,axis);motor.position.y=.025
 const vapor=add(new THREE.CylinderGeometry(.008,.008,.16,24,1,true),glass,axis);vapor.position.y=-.095
 const evaporator=new THREE.Group();evaporator.position.y=-.20;axis.add(evaporator)
 add(new THREE.SphereGeometry(.052,48,24),glass,evaporator)
 const neck=add(new THREE.CylinderGeometry(.010,.010,.045,24,1,true),glass,evaporator);neck.position.y=.060
 const flaskFill=add(new THREE.SphereGeometry(.047,40,18,0,Math.PI*2,Math.PI*.55,Math.PI*.45),liquid,evaporator)
 const joint=add(new THREE.TorusGeometry(.012,.002,8,24),dark,axis);joint.rotation.x=Math.PI/2;joint.position.y=-.145
 // Vertical condenser connected to the vapor duct, not an isolated glass cylinder.
 cylinder(.025,.20,.22,.44,.10,glass,true);cylinder(.009,.20,.22,.44,.10,glass,true)
 const join=add(new THREE.CylinderGeometry(.009,.009,.11,24,1,true),glass);join.rotation.z=Math.PI/2;join.position.set(.17,.35,.10)
 for(let i=0;i<8;i++){const coil=add(new THREE.TorusGeometry(.018,.002,8,32),glass);coil.rotation.x=Math.PI/2;coil.position.set(.22,.365+i*.021,.10)}
 const outlet=cylinder(.006,.07,.22,.30,.10,glass,true)
 const receiver=add(new THREE.SphereGeometry(.052,40,24),glass);receiver.position.set(.22,.215,.10)
 const receiverFill=add(new THREE.SphereGeometry(.046,32,16,0,Math.PI*2,Math.PI*.55,Math.PI*.45),liquid);receiverFill.position.copy(receiver.position)
 const receivingClip=add(new THREE.TorusGeometry(.011,.002,8,24),dark);receivingClip.rotation.x=Math.PI/2;receivingClip.position.set(.22,.267,.10)
 group.updateMatrixWorld(true)
 for(const mesh of [...group.children].filter(node=>node===receiver||node===receiverFill||node===receivingClip||node===outlet||node===join||node instanceof THREE.Mesh&&node.material===glass&&node!==bath)){drive.attach(mesh)}
 box(.08,.045,.065,-.05,.033,.235,dark)
 // Gravity filtration: open funnel, stem above the receiving flask mouth.
 const filter=new THREE.Group();filter.position.set(-.33,0,-.03);group.add(filter)
 const filterFlask=add(new THREE.CylinderGeometry(.017,.045,.10,48,1,true),glass,filter);filterFlask.position.y=.052
 const paper=add(new THREE.ConeGeometry(.032,.05,48,1,true),body,filter);paper.rotation.z=Math.PI;paper.position.y=.157
 const funnel=add(new THREE.ConeGeometry(.036,.055,48,1,true),glass,filter);funnel.rotation.z=Math.PI;funnel.position.y=.155
 const stem=add(new THREE.CylinderGeometry(.003,.003,.049,20,1,true),glass,filter);stem.position.y=.111
 const filtrate=cylinder(.030,.025,0,.021,0,liquid,false,filter)
 const stream=cylinder(.0008,.045,0,.066,0,liquid,false,filter);stream.visible=false
 let animation:{kind:string;start:number}|null=null,lastEvent=''
 function update(source:string,eventKey:string,mode?:'filter'|'evap'){
   const isFilter=mode==='filter'||/resin-filter|celite|layers/.test(source),isEvap=mode==='evap'||/evaporate|concentrate|layers|protect-dry/.test(source)
   group.visible=isFilter||isEvap
   filter.visible=isFilter;stream.visible=false;receiverFill.visible=isEvap;flaskFill.visible=isEvap
   if(group.visible&&eventKey!==lastEvent){animation={kind:isFilter?'filter':'evap',start:performance.now()};lastEvent=eventKey}
   if(!animation)return
   const t=Math.min(1,(performance.now()-animation.start)/(mode?2500:2800))
   if(animation.kind==='filter'){
     stream.visible=t>.15&&t<.8;filtrate.scale.y=Math.max(.001,t);filtrate.position.y=.008+.0125*t
   }else{
     // The process is condensed: rotate/lower for evaporation, then lift and stop.
     const low=t<.15?t/.15:t<.72?1:Math.max(0,1-(t-.72)/.15)
     drive.position.y=.29-low*.09;evaporator.rotation.y=t<.90?t*12:10.8
     flaskFill.scale.setScalar(Math.max(.12,1-t*.85));receiverFill.scale.setScalar(Math.max(.1,t))
   }
   if(t===1)animation=null
 }
 return {group,drive,bath,filter,update,dispose(){geos.forEach(geo=>geo.dispose());mats.forEach(mat=>mat.dispose())},diagnostics(){return {visible:group.visible,filterVisible:filter.visible,running:animation?.kind??null,flaskRaised:drive.position.y>=.289,source:lastEvent}}}
}
