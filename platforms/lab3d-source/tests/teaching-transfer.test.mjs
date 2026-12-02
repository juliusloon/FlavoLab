import test from 'node:test'
import assert from 'node:assert/strict'
import {createRouteSession,currentStep} from '../src/student/session.ts'
import {physical,dispatchPhysical,teachingTransfer,canTeachingTransfer} from '../src/student/direct.ts'
test('teaching handoff records a single exact transfer, without presenting it as manual',()=>{
 const s=createRouteSession('R1')
 dispatchPhysical(s,{kind:'tap',source:'notebook'})
 assert.equal(canTeachingTransfer(s),true)
 assert.equal(teachingTransfer(s),true)
 assert.equal(currentStep(s).id,'r1-quercetin')
 assert.equal(physical(s).volumes.reaction,10)
 assert.equal(physical(s).transfers[0].volume,10)
 assert.ok(s.log.some(entry=>/教学交接/.test(entry.text)))
})
test('handoff handles repeated transfers exactly once and rejects an active aspiration',()=>{
 const s=createRouteSession('R3')
 dispatchPhysical(s,{kind:'tap',source:'notebook'})
 assert.equal(teachingTransfer(s),true)
 assert.equal(physical(s).volumes.reaction,40000)
 assert.equal(physical(s).transfers.length,4)
 s.aspirated=true
 assert.equal(teachingTransfer(s),false)
 assert.equal(physical(s).volumes.reaction,40000)
})
test('handoff cannot take more reaction liquid than exists',()=>{
 const s=createRouteSession('R1')
 s.started=true
 s.stepIndex=11
 assert.equal(currentStep(s).id,'r1-sample')
 physical(s).volumes.reaction=0
 assert.equal(teachingTransfer(s),false)
 assert.equal(s.sampleCount,0)
 assert.equal(physical(s).volumes.reaction,0)
})
import {labRoutes} from '../src/student/routes.ts'
import {instruction,tickPhysical,currentField} from '../src/student/direct.ts'
for(const route of labRoutes)test(route.id+' completes with teaching transfer handoffs and distinct samples',()=>{
 const s=createRouteSession(route.id)
 let guard=0
 while(!s.complete&&guard++<1500) {
  const step=currentStep(s)
  if(canTeachingTransfer(s)){assert.equal(teachingTransfer(s),true);continue}
  const want=instruction(s),p=physical(s)
  if(want.kind==='adjust') {
   const f=currentField(s)
   const expected=step.kind==='mass'?step.expectedG:f?.expected??({'quench:temperature':100,'quench:duration':30,'centrifuge:rcf':12000,'centrifuge:duration':5}[want.source])
   const current=step.kind==='mass'?Number(s.massText||0):(p.fields[f?.key??want.source]??0)
   assert.equal(dispatchPhysical(s,{kind:'adjust',source:want.source,delta:expected-current},1000),true,want.text)
   assert.equal(dispatchPhysical(s,{kind:'tap',source:want.source},1000),true,want.text)
  }else assert.equal(dispatchPhysical(s,{kind:want.kind,source:want.source,target:want.target},1000),true,want.text+' '+s.message)
  tickPhysical(s,10000)
 }
 assert.ok(s.complete,'stalled '+JSON.stringify(instruction(s)))
 assert.equal(s.sampleCount,route.hplc.results.length)
 assert.equal(physical(s).loaded.length,route.hplc.results.length)
})
