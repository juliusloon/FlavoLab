import test from 'node:test'
import assert from 'node:assert/strict'
import {buildInspectionSnapshot,advanceProcedure} from '../src/student/inspect.ts'
import {instruction,physical,dispatchPhysical,tickPhysical} from '../src/student/direct.ts'
const ready=source=>advanceProcedure(buildInspectionSnapshot('chem-synthesis',0,{planId:'scheme-2002'}),s=>instruction(s).source===source&&instruction(s).kind==='hold')
test('an unseated flask cannot start heating or arm a delayed success',()=>{
 const s=ready('chem:heat-start'),p=physical(s),cursor=p.cursor;p.locations['chem:flask']='chem:flask-rest'
 assert.equal(dispatchPhysical(s,instruction(s),1000),false);assert.equal(p.busyUntil,0);assert.equal(p.cursor,cursor);assert.equal(s.messageKind,'error')
})
test('a failed end-of-processing thermal interlock remains an error',()=>{
 const s=ready('chem:heat-start'),p=physical(s),cursor=p.cursor;assert(dispatchPhysical(s,instruction(s),1000))
 p.fields['chem:temperature']=0;tickPhysical(s,10000)
 assert.equal(p.cursor,cursor);assert.equal(s.messageKind,'error');assert(!s.message.includes('已完成'))
})
