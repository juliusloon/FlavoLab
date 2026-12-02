import {legacyContent,freshLegacyState as freshState} from './test_v53_bench_helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {LEGACY_TASK_POINTS as TASK_POINTS,scoreRun,taskScore,operationScores,validSemanticGrade} from '../portal/legacy/student/scoring.js';
import {selectRoute,hydrate,exportPayload,markdownRecord,clearDownstream} from '../portal/legacy/student/lab-state.js';
import {draftLearning,checkLearning} from '../portal/legacy/student/learning-state.js';
import {taskPassed} from '../portal/legacy/student/quest-state.js';
import {BENCH_ENGINE as E} from '../portal/legacy/student/bench/engine.js';
import {restartBench} from '../portal/legacy/student/bench-workspace.js';
const content=legacyContent(JSON.parse(fs.readFileSync(new URL('../portal/legacy/student/content/demo-content.json',import.meta.url))));
const task=id=>content.learning.steps.find(t=>t.id===id);
const grade=(ratio=1)=>({version:'semantic-v1',ratio,hitCount:ratio===1?2:ratio===0?0:1,criteriaCount:2,reason:ratio===1?'核心意思完整，语义吻合，得满分。':'覆盖部分核心意思。'});
function record(r,id,correct=true,note='以异槲皮苷为目标，记录制备和产物鉴定结果。'){
 const t=task(id);r.stage=t.stage;draftLearning(r,id,'note',note);
 if(t.choices.length)draftLearning(r,id,'choice',correct?t.route_answers?.[r.route]??t.answer:'wrong');
 // For a wrong answer use a real distractor, not an invalid form input.
 if(t.choices.length&&!correct)draftLearning(r,id,'choice',t.choices.find(c=>c.id!==(t.route_answers?.[r.route]??t.answer)).id);
 checkLearning(r,t);return r.learning.entries[id];
}
export function finishBench(route){
 const s=E.fresh(route),a=(type,args)=>E.act(s,type,args);a('take');a('batch',{id:'base'});if(route!=='R3')a('batch',{id:'catalyst'});
 const cycle=()=>{a('move');a('configure',{temp:E.routes[route].temp,duration:route==='R3'&&!s.grown?12:E.routes[route].duration});a('start');a('finish');a('take');};
 cycle();if(route==='R3'){a('dose',{id:'qfeed',amount:10});cycle();a('prepare');}
 if(route==='R1')a('dose',{id:'methanol',amount:400});
 if(route==='R2'){a('processing-place');a('heat-start',{temp:100,duration:30});for(const type of ['heat-finish','cool-start','cool-finish','prep-place','extract','dry-load','dry-next','dry-next','dry-next','dry-next','prep-place'])a(type);a('dose',{id:'resolvent',amount:null});a('filter');}
 a('rack');a('send');a('inspect');return s;
}
test('24任务、12选择与三大项恰为20/40/40，无导入附加分',()=>{
 const s=scoreRun(freshState().current);assert.deepEqual(s.categories.map(x=>x.max),[20,40,40]);assert.equal(s.earned,0);assert.equal(s.max,100);
 assert.equal(Object.keys(TASK_POINTS).length,24);assert.equal(s.items.filter(x=>x.kind==='choice').length,12);assert.equal(s.items.length,44);assert.equal(s.items[0].id,'01');
 for(const t of content.learning.steps)assert.equal(TASK_POINTS[t.id][0]>0,t.choices.length>0);
});
test('正确选择独立计分，错误0；文字可部分分，重复提交不会累加',()=>{
 const r=freshState().current;let x=record(r,'02',false);x.eval={state:'passed',mode:'model',grading:grade()};
 assert.deepEqual(taskScore(r,'02').map(x=>x.earned),[0,1]);
 x=record(r,'02',true);x.eval={state:'failed',mode:'model',grading:grade(.5)};
 assert.deepEqual(taskScore(r,'02').map(x=>x.earned),[2,.5]);assert.equal(scoreRun(r).earned,2.5);
 record(r,'02');assert.equal(scoreRun(r).earned,2);assert.equal(scoreRun(r).pending,1);
});
test('AI中断/降级/旧评价均待评，空白未提交与0分区别明确',()=>{
 const r=freshState().current;assert.equal(taskScore(r,'01')[0].status,'unanswered');const x=record(r,'01');
 for(const ev of [undefined,{state:'degraded'},{state:'evaluating'},{state:'passed',pass:true,mode:'model'}]){x.eval=ev;assert.equal(taskScore(r,'01')[0].earned,null);assert.equal(scoreRun(r).pending,2);}
 x.eval={state:'failed',mode:'model',grading:grade(0)};assert.equal(taskScore(r,'01')[0].earned,0);assert.equal(scoreRun(r).pending,0);
});
test('简短作答可提交，学生保留错误/部分分继续，编辑即失效',()=>{
 const r=freshState().current,x=record(r,'02',false,'糖基不同');x.eval={state:'failed',mode:'model',grading:grade(.5)};
 assert.equal(taskPassed(r,task('02')),false);x.scoreAccepted=true;assert.equal(taskPassed(r,task('02')),true);assert.equal(scoreRun(r).earned,.5);
 draftLearning(r,'02','note','补充说明');assert.equal(x.scoreAccepted,undefined);assert.equal(x.eval,undefined);assert.equal(scoreRun(r).earned,0);assert.equal(taskPassed(r,task('02')),false);
});
test('通行词只放行，选择和文字均无分',()=>{
 const r=freshState().current;record(r,'02',true,'admin7');assert.ok(taskPassed(r,task('02')));assert.equal(scoreRun(r).earned,0);assert.ok(taskScore(r,'02').every(x=>x.status==='excluded'));
});
for(const route of ['R1','R2','R3'])test(`${route}完整三类满分100，操作40；无观测，快照导出一致`,()=>{
 const state=freshState(),r=state.current;selectRoute(r,route);
 for(const id of Object.keys(TASK_POINTS)){const x=record(r,id);x.eval={state:'passed',mode:'model',grading:grade()};}
 r.benchV53=finishBench(route);const s=scoreRun(r);assert.equal(s.earned,100);assert.equal(s.pending,0);assert.equal(s.categories[2].earned,40);
 assert.deepEqual(r.benchV53.observations,[]);assert.equal(r.benchV53.quantitativeResult,null);
 assert.equal(exportPayload(state).current.scoring.earned,100);assert.match(markdownRecord(r),/已得 100 \/ 100/);
 restartBench(state);assert.equal(scoreRun(r).categories[2].earned,0);assert.equal(scoreRun(state.records[0]).earned,100);
});
test('错序操作无分，重复点击不累加，前处理缺项不赠送交接分',()=>{
 const r=freshState().current;r.route='R2';r.benchV53=E.fresh('R2');assert.throws(()=>E.act(r.benchV53,'start'));assert.equal(scoreRun(r).earned,0);
 E.act(r.benchV53,'take');assert.equal(scoreRun(r).earned,5);assert.throws(()=>E.act(r.benchV53,'take'));assert.equal(scoreRun(r).earned,5);
 r.benchV53=finishBench('R2');r.benchV53.filtered=false;assert.equal(operationScores(r).at(-1).earned,0);assert.equal(operationScores(r).at(-2).earned,0);
});
test('路线/下游变化撤销受影响成绩，保留共通任务',()=>{
 const r=freshState().current;selectRoute(r,'R1');for(const id of ['01','04','13']){const x=record(r,id);x.eval={state:'passed',mode:'model',grading:grade()};}
 clearDownstream(r,2,3);assert.equal(taskScore(r,'13')[0].earned,0);selectRoute(r,'R2');assert.equal(taskScore(r,'01')[0].earned,2);assert.equal(taskScore(r,'04')[0].earned,0);
});
test('刷新恢复评分与保留选择；损坏/越界AI分数变待评',()=>{
 const s=freshState(),x=record(s.current,'01');x.eval={state:'passed',mode:'model',grading:grade()};x.scoreAccepted=true;
 assert.equal(scoreRun(hydrate(JSON.stringify(s)).current).earned,2);
 for(const bad of [null,{...grade(),ratio:20},{...grade(),ratio:-1},{...grade(),version:'old'}]){x.eval.grading=bad;assert.equal(validSemanticGrade(bad),false);assert.equal(scoreRun(hydrate(JSON.stringify(s)).current).pending,2);}
 x.eval={state:'evaluating',mode:'model',grading:grade()};assert.equal(scoreRun(hydrate(JSON.stringify(s)).current).pending,2);
});
