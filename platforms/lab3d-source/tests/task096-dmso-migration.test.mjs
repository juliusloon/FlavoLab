import test from 'node:test'
import assert from 'node:assert/strict'
import {createRouteSession,currentRoute} from '../src/student/session.ts'
import {physical} from '../src/student/direct.ts'
import {migrateWorkflow} from '../src/student/workflowMigration.ts'
for(const dispensed of [false,true])test('legacy 1 μL DMSO '+(dispensed?'dispensed':'aspirated')+' is auditable and does not carry into the new working solution',()=>{
 const s=Object.assign(createRouteSession('R1'),{planId:'dmso-1',workflowVersion:12,started:true,stepIndex:2,volumeText:'1',aspirated:true,cycleDispensed:dispensed})
 const p=physical(s);Object.assign(p,{volumes:{reaction:dispensed?21:20,'reagent:dmso':99999},transfers:dispensed?[{step:'r1-dmso-variation',source:'reagent:dmso',target:'reaction',volume:1}]:[]})
 migrateWorkflow(s)
 assert.equal(physical(s).volumes.reaction,20);assert.equal(physical(s).volumes['reagent:dmso'],100000)
 assert.equal(s.aspirated,false);assert.equal(s.cycleDispensed,false);assert.equal(s.legacyRecipeAudits.length,1)
 assert.equal(currentRoute(s).steps[2].expectedUl,2);assert(s.log.at(-1).text.includes('旧版'))
})
test('a completed legacy composition keeps its quantities and old recipe identity',()=>{
 const s=Object.assign(createRouteSession('R1'),{planId:'dmso-1',workflowVersion:12,started:true,complete:true,stepIndex:17})
 const p=physical(s);p.volumes={'reagent:dmso':99999,reaction:100};const old=structuredClone(p)
 migrateWorkflow(s)
 assert.deepEqual(physical(s),old);assert(s.legacyDmsoRecipe)
 assert.equal(currentRoute(s).steps.find(x=>x.id==='r1-dmso-variation').expectedUl,1)
 assert.equal(currentRoute(s).steps.find(x=>x.id==='r1-water').expectedUl,44)
})

test('recovery keeps a migrated checkpoint on the working solution without repeating old DMSO',async()=>{
 const {checkpoint,recover}=await import('../src/student/recovery.ts')
 const s=Object.assign(createRouteSession('R1'),{planId:'dmso-1',workflowVersion:12,started:true,stepIndex:2})
 const p=physical(s);p.volumes={reaction:20,'reagent:dmso':100000}
 checkpoint(s)
 p.volumes.reaction=21;p.volumes['reagent:dmso']=99999
 p.transfers=[{step:'r1-dmso-variation',source:'reagent:dmso',target:'reaction',volume:1}]
 Object.assign(s,{volumeText:'1',aspirated:true,cycleDispensed:true})
 migrateWorkflow(s)
 assert.equal(physical(s).volumes.reaction,20)
 assert.equal(s.legacyRecipeAudits[0].physical.volumes.reaction,21)
 assert.equal(s.checkpoints[0].state.workflowVersion,s.workflowVersion)
 assert.equal(recover(s),true)
 assert.equal(physical(s).volumes.reaction,20)
 assert.equal(currentRoute(s).steps[2].expectedUl,2)
 assert.equal(s.aspirated,false)
 assert(s.legacyRecipeAudits.some(a=>a.physical.volumes.reaction===21),'recover must preserve the original dispensed record')
})
