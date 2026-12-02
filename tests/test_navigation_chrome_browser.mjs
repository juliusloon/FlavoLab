// TASK-072: exercise the real chrome against a confirmed, non-observational plan.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
import {freshState,selectRoute,confirmNotebookPlan,STORAGE_KEY} from '../portal/legacy/student/lab-state.js';
import {SECTION_IDS,updateSection,updateInquiry,updatePlan,updateCalculation} from '../portal/legacy/student/notebook-state.js';

const base=(process.env.FRONTEND_URL||'http://127.0.0.1:8766/').replace(/#.*$/,'');
const output=process.env.QA_OUTPUT||'/tmp/flavoglycolab-task-072';
await fs.mkdir(output,{recursive:true});
const content=JSON.parse(await fs.readFile(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url),'utf8'));
const plans={
 R1:{conditionGroupId:'R1-STD',volume:'0.1',concentration:'1.25',temperature:'35',ph:'7.5',duration:'30',samples:'0,30',control:'both',hypothesis:'固定其他条件，比较各组结果',ugtActivity:'70',susActivity:'120',scale:'standard_100uL',feedSchedule:'none',buffer:'phosphate_50mM',dmso:'10'},
 R2:{conditionGroupId:'R2-STD',volume:'10',concentration:'20',temperature:'55',ph:'6.5',duration:'90',samples:'0,30,90',control:'both',hypothesis:'固定其他条件，比较各组结果',enzymeActivity:'1200',scale:'rutin_10mL',feedSchedule:'none',buffer:'phosphate_50mM',dmso:'5'},
 R3:{conditionGroupId:'R3-FEED-10',volume:'unknown',concentration:'10',temperature:'37',ph:'unknown',duration:'2880',samples:'0,2880',control:'negative',hypothesis:'固定其他条件，比较各组结果',scale:'shake_flask',feedSchedule:'quercetin_10g_l_after_12h',strain:'BS400G'}
};
function fixture(route){
 const state=freshState(),run=state.current;delete run.journeyVersion;delete run.journeyRuns;run.notebook.guidedReading=false;selectRoute(run,route);
 for(const id of SECTION_IDS)updateSection(run.notebook,id,{text:'核对原文、变量和证据局限。',sourceIds:[{R1:'Pei2019',R2:'Zhang2015',R3:'Niu2024'}[route]]});
 updateInquiry(run.notebook,{groupId:plans[route].conditionGroupId,variable:'组别',metric:'产物及单位',criterion:'依据来源判断'});
 updatePlan(run.notebook,plans[route]);
 updateCalculation(run.notebook,route==='R3'?{mode:'uncomputable',gap:'摇瓶装液量未知'}:{mode:'amount',value:'1',unit:'μmol'});
 confirmNotebookPlan(run,content);run.notebook.execution=null;run.exploration={step:4,papers:[]};return state;
}
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
const checks=[],errors=[];
function ok(label,value){assert.ok(value,label);checks.push(label);}
const box=async(page,selector)=>page.locator(selector).first().evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};});
const current=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).current,STORAGE_KEY);
const closeEnough=(a,b)=>Math.abs(a-b)<=1;
async function aligned(page){
 const [book,tutor]=await Promise.all([box(page,'#notebook-launcher'),box(page,'#tutor-launcher')]);
 return closeEnough(book.bottom,tutor.bottom)&&closeEnough(page.viewportSize().height-book.bottom,16)&&closeEnough(tutor.left-book.right,16)&&closeEnough(book.width,48)&&closeEnough(tutor.width,48)&&closeEnough(book.height,48)&&closeEnough(tutor.height,48);
}
try {
 for(const [route,width,height] of [['R1',1536,900],['R2',1280,720],['R1',1024,600],['R2',901,500],['R3',390,844],['R3',375,812],['R3',320,700]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<600,isMobile:width<600});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',error=>errors.push(`${route}/${width}: ${error.message}`));
  page.on('console',msg=>{if(msg.type()==='error'&&!msg.text().includes('net::ERR_ABORTED'))errors.push(`${route}/${width}: ${msg.text()}`);});
  await page.addInitScript(({key,state})=>localStorage.setItem(key,JSON.stringify(state)),{key:STORAGE_KEY,state:fixture(route)});
  await page.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  await page.goto(base+'#/intro/1');await page.locator('.intro-act').waitFor();
  ok(`${route}: normal page defaults expanded`,!await page.locator('.workspace').evaluate(el=>el.classList.contains('sidebar-collapsed')));
  ok(`${route}: title and visible content`,(await page.title()).includes('FlavoGlycoLab')&&(await page.locator('main').innerText()).includes('异槲皮苷'));
  ok(`${route}: more divider removed`,await page.locator('#workspace-more').evaluate(el=>getComputedStyle(el).borderLeftStyle==='none'));
  const [book,tutor]=await Promise.all([box(page,'#notebook-launcher'),box(page,'#tutor-launcher')]);
  ok(`${route}: notebook is left of tutor on same baseline`,book.right<tutor.left&&closeEnough(book.bottom,tutor.bottom));
  if(width<=550){const controls=await box(page,'.fg-site-controls');ok(`${route}: left controls clear notebook on narrow screens`,book.left-controls.right>=15);}
  if(width>900){const rail=await box(page,'.intro-rail');ok(`${route}: ordinary panel clears both launchers by 16px`,closeEnough(book.top-rail.bottom,16)&&closeEnough(tutor.top-rail.bottom,16));ok(`${route}: tutor follows ordinary panel right edge`,closeEnough(tutor.right,rail.right));}
  await page.screenshot({path:`${output}/${route}-${width}-intro.png`});
  await page.locator('#workspace-more').click();ok(`${route}: more menu opens`,await page.locator('#workspace-menu').evaluate(el=>el.matches(':popover-open')));
  await page.keyboard.press('Escape');
  ok(`${route}: intro locks notebook and tutor and hides experiment sidebar`,await page.locator('#notebook-launcher').isDisabled()&&await page.locator('#tutor-launcher').isDisabled()&&!await page.locator('.left-dock').isVisible()&&!await page.locator('#workspace-collapse').isVisible());
  await page.goto(base+'#/stage/1');await page.locator('.first-experiment-guide').waitFor();
  ok(`${route}: first stage launchers stay aligned`,await aligned(page));
  const stageState=JSON.stringify(await current(page)),stageUrl=page.url();
  await page.locator('#workspace-collapse').click();ok(`${route}: bottom button collapses`,await page.locator('.workspace').evaluate(el=>el.classList.contains('sidebar-collapsed')));
  ok(`${route}: compact logo describes expansion`,await page.locator('#nav-home').getAttribute('aria-label')==='展开侧栏');
  await page.locator('#nav-home').click();ok(`${route}: compact logo expands without navigation`,!await page.locator('.workspace').evaluate(el=>el.classList.contains('sidebar-collapsed'))&&page.url()===stageUrl);
  await page.locator('#nav-home').click();ok(`${route}: expanded logo asks confirmation`,await page.locator('#home-confirm-dialog').evaluate(el=>el.matches(':modal')));
  await page.locator('#home-confirm-dialog [value=cancel]').click();ok(`${route}: cancelling keeps route`,page.url()===stageUrl);
  ok(`${route}: navigation controls preserve experiment`,JSON.stringify(await current(page))===stageState);
  await page.goto(base+'#/intro/2');await page.locator('.intro-act[data-act="2"]').waitFor();
  if(width>900){const rail=await box(page,'.intro-rail'),anchor=await box(page,'#tutor-launcher');ok(`${route}: long introduction panel clears launcher`,closeEnough(anchor.top-rail.bottom,16));}
  await page.locator('#nav-home').click();await page.locator('#home-confirm-dialog [value=confirm]').click();
  await page.waitForURL('**/index.html#/home');ok(`${route}: confirming returns to overview`,page.url().endsWith('#/home'));
  await page.goto(base+'#/stage/4');await page.locator('#bench-host').waitFor();
  ok(`${route}: instrument stage defaults collapsed`,await page.locator('.workspace').evaluate(el=>el.classList.contains('sidebar-collapsed')));
  const benchUrl=page.url();await page.locator('#nav-home').click();
  ok(`${route}: bench logo expands and hides steps`,!await page.locator('.workspace').evaluate(el=>el.classList.contains('sidebar-collapsed'))&&await page.locator('#bench-steps').isHidden()&&page.url()===benchUrl);
  await page.locator('#workflow [data-stage="1"]').click();
  ok(`${route}: preparation launchers stay aligned`,await aligned(page));
  if(width>900){const panel=await box(page,'#bench-host > .inspector'),book=await box(page,'#notebook-launcher'),tutor=await box(page,'#tutor-launcher');ok(`${route}: preparation panel clears both launchers`,closeEnough(book.top-panel.bottom,16)&&closeEnough(tutor.top-panel.bottom,16));}
  await page.locator('#workflow [data-stage="2"]').click();
  ok(`${route}: setup launchers stay aligned`,await aligned(page));
  ok(`${route}: manual expansion persists between instrument stages`,!await page.locator('.workspace').evaluate(el=>el.classList.contains('sidebar-collapsed')));
  if(width>900){const panel=await box(page,'#bench-host > .inspector'),book=await box(page,'#notebook-launcher'),tutor=await box(page,'#tutor-launcher');ok(`${route}: setup panel clears both launchers`,closeEnough(book.top-panel.bottom,16)&&closeEnough(tutor.top-panel.bottom,16));}
  await page.locator('#workflow [data-stage="3"]').click();
  await page.locator('#workspace-collapse').click();ok(`${route}: bench can be collapsed again`,await page.locator('#bench-steps').isVisible());
  const steps=page.locator('[data-bench-step-trigger]'),first=steps.first();
  const count=await steps.count(),numbers=await steps.locator('span:first-child').allTextContents();
  ok(`${route}: route steps use stable numbers`,count==={R1:9,R2:11,R3:8}[route]&&numbers.every((n,i)=>n===String(i+1).padStart(2,'0')));
  const before=await box(page,'#bench-step-menu'),numberBefore=await box(page,'[data-bench-step-trigger] span:first-child');
  await page.screenshot({path:`${output}/${route}-${width}-bench-closed.png`});
  if(width<600){
   const target=await box(page,'[data-bench-step-trigger]');await page.touchscreen.tap((target.left+target.right)/2,(target.top+target.bottom)/2);
  }else await first.hover();
  await page.waitForTimeout(300);
  const expanded=await box(page,'#bench-step-menu'),numberAfter=await box(page,'[data-bench-step-trigger] span:first-child');
  ok(`${route}: original white rail expands in place`,expanded.width>before.width+100&&closeEnough(expanded.left,before.left));
  ok(`${route}: rail expansion uses width animation`,await page.locator('#bench-step-menu').evaluate(el=>getComputedStyle(el).transitionProperty.includes('width')&&parseFloat(getComputedStyle(el).transitionDuration)>0));
  ok(`${route}: number stays on same row and x`,closeEnough(numberBefore.left,numberAfter.left)&&closeEnough(numberBefore.top,numberAfter.top));
  ok(`${route}: text revealed in same controls`,await first.locator('.bench-step-label').evaluate(el=>getComputedStyle(el).opacity==='1'));
  ok(`${route}: expand creates no duplicate steps`,await page.locator('[data-bench-locate]').count()===count);
  await page.screenshot({path:`${output}/${route}-${width}-bench-open.png`});
  const prelocate=await current(page);
  if(width<600){const target=await box(page,'[data-bench-step-trigger]:nth-child(3)');await page.touchscreen.tap((target.left+target.right)/2,(target.top+target.bottom)/2);}
  else await steps.nth(2).click();
  const postlocate=await current(page);
  ok(`${route}: expanded step locates its device`,postlocate.benchV53?.selected===(route==='R1'?'vessel':'reactor'));
  ok(`${route}: choosing step does not perform experiment`,postlocate.samples.length===0&&(!postlocate.benchV53?.logs.length||postlocate.benchV53.logs.every(x=>x.kind==='browse'))&&prelocate.operation===postlocate.operation);
  await first.focus();await page.keyboard.press('ArrowDown');ok(`${route}: keyboard moves to next step`,await steps.nth(1).evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Escape');ok(`${route}: Escape collapses in place`,!await page.locator('#bench-steps').evaluate(el=>el.classList.contains('is-expanded')));
  await first.click();await page.locator('#inspector-content [data-bench-action=take]').click();
  ok(`${route}: completed step keeps its number`,(await steps.first().locator('span:first-child').textContent())==='01'&&(await steps.first().getAttribute('aria-label')).includes('已完成'));
  const [benchBook,benchTutor]=await Promise.all([box(page,'#notebook-launcher'),box(page,'#tutor-launcher')]);
  ok(`${route}: bench launcher positions`,benchBook.right<benchTutor.left&&closeEnough(benchBook.bottom,benchTutor.bottom));
  if(width>900){
   const inspector=await box(page,'#bench-host > .inspector'),footer=await box(page,'.bench-stage-footer .button');
   ok(`${route}: bench panel clears both launchers by 16px`,closeEnough(benchTutor.top-inspector.bottom,16)&&closeEnough(benchBook.top-inspector.bottom,16));
   ok(`${route}: tutor follows instrument panel right edge`,closeEnough(benchTutor.right,inspector.right));
   ok(`${route}: continue action stays inside panel`,footer.bottom<=inspector.bottom);
   if(height<=600){const scrolled=await page.locator('#bench-host .bench-inspector-body').evaluate(el=>{el.scrollTop=el.scrollHeight;return {scrollable:el.scrollHeight>el.clientHeight,top:el.scrollTop};});ok(`${route}: short-window panel scrolls`,scrolled.scrollable&&scrolled.top>0);}
  }
  await page.locator('#notebook-launcher').click();await page.locator('#notebook-page-report').waitFor();
  ok(`${route}: launchers stay aligned when report opens`,await aligned(page));
  ok(`${route}: notebook still has five pages`,JSON.stringify(await page.locator('[data-notebook-tab]').evaluateAll(els=>els.map(el=>el.dataset.notebookTab)))===JSON.stringify(['report','compare','Pei2019','Zhang2015','Niu2024']));
  await page.locator('#tutor-launcher').click();
  ok(`${route}: tutor opens over notebook`,await page.locator('#tutor-panel').evaluate(el=>el.matches(':popover-open'))&&await page.locator('#paper-notebook').evaluate(el=>el.matches(':modal')));
  await page.locator('#close-tutor').click();
  await page.locator('#notebook-launcher').evaluate(el=>el.blur());await page.locator('[data-notebook-close]').click();
  ok(`${route}: launchers stay aligned after report closes`,await aligned(page));
  ok(`${route}: notebook close restores focus`,await page.locator('#notebook-launcher').evaluate(el=>el===document.activeElement));
  ok(`${route}: no horizontal overflow`,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  ok(`${route}: no framework overlay`,await page.locator('vite-error-overlay,nextjs-portal').count()===0);
  await context.close();
 }
 for(const width of [1536,1280,901,390,320]){
  const state=fixture('R1'),run=state.current;run.operation='sampled';run.samples=[{id:'S01',group:'实验组',plannedTime:30,observation:null,quantitative_result:null}];run.analysisReviewed=true;run.stage=5;
  const context=await browser.newContext({viewport:{width,height:width<600?844:720},reducedMotion:'reduce'}),page=await context.newPage();
  page.on('pageerror',error=>errors.push(`later/${width}: ${error.message}`));
  await page.addInitScript(({key,state})=>{try{if(window===window.top&&window.localStorage)window.localStorage.setItem(key,JSON.stringify(state));}catch{}},{key:STORAGE_KEY,state});
  await page.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  for(const [hash,selector] of [['#/stage/5','.literature-analysis'],['#/stage/6','.nb-entry']]){
   await page.goto(base+hash);await page.locator(selector).waitFor();
   ok(`${hash}/${width}: later-stage launchers aligned`,await aligned(page));
   await page.evaluate(()=>{document.querySelector('main').scrollTop=300;window.scrollTo(0,300);});await page.waitForTimeout(80);
   ok(`${hash}/${width}: scrolling keeps launchers aligned`,await aligned(page));
   await page.locator('#notebook-launcher').click();await page.locator('#notebook-page-report').waitFor();
   ok(`${hash}/${width}: modal keeps launcher alignment`,await aligned(page));
   await page.locator('[data-notebook-close]').click();
  }
  await page.setViewportSize({width:width===320?390:Math.max(320,width-100),height:width<600?844:720});await page.waitForTimeout(120);
  ok(`${width}: resizing keeps launcher alignment`,await aligned(page));await context.close();
 }
 for(const [path,heading] of [['case.html','.case-hero'],['data.html','.data-hero'],['components.html','#controls']]){
  const context=await browser.newContext({viewport:{width:1280,height:720}}),page=await context.newPage();
  page.on('pageerror',error=>errors.push(`${path}: ${error.message}`));
  page.on('console',msg=>{if(msg.type()==='error'&&!msg.text().includes('net::ERR_ABORTED'))errors.push(`${path}: ${msg.text()}`);});
  await page.goto(new URL(path,base).href);await page.locator(heading).waitFor();const original=page.url();
  await page.locator('#nav-home').click();ok(`${path}: return asks confirmation`,await page.locator('#home-confirm-dialog').evaluate(el=>el.matches(':modal')));
  await page.keyboard.press('Escape');ok(`${path}: Escape preserves document`,page.url()===original);
  await page.locator('#nav-home').click();await page.locator('#home-confirm-dialog [value=confirm]').click();await page.waitForURL('**/index.html#/home');
  ok(`${path}: confirmed return opens overview`,page.url().endsWith('#/home'));
  await context.close();
 }
 for(const width of [375,320])for(const [hash,heading] of [['#/bad-address','.fg-empty'],['#/records','.record-toolbar'],['#/papers','.study-matrix']]){
  const context=await browser.newContext({viewport:{width,height:812},hasTouch:true,isMobile:true}),page=await context.newPage();
  page.on('pageerror',error=>errors.push(`${hash}/${width}: ${error.message}`));
  page.on('console',msg=>{if(msg.type()==='error'&&!msg.text().includes('net::ERR_ABORTED'))errors.push(`${hash}/${width}: ${msg.text()}`);});
  await page.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  await page.goto(base+hash);await page.locator(heading).waitFor();
  const controls=await box(page,'.fg-site-controls'),book=await box(page,'#notebook-launcher');
  ok(`${hash}/${width}: left controls clear notebook`,book.left-controls.right>=15);
  await page.locator('#workspace-more').click();ok(`${hash}/${width}: more is clickable`,await page.locator('#workspace-menu').evaluate(el=>el.matches(':popover-open')));
  await page.keyboard.press('Escape');await context.close();
 }
 if(errors.length)console.error(JSON.stringify(errors));
 ok('no application errors',errors.length===0);
 await fs.writeFile(`${output}/checks.json`,JSON.stringify({checks,errors},null,2));
 console.log(JSON.stringify({checks:checks.length,errors,output}));
}finally{await browser.close();}
