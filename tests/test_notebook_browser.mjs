// TASK-069: real forms and instrument actions. AI is controlled, never scientific validation.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {STORAGE_KEY,freshState,hydrate,markdownRecord,exportPayload} from '../portal/legacy/student/lab-state.js';
import {assembleInstrument,doseInstrument,configureInstrument,completeInstrument,instrument,selectInstrument,instrumentAction} from './test_v53_bench_helpers.mjs';
const url=process.env.FRONTEND_URL||'http://127.0.0.1:8786/';
const out=process.env.QA_OUTPUT||'/tmp/flavoglycolab-task-069/browser';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
const checks=[],errors=[];const ok=(name,value)=>{assert.ok(value,name);checks.push(name);};
const store=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),STORAGE_KEY);
async function fill(p,path,value){const el=p.locator(`[data-nb="${path}"]:visible`).first();if(await el.evaluate(e=>e.tagName==='SELECT'))await el.selectOption(value);else await el.fill(value);}
const plans={R1:{conditionGroupId:'R1-STD',volume:'0.1',concentration:'1.25',temperature:'35',ph:'7.5',duration:'30',samples:'0,30',control:'both',ugtActivity:'70',susActivity:'120',scale:'standard_100uL',feedSchedule:'none',buffer:'phosphate_50mM',dmso:'10'},R2:{conditionGroupId:'R2-STD',volume:'10',concentration:'20',temperature:'55',ph:'6.5',duration:'90',samples:'0,30,90',control:'both',enzymeActivity:'1200',scale:'rutin_10mL',feedSchedule:'none',buffer:'phosphate_50mM',dmso:'5'},R3:{conditionGroupId:'R3-FEED-10',volume:'unknown',concentration:'10',temperature:'37',ph:'unknown',duration:'2880',samples:'0,2880',control:'negative',scale:'shake_flask',feedSchedule:'quercetin_10g_l_after_12h',strain:'BS400G'}};
if(process.env.QA_R3_FEED==='4')Object.assign(plans.R3,{conditionGroupId:'R3-FEED-4',concentration:'4',feedSchedule:'quercetin_4g_l_after_12h'});
const analysisItems={R1:[['PEI2019-TEXT-IDENT',''],['PEI2019-T02','CALC-R1-03']],R2:[['ZHANG2015-F04A',''],['ZHANG2015-TEXT-060','CALC-R2-01']],R3:[['NIU24-F02-B-LCMS',''],['NIU24-F05-FEED48H','CALC-R3-FEED-10']]};
const core={R1:'PEI2019-T02',R2:'ZHANG2015-TEXT-060',R3:'NIU24-F05-FEED48H'};
try{
 for(const [width,height] of (process.env.QA_WIDTHS?JSON.parse(process.env.QA_WIDTHS):[[1536,960],[1280,720],[390,844]]))for(const route of (process.env.QA_ROUTES?process.env.QA_ROUTES.split(','):['R1','R2','R3'])){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:width===390,reducedMotion:'reduce'}),p=await ctx.newPage();p.setDefaultTimeout(12000);
  const legacy=freshState();delete legacy.current.journeyVersion;delete legacy.current.journeyRuns;legacy.current.notebook.guidedReading=false;legacy.current.notebook.checks.purposeProduct='isoquercitrin';
  await p.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state));},{key:STORAGE_KEY,state:legacy});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::ERR_ABORTED'))errors.push(m.text());});
  await p.route('**/api/health',r=>r.fulfill({json:{configured:true}}));
  let unavailable=false;
  await p.route('**/api/tutor',r=>{const v=r.request().postDataJSON();return r.fulfill({json:unavailable?{mode:'eval_unparsed'}:v.section==='grade'?{mode:'model',reportFingerprint:v.reportFingerprint,grading:{ratio:1,reason:'受控语义要点完整',hitCount:2,criteriaCount:2}}:{mode:'model',answer:'已关联当前问题；请补充同组来源定位并保留原文冲突。'}});});
  await p.goto(url+'#/intro/1');await p.locator('[data-action=intro-next]').waitFor();ok(`${width} ${route} page identity`,(await p.title()).includes('FlavoGlycoLab'));
  ok('no retired intro choices',await p.locator('.intro-choice').count()===0);
  await p.locator('[data-action=intro-next]').click();await p.locator('[data-action=intro-next]').click();await p.locator('[data-action=intro-enter]').click();await p.locator('[data-notebook=report]').click();await p.locator('.experiment-notebook').waitFor();
  ok('seven blank preview sections',await p.locator('section.nb-section').count()===7&&await p.locator('[data-nb="sections.purpose"]').inputValue()==='');
  await p.locator('[data-notebook-close]').click();await p.locator('[data-notebook=report]').click();
  await p.locator('#nb-settings > summary').click();await p.locator(`[data-choose-route="${route}"]`).click();
  for(const [i,id] of ['purpose','principle','comparison','reactionSystem','questions','conditions','procedure'].entries()){
   await fill(p,'sections.'+id,`${route} ${id}：依据原文的实验组与对照，保留单位和证据局限；文献数据不属于本次观测。`);
   if(['comparison','reactionSystem','conditions'].includes(id)){const sid={R1:'Pei2019',R2:'Zhang2015',R3:'Niu2024'}[route];await p.locator(`[data-nb="sources.${id}"][value="${sid}"]`).check();}
  }
  for(const [k,v] of Object.entries(plans[route]))await fill(p,'plan.'+k,v);
  await fill(p,'plan.sourceLocator','原文方法与图注同组核对，冲突并列记录');await fill(p,'plan.originalUnits',route==='R3'?'48 h；g/L；装液量未知':'原单位mM、mL、min；酶活U/mL与mU/mL分列');
  await fill(p,'plan.hypothesis','固定其他条件，对照文献的离散变量和可反驳判据');
  for(const [k,v] of Object.entries({groupId:plans[route].conditionGroupId,variable:route==='R1'?'GmSUS档位':route==='R2'?'60与240 min':'投料梯度',metric:'同组产物浓度与投料效率',criterion:'若增量不同，不支持线性增量假设'}))await fill(p,'inquiry.'+k,v);
  await fill(p,'calculation.mode',route==='R3'?'uncomputable':'amount');await fill(p,'calculation.value',route==='R1'?'0.125':route==='R2'?'200':'');await fill(p,'calculation.gap',route==='R3'?'生产摇瓶装液体积未给，不能算总投料量':'mmol/L × mL = μmol，核对体积基准');
  await p.locator('[data-nb="checks.purposeProduct"]').check();
  for(const id of ['identity','process'])await p.locator(`[data-nb="checks.purposeEvidence"][value="${id}"]`).check();
  await fill(p,'checks.structureChange',route==='R2'?'remove-terminal-rhamnose':'add-3-o-glucose');await fill(p,'checks.structureSite','3-o-beta');
  for(const id of ['R1','R2','R3'])await p.locator(`[data-nb="checks.comparisonRoutes"][value="${id}"]`).check();
  for(const id of ['Pei2019','Zhang2015','Niu2024'])await p.locator(`[data-nb="checks.comparisonSources"][value="${id}"]`).check();
  for(const id of ['route','conditions','controls'])await p.locator(`[data-nb="checks.reviewChecklist"][value="${id}"]`).check();await fill(p,'checks.reviewOutcome','confirmed');
  ok('report has no per-section annotation requests',await p.locator('[data-nb-comment]').count()===0);await p.locator('#nb-settings > summary').click();
  await p.reload();await p.locator('#notebook-launcher').click();await p.locator('.experiment-notebook').waitFor();ok('draft survives reload',(await store(p)).current.notebook.plan.volume===plans[route].volume);
  await p.locator('[data-action=nb-confirm]').click();await p.locator('#bench-host').waitFor();const r=(await store(p)).current;
  ok('confirmation performs no actions',!r.benchV53&&r.samples.length===0&&r.planConfirmed);
  await p.reload();await p.locator('#bench-host').waitFor();ok('confirmed plan resumes without invented execution',(await store(p)).current.planConfirmed&&!(await store(p)).current.benchV53);
  ok('process has no scores',await p.locator('.score-summary,.task-score').count()===0&&!(await p.locator('main').innerText()).includes('/ 100'));
  ok('no theoretical quiz during operation',await p.locator('.learning-form,[data-panel=learning]').count()===0);
  await instrument(p).locator('[data-panel=plan]').click();ok('read-only plan no repeated form',await instrument(p).locator('#plan-form').count()===0&&await instrument(p).locator('.nb-plan-summary').isVisible());await instrument(p).locator('[data-panel=equipment]').click();
  const step=p.locator('[data-bench-step-trigger]').first();if(await step.isVisible()){await step.focus();ok('step rail expands on keyboard focus',await p.locator('#bench-steps').evaluate(e=>e.classList.contains('is-expanded')));await p.keyboard.press('Escape');}
  await instrument(p).locator('#locate-next').click();await instrumentAction(p,'take');await instrumentAction(p,'batch-base');await instrument(p).locator('.dose-dialog').waitFor();await instrument(p).locator('[data-dose-cancel]').click();ok('cancelled addition changes no mixture',Object.keys((await store(p)).current.benchV53.added).length===0);await doseInstrument(p,'batch-base');if(route!=='R3')await doseInstrument(p,'batch-catalyst',route==='R2'?200:null);
  if(width>900){const geometry=await p.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect();return {logo:box('.fg-site-controls').bottom,status:box('.bench-status').bottom,scene:box('.scene-wrap').height,card:box('#bench-host > .inspector').bottom,tutor:box('#tutor-launcher').top,notebook:box('#notebook-launcher').top,action:box('.bench-stage-footer .button').bottom};});ok('large canvas still aligns with logo',Math.abs(geometry.logo-geometry.status)<=1&&geometry.scene>400);ok('right card clears both launchers by 16px',Math.abs(geometry.notebook-geometry.card-16)<=1&&Math.abs(geometry.tutor-geometry.card-16)<=1&&geometry.action<=geometry.card);}
  await configureInstrument(p);await completeInstrument(p,route);
  ok('real instrument path no observation',(await store(p)).current.benchV53.observations.length===0);
  await p.locator('[data-action=bench-continue]').click();await p.locator('.literature-analysis').waitFor();
  ok('complete evidence catalog visible',await p.locator('[data-evidence-id]').count()===88);
  const items=[...analysisItems[route],...['R1','R2','R3'].filter(x=>x!==route).map(x=>[core[x],''])];
  for(const [eid,calc] of items){
   await p.locator(`[data-evidence-id="${eid}"]`).click();await fill(p,'analysis.extraction','图表中变量与对照逐组对应；记录原单位、时点、峰归属和近似精度，不补造重复。');
   if(calc){await fill(p,'analysis.calculationId',calc);ok('computed literature result',await p.locator('.analysis-result').isVisible());}
   await fill(p,'analysis.interpretation',`${eid}支持同组描述性比较；不支持任意条件的外推或本次样品定量。`);await p.locator('#nb-analysis [type=submit]').click();
  }
  await fill(p,'checks.identificationEvidence',analysisItems[route][0][0]);
  await p.locator('[data-action=nb-to-final]').click();await p.locator('[data-nb="final.comparison"]').waitFor();
  for(const k of ['comparison','mechanism','improvement','conclusion','reflection'])await fill(p,'final.'+k,`${route} ${k}：三路线保留规模和时间口径，只解释已列证据，替代解释与单变量改进待验证。`);
  await fill(p,'inquiryResponse.text','依据上述离散组与初始判据回答问题；只作同组比较，结论受文献证据限制。');
  await p.locator('[data-action=nb-submit]').click();await p.locator('#nb-manual').waitFor({state:'attached'});await p.waitForFunction(k=>Object.keys(JSON.parse(localStorage.getItem(k)).current.notebook.aiGrades).length===7,STORAGE_KEY);
  ok('manual absent remains pending',(await p.locator('.nb-final-status').textContent()).includes('待评分'));
  const detail=p.locator('#nb-manual').locator('..');if(!(await detail.evaluate(e=>e.open)))await detail.locator('summary').click();
  await p.locator('#nb-manual [name=reviewer]').fill('本地录入自述，非认证教师');await p.locator('#nb-manual [name=rationale]').fill('按四项核对比较、机制、改进与综合报告，受控工程终评');
  for(const id of ['21','22','23'])await p.locator(`#nb-manual [name="${id}"]`).fill('4');for(const [key,value] of Object.entries({conclusion:6,format:2,reflection:1,engineering:1}))await p.locator(`#nb-manual [name="24-${key}"]`).fill(String(value));await p.locator('#nb-manual [type=submit]').click();
  const expectedTotal=route==='R2'?95:100; // Existing R2 source conflict keeps five system points unearned.
  ok('one final total after all reviews',(await p.locator('.nb-final-status').textContent()).includes(`最终总分：${expectedTotal} / 100`));
  if(route==='R2')ok('source conflict is not silently awarded full alignment points',(await store(p)).current.planEvidenceMatch.status==='conflict');
  const saved=await store(p),restored=hydrate(JSON.stringify(saved)),md=markdownRecord(restored.current),exported=exportPayload(restored);
  ok('same report exports',md.includes('综合实验报告')&&md.includes(items[0][0])&&md.includes(restored.current.notebook.finalSubmission.fingerprint)&&exported.current.scoring.status==='graded');
  const receipt=restored.current.notebook.analysis.entries.find(x=>x.calculationReceipt)?.calculationReceipt;ok('derived calculation and units reach the same report',receipt&&receipt.result!==null&&md.includes(String(receipt.result))&&md.includes(receipt.unit));
  ok('single actual sample',restored.current.samples.length===1&&exported.observations.length===0&&exported.quantitative_result===null);
  ok('no overflow',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));ok('no framework overlay',await p.locator('vite-error-overlay,nextjs-portal').count()===0);
  await p.screenshot({path:`${out}/${route}-${width}-report.png`});
  await fill(p,'final.reflection','修订反思：补充检测限与原始重复缺口。');
  ok('editing invalidates final and manual review',(await store(p)).current.notebook.finalSubmission===null&&!(await store(p)).current.notebook.manualReviews.some(x=>x.active));
  await ctx.close();
 }
 ok('console health',errors.length===0);
 await fs.writeFile(out+'/checks.json',JSON.stringify({url,checks,errors},null,2));console.log(JSON.stringify({checks:checks.length,errors,out}));
}finally{await browser.close();}
