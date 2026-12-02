import {prepareTransfer} from './prepareTransfer.mjs'
import {pipettePresentationText} from '../src/ui/language.ts'
import {frontChecklist,prerequisiteTarget} from '../src/teaching/frontChecklist.ts'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createLabStore} from '../src/lab/store.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
import {getPresentedControls} from '../src/interaction/controlPresentation.ts'
import {createPipetteFeedback} from '../src/scene/pipetteFeedback.ts'
import {createTeachingHighlight} from '../src/scene/teachingHighlight.ts'
let serial=0
export function frontFixture(enroll=true){
 const store=createLabStore(),run=store.createRun('R1_standard','teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]},ui={selected:'pipette'}
 const send=(type,payload)=>store.dispatch({id:'front-'+ ++serial,type,runId:run.id,expectedRevision:store.getSnapshot().runs[0].revision,payload})
 for(const [type,payload]of [['sop.enroll',{version:1}],['run.transition',{nextPhase:'assembling'}],...(enroll?[['interaction.enroll',{version:1}]]:[])])assert.equal(send(type,payload).accepted,true)
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>ui.selected,getSelectedSampleId:()=>null,selectEntity:id=>{ui.selected=id},selectSample(){},onOutcome(){},onChange(){}})
 return{store,run,ctx,ui,session,send}
}
test('batch1 tip installation and gun range are presentation only and cannot certify buffer completion',()=>{
 const f=frontFixture(),before=f.store.getSnapshot()
 assert.equal(f.session.perform({kind:'tip',command:'attach'}).accepted,true)
 assert.equal(f.session.getView().tipAttached,true)
 const choice=getPresentedControls(f.session.getView()).find(c=>c.id==='pipette-range-up')
 assert.ok(choice.enabled);assert.equal(f.session.perform(choice.intent).accepted,true)
 assert.deepEqual(f.store.getSnapshot(),before)
 assert.equal(f.session.getView().pending,false)
})
test('batch1 clean tip and cap preparation are required without changing existing Store enrollment or loaded guards',()=>{
 const f=frontFixture();f.ui.selected='reagent:sop-R1_standard-buffer'
 assert.equal(f.session.perform({kind:'volume',value:10}).accepted,true)
 const unprepared=f.store.getSnapshot();assert.equal(f.session.perform({kind:'command',command:'aspirate'}).accepted,false);assert.deepEqual(f.store.getSnapshot(),unprepared)
 prepareTransfer(f.session);assert.equal(f.session.perform({kind:'command',command:'aspirate'}).accepted,true)
 const before=f.store.getSnapshot();assert.equal(f.session.getView().tipAttached,true)
 assert.equal(f.session.perform({kind:'tip',command:'replace'}).accepted,false)
 assert.equal(f.session.perform({kind:'command',command:'aspirate'}).accepted,false)
 assert.deepEqual(f.store.getSnapshot(),before)
 const old=frontFixture(false),s=old.store.getSnapshot()
 assert.equal(old.session.perform({kind:'tip',command:'attach'}).accepted,false);assert.deepEqual(old.store.getSnapshot(),s)
})
test('batch1 pipette liquid and piston react only to accepted non-replayed receipts in the current context',()=>{
 const gun=new T.Group(),box=new T.Group(),plunger=new T.Object3D();plunger.name='pipette_thumb_button_0';plunger.position.y=.17;gun.add(plunger)
 const feedback=createPipetteFeedback({pipette:()=>gun,tipBox:()=>box,reduced:()=>false})
 feedback.sync('a',true,false)
 const before=feedback.getSnapshot()
 feedback.play({id:'bad',accepted:false,contextKey:'a',kind:'aspirate'});feedback.play({id:'old',accepted:true,contextKey:'b',kind:'aspirate'})
 assert.deepEqual(feedback.getSnapshot(),before)
 feedback.play({id:'ok',accepted:true,contextKey:'a',kind:'aspirate',transfer:{lotId:'buffer',color:'#9fd8e8',volumeUl:10,scaleUl:50}});feedback.update(.1);assert.notEqual(plunger.position.y,.17)
 for(let i=0;i<6;i++)feedback.update(.1)
 assert.equal(feedback.getSnapshot().liquid,.2)
 feedback.play({id:'discard',accepted:true,contextKey:'a',kind:'discard'});for(let i=0;i<6;i++)feedback.update(.1)
 assert.equal(feedback.getSnapshot().liquid,0)
 feedback.play({id:'ok',accepted:true,contextKey:'a',kind:'aspirate'});feedback.update(.1);assert.equal(feedback.getSnapshot().liquid,0)
 feedback.dispose();assert.equal(plunger.position.y,.17);assert.equal(gun.getObjectByName('teaching_pipette_tip'),undefined)
})
test('batch1 ground ring respects depth and bounded radius without changing source glass',()=>{
 const scene=new T.Scene(),vessel=new T.Mesh(new T.BoxGeometry(2,1,2),new T.MeshPhysicalMaterial({transmission:.9}));scene.add(vessel)
 const material=vessel.material,highlight=createTeachingHighlight(scene)
 highlight.update([],vessel,1,true)
 const ring=scene.getObjectByName('teaching_unique_highlight').children[0]
 assert.equal(ring.material.depthTest,true);assert.ok(ring.scale.x<=.22);assert.equal(vessel.material,material)
 const size=ring.scale.clone();highlight.update([],vessel,100,true);assert.deepEqual(ring.scale,size)
 highlight.dispose()
})

test('batch1 multi-reagent checklist shows teaching plan, advances current item, and requires accepted proof',()=>{
 const f=frontFixture()
 function dose(role,v){f.ui.selected='reagent:sop-R1_standard-'+role;for(const intent of [{kind:'volume',value:v},{kind:'command',command:'aspirate'},{kind:'command',command:'dispense'}]){if(intent.kind==='command'&&intent.command==='aspirate')prepareTransfer(f.session);assert.equal(f.session.perform(intent).accepted,true)}}
 dose('buffer',10)
 let items=frontChecklist(f.store.getSnapshot(),f.ctx)
 assert.deepEqual(items.map(i=>i.plannedUl),[10,20,5]);assert.equal(items[0].current,true);assert.ok(items.every(i=>!i.done&&i.source==='教学计划值'))
 dose('quercetin',10);items=frontChecklist(f.store.getSnapshot(),f.ctx)
 assert.equal(items[0].done,true);assert.equal(items[1].current,true)
 const forged=structuredClone(f.store.getSnapshot());forged.operationHistory=forged.operationHistory.filter(o=>!(o.action.type==='ledger.add'&&o.action.payload.lotId==='sop-R1_standard-quercetin'))
 assert.equal(frontChecklist(forged,f.ctx)[0].done,false)
})
test('batch1 repair targets use semantic devices and never change facts',()=>{
 const f=frontFixture(),before=f.store.getSnapshot()
 assert.equal(prerequisiteTarget('先从冰盒取酶','reaction'),'ice-box')
 assert.equal(prerequisiteTarget('完成混匀','equipment'),'reaction')
 assert.equal(prerequisiteTarget('请选择量程','reaction'),'pipette')
 assert.equal(prerequisiteTarget('设置温度','reaction'),'equipment')
 assert.deepEqual(f.store.getSnapshot(),before)
})

test('batch1 range wording is explicit and batch changes cannot revive a stale local range',()=>{
 assert.equal(pipettePresentationText({volumeUl:null,pending:false}),'尚未选择量程')
 const f=frontFixture();f.ui.selected='reagent:sop-R1_standard-buffer'
 assert.equal(f.session.perform({kind:'volume',value:10}).accepted,true)
 f.ui.selected='reagent:sop-R1_standard-quercetin';assert.equal(f.session.getView().volumeUl,null)
 f.ui.selected='reagent:sop-R1_standard-buffer';assert.equal(f.session.getView().volumeUl,null)
})
