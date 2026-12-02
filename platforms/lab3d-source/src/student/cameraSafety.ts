import * as THREE from 'three'

// Metres. This envelope contains the eye, near plane and a clearance margin.
export const cameraClearance=.025
export function segmentClear(from:THREE.Vector3,to:THREE.Vector3,boxes:THREE.Box3[]):boolean {
  const delta=to.clone().sub(from),length=delta.length()
  if(!length)return boxes.every(box=>!box.containsPoint(from))
  const ray=new THREE.Ray(from,delta.divideScalar(length))
  return boxes.every(box=>{
    if(box.containsPoint(from)||box.containsPoint(to))return false
    const hit=ray.intersectBox(box,new THREE.Vector3())
    return !hit||from.distanceTo(hit)>length
  })
}

/** Every edge is checked, including the descent. No unchecked overhead arc. */
export function safeCameraPath(from:THREE.Vector3,to:THREE.Vector3,boxes:THREE.Box3[],waypoints:THREE.Vector3[]=[]):THREE.Vector3[]|null {
  if(!segmentClear(from,from,boxes)||!segmentClear(to,to,boxes))return null
  if(segmentClear(from,to,boxes))return [from.clone(),to.clone()]
  const nodes=[from.clone(),to.clone(),...waypoints.filter(p=>segmentClear(p,p,boxes)).map(p=>p.clone())],pad=.006
  // Add the corners of obstructions encountered along successive candidate edges.
  const candidates=new Set<THREE.Box3>()
  for(let pass=0;pass<3;pass++){
    const edges=pass===0?[[from,to]]:nodes.slice(2).flatMap(point=>[[from,point],[point,to]])
    const newly=boxes.filter(box=>!candidates.has(box)&&edges.some(([a,b])=>!segmentClear(a,b,[box])))
    for(const box of newly){
      candidates.add(box)
      // Large room walls are boundaries, not invitations to fly behind the room.
      if(box.getSize(new THREE.Vector3()).length()>4)continue
      for(const x of [box.min.x-pad,box.max.x+pad])for(const y of [box.min.y-pad,box.max.y+pad])for(const z of [box.min.z-pad,box.max.z+pad]){
        const point=new THREE.Vector3(x,y,z)
        if(nodes.length<130&&segmentClear(point,point,boxes)&&!nodes.some(p=>p.distanceToSquared(point)<1e-6))nodes.push(point)
      }
    }
    if(nodes.length>130||!newly.length)break
  }
  const distance=nodes.map(()=>Infinity),previous=nodes.map(()=>-1),done=new Set<number>()
  distance[0]=0
  while(done.size<nodes.length){
    let current=-1
    for(let i=0;i<nodes.length;i++)if(!done.has(i)&&(current<0||distance[i]<distance[current]))current=i
    if(current<0||!Number.isFinite(distance[current]))break
    if(current===1){const path:THREE.Vector3[]=[];for(let i=1;i>=0;i=previous[i])path.unshift(nodes[i]);return path}
    done.add(current)
    for(let i=0;i<nodes.length;i++)if(!done.has(i)){
      const cost=distance[current]+nodes[current].distanceTo(nodes[i])
      if(cost<distance[i]&&segmentClear(nodes[current],nodes[i],boxes)){distance[i]=cost;previous[i]=current}
    }
  }
  return null
}

/** Preserve the last safe viewpoint if an orbit/dolly would cross a solid. */
export function constrainCamera(from:THREE.Vector3,to:THREE.Vector3,boxes:THREE.Box3[]):THREE.Vector3 {
  if(segmentClear(from,to,boxes))return to.clone()
  if(!segmentClear(from,from,boxes))return from.clone()
  let low=0,high=1
  for(let i=0;i<14;i++){const mid=(low+high)/2;if(segmentClear(from,from.clone().lerp(to,mid),boxes))low=mid;else high=mid}
  return from.clone().lerp(to,Math.max(0,low-.002))
}
