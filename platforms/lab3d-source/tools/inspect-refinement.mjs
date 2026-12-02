import {chromium} from 'playwright'
import fs from 'node:fs'
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
page.on('pageerror',e=>console.log('ERROR',e.message))
if(process.env.STATE)await page.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v3',data),fs.readFileSync(process.env.STATE,'utf8'))
await page.goto('http://127.0.0.1:5174/',{waitUntil:'networkidle'})
await page.waitForTimeout(1000);await page.keyboard.press('f');await page.waitForTimeout(800)
await page.screenshot({path:process.env.IMAGE||'/tmp/refinement-overview.png'})
console.log(await page.locator('#guide').innerText())
console.log(await page.evaluate(()=>window.studentLabDebug.getSceneDiagnostics().parts.filter(x=>x.visible).filter(x=>['reaction','reaction:cap','equipment:slot','equipment:lid'].includes(x.id))))
await browser.close()
