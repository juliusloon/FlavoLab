import * as THREE from 'three'
export interface DragHint {id:string|null;point:THREE.Vector3;radius:number;label?:string}
export interface DragPreview {active:boolean;sourceId:string;source:THREE.Vector3;targetId:string|null;hints:readonly DragHint[]}
/** 只读提示：光圈与路径都不参与射线／包围盒的接受判定。 */
export function createDragGuidance(scene:THREE.Scene){
  const root=new THREE.Group()
  root.name='teaching_drag_guidance'
  root.userData.guidanceOnly=true
  scene.add(root)
  const geometry=new THREE.BufferGeometry(),positions=new Float32Array(25*3)
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3))
  const line=new THREE.Line(geometry,new THREE.LineDashedMaterial({color:'#35C28E',transparent:true,opacity:0.55,dashSize:0.02,gapSize:0.014,depthTest:false,depthWrite:false}))
  line.renderOrder=121
  root.add(line)
  const disks:Array<{root:THREE.Group;hint:DragHint}>=[]
  const circle=new THREE.CircleGeometry(1,40)
  const ring=new THREE.RingGeometry(0.86,1,40)
  const fill=new THREE.MeshBasicMaterial({color:'#35C28E',transparent:true,opacity:0.2,side:THREE.DoubleSide,depthWrite:false,depthTest:false})
  const edge=new THREE.MeshBasicMaterial({color:'#35C28E',transparent:true,opacity:0.7,side:THREE.DoubleSide,depthWrite:false,depthTest:false})
  let active=false
  let disposed=false
  let lastHints:readonly DragHint[]=[]
  function clear(){
    active=false
    root.visible=false
    for(const d of disks)d.root.removeFromParent()
    disks.length=0
    lastHints=[]
  }
  function preview(state:DragPreview){
    if(disposed)return
    if(!state.active){
      clear()
      return
    }
    active=true
    root.visible=true
    if(lastHints!==state.hints){
      for(const d of disks)d.root.removeFromParent()
      disks.length=0
      for(const hint of state.hints){
        const group=new THREE.Group()
        const body=new THREE.Mesh(circle,fill)
        const border=new THREE.Mesh(ring,edge)
        body.rotation.x=border.rotation.x=-Math.PI/2
        body.renderOrder=border.renderOrder=122
        group.add(body,border)
        group.position.copy(hint.point)
        group.position.y+=0.006
        root.add(group)
        disks.push({root:group,hint})
      }
      lastHints=state.hints
    }
    let closest:DragHint|null=null
    let distance=Infinity
    for(const d of disks){
      const match=d.hint.id===state.targetId,near=d.hint.point.distanceTo(state.source)
      d.root.scale.setScalar(d.hint.radius*(match?1.12:1))
      if((match?0:near)<distance){
        distance=match?0:near
        closest=d.hint
      }
    }
    line.visible=!!closest
    if(closest){
      const middle=state.source.clone().lerp(closest.point,0.5)
      middle.y=Math.max(state.source.y,closest.point.y)+0.10
      const points=new THREE.QuadraticBezierCurve3(state.source,middle,closest.point).getPoints(24)
      points.forEach((p,i)=>{
        positions[i*3]=p.x
        positions[i*3+1]=p.y
        positions[i*3+2]=p.z
      })
      geometry.attributes.position.needsUpdate=true
      geometry.computeBoundingSphere()
      line.computeLineDistances()
    }
  }
  clear()
  return{
    preview,
    clear,
    isActive:()=>active,
    dispose(){
      if(disposed)return
      disposed=true
      clear()
      geometry.dispose()
      line.material.dispose()
      circle.dispose()
      ring.dispose()
      fill.dispose()
      edge.dispose()
      root.removeFromParent()
    },
  }
}
