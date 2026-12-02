import test from 'node:test'
import assert from 'node:assert/strict'
import {routeById} from '../src/student/routes.ts'
import {buildInspectionSnapshot} from '../src/student/inspect.ts'
import {physical} from '../src/student/direct.ts'
test('one percent DMSO keeps its original final composition with a P20-compatible teaching working solution',()=>{
 const route=routeById('R1','dmso-1'),add=route.steps.find(s=>s.id==='r1-dmso-variation'),water=route.steps.find(s=>s.id==='r1-water')
 assert.equal(add.source,'reagent:dmso-half');assert.equal(add.expectedUl,2);assert.equal(water.expectedUl,43)
 const total=route.steps.filter(s=>s.kind==='transfer'&&s.target==='reaction').reduce((n,s)=>n+s.expectedUl*s.repetitions,0)
 assert.equal(total,100);assert.equal(add.expectedUl*.5/total*100,1)
 const mixed=buildInspectionSnapshot('R1',route.steps.findIndex(s=>s.id==='r1-mix'),{planId:'dmso-1'})
 assert.equal(physical(mixed).volumes.reaction,100)
 assert(add.reference.includes('独立教学配制'))
})
