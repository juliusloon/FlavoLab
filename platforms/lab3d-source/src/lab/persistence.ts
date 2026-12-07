import { getTeachingPlan, validateTeachingPlan } from './teachingPlan.ts'
import { contextMatches } from './guards.ts'
import type { DeepReadonly, LabSnapshot, PersistedLabState, RestoreResult, ValidationIssue, WorkbenchContext, ContainerLedger } from './types.ts'
import { checkSnapshot, isRecord, validateJsonTree } from './persistenceSchema.ts'
import { decodeLabAction } from './actionCodec.ts'
import { validateTimeline } from './timeline.ts'
import { refreshSampleBlockers } from './sampleStore.ts'
import { validateSampleForAnalysis } from './samples.ts'
import { fitLinearCalibration, validateCalibrationForQuantification } from './calibration.ts'
import { analysisChannel, validateRawChromatogramImport, refreshAnalysisStaleness, latestCalibration, latestSignal,
  quantifyInjection, backCalculateReaction, evaluateAnalysisCapabilities, buildProcessingLedger } from './analysis.ts'

export const PERSISTENCE_SCHEMA_VERSION = 1
export const LAB_STORAGE_KEY = 'flavoglycolab.state.v1'
const close = (a: number | null, b: number | null): boolean => a === b || (a !== null && b !== null && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)))
const failure = (message: string): ValidationIssue => ({ ruleId: 'persistence.invalid_state', severity: 'block', message })
function invariants(s: LabSnapshot): string[] {
  const errors: string[] = []
  const require = (condition: unknown, message: string): void => { if (!condition && errors.length < 30) errors.push(message) }
  const unique = (ids: string[], label: string): void => require(new Set(ids).size === ids.length, label + '编号重复')
  for (const [label, items] of Object.entries({ runs: s.runs, groups: s.groups, containers: s.containers, samples: s.samples,
    sampleLedgers: s.sampleLedgers, sampleProcessingSteps: s.sampleProcessingSteps, analysisHandoffs: s.analysisHandoffs,
    timelineEvents: s.timelineEvents, timelineOperations: s.timelineOperations, reagentLots: s.reagentLots, analysisResults: s.analysisResults,
    analysisEvidenceGaps: s.analysisEvidenceGaps })) unique(items.map(i => i.id), label)
  unique(s.clocks.map(c => c.runId), 'clock')
  unique([...s.containers, ...s.sampleLedgers].map(c => c.id), 'ledger')
  unique(s.calibrations.map(c => c.id + '@' + c.version), 'calibration version')
  unique(s.rawChromatograms.map(c => c.id + '@' + c.version), 'signal version')
  const runs = new Map(s.runs.map(r => [r.id, r]))
  const groups = new Map(s.groups.map(g => [g.id, g]))
  const containers = new Map(s.containers.map(c => [c.id, c]))
  const samples = new Map(s.samples.map(p => [p.id, p]))
  const history = new Map(s.operationHistory.map(o => [o.action.id, o]))
  unique(s.operationHistory.map(o => o.action.id), 'operation')
  for (const run of s.runs) {
    require(Number.isFinite(Date.parse(run.createdAt)), '实验创建日期无效')
    unique(run.groupIds, 'run.groupIds')
    require(run.groupIds.length === 2 && run.groupIds.every(id => groups.get(id)?.runId === run.id), '组别与实验关联不符')
    const own = s.groups.filter(g => g.runId === run.id)
    require(own.length === 2 && own.some(g => g.kind === 'complete') &&
      own.some(g => g.kind === (run.routeMode.startsWith('R3_') ? 'no_cells' : 'no_enzyme')), '完整组或合法对照缺失')
    const clock = s.clocks.find(c => c.runId === run.id)
    require(!!clock, '缺少实验时钟')
    if (clock) {
      require(clock.speedMultiplier <= 1000000, '时钟倍率超限')
      require((run.phase === 'running') || !['running', 'waiting_action'].includes(clock.status), '非运行实验的时钟不能运行')
      require(!['finished', 'aborted'].includes(run.phase) || clock.status === 'finished', '终态时钟状态无效')
      errors.push(...validateTimeline(clock, s.timelineEvents.filter(e => e.runId === run.id)).map(i => i.message))
    }
    const ops = s.operationHistory.filter(o => o.action.runId === run.id)
    require(ops.length === run.revision && ops.every((o, i) => o.result.resultingRevision === i + 1 &&
      o.action.expectedRevision === i && o.planVersion <= run.planVersion), '业务版本与成功操作回执不一致')
    require(ops[0]?.action.type === 'run.create', '实验缺少创建回执')
    if (ops[0]) require((ops[0].action.payload as Record<string, unknown>).routeMode === run.routeMode, '创建回执与路线不符')
  }
  for (const run of s.runs) {
    const current = getTeachingPlan(s, run.id)
    if (current) {
      const operation = s.operationHistory.find(o => o.action.id === current.operationId)!
      require(operation.planVersion === current.plan.planVersion, '教学计划版本与成功操作不一致')
      errors.push(...validateTeachingPlan(s, run, current.plan, s.timelineEvents.filter(e => e.runId === run.id)).map(i => i.message))
    }
  }
  for (const group of s.groups) require(runs.get(group.runId)?.groupIds.includes(group.id), '孤立实验组')
  for (const clock of s.clocks) require(runs.has(clock.runId), '孤立时钟')
  for (const op of s.operationHistory) {
    const decoded = decodeLabAction(op.action)
    require(!!decoded && JSON.stringify(decoded) === JSON.stringify(op.action), '操作回执内容不合法或未规范化')
    require(runs.has(op.action.runId) && !op.result.issues.some(i => i.severity === 'block'), '非法成功回执')
  }
  function ledger(c: ContainerLedger, main: boolean): void {
    require(runs.has(c.runId) && groups.get(c.groupId)?.runId === c.runId, '账本实验/组别不符')
    require(c.targetVolumeUl <= c.maxWorkingVolumeUl && c.maxWorkingVolumeUl <= c.capacityUl, '容器/工作/目标体积关系无效')
    const vol = c.nominalVolumeUl
    require(vol.unit === 'μL' && (vol.value === null || vol.value >= 0 && vol.value <= c.maxWorkingVolumeUl + 1e-8), '容器现有体积无效')
    const all = [vol, ...Object.values(c.soluteAmountsNmol), ...Object.values(c.solventVolumesUl), ...Object.values(c.enzymeActivitiesMu)]
    require(all.every(v => v.status !== 'known' || v.value !== null), '已知ScientificValue不能为null')
    require(all.every(v => v.value === null || v.value >= 0), '余额不能为负数')
    for (const [map, unit] of [[c.soluteAmountsNmol, 'nmol'], [c.solventVolumesUl, 'μL'], [c.enzymeActivitiesMu, 'mU']] as const) {
      require(Object.values(map).every(v => v.unit === unit), '账本物理单位不符')
    }
    unique(c.transfers.map(t => t.id), 'transfer')
    require(JSON.stringify(c.cumulativeInputs) === JSON.stringify(c.transfers.filter(t => t.direction === 'input').map(t => t.id)) &&
      JSON.stringify(c.cumulativeOutputs) === JSON.stringify(c.transfers.filter(t => t.direction === 'output').map(t => t.id)), '累计转移索引与明细不符')
    if (main) {
      const policy = s.ledgerPolicies[c.id]
      require(!!policy && policy.minTransferUl <= policy.maxTransferUl, '缺少有效移液策略')
      const expected = c.transfers.reduce((n, t) => n + (t.direction === 'input' ? t.volumeUl : -t.volumeUl), 0)
      require(close(vol.value, expected), '主容器体积与转移记录不符')
    }
    // 这些累计值是名义转移算术，不是推断的反应产率。
    for (const [amounts, field] of [[c.cumulativeSoluteInputsNmol, 'soluteAmountsNmol'],
      [c.cumulativeEnzymeInputsMu, 'enzymeActivitiesMu']] as const) {
      const input = c.transfers.filter(t => t.direction === 'input')
      const keys = new Set(input.flatMap(t => Object.keys(t[field])))
      require(keys.size === Object.keys(amounts).length, '累计投料物种索引与明细不符')
      for (const key of keys) {
        const entries = input.flatMap(t => t[field][key] ? [t[field][key]] : [])
        const expected = entries.some(v => v.value === null || v.status !== 'known') ? null : entries.reduce((n, v) => n + v.value!, 0)
        require(!!amounts[key] && close(amounts[key].value, expected), '累计投料与转移物质的量不一致')
      }
    }
    if (c.compositionStatus === 'reaction_unknown') require(Object.values(c.soluteAmountsNmol).every(v => v.value === null), '反应中实际物质余额缺少依据却被标为已知')
  }
  for (const c of s.containers) ledger(c, true)
  for (const c of s.sampleLedgers) ledger(c, false)
  for (const key of Object.keys(s.ledgerPolicies)) require(containers.has(key), '孤立容器量程')
  for (const lot of s.reagentLots) {
    for (const entries of [lot.solutes.map(x => x.substanceId), lot.solvents.map(x => x.solventId), lot.activities.map(x => x.enzymeId)]) unique(entries, 'lot component')
    require(lot.solvents.every(x => x.volumeFraction === null || x.volumeFraction <= 1), '溶剂体积分数超界')
    require(lot.solvents.reduce((n, x) => n + (x.volumeFraction ?? 0), 0) <= 1 + 1e-10, '溶剂体积分数之和超界')
  }
  const claimed = new Set<string>()
  for (const event of s.timelineEvents) {
    const run = runs.get(event.runId)
    const clock = s.clocks.find(c => c.runId === event.runId)
    require(!!run && !!clock, '孤立时间轴事件')
    require(event.type === 'endpoint' ? event.targetId === run?.id : containers.get(event.targetId)?.runId === run?.id, '事件目标不属于实验')
    if (['feed', 'enzyme_feed'].includes(event.type)) require(s.reagentLots.some(l => l.id === event.actionSpecification.lotId), '事件试剂批次缺失')
    if (event.status === 'completed') {
      const op = s.timelineOperations.find(o => o.id === event.executionOperationId)
      require(!!op && !claimed.has(op.id), '完成事件必须有独立成功操作')
      if (op) {
        claimed.add(op.id)
        require(op.type === event.type && op.runId === event.runId && op.targetId === event.targetId &&
          op.planVersion === clock?.planVersion && op.executedAtMs === event.actualExecutedAtMs &&
          op.executedAtMs >= event.dueAtMs && op.executedAtMs <= (clock?.virtualElapsedMs ?? -1) &&
          event.delayMs === op.executedAtMs - event.dueAtMs, '完成事件回执不匹配')
        require(history.get(op.id)?.action.type === 'timeline.execute' &&
          (history.get(op.id)?.action.payload as Record<string, unknown>).eventId === event.id, '完成事件缺少对应Store事务')
      }
    } else require(event.executionOperationId === null && event.actualExecutedAtMs === null, '未完成事件不能冒充已有业务操作')
    if (['due', 'in_progress'].includes(event.status)) require(event.dueAtMs <= (clock?.virtualElapsedMs ?? -1), '未到时点的事件不能标到期')
  }
  for (const op of s.timelineOperations) require(claimed.has(op.id), '孤立事件成功回执')
  for (const sample of s.samples) {
    const run = runs.get(sample.runId)
    const source = containers.get(sample.sourceContainerId)
    require(run?.routeMode === sample.routeMode && source?.runId === sample.runId && source?.groupId === sample.groupId, '样品来源关联不符')
    require(contextMatches(sample.sourceKind, run), '样品数据类型与实验不符')
    require(sample.processingClock.speedMultiplier <= 1000000, '样品倍率超限')
    if (sample.parentSampleId) {
      const parent = samples.get(sample.parentSampleId)
      require(parent?.runId === sample.runId && parent?.groupId === sample.groupId && parent?.collectedAtMs === sample.collectedAtMs, '子样品来源不符')
      const visited = new Set<string>([sample.id])
      let p = parent
      while (p) {
        if (visited.has(p.id)) {
          require(false, '样品谱系存在循环')
          break
        }
        visited.add(p.id)
        p = samples.get(p.parentSampleId ?? '')
      }
    }
    const ownLedger = s.sampleLedgers.find(l => l.id === sample.ledgerId)
    if (sample.collectedAtMs !== null) {
      require(!!ownLedger && ownLedger.runId === sample.runId && ownLedger.groupId === sample.groupId, '实际样品账本缺失或关联不符')
      require(history.has(sample.collectionOperationId ?? ''), '实际样品缺少成功取样操作')
      require(close(sample.volumeUl.value, ownLedger?.nominalVolumeUl.value ?? null), '样品体积与账本不一致')
    } else require(!ownLedger && ['planned', 'invalid'].includes(sample.status), '未取样记录不能有实际样品账本')
    for (const id of sample.processingStepIds) require(s.sampleProcessingSteps.some(p => p.id === id), '样品处理步骤缺失')
    require(sample.quenchStartedAtMs === null || sample.collectedAtMs !== null && sample.quenchStartedAtMs >= sample.collectedAtMs, '终止不能早于取样')
    require(sample.quenchCompletedAtMs === null || sample.quenchStartedAtMs !== null && sample.quenchCompletedAtMs >= sample.quenchStartedAtMs, '终止完成历史无效')
    if (sample.quenchTimer?.durationMs !== null && sample.quenchTimer && sample.quenchTimer.status === 'elapsed') {
      require(sample.processingClock.elapsedMs - sample.quenchTimer.startedAtElapsedMs >= sample.quenchTimer.durationMs, '样品处理时长不足却标记完成')
    }
    if (sample.status === 'ready_for_analysis') require(validateSampleForAnalysis(sample, ownLedger, s.sampleProcessingSteps).flowReady, '样品处理链未完成却标为就绪')
    if (sample.timelineEventId && sample.status !== 'invalid') {
      const e = s.timelineEvents.find(e => e.id === sample.timelineEventId)
      require(e?.type === 'sample' && e.runId === sample.runId && e.targetId === sample.sourceContainerId, '样品事件关联无效')
    }
  }
  for (const c of s.sampleLedgers) require(s.samples.some(p => p.ledgerId === c.id), '孤立样品账本')
  for (const step of s.sampleProcessingSteps) require(samples.has(step.sampleId) && history.has(step.operationId) &&
    (step.parameters.recoveryFraction === null || step.parameters.recoveryFraction <= 1), '处理记录或回收率无效')
  for (const p of s.parallelSources) require(containers.get(p.containerId)?.runId === p.runId &&
    containers.get(p.containerId)?.groupId === p.groupId && history.has(p.preparationOperationId), '平行管关联无效')
  for (const h of s.analysisHandoffs) require(samples.get(h.sampleId)?.ledgerId === h.ledgerId &&
    samples.get(h.sampleId)?.runId === h.runId && samples.get(h.sampleId)?.location === 'hplc', 'HPLC交接关联无效')
  for (const c of s.calibrations) {
    require(runs.has(c.ownerRunId ?? ''), '标曲所属实验缺失')
    const fit = fitLinearCalibration(c.points, c.policy!)
    require(close(c.slope, fit.slope) && close(c.intercept, fit.intercept) && close(c.rSquared, fit.rSquared) &&
      JSON.stringify(c.validRangeMm) === JSON.stringify(fit.validRangeMm), '标曲拟合系数与数据不一致')
    require(c.approvalStatus === 'invalid' ? !fit.valid : fit.valid, '标曲审核状态不符')
    if (c.approvalStatus === 'approved') require(!validateCalibrationForQuantification(c).length, '标曲审核不合格')
  }
  for (const raw of s.rawChromatograms) {
    const { runId, version: _v, dataChannel, sampleLedgerRevisionAtImport: _r, ...document } = raw
    require(!!validateRawChromatogramImport(document).document && samples.get(raw.sampleId)?.runId === runId &&
      analysisChannel(raw.sourceKind) === dataChannel, '信号结构、样品关联或数据来源无效')
  }
  for (const r of s.analysisResults) {
    require(samples.get(r.sampleId)?.runId === r.runId, '计算样品关联无效')
    require(s.rawChromatograms.some(raw => raw.id === r.signalId && raw.version === r.signalVersion && raw.sampleId === r.sampleId), '计算信号依赖缺失')
    const raw = s.rawChromatograms.find(raw => raw.id === r.signalId && raw.version === r.signalVersion)
    require(raw?.methodId === r.methodId && raw.dataChannel === r.dataChannel && raw.peaks.some(p => p.id === r.peakId && p.analyteId === r.analyteId),
      '计算方法、数据来源或峰身份不符')
    for (const v of [r.injectionResult, r.reactionResult]) require(v.unit === 'mM' && v.kind === raw?.sourceKind &&
      (v.value === null || v.status === 'known'), '浓度结果单位、来源或状态不符')
    require(r.calibrationId === null ? r.calibrationVersion === null : s.calibrations.some(c => c.id === r.calibrationId && c.version === r.calibrationVersion), '计算标曲依赖缺失')
  }
  for (const gap of s.analysisEvidenceGaps) require(runs.has(gap.runId) && (gap.sampleId === null || samples.get(gap.sampleId)?.runId === gap.runId), '证据缺口关联无效')
  return errors.slice(0, 30)
}
export function validateLabSnapshot(input: unknown): { snapshot: LabSnapshot | null; issues: ValidationIssue[] } {
  const errors = validateJsonTree(input)
  if (!errors.length) checkSnapshot(input, 'snapshot', errors)
  if (errors.length) return { snapshot: null, issues: errors.slice(0, 30).map(failure) }
  const state = structuredClone(input) as LabSnapshot
  const invalid = invariants(state)
  if (invalid.length) return { snapshot: null, issues: invalid.map(failure) }
  // 派生资格一律重算；存档里的布尔值不授予任何权限。
  for (const run of state.runs) refreshSampleBlockers(state, run.id)
  refreshAnalysisStaleness(state)
  for (const result of state.analysisResults) {
    if (result.status === 'stale') continue
    const signal = latestSignal(state, result.signalId)
    const calibration = latestCalibration(state, result.calibrationId)
    const sample = state.samples.find(s => s.id === result.sampleId) ?? null
    const processing = buildProcessingLedger(state, result.sampleId, result.analyteId ?? '')
    const caps = evaluateAnalysisCapabilities({ sample, signal, peakId: result.peakId, calibration, processingLedger: processing,
      handedOff: state.analysisHandoffs.some(h => h.sampleId === result.sampleId),
      currentSampleLedgerRevision: state.sampleLedgers.find(l => l.id === sample?.ledgerId)?.revision ?? null })
    const peak = signal?.peaks.find(p => p.id === result.peakId)
    const injection = quantifyInjection(peak?.peakArea ?? null, calibration)
    const reaction = caps.canBackCalculateReaction ? backCalculateReaction(injection, processing) : null
    if (!close(result.injectionResult.value, caps.canQuantifyInjection ? injection.value : null) ||
      !close(result.reactionResult.value, reaction?.value ?? null)) return { snapshot: null, issues: [failure('保存的浓度与原始依赖重新计算不一致')] }
    result.capabilities = caps
  }
  for (const handoff of state.analysisHandoffs) {
    const sample = state.samples.find(s => s.id === handoff.sampleId)!
    const qualification = validateSampleForAnalysis(sample, state.sampleLedgers.find(l => l.id === sample.ledgerId), state.sampleProcessingSteps)
    handoff.quantitativeEligible = qualification.quantitativeEligible
    handoff.quantitativeBlockers = qualification.issues
  }
  return { snapshot: state, issues: [] }
}
export function serializeLabState(snapshot: DeepReadonly<LabSnapshot>, context: WorkbenchContext | null = null): PersistedLabState {
  const checked = validateLabSnapshot(snapshot)
  if (!checked.snapshot) throw new TypeError(checked.issues.map(i => i.message).join('; '))
  if (context && !checked.snapshot.groups.some(g => g.id === context.groupId && g.runId === context.runId)) throw new TypeError('保存的页面上下文不属于实验')
  return { schemaVersion: PERSISTENCE_SCHEMA_VERSION, savedAt: new Date().toISOString(),
    payload: { snapshot: checked.snapshot, context: context ? { ...context } : null } }
}
export function restoreLabState(value: unknown): RestoreResult {
  const rejected = (message: string): RestoreResult => ({ accepted: false, snapshot: null, context: null, issues: [failure(message)] })
  try {
    const invalid = validateJsonTree(value)
    if (invalid.length) return rejected(invalid[0])
    if (!isRecord(value) || value.schemaVersion !== PERSISTENCE_SCHEMA_VERSION ||
      Object.keys(value).some(k => !['schemaVersion', 'savedAt', 'payload'].includes(k)) ||
      typeof value.savedAt !== 'string' || !Number.isFinite(Date.parse(value.savedAt)) || !isRecord(value.payload) ||
      Object.keys(value.payload).some(k => !['snapshot', 'context'].includes(k))) return rejected('不支持的保存格式或schemaVersion，未载入任何部分')
    const checked = validateLabSnapshot(value.payload.snapshot)
    if (!checked.snapshot) return { accepted: false, snapshot: null, context: null, issues: checked.issues }
    const snapshot = checked.snapshot
    const view = value.payload.context
    let context: WorkbenchContext | null = null
    if (view !== null) {
      if (!isRecord(view) || Object.keys(view).some(k => !['runId', 'groupId'].includes(k)) || typeof view.runId !== 'string' ||
        typeof view.groupId !== 'string' || !snapshot.groups.some(g => g.id === view.groupId && g.runId === view.runId)) return rejected('保存的页面上下文与实验关联不符')
      context = { runId: view.runId, groupId: view.groupId }
    }
    for (const clock of snapshot.clocks) {
      const run = snapshot.runs.find(r => r.id === clock.runId)!
      if (run.phase === 'running' && !['finished'].includes(clock.status)) {
        clock.status = 'paused'
        clock.pauseReason = '从本地记录恢复，等待手动继续；离线时间不补算'
      }
    }
    for (const sample of snapshot.samples) if (sample.processingClock.status === 'running' || sample.processingClock.status === 'paused') {
      sample.processingClock.status = 'paused'
      sample.processingClock.pauseReason = '从本地记录恢复，样品处理等待手动继续；离线时间不补算'
    }
    return { accepted: true, snapshot, context, issues: [{ ruleId: 'persistence.restored_paused', severity: 'info',
      message: '已恢复实验记录；主时钟和样品时钟保持暂停，离线时间未补算，已完成事件不会重新执行。' }] }
  } catch { return rejected('保存记录解析失败，未载入任何部分') }
}
