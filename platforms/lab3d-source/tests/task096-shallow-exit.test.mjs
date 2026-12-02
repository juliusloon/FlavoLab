import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {transportPath} from '../src/student/objectMotion.ts'
import {segmentClear} from '../src/student/cameraSafety.ts'
test('a receiver under a fixed ring clears the support surface without an unnecessary high lift',()=>{
 const v=(...p)=>new THREE.Vector3(...p),b=(a,z)=>new THREE.Box3(v(...a),v(...z))
 const from=v(0,.0005,0),to=v(1,.0005,0),shape=b([-.0275,.0005,-.026],[.0275,.0955,.026])
 const floor={box:b([-.4,-.02,-.4],[1.4,0,.4])},ring={box:b([-.035,.101,-.035],[.035,.105,.035])}
 const path=transportPath(from,to,shape,[floor,ring],undefined,'above',[],'surface')
 assert(path);assert(path[1].y<.004)
 const expandedRing=b([-.0645,.004,-.063],[.0645,.1065,.063])
 for(let i=1;i<path.length;i++)assert(segmentClear(path[i-1],path[i],[expandedRing]))
})

test('the receiver also clears the existing bench above the hood liner, with the filter kit seated on that bench',()=>{
 const v=(...p)=>new THREE.Vector3(...p),b=(a,z)=>new THREE.Box3(v(...a),v(...z));
 const from=v(.24,.050,.08),to=v(.24,.050,.235),shape=b([.2125,.050,.054],[.2675,.145,.106]);
 const bench={box:b([-.56,0,-.33],[.56,.050,.33])},liner={box:b([-.56,.0025,-.33],[.56,.0475,.33])};
 const ring={box:b([.22825,.151,.06825],[.25175,.155,.09175])},arm={box:b([.1415,.1505,.0755],[.2285,.1555,.0845])};
 assert(transportPath(from,to,shape,[bench,liner,ring,arm],undefined,'above',[],'surface'));
 const low=from.clone().add(new THREE.Vector3(0,-.002,0)),lowShape=shape.clone().translate(new THREE.Vector3(0,-.002,0));
 assert.equal(transportPath(low,to,lowShape,[bench,liner,{box:ring.box.clone().translate(new THREE.Vector3(0,-.002,0))},{box:arm.box.clone().translate(new THREE.Vector3(0,-.002,0))}],undefined,'above',[],'surface'),null);
});
