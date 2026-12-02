# Pure ledger API (schema v1)

This module imports only shared TypeScript types. It has no DOM, Three.js,
clock, random number generator, inventory service or mutable global registry.

## Construction and defaults

Use createContainerLedger({ id, runId, groupId, capacityUl,
maxWorkingVolumeUl, targetVolumeUl, dmsoBudgetUl? }).

The factory returns revision 0, nominal volume 0 μL, known DMSO volume 0 μL,
empty component maps, cumulative totals and transfer history, mixed=false,
compositionStatus=known and unknownSolventComposition=false. The budget defaults
to null (unset). The schema version is 1. Limits must be finite and positive:
target <= working volume <= capacity. No experimental recipe is supplied.

Every transfer supplies LedgerPolicy: minTransferUl and maxTransferUl are
explicit instrument bounds; dmsoBudgetUl=null inherits the ledger budget.
A numeric policy budget becomes the proposed ledger's budget.
Capacity and working-volume violations block; exceeding target volume alone
warns. The target is a plan quantity, not a physical limit.

## Preview and commit

previewAddition(ledger, lot, volumeUl, policy) returns before/after readouts,
issues, canCommit, dmsoBudgetExcessUl and lotAfter. A rejected preview has
lotAfter=null. A projected after value can be shown even when a budget/capacity
check rejects the addition; it has not been applied.

commitAddition(ledger, preview) checks ledger ID, revision and complete baseline
fingerprint, reruns validation, then returns a detached new ledger.
commitWithdrawal does the same for previewWithdrawal.
Rejected commits throw LedgerCommitError with ValidationIssue[].
Neither operation mutates its arguments or inventory.

These are calculation helpers, not a second source of stored experiment facts.
The existing Store API and scene are unchanged. A future Store action should
preview against its CURRENT lot and ledger and atomically install BOTH the
returned ledger and preview.lotAfter in one accepted dispatch. Do not publish
a preview or subtract inventory before that transaction succeeds. The pure
commit cannot verify stock changes made outside its supplied request.

All operation IDs are deterministic from container ID, direction and revision.
Passing an already-updated ledger to the same preview is rejected as stale.
Calling a pure function repeatedly on the same original inputs produces the
same output; Store dispatch remains responsible for action-level idempotency.

## Composition and evidence

Solvent IDs are canonical; DMSO uses the exact ID "DMSO".
A solvent list is complete only when nonempty, all fractions are known,
and they sum to 1 (within floating-point tolerance). Empty/partial/unknown
lists make solvent balances unknown, including DMSO; they never imply water
or zero DMSO. Unknown stock concentrations affect the named solute only.
Solute/activity arrays explicitly enumerate the declared components.

Only solution lots are supported by this volume-transfer model. Solids,
suspensions and premixed materials require a separate quantitative adapter.
Null stock volume blocks because availability cannot be verified.
An unapproved lot never supplies quantitative chemistry: affected values become
null with reasons. With a configured DMSO budget, an unknowable DMSO balance
blocks addition. Without a set budget it warns and preserves unknown values.
Different activityDefinitionId values for one enzyme cannot be added.

Current DMSO% and DMSO% at target final volume are separate readouts.
Only total DMSO volume versus final budget blocks on DMSO grounds;
a temporarily high current percentage alone does not block.

markLedgerMixed returns a new revision recording an explicit mixing fact.
Every addition sets mixed=false. Withdrawal prorates all material only for a
known, mixed, unreacted ledger. Otherwise only nominal volume is deducted;
remaining and withdrawn chemistry are null, and cumulative inputs remain intact.

Call markReactionStarted at the reaction-start business boundary; optional
product IDs establish explicit unknown product balances. Actual solute and
enzyme balances become unknown until future observation/model support is added.
Input records and cumulative input amounts remain unchanged, including during
later additions or withdrawals. The module does not infer reaction state from
scene visibility, animation, camera state or wall time.

Scientific values carry reasons and dependencies. Calculated values are nominal,
except teaching_fixture provenance is propagated explicitly. No accumulation
uses display rounding. Zero-volume concentrations are null with volume.zero.
Nonfinite results are null with reasons; invalid input/overflow blocks transfer.

## Verification

Run remotely:
npm run build
node --experimental-strip-types --test tests/lab.test.mjs tests/ledger.test.mjs

All reagent numbers in ledger.test.mjs are teaching_fixture mathematical inputs.
They are not literature values, confirmed solubilities or validated recipes.
