import test from 'node:test'
import assert from 'node:assert/strict'
import {createRouteSession,currentStep} from '../src/student/session.ts'
import {labRoutes} from '../src/student/routes.ts'
import {buildInspectionSnapshot} from '../src/student/inspect.ts'
import {instruction,physical,dispatchPhysical,tickPhysical,currentField,transferTarget,sampleIds,canBatch,vialIds,canRepeatProcedure,skipRepeatedProcedure} from '../src/student/direct.ts'

function doAction(s) {
  const want=instruction(s), step=currentStep(s), p=physical(s)
  if(want.kind==='adjust') {
    let delta
    if(step.kind==='transfer') delta=step.expectedUl-Number(s.volumeText||0)*(['P5','P10'].includes(s.selectedTool)?1000:1)
    else if(want.source==='spatula')delta=step.expectedG-Number(s.massText||0)
    else {const f=currentField(s);const expected=f?.expected??({'quench:temperature':100,'quench:duration':30,'centrifuge:rcf':12000,'centrifuge:duration':5}[want.source]);delta=expected-(p.fields[f?.key??want.source]??0)}
    assert.equal(dispatchPhysical(s,{kind:'adjust',source:want.source,delta}),true,want.text)
    assert.equal(dispatchPhysical(s,{kind:'tap',source:want.source}),true,want.text+' '+s.message)
  } else {
    assert.equal(dispatchPhysical(s,{kind:want.kind,source:want.source,target:want.target},1000),true,want.text)
    tickPhysical(s,10000)
  }
}
for(const r of labRoutes)test(r.id+' all model actions preserve complete route and sample identity',()=>{
  const s=createRouteSession(r.id);let guard=0
  while(!s.complete&&guard++<1000)doAction(s)
  assert.ok(s.complete,'stalled '+JSON.stringify(instruction(s))+' '+s.message)
  assert.equal(s.sampleCount,r.hplc.results.length)
  assert.equal(physical(s).loaded.length,r.hplc.results.length)
  assert.ok(physical(s).events.length>50)
  for(const id of sampleIds(s))assert.ok(physical(s).processed[id]?.length)
  for(const id of vialIds(s))assert.ok(physical(s).loaded.includes(id))
  if(r.id==='R1') {assert.equal(physical(s).volumes.reaction,0);assert.equal(physical(s).volumes['vial:sample:R1-30min'],500)}
  if(r.id==='R2')assert.equal(physical(s).volumes.reaction,9700)
  if(r.id==='R3')assert.equal(physical(s).volumes.reaction,48000)
})
test('wrong entity or drag target cannot advance or change liquid',()=>{
  const s=createRouteSession('R1');doAction(s)
  const index=s.stepIndex,events=physical(s).events.length
  for(const source of ['equipment','hplc','reagent:water','reaction'])assert.equal(dispatchPhysical(s,{kind:'tap',source}),false)
  assert.equal(s.stepIndex,index);assert.equal(physical(s).events.length,events);assert.equal(physical(s).volumes.reaction,0)
})
test('successful recovery replaces stale error feedback',()=>{
  const s=createRouteSession('R1');doAction(s)
  assert.equal(dispatchPhysical(s,{kind:'tap',source:'equipment'}),false)
  assert.equal(s.messageKind,'error')
  assert.equal(dispatchPhysical(s,{kind:'tap',source:'tool:P20'}),true)
  assert.equal(s.messageKind,'success')
  assert.match(s.message,/已完成/)
})
test('docking is not aspiration; a duplicate plunger action cannot dispense into source',()=>{
  const s=createRouteSession('R1')
  while(instruction(s).source!=='tool:P20:plunger')doAction(s)
  assert.equal(s.aspirated,false);assert.equal(physical(s).volumes.reaction,0)
  doAction(s);assert.equal(s.aspirated,true)
  assert.equal(dispatchPhysical(s,{kind:'hold',source:'tool:P20:plunger'}),false)
  assert.equal(physical(s).volumes.reaction,0)
})
test('settings use the panel and reject model gesture substitution',()=>{
 const s=createRouteSession('R2');s.started=true;s.stepIndex=labRoutes.find(r=>r.id==='R2').steps.findIndex(step=>step.id==='r2-conditions')
 const want=instruction(s);assert.equal(want.kind,'panel')
 assert.equal(dispatchPhysical(s,{kind:'tap',source:want.source}),false)
 assert.equal(dispatchPhysical(s,{kind:'panel',source:'settings'}),true)
})
test('restored pending equipment work commits exactly once',()=>{
  const s=createRouteSession('R1');s.started=true;s.stepIndex=10
  assert.equal(dispatchPhysical(s,{kind:'hold',source:'equipment:start'},1000),true)
  const restored=JSON.parse(JSON.stringify(s))
  assert.equal(tickPhysical(restored,2000),false)
  assert.equal(tickPhysical(restored,3600),true)
  assert.equal(tickPhysical(restored,4000),false)
  assert.equal(restored.timelineStarted,true)
})
test('R3 never routes methanol-treated culture to OD measurement',()=>{const ids=labRoutes[2].steps.map(x=>x.id);assert.ok(!ids.some(x=>/stabilize|od12|od48/.test(x)));assert.ok(ids.includes('r3-prepare'))})
test('repeat batch requires one complete manual cycle and records exact remaining volume',()=>{
 const s=createRouteSession('R3')
 while(!canBatch(s))doAction(s)
 assert.equal(physical(s).volumes.reaction,10000)
 assert.equal(dispatchPhysical(s,{kind:'panel',source:'batch'}),true)
 assert.equal(currentStep(s).id,'r3-medium-topup');assert.equal(physical(s).volumes.reaction,40000)
 assert.ok(physical(s).transfers.filter(x=>x.step==='r3-medium').length===4)
})
test('HPLC repeat skips remaining vials and stops before manual closing and starting',()=>{
 const route=labRoutes.find(r=>r.id==='R2')
 const s=buildInspectionSnapshot(route.id,route.steps.findIndex(step=>step.kind==='hplc'))
 while(physical(s).loaded.length===0)doAction(s)
 assert.equal(canRepeatProcedure(s),true)
 assert.equal(skipRepeatedProcedure(s),true)
 assert.deepEqual(physical(s).loaded,vialIds(s))
 assert.equal(physical(s).events.filter(e=>e.target==='hplc:tray'&&e.method==='batch').length,2)
 assert.equal(instruction(s).source,'hplc:lid')
 assert.equal(canRepeatProcedure(s),false)
 doAction(s)
 assert.equal(instruction(s).source,'hplc:start')
})
test('R2 stops each aliquot before the next reaction interval',()=>{
 const ids=labRoutes.find(r=>r.id==='R2').steps.map(step=>step.id)
 assert.ok(ids.indexOf('r2-sample0')<ids.indexOf('r2-heat0'))
 assert.ok(ids.indexOf('r2-sample60')<ids.indexOf('r2-heat60')&&ids.indexOf('r2-heat60')<ids.indexOf('r2-wait240'))
})
test('sampling from a loaded reactor requires opening the device lid first',()=>{
 const s=createRouteSession('R1');s.started=true;s.stepIndex=labRoutes.find(r=>r.id==='R1').steps.findIndex(step=>step.id==='r1-sample');s.volumeText='100';s.tipAttached=true
 const p=physical(s);p.toolReady=true;p.adjusted=true;p.locations.reaction='equipment:slot';p.volumes.reaction=100
 assert.equal(instruction(s).source,'equipment:lid')
 assert.equal(dispatchPhysical(s,{kind:'tap',source:'reaction:cap'}),false)
 assert.equal(dispatchPhysical(s,{kind:'tap',source:'equipment:lid'}),true)
 assert.equal(instruction(s).source,'reaction')
 assert.equal(instruction(s).target,'reaction-home')
})
test('P200 physical dial starts at its lower bound and fine adjustments reach 45 uL',()=>{
 const s=createRouteSession('R1');s.started=true;s.stepIndex=6
 doAction(s);assert.equal(s.volumeText,'20')
 dispatchPhysical(s,{kind:'adjust',source:'tool:P200:dial',delta:20})
 dispatchPhysical(s,{kind:'adjust',source:'tool:P200:dial',delta:5})
 assert.equal(s.volumeText,'45')
})

test('route results keep literature conditions and units explicit',()=>{
 const r1=labRoutes[0],r2=labRoutes[1],r3=labRoutes[2]
 assert.equal(r1.hplc.results[0].productConcentrationMm,0.45)
 assert.equal(r2.hplc.results.find(r=>r.sample==='R2-60min').productConcentrationMm,18.25)
 const endpoint=r3.hplc.results.find(r=>r.sample==='R3-48h')
 assert.equal(endpoint.productConcentrationGL,10.01);assert.equal(endpoint.yieldPercent,85);assert.equal(endpoint.conversionPercent,null)
 assert.ok(!r3.hplc.results.some(r=>r.sample==='R3-24h'))
})
