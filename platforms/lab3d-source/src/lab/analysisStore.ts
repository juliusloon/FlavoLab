import type {
  ActionEnvelope, AnalysisAction, LabAction, LabSnapshot, RunState, CalibrationRecord,
  CalibrationPoint, EvidenceKind, PeakAreaUnit, ValidationIssue,
} from './types.ts'
import { createCalibrationPolicy, fitLinearCalibration, validateCalibrationPolicy } from './calibration.ts'
import {
  validateRawChromatogramImport, peakAreaUnits, analysisChannel, latestSignal, latestCalibration,
  evaluateAnalysisCapabilities, quantifyInjection, backCalculateReaction, analysisValue,
  buildProcessingLedger, processingDependencyFingerprint,
} from './analysis.ts'

const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
export function decodeAnalysisAction(action: ActionEnvelope): (ActionEnvelope & AnalysisAction) | null {
  if (!object(action.payload)) return null
  const p = action.payload
  const base = { id: action.id, runId: action.runId, expectedRevision: action.expectedRevision }
  switch (action.type) {
    case 'analysis.importSignal': case 'calibration.save':
      return Object.hasOwn(p, 'document') && (p.expectedVersion === null ||
        (typeof p.expectedVersion === 'number' && Number.isSafeInteger(p.expectedVersion) && p.expectedVersion >= 1))
        ? { ...base, type: action.type, payload: { document: p.document, expectedVersion: p.expectedVersion } } : null
    case 'calibration.approve':
      return typeof p.calibrationId === 'string' && typeof p.expectedVersion === 'number' && Number.isSafeInteger(p.expectedVersion)
        ? { ...base, type: action.type, payload: { calibrationId: p.calibrationId, expectedVersion: p.expectedVersion } } : null
    case 'analysis.calculate':
      return typeof p.signalId === 'string' && typeof p.peakId === 'string' &&
        (p.calibrationId === null || typeof p.calibrationId === 'string')
        ? { ...base, type: action.type, payload: { signalId: p.signalId, peakId: p.peakId, calibrationId: p.calibrationId } } : null
    case 'analysis.gap':
      return (p.sampleId === null || typeof p.sampleId === 'string') &&
        ['signal','calibration','processing','method','yield'].includes(String(p.category)) &&
        typeof p.description === 'string' && !!p.description.trim()
        ? { ...base, type: action.type, payload: { sampleId: p.sampleId,
          category: p.category as 'signal' | 'calibration' | 'processing' | 'method' | 'yield', description: p.description.trim() } } : null
    default: return null
  }
}
export function isAnalysisAction(action: LabAction): action is ActionEnvelope & AnalysisAction {
  return action.type.startsWith('analysis.') || action.type.startsWith('calibration.')
}
function parseCalibration(input: unknown): { record: CalibrationRecord | null; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = []
  const fail = (path: string, message: string): void => {
    issues.push({ ruleId: 'calibration.import_invalid', severity: 'block',
      message: path + '：' + message, suggestedActionId: 'calibration.configure' })
  }
  if (!object(input)) { fail('document','标曲必须为JSON对象。'); return { record: null, issues } }
  const allowed = ['id','analyteId','methodId','points','sourceKind','sourceReference','peakAreaUnit','concentrationUnit','policy']
  for (const key of Object.keys(input)) if (!allowed.includes(key)) fail(key, '未知字段；系数、审核状态和版本均由Store生成。')
  for (const key of ['id','analyteId','methodId','sourceReference']) if (typeof input[key] !== 'string' || !(input[key] as string).trim()) fail(key,'必须为明确非空字符串。')
  if (!['observation','literature','teaching_fixture','nominal','prediction'].includes(String(input.sourceKind))) fail('sourceKind','来源类型无效。')
  if (!peakAreaUnits.some(unit => unit === input.peakAreaUnit)) fail('peakAreaUnit','峰面积单位必须明确且受支持。')
  if (input.concentrationUnit !== 'mM') fail('concentrationUnit','本模块只接受明确mM浓度，不默默转换单位。')
  const points: CalibrationPoint[] = []
  if (!Array.isArray(input.points)) fail('points','必须是浓度-峰面积数组。')
  else {
    if (input.points.length > 10000) fail('points','原型最多接受10000点，不截断数据。')
    for (const [i, p] of input.points.entries()) {
      if (!object(p) || Object.keys(p).some(k => !['concentrationMm','peakArea'].includes(k)) ||
        typeof p.concentrationMm !== 'number' || !Number.isFinite(p.concentrationMm) || p.concentrationMm < 0 ||
        typeof p.peakArea !== 'number' || !Number.isFinite(p.peakArea) || p.peakArea < 0) {
        fail(`points[${i}]`, '必须为有限非负浓度和峰面积，不接受字符串、null或额外计算字段。')
      } else points.push({ concentrationMm: p.concentrationMm, peakArea: p.peakArea })
    }
  }
  let policy = createCalibrationPolicy()
  if (!object(input.policy)) fail('policy','必须显式提供软件审核配置，不能宣称阈值来自论文。')
  else {
    const rawPolicy = input.policy
    const fields = ['id','version','minPoints','minDistinctLevels','minRSquared','minSlope','minNormalizedXVariance']
    for (const key of Object.keys(input.policy)) if (!fields.includes(key)) fail('policy.' + key,'未知配置字段。')
    if (typeof input.policy.id !== 'string' || fields.filter(f => f !== 'id').some(f => typeof rawPolicy[f] !== 'number')) {
      fail('policy','配置字段类型不符。')
    } else {
      policy = { id: input.policy.id, version: input.policy.version as number, minPoints: input.policy.minPoints as number,
        minDistinctLevels: input.policy.minDistinctLevels as number, minRSquared: input.policy.minRSquared as number,
        minSlope: input.policy.minSlope as number, minNormalizedXVariance: input.policy.minNormalizedXVariance as number }
      issues.push(...validateCalibrationPolicy(policy))
    }
  }
  if (issues.length) return { record: null, issues }
  return { record: { id: input.id as string, analyteId: input.analyteId as string, methodId: input.methodId as string,
    points, sourceKind: input.sourceKind as EvidenceKind, sourceReference: input.sourceReference as string,
    peakAreaUnit: input.peakAreaUnit as PeakAreaUnit, concentrationUnit: 'mM', policy,
    slope: null, intercept: null, rSquared: null, validRangeMm: null, approvalStatus: 'draft', version: 1 }, issues }
}
const failure = (ruleId: string, message: string): ValidationIssue[] =>
  [{ ruleId, severity: 'block', message, suggestedActionId: 'analysis.record_gap' }]
function contextMatches(kind: EvidenceKind, run: RunState): boolean {
  return (kind === 'teaching_fixture') === (run.dataKind === 'teaching_fixture')
}
export function applyAnalysisAction(state: LabSnapshot, run: RunState,
  action: ActionEnvelope & AnalysisAction): ValidationIssue[] {
  if (action.type === 'calibration.save') {
    const parsed = parseCalibration(action.payload.document)
    if (!parsed.record) return parsed.issues
    const record = parsed.record
    if (!contextMatches(record.sourceKind, run)) return failure('analysis.context_mismatch','教学标曲只能保存在独立教学上下文。')
    const old = latestCalibration(state, record.id)
    if ((old?.version ?? null) !== action.payload.expectedVersion) return failure('analysis.version_conflict','标曲已更新，请刷新后再保存。')
    if (old && (old.sourceKind !== record.sourceKind || old.analyteId !== record.analyteId)) return failure('analysis.identity_changed','标曲身份或来源不能通过改版替换；请使用新的标曲编号。')
    const fit = fitLinearCalibration(record.points, record.policy!)
    state.calibrations.push({ ...record, ownerRunId: old?.ownerRunId ?? run.id, version: (old?.version ?? 0) + 1,
      slope: fit.slope, intercept: fit.intercept, rSquared: fit.rSquared, validRangeMm: fit.validRangeMm,
      approvalStatus: fit.valid ? 'draft' : 'invalid' })
    return fit.issues.map(i => ({ ...i, severity: 'warning' as const, message: '已保留未通过审核的标曲草稿：' + i.message }))
  }
  if (action.type === 'calibration.approve') {
    const old = latestCalibration(state, action.payload.calibrationId)
    if (!old || old.version !== action.payload.expectedVersion) return failure('analysis.version_conflict','标曲不存在或审核所依据版本已过期。')
    if (!contextMatches(old.sourceKind, run)) return failure('analysis.context_mismatch','不能在当前上下文审核另一数据类型的标曲。')
    const fit = fitLinearCalibration(old.points, old.policy!)
    if (!fit.valid) return fit.issues
    state.calibrations.push({ ...structuredClone(old), version: old.version + 1, approvalStatus: 'approved',
      slope: fit.slope, intercept: fit.intercept, rSquared: fit.rSquared, validRangeMm: fit.validRangeMm })
    return []
  }
  if (action.type === 'analysis.importSignal') {
    const parsed = validateRawChromatogramImport(action.payload.document)
    if (!parsed.document) return parsed.issues
    const raw = parsed.document
    const sample = state.samples.find(s => s.id === raw.sampleId && s.runId === run.id)
    const ledger = state.sampleLedgers.find(l => l.id === sample?.ledgerId)
    if (!sample || sample.collectedAtMs === null || ['planned','invalid','exhausted'].includes(sample.status) || !ledger) {
      return failure('analysis.sample_association','导入样品编号必须指向当前实验的有效实际样品，不能按3D位置或相似名称关联。')
    }
    if (!contextMatches(raw.sourceKind, run)) return failure('analysis.context_mismatch','教学数据不得写入学生实测上下文；实测数据也不能冒充教学样品。')
    const old = latestSignal(state, raw.id)
    if ((old?.version ?? null) !== action.payload.expectedVersion) return failure('analysis.version_conflict','原始数据版本已变化，请刷新。')
    if (old && (old.sampleId !== raw.sampleId || old.runId !== run.id || old.sourceKind !== raw.sourceKind)) return failure('analysis.identity_changed','原始数据编号不能跨样品、实验或来源复用。')
    state.rawChromatograms.push({ ...raw, runId: run.id, version: (old?.version ?? 0) + 1,
      dataChannel: analysisChannel(raw.sourceKind), sampleLedgerRevisionAtImport: ledger.revision })
    return []
  }
  if (action.type === 'analysis.gap') {
    const p = action.payload
    if (p.sampleId !== null && !state.samples.some(s => s.id === p.sampleId && s.runId === run.id)) return failure('analysis.sample_association','证据缺口的样品不属于当前实验。')
    state.analysisEvidenceGaps.push({ id: `gap:${action.id}`, runId: run.id, sampleId: p.sampleId,
      category: p.category, description: p.description, sourceKind: run.dataKind === 'teaching_fixture' ? 'teaching_fixture' : 'nominal', status: 'open' })
    return []
  }
  const p = action.payload
  const signal = latestSignal(state, p.signalId)
  if (!signal || signal.runId !== run.id) return failure('analysis.signal_missing','当前实验没有此原始数据记录。')
  const peak = signal.peaks.find(p2 => p2.id === p.peakId)
  if (!peak) return failure('analysis.peak_missing','必须选择明确的导入峰编号。')
  const sample = state.samples.find(s => s.id === signal.sampleId && s.runId === run.id) ?? null
  const ledger = state.sampleLedgers.find(l => l.id === sample?.ledgerId)
  const calibration = latestCalibration(state, p.calibrationId)
  if (p.calibrationId !== null && !calibration) return failure('calibration.missing','所选标曲不存在。')
  const processing = buildProcessingLedger(state, signal.sampleId, peak.analyteId ?? '')
  const capabilities = evaluateAnalysisCapabilities({ sample, signal, peakId: peak.id, calibration, processingLedger: processing,
    handedOff: state.analysisHandoffs.some(h => h.sampleId === sample?.id),
    currentSampleLedgerRevision: ledger?.revision ?? null })
  let injection = quantifyInjection(peak.peakArea, calibration)
  if (!capabilities.canQuantifyInjection) injection = analysisValue(null, signal.sourceKind,
    [...injection.reasonCodes, ...capabilities.blockers.filter(i => i.severity === 'block' &&
      !i.ruleId.startsWith('sample.') && !i.ruleId.startsWith('analysis.processing') &&
      !['analysis.reaction_basis_missing','analysis.yield_basis_missing'].includes(i.ruleId)).map(i => i.ruleId)],
    injection.dependsOn, injection.status === 'invalid' ? 'invalid' : 'missing')
  injection.dependsOn.push(`signal:${signal.id}@${signal.version}:peak:${peak.id}`)
  const reaction = capabilities.canBackCalculateReaction ? backCalculateReaction(injection, processing)
    : analysisValue(null, signal.sourceKind, ['analysis.processing_basis_missing'], injection.dependsOn)
  state.analysisResults.push({
    id: `analysis:${action.id}`, runId: run.id, sampleId: signal.sampleId, signalId: signal.id,
    signalVersion: signal.version, peakId: peak.id, calibrationId: calibration?.id ?? null,
    calibrationVersion: calibration?.version ?? null, analyteId: peak.analyteId, methodId: signal.methodId,
    dataChannel: signal.dataChannel, injectionResult: injection, reactionResult: reaction, capabilities,
    processingDependencyFingerprint: processingDependencyFingerprint(state, signal.sampleId),
    planVersion: run.planVersion, status: 'current', priorValuesMm: null,
  })
  return capabilities.blockers.length ? [{ ruleId: 'analysis.capability_gaps_saved', severity: 'warning',
    message: '能力检查与null结果已保存；缺项不会被替换为0，也不会生成无依据的收率或纯度。' }] : []
}
