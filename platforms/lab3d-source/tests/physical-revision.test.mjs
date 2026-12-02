import assert from 'node:assert/strict'
import test from 'node:test'
import { createRouteSession } from '../src/student/session.ts'
import { advanceProcedure } from '../src/student/inspect.ts'
import { physical } from '../src/student/direct.ts'

test('each chemical route collects both layers and retains its documented organic solvent',()=>{
  for(const [planId,retained] of [['position-3','上层乙酸乙酯相'],['position-5','上层乙酸乙酯相'],['position-7','下层二氯甲烷相']]){
    const s=createRouteSession('chem-synthesis');s.planId=planId
    const done=advanceProcedure(s,s=>s.complete)
    const p=physical(done)
    assert.deepEqual(p.processed['sep:retained'],[retained])
    const sources=p.events.map(e=>e.source)
    assert(sources.indexOf('chem:sep-valve')>sources.indexOf('sep-settle'))
    assert(sources.indexOf('chem:sep-pour')>sources.indexOf('chem:sep-valve'))
    assert(sources.includes('a-workup:resin-filter'))
    assert(sources.includes('a-workup:celite'))
  }
})

test('405 nm option measures the sample only after blank correction',()=>{
  const s=createRouteSession('R2');s.planId='zhang-ph-6.5'
  const done=advanceProcedure(s,s=>s.complete),p=physical(done)
  assert.deepEqual(p.processed['uv:method'],['405 nm'])
  const sources=p.events.map(e=>e.source)
  assert(sources.indexOf('od600:zero')<sources.indexOf('od600:start'))
  assert.equal(p.locations['od:cuvette'],'od:sample-rest')
})
