import test from 'node:test'
import assert from 'node:assert/strict'
import {createRouteSession,currentStep} from '../src/student/session.ts'
import {instruction,dispatchPhysical,tickPhysical,physical} from '../src/student/direct.ts'
import {checkpoint,recover} from '../src/student/recovery.ts'
import {labRoutes} from '../src/student/routes.ts'
function next(s){checkpoint(s);const w=instruction(s),step=currentStep(s);if(w.kind==='adjust'){if(step.kind==='mass')s.massText=String(step.expectedG);else s.volumeText=String(step.expectedUl/(['P5','P10'].includes(step.tool)?1000:1));assert.ok(dispatchPhysical(s,{kind:'tap',source:w.source}))}else assert.ok(dispatchPhysical(s,{kind:w.kind,source:w.source,target:w.target},1000));tickPhysical(s,10000)}
function until(s,p){for(let i=0;i<1000&&!p();i++)next(s);assert.ok(p(),JSON.stringify(instruction(s)))}
test('R3 reloading and closing do not consume the conversion clock',()=>{
 const s=createRouteSession('R3');until(s,()=>currentStep(s).id==='r3-convert')
 const events=[];while(instruction(s).source!=='clock'){events.push(instruction(s).source);next(s);assert.equal(currentStep(s).id,'r3-convert')}
 assert.ok(events.includes('reaction:cap'));assert.ok(events.includes('reaction'));assert.ok(events.includes('equipment:lid'))
 next(s);assert.notEqual(currentStep(s).id,'r3-convert')
})
test('same tool remains held between adjacent micro transfers and repeated glass transfers',()=>{
 for(const route of ['R1','R3']){const s=createRouteSession(route);until(s,()=>route==='R1'?s.stepIndex===1:s.repetition===1&&!s.cycleDispensed);assert.ok(physical(s).held?.startsWith('tool:'));assert.notEqual(instruction(s).text,'拿取 P20')}
})
test('filter input, syringe and receiving vial conserve teaching volume and remain separate',()=>{
 const s=createRouteSession('R1');until(s,()=>instruction(s).source.startsWith('syringe-fill:'));const p=physical(s),id='sample:R1-30min'
 assert.equal(p.locations['vial:'+id],'filter:receiver');assert.equal(p.caps['vial:'+id],true);assert.equal(p.volumes[id],500)
 next(s);assert.equal(p.volumes[id],0);assert.equal(p.volumes.syringe,500);next(s)
 assert.equal(p.volumes.syringe,0);assert.equal(p.volumes['vial:'+id],500)
})
test('R2 must load standard even if sample vials were loaded in preceding step',()=>{
 const s=createRouteSession('R2');until(s,()=>currentStep(s).kind==='hplc'&&s.hplcStage==='inject')
 next(s);assert.equal(s.hplcStage,'inject');assert.equal(instruction(s).source,'standard:isoquercitrin')
})
test('recovery cancels pending processing and replays to the same end state',()=>{
 const s=createRouteSession('R1');until(s,()=>instruction(s).source==='filter:start');const w=instruction(s);dispatchPhysical(s,{kind:w.kind,source:w.source},1000);assert.ok(physical(s).busyUntil)
 recover(s);assert.equal(physical(s).busyUntil,0);assert.equal(physical(s).pending,null)
 until(s,()=>s.complete);assert.equal(physical(s).volumes['vial:sample:R1-30min'],500)
})
test('whole-cell solid feed requires taring, weighing and physical transfer before conversion',()=>{
 const step=labRoutes[2].steps.find(s=>s.kind==='mass');assert.equal(step.expectedG,.392)
 const s=createRouteSession('R3');until(s,()=>instruction(s).source==='mass-confirm')
 const p=physical(s),events=p.events.filter(e=>e.step===step.id)
 assert(events.some(e=>e.source==='boat'&&e.target==='balance:pan'))
 assert(events.some(e=>e.source==='balance:tare'))
 assert(events.some(e=>e.source==='spatula'&&e.target==='solid:quercetin'))
 assert(events.some(e=>e.source==='spatula'&&e.target==='boat'))
 assert.equal(Number(s.massText),.392)
 assert(!p.processed.reaction?.some(x=>x.includes('0.392 g')))
 const cursor=p.fields['mass:phase'];s.massText='0.3'
 assert.equal(dispatchPhysical(s,{kind:'panel',source:'mass-confirm'}),false)
 assert.equal(p.fields['mass:phase'],cursor)
 s.massText='.392';next(s)
 until(s,()=>instruction(s).source==='boat'&&instruction(s).target==='reaction')
 assert.equal(dispatchPhysical(s,{kind:'drop',source:'boat',target:'balance:pan'}),false)
 assert.equal(currentStep(s).id,'r3-feed')
 next(s);assert.equal(currentStep(s).id,'r3-convert')
 assert(p.processed.reaction.some(x=>x.includes('0.392 g')))
})
