import test from 'node:test'
import assert from 'node:assert/strict'
import {createRouteSession,currentStep} from '../src/student/session.ts'
import {instruction,dispatchPhysical,tickPhysical,physical} from '../src/student/direct.ts'
for(const [id,volume]of [['p1',500],['p25',1250],['p5',2500]])test(id+' acid difference is a manual transfer with conserved volume',()=>{
 const s=createRouteSession('chem-acid');s.caseIds=[id]
 for(let count=0;count<100&&!s.complete;count++){
  const step=currentStep(s),w=instruction(s)
  if(step.id==='chem-b-prime'){
   assert.equal(step.kind,'transfer');assert.equal(step.expectedUl,volume)
   if(s.cycleDispensed){assert.equal(physical(s).volumes['chem:tube:'+id],1000+volume);return}
  }
  if(w.kind==='adjust')s.volumeText=String(step.expectedUl/(['P5','P10'].includes(step.tool)?1000:1))
  assert(dispatchPhysical(s,{kind:w.kind==='adjust'?'tap':w.kind,source:w.source,target:w.target},1000),s.message)
  tickPhysical(s,10000)
 }
 assert.fail('acid did not reach a manually dispensed state')
})
