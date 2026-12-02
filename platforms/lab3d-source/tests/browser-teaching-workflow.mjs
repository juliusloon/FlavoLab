import assert from 'node:assert/strict'
import {withBrowser,prepareGroup,useReview} from './browserHarness.mjs'
await withBrowser('teaching-required-samples',async a=>{
 await a.begin();if(await a.evaluate('JSON.stringify(!document.querySelector(".teaching-tour").hidden)'))await a.click('.teaching-tour button:last-of-type')
 await prepareGroup(a);await a.select('reaction');await a.click('[data-command="other-group"]');await prepareGroup(a,'R1_standard',true)
 const s=await a.snapshot(),run=s.runs.findLast(r=>r.dataKind==='teaching_fixture'),gid=run.groupIds[0],source=s.containers.find(c=>c.groupId===gid)
 await a.click('[data-open="timeline"]');await a.click('[data-view-plan]')
 await a.evaluate('JSON.stringify((()=>{for(const i of document.querySelectorAll("[name=requiredGroup]"))i.checked=i.value==='+JSON.stringify(gid)+';for(const i of document.querySelectorAll("[data-required-event]"))i.checked=false;document.querySelector("[name=basis]").value="三时点教师任务；每次20μL，不作为文献取样量";return true})())')
 for(let i=1;i<=3;i++){
  const values={type:'sample',target:source.id,minutes:i,order:10+i,volume:20,label:'必需样品 '+i}
  await a.evaluate('JSON.stringify((()=>{const f=document.querySelector("[data-plan-form]"),v='+JSON.stringify(values)+';for(const[k,x]of Object.entries(v))f.elements.namedItem(k).value=String(x);return true})())')
  await a.click('[data-plan-form] button[type=submit]')
 }
 await a.click('[data-plan-save="draft"]');let snap=await a.snapshot()
 assert.equal(snap.operationHistory.findLast(o=>o.action.type==='timeline.plan').action.payload.teachingPlan.status,'draft')
 await a.click('[data-plan-save="confirmed"]');await a.close()
 await useReview(a);await a.select('reaction');await a.click('[data-command="review"]');await a.click('[data-command="start"]')
 await a.click('[data-open="timeline"]');await a.click('[data-control="jump"]')
 await a.click('[data-begin]');await a.click('[data-execute]');await a.close()
 async function assessment(){return a.evaluate('(async()=>{const{assessStep}=await import("/src/teaching/assessment.ts");return JSON.stringify(assessStep(window.labDebug.getSnapshot(),{runId:'+JSON.stringify(run.id)+',groupId:'+JSON.stringify(gid)+'},"sampling"))})()')}
 const first=await assessment();assert.equal(first.requiredEvidenceIds.length,3);assert.equal(first.satisfiedEvidenceIds.length,1);assert.notEqual(first.status,'completed')
 snap=await a.snapshot();assert.equal(snap.containers.find(c=>c.id===source.id).nominalVolumeUl.value,80)
 assert.equal(snap.samples.filter(p=>p.runId===run.id&&p.collectedAtMs!==null).length,1)
 await a.click('[data-open="help"]');await a.close();await a.click('[data-open="timeline"]');await a.close();await a.click('[data-open="help"]');assert.equal(await a.evaluate('JSON.stringify(!!document.querySelector(".hint-mode"))'),true);await a.close()
 await a.click('[data-save]');await a.delay(80);await a.command('browsingContext.reload',{context:a.context,wait:'complete'});await a.delay(1000)
 const restored=await assessment();assert.deepEqual(restored.satisfiedEvidenceIds,first.satisfiedEvidenceIds);assert.notEqual(restored.status,'completed')
 assert.equal((await a.snapshot()).clocks.find(c=>c.runId===run.id).status,'paused')
 assert.equal((await a.snapshot()).rawChromatograms.length,0)
 console.log(JSON.stringify({planFormIsMounted:true,draftAndConfirmationSeparate:true,required:3,collected:1,noFalseCompletion:true,sourceVolume:80,refreshFromFacts:true,gpuVerified:false}))
})
