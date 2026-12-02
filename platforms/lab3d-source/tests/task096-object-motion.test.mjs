import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {transportPath,pointOnPath} from '../src/student/objectMotion.ts'
import {segmentClear} from '../src/student/cameraSafety.ts'
const v=(...xyz)=>new THREE.Vector3(...xyz),box=(a,b)=>new THREE.Box3(v(...a),v(...b))
test('a seated vessel exits vertically, clears a tall neighbour, then descends vertically',()=>{
 const from=v(0,.01,0),to=v(1,.01,0),shape=box([-.01,.01,-.01],[.01,.11,.01])
 const solids=[{box:box([-.1,0,-.1],[.1,.05,.1])},{box:box([.4,0,-.15],[.6,.4,.15])},{box:box([.9,0,-.1],[1.1,.05,.1])}]
 const path=transportPath(from,to,shape,solids);assert(path)
 assert.equal(path[1].x,from.x);assert.equal(path[1].z,from.z)
 assert.equal(path.at(-2).x,to.x);assert.equal(path.at(-2).z,to.z)
 // Full-envelope clearance through the free transit; seats intentionally intersect.
 for(let i=2;i<path.length-1;i++)assert(segmentClear(path[i-1],path[i],[box([.388,-.102,-.162],[.612,.402,.162])]))
 assert.deepEqual(pointOnPath(path,0).toArray(),from.toArray())
 assert.deepEqual(pointOnPath(path,1).toArray(),to.toArray())
})
test('a closed lid above a vessel prevents an unvalidated upward escape',()=>{
 const from=v(0,0,0),to=v(1,0,0),shape=box([-.01,0,-.01],[.01,.1,.01])
 const solids=[{box:box([-.2,.12,-.2],[.2,.14,.2])}]
 // The planner can go around a lid in free space; it must never return an edge through it.
 const path=transportPath(from,to,shape,solids)
 if(path)for(let i=1;i<path.length;i++)assert(segmentClear(path[i-1],path[i],[box([-.212,.018,-.212],[.212,.142,.212])]))
})

test('front loading clears a low fixed roof without an upward insertion',()=>{
 const from=v(0,0,.6),to=v(0,0,0),shape=box([-.05,0,.55],[.05,.15,.65])
 const solids=[{box:box([-.2,.17,-.2],[.2,.19,.2])},{box:box([-.2,-.01,-.2],[.2,0,.2])}]
 const path=transportPath(from,to,shape,solids,undefined,'front');assert(path)
 const roofEnvelope=box([-.252,.018,-.252],[.252,.192,.252])
 for(let i=1;i<path.length;i++)assert(segmentClear(path[i-1],path[i],[roofEnvelope]))
})
test('a Luer filter detaches downwards and approaches an open bin over its rim',()=>{
 const from=v(0,.3,0),to=v(1,.018,0),shape=box([-.018,.286,-.018],[.018,.310,.018])
 const solids=[{box:box([-.004,.306,-.004],[.004,.32,.004])},
 {box:box([.91,0,-.08],[.914,.12,.08])},{box:box([1.086,0,-.08],[1.09,.12,.08])},
 {box:box([.91,0,.076],[1.09,.12,.08])},{box:box([.91,0,-.08],[1.09,.12,-.076])},
 {box:box([.91,0,-.08],[1.09,.004,.08])}]
 const path=transportPath(from,to,shape,solids,undefined,'above',[v(1,.15,0)],'below');assert(path)
 assert(path[1].y<from.y);assert(path.some(p=>p.x>.92&&p.y>.135))
})
