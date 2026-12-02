
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1400,height:900}})
 const errors=[];page.on('pageerror',error=>errors.push(error.message))
 await page.goto('http://127.0.0.1:5177/')
 await page.waitForURL('**/design.html')
 assert.equal(await page.locator('select[name=task]').inputValue(),'r1-a-standard')
 assert.equal(await page.locator('select[name=metric],input[name=group],select[name=representative]').count(),0)
 await page.screenshot({path:'/tmp/flavo-live-standard-design.png'})
 assert.deepEqual(errors,[])
 console.log('PASS live 5177 entry, standard form, assets')
}finally{await browser.close()}
