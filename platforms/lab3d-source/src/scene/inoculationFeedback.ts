import * as THREE from 'three'
/** 仅教学接种手势：无菌环靠近瓶口、蘸取、划线并提起。不记录任何实验事实。 */
export function createInoculationFeedback(scene:THREE.Scene){
  const tool=new THREE.Group();tool.name='teaching_inoculation_loop';tool.visible=false
  const metal=new THREE.MeshStandardMaterial({color:0x9fb3ba,metalness:0.6,roughness:0.35})
  const rod=new THREE.Mesh(new THREE.CylinderGeometry(0.0016,0.0016,0.14,12),metal);rod.position.y=0.07;tool.add(rod)
  const grip=new THREE.Mesh(new THREE.CylinderGeometry(0.0045,0.0045,0.05,12),new THREE.MeshStandardMaterial({color:0x3d5a63,roughness:0.5}));grip.position.y=0.16;tool.add(grip)
  const loop=new THREE.Mesh(new THREE.TorusGeometry(0.006,0.0011,8,24),metal);loop.rotation.x=Math.PI/2;tool.add(loop)
  tool.traverse(o=>{o.userData.guidanceOnly=true})
  scene.add(tool)
  let t=0,duration=0
  const from=new THREE.Vector3(),over=new THREE.Vector3(),mouth=new THREE.Vector3()
  return{
    play(bench:THREE.Object3D|null,vessel:THREE.Object3D|null,reduced=false){
      const anchor=vessel??bench
      if(!anchor)return
      anchor.updateWorldMatrix(true,false)
      const p=anchor.getWorldPosition(new THREE.Vector3())
      if(!vessel)p.y+=0.8
      mouth.set(p.x,p.y+0.13,p.z)
      over.set(p.x,p.y+0.19,p.z)
      from.set(p.x+0.07,p.y+0.24,p.z+0.05)
      t=0;duration=reduced?0.5:2.2;tool.visible=true
    },
    update(delta:number){
      if(!tool.visible)return
      if(!Number.isFinite(delta)||delta<0)return
      t+=Math.min(delta,0.1)
      const k=Math.min(1,t/duration)
      if(k<0.25)tool.position.lerpVectors(from,over,k/0.25)
      else if(k<0.5)tool.position.lerpVectors(over,mouth,(k-0.25)/0.25)
      else if(k<0.7){tool.position.copy(mouth);const a=(k-0.5)/0.2*Math.PI*2;tool.position.x+=Math.sin(a)*0.008;tool.position.z+=Math.cos(a)*0.008}
      else tool.position.lerpVectors(mouth,from,(k-0.7)/0.3)
      if(k>=1){tool.visible=false;duration=0}
    },
    isBusy:()=>tool.visible,
    dispose(){tool.removeFromParent()},
  }
}
