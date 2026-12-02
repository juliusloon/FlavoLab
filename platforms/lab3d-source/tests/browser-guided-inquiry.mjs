import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {chromium} from 'playwright'
import {stageBrowser} from './staged-browser.mjs'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
if(process.env.FGL_STAGED)stageBrowser(browser)
const base='http://127.0.0.1:5177/'
const page=await browser.newPage({viewport:{width:1500,height:1000},reducedMotion:'reduce'})
const errors=[];page.on('pageerror',e=>errors.push(e.message))
try{
 await page.goto(base+'design.html')
 await page.locator('[data-create-inquiry]').first().waitFor()
 assert.equal(await page.locator('[data-create-inquiry]').count(),2)
 await page.locator('[data-create-inquiry=hydrolysis]').click()
 await page.getByText('两条路线可以任选先后').waitFor()
 const inquiryId=new URL(page.url()).searchParams.get('inquiry')
 await page.locator('[name=prediction]').fill('保留葡萄糖苷键，比较目标产物与进一步水解。')
 await page.getByRole('button',{name:'保存比较重点',exact:true}).click()
 await page.reload();assert.match(await page.locator('[name=prediction]').inputValue(),/葡萄糖苷键/)
 await page.screenshot({path:'/tmp/flavo-guided-comparison.png',fullPage:true})
 const catalog=await page.evaluate(()=>fetch('./course-catalog.json').then(r=>r.json()))
 // Fixtures verify aggregation and persistence, not the laboratory execution.
 await page.evaluate(({catalog,inquiryId})=>{
   for(const [route,readings] of [['r1-b',[{metric:'isoquercitrin',label:'异槲皮苷得率',value:9.6,unit:'%',time:1200}]],['r3',[{metric:'product',label:'异槲皮苷',value:18.25,unit:'mM',time:60},{metric:'product',label:'异槲皮苷',value:19.87,unit:'mM',time:240}]]]){
    const task=catalog.tasks.find(t=>t.route===route&&t.mode==='standard'),runId='fixture-'+route
    const plan={runId,routeId:route,taskId:task.id,mode:'standard',catalogVersion:catalog.catalogVersion,context:{comparisonId:'hydrolysis',inquiryId},groups:[{sampleId:'B01',conditionId:task.groups[0].id}],representativeSampleId:'B01',methodId:task.methodId,samplingPlanId:task.samplingPlanId}
    localStorage.setItem('flavoglycolab.course.host.v1.'+runId,JSON.stringify({plan,result:{samples:[{sampleId:'B01',conditionId:task.groups[0].id,label:task.groups[0].label,readings}]}}))
   }
   const key='flavoglycolab.inquiry.v1.'+inquiryId,x=JSON.parse(localStorage.getItem(key));x.runs=['fixture-r1-b','fixture-r3'];localStorage.setItem(key,JSON.stringify(x))
 },{catalog,inquiryId})
 await page.goto(base+'results.html?inquiry='+inquiryId)
 assert.match(await page.locator('body').innerText(),/9.6 %/);assert.match(await page.locator('body').innerText(),/18.25 mM/)
 await page.locator('[name=choice]').selectOption('conditional');await page.locator('[name=evidence]').selectOption(['fixture-r1-b','fixture-r3'])
 await page.locator('[name=reason]').fill('按目标与等待时间分别推荐；两套配方不同，不能作单因素归因。')
 await page.getByRole('button',{name:'保存比较报告',exact:true}).click();await page.reload()
 assert.equal(await page.locator('[name=choice]').inputValue(),'conditional')
 await page.screenshot({path:'/tmp/flavo-guided-comparison-report.png',fullPage:true})
 console.log('PASS cross-route context, two-run aggregation, units, evidence and report persistence')
 // Seed prerequisite only; the exploration below runs actual physical actions.
 await page.evaluate(({catalog})=>{
  const t=catalog.tasks.find(t=>t.id==='r2-standard');localStorage.setItem('flavoglycolab.course.host.v1.prerequisite',JSON.stringify({plan:{runId:'prerequisite',taskId:t.id,routeId:'r2',mode:'standard',catalogVersion:catalog.catalogVersion},result:{samples:[]}}))
 },{catalog})
 await page.goto(base+'design.html?task=r2-dose')
 assert.deepEqual(await page.locator('[name=group]').evaluateAll(inputs=>inputs.map(x=>x.value)),['dose-60','dose-120','dose-240'])
 assert.deepEqual(await page.locator('[name=task] option').evaluateAll(inputs=>inputs.map(x=>x.value)),['r2-standard','r2-dose'])
 for(const id of ['dose-60','dose-120','dose-240'])await page.locator('input[value='+id+']').check()
 await page.locator('[name=representative]').selectOption('dose-60')
 await page.getByRole('button',{name:'开始实验',exact:true}).click()
 await page.frameLocator('iframe').locator('[data-panel-action=prepare-common]').waitFor()
 const frame=page.frames().at(-1)
 const initial=await frame.evaluate(()=>({course:window.studentLabDebug.getCourse(),scene:window.studentLabDebug.getSceneDiagnostics()}))
 assert.ok(initial.course.commonPreparationPending)
 assert.deepEqual(initial.scene.comparisonSamples.filter(s=>s.role==='reaction').map(s=>s.volume),[0,0,0])
 assert.ok(initial.scene.comparisonSamples.every(s=>s.visible))
 await page.emulateMedia({reducedMotion:'no-preference'})
 await frame.locator('[data-panel-action=prepare-common]').click()
 await frame.waitForFunction(()=>!!window.studentLabDebug.getSceneDiagnostics().coursePlayback)
 await page.waitForTimeout(1100);await page.screenshot({path:'/tmp/flavo-guided-common-additions.png'})
 await frame.waitForFunction(()=>!window.studentLabDebug.getCourse().commonPreparationPending,null,{timeout:15000})
 const prepared=await frame.evaluate(()=>({course:window.studentLabDebug.getCourse(),scene:window.studentLabDebug.getSceneDiagnostics(),step:window.studentLabDebug.getRoute().steps[window.studentLabDebug.getSnapshot().stepIndex].id}))
 assert.equal(prepared.step,'r1-sus')
 assert.deepEqual(prepared.scene.comparisonSamples.filter(s=>s.role==='reaction').map(s=>s.volume),[50,50,50])
 assert.deepEqual(prepared.scene.comparisonSamples.map(s=>s.created),initial.scene.comparisonSamples.map(s=>s.created))
 await page.reload();await page.frameLocator('iframe').locator('canvas').waitFor()
 const restored=page.frames().at(-1);await restored.waitForFunction(()=>window.studentLabDebug?.getCourse()?.commonPreparationPending===false)
 await page.emulateMedia({reducedMotion:'reduce'})
 await restored.evaluate(async()=>{
  const set=(el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))}
  for(let i=0;i<1600;i++){
   const d=window.studentLabDebug,s=d.getSnapshot(),w=d.getInstruction(),step=d.getRoute().steps[s.stepIndex]
   if(s.messageKind==='error')throw Error(s.message)
   if(document.querySelector('[data-panel-action=begin-course-analysis]'))return
   if(d.getSceneDiagnostics().animating||s.physical?.busyUntil){await new Promise(r=>setTimeout(r,100));document.querySelector('[data-playback=skip]')?.click();continue}
   const batch=document.querySelector('[data-panel-action=course-peers],[data-panel-action=prepare-course-samples]')
   if(batch){batch.click();await new Promise(r=>setTimeout(r,15));continue}
   if(w.kind==='adjust'&&step.kind==='transfer'){set(document.querySelector('[data-number-value]'),String(step.expectedUl/(step.tool==='P5'||step.tool==='P10'?1000:1)));document.querySelector('[data-panel-action=confirm-number]').click()}
   else if(w.kind==='panel'){const b=[...document.querySelectorAll('#operation-panel button')].find(b=>b.dataset.panelAction===w.source);if(!b)throw Error('missing '+w.source);b.click()}
   else document.querySelector('[data-panel-action=apply-current]')?.click()
   await new Promise(r=>setTimeout(r,10))
  }
  throw Error('R2 exploration did not reach detection')
 })
 const end=await restored.evaluate(()=>({course:window.studentLabDebug.getCourse(),scene:window.studentLabDebug.getSceneDiagnostics()}))
 for(const group of end.course.groups){const transfers=group.session.physical.transfers;const dose=Number(group.conditionIds[0].split('-')[1]);assert.equal(transfers.find(t=>t.step==='r1-sus').volume,dose/24);assert.equal(transfers.find(t=>t.step==='r1-water').volume,50-dose/24)}
 assert.ok(end.scene.comparisonSamples.filter(s=>s.role==='vial').every(s=>s.volume>0))
 assert.deepEqual(end.scene.comparisonSamples.map(s=>s.created),initial.scene.comparisonSamples.map(s=>s.created))
 assert.deepEqual(errors,[])
 console.log('PASS R2 empty tubes → explicit 50 µL shared additions → manual differing dose → all selected groups prepared and queued')
}finally{await browser.close()}
