
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {chromium} from 'playwright'
const cases=[
 ['r1-a-standard',[]],['r1-a-compare',['position-3','position-5']],
 ['r1-b-standard',[]],['r1-b-acids',['p1','p25','p5']],
 ['r2-standard',[]],['r2-dose',['dose-60','dose-120','dose-240']],
 ['r2-extension-standard',[]],['r2-extension-feed',['feed-4','feed-8','feed-12']],
 ['r3-standard',[]],
]
const selected=process.env.FGL_TASKS?.split(',')
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
if(process.env.FGL_STAGED){const {stageBrowser}=await import('./staged-browser.mjs');stageBrowser(browser)}
try{
 for(const [task,ids] of cases.filter(([task])=>!selected||selected.includes(task))){
  const page=await browser.newPage({viewport:{width:1400,height:900},reducedMotion:'reduce'})
  const errors=[];page.on('pageerror',error=>errors.push(error.message))
  await page.goto((process.env.FGL_BASE??'http://127.0.0.1:5177/course-preview/')+'design.html?task='+task)
  if(!task.endsWith('standard'))await page.evaluate(async task=>{const c=await fetch('./course-catalog.json').then(r=>r.json()),current=c.tasks.find(t=>t.id===task),standard=c.tasks.find(t=>t.route===current.route&&t.mode==='standard');localStorage.setItem('flavoglycolab.course.host.v1.prerequisite',JSON.stringify({plan:{runId:'prerequisite',routeId:standard.route,taskId:standard.id,mode:'standard',catalogVersion:c.catalogVersion},result:{samples:[]}}))},task)
  if(task.endsWith('standard')){
   assert.equal(await page.locator('input[name=group],select[name=metric],select[name=representative]').count(),0)
   assert.equal(await page.getByText('为什么做这轮实验',{exact:true}).count(),0)
  }else{
   for(const id of ids)if(await page.locator('input[value="'+id+'"]').count())await page.locator('input[value="'+id+'"]').check()
   if(await page.locator('select[name=representative]').count())await page.locator('select[name=representative]').selectOption(ids[0])
  }
  await page.getByRole('button',{name:'开始实验',exact:true}).click()
  await page.frameLocator('iframe').locator('canvas').waitFor()
  const frame=page.frames().at(-1)
  await frame.waitForFunction(()=>window.studentLabDebug?.getSnapshot().started)
  if(process.env.FGL_CAPTURE){
   const captures=new Set()
   await page.exposeFunction('captureBatch',async source=>{
    if(captures.has(source))return false
    captures.add(source)
    const d=await frame.evaluate(()=>window.studentLabDebug.getSceneDiagnostics())
    await page.screenshot({path:'/tmp/flavo-batch-'+task+'-'+source.replaceAll(':','-')+'.png'})
    await fs.writeFile('/tmp/flavo-batch-'+task+'-'+source.replaceAll(':','-')+'.json',JSON.stringify(d,null,2))
    if(source.startsWith('nmr:batch:')){
     const sourcePart=d.parts.find(p=>p.id===source)
     assert.ok(sourcePart?.visible,'NMR sample must be visible to drag')
     assert.ok(d.dropTarget?.visible,'NMR seat must be visible to drag')
     const bounds=await page.locator('iframe').boundingBox()
     const before=await frame.evaluate(()=>window.studentLabDebug.getInstruction().source)
     await page.mouse.move(bounds.x+sourcePart.x,bounds.y+sourcePart.y)
     await page.mouse.down()
     await page.mouse.move(bounds.x+d.dropTarget.x,bounds.y+d.dropTarget.y,{steps:20})
     await page.mouse.up()
     await page.waitForTimeout(250)
     assert.notEqual(await frame.evaluate(()=>window.studentLabDebug.getInstruction().source),before,'NMR drag must advance the operation')
     console.log('PASS mouse drag',task,source)
     return true
    }
    return false
   })
  }
  console.log('START',task,await frame.evaluate(()=>window.studentLabDebug.getRoute().steps[window.studentLabDebug.getSnapshot().stepIndex].id))
  try{
   await frame.evaluate(async()=>{
    window.batchCheckpoints=[]
    const click=element=>{if(!element)throw Error('missing action '+JSON.stringify(window.studentLabDebug.getInstruction()));element.click()}
    const change=(element,value)=>{if(!element)throw Error('missing field '+value);element.value=value;element.dispatchEvent(new Event('input',{bubbles:true}));element.dispatchEvent(new Event('change',{bubbles:true}))}
    for(let i=0;i<1800;i++){
     const d=window.studentLabDebug,s=d.getSnapshot(),w=d.getInstruction(),step=d.getRoute().steps[s.stepIndex]
     if(s.messageKind==='error')throw Error(s.message+' / '+JSON.stringify(w))
     if(s.complete){click(document.querySelector('[data-panel-action=return-course]'));return}
     if(s.physical?.busyUntil||d.getSceneDiagnostics().animating){await new Promise(resolve=>setTimeout(resolve,180));click(document.querySelector('[data-playback=skip]'));continue}
     const queue=document.querySelector('[data-panel-action=prepare-common],[data-panel-action=prepare-course-samples],[data-panel-action=begin-course-analysis]')
     if(queue){click(queue);await new Promise(resolve=>setTimeout(resolve,15));continue}
     const peer=document.querySelector('[data-panel-action=course-peers]')
     if(peer){click(peer);await new Promise(resolve=>setTimeout(resolve,15));continue}
     if(window.captureBatch&&(['nmr:start','hplc:start','centrifuge:start'].includes(w.source)||w.source.startsWith('nmr:batch:'))){
      if(await window.captureBatch(w.source))continue
     }
     if(['nmr:start','hplc:start','centrifuge:start'].includes(w.source)){
       window.batchCheckpoints.push({source:w.source,course:d.getCourse(),scene:d.getSceneDiagnostics()})
       const cp=window.batchCheckpoints.at(-1)
       if(w.source==='nmr:start'&&cp.course?.plan.groups.length>1&&cp.scene.nmrBatch.length!==cp.course.plan.groups.length)throw Error('核磁管数量不对应')
       if(w.source==='hplc:start'&&s.analysisSamples?.length&&s.physical.loaded.length!==s.analysisSamples.length)throw Error('进样队列漏样')
       if(w.source==='centrifuge:start'&&cp.course?.plan.routeId==='r1-b'&&cp.course.plan.groups.length>8&&cp.scene.centrifugeBanks<2)throw Error('离心机容量不足')
     }
     const complete=document.querySelector('[data-panel-action=complete-course]')
     if(complete){click(complete);if(window.studentLabDebug.getCourse()?.groups.every(g=>g.session.complete))return;continue}
     const repeat=document.querySelector('[data-panel-action=course-prep],[data-panel-action=procedure],[data-panel-action=batch]')
     if(repeat){click(repeat);await new Promise(resolve=>setTimeout(resolve,10));continue}
     if(w.kind==='adjust'&&step.kind==='transfer'){
      change(document.querySelector('[data-number-value]'),String(step.expectedUl/(step.tool==='P5'||step.tool==='P10'?1000:1)))
      click(document.querySelector('[data-panel-action=confirm-number]'))
     }else if(w.kind==='panel'){
      if(w.source==='sep-keep')change(document.querySelector('[data-setting=phase]'),s.planId==='position-7'?'lower':'upper')
      if(w.source==='a-prediction')change(document.querySelector('[data-setting=prediction]'),'尚不能判断')
      if(w.source==='a-identity'){
       const state=d.getSnapshot(),position=state.planId==='position-5'?'5-O':state.planId==='position-7'?'7-O':'3-O'
       change(document.querySelector('[data-setting=position]'),position)
       change(document.querySelector('[data-setting=anomer]'),'β')
       change(document.querySelector('[data-setting=ion]'),position==='3-O'?'487.0848':position==='5-O'?'465.1036':'465.1040')
      }
      click([...document.querySelectorAll('#operation-panel button')].find(b=>b.dataset.panelAction===w.source)||[...document.querySelectorAll('#operation-panel button')].find(b=>b.textContent===w.text))
     }else click(document.querySelector('[data-panel-action=apply-current]'))
     if(i%10===0)await new Promise(resolve=>setTimeout(resolve,5))
    }
    throw Error('workflow did not terminate '+JSON.stringify({step:window.studentLabDebug.getSnapshot().stepIndex,instruction:window.studentLabDebug.getInstruction()}))
   })
   await page.waitForURL('**/results.html?run=*',{timeout:15000})
   assert.equal(await page.locator('tbody tr').count(),ids.length||1)
   assert.deepEqual(errors,[])
   console.log('PASS',task,ids.length||1)
  }catch(error){
   console.log('FAIL',task,error.message)
   console.log('ERRORS',errors)
   console.log('STATE',await frame.evaluate(()=>({instruction:window.studentLabDebug?.getInstruction(),session:window.studentLabDebug?.getSnapshot(),course:window.studentLabDebug?.getCourse()})).catch(()=>null))
   await page.screenshot({path:'/tmp/flavo-batch-fail.png'})
   throw error
  }
  await page.close()
 }
}finally{await browser.close()}
