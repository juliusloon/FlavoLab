// TASK-080: preparation, notebook cards, comparison and settings in the real app.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const url=process.env.FRONTEND_URL||'http://127.0.0.1:8766/';
const out=process.env.QA_OUTPUT||'/tmp/flavoglycolab-task-080/specific';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
const checks=[],errors=[];const ok=(name,value)=>{assert.ok(value,name);checks.push(name);};
try{for(const [width,height] of [[1536,960],[390,844]]){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<600}),p=await ctx.newPage();p.setDefaultTimeout(15000);
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::ERR_ABORTED'))errors.push(m.text());});
 await p.goto(url+'#/intro/1');await p.locator('[data-action=intro-next]').click();await p.locator('[data-action=intro-next]').click();await p.locator('[data-action=intro-enter]').click();
 ok(`${width} page identity and four preparation steps`,(await p.title()).includes('FlavoGlycoLab')&&await p.locator('.preparation-steps li').count()===4);
 ok(`${width} expanded example explains real review and plan actions`,await p.locator('.preparation-example').evaluate(el=>el.open)&&(await p.locator('.preparation-example').innerText()).includes('请导师审查原文')&&(await p.locator('.preparation-example').innerText()).includes('可演练')&&await p.locator('.preparation-example li').count()===6);
 ok(`${width} routes and duplicated shortcuts are removed`,await p.locator('.guided-intro-cards,main [data-notebook=compare],main [data-notebook=Pei2019],main [data-notebook=Zhang2015],main [data-notebook=Niu2024]').count()===0&&await p.locator('main [data-notebook=report]').count()===1);
 await p.screenshot({path:`${out}/preparation-${width}.png`});
 await p.locator('main [data-notebook=report]').click();
 ok(`${width} direct entry opens report`,await p.locator('#notebook-page-report').isVisible());
 ok(`${width} report sidebar contains separate cards and tools`,await p.locator('.nb-report-sidebar .nb-report-toc').count()===1&&await p.locator('.nb-report-sidebar .guided-progress').count()===1&&await p.locator('.nb-report-toc [data-action=nb-export-report]').count()===1&&await p.locator('.nb-report-toc [data-action=nb-print]').count()===1&&await p.locator('#nb-record-history').count()===0);
 ok(`${width} report divider removed`,await p.locator('.nb-report-sidebar').evaluate(el=>getComputedStyle(el).borderLeftWidth==='0px'));
 await p.screenshot({path:`${out}/report-${width}.png`});
 await p.locator('[data-notebook-tab=compare]').click();
 ok(`${width} comparison shows the overview without duplicate stages or intro`,await p.locator('[data-compare-stage],.notebook-stage-filter,.notebook-comparison-intro').count()===0&&await p.locator('.notebook-condition-comparison').count()===1&&await p.locator('.matrix-head .study').count()===3);
 ok(`${width} comparison controls share the title header`,await p.locator('.notebook-comparison-heading .study-tabs button').count()===2&&await p.locator('.notebook-comparison-heading h2').isVisible());
 if(width>620)ok(`${width} comparison controls are right of title`,await p.locator('.notebook-comparison-heading').evaluate(el=>{const h=el.querySelector('h2').getBoundingClientRect(),tabs=el.querySelector('.study-tabs').getBoundingClientRect();return tabs.left>h.right&&Math.abs((h.top+h.bottom)/2-(tabs.top+tabs.bottom)/2)<2;}));
 await p.screenshot({path:`${out}/comparison-${width}.png`});
 await p.locator('[data-compare-route=analysis]').click();ok(`${width} detailed analysis and heading remain available`,await p.locator('.analysis-fields').count()===1&&await p.locator('.analysis-reported').count()===1&&await p.locator('.notebook-comparison-heading [data-compare-route=all]').count()===1);
 await p.locator('[data-compare-route=all]').click();ok(`${width} comparison returns to overview`,await p.locator('.matrix-head .study').count()===3);
 await p.locator('[data-notebook-tab=Pei2019]').click();
 const startPei=p.locator('#notebook-page-Pei2019 [data-paper-start=R1]');if(await startPei.count())await startPei.click();
 ok(`${width} Pei example reaches real principle task`,await p.locator('#notebook-page-Pei2019 [data-paper-excerpt=principle]').isVisible()&&await p.locator('#notebook-page-Pei2019 [data-paper-review=principle]').isVisible()&&(await p.locator('#notebook-page-Pei2019 .paper-task-locator').first().innerText()).includes('PDF 第1页'));
 for(const id of ['Pei2019','Zhang2015','Niu2024']){
  await p.locator(`[data-notebook-tab=${id}]`).click();const panel=p.locator(`#notebook-page-${id}`),digest=panel.locator('.notebook-digest-toggle');
  ok(`${width} ${id} introduction defaults closed`,!await digest.evaluate(el=>el.open)&&!await panel.locator('.notebook-article-title').isVisible());
  await digest.locator('summary').click();ok(`${width} ${id} separate digest cards visible`,await digest.locator('.notebook-digest-card').count()===4&&await panel.locator('.notebook-article-title').isVisible());
  const text=await digest.innerText();ok(`${width} ${id} interpretation avoids defensive absence wording`,!/缺少|没有|不能|仍缺证据|未完整|未提供/.test(text));
  if(id==='Zhang2015')ok(`${width} conflicting paper conditions remain visible`,text.includes('5%')&&text.includes('0.5%'));
  await panel.locator('.notebook-personal-notes summary').click();await panel.locator(`[data-paper-note=${id}]`).fill(`阅读记录 ${id}`);
  if(id==='Pei2019')await p.screenshot({path:`${out}/paper-${width}.png`});
 }
 await p.locator('[data-notebook-close]').click();await p.reload();await p.locator('#notebook-launcher').click();await p.locator('[data-notebook-tab=Pei2019]').click();ok(`${width} note persists after reload`,await p.locator('[data-paper-note=Pei2019]').inputValue()==='阅读记录 Pei2019');
 await p.locator('[data-notebook-close]').click();await p.locator('#workspace-more').click();await p.locator('#settings-button').click();
 ok(`${width} settings groups real controls`,await p.locator('#settings-dialog .settings-group').count()===4&&await p.locator('#reduce-motion').count()===1&&await p.locator('#developer-mode').count()===1);
 await p.locator('#reduce-motion').check();ok(`${width} reduce motion switch works`,await p.locator('#reduce-motion').isChecked());
 await p.locator('#settings-dialog details:has(.fg-developer-links) summary').click();ok(`${width} tools retain pages while comparison lives in notebook`,await p.locator('#nav-case').count()===1&&await p.locator('#nav-papers').count()===0);
 await p.screenshot({path:`${out}/settings-${width}.png`});
 ok(`${width} no viewport overflow or framework overlay`,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)&&await p.locator('vite-error-overlay,nextjs-portal').count()===0);await ctx.close();
}ok('no application errors',errors.length===0);await fs.writeFile(out+'/checks.json',JSON.stringify({url,checks,errors},null,2));console.log(JSON.stringify({checks:checks.length,errors,out}));}finally{await browser.close();}
