import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compute,comparePlanToRecord,CALC_WHITELIST} from '../portal/legacy/student/analysis-engine.js';
import * as analysisEngine from '../portal/legacy/student/analysis-engine.js';
import {freshRun} from '../portal/legacy/student/lab-state.js';
import {scoreRun,TASK_POINTS,SCORING_VERSION} from '../portal/legacy/student/scoring.js';

const readRecordValue=(...args)=>analysisEngine.readRecordValue(...args);
const content=JSON.parse(await readFile(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url),'utf8'));
const catalog=JSON.parse(await readFile(new URL('../portal/legacy/student/content/literature-analysis.json',import.meta.url),'utf8').catch(()=> '{}'));
const records=Object.fromEntries(content.data_query.records.map(record=>[record.id,record]));

test('38 main and 24 SI leaf panels/tables include 16 independent PCR gels',()=>{
  const entries=catalog.evidence||[];
  const visual=entries.filter(item=>item.kind==='figure'||item.kind==='table');
  assert.equal(visual.filter(item=>item.source_id==='Pei2019').length,10);
  assert.equal(visual.filter(item=>item.source_id==='Zhang2015').length,11);
  assert.equal(visual.filter(item=>item.source_id==='Niu2024').length,17);
  assert.equal(visual.filter(item=>item.source_id==='Niu2024-SI1').length,24);
  assert.equal(visual.length,62);
  assert.equal(visual.filter(x=>x.parent_evidence_id==='NIU24SI-F01-PCR').length,16);
  assert.equal(new Set(visual.map(item=>item.evidence_id)).size,62);
  for(const id of ['PEI2019-F01A','PEI2019-F02D','PEI2019-T02','ZHANG2015-F04D','ZHANG2015-T01','NIU24-F06-B-GLUCOSE-FRUCTOSE-FEDBATCH','NIU24SI-F01-PCR','NIU24SI-F02-C-MS1','NIU24SI-T03-PRIMERS']) {
    assert.ok((catalog.evidence||[]).some(item=>item.evidence_id===id),`missing ${id}`);
  }
});

test('every visual entry has a real locator, task, evidence boundary and usable view',()=>{
  for(const item of catalog.evidence||[]) {
    for(const key of ['source_id','source_sha256','kind','locator','usage','analysis_task','supports','cannot_support','quality_status','teacher_review_status']) {
      assert.ok(item[key]!==undefined&&item[key]!==null&&item[key]!=='',`${item.evidence_id}: ${key}`);
    }
    assert.ok(['core','extended','background'].includes(item.usage),item.evidence_id);
    assert.ok(item.view?.kind,`${item.evidence_id}: view`);
    assert.ok(item.dq_refs.every(id=>records[id]),`${item.evidence_id}: dangling DQ`);
    if(item.source_id==='Niu2024-SI1') {
      assert.equal(item.view.kind,'external_official_docx');
      assert.match(item.view.url,/^https:\/\/media\.springernature\.com\//);
      assert.equal(item.public_redistribution_authorized,false);
      assert.equal(item.public_asset,null);
      assert.ok(!JSON.stringify(item).includes('data/raw/'),'private SI path must not ship');
    } else if(item.kind==='figure'||item.kind==='table') {
      assert.ok(Number.isInteger(item.pdf_page),item.evidence_id);
      assert.ok(item.view.pdf_page>=1,item.evidence_id);
    }
  }
});

test('core route prompts are genuinely different and tied to route evidence',()=>{
  const prompts=content.notebook?.route_inquiry;
  assert.ok(prompts);
  for(const route of ['R1','R2','R3']) {
    assert.ok(prompts[route]?.question,prompts[route]?.question);
    assert.ok(prompts[route]?.identification,prompts[route]?.identification);
    assert.ok(prompts[route]?.mechanism,prompts[route]?.mechanism);
    assert.ok(prompts[route]?.improvement,prompts[route]?.improvement);
    assert.ok(prompts[route]?.evidenceIds?.length);
    assert.ok(prompts[route].evidenceIds.every(id=>(catalog.evidence||[]).some(item=>item.evidence_id===id)));
  }
  assert.equal(new Set(['question','identification','mechanism','improvement'].map(key=>prompts.R1[key])).size,4);
  for(const key of ['question','identification','mechanism','improvement']) {
    assert.equal(new Set(['R1','R2','R3'].map(route=>prompts[route][key])).size,3,`shared template in ${key}`);
  }
  assert.match(prompts.R1.question,/GmSUS/);
  assert.match(prompts.R2.question,/60|240/);
  assert.match(prompts.R3.question,/投料/);
});

test('old answer-leaking multiple choice and repetitive fill-in activities are absent from active steps',()=>{
  assert.equal(content.learning.steps.length,24);
  for(const step of content.learning.steps) {
    assert.ok(!step.choices?.length,`${step.id} retains old choices`);
    assert.equal(step.route_answers,undefined,`${step.id} retains route answer key`);
    assert.equal(step.note_prompt,undefined,`${step.id} retains repetitive short answer`);
    assert.equal(step.answer,undefined,`${step.id} retains answer key`);
  }
  assert.ok(!JSON.stringify(content.learning.steps).includes('R1、R3选槲皮素；R2选芦丁'));
  assert.ok(!JSON.stringify(content.intro).includes('"question"'),'intro questions must not gate reading');
});

test('calculations use explicit measurement roles and never fall back to another number',()=>{
  const r2=compute('CALC-R2-01',records);
  assert.equal(r2.result,91.25);
  assert.match(r2.unit,/产物摩尔收率/);
  assert.equal(compute('CALC-R2-02',records).result,99.35);
  assert.ok(CALC_WHITELIST.find(item=>item.id==='CALC-R2-02').evidenceIds.includes('ZHANG2015-TEXT-240'));
  assert.equal(readRecordValue(records['DQ-R2-02'],'not-a-real-role'),null);
  assert.equal(compute('CALC-R1-01',records).result,33.6);
  assert.equal(compute('CALC-R1-03',records).result,0.22);
  assert.equal(compute('CALC-R3-02',records).result,76.6614);
  assert.throws(()=>compute('CALC-NOT-REGISTERED',records),/未知计算项/);
});

test('R1 standard and fed-batch groups cannot be matched by four superficial fields',()=>{
  const standard=records['DQ-R1-01'],fed=records['DQ-R1-08'];
  const plan={temperature:'35',ph:'7.5',concentration:'1.25',duration:'960',volume:'1',ugtActivity:'70',susActivity:'120',scale:'fed_batch_1mL',feedSchedule:'quercetin_6;enzyme_2'};
  const result=comparePlanToRecord(plan,standard);
  assert.notEqual(result.status,'match');
  assert.ok(result.fields.some(field=>field.key==='duration'&&field.status==='△'));
  const fedResult=comparePlanToRecord(plan,fed);
  assert.ok(fedResult.fields.some(field=>field.key==='feedSchedule'&&field.status==='✔'));
  assert.ok(fedResult.fields.some(field=>field.key==='scale'&&field.status==='✔'));
});

test('R2 unresolved DMSO conflict blocks an exact condition-group match',()=>{
  const plan={temperature:'55',ph:'6.5',concentration:'20',duration:'90',volume:'10',enzymeActivity:'1200',dmso:'0.5'};
  const result=comparePlanToRecord(plan,records['DQ-R2-01']);
  assert.equal(result.status,'conflict');
  assert.ok(result.fields.some(field=>field.key==='dmso'&&field.status==='？'));
});

test('R3 feed, strain and scale remain isolated; missing productivity window is not calculable',()=>{
  assert.equal(compute('CALC-R3-FEED-12',records).result,57.8168);
  const missing=compute('CALC-R3-PRODUCTIVITY-B',records);
  assert.equal(missing.result,null);
  assert.match(missing.note,/时间窗口|首次投料/);
  const fedA=comparePlanToRecord({temperature:'37',ph:'7',duration:'5040',scale:'fed_batch_glucose'},records['DQ-R3-06-A']);
  const fedB=comparePlanToRecord({temperature:'37',ph:'7',duration:'5040',scale:'fed_batch_glucose_fructose'},records['DQ-R3-06-B']);
  assert.notEqual(fedA.status,'match','incomplete fed-batch fields must not auto-match');
  assert.equal(fedA.fields.find(field=>field.key==='scale').refValue,'fed_batch_glucose');
  assert.equal(fedB.fields.find(field=>field.key==='scale').refValue,'fed_batch_glucose_fructose');
  assert.ok(records['DQ-R3-06-A'].condition_group.scale!==records['DQ-R3-06-B'].condition_group.scale);
});

test('new rubric is 100 total with system 66, smart 12 and manual 22 after question audit',()=>{
  assert.equal(SCORING_VERSION,'notebook-100-v1');
  const totals=[0,1,2].map(index=>Object.values(TASK_POINTS).reduce((sum,row)=>sum+row[index],0));
  assert.deepEqual(totals,[66,12,22]);
  assert.deepEqual(TASK_POINTS['05'],[2,0,0]);
  assert.deepEqual(TASK_POINTS['06'],[1,1,0]);
  assert.deepEqual(TASK_POINTS['07'],[3,0,0]);
  assert.deepEqual(TASK_POINTS['08'],[6,0,0]);
  assert.deepEqual(TASK_POINTS['09'],[4,2,0]);
  assert.deepEqual(TASK_POINTS['10'],[5,0,0]);
  const legacy=freshRun();legacy.notebook.guidedReading=false;const score=scoreRun(legacy);
  assert.equal(score.max,100);
  assert.deepEqual(score.categories.map(category=>[category.kind,category.max]),[['system',66],['smart',12],['manual',22]]);
  assert.equal(score.status,'in_progress');
  assert.equal(score.earned,0);
});

test('null productivity is uncomputable, not a verified calculation or free points',async()=>{
  const {recordAnalysis}=await import('../portal/legacy/student/notebook-state.js');
  const {taskScore}=await import('../portal/legacy/student/scoring.js');
  const run=freshRun();run.route='R3';
  const evidenceId='NIU24-F06-B-GLUCOSE-FRUCTOSE-FEDBATCH';
  const saved=recordAnalysis(run.notebook,{evidenceId,calculationId:'CALC-R3-PRODUCTIVITY-B',extraction:'罐体B终点和84 h总时长',interpretation:'只比较两个浓度数字'}, {catalog,records});
  assert.equal(saved.calculationStatus,'uncomputable');
  assert.equal(saved.calculationVerified,false);
  assert.equal(taskScore(run,'19')[0].earned,0);
  recordAnalysis(run.notebook,{evidenceId,calculationId:'CALC-R3-PRODUCTIVITY-B',extraction:'罐体B终点和84 h总时长',interpretation:'生产时间窗未核定，不可计算'}, {catalog,records});
  assert.equal(taskScore(run,'19')[0].earned,4);
});

test('a wrong or absent input unit refuses an otherwise plausible calculation',()=>{
 const wrong=structuredClone(records);wrong['DQ-R2-02'].measurements[0].unit='g/L';
 assert.equal(compute('CALC-R2-01',wrong).result,null);
 for(const formula of CALC_WHITELIST)for(const input of formula.inputs)if(input.recordId)assert.ok(input.unit,formula.id);
});

test('a registered formula cannot be skipped by merely writing uncomputable',async()=>{
 const {recordAnalysis}=await import('../portal/legacy/student/notebook-state.js');
 const {taskScore}=await import('../portal/legacy/student/scoring.js');
 const run=freshRun();run.route='R1';
 const saved=recordAnalysis(run.notebook,{evidenceId:'PEI2019-T01',extraction:'Table 1已有可比较组',interpretation:'不可计算'}, {catalog,records});
 assert.equal(saved.formulaAvailable,true);
 assert.equal(saved.calculationStatus,'not_applicable');
 assert.equal(taskScore(run,'19')[0].earned,0);
});
