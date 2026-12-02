import * as THREE from 'three'
/** Teaching-only inoculation gesture: a sterile loop approaches the vessel mouth, dips, streaks and lifts. No experiment facts are recorded here. */
export function createInoculationFeedback(scene:THREE.Scene){
  const tool=new THREE.Group();tool.name='teaching_inoculation_loop';tool.visible=false
  const metal=new THREE.MeshStandardMaterial({color:0x9fb3ba,metalness:.6,roughness:.35})
  const rod=new THREE.Mesh(new THREE.CylinderGeometry(.0016,.0016,.14,12),metal);rod.position.y=.07;tool.add(rod)
  const grip=new THREE.Mesh(new THREE.CylinderGeometry(.0045,.0045,.05,12),new THREE.MeshStandardMaterial({color:0x3d5a63,roughness:.5}));grip.position.y=.16;tool.add(grip)
  const loop=new THREE.Mesh(new THREE.TorusGeometry(.006,.0011,8,24),metal);loop.rotation.x=Math.PI/2;tool.add(loop)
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
      if(!vessel)p.y+=.8
      mouth.set(p.x,p.y+.13,p.z)
      over.set(p.x,p.y+.19,p.z)
      from.set(p.x+.07,p.y+.24,p.z+.05)
      t=0;duration=reduced?.5:2.2;tool.visible=true
    },
    update(delta:number){
      if(!tool.visible)return
      if(!Number.isFinite(delta)||delta<0)return
      t+=Math.min(delta,.1)
      const k=Math.min(1,t/duration)
      if(k<.25)tool.position.lerpVectors(from,over,k/.25)
      else if(k<.5)tool.position.lerpVectors(over,mouth,(k-.25)/.25)
      else if(k<.7){tool.position.copy(mouth);const a=(k-.5)/.2*Math.PI*2;tool.position.x+=Math.sin(a)*.008;tool.position.z+=Math.cos(a)*.008}
      else tool.position.lerpVectors(mouth,from,(k-.7)/.3)
      if(k>=1){tool.visible=false;duration=0}
    },
    isBusy:()=>tool.visible,
    dispose(){tool.removeFromParent()},
  }
}
