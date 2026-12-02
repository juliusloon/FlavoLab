import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {freshState,selectRoute,journeyRoute,journeyComplete,hydrate,exportPayload,canVisit,confirmNotebookPlan} from '../portal/legacy/student/lab-state.js';
import {updateReadingDraft,acceptPaperReview,updatePlan} from '../portal/legacy/student/notebook-state.js';
import {scoreRun,scoringMarkdown} from '../portal/legacy/student/scoring.js';
import {scoreSummary,scoringView} from '../portal/legacy/student/views/scoring.js';
import {notebookView,reportMarkdown,reportPrintView,notebookMarkdown} from '../portal/legacy/student/experiment-notebook.js';
import {overviewPage} from '../portal/legacy/student/views/pages.js';
import {freshRun} from '../portal/legacy/student/lab-state.js';

const content=JSON.parse(fs.readFileSync(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url),'utf8'));
const source=route=>content.sources.find(s=>s.source_id===content.routes.find(r=>r.id===route).source_id);
function accept(n,id,route,excerpt){
  updateReadingDraft(n,id,excerpt);
  const s=source(route);
  acceptPaperReview(n,id,{mode:'model',accepted:true,source_id:s.source_id,source_sha256:s.source_sha256,pages:[1],evidence:excerpt});
}

test('route switches preserve independent excerpts and report identity through reload and export',()=>{
  const state=freshState(),run=state.current;
  selectRoute(run,'R2');run.notebook.reportInfo.name='学生';
  accept(run.notebook,'principle','R2','An authentic-looking test excerpt for R2 with enough words for a controlled mock.');
  selectRoute(run,'R3');updateReadingDraft(run.notebook,'principle','独立保存的第三篇草稿。');
  selectRoute(run,'R1');updateReadingDraft(run.notebook,'principle','独立保存的第一篇草稿。');
  const restored=hydrate(JSON.stringify(state)),current=restored.current;
  assert.equal(current.route,'R1');assert.equal(current.notebook.reading.principle.draft,'独立保存的第一篇草稿。');
  assert.equal(journeyRoute(current,'R3').notebook.reading.principle.draft,'独立保存的第三篇草稿。');
  assert.equal(journeyRoute(current,'R2').notebook.reading.principle.review.sourceId,'Zhang2015');
  selectRoute(current,'R2');assert.equal(current.notebook.reportInfo.name,'学生');assert.ok(current.notebook.reading.principle.review);
  assert.equal(journeyComplete(current),false);assert.equal(canVisit(current,5),false);
  assert.equal(exportPayload(restored).current.journeyRuns.R3.route,'R3');
  assert.deepEqual(exportPayload(restored).observations,[]);
});
test('editing an excerpt archives its optional AI audit without affecting progress; invalid or cross-source audits are rejected',()=>{
  const s=freshState();selectRoute(s.current,'R1');const n=s.current.notebook;
  const excerpt='A sufficiently long genuine-looking passage for a controlled review.';
  accept(n,'principle','R1',excerpt);assert.ok(n.reading.principle.review);
  updateReadingDraft(n,'principle',excerpt+' revised');assert.equal(n.reading.principle.review,null);assert.equal(n.reading.principle.reviewHistory.length,1);assert.equal(n.reading.principle.reviewHistory[0].draft,excerpt);assert.equal(n.reading.principle.reviewHistory[0].review.teacherApproved,false);
  const restored=hydrate(JSON.stringify({...s,current:{...s.current,notebook:n}}));assert.equal(restored.current.notebook.reading.principle.review,null);assert.equal(restored.current.notebook.reading.principle.reviewHistory[0].draft,excerpt);
  assert.throws(()=>acceptPaperReview(n,'principle',{mode:'model',accepted:true,source_id:'Zhang2015',source_sha256:source('R2').source_sha256,pages:[1],evidence:excerpt}));
  assert.throws(()=>acceptPaperReview(n,'principle',{mode:'unparsed',accepted:true,source_id:'Pei2019',source_sha256:source('R1').source_sha256,pages:[1],evidence:excerpt}));
  assert.throws(()=>acceptPaperReview(n,'principle',{mode:'model',accepted:true,source_id:'Pei2019',source_sha256:source('R1').source_sha256,pages:[1],evidence:excerpt,steps:['A fabricated operation that does not occur in the source.']}));
  assert.equal(n.reading.principle.review,null);
});
test('overview uses local progress and the confirmed 3D destination',()=>{
  const html=overviewPage(freshRun(),content,'#/home');
  assert.match(html,/http:\/\/10\.70\.160\.64:5177\//);assert.doesNotMatch(html,/10\.70\.160\.64:8768/);
  assert.match(html,/三篇文献实验已完成 0 \/ 3 篇/);
});
test('R3 report renders unknown plan values without appending units',()=>{
  const state=freshState(),run=state.current;selectRoute(run,'R3');
  Object.assign(run.notebook.plan,{volume:'unknown',concentration:'unknown',temperature:'unknown',ph:'unknown',duration:'unknown'});
  const html=notebookView(run,content);
  assert.match(html,/槲皮素投料浓度 未给出/);
  assert.doesNotMatch(html,/未给出\s+(?:mL|g\/L|mmol\/L|°C|min)/);
});
test('report and export preserve optional AI audit history without using it as a gate',()=>{
  const state=freshState(),run=state.current;selectRoute(run,'R1');
  const excerpt='A sufficiently long genuine-looking passage for a controlled review.';
  accept(run.notebook,'principle','R1',excerpt);updateReadingDraft(run.notebook,'principle',excerpt+' revised');
  const view=notebookView(run,content),printed=reportPrintView(run,content),markdown=reportMarkdown(run,content),audit=notebookMarkdown(run,content);
  assert.doesNotMatch(view,/guided-report-locked|阅读对应文献并完成导师审查后解锁|教师审定/);
  assert.match(view,/来源定位/);assert.doesNotMatch(view,/未给出 mL|未给出 \u00b0C|unknown mL/);assert.doesNotMatch(printed,/guided-report-locked/);
  assert.match(markdown,/reviewHistory/);assert.doesNotMatch(markdown,/教师审定/);assert.match(markdown,/Pei2019/);assert.ok(markdown.includes(source('R1').source_sha256));
  assert.match(audit,/reviewHistory/);assert.match(audit,/\"teacherApproved\": false/);assert.match(audit,/A sufficiently long genuine-looking passage/);
  const restored=hydrate(JSON.stringify(state));
  assert.equal(restored.current.notebook.reading.principle.review,null);
  assert.equal(restored.current.notebook.reading.principle.reviewHistory[0].review.teacherApproved,false);
});
test('corrupt archived route, evidence or unsupported measurement is rejected',()=>{
  const s=freshState();selectRoute(s.current,'R1');
  accept(s.current.notebook,'principle','R1','A sufficiently long excerpt used in a controlled review for the first paper.');
  selectRoute(s.current,'R2');
  const wrong=structuredClone(s);wrong.current.journeyRuns.R1.notebook.reading.principle.review.sourceId='Niu2024';
  assert.throws(()=>hydrate(JSON.stringify(wrong)));
  const fake=structuredClone(s);fake.current.journeyRuns.R1.samples=[{observation:3,quantitative_result:5}];
  assert.throws(()=>hydrate(JSON.stringify(fake)));
  const recursive=structuredClone(s);recursive.current.journeyRuns.R1.journeyRuns={};
  assert.throws(()=>hydrate(JSON.stringify(recursive)));
});

test('three-paper progress completes from sourced analysis without any excerpt review',()=>{
  const state=freshState(),run=state.current;
  for(const id of ['R1','R2','R3']){
    selectRoute(run,id);run.operation='sampled';run.analysisReviewed=true;
    run.notebook.analysis.entries=[{evidenceId:`${id}-source-evidence`,sourceId:source(id).source_id,interpretation:'文献解释与边界'}];
    assert.equal(run.notebook.reading.principle.review,null);
  }
  assert.equal(journeyComplete(run),true);
  run.planConfirmed=true;run.notebook.confirmedVersion={id:'test-confirmed'};
  assert.equal(canVisit(run,5),true);
});
test('an empty old report adopts the new workflow while nonempty historical reports remain unchanged',()=>{
  const old=freshState();delete old.current.journeyVersion;delete old.current.journeyRuns;old.current.notebook.guidedReading=false;old.current.notebook.reportInfo.name='旧署名';old.current.paperNotes.Pei2019='旧阅读笔记';
  const adopted=hydrate(JSON.stringify(old));assert.equal(adopted.current.journeyVersion,1);assert.equal(adopted.current.notebook.reportInfo.name,'旧署名');assert.equal(adopted.current.paperNotes.Pei2019,'旧阅读笔记');assert.equal(adopted.current.notebook.reading.principle.review,null);
  old.current.notebook.sections.purpose.text='已有学生正文';const retained=hydrate(JSON.stringify(old));assert.equal(retained.current.journeyVersion,undefined);assert.equal(retained.current.notebook.sections.purpose.text,'已有学生正文');
});
test('three-paper reports do not reuse the old single-route score',()=>{
  const state=freshState(),score=scoreRun(state.current);
  assert.equal(score.version,'three-paper-pending-v1');assert.equal(score.earned,null);assert.equal(score.max,null);assert.equal(score.status,'pending_review');assert.equal(score.reason,'当前三篇流程暂无评分规则，尚未计算成绩。');assert.match(scoringMarkdown(state.current),/当前三篇流程暂无评分规则，尚未计算成绩/);
  assert.equal(exportPayload(state).current.scoring.earned,null);
  state.current.notebook.finalSubmission={id:'test'};assert.equal(scoreSummary(state.current),'');assert.match(scoringView(state.current,content),/当前三篇流程暂无评分规则，尚未计算成绩/);assert.doesNotMatch(scoringView(state.current,content),/null \/ 100/);
});
test('guided R2 plan requires its documented DMSO value but no model review',()=>{
  const state=freshState(),run=state.current;selectRoute(run,'R2');
  updatePlan(run.notebook,{conditionGroupId:'R2-STD',volume:'10',concentration:'20',temperature:'55',ph:'6.5',duration:'90',samples:'90',control:'negative',hypothesis:'核对所选体系与文献证据',scale:'rutin_10mL',feedSchedule:'none',buffer:'phosphate_50mM',enzymeActivity:'1200'});
  assert.throws(()=>confirmNotebookPlan(run,content),/DMSO/);assert.equal(run.planConfirmed,false);
  updatePlan(run.notebook,{dmso:'5'});confirmNotebookPlan(run,content);assert.equal(run.planCapability,'instrument');assert.equal(run.planEvidenceMatch.status,'conflict');
});
