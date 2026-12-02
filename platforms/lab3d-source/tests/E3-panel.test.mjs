import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createLabStore} from '../src/lab/store.ts'
import {getGuideState} from '../src/teaching/steps.ts'
import {renderTaskCard} from '../src/ui/taskCard.ts'
let serial=0
function fixture(){
 const store=createLabStore(),run=store.createRun('R1_standard','teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]}
 const send=(type,payload)=>store.dispatch({id:'E3-'+ ++serial,type,runId:run.id,expectedRevision:store.getSnapshot().runs[0].revision,payload})
 for(const [type,payload]of [['sop.enroll',{version:1}],['run.transition',{nextPhase:'assembling'}],['interaction.enroll',{version:1}]])assert.equal(send(type,payload).accepted,true)
 return{store,run,ctx,send,guide:()=>getGuideState(store.getSnapshot(),ctx)}
}
const options={groupLabel:'完整实验组',teachingPlan:true,viewLabel:'本组练习全景'}
test('E3 card has fixed hierarchy, one primary and only two possible adjacent secondary actions',()=>{
 const f=fixture(),guide=f.guide(),html=renderTaskCard({...guide,addition:{...guide.addition,canDiscard:true}},{...options})
 assert.equal((html.match(/class="guide-primary"/g)??[]).length,1)
 assert.equal((html.match(/class="guide-secondary"/g)??[]).length,2)
 const markers=['guide-card-status','guide-task-copy','data-primary-zone','guide-state-wrap','guide-advanced']
 assert.deepEqual(markers.map(m=>html.indexOf(m)).sort((a,b)=>a-b),markers.map(m=>html.indexOf(m)))
 assert.match(html,/已完成 0\/8 步/);assert.match(html,/data-guide-mode-slot><\/div>/)
 assert.doesNotMatch(html,/<form|<select|data-feedback role=/)
})
test('E3 advanced details are merged, closed by default and never nested; single reagent does not repeat a checklist',()=>{
 const f=fixture(),item={entityId:'reagent:sop-R1_standard-buffer',label:'缓冲液',plannedUl:10,addedUl:0,done:false,current:true,source:'教学计划值'}
 const html=renderTaskCard(f.guide(),{...options,checklist:[item],controls:[{id:'device-save',label:'确认设备设定',enabled:false,reason:'请先放入设备。',intent:{kind:'command',command:'commit'}}]})
 assert.equal((html.match(/<details\b/g)??[]).length,2);assert.doesNotMatch(html,/<details[^>]*\sopen(?:[\s=>]|$)/)
 assert.doesNotMatch(html,/class="front-checklist"/)
 assert.match(html,/详情与依据/);assert.match(html,/有待完成事项/);assert.match(html,/文字操作（兜底）/)
 assert.match(html,/data-presented-control="device-save" disabled/);assert.match(html,/请先放入设备/)
})
test('E3 multiple reagents use one collapsed summary and preserve location buttons and known completion flags',()=>{
 const f=fixture(),list=['槲皮素','蔗糖','UDP'].map((label,i)=>({entityId:'reagent:lot-'+i,label,plannedUl:i?20:null,addedUl:i?0:10,done:i===0,current:i===1,source:'教学计划值'}))
 const html=renderTaskCard(f.guide(),{...options,checklist:list})
 assert.match(html,/本步试剂 1\/3 已加 · 展开清单/);assert.match(html,/data-fold="checklist"><summary>/)
 assert.equal((html.match(/aria-label="定位(?:槲皮素|蔗糖|UDP)"/g)??[]).length,3)
 assert.match(html,/计划 待确认/);assert.match(html,/✓ 已加 槲皮素/)
})
test('E3 unknown values are pending confirmation, untrusted strings are escaped and technical reasons are mapped',()=>{
 const f=fixture(),guide=f.guide(),html=renderTaskCard({...guide,title:'<script>bad</script>',addition:{...guide.addition,containerVolumeUl:null,targetVolumeUl:null,suggestedVolumeUl:null,addedFromLotUl:null,plannedRemainingUl:null}},{...options,controls:[{id:'disabled',label:'不可用',enabled:false,reason:'sop.order 请先混匀。',intent:{kind:'command',command:'commit'}}]})
 assert.match(html,/&lt;script&gt;/);assert.match(html,/总量 待确认 ／ 目标 待确认/)
 assert.doesNotMatch(html,/<script>|sop\.order|undefined|NaN|Infinity|—（未知）/)
})
test('E3 rendering and folding cannot alter facts, intents, revisions or accepted completion receipts',()=>{
 const f=fixture(),guide=f.guide(),before=f.store.getSnapshot(),intent={kind:'command',command:'commit',contextKey:f.run.id+'|'+f.ctx.groupId}
 const control={id:'save',label:'确认设定',enabled:false,reason:'请先完成混匀。',intent}
 for(let i=0;i<10;i++){
  const html=renderTaskCard(guide,{...options,controls:[control],frontPhase:true})
  assert.match(html,/data-presented-control="save" disabled/);assert.match(html,/data-repair-entity=/)
 }
 assert.deepEqual(f.store.getSnapshot(),before);assert.deepEqual(control.intent,intent);assert.equal(f.guide().completedCount,0)
})
