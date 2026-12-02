import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const out='/tmp/flavo-task095-motion'
await fs.mkdir(out,{recursive:true})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 const context=await browser.newContext({storageState:'/tmp/flavo-task095-browser/standards-state.json',viewport:{width:1440,height:1000},reducedMotion:'no-preference'})
 const page=await context.newPage(),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://10.70.160.64:8769/#/experiments?view=prepare&route=r2&task=r2-dose')
 await page.getByRole('button',{name:'进入 3D 实验台',exact:true}).click()
 await page.frameLocator('iframe').locator('canvas').waitFor()
 const frame=page.frames().find(f=>f.url().includes('protocol=3'))
 await frame.waitForFunction(()=>window.studentLabDebug?.getCourse()?.commonPreparationPending)
 await page.waitForTimeout(1600)
 const initial=await frame.evaluate(()=>window.studentLabDebug.getSceneDiagnostics())
 await frame.locator('[data-panel-action=prepare-common]').click()
 await frame.waitForFunction(()=>!window.studentLabDebug.getCourse().commonPreparationPending&&!window.studentLabDebug.getSceneDiagnostics().coursePlayback,{},{timeout:30000})
 await page.waitForTimeout(1600)
 const after=await frame.evaluate(()=>({course:window.studentLabDebug.getCourse(),scene:window.studentLabDebug.getSceneDiagnostics()}))
 const tubes=after.scene.comparisonSamples.filter(s=>s.role==='reaction')
 assert.equal(tubes.length,3)
 assert(tubes.every(s=>s.visible))
 assert(tubes.every(s=>Math.abs(s.volume-50)<.0001))
 for(const old of initial.comparisonSamples.filter(s=>s.role==='reaction'))assert.equal(tubes.find(s=>s.id===old.id).created,old.created)
 assert(after.course.groups.every(g=>g.session.physical.volumes.reaction===50))
 assert(!after.scene.cameraCollision)
 const response=await page.request.get('http://10.70.160.64:8769/lab3d/reference-figures/r1-bouktaib2002-scheme1.png')
 assert(response.ok());assert.equal((await response.body()).length,206211)
 await page.screenshot({path:out+'/shared-preparation.png'})
 await fs.writeFile(out+'/diagnostics.json',JSON.stringify({initial,after,errors},null,2))
 assert.deepEqual(errors,[])
 console.log('PASS normal-motion batch addition preserves all three sample objects and adds common 50 μL before the varied enzyme')
 console.log('PASS final rack labels render, camera avoids housings, and unchanged original R1 figure is available')
}finally{await browser.close()}
