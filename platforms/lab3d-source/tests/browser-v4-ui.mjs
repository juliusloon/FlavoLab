import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const base=process.env.LAB_URL||'http://127.0.0.1:5174/'
const out='handoff/evidence/refinement-v3'
const errors=[]
async function settle(page){await page.waitForFunction(()=>{const d=window.studentLabDebug?.getSceneDiagnostics();return d&&!d.moving&&!d.animating&&!d.batching},null,{timeout:180000})}
try{
 for(const width of [1440,768,390]){
  const page=await browser.newPage({viewport:{width,height:900}});page.on('pageerror',e=>errors.push(e.message))
  await page.goto(base,{waitUntil:'networkidle'});await settle(page)
  const layout=await page.evaluate(()=>{const p=document.querySelector('#lab-panels').getBoundingClientRect(),g=document.querySelector('#guide').getBoundingClientRect();return {p:p.toJSON(),g:g.toJSON(),scroll:document.documentElement.scrollWidth,w:innerWidth}})
  assert.ok(layout.scroll<=width);assert.ok(layout.p.bottom<layout.g.top||layout.g.bottom<layout.p.top)
  assert.equal(await page.locator('#guide [data-recover]').count(),2)
  for(const id of ['R2','R3','R1']){await page.locator('[data-route="'+id+'"]').click();assert.equal(await page.evaluate(()=>window.studentLabDebug.getRoute().id),id);await settle(page)}
  await page.locator('[data-record]').click();await page.keyboard.press('Escape');await settle(page)
  if(width===1440){
   const p=await page.evaluate(()=>window.studentLabDebug.getSceneDiagnostics().parts.find(x=>x.id==='tool:P20'))
   await page.mouse.click(p.x,p.y);await settle(page)
   await page.locator('[data-number-value]').fill('12');await page.locator('[data-panel-action="confirm-number"]').click()
   assert.equal(await page.locator('[data-number-value]').inputValue(),'12');assert.equal(await page.evaluate(()=>window.studentLabDebug.getSnapshot().messageKind),'error')
   await page.locator('[data-number-value]').fill('10');await page.locator('[data-panel-action="confirm-number"]').click()
   assert.equal(await page.evaluate(()=>window.studentLabDebug.getSnapshot().physical.adjusted),true)
   await page.locator('[data-recover="current"]').click();await settle(page)
   assert.equal(await page.evaluate(()=>window.studentLabDebug.getSnapshot().physical.toolReady),false)
  }
  await page.reload({waitUntil:'networkidle'});await settle(page);assert.equal(await page.evaluate(()=>window.studentLabDebug.getSnapshot().started),true)
  await page.screenshot({path:out+'/layout-'+width+'.png'});await page.close();console.log('PASS layout/persistence',width)
 }
 for(const name of ['R1-aspirate','R1-eject','R3-aspirate']){
  const page=await browser.newPage({viewport:{width:1440,height:900}});page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v4',data),fs.readFileSync(out+'/'+name+'.json','utf8'))
  await page.goto(base,{waitUntil:'networkidle'});await settle(page);await page.keyboard.press('f');await settle(page)
  const d=await page.evaluate(()=>window.studentLabDebug.getSceneDiagnostics())
  assert.ok(d.liquidClipping)
  if(name==='R3-aspirate')assert.equal(d.liquids.find(x=>x.id==='reaction').fraction,.2)
  for(const frame of d.actionFrame){assert.ok(frame.left>=340&&frame.right<=1430&&frame.top>=95&&frame.bottom<=810,name+' clipped '+JSON.stringify(frame))}
  await page.screenshot({path:out+'/'+name+'.png'});await page.close();console.log('PASS action framing',name)
 }
 assert.deepEqual(errors,[]);console.log('PASS EDIT RECOVER FRAME AND RESPONSIVE UI')
}finally{await browser.close()}
