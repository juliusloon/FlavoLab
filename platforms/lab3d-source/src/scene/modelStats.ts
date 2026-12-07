import * as THREE from 'three'
/** CPU 资产统计，非 GPU 帧率测量；隐藏路线的副本也计入。 */
export function modelStats(root:THREE.Object3D){
 let triangles=0,meshes=0
 const materials=new Set<THREE.Material>(),geometries=new Set<THREE.BufferGeometry>()
 root.traverse(o=>{if(o instanceof THREE.Mesh){meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o instanceof THREE.InstancedMesh?o.count:1);geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)}})
 return{triangles,meshes,materials:materials.size,geometries:geometries.size}
}
