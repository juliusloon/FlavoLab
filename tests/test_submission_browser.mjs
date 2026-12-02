// TASK-069 replaces retired per-question submit gates with versioned notebook requests.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {freshState,STORAGE_KEY,selectRoute,confirmNotebookPlan,hydrate} from '../portal/legacy/student/lab-state.js';
import * as NB from '../portal/legacy/student/notebook-state.js';
import {BENCH_ENGINE as E} from '../portal/legacy/student/bench/engine.js';
import {freshLegacyState} from './test_v53_bench_helpers.mjs';
const catalog=JSON.parse(await fs.readFile(new URL('../portal/legacy/student/content/literature-analysis.json',import.meta.url)));
const content=JSON.parse(await fs.readFile(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url)));
const url=process.env.FRONTEND_URL||'http://127.0.0.1:8786/';const out=process.env.QA_OUTPUT||'/tmp/flavoglycolab-task-069/submission';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
const checks=[],errors=[];const ok=(name,v)=>{assert.ok(v,name);checks.push(name);};
const store=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),STORAGE_KEY);
function fixture(final=false){
 const s=freshState(),r=s.current;delete r.journeyVersion;delete r.journeyRuns;r.notebook.guidedReading=false;selectRoute(r,'R1');r.exploration={step:4,routeChosen:true};const n=r.notebook;
 for(const id of NB.SECTION_IDS)NB.updateSection(n,id,{text:`${id}：学生自己的证据解释，不属于本次观测。`,sourceIds:['Pei2019']});
 NB.updateInquiry(n,{groupId:'R1-STD',variable:'GmSUS',metric:'产物浓度',criterion:'比较相邻增量'});
 NB.updateCalculation(n,{value:'0.125',unit:'μmol'});
 NB.updatePlan(n,{volume:'.1',concentration:'1.25',temperature:'35',ph:'7.5',duration:'30',samples:'0,30',control:'both',hypothesis:'按文献对照组检验假设',conditionGroupId:'R1-STD',ugtActivity:'70',susActivity:'120',scale:'standard_100uL',feedSchedule:'none',buffer:'phosphate_50mM',dmso:'10'});
 confirmNotebookPlan(r,content);n.execution=null;
 if(final){
  const b=E.fresh('R1'),a=(t,v)=>E.act(b,t,v);a('take');a('batch',{id:'base'});a('batch',{id:'catalyst'});a('move');a('configure',{temp:35,duration:30});a('start');a('finish');a('take');a('dose',{id:'methanol',amount:400});a('rack');a('send');a('inspect');r.benchV53=b;r.operation='sampled';r.samples=[{id:'S01',group:'实验组',plannedTime:30,observation:null,quantitative_result:null}];r.analysisReviewed=true;r.stage=5;
  for(const evidenceId of ['PEI2019-T02','ZHANG2015-TEXT-060','NIU24-F05-FEED48H'])NB.recordAnalysis(n,{evidenceId,extraction:'有来源的提取',interpretation:'仅支持文献条件组比较，非本次测量。'});
  NB.recordAnalysis(n,{evidenceId:'PEI2019-T02',calculationId:'CALC-R1-03',extraction:'相同UDP-Glc的离散组',interpretation:'仅比较已登记同组差值，不外推。'},{catalog,records:Object.fromEntries(content.data_query.records.map(x=>[x.id,x]))});
  NB.updateInquiryResponse(n,'回应原问题：离散组增量不能直接外推为线性响应。');
  NB.updateFinal(n,Object.fromEntries(NB.FINAL_FIELDS.map(x=>[x,'依据文献证据的'+x+'与边界'])));
 }
 return s;
}
async function open(state=fixture(),hash='/notebook'){
 const ctx=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'reduce'}),p=await ctx.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state));},{key:STORAGE_KEY,state});await p.route('**/api/health',r=>r.fulfill({json:{configured:true}}));await p.goto(url+'#'+hash);await p.locator('main h1').waitFor();if(hash==='/stage/6')await p.locator('[data-notebook=report]').click();if(hash==='/notebook'||hash==='/stage/6')await p.locator('#notebook-page-report').waitFor();return {ctx,p};
}
async function section(p,id){await p.locator('#nb-'+id).scrollIntoViewIfNeeded();}
try{
 {
  const {ctx,p}=await open();await section(p,'conditions');await p.locator('[data-nb="plan.temperature"]').fill('36');ok('confirmed change needs a reason',(await store(p)).current.notebook.plan.temperature==='35');
  await p.locator('#nb-deviation').fill('仅探索文献外温度，不预测结果');await p.locator('[data-nb="plan.temperature"]').fill('36');ok('reason saved and old version retained',(await store(p)).current.notebook.deviations.length===1&&(await store(p)).current.notebook.versions.length===1);
  await p.locator('[data-action=nb-confirm]').click();await p.locator('#bench-host').waitFor();let r=(await store(p)).current;ok('changed conditions only return reference status',r.planEvidenceMatch.status==='mismatch'&&!r.benchV53&&r.samples.length===0);await ctx.close();
 }
 {
  const old=fixture();NB.addAnnotation(old.current.notebook,{sectionId:'purpose',annotationId:'old-note',text:'历史批注保持原文'});
  const {ctx,p}=await open(old);let calls=0;await p.route('**/api/tutor',r=>{calls++;return r.fulfill({status:502,json:{error:'服务暂不可用'}});});
  await p.locator('[data-nb="sections.purpose"]').fill('修订正文保留历史批注');
  ok('section comment controls are removed',await p.locator('[data-nb-comment],[data-nb-cancel]').count()===0);
  ok('writing needs no AI request and preserves historical annotations',calls===0&&(await store(p)).current.notebook.annotations['old-note'].text==='历史批注保持原文');
  ok('historical annotation remains saved without the removed process panel',await p.locator('#nb-record-history').count()===0&&(await store(p)).current.notebook.annotations['old-note'].text==='历史批注保持原文'&&!(await p.locator('.nb-report-paper').innerText()).includes('历史批注保持原文'));
  await ctx.close();
 }
 {
  const {ctx,p}=await open();await p.route('**/api/tutor',r=>r.fulfill({status:502,json:{error:'服务暂不可用'}}));ok('writing is available without AI',(await p.locator('[data-nb="sections.purpose"]').inputValue()).includes('学生自己'));
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('quota','QuotaExceededError');};});await p.locator('[data-nb="sections.purpose"]').fill('存储失败时仍能导出的正文');await p.waitForFunction(()=>document.querySelector('#save-status').textContent.includes('保存失败'));
  const download=p.waitForEvent('download');await p.locator('[data-action=nb-export-report]').click();const file=await(await download).path();ok('storage failure still exports in-memory prose',(await fs.readFile(file,'utf8')).includes('存储失败时仍能导出的正文'));
  await p.evaluate(()=>window.print=()=>{});await p.locator('[data-action=nb-print]').click();ok('print contains same report',(await p.locator('.nb-print-view').textContent()).includes('存储失败时仍能导出的正文'));await ctx.close();
 }
 {
  const {ctx,p}=await open(fixture(true),'/stage/6');let calls=0,release;let hold=true;
  await p.route('**/api/tutor',async r=>{calls++;const v=r.request().postDataJSON();if(hold)await new Promise(resolve=>release=resolve);await r.fulfill({json:{mode:'model',reportFingerprint:v.reportFingerprint,grading:{ratio:.5,reason:'受控部分要点',hitCount:1,criteriaCount:2}}}).catch(()=>{});});
  await p.locator('[data-action=nb-submit]').click();await p.waitForFunction(()=>!!document.querySelector('[data-action=nb-grade]'));
  await p.locator('[data-action=nb-grade]').click();ok('double request suppressed',calls===1);
  await p.locator('[data-nb="final.reflection"]').fill('请求中修改终稿，旧回复不得追认');hold=false;release();await p.waitForTimeout(100);ok('old final reply not applied',Object.keys((await store(p)).current.notebook.aiGrades).length===0&&(await store(p)).current.notebook.finalSubmission===null);
  await p.locator('[data-action=nb-submit]').click();await p.waitForFunction(k=>Object.keys(JSON.parse(localStorage.getItem(k)).current.notebook.aiGrades).length===7,STORAGE_KEY);ok('partial semantic grades preserved while manual pending',(await p.locator('.nb-final-status').textContent()).includes('待评分')&&Object.values((await store(p)).current.notebook.aiGrades).every(x=>x.ratio===.5));
  const d=p.waitForEvent('download');await p.locator('[data-action=nb-review-export]').click();const review=JSON.parse(await fs.readFile(await(await d).path(),'utf8'));ok('offline reviewer gets fingerprint, grades and actual logs',review.report.fingerprint.startsWith('fnv1a64:')&&review.execution.bench.logs.length>0&&Object.keys(review.aiGrades).length===7);
  await ctx.close();
 }
 {
  const {ctx,p}=await open(fixture(true),'/stage/6');let unlock;const gate=new Promise(resolve=>unlock=resolve);
  await p.route('**/api/tutor',async r=>{await gate;const v=r.request().postDataJSON();await r.fulfill({json:{mode:'model',reportFingerprint:v.reportFingerprint,grading:{ratio:1,reason:'受控完整要点',hitCount:2,criteriaCount:2}}});});
  await p.locator('[data-action=nb-submit]').click();const form=p.locator('#nb-manual');await form.waitFor({state:'attached'});await form.locator('..').locator('summary').click();await form.locator('[name=reviewer]').fill('智能评价返回前填写的终评草稿');
  const positions=await p.locator('#notebook-page-report').evaluate(el=>{el.querySelector('.nb-report-reader').scrollTop=380;return [...el.querySelectorAll('[data-nb-scroll]')].map(pane=>pane.scrollTop);});
  unlock();await p.waitForFunction(k=>Object.keys(JSON.parse(localStorage.getItem(k)).current.notebook.aiGrades).length===7,STORAGE_KEY);await p.waitForFunction(()=>document.querySelector('#nb-manual [name=reviewer]')?.value==='智能评价返回前填写的终评草稿');
  ok('async grade refresh preserves manual draft on same report fingerprint',await form.locator('[name=reviewer]').inputValue()==='智能评价返回前填写的终评草稿');
  ok('async review keeps disclosure and both scroll positions',await p.locator('#nb-manual-review').evaluate(el=>el.open)&&(await p.locator('[data-nb-scroll]').evaluateAll(els=>els.map(el=>el.scrollTop))).every((top,i)=>Math.abs(top-positions[i])<=1));await ctx.close();
 }
 {
  const legacy=freshLegacyState();legacy.current.paperNotes={Pei2019:'旧阅读笔记不可丢'};const {ctx,p}=await open(legacy,'/stage/1');await p.locator('[data-action=nb-upgrade]').click();await p.locator('.experiment-notebook').waitFor();const s=await store(p);ok('legacy upgrade archives old scoring without invented history',s.records[0].scoringVersion==='practice-100-v1'&&s.current.scoringVersion==='notebook-100-v1'&&s.current.paperNotes.Pei2019==='旧阅读笔记不可丢'&&!s.current.benchV53);ok('upgraded archive round trips',hydrate(JSON.stringify(s)).records.length===1);await ctx.close();
 }
 {
  const {ctx,p}=await open(freshLegacyState(),'/notebook');await p.locator('#notebook-page-report [data-action=nb-upgrade]').click();await p.locator('#notebook-page-report .experiment-notebook').waitFor();
  ok('legacy upgrade inside the first tab refreshes even on the same URL',(await store(p)).current.scoringVersion==='notebook-100-v1'&&await p.locator('.experiment-notebook').count()===1);await ctx.close();
 }
 ok('no page runtime errors',errors.length===0);await fs.writeFile(out+'/checks.json',JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({checks:checks.length,errors,out}));
}finally{await browser.close();}
