import assert from 'node:assert/strict'
import {withBrowser} from './browserHarness.mjs'
await withBrowser('D3-two-modes',async a=>{
 await a.begin()
 if(await a.evaluate('JSON.stringify(!document.querySelector(".teaching-tour").hidden)'))await a.click('.teaching-tour button:last-of-type')
 assert.equal(await a.evaluate('JSON.stringify(document.querySelector("[data-operation-mode=manual]").getAttribute("aria-pressed"))'),'true')
 const initial=await a.snapshot()
 await a.click('[data-operation-mode="auto"]');assert.deepEqual(await a.snapshot(),initial)
 async function finished(){for(let i=0;i<100;i++){if(await a.evaluate('JSON.stringify(!document.querySelector("[data-auto-stop]"))'))return;await a.delay(70)}assert.fail('action did not finish')}
 await a.click('[data-action-speed="2"]');await a.click('[data-auto-run]');await finished()
 let actual=await a.snapshot(),run=actual.runs.findLast(r=>r.dataKind==='teaching_fixture')
 assert.equal(actual.containers.find(c=>c.runId===run.id).nominalVolumeUl.value,10)
 assert.equal(actual.operationHistory.filter(o=>o.action.runId===run.id&&o.action.type==='ledger.add').length,1)
 const beforeDemo=await a.snapshot();await a.click('[data-action-demo]')
 assert.equal(await a.evaluate('JSON.stringify(!document.querySelector(".action-demo-badge").hidden)'),true)
 assert.equal(await a.evaluate('JSON.stringify(document.querySelectorAll("[data-guide-action]:not(:disabled)").length)'),0)
 await finished();assert.deepEqual(await a.snapshot(),beforeDemo)
 await a.click('[data-action-demo]');await a.click('[data-auto-stop]');assert.deepEqual(await a.snapshot(),beforeDemo)
 // Stop after aspiration. Only the pending proof remains; stock/container are untouched.
 await a.click('[data-action-speed="1"]');await a.click('[data-auto-run]')
 let pending=false
 for(let i=0;i<150;i++){
  pending=await a.evaluate('JSON.stringify(/待排液/.test(document.querySelector(".guide-state-line").textContent))')
  if(pending)break;await a.delay(20)
 }
 assert.equal(pending,true);await a.click('[data-auto-stop]')
 const stopped=await a.snapshot();assert.deepEqual(stopped.containers,beforeDemo.containers);assert.deepEqual(stopped.reagentLots,beforeDemo.reagentLots)
 await a.click('[data-auto-run]');await finished();actual=await a.snapshot()
 assert.equal(actual.containers.find(c=>c.runId===run.id).nominalVolumeUl.value,20)
 assert.equal(actual.operationHistory.filter(o=>o.action.runId===run.id&&o.action.type==='ledger.add').length,2)
 // Native double click cannot start two concurrent queues.
 await a.evaluate('JSON.stringify((document.querySelector("[data-auto-run]").click(),document.querySelector("[data-auto-run]")?.click(),true))')
 await finished();actual=await a.snapshot()
 assert.equal(actual.operationHistory.filter(o=>o.action.runId===run.id&&o.action.type==='ledger.add').length,3)
 // Route changes cancel the old queue, then a separate R2/R3 draft uses its own known plan.
 for(const mode of ['R2_hydrolysis','R3_shake_flask','R3_fermenter']){
  if(mode==='R3_fermenter')await a.click('[data-mode="R3_fermenter"]')
  await a.click('#session-bar [data-open="intro"]');await a.click('[data-guide-route="'+mode+'"]');await a.click('[data-command="begin-practice"]')
  await a.click('[data-auto-run]');await finished();const s=await a.snapshot(),r=s.runs.at(-1)
  assert.equal(r.routeMode,mode);assert.ok(s.containers.find(c=>c.runId===r.id).nominalVolumeUl.value>0)
  if(mode==='R2_hydrolysis'){assert.equal(await a.evaluate('JSON.stringify(document.querySelector("[data-auto-run]").disabled)'),true);assert.match(await a.evaluate('JSON.stringify(document.querySelector("[data-guide-task]").textContent)'),/确认.*方案/)}
 }
 assert.equal((await a.snapshot()).analysisResults.length,0)
 console.log(JSON.stringify({defaultManual:true,autoLedgerAccepted:true,demoZeroStateChanges:true,stoppedPendingResume:true,duplicateLocked:true,R2ManualScheme:true,allRouteTransfers:true,noFakeAnalysis:true,noGpuVerified:true}))
})
