import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLabStore } from '../src/lab/store.ts'
import { createTeachingReagentLots } from '../src/lab/reagents.ts'
import { createTimelineScheduler } from '../src/lab/timelineScheduler.ts'
import { emptyProcessingParameters, getSampleProtocol } from '../src/lab/sampleProtocols.ts'
import { calculateLedgerReadouts } from '../src/lab/ledger.ts'
import { validateSampleForAnalysis } from '../src/lab/samples.ts'

let seq = 0
const snap = store => store.getSnapshot()
function send(store, runId, type, payload, id = 'sample-test-' + ++seq) {
  return store.dispatch({ id, type, runId, payload, expectedRevision: snap(store).runs.find(r => r.id === runId).revision })
}
function ok(result) { assert.equal(result.accepted, true, JSON.stringify(result.issues)); return result }
function setup(routeMode = 'R1_standard', prepareParallel = false) {
  const store = createLabStore({ reagentLots: createTeachingReagentLots() })
  const run = store.createRun(routeMode, 'teaching_fixture')
  ok(send(store, run.id, 'run.transition', { nextPhase: 'assembling' }))
  if (prepareParallel) ok(send(store, run.id, 'sample.parallel', {
    groupId: run.groupIds[0], lotId: 'teaching-water', volumeUl: 100, capacityUl: 2000,
  }))
  for (const groupId of run.groupIds) {
    const c = snap(store).containers.find(c => c.groupId === groupId && !snap(store).parallelSources.some(p => p.containerId === c.id))
    const lot = snap(store).reagentLots.find(l => l.id === 'teaching-water')
    ok(send(store, run.id, 'ledger.add', { containerId: c.id, lotId: lot.id, volumeUl: 100,
      expectedLedgerRevision: c.revision, expectedStockVolumeUl: lot.availableVolumeUl }))
    ok(send(store, run.id, 'ledger.mix', { containerId: c.id }))
    ok(send(store, run.id, 'group.prepare', { groupId, preparation: {
      containerReady: true, substratePresent: true, conditionsConfigured: true,
      enzymePresent: !routeMode.startsWith('R3_') && groupId.endsWith('complete'),
      cellsPresent: routeMode.startsWith('R3_') && groupId.endsWith('complete'),
    } }))
  }
  ok(send(store, run.id, 'run.transition', { nextPhase: 'configuring' }))
  ok(send(store, run.id, 'run.transition', { nextPhase: 'ready' }))
  return { store, run, source: snap(store).containers.find(c => c.groupId === run.groupIds[0] &&
    !snap(store).parallelSources.some(p => p.containerId === c.id)) }
}
function start(store, run) { ok(send(store, run.id, 'run.transition', { nextPhase: 'running' })) }
function plan(store, run, source, volumeUl = 20, overrides = {}) {
  const id = 'plan-' + ++seq
  ok(send(store, run.id, 'sample.plan', { sourceContainerId: source.id,
    samplingMode: 'serial', volumeUl, capacityUl: 2000, plannedAtMs: null, ...overrides }, id))
  return snap(store).samples.find(s => s.id === 'sample:' + id)
}
function collect(store, run, sample) {
  ok(send(store, run.id, 'sample.collect', { sampleId: sample.id }))
  return snap(store).samples.find(s => s.id === sample.id)
}
function quench(store, run, sampleId, protocolId, methanol = false) {
  ok(send(store, run.id, 'sample.startQuench', { sampleId, protocolId,
    methanolLotId: methanol ? 'teaching-methanol' : null, methanolVolumeUl: methanol ? 400 : null }))
}
function currentSample(store, id) { return snap(store).samples.find(s => s.id === id) }

test('serial collection atomically reduces 100 -> 80 -> 50 and creates unique traceable samples', () => {
  const { store, run, source } = setup()
  start(store, run)
  store.advanceTimelines(500)
  const a = collect(store, run, plan(store, run, source, 20))
  const b = collect(store, run, plan(store, run, source, 30))
  assert.notEqual(a.id, b.id)
  assert.equal(a.collectedAtMs, 60000)
  assert.equal(a.status, 'collected')
  assert.equal(a.quenchCompletedAtMs, null)
  assert.equal(a.sourceContainerId, source.id)
  assert.equal(a.groupId, run.groupIds[0])
  assert.equal(a.collectedPlanVersion, snap(store).runs.find(r => r.id === run.id).planVersion)
  assert.equal(snap(store).containers.find(c => c.id === source.id).nominalVolumeUl.value, 50)
  assert.equal(snap(store).sampleLedgers.find(l => l.id === a.ledgerId).nominalVolumeUl.value, 20)
  assert.equal(snap(store).sampleLedgers.find(l => l.id === b.ledgerId).nominalVolumeUl.value, 30)
})
test('oversized manual sample preserves source, planned target and every state field', () => {
  const { store, run, source } = setup()
  start(store, run)
  const sample = plan(store, run, source, 101)
  const before = snap(store)
  const result = send(store, run.id, 'sample.collect', { sampleId: sample.id })
  assert.equal(result.accepted, false)
  assert.deepEqual(snap(store), before)
  assert.equal(currentSample(store, sample.id).status, 'planned')
  assert.equal(snap(store).sampleLedgers.length, 0)
})
test('timeline oversized sample rejects source/destination/event/receipt as one transaction', () => {
  const { store, run, source } = setup()
  const version = snap(store).runs.find(r => r.id === run.id).planVersion + 1
  ok(send(store, run.id, 'timeline.plan', { pausePolicy: 'pause_on_due', events: [{
    id: 'oversized-event', runId: run.id, type: 'sample', dueAtMs: 60000, targetId: source.id,
    actionSpecification: { planVersion: version, volumeUl: 101 }, dependencies: [], sameTimeOrder: 1,
    sourceKind: 'teaching_fixture',
  }] }))
  start(store, run)
  store.advanceTimelines(500)
  const before = snap(store)
  assert.equal(before.samples.length, 1)
  assert.equal(before.samples[0].status, 'planned')
  assert.equal(send(store, run.id, 'timeline.execute', { eventId: 'oversized-event', planVersion: version }).accepted, false)
  assert.deepEqual(snap(store), before)
})
test('timeline success records the same operation ID on actual sample and event', () => {
  const { store, run, source } = setup()
  const version = snap(store).runs.find(r => r.id === run.id).planVersion + 1
  ok(send(store, run.id, 'timeline.plan', { pausePolicy: 'pause_on_due', events: [{
    id: 'sample-event', runId: run.id, type: 'sample', dueAtMs: 60000, targetId: source.id,
    actionSpecification: { planVersion: version, volumeUl: 20 }, dependencies: [], sameTimeOrder: 1,
    sourceKind: 'teaching_fixture',
  }] }))
  start(store, run); store.advanceTimelines(500)
  const sampleId = snap(store).samples[0].id
  const before = snap(store)
  assert.equal(send(store, run.id, 'sample.collect', { sampleId }).accepted, false)
  assert.deepEqual(snap(store), before)
  ok(send(store, run.id, 'timeline.execute', { eventId: 'sample-event', planVersion: version }, 'one-timeline-sample'))
  const sample = currentSample(store, sampleId)
  assert.equal(sample.collectionOperationId, 'one-timeline-sample')
  assert.equal(snap(store).timelineEvents[0].executionOperationId, sample.collectionOperationId)
  assert.equal(sample.plannedAtMs, 60000)
  assert.equal(sample.collectedAtMs, 60000)
  assert.equal(sample.status, 'collected')
  assert.equal(snap(store).containers.find(c => c.id === source.id).nominalVolumeUl.value, 80)
})
test('R1 exact standard 100 + 400 methanol records 500uL and nominal fivefold dilution', () => {
  const { store, run, source } = setup()
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 100))
  store.advanceSampleProcessing(500)
  quench(store, run, sample.id, 'r1_standard_methanol', true)
  const current = currentSample(store, sample.id)
  assert.equal(current.volumeUl.value, 500)
  assert.equal(current.nominalDilutionFactor.value, 5)
  assert.equal(current.quenchDelayMs, 60000)
  assert.equal(current.quenchStartedAtMs, sample.collectedAtMs + 60000)
  assert.equal(snap(store).reagentLots.find(l => l.id === 'teaching-methanol').availableVolumeUl, 9600)
  ok(send(store, run.id, 'sample.completeQuench', { sampleId: sample.id }))
  assert.equal(currentSample(store, sample.id).status, 'quenched')
  ok(send(store, run.id, 'sample.ready', { sampleId: sample.id }))
  assert.equal(currentSample(store, sample.id).status, 'ready_for_analysis')
})
test('400uL rule never applies to arbitrary aliquots, fed batch or 1mL contexts', () => {
  const { store, run, source } = setup()
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 20))
  const before = snap(store)
  assert.equal(send(store, run.id, 'sample.startQuench', { sampleId: sample.id,
    protocolId: 'r1_standard_methanol', methanolLotId: 'teaching-methanol', methanolVolumeUl: 400 }).accepted, false)
  assert.deepEqual(snap(store), before)
  assert.equal(getSampleProtocol('R1_standard', 20, 100).methanolVolumeUl, null)
  assert.equal(getSampleProtocol('R1_standard', 100, 1000).methanolVolumeUl, null)
  assert.equal(getSampleProtocol('R1_fed_batch', 1000, 1000).methanolVolumeUl, null)
  assert.equal(getSampleProtocol('R1_fed_batch', 100, 1000).methanolVolumeUl, null)
})
test('insufficient quench container capacity rolls back sample, ledger and methanol stock', () => {
  const { store, run, source } = setup()
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 100, { capacityUl: 300 }))
  const before = snap(store)
  assert.equal(send(store, run.id, 'sample.startQuench', { sampleId: sample.id,
    protocolId: 'r1_standard_methanol', methanolLotId: 'teaching-methanol', methanolVolumeUl: 400 }).accepted, false)
  assert.deepEqual(snap(store), before)
})
test('missing quench parameters can be saved but dilution remains null and blocked', () => {
  const { store, run, source } = setup()
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 100))
  quench(store, run, sample.id, 'r1_standard_methanol')
  ok(send(store, run.id, 'sample.completeQuench', { sampleId: sample.id }))
  ok(send(store, run.id, 'sample.ready', { sampleId: sample.id }))
  const current = currentSample(store, sample.id)
  assert.equal(current.nominalDilutionFactor.value, null)
  assert.equal(current.volumeUl.value, null)
  assert.ok(current.quantitativeBlockers.some(i => i.ruleId === 'sample.quench_dilution_unknown'))
})
test('R2 100C/30min treatment uses independent monotonic sample clock while main reaction runs', () => {
  const { store, run, source } = setup('R2_hydrolysis')
  let now = 0
  const scheduler = createTimelineScheduler(store, () => now)
  start(store, run)
  now = 500
  scheduler.tick()
  const sample = collect(store, run, plan(store, run, source, 10))
  quench(store, run, sample.id, 'r2_heat')
  const before = snap(store)
  assert.equal(send(store, run.id, 'sample.completeQuench', { sampleId: sample.id }).accepted, false)
  assert.deepEqual(snap(store), before)
  now += 15000
  scheduler.tick()
  const current = currentSample(store, sample.id)
  assert.equal(current.quenchTimer.prescribedTemperatureCelsius, 100)
  assert.equal(current.quenchTimer.measuredTemperatureCelsius, null)
  assert.equal(current.quenchTimer.status, 'elapsed')
  ok(send(store, run.id, 'sample.completeQuench', { sampleId: sample.id }))
  assert.equal(snap(store).runs.find(r => r.id === run.id).phase, 'running')
  assert.equal(snap(store).clocks.find(c => c.runId === run.id).status, 'running')
  assert.equal(currentSample(store, sample.id).quenchCompletedAtMs, 31 * 60000)
  assert.ok(currentSample(store, sample.id).quantitativeBlockers.some(i => i.ruleId === 'sample.temperature_unobserved'))
  scheduler.dispose()
})
test('a paused main clock does not stop collected sample treatment', () => {
  const { store, run, source } = setup('R2_hydrolysis')
  let now = 0
  const scheduler = createTimelineScheduler(store, () => now)
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 10))
  quench(store, run, sample.id, 'r2_heat')
  ok(send(store, run.id, 'timeline.control', { command: 'pause' }))
  now = 15000
  scheduler.tick()
  assert.equal(snap(store).clocks.find(c => c.runId === run.id).virtualElapsedMs, 0)
  ok(send(store, run.id, 'sample.completeQuench', { sampleId: sample.id }))
  assert.equal(currentSample(store, sample.id).status, 'quenched')
  scheduler.dispose()
})
test('R2 preprocessing order is strict, missing parameters save but never qualify', () => {
  const { store, run, source } = setup('R2_hydrolysis')
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 10))
  quench(store, run, sample.id, 'r2_heat')
  store.advanceSampleProcessing(15000)
  ok(send(store, run.id, 'sample.completeQuench', { sampleId: sample.id }))
  const before = snap(store)
  assert.equal(send(store, run.id, 'sample.process', { sampleId: sample.id, stepType: 'freeze_dry', parameters: emptyProcessingParameters() }).accepted, false)
  assert.deepEqual(snap(store), before)
  for (const stepType of ['extraction','freeze_dry','methanol_reconstitution','filter_0_45um']) {
    ok(send(store, run.id, 'sample.process', { sampleId: sample.id, stepType, parameters: emptyProcessingParameters() }))
  }
  const current = currentSample(store, sample.id)
  assert.equal(current.processingStepIds.length, 4)
  const validation = validateSampleForAnalysis(structuredClone(current),
    structuredClone(snap(store).sampleLedgers.find(l => l.id === current.ledgerId)), structuredClone(snap(store).sampleProcessingSteps))
  assert.equal(validation.flowReady, true)
  assert.equal(validation.quantitativeEligible, false)
  assert.ok(validation.issues.some(i => i.ruleId === 'sample.extraction_parameters_missing'))
  assert.ok(validation.issues.some(i => i.ruleId === 'sample.reconstitution_parameters_missing'))
  ok(send(store, run.id, 'sample.ready', { sampleId: sample.id }))
  assert.equal(currentSample(store, sample.id).status, 'ready_for_analysis')
})
test('R3 stabilization remains missing; no R1/R2 rules are borrowed', () => {
  const { store, run, source } = setup('R3_shake_flask')
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 20))
  quench(store, run, sample.id, 'unknown')
  assert.equal(currentSample(store, sample.id).quenchTimer.durationMs, null)
  assert.equal(currentSample(store, sample.id).quenchTimer.prescribedTemperatureCelsius, null)
  ok(send(store, run.id, 'sample.completeQuench', { sampleId: sample.id }))
  ok(send(store, run.id, 'sample.process', { sampleId: sample.id, stepType: 'custom_processing',
    parameters: { ...emptyProcessingParameters(), note: '流程练习，参数待确认' } }))
  ok(send(store, run.id, 'sample.ready', { sampleId: sample.id }))
  assert.ok(currentSample(store, sample.id).quantitativeBlockers.some(i => i.ruleId === 'sample.protocol_missing' && /R3/.test(i.message)))
})
test('splitting creates a new child, retains parent identity/history and conserves nominal volume', () => {
  const { store, run, source } = setup()
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 100))
  ok(send(store, run.id, 'sample.split', { sampleId: sample.id, volumeUl: 20 }, 'split-once'))
  const parent = currentSample(store, sample.id)
  const child = currentSample(store, 'sample:split-once')
  assert.equal(parent.id, sample.id)
  assert.equal(parent.volumeUl.value, 80)
  assert.equal(child.volumeUl.value, 20)
  assert.equal(child.parentSampleId, parent.id)
  assert.equal(child.sourceContainerId, parent.sourceContainerId)
  assert.equal(child.collectedAtMs, parent.collectedAtMs)
  assert.notEqual(child.ledgerId, parent.ledgerId)
  assert.equal(snap(store).samples.length, 2)
  assert.equal(child.collectionOperationId, parent.collectionOperationId)
  const before = snap(store)
  assert.equal(send(store, run.id, 'sample.split', { sampleId: parent.id, volumeUl: 81 }).accepted, false)
  assert.deepEqual(snap(store), before)
})
test('parallel tube is independently stocked and consumes only its own volume', () => {
  const { store, run, source } = setup('R1_standard', true)
  const parallel = snap(store).containers.find(c => snap(store).parallelSources.some(p => p.containerId === c.id))
  start(store, run)
  const badBefore = snap(store)
  assert.equal(send(store, run.id, 'sample.plan', { sourceContainerId: source.id,
    samplingMode: 'parallel', volumeUl: 100, plannedAtMs: null, capacityUl: 2000 }).accepted, false)
  assert.deepEqual(snap(store), badBefore)
  const sample = plan(store, run, parallel, 100, { samplingMode: 'parallel' })
  collect(store, run, sample)
  assert.equal(snap(store).containers.find(c => c.id === parallel.id).nominalVolumeUl.value, 0)
  assert.equal(snap(store).containers.find(c => c.id === source.id).nominalVolumeUl.value, 100)
  const second = plan(store, run, parallel, 100, { samplingMode: 'parallel' })
  const before = snap(store)
  assert.equal(send(store, run.id, 'sample.collect', { sampleId: second.id }).accepted, false)
  assert.deepEqual(snap(store), before)
})
test('collection history cannot be backdated and late collection retains real virtual time', () => {
  const { store, run, source } = setup()
  start(store, run)
  const sample = plan(store, run, source, 20, { plannedAtMs: 60000 })
  store.advanceTimelines(1000)
  const before = snap(store)
  assert.equal(send(store, run.id, 'sample.collect', { sampleId: sample.id, collectedAtMs: 60000 }).accepted, false)
  assert.deepEqual(snap(store), before)
  collect(store, run, sample)
  assert.equal(currentSample(store, sample.id).collectedAtMs, 120000)
  assert.equal(currentSample(store, sample.id).plannedAtMs, 60000)
})
test('HPLC handoff passes only IDs and qualification snapshot, never creates analytic results', () => {
  const { store, run, source } = setup()
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 100))
  quench(store, run, sample.id, 'r1_standard_methanol', true)
  ok(send(store, run.id, 'sample.completeQuench', { sampleId: sample.id }))
  ok(send(store, run.id, 'sample.ready', { sampleId: sample.id }))
  ok(send(store, run.id, 'sample.handoff', { sampleId: sample.id }))
  const handoff = snap(store).analysisHandoffs[0]
  assert.equal(handoff.sampleId, sample.id)
  assert.equal(handoff.ledgerId, sample.ledgerId)
  assert.equal(handoff.stationId, 'HPLC_machine')
  assert.equal(handoff.chromatogram, null)
  assert.equal(handoff.concentration, null)
  assert.equal(handoff.quantitativeEligible, false)
  assert.equal(currentSample(store, sample.id).location, 'hplc')
  const before = snap(store)
  assert.equal(send(store, run.id, 'sample.split', { sampleId: sample.id, volumeUl: 10 }).accepted, false)
  assert.equal(send(store, run.id, 'sample.handoff', { sampleId: sample.id }).accepted, false)
  assert.deepEqual(snap(store), before)
})
test('background pauses sample clocks explicitly and manual resume does not catch up', () => {
  const { store, run, source } = setup('R2_hydrolysis')
  let now = 0
  const scheduler = createTimelineScheduler(store, () => now)
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 10))
  quench(store, run, sample.id, 'r2_heat')
  now = 100
  scheduler.setBackgroundHidden(true)
  assert.equal(currentSample(store, sample.id).processingClock.elapsedMs, 12000)
  assert.equal(currentSample(store, sample.id).processingClock.status, 'paused')
  now += 100000
  scheduler.tick(); scheduler.setBackgroundHidden(false)
  assert.equal(currentSample(store, sample.id).processingClock.elapsedMs, 12000)
  ok(send(store, run.id, 'sample.control', { sampleId: sample.id, command: 'resume' }))
  now += 100
  scheduler.tick()
  assert.equal(currentSample(store, sample.id).processingClock.elapsedMs, 24000)
  scheduler.dispose()
})
test('invalid parallel capacity/range returns rejection, not an exception or partial inventory change', () => {
  const store = createLabStore({ reagentLots: createTeachingReagentLots() })
  const run = store.createRun('R1_standard', 'teaching_fixture')
  ok(send(store, run.id, 'run.transition', { nextPhase: 'assembling' }))
  for (const capacityUl of [-1, 10, NaN, Infinity]) {
    const before = snap(store)
    assert.equal(send(store, run.id, 'sample.parallel', {
      groupId: run.groupIds[0], lotId: 'teaching-water', volumeUl: 100, capacityUl,
    }).accepted, false)
    assert.deepEqual(snap(store), before)
  }
})

test('reconstitution does not silently turn unknown residual DMSO into zero', () => {
  const { store, run, source } = setup('R2_hydrolysis')
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 10))
  quench(store, run, sample.id, 'r2_heat')
  store.advanceSampleProcessing(15000)
  ok(send(store, run.id, 'sample.completeQuench', { sampleId: sample.id }))
  for (const [stepType, parameters] of [
    ['extraction', emptyProcessingParameters()],
    ['freeze_dry', emptyProcessingParameters()],
    ['methanol_reconstitution', { ...emptyProcessingParameters(), solventVolumeUl: 100 }],
  ]) ok(send(store, run.id, 'sample.process', { sampleId: sample.id, stepType, parameters }))
  const ledger = snap(store).sampleLedgers.find(l => l.id === sample.ledgerId)
  assert.equal(ledger.nominalVolumeUl.value, 100)
  assert.equal(calculateLedgerReadouts(structuredClone(ledger)).dmsoVolumeUl.value, null)
  assert.equal(calculateLedgerReadouts(structuredClone(ledger)).dmsoPercent.value, null)
  ok(send(store, run.id, 'sample.process', { sampleId: sample.id, stepType: 'filter_0_45um',
    parameters: { ...emptyProcessingParameters(), poreSizeUm: 0.45 } }))
  assert.equal(currentSample(store, sample.id).volumeUl.value, null)
  assert.ok(currentSample(store, sample.id).quantitativeBlockers.some(i => i.ruleId === 'sample.filter_parameters_missing'))
})
test('sample clock keeps running after main reaction finishes', () => {
  const { store, run, source } = setup('R2_hydrolysis')
  let now = 0
  const scheduler = createTimelineScheduler(store, () => now)
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 10))
  quench(store, run, sample.id, 'r2_heat')
  ok(send(store, run.id, 'run.transition', { nextPhase: 'finished' }))
  now = 15000
  scheduler.tick()
  assert.equal(snap(store).runs.find(r => r.id === run.id).phase, 'finished')
  assert.equal(currentSample(store, sample.id).quenchTimer.status, 'elapsed')
  ok(send(store, run.id, 'sample.completeQuench', { sampleId: sample.id }))
  scheduler.dispose()
})
test('missing analysis workflow and invalid process parameters cannot bypass validation', () => {
  const { store, run, source } = setup('R2_hydrolysis')
  start(store, run)
  const sample = collect(store, run, plan(store, run, source, 10))
  const before = snap(store)
  assert.equal(send(store, run.id, 'sample.ready', { sampleId: sample.id }).accepted, false)
  assert.equal(send(store, run.id, 'sample.handoff', { sampleId: sample.id }).accepted, false)
  assert.deepEqual(snap(store), before)
  quench(store, run, sample.id, 'r2_heat')
  store.advanceSampleProcessing(15000)
  ok(send(store, run.id, 'sample.completeQuench', { sampleId: sample.id }))
  for (const recoveryFraction of [-1, 2, Infinity, NaN]) {
    const stable = snap(store)
    assert.equal(send(store, run.id, 'sample.process', { sampleId: sample.id, stepType: 'extraction',
      parameters: { ...emptyProcessingParameters(), recoveryFraction } }).accepted, false)
    assert.deepEqual(snap(store), stable)
  }
})
test('removed timeline sample plans stay traceable as invalid, never silently disappear', () => {
  const { store, run, source } = setup()
  let version = snap(store).runs.find(r => r.id === run.id).planVersion + 1
  ok(send(store, run.id, 'timeline.plan', { pausePolicy: 'pause_on_due', events: [{
    id: 'obsolete-sample', runId: run.id, type: 'sample', dueAtMs: 60000, targetId: source.id,
    actionSpecification: { planVersion: version, volumeUl: 10 }, dependencies: [], sameTimeOrder: 1,
    sourceKind: 'teaching_fixture',
  }] }))
  const sampleId = snap(store).samples[0].id
  ok(send(store, run.id, 'timeline.plan', { pausePolicy: 'pause_on_due', events: [] }))
  assert.equal(currentSample(store, sampleId).status, 'invalid')
  assert.ok(currentSample(store, sampleId).quantitativeBlockers.some(i => i.ruleId === 'sample.plan_replaced'))
})
