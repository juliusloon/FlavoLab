import type {
  RawChromatogramImport, RawChromatogramRecord, CalibrationRecord, AnalysisContext,
  AnalysisCapabilities, AnalysisDataChannel, ProcessingLedger, ScientificValue,
  ValidationIssue, LabSnapshot, AnalysisResultRecord,
} from './types.ts'
import { validateCalibrationForQuantification } from './calibration.ts'
import { validateSampleForAnalysis } from './samples.ts'

export const peakAreaUnits = ['mAU*min', 'AU*min', 'counts*min', 'mAU*s', 'AU*s', 'counts*s'] as const
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const nonempty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
export function analysisChannel(kind: ScientificValue['kind']): AnalysisDataChannel {
  if (kind === 'observation') return 'student_measurement'
  if (kind === 'literature') return 'literature_case'
  if (kind === 'teaching_fixture') return 'teaching_fixture'
  return 'reference_case'
}
export function analysisValue(n: number | null, kind: ScientificValue['kind'], reasons: string[] = [],
  dependencies: string[] = [], status: ScientificValue['status'] = 'missing'): ScientificValue {
  return { value: n !== null && finite(n) ? n : null, unit: 'mM',
    status: n !== null && finite(n) ? 'known' : status, kind,
    reasonCodes: [...new Set(reasons)], dependsOn: [...new Set(dependencies)], asOfVirtualMs: null }
}
export function validateRawChromatogramImport(input: unknown): { document: RawChromatogramImport | null; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = []
  const fail = (path: string, message: string): void => {
    issues.push({ ruleId: 'analysis.import_invalid', severity: 'block', message: `${path}：${message}`, suggestedActionId: 'analysis.import_signal' })
  }
  function keys(record: Record<string, unknown>, allowed: string[], path: string): void {
    for (const key of Object.keys(record)) if (!allowed.includes(key)) fail(path + '.' + key, '不支持的字段，未静默忽略。')
  }
  if (!object(input)) {
    fail('document', '必须是明确结构的JSON对象。')
    return { document: null, issues }
  }
  keys(input, ['schemaVersion','id','sampleId','methodId','sourceKind','sourceReference','timeUnit','signalUnit',
    'peakAreaUnit','maxContinuousGap','segments','peaks'], 'document')
  if (input.schemaVersion !== 1) fail('schemaVersion', '必须为1。')
  for (const key of ['id','sampleId','methodId','sourceReference']) if (!nonempty(input[key])) fail(key, '必须为非空字符串。')
  if (!['observation','literature','teaching_fixture'].includes(String(input.sourceKind))) fail('sourceKind', '原始信号只能明确标为实测、文献案例或教学数据，不能把预测当原始信号。')
  if (!['min','s'].includes(String(input.timeUnit))) fail('timeUnit', '仅支持min或s，禁止默默转换单位。')
  if (!['mAU','AU','counts'].includes(String(input.signalUnit))) fail('signalUnit', '必须明确mAU、AU或counts。')
  if (input.peakAreaUnit !== `${input.signalUnit}*${input.timeUnit}`) fail('peakAreaUnit', '峰面积单位必须与信号和时间单位一致。')
  if (input.maxContinuousGap !== null && (!finite(input.maxContinuousGap) || input.maxContinuousGap <= 0)) fail('maxContinuousGap', '必须为有依据的有限正采样间隔，或明确null（只画点）。')
  const segments: RawChromatogramImport['segments'] = []
  const peaks: RawChromatogramImport['peaks'] = []
  const segmentIds = new Set<string>()
  const peakIds = new Set<string>()
  let totalPoints = 0
  let lastSegmentEnd = -Infinity
  if (!Array.isArray(input.segments)) fail('segments', '必须为数组，无原始信号时使用[]。')
  else for (const [i, segment] of input.segments.entries()) {
    const path = `segments[${i}]`
    if (!object(segment)) {
      fail(path, '必须为对象。')
      continue
    }
    keys(segment, ['id','points'], path)
    if (!nonempty(segment.id) || segmentIds.has(String(segment.id))) fail(path + '.id', '必须为唯一非空编号。')
    segmentIds.add(String(segment.id))
    const points: RawChromatogramImport['segments'][number]['points'] = []
    if (!Array.isArray(segment.points) || segment.points.length === 0) fail(path + '.points', '每个片段必须包含至少一个显式信号点。')
    else {
      totalPoints += segment.points.length
      let previous = -Infinity
      for (const [j, point] of segment.points.entries()) {
        const p = `${path}.points[${j}]`
        if (!object(point)) {
          fail(p, '必须为对象。')
          continue
        }
        keys(point, ['retentionTime','signal'], p)
        if (!finite(point.retentionTime) || point.retentionTime < 0 || point.retentionTime <= previous ||
            (j === 0 && point.retentionTime <= lastSegmentEnd)) {
          fail(p + '.retentionTime', '必须为有限非负且严格递增的时间；片段不得重叠。')
        }
        if (point.signal !== null && !finite(point.signal)) fail(p + '.signal', '必须为有限数值或明确null；缺测不得写0。')
        if (finite(point.retentionTime) && (point.signal === null || finite(point.signal))) {
          points.push({ retentionTime: point.retentionTime, signal: point.signal })
          previous = point.retentionTime
        }
      }
      if (points.length) lastSegmentEnd = points.at(-1)!.retentionTime
    }
    segments.push({ id: String(segment.id), points })
  }
  if (totalPoints > 100000) fail('segments', '原型每次导入最多100000点，不能静默截断数据。')
  if (!Array.isArray(input.peaks)) fail('peaks', '必须为数组，无峰信息时使用[]。')
  else for (const [i, peak] of input.peaks.entries()) {
    const p = `peaks[${i}]`
    if (!object(peak)) {
      fail(p, '必须为对象。')
      continue
    }
    keys(peak, ['id','analyteId','retentionTime','startTime','endTime','peakArea','integrationSource','integrationEvidenceRef'], p)
    if (!nonempty(peak.id) || peakIds.has(String(peak.id))) fail(p + '.id', '峰编号必须唯一且非空。')
    peakIds.add(String(peak.id))
    if (peak.analyteId !== null && !nonempty(peak.analyteId)) fail(p + '.analyteId', '必须明确分析物编号或null，不能按峰位置猜身份。')
    for (const field of ['retentionTime','startTime','endTime']) {
      if (peak[field] !== null && (!finite(peak[field]) || (peak[field] as number) < 0)) fail(p + '.' + field, '必须为有限非负时间或null。')
    }
    if ((peak.startTime === null) !== (peak.endTime === null) ||
      (finite(peak.startTime) && finite(peak.endTime) && peak.startTime > peak.endTime)) fail(p, '积分区间必须同时缺失或起止顺序正确。')
    if (finite(peak.retentionTime) && finite(peak.startTime) && finite(peak.endTime) &&
      (peak.retentionTime < peak.startTime || peak.retentionTime > peak.endTime)) fail(p, '保留时间不在积分区间内。')
    if (peak.peakArea !== null && (!finite(peak.peakArea) || peak.peakArea < 0)) fail(p + '.peakArea', '必须为有限非负数或null。')
    if (!['instrument','manual_import'].includes(String(peak.integrationSource)) || !nonempty(peak.integrationEvidenceRef)) fail(p, '必须明确积分来源及依据，不自动积分或虚构峰面积。')
    peaks.push({ id: String(peak.id), analyteId: peak.analyteId as string | null,
      retentionTime: peak.retentionTime as number | null, startTime: peak.startTime as number | null,
      endTime: peak.endTime as number | null, peakArea: peak.peakArea as number | null,
      integrationSource: peak.integrationSource as 'instrument' | 'manual_import', integrationEvidenceRef: String(peak.integrationEvidenceRef) })
  }
  if (issues.length) return { document: null, issues }
  return { document: { schemaVersion: 1, id: input.id as string, sampleId: input.sampleId as string,
    methodId: input.methodId as string, sourceKind: input.sourceKind as RawChromatogramImport['sourceKind'],
    sourceReference: input.sourceReference as string, timeUnit: input.timeUnit as 'min' | 's',
    signalUnit: input.signalUnit as 'mAU' | 'AU' | 'counts', peakAreaUnit: input.peakAreaUnit as RawChromatogramImport['peakAreaUnit'],
    maxContinuousGap: input.maxContinuousGap as number | null, segments, peaks }, issues }
}
// 渲染辅助：不做插值、排序、抽稀，也不跨缺口连线。
export function buildSignalSegments(raw: RawChromatogramImport): Array<Array<{ retentionTime: number; signal: number }>> {
  const paths: Array<Array<{ retentionTime: number; signal: number }>> = []
  for (const segment of raw.segments) {
    let current: Array<{ retentionTime: number; signal: number }> = []
    const flush = (): void => {
      if (current.length) paths.push(current)
      current = []
    }
    for (const point of segment.points) {
      if (point.signal === null) {
        flush()
        continue
      }
      if (raw.maxContinuousGap === null) {
        flush()
        paths.push([{ retentionTime: point.retentionTime, signal: point.signal }])
        continue
      }
      if (current.length && point.retentionTime - current.at(-1)!.retentionTime > raw.maxContinuousGap) flush()
      current.push({ retentionTime: point.retentionTime, signal: point.signal })
    }
    flush()
  }
  return paths
}

export function quantifyInjection(peakArea: number | null, calibration: CalibrationRecord | null): ScientificValue {
  const kind = calibration?.sourceKind ?? 'nominal'
  const deps = calibration ? [`calibration:${calibration.id}@${calibration.version}`] : []
  const issues = validateCalibrationForQuantification(calibration)
  if (issues.length) return analysisValue(null, kind, issues.map(i => i.ruleId), deps)
  if (peakArea === null) return analysisValue(null, kind, ['analysis.peak_area_missing'], deps)
  if (!finite(peakArea) || peakArea < 0) return analysisValue(null, kind, ['analysis.invalid_peak_area'], deps, 'invalid')
  const concentration = (peakArea - calibration!.intercept!) / calibration!.slope!
  if (!finite(concentration)) return analysisValue(null, kind, ['analysis.numeric_overflow'], deps, 'invalid')
  if (concentration < 0) return analysisValue(null, kind, ['analysis.negative_backcalculation'], deps, 'invalid')
  const range = calibration!.validRangeMm!
  if (concentration < range[0] || concentration > range[1]) return analysisValue(null, kind, ['analysis.out_of_calibration_range'], deps, 'invalid')
  return analysisValue(concentration, kind, [], deps)
}
export function backCalculateReaction(injectionResult: ScientificValue, processingLedger: ProcessingLedger | null): ScientificValue {
  const deps = [...injectionResult.dependsOn, ...(processingLedger ? [`processing:${processingLedger.id}@${processingLedger.version}`] : [])]
  const invalid = (reason: string, status: ScientificValue['status'] = 'missing') =>
    analysisValue(null, injectionResult.kind, [reason], deps, status)
  if (injectionResult.status !== 'known' || injectionResult.value === null) {
    return invalid('analysis.injection_unavailable', injectionResult.status === 'stale' ? 'stale' : 'missing')
  }
  if (injectionResult.unit !== 'mM' || !finite(injectionResult.value) || injectionResult.value < 0) return invalid('analysis.invalid_injection', 'invalid')
  if (!processingLedger || !processingLedger.complete || processingLedger.approvalStatus !== 'approved' ||
      processingLedger.blockers.some(i => i.severity === 'block') || !processingLedger.dilutionSteps.length) return invalid('analysis.processing_basis_missing')
  if (processingLedger.lossModel === 'unknown' ||
      (processingLedger.lossModel === 'validated_recovery' && !processingLedger.recoverySteps.length) ||
      (processingLedger.lossModel === 'no_loss_operations' && processingLedger.recoverySteps.length)) return invalid('analysis.recovery_basis_missing')
  const kindAllowed = (kind: ScientificValue['kind']): boolean => kind === 'nominal' || kind === injectionResult.kind
  if (!kindAllowed(processingLedger.sourceKind)) return invalid('analysis.processing_provenance')
  let concentration = injectionResult.value
  for (const step of processingLedger.dilutionSteps) {
    if (!kindAllowed(step.factor.kind)) return invalid('analysis.processing_provenance')
    if (!step.evidenceRef.trim() || step.factor.status !== 'known' || step.factor.unit !== 'fold' ||
        step.factor.value === null || !finite(step.factor.value) || step.factor.value <= 0) return invalid('analysis.dilution_basis_missing')
    concentration *= step.factor.value
  }
  for (const step of processingLedger.recoverySteps) {
    const fraction = step.recoveryFraction
    if (!kindAllowed(fraction.kind)) return invalid('analysis.processing_provenance')
    if (!step.evidenceRef.trim() || fraction.status !== 'known' || fraction.unit !== 'fraction' ||
        fraction.value === null || !finite(fraction.value) || fraction.value <= 0 || fraction.value > 1) return invalid('analysis.recovery_basis_missing')
    concentration /= fraction.value
  }
  if (!finite(concentration)) return invalid('analysis.numeric_overflow', 'invalid')
  return analysisValue(concentration,
    injectionResult.kind === 'teaching_fixture' || processingLedger.sourceKind === 'teaching_fixture' ? 'teaching_fixture' : injectionResult.kind, [], deps)
}

export function buildProcessingLedger(state: LabSnapshot, sampleId: string, analyteId: string): ProcessingLedger | null {
  const sample = state.samples.find(s => s.id === sampleId)
  const ledger = state.sampleLedgers.find(l => l.id === sample?.ledgerId)
  if (!sample || !ledger) return null
  const validation = validateSampleForAnalysis(sample, ledger, state.sampleProcessingSteps)
  // 有效的实测进样结果可消除旧的“实际余额未知”阻断，
  // 但不能替代缺失的回收率、路线方案或热历史证据。
  const blockers = validation.issues.filter(i => !['sample.actual_balance_unknown','sample.teaching_only'].includes(i.ruleId))
  const exactR1 = sample.quenchProtocolId === 'r1_standard_methanol' && sample.quenchCompletedAtMs !== null &&
    sample.collectedVolumeUl === 100 && sample.sourceTargetVolumeUl === 100 &&
    sample.nominalDilutionFactor.status === 'known' && sample.nominalDilutionFactor.value === 5 &&
    sample.processingStepIds.length === 0 && sample.parentSampleId === null && ledger.nominalVolumeUl.value === 500 &&
    ledger.cumulativeInputs.length >= 2
  if (!exactR1) blockers.push({ ruleId: 'analysis.processing_loss_unverified', severity: 'block',
    message: '没有完整、已核验的稀释及回收关系；提取、复溶和未知损失不默认100%回收。', suggestedActionId: 'analysis.review_processing' })
  const recoverySteps = sample.processingStepIds.map(id => state.sampleProcessingSteps.find(p => p.id === id))
    .filter(p => p?.type === 'extraction').map(p => ({
      id: p!.id, evidenceRef: '',
      recoveryFraction: { value: p!.parameters.recoveryFraction, unit: 'fraction', status: p!.parameters.recoveryFraction === null ? 'missing' as const : 'known' as const,
        kind: p!.evidenceKind, reasonCodes: ['analysis.recovery_not_validated'], dependsOn: [p!.id], asOfVirtualMs: null },
    }))
  return { id: `processing:${sample.id}`, sampleId, analyteId, version: ledger.revision, complete: exactR1 && blockers.length === 0,
    approvalStatus: exactR1 && blockers.length === 0 ? 'approved' : 'draft', sourceKind: sample.sourceKind,
    dilutionSteps: exactR1 ? [{ id: 'recorded-100-plus-400', factor: structuredClone(sample.nominalDilutionFactor),
      evidenceRef: `ledger:${ledger.id}@${ledger.revision}` }] : [],
    recoverySteps, lossModel: exactR1 ? 'no_loss_operations' : 'unknown', blockers }
}

export function evaluateAnalysisCapabilities(context: AnalysisContext): AnalysisCapabilities {
  const blockers: ValidationIssue[] = []
  const block = (ruleId: string, message: string, suggestedActionId = 'analysis.import_signal'): void => {
    blockers.push({ ruleId, severity: 'block', message, suggestedActionId })
  }
  const { sample, signal, calibration } = context
  const peak = signal?.peaks.find(p => p.id === context.peakId)
  const canShowSignal = !!signal?.segments.some(s => s.points.some(p => p.signal !== null))
  const canShowPeakArea = !!peak && peak.peakArea !== null && finite(peak.peakArea) && peak.peakArea >= 0
  if (!signal) block('analysis.signal_missing', '没有导入样品信号或峰面积。')
  if (!sample || sample.collectedAtMs === null || ['invalid','exhausted','planned'].includes(sample.status)) block('analysis.sample_missing', '缺少有效实际样品编号。', 'analysis.review_processing')
  if (signal && sample && (signal.sampleId !== sample.id || signal.runId !== sample.runId)) block('analysis.sample_mismatch', '原始数据与样品/实验关联不符。')
  if (signal && signal.sampleLedgerRevisionAtImport !== context.currentSampleLedgerRevision) block('analysis.sample_changed_since_signal', '样品前处理版本已经变化，原始信号关联已过期，请重新核对导入。')
  if (signal && !peak) block('analysis.peak_missing', '请选择明确的导入峰；不根据保留时间猜分析物。')
  if (peak && !canShowPeakArea) block('analysis.peak_area_missing', '所选峰面积缺失，不能按0代替。')
  if (peak && !peak.analyteId) block('analysis.analyte_unassigned', '峰尚未明确指认分析物。')
  blockers.push(...validateCalibrationForQuantification(calibration))
  if (signal && calibration) {
    if (signal.methodId !== calibration.methodId || peak?.analyteId !== calibration.analyteId) block('analysis.method_analyte_mismatch', '方法或分析物与标曲不匹配。', 'calibration.configure')
    if (!calibration.peakAreaUnit || signal.peakAreaUnit !== calibration.peakAreaUnit ||
        (calibration.concentrationUnit !== undefined && calibration.concentrationUnit !== 'mM')) block('analysis.unit_mismatch', '峰面积/浓度单位不匹配或未明确。', 'calibration.configure')
    if (analysisChannel(calibration.sourceKind) !== signal.dataChannel) block('analysis.provenance_mismatch', '教学、文献案例和学生实测数据不能混用。', 'calibration.configure')
  }
  const injection = quantifyInjection(peak?.peakArea ?? null, calibration)
  for (const reason of injection.reasonCodes) if (!blockers.some(i => i.ruleId === reason)) block(reason, '反算未通过数据质量检查：' + reason, 'calibration.configure')
  const canQuantifyInjection = !!signal && canShowPeakArea && blockers.length === 0 && injection.status === 'known'
  if (!context.handedOff) blockers.push({ ruleId: 'analysis.handoff_missing', severity: 'warning',
    message: 'HPLC编号交接记录尚未补齐；该流程缺口单独保留，不冒充标曲或前处理证据。', suggestedActionId: 'analysis.review_processing' })
  const processingMatches = !!context.processingLedger && !!sample &&
    context.processingLedger.sampleId === sample.id && context.processingLedger.analyteId === peak?.analyteId
  if (context.processingLedger && !processingMatches) block('analysis.processing_association', '前处理关系与当前样品或分析物不匹配。', 'analysis.review_processing')
  const reaction = canQuantifyInjection && processingMatches ? backCalculateReaction(injection, context.processingLedger) : analysisValue(null, 'nominal')
  if (context.processingLedger) blockers.push(...context.processingLedger.blockers)
  if (reaction.status !== 'known') block('analysis.reaction_basis_missing', '原反应浓度回算缺少完整、有效的前处理关系；这不影响已有的进样液浓度资格。', 'analysis.review_processing')
  block('analysis.yield_basis_missing', '没有经过核验的反应计量及底物/产物依据，原型不计算收率或纯度。', 'analysis.record_gap')
  return { canShowSignal, canShowPeakArea, canQuantifyInjection,
    canBackCalculateReaction: canQuantifyInjection && reaction.status === 'known', canCalculateYield: false, blockers }
}

export function processingDependencyFingerprint(state: LabSnapshot, sampleId: string): string {
  const lineage: unknown[] = []
  let sample = state.samples.find(s => s.id === sampleId)
  const visited = new Set<string>()
  while (sample && !visited.has(sample.id)) {
    visited.add(sample.id)
    const { processingClock: _clock, quantitativeBlockers: _blockers, ...facts } = sample
    lineage.push({ facts, ledger: state.sampleLedgers.find(l => l.id === sample!.ledgerId),
      steps: sample.processingStepIds.map(id => state.sampleProcessingSteps.find(p => p.id === id)) })
    sample = state.samples.find(s => s.id === sample!.parentSampleId)
  }
  return JSON.stringify(lineage)
}
export function latestCalibration(state: LabSnapshot, id: string | null): CalibrationRecord | null {
  return id === null ? null : state.calibrations.filter(c => c.id === id).sort((a, b) => b.version - a.version)[0] ?? null
}
export function latestSignal(state: LabSnapshot, id: string): RawChromatogramRecord | null {
  return state.rawChromatograms.filter(s => s.id === id).sort((a, b) => b.version - a.version)[0] ?? null
}
export function analysisIsFresh(state: LabSnapshot, result: AnalysisResultRecord): boolean {
  const cal = latestCalibration(state, result.calibrationId)
  return result.status === 'current' && latestSignal(state, result.signalId)?.version === result.signalVersion &&
    (cal?.version ?? null) === result.calibrationVersion &&
    state.runs.find(r => r.id === result.runId)?.planVersion === result.planVersion &&
    processingDependencyFingerprint(state, result.sampleId) === result.processingDependencyFingerprint
}
export function refreshAnalysisStaleness(state: LabSnapshot): void {
  for (const result of state.analysisResults) {
    if (analysisIsFresh(state, result)) continue
    if (result.status !== 'stale') result.priorValuesMm = { injection: result.injectionResult.value, reaction: result.reactionResult.value }
    result.status = 'stale'
    for (const value of [result.injectionResult, result.reactionResult]) {
      value.value = null
      value.status = 'stale'
      value.reasonCodes = [...new Set([...value.reasonCodes, 'analysis.dependency_changed'])]
    }
    result.capabilities.canQuantifyInjection = false
    result.capabilities.canBackCalculateReaction = false
    if (!result.capabilities.blockers.some(i => i.ruleId === 'analysis.dependency_changed')) {
      result.capabilities.blockers.push({ ruleId: 'analysis.dependency_changed', severity: 'block',
        message: '依赖版本已变化，请重新计算；旧结果不得用于新报告。', suggestedActionId: 'analysis.recalculate' })
    }
  }
}
export function validateAnalysisForReport(state: LabSnapshot, result: AnalysisResultRecord): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!analysisIsFresh(state, result) || result.injectionResult.status !== 'known') issues.push({
    ruleId: 'report.analysis_stale_or_missing', severity: 'block', message: '结果已过期或缺失，不能用于新报告。', suggestedActionId: 'analysis.recalculate' })
  const signal = latestSignal(state, result.signalId)
  const calibration = latestCalibration(state, result.calibrationId)
  const sample = state.samples.find(s => s.id === result.sampleId)
  if (result.dataChannel !== 'student_measurement' || signal?.sourceKind !== 'observation' ||
      calibration?.sourceKind !== 'observation' || calibration?.approvalStatus !== 'approved' ||
      result.injectionResult.kind !== 'observation' || sample?.sourceKind === 'teaching_fixture' ||
      state.runs.find(r => r.id === result.runId)?.dataKind !== 'nominal') issues.push({
    ruleId: 'report.non_student_data', severity: 'block', message: '文献案例和教学数据不属于学生实测结果。', suggestedActionId: 'analysis.import_signal' })
  return issues
}
