import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base=process.env.FGL_COURSE_URL||'http://127.0.0.1:5177/course-preview/'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const groups=[
  ['r2-donor',3,'udp-025-with-gmsus'],
  ['r2-donor',1,'udp-glc-125-with-gmsus'],
  ['r1-a-standard',1,'position-3'],
  ['r1-b-acids',15,'p25'],
  ['r2-extension-strain-pair',2,'strain-BS400G'],
  ['r3-time',1,'rutin-time'],
]
try{
  for(const [task,count,choice] of groups.filter(([task])=>!process.env.FGL_TASKS||process.env.FGL_TASKS.split(',').includes(task))){
    const page=await browser.newPage({viewport:{width:1024,height:720},reducedMotion:'reduce'})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto(base+'design.html?task='+task)
    const boxes=page.locator('input[name=group]')
    if(count===1)await page.locator('input[value="'+choice+'"]').check()
    else {
      const ids=await boxes.evaluateAll(elements=>elements.map(e=>e.value))
      for(const id of ids.slice(0,count))await page.locator('input[value="'+id+'"]').check()
    }
    await page.locator('select[name=representative]').selectOption(choice)
    await page.getByRole('button',{name:'开始实验',exact:true}).click()
    console.log('RUN',task,count)
    const frame=page.frameLocator('iframe')
    await frame.locator('canvas').waitFor()
    const f=page.frames().at(-1)
    await f.waitForFunction(()=>window.studentLabDebug?.getSnapshot().started)
    if(task==='r2-donor'){
      await frame.locator('[data-panel-action=course-prep]').click()
      assert.equal(await f.evaluate(()=>window.studentLabDebug.getRoute().steps[window.studentLabDebug.getSnapshot().stepIndex].id),'r1-udp')
      await frame.locator('[data-principle]').click()
      await frame.locator('.molecular-gallery img').first().evaluate(img=>img.decode())
      await frame.getByRole('button',{name:'返回实验台'}).click()
      await page.reload()
      await page.frameLocator('iframe').locator('canvas').waitFor()
      await page.frameLocator('iframe').getByRole('heading',{name:/加入 UDP/}).waitFor()
    }
    for(let step=0;step<540;step++){
      if(page.url().includes('results.html'))break
      const current=page.frames().at(-1)
      if(process.env.FGL_TRACE&&step%12===0)console.log('STEP',task,step)
      const state=await current.evaluate(()=>{
        const debug=window.studentLabDebug, snap=debug.getSnapshot(), want=debug.getInstruction()
        const route=debug.getRoute(), step=route.steps[snap.stepIndex]
        return {want,step,pending:!!snap.physical?.busyUntil,action:document.querySelector('#operation-panel [data-panel-action]')?.dataset.panelAction}
      })
      if(state.pending){await frame.locator('[data-playback=skip]').evaluate(button=>button.click());continue}
      if(state.action==='complete-course'){
        await frame.locator('[data-panel-action=complete-course]').evaluate(button=>button.click())
        await page.waitForURL('**/results.html?run=*',{timeout:15000})
        break
      }
      const repeat=frame.locator('[data-panel-action=procedure],[data-panel-action=batch],[data-panel-action=course-prep]')
      if(await repeat.count()){
        await repeat.first().evaluate(button=>button.click())
      }else if(state.want.kind==='adjust'&&state.step.kind==='transfer'){
        const unit=state.step.tool==='P5'||state.step.tool==='P10'?1000:1
        await frame.locator('[data-number-value]').fill(String(state.step.expectedUl/unit))
        await frame.locator('[data-panel-action=confirm-number]').evaluate(button=>button.click())
      }else if(state.want.source==='a-prediction'){
        await frame.locator('[data-setting=prediction]').selectOption('尚不能判断')
        await frame.locator('[data-panel-action=a-prediction]').evaluate(button=>button.click())
      }else if(state.want.source==='a-identity'){
        await frame.locator('[data-setting=position]').selectOption('3-O')
        await frame.locator('[data-setting=anomer]').selectOption('β')
        await frame.locator('[data-setting=ion]').selectOption('487.0848')
        await frame.locator('[data-panel-action=a-identity]').evaluate(button=>button.click())
      }else if(state.want.kind==='panel'){
        await frame.locator('#operation-panel button').filter({hasText:state.want.text}).first().evaluate(button=>button.click())
      }else if(process.env.FGL_PHYSICAL==='1'&&state.want.source==='chem:crystal-dish'){
        const source=state.want.source,target=state.want.target
        await current.waitForFunction(({source,target})=>{
          const d=window.studentLabDebug.getSceneDiagnostics()
          return !d.moving&&d.parts.some(p=>p.id===source&&p.visible)&&d.parts.some(p=>p.id===target&&p.visible)
        },{source,target})
        const points=await current.evaluate(({source,target})=>{
          const d=window.studentLabDebug.getSceneDiagnostics()
          return [d.parts.find(p=>p.id===source),d.dropTarget?.id===target?d.dropTarget:d.parts.find(p=>p.id===target)]
        },{source,target})
        const offset=await page.locator('iframe').boundingBox()
        await page.mouse.move(points[0].x+offset.x,points[0].y+offset.y)
        await page.mouse.down()
        await page.mouse.move(points[1].x+offset.x,points[1].y+offset.y,{steps:8})
        await page.mouse.up()
        assert.equal(await current.evaluate(()=>window.studentLabDebug.getSnapshot().physical.locations['chem:crystal-dish']),'balance:pan')
      }else{
        await frame.locator('[data-panel-action=apply-current]').evaluate(button=>button.click())
      }
    }
    assert.match(page.url(),/results\.html/)
    assert.equal(await page.locator('tbody tr').count(),count)
    await page.locator('[data-evidence]').first().click()
    await page.locator('select[name=choice]').selectOption(choice)
    if(await page.locator('select[name=endpoint]').count())await page.locator('select[name=endpoint]').selectOption('240')
    await page.locator('textarea').fill('依据本轮样品读数选择条件。')
    await page.getByRole('button',{name:'提交结论'}).click()
    await page.getByRole('status').filter({hasText:'本轮结论已保存'}).waitFor()
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('flavoglycolab.course.host.v1.'+new URLSearchParams(location.search).get('run'))))
    assert.equal(saved.result.samples.length,count)
    assert.equal(saved.result.samples.filter(s=>s.operation==='manual').length,1)
    assert.equal(saved.conclusion.choice,choice)
    if(task==='r2-donor'){
      const events=saved.result.batches.flatMap(batch=>batch.events)
      assert(events.some(event=>event.step==='r1-donor-early-sample'))
      assert(events.some(event=>event.step==='r1-donor-final-sample'))
    }
    if(task==='r1-b-acids'){
      assert.deepEqual([...new Set(saved.result.samples.map(s=>s.batchId))].map(id=>saved.result.samples.filter(s=>s.batchId===id).length),[5,5,5])
      assert(saved.result.batches.every(batch=>batch.events.some(event=>event.source==='acid-change-vials')))
    }
    if(task==='r3-time'){
      assert.equal(saved.conclusion.endpoint,'240')
      const figure=page.locator('details').filter({hasText:'标准品和 0、30、90 min 色谱'})
      await figure.locator('summary').click()
      assert(await figure.locator('img').evaluate(img=>img.decode().then(()=>img.naturalWidth>0)))
    }
    if(task==='r1-a-standard'){
      assert.match(saved.result.samples[0].identity,/异槲皮苷/)
      assert.equal(saved.result.batches[0].events.filter(event=>event.source==='chem:column-valve').length,3)
    }
    if(choice==='udp-025-with-gmsus')assert.match(await page.locator('#next-task').innerText(),/再生酶用量/)
    if(choice==='udp-glc-125-with-gmsus')assert.equal(await page.locator('#next-task').innerText(),'')
    assert.deepEqual(errors,[])
    console.log('PASS',task,count,choice)
    await page.close()
  }
}finally{await browser.close()}
