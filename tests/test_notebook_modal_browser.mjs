// TASK-075: one report inside the notebook, before the existing reading pages.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {STORAGE_KEY,freshState} from '../portal/legacy/student/lab-state.js';
const url=process.env.FRONTEND_URL||'http://127.0.0.1:8786/';
const out=process.env.QA_OUTPUT||'/tmp/flavoglycolab-task-075/modal';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
const checks=[],errors=[];function ok(name,value){assert.ok(value,name);checks.push(name);}
try{for(const [width,height] of [[1536,960],[1280,720],[900,800],[390,844]]){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'}),p=await ctx.newPage();p.setDefaultTimeout(12000);
 const legacy=freshState();delete legacy.current.journeyVersion;delete legacy.current.journeyRuns;legacy.current.notebook.guidedReading=false;legacy.current.notebook.sections.purpose.text='已保存的旧报告';
 await p.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state));},{key:STORAGE_KEY,state:legacy});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::ERR_ABORTED'))errors.push(m.text());});
 await p.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
 await p.route('**/api/tutor',r=>r.fulfill({json:{mode:'model',answer:'已保存的章节批注：请核对同组来源。'}}));
 await p.goto(url+'#/intro/1');await p.locator('[data-action=intro-next]').click();await p.locator('[data-action=intro-next]').click();await p.locator('[data-action=intro-enter]').click();await p.locator('.nb-entry').waitFor();
 ok(`${width} identity and meaningful main scene`,(await p.title()).includes('FlavoGlycoLab')&&(await p.locator('main').innerText()).includes('实验计划'));
 ok(`${width} main has no duplicate report`,await p.locator('main [data-nb]').count()===0);
 const hash=p.url();await p.locator('#notebook-launcher').click();await p.locator('#notebook-page-report').waitFor();
 ok(`${width} icon opens modal without navigation`,await p.locator('#paper-notebook').evaluate(el=>el.matches(':modal'))&&p.url()===hash);
 ok(`${width} five pages in required order`,JSON.stringify(await p.locator('[data-notebook-tab]').evaluateAll(els=>els.map(el=>el.dataset.notebookTab)))===JSON.stringify(['report','compare','Pei2019','Zhang2015','Niu2024']));
 ok(`${width} report first and unique`,await p.locator('[data-notebook-tab=report]').getAttribute('aria-selected')==='true'&&await p.locator('.experiment-notebook').count()===1&&await p.locator('section.nb-section').count()===7);

 const columns=await p.locator('.experiment-notebook').evaluate(el=>{const box=s=>el.querySelector(s).getBoundingClientRect().toJSON();return {reader:box('.nb-report-reader'),tools:box('.nb-report-sidebar')};});
 ok(`${width} report and tools occupy the intended columns`,width>620?Math.abs(columns.reader.right-columns.tools.left)<=1&&Math.abs(columns.reader.top-columns.tools.top)<=1&&Math.abs(columns.reader.height-columns.tools.height)<=1:columns.reader.bottom<=columns.tools.top+1);
 ok(`${width} all non-report controls are in the tools pane`,await p.locator('.nb-report-reader button,.nb-report-reader nav,.nb-report-reader details').count()===0&&await p.locator('.nb-report-sidebar [data-action=nb-export-report]').count()===1&&await p.locator('.nb-report-sidebar #nb-settings').count()===1&&await p.locator('.nb-report-sidebar [data-action=nb-confirm]').count()===1);
 ok(`${width} table of contents targets every major section`,await p.locator('.nb-report-toc').evaluate(el=>[...el.querySelectorAll('[data-nb-anchor]')].length===11&&[...el.querySelectorAll('[data-nb-anchor]')].every(a=>document.querySelector('#notebook-page-report .nb-report-paper #nb-'+a.dataset.nbAnchor))));
 await p.locator('[data-notebook-tab=report]').focus();await p.keyboard.press('ArrowDown');
 ok(`${width} arrow switches tab and focus`,await p.locator('[data-notebook-tab=compare]').evaluate(el=>el===document.activeElement&&el.getAttribute('aria-selected')==='true'));
 await p.keyboard.press('Home');await p.locator('#nb-settings > summary').click();await p.locator('[data-choose-route=R1]').click();
 await p.locator('[data-nb="sections.purpose"]').fill('保留在同一份报告中的预习正文');
 await p.locator('[data-nb="sources.reactionSystem"][value=Pei2019]').check();
 await p.locator('#nb-settings select[data-nb="plan.conditionGroupId"]').selectOption('R1-STD');
 ok(`${width} setup selection updates report field`,await p.locator('.nb-report-paper [data-nb="plan.conditionGroupId"]').inputValue()==='R1-STD');
 await p.locator('.nb-report-paper [data-nb="plan.conditionGroupId"]').fill('自拟实验组');
 ok(`${width} custom group stays synchronized in setup`,await p.locator('#nb-settings select[data-nb="plan.conditionGroupId"]').inputValue()==='自拟实验组');
 await p.locator('[data-nb="reportInfo.name"]').fill('测试学生');await p.locator('[data-nb="reportInfo.studentId"]').fill('TEST-074');await p.locator('[data-nb="reportInfo.date"]').fill('2026-10-29');await p.locator('#nb-settings > summary').click();
 const paper=p.locator('.nb-report-paper');ok(`${width} report has continuous sections and real blanks`,await paper.locator('details,fieldset,input[type=checkbox]').count()===0&&await paper.locator('[data-nb="final.conclusion"]').inputValue()==='');
 ok(`${width} no management labels or annotation controls`,!/我的记录|本节引用来源|证据计划|请求本节批注/.test(await paper.innerText())&&await p.locator('[data-nb-comment]').count()===0);
 const type=await paper.evaluate(el=>{const css=s=>getComputedStyle(el.querySelector(s));return {title:parseFloat(css('h1').fontSize),heading:parseFloat(css('h2').fontSize),body:parseFloat(css('p').fontSize),bold:css('h2').fontWeight,normal:css('p').fontWeight};});ok(`${width} heading hierarchy uses size and weight`,type.title>type.heading&&type.heading>type.body&&Number(type.bold)>Number(type.normal));

 await p.locator('[data-nb-anchor=conditions]').click();
 ok(`${width} contents click focuses and reveals report section without changing URL`,await p.evaluate(()=>document.activeElement.id==='nb-conditions')&&p.url()===hash&&await p.locator('#nb-conditions').evaluate(el=>{const pane=el.closest('.nb-report-reader').getBoundingClientRect(),target=el.getBoundingClientRect();return target.top>=pane.top-1&&target.top<pane.bottom;}));
 await p.locator('[data-nb-anchor=results]').focus();await p.keyboard.press('Enter');
 ok(`${width} contents supports keyboard navigation`,await p.evaluate(()=>document.activeElement.id==='nb-results'));
 await p.locator('#nb-settings > summary').click();
 const independent=await p.evaluate(()=>{const reader=document.querySelector('.nb-report-reader'),tools=document.querySelector('.nb-report-sidebar');reader.scrollTop=160;const toolsBefore=tools.scrollTop;reader.scrollTop=320;const toolsAfter=tools.scrollTop;tools.scrollTop=180;return {toolsBefore,toolsAfter,readerAfter:reader.scrollTop,toolsPosition:tools.scrollTop};});
 ok(`${width} reader scroll is independent of tools`,independent.toolsBefore===independent.toolsAfter&&independent.readerAfter===320);
 if(width>620)ok(`${width} tools can scroll independently`,independent.toolsPosition===180);
 const savedScroll=await p.locator('#notebook-page-report').evaluate(el=>[el.scrollTop,...[...el.querySelectorAll('[data-nb-scroll]')].map(pane=>pane.scrollTop)]);
 await p.locator('[data-notebook-tab=Pei2019]').click();await p.locator('#notebook-page-Pei2019 .notebook-personal-notes > summary').click();await p.locator('[data-paper-note=Pei2019]').fill('原文阅读笔记与报告各自保留');
 await p.locator('#notebook-page-Pei2019 .pdf-content-page canvas').first().waitFor();
 ok(`${width} original PDF still renders`,await p.locator('#notebook-page-Pei2019 .pdf-content-page canvas').first().evaluate(el=>el.width>0));

 if(width>620){const pdf=await p.locator('#notebook-page-Pei2019').evaluate(el=>({left:el.querySelector('.notebook-reader').getBoundingClientRect().width,right:el.querySelector('.notebook-writing').getBoundingClientRect().width}));ok(`${width} report uses the same column proportions as PDF pages`,Math.abs(pdf.left-columns.reader.width)<=1&&Math.abs(pdf.right-columns.tools.width)<=1);}
 await p.locator('[data-notebook-tab=report]').click();

 const restoredScroll=await p.locator('#notebook-page-report').evaluate(el=>[el.scrollTop,...[...el.querySelectorAll('[data-nb-scroll]')].map(pane=>pane.scrollTop)]);
 ok(`${width} tab switch retains both reading positions`,restoredScroll.every((position,i)=>Math.abs(position-savedScroll[i])<=1));
 ok(`${width} paper switch preserves report and source check`,await p.locator('[data-nb="sections.purpose"]').inputValue()==='保留在同一份报告中的预习正文'&&await p.locator('[data-nb="sources.reactionSystem"][value=Pei2019]').isChecked());
 await p.locator('[data-notebook-close]').click();ok(`${width} close restores icon focus`,await p.locator('#notebook-launcher').evaluate(el=>el===document.activeElement));
 await p.locator('#notebook-launcher').click();ok(`${width} reopen defaults to report`,await p.locator('#notebook-page-report').isVisible());
 ok(`${width} close and reopen retains both reading positions`,(await p.locator('#notebook-page-report').evaluate(el=>[el.scrollTop,...[...el.querySelectorAll('[data-nb-scroll]')].map(pane=>pane.scrollTop)])).every((top,i)=>Math.abs(top-savedScroll[i])<=1));
 const geometry=await p.locator('#notebook-page-report').evaluate(el=>({width:el.clientWidth,content:el.scrollWidth,dialog:el.closest('dialog').getBoundingClientRect().toJSON()}));
 ok(`${width} report fits viewport`,geometry.content<=geometry.width+1&&geometry.dialog.left>=0&&geometry.dialog.right<=width&&await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await p.locator('#feedback').waitFor({state:'hidden'});await p.locator('#notebook-page-report').evaluate(el=>{el.scrollTop=0;el.querySelector('#nb-settings').open=false;for(const pane of el.querySelectorAll('[data-nb-scroll]'))pane.scrollTop=0;});await p.screenshot({path:`${out}/report-${width}.png`});
 await p.keyboard.press('Escape');await p.reload();await p.locator('#notebook-launcher').click();await p.locator('#notebook-page-report').waitFor();
 ok(`${width} reload keeps report and author fields`,await p.locator('[data-nb="sections.purpose"]').inputValue()==='保留在同一份报告中的预习正文'&&await p.locator('[data-nb="reportInfo.name"]').inputValue()==='测试学生'&&await p.locator('[data-nb="reportInfo.studentId"]').inputValue()==='TEST-074');
 await p.locator('[data-notebook-tab=Pei2019]').click();ok(`${width} reload keeps paper note`,await p.locator('[data-paper-note=Pei2019]').inputValue()==='原文阅读笔记与报告各自保留');
 await p.goto(url+'#/notebook');await p.locator('#notebook-page-report').waitFor();ok(`${width} compatibility link opens same first page`,await p.locator('main [data-nb]').count()===0&&await p.locator('.experiment-notebook').count()===1);
 const download=p.waitForEvent('download');await p.locator('[data-action=nb-export-report]').click();const md=await fs.readFile(await(await download).path(),'utf8');ok(`${width} report export has prose and no audit payload`,md.includes('保留在同一份报告中的预习正文')&&md.includes('TEST-074')&&md.includes('________________')&&!/fnv1a64|source_sha256|请求本节批注|purposeEvidence/.test(md));
 await p.evaluate(()=>window.print=()=>{});await p.locator('[data-action=nb-print]').click();const print=p.locator('.nb-print-view');ok(`${width} print uses report layout with no form controls`,await print.locator('h1').count()===1&&await print.locator('input,select,textarea,button').count()===0&&(await print.textContent()).includes('测试学生'));
 if(width===1536){await p.emulateMedia({media:'print'});await p.pdf({path:`${out}/report-print.pdf`,preferCSSPageSize:true});await p.emulateMedia({media:'screen'});}
 const state=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),STORAGE_KEY);ok(`${width} opening never creates execution`,!state.current.benchV53&&!state.current.planConfirmed&&state.current.samples.length===0);
 ok(`${width} no error overlay`,await p.locator('vite-error-overlay,nextjs-portal').count()===0);await ctx.close();
}ok('no application errors',errors.length===0);await fs.writeFile(out+'/checks.json',JSON.stringify({url,checks,errors},null,2));console.log(JSON.stringify({checks:checks.length,errors,out}));}finally{await browser.close();}
