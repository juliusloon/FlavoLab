// Adapted from the owner supplied V5.3 checks; TASK-064.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BENCH_ENGINE as E} from '../portal/legacy/student/bench/engine.js';
const act=(s,a,x)=>E.act(s,a,x);
function dose(s,id,amount){act(s,'dose',{id,amount});}
function r1(){const s=E.fresh('R1');act(s,'take');for(const [id,v] of [['buffer75',50],['quercetin',1.25],['udp',.25],['sucrose',200],['dmso10',10],['ugt',70],['sus',120]])dose(s,id,v);return s;}
function r2(){const s=E.fresh('R2');act(s,'take');for(const [id,v] of [['buffer65',50],['rutin',20],['dmso5',5],['rham',1.2]])dose(s,id,v);return s;}
function react(s,temp,duration){act(s,'configure',{temp,duration});act(s,'move');act(s,'start');act(s,'finish');act(s,'take');}
test('R1完整流程保留空观测，并完成所有指导任务',()=>{const s=r1();react(s,35,30);dose(s,'methanol',400);act(s,'rack');act(s,'send');act(s,'inspect');assert.equal(s.checked,true);assert.equal(s.location,'hplc');assert.equal(s.quantitativeResult,null);assert.equal(s.observations.length,0);assert.equal(E.tasks(s).every(t=>t.done),true);});
test('R2在同一状态中依次完成加热、提取、冻干、复溶和过滤',()=>{const s=r2();react(s,55,90);act(s,'processing-place');act(s,'heat-start',{temp:100,duration:30});act(s,'heat-finish');act(s,'cool-start');act(s,'cool-finish');act(s,'prep-place');act(s,'extract');act(s,'dry-load');for(let i=0;i<4;i++)act(s,'dry-next');act(s,'prep-place');dose(s,'resolvent','');act(s,'filter');act(s,'rack');act(s,'send');act(s,'inspect');assert.equal(s.added.resolvent.amount,null);assert.equal(E.tasks(s).every(t=>t.done),true);assert.equal(s.quantitativeResult,null);});
test('R3先培养，后加外源底物；分别记录12h与48h',()=>{const s=E.fresh('R3');act(s,'take');dose(s,'medium',1);dose(s,'cells',1);react(s,37,12);assert.equal(s.grown,true);assert.equal(s.finished,false);assert.equal(s.settings.configured,false);dose(s,'qfeed',10);react(s,37,48);act(s,'prepare');act(s,'rack');act(s,'send');act(s,'inspect');assert.equal(E.tasks(s).every(t=>t.done),true);assert.equal(s.clock,'转化计划时点 48 h');assert.equal(s.logs.some(x=>x.detail.includes('培养12 h')),true);});
test('未取容器时拒绝加样，不产生加样事实',()=>{const s=E.fresh();assert.throws(()=>dose(s,'buffer75',50),/取用/);assert.equal(Object.keys(s.added).length,0);});
test('错误路线底物被拒绝',()=>{const s=E.fresh();act(s,'take');assert.throws(()=>dose(s,'rutin',20),/不适用于当前路线/);assert.equal(Object.keys(s.added).length,0);});
test('酶最后加入；重复组分不假装可以从液体中撤回',()=>{const s=E.fresh();act(s,'take');assert.throws(()=>dose(s,'ugt',70),/最后/);dose(s,'buffer75',50);assert.throws(()=>dose(s,'buffer75',50),/已加入/);});
test('设备中未加齐组分，不能启动',()=>{const s=E.fresh();act(s,'take');act(s,'configure',{temp:35,duration:30});act(s,'move');assert.throws(()=>act(s,'start'),/不完整/);assert.equal(s.running,false);});
test('运行中不能移动、加样或修改条件',()=>{const s=r1();act(s,'configure',{temp:35,duration:30});act(s,'move');act(s,'start');assert.throws(()=>act(s,'take'),/运行/);assert.throws(()=>dose(s,'methanol',400),/当前设备/);assert.throws(()=>act(s,'configure',{temp:50,duration:30}),/运行/);});
test('R1终止量与开始反应不能混淆',()=>{const s=r1();assert.throws(()=>dose(s,'methanol',400),/完成/);react(s,35,30);assert.throws(()=>dose(s,'methanol',100),/400/);assert.equal(s.terminated,false);});
test('R2不能把反应温度当终止温度，也不能跳过前处理',()=>{const s=r2();react(s,55,90);act(s,'processing-place');assert.throws(()=>act(s,'heat-start',{temp:55,duration:30}),/100/);assert.throws(()=>act(s,'filter'),/复溶/);assert.equal(s.heating,false);});
test('R3外加槲皮素前必须完成培养',()=>{const s=E.fresh('R3');act(s,'take');dose(s,'medium',1);dose(s,'cells',1);assert.throws(()=>dose(s,'qfeed',10),/培养/);assert.equal(s.added.qfeed,undefined);});
test('改变参考温度不会生成新产量；无样品不能读取结果',()=>{const s=r1();act(s,'configure',{temp:40,duration:45});assert.equal(s.quantitativeResult,null);assert.equal(s.observations.length,0);assert.throws(()=>act(s,'inspect'),/交接/);assert.equal(s.checked,false);});
test('反应完成后的条件不能改写，需保留原样品依据',()=>{const s=r1();react(s,35,30);assert.throws(()=>act(s,'configure',{temp:60,duration:100}),/已经完成/);assert.equal(s.settings.temp,35);});
test('可JSON保存恢复，样品数据仍为空',()=>{const s=r1();react(s,35,30);const restored=JSON.parse(JSON.stringify(s));dose(restored,'methanol',400);act(restored,'rack');assert.equal(restored.location,'samples');assert.equal(restored.quantitativeResult,null);});
test('R1一次加五项基础组分，再一次加双酶；每组只留一条操作记录',()=>{const s=E.fresh();act(s,'take');act(s,'batch',{id:'base'});assert.equal(Object.keys(s.added).length,5);assert.equal(s.lastBatch.items.length,5);assert.equal(s.logs.length,2);assert.match(s.logs.at(-1).detail,/DMSO 10/);act(s,'batch',{id:'catalyst'});assert.equal(Object.keys(s.added).length,7);assert.equal(s.lastBatch.items.length,2);assert.equal(s.logs.length,3);assert.equal(E.hasMixture(s),true);react(s,35,30);dose(s,'methanol',400);assert.equal(s.terminated,true);});
test('基础组分不足时，整组加酶原子拒绝，不留下部分材料',()=>{const s=E.fresh();act(s,'take');const before=JSON.stringify(s);assert.throws(()=>act(s,'batch',{id:'catalyst'}),/最后/);assert.equal(JSON.stringify(s),before);});
test('合并加样不会重复加入手动已加组分，全部加入后拒绝重复点击',()=>{const s=E.fresh();act(s,'take');dose(s,'buffer75',50);act(s,'batch',{id:'base'});assert.equal(s.lastBatch.items.length,4);assert.equal(s.added.buffer75.amount,50);const before=JSON.stringify(s);assert.throws(()=>act(s,'batch',{id:'base'}),/全部加入/);assert.equal(JSON.stringify(s),before);});
test('R2、R3的合并材料与路线匹配，R3培养前拒绝底物整组加入',()=>{const s=E.fresh('R2');act(s,'take');act(s,'batch',{id:'base'});assert.equal(s.lastBatch.items.length,3);act(s,'batch',{id:'catalyst'});assert.equal(s.added.rham.amount,1.2);const t=E.fresh('R3');act(t,'take');act(t,'batch',{id:'base'});assert.equal(t.lastBatch.items.length,2);assert.throws(()=>act(t,'batch',{id:'feed'}),/培养/);assert.equal(t.added.qfeed,undefined);react(t,37,12);act(t,'batch',{id:'feed'});assert.equal(t.added.qfeed.amount,10);assert.equal(t.lastBatch.items.length,1);});
test('移液器取液后不计为加入，排液时才写入材料，阻止重复取液',()=>{const s=E.fresh();act(s,'take');act(s,'aspirate',{kind:'batch',id:'base'});assert.equal(Object.keys(s.added).length,0);assert.equal(s.pipette.names.length,5);assert.throws(()=>act(s,'aspirate',{kind:'batch',id:'base'}),/已有/);assert.throws(()=>act(s,'batch',{id:'base'}),/已有/);act(s,'dispense-loaded');assert.equal(Object.keys(s.added).length,5);assert.equal(s.pipette,null);assert.equal(s.lastBatch.items.length,5);});
test('取液和排液都核对当前前提，排液失败保留暂存且不假加样',()=>{const s=E.fresh();act(s,'take');assert.throws(()=>act(s,'aspirate',{kind:'batch',id:'catalyst'}),/最后/);assert.equal(s.pipette,undefined);act(s,'aspirate',{kind:'dose',id:'buffer75',amount:50});act(s,'move');assert.throws(()=>act(s,'dispense-loaded'),/中央/);assert.equal(Object.keys(s.added).length,0);assert.equal(s.pipette.id,'buffer75');act(s,'return-bench');act(s,'pipette-clear');assert.equal(s.pipette,null);assert.equal(Object.keys(s.added).length,0);});
test('保存恢复暂存材料可继续排液；R3投料形态未核时不预设移液',()=>{const s=E.fresh();act(s,'take');act(s,'aspirate',{kind:'batch',id:'base'});const t=JSON.parse(JSON.stringify(s));act(t,'dispense-loaded');assert.equal(Object.keys(t.added).length,5);const r=E.fresh('R3');act(r,'take');assert.throws(()=>act(r,'aspirate',{kind:'batch',id:'feed'}),/形态/);});
test('R2拖入终止模块只放置，不自动加热；加热中不能取回',()=>{const s=r2();assert.throws(()=>act(s,'processing-place'),/水解/);react(s,55,90);act(s,'processing-place');assert.equal(s.location,'termination');assert.equal(s.heating,false);act(s,'heat-start',{temp:100,duration:30});assert.throws(()=>act(s,'return-bench'),/运行/);act(s,'heat-finish');act(s,'return-bench');assert.equal(s.location,'bench');assert.equal(s.terminated,true);});

test('冷却与提取顺序受检查，真空冷冻干燥中不能取回/复溶/跳阶段',()=>{
 const s=r2();react(s,55,90);
 assert.throws(()=>act(s,'heat-start',{temp:100,duration:30}),/工作位/);
 act(s,'processing-place');act(s,'heat-start',{temp:100,duration:30});act(s,'heat-finish');
 assert.throws(()=>act(s,'extract'),/冷却/);assert.throws(()=>act(s,'dry-load'),/提取/);
 act(s,'cool-start');assert.throws(()=>act(s,'return-bench'),/运行/);act(s,'cool-finish');act(s,'prep-place');act(s,'extract');
 assert.throws(()=>act(s,'dry-next'),/装入/);act(s,'dry-load');act(s,'dry-next');assert.equal(s.dryStage,'prefreeze');
 assert.throws(()=>act(s,'return-bench'),/运行/);assert.throws(()=>dose(s,'resolvent',''),/过程|设备/);
 act(s,'dry-next');assert.equal(s.dryStage,'primary');act(s,'dry-next');assert.equal(s.dryStage,'secondary');act(s,'dry-next');
 assert.equal(s.dried,true);assert.equal(s.drying,false);assert.throws(()=>dose(s,'resolvent',''),/取出/);
 act(s,'prep-place');dose(s,'resolvent','');act(s,'filter');assert.equal(s.location,'filtration');assert.equal(s.quantitativeResult,null);assert.equal(s.observations.length,0);
});
test('真空冷冻干燥重复完成被拒绝，不能把过程变成实测数据',()=>{
 const s=r2();react(s,55,90);act(s,'processing-place');act(s,'heat-start',{temp:100,duration:30});act(s,'heat-finish');act(s,'cool-start');act(s,'cool-finish');act(s,'prep-place');act(s,'extract');act(s,'dry-load');
 for(let i=0;i<4;i++)act(s,'dry-next');assert.throws(()=>act(s,'dry-next'),/完成/);assert.equal(s.logs.at(-1).detail.includes('按教师提供的设备方法设置'),true);assert.equal(s.quantitativeResult,null);
});
test('OD600检查需要空白和样品，缺真实数据时不生成读数',()=>{
 const s=E.fresh('R3');assert.throws(()=>act(s,'od-inspect'),/空白/);act(s,'od-blank');assert.throws(()=>act(s,'od-inspect'),/样品/);
 act(s,'take');act(s,'batch',{id:'base'});react(s,37,12);act(s,'batch',{id:'feed'});react(s,37,48);act(s,'od-inspect');assert.equal(s.odChecked,true);assert.equal(s.observations.length,0);assert.equal(s.quantitativeResult,null);
});
