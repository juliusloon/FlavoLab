# Sample lifecycle v1

The sample business layer has no DOM or Three.js dependency. Pure functions in
samples.ts return detached proposals; sampleStore.ts installs them only in Store
candidate transactions. samplePanel.ts renders Store snapshots and sends commands.

## Defaults and identity

Snapshot defaults: samples=[], sampleLedgers=[], sampleProcessingSteps=[],
parallelSources=[], analysisHandoffs=[]. No actual sample is invented at startup.

planSample defaults to planned, actual times=null, parent=null, unknown actual
volume, processing steps=[], no quench timer, no dilution value before collection,
location=planned, independent processing clock idle at zero / 120x. Vial capacity
is explicitly requested; timeline sample plans default to a clearly documented
2000uL software teaching capacity, not validated physical equipment.

Each actual collection has an immutable ID, source container, group, original
planning version, collection version, collection operation ID and actual virtual
time. Derived children retain original collection history, add parentSampleId and
splitAtMs, and have independent ledgers. Parent IDs and histories are retained.
Exhausted parents are marked exhausted. HPLC handoff locks further transformations.

## Atomic collection and timing

sample.plan creates a planned record only; no source volume is changed.
sample.collect atomically withdraws volume and creates the actual sample ledger.
Oversized/invalid operations leave source, planned sample, destination and stock
unchanged. A planned target is not a successfully collected sample.

Serial sampling can repeatedly consume one registered main container. Parallel
sampling requires an independently prepared source registered by sample.parallel.
That source is prepared from real registered lot inventory during assembly, never
copied from the main ledger. Parallel collection consumes the entire source tube
once. A mode label cannot turn a serial source into a parallel source.

Timeline sample nodes create planned sample IDs. timeline.execute uses the SAME
collection reducer and transaction as manual collection, then records the event's
successful operation ID. Manual collection cannot bypass a linked timeline event.
Removing a not-yet-collected event marks its old sample plan invalid with a reason.
No actual sample collection timestamp is accepted from action payloads.

collectedAtMs is the main reaction's virtual elapsed time at successful collection.
Each collected sample then has its own monotonic processing clock. Its processing
timestamps are explicitly defined as:
  collectedAtMs + sample.processingClock.elapsedMs
This makes collection-to-quench delay meaningful even if the main clock waits,
pauses or finishes. The process clock inherits the run multiplier at collection,
then has independent pause/resume/speed controls. Main reaction controls do not
change sample clocks. Background policy pauses both; return requires manual resume.
The shared scheduler maintains separate per-sample baselines and cleans them up.

## Quenching and preprocessing

R1_standard's 100uL + 400uL methanol rule is gated to an original, exactly 100uL
sample from a standard 100uL-target context. It is NOT assigned to arbitrary
aliquots, children, 1mL contexts or R1_fed_batch. Actual confirmation uses an explicit
methanol lot and the ledger addition validator, including capacity and inventory.
Success records nominal volume 500uL and nominal fivefold dilution. Missing lot/
quantity can be saved as practice, but final volume and dilution are null and
quantitatively blocked. Teaching methanol is teaching_fixture only.

R2 uses an independent prescribed 100C / 30min virtual treatment timer.
Completion before elapsed duration is rejected. Reaching the duration enables
explicit completion; it does not fabricate a measured temperature curve.
measuredTemperatureCelsius remains null. The main reaction continues independently.

R2 preprocessing order:
extraction -> freeze_dry -> methanol_reconstitution -> filter_0_45um.
Parameters can be null for saved practice. Invalid numbers or wrong sequence
reject atomically. Step IDs, operation IDs, actual recording times and parameters
remain visible in the processing chain. There is no mass recovery/drying model:
actual chemical balances remain unknown. Nominal reconstitution volume does not
prove absence of residual solvent/DMSO. Missing filtrate recovery volume remains
unknown. No extracted amounts, dry mass, recovery or concentrations are invented.

R3 stabilization and pretreatment remain unknown. Its explicit custom practice
step never borrows R1 methanol or R2 thermal/filter conditions.

## Store actions

sample.plan: sourceContainerId, samplingMode, volumeUl, plannedAtMs|null, capacityUl
sample.collect: sampleId
sample.parallel: groupId, lotId, volumeUl, capacityUl
sample.startQuench: sampleId, protocolId, methanolLotId|null, methanolVolumeUl|null
sample.completeQuench: sampleId
sample.process: sampleId, stepType, parameters
sample.split: sampleId, volumeUl
sample.control: sampleId, command=pause|resume|speed, speed?, reason?
sample.ready / sample.handoff: sampleId

All existing Store entry points remain. advanceSampleProcessing(deltaMs, ids?)
is an additive monotonic timer API and does not change business revision per tick.

## Flow readiness versus quantitative eligibility

validateSampleForAnalysis returns flowReady, quantitativeEligible and explicit
ValidationIssue blockers. Saving a practice flow is accepted with warnings; its
blockers remain severity=block on the SampleRecord. ready_for_analysis denotes
flow readiness, not a promise of quantitative qualification.

Blockers cover incomplete quench/chain, fixture-only data, unknown final volume,
unknown actual composition, missing route-specific methods, missing treatment/
extraction/recovery/lyophilization/reconstitution/filter information and absent
R2 temperature verification. No current feature fabricates missing measurements.

## Sample rack and HPLC

The rack selector and handoff reference sample IDs, not mesh position.
Main's highlight registry adds explicit sample_rack and HPLC_machine objects;
the shared analysis station remains independent of route equipment.
Handoff records sampleId, ledgerId, timestamp and a qualification/blocker snapshot.
chromatogram=null and concentration=null. This feature creates no analysis result.
A practice sample with completed flow can be handed off with its quantitative
blockers retained and clearly labeled.

## Verification

npm run build
node --experimental-strip-types --test --test-reporter=dot tests/*.test.mjs

22 new sample tests and 63 regression tests pass. Coverage includes oversized
manual/timeline rollback, serial volume conservation, parallel source isolation,
R1 scope and fivefold dilution, methanol-capacity rollback, independent R2 clocks,
preprocessing order/null blockers, R3 unknown methods, child lineage, immutable
actual times, ID-only HPLC handoff, background pause, residual solvent unknowns
and obsolete plan invalidation.

Browser connection to the current in-app page timed out. Actual page interaction,
rack/HPLC highlight and responsive layout have not been visually verified.
