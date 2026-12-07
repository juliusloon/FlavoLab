import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createSceneAdapter } from '../src/lab/sceneAdapter.ts'

test('guidance arrow is independent from selection and business state, bobs above named target and disposes resources',()=>{
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera()
 const groups=Object.fromEntries(['bench','r1','r2','shakeFlask','fermenter'].map(n=>[n,new THREE.Group()]))
 Object.values(groups).forEach(g=>scene.add(g))
 const tube=new THREE.Mesh(new THREE.CylinderGeometry(.01,.01,.05,8),new THREE.MeshBasicMaterial())
 tube.position.set(1,1,1);groups.r1.add(tube)
 const controls={target:new THREE.Vector3(),enableDamping:true,update(){}}
 const adapter=createSceneAdapter({scene,camera,controls,groups,highlights:new Map([['reaction',tube]])})
 adapter.setGuidanceTarget('reaction')
 const arrow=scene.getObjectByName('sop_guidance_arrow')
 assert.ok(arrow);assert.equal(arrow.userData.targetName,'reaction')
 assert.ok(arrow.position.y>1.025);assert.equal(arrow.position.x,1)
 const initial=arrow.position.y
 adapter.updateGuidance(Math.PI/6)
 assert.ok(arrow.position.y>initial)
 adapter.setGuidanceTarget('reaction')
 assert.equal(scene.getObjectByName('sop_guidance_arrow'),arrow)
 adapter.highlightObject('reaction')
 assert.equal(scene.getObjectByName('sop_guidance_arrow'),arrow)
 let disposed=0
 arrow.children.forEach(mesh=>mesh.geometry.addEventListener('dispose',()=>disposed++))
 adapter.setGuidanceTarget(null)
 assert.equal(scene.getObjectByName('sop_guidance_arrow'),undefined);assert.equal(disposed,2)
 adapter.setGuidanceTarget('reaction');adapter.showMode('R2_hydrolysis')
 assert.equal(scene.getObjectByName('sop_guidance_arrow'),undefined)
 adapter.setGuidanceTarget('reaction');adapter.dispose()
 assert.equal(scene.getObjectByName('sop_guidance_arrow'),undefined)
 tube.geometry.dispose();tube.material.dispose()
})
