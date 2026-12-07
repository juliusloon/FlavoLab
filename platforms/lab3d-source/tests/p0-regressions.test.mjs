import {prepareTransfer} from './prepareTransfer.mjs'
import {createOperationFeedback} from '../src/scene/operationFeedback.ts'
import {createProfileLiquid} from '../src/scene/liquidMesh.ts'
import {createLiquidTween} from '../src/scene/liquidTween.ts'
import {createLabModels} from '../src/scene/labModels.ts'
import {createPracticalScene} from '../src/interaction/practicalScene.ts'
import {getPresentationPort} from '../src/interaction/presentationPort.ts'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createLabStore} from '../src/lab/store.ts'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
import {getGuideState} from '../src/teaching/steps.ts'
import {getAdditionGuide} from '../src/teaching/additionGuide.ts'
import {createAdditionPresets} from '../src/interaction/presets.ts'
import {renderTaskCard} from '../src/ui/taskCard.ts'
import {magneticDropTarget} from '../src/interaction/dropMagnet.ts'
let sequence=0
export function fixture(enrolled=true){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun('R1_standard','teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]},ui={selected:'reaction'}
 const send=(type,payload)=>store.dispatch({id:'p0-'+ ++sequence,type,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision,payload})
 const ok=r=>assert.equal(r.accepted,true,r.message??JSON.stringify(r.issues))
 ok(send('sop.enroll',{version:1}));ok(send('run.transition',{nextPhase:'assembling'}));if(enrolled)ok(send('interaction.enroll',{version:1}))
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>ui.selected,getSelectedSampleId:()=>null,selectEntity(id){ui.selected=id},selectSample(){},onOutcome(){},onChange(){}})
 const command=(command,extra={})=>{if(command==='aspirate')prepareTransfer(session,extra.lotId);return session.perform({kind:'command',command,...extra})}
 const guide=()=>getGuideState(store.getSnapshot(),ctx,{selectedEntityId:ui.selected,volumeUl:session.getView().volumeUl})
 return{store,run,ctx,ui,send,ok,session,command,guide}
}
test('P0-D enrolled text path independently selects a batch, volume, aspiration and atomic dispense',()=>{
 const f=fixture(),before=f.store.getSnapshot();f.ui.selected='reagent:sop-R1_standard-buffer'
 let guide=f.guide();assert.equal(guide.currentSmallStepId,'volume')
 const html=renderTaskCard(guide,{groupLabel:'完整组',teachingPlan:true})
 assert.match(html,/data-volume-input="task"/);assert.match(html,/min="5" max="10"/);assert.match(html,/guide-reagent-name.*缓冲液/)
 assert.match(readFileSync(new URL('../src/ui/practicalHud.ts',import.meta.url),'utf8'),/data-current-tools/)
 f.ok(f.session.perform({kind:'volume',value:10}));assert.deepEqual(f.store.getSnapshot(),before)
 assert.equal(f.guide().currentSmallStepId,'aspirate')
 f.ok(f.command('aspirate'));assert.equal(f.guide().currentSmallStepId,'dispense');assert.equal(f.guide().addition.canDiscard,true)
 const pending=f.store.getSnapshot();assert.deepEqual(pending.reagentLots,before.reagentLots);assert.deepEqual(pending.containers,before.containers)
 assert.equal(f.command('aspirate').accepted,false);assert.deepEqual(f.store.getSnapshot(),pending)
 f.ok(f.command('dispense'));assert.equal(f.store.getSnapshot().containers[0].nominalVolumeUl.value,10);assert.equal(f.guide().addition.pending,false)
})
test('P0-D non-enrolled records offer a new practice without new aspiration controls or silent enrollment',()=>{
 const f=fixture(false),before=f.store.getSnapshot(),guide=f.guide()
 assert.equal(guide.primaryAction.intent.command,'new-practice');assert.equal(guide.addition.enrolled,false)
 assert.doesNotMatch(renderTaskCard(guide,{groupLabel:'完整组',teachingPlan:true}),/data-guide-volume/)
 assert.equal(f.command('aspirate').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
})
test('P0-D switching batches invalidates a previous volume rather than silently reusing it',()=>{
 const f=fixture();f.ui.selected='reagent:sop-R1_standard-buffer';f.ok(f.session.perform({kind:'volume',value:10}));f.ok(f.command('aspirate'));f.ok(f.command('dispense'))
 f.ui.selected='reagent:sop-R1_standard-quercetin'
 assert.equal(f.session.getView().volumeUl,null);const before=f.store.getSnapshot()
 assert.equal(f.command('aspirate').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.session.perform({kind:'volume',value:10}));f.ok(f.command('aspirate'))
})
test('P0-D inventory changes during pending disable dispense and require discard and reselection',()=>{
 const f=fixture();f.ui.selected='reagent:sop-R1_standard-buffer';f.ok(f.session.perform({kind:'volume',value:10}));f.ok(f.command('aspirate'))
 const group=f.ctx.groupId;f.ctx.groupId=f.run.groupIds[1]
 f.ok(f.session.perform({kind:'volume',value:10}));f.ok(f.command('aspirate'));f.ok(f.command('dispense'))
 f.ctx.groupId=group
 const before=f.store.getSnapshot(),addition=f.guide().addition
 assert.equal(addition.canDispense,false);assert.match(addition.missing.join(' '),/账本已更新/)
 assert.equal(f.command('dispense').accepted,false);assert.deepEqual(f.store.getSnapshot(),before)
 f.ok(f.command('discard'));assert.equal(f.session.getView().volumeUl,null)
 assert.equal(f.command('aspirate').accepted,false)
})
test('P0-D visible volume options exactly reuse presets without an extra invented 100-uL option',()=>{
 const f=fixture(),view=f.session.getView(),presets=createAdditionPresets(f.store.getSnapshot(),f.ctx,'sop-R1_standard-buffer','read-only')
 assert.deepEqual(view.volumes,presets.map(p=>p.volumeUl))
 assert.deepEqual(getAdditionGuide(f.store.getSnapshot(),f.ctx,'reaction',null).presets.map(p=>p.volumeUl),view.volumes)
 assert.ok(!view.volumes.includes(100))
})
test('P0-D magnet is bounded in screen space and only attracts supplied semantic candidates',()=>{
 const camera=new T.PerspectiveCamera(45,1,.01,100);camera.position.set(0,0,2);camera.lookAt(0,0,0);camera.updateMatrixWorld()
 const hint={id:'reaction',point:new T.Vector3(),radius:.001}
 assert.equal(magneticDropTarget(camera,new T.Vector2(.02,0),[hint],1000,1000),'reaction')
 assert.equal(magneticDropTarget(camera,new T.Vector2(.4,0),[hint],1000,1000),null)
 assert.equal(magneticDropTarget(camera,new T.Vector2(),[],1000,1000),null)
})

test('P0-E dose text, suggested chip, committed totals and instruction share one projection',()=>{
 const f=fixture();f.ui.selected='reagent:sop-R1_standard-buffer'
 let guide=f.guide();assert.equal(guide.addition.plannedRemainingUl,10);assert.equal(guide.addition.suggestedVolumeUl,10)
 f.ok(f.session.perform({kind:'volume',value:10}));guide=f.guide()
 assert.match(guide.instruction,/缓冲液 10 μL/)
 const html=renderTaskCard(guide,{groupLabel:'完整组',teachingPlan:true})
 assert.ok(html.indexOf('教学计划值')<html.indexOf('data-fold="basis"'),'dose source is visible beside the actual and proposed amounts')
 assert.match(html,/总量 0 μL ／ 目标 100 μL/)
 f.ok(f.command('aspirate'));f.ok(f.command('dispense'))
 assert.equal(f.guide().addition.containerVolumeUl,10)
})
test('P0-E missing stock parameters remain unknown and never become fake zero or non-finite dose advice',()=>{
 const f=fixture(),snapshot=structuredClone(f.store.getSnapshot())
 snapshot.reagentLots.find(l=>l.id==='sop-R1_standard-buffer').solutes[0].concentrationMm=null
 const addition=getAdditionGuide(snapshot,f.ctx,'reaction',null)
 assert.equal(addition.plannedRemainingUl,null);assert.equal(addition.suggestedVolumeUl,null);assert.equal(addition.canAspirate,false)
 const guide=getGuideState(snapshot,f.ctx)
 assert.doesNotMatch(renderTaskCard(guide,{groupLabel:'完整组',teachingPlan:true}),/undefined|NaN|Infinity/)
})

test('P0-C equivalent controls start collapsed and guided/free action regions are mutually exclusive',()=>{
 const f=fixture(),html=renderTaskCard(f.guide(),{groupLabel:'完整组',teachingPlan:true,controls:[{id:'sample',label:'取样',enabled:true,intent:{kind:'command',command:'sample'}}]})
 const equivalent=html.match(/<details class="guide-equivalent-controls"[^>]*>/)?.[0];assert.ok(equivalent);assert.doesNotMatch(equivalent,/\\sopen(?:[\\s=>]|$)/)
 const hud=readFileSync(new URL('../src/ui/practicalHud.ts',import.meta.url),'utf8')
 assert.match(hud,/oldActions\.hidden\s*=\s*guideEnabled\s+oldActions\.inert\s*=\s*guideEnabled/)
 assert.match(hud,/routeButtons\.hidden\s*=\s*false\s+routeButtons\.inert\s*=\s*false/)
 assert.ok(!hud.includes("put('[data-task]'"))
 const css=readFileSync(new URL('../src/ui/practicalHud.css',import.meta.url),'utf8')
 assert.doesNotMatch(css,/grid-template-rows:[^;}]*\b(?:210|235)px/);assert.match(css,/#scene-viewport\s*\{\s*min-height:\s*280px/)
})

test('P0-F real accepted addition reaches the original liquid target through intermediate visual frames',()=>{
 const f=fixture(),scene=new T.Scene(),models=createLabModels(scene),camera=new T.PerspectiveCamera()
 models.layout.applyMode('R1_standard')
 const practical=createPracticalScene({scene,camera,staticTargets:models.staticTargets,liquids:models.liquids,assets:models.assets,devices:models.devices})
 const sync=()=>{const c=f.store.getSnapshot().containers[0];practical.sync({contextKey:f.ctx.runId+'|'+f.ctx.groupId,mode:'R1_standard',bottles:[],liquidFraction:c.nominalVolumeUl.value/c.capacityUl,inScene:f.session.getView()})}
 sync();f.ui.selected='reagent:sop-R1_standard-buffer';f.ok(f.session.perform({kind:'volume',value:10}));f.ok(f.command('aspirate'));f.ok(f.command('dispense'))
 const snapshot=f.store.getSnapshot(),c=snapshot.containers[0],target=c.nominalVolumeUl.value/c.capacityUl
 sync();const liquid=models.liquids.get('R1_standard').object.getObjectByName('practical_liquid')
 practical.update(.1);assert.equal(liquid.visible,true);assert.ok(liquid.userData.displayFraction>0&&liquid.userData.displayFraction<target)
 for(let i=0;i<5;i++)practical.update(.1)
 assert.ok(Math.abs(liquid.userData.displayFraction-target)<1e-10);assert.deepEqual(f.store.getSnapshot(),snapshot)
 assert.ok(getPresentationPort(scene).operationFeedback)
 practical.dispose();models.dispose()
})
test('P0-F feedback rejects false/stale receipts, does not replay and restores its private motion nodes',()=>{
 const vessel=new T.Group(),pipette=new T.Group(),liquid=createProfileLiquid({profile:[{radius:.01,y:0},{radius:.01,y:.05}]})
 vessel.add(liquid.anchor);liquid.setFraction(.5)
 const feedback=createOperationFeedback({vessel:()=>vessel,pipette:()=>pipette,liquid:()=>liquid,running:()=>false,reducedMotion:()=>false})
 feedback.reset('run|group')
 feedback.play({id:'bad',accepted:false,contextKey:'run|group',kind:'mix'});assert.equal(feedback.getSnapshot().mixing,false)
 feedback.play({id:'stale',accepted:true,contextKey:'another',kind:'mix'});assert.equal(feedback.getSnapshot().mixing,false)
 feedback.play({id:'one',accepted:true,contextKey:'run|group',kind:'mix'});feedback.update(.1)
 assert.equal(feedback.getSnapshot().mixing,true)
 for(let i=0;i<9;i++)feedback.update(.1)
 feedback.play({id:'one',accepted:true,contextKey:'run|group',kind:'mix'});assert.equal(feedback.getSnapshot().mixing,false)
 feedback.dispose();liquid.dispose()
})
test('P0-F unknown volume remains hidden while known tween targets interpolate without moving the bottom',()=>{
 const tween=createLiquidTween(),liquid=createProfileLiquid({profile:[{radius:.01,y:0},{radius:.01,y:.05}],bottomY:.02})
 tween.setTarget(null);liquid.setFraction(tween.getSnapshot().known?tween.getSnapshot().fraction:null);assert.equal(liquid.body.visible,false)
 tween.setTarget(0,true);tween.setTarget(.5)
 tween.update(.1);liquid.setFraction(tween.getSnapshot().fraction);assert.ok(liquid.getSnapshot().fraction>0);assert.equal(liquid.anchor.position.y,.02)
 for(let i=0;i<5;i++)tween.update(.1)
 assert.equal(tween.getSnapshot().fraction,.5);tween.dispose();liquid.dispose()
})
