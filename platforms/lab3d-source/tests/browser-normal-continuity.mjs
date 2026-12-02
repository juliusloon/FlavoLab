
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {chromium} from 'playwright'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
if(process.env.FGL_STAGED){const {stageBrowser}=await import('./staged-browser.mjs');stageBrowser(browser)}
try{
 const page=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'})
 const errors=[];page.on('pageerror',error=>errors.push(error.message))
 await page.goto('http://127.0.0.1:5177/design.html?task=r2-dose')
 for(const id of ['dose-12','dose-120','dose-240'])await page.locator('input[value="'+id+'"]').check()
 await page.locator('[name=representative]').selectOption('dose-12')
 await page.getByRole('button',{name:'开始实验',exact:true}).click()
 await page.frameLocator('iframe').locator('canvas').waitFor()
 const frame=page.frames().at(-1)
 await frame.waitForFunction(()=>window.studentLabDebug?.getSnapshot().started)
 await frame.evaluate(()=>{
  window.driveCourse=async stop=>{
   const set=(el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))}
   for(let i=0;i<1000;i++){
    const d=window.studentLabDebug,s=d.getSnapshot(),w=d.getInstruction(),step=d.getRoute().steps[s.stepIndex],scene=d.getSceneDiagnostics()
    if(s.messageKind==='error')throw Error(s.message)
    if(stop==='pending'&&document.querySelector('[data-panel-action=course-peers]'))return
    if(stop==='analysis'&&document.querySelector('[data-panel-action=begin-course-analysis]'))return
    if(scene.animating||s.physical?.busyUntil){await new Promise(resolve=>setTimeout(resolve,180));document.querySelector('[data-playback=skip]')?.click();continue}
    const batch=document.querySelector('[data-panel-action=course-peers],[data-panel-action=prepare-course-samples]')
    if(batch){batch.click();await new Promise(resolve=>setTimeout(resolve,50));continue}
    if(w.kind==='adjust'&&step.kind==='transfer'){
     set(document.querySelector('[data-number-value]'),String(step.expectedUl/(step.tool==='P5'||step.tool==='P10'?1000:1)))
     document.querySelector('[data-panel-action=confirm-number]').click()
    }else if(w.kind==='panel'){
     const button=[...document.querySelectorAll('#operation-panel button')].find(button=>button.dataset.panelAction===w.source)
     if(!button)throw Error('missing '+w.source);button.click()
    }else document.querySelector('[data-panel-action=apply-current]')?.click()
    if(i%10===0)await new Promise(resolve=>setTimeout(resolve,5))
   }
   throw Error('did not reach '+stop)
  }
 })
 const initial=await frame.evaluate(()=>window.studentLabDebug.getSceneDiagnostics().comparisonSamples)
 assert.equal(initial.filter(s=>s.role==='reaction').length,3)
 assert.ok(initial.every(s=>s.visible))
 await frame.evaluate(()=>window.driveCourse('pending'))
 const before=await frame.evaluate(()=>({scene:window.studentLabDebug.getSceneDiagnostics(),course:window.studentLabDebug.getCourse()}))
 assert.equal(before.scene.comparisonSamples.length,initial.length)
 assert.deepEqual(before.scene.comparisonSamples.map(s=>s.created),initial.map(s=>s.created))
 // Observe a full ordinary-motion bulk aliquoting, without clicking skip.
 await page.emulateMedia({reducedMotion:'no-preference'})
 await frame.locator('[data-panel-action=course-peers]').click()
 await frame.waitForFunction(()=>!!window.studentLabDebug.getSceneDiagnostics().coursePlayback)
 await page.waitForTimeout(1100)
 const during=await frame.evaluate(()=>window.studentLabDebug.getSceneDiagnostics())
 assert.ok(during.coursePlayback)
 assert.equal(during.comparisonSamples.length,initial.length)
 assert.ok(during.comparisonSamples.every(s=>s.visible),'every selected sample remains visible during aliquoting')
 await page.screenshot({path:'/tmp/flavo-course-continuity-batch.png'})
 await fs.writeFile('/tmp/flavo-course-continuity-batch.json',JSON.stringify(during,null,2))
 await frame.waitForFunction(()=>!window.studentLabDebug.getSceneDiagnostics().coursePlayback,{},{timeout:10000})
 const after=await frame.evaluate(()=>({scene:window.studentLabDebug.getSceneDiagnostics(),course:window.studentLabDebug.getCourse()}))
 assert.deepEqual(after.scene.comparisonSamples.map(s=>s.created),initial.map(s=>s.created),'no sample model recreated after bulk aliquoting')
 assert.ok(after.scene.comparisonSamples.every(s=>s.visible))
 assert.ok(after.course.groups.every(g=>g.session.stepIndex===after.course.groups[0].session.stepIndex))
 // Continue to sample preparation. Keep aliases and group identities during HPLC aggregation.
 await page.emulateMedia({reducedMotion:'reduce'})
 await frame.evaluate(()=>window.driveCourse('analysis'))
 const prepared=await frame.evaluate(()=>window.studentLabDebug.getSceneDiagnostics().comparisonSamples)
 assert.ok(prepared.every(s=>s.visible))
 assert.equal(prepared.filter(s=>s.role==='vial'&&s.volume>0).length,3)
 await frame.locator('[data-panel-action=begin-course-analysis]').click()
 const queued=await frame.evaluate(()=>({scene:window.studentLabDebug.getSceneDiagnostics(),state:window.studentLabDebug.getSnapshot()}))
 assert.deepEqual(queued.scene.comparisonSamples.map(s=>s.created),initial.map(s=>s.created))
 for(const old of prepared.filter(s=>s.role==='vial')){
  const next=queued.scene.comparisonSamples.find(s=>s.id===old.id)
  assert.deepEqual(next.position,old.position,'vial must stay in place when the queue is created')
 }
 assert.equal(queued.state.analysisSamples.length,3)
 assert.deepEqual(errors,[])
 console.log('PASS three R2 groups: persistent vessels, full batch playback, independent volumes, sample-to-vial continuity and queue aliases')
 await page.close()
 // The one-reaction/two-time-point task has no redundant single-group or metric choices.
 const time=await browser.newPage()
 await time.goto('http://127.0.0.1:5177/design.html?task=r3-time')
 assert.equal(await time.locator('[name=group],[name=metric],[name=representative]').count(),0)
 assert.ok(await time.getByRole('button',{name:'开始实验',exact:true}).isEnabled())
 assert.equal(await time.getByText(/比较时间、底物或相对酶活/).count(),0)
 console.log('PASS R3 time task: specific purpose and one continuous reaction')
 await time.goto('http://127.0.0.1:5177/design.html?task=r3-zhang-ph')
 assert.equal(await time.locator('img[src$="pnprha.svg"]').count(),1)
 console.log('PASS R3 pH task: actual chromogenic substrate shown')
}finally{await browser.close()}
