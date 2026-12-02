import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {freshState,STORAGE_KEY} from '../portal/legacy/student/lab-state.js';

const base=process.env.FRONTEND_URL||'http://127.0.0.1:8786/';
const out=process.env.QA_OUTPUT||'/tmp/flavoglycolab-task-076/qa';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
const checks=[],errors=[];
const ok=(name,value)=>{assert.ok(value,name);checks.push(name);};
const current=p=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)).current,STORAGE_KEY);
async function waitAct(p,act){await p.locator(`.intro-act[data-act="${act}"]`).waitFor();}
async function waitReady(p){await p.waitForFunction(()=>document.querySelector('[data-intro-assembly]')?.dataset.ready==='true');}
async function checkPage(p,name){
 ok(`${name} identity`,(await p.title()).includes('FlavoGlycoLab'));
 ok(`${name} meaningful content`,(await p.locator('main').innerText()).trim().length>30);
 ok(`${name} no framework overlay`,await p.locator('vite-error-overlay,nextjs-portal').count()===0);
 ok(`${name} no horizontal overflow`,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
}
try{
 for(const {width,height,reducedMotion} of [{width:1536,height:960,reducedMotion:'no-preference'},{width:1280,height:720,reducedMotion:'reduce'},{width:390,height:844,reducedMotion:'reduce'}]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion}),p=await ctx.newPage();p.setDefaultTimeout(12000);
  p.on('pageerror',error=>errors.push(`${width}: ${error.message}`));
  p.on('console',msg=>{if(msg.type()==='error'&&!msg.text().includes('net::ERR_ABORTED'))errors.push(`${width}: ${msg.text()}`);});
  await p.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  await p.goto(base+'#/intro/1');await waitAct(p,1);await checkPage(p,`${width} act 1`);
  ok(`${width} no experiment sidebar`,!await p.locator('.left-dock').isVisible());
  ok(`${width} both launchers locked`,await p.locator('#notebook-launcher').isDisabled()&&await p.locator('#tutor-launcher').isDisabled());
  ok(`${width} no input in introduction`,await p.locator('main input,main textarea,main select').count()===0);
  ok(`${width} first guide explains molecule`,(await p.locator('.intro-rail').innerText()).includes('目标分子'));
  await p.locator('[data-action=intro-next]').click();await waitAct(p,2);
  ok(`${width} second guide explains problem`,(await p.locator('.intro-rail').innerText()).includes('如何借助酶和生物制造'));
  await p.goBack();await waitAct(p,1);await p.goForward();await waitAct(p,2);await p.reload();await waitAct(p,2);
  ok(`${width} back forward reload keep progress`,(await current(p)).exploration.step===2);
  await p.locator('[data-action=intro-next]').click();await waitAct(p,3);await checkPage(p,`${width} act 3`);
  ok(`${width} three sources`,await p.locator('.intro-paper-card').count()===3&&(await p.locator('.intro-paper-cards').innerText()).includes('Pei')&&(await p.locator('.intro-paper-cards').innerText()).includes('Zhang')&&(await p.locator('.intro-paper-cards').innerText()).includes('Niu'));
  ok(`${width} blank report snapshot and no form`,await p.locator('.intro-report-sheet').evaluate(el=>el instanceof HTMLImageElement&&el.complete&&el.naturalWidth>0&&el.getAttribute('src').includes('blank-report-first-page.png'))&&await p.locator('main input,main textarea,main select').count()===0&&await p.locator('#paper-notebook[open]').count()===0);
  ok(`${width} original route colors`,JSON.stringify(await p.locator('.intro-paper-card .intro-paper-label').evaluateAll(els=>els.map(el=>getComputedStyle(el).color)))===JSON.stringify(['rgb(36, 127, 108)','rgb(173, 116, 62)','rgb(119, 123, 170)']));
  ok(`${width} AI tutor introduction`,(await p.locator('.intro-assistant-card').innerText()).includes('AI 实验导师'));
  ok(`${width} intro side still hidden`,!await p.locator('.left-dock').isVisible());
  if(reducedMotion==='no-preference'){
   ok(`${width} controls locked during animation`,await p.locator('[data-action=intro-enter]').isDisabled()&&await p.locator('#notebook-launcher').isDisabled()&&await p.locator('#tutor-launcher').isDisabled());
   await p.screenshot({path:`${out}/act3-animation-${width}.png`});
   await p.waitForFunction(()=>document.querySelector('[data-intro-assembly]')?.dataset.phase==='notebook');
   ok(`${width} notebook flies before tutor`,await p.locator('[data-intro-flight=book]').count()===1&&await p.locator('#tutor-launcher').isDisabled());
   await p.waitForFunction(()=>{const a=document.querySelector('[data-intro-flight=book]')?.getAnimations()[0];return a&&a.currentTime>=800;});
   ok(`${width} notebook flight approaches the real launcher`,await p.evaluate(()=>{const a=document.querySelector('[data-intro-flight=book]').getBoundingClientRect(),b=document.querySelector('#notebook-launcher').getBoundingClientRect();return Math.hypot(a.left+a.width/2-b.left-b.width/2,a.top+a.height/2-b.top-b.height/2)<80;}));
   await p.waitForFunction(()=>document.querySelector('[data-intro-assembly]')?.dataset.phase==='tutor');
   ok(`${width} tutor follows notebook`,await p.locator('#notebook-launcher').evaluate(el=>el.classList.contains('intro-dock-arrived'))&&await p.locator('[data-intro-flight=tutor]').count()===1);
   await p.waitForFunction(()=>{const a=document.querySelector('[data-intro-flight=tutor]')?.getAnimations()[0];return a&&a.currentTime>=680;});
   ok(`${width} tutor flight approaches the real launcher`,await p.evaluate(()=>{const a=document.querySelector('[data-intro-flight=tutor]').getBoundingClientRect(),b=document.querySelector('#tutor-launcher').getBoundingClientRect();return Math.hypot(a.left+a.width/2-b.left-b.width/2,a.top+a.height/2-b.top-b.height/2)<80;}));
  }
  await waitReady(p);
  ok(`${width} actual dock controls unlock after animation`,await p.locator('[data-action=intro-enter]').isEnabled()&&await p.locator('#notebook-launcher').isEnabled()&&await p.locator('#tutor-launcher').isEnabled());
  ok(`${width} illustrations complete accessibly`,reducedMotion==='reduce'?await p.locator('.intro-report-sheet').isVisible()&&await p.locator('.intro-notebook-book').isVisible()&&await p.locator('.intro-assistant-art').isVisible():await p.locator('.intro-notebook-book.is-sent,.intro-assistant-art.is-sent').count()===2);
  await p.screenshot({path:`${out}/act3-ready-${width}.png`,fullPage:width<620});
  await p.locator('[data-action=intro-enter]').click();await p.locator('.first-experiment-guide').waitFor();
  ok(`${width} first stage and panels`,p.url().endsWith('#/stage/1')&&await p.locator('.left-dock').isVisible()&&(await p.locator('.first-experiment-guide').innerText()).includes('先读，再解锁'));
  ok(`${width} real launchers unlocked`,await p.locator('#notebook-launcher').isEnabled()&&await p.locator('#tutor-launcher').isEnabled());
  await p.waitForTimeout(reducedMotion==='reduce'?40:700);
  await p.screenshot({path:`${out}/stage1-${width}.png`,fullPage:width<620});
  await p.locator('#notebook-launcher').click();await p.locator('#notebook-page-report').waitFor();
  ok(`${width} same five-page notebook`,await p.locator('[data-notebook-tab]').count()===5&&await p.locator('.guided-report-locked').count()===10);
  await p.locator('[data-nb="reportInfo.name"]').fill(`引导后的实验草稿 ${width}`);await p.locator('[data-notebook-close]').click();
  await p.goto(base+'#/intro/4');await p.locator('.first-experiment-guide').waitFor();
  ok(`${width} old fourth URL resolves to first stage`,p.url().endsWith('#/stage/1'));
  await p.locator('#notebook-launcher').click();
  ok(`${width} old URL preserves report draft`,await p.locator('[data-nb="reportInfo.name"]').inputValue()===`引导后的实验草稿 ${width}`);
  await ctx.close();
 }
 {
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await ctx.newPage();
  await p.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  for(const path of ['/intro/3','/stage/1','/notebook']){
   await p.goto(base+'#'+path);await p.getByRole('heading',{name:'这一页尚未解锁'}).waitFor();
   ok(`${path} direct URL blocked`,await p.locator('#notebook-launcher').isDisabled()&&await p.locator('#paper-notebook[open]').count()===0);
  }
  await p.goto(base+'#/intro/4');await waitAct(p,1);
  ok('old fourth URL cannot bypass fresh intro',p.url().endsWith('#/intro/1'));
  await p.locator('[data-action=intro-next]').click();await waitAct(p,2);await p.locator('[data-action=intro-next]').click();await waitAct(p,3);
  await p.goto(base+'#/intro/4');await waitAct(p,3);await waitReady(p);
  ok('old unfinished fourth URL returns to third act',p.url().endsWith('#/intro/3'));
  await p.locator('#notebook-launcher').click();await p.locator('#notebook-page-report').waitFor();
  ok('clicking the arrived notebook enters platform and opens report',p.url().endsWith('#/stage/1')&&await p.locator('.left-dock').isVisible()&&await p.locator('[data-notebook-tab=report]').getAttribute('aria-selected')==='true');
  await ctx.close();
 }
 for(const [width,height] of [[390,844],[320,700]]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'no-preference'}),p=await ctx.newPage();
  await p.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  await p.goto(base+'#/intro/1');await waitAct(p,1);await p.locator('[data-action=intro-next]').click();await waitAct(p,2);await p.locator('[data-action=intro-next]').click();await waitAct(p,3);
  await p.waitForTimeout(150);
  ok(`${width} mobile waits until both illustrations clear the dock`,!await p.locator('[data-intro-assembly]').getAttribute('data-phase')&&await p.locator('#notebook-launcher').isDisabled());
  await p.evaluate(()=>{const r=document.querySelector('.intro-assistant-art').getBoundingClientRect();window.scrollBy(0,Math.max(0,r.bottom-innerHeight+140));});
  await p.waitForFunction(()=>document.querySelector('[data-intro-assembly]')?.dataset.phase==='report');
  ok(`${width} mobile starts the animation when both cards are visible`,await p.locator('.intro-report-sheet').isVisible());
  ok(`${width} mobile introduction has no horizontal overflow`,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.screenshot({path:`${out}/mobile-animation-${width}.png`});await waitReady(p);
  ok(`${width} mobile arrives at usable dock controls`,await p.locator('#notebook-launcher').isEnabled()&&await p.locator('#tutor-launcher').isEnabled());
  await ctx.close();
 }
 {
  const ctx=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'no-preference'}),p=await ctx.newPage();
  await p.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  await p.goto(base+'#/intro/1');await waitAct(p,1);await p.locator('[data-action=intro-next]').click();await waitAct(p,2);await p.locator('[data-action=intro-next]').click();await waitAct(p,3);
  await p.evaluate(()=>{const m=document.querySelector('main'),r=document.querySelector('.intro-assistant-art').getBoundingClientRect();m.scrollTop+=Math.max(0,r.bottom-innerHeight+130);});
  await p.waitForFunction(()=>document.querySelector('[data-intro-assembly]')?.dataset.phase==='report');
  ok('short desktop viewport starts after scrolling cards into view',await p.locator('[data-action=intro-enter]').isDisabled());
  await p.goBack();await waitAct(p,2);
  ok('leaving during animation removes the flight and keeps launchers locked',await p.locator('[data-intro-flight]').count()===0&&await p.locator('#notebook-launcher').isDisabled()&&await p.locator('#tutor-launcher').isDisabled());
  await ctx.close();
 }
 {
  const ctx=await browser.newContext({reducedMotion:'reduce'}),p=await ctx.newPage();
  await p.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  await p.goto(base+'#/intro/1');await waitAct(p,1);await p.locator('[data-action=intro-next]').click();await waitAct(p,2);await p.locator('[data-action=intro-next]').click();await waitAct(p,3);await waitReady(p);
  await p.locator('#tutor-launcher').click();await p.locator('#tutor-panel:popover-open').waitFor();
  ok('arrived tutor enters platform and opens the tutor',p.url().endsWith('#/stage/1')&&await p.locator('.left-dock').isVisible());
  await ctx.close();
 }
 {
  const ctx=await browser.newContext({reducedMotion:'no-preference'}),p=await ctx.newPage();
  await p.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  await p.goto(base+'#/intro/1');await waitAct(p,1);await p.locator('[data-action=intro-next]').click();await waitAct(p,2);await p.locator('[data-action=intro-next]').click();await waitAct(p,3);
  await p.locator('#workspace-more').click();await p.locator('#settings-button').click();await p.locator('#reduce-motion').check();
  await waitReady(p);
  ok('enabling reduced motion during animation unlocks the introduction',await p.locator('[data-action=intro-enter]').isEnabled());
  await ctx.close();
 }
 {
  const seed=freshState();delete seed.current.journeyVersion;delete seed.current.journeyRuns;seed.current.notebook.guidedReading=false;seed.current.exploration={step:4,papers:['R1'],routeChosen:true};seed.current.paperNotes={Pei2019:'旧文献笔记'};seed.current.notebook.sections.purpose.text='旧实验报告';
  const ctx=await browser.newContext({reducedMotion:'reduce'}),p=await ctx.newPage();
  await p.addInitScript(({key,seed})=>localStorage.setItem(key,JSON.stringify(seed)),{key:STORAGE_KEY,seed});
  await p.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  await p.goto(base+'#/intro/4');await p.locator('.first-experiment-guide').waitFor();await p.locator('#notebook-launcher').click();
  ok('completed old run keeps its report',await p.locator('[data-nb="sections.purpose"]').inputValue()==='旧实验报告');
  ok('completed old run keeps paper note',(await current(p)).paperNotes.Pei2019==='旧文献笔记');
  await p.locator('[data-notebook-close]').click();await p.locator('#workspace-more').click();await p.locator('#settings-button').click();await p.locator('[data-action=replay-intro]').click();await waitAct(p,1);
  await p.locator('[data-action=intro-next]').click();await waitAct(p,2);await p.locator('[data-action=intro-next]').click();await waitAct(p,3);await waitReady(p);
  const replay=await current(p);
  ok('replaying intro preserves completion, route selection and notes',replay.exploration.step===4&&replay.exploration.routeChosen===true&&replay.paperNotes.Pei2019==='旧文献笔记'&&replay.notebook.sections.purpose.text==='旧实验报告');
  await p.locator('[data-action=intro-enter]').click();await p.locator('.first-experiment-guide').waitFor();
  await ctx.close();
 }
 ok('no relevant app console or page errors',errors.length===0);
 await fs.writeFile(out+'/checks.json',JSON.stringify({base,checks,errors},null,2));
 console.log(JSON.stringify({checks:checks.length,errors,out}));
}finally{await browser.close();}
