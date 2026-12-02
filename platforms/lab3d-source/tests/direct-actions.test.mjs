import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createLabStore} from '../src/lab/store.ts'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
import {resolvePrimaryAction} from '../src/interaction/directActions.ts'
import {getGuideState} from '../src/teaching/steps.ts'
import {confirmTeachingPlan} from './teachingFlowFixture.mjs'
import {prepareTransfer} from './prepareTransfer.mjs'

let serial=0
const describe=id=>({name:id,use:''})
function fixture(mode='R1_standard',enroll=true){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun(mode,'teaching_fixture'),ctx={runId:run.id,groupId:run.groupIds[0]},ui={selected:'reaction'}
 const send=(type,payload)=>store.dispatch({id:'direct-'+ ++serial,type,runId:run.id,expectedRevision:store.getSnapshot().runs[0].revision,payload})
 const ok=r=>assert.equal(r.accepted,true,r.message??JSON.stringify(r.issues))
 ok(send('sop.enroll',{version:1}));ok(send('run.transition',{nextPhase:'assembling'}));if(enroll)ok(send('interaction.enroll',{version:1}))
 const session=createInSceneSession({store,getContext:()=>ctx,getSelectedEntity:()=>ui.selected,getSelectedSampleId:()=>null,selectEntity:id=>{ui.selected=id},selectSample(){},onOutcome(){},onChange(){}})
 const resolve=entityId=>{const view=session.getView();return resolvePrimaryAction({snapshot:store.getSnapshot(),context:ctx,view,guide:getGuideState(store.getSnapshot(),ctx,{selectedEntityId:ui.selected,volumeUl:view.volumeUl}),entityId,describe})}
 return{store,run,ctx,ui,session,send,ok,resolve}
}
test('clicking the current reagent chains the dosing macro; other reagents only explain themselves',()=>{
 const f=fixture()
 const current=f.resolve('reagent:sop-R1_standard-buffer')
 assert.equal(current.kind,'chain');assert.equal(current.selectFirst,'reagent:sop-R1_standard-buffer')
 const other=f.resolve('reagent:sop-R1_standard-sucrose')
 assert.equal(other.kind,'info');assert.match(other.body,/发光/)
 assert.equal(f.store.getSnapshot().containers[0].nominalVolumeUl.value??0,0)
})
test('clicking the pipette or reaction vessel during dosing resolves to the same chain',()=>{
 const f=fixture()
 assert.equal(f.resolve('pipette').kind,'chain')
 assert.equal(f.resolve('reaction').kind,'chain')
 assert.equal(f.resolve('tip-box').kind,'chain')
})
test('before practice starts, clicks only select and never execute',()=>{
 const f=fixture('R1_standard',false)
 assert.equal(f.resolve('reagent:sop-R1_standard-buffer').kind,'select')
 assert.equal(f.resolve('equipment').kind,'select')
})
test('a freshly collected sample resolves to its own quench action through the session channel',()=>{
 const f=fixture()
 for(const [role,v] of [['buffer',10],['quercetin',10],['sucrose',20],['udp',5],['ugt',5],['sus',5],['water',20],['water',20],['water',5]]){
  const lotId='sop-R1_standard-'+role;f.ui.selected='reagent:'+lotId
  if(f.store.getSnapshot().reagentLots.find(l=>l.id===lotId).activities.length)f.ok(f.session.perform({kind:'command',command:'retrieve',lotId}))
  prepareTransfer(f.session,lotId)
  f.ok(f.session.perform({kind:'volume',value:v}))
  f.ok(f.session.perform({kind:'command',command:'aspirate',lotId}))
  f.ok(f.session.perform({kind:'command',command:'dispense'}))
 }
 f.ui.selected='reaction'
 f.ok(f.session.perform({kind:'command',command:'mix'}))
 f.ok(f.session.perform({kind:'command',command:'place'}))
 f.ok(f.session.perform({kind:'command',command:'reference'}))
 f.ok(f.session.perform({kind:'command',command:'commit'}))
 f.ctx.groupId=f.run.groupIds[1]
 for(const [role,v] of [['buffer',10],['quercetin',10],['sucrose',20],['udp',5],['water',20],['water',20],['water',5],['water',10]]){
  const lotId='sop-R1_standard-'+role;f.ui.selected='reagent:'+lotId
  prepareTransfer(f.session,lotId)
  f.ok(f.session.perform({kind:'volume',value:v}))
  f.ok(f.session.perform({kind:'command',command:'aspirate',lotId}))
  f.ok(f.session.perform({kind:'command',command:'dispense'}))
 }
 f.ui.selected='reaction'
 f.ok(f.session.perform({kind:'command',command:'mix'}))
 f.ok(f.session.perform({kind:'command',command:'place'}))
 f.ok(f.session.perform({kind:'command',command:'reference'}))
 f.ok(f.session.perform({kind:'command',command:'commit'}))
 confirmTeachingPlan(f.store,f.run.id)
 f.ok(f.session.perform({kind:'command',command:'audit'}))
 f.ok(f.session.perform({kind:'command',command:'start'}))
 f.ok(f.session.perform({kind:'command',command:'sample',volumeUl:100}))
 const sample=f.store.getSnapshot().samples.find(s=>s.runId===f.run.id&&s.collectedAtMs!==null)
 assert.ok(sample)
 const decision=f.resolve('sample:'+sample.id)
 assert.equal(decision.kind,'execute')
 assert.ok(decision.kind==='execute'&&decision.intent.kind==='command'&&decision.intent.command==='quench')
})
