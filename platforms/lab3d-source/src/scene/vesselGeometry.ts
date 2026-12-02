import * as THREE from 'three'

export type RadialPoint = Readonly<{ radius: number; y: number }>
export type VesselKind = 'bottle' | 'tube' | 'flask' | 'fermenter'
export interface VolumeTable { points: RadialPoint[]; cumulative: number[]; volume: number; minY: number; maxY: number }
const clamp = THREE.MathUtils.clamp
// Cubic Bezier control radii use bounded, shape-preserving slopes. Y remains
// monotonic, so the revolved profile never folds through itself.
export function bezierProfile(knots: readonly RadialPoint[], samplesPerSpan = 6): RadialPoint[] {
  if (knots.length < 2 || !Number.isSafeInteger(samplesPerSpan) || samplesPerSpan < 1 ||
    knots.some((p,i) => !Number.isFinite(p.radius) || p.radius < 0 || !Number.isFinite(p.y) || i > 0 && p.y <= knots[i-1].y)) throw new TypeError('Invalid monotonic vessel profile')
  const secants = knots.slice(1).map((p,i) => (p.radius-knots[i].radius)/(p.y-knots[i].y))
  const slopes = knots.map((_,i) => i === 0 ? secants[0] : i === knots.length-1 ? secants.at(-1)! :
    secants[i-1]*secants[i] <= 0 ? 0 : 2/(1/secants[i-1]+1/secants[i]))
  const result: RadialPoint[] = [{ ...knots[0] }]
  for (let i=0;i<knots.length-1;i++) {
    const a=knots[i],b=knots[i+1],dy=b.y-a.y,lo=Math.min(a.radius,b.radius),hi=Math.max(a.radius,b.radius)
    const p1=clamp(a.radius+slopes[i]*dy/3,lo,hi),p2=clamp(b.radius-slopes[i+1]*dy/3,lo,hi)
    for(let n=1;n<=samplesPerSpan;n++){
      const t=n/samplesPerSpan,u=1-t
      result.push({radius:u*u*u*a.radius+3*u*u*t*p1+3*u*t*t*p2+t*t*t*b.radius,y:a.y+dy*t})
    }
  }
  return result
}
export function vesselProfile(kind: VesselKind, radius: number, height: number): RadialPoint[] {
  const shapes: Record<VesselKind, number[][]> = {
    bottle:[[0,0],[.88,.012],[1,.045],[1,.72],[.96,.80],[.70,.89],[.70,.98],[.73,1]],
    tube:[[.035,0],[.20,.07],[.78,.30],[1,.43],[1,.91],[1.06,.97],[1.06,1]],
    flask:[[.12,0],[.86,.025],[1,.13],[.93,.29],[.63,.56],[.25,.80],[.25,.97],[.30,1]],
    fermenter:[[.07,0],[.64,.025],[.93,.08],[1,.16],[1,.88],[.94,.96],[.72,1]],
  }
  return bezierProfile(shapes[kind].map(([r,y])=>({radius:r*radius,y:y*height})))
}
export function latheFromProfile(profile: readonly RadialPoint[], segments=64): THREE.LatheGeometry {
  return new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(Math.max(1e-8,p.radius),p.y)),segments)
}
export function glassShell(profile: readonly RadialPoint[], wall: number): THREE.LatheGeometry {
  const min=profile[0].y,outer=profile.map(p=>new THREE.Vector2(Math.max(1e-8,p.radius+wall),Math.max(min,p.y-wall*.5)))
  const inner=[...profile].reverse().map(p=>new THREE.Vector2(Math.max(1e-8,p.radius),p.y))
  const geometry=new THREE.LatheGeometry([...outer,...inner,new THREE.Vector2(1e-8,min)],64)
  geometry.computeBoundingBox()
  return geometry
}
export function radiusAtHeight(points: readonly RadialPoint[], height: number): number {
  if(height<=points[0].y)return points[0].radius
  if(height>=points.at(-1)!.y)return points.at(-1)!.radius
  let lo=0,hi=points.length-1
  while(hi-lo>1){const mid=(lo+hi)>>1;if(points[mid].y<=height)lo=mid;else hi=mid}
  const a=points[lo],b=points[hi],t=(height-a.y)/(b.y-a.y)
  return a.radius+(b.radius-a.radius)*t
}
export function createVolumeTable(profile: readonly RadialPoint[]): VolumeTable {
  if(profile.length<2||profile.some((p,i)=>!Number.isFinite(p.radius)||p.radius<0||!Number.isFinite(p.y)||i>0&&p.y<=profile[i-1].y))throw new TypeError('Invalid liquid profile')
  const points=profile.map(p=>({...p})),cumulative=[0]
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    cumulative.push(cumulative[i-1]+Math.PI*(b.y-a.y)*(a.radius*a.radius+a.radius*b.radius+b.radius*b.radius)/3)
  }
  if(cumulative.at(-1)!<=0)throw new TypeError('Empty vessel volume')
  return {points,cumulative,volume:cumulative.at(-1)!,minY:points[0].y,maxY:points.at(-1)!.y}
}
export function heightForVolumeFraction(table: VolumeTable, fraction: number): number {
  if(!Number.isFinite(fraction))throw new TypeError('Non-finite liquid fraction')
  const wanted=clamp(fraction,0,1)*table.volume
  if(wanted===0)return table.minY
  if(wanted===table.volume)return table.maxY
  let lo=0,hi=table.cumulative.length-1
  while(hi-lo>1){const mid=(lo+hi)>>1;if(table.cumulative[mid]<=wanted)lo=mid;else hi=mid}
  const a=table.points[lo],b=table.points[hi],length=b.y-a.y,w=wanted-table.cumulative[lo],slope=(b.radius-a.radius)/length
  let low=0,high=length
  for(let i=0;i<24;i++){const h=(low+high)/2,v=Math.PI*(a.radius*a.radius*h+a.radius*slope*h*h+slope*slope*h*h*h/3);if(v<w)low=h;else high=h}
  return a.y+(low+high)/2
}
export function volumeFractionAtHeight(table:VolumeTable,height:number):number{
  if(height<=table.minY)return 0
  if(height>=table.maxY)return 1
  let i=0
  while(i+1<table.points.length&&table.points[i+1].y<height)i++
  const a=table.points[i],b=table.points[i+1],h=height-a.y,slope=(b.radius-a.radius)/(b.y-a.y)
  return(table.cumulative[i]+Math.PI*(a.radius*a.radius*h+a.radius*slope*h*h+slope*slope*h*h*h/3))/table.volume
}
