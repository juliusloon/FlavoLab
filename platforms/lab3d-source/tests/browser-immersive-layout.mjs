import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
for(const width of [1440,768,390]){
 const page=await browser.newPage({viewport:{width,height:900}})
 await page.goto(process.env.LAB_URL||'http://127.0.0.1:5174/',{waitUntil:'networkidle'})
 await page.waitForFunction(()=>window.studentLabDebug?.getSceneDiagnostics)
 const state=await page.evaluate(()=>{
  const d=window.studentLabDebug.getSceneDiagnostics(),panel=document.querySelector('#lab-panels').getBoundingClientRect(),g=document.querySelector('#guide').getBoundingClientRect()
  return {width:innerWidth,panel:{x:panel.x,y:panel.y,w:panel.width,h:panel.height},guide:{x:g.x,y:g.y,w:g.width,h:g.height},controls:document.querySelectorAll('button:not(#lab-panels button):not(#operation-panel button):not(#record-book button),input,select').length,routeTabs:document.querySelectorAll('#lab-panels [data-route]').length,blender:d.blenderLoaded,ids:d.parts.map(p=>p.id)}
 })
 assert.equal(state.controls,0);assert.equal(state.routeTabs,3);assert.ok(state.blender)
 assert.ok(!state.ids.includes('notebook')&&!state.ids.some(id=>id.startsWith('route:')),'navigation must not remain in 3D')
 assert.ok(!state.ids.includes('clock')&&!state.ids.includes('ph-meter'),'virtual time and pH input must use panels')
 assert.ok(state.ids.includes('glass-tool-rack:P5')&&state.ids.includes('glass-tool-rack:P10'),'graduated pipettes need distinct seats')
 const overlap=!(state.panel.x+state.panel.w<state.guide.x||state.guide.x+state.guide.w<state.panel.x||state.panel.y+state.panel.h<state.guide.y||state.guide.y+state.guide.h<state.panel.y)
 assert.ok(!overlap,'guide overlaps navigation panels')
 for(const route of ['R2','R3','R1']){await page.locator('[data-route="'+route+'"]').click();assert.equal(await page.evaluate(()=>window.studentLabDebug.getRoute().id),route)}
 console.log('LAYOUT',JSON.stringify(state))
 await page.locator('[data-record]').click()
 await page.waitForFunction(()=>window.studentLabDebug.getSnapshot().started)
 assert.equal(await page.locator('#record-book').isVisible(),true)
 await page.keyboard.press('n');assert.equal(await page.locator('#record-book').isVisible(),false)
 await page.keyboard.press('n');assert.equal(await page.locator('#record-book').isVisible(),true)
 await page.keyboard.press('Escape');assert.equal(await page.locator('#record-book').isVisible(),false)
 await page.reload({waitUntil:'networkidle'});assert.equal(await page.evaluate(()=>window.studentLabDebug.getSnapshot().started),true)
 await page.screenshot({path:'/tmp/lab-layout-'+width+'.png'})
 await page.close()
}
await browser.close();console.log('PASS PANELS LAYOUT AND RESTORE')
