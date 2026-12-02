import assert from 'node:assert/strict'
import test from 'node:test'
import { nextTask, routeIds, tasks, validatePlan, catalogVersion } from '../src/student/courseCatalog.ts'
import { advanceProcedure } from '../src/student/inspect.ts'
import { createRouteSession } from '../src/student/session.ts'
import { physical } from '../src/student/direct.ts'

test('each course condition is accepted by the corresponding route and can complete',()=>{
  for(const task of tasks)for(const group of task.groups){
    const plan={operationRevision:task.operationRevision,routeId:task.route,taskId:task.id,runId:'test',mode:task.mode,catalogVersion,methodId:task.methodId,
      samplingPlanId:task.samplingPlanId,representativeSampleId:'B01',groups:[{sampleId:'B01',conditionId:group.id}]}
    assert.equal(validatePlan(plan,'test').task,task)
    assert.throws(()=>validatePlan({...plan,methodId:'incorrect-method'},'test'))
    const session=createRouteSession(routeIds[task.route])
    if(task.route==='r1-b')session.caseIds=[group.id]
    else session.planId=group.plan
    const finished=advanceProcedure(session,s=>s.complete)
    assert(finished.complete,task.id+'/'+group.id)
    if(task.id==='r2-donor'){
      assert.equal(finished.sampleCount,2)
      const state=physical(finished)
      assert.equal(state.volumes['vial:sample:供体对照-早期'],100)
      assert.equal(state.volumes['vial:sample:供体对照-终点'],400)
      assert.equal(state.volumes.reaction,0)
    }
  }
})

test('every five-tube acid batch completes both independent methods',()=>{
  const groups=tasks.find(task=>task.id==='r1-b-acids').groups
  for(let i=0;i<groups.length;i+=5){
    const session=createRouteSession('chem-acid')
    session.caseIds=groups.slice(i,i+5).map(group=>group.id)
    const finished=advanceProcedure(session,s=>s.complete)
    for(const id of session.caseIds){
      const history=physical(finished).processed['vial:chem:tube:'+id]
      assert(history.includes('chem-b-lc-glycosides'))
      assert(physical(finished).processed['vial:quercetin:chem:tube:'+id].includes('chem-b-lc-quercetin'))
    }
  }
})

test('only condition-compatible follow-on tasks are offered',()=>{
  assert.equal(nextTask('r2-donor','udp-025-with-gmsus'),'r2-dose')
  assert.equal(nextTask('r2-donor','udp-glc-125-with-gmsus'),undefined)
  assert.equal(nextTask('r2-dose','dose-120'),undefined)
  assert.equal(nextTask('r2-dose','dose-240'),undefined)
})
