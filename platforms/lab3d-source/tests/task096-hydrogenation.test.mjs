import test from 'node:test'
import assert from 'node:assert/strict'
import {buildInspectionSnapshot,advanceProcedure} from '../src/student/inspect.ts'
import {physical,instruction,dispatchPhysical,tickPhysical} from '../src/student/direct.ts'
const start=()=>buildInspectionSnapshot('chem-synthesis',7,{planId:'scheme-2002'})
const until=source=>advanceProcedure(start(),s=>instruction(s).source===source)
test('hydrogen is isolated until the sealed, inert-purged wet-catalyst vessel is ready',()=>{
 const ready=until('chem:h2:hydrogen'),p=physical(ready),cursor=p.cursor
 assert(p.processed['h2:inert-purged']);assert(p.processed['h2:wet-catalyst']);assert.equal(p.fields['h2:inert-on'],0)
 p.fields['h2:inert-on']=1
 assert.equal(dispatchPhysical(ready,instruction(ready)),false);assert.equal(p.cursor,cursor);assert.equal(p.fields['h2:hydrogen-on']??0,0)
 p.fields['h2:inert-on']=0;assert(dispatchPhysical(ready,instruction(ready)));assert.equal(p.fields['h2:hydrogen-on'],0);assert.equal(p.fields['h2:hydrogen-connected'],1)
})
test('failed delayed interlock preserves the error and does not claim completion',()=>{
 const s=until('chem:h2:stir'),p=physical(s),cursor=p.cursor,w=instruction(s)
 assert(dispatchPhysical(s,w,1000));delete p.processed['h2:wet-catalyst']
 tickPhysical(s,10000)
 assert.equal(p.cursor,cursor);assert.equal(s.messageKind,'error');assert(!s.message.includes('已完成'));assert.equal(p.fields['h2:stirring']??0,0)
})

test('wet reaction is stirred and purged after catalyst addition before hydrogen is opened',()=>{
 const catalyst=until('chem:h2:catalyst'),p=physical(catalyst)
 assert(p.processed['h2:prime-purged']);assert(!p.processed['h2:inert-purged'])
 const ready=until('chem:h2:hydrogen'),r=physical(ready)
 assert.equal(r.fields['h2:inert-cycles'],3);assert.equal(r.fields['h2:stirring'],1)
 r.fields['h2:stirring']=0;const cursor=r.cursor
 assert.equal(dispatchPhysical(ready,instruction(ready)),false);assert.equal(r.cursor,cursor)
})
