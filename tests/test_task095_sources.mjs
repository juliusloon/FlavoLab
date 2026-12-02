import test from 'node:test'
import assert from 'node:assert/strict'
import { tasks, catalogVersion, validatePlan } from '../platforms/lab3d-source/src/student/courseCatalog.ts'
import { studentInvestigations } from '../platforms/lab3d-source/src/student/courseSelection.ts'
import { synthesisPlan } from '../platforms/lab3d-source/src/student/chemistry.ts'
import { routeById } from '../platforms/lab3d-source/src/student/routes.ts'
import { createRouteSession } from '../platforms/lab3d-source/src/student/session.ts'
import { advanceProcedure } from '../platforms/lab3d-source/src/student/inspect.ts'
import { chemicalOperation } from '../platforms/lab3d-source/src/student/chemicalOperations.ts'
test('owner map has five executable standards without reusing the archived R1 identity',()=>{
 const active=tasks.filter(t=>t.mode==='standard'&&Object.hasOwn(studentInvestigations,t.id))
 assert.equal(active.length,5)
 const r1=active.find(t=>t.route==='r1-a')
 assert.equal(r1.id,'r1-a-map-standard')
 assert.equal(r1.groups[0].plan,'scheme-2002')
 assert.equal(catalogVersion,'course-4')
 assert(tasks.some(t=>t.id==='r1-a-standard'&&t.methodId==='kajjout-structure'))
})
test('2002 and 2011 readings remain distinct, unknown elapsed time and total yield are not zero',()=>{
 const t=tasks.find(t=>t.id==='r1-a-map-standard')
 assert(t.groups[0].readings.every(r=>r.source.includes('Bouktaib 2002')))
 assert.equal(t.groups[0].readings.find(r=>r.metric==='mass').value,465)
 assert(!t.groups[0].readings.find(r=>r.metric==='mass').label.includes('高分辨'))
 assert.equal(synthesisPlan('scheme-2002').hours,undefined)
 assert.equal(synthesisPlan('scheme-2002').total,undefined)
 assert.equal(synthesisPlan('position-3').mass,'487.0848')
})
test('owner-map R1 completes with its own intermediate handoff and independent analysis sample',()=>{
 const s=createRouteSession('chem-synthesis');s.planId='scheme-2002'
 const done=advanceProcedure(s,draft=>draft.complete)
 assert(done.complete)
 assert(done.physical.processed['chem:a:protected'])
 assert(done.physical.processed['chem:a:identified'])
 assert(done.physical.processed['chem:product'])
 assert(done.physical.processed['ms:batch'].some(s=>s.includes('ESI-MS')))
 assert(!done.physical.events.some(e=>e.source==='a-workup:benzyl'))
 assert.equal(routeById('chem-synthesis','scheme-2002').doi,'10.1016/S0040-4039(02)01264-9')
 assert(chemicalOperation('scheme-2002','a-protect-hold').join('').includes('5 min'))
})

test('legacy plans retain their source and can resume without becoming new-map standards',()=>{
 const t=tasks.find(t=>t.id==='r1-a-standard'),g=t.groups[0]
 const plan={runId:'legacy-run',routeId:t.route,taskId:t.id,mode:t.mode,catalogVersion:'course-3',methodId:t.methodId,samplingPlanId:t.samplingPlanId,groups:[{conditionId:g.id,sampleId:'B01'}],representativeSampleId:'B01'}
 const accepted=validatePlan(plan,'legacy-run')
 assert.equal(accepted.plan.catalogVersion,'course-3')
 assert.equal(accepted.task.methodId,'kajjout-structure')
 assert.equal(accepted.task.groups[0].plan,'position-3')
})
test('rack holes clear the vessel body but retain the moulded collar',async()=>{
 const {microRack,largeRack}=await import('../platforms/lab3d-source/src/student/rackSeating.ts')
 const {vesselProfile,radiusAtHeight}=await import('../platforms/lab3d-source/src/scene/vesselGeometry.ts')
 for(const rack of [microRack,largeRack]){
  const wall=Math.max(.00015,rack.tubeRadius*.045)
  assert(rack.holeRadius>rack.tubeRadius+wall)
  assert(rack.holeRadius<rack.tubeRadius*1.06+wall)
  const profile=vesselProfile('tube',rack.tubeRadius,rack.tubeHeight)
  const radius=radiusAtHeight(profile,rack.plateY-rack.bottomY)+wall
  assert(radius<rack.holeRadius,'the body below the collar must clear the lower face of the plate')
  assert(rack.bottomY>=.0055,'tube bottom may not penetrate the rack base')
 }
})
