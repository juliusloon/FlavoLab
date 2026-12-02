import test from 'node:test'
import assert from 'node:assert/strict'
import * as J from '../portal/src/services/courseJourney.js'
import { tasks,catalogVersion,courseRoutes } from '../platforms/lab3d-source/src/student/courseCatalog.ts'
import { studentInvestigations } from '../platforms/lab3d-source/src/student/courseSelection.ts'
const catalog={tasks,catalogVersion,studentInvestigations}
class Storage{items=new Map;get length(){return this.items.size}key(i){return [...this.items.keys()][i]}getItem(k){return this.items.get(k)||null}setItem(k,v){this.items.set(k,v)}}
function planFor(route,store){const t=tasks.find(t=>t.route===route&&t.mode==='standard'&&Object.hasOwn(studentInvestigations,t.id));return J.createPlan(catalog,t.id,[t.groups[0].id],t.groups[0].id,null,store)}
function resultFor(p){const t=tasks.find(t=>t.id===p.taskId);return {completionId:p.runId+'-complete',routeId:p.routeId,taskId:p.taskId,catalogVersion:p.catalogVersion,methodId:p.methodId,samplingPlanId:p.samplingPlanId,samples:p.groups.map(g=>({...g,readings:structuredClone(t.groups.find(x=>x.id===g.conditionId).readings)}))}}
test('five semantic route identities map to existing 3D public IDs',()=>{assert.equal(J.ROUTES.length,5);for(const r of J.ROUTES)assert(courseRoutes.find(x=>x.id===r.id).label.startsWith(r.code));assert.deepEqual(J.COMPARISONS[0].routes,['r1-a','r2']);assert.deepEqual(J.COMPARISONS[1].routes,['r1-b','r3'])})
for(const route of J.ROUTES)test(route.code+' standard complete result contract and persistence',()=>{
 const store=new Storage,p=planFor(route.id,store),result=resultFor(p)
 assert.equal(J.validateResult(p,result,catalog),result)
 J.writeRun({plan:p,result},store);assert.equal(J.standardFor(catalog,route.id,store).plan.runId,p.runId)
 assert.equal(J.readRun(p.runId,store).result.samples.length,1)
 for(const mutate of [r=>r.routeId='bad',r=>r.methodId='bad',r=>r.samples=[],r=>r.samples[0].conditionId='bad',r=>r.samples[0].readings[0].unit='invalid',r=>r.samples[0].readings[0].time=999999,r=>r.samples[0].readings[0].value=null,r=>r.catalogVersion='old']){
  const invalid=structuredClone(result);mutate(invalid);assert.throws(()=>J.validateResult(p,invalid,catalog))
 }
})
test('inquiry requires same-route standard, valid unique groups and a manual sample',()=>{
 const store=new Storage
 assert.throws(()=>J.createPlan(catalog,'r2-dose',['dose-60','dose-120'],'dose-120',null,store),/标准实验/)
 const p=planFor('r2',store);J.writeRun({plan:p,result:resultFor(p)},store)
 const next=J.createPlan(catalog,'r2-dose',['dose-60','dose-120','dose-240'],'dose-120',null,store)
 assert.equal(next.representativeSampleId,'B02')
 assert.deepEqual(next.groups.map(g=>g.conditionId),['dose-60','dose-120','dose-240'])
 for(const ids of [['dose-12','dose-120'],['dose-120'],['dose-120','dose-120']])assert.throws(()=>J.createPlan(catalog,'r2-dose',ids,'dose-120',null,store))
 assert.throws(()=>J.createPlan(catalog,'r2-dose',['dose-60','dose-120'],'bad',null,store))
 assert.throws(()=>J.createPlan(catalog,'r2-temperature',['temp-35'],'temp-35',null,store),/尚未开放/)
})
test('comparison keeps its own run links and does not require unrelated routes',()=>{
 const store=new Storage,c=J.createComparison('hydrolysis',store),p=planFor('r1-b',store)
 J.writeRun({plan:p,result:resultFor(p)},store);J.attachRun(c.id,p.runId,store);J.attachRun(c.id,p.runId,store)
 assert.deepEqual(J.comparisonById(c.id,store).runIds,[p.runId]);assert.equal(J.readJourney(store).tasks.length,1)
 const t=tasks.find(t=>t.id==='r1-b-standard')
 assert(J.createPlan(catalog,t.id,[t.groups[0].id],t.groups[0].id,c,store).context.inquiryId===c.id)
 assert.throws(()=>J.createPlan(catalog,'r2-standard',['dose-120'],'dose-120',c,store),/不属于/)
 J.updateComparison(c.id,{notes:{conclusion:'有条件的推荐',evidence:[]}},store)
 assert.equal(J.comparisonById(c.id,store).notes.conclusion,'有条件的推荐')
})
test('storage failure is surfaced and corrupt history does not remove valid records',()=>{
 const store=new Storage,p=planFor('r2',store);store.setItem('flavoglycolab.course.host.v1.bad','{')
 J.writeRun({plan:p},store);assert.equal(J.records(store).length,1)
 assert.throws(()=>J.writeRun({plan:p},{setItem(){throw Error('quota')}}),/quota/)
})
test('source figures use only registered local asset directories',()=>{
 assert(J.assetUrl('reference-figures/R1-A-3位.png').startsWith('/lab3d/'))
 for(const x of ['../../private/a.png','https://example.org/a.png','reference-figures/../a.png','molecules/x.svg?onload=bad'])assert.equal(J.assetUrl(x),'')
})

test('route inquiry within a comparison waits for both relevant standards',()=>{
 const store=new Storage,c=J.createComparison('glycosylation',store)
 const p=planFor('r2',store);J.writeRun({plan:p,result:resultFor(p)},store);J.attachRun(c.id,p.runId,store)
 assert.throws(()=>J.createPlan(catalog,'r2-dose',['dose-60','dose-120'],'dose-120',J.comparisonById(c.id,store),store),/两条标准实验/)
 const q=planFor('r1-a',store);J.writeRun({plan:q,result:resultFor(q)},store);J.attachRun(c.id,q.runId,store)
 const next=J.createPlan(catalog,'r2-dose',['dose-60','dose-120'],'dose-120',J.comparisonById(c.id,store),store)
 assert.equal(next.context.inquiryId,c.id)
})
