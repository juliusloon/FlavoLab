import {chromium} from 'playwright'
import fs from 'node:fs'
const out='handoff/evidence/refinement-v4'
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
for(const name of (process.env.SHOTS||'R1-aspirate,R1-filter,R1-autosampler,R3-feed,R3-conversion,R2-complete,R3-complete').split(',')){
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 await page.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v4',data),fs.readFileSync(out+'/'+name+'.json','utf8'))
 await page.goto('http://127.0.0.1:5176/',{waitUntil:'networkidle'})
 await page.waitForFunction(()=>{const d=window.studentLabDebug?.getSceneDiagnostics();return d&&!d.moving&&!d.animating})
 if(name.includes('complete')){await page.locator('[data-record]').click();await page.locator('[data-book-tab="results"]').click()}
 await page.screenshot({path:out+'/'+name+'.png'});console.log(name);await page.close()
}
await browser.close()
