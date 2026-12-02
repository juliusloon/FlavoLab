import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.FRONTEND_URL||'http://127.0.0.1:8799/';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
const errors=[];let checks=0;
const ok=(value,message)=>{assert.ok(value,message);checks++;};
try {
 for (const [width,height] of [[1536,960],[390,844]]) {
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'}), page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::ERR_ABORTED'))errors.push(m.text());});
  await page.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  await page.goto(base);await page.locator('.home-page').waitFor();
  ok((await page.title()).includes('FlavoGlycoLab'),'page identity');
  ok(await page.locator('.home-stages [aria-disabled=true]').count()===5,'normal mode initially locked');
  await page.locator('main [data-action=new]').click();await page.locator('#confirm-dialog [value=confirm]').click();
  await page.locator('.intro-act[data-act="1"]').waitFor();
  await page.goto(base);await page.locator('.home-page').waitFor();
  const before=await page.evaluate(()=>localStorage.getItem('flavoglycolab.workbench.v1'));
  await page.locator('[data-action=home-settings]').click();
  await page.locator('#developer-mode').check();await page.locator('.home-page').waitFor();
  ok(await page.locator('.home-stages [aria-disabled=true]').count()===0,'development mode unlocks stage links');
  ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow');
  await page.locator('[data-action=home-settings]').click();await page.screenshot({path:`/tmp/flavoglycolab-task-079-enabled-${width}.png`});await page.keyboard.press('Escape');
  await page.locator('.home-stages li').nth(5).locator('a').click();
  ok(await page.getByRole('heading',{name:'预览综合实验报告'}).isVisible(),'final stage opens as preview');
  ok(await page.evaluate(()=>localStorage.getItem('flavoglycolab.workbench.v1'))===before,'stage navigation preserves stored run');
  await page.goto(base+'#/stage/2');
  await page.locator('#bench-host').waitFor();
  ok(await page.locator('.bench-route-label').innerText().then(x=>x.includes('R1')),'bench preview has a route');
  await page.locator('[data-action=bench-continue]').click();
  ok(page.url().endsWith('#/stage/3'),'continue advances without assembly');
  ok(await page.evaluate(()=>localStorage.getItem('flavoglycolab.workbench.v1'))===before,'bench preview does not save');
  await page.goto(base+'#/home');await page.locator('[data-action=home-settings]').click();await page.locator('#developer-mode').uncheck();
  ok(await page.locator('.home-stages [aria-disabled=true]').count()===5,'switch off restores gates');
  ok(await page.evaluate(()=>localStorage.getItem('flavoglycolab.workbench.v1'))===before,'switch off preserves run');
  await page.locator('[data-action=home-settings]').click();await page.locator('#developer-mode').check();
  await page.reload();await page.locator('.home-page').waitFor();
  await page.locator('[data-action=home-settings]').click();
  ok(!await page.locator('#developer-mode').isChecked(),'reload disables temporary preview');
  ok(await page.locator('.home-stages [aria-disabled=true]').count()===5,'reload restores gates');
  await page.screenshot({path:`/tmp/flavoglycolab-task-079-${width}.png`});
  await context.close();
 }
 ok(errors.length===0,`browser errors: ${errors.join('; ')}`);
 console.log(JSON.stringify({checks,errors,base}));
} finally {await browser.close();}
