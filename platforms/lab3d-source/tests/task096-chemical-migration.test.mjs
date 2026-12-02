import test from 'node:test'
import assert from 'node:assert/strict'
import {migrateWorkflow} from '../src/student/workflowMigration.ts'
import {buildInspectionSnapshot} from '../src/student/inspect.ts'
import {physical} from '../src/student/direct.ts'
test('an unfinished old chemistry operation retains its original audit and restarts only the affected step',()=>{
 for(const index of [0,2,7]){
  const s=buildInspectionSnapshot('chem-synthesis',index,{planId:'scheme-2002'}),p=physical(s)
  s.workflowVersion=13;p.cursor=1;p.pending={source:'old',kind:'hold',text:'old run',detail:'',focus:[]};p.busyUntil=123456
  const original=structuredClone(p),log=structuredClone(s.log)
  migrateWorkflow(s)
  assert.equal(s.workflowVersion,14);assert.equal(s.stepIndex,index);assert.equal(s.legacyChemicalOperations,true)
  assert.deepEqual(s.legacyOperationAudits[0].physical,original)
  assert.deepEqual(s.log.slice(0,log.length),log)
  assert.equal(p.cursor,0);assert.equal(p.pending,null);assert.equal(p.busyUntil,0)
  assert.equal(p.locations['chem:flask'],'chem:flask-rest')
  const once=JSON.stringify(s);migrateWorkflow(s);assert.equal(JSON.stringify(s),once)
 }
})
test('a completed old chemistry record is preserved and identified as earlier operations',()=>{
 const s=buildInspectionSnapshot('chem-synthesis',7,{planId:'scheme-2002'});s.workflowVersion=13;s.complete=true
 const old=structuredClone(s)
 migrateWorkflow(s)
 assert.equal(s.complete,true);assert.equal(s.legacyChemicalOperations,true)
 assert.deepEqual(s.physical,old.physical);assert.deepEqual(s.log,old.log);assert.equal(s.stepIndex,old.stepIndex)
})

import {restoreCourseSession} from '../src/student/workflowMigration.ts';
test('restoring a current R1 operation never rewinds a partially finished deacetylation or wet workup',()=>{
 const saved=buildInspectionSnapshot('chem-synthesis',7,{planId:'scheme-2002'});
 const p=physical(saved);p.cursor=64;p.processed['feed:chem:feed:meoh']=['already transferred'];p.fields['deac:stirring']=0;
 delete saved.chemicalRevision;
 const before=structuredClone(saved);restoreCourseSession(saved);assert.equal(saved.chemicalRevision,2);
 before.chemicalRevision=2;assert.deepEqual(saved,before);restoreCourseSession(saved);assert.deepEqual(saved,before);
});
test('new R1 sessions already carry the chemistry compatibility marker',()=>{
 const saved=buildInspectionSnapshot('chem-synthesis',0,{planId:'scheme-2002'});assert.equal(saved.chemicalRevision,2);
});
