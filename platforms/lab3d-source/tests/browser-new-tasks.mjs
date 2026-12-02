import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 for(const [task,ids,representative] of [
  ['r2-dose',['dose-12','dose-60','dose-120','dose-180','dose-240'],'dose-12'],
  ['r2-synthase',['synthase-gmsus','synthase-sus3','synthase-acsus'],'synthase-gmsus'],
  ['r2-fed',['fed-16h'],'fed-16h'],
  ['r3-zhang-ph',['zhang-ph-6','zhang-ph-6.5'],'zhang-ph-6.5'],
 ]){
  const page=await browser.newPage({viewport:{width:1100,height:780},reducedMotion:'reduce'})
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.goto('http://127.0.0.1:5177/course-preview/design.html?task='+task)
  for(const id of ids)await page.locator('input[value="'+id+'"]').check()
  await page.locator('select[name=representative]').selectOption(representative)
  await page.getByRole('button',{name:'开始实验',exact:true}).click()
  await page.frameLocator('iframe').locator('canvas').waitFor()
  const frame=page.frames().at(-1)
  await frame.waitForFunction(()=>window.studentLabDebug?.getSnapshot().started)
  if(task==='r2-dose')assert.equal(await frame.evaluate(()=>window.studentLabDebug.getRoute().steps[window.studentLabDebug.getSnapshot().stepIndex].id),'r1-sus')
  console.log('START',task)
  await frame.evaluate(async()=>{
   const click=element=>{if(!element)throw Error('missing action');element.click()}
   const change=(element,value)=>{element.value=value;element.dispatchEvent(new Event('input',{bubbles:true}));element.dispatchEvent(new Event('change',{bubbles:true}))}
   for(let i=0;i<1000;i++){
    const d=window.studentLabDebug,s=d.getSnapshot(),w=d.getInstruction(),step=d.getRoute().steps[s.stepIndex]
    if(s.physical?.busyUntil||d.getSceneDiagnostics().animating){await new Promise(resolve=>setTimeout(resolve,180));click(document.querySelector('[data-playback=skip]'));continue}
    const peer=document.querySelector('[data-panel-action=course-peers]')
    if(peer){click(peer);continue}
    const complete=document.querySelector('[data-panel-action=complete-course]')
    if(complete){click(complete);return}
    const repeat=document.querySelector('[data-panel-action=course-prep],[data-panel-action=procedure],[data-panel-action=batch]')
    if(repeat){click(repeat);continue}
    if(w.kind==='adjust'&&step.kind==='transfer'){
      change(document.querySelector('[data-number-value]'),String(step.expectedUl/(step.tool==='P5'||step.tool==='P10'?1000:1)))
      click(document.querySelector('[data-panel-action=confirm-number]'))
    }else if(w.kind==='panel'){
      click([...document.querySelectorAll('#operation-panel button')].find(b=>b.textContent===w.text))
    }else click(document.querySelector('[data-panel-action=apply-current]'))
    if(i%12===0)await new Promise(resolve=>setTimeout(resolve,10))
   }
   throw Error('workflow did not terminate '+JSON.stringify({instruction:window.studentLabDebug.getInstruction(),state:window.studentLabDebug.getSnapshot().stepIndex,scene:window.studentLabDebug.getSceneDiagnostics().animating}))
  })
  await page.waitForURL('**/results.html?run=*')
  assert.equal(await page.locator('tbody tr').count(),ids.length)
  assert.deepEqual(errors,[])
  console.log('PASS',task,ids.length)
  await page.close()
 }
}finally{await browser.close()}
