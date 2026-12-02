import test from 'node:test'
import assert from 'node:assert/strict'
import {buildInspectionSnapshot,advanceProcedure} from '../src/student/inspect.ts'
import {currentRoute,currentStep} from '../src/student/session.ts'
import {physical,instruction,dispatchPhysical} from '../src/student/direct.ts'
import {migrateWorkflow} from '../src/student/workflowMigration.ts'

test('a legacy detached filter resumes with its full vial still in the receiver without refiltering',()=>{
 const initial=buildInspectionSnapshot('R1',13,{planId:'dose-120'})
 const s=advanceProcedure(initial,d=>currentStep(d).id==='r1-filter'&&d.actionIndex===1&&physical(d).cursor===7)
 const p=physical(s),id='sample:R1-30min'
 // Saved v11 order had discarded the filter before returning the capped vial.
 s.workflowVersion=11;p.cursor=8;p.locations['filter:membrane:'+id]='filter-waste';p.locations['vial:'+id]='filter:receiver'
 p.events.push({step:'r1-filter',kind:'drop',source:'filter:membrane:'+id,target:'filter-waste'})
 const volumes=structuredClone(p.volumes),history=structuredClone(p.events)
 migrateWorkflow(s)
 assert.equal(s.workflowVersion,14);assert.equal(instruction(s).source,'vial:'+id)
 assert.equal(instruction(s).target,'vial-rack:vial:'+id)
 assert.deepEqual(p.volumes,volumes);assert.deepEqual(p.events,history)
 const w=instruction(s);assert(dispatchPhysical(s,w));assert.notEqual(currentStep(s).id,'r1-filter')
 assert.deepEqual(p.volumes,volumes)
})
