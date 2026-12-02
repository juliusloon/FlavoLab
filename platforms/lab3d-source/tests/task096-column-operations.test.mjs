import test from 'node:test'
import assert from 'node:assert/strict'
import {buildInspectionSnapshot,advanceProcedure} from '../src/student/inspect.ts'
import {physical,instruction,dispatchPhysical} from '../src/student/direct.ts'
test('viewing a structure cannot replace column loading, fraction collection and concentration',()=>{
 for(const [index,source] of [[1,'a-protected-evidence'],[6,'a-map-isolate'],[7,'a-map-purify']]){
  const initial=buildInspectionSnapshot('chem-synthesis',index,{planId:'scheme-2002'})
  const ready=advanceProcedure(initial,s=>instruction(s).source===source),p=physical(ready),stage=ready.stepIndex===1?'chem-a-isolate':ready.stepIndex===6?'chem-a-6':'chem-a-9'
  for(const tag of ['planned','poured','selected','evaporator-loaded','ready'])assert(p.processed['column:'+stage+':'+tag],tag)
  delete p.processed['column:'+stage+':ready'];const cursor=p.cursor
  assert.equal(dispatchPhysical(ready,instruction(ready)),false);assert.equal(p.cursor,cursor)
 }
})
