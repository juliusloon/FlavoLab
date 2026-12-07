// 存档业务 JSON 的完整结构校验；不依赖 DOM/Three.js。
type Check = (value: unknown, path: string, errors: string[]) => void
export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) &&
  (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null)
const fail = (path: string, errors: string[]) => { if (errors.length < 30) errors.push(path) }
const text: Check = (v, p, e) => { if (typeof v !== 'string' || v.length > 1000000) fail(p, e) }
const id: Check = (v, p, e) => { if (typeof v !== 'string' || !v.trim() || v.length > 500) fail(p, e) }
const bool: Check = (v, p, e) => { if (typeof v !== 'boolean') fail(p, e) }
const num: Check = (v, p, e) => { if (typeof v !== 'number' || !Number.isFinite(v)) fail(p, e) }
const nonnegative: Check = (v, p, e) => {
  num(v, p, e)
  if (typeof v === 'number' && (v < 0 || v > Number.MAX_SAFE_INTEGER)) fail(p, e)
}
const positive: Check = (v, p, e) => {
  nonnegative(v, p, e)
  if (v === 0) fail(p, e)
}
const integer: Check = (v, p, e) => {
  nonnegative(v, p, e)
  if (!Number.isSafeInteger(v)) fail(p, e)
}
const version: Check = (v, p, e) => {
  integer(v, p, e)
  if (v === 0) fail(p, e)
}
const literal = (...values: readonly unknown[]): Check => (v, p, e) => { if (!values.includes(v)) fail(p, e) }
const nullable = (check: Check): Check => (v, p, e) => { if (v !== null) check(v, p, e) }
const array = (check: Check): Check => (v, p, e) => {
  if (!Array.isArray(v) || v.length > 100000) {
    fail(p, e)
    return
  }
  v.forEach((item, i) => check(item, p + '[' + i + ']', e))
}
const object = (shape: Record<string, Check>, optional: Record<string, Check> = {}): Check => (v, p, e) => {
  if (!isRecord(v)) {
    fail(p, e)
    return
  }
  for (const [key, check] of Object.entries(shape)) check(v[key], p + '.' + key, e)
  for (const [key, value] of Object.entries(v)) {
    if (Object.hasOwn(optional, key)) optional[key](value, p + '.' + key, e)
    else if (!Object.hasOwn(shape, key)) fail(p + '.' + key + '(unknown)', e)
  }
}
const dictionary = (check: Check): Check => (v, p, e) => {
  if (!isRecord(v) || Object.keys(v).length > 10000) {
    fail(p, e)
    return
  }
  for (const [key, value] of Object.entries(v)) {
    id(key, p, e)
    check(value, p + '.' + key, e)
  }
}
const json: Check = () => {} // 任意负载由下方带边界的 JSON 遍历统一校验。
const evidence = literal('nominal', 'observation', 'literature', 'prediction', 'teaching_fixture')
const route = literal('R1_standard', 'R1_fed_batch', 'R2_hydrolysis', 'R3_shake_flask', 'R3_fermenter')
const issue = object({ ruleId: id, severity: literal('info', 'warning', 'block'), message: text },
  { targetId: id, suggestedActionId: id })
const value = object({ value: nullable(num), unit: id, status: literal('known', 'missing', 'stale', 'invalid', 'not_applicable'),
  kind: evidence, reasonCodes: array(id), dependsOn: array(id), asOfVirtualMs: nullable(nonnegative) })
const values = dictionary(value)
const transfer = object({ id, direction: literal('input', 'output'), lotId: nullable(id), volumeUl: positive,
  soluteAmountsNmol: values, solventVolumesUl: values, enzymeActivitiesMu: values })
const ledger = object({ schemaVersion: literal(1), id, runId: id, groupId: id, capacityUl: positive, maxWorkingVolumeUl: positive,
  targetVolumeUl: positive, nominalVolumeUl: value, soluteAmountsNmol: values, solventVolumesUl: values,
  enzymeActivitiesMu: values, cumulativeInputs: array(id), cumulativeOutputs: array(id), mixed: bool,
  compositionStatus: literal('known', 'partly_unknown', 'reaction_unknown'), revision: integer,
  dmsoBudgetUl: nullable(nonnegative), unknownSolventComposition: bool, cumulativeSoluteInputsNmol: values,
  cumulativeEnzymeInputsMu: values, activityDefinitions: dictionary(id), transfers: array(transfer) })
const preparation = object({ containerReady: bool, substratePresent: bool, conditionsConfigured: bool, enzymePresent: bool, cellsPresent: bool })
const run = object({ id, routeMode: route, phase: literal('draft', 'assembling', 'configuring', 'ready', 'running', 'finished', 'aborted'),
  dataKind: literal('nominal', 'teaching_fixture'), planVersion: version, revision: version, createdAt: id, groupIds: array(id) })
const lot = object({ id, reagentId: id, physicalForm: literal('solution', 'suspension', 'solid', 'premixed'),
  availableVolumeUl: nullable(nonnegative), solutes: array(object({ substanceId: id, concentrationMm: nullable(nonnegative) })),
  solvents: array(object({ solventId: id, volumeFraction: nullable(nonnegative) })),
  activities: array(object({ enzymeId: id, activityMuPerMl: nullable(nonnegative), activityDefinitionId: id })),
  sourceKind: evidence, approvedForQuantitativeUse: bool })
const eventType = literal('feed', 'enzyme_feed', 'sample', 'endpoint')
const event = object({ id, runId: id, type: eventType, dueAtMs: nonnegative, targetId: id, actionSpecification: dictionary(json),
  dependencies: array(id), sameTimeOrder: integer, status: literal('scheduled', 'due', 'in_progress', 'completed', 'skipped', 'missed'),
  actualExecutedAtMs: nullable(nonnegative), executionOperationId: nullable(id), sourceKind: evidence,
  delayMs: nullable(nonnegative), skipReason: nullable(text) })
const clock = object({ runId: id, virtualElapsedMs: nonnegative, speedMultiplier: positive,
  status: literal('idle', 'running', 'waiting_action', 'paused', 'finished'), pausePolicy: literal('pause_on_due', 'continuous'),
  timeOriginDefinition: id, planVersion: version, pauseReason: nullable(text), backgroundPolicy: literal('pause_when_hidden') })
const eventOperation = object({ id, runId: id, type: eventType, targetId: id, planVersion: version, executedAtMs: nonnegative,
  lotId: nullable(id), volumeUl: nullable(positive), accepted: literal(true) })
const stepType = literal('extraction', 'freeze_dry', 'methanol_reconstitution', 'filter_0_45um', 'custom_processing')
const parameters = object({ solventId: nullable(id), solventVolumeUl: nullable(nonnegative), recoveredVolumeUl: nullable(nonnegative),
  recoveryFraction: nullable(nonnegative), durationMs: nullable(nonnegative), poreSizeUm: nullable(nonnegative), note: text })
const sample = object({ schemaVersion: literal(1), id, runId: id, groupId: id, parentSampleId: nullable(id), sourceContainerId: id,
  plannedAtMs: nullable(nonnegative), collectedAtMs: nullable(nonnegative), quenchStartedAtMs: nullable(nonnegative),
  quenchCompletedAtMs: nullable(nonnegative), volumeUl: value,
  status: literal('planned', 'collected', 'quenching', 'quenched', 'processing', 'ready_for_analysis', 'exhausted', 'invalid'),
  processingStepIds: array(id), ledgerId: id, quantitativeBlockers: array(issue), routeMode: route, sourceKind: evidence,
  samplingMode: literal('serial', 'parallel'), plannedPlanVersion: version, collectedPlanVersion: nullable(version),
  requestedVolumeUl: positive, collectedVolumeUl: nullable(positive), sourceTargetVolumeUl: positive, capacityUl: positive,
  collectionOperationId: nullable(id), timelineEventId: nullable(id), splitAtMs: nullable(nonnegative), quenchDelayMs: nullable(nonnegative),
  nominalDilutionFactor: value, quenchProtocolId: nullable(literal('r1_standard_methanol', 'r2_heat', 'unknown')),
  quenchTimer: nullable(object({ durationMs: nullable(nonnegative), startedAtElapsedMs: nonnegative,
    prescribedTemperatureCelsius: nullable(num), measuredTemperatureCelsius: literal(null),
    status: literal('running', 'elapsed'), evidenceKind: literal('teaching_fixture') })),
  processingClock: object({ elapsedMs: nonnegative, speedMultiplier: positive, status: literal('idle', 'running', 'paused', 'finished'), pauseReason: nullable(text) }),
  location: literal('planned', 'sample_rack', 'hplc') })
const step = object({ id, sampleId: id, type: stepType, recordedAtMs: nonnegative, operationId: id, parameters, evidenceKind: evidence })
const handoff = object({ id, runId: id, sampleId: id, ledgerId: id, handedOffAtMs: nonnegative, stationId: literal('HPLC_machine'),
  quantitativeEligible: bool, quantitativeBlockers: array(issue), chromatogram: literal(null), concentration: literal(null) })
const areaUnit = literal('mAU*min', 'AU*min', 'counts*min', 'mAU*s', 'AU*s', 'counts*s')
const channel = literal('student_measurement', 'literature_case', 'teaching_fixture', 'reference_case')
const signal = object({ schemaVersion: literal(1), id, sampleId: id, methodId: id, sourceKind: evidence, sourceReference: id,
  timeUnit: literal('min', 's'), signalUnit: literal('mAU', 'AU', 'counts'), peakAreaUnit: areaUnit, maxContinuousGap: nullable(positive),
  segments: array(object({ id, points: array(object({ retentionTime: nonnegative, signal: nullable(num) })) })),
  peaks: array(object({ id, analyteId: nullable(id), retentionTime: nullable(nonnegative), startTime: nullable(nonnegative),
    endTime: nullable(nonnegative), peakArea: nullable(nonnegative), integrationSource: literal('instrument', 'manual_import'), integrationEvidenceRef: id })),
  runId: id, version, sampleLedgerRevisionAtImport: integer, dataChannel: channel })
const calibrationPolicy = object({ id, version, minPoints: version, minDistinctLevels: version, minRSquared: num, minSlope: num, minNormalizedXVariance: num })
const calibration = object({ id, analyteId: id, methodId: id, points: array(object({ concentrationMm: nonnegative, peakArea: nonnegative })),
  slope: nullable(num), intercept: nullable(num), rSquared: nullable(num), validRangeMm: nullable(array(nonnegative)),
  approvalStatus: literal('draft', 'approved', 'invalid'), sourceKind: evidence, version, peakAreaUnit: areaUnit,
  concentrationUnit: literal('mM'), policy: calibrationPolicy, sourceReference: id, ownerRunId: id })
const capabilities = object({ canShowSignal: bool, canShowPeakArea: bool, canQuantifyInjection: bool, canBackCalculateReaction: bool,
  canCalculateYield: bool, blockers: array(issue) })
const result = object({ id, runId: id, sampleId: id, signalId: id, signalVersion: version, peakId: id, calibrationId: nullable(id),
  calibrationVersion: nullable(version), analyteId: nullable(id), methodId: id, dataChannel: channel, injectionResult: value,
  reactionResult: value, capabilities, processingDependencyFingerprint: text, planVersion: version, status: literal('current', 'stale'),
  priorValuesMm: nullable(object({ injection: nullable(num), reaction: nullable(num) })) })
const operation = object({ action: object({ id, type: id, runId: id, expectedRevision: integer, payload: dictionary(json) }),
  result: object({ accepted: literal(true), issues: array(issue), resultingRevision: version }), atVirtualMs: nonnegative, planVersion: version }, { occurredAt: id })
export const checkSnapshot: Check = object({
  schemaVersion: literal(1), runs: array(run), groups: array(object({ id, runId: id, kind: literal('complete', 'no_enzyme', 'no_cells'), preparation })),
  containers: array(ledger), reagentLots: array(lot), samples: array(sample), sampleLedgers: array(ledger), sampleProcessingSteps: array(step),
  parallelSources: array(object({ containerId: id, runId: id, groupId: id, preparationOperationId: id })),
  analysisHandoffs: array(handoff), rawChromatograms: array(signal), calibrations: array(calibration), analysisResults: array(result),
  analysisEvidenceGaps: array(object({ id, runId: id, sampleId: nullable(id), category: literal('signal', 'calibration', 'processing', 'method', 'yield'),
    description: id, sourceKind: evidence, status: literal('open') })),
  clocks: array(clock), timelineEvents: array(event), timelineOperations: array(eventOperation),
  ledgerPolicies: dictionary(object({ minTransferUl: positive, maxTransferUl: positive, dmsoBudgetUl: nullable(nonnegative) })),
  operationHistory: array(operation),
})
export function validateJsonTree(input: unknown): string[] {
  const errors: string[] = []
  const seen = new Set<object>()
  let nodes = 0
  function walk(v: unknown, path: string, depth: number): void {
    if (errors.length || ++nodes > 500000 || depth > 40) {
      if (!errors.length) errors.push('JSON大小或深度超过本原型限制')
      return
    }
    if (v === null || typeof v === 'boolean') return
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) errors.push(path + '包含非有限数值')
      return
    }
    if (typeof v === 'string') {
      if (v.length > 2000000) errors.push(path + '文本过长')
      return
    }
    if (typeof v !== 'object' || (!Array.isArray(v) && !isRecord(v))) {
      errors.push(path + '不是纯JSON')
      return
    }
    if (seen.has(v)) {
      errors.push(path + '含循环或共享对象引用，请先转换成JSON')
      return
    }
    seen.add(v)
    for (const [key, child] of Object.entries(v)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) {
        errors.push(path + '含危险键')
        return
      }
      walk(child, path + '.' + key, depth + 1)
    }
    seen.delete(v)
  }
  walk(input, 'payload', 0)
  return errors
}
