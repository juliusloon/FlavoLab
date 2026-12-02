
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage()
 const base='http://127.0.0.1:5177'
 for(const [oldPath,expected] of [
  ['/','/design.html'],['/index.html','/design.html'],
  ['/index.html?practice=1','/design.html'],
  ['/course-preview/','/design.html'],
  ['/course-preview/index.html','/design.html'],
  ['/course-preview/design.html?task=r2-dose','/design.html?task=r2-dose'],
  ['/course-preview/results.html','/results.html'],
 ]){
  await page.goto(base+oldPath)
  await page.waitForURL(base+expected)
  await page.locator('#course').waitFor()
  console.log('PASS',oldPath,'->',expected)
 }
 await page.goto(base+'/course-preview/index.html?inspect=1')
 await page.waitForURL(base+'/index.html?inspect=1')
 await page.locator('#development-inspector').waitFor()
 console.log('PASS development inspector preserved')
 const release=await (await page.request.get(base+'/release.json')).json()
 assert.equal(release.entry,'http://10.70.160.64:5177/')
 assert.ok(release.publishedAt)
 console.log('PASS canonical entry and release record')
}finally{await browser.close()}
