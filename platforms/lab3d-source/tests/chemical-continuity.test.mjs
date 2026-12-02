import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRouteSession,currentStep} from '../src/student/session.ts'
import {advanceProcedure} from '../src/student/inspect.ts'
import {dispatchPhysical,instruction,physical} from '../src/student/direct.ts'
import {taskFor,validatePlan,catalogVersion} from '../src/student/courseCatalog.ts'
import {explorationEntry} from '../src/student/courseWorkflow.ts'

test('protection comparison starts with protection chemistry and records identification before glycosylation',()=>{
 for(const id of ['position-3','position-5','position-7']){
  assert.equal(explorationEntry(taskFor('r1-a-compare'),id),'chem-a-protect')
  const start=Object.assign(createRouteSession('chem-synthesis'),{planId:id})
  const s=advanceProcedure(start,draft=>currentStep(draft).id==='chem-a-setup')
  assert.ok(physical(s).processed['chem:a:identified'])
  const events=physical(s).events
  assert.ok(events.some(event=>event.source==='a-protected-evidence'))
  if(id==='position-7')assert.ok(events.some(event=>event.source==='a-protected3-evidence'))
  assert.equal(physical(s).processed['vial:chem:product'],undefined)
 }
})

test('wrong phase selection cannot silently discard the required organic layer',()=>{
 for(const id of ['position-3','position-5','position-7']){
  const s=advanceProcedure(Object.assign(createRouteSession('chem-synthesis'),{planId:id}),draft=>instruction(draft).source==='sep-keep')
  const expected=id==='position-7'?'lower':'upper'
  s.settingText.phase=expected==='lower'?'upper':'lower'
  const before=physical(s).events.length
  assert.equal(dispatchPhysical(s,{kind:'panel',source:'sep-keep'}),false)
  assert.equal(physical(s).events.length,before)
  assert.equal(physical(s).processed['sep:retained'],undefined)
  s.settingText.phase=expected
  assert.ok(dispatchPhysical(s,{kind:'panel',source:'sep-keep'}))
  assert.ok(physical(s).processed['sep:retained'][0].includes(expected==='lower'?'下层':'上层'))
 }
})

test('supported comparison context survives validation without accepting arbitrary navigation targets',()=>{
 const plan={runId:'example',routeId:'r2',taskId:'r2-standard',mode:'standard',catalogVersion,methodId:'pei-hplc',samplingPlanId:'pei-30min',groups:[{conditionId:'dose-120',sampleId:'B01'}],representativeSampleId:'B01',context:{comparisonId:'glycosylation',parentRunId:'previous'}}
 assert.deepEqual(validatePlan(plan,'example').plan.context,plan.context)
 assert.equal(validatePlan({...plan,context:{comparisonId:'https://untrusted.example'}},'example').plan.context,undefined)
})
