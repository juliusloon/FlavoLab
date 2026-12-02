import assert from 'node:assert/strict'
import {withBrowser,confirmBrowserPlan} from './browserHarness.mjs'
await withBrowser('batch1-r1-front',async a=>{
 await a.begin()
 if(await a.evaluate('JSON.stringify(!document.querySelector(".teaching-tour").hidden)'))await a.click('.teaching-tour button:last-of-type')
 const runId=(await a.snapshot()).runs.findLast(r=>r.dataKind==='teaching_fixture').id
 await a.evaluate('JSON.stringify((document.querySelector(".guide-equivalent-controls").open=true,true))')
 const beforeTip=await a.snapshot();await a.click('[data-presented-control="pipette-tip"]');assert.deepEqual(await a.snapshot(),beforeTip)
 assert.equal(await a.evaluate('JSON.stringify(!!document.querySelector(".guide-tip-reminder"))'),false)
 const statuses=new Set(),commands=[]
 async function trace(label){const state=await a.evaluate(`(async()=>{const {manipulationState}=await import('/src/lab/interactionProtocol.ts'),s=window.labDebug.getSnapshot(),run=s.runs.find(r=>r.id==='${runId}'),groupId=s.containers.find(c=>c.runId===run.id&&c.groupId===s.groups.find(g=>g.runId===run.id&&g.kind===(document.querySelector('[data-guide-task] .guide-eyebrow').textContent.includes('无酶')?'no_enzyme':'complete')).id).groupId,c=s.containers.find(c=>c.groupId===groupId);return JSON.stringify({phase:run.phase,volume:c.nominalVolumeUl.value,manipulation:manipulationState(s,{runId:run.id,groupId})})})()`);console.log(JSON.stringify({step:label,...state}))}
 for(let i=0;i<110;i++){
  const snapshot=await a.snapshot(),run=snapshot.runs.find(r=>r.id===runId)
  const status=await a.evaluate('JSON.stringify(document.querySelector("[data-device-status]")?.textContent??"")');if(status)statuses.add(status.split(' · ')[0])
  if(run.phase==='running'){await trace('启动反应');break}
  const state=await a.evaluate(`JSON.stringify((()=>{
   const task=document.querySelector('[data-guide-task]'),primary=task.querySelector('[data-guide-action]'),dose=task.querySelector('.guide-dose')?.textContent??'',suggestion=dose.match(/建议本次档位：([\\d,.]+) μL/),ranges=[task.querySelector('[data-volume-input="task"]')].filter(e=>e&&!e.disabled),reference=task.querySelector('[data-presented-control="device-reference"]')
   return{label:primary?.textContent,disabled:primary?.disabled,reason:primary?.title,instruction:task.querySelector('h2')?.textContent,dose,range:suggestion?Number(suggestion[1].replaceAll(',','')):ranges[0]?Number(ranges[0].max):null,chooseRange:/选择.*量程/.test(primary?.textContent??'')&&ranges.length>0,reference:reference&&!reference.disabled}
  })())`)
  if(/制定.*计划|确认.*计划/.test(state.label??'')){await confirmBrowserPlan(a);continue}
  if(state.chooseRange){await a.volume(state.range);continue}
  if(state.disabled&&state.reference){
   await a.evaluate('JSON.stringify((document.querySelector(".guide-equivalent-controls").open=true,true))')
   const before=await a.snapshot();await a.click('[data-presented-control="device-reference"]');assert.deepEqual(await a.snapshot(),before)
   continue
  }
  if(state.disabled)console.log(JSON.stringify({state,commands}))
  assert.equal(state.disabled,false,'首个阻断点（界面可用性/既有守卫预判）：'+JSON.stringify(state))
  commands.push(state.label);await a.click('[data-guide-action]');await trace(state.label)
 }
 const final=await a.snapshot(),run=final.runs.find(r=>r.id===runId)
 assert.equal(run.phase,'running');assert.deepEqual(final.containers.filter(c=>c.runId===runId).map(c=>c.nominalVolumeUl.value),[100,100])
 assert.ok(statuses.has('拟设定'));assert.ok(statuses.has('已设定'))
 assert.match(await a.evaluate('JSON.stringify(document.querySelector("[data-device-status]")?.textContent??"")'),/运行中.*非传感器实测/)
 assert.equal(final.groups.find(g=>g.runId===runId&&g.kind==='no_enzyme').preparation.enzymePresent,false)
 assert.equal(final.rawChromatograms.length,0);assert.equal(final.analysisResults.length,0)
 assert.equal(await a.evaluate('JSON.stringify(document.querySelector("[data-dock-actions]").hidden)'),true)
 assert.equal(await a.evaluate('JSON.stringify(document.querySelectorAll("select,input[type=number]:not([data-volume-input])").length)'),0)
 console.log(JSON.stringify({tipDoesNotCommit:true,twoGroupsTextOnly:true,volumes:[100,100],proposalDoesNotCommit:true,states:[...statuses,'运行中'],operations:commands.length,noFabricatedAnalysis:true,gpuVerified:false}))
})
