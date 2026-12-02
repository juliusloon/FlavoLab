import assert from 'node:assert/strict'
import {withBrowser,prepareGroup,useReview} from './browserHarness.mjs'
await withBrowser('p4-template-plan',async a=>{
 await a.begin()
 if(await a.evaluate('JSON.stringify(!document.querySelector(".teaching-tour")?.hidden)'))await a.click('.teaching-tour button:last-of-type')
 await prepareGroup(a)
 await a.select('reaction')
 await a.click('[data-command="other-group"]')
 await prepareGroup(a,'R1_standard',true)
 await a.click('[data-open="timeline"]')
 await a.click('[data-view-plan]')
 // One-click template confirm: no manual form interaction on the primary path.
 await a.click('[data-plan-template]')
 let s=await a.snapshot()
 const run=s.runs.findLast(r=>r.dataKind==='teaching_fixture')
 const latest=s.operationHistory.findLast(o=>o.action.runId===run.id&&o.action.type==='timeline.plan')
 assert.equal(latest?.action.payload.teachingPlan?.status,'confirmed','template confirm should dispatch a confirmed plan')
 const events=latest.action.payload.events
 for(const gid of run.groupIds){
  const c=s.containers.find(c=>c.runId===run.id&&c.groupId===gid&&!s.parallelSources.some(p=>p.containerId===c.id))
  assert.ok(events.some(e=>e.type==='sample'&&e.targetId===c.id),'every required group gets a sample event')
 }
 assert.ok(events.every(e=>e.type!=='sample'||e.actionSpecification.samplingMode==='serial'),'sample events carry serial mode')
 await a.close()
 await useReview(a)
 await a.select('reaction')
 await a.click('[data-command="review"]')
 await a.click('[data-command="start"]')
 s=await a.snapshot()
 assert.equal(s.runs.find(r=>r.id===run.id).phase,'running','run should start after template-confirmed plan')
 assert.ok(['running','waiting_action'].includes(s.clocks.find(c=>c.runId===run.id).status),'clock should be live')
})
