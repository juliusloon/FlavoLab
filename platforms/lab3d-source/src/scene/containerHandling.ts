import * as THREE from 'three'
/** Caps are disposable manipulation state. They are never experimental evidence. */
export function createContainerHandling(){
 const entries=new Map<THREE.Object3D,{position:THREE.Vector3;rotation:THREE.Euler;t:number;target:number}>()
 function isCap(node:THREE.Object3D){return node.userData.role==='hinged_closure'||/_cap$|_cap_ribs$|_cloth_stop$/.test(node.name)}
 function apply(node:THREE.Object3D,saved:{position:THREE.Vector3;rotation:THREE.Euler;t:number}){
  node.position.copy(saved.position);node.rotation.copy(saved.rotation)
  if(node.userData.role==='hinged_closure')node.rotation.z=saved.rotation.z-1.7*saved.t
  else{node.position.x+=.035*saved.t;node.position.y+=.018*saved.t}
 }
 function sync(root:THREE.Object3D,open:boolean){
  root.traverse(node=>{
   if(!isCap(node))return
   let saved=entries.get(node)
   if(!saved){saved={position:node.position.clone(),rotation:node.rotation.clone(),t:open?1:0,target:open?1:0};entries.set(node,saved);apply(node,saved)}
   saved.target=open?1:0
   node.userData.capEntityId=root.userData.entityId??null
  })
 }
 return{sync,
  update(deltaSeconds:number){
   if(!Number.isFinite(deltaSeconds)||deltaSeconds<0)return
   for(const [node,saved]of entries){
    if(saved.t===saved.target)continue
    saved.t=THREE.MathUtils.clamp(saved.t+Math.sign(saved.target-saved.t)*Math.min(deltaSeconds,.1)/.45,0,1)
    apply(node,saved)
   }
  },
  dispose(){for(const [node,saved]of entries){node.position.copy(saved.position);node.rotation.copy(saved.rotation)}entries.clear()}}
}
