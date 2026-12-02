import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLabStore, createRun } from '../src/lab/store.ts'
import { routeModes, validateTransition } from '../src/lab/stateMachine.ts'

let sequence = 0
function action(store, runId, type, payload, expectedRevision, id) {
  return {
    id: id ?? `test-${++sequence}`, type, runId,
    expectedRevision: expectedRevision ?? store.getSnapshot().runs.find(run => run.id === runId)?.revision ?? 0,
    payload,
  }
}
function transition(store, runId, nextPhase) {
  return store.dispatch(action(store, runId, 'run.transition', { nextPhase }))
}
function setup(route = 'R1_standard') {
  const store = createLabStore()
  return { store, run: store.createRun(route) }
}
function configure(store, run) {
  assert.equal(transition(store, run.id, 'assembling').accepted, true)
  assert.equal(transition(store, run.id, 'configuring').accepted, true)
}
function prepare(store, run, group, overrides = {}) {
  const cells = run.routeMode.startsWith('R3_')
  return store.dispatch(action(store, run.id, 'group.prepare', {
    groupId: group.id,
    preparation: {
      containerReady: true, substratePresent: true, conditionsConfigured: true,
      enzymePresent: !cells && group.kind === 'complete',
      cellsPresent: cells && group.kind === 'complete',
      ...overrides,
    },
  }))
}

test('schema defaults and serializable R1 identity', () => {
  const draft = createRun('R1_standard')
  assert.equal(draft.phase, 'draft')
  assert.equal(draft.revision, 0)
  assert.equal(draft.planVersion, 1)
  assert.deepEqual(draft.groupIds, [])
  const { store, run } = setup()
  const snapshot = JSON.parse(JSON.stringify(store.getSnapshot()))
  assert.equal(snapshot.schemaVersion, 1)
  assert.equal(snapshot.runs[0].id, run.id)
  assert.equal(snapshot.runs[0].routeMode, 'R1_standard')
  assert.equal(snapshot.runs[0].phase, 'draft')
  assert.equal(snapshot.runs[0].revision, 1)
  assert.equal(snapshot.groups.length, 2)
  for (const group of snapshot.groups) {
    assert.ok(Object.values(group.preparation).every(flag => flag === false))
  }
  console.log('R1 JSON:', JSON.stringify(snapshot.runs[0]))
})

test('draft -> running is rejected without mutation or notification', () => {
  const { store, run } = setup()
  let notifications = 0
  store.subscribe(() => notifications++)
  const before = store.getSnapshot()
  const result = transition(store, run.id, 'running')
  assert.equal(result.accepted, false)
  assert.equal(result.issues[0].ruleId, 'phase.invalid_transition')
  assert.match(result.issues[0].message, /draft.*running/)
  assert.equal(result.resultingRevision, run.revision)
  assert.deepEqual(store.getSnapshot(), before)
  assert.equal(notifications, 0)
})

test('accepted duplicate executes once; changed reuse is rejected', () => {
  const { store, run } = setup()
  let count = 0
  const unsubscribe = store.subscribe(() => count++)
  const command = action(store, run.id, 'run.transition', { nextPhase: 'assembling' })
  const first = store.dispatch(command)
  const before = store.getSnapshot()
  assert.equal(first.accepted, true)
  assert.deepEqual(store.dispatch(structuredClone(command)), first)
  assert.deepEqual(store.getSnapshot(), before)
  assert.equal(count, 1)
  assert.equal(store.dispatch({ ...command, payload: { nextPhase: 'aborted' } }).accepted, false)
  unsubscribe()
  transition(store, run.id, 'configuring')
  assert.equal(count, 1)
})

test('stale revision and invalid payloads leave all facts unchanged', () => {
  const { store, run } = setup()
  transition(store, run.id, 'assembling')
  const before = store.getSnapshot()
  const stale = action(store, run.id, 'run.transition', { nextPhase: 'configuring' }, run.revision)
  const result = store.dispatch(stale)
  assert.equal(result.accepted, false)
  assert.equal(result.issues[0].ruleId, 'revision.conflict')
  assert.equal(result.issues[0].suggestedActionId, 'state.refresh')
  assert.deepEqual(store.dispatch(stale), result)
  for (const [type, payload] of [
    ['run.transition', { nextPhase: 'teleport' }],
    ['group.prepare', { groupId: run.groupIds[0], preparation: { containerReady: 'yes' } }],
    ['unknown', {}],
    ['run.create', { routeMode: 'R4' }],
  ]) assert.equal(store.dispatch(action(store, run.id, type, payload)).accepted, false)
  assert.deepEqual(store.getSnapshot(), before)
})

test('snapshots, returned runs and caller payloads do not expose internal state', () => {
  const { store, run } = setup()
  run.phase = 'finished'
  assert.equal(store.getSnapshot().runs[0].phase, 'draft')
  const snapshot = store.getSnapshot()
  assert.ok(Object.isFrozen(snapshot))
  assert.ok(Object.isFrozen(snapshot.groups[0].preparation))
  assert.throws(() => { snapshot.runs[0].phase = 'finished' }, TypeError)
  configure(store, run)
  const group = store.getSnapshot().groups[0]
  const command = action(store, run.id, 'group.prepare', {
    groupId: group.id,
    preparation: {
      containerReady: true, substratePresent: true, conditionsConfigured: true,
      enzymePresent: true, cellsPresent: false,
    },
  })
  assert.equal(store.dispatch(command).accepted, true)
  command.payload.preparation.enzymePresent = false
  assert.equal(store.getSnapshot().groups[0].preparation.enzymePresent, true)
})

for (const route of routeModes) {
  test(`${route}: complete/control prerequisites, start, locks and terminal state`, () => {
    const { store, run } = setup(route)
    configure(store, run)
    const before = store.getSnapshot()
    const missing = transition(store, run.id, 'ready')
    assert.equal(missing.accepted, false)
    assert.ok(missing.issues.some(issue => issue.ruleId === 'start.active_component_missing'))
    assert.deepEqual(store.getSnapshot(), before)
    const [complete, control] = store.getSnapshot().groups
    assert.equal(prepare(store, run, complete).accepted, true)
    // The full group's biological component is required; controls must omit it.
    const bad = route.startsWith('R3_') ? { cellsPresent: true } : { enzymePresent: true }
    assert.equal(prepare(store, run, control, bad).accepted, true)
    const invalidBefore = store.getSnapshot()
    const invalid = transition(store, run.id, 'ready')
    assert.equal(invalid.accepted, false)
    assert.ok(invalid.issues.some(issue => issue.ruleId.startsWith('start.control_contains')))
    assert.deepEqual(store.getSnapshot(), invalidBefore)
    assert.equal(prepare(store, run, control).accepted, true)
    assert.equal(transition(store, run.id, 'ready').accepted, true)
    const readyBefore = store.getSnapshot()
    assert.equal(prepare(store, run, complete).accepted, false)
    assert.deepEqual(store.getSnapshot(), readyBefore)
    assert.equal(transition(store, run.id, 'running').accepted, true)
    assert.equal(transition(store, run.id, 'finished').accepted, true)
    const terminal = store.getSnapshot()
    assert.equal(transition(store, run.id, 'running').accepted, false)
    assert.deepEqual(store.getSnapshot(), terminal)
  })
}

test('cross-run group update is rejected atomically; planning increments plan version', () => {
  const { store, run } = setup()
  const other = store.createRun('R3_shake_flask')
  configure(store, run)
  const before = store.getSnapshot()
  const foreign = before.groups.find(group => group.runId === other.id)
  assert.equal(prepare(store, run, foreign).accepted, false)
  assert.deepEqual(store.getSnapshot(), before)
  const own = before.groups.find(group => group.runId === run.id)
  assert.equal(prepare(store, run, own).accepted, true)
  const updated = store.getSnapshot().runs.find(item => item.id === run.id)
  assert.equal(updated.planVersion, before.runs[0].planVersion + 1)
  assert.equal(updated.revision, before.runs[0].revision + 1)
})

test('abort is terminal and pure transition validator provides reasons', () => {
  const { store, run } = setup()
  assert.equal(transition(store, run.id, 'aborted').accepted, true)
  const aborted = store.getSnapshot().runs[0]
  assert.ok(validateTransition(aborted, 'assembling').length > 0)
  assert.equal(transition(store, run.id, 'assembling').accepted, false)
})
