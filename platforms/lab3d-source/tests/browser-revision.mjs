import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
const errors=[];page.on('pageerror',e=>errors.push(e.message))
try{
  await page.goto('http://127.0.0.1:5177/course-preview/index.html?inspect=1')
  await page.locator('[data-inspect-route]').waitFor()
  for(const [route,plan,title,file] of [
    ['chem-synthesis','position-3','分离糖基化产物','separation'],
    ['R2','zhang-ph-6.5','完成本组反应','uv'],
    ['chem-acid','p25','分析芦丁与异槲皮苷','hplc'],
  ]){
    await page.locator('[data-inspect-route]').selectOption(route)
    await page.locator('[data-inspect-plan]').selectOption(plan)
    const value=await page.locator('[data-inspect-step] option').evaluateAll((elements,title)=>elements.find(e=>e.textContent.includes(title))?.value,title)
    assert(value!==undefined,title)
    await page.locator('[data-inspect-step]').selectOption(value)
    await page.locator('[data-inspect-load]').click()
    assert.match(await page.locator('[data-inspect-message]').innerText(),/独立快照/)
    await page.waitForTimeout(1800)
    const state=await page.evaluate(()=>({route:window.studentLabDebug.getRoute().id,state:window.studentLabDebug.getSnapshot(),d:window.studentLabDebug.getSceneDiagnostics()}))
    assert.equal(state.route,route)
    assert(!state.d.cameraCollision)
    await page.screenshot({path:'/tmp/flavo-revision-'+file+'.png'})
    console.log('PASS snapshot',file)
    if(file==='separation'){
      await page.locator('[data-panel-action=sep-load]').click()
      await page.waitForTimeout(1200)
      for(let action=0;action<2;action++){
        await page.waitForFunction(()=>!window.studentLabDebug.getSceneDiagnostics().moving)
        const before=await page.evaluate(()=>window.studentLabDebug.getInstruction())
        const point=await page.evaluate(source=>window.studentLabDebug.getSceneDiagnostics().parts.find(p=>p.id===source&&p.visible),before.source)
        assert(point,before.source)
        await page.mouse.move(point.x,point.y);await page.mouse.down()
        if(before.kind==='hold')await page.waitForTimeout(450)
        await page.mouse.up()
        await page.waitForTimeout(before.kind==='hold'?3000:600)
        const after=await page.evaluate(()=>window.studentLabDebug.getInstruction())
        assert.notEqual(after.text,before.text,'physical action stalled '+before.source)
      }
      console.log('PASS physical stopper and mixing')
    }
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
