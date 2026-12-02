# Public analysis prototype v1

## Separation and defaults

analysis.ts is pure data validation, capabilities, quantification, processing
back-calculation and dependency guards. calibration.ts fits A=kC+b.
analysisStore.ts applies candidate transactions; analysisPanel.ts renders native SVG.
No chart package or other dependency was added. Existing Three.js equipment is
unchanged and the public HPLC is highlighted through its explicit registry name.

Snapshot defaults: rawChromatograms=[], calibrations=[], analysisResults=[],
analysisEvidenceGaps=[]. No curve, peak area, concentration, purity or yield is
invented at startup or HPLC handoff. Existing handoff placeholders remain null;
new raw records and calculated results are independent linked records.

## Raw import schema

{
  "schemaVersion": 1,
  "id": "your-raw-id",
  "sampleId": "actual-sample-id-from-store",
  "methodId": "your-method-id",
  "sourceKind": "observation",
  "sourceReference": "your-acquisition-file-or-evidence-reference",
  "timeUnit": "min",
  "signalUnit": "mAU",
  "peakAreaUnit": "mAU*min",
  "maxContinuousGap": null,
  "segments": [],
  "peaks": []
}

This is a structural template, not supplied experimental data.
A segment is {id, points:[{retentionTime, signal}]}.
A peak is {id, analyteId, retentionTime, startTime, endTime, peakArea,
integrationSource, integrationEvidenceRef}.
Signal/area/unknown peak times use explicit null, never artificial zeros.
integrationSource is instrument or manual_import; integration evidence is required.
Peaks-only input is supported: peak area can exist with no raw chromatogram.
The UI never synthesizes a curve from that area.

Allowed time units: min,s. Signals: mAU,AU,counts.
Peak area unit must match signal*time exactly. No silent conversion.
Raw sourceKind must be observation, literature or teaching_fixture.
Method/sample IDs, source reference, numeric types, units, array shape, acquisition
order, duplicate IDs, peak windows and unknown fields are explicitly checked.
A sample must be an actual valid sample in the dispatch run. Wrong association or
any invalid field rejects the whole import. Raw revisions are retained immutably.

Rendering only joins adjacent known points WITHIN an imported acquisition segment
when a positive maxContinuousGap is explicitly supplied from acquisition evidence.
Null signal, separate segment and larger time gap break the line. With no interval
basis, only individual points are shown. No interpolation/automatic integration/
kinetic curve is provided. Import supports up to 100000 points per record and
rejects oversize input rather than truncating it.

## Calibration and configurable approval

fitLinearCalibration(points, policy) uses centered/scaled ordinary least squares.
It checks numeric nonnegative standard concentrations/areas, point count, distinct
levels, degenerate concentration/response, finite coefficients, positive slope,
R-squared and the observed concentration interval. No extrapolation is enabled.
Bad numeric input rejects import. A numerically valid but inadequate fit can be
saved as invalid for review; it cannot be approved.

Default SOFTWARE policy, not a literature claim:
id=prototype-review-policy, version=1, minPoints=3, minDistinctLevels=3,
minRSquared=0.99, minSlope=1e-12, minNormalizedXVariance=1e-24.
The UI exposes these fields and records the policy per calibration revision.
Changing points, methods, units or policy creates a new draft/invalid revision.
Approval is explicit, reruns fitting under that policy and creates another revision.
An import cannot supply trusted coefficients, approval status or a chosen version.

quantifyInjection(area, calibration) implements C=(A-b)/k in mM.
Missing/unapproved/invalid calibration or missing area returns null with reasons.
Negative abnormal inverses and out-of-range values are data-quality failures,
not truncated zeros. Stored coefficients/range must agree with the input standards.

## Independent qualification levels

evaluateAnalysisCapabilities reports signal, peak-area, injection, reaction and
yield abilities independently. Raw display remains available without calibration;
calibration display remains available without sample signal.
Injection uses a valid sample association, explicitly assigned analyte, compatible
method/units/provenance, approved curve and known in-range imported peak area.
It does not assume the former reaction balance is known.

Sample handoff is tracked as a separate administrative workflow warning when
missing. Pretreatment gaps do not automatically invalidate a genuinely supported
injection-liquid result. They independently block reaction back-calculation.
Yield remains disabled in this prototype: reaction stoichiometry and verified
substrate/product basis are not supplied. Purity is not computed.

backCalculateReaction(injectionResult, processingLedger) requires an explicitly
complete, approved chain of dilution factors and supporting evidence references.
Loss operations require verified recovery fractions in (0,1]; unknown recovery is
never silently 100%. Sample/analyte association is checked in capabilities and
teaching/literature evidence cannot masquerade as observed processing evidence.

The existing exact original R1 100+400 ledger can supply its recorded nominal
fivefold dilution if its sample/volume/history checks pass. This is mathematical
back-calculation, not invented reaction observations. Current extraction/drying/
reconstitution/filter records do not implement a validated material recovery model;
even populated practice parameters do not manufacture that missing evidence.
R3 missing methods remain missing. Split-lineage paths are conservatively blocked
until a complete supported transformation relationship is available.

## Provenance and report guard

Raw/calibration/result channels explicitly distinguish student_measurement,
literature_case, teaching_fixture and reference_case. Teaching data can be saved
only in the independent teaching run context. Matching methods alone cannot mix
reference and observed data.

The teaching UI supplies ONLY standard points A=1000C+50 and an explicit area1300
for a selected actual teaching sample. It creates no raw chromatogram. Saving the
curve does not approve it; approve and calculate are separate actions.
The displayed injection result is 1.25mM. These data are not literature parameters,
validated stock preparation or student observations.

Calculated records retain raw version, curve version, run plan version, sample/
processing dependency fingerprint and data channel. Any dependency revision marks
old results stale, nulls current-use concentration fields, retains prior values
only as historical audit, and disables current quantification flags.
Recompute creates a new record; it does not overwrite history.

validateAnalysisForReport checks freshness plus the ACTUAL underlying raw,
calibration, run and sample provenance, not merely a result label. Stale, missing,
teaching, literature and other reference data are barred from new student measured
reports. The UI exposes this guard; no report generator is introduced here.

## Store actions

analysis.importSignal: {document, expectedVersion}
calibration.save: {document, expectedVersion}
calibration.approve: {calibrationId, expectedVersion}
analysis.calculate: {signalId, peakId, calibrationId|null}
analysis.gap: {sampleId|null, category, description}

All mutation is through Store dispatch. Failed import/version conflicts do not
partially change data or business revision. A rejected scientific calculation can
be saved as a deliberate null result with capability blockers, never fake zero.
Every UI blocker has a repair/inspection button and an evidence-gap entry point.
Course data can be explicitly recorded as absent without generating replacement
measurements. Listeners/subscriptions are disposed with the workbench.

## Verification

npm run build
node --experimental-strip-types --test --test-reporter=dot tests/*.test.mjs

28 new analysis tests + 85 regression tests = 113 passing tests.
Coverage includes the 1.25mM fixture, missing curves, inverse quality failures,
policy thresholds, degenerate fits, import validation, segment/gap SVG behavior,
independent qualifications, version staleness, processing evidence/provenance,
report guards, finite SVG coordinates and absence of fabricated yield/purity.

Browser connection to the existing in-app page was attempted and timed out.
Actual click behavior, visual SVG rendering and responsive layout remain unverified
in a browser. Build/unit-test success is not browser acceptance.
