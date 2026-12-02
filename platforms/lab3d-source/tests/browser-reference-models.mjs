import {chromium} from 'playwright'
import {stageBrowser} from './staged-browser.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
if(process.env.FGL_STAGED)stageBrowser(browser)
const page=await browser.newPage({viewport:{width:1600,height:1000},reducedMotion:'reduce'})
const errors=[];page.on('pageerror',e=>errors.push(e.message))
try{
 await page.goto('http://127.0.0.1:5177/index.html?inspect=1');await page.locator('[data-inspect-load]').waitFor()
 const load=async(route,step)=>{
  await page.locator('[data-inspect-route]').selectOption(route)
  const value=await page.locator('[data-inspect-step] option').evaluateAll((options,id)=>options.find(o=>o.value===id||o.textContent.includes(id))?.value,step)
  assert.ok(value,route+' '+step);await page.locator('[data-inspect-step]').selectOption(value)
  await page.locator('[data-inspect-load]').click();await page.waitForTimeout(500)
  return page.evaluate(()=>window.studentLabDebug.getSceneDiagnostics())
 }
 await load('R2','预温基础反应体系');await page.keyboard.press('f');await page.waitForTimeout(350)
 await page.screenshot({path:'/tmp/flavo-guided-r3-conical-tube.png'})
 let d=await page.evaluate(()=>window.studentLabDebug.getSceneDiagnostics());assert.equal(d.toolRoofCollision,false)
 await load('chem-synthesis','去掉糖上的乙酰基')
 // Stop at a source-backed evaporation operation; the physical procedure itself
 // is exercised in the five standard route tests.
 for(const action of ['a-workup:deacetyl','a-workup:neutralize','a-workup:resin-filter']){
  await page.locator('[data-panel-action="'+action+'"]').click();await page.waitForTimeout(80)
 }
 await page.waitForFunction(()=>window.studentLabDebug.getSceneDiagnostics().chemical.workup.visible,null,{timeout:10000})
 await page.waitForTimeout(600)
 await page.screenshot({path:'/tmp/flavo-guided-chemical-workup.png'})
 d=await page.evaluate(()=>window.studentLabDebug.getSceneDiagnostics());await fs.writeFile('/tmp/flavo-guided-models.json',JSON.stringify(d,null,2))
 assert.ok(d.chemical.workup.visible);assert.deepEqual(errors,[])
 console.log('PASS reference-based reaction tube, chemical filtration/evaporation model and no browser errors')
}finally{await browser.close()}
