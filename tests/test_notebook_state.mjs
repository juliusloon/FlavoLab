import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const fixtureContent=JSON.parse(fs.readFileSync(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url)));
const fixtureCatalog=JSON.parse(fs.readFileSync(new URL('../portal/legacy/student/content/literature-analysis.json',import.meta.url)));
const fixtureContext={catalog:fixtureCatalog,records:Object.fromEntries(fixtureContent.data_query.records.map(x=>[x.id,x]))};
import {freshRun,hydrate,exportPayload,markdownRecord,selectRoute} from '../portal/legacy/student/lab-state.js';

const notebookModule = await import('../portal/legacy/student/notebook-state.js').catch(() => null);
const requireModule = () => assert.ok(notebookModule, 'notebook-state.js must provide the report lifecycle');

function completeDraft(route='R1') {
  const n=notebookModule.freshNotebook(route);
  for(const section of ['purpose','principle','comparison','reactionSystem','questions','conditions','procedure']) {
    notebookModule.updateSection(n,section,{text:`${section} 的学生分析与来源说明`,sourceIds:[route==='R1'?'Pei2019':route==='R2'?'Zhang2015':'Niu2024']});
  }
  notebookModule.updateInquiry(n,{groupId:`${route}-STD`,variable:'文献中的离散变量',metric:'产物浓度',criterion:'比较同一文献实验组并说明边界'});
  notebookModule.updateCalculation(n,{mode:route==='R3'?'uncomputable':'amount',value:route==='R1'?'0.125':route==='R2'?'200':'',unit:'μmol',gap:route==='R3'?'缺生产摇瓶装液量':''});
  notebookModule.updatePlan(n,{volume:route==='R1'?'0.1':'10',concentration:route==='R1'?'1.25':'20',temperature:route==='R3'?'37':route==='R2'?'55':'35',ph:route==='R3'?'7':route==='R2'?'6.5':'7.5',duration:route==='R3'?'2880':route==='R2'?'90':'30',samples:route==='R3'?'0,2880':'0,30',control:route==='R3'?'negative':'both',hypothesis:'回应第九步的文献问题',conditionGroupId:`${route}-STD`,ugtActivity:route==='R1'?'70':'',susActivity:route==='R1'?'120':'',enzymeActivity:route==='R2'?'1200':''});
  notebookModule.updatePlan(n,route==='R1'?{scale:'standard_100uL',feedSchedule:'none',buffer:'phosphate_50mM',dmso:'10'}:route==='R2'?{scale:'rutin_10mL',feedSchedule:'none',buffer:'phosphate_50mM',dmso:'5'}:{});
  return n;
}

function completeSmart(n) {
  for(const id of ['04','06','09','12','13','18','20']) notebookModule.recordSmartGrade(n,id,{ratio:1,reason:'语义要点完整',hitCount:2,criteriaCount:2});
}
function prepareFinal(n,response=true) {
  notebookModule.recordAnalysis(n,{evidenceId:'PEI2019-T02',calculationId:'CALC-R1-03',interpretation:'相同UDP-Glc下比较GmSUS组；不能外推。'},fixtureContext);
  if(response)notebookModule.updateInquiryResponse(n,'回应初始问题：仅比较同组离散增量，不外推。');
  completeSmart(n);
}

test('fresh notebook has seven empty sections and never creates observations',()=>{
  requireModule();
  const n=notebookModule.freshNotebook('R1');
  assert.deepEqual(Object.keys(n.sections),['purpose','principle','comparison','reactionSystem','questions','conditions','procedure']);
  assert.ok(Object.values(n.sections).every(section=>section.text===''));
  assert.equal(n.confirmedVersion,null);
  assert.equal(n.finalSubmission,null);
  assert.equal(n.observations,undefined);
});

test('confirmation freezes one sourced plan and report version without a word-count gate',()=>{
  requireModule();
  const n=completeDraft();
  const confirmed=notebookModule.confirmNotebook(n,'R1');
  assert.equal(confirmed.version,1);
  assert.ok(confirmed.fingerprint);
  assert.equal(n.confirmedVersion.fingerprint,confirmed.fingerprint);
  assert.equal(n.plan.conditionGroupId,'R1-STD');
  assert.equal(n.versions.length,1);
  assert.equal(n.sections.purpose.text,'purpose 的学生分析与来源说明');
});

test('R3 missing flask volume is an honest uncomputable calculation, not zero',()=>{
  requireModule();
  const n=completeDraft('R3');
  const confirmed=notebookModule.confirmNotebook(n,'R3');
  assert.equal(confirmed.version,1);
  assert.equal(n.calculation.mode,'uncomputable');
  assert.match(n.calculation.gap,/装液量/);
  assert.notEqual(n.calculation.value,0);
});

test('editing a submitted report creates a new revision and detaches old manual review',()=>{
  requireModule();
  const n=completeDraft();
  notebookModule.confirmNotebook(n,'R1');
  prepareFinal(n);
  const submission=notebookModule.submitNotebook(n,{comparison:'三路线按规模比较',mechanism:'双酶机制与替代解释',improvement:'只改变补酶并保留对照',conclusion:'只支持文献组结论',reflection:'仍需原始重复'});
  completeSmart(n);
  notebookModule.addManualReview(n,{reportFingerprint:submission.fingerprint,reviewer:'本地录入人自述',scores:{'21':4,'22':4,'23':4,'24':10},rationale:'逐项人工回填'});
  assert.equal(notebookModule.notebookScoreStatus(n),'graded');
  notebookModule.updateSection(n,'purpose',{text:'修订后的实验目的',sourceIds:['Pei2019']});
  assert.equal(n.finalSubmission,null);
  assert.equal(n.manualReviews.length,1);
  assert.equal(n.manualReviews[0].active,false);
  assert.equal(notebookModule.notebookScoreStatus(n),'in_progress');
  notebookModule.confirmNotebook(n,'R1');prepareFinal(n);
  const again=notebookModule.submitNotebook(n,{comparison:'新比较',mechanism:'新机制',improvement:'新改进',conclusion:'新结论',reflection:'新反思'});
  assert.notEqual(again.fingerprint,submission.fingerprint);
  assert.equal(n.versions.at(-1).kind,'final');
});

test('manual review is bounded and tied to the exact final fingerprint',()=>{
  requireModule();
  const n=completeDraft();notebookModule.confirmNotebook(n,'R1');prepareFinal(n);
  const submission=notebookModule.submitNotebook(n,{comparison:'比较',mechanism:'机制',improvement:'改进',conclusion:'结论',reflection:'反思'});
  completeSmart(n);
  assert.throws(()=>notebookModule.addManualReview(n,{reportFingerprint:'wrong',reviewer:'录入人',scores:{'21':4,'22':4,'23':4,'24':10},rationale:'依据'}),/指纹/);
  assert.throws(()=>notebookModule.addManualReview(n,{reportFingerprint:submission.fingerprint,reviewer:'录入人',scores:{'21':5,'22':4,'23':4,'24':10},rationale:'依据'}),/分值/);
  assert.equal(notebookModule.notebookScoreStatus(n),'pending_manual');
});

test('fresh runs carry notebook state; old saves retain legacy scoring and notes',()=>{
  requireModule();
  const run=freshRun();
  assert.equal(run.notebook.version,1);
  assert.equal(run.scoringVersion,'notebook-100-v1');
  const legacy=freshRun();delete legacy.notebook;delete legacy.scoringVersion;legacy.route='R1';legacy.paperNotes={Pei2019:'保留旧笔记'};
  const restored=hydrate(JSON.stringify({version:1,current:legacy,records:[],updatedAt:null}));
  assert.equal(restored.current.scoringVersion,'practice-100-v1');
  assert.equal(restored.current.paperNotes.Pei2019,'保留旧笔记');
  assert.equal(restored.current.notebook.finalSubmission,null);
  assert.equal(exportPayload(restored).observations.length,0);
  assert.match(markdownRecord(restored.current),/保留旧笔记/);
});

test('analysis drafts and submissions survive hydration without numeric literature copies',()=>{
  requireModule();
  const run=freshRun();run.route='R1';run.notebook=completeDraft('R1');notebookModule.confirmNotebook(run.notebook,'R1');
  notebookModule.saveAnalysisDraft(run.notebook,{evidenceId:'PEI2019-F02A',extraction:'40 °C为图中最高，35 °C为标准组',calculationId:'',interpretation:'不把最高点与标准条件混用'});
  const restored=hydrate(JSON.stringify({version:1,current:run,records:[],updatedAt:null}));
  assert.equal(restored.current.notebook.analysisDraft.evidenceId,'PEI2019-F02A');
  assert.match(restored.current.notebook.analysisDraft.interpretation,/标准条件/);
  assert.equal(restored.current.notebook.analysisDraft.value,undefined);
});

test('objective purpose points require structured evidence choices, not prose or admin7',async()=>{
  requireModule();
  const {taskScore}=await import('../portal/legacy/student/scoring.js');
  const run=freshRun();run.route='R1';run.notebook=completeDraft('R1');
  run.notebook.sections.purpose.text='异槲皮苷；admin7';
  assert.equal(taskScore(run,'01')[0].earned,0);
  notebookModule.updateChecks(run.notebook,{purposeProduct:'isoquercitrin',purposeEvidence:['identity','process']});
  assert.equal(taskScore(run,'01')[0].earned,2);
  assert.throws(()=>notebookModule.updateChecks(run.notebook,{purposeProduct:'admin7'}),/目标/);
});

test('confirmed plan changes require a deviation reason and retain the old version',()=>{
  requireModule();
  const n=completeDraft();notebookModule.confirmNotebook(n,'R1');
  const previous=n.confirmedVersion;
  assert.throws(()=>notebookModule.updatePlan(n,{duration:'60'}),/偏差原因/);
  notebookModule.updatePlan(n,{duration:'60'},'探索文献组外时长，只列为待验证');
  assert.equal(n.deviations.length,1);
  assert.equal(n.deviations[0].field,'duration');
  assert.match(n.deviations[0].reason,/待验证/);
  assert.equal(n.versions[0].fingerprint,previous.fingerprint);
  assert.equal(n.confirmedVersion,null);
});

test('notebook confirmation maps execution plan without performing bench actions',async()=>{
  requireModule();
  const {confirmNotebookPlan}=await import('../portal/legacy/student/lab-state.js');
  const {readFile}=await import('node:fs/promises');
  const content=JSON.parse(await readFile(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url),'utf8'));
  const run=freshRun();run.route='R1';run.notebook=completeDraft('R1');notebookModule.confirmNotebook(run.notebook,'R1');
  confirmNotebookPlan(run,content);
  assert.equal(run.planConfirmed,true);
  assert.equal(run.routeConfirmed,true);
  assert.equal(run.assemblyConfirmed,true);
  assert.equal(run.stage,3);
  assert.equal(run.plan.volume,'0.1');
  assert.equal(run.plan.conditionGroupId,'R1-STD');
  assert.deepEqual(run.materials,{substrate:'quercetin',catalyst:'ugt',donor:'regeneration'});
  assert.equal(run.benchV53,undefined);
  assert.equal(run.samples.length,0);
  assert.equal(run.scoringVersion,'notebook-100-v1');
});

test('arbitrary calculation ids cannot produce verified objective credit',async()=>{
 const n=completeDraft();notebookModule.recordAnalysis(n,{evidenceId:'made-up',extraction:'乱填的数字',calculationId:'CALC-R1-01',interpretation:'随意的文本'});
 const run=freshRun();run.route='R1';run.notebook=n;
 const {taskScore}=await import('../portal/legacy/student/scoring.js');assert.equal(taskScore(run,'19')[0].earned,0);
});
test('corrupt manual marks and stale final revisions fail hydration',()=>{
 const n=completeDraft();notebookModule.confirmNotebook(n,'R1');prepareFinal(n);const final=notebookModule.submitNotebook(n,{comparison:'比较',mechanism:'解释',improvement:'改进',conclusion:'结论',reflection:'反思'});
 notebookModule.addManualReview(n,{reportFingerprint:final.fingerprint,reviewer:'自述',rationale:'依据',scores:{21:4,22:4,23:4,24:10}});
 const bad=structuredClone(n);bad.manualReviews[0].scores[21]=99;assert.throws(()=>notebookModule.hydrateNotebook(bad,'R1'),/终评/);
 const stale=structuredClone(n);stale.revision++;assert.throws(()=>notebookModule.hydrateNotebook(stale,'R1'),/修订/);
});
test('cross-route groups fail closed while fed-batch research reaches literature without actions',async()=>{
 const {confirmNotebookPlan,canVisit}=await import('../portal/legacy/student/lab-state.js');const {readFile}=await import('node:fs/promises');const c=JSON.parse(await readFile(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url)));
 const r=freshRun();r.route='R1';r.notebook=completeDraft();r.notebook.plan.conditionGroupId='R2-STD';assert.throws(()=>confirmNotebookPlan(r,c),/路线/);
 notebookModule.updatePlan(r.notebook,{conditionGroupId:'R1-FED',volume:'1',duration:'960',samples:'0,960',scale:'fed_batch_1mL',feedSchedule:'quercetin_6;enzyme_2',dmso:'8'});
 notebookModule.updateInquiry(r.notebook,{groupId:'R1-FED'});notebookModule.confirmNotebook(r.notebook,'R1');
 confirmNotebookPlan(r,c);
 assert.equal(r.planCapability,'research');assert.equal(r.stage,4);assert.equal(canVisit(r,4),true);
 assert.equal(r.benchV53,undefined);assert.equal(r.samples.length,0);assert.equal(r.operation,'idle');
});

test('R3 fed-batch research can also enter literature analysis without a fabricated sample',async()=>{
 const {confirmNotebookPlan,canVisit}=await import('../portal/legacy/student/lab-state.js');const {readFile}=await import('node:fs/promises');const c=JSON.parse(await readFile(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url)));
 const r=freshRun();r.route='R3';r.notebook=completeDraft('R3');
 notebookModule.updatePlan(r.notebook,{conditionGroupId:'R3-FEDBATCH-A',volume:'0.7',concentration:'20',temperature:'37',ph:'7',duration:'5040',samples:'0,5040',scale:'fed_batch_glucose',feedSchedule:'glucose;quercetin_24h_48h',strain:'BS400G'});
 notebookModule.updateInquiry(r.notebook,{groupId:'R3-FEDBATCH-A'});notebookModule.confirmNotebook(r.notebook,'R3');confirmNotebookPlan(r,c);
 assert.equal(r.planCapability,'research');assert.equal(canVisit(r,4),true);assert.equal(r.samples.length,0);
});

test('instrument completion rejects a duration missing from planned sampling times',async()=>{
 const {confirmNotebookPlan}=await import('../portal/legacy/student/lab-state.js');const {readFile}=await import('node:fs/promises');const c=JSON.parse(await readFile(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url)));
 const r=freshRun();r.route='R2';r.notebook=completeDraft('R2');notebookModule.updatePlan(r.notebook,{samples:'0,30'});notebookModule.confirmNotebook(r.notebook,'R2');
 assert.throws(()=>confirmNotebookPlan(r,c),/取样时点/);assert.equal(r.planConfirmed,false);
});

test('mismatched literature conditions cannot earn full extraction, inquiry or system points',async()=>{
 const {confirmNotebookPlan}=await import('../portal/legacy/student/lab-state.js');const {taskScore}=await import('../portal/legacy/student/scoring.js');const {readFile}=await import('node:fs/promises');const c=JSON.parse(await readFile(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url)));
 const r=freshRun();r.route='R1';r.notebook=completeDraft();notebookModule.updatePlan(r.notebook,{concentration:'2.5',scale:'standard_100uL',feedSchedule:'none',buffer:'phosphate_50mM',dmso:'10'});notebookModule.updateCalculation(r.notebook,{value:'0.25'});notebookModule.confirmNotebook(r.notebook,'R1');confirmNotebookPlan(r,c);
 assert.equal(r.planEvidenceMatch.status,'mismatch');
 assert.equal(taskScore(r,'08')[0].earned,5);assert.equal(taskScore(r,'09')[0].earned,3);assert.equal(taskScore(r,'10')[0].earned,3);
});

test('admin7 prose does not replace reaction reasoning or a route-specific inquiry',async()=>{
 const {confirmNotebookPlan}=await import('../portal/legacy/student/lab-state.js');const {taskScore}=await import('../portal/legacy/student/scoring.js');const {readFile}=await import('node:fs/promises');const c=JSON.parse(await readFile(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url)));
 const r=freshRun();r.route='R1';r.notebook=completeDraft();
 for(const id of ['purpose','principle','comparison','reactionSystem','questions','conditions','procedure'])notebookModule.updateSection(r.notebook,id,{text:'admin7'});
 notebookModule.updateInquiry(r.notebook,{groupId:'admin7',variable:'admin7',metric:'admin7',criterion:'admin7'});notebookModule.updatePlan(r.notebook,{scale:'standard_100uL',feedSchedule:'none',buffer:'phosphate_50mM',dmso:'10'});notebookModule.confirmNotebook(r.notebook,'R1');confirmNotebookPlan(r,c);
 assert.equal(taskScore(r,'08')[0].earned,5);assert.equal(taskScore(r,'09')[0].earned,0);
});

test('final submission requires a direct response to the initial inquiry',()=>{
 const n=completeDraft();notebookModule.confirmNotebook(n,'R1');prepareFinal(n,false);
 assert.throws(()=>notebookModule.submitNotebook(n,{comparison:'比较',mechanism:'机制',improvement:'改进',conclusion:'结论',reflection:'反思'}),/回应|初始问题/);
 notebookModule.updateInquiryResponse(n,'GmSUS各档增量不同；仅支持离散组，不能外推。');
 const final=notebookModule.submitNotebook(n,{comparison:'比较',mechanism:'机制',improvement:'改进',conclusion:'结论',reflection:'反思'});
 assert.match(final.responseToInquiry,/离散组/);
});

test('switching evidence preserves each unfinished analysis draft',()=>{
 const n=notebookModule.freshNotebook('R1');
 notebookModule.saveAnalysisDraft(n,{evidenceId:'PEI2019-F01A',extraction:'尚未提交的分面标注',interpretation:'需要保留的解释'});
 notebookModule.saveAnalysisDraft(n,{evidenceId:'PEI2019-T02',extraction:'另一张表的提取'});
 notebookModule.saveAnalysisDraft(n,{evidenceId:'PEI2019-F01A'});
 assert.equal(n.analysisDraft.extraction,'尚未提交的分面标注');assert.equal(n.analysisDrafts['PEI2019-T02'].extraction,'另一张表的提取');
 const restored=notebookModule.hydrateNotebook(JSON.parse(JSON.stringify(n)),'R1');assert.equal(restored.analysisDraft.interpretation,'需要保留的解释');
});

test('archived execution cannot import fabricated chemical observations',()=>{
 const n=completeDraft();n.execution={plan:n.plan,bench:null,samples:[],observations:[{yield:88}],quantitative_result:null};
 assert.throws(()=>notebookModule.hydrateNotebook(n,'R1'),/观测/);
});

test('corrupt smart grade cannot mark a final report evaluated',()=>{
 const n=completeDraft();notebookModule.confirmNotebook(n,'R1');prepareFinal(n);notebookModule.submitNotebook(n,{comparison:'比较',mechanism:'机制',improvement:'改进',conclusion:'结论',reflection:'反思'});completeSmart(n);
 delete n.aiGrades['20'].criteriaCount;assert.equal(notebookModule.notebookScoreStatus(n),'pending_smart');
 const restored=notebookModule.hydrateNotebook(n,'R1');assert.equal(restored.aiGrades['20'],undefined);
});

test('the same report archives and exports the derived calculation with units and provenance',async()=>{
 const {readFile}=await import('node:fs/promises');
 const c=JSON.parse(await readFile(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url))),catalog=JSON.parse(await readFile(new URL('../portal/legacy/student/content/literature-analysis.json',import.meta.url)));
 const n=completeDraft(),entry=notebookModule.recordAnalysis(n,{evidenceId:'PEI2019-T02',calculationId:'CALC-R1-03',extraction:'同一UGT组，60与120档位',interpretation:'只作离散组间浓度差，不外推。'},{catalog,records:Object.fromEntries(c.data_query.records.map(r=>[r.id,r]))});
 assert.equal(entry.calculationReceipt.result,.22);assert.match(entry.calculationReceipt.unit,/mM/);assert.match(entry.calculationReceipt.source_sha256,/^[a-f0-9]{64}$/);assert.equal(entry.calculationReceipt.inputs,undefined);
 const r=freshRun();r.route='R1';r.notebook=notebookModule.hydrateNotebook(JSON.parse(JSON.stringify(n)),'R1');const md=markdownRecord(r);
 assert.match(md,/0\.22/);assert.match(md,/0\.45.*0\.23/);assert.match(md,/非本次观测/);
 const bad=structuredClone(n);bad.analysis.entries[0].calculationReceipt.result='88%';assert.throws(()=>notebookModule.hydrateNotebook(bad,'R1'),/计算记录/);
});


test('report author information survives old saves and remains separate from execution',()=>{
  const n=completeDraft();const confirmed=notebookModule.confirmNotebook(n,'R1');
  notebookModule.updateReportInfo(n,{name:'学生甲',studentId:'TEST-074',date:'2026-10-29'});
  assert.equal(n.confirmedVersion,confirmed);
  assert.deepEqual(notebookModule.hydrateNotebook(JSON.parse(JSON.stringify(n)),'R1').reportInfo,n.reportInfo);
  const old=JSON.parse(JSON.stringify(n));delete old.reportInfo;
  assert.deepEqual(notebookModule.hydrateNotebook(old,'R1').reportInfo,{name:'',studentId:'',date:''});
  prepareFinal(n);const final=notebookModule.submitNotebook(n,Object.fromEntries(notebookModule.FINAL_FIELDS.map(key=>[key,'已填写的'+key])));
  assert.equal(final.reportInfo.name,'学生甲');
  notebookModule.updateReportInfo(n,{name:'学生乙'});
  assert.equal(n.finalSubmission,null);assert.equal(n.confirmedVersion,confirmed);
  assert.equal(final.reportInfo.name,'学生甲');assert.equal(n.execution,null);
  assert.throws(()=>notebookModule.updateReportInfo(n,{name:'字'.repeat(121)}),/无效/);
  const run=freshRun();notebookModule.updateReportInfo(run.notebook,{name:'学生甲'});
  selectRoute(run,'R1');selectRoute(run,'R2');selectRoute(run,'R1');
  assert.equal(run.notebook.reportInfo.name,'学生甲');
});

test('formal report exports escape text and exclude control state without changing archive',async()=>{
  const {reportMarkdown,reportPrintView}=await import('../portal/legacy/student/experiment-notebook.js');
  const run=freshRun();run.route='R1';run.notebook=completeDraft();
  notebookModule.updateReportInfo(run.notebook,{name:'<img src=x onerror=alert(1)>'});
  notebookModule.updateSection(run.notebook,'purpose',{text:'学生填写的目的 <script>alert(1)</script>'});
  const html=reportPrintView(run,fixtureContent),md=reportMarkdown(run,fixtureContent);
  assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));
  for(const output of [html,md]){assert.ok(output.includes('学生填写的目的'));assert.ok(!/purposeEvidence|请求本节批注|本节引用来源|证据计划/.test(output));}
  assert.match(md,/## 3 实验结果与处理分析/);assert.match(md,/________________/);
  assert.match(markdownRecord(run),/结构化条件、问题与计算/);
});
