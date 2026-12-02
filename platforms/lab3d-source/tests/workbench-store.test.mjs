import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { createLabStore } from '../src/lab/store.ts'
import { createTeachingReagentLots } from '../src/lab/reagents.ts'
import { createSceneAdapter } from '../src/lab/sceneAdapter.ts'
import { calculateLedgerReadouts } from '../src/lab/ledger.ts'

let serial = 0
function snapshot(store) { return store.getSnapshot() }
function run(store, id) { return snapshot(store).runs.find(r => r.id === id) }
function command(store, id, type, payload) {
  return { id: `integration-${++serial}`, runId: id, type, payload, expectedRevision: run(store, id).revision }
}
function send(store, id, type, payload) { return store.dispatch(command(store, id, type, payload)) }
function container(store, id, groupId) { return snapshot(store).containers.find(c => c.runId === id && (!groupId || c.groupId === groupId)) }
function addition(store, id, lotId, volumeUl, groupId) {
  const c = container(store, id, groupId)
  const lot = snapshot(store).reagentLots.find(l => l.id === lotId)
  return command(store, id, 'ledger.add', {
    containerId: c.id, lotId, volumeUl, expectedLedgerRevision: c.revision,
    expectedStockVolumeUl: lot.availableVolumeUl,
  })
}
function setup() {
  const store = createLabStore({ reagentLots: createTeachingReagentLots() })
  const r = store.createRun('R1_standard', 'teaching_fixture')
  assert.equal(send(store, r.id, 'run.transition', { nextPhase: 'assembling' }).accepted, true)
  return { store, r }
}

test('Store commits ledger and stock together, same action executes only once', () => {
  const { store, r } = setup()
  const action = addition(store, r.id, 'teaching-quercetin', 10)
  const result = store.dispatch(action)
  assert.equal(result.accepted, true)
  const after = snapshot(store)
  assert.equal(container(store, r.id).nominalVolumeUl.value, 10)
  assert.equal(after.reagentLots.find(l => l.id === 'teaching-quercetin').availableVolumeUl, 9990)
  assert.equal(container(store, r.id).soluteAmountsNmol.quercetin.value, 125)
  assert.deepEqual(store.dispatch(action), result)
  assert.deepEqual(snapshot(store), after)
  assert.equal(store.dispatch(addition(store, r.id, 'teaching-water', 90)).accepted, true)
  const c = structuredClone(container(store, r.id))
  assert.equal(calculateLedgerReadouts(c).soluteConcentrationsMm.quercetin.value, 1.25)
  assert.equal(calculateLedgerReadouts(c).dmsoPercent.value, 10)
})

test('budget, capacity, invalid numbers and stock shortages reject without partial changes', () => {
  const { store, r } = setup()
  assert.equal(store.dispatch(addition(store, r.id, 'teaching-dmso', 8)).accepted, true)
  for (const [lotId, volume] of [
    ['teaching-dmso', 5], ['teaching-water', 200], ['teaching-water', NaN],
    ['teaching-water', -1], ['teaching-water', 10001],
  ]) {
    const before = snapshot(store)
    assert.equal(store.dispatch(addition(store, r.id, lotId, volume)).accepted, false)
    assert.deepEqual(snapshot(store), before)
  }
})

test('R1 -> R2 -> R1 keeps containers isolated; modes have independent drafts', () => {
  const { store, r } = setup()
  assert.equal(store.dispatch(addition(store, r.id, 'teaching-water', 10)).accepted, true)
  const r1Before = structuredClone(container(store, r.id))
  const r2 = store.createRun('R2_hydrolysis', 'teaching_fixture')
  assert.equal(container(store, r2.id).nominalVolumeUl.value, 0)
  assert.deepEqual(container(store, r.id), r1Before)
  for (const mode of ['R1_fed_batch', 'R3_shake_flask', 'R3_fermenter']) {
    const fresh = store.createRun(mode, 'teaching_fixture')
    assert.equal(container(store, fresh.id).nominalVolumeUl.value, 0)
  }
  const restored = snapshot(store).runs.find(item => item.routeMode === 'R1_standard' && item.dataKind === 'teaching_fixture')
  assert.equal(restored.id, r.id)
  assert.deepEqual(container(store, r.id), r1Before)
})

test('shared stock changes invalidate previews even when destination run revision is unchanged', () => {
  const { store, r } = setup()
  const stale = addition(store, r.id, 'teaching-water', 10)
  const other = store.createRun('R2_hydrolysis', 'teaching_fixture')
  send(store, other.id, 'run.transition', { nextPhase: 'assembling' })
  assert.equal(store.dispatch(addition(store, other.id, 'teaching-water', 10)).accepted, true)
  const before = snapshot(store)
  const result = store.dispatch(stale)
  assert.equal(result.accepted, false)
  assert.equal(result.issues[0].ruleId, 'ledger.preview_conflict')
  assert.deepEqual(snapshot(store), before)
})

test('fixtures cannot be added to nominal runs; nominal plan must be explicitly registered', () => {
  const { store } = setup()
  const r = store.createRun('R1_standard')
  send(store, r.id, 'run.transition', { nextPhase: 'assembling' })
  assert.equal(snapshot(store).containers.filter(c => c.runId === r.id).length, 0)
  assert.equal(send(store, r.id, 'ledger.configure', {
    groupId: r.groupIds[0], capacityUl: 200, maxWorkingVolumeUl: 150, targetVolumeUl: 100,
    dmsoBudgetUl: 10, minTransferUl: 1, maxTransferUl: 1000,
  }).accepted, true)
  const before = snapshot(store)
  const result = store.dispatch(addition(store, r.id, 'teaching-water', 10))
  assert.equal(result.accepted, false)
  assert.equal(result.issues[0].ruleId, 'evidence.context_mismatch')
  assert.deepEqual(snapshot(store), before)
  assert.equal(send(store, r.id, 'ledger.configure', {
    groupId: r.groupIds[0], capacityUl: 200, maxWorkingVolumeUl: 150, targetVolumeUl: 100,
    dmsoBudgetUl: 10, minTransferUl: 1, maxTransferUl: 1000,
  }).accepted, false)
})

test('running transition invalidates actual chemical balances and locks assembly, preserves feed', () => {
  const { store, r } = setup()
  for (const groupId of r.groupIds) {
    const complete = groupId.endsWith(':complete')
    if (complete) assert.equal(store.dispatch(addition(store, r.id, 'teaching-quercetin', 10, groupId)).accepted, true)
    assert.equal(store.dispatch(addition(store, r.id, 'teaching-water', complete ? 90 : 100, groupId)).accepted, true)
    send(store, r.id, 'ledger.mix', { containerId: container(store, r.id, groupId).id })
    send(store, r.id, 'group.prepare', {
      groupId, preparation: { containerReady: true, substratePresent: true,
        conditionsConfigured: true, enzymePresent: complete, cellsPresent: false },
    })
  }
  for (const phase of ['configuring', 'ready', 'running']) {
    const result = send(store, r.id, 'run.transition', { nextPhase: phase })
    assert.equal(result.accepted, true, JSON.stringify(result.issues))
  }
  const c = container(store, r.id, r.groupIds[0])
  assert.equal(c.compositionStatus, 'reaction_unknown')
  assert.equal(c.soluteAmountsNmol.quercetin.value, null)
  assert.equal(c.cumulativeSoluteInputsNmol.quercetin.value, 125)
  const before = snapshot(store)
  assert.equal(store.dispatch(addition(store, r.id, 'teaching-water', 1)).accepted, false)
  assert.deepEqual(snapshot(store), before)
  store.createRun('R2_hydrolysis', 'teaching_fixture')
  assert.equal(run(store, r.id).phase, 'running')
  assert.deepEqual(container(store, r.id, r.groupIds[0]), c)
})

test('cross-run container reference and stale run revision do not mutate state', () => {
  const { store, r } = setup()
  const other = store.createRun('R2_hydrolysis', 'teaching_fixture')
  const action = addition(store, r.id, 'teaching-water', 10)
  action.payload.containerId = container(store, other.id).id
  const before = snapshot(store)
  assert.equal(store.dispatch(action).accepted, false)
  assert.deepEqual(snapshot(store), before)
  const stale = addition(store, r.id, 'teaching-water', 10)
  send(store, r.id, 'run.transition', { nextPhase: 'configuring' })
  const current = snapshot(store)
  assert.equal(store.dispatch(stale).accepted, false)
  assert.deepEqual(snapshot(store), current)
})

test('scene adapter uses explicit groups, preserves analysis station and disposes highlight', () => {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const groups = Object.fromEntries(['bench', 'r1', 'r2', 'shakeFlask', 'fermenter'].map(name => [name, new THREE.Group()]))
  Object.values(groups).forEach(group => scene.add(group))
  const analysis = new THREE.Group()
  scene.add(analysis)
  const tube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial())
  tube.name = 'tube'
  groups.r1.add(tube)
  let flushes = 0
  const controls = { target: new THREE.Vector3(), enableDamping: true,
    update() { if (!this.enableDamping) flushes++ } }
  const adapter = createSceneAdapter({ scene, camera, controls, groups, highlights: new Map([['tube', tube]]) })
  adapter.showMode('R3_fermenter')
  assert.equal(groups.fermenter.visible, true)
  assert.equal(groups.bench.visible, false)
  assert.equal(groups.r1.visible, false)
  assert.equal(analysis.visible, true)
  adapter.resetCamera('R3_fermenter')
  assert.deepEqual(controls.target.toArray(), [3, 0.7, 0])
  assert.deepEqual(camera.position.toArray(), [5, 2.4, 3.2])
  assert.equal(controls.enableDamping, true)
  assert.equal(flushes, 2)
  adapter.showMode('R3_shake_flask')
  assert.equal(groups.shakeFlask.visible, true)
  assert.equal(groups.fermenter.visible, false)
  adapter.showMode('R1_standard')
  adapter.highlightObject('tube')
  assert.ok(scene.getObjectByName('workbench_highlight'))
  adapter.dispose()
  assert.equal(scene.getObjectByName('workbench_highlight'), undefined)
  assert.equal(analysis.visible, true)
  tube.geometry.dispose()
  tube.material.dispose()
})
