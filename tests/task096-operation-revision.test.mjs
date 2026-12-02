import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createPlan,currentStandard,standardFor,validateResult} from '../portal/src/services/courseJourney.js'
import {catalogVersion,validatePlan} from '../platforms/lab3d-source/src/student/courseCatalog.ts'
const catalog=JSON.parse(readFileSync(new URL('../platforms/lab3d-source/public/course-catalog.json',import.meta.url)))
class Storage{data=new Map();get length(){return this.data.size}key(i){return [...this.data.keys()][i]}getItem(k){return this.data.get(k)??null}setItem(k,v){this.data.set(k,v)}}
const plan=()=>createPlan(catalog,'r1-a-map-standard',['scheme-2002'],'scheme-2002',null,new Storage())
const result=p=>({completionId:p.runId+'-complete',routeId:p.routeId,taskId:p.taskId,catalogVersion:p.catalogVersion,operationRevision:p.operationRevision,methodId:p.methodId,samplingPlanId:p.samplingPlanId,
 samples:p.groups.map(g=>({sampleId:g.sampleId,conditionId:g.conditionId,readings:catalog.tasks.find(t=>t.id===p.taskId).groups.find(c=>c.id===g.conditionId).readings.map(r=>({...r,value:1,precision:'reported',source:'仅工程测试夹具；非实验数据'}))}))})
test('new R1 plans and results retain their operation revision through host and bench validation',()=>{
 const p=plan();assert.equal(catalogVersion,'course-5');assert.equal(p.operationRevision,2)
 assert.equal(validatePlan(p,p.runId).plan.operationRevision,2)
 assert.equal(validateResult(p,result(p),catalog).operationRevision,2)
 assert(currentStandard({plan:p,result:result(p)},catalog))
 const missing={...p};delete missing.operationRevision
 assert.throws(()=>validatePlan(missing,p.runId),/实体操作方案/)
 assert.throws(()=>validateResult(p,{...result(p),operationRevision:1},catalog),/不一致/)
})
test('old R1 records remain unchanged and readable without granting completion for new operations',()=>{
 const p={...plan(),catalogVersion:'course-4'};delete p.operationRevision
 const r={plan:p,result:result(p),conclusion:{choice:'原有人工判断'},updatedAt:'2026-11-17'}
 const before=JSON.stringify(r),storage=new Storage();storage.setItem('flavoglycolab.course.host.v1.'+p.runId,before)
 assert.equal(validatePlan(p,p.runId).plan.operationRevision,undefined)
 assert.equal(currentStandard(r,catalog),false);assert.equal(standardFor(catalog,'r1-a',storage),undefined)
 assert.equal(JSON.stringify(r),before);assert.equal(storage.getItem('flavoglycolab.course.host.v1.'+p.runId),before)
})
test('operation revision does not invalidate earlier standards from the other routes',()=>{
 for(const [taskId,route] of [['r1-b-standard','r1-b'],['r2-standard','r2'],['r3-standard','r3'],['r2-extension-standard','r2-extension']]){
  const task=catalog.tasks.find(t=>t.id===taskId),p=createPlan(catalog,taskId,[task.groups[0].id],task.groups[0].id,null,new Storage())
  p.catalogVersion='course-4';const r={plan:p,result:result(p)}
  assert(currentStandard(r,catalog),route)
 }
})
