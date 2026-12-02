import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createExperimentClock, createTimelineEngine, validateTimeline } from '../src/lab/timeline.ts'
import { createTimelineScheduler } from '../src/lab/timelineScheduler.ts'
import { createLabStore } from '../src/lab/store.ts'
import { createTeachingReagentLots } from '../src/lab/reagents.ts'

const minute = 60000
function clock(overrides = {}) { return { ...createExperimentClock('run1'), status: 'running', ...overrides } }
function event(id, dueAtMs, overrides = {}) {
  return { id, runId: 'run1', type: 'feed', dueAtMs, targetId: 'container1',
    actionSpecification: { planVersion: 1, lotId: 'lot1', volumeUl: 5 },
    dependencies: [], sameTimeOrder: 1, status: 'scheduled', actualExecutedAtMs: null,
    executionOperationId: null, sourceKind: 'teaching_fixture', delayMs: null, skipReason: null, ...overrides }
}
function receipt(e, overrides = {}) {
  return { id: 'operation-' + e.id, runId: e.runId, type: e.type, targetId: e.targetId,
    planVersion: e.actionSpecification.planVersion, executedAtMs: e.dueAtMs,
    lotId: e.actionSpecification.lotId ?? null, volumeUl: e.actionSpecification.volumeUl ?? null,
    accepted: true, ...overrides }
}

test('120x advances 30 real seconds to exactly 60 virtual minutes', () => {
  const engine = createTimelineEngine(clock(), [])
  assert.equal(engine.advanceBy(30000).clock.virtualElapsedMs, 60 * minute)
  assert.equal(typeof globalThis.document, 'undefined')
})
test('crossing the 60-minute boundary triggers once and teaching time stops precisely', () => {
  const engine = createTimelineEngine(clock(), [event('feed', 60 * minute)])
  const first = engine.advanceBy(31000)
  assert.equal(first.clock.virtualElapsedMs, 60 * minute)
  assert.equal(first.clock.status, 'waiting_action')
  assert.deepEqual(first.triggeredEventIds, ['feed'])
  assert.deepEqual(engine.advanceBy(999999).triggeredEventIds, [])
  assert.equal(engine.getSnapshot().clock.virtualElapsedMs, 60 * minute)
  const before = engine.getSnapshot()
  assert.equal(engine.completeEvent('feed', 'acknowledged').accepted, false)
  assert.deepEqual(engine.getSnapshot(), before)
})
test('successful matching operation resumes time; opening and beginning do not complete', () => {
  const e = event('feed', 60 * minute)
  const engine = createTimelineEngine(clock(), [e], [receipt(e)])
  engine.advanceBy(31000)
  assert.equal(engine.beginEvent(e.id).events[0].status, 'in_progress')
  assert.equal(engine.getSnapshot().clock.status, 'waiting_action')
  const completed = engine.completeEvent(e.id, 'operation-feed')
  assert.equal(completed.events[0].status, 'completed')
  assert.equal(completed.clock.status, 'running')
  assert.equal(completed.events[0].executionOperationId, 'operation-feed')
  assert.equal(completed.events[0].delayMs, 0)
  assert.equal(engine.advanceBy(1000).clock.virtualElapsedMs, 62 * minute)
})
test('59 -> 120 continuous advance captures all crossed events, once', () => {
  const events = [event('a', 60 * minute), event('b', 90 * minute), event('c', 120 * minute)]
  const engine = createTimelineEngine(clock({ speedMultiplier: 1, pausePolicy: 'continuous', virtualElapsedMs: 59 * minute }), events)
  const result = engine.advanceBy(61 * minute)
  assert.deepEqual(result.triggeredEventIds, ['a', 'b', 'c'])
  assert.equal(result.clock.virtualElapsedMs, 120 * minute)
  assert.ok(result.events.every(e => e.status === 'due'))
  assert.deepEqual(engine.advanceBy(1).triggeredEventIds, [])
})
test('59 -> 120 teaching fast-forward stops at EVERY intermediate node', () => {
  const events = [event('a', 60 * minute), event('b', 90 * minute), event('c', 120 * minute)]
  const engine = createTimelineEngine(clock({ speedMultiplier: 1, virtualElapsedMs: 59 * minute }), events, events.map(e => receipt(e)))
  assert.equal(engine.advanceBy(61 * minute).clock.virtualElapsedMs, 60 * minute)
  engine.completeEvent('a', 'operation-a')
  assert.equal(engine.jumpToNextEvent().clock.virtualElapsedMs, 90 * minute)
  engine.completeEvent('b', 'operation-b')
  assert.equal(engine.jumpToNextEvent().clock.virtualElapsedMs, 120 * minute)
  assert.deepEqual(engine.getSnapshot().events.map(e => e.status), ['completed','completed','due'])
})
test('same-time sample BEFORE feed is mandatory; one receipt cannot serve two events', () => {
  const sample = event('sample', minute, { type: 'sample', sameTimeOrder: 1,
    actionSpecification: { planVersion: 1, volumeUl: 5 } })
  const feed = event('feed', minute, { sameTimeOrder: 2, dependencies: ['sample'] })
  const engine = createTimelineEngine(clock({ speedMultiplier: 1 }), [feed, sample], [receipt(sample), receipt(feed)])
  engine.advanceBy(minute)
  assert.equal(engine.completeEvent('feed', 'operation-feed').issues[0].ruleId, 'timeline.order_blocked')
  assert.equal(engine.completeEvent('sample', 'operation-sample').accepted, true)
  assert.equal(engine.getSnapshot().clock.status, 'waiting_action')
  assert.equal(engine.completeEvent('feed', 'operation-sample').issues[0].ruleId, 'timeline.operation_reused')
  assert.equal(engine.completeEvent('feed', 'operation-feed').accepted, true)
  assert.equal(engine.getSnapshot().clock.status, 'running')
})
test('mismatched type, target, run, plan, lot, volume and execution time fail atomically', () => {
  const e = event('a', minute)
  for (const changed of [
    { type: 'sample' }, { targetId: 'other' }, { runId: 'other' }, { planVersion: 2 },
    { lotId: 'other' }, { volumeUl: 9 }, { executedAtMs: minute - 1 }, { executedAtMs: minute + 1 },
    { accepted: false },
  ]) {
    const engine = createTimelineEngine(clock({ speedMultiplier: 1 }), [e], [receipt(e, changed)])
    engine.advanceBy(minute)
    const before = engine.getSnapshot()
    assert.equal(engine.completeEvent(e.id, 'operation-a').accepted, false)
    assert.deepEqual(engine.getSnapshot(), before)
  }
})
test('continuous mode keeps due time, actual time and lateness', () => {
  const e = event('a', 60 * minute)
  const op = receipt(e, { executedAtMs: 65 * minute })
  const engine = createTimelineEngine(clock({ pausePolicy: 'continuous', speedMultiplier: 1 }), [e], [op])
  engine.advanceBy(65 * minute)
  assert.equal(engine.getSnapshot().clock.status, 'running')
  const completed = engine.completeEvent('a', op.id)
  assert.equal(completed.events[0].dueAtMs, 60 * minute)
  assert.equal(completed.events[0].actualExecutedAtMs, 65 * minute)
  assert.equal(completed.events[0].delayMs, 5 * minute)
})
test('skip requires reason and never fakes a successful dependency', () => {
  const first = event('a', minute)
  const next = event('b', 2 * minute, { dependencies: ['a'] })
  const engine = createTimelineEngine(clock({ speedMultiplier: 1 }), [first, next], [receipt(next)])
  engine.advanceBy(minute)
  assert.equal(engine.skipEvent('a', ' ').accepted, false)
  assert.equal(engine.skipEvent('a', '教师决定不补料').accepted, true)
  assert.equal(engine.jumpToNextEvent().events[1].status, 'due')
  assert.equal(engine.completeEvent('b', 'operation-b').issues[0].ruleId, 'timeline.dependency_blocked')
  const skipped = engine.skipEvent('b', '依赖已跳过')
  assert.equal(skipped.events[1].executionOperationId, null)
  assert.equal(skipped.events[1].skipReason, '依赖已跳过')
})
test('continuous deadline marks missed and cannot be completed later', () => {
  const e = event('a', minute, { actionSpecification: { planVersion: 1, lotId: 'lot1', volumeUl: 5, latestAtMs: 2 * minute } })
  const engine = createTimelineEngine(clock({ speedMultiplier: 1, pausePolicy: 'continuous' }), [e], [receipt(e)])
  const after = engine.advanceBy(3 * minute)
  assert.equal(after.events[0].status, 'missed')
  assert.equal(after.events[0].actualExecutedAtMs, null)
  assert.equal(engine.completeEvent('a', 'operation-a').accepted, false)
})
test('manual pause survives operation completion and prevents advancing', () => {
  const e = event('a', minute)
  const engine = createTimelineEngine(clock({ speedMultiplier: 1 }), [e], [receipt(e)])
  engine.advanceBy(minute)
  engine.pause('教师暂停')
  engine.completeEvent('a', 'operation-a')
  assert.equal(engine.getSnapshot().clock.status, 'paused')
  assert.equal(engine.advanceBy(minute).clock.virtualElapsedMs, minute)
  engine.resume()
  assert.equal(engine.advanceBy(minute).clock.virtualElapsedMs, 2 * minute)
})
test('invalid delta/speed and invalid plan are rejected', () => {
  const engine = createTimelineEngine(clock(), [])
  for (const delta of [-1, NaN, Infinity]) assert.equal(engine.advanceBy(delta).accepted, false)
  for (const speed of [0, -1, NaN, Infinity, 1000001]) assert.equal(engine.setSpeed(speed).accepted, false)
  assert.throws(() => createTimelineEngine(clock(), [event('a', 1), event('b', 1)]), /sameTimeOrder/)
  assert.throws(() => createTimelineEngine(clock(), [event('a', 1, { dependencies: ['missing'] })]), /依赖/)
  assert.ok(validateTimeline(clock(), [event('a', 1, { actionSpecification: { planVersion: 9 } })]).length)
})
test('zero-time events, endpoint receipt and replay have explicit behavior', () => {
  const e = event('end', 0, { type: 'endpoint', targetId: 'run1', actionSpecification: { planVersion: 1 } })
  const engine = createTimelineEngine(clock(), [e], [receipt(e)])
  assert.deepEqual(engine.advanceBy(0).triggeredEventIds, ['end'])
  assert.equal(engine.completeEvent('end', 'operation-end').clock.status, 'finished')
  const before = engine.getSnapshot()
  assert.equal(engine.completeEvent('end', 'operation-end').accepted, true)
  assert.deepEqual(engine.getSnapshot(), before)
  assert.equal(engine.resume().accepted, false)
})
test('snapshots and input operation lists are detached', () => {
  const e = event('a', minute)
  const operations = [receipt(e)]
  const engine = createTimelineEngine(clock(), [e], operations)
  e.dueAtMs = 99
  operations[0].type = 'sample'
  engine.advanceBy(30000)
  const copy = engine.getSnapshot()
  copy.clock.virtualElapsedMs = -1
  copy.events[0].type = 'endpoint'
  assert.equal(engine.completeEvent('a', 'operation-a').accepted, true)
})

// Store integration helpers: every preparation is explicitly teaching_fixture.
let serial = 0
function send(store, runId, type, payload, id = 'timeline-test-' + ++serial) {
  const run = store.getSnapshot().runs.find(r => r.id === runId)
  return store.dispatch({ id, runId, type, payload, expectedRevision: run.revision })
}
function ready(store, mode = 'R1_fed_batch') {
  const run = store.createRun(mode, 'teaching_fixture')
  send(store, run.id, 'run.transition', { nextPhase: 'assembling' })
  for (const group of store.getSnapshot().groups.filter(g => g.runId === run.id)) {
    const c = store.getSnapshot().containers.find(c => c.groupId === group.id)
    const stock = store.getSnapshot().reagentLots.find(l => l.id === 'teaching-water')
    assert.equal(send(store, run.id, 'ledger.add', { containerId: c.id, lotId: stock.id, volumeUl: 100,
      expectedLedgerRevision: c.revision, expectedStockVolumeUl: stock.availableVolumeUl }).accepted, true)
    send(store, run.id, 'ledger.mix', { containerId: c.id })
    send(store, run.id, 'group.prepare', { groupId: group.id, preparation: {
      containerReady: true, substratePresent: true, conditionsConfigured: true,
      enzymePresent: !mode.startsWith('R3_') && group.kind === 'complete',
      cellsPresent: mode.startsWith('R3_') && group.kind === 'complete',
    } })
  }
  send(store, run.id, 'run.transition', { nextPhase: 'configuring' })
  assert.equal(send(store, run.id, 'run.transition', { nextPhase: 'ready' }).accepted, true)
  return store.getSnapshot().runs.find(r => r.id === run.id)
}
function setupPlan(store, run, type = 'feed', overrides = {}) {
  const current = store.getSnapshot().runs.find(r => r.id === run.id)
  const c = store.getSnapshot().containers.find(c => c.runId === run.id)
  const e = event(run.id + '-event', 60 * minute, {
    runId: run.id, targetId: c.id, type, actionSpecification: {
      planVersion: current.planVersion + 1, volumeUl: 5, lotId: 'teaching-sugar',
      label: '60min补糖（教师任务）', assignmentKind: 'teacher_task',
    }, ...overrides,
  })
  const result = send(store, run.id, 'timeline.plan', { events: [e], pausePolicy: 'pause_on_due' })
  assert.equal(result.accepted, true, JSON.stringify(result.issues))
  return e
}
function storeClock(store, id) { return store.getSnapshot().clocks.find(c => c.runId === id) }
const makeStore = () => createLabStore({ reagentLots: createTeachingReagentLots() })

test('Store feed, inventory decrement and event completion commit together; duplicate executes once', () => {
  const store = makeStore()
  const run = ready(store)
  const e = setupPlan(store, run)
  send(store, run.id, 'run.transition', { nextPhase: 'running' })
  store.advanceTimelines(31000)
  const planVersion = storeClock(store, run.id).planVersion
  assert.equal(storeClock(store, run.id).virtualElapsedMs, 60 * minute)
  assert.equal(send(store, run.id, 'timeline.begin', { eventId: e.id, planVersion }).accepted, true)
  assert.equal(store.getSnapshot().timelineEvents[0].status, 'in_progress')
  const revision = store.getSnapshot().runs.find(r => r.id === run.id).revision
  const action = { id: 'one-feed', runId: run.id, type: 'timeline.execute', expectedRevision: revision, payload: { eventId: e.id, planVersion } }
  const accepted = store.dispatch(action)
  assert.equal(accepted.accepted, true, JSON.stringify(accepted.issues))
  const after = store.getSnapshot()
  assert.equal(after.timelineEvents[0].status, 'completed')
  assert.equal(after.timelineOperations[0].id, action.id)
  assert.equal(after.reagentLots.find(l => l.id === 'teaching-sugar').availableVolumeUl, 9995)
  assert.equal(after.containers.find(c => c.id === e.targetId).nominalVolumeUl.value, 105)
  assert.equal(after.containers.find(c => c.id === e.targetId).soluteAmountsNmol.sugar.value, null)
  assert.equal(after.containers.find(c => c.id === e.targetId).cumulativeSoluteInputsNmol.sugar.value, 500)
  assert.deepEqual(store.dispatch(action), accepted)
  assert.deepEqual(store.getSnapshot(), after)
})
test('failed feed leaves ledger, stock, receipt list and event status unchanged', () => {
  const store = makeStore()
  const run = ready(store)
  const e = setupPlan(store, run, 'feed', { actionSpecification: {
    planVersion: run.planVersion + 1, lotId: 'teaching-dmso', volumeUl: 11,
  } })
  send(store, run.id, 'run.transition', { nextPhase: 'running' })
  store.advanceTimelines(30000)
  const before = store.getSnapshot()
  const result = send(store, run.id, 'timeline.execute', { eventId: e.id, planVersion: storeClock(store, run.id).planVersion })
  assert.equal(result.accepted, false)
  assert.ok(result.issues.some(i => i.ruleId === 'dmso.budget_exceeded'))
  assert.deepEqual(store.getSnapshot(), before)
})
test('wrong current plan, acknowledgement-only operation and premature execution reject', () => {
  const store = makeStore()
  const run = ready(store)
  const e = setupPlan(store, run)
  send(store, run.id, 'run.transition', { nextPhase: 'running' })
  const before = store.getSnapshot()
  assert.equal(send(store, run.id, 'timeline.execute', { eventId: e.id, planVersion: run.planVersion }).accepted, false)
  assert.equal(send(store, run.id, 'timeline.execute', { eventId: e.id, planVersion: storeClock(store, run.id).planVersion }).accepted, false)
  assert.equal(send(store, run.id, 'timeline.complete', { eventId: e.id, operationId: 'fake' }).accepted, false)
  assert.deepEqual(store.getSnapshot(), before)
})
test('multiple runs keep independent clocks and independent speeds across route contexts', () => {
  const store = makeStore()
  const r1 = ready(store)
  const r2 = ready(store, 'R3_fermenter')
  send(store, r1.id, 'run.transition', { nextPhase: 'running' })
  send(store, r2.id, 'run.transition', { nextPhase: 'running' })
  send(store, r2.id, 'timeline.control', { command: 'speed', speed: 60 })
  store.advanceTimelines(30000)
  assert.equal(storeClock(store, r1.id).virtualElapsedMs, 60 * minute)
  assert.equal(storeClock(store, r2.id).virtualElapsedMs, 30 * minute)
  const time = storeClock(store, r1.id).virtualElapsedMs
  store.createRun('R2_hydrolysis')
  assert.equal(storeClock(store, r1.id).virtualElapsedMs, time)
  send(store, r1.id, 'timeline.control', { command: 'pause' })
  store.advanceTimelines(1000)
  assert.equal(storeClock(store, r1.id).virtualElapsedMs, time)
  assert.equal(storeClock(store, r2.id).virtualElapsedMs, 31 * minute)
})
test('injected monotonic scheduler gives each run its own start instant; background never catches up', () => {
  const store = makeStore()
  const a = ready(store)
  const b = ready(store, 'R2_hydrolysis')
  let time = 100
  const scheduler = createTimelineScheduler(store, () => time)
  send(store, a.id, 'run.transition', { nextPhase: 'running' })
  time = 150
  send(store, b.id, 'run.transition', { nextPhase: 'running' })
  time = 200
  scheduler.tick()
  assert.equal(storeClock(store, a.id).virtualElapsedMs, 12000)
  assert.equal(storeClock(store, b.id).virtualElapsedMs, 6000)
  scheduler.setBackgroundHidden(true)
  assert.equal(storeClock(store, a.id).status, 'paused')
  assert.match(storeClock(store, a.id).pauseReason, /后台/)
  time += 100000
  scheduler.tick()
  scheduler.setBackgroundHidden(false)
  assert.equal(storeClock(store, a.id).virtualElapsedMs, 12000)
  assert.equal(storeClock(store, a.id).status, 'paused')
  send(store, a.id, 'timeline.control', { command: 'resume' })
  time += 100
  scheduler.tick()
  assert.equal(storeClock(store, a.id).virtualElapsedMs, 24000)
  assert.equal(storeClock(store, b.id).virtualElapsedMs, 6000)
  scheduler.dispose()
  time += 1000
  scheduler.tick()
  assert.equal(storeClock(store, a.id).virtualElapsedMs, 24000)
})
test('teacher-defined 60min sugar task has fixture provenance, not literature attribution', () => {
  const store = makeStore()
  const r = ready(store)
  setupPlan(store, r)
  const e = store.getSnapshot().timelineEvents[0]
  assert.equal(e.sourceKind, 'teaching_fixture')
  assert.equal(e.actionSpecification.assignmentKind, 'teacher_task')
  assert.match(e.actionSpecification.label, /教师任务/)
})
test('sample and endpoint are real Store operations and endpoint ends only its own run', () => {
  const store = makeStore()
  const run = ready(store)
  const current = store.getSnapshot().runs.find(r => r.id === run.id)
  const targetId = store.getSnapshot().containers.find(c => c.runId === run.id).id
  const version = current.planVersion + 1
  const sample = event('sample', minute, { runId: run.id, targetId, type: 'sample',
    actionSpecification: { planVersion: version, volumeUl: 5 } })
  const end = event('end', 2 * minute, { runId: run.id, targetId: run.id, type: 'endpoint',
    dependencies: ['sample'], actionSpecification: { planVersion: version } })
  assert.equal(send(store, run.id, 'timeline.plan', { events: [sample, end], pausePolicy: 'pause_on_due' }).accepted, true)
  send(store, run.id, 'run.transition', { nextPhase: 'running' })
  store.advanceTimelines(500)
  assert.equal(send(store, run.id, 'timeline.execute', { eventId: 'sample', planVersion: version }).accepted, true)
  assert.equal(store.getSnapshot().containers.find(c => c.id === targetId).nominalVolumeUl.value, 95)
  send(store, run.id, 'timeline.control', { command: 'jump' })
  assert.equal(storeClock(store, run.id).status, 'waiting_action')
  assert.equal(send(store, run.id, 'timeline.execute', { eventId: 'end', planVersion: version }).accepted, true)
  assert.equal(storeClock(store, run.id).status, 'finished')
  assert.equal(store.getSnapshot().runs.find(r => r.id === run.id).phase, 'finished')
})
test('enzyme feed requires a real activity-bearing batch and respects no-enzyme control', () => {
  const store = makeStore()
  const run = ready(store)
  const target = store.getSnapshot().containers.find(c => c.runId === run.id)
  const version = store.getSnapshot().runs.find(r => r.id === run.id).planVersion + 1
  const valid = event('enzyme', minute, { runId: run.id, targetId: target.id, type: 'enzyme_feed',
    actionSpecification: { planVersion: version, lotId: 'teaching-enzyme', volumeUl: 1 } })
  const control = store.getSnapshot().containers.find(c => c.runId === run.id && c.groupId.endsWith('no_enzyme'))
  const before = store.getSnapshot()
  assert.equal(send(store, run.id, 'timeline.plan', { events: [{ ...valid, targetId: control.id }], pausePolicy: 'pause_on_due' }).accepted, false)
  assert.deepEqual(store.getSnapshot(), before)
  assert.equal(send(store, run.id, 'timeline.plan', { events: [valid], pausePolicy: 'pause_on_due' }).accepted, true)
  send(store, run.id, 'run.transition', { nextPhase: 'running' })
  store.advanceTimelines(500)
  assert.equal(send(store, run.id, 'timeline.execute', { eventId: valid.id, planVersion: version }).accepted, true)
  assert.equal(store.getSnapshot().containers.find(c => c.id === target.id).cumulativeEnzymeInputsMu['teaching-enzyme'].value, 1)
})

test('jump sets the exact due time even at fractional speed without round-trip drift', () => {
  const engine = createTimelineEngine(clock({ speedMultiplier: 0.7 }), [event('a', 3)])
  const result = engine.jumpToNextEvent()
  assert.equal(result.clock.virtualElapsedMs, 3)
  assert.equal(result.events[0].status, 'due')
})
test('changing speed and pausing flushes sub-tick time at the previous speed', () => {
  const store = makeStore()
  const r = ready(store)
  let now = 0
  const scheduler = createTimelineScheduler(store, () => now)
  send(store, r.id, 'run.transition', { nextPhase: 'running' })
  now = 30
  send(store, r.id, 'timeline.control', { command: 'speed', speed: 60 })
  assert.equal(storeClock(store, r.id).virtualElapsedMs, 3600)
  now = 50
  send(store, r.id, 'timeline.control', { command: 'pause' })
  assert.equal(storeClock(store, r.id).virtualElapsedMs, 4800)
  now = 100000
  scheduler.tick()
  assert.equal(storeClock(store, r.id).virtualElapsedMs, 4800)
  scheduler.dispose()
})
