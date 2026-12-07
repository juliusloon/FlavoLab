import type { DeepReadonly, LabSnapshot, LabActionObservation, ValidationIssue } from '../lab/types.ts'
import { validateStart } from '../lab/stateMachine.ts'
import { calculateLedgerReadouts } from '../lab/ledger.ts'
import { latestCalibration, latestSignal, evaluateAnalysisCapabilities, buildProcessingLedger } from '../lab/analysis.ts'
import { validateCalibrationForQuantification } from '../lab/calibration.ts'
import { nextDueEvent } from '../lab/timeline.ts'
import { isEditingPhase } from '../lab/guards.ts'
import type { AdvisorContext } from './types.ts'

export const eventTypeLabels = { feed: '补料', enzyme_feed: '补酶', sample: '取样', endpoint: '终点' }

const ruleText: Record<string, string> = {
  'calibration.missing': '缺少标准曲线，不能生成浓度。',
  'calibration.not_approved': '标准曲线尚未审核通过。',
  'analysis.signal_missing': '缺少原始信号或明确的峰面积。',
  'analysis.peak_area_missing': '峰面积未知，不能用零代替。',
  'analysis.reaction_basis_missing': '原反应回算缺少完整前处理关系。',
  'analysis.processing_loss_unverified': '提取、复溶或损失没有有效回收依据。',
  'analysis.yield_basis_missing': '缺少经过核验的收率依据。',
  'analysis.dependency_changed': '依赖版本变化，旧结果待重新计算。',
  'analysis.method_analyte_mismatch': '方法或分析物与标曲不匹配。',
  'analysis.unit_mismatch': '峰面积或浓度单位不匹配。',
  'analysis.provenance_mismatch': '教学、案例和实测数据来源不匹配。',
  'analysis.out_of_calibration_range': '反算超出标曲范围，不能外推。',
  'analysis.negative_backcalculation': '反算异常为负，需要检查积分和标曲。',
  'dmso.budget_exceeded': '拟加入DMSO超出最终方案预算。',
  'dmso.budget_unverifiable': '溶剂组成未知，不能确认DMSO预算。',
  'lot.insufficient_stock': '登记的试剂库存不足。',
  'container.capacity_exceeded': '拟加样超过容器容量。',
  'container.working_volume_exceeded': '拟加样超过工作体积上限。',
  'transfer.out_of_range': '移液体积超出登记量程。',
  'phase.invalid_transition': '状态跳转不合法，需按阶段完成前提。',
  'ledger.phase_locked': '当前阶段不允许装配加液。',
  'revision.conflict': '实验版本已变化，应刷新当前状态。',
  'start.container_missing': '当前组尚未记录容器就绪。',
  'start.substrate_missing': '当前组尚未记录底物加入。',
  'start.conditions_missing': '当前组尚未记录实验条件。',
  'start.active_component_missing': '完整组尚未记录所需的活性组分。',
  'start.control_contains_enzyme': '无酶对照不能含酶。',
  'start.control_contains_cells': '无细胞对照不能含细胞。',
  'sample.quench_too_early': '样品独立终止计时尚未达到规定时长。',
  'sample.flow_incomplete': '终止或规定的前处理链尚未完成。',
  'sample.processing_order': '前处理步骤与规定顺序不符。',
  'sample.protocol_missing': '该路线的稳定化或前处理参数缺失。',
  'withdrawal.insufficient_volume': '拟取样体积超过源容器名义体积。',
}
export function advisorRuleText(id: string): string {
  return ruleText[id] ?? '当前业务校验未通过，请查看对应规则的修复入口。'
}
export function isEvidenceGapRule(id: string): boolean {
  return /missing|unverified|unobserved|unknown|unverifiable|not_approved|dependency_changed/.test(id)
}
export function routeFocusTarget(routeMode: string): string {
  if (routeMode.startsWith('R1_')) return 'R1_standard_tube'
  if (routeMode === 'R2_hydrolysis') return 'R2_10ml_tube'
  if (routeMode === 'R3_shake_flask') return 'R3_flask'
  return 'R3_fermenter_group'
}
function safeRule(issue: ValidationIssue): ValidationIssue | null {
  if (!/^[a-zA-Z0-9_.-]{1,100}$/.test(issue.ruleId)) return null
  return {
    ruleId: issue.ruleId, severity: issue.severity, message: advisorRuleText(issue.ruleId),
    ...(issue.targetId ? { targetId: issue.targetId.slice(0, 120) } : {}),
  }
}
function freeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child)
    Object.freeze(value)
  }
  return value
}
export function advisorContextKey(context: AdvisorContext): string {
  // 走时不使缓存失效；到期节点、组别、证据版本与允许动作变化才失效，业务版本另行校验。
  return JSON.stringify([
    context.runId, context.runRevision, context.groupRole, context.currentTask,
    context.blockingRules.map(r => r.ruleId), context.allowedNextActions,
    context.evidenceCards.map(e => e.id), context.validatedFacts,
  ])
}
export function buildAdvisorContext(options: {
  snapshot: DeepReadonly<LabSnapshot>
  runId: string
  groupId?: string
  requestId: string
  triggerType: AdvisorContext['triggerType']
  recentActions?: readonly DeepReadonly<LabActionObservation>[]
  blockingIssues?: readonly ValidationIssue[]
  studentQuestion?: string
}): AdvisorContext {
  const state = structuredClone(options.snapshot) as LabSnapshot
  const run = state.runs.find(r => r.id === options.runId)
  if (!run) throw new TypeError('导师上下文实验不存在')
  const group = state.groups.find(g => g.id === options.groupId && g.runId === run.id) ??
    state.groups.find(g => g.runId === run.id)
  const container = state.containers.find(c => c.runId === run.id && c.groupId === group?.id)
  const clock = state.clocks.find(c => c.runId === run.id)
  const samples = state.samples.filter(s => s.runId === run.id && s.groupId === group?.id)
  const sample = samples.at(-1)
  const due = nextDueEvent(state, run.id)
  const recent = (options.recentActions ?? []).filter(a => a.runId === run.id).slice(-8)
  const question = options.studentQuestion?.trim().replace(/\s+/g, ' ').slice(0, 500)
  const analysisTask = /analysis\.|calibration\./.test(recent.at(-1)?.type ?? '') ||
    /标曲|校准|色谱|峰面积|浓度|收率|纯度/.test(question ?? '')
  const signalIds = state.rawChromatograms
    .filter(s => s.runId === run.id && samples.some(p => p.id === s.sampleId)).map(s => s.id)
  const signal = latestSignal(state, signalIds.at(-1) ?? '')
  const analysis = state.analysisResults.filter(r => r.runId === run.id && samples.some(s => s.id === r.sampleId)).at(-1)
  const relevantCal = analysis?.calibrationId ? latestCalibration(state, analysis.calibrationId) :
    state.calibrations.filter(c => (c.sourceKind === 'teaching_fixture') === (run.dataKind === 'teaching_fixture') &&
      (!signal || c.methodId === signal.methodId)).sort((a, b) => b.version - a.version)[0] ?? null
  const peak = signal?.peaks.find(p => p.id === analysis?.peakId) ?? signal?.peaks[0]
  const signalSample = state.samples.find(s => s.id === signal?.sampleId) ?? null
  const sampleLedger = state.sampleLedgers.find(l => l.id === signalSample?.ledgerId)
  const caps = evaluateAnalysisCapabilities({
    sample: signalSample, signal, peakId: peak?.id ?? null, calibration: relevantCal,
    processingLedger: signalSample ? buildProcessingLedger(state, signalSample.id, peak?.analyteId ?? '') : null,
    handedOff: state.analysisHandoffs.some(h => h.sampleId === signalSample?.id),
    currentSampleLedgerRevision: sampleLedger?.revision ?? null,
  })
  const entities = new Set([
    run.id, group?.id, container?.id, ...samples.map(s => s.id), ...samples.map(s => s.ledgerId),
  ].filter(Boolean))
  const ownIssue = (issue: ValidationIssue): boolean => !issue.targetId || entities.has(issue.targetId)
  const sourceIssues = [
    ...(options.blockingIssues ?? []).filter(ownIssue),
    ...(analysisTask ? caps.blockers : validateStart(run, state.groups).filter(ownIssue)),
    ...(analysisTask ? validateCalibrationForQuantification(relevantCal) : []),
    ...(analysisTask && analysis?.status === 'stale'
      ? [{ ruleId: 'analysis.dependency_changed', severity: 'block' as const, message: '' }] : []),
  ]
  const rules = new Map<string, ValidationIssue>()
  for (const issue of sourceIssues.filter(i => i.severity === 'block')) {
    if (group?.kind !== 'complete' && issue.ruleId === 'start.active_component_missing') continue
    const cleaned = safeRule(issue)
    if (cleaned) rules.set(cleaned.ruleId, cleaned)
  }
  const blockingRules = [...rules.values()].sort((a, b) =>
    Number(b.ruleId === 'calibration.missing') - Number(a.ruleId === 'calibration.missing')).slice(0, 12)
  const routeTarget = routeFocusTarget(run.routeMode)
  const allowedNextActions: AdvisorContext['allowedNextActions'] = [
    { id: 'workbench.prepare', label: '查看当前组装配条件' },
    { id: 'timeline.review', label: '查看程序时间轴与待操作卡' },
    { id: 'analysis.calibration', label: '查看或补充校准依据' },
    { id: 'analysis.signal', label: '查看或导入原始信号' },
    { id: 'analysis.evidence_gap', label: '记录课程证据缺口' },
  ]
  if (container && isEditingPhase(run.phase)) {
    allowedNextActions.push({ id: 'workbench.addition', label: '检查加样体积与最终预算' })
  }
  if (samples.length) allowedNextActions.push({ id: 'samples.review', label: '查看样品终止与前处理链' })
  if (signal && peak) allowedNextActions.push({ id: 'analysis.recalculate', label: '查看重新计算入口' })
  const actionFocusTargets: Record<string, string | null> = {
    'workbench.prepare': routeTarget, 'workbench.addition': routeTarget, 'timeline.review': routeTarget,
    'analysis.calibration': 'HPLC_machine', 'analysis.signal': 'HPLC_machine', 'analysis.evidence_gap': 'HPLC_machine',
    'analysis.recalculate': 'HPLC_machine', 'samples.review': 'sample_rack',
  }
  const activeFocus = Object.fromEntries(allowedNextActions.map(a => [a.id, actionFocusTargets[a.id] ?? null]))
  const validatedFacts: Record<string, unknown> = {
    dataKind: run.dataKind, phase: run.phase, planVersion: run.planVersion,
    groupRole: group?.kind ?? 'unassigned', preparation: group?.preparation ?? null,
    ledger: container ? {
      nominalVolumeUl: container.nominalVolumeUl, targetVolumeUl: container.targetVolumeUl,
      capacityUl: container.capacityUl, maxWorkingVolumeUl: container.maxWorkingVolumeUl,
      dmsoBudgetUl: container.dmsoBudgetUl, compositionStatus: container.compositionStatus,
      readouts: calculateLedgerReadouts(container),
    } : null,
    clock: clock ? { status: clock.status, speedMultiplier: clock.speedMultiplier, pausePolicy: clock.pausePolicy } : null,
    dueEvent: due ? { type: due.type, status: due.status, dueAtMs: due.dueAtMs, sourceKind: due.sourceKind } : null,
    sample: sample ? {
      status: sample.status, volumeUl: sample.volumeUl, quenchProtocolId: sample.quenchProtocolId,
      quenchDelayMs: sample.quenchDelayMs, processingStepCount: sample.processingStepIds.length,
      quenchTimer: sample.quenchTimer
        ? { status: sample.quenchTimer.status, durationMs: sample.quenchTimer.durationMs } : null,
    } : null,
    analysis: {
      hasSignal: caps.canShowSignal, hasPeakArea: caps.canShowPeakArea,
      calibrationStatus: relevantCal?.approvalStatus ?? null, calibrationVersion: relevantCal?.version ?? null,
      canQuantifyInjection: caps.canQuantifyInjection, canBackCalculateReaction: caps.canBackCalculateReaction,
      peakArea: peak?.peakArea ?? null, resultStatus: analysis?.status ?? null,
    },
    focusTargetIds: [...new Set(Object.values(activeFocus).filter(v => v !== null))],
    actionFocusTargets: activeFocus,
  }
  let currentTask = '核对样品与分析证据'
  if (run.phase === 'draft') currentTask = '明确当前组的容器、底物与条件'
  else if (isEditingPhase(run.phase)) currentTask = '装配当前实验组并检查物料账本'
  else if (run.phase === 'ready') currentTask = '核对启动前提'
  else if (run.phase === 'running') currentTask = '按程序时间轴运行并保留真实样品记录'
  if (due) {
    currentTask = '处理程序已通知的到期' + eventTypeLabels[due.type] + '事件'
  } else if (analysisTask) {
    currentTask = '分别检查原始信号、标曲与浓度回算资格'
  } else if (recent.at(-1)?.type.startsWith('sample.')) {
    currentTask = '核对取样、终止延迟与前处理证据'
  }
  let groupRoleText = '完整组与对照组按不同启动前提校验。'
  if (group?.kind === 'no_enzyme') groupRoleText = '当前组是合法无酶对照，不能把保持无酶判为漏加酶。'
  else if (group?.kind === 'no_cells') groupRoleText = '当前组是合法无细胞对照，不能把保持无细胞判为漏加细胞。'
  const evidenceCards: AdvisorContext['evidenceCards'] = [
    { id: 'fact:group-role', text: groupRoleText, source: '项目状态机与Store组别记录' },
    { id: 'fact:unknown-values', text: '未知余额和缺失证据保持null，名义投料不等于反应实际余额。', source: '账本及分析模块的数据规则' },
    { id: 'fact:program-timeline', text: '到期通知由程序时间轴产生，等待导师不会暂停或完成业务操作。', source: '时间轴引擎' },
    ...blockingRules.map(rule => ({ id: 'rule:' + rule.ruleId, text: rule.message, source: '业务校验器：' + rule.ruleId })),
  ]
  if (relevantCal) {
    evidenceCards.push({
      id: 'calibration-version:' + relevantCal.version,
      text: '当前标曲审核状态为' + relevantCal.approvalStatus + '，变更后旧结果需重新计算。',
      source: 'Store标曲版本记录（未转发导入资料指令）',
    })
  }
  return freeze({
    requestId: options.requestId, runId: run.id, runRevision: run.revision, triggerType: options.triggerType,
    routeMode: run.routeMode, workflowState: run.phase,
    learningObjective: '基于已验证事实检查实验前提，并区分信号、名义值和定量证据',
    groupRole: group?.kind ?? 'unassigned', currentTask,
    recentActions: recent.map(a => ({
      type: /^[a-z]+\.[a-zA-Z]+$/.test(a.type) ? a.type : 'unknown',
      accepted: a.accepted, resultingRevision: a.resultingRevision,
      ruleIds: a.issues.map(i => i.ruleId).filter(id => /^[\w.-]{1,100}$/.test(id)),
    })),
    validatedFacts, blockingRules,
    missingInformation: blockingRules.filter(r => isEvidenceGapRule(r.ruleId)).map(r => r.message),
    allowedNextActions, evidenceCards, ...(question ? { studentQuestion: question } : {}),
  })
}
