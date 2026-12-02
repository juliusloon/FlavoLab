import {test} from 'node:test'
import assert from 'node:assert/strict'
import {batchAdvance} from '../src/student/courseWorkflow.ts'
import {createRouteSession,currentStep} from '../src/student/session.ts'
import {physical} from '../src/student/direct.ts'
import {routeById} from '../src/student/routes.ts'
import {validatePlan,taskFor,catalogVersion} from '../src/student/courseCatalog.ts'
test('GmSUS comparison uses one stock, changes its addition volume and conserves final volume',()=>{
 for(const dose of [60,120,240]){
  let s=Object.assign(createRouteSession('R1'),{planId:'dose-'+dose})
  s=batchAdvance(s,draft=>currentStep(draft).id==='r1-sus')
  assert.equal(physical(s).volumes.reaction,50)
  assert.equal(physical(s).transfers.some(t=>t.step==='r1-sus'),false)
  s=batchAdvance(s,draft=>currentStep(draft).id==='r1-place')
  const pp=physical(s),enzyme=pp.transfers.find(t=>t.step==='r1-sus'),water=pp.transfers.find(t=>t.step==='r1-water')
  assert.equal(enzyme.volume*2400/100,dose)
  assert.equal(pp.volumes.reaction,100)
  assert.equal(enzyme.volume+water.volume,50)
  assert.equal(routeById('R1',s.planId).steps.find(t=>t.id==='r1-sus').tool,'P20')
 }
})
test('rutin is present before the differing acid addition and the dilution reaches 5 mL',()=>{
 for(const acid of ['p1','p25','p5']){
  let s=Object.assign(createRouteSession('chem-acid'),{caseIds:[acid]})
  s=batchAdvance(s,draft=>currentStep(draft).id==='chem-b-prime')
  assert.equal(physical(s).volumes['chem:tube:'+acid],1000)
  assert.equal(physical(s).events.some(e=>e.source==='acid-prime'),false)
  s=batchAdvance(s,draft=>currentStep(draft).id==='chem-b-load')
  assert.equal(physical(s).volumes['chem:tube:'+acid],5000)
 }
})
test('a comparison keeps its identifier through plan validation while rejecting navigation text',()=>{
 const task=taskFor('r2-standard'),base={runId:'run',routeId:'r2',taskId:task.id,mode:task.mode,catalogVersion,methodId:task.methodId,samplingPlanId:task.samplingPlanId,groups:[{sampleId:'B01',conditionId:task.groups[0].id}],representativeSampleId:'B01'}
 assert.equal(validatePlan({...base,context:{comparisonId:'glycosylation',inquiryId:'comparison-abc'}},'run').plan.context.inquiryId,'comparison-abc')
 assert.equal(validatePlan({...base,context:{comparisonId:'glycosylation',inquiryId:'https://other-site/'}},'run').plan.context.inquiryId,undefined)
})
