import type {
  ContainerLedger, LedgerPolicy, ReagentLot, RunState, SampleRecord, SamplePlanInput,
  SampleQuenchInput, SampleProcessingKind, SampleProcessingParameters, SampleProcessingStep,
  SampleAnalysisValidation, ScientificValue, ValidationIssue, LedgerTransfer,
} from './types.ts'
import { createContainerLedger, previewWithdrawal, commitWithdrawal, previewAddition, commitAddition } from './ledger.ts'
import { getSampleProtocol } from './sampleProtocols.ts'

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
function requireCondition(condition: boolean, ruleId: string, message: string): void {
  if (!condition) throw new SampleError([{ ruleId, severity: 'block', message }])
}
export class SampleError extends Error {
  readonly issues: ValidationIssue[]
  constructor(issues: ValidationIssue[]) {
    super(issues.map(i => i.message).join('; '))
    this.name = 'SampleError'; this.issues = structuredClone(issues)
  }
}
export function sampleValue(n: number | null, unit: string, reason: string | null = null,
  kind: ScientificValue['kind'] = 'nominal'): ScientificValue {
  return { value: n !== null && finite(n) ? n : null, unit,
    status: n !== null && finite(n) ? 'known' : 'missing', kind,
    reasonCodes: reason ? [reason] : [], dependsOn: [], asOfVirtualMs: null }
}
export function sampleActualTime(sample: SampleRecord): number {
  return (sample.collectedAtMs ?? 0) + sample.processingClock.elapsedMs
}
function editable(sample: SampleRecord): void {
  requireCondition(!['planned', 'invalid', 'exhausted'].includes(sample.status) && sample.location !== 'hplc',
    'sample.locked', '样品尚未取到、已耗尽、无效或已向HPLC交接，不能执行此操作。')
}
export function sampleProtocol(sample: SampleRecord) {
  if (sample.quenchProtocolId === 'r1_standard_methanol') return getSampleProtocol('R1_standard', 100, 100)
  return getSampleProtocol(sample.routeMode,
    sample.parentSampleId === null && sample.volumeUl.value === 100 ? sample.collectedVolumeUl : null,
    sample.sourceTargetVolumeUl)
}
// Pure factories/reducers return detached proposals. Only Store installs them.
// IDs/timestamps are supplied by Store; no function reads DOM or wall-clock dates.
export function planSample(input: SamplePlanInput, context: {
  id: string; run: RunState; source: ContainerLedger; timelineEventId?: string | null
}): SampleRecord {
  requireCondition(context.source.runId === context.run.id && context.source.id === input.sourceContainerId,
    'sample.source_mismatch', '取样来源不属于当前实验。')
  requireCondition(finite(input.volumeUl) && input.volumeUl > 0 &&
    finite(input.capacityUl) && input.capacityUl >= input.volumeUl &&
    (input.plannedAtMs === null || (finite(input.plannedAtMs) && input.plannedAtMs >= 0)),
    'sample.invalid_plan', '计划体积、目标容量和计划时点必须有效。')
  return {
    schemaVersion: 1, id: context.id, runId: context.run.id, groupId: context.source.groupId,
    parentSampleId: null, sourceContainerId: input.sourceContainerId, plannedAtMs: input.plannedAtMs,
    collectedAtMs: null, quenchStartedAtMs: null, quenchCompletedAtMs: null,
    volumeUl: sampleValue(null, 'μL', 'sample.not_collected'), status: 'planned',
    processingStepIds: [], ledgerId: `${context.id}:ledger`, quantitativeBlockers: [],
    routeMode: context.run.routeMode, sourceKind: context.run.dataKind === 'teaching_fixture' ? 'teaching_fixture' : 'nominal',
    samplingMode: input.samplingMode, plannedPlanVersion: context.run.planVersion, collectedPlanVersion: null,
    requestedVolumeUl: input.volumeUl, collectedVolumeUl: null, sourceTargetVolumeUl: context.source.targetVolumeUl,
    capacityUl: input.capacityUl, collectionOperationId: null, timelineEventId: context.timelineEventId ?? null,
    splitAtMs: null, quenchDelayMs: null, nominalDilutionFactor: sampleValue(null, 'fold', 'sample.not_collected'),
    quenchProtocolId: null, quenchTimer: null,
    processingClock: { elapsedMs: 0, speedMultiplier: 120, status: 'idle', pauseReason: '样品尚未取到' },
    location: 'planned',
  }
}
function ledgerFromTransfer(sample: SampleRecord, source: ContainerLedger, transfer: LedgerTransfer): ContainerLedger {
  const ledger = createContainerLedger({
    id: sample.ledgerId, runId: sample.runId, groupId: sample.groupId, capacityUl: sample.capacityUl,
    maxWorkingVolumeUl: sample.capacityUl, targetVolumeUl: transfer.volumeUl, dmsoBudgetUl: null,
  })
  ledger.nominalVolumeUl = sampleValue(transfer.volumeUl, 'μL', null, sample.sourceKind)
  ledger.soluteAmountsNmol = structuredClone(transfer.soluteAmountsNmol)
  ledger.solventVolumesUl = structuredClone(transfer.solventVolumesUl)
  ledger.enzymeActivitiesMu = structuredClone(transfer.enzymeActivitiesMu)
  ledger.cumulativeSoluteInputsNmol = structuredClone(transfer.soluteAmountsNmol)
  ledger.cumulativeEnzymeInputsMu = structuredClone(transfer.enzymeActivitiesMu)
  ledger.activityDefinitions = structuredClone(source.activityDefinitions)
  ledger.unknownSolventComposition = Object.values(ledger.solventVolumesUl).some(v => v.value === null)
  ledger.compositionStatus = source.compositionStatus === 'reaction_unknown' ? 'reaction_unknown'
    : [...Object.values(ledger.soluteAmountsNmol), ...Object.values(ledger.solventVolumesUl),
      ...Object.values(ledger.enzymeActivitiesMu)].some(v => v.value === null) ? 'partly_unknown' : 'known'
  ledger.mixed = source.mixed
  const input = { ...structuredClone(transfer), id: `${sample.id}:collection-input`, direction: 'input' as const }
  ledger.transfers.push(input); ledger.cumulativeInputs.push(input.id); ledger.revision = 1
  return ledger
}
export function collectSample(sample: SampleRecord, source: ContainerLedger, context: {
  atVirtualMs: number; planVersion: number; operationId: string; speedMultiplier: number; policy: LedgerPolicy
}): { sample: SampleRecord; source: ContainerLedger; ledger: ContainerLedger } {
  requireCondition(sample.status === 'planned' && sample.collectedAtMs === null, 'sample.already_collected', '只有计划样品可以取样，不能重复取样。')
  requireCondition(sample.sourceContainerId === source.id && sample.runId === source.runId &&
    finite(context.atVirtualMs) && context.atVirtualMs >= 0, 'sample.source_mismatch', '来源或Store实际取样时点无效。')
  if (sample.samplingMode === 'parallel') {
    requireCondition(source.nominalVolumeUl.value === sample.requestedVolumeUl,
      'sample.parallel_whole_tube', '平行管取样必须使用独立登记的整管；部分取样应登记为连续取样来源。')
  }
  const preview = previewWithdrawal(source, sample.requestedVolumeUl, context.policy)
  if (!preview.canCommit || !preview.withdrawn) throw new SampleError(preview.issues)
  const next = structuredClone(sample)
  next.status = 'collected'; next.collectedAtMs = context.atVirtualMs
  next.collectedPlanVersion = context.planVersion; next.collectionOperationId = context.operationId
  next.collectedVolumeUl = sample.requestedVolumeUl; next.volumeUl = sampleValue(sample.requestedVolumeUl, 'μL', null, sample.sourceKind)
  next.nominalDilutionFactor = sampleValue(1, 'fold', null, sample.sourceKind)
  next.processingClock = { elapsedMs: 0, speedMultiplier: context.speedMultiplier, status: 'running', pauseReason: null }
  next.location = 'sample_rack'
  return { sample: next, source: commitWithdrawal(source, preview), ledger: ledgerFromTransfer(next, source, preview.withdrawn) }
}
function assertNonnegativeParameters(parameters: SampleProcessingParameters): void {
  for (const n of [parameters.solventVolumeUl, parameters.recoveredVolumeUl, parameters.recoveryFraction,
    parameters.durationMs, parameters.poreSizeUm]) {
    requireCondition(n === null || (finite(n) && n >= 0), 'sample.invalid_parameter', '处理参数必须为有限非负数或明确缺失。')
  }
  requireCondition(parameters.recoveryFraction === null || parameters.recoveryFraction <= 1,
    'sample.invalid_recovery', '回收率必须在0–1之间。')
}
export function startQuench(sample: SampleRecord, ledger: ContainerLedger, input: SampleQuenchInput,
  lot: ReagentLot | null): { sample: SampleRecord; ledger: ContainerLedger; lotAfter: ReagentLot | null } {
  editable(sample)
  requireCondition(sample.status === 'collected', 'sample.quench_phase', '终止必须从已取样状态开始，不能覆盖已有终止历史。')
  const protocol = sampleProtocol(sample)
  requireCondition(input.protocolId === protocol.quenchProtocolId, 'sample.protocol_mismatch', '当前路线/取样量不适用此终止方法，禁止套用100+400规则。')
  const next = structuredClone(sample)
  let nextLedger = structuredClone(ledger)
  let lotAfter: ReagentLot | null = null
  requireCondition(input.methanolVolumeUl === null || (finite(input.methanolVolumeUl) && input.methanolVolumeUl >= 0),
    'sample.invalid_parameter', '甲醇体积必须为有限非负数或null。')
  if (protocol.quenchProtocolId === 'r1_standard_methanol') {
    requireCondition(input.methanolVolumeUl === null || input.methanolVolumeUl === 400,
      'sample.standard_quench_volume', '标准100 μL样品的此方案要求400 μL甲醇；其他体积不能冒充该方案。')
    if (lot && input.methanolVolumeUl === 400) {
      requireCondition(lot.solvents.some(s => s.solventId === 'methanol' && s.volumeFraction === 1) &&
        lot.approvedForQuantitativeUse, 'sample.methanol_lot_required', '必须明确可量化的纯甲醇批次。')
      requireCondition((lot.sourceKind === 'teaching_fixture') === (sample.sourceKind === 'teaching_fixture'),
        'sample.context_mismatch', '教学试剂不能混入非教学样品。')
      const preview = previewAddition(ledger, lot, 400, { minTransferUl: 1, maxTransferUl: 1000, dmsoBudgetUl: null })
      if (!preview.canCommit || !preview.lotAfter) throw new SampleError(preview.issues)
      nextLedger = commitAddition(ledger, preview); lotAfter = preview.lotAfter
      next.volumeUl = structuredClone(nextLedger.nominalVolumeUl)
      next.nominalDilutionFactor = sampleValue(5, 'fold', null, sample.sourceKind)
    } else {
      nextLedger.nominalVolumeUl = sampleValue(null, 'μL', 'sample.quench_addition_missing')
      nextLedger.compositionStatus = 'partly_unknown'; nextLedger.revision++
      next.volumeUl = structuredClone(nextLedger.nominalVolumeUl)
      next.nominalDilutionFactor = sampleValue(null, 'fold', 'sample.quench_addition_missing')
    }
  }
  next.status = 'quenching'; next.quenchProtocolId = protocol.quenchProtocolId
  next.quenchStartedAtMs = sampleActualTime(sample)
  next.quenchDelayMs = sample.processingClock.elapsedMs
  next.quenchTimer = { durationMs: protocol.durationMs, startedAtElapsedMs: sample.processingClock.elapsedMs,
    prescribedTemperatureCelsius: protocol.prescribedTemperatureCelsius, measuredTemperatureCelsius: null,
    status: protocol.durationMs === 0 ? 'elapsed' : 'running', evidenceKind: 'teaching_fixture' }
  return { sample: next, ledger: nextLedger, lotAfter }
}
export function completeQuench(sample: SampleRecord): SampleRecord {
  editable(sample)
  requireCondition(sample.status === 'quenching' && sample.quenchTimer !== null, 'sample.quench_not_started', '尚未开始终止。')
  const timer = sample.quenchTimer!
  requireCondition(timer.durationMs === null ||
    sample.processingClock.elapsedMs - timer.startedAtElapsedMs >= timer.durationMs,
    'sample.quench_too_early', '样品独立终止计时尚未达到规定时长，不能提前记录完成。')
  const next = structuredClone(sample)
  next.status = 'quenched'; next.quenchCompletedAtMs = sampleActualTime(sample)
  next.quenchTimer!.status = 'elapsed'
  return next
}
export function recordProcessingStep(sample: SampleRecord, ledger: ContainerLedger,
  priorSteps: readonly SampleProcessingStep[], input: {
    type: SampleProcessingKind; parameters: SampleProcessingParameters; operationId: string
  }): { sample: SampleRecord; ledger: ContainerLedger; step: SampleProcessingStep } {
  editable(sample)
  requireCondition(['quenched', 'processing'].includes(sample.status), 'sample.not_quenched', '必须先明确记录终止完成，再记录前处理。')
  assertNonnegativeParameters(input.parameters)
  const required = sampleProtocol(sample).requiredSteps
  const completed = sample.processingStepIds.map(id => priorSteps.find(s => s.id === id)).filter(s => !!s)
  requireCondition(required[completed.length] === input.type, 'sample.processing_order',
    `前处理顺序不符，下一步应为：${required[completed.length] ?? '已完成所有规定步骤'}。`)
  if (input.type === 'filter_0_45um') requireCondition(input.parameters.poreSizeUm === null || input.parameters.poreSizeUm === 0.45,
    'sample.filter_size', '此处理链规定0.45 μm过滤；不能将其他孔径记为同一步骤。')
  const next = structuredClone(sample)
  const nextLedger = structuredClone(ledger)
  const step: SampleProcessingStep = {
    id: `step:${input.operationId}`, sampleId: sample.id, type: input.type,
    recordedAtMs: sampleActualTime(sample), operationId: input.operationId,
    parameters: structuredClone(input.parameters), evidenceKind: sample.sourceKind,
  }
  // There is no extraction/recovery or lyophilization mass model. Never pretend
  // a workflow checkbox measured material recovery, dry mass or composition.
  const unknownAmounts = (map: Record<string, ScientificValue>) => Object.fromEntries(Object.entries(map).map(([id, v]) =>
    [id, { ...structuredClone(v), value: null, status: 'missing' as const, reasonCodes: [...v.reasonCodes, 'sample.processing_balance_unobserved'] }]))
  nextLedger.soluteAmountsNmol = unknownAmounts(nextLedger.soluteAmountsNmol)
  nextLedger.enzymeActivitiesMu = unknownAmounts(nextLedger.enzymeActivitiesMu)
  nextLedger.solventVolumesUl = unknownAmounts(nextLedger.solventVolumesUl)
  nextLedger.unknownSolventComposition = true
  nextLedger.compositionStatus = 'partly_unknown'
  if (input.type === 'methanol_reconstitution') {
    const volume = input.parameters.solventVolumeUl
    requireCondition(volume === null || (volume > 0 && volume <= ledger.capacityUl), 'sample.reconstitution_volume', '复溶体积必须为正且不超过样品容器容量。')
    nextLedger.nominalVolumeUl = sampleValue(volume, 'μL', volume === null ? 'sample.reconstitution_volume_missing' : null, sample.sourceKind)
    nextLedger.solventVolumesUl = { ...nextLedger.solventVolumesUl,
      methanol: sampleValue(null, 'μL', 'sample.residual_solvent_unobserved', sample.sourceKind) }
    // A recorded nominal reconstitution volume does not prove absence of
    // residual extraction solvent or DMSO after an unobserved drying process.
    nextLedger.unknownSolventComposition = true
  } else if (input.type === 'extraction') {
    const volume = input.parameters.recoveredVolumeUl
    requireCondition(volume === null || volume <= ledger.capacityUl, 'sample.processing_volume', '回收体积不能超过容器容量。')
    nextLedger.nominalVolumeUl = sampleValue(volume, 'μL', volume === null ? 'sample.recovered_volume_missing' : null, sample.sourceKind)
  } else if (input.type === 'filter_0_45um') {
    const volume = input.parameters.recoveredVolumeUl
    requireCondition(volume === null || (volume > 0 && volume <= ledger.capacityUl),
      'sample.filtrate_volume', '记录的滤液体积必须为正且不超过容器容量。')
    nextLedger.nominalVolumeUl = sampleValue(volume, 'μL',
      volume === null ? 'sample.filtrate_volume_missing' : null, sample.sourceKind)
  } else if (input.type === 'freeze_dry') {
    nextLedger.nominalVolumeUl = sampleValue(null, 'μL', 'sample.dried_volume_not_defined', sample.sourceKind)
  }
  nextLedger.revision++
  next.volumeUl = structuredClone(nextLedger.nominalVolumeUl)
  next.processingStepIds.push(step.id); next.status = 'processing'
  return { sample: next, ledger: nextLedger, step }
}
export function splitSample(parent: SampleRecord, ledger: ContainerLedger, context: {
  childId: string; volumeUl: number; operationId: string
}): { parent: SampleRecord; parentLedger: ContainerLedger; child: SampleRecord; childLedger: ContainerLedger } {
  editable(parent)
  requireCondition(parent.status !== 'quenching', 'sample.split_during_quench', '正在终止的样品不能拆分计时历史。')
  const preview = previewWithdrawal(ledger, context.volumeUl, { minTransferUl: 0.001, maxTransferUl: ledger.capacityUl, dmsoBudgetUl: null })
  if (!preview.canCommit || !preview.withdrawn) throw new SampleError(preview.issues)
  const parentLedger = commitWithdrawal(ledger, preview)
  const nextParent = structuredClone(parent)
  nextParent.volumeUl = structuredClone(parentLedger.nominalVolumeUl)
  if (nextParent.volumeUl.value === 0) {
    nextParent.status = 'exhausted'; nextParent.processingClock.status = 'finished'; nextParent.processingClock.pauseReason = '样品已耗尽'
  }
  const child = structuredClone(parent)
  child.id = context.childId; child.parentSampleId = parent.id; child.ledgerId = `${child.id}:ledger`
  child.volumeUl = sampleValue(context.volumeUl, 'μL', null, parent.sourceKind)
  child.requestedVolumeUl = context.volumeUl; child.capacityUl = ledger.capacityUl
  child.splitAtMs = sampleActualTime(parent); child.location = 'sample_rack'
  child.processingClock.status = 'running'; child.processingClock.pauseReason = null
  return { parent: nextParent, parentLedger, child, childLedger: ledgerFromTransfer(child, ledger, preview.withdrawn) }
}
export function validateSampleForAnalysis(sample: SampleRecord, ledger: ContainerLedger | undefined,
  steps: readonly SampleProcessingStep[]): SampleAnalysisValidation {
  const issues: ValidationIssue[] = []
  const block = (ruleId: string, message: string): void => {
    issues.push({ ruleId, severity: 'block', targetId: sample.id, message })
  }
  const protocol = sampleProtocol(sample)
  const records = sample.processingStepIds.map(id => steps.find(s => s.id === id)).filter(s => !!s)
  const chainComplete = protocol.requiredSteps.length === records.length &&
    protocol.requiredSteps.every((type, i) => records[i]?.type === type)
  const flowReady = sample.quenchCompletedAtMs !== null && chainComplete &&
    !['planned', 'collected', 'quenching', 'exhausted', 'invalid'].includes(sample.status)
  if (!flowReady) block('sample.flow_incomplete', '终止或规定前处理链尚未完成。')
  if (sample.sourceKind === 'teaching_fixture') block('sample.teaching_only', '教学演练数据不能冒充实测定量数据。')
  if (!ledger || ledger.nominalVolumeUl.value === null || ledger.nominalVolumeUl.value <= 0) block('sample.volume_unknown', '最终分析样品体积缺失或为零。')
  if (ledger && (ledger.compositionStatus !== 'known' ||
      Object.values(ledger.soluteAmountsNmol).some(v => v.value === null))) block('sample.actual_balance_unknown', '实际样品组成/余额没有观测或有效模型。')
  for (const reason of protocol.missingParameterReasons) block('sample.protocol_missing', reason)
  if (sample.quenchStartedAtMs !== null && sample.quenchTimer?.durationMs === null) block('sample.quench_duration_missing', '终止时长参数缺失。')
  if (sample.quenchProtocolId === 'r1_standard_methanol' && sample.nominalDilutionFactor.value !== 5) {
    block('sample.quench_dilution_unknown', '100+400 μL终止配制记录不完整，不能确认名义5倍稀释。')
  }
  if (sample.quenchProtocolId === 'r2_heat') {
    block('sample.temperature_unobserved', '100°C/30min仅记录教学流程计时，缺少实测温度曲线及终止有效性验证。')
  }
  for (const step of records) {
    const p = step.parameters
    if (step.type === 'extraction' && (!p.solventId || p.solventVolumeUl === null ||
        p.recoveredVolumeUl === null || p.recoveryFraction === null)) {
      block('sample.extraction_parameters_missing', '提取溶剂、加入/回收体积或回收率缺失。')
    }
    if (step.type === 'freeze_dry' && p.durationMs === null) block('sample.freeze_dry_parameters_missing', '冻干过程参数/时长缺失。')
    if (step.type === 'methanol_reconstitution' && p.solventVolumeUl === null) block('sample.reconstitution_parameters_missing', '甲醇复溶体积缺失。')
    if (step.type === 'filter_0_45um' && (p.poreSizeUm !== 0.45 || p.recoveredVolumeUl === null)) block('sample.filter_parameters_missing', '尚未明确记录0.45 μm过滤或最终滤液回收体积。')
    if (step.type === 'custom_processing') block('sample.custom_processing_unvalidated', '自定义流程尚无经过验证的定量前处理参数。')
  }
  return { flowReady, quantitativeEligible: flowReady && issues.length === 0, issues }
}
