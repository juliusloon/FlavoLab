import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createContainerLedger, calculateLedgerReadouts, previewAddition, commitAddition,
  previewWithdrawal, commitWithdrawal, markLedgerMixed, markReactionStarted, LedgerCommitError,
} from '../src/lab/ledger.ts'

const policy = { minTransferUl: 0.01, maxTransferUl: 1000, dmsoBudgetUl: null }
const makeLedger = (overrides = {}) => createContainerLedger({
  id: 'c1', runId: 'run1', groupId: 'complete', capacityUl: 200,
  maxWorkingVolumeUl: 150, targetVolumeUl: 100, dmsoBudgetUl: 10, ...overrides,
})
// Mathematical teaching fixtures only. These are not literature recipes or
// claims about quercetin solubility / experimentally validated preparation.
const lot = (overrides = {}) => ({
  id: 'fixture-water', reagentId: 'water', physicalForm: 'solution', availableVolumeUl: 1000,
  solutes: [], solvents: [{ solventId: 'water', volumeFraction: 1 }], activities: [],
  sourceKind: 'teaching_fixture', approvedForQuantitativeUse: true, ...overrides,
})
const dmso = lot({
  id: 'fixture-Q-in-DMSO', reagentId: 'mathematical-fixture',
  solutes: [{ substanceId: 'quercetin', concentrationMm: 12.5 }],
  solvents: [{ solventId: 'DMSO', volumeFraction: 1 }],
})
function add(ledger, reagent, volume, p = policy) {
  const preview = previewAddition(ledger, reagent, volume, p)
  assert.equal(preview.canCommit, true, JSON.stringify(preview.issues))
  return commitAddition(ledger, preview)
}
function known() {
  return markLedgerMixed(add(add(makeLedger(), dmso, 10), lot(), 90))
}
function assertFiniteTree(object) {
  if (typeof object === 'number') assert.ok(Number.isFinite(object), `nonfinite: ${object}`)
  else if (object && typeof object === 'object') Object.values(object).forEach(assertFiniteTree)
}

test('acceptance 1-3: 100uL -> withdraw20 -> add20 water, with conservation', () => {
  const start = known()
  const a = calculateLedgerReadouts(start)
  assert.equal(a.nominalVolumeUl.value, 100)
  assert.equal(start.soluteAmountsNmol.quercetin.value, 125)
  assert.equal(a.soluteConcentrationsMm.quercetin.value, 1.25)
  assert.equal(a.dmsoPercent.value, 10)
  assert.equal(a.soluteConcentrationsMm.quercetin.kind, 'teaching_fixture')
  const preview = previewWithdrawal(start, 20, policy)
  assert.equal(preview.canCommit, true)
  assert.equal(preview.withdrawn.soluteAmountsNmol.quercetin.value, 25)
  const sampled = commitWithdrawal(start, preview)
  const b = calculateLedgerReadouts(sampled)
  assert.equal(b.nominalVolumeUl.value, 80)
  assert.equal(sampled.soluteAmountsNmol.quercetin.value, 100)
  assert.equal(b.soluteConcentrationsMm.quercetin.value, 1.25)
  assert.equal(b.dmsoPercent.value, 10)
  assert.equal(sampled.cumulativeSoluteInputsNmol.quercetin.value, 125)
  const diluted = add(sampled, lot(), 20)
  const c = calculateLedgerReadouts(diluted)
  assert.equal(c.nominalVolumeUl.value, 100)
  assert.equal(c.soluteConcentrationsMm.quercetin.value, 1)
  assert.equal(c.dmsoPercent.value, 8)
  assert.equal(diluted.mixed, false)
  assertFiniteTree(diluted)
})

test('acceptance 4: final DMSO budget exceeded by precisely 3uL', () => {
  const start = add(makeLedger(), dmso, 8)
  const reagent = lot({ solvents: [{ solventId: 'DMSO', volumeFraction: 1 }] })
  const before = structuredClone(start)
  const stock = structuredClone(reagent)
  const preview = previewAddition(start, reagent, 5, policy)
  assert.equal(preview.canCommit, false)
  assert.equal(preview.dmsoBudgetExcessUl, 3)
  assert.match(preview.issues.find(i => i.ruleId === 'dmso.budget_exceeded').message, /3 μL/)
  assert.equal(preview.after.dmsoPercentAtTarget.value, 13)
  assert.equal(preview.lotAfter, null)
  assert.throws(() => commitAddition(start, preview), LedgerCommitError)
  assert.deepEqual(start, before)
  assert.deepEqual(reagent, stock)
})

test('high interim DMSO is accepted within final budget; sources accumulate', () => {
  const interim = previewAddition(makeLedger(), dmso, 8, policy)
  assert.equal(interim.canCommit, true)
  assert.equal(interim.after.dmsoPercent.value, 100)
  assert.equal(interim.after.dmsoPercentAtTarget.value, 8)
  assert.equal(interim.after.dmsoBudgetRemainingUl.value, 2)
  const next = add(commitAddition(makeLedger(), interim), lot({
    solvents: [{ solventId: 'DMSO', volumeFraction: 0.5 }, { solventId: 'water', volumeFraction: 0.5 }],
  }), 4)
  assert.equal(calculateLedgerReadouts(next).dmsoVolumeUl.value, 10)
})

test('unknown concentration propagates null with reasons, not zero', () => {
  const unknown = lot({ solutes: [{ substanceId: 'Q', concentrationMm: null }] })
  const next = add(makeLedger(), unknown, 10)
  const reads = calculateLedgerReadouts(next)
  assert.equal(reads.soluteConcentrationsMm.Q.value, null)
  assert.ok(reads.soluteConcentrationsMm.Q.reasonCodes.includes('stock.concentration_unknown'))
  assert.equal(next.cumulativeSoluteInputsNmol.Q.value, null)
  assert.equal(reads.dmsoPercent.value, 0)
  assertFiniteTree(reads)
  assertFiniteTree(next)
})

test('unknown or incomplete solvent composition never implies zero DMSO', () => {
  for (const solvents of [
    [], [{ solventId: 'water', volumeFraction: null }],
    [{ solventId: 'water', volumeFraction: 0.9 }],
  ]) {
    const ledger = makeLedger({ dmsoBudgetUl: null })
    const next = add(ledger, lot({ solvents }), 10)
    const reads = calculateLedgerReadouts(next)
    assert.equal(reads.dmsoVolumeUl.value, null)
    assert.equal(reads.dmsoPercent.value, null)
    assert.ok(reads.dmsoPercent.reasonCodes.includes('solvent.composition_unknown'))
    assertFiniteTree(next)
    const restricted = previewAddition(makeLedger(), lot({ solvents }), 10, policy)
    assert.equal(restricted.canCommit, false)
    assert.ok(restricted.issues.some(i => i.ruleId === 'dmso.budget_unverifiable'))
  }
})

test('reaction invalidates actual solutes/products/activities, cumulative input survives', () => {
  const start = known()
  const next = markReactionStarted(start, ['product'])
  assert.equal(next.soluteAmountsNmol.quercetin.value, null)
  assert.equal(next.soluteAmountsNmol.product.value, null)
  assert.equal(next.cumulativeSoluteInputsNmol.quercetin.value, 125)
  assert.equal(next.transfers[0].soluteAmountsNmol.quercetin.value, 125)
  assert.equal(calculateLedgerReadouts(next).soluteConcentrationsMm.quercetin.value, null)
  const sampled = commitWithdrawal(next, previewWithdrawal(next, 20, policy))
  assert.equal(sampled.nominalVolumeUl.value, 80)
  assert.equal(sampled.soluteAmountsNmol.quercetin.value, null)
  assert.equal(sampled.solventVolumesUl.DMSO.value, null)
  assert.equal(sampled.cumulativeSoluteInputsNmol.quercetin.value, 125)
  // Sampling unknown chemistry also leaves the residual solvent balance unknown.
  assert.equal(previewAddition(sampled, lot(), 1, policy).canCommit, false)
  // Feed the unsampled reacting ledger: solvent budget remains knowable,
  // while actual solute balance stays unknown and cumulative feed is retained.
  const fed = add(next, lot({ solutes: [{ substanceId: 'quercetin', concentrationMm: 12.5 }] }), 1)
  assert.equal(fed.soluteAmountsNmol.quercetin.value, null)
  assert.equal(fed.cumulativeSoluteInputsNmol.quercetin.value, 137.5)
})

test('unmixed sampling does not fabricate homogeneous material removal', () => {
  const start = add(add(makeLedger(), dmso, 10), lot(), 90)
  const preview = previewWithdrawal(start, 20, policy)
  assert.equal(preview.canCommit, true)
  assert.equal(preview.withdrawn.soluteAmountsNmol.quercetin.value, null)
  const next = commitWithdrawal(start, preview)
  assert.equal(next.nominalVolumeUl.value, 80)
  assert.equal(next.soluteAmountsNmol.quercetin.value, null)
  assert.equal(next.cumulativeSoluteInputsNmol.quercetin.value, 125)
})

test('enzyme activity unit conversion and homogeneous withdrawal', () => {
  const reagent = lot({ activities: [{ enzymeId: 'E', activityMuPerMl: 2000, activityDefinitionId: 'assay-A' }] })
  const next = markLedgerMixed(add(makeLedger(), reagent, 100))
  assert.equal(next.enzymeActivitiesMu.E.value, 200)
  assert.equal(calculateLedgerReadouts(next).enzymeActivityConcentrationsMuPerMl.E.value, 2000)
  const sampled = commitWithdrawal(next, previewWithdrawal(next, 20, policy))
  assert.equal(sampled.enzymeActivitiesMu.E.value, 160)
  assert.equal(calculateLedgerReadouts(sampled).enzymeActivityConcentrationsMuPerMl.E.value, 2000)
  const reacted = markReactionStarted(sampled)
  assert.equal(reacted.enzymeActivitiesMu.E.value, null)
  assert.equal(reacted.cumulativeEnzymeInputsMu.E.value, 200)
  const mismatched = lot({ activities: [{ enzymeId: 'E', activityMuPerMl: 1, activityDefinitionId: 'assay-B' }] })
  assert.equal(previewAddition(next, mismatched, 1, policy).canCommit, false)
})

test('negative, nonfinite, zero and out-of-range transfers are rejected atomically', () => {
  const ledger = known()
  const before = structuredClone(ledger)
  for (const n of [-1, 0, NaN, Infinity, -Infinity, 0.001, 1001]) {
    assert.equal(previewAddition(ledger, lot(), n, policy).canCommit, false)
    assert.equal(previewWithdrawal(ledger, n, policy).canCommit, false)
  }
  assert.deepEqual(ledger, before)
})

test('invalid lot parameters, fractions, inventory and instrument range block', () => {
  for (const overrides of [
    { availableVolumeUl: 1 }, { availableVolumeUl: null }, { availableVolumeUl: NaN },
    { solutes: [{ substanceId: 'Q', concentrationMm: -1 }] },
    { solutes: [{ substanceId: 'Q', concentrationMm: Infinity }] },
    { activities: [{ enzymeId: 'E', activityMuPerMl: NaN, activityDefinitionId: 'A' }] },
    { solvents: [{ solventId: 'DMSO', volumeFraction: -0.1 }] },
    { solvents: [{ solventId: 'DMSO', volumeFraction: 1.1 }] },
    { solvents: [{ solventId: 'a', volumeFraction: 0.8 }, { solventId: 'b', volumeFraction: 0.8 }] },
    { solutes: [{ substanceId: 'Q', concentrationMm: 1 }, { substanceId: 'Q', concentrationMm: 2 }] },
  ]) {
    const reagent = lot(overrides)
    const before = structuredClone(reagent)
    assert.equal(previewAddition(makeLedger(), reagent, 2, policy).canCommit, false)
    assert.deepEqual(reagent, before)
  }
  assert.equal(previewAddition(makeLedger(), lot(), 2, { ...policy, minTransferUl: 10, maxTransferUl: 1 }).canCommit, false)
})

test('physical capacity, working volume and target are distinct', () => {
  const targetOnly = previewAddition(makeLedger(), lot(), 120, policy)
  assert.equal(targetOnly.canCommit, true)
  assert.ok(targetOnly.issues.some(i => i.ruleId === 'plan.target_exceeded' && i.severity === 'warning'))
  const working = previewAddition(makeLedger(), lot(), 160, policy)
  assert.equal(working.canCommit, false)
  assert.ok(working.issues.some(i => i.ruleId === 'container.working_volume_exceeded'))
  assert.ok(!working.issues.some(i => i.ruleId === 'container.capacity_exceeded'))
  const capacity = previewAddition(makeLedger(), lot(), 210, policy)
  assert.ok(capacity.issues.some(i => i.ruleId === 'container.capacity_exceeded'))
})

test('solid, suspension and premixed materials require dedicated methods', () => {
  for (const physicalForm of ['solid', 'suspension', 'premixed']) {
    const preview = previewAddition(makeLedger(), lot({ physicalForm }), 5, policy)
    assert.equal(preview.canCommit, false)
    assert.ok(preview.issues.some(i => i.ruleId === 'lot.unsupported_form'))
  }
})

test('unapproved lots and unknown enzyme activity do not quantify', () => {
  const unapproved = lot({ ...dmso, approvedForQuantitativeUse: false })
  const next = add(makeLedger({ dmsoBudgetUl: null }), unapproved, 10)
  assert.equal(next.soluteAmountsNmol.quercetin.value, null)
  assert.equal(next.solventVolumesUl.DMSO.value, null)
  const enzyme = add(makeLedger(), lot({
    activities: [{ enzymeId: 'E', activityMuPerMl: null, activityDefinitionId: 'A' }],
  }), 10)
  assert.equal(calculateLedgerReadouts(enzyme).enzymeActivityConcentrationsMuPerMl.E.value, null)
})

test('stale, replayed and edited previews cannot bypass current ledger validation', () => {
  const start = makeLedger()
  const preview = previewAddition(start, lot(), 10, policy)
  const changed = commitAddition(start, preview)
  assert.throws(() => commitAddition(changed, preview), /重新预览/)
  const edited = structuredClone(start)
  edited.targetVolumeUl = 50
  assert.throws(() => commitAddition(edited, preview), /重新预览/)
  const forged = structuredClone(preview)
  forged.volumeUl = 999
  forged.canCommit = true
  assert.throws(() => commitAddition(start, forged), LedgerCommitError)
  assert.equal(start.revision, 0)
})

test('previews and commits are pure, deterministic and return detached data', () => {
  const start = makeLedger()
  const reagent = lot()
  const saved = structuredClone({ start, reagent, policy })
  const a = previewAddition(start, reagent, 10, policy)
  assert.deepEqual(a, previewAddition(start, reagent, 10, policy))
  assert.equal(a.lotAfter.availableVolumeUl, 990)
  const first = commitAddition(start, a)
  assert.deepEqual(first, commitAddition(start, a))
  first.transfers[0].volumeUl = 99
  assert.equal(a.volumeUl, 10)
  assert.deepEqual({ start, reagent, policy }, saved)
})

test('zero volume produces null concentrations, not Infinity or NaN; all-volume withdrawal', () => {
  const empty = calculateLedgerReadouts(makeLedger())
  assert.equal(empty.dmsoPercent.value, null)
  assert.ok(empty.dmsoPercent.reasonCodes.includes('volume.zero'))
  const ledger = known()
  const drained = commitWithdrawal(ledger, previewWithdrawal(ledger, 100, policy))
  assert.equal(drained.nominalVolumeUl.value, 0)
  assert.equal(drained.soluteAmountsNmol.quercetin.value, 0)
  assert.equal(calculateLedgerReadouts(drained).soluteConcentrationsMm.quercetin.value, null)
  assert.equal(previewWithdrawal(ledger, 101, policy).canCommit, false)
  assertFiniteTree(drained)
})

test('overflow returns null and blocks instead of committing nonfinite values', () => {
  const reagent = lot({ solutes: [{ substanceId: 'Q', concentrationMm: Number.MAX_VALUE }] })
  const preview = previewAddition(makeLedger(), reagent, 100, policy)
  assert.equal(preview.canCommit, false)
  assert.equal(preview.after.soluteConcentrationsMm.Q.value, null)
  assertFiniteTree(preview.after)
})

test('accumulation retains full computational precision', () => {
  let ledger = makeLedger()
  for (let i = 0; i < 10; i++) ledger = add(ledger, lot({
    solutes: [{ substanceId: 'Q', concentrationMm: 1 / 3 }],
  }), 0.1)
  const expected = Array.from({ length: 10 }).reduce(total => total + (1 / 3) * 0.1, 0)
  assert.equal(ledger.soluteAmountsNmol.Q.value, expected)
  assert.ok(Math.abs(ledger.soluteAmountsNmol.Q.value - 1 / 3) < 1e-14)
})

test('module loads and runs in Node without window, document or Three.js', () => {
  assert.equal(typeof globalThis.window, 'undefined')
  assert.equal(typeof globalThis.document, 'undefined')
  assert.equal(calculateLedgerReadouts(known()).dmsoPercent.value, 10)
})
