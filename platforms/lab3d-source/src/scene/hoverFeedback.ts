import * as THREE from 'three'
// Temporary emissive clones affect only the hovered assembly; shared materials
// are restored exactly, so unrelated bottles never brighten together.
export function createHoverFeedback(){
  let current:THREE.Object3D|null=null
  const originals=new Map<THREE.Mesh,{original:THREE.Material|THREE.Material[];feedback:THREE.Material|THREE.Material[]}>(),clones=new Map<THREE.Material,THREE.Material>()
  function clear():void{
    for(const [mesh,entry]of originals)if(mesh.material===entry.feedback)mesh.material=entry.original
    originals.clear();clones.forEach(material=>material.dispose());clones.clear();current=null
  }
  function set(object:THREE.Object3D|null):void{
    if(object===current)return
    clear();current=object
    if(!object)return
    const brighten=(material:THREE.Material):THREE.Material=>{
      if(!(material instanceof THREE.MeshStandardMaterial))return material
      if(!clones.has(material)){
        const copy=material.clone()
        copy.emissive.copy(material.emissive).add(new THREE.Color(.025,.055,.036))
        copy.emissiveIntensity=Math.max(material.emissiveIntensity,.8)
        copy.userData.sharedRenderAsset=false
        clones.set(material,copy)
      }
      return clones.get(material)!
    }
    object.traverse(child=>{
      if(!(child instanceof THREE.Mesh))return
      const original=child.material
      const feedback=Array.isArray(original)?original.map(brighten):brighten(original)
      originals.set(child,{original,feedback});child.material=feedback
    })
  }
  return{set,clear,getTarget:()=>current,dispose:clear}
}
