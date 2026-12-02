
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {chromium} from 'playwright'
const cases=[
 ['r1-a-standard',[]],
 ['r1-a-compare',['position-3','position-5','position-7']],
 ['r1-b-standard',[]],
 ['r1-b-acids',['s025','s05','s1','p25','h1','p01','p05','p1','p5','s25','s5','h01','h05','h25','h5']],
 ['r2-standard',[]],
 ['r2-donor',['udp-glc-125-no-gmsus','udp-glc-125-with-gmsus','udp-025-with-gmsus']],
 ['r2-synthase',['synthase-gmsus','synthase-sus3','synthase-acsus']],
 ['r2-ugt',['ugt-7','ugt-70','ugt-350']],
 ['r2-solvent',['dmso-1','dmso-10','dmso-20']],
 ['r2-substrate',['quercetin-0.1','quercetin-1','quercetin-5']],
 ['r2-fed',['fed-16h']],
 ['r2-dose',['dose-12','dose-60','dose-120','dose-180','dose-240']],
 ['r2-buffer',['phosphate-7','phosphate-7.5','tris-8']],
 ['r2-temperature',['temp-25','temp-35','temp-40']],
 ['r2-extension-standard',[]],
 ['r2-extension-feed',['feed-4','feed-6','feed-8','feed-10','feed-12']],
 ['r2-extension-strain-pair',['strain-BS306G','strain-BS400G']],
 ['r2-extension-strains',['strain-BS221G','strain-BS300G','strain-BS301G','strain-BS306G']],
 ['r3-standard',[]],['r3-time',['rutin-time']],
 ['r3-zhang-temp',['zhang-temp-20','zhang-temp-55','zhang-temp-80']],
 ['r3-zhang-ph',['zhang-ph-6','zhang-ph-6.5','zhang-ph-7']],
 ['r3-scope',['scope-rutin','scope-hesperidin','scope-naringin']],
]
if(process.env.FGL_MAX){const catalog=JSON.parse(await fs.readFile('public/course-catalog.json','utf8'));for(const item of cases)if(!item[0].endsWith('standard'))item[1]=catalog.tasks.find(task=>task.id===item[0]).groups.filter(group=>group.id!=='dmso-3').map(group=>group.id)}
const selected=process.env.FGL_TASKS?.split(',')
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
if(process.env.FGL_STAGED){const {stageBrowser}=await import('./staged-browser.mjs');stageBrowser(browser)}
try{
 for(const [task,ids] of cases.filter(([task])=>!selected||selected.includes(task))){
  const page=await browser.newPage({viewport:{width:1400,height:900},reducedMotion:'reduce'})
  const errors=[];page.on('pageerror',error=>errors.push(error.message))
  await page.goto((process.env.FGL_BASE??'http://127.0.0.1:5177/course-preview/')+'design.html?task='+task)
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
   const spatial=await frame.evaluate(async()=>{
    window.batchCheckpoints=[];window.spatialChecks=[]
    const click=element=>{if(!element)throw Error('missing action '+JSON.stringify(window.studentLabDebug.getInstruction()));element.click()}
    const change=(element,value)=>{if(!element)throw Error('missing field '+value);element.value=value;element.dispatchEvent(new Event('input',{bubbles:true}));element.dispatchEvent(new Event('change',{bubbles:true}))}
    for(let i=0;i<1800;i++){
     const d=window.studentLabDebug,s=d.getSnapshot(),w=d.getInstruction(),step=d.getRoute().steps[s.stepIndex]
     if(s.messageKind==='error')throw Error(s.message+' / '+JSON.stringify(w))
     if(s.complete){const checks=window.spatialChecks;click(document.querySelector('[data-panel-action=return-course]'));return checks}
     const scene=d.getSceneDiagnostics();if(!s.physical?.busyUntil&&!scene.animating&&(scene.vesselClearance?.length||scene.toolRoofCollision||scene.toolDoorCollision)){const finding={step:step.id,action:w.source,overlaps:scene.vesselClearance,roof:scene.toolRoofCollision,door:scene.toolDoorCollision};if(!window.spatialChecks.some(x=>JSON.stringify(x)===JSON.stringify(finding)))window.spatialChecks.push(finding)}
     if(s.physical?.busyUntil||scene.animating){await new Promise(resolve=>setTimeout(resolve,180));click(document.querySelector('[data-playback=skip]'));continue}
     const queue=document.querySelector('[data-panel-action=prepare-course-samples],[data-panel-action=begin-course-analysis]')
     if(queue){click(queue);continue}
     const peer=document.querySelector('[data-panel-action=course-peers]')
     if(peer){click(peer);continue}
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
     if(complete){click(complete);if(window.studentLabDebug.getCourse()?.groups.every(g=>g.session.complete))return window.spatialChecks;continue}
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
   await fs.writeFile('/tmp/flavo-spatial-'+task+'.json',JSON.stringify(spatial??[],null,2));console.log('PASS',task,ids.length||1,'SPATIAL_FINDINGS',spatial?.length??0)
   if(task==='r3-standard'&&process.env.FGL_REUSE){
    const original=await page.evaluate(()=>{const run=new URLSearchParams(location.search).get('run');return {run,record:JSON.parse(localStorage.getItem('flavoglycolab.course.host.v1.'+run)),count:Object.keys(localStorage).filter(key=>key.startsWith('flavoglycolab.course.host.v1.')).length}})
    await page.goto('http://127.0.0.1:5177/design.html?task=r3-time')
    await page.locator('.reuse-record a').click()
    await page.waitForURL('**&analysis=time')
    await page.locator('[data-evidence]').first().click()
    await page.locator('[name=endpoint]').selectOption('240')
    await page.locator('textarea').fill('延长反应可提高产物浓度；结合产物增量与额外等待时间选择终点。')
    await page.getByRole('button',{name:'提交结论',exact:true}).click()
    const saved=await page.evaluate(run=>JSON.parse(localStorage.getItem('flavoglycolab.course.host.v1.'+run)),original.run)
    assert.equal(saved.plan.mode,'standard');assert.equal(saved.analyses.time.endpoint,'240')
    assert.deepEqual(saved.conclusion,original.record.conclusion)
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('flavoglycolab.course.host.v1.')).length),original.count)
    console.log('PASS existing R3 results reused without creating a new run or overwriting the standard conclusion')
   }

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
