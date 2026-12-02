import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.FRONTEND_URL||'http://127.0.0.1:8766/';
const browser=await chromium.launch({headless:true});
let checks=0;
const check=(value,message)=>{assert.ok(value,message);checks++};
try {
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base,{waitUntil:'networkidle'});
  await page.waitForSelector('#molecule-viewer[data-molecule-state="ready"],#molecule-viewer[data-molecule-state="fallback"]');
  check(await page.locator('[data-identity]').count()===5,'five related structures');
  for(const [index,id] of ['isoquercitrin','rutin','quercetin','emiq-example','spiraeoside'].entries()){
   await page.locator('[data-identity]').nth(index).click();
   await page.waitForFunction(id=>{const e=document.querySelector('#molecule-viewer');return e.dataset.moleculeId===id&&['ready','fallback'].includes(e.dataset.moleculeState)},id);
   check(await page.locator('[data-identity]').nth(index).getAttribute('aria-pressed')==='true',`${id} selection`);
  }
  await page.locator('.home-challenge-figures summary').first().click();
  check(await page.locator('.home-challenge-figures img').count()===3,'three sourced figures');
  check(await page.locator('.home-more').count()===1,'case background');
  check((await page.locator('.home-flow').first().innerText()).includes('计算候选'),'candidate distinction');
  check((await page.locator('a[href*="/lab3d/"]').getAttribute('href')).includes('8768'),'3D external entry');
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow');
  await page.locator('main [data-action=new]').click();check(await page.locator('#confirm-dialog').isVisible(),'new experiment confirmation');
  await page.locator('#confirm-dialog [value=cancel]').click();
  check(errors.length===0,`page errors: ${errors.join('; ')}`);
  await page.close();
 }
 console.log(`TASK-082 homepage: ${checks}/${checks} passed`);
}finally{await browser.close()}
