import {prepareTransfer} from './prepareTransfer.mjs'
import {createLabModels} from '../src/scene/labModels.ts'
import {createPracticalScene} from '../src/interaction/practicalScene.ts'
import {getPresentationPort} from '../src/interaction/presentationPort.ts'
import {pipetteBodyPickIntent} from '../src/interaction/controlPresentation.ts'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {liquidPalette,tipFillFraction,lotLiquidColor,mixedTeachingColor} from '../src/interaction/liquidPalette.ts'
import {createProfileLiquid} from '../src/scene/liquidMesh.ts'
import {heightForVolumeFraction} from '../src/scene/vesselGeometry.ts'
import {createPipetteFeedback} from '../src/scene/pipetteFeedback.ts'
import {createLabStore} from '../src/lab/store.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
function visual(){
 const scene=new T.Scene(),gun=new T.Group(),box=new T.Group(),source=new T.Group(),vessel=new T.Group(),plunger=new T.Object3D()
 plunger.name='pipette_thumb_button_0';plunger.position.y=.17;gun.add(plunger);gun.position.set(-.2,.8,0);box.position.set(-.4,.8,0);source.position.set(0,.8,0);vessel.position.set(.2,.8,0);scene.add(gun,box,source,vessel)
 const bottle=new T.Mesh(new T.CylinderGeometry(.02,.02,.12,24));bottle.position.y=.06;source.add(bottle)
 const stock=createProfileLiquid({profile:[{radius:.018,y:0},{radius:.018,y:.12}],color:liquidPalette.quercetin});stock.setFraction(.55);source.add(stock.anchor)
 const tube=createProfileLiquid({profile:[{radius:0,y:0},{radius:.013,y:.025},{radius:.013,y:.067}],color:liquidPalette.buffer});tube.setFraction(.5);vessel.add(tube.anchor)
 let reduced=false
 const feedback=createPipetteFeedback({pipette:()=>gun,tipBox:()=>box,source:()=>source,vessel:()=>vessel,sourceLiquid:()=>stock,reduced:()=>reduced})
 feedback.sync('a',false,false,{tipVisualId:'0'})
 const transfer={lotId:'q',color:liquidPalette.quercetin,volumeUl:10,scaleUl:50}
 return{scene,gun,box,source,vessel,plunger,stock,tube,feedback,transfer,setReduced:v=>{reduced=v},frames(n=25){for(let i=0;i<n;i++)feedback.update(.1)},dispose(){feedback.dispose();stock.dispose();tube.dispose();bottle.geometry.dispose();bottle.material.dispose()}}
}
test('B3 palette maps roles and uses bounded/unknown tip fractions without fake zero',()=>{
 const lot={id:'x',reagentId:'x',physicalForm:'solution',availableVolumeUl:1000,solutes:[{substanceId:'quercetin',concentrationMm:10}],solvents:[],activities:[],sourceKind:'teaching_fixture',approvedForQuantitativeUse:false}
 assert.equal(lotLiquidColor(lot),liquidPalette.quercetin)
 assert.equal(lotLiquidColor({...lot,solutes:[],solvents:[{solventId:'methanol',volumeFraction:1}]}),liquidPalette.methanol)
 assert.equal(tipFillFraction(10,50),.2);assert.equal(tipFillFraction(100,50),1);assert.equal(tipFillFraction(0,50),0)
 for(const args of [[NaN,50],[10,0],[Infinity,10],[-1,50],[undefined,50]])assert.equal(tipFillFraction(...args),null)
 const color=mixedTeachingColor([{color:liquidPalette.buffer,volumeUl:10},{color:liquidPalette.quercetin,volumeUl:10}])
 assert.match(color,/^#[0-9a-f]{6}$/);assert.notEqual(color,liquidPalette.buffer);assert.notEqual(color,liquidPalette.quercetin)
})
test('B3 attach and replacement visit explicit phases and context reset removes temporary effects',()=>{
 const f=visual(),phases=new Set();f.feedback.sync('a',true,false,{tipVisualId:'1'})
 for(let i=0;i<20;i++){phases.add(f.feedback.getSnapshot().phase);f.feedback.update(.1)}
 for(const phase of ['lift','move','align','snap','attached'])assert.ok(phases.has(phase),phase)
 assert.equal(f.feedback.getSnapshot().attached,true)
 f.feedback.sync('a',true,false,{tipVisualId:'2'});assert.equal(f.feedback.getSnapshot().phase,'unload');f.frames();assert.equal(f.feedback.getSnapshot().phase,'attached')
 f.feedback.sync('other',false,false,{tipVisualId:'0'});f.frames()
 assert.equal(f.feedback.getSnapshot().phase,'idle');assert.equal(f.feedback.getSnapshot().liquid,0);assert.equal(f.scene.getObjectByName('teaching_tip_slot'),undefined)
 f.dispose()
})
test('B3 accepted aspiration visits source alignment/dip/fill/withdraw and restores illustrative stock level',()=>{
 const f=visual();f.feedback.sync('a',true,false,{tipVisualId:'1'});f.frames()
 const base=f.gun.position.clone(),phases=new Set(),original=f.stock.getSnapshot().fraction
 f.feedback.play({id:'asp',accepted:true,contextKey:'a',kind:'aspirate',transfer:f.transfer})
 for(let i=0;i<30;i++){f.feedback.update(.1);phases.add(f.feedback.getSnapshot().motionPhase)}
 for(const phase of ['align_source','dip','aspirating','withdraw','idle'])assert.ok(phases.has(phase),phase)
 assert.equal(f.feedback.getSnapshot().liquid,.2);assert.equal(f.feedback.getSnapshot().color,liquidPalette.quercetin)
 assert.equal(f.stock.getSnapshot().fraction,original);assert.deepEqual(f.gun.position,base)
 f.dispose()
})
test('B3 accepted dispense shows a drop and drains tip without adding volume a second time',()=>{
 const f=visual();f.setReduced(true);f.feedback.sync('a',true,false,{tipVisualId:'1'});f.feedback.play({id:'asp',accepted:true,contextKey:'a',kind:'aspirate',transfer:f.transfer});f.frames(1);f.setReduced(false)
 const volume=f.tube.getSnapshot(),seen=[]
 f.feedback.play({id:'add',accepted:true,contextKey:'a',kind:'addition',transfer:f.transfer})
 for(let i=0;i<20;i++){f.feedback.update(.1);seen.push(f.feedback.getSnapshot().dropVisible)}
 assert.ok(seen.includes(true));assert.equal(f.feedback.getSnapshot().liquid,0);assert.equal(f.feedback.getSnapshot().dropVisible,false)
 assert.equal(f.tube.getSnapshot().fraction,volume.fraction);assert.equal(f.tube.getSnapshot().height,volume.height)
 f.dispose()
})
test('B3 rejected/stale/replayed receipts and interrupted superseded motion cannot fill the tip',()=>{
 const f=visual();const before=f.feedback.getSnapshot()
 f.feedback.play({id:'bad',accepted:false,contextKey:'a',kind:'aspirate',transfer:f.transfer});f.feedback.play({id:'old',accepted:true,contextKey:'other',kind:'aspirate',transfer:f.transfer});f.frames()
 assert.deepEqual(f.feedback.getSnapshot(),before)
 f.feedback.play({id:'asp',accepted:true,contextKey:'a',kind:'aspirate',transfer:f.transfer})
 f.feedback.play({id:'discard',accepted:true,contextKey:'a',kind:'discard'});f.frames()
 assert.equal(f.feedback.getSnapshot().liquid,0)
 f.feedback.play({id:'asp',accepted:true,contextKey:'a',kind:'aspirate',transfer:f.transfer});f.frames();assert.equal(f.feedback.getSnapshot().liquid,0)
 f.feedback.play({id:'new',accepted:true,contextKey:'a',kind:'aspirate',transfer:f.transfer});f.feedback.interrupt();f.frames();assert.equal(f.feedback.getSnapshot().liquid,.2);assert.equal(f.feedback.getSnapshot().motionPhase,'idle')
 f.feedback.sync('other',false,false);f.frames();assert.equal(f.feedback.getSnapshot().liquid,0);f.dispose()
})
test('B3 reduced motion snaps tip, color and liquid to current accepted state',()=>{
 const f=visual();f.setReduced(true);f.feedback.sync('a',true,false,{tipVisualId:'1'})
 assert.equal(f.feedback.getSnapshot().phase,'attached')
 f.feedback.play({id:'asp',accepted:true,contextKey:'a',kind:'aspirate',transfer:f.transfer});f.frames(1)
 assert.equal(f.feedback.getSnapshot().liquid,.2);assert.equal(f.feedback.getSnapshot().motionPhase,'idle');assert.equal(f.feedback.getSnapshot().color,liquidPalette.quercetin)
 f.feedback.play({id:'add',accepted:true,contextKey:'a',kind:'addition',transfer:f.transfer});f.frames(1)
 assert.equal(f.feedback.getSnapshot().liquid,0);assert.equal(f.feedback.getSnapshot().dropVisible,false);f.dispose()
})
test('B3 reaction color transition and clear-liquid rim never change the frozen volume-height map',()=>{
 const a=createProfileLiquid({profile:[{radius:0,y:0},{radius:.01,y:.03},{radius:.01,y:.08}],color:liquidPalette.water}),b=createProfileLiquid({profile:[{radius:.01,y:0},{radius:.01,y:.08}],color:liquidPalette.water})
 a.setFraction(.7);const old=a.getSnapshot(),expected=heightForVolumeFraction(a.table,.7)
 a.setColor(liquidPalette.quercetin);assert.equal(a.getSnapshot().color,liquidPalette.water)
 for(let i=0;i<5;i++)a.updateColor(.1)
 assert.equal(a.getSnapshot().color,liquidPalette.quercetin);assert.equal(a.getSnapshot().height,expected);assert.equal(a.getSnapshot().fraction,old.fraction)
 assert.equal(b.getSnapshot().color,liquidPalette.water);assert.ok(a.anchor.getObjectByName('teaching_meniscus_highlight').visible)
 a.setFraction(null);assert.equal(a.getSnapshot().fraction,null);assert.equal(a.anchor.getObjectByName('teaching_meniscus_highlight').visible,false)
 a.dispose();b.dispose()
})
test('B3 local tip sequence and pending transfer metadata do not bypass Store guards or mutate volume',()=>{
 const store=createLabStore(),run=store.createRun('R1_standard','teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]}
 let serial=0;const send=(type,payload)=>store.dispatch({id:'B3-'+ ++serial,type,runId:run.id,expectedRevision:store.getSnapshot().runs[0].revision,payload})
 for(const [type,payload]of [['sop.enroll',{version:1}],['run.transition',{nextPhase:'assembling'}],['interaction.enroll',{version:1}]])assert.equal(send(type,payload).accepted,true)
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>'reagent:sop-R1_standard-buffer',getSelectedSampleId:()=>null,selectEntity(){},selectSample(){},onOutcome(){},onChange(){}})
 const before=store.getSnapshot(),id=session.getView().tipVisualId
 assert.equal(session.perform({kind:'tip',command:'attach'}).accepted,true);assert.notEqual(session.getView().tipVisualId,id)
 assert.deepEqual(store.getSnapshot(),before)
 session.perform({kind:'volume',value:10});prepareTransfer(session);assert.equal(session.perform({kind:'command',command:'aspirate'}).accepted,true)
 assert.deepEqual(store.getSnapshot().containers,before.containers);assert.deepEqual(store.getSnapshot().reagentLots,before.reagentLots)
 assert.deepEqual(session.getView().pendingLiquid,{lotId:'sop-R1_standard-buffer',volumeUl:10,scaleUl:50,color:liquidPalette.buffer})
 const pending=store.getSnapshot();assert.equal(session.perform({kind:'tip',command:'replace'}).accepted,false);assert.deepEqual(store.getSnapshot(),pending)
})

test('B3 ordinary body click selects only; clean tips require an explicit control or drop',()=>{
 const view={enabled:true,phase:'assembling',contextKey:'a',tipAttached:false,pending:false}
 assert.equal(pipetteBodyPickIntent(view,true),null)
 assert.equal(pipetteBodyPickIntent(view,false),null);assert.equal(pipetteBodyPickIntent({...view,enabled:false},true),null)
 assert.equal(pipetteBodyPickIntent({...view,phase:'running'},true),null)
 assert.equal(pipetteBodyPickIntent({...view,tipAttached:true},true),null)
 assert.equal(pipetteBodyPickIntent({...view,tipAttached:true,pending:true},true),null)
})
test('B3 reset in the same run/group cancels a receipt even when no tip was installed',()=>{
 const f=visual();f.feedback.play({id:'asp',accepted:true,contextKey:'a',kind:'aspirate',transfer:f.transfer});f.frames(3)
 f.feedback.sync('a',false,false,{resetKey:'accepted-run-reset',tipVisualId:'reset|tip-0'});f.frames()
 assert.equal(f.feedback.getSnapshot().liquid,0);assert.equal(f.feedback.getSnapshot().motionPhase,'idle');assert.equal(f.feedback.getSnapshot().phase,'idle');assert.equal(f.stock.getSnapshot().fraction,.55);f.dispose()
})
test('B3 missing receipt volume metadata remains unknown rather than inventing a fixed fill',()=>{
 const f=visual();f.feedback.play({id:'unknown',accepted:true,contextKey:'a',kind:'aspirate'});f.frames()
 assert.equal(f.feedback.getSnapshot().liquid,null);assert.equal(f.feedback.getSnapshot().targetFraction,null)
 f.dispose()
})

test('B3 real scene reaction fraction and teaching mix follow successful Store inputs, while visual frames do not mutate facts',()=>{
 const store=createLabStore(),run=store.createRun('R1_standard','teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]};let serial=0,selected='reagent:sop-R1_standard-buffer'
 const send=(type,payload)=>store.dispatch({id:'B3-scene-'+ ++serial,type,runId:run.id,expectedRevision:store.getSnapshot().runs[0].revision,payload})
 for(const [type,payload]of [['sop.enroll',{version:1}],['run.transition',{nextPhase:'assembling'}],['interaction.enroll',{version:1}]])assert.equal(send(type,payload).accepted,true)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),models=createLabModels(scene);models.layout.applyMode('R1_standard')
 const practical=createPracticalScene({scene,camera,staticTargets:models.staticTargets,liquids:models.liquids,assets:models.assets,devices:models.devices,enzymeRack:models.enzymeRack})
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>selected,getSelectedSampleId:()=>null,selectEntity:id=>{selected=id},selectSample(){},onOutcome(){},onChange(){}})
 function sync(){
  const s=store.getSnapshot(),c=s.containers.find(c=>c.groupId===ctx.groupId),lots=s.reagentLots.filter(l=>l.id.startsWith('sop-R1_standard-'))
  practical.sync({contextKey:run.id+'|'+ctx.groupId,mode:'R1_standard',bottles:lots.map(l=>({entityId:'reagent:'+l.id,label:l.reagentId,color:lotLiquidColor(l),schematic:true,presentation:l.activities.length?'enzyme_tube':'bottle'})),liquidFraction:c.nominalVolumeUl.value/c.capacityUl,liquidColor:mixedTeachingColor(c.transfers.filter(t=>t.direction==='input').map(t=>({color:lotLiquidColor(s.reagentLots.find(l=>l.id===t.lotId)),volumeUl:t.volumeUl}))),inScene:session.getView()})
 }
 sync()
 const unsub=store.subscribe(sync),unsubActions=store.subscribeActions(o=>{
  if(!o.accepted||o.replayed||!['interaction.aspirate','ledger.add'].includes(o.type))return
  const p=store.getSnapshot().operationHistory.find(op=>op.action.id===o.actionId).action.payload,lot=store.getSnapshot().reagentLots.find(l=>l.id===p.lotId)
  getPresentationPort(scene).operationFeedback({id:o.actionId,accepted:true,contextKey:run.id+'|'+ctx.groupId,kind:o.type==='interaction.aspirate'?'aspirate':'addition',transfer:{lotId:lot.id,color:lotLiquidColor(lot),volumeUl:p.volumeUl,scaleUl:50}})
 })
 for(const role of ['buffer','quercetin']){
  selected='reagent:sop-R1_standard-'+role
  for(const intent of [{kind:'volume',value:10},{kind:'command',command:'aspirate'},{kind:'command',command:'dispense'}]){if(intent.kind==='command'&&intent.command==='aspirate')prepareTransfer(session);assert.equal(session.perform(intent).accepted,true)}
  const facts=store.getSnapshot();for(let i=0;i<60;i++)practical.update(.1);assert.deepEqual(store.getSnapshot(),facts)
 }
 const ledger=store.getSnapshot().containers.find(c=>c.groupId===ctx.groupId),body=models.liquids.get('R1_standard').object.getObjectByName('practical_liquid')
 assert.equal(body.userData.displayFraction,ledger.nominalVolumeUl.value/ledger.capacityUl)
 assert.equal(body.material.color.getHexString(),mixedTeachingColor([{color:liquidPalette.buffer,volumeUl:10},{color:liquidPalette.quercetin,volumeUl:10}]).slice(1))
 assert.equal(ledger.nominalVolumeUl.value,20);assert.equal(store.getSnapshot().analysisResults.length,0)
 unsub();unsubActions();practical.dispose();models.dispose()
})
