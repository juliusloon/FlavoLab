import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';

const BASE=process.env.FLAVOGLYCOLAB_BASE_URL||'http://127.0.0.1:8767/index.html';
const results=[];
const check=(name,ok,detail='')=>{results.push({name,ok});console.log(`${ok?'PASS':'FAIL'} ${name}${detail?` · ${detail}`:''}`);};
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:1600,height:950}});
const errors=[];
page.on('pageerror',error=>{errors.push(error.message);console.log('pageerror:',error.message.slice(0,240));});
page.setDefaultTimeout(15000);

async function completeThroughBenchBridge(routeId){
 await page.waitForSelector('.lab3d-host.is-live',{timeout:90000});
 const frame=page.frames().find(f=>f.url().includes('/lab3d/')&&f.url().includes(`route=${routeId}`));
 check(`${routeId} 3D 接入与加载`,!!frame&&await page.locator('.flow-step.is-current').textContent().then(t=>t.includes('3D 实验')));
 const duration=await page.evaluate(()=>Number(JSON.parse(localStorage.getItem('flavoglycolab.workbench.v1')).current.plan.duration));
 await frame.evaluate(({routeId,duration})=>window.parent.postMessage({source:'fgl-lab3d',type:'fgl:complete',route:routeId,samples:[{id:`${routeId}-${duration}min`,plannedTime:duration}]},location.origin),{routeId,duration});
 await page.waitForSelector('.lab3d-complete-card');
 check(`${routeId} 样品消息回传`,await page.locator('.lab3d-complete-card').textContent().then(t=>t.includes('样品记录')));
}
async function analysisMeta(routeId){
 return page.evaluate(async route=>{
  const NB=await import('./notebook-state.js'),{CALC_WHITELIST,compute}=await import('./analysis-engine.js');
  const content=await(await fetch('./content/demo-content.json')).json(),records=Object.fromEntries(content.data_query.records.map(r=>[r.id,r]));
  const prefix={R1:'PEI2019',R2:'ZHANG2015',R3:'NIU24'}[route];
  const formula=CALC_WHITELIST.find(item=>item.evidenceIds.some(id=>id.startsWith(prefix))&&compute(item.id,records).result!==null);
  return {identification:NB.IDENTIFICATION_EVIDENCE[route][0],calcId:formula.id,calcEvidence:formula.evidenceIds.find(id=>id.startsWith(prefix))};
 },routeId);
}
async function writeEvidence(evidenceId,calcId=''){
 await page.locator('.results-page select[data-paper-evidence]').selectOption(evidenceId);
 await page.locator('.results-page [data-paper-summarize]').click();
 await page.waitForFunction(id=>document.querySelector('.results-page [data-nb="analysis.extraction"]')?.value.includes(id),evidenceId);
 if(calcId){
  await page.locator('.results-page select[data-nb="analysis.calculationId"]').selectOption(calcId);
  await page.waitForSelector('.results-page .paper-calculation');
 }
 await page.locator('.results-page #nb-analysis button[type="submit"]').click();
 await page.waitForTimeout(250);
}
async function finishRoute(routeId,index){
 await page.locator('.lab3d-complete-card [data-action="analysis"]').click();
 await page.waitForSelector('.results-page');
 check(`${routeId} 取样后进入结果分析`,await page.locator('.flow-step.is-current').textContent().then(t=>t.includes('结果分析')));
 if(index===0)await page.screenshot({path:'/tmp/single-flow-results.png'});
 const meta=await analysisMeta(routeId);
 await writeEvidence(meta.identification);
 await writeEvidence(meta.calcEvidence,meta.calcId);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('flavoglycolab.workbench.v1')).current.notebook.analysis.entries.length);
 check(`${routeId} 鉴定与计算已写入`,saved>=2,`entries=${saved}`);
 await page.locator('.results-page [data-action="nb-to-final"]').click();
 if(index<2){
  await page.waitForSelector('.principle-page');
  check(`${routeId} 完成后自动进入下一路线`,await page.locator('[data-flow-route]').inputValue()===`R${index+2}`);
 }else{
  await page.waitForSelector('.comparison-page');
  check('R3 完成后进入路线对比',true);
 }
}

try{
 await page.goto(`${BASE}#/home`,{waitUntil:'domcontentloaded'});
 await page.evaluate(()=>localStorage.clear());
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForSelector('.home-route-card');
 check('首页三路线卡',await page.locator('.home-route-card').count()===3);
 check('旧章节与阶段导航移除',await page.locator('.chapter-rail,.chapter-stages,.chapter-beats').count()===0);
 check('全站三项导航',await page.locator('.fg-global-nav a').allTextContents().then(t=>t.join('|')==='实验总览|路线对比|实验报告'));
 await page.screenshot({path:'/tmp/single-flow-home.png'});
 await page.locator('a[href="#/map"]').click();
 await page.waitForSelector('.course-map-page');
 check('课程导图保留五层内容',await page.locator('.course-challenges .map-challenge').count()===3&&await page.locator('.course-skills li').count()===5);
 await page.locator('.fg-global-nav a[href="#/home"]').click();
 await page.waitForSelector('.home-page');
 for(let index=0;index<3;index++){
  const route=`R${index+1}`;
  if(index===0)await page.locator('.home-hero [data-route-start="R1"]').click();
  await page.waitForSelector('.principle-page');
  check(`${route} 四步完整名称`,await page.locator('.flow-step>span:last-child').allTextContents().then(t=>t.join('|')==='原理学习|方案确认|3D 实验|结果分析'));
  check(`${route} 原理页无强制审查`,await page.locator('#paper-notebook[open]').count()===0&&await page.locator('.principle-page [data-paper-review]').count()===0);
  if(index===0){
   await page.screenshot({path:'/tmp/single-flow-principle.png'});
   await page.locator('.flow-optional>summary').filter({hasText:'原文对照与精读任务'}).click();
   await page.locator('.principle-page [data-notebook]').click();
   await page.waitForSelector('#paper-notebook[open]');
   check('原文对照使用文字路线页签',await page.locator('#paper-notebook [data-notebook-tab="Pei2019"]').textContent().then(t=>t.includes('R1 双酶糖基化')));
   check('精读工具默认收起',await page.locator('#paper-notebook .paper-review-tools').evaluate(el=>!el.open));
   await page.locator('#paper-notebook [data-notebook-close]').click();
  }
  await page.locator('.flow-actions a[href="#/notebook"]').click();
  await page.waitForSelector('.plan-page');
  const plan=await page.evaluate(()=>{const r=JSON.parse(localStorage.getItem('flavoglycolab.workbench.v1')).current;return {group:r.notebook.plan.conditionGroupId,control:r.notebook.plan.control,stage:r.stage};});
  check(`${route} 方案自动带入`,!!plan.group&&!!plan.control,JSON.stringify(plan));
  if(index===0)await page.screenshot({path:'/tmp/single-flow-plan.png'});
  await page.locator('.plan-page [data-action="nb-confirm"]').click();
  await page.waitForSelector('.lab3d-shell');
  check(`${route} 无需原文审查进入 3D`,await page.locator('.flow-step.is-current').textContent().then(t=>t.includes('3D 实验')));
  if(index===0){await page.waitForSelector('.lab3d-host.is-live',{timeout:90000});await page.screenshot({path:'/tmp/single-flow-bench.png'});}
  await completeThroughBenchBridge(route);
  await finishRoute(route,index);
 }
 await page.screenshot({path:'/tmp/single-flow-compare.png'});
 const conclusion='工业化优先选择 R2 选择性水解：无需外加糖供体，终点转化率高且流程较短；其边界是依赖芦丁原料与酶特异性，放大前仍需核对原料成本、酶稳定性和下游分离。';
 await page.locator('.conclusion-task [data-nb="final.conclusion"]').fill(conclusion);
 await page.locator('.conclusion-task a[href="#/report"]').click();
 await page.waitForSelector('.report-page .nb-report-paper');
 const reportText=await page.locator('.report-page .nb-report-paper').textContent();
 check('报告汇聚三路线与结论',reportText.includes('R1 双酶糖基化')&&reportText.includes('R2 选择性水解')&&reportText.includes('R3 工程菌转化')&&reportText.includes(conclusion));
 check('报告含确认值与来源区分',reportText.includes('0.45 mmol/L')&&(reportText.includes('参考数据')||reportText.includes('非本次')));
 await page.screenshot({path:'/tmp/single-flow-report.png'});
 const downloadEvent=page.waitForEvent('download');
 await page.locator('.report-page [data-action="nb-export-report"]').click();
 const download=await downloadEvent,path=await download.path(),markdown=await readFile(path,'utf8');
 check('导出报告包含三路线与结论',markdown.includes(conclusion)&&markdown.includes('R1 双酶糖基化')&&markdown.includes('R3 工程菌转化'));
 await page.locator('.report-page [data-action="nb-submit"]').click();
 await page.waitForFunction(()=>!!JSON.parse(localStorage.getItem('flavoglycolab.workbench.v1')).current.notebook.finalSubmission);
 check('综合报告提交成功',true);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForSelector('.report-page');
 const restored=await page.locator('.report-page textarea[data-nb="final.conclusion"]').inputValue();
 check('报告刷新后恢复',restored===conclusion);
 check('无页面运行错误',errors.length===0,errors.join(' | '));

 const fresh=await browser.newPage({viewport:{width:390,height:844}});
 await fresh.goto(`${BASE}#/report`,{waitUntil:'domcontentloaded'});
 await fresh.waitForSelector('.report-page .nb-report-paper');
 check('全新访客可直接查看实验报告',await fresh.locator('.report-page').textContent().then(t=>t.includes('待完成')));
 await fresh.goto(`${BASE}#/stage/5`,{waitUntil:'domcontentloaded'});
 await fresh.waitForSelector('.home-page');
 check('无路线直接访问结果页会回总览',true);
 check('手机首页无横向溢出',await fresh.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await fresh.screenshot({path:'/tmp/single-flow-mobile-home.png',fullPage:true});
 await fresh.locator('.home-hero [data-route-start="R1"]').click();
 await fresh.waitForSelector('.principle-page');
 check('手机端四步名称不缩写',await fresh.locator('.flow-step>span:last-child').allTextContents().then(t=>t.join('|')==='原理学习|方案确认|3D 实验|结果分析'));
 check('手机原理页无横向溢出',await fresh.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await fresh.screenshot({path:'/tmp/single-flow-mobile-principle.png',fullPage:true});
 await fresh.close();
}catch(error){
 console.log('E2E_ERROR',error.stack||String(error));
 results.push({name:'执行完成',ok:false});
 try{await page.screenshot({path:'/tmp/single-flow-error.png',fullPage:true});}catch{}
}finally{
 await browser.close();
 const failed=results.filter(r=>!r.ok);
 console.log(`\n${results.length-failed.length}/${results.length} PASS`);
 process.exit(failed.length?1:0);
}
