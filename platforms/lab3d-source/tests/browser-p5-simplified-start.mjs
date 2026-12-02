import assert from 'node:assert/strict'
import {withBrowser,prepareGroup,useReview} from './browserHarness.mjs'
// Simplified start path: students never open the timeline panel; audit
// auto-confirms the recommended teaching plan and Start begins the run.
await withBrowser('p5-simplified-start',async a=>{
 await a.begin()
 if(await a.evaluate('JSON.stringify(!document.querySelector(".teaching-tour")?.hidden)'))await a.click('.teaching-tour button:last-of-type')
 await prepareGroup(a)
 await a.select('reaction')
 await a.click('[data-command="other-group"]')
 await prepareGroup(a,'R1_standard',true)
 await useReview(a)
 await a.select('reaction')
 await a.click('[data-command="review"]')
 await a.click('[data-command="start"]')
 const s=await a.snapshot()
 const run=s.runs.findLast(r=>r.dataKind==='teaching_fixture')
 assert.equal(run.phase,'running','run should start without visiting the timeline panel')
 assert.ok(['running','waiting_action'].includes(s.clocks.find(c=>c.runId===run.id).status),'clock should be live')
 const plan=s.operationHistory.findLast(o=>o.action.runId===run.id&&o.action.type==='timeline.plan')
 assert.equal(plan?.action.payload.teachingPlan?.status,'confirmed','recommended plan should be auto-confirmed')
 assert.ok(plan.action.payload.events.some(e=>e.type==='sample'),'auto plan includes sample events')
})
