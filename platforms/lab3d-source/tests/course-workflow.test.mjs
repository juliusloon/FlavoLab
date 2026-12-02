
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tasks,taskFor,routeIds} from '../src/student/courseCatalog.ts'
import {explorationEntry,batchAdvance,detectionEntry,followPreparation} from '../src/student/courseWorkflow.ts'
import {createRouteSession,currentStep} from '../src/student/session.ts'
import {physical,sampleIds,instruction,canRepeatProcedure,skipRepeatedProcedure} from '../src/student/direct.ts'
import {acidCases} from '../src/student/chemistry.ts'

test('each condition enters its first differing operation and reaches detection without receiving a structure answer',()=>{
 for(const task of tasks.filter(t=>t.mode==='explore')){
  for(const condition of task.groups){
   const s=Object.assign(createRouteSession(routeIds[task.route]),{planId:condition.plan,...(task.route==='r1-b'?{caseIds:[condition.id]}:{})})
   const entry=explorationEntry(task,condition.plan)
   assert.ok(entry,task.id)
   const entered=batchAdvance(s,draft=>currentStep(draft).id===entry)
   assert.equal(currentStep(entered).id,entry)
   const prepared=batchAdvance(entered,draft=>currentStep(draft).id===detectionEntry(draft))
   assert.equal(prepared.complete,false,task.id)
   assert.equal(physical(prepared).processed['vial:chem:product']?.includes('β')??false,false)
  }
 }
})
test('all 15 acid groups share one bath and balanced full-rotor centrifugation',()=>{
 let s=Object.assign(createRouteSession('chem-acid'),{caseIds:acidCases.map(c=>c.id)})
 s=batchAdvance(s,draft=>currentStep(draft).id==='chem-b-filter')
 assert.equal(sampleIds(s).length,15)
 assert.equal(physical(s).events.filter(e=>e.source==='centrifuge:start').length,1)
 const slots=physical(s).events.filter(e=>e.target?.startsWith('centrifuge:slot:')).map(e=>e.target)
 assert.equal(slots.length,16)
 assert.equal(new Set(slots).size,16)
 for(const id of sampleIds(s))assert.ok(physical(s).processed[id].includes('spun'))
})
test('common preparation preserves the selected dose of every tube',()=>{
 const task=taskFor('r2-dose')
 const representative=batchAdvance(Object.assign(createRouteSession('R1'),{planId:'dose-12'}),s=>currentStep(s).id==='r1-place')
 for(const condition of task.groups){
  const peer=batchAdvance(Object.assign(createRouteSession('R1'),{planId:condition.plan}),s=>currentStep(s).id==='r1-sus')
  const next=followPreparation(peer,representative)
  assert.equal(currentStep(next).id,'r1-place')
  assert.equal(next.planId,condition.plan)
  assert.equal(physical(next).volumes.reaction,100)
  assert.ok(physical(next).events.some(e=>e.method==='batch'))
 }
})

test('one click completes repeated rotor loading and stops before the manual lid control',()=>{
 let s=Object.assign(createRouteSession('chem-acid'),{caseIds:acidCases.map(c=>c.id)})
 s=batchAdvance(s,draft=>currentStep(draft).id==='chem-b-spin'&&physical(draft).events.filter(e=>e.step==='chem-b-spin'&&e.target?.startsWith('centrifuge:slot:')).length===1)
 assert.ok(canRepeatProcedure(s))
 assert.ok(skipRepeatedProcedure(s))
 assert.equal(instruction(s).source,'centrifuge:lid')
 assert.equal(physical(s).events.filter(e=>e.step==='chem-b-spin'&&e.target?.startsWith('centrifuge:slot:')).length,16)
 assert.equal(physical(s).events.filter(e=>e.source==='centrifuge:start').length,0)
})
