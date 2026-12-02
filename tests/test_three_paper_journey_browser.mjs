// TASK-083: no-model journey; instrument actions are real UI actions.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {STORAGE_KEY,hydrate} from '../portal/legacy/student/lab-state.js';
import {assembleInstrument,configureInstrument,completeInstrument} from './test_v53_bench_helpers.mjs';

const url=process.env.FRONTEND_URL||'http://127.0.0.1:8789/';
const out=process.env.QA_OUTPUT||'/tmp/flavoglycolab-task-078';await fs.mkdir(out,{recursive:true});
const content=JSON.parse(await fs.readFile(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url),'utf8'));
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
const checks=[],errors=[];const ok=(name,value)=>{assert.ok(value,name);checks.push(name);};
const source={R1:'Pei2019',R2:'Zhang2015',R3:'Niu2024'};
const group={R1:'R1-STD',R2:'R2-STD',R3:'R3-FEED-10'};
const analyses={R1:[['PEI2019-TEXT-IDENT',''],['PEI2019-T02','CALC-R1-03']],R2:[['ZHANG2015-F04A',''],['ZHANG2015-TEXT-060','CALC-R2-01']],R3:[['NIU24-F02-B-LCMS',''],['NIU24-F05-FEED48H','CALC-R3-FEED-10']]};
const passage='This is a controlled test passage, not an assertion about the original article.';
const saved=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),STORAGE_KEY);

try{
 for(const [width,height] of [[1536,960],[390,844]]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:width===390}),p=await ctx.newPage();p.setDefaultTimeout(15000);
  p.on('pageerror',error=>errors.push(error.message));p.on('console',message=>{if(message.type()==='error'&&!message.text().includes('net::ERR_ABORTED')&&!message.text().includes('status of 502'))errors.push(message.text());});
  let reviewMode='unavailable';
  await p.route('**/api/tutor',async route=>{
    const request=route.request().postDataJSON(),record=content.sources.find(x=>x.source_id===source[request.route]);
    if(reviewMode==='unavailable')return route.fulfill({status:502,json:{error:'受控故障：AI 摘录核对服务不可用'}});
    if(reviewMode==='delay')await new Promise(resolve=>setTimeout(resolve,450));
    return route.fulfill({json:{mode:'model',accepted:reviewMode!=='reject',source_id:record?.source_id,source_sha256:record?.source_sha256,pages:[1],evidence:request.excerpt,answer:reviewMode==='reject'?'受控拒绝':'受控通过'}});
  });
  await p.goto(url+'#/intro/1');await p.locator('[data-action=intro-next]').click();await p.locator('[data-action=intro-next]').click();await p.locator('[data-action=intro-enter]').click();
  ok(`${width} page identity and notebook entry`,(await p.title()).includes('FlavoGlycoLab')&&await p.locator('main [data-notebook=report]').count()===1);
  await p.locator('#notebook-launcher').click();await p.locator('#notebook-page-report').waitFor();
  ok(`${width} report begins with purpose and registered source sections`,(await p.locator('#nb-purpose').innerText()).includes('比较')&&await p.locator('.guided-report-locked').count()===0&&(await p.locator('#nb-principle').innerText()).includes('Pei 等 · 2019'));
  ok(`${width} report explains comparison progress without review gates`,(await p.locator('#nb-final').innerText()).includes('完成三篇的操作与文献数据分析'));
  await p.locator('[data-nb="reportInfo.name"]').fill('测试学生');
  await p.screenshot({path:`${out}/report-${width}.png`});
  await p.locator('[data-notebook-tab=compare]').click();ok(`${width} comparison available`,await p.locator('#notebook-page-compare').isVisible());
  await p.locator('[data-notebook-tab=Zhang2015]').click();await p.locator('[data-paper-start=R2]').click();
  ok(`${width} original paper title and collapsible digest are present`,(await p.locator('#notebook-page-Zhang2015 .notebook-article-title').textContent()).includes('Biotransformation of rutin')&&!(await p.locator('#notebook-page-Zhang2015 .notebook-digest-toggle').evaluate(el=>el.open)));
  ok(`${width} principle guidance identifies the right paper section`,(await p.locator('.paper-task').first().innerText()).includes('PDF 第1—2页'));
  await p.locator('[data-paper-hint=principle]').click();ok(`${width} tutor opens with the specific reading task`,await p.locator('#tutor-panel').evaluate(el=>el.matches(':popover-open'))&&(await p.locator('#question').inputValue()).includes('实验原理'));await p.locator('#close-tutor').click();
  reviewMode='unavailable';await p.locator('[data-paper-excerpt=principle]').fill(passage);await p.locator('[data-paper-review=principle]').click();
  await p.getByText('受控故障：AI 摘录核对服务不可用').waitFor();ok(`${width} unavailable optional model retains excerpt and leaves the plan path available`,(await saved(p)).current.notebook.reading.principle.draft===passage&&!(await saved(p)).current.notebook.reading.principle.review&&await p.locator('[data-nb=\"plan.conditionGroupId\"]').count()===1);
  await p.locator('[data-paper-excerpt=principle]').fill(passage+' edited');ok(`${width} editing an unchecked excerpt does not block the workflow`,!(await saved(p)).current.notebook.reading.principle.review);
  const order=['R2','R3','R1'];
  for(const routeId of order){
    if(routeId!=='R2')await p.locator(`.paper-next [data-paper-start=${routeId}]`).click();
    await p.locator('[data-nb="plan.conditionGroupId"]').waitFor();
    ok(`${width} ${routeId} plan appears without any model review`,await p.locator('[data-action=nb-confirm]').count()===1&&!(await saved(p)).current.notebook.reading.scheme.review);
    await p.locator('[data-nb="plan.conditionGroupId"]').selectOption(routeId==='R3'&&width===390?'R3-FEED-4':group[routeId]);await p.locator('[data-nb="plan.control"]').selectOption('negative');
    if(routeId==='R2'){await p.locator('.paper-plan details > summary').click();ok(`${width} R2 uses the documented 5% method while showing the conflict`,await p.locator('[data-nb="plan.dmso"]').inputValue()==='5'&&(await p.locator('.paper-plan').innerText()).includes('0.5%'));}
    ok(`${width} ${routeId} the prewritten inquiry is visible in the plan`,(await p.locator('.paper-plan').innerText()).includes('预设探究：'));
    ok(`${width} ${routeId} planned but not executed`,(await saved(p)).current.samples.length===0&&!(await saved(p)).current.benchV53);
    await p.screenshot({path:`${out}/paper-${routeId}-${width}.png`});
    await p.locator('[data-action=nb-confirm]').click();await p.locator('#bench-host').waitFor();
    await assembleInstrument(p,routeId);
    if(width===1536&&routeId==='R2'){
      await p.locator('#notebook-launcher').click();await p.locator('[data-notebook-tab=Niu2024]').click();await p.locator('[data-paper-start=R3]').click();
      let partial=hydrate(JSON.stringify(await saved(p)));ok('switching mid-experiment preserves the actual first-route actions',partial.current.journeyRuns.R2.benchV53.logs.length>0&&partial.current.journeyRuns.R2.planConfirmed);
      await p.locator('[data-notebook-tab=Zhang2015]').click();await p.locator('[data-paper-start=R2]').click();await p.locator('[data-notebook-close]').click();await p.locator('#bench-host').waitFor();
      partial=await saved(p);ok('returning to the first route restores its instrument state',partial.current.route==='R2'&&partial.current.benchV53.logs.length>0);
    }
    await configureInstrument(p);await completeInstrument(p,routeId);
    await p.locator('[data-action=bench-continue]').click();await p.locator('[data-paper-evidence]').waitFor();
    ok(`${width} ${routeId} genuine UI actions produce only one unmeasured sample`,(await saved(p)).current.operation==='sampled'&&(await saved(p)).current.samples.length===1&&(await saved(p)).current.samples[0].observation===null);
    if(routeId==='R3'&&width===390)ok('mobile R3 uses its selected 4 g/L feed plan',(await saved(p)).current.benchV53.added.qfeed.amount===4);
    ok(`${width} ${routeId} result analysis opens without an AI excerpt check`,!(await saved(p)).current.notebook.reading.results.review);
    for(const [evidence,formula] of analyses[routeId]){
      await p.locator('[data-paper-evidence]').selectOption(evidence);await p.locator('[data-paper-summarize]').click();
      if(formula)await p.locator('#paper-notebook [data-nb="analysis.calculationId"]').selectOption(routeId==='R3'&&width===390?'CALC-R3-FEED-04':formula);
      await p.locator('#paper-notebook #nb-analysis [type=submit]').click();
    }
    await p.locator('#paper-notebook [data-action=nb-to-final]').click();
    await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).current.analysisReviewed,STORAGE_KEY);
    const run=(await saved(p)).current;ok(`${width} ${routeId} analysis and source retained without review`,run.notebook.analysis.entries.length===2&&run.notebook.reading.results.review===null);
    if(routeId!=='R1')ok(`${width} ${routeId} comparison awaits the other routes`,!(await p.locator('#notebook-page-report').isVisible()));
  }
  {
    await p.locator('#notebook-page-report').waitFor();let state=await saved(p);let restored=hydrate(JSON.stringify(state));
    ok('all three no-review routes completed and restored',Object.keys(restored.current.journeyRuns).length===2&&['R1','R2','R3'].every(id=>{const route=restored.current.route===id?restored.current:restored.current.journeyRuns[id];return route.analysisReviewed&&route.notebook.reading.principle.review===null&&route.notebook.reading.scheme.review===null&&route.notebook.reading.results.review===null;}));
    ok(`${width} report identity survives route changes`,restored.current.notebook.reportInfo.name==='测试学生');
    ok('final comparison is visible only after three',!(await p.locator('#nb-final').innerText()).includes('完成三篇')&&(await p.locator('#nb-final').innerText()).includes('证据局限'));
    ok(`${width} final comparison contains all three routes`,await p.locator('#nb-final tbody tr').count()===3);
    await p.locator('[data-nb-anchor=final]').click();
    await p.screenshot({path:`${out}/completed-report-${width}.png`});
    const download=p.waitForEvent('download');await p.locator('[data-action=nb-export-report]').click();const md=await fs.readFile(await(await download).path(),'utf8');ok('report export contains all three sources and no invented observations',['Pei2019','Zhang2015','Niu2024'].every(id=>md.includes(id))&&md.includes('不代表本次样品实测'));
    await p.evaluate(()=>window.print=()=>{});await p.locator('[data-action=nb-print]').click();ok('print uses the completed report without controls',await p.locator('.nb-print-view input,.nb-print-view textarea,.nb-print-view button').count()===0&&(await p.locator('.nb-print-view').innerText()).includes('三篇实验比较与结论'));
    await p.locator('[data-action=nb-submit]').click();state=await saved(p);restored=hydrate(JSON.stringify(state));
    ok('frozen report includes three separate executions',Object.keys(restored.current.notebook.finalSubmission.execution.journey).length===3);
    ok('no fabricated measurements in any route',['R1','R2','R3'].every(id=>restored.current.notebook.finalSubmission.execution.journey[id].samples.every(s=>s.observation===null&&s.quantitative_result===null)));
    await p.reload();await p.locator('#notebook-launcher').click();ok('submitted report survives reload',(await p.locator('#notebook-page-report').innerText()).includes('报告已保存'));
    await p.locator('[data-notebook-tab=Pei2019]').click();await p.locator('[data-paper-excerpt=results]').fill(passage+' edited after submission');
    state=await saved(p);restored=hydrate(JSON.stringify(state));ok('editing an optional excerpt after submission leaves the report and execution intact',restored.current.notebook.finalSubmission&&restored.current.planConfirmed&&restored.current.operation==='sampled'&&restored.records.some(x=>x.notebook.finalSubmission));
    await p.locator('[data-paper-excerpt=scheme]').fill(passage+' changed scheme');state=await saved(p);restored=hydrate(JSON.stringify(state));ok('editing an unreviewed scheme keeps the confirmed plan and saved execution',restored.current.planConfirmed&&restored.current.operation==='sampled'&&restored.current.notebook.finalSubmission);
  }
  ok(`${width} no horizontal overflow`,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  ok(`${width} no framework overlay`,await p.locator('vite-error-overlay,nextjs-portal').count()===0);await ctx.close();
 }
 if(errors.length)console.error('Application errors:',JSON.stringify(errors));ok('no application console errors',errors.length===0);
 await fs.writeFile(out+'/checks.json',JSON.stringify({url,checks,errors},null,2));console.log(JSON.stringify({checks:checks.length,errors,out}));
}finally{await browser.close();}
