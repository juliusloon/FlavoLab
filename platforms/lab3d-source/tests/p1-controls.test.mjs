import {prepareTransfer} from './prepareTransfer.mjs'
import {confirmTeachingPlan} from './teachingFlowFixture.mjs'
import {volumeControlModel,resolveVolumeInput} from '../src/interaction/volumeControl.ts'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createLabStore} from '../src/lab/store.ts'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
import {getPresentedControls} from '../src/interaction/controlPresentation.ts'
import {createInSceneLayer} from '../src/interaction/inSceneLayer.ts'
import {createRenderAssets} from '../src/scene/renderAssets.ts'
import {getGuideState} from '../src/teaching/steps.ts'
import {renderTaskCard} from '../src/ui/taskCard.ts'
import {devicePresentationText,pipettePresentationText} from '../src/ui/language.ts'
let serial=0
function fixture(mode='R1_standard',enroll=true){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun(mode,'teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]},ui={selected:'reaction'}
 const send=(type,payload)=>store.dispatch({id:'p1-'+ ++serial,type,runId:run.id,expectedRevision:store.getSnapshot().runs[0].revision,payload})
 const ok=r=>assert.equal(r.accepted,true,r.message??JSON.stringify(r.issues))
 ok(send('sop.enroll',{version:1}));ok(send('run.transition',{nextPhase:'assembling'}));if(enroll)ok(send('interaction.enroll',{version:1}))
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>ui.selected,getSelectedSampleId:()=>null,selectEntity:id=>{ui.selected=id},selectSample(){},onOutcome(){},onChange(){}})
 function text(id){
  if(id.includes('aspirate'))prepareTransfer(session)
  const before=store.getSnapshot(),control=getPresentedControls(session.getView()).find(c=>c.id===id)
  assert.ok(control,id);assert.equal(control.enabled,true,control.reason);assert.deepEqual(store.getSnapshot(),before)
  ok(session.perform(control.intent));return control
 }
 function volume(value){
  const view=session.getView(),a=getGuideState(store.getSnapshot(),ctx,{selectedEntityId:ui.selected,volumeUl:view.volumeUl}).addition
  const model=volumeControlModel({value:view.volumeUl,presets:a.presets,remaining:a.plannedRemainingUl,pending:view.pending,enabled:view.enabled})
  const result=resolveVolumeInput(model,String(value));assert.equal(result.accepted,true,result.message)
  const before=store.getSnapshot();ok(session.perform({kind:'volume',value:result.value}));assert.deepEqual(store.getSnapshot(),before)
 }
 function dose(role,amount){
  const lotId='sop-'+mode+'-'+role;ui.selected='reagent:'+lotId
  if(store.getSnapshot().reagentLots.find(l=>l.id===lotId).activities.length)ok(session.perform({kind:'command',command:'retrieve',lotId}))
  volume(amount);text('popup-source-aspirate');ui.selected='pipette';text('popup-pipette-dispense')
 }
 function prepare(control=false,save=true){
  if(mode==='R3_fermenter'){for(const v of [500000,100000,100000])dose('medium',v);if(!control){ui.selected='inoculation';text('popup-record-inoculation')}}
  else for(const [role,v]of [['buffer',10],['quercetin',10],['sucrose',20],['udp',5],...(!control?[['ugt',5],['sus',5]]:[]),['water',20],['water',20],['water',5],...(control?[['water',10]]:[])])dose(role,v)
  ui.selected='reaction';text('popup-reaction-mix');text('popup-reaction-place');ui.selected='equipment';text('device-reference');if(save)text('device-save')
 }
 return{store,run,ctx,ui,session,send,ok,text,volume,dose,prepare}
}
test('P1-H unenrolled historical records keep the original flow and never expose new transfer controls',()=>{
 const f=fixture('R1_standard',false),s=f.store.getSnapshot(),c=s.containers[0],lot=s.reagentLots.find(l=>l.id==='sop-R1_standard-buffer')
 f.ok(f.send('ledger.add',{containerId:c.id,lotId:lot.id,volumeUl:10,expectedLedgerRevision:c.revision,expectedStockVolumeUl:lot.availableVolumeUl}))
 const before=f.store.getSnapshot();assert.deepEqual(getPresentedControls(f.session.getView()),[])
 assert.equal(f.session.perform({kind:'volume',value:10}).accepted,false)
 assert.deepEqual(f.store.getSnapshot(),before);assert.equal(f.session.getView().enabled,false)
})
test('P1-H pending volume is shared, repeat aspiration disabled, stale dispense rejects atomically and discard remains available',()=>{
 const f=fixture();f.ui.selected='reagent:sop-R1_standard-buffer';f.volume(10);f.text('popup-source-aspirate')
 f.ui.selected='pipette'
 let view=f.session.getView(),list=getPresentedControls(view)
 assert.equal(view.volumeUl,10);assert.match(pipettePresentationText(view),/已吸 10 μL，待排液/)
 assert.equal(list.find(c=>c.id==='pipette-volume-editor').enabled,false)
 assert.equal(list.find(c=>c.id==='popup-pipette-aspirate').enabled,false)
 const loaded=f.store.getSnapshot()
 assert.equal(f.session.perform({kind:'command',command:'aspirate'}).accepted,false);assert.deepEqual(f.store.getSnapshot(),loaded)
 f.ok(f.send('ledger.mix',{containerId:loaded.containers[0].id}))
 const stale=f.store.getSnapshot();view=f.session.getView();list=getPresentedControls(view)
 assert.equal(list.find(c=>c.id==='popup-pipette-dispense').enabled,false)
 assert.match(list.find(c=>c.id==='popup-pipette-dispense').reason,/更新|弃液/)
 assert.equal(f.session.perform({kind:'command',command:'dispense'}).accepted,false);assert.deepEqual(f.store.getSnapshot(),stale)
 f.text('popup-pipette-discard');assert.equal(f.session.getView().pending,false)
 assert.deepEqual(f.store.getSnapshot().reagentLots,stale.reagentLots);assert.deepEqual(f.store.getSnapshot().containers,stale.containers)
})
test('P1-H both R1 groups can reach running through render-independent descriptors, with proposed/saved/running wording and accepted receipts only',()=>{
 const f=fixture()
 const before=f.store.getSnapshot();f.ui.selected='equipment';f.text('temperature-plus')
 assert.deepEqual(f.store.getSnapshot(),before);assert.equal(f.session.getView().deviceStatus,'proposed')
 assert.equal(getPresentedControls(f.session.getView()).find(c=>c.id==='device-save').enabled,false)
 f.prepare()
 assert.equal(f.session.getView().deviceStatus,'saved')
 f.text('temperature-plus');assert.equal(f.session.getView().deviceStatus,'proposed')
 f.text('device-reference');assert.equal(f.session.getView().deviceStatus,'saved')
 f.ctx.groupId=f.run.groupIds[1];f.prepare(true);confirmTeachingPlan(f.store,f.run.id);f.ui.selected='reaction';f.text('popup-reaction-audit')
 f.ui.selected='equipment';f.text('device-start')
 assert.equal(f.session.getView().deviceStatus,'running')
 for(const kind of ['complete','no_enzyme'])assert.equal(f.store.getSnapshot().groups.find(g=>g.kind===kind).preparation.conditionsConfigured,true)
 assert.equal(f.store.getSnapshot().groups.find(g=>g.kind==='no_enzyme').preparation.enzymePresent,false)
 let view=f.session.getView(),status=devicePresentationText(view)
 assert.match(status,/运行中.*35°C.*非传感器实测/)
 const guide=getGuideState(f.store.getSnapshot(),f.ctx),html=renderTaskCard(guide,{groupLabel:'无酶对照',teachingPlan:true,statusText:status})
 assert.ok(html.includes(status));assert.equal(view.pending,false)
 f.text('device-pause');assert.equal(f.session.getView().deviceStatus,'paused')
 f.text('device-pause');assert.equal(f.session.getView().deviceStatus,'running')
})
test('P1-H hidden native panels and visible text alternatives share exact labels, guards and intents; selection has no business effect',()=>{
 const f=fixture('R3_fermenter'),scene=new T.Scene(),eq=new T.Group();scene.add(eq)
 const camera=new T.PerspectiveCamera(),assets=createRenderAssets(),layer=createInSceneLayer({scene,camera,assets,objectFor:id=>id==='equipment'?eq:null,targets:()=>[{entityId:'equipment',object:eq}],select(){}})
 const before=f.store.getSnapshot(),view=f.session.getView();layer.sync(view)
 assert.equal(eq.getObjectByName('cabinet_ph_slider').visible,false)
 assert.deepEqual(layer.describe(),getPresentedControls(view))
 let floating=false;scene.traverse(o=>{if(o.name.startsWith('scene_control_')||o.name==='in_scene_popup')floating=true});assert.equal(floating,false)
 f.ui.selected='equipment';const selected=f.session.getView();layer.sync(selected)
 assert.equal(eq.getObjectByName('cabinet_ph_slider').visible,true)
 assert.deepEqual(layer.describe(),getPresentedControls(selected))
 let calls=0;layer.onIntent(i=>{calls++;return f.session.perform(i)})
 assert.equal(layer.activateControl('device-save',selected.contextKey).accepted,false);assert.equal(calls,0)
 assert.equal(layer.activateControl('temperature-plus','old').accepted,false);assert.equal(calls,0)
 layer.sync({...selected,selectedEntity:'reaction'})
 assert.equal(layer.activateControl('temperature-plus',selected.contextKey).accepted,true);assert.equal(calls,1)
 assert.deepEqual(f.store.getSnapshot(),before)
 layer.dispose();assets.dispose()
})
test('P1-H fermenter pH/rpm proposals and text +/- use the existing condition guard before saving',()=>{
 const f=fixture('R3_fermenter');f.prepare(false,false)
 const before=f.store.getSnapshot()
 f.text('equivalent-ph--1');assert.equal(f.session.getView().ph,6.9)
 assert.deepEqual(f.store.getSnapshot(),before);assert.equal(f.session.getView().deviceStatus,'proposed')
 let commit=getPresentedControls(f.session.getView()).find(c=>c.id==='device-save')
 assert.equal(commit.enabled,false);assert.match(commit.reason,/参考温度|pH|条件/)
 assert.equal(f.session.perform(commit.intent).accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 f.text('equivalent-ph-1');assert.equal(f.session.getView().ph,7)
 f.ok(f.session.perform({kind:'rpm',value:300}));commit=getPresentedControls(f.session.getView()).find(c=>c.id==='device-save')
 assert.equal(commit.enabled,false);assert.match(commit.reason,/600–900/)
 assert.equal(f.session.perform(commit.intent).accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.session.perform({kind:'rpm',value:700}));f.text('device-save');assert.equal(f.session.getView().deviceStatus,'saved')
 assert.match(devicePresentationText(f.session.getView()),/已设定.*pH 7.*700 rpm.*非传感器实测/)
})
test('P1-H disabled reasons stay human-readable; no control can bypass not-enrolled, not-placed or loaded guard',()=>{
 const f=fixture();f.ui.selected='equipment';const before=f.store.getSnapshot()
 const list=getPresentedControls(f.session.getView())
 for(const c of list.filter(c=>!c.enabled)){assert.ok(c.reason);assert.equal(c.reason,c.disabledReason);assert.doesNotMatch(c.reason,/interaction\.|sop\.|undefined|not_placed/)}
 const save=list.find(c=>c.id==='device-save');assert.equal(save.enabled,false)
 assert.equal(f.session.perform(save.intent).accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 const html=renderTaskCard(getGuideState(before,f.ctx),{groupLabel:'完整反应组',teachingPlan:true,controls:[save]})
 assert.match(html,/guide-control-reason/);assert.match(html,/disabled/)
})
