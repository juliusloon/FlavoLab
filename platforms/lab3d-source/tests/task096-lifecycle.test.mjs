import test from 'node:test'
import assert from 'node:assert/strict'
import {routeById,displaySampleId} from '../src/student/routes.ts'

test('selected 2002 chemistry keeps route and step identity across action renders',()=>{
 const first=routeById('chem-synthesis','scheme-2002')
 for(let i=0;i<30;i++){
  const again=routeById('chem-synthesis','scheme-2002')
  assert.strictEqual(again,first)
  assert.strictEqual(again.steps[9],first.steps[9])
 }
 assert.equal(first.doi,'10.1016/S0040-4039(02)01264-9')
 assert(!first.steps.some(s=>s.reference.includes('2011')))
})
test('legacy storage IDs render current route numbers including shared acquisition aliases',()=>{
 for(const [stored,shown] of [
  ['sample:R1-30min','R3-30min'],['vial:sample:R2-60min','R4-60min'],
  ['sample:B01:R1-30min','B01:R3-30min'],['sample:B03:R2-240min','B03:R4-240min'],
  ['sample:R3-48h','拓展-48h']
 ])assert.equal(displaySampleId(stored),shown)
})
