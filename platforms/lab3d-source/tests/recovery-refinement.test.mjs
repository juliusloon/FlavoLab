import test from 'node:test'
import assert from 'node:assert/strict'
import {createRouteSession,currentStep} from '../src/student/session.ts'
import {instruction,dispatchPhysical,physical,tickPhysical} from '../src/student/direct.ts'
import {checkpoint,recover} from '../src/student/recovery.ts'
import {labRoutes} from '../src/student/routes.ts'
function next(s){
 checkpoint(s);const w=instruction(s),step=currentStep(s)
 if(w.kind==='adjust'){s.volumeText=String(step.expectedUl/(['P5','P10'].includes(step.tool)?1000:1));dispatchPhysical(s,{kind:'tap',source:w.source})}
 else dispatchPhysical(s,{kind:w.kind,source:w.source,target:w.target},1000)
 tickPhysical(s,10000);checkpoint(s)
}
test('wrong volume can be edited before aspirating without discarding prepared reaction',()=>{
 const s=createRouteSession('R1')
 while(instruction(s).kind!=='adjust')next(s)
 s.volumeText='12';assert.equal(dispatchPhysical(s,{kind:'tap',source:instruction(s).source}),false)
 assert.equal(s.needsReset,false);assert.equal(s.aspirated,false);assert.equal(physical(s).volumes.reaction,0)
 s.volumeText='10';assert.equal(dispatchPhysical(s,{kind:'tap',source:instruction(s).source}),true)
})
test('recovery restores aspiration debit and completed-step volume together across reload',()=>{
 let s=createRouteSession('R1')
 while(!s.aspirated)next(s)
 assert.equal(physical(s).volumes['reagent:buffer'],99990)
 s=JSON.parse(JSON.stringify(s));assert.equal(recover(s),true)
 assert.equal(s.aspirated,false);assert.equal(physical(s).volumes.reaction,0);assert.equal(physical(s).volumes['reagent:buffer'],undefined)
 while(s.stepIndex===0)next(s)
 assert.equal(physical(s).volumes.reaction,10)
 recover(s,true);assert.equal(s.stepIndex,0);assert.equal(physical(s).volumes.reaction,0)
 assert.ok(s.log.some(x=>x.kind==='warning'&&x.text.includes('回退')))
})
test('settings reject a wrong value and preserve corrections',()=>{
 const s=createRouteSession('R2');s.started=true;s.stepIndex=labRoutes[1].steps.findIndex(x=>x.id==='r2-conditions')
 s.settingText.temperature='95'
 assert.equal(dispatchPhysical(s,{kind:'panel',source:'settings'}),false);assert.equal(s.settingText.temperature,'95')
 s.settingText.temperature='55'
 assert.equal(dispatchPhysical(s,{kind:'panel',source:'settings'}),true)
})
test('zero sample, sixty and 240 minute endpoints stay distinct',()=>{
 const r=labRoutes[1];assert.deepEqual(r.hplc.results.map(x=>x.sample),['R2-0min','R2-60min','R2-240min'])
 assert.equal(r.hplc.results[2].productConcentrationMm,19.87)
 const ids=r.steps.map(x=>x.id);assert.ok(ids.indexOf('r2-water')<ids.indexOf('r2-enzyme'))
 assert.ok(!r.steps.some(x=>x.source==='reagent:extractant'))
})
