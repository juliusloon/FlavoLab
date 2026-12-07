import * as THREE from 'three'
export interface InteractionLayers {base:THREE.Object3D;position:THREE.Mesh;animation:THREE.Group;feedback:THREE.Group}
const registry=new WeakMap<THREE.Object3D,InteractionLayers>()
export function ensureInteractionLayers(base:THREE.Object3D):InteractionLayers{
 const old=registry.get(base)
 if(old)return old
 base.updateWorldMatrix(true,true)
 const inverse=base.matrixWorld.clone().invert(),box=new THREE.Box3(),matrix=new THREE.Matrix4(),instance=new THREE.Matrix4()
 base.traverse(o=>{
  if(!(o instanceof THREE.Mesh)||o.userData.guidanceOnly||o.userData.interactionProxy)return
  o.geometry.computeBoundingBox()
  const bounds=o.geometry.boundingBox
  if(!bounds)return
  matrix.multiplyMatrices(inverse,o.matrixWorld)
  if(o instanceof THREE.InstancedMesh){
   for(let i=0;i<o.count;i++){
    o.getMatrixAt(i,instance)
    box.union(bounds.clone().applyMatrix4(matrix.clone().multiply(instance)))
   }
  }
  else box.union(bounds.clone().applyMatrix4(matrix))
 })
 if(box.isEmpty())box.set(new THREE.Vector3(-0.025,0,-0.025),new THREE.Vector3(0.025,0.05,0.025))
 const size=box.getSize(new THREE.Vector3()).max(new THREE.Vector3(0.003,0.003,0.003)),center=box.getCenter(new THREE.Vector3())
 const geometry=new THREE.BoxGeometry(size.x,size.y,size.z)
 geometry.translate(center.x,center.y,center.z)
 const material=new THREE.MeshBasicMaterial({transparent:true,opacity:0,colorWrite:false,depthWrite:false,side:THREE.DoubleSide})
 const position=new THREE.Mesh(geometry,material),animation=new THREE.Group(),feedback=new THREE.Group()
 position.name=base.name+'__position'
 animation.name=base.name+'__animation'
 feedback.name=base.name+'__feedback'
 position.userData.interactionProxy=true
 for(const child of [...base.children])feedback.add(child)
 base.add(position)
 position.add(animation)
 animation.add(feedback)
 const result={base,position,animation,feedback}
 registry.set(base,result)
 return result
}
export function resetDragPosition(base:THREE.Object3D):void{registry.get(base)?.position.position.set(0,0,0)}
export function createErrorFeedback(){
 const active=new Map<THREE.Object3D,{remaining:number;colors:Map<THREE.Material,THREE.Color>;surfaces:Map<THREE.Mesh,{original:THREE.Material|THREE.Material[];temporary:THREE.Material|THREE.Material[]}>;temporary:Set<THREE.Material>}>()
 function restore(base:THREE.Object3D,entry:{colors:Map<THREE.Material,THREE.Color>;surfaces:Map<THREE.Mesh,{original:THREE.Material|THREE.Material[];temporary:THREE.Material|THREE.Material[]}>;temporary:Set<THREE.Material>}){
  ensureInteractionLayers(base).feedback.position.set(0,0,0)
  for(const [mesh,value]of entry.surfaces)if(mesh.material===value.temporary)mesh.material=value.original
  for(const material of entry.temporary)material.dispose()
  for(const [material,color]of entry.colors)if(material instanceof THREE.MeshStandardMaterial)material.color.copy(color)
 }
 return{
  flash(base:THREE.Object3D){
   const previous=active.get(base)
   if(previous)restore(base,previous)
   const colors=new Map<THREE.Material,THREE.Color>(),surfaces=new Map<THREE.Mesh,{original:THREE.Material|THREE.Material[];temporary:THREE.Material|THREE.Material[]}>(),temporary=new Set<THREE.Material>()
   base.traverse(o=>{if(o instanceof THREE.Mesh&&(o.name==='practical_liquid'||o.name==='liquid_meniscus')){
    for(const material of Array.isArray(o.material)?o.material:[o.material])if(material instanceof THREE.MeshStandardMaterial){
     colors.set(material,material.color.clone())
     material.color.set(0xd65c5c)
    }
   }})
   base.traverse(o=>{if(o instanceof THREE.Mesh&&/_glass$/.test(o.name)){
    const tint=(m:THREE.Material)=>{
     if(!(m instanceof THREE.MeshStandardMaterial))return m
     const copy=m.clone()
     copy.color.lerp(new THREE.Color(0xe44444),0.65)
     copy.emissive.set(0x6f1515)
     copy.userData.sharedRenderAsset=false
     temporary.add(copy)
     return copy
    }
    const original=o.material,result=Array.isArray(original)?original.map(tint):tint(original)
    surfaces.set(o,{original,temporary:result})
    o.material=result
   }})
   ensureInteractionLayers(base)
   active.set(base,{remaining:0.65,colors,surfaces,temporary})
  },
  update(delta:number){
   if(!Number.isFinite(delta)||delta<0)return
   for(const [base,entry]of active){
    entry.remaining-=Math.min(delta,0.1)
    const f=ensureInteractionLayers(base).feedback
    if(entry.remaining<=0){
     restore(base,entry)
     active.delete(base)
    }else{
     f.position.x=Math.sin((0.65-entry.remaining)*65)*0.0018*(entry.remaining/0.65)
    }
   }
  },
  dispose(){
   for(const [base,entry]of active)restore(base,entry)
   active.clear()
  },
 }
}
