import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createLabStore} from '../src/lab/store.ts'
import {getGuideState} from '../src/teaching/steps.ts'
import {notebookReadings,currentStepTools,currentSample,taskSentence,reading,operationEntries} from '../src/ui/practicalHudModel.ts'
import {createViewportRefitPolicy} from '../src/ui/viewportResize.ts'
import {renderTaskCard} from '../src/ui/taskCard.ts'
let serial=0
function fixture(mode='R1_standard'){
 const store=createLabStore(),run=store.createRun(mode,'teaching_fixture'),context={runId:run.id,groupId:run.groupIds[0]}
 const send=(type,payload)=>store.dispatch({id:'student-hud-'+ ++serial,type,payload,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision})
 for(const[type,payload]of[['sop.enroll',{version:1}],['run.transition',{nextPhase:'assembling'}],['interaction.enroll',{version:1}]])assert.equal(send(type,payload).accepted,true)
 return{store,run,context,send}
}
const known=(value,unit)=>({value,unit,status:'known',kind:'teaching_fixture',reasonCodes:[],dependsOn:[],asOfVirtualMs:null})
test('student notebook distinguishes known zero, missing composition and undefined concentration',()=>{
 const f=fixture(),s=f.store.getSnapshot(),before=structuredClone(s),view=notebookReadings(s,f.context)
 assert.equal(view.metrics[0].text,'0 μL');assert.equal(view.metrics.find(m=>m.label==='DMSO当前比例').text,'待确定')
 assert.equal(reading('未知',undefined).text,'待确定')
 assert.equal(reading('无效',known(Infinity,'mM')).text,'待确定');assert.ok(reading('无效',known(Infinity,'mM')).reason)
 assert.equal(reading('过期',{...known(0,'mM'),status:'stale',reasonCodes:['calibration.version_changed']}).text,'待确定')
 assert.deepEqual(s,before);assert.deepEqual(f.store.getSnapshot(),before)
})
test('student notebook uses ledger arithmetic and refuses actual concentration after reaction start',()=>{
 const f=fixture(),s=structuredClone(f.store.getSnapshot()),c=s.containers.find(c=>c.groupId===f.context.groupId)
 // Explicit arithmetic fixtures exercise the view; they are never committed as observed data.
 c.nominalVolumeUl=known(100,'μL');c.soluteAmountsNmol={quercetin:known(125,'nmol')};c.solventVolumesUl={DMSO:known(10,'μL')}
 let view=notebookReadings(s,f.context)
 assert.equal(view.concentrations[0].text,'1.25 mM');assert.equal(view.metrics.find(m=>m.label==='DMSO当前比例').text,'10 %')
 s.runs.find(r=>r.id===f.run.id).phase='running'
 view=notebookReadings(s,f.context);assert.equal(view.reactionStarted,true);assert.equal(view.concentrations[0].text,'待确定');assert.match(view.concentrations[0].reason,/不能代表实时/)
 s.runs.find(r=>r.id===f.run.id).phase='aborted';c.compositionStatus='reaction_unknown'
 assert.equal(notebookReadings(s,f.context).concentrations[0].text,'待确定')
})
test('DMSO recipe budget is tied to the selected R2 protocol and missing parameters stay missing',()=>{
 const f=fixture('R2_hydrolysis')
 assert.equal(notebookReadings(f.store.getSnapshot(),f.context).metrics.find(m=>m.label==='配方DMSO预算').text,'待确定')
 assert.equal(f.send('sop.dmso',{groupId:f.context.groupId,percent:0.5,basis:'明确教学测试选择，非通用耐受上限'}).accepted,true)
 const view=notebookReadings(f.store.getSnapshot(),f.context)
 assert.equal(view.metrics.find(m=>m.label==='配方DMSO预算').text,'50 μL');assert.match(view.budgetNote,/不作为普遍耐受上限/)
})
test('left rail contains only current-step candidates and apparatus and cannot manufacture progress',()=>{
 const f=fixture(),s=f.store.getSnapshot(),before=structuredClone(s),guide=getGuideState(s,f.context)
 const tools=currentStepTools(s,f.context,guide,['reaction','equipment','pipette','tip-box','hplc','sample-rack'].map(id=>({id,label:id})))
 assert.ok(tools.some(t=>t.id==='reagent:sop-R1_standard-buffer'));assert.ok(tools.some(t=>t.id==='reaction'))
 assert.ok(!tools.some(t=>t.id==='hplc'||t.id==='equipment'||t.id.includes('quercetin')))
 assert.deepEqual(f.store.getSnapshot(),before)
})
test('task card separates proposed, pending and committed amounts with one primary command',()=>{
 const f=fixture(),s=f.store.getSnapshot(),base=getGuideState(s,f.context,{selectedEntityId:'reagent:sop-R1_standard-buffer',volumeUl:10})
 const guide={...base,currentSmallStepId:'dispense',addition:{...base.addition,pending:true,pendingVolumeUl:10,volumeUl:10,addedFromLotUl:0,containerVolumeUl:0}}
 const task=taskSentence(guide,'完整实验组'),html=renderTaskCard(guide,{groupLabel:'完整实验组',teachingPlan:true})
 assert.match(task.instruction,/10 μL缓冲液.*完整实验组/);assert.match(task.success,/库存同步更新/)
 assert.match(html,/拟操作体积/);assert.match(html,/实际已加入 0 μL/);assert.match(html,/待排液/)
 assert.equal((html.match(/class="guide-primary"/g)??[]).length,1)
 assert.doesNotMatch(html,/<select|<form/)
})
test('current sample is resolved within run and group and collected time never falls back to fake zero',()=>{
 const f=fixture(),s=structuredClone(f.store.getSnapshot())
 const a={id:'actual-a',runId:f.run.id,groupId:f.context.groupId,collectedAtMs:123000}
 const b={...a,id:'actual-b',groupId:f.run.groupIds[1],collectedAtMs:456000}
 s.samples=[a,b,{...a,id:'planned',collectedAtMs:null}]
 assert.equal(currentSample(s,f.context,'actual-b',true).id,'actual-a')
 assert.equal(currentSample(s,f.context,'planned',false),null)
 assert.equal(currentSample(s,{...f.context,runId:'other'},null,true),null)
})
test('notebook and tool reflow update aspect without triggering camera refits or changing facts',()=>{
 const shouldRefit=createViewportRefitPolicy(),f=fixture(),before=f.store.getSnapshot()
 let fits=0;const camera={aspect:1,distance:2.75}
 function resize(w,h,windowW=1366,windowH=768){camera.aspect=w/h;if(shouldRefit(windowW,windowH)){fits++;camera.distance=1.9}}
 resize(974,600);camera.distance=2.75
 resize(1254,600);resize(1254,600);resize(974,600)
 assert.equal(fits,1);assert.equal(camera.distance,2.75);assert.equal(camera.aspect,974/600)
 resize(390,450,390,844);assert.equal(fits,2)
 assert.deepEqual(f.store.getSnapshot(),before)
})
test('operation timeline has both clocks and excludes rejected actions and other-group records',()=>{
 const f=fixture(),before=operationEntries(f.store.getSnapshot(),f.context)
 const failure=f.send('run.transition',{nextPhase:'running'});assert.equal(failure.accepted,false)
 assert.deepEqual(operationEntries(f.store.getSnapshot(),f.context),before)
 for(const entry of before){assert.match(entry.wallTime,/^\d\d:\d\d:\d\d$/);assert.match(entry.virtualTime,/^\d\d:\d\d:\d\d$/)}
})
