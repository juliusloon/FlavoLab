import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {buildInspectionSnapshot,advanceProcedure} from '../src/student/inspect.ts'
import {physical,instruction,dispatchPhysical} from '../src/student/direct.ts'
import {pdPourSweeps} from '../src/student/pourClearance.ts'
import {pdPourPose} from '../src/student/wetCatalystStation.ts'
const start=()=>buildInspectionSnapshot('chem-synthesis',7,{planId:'scheme-2002'})
const until=(source,kind)=>advanceProcedure(start(),s=>instruction(s).source===source&&(!kind||instruction(s).kind===kind))
test('wet Pd is isolated from the product before the water wash and waste collection',()=>{
 const water=until('chem:pd:water','hold'),p=physical(water),cursor=p.cursor
 assert(p.processed['pd:filtered']);assert(p.processed['pd:rinsed'])
 p.locations['chem:pd:funnel']='chem:pd:filter-rest'
 assert.equal(dispatchPhysical(water,instruction(water)),false)
 assert.equal(p.cursor,cursor);assert.equal(p.busyUntil,0);assert(!p.processed['pd:water-wet'])
 const ready=until('a-map-purify'),r=physical(ready)
 for(const tag of ['bed-ready','filtered','rinsed','water-wet','disposed','waste-closed','collected'])assert(r.processed['pd:'+tag],tag)
 assert.equal(r.locations['chem:pd:receiver'],'chem:pd:product-rest')
 assert.equal(r.locations['chem:pd:funnel'],'chem:pd:filter-rest')
 assert(!r.volumes['chem:pd:receiver'],'qualitative filtrate must not invent a measured volume')
 assert(!r.volumes['chem:product'],'analysis stock is a separate later handoff')
})
test('post-purge removal and wet filtration reject broken prerequisites before animation starts',()=>{
 const bed=until('chem:pd:bed'),p=physical(bed);p.fields['h2:hydrogen-on']=1
 assert.equal(dispatchPhysical(bed,instruction(bed)),false);assert(!p.processed['pd:bed-ready'])
 const flush=until('chem:pd:flush'),r=physical(flush);delete r.processed['pd:water-wet']
 assert.equal(dispatchPhysical(flush,instruction(flush)),false);assert.equal(r.busyUntil,0);assert(!r.processed['pd:disposed'])
})
test('angular swept boxes contain the whole flask including between samples and clear the funnel rim',()=>{
 const shape=new THREE.Box3(new THREE.Vector3(-.026,-.026,-.026),new THREE.Vector3(.026,.0595,.026))
 const frame=new THREE.Matrix4().makeTranslation(-1.8,.5,1.58),sweeps=pdPourSweeps(shape,frame)
 const corners=[]
 for(const x of [shape.min.x,shape.max.x])for(const y of [shape.min.y,shape.max.y])for(const z of [shape.min.z,shape.max.z])corners.push(new THREE.Vector3(x,y,z))
 for(let i=0;i<=4096;i++){
  const t=i/4096,pose=pdPourPose(t),box=sweeps[Math.min(sweeps.length-1,Math.floor(t*sweeps.length))]
  for(const point of corners)assert(box.containsPoint(point.clone().applyQuaternion(pose.quaternion).add(pose.position).applyMatrix4(frame)))
 }
 const funnel=new THREE.Box3(new THREE.Vector3(.213,.110,.053),new THREE.Vector3(.267,.190,.107)).applyMatrix4(frame)
 assert(sweeps.every(box=>!box.intersectsBox(funnel)),'entire conservative sweep clears the funnel')
})
