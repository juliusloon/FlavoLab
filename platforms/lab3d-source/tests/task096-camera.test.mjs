import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {segmentClear,safeCameraPath,constrainCamera} from '../src/student/cameraSafety.ts'
const v=(...xyz)=>new THREE.Vector3(...xyz)
const box=(min,max)=>new THREE.Box3(v(...min),v(...max))
test('every automatic edge clears staggered instrument obstacles including descent',()=>{
 const boxes=[box([-.2,0,-.2],[.2,.8,.2]),box([.35,.5,-.3],[.7,1.4,.3])]
 const path=safeCameraPath(v(-1,.3,0),v(1,.3,0),boxes)
 assert(path&&path.length>2)
 for(let i=1;i<path.length;i++)assert(segmentClear(path[i-1],path[i],boxes))
})
test('an interior start or blocked destination requires an exterior cut',()=>{
 const boxes=[box([-1,-1,-1],[1,1,1])]
 assert.equal(safeCameraPath(v(0,0,0),v(2,2,2),boxes),null)
 assert.equal(safeCameraPath(v(2,2,2),v(0,0,0),boxes),null)
})
test('manual dolly cannot tunnel through a thin solid even with a clear endpoint',()=>{
 const boxes=[box([-.01,-1,-1],[.01,1,1])],from=v(-1,0,0),to=v(1,0,0)
 const result=constrainCamera(from,to,boxes)
 assert(result.x<-.01)
 assert(segmentClear(from,result,boxes))
})
