import * as THREE from 'three'
import {objectIsVisible} from '../interaction/scenePicking.ts'

/** 仅目标标记变化；不得替换或改动器材/玻璃/液体材质。 */
export function createTeachingHighlight(scene:THREE.Scene){
  const group=new THREE.Group();group.name='teaching_unique_highlight';group.userData.guidanceOnly=true;scene.add(group)
  const ring=new THREE.Mesh(new THREE.RingGeometry(0.87,1,48),new THREE.MeshBasicMaterial({color:'#35C28E',transparent:true,opacity:0.45,side:THREE.DoubleSide,depthTest:true,depthWrite:false}))
  ring.rotation.x=-Math.PI/2;ring.renderOrder=120;group.add(ring)
  let target:THREE.Object3D|null=null,radius=0.05,disposed=false
  function update(next:THREE.Object3D|null,time:number,reduced:boolean){
    if(disposed)return
    target=next
    group.visible=!!target&&objectIsVisible(target)
    if(!target||!group.visible)return
    target.updateWorldMatrix(true,true);const bounds=new THREE.Box3().setFromObject(target)
    if(bounds.isEmpty())return
    const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3())
    radius=Math.min(0.22,Math.max(0.018,Math.max(size.x,size.z)*0.62))
    ring.position.set(center.x,bounds.min.y+0.004,center.z)
    ring.scale.setScalar(radius*(reduced?1:1+0.018*(1-Math.cos(time*Math.PI*2/2.4))))
  }
  group.visible=false
  return{update,target:()=>target,
    dispose(){if(disposed)return;disposed=true;ring.geometry.dispose();ring.material.dispose();group.removeFromParent()},
  }
}
