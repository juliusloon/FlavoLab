import { assessWorkflow, assessAnalysis } from '../teaching/assessment.ts'
import { getTeachingPlan, requiredGroupIds } from './teachingPlan.ts'
import type { DeepReadonly, LabSnapshot, RunSummary, EvidenceKind, ValidationIssue } from './types.ts'
import { calculateLedgerReadouts } from './ledger.ts'
import { validateSampleForAnalysis } from './samples.ts'
import { refreshAnalysisStaleness, validateAnalysisForReport, evaluateAnalysisCapabilities } from './analysis.ts'
import { validateStart } from './stateMachine.ts'

export function createRunSummary(snapshot: DeepReadonly<LabSnapshot>, runId: string): RunSummary {
  const s = structuredClone(snapshot) as LabSnapshot
  const run = s.runs.find(r => r.id === runId)
  if (!run) throw new TypeError('导出实验不存在')
  refreshAnalysisStaleness(s)
  const samples = s.samples.filter(p => p.runId === runId)
  const own = s.containers.filter(c => c.runId === runId)
  const ledgers = [...own, ...s.sampleLedgers.filter(c => c.runId === runId)]
  const signals = s.rawChromatograms.filter(r => r.runId === runId)
  const calculations = s.analysisResults.filter(r => r.runId === runId)
    .map(record => ({ record, reportIssues: validateAnalysisForReport(s, record) }))
  const calibrationIds = new Set(calculations.map(c => c.record.calibrationId).filter(id => id !== null))
  const calibrations = s.calibrations.filter(c => c.ownerRunId === runId || calibrationIds.has(c.id))
  const events = s.timelineEvents.filter(e => e.runId === runId)
  const dataSources: Record<EvidenceKind, string[]> = {
    nominal: [], literature: [], teaching_fixture: [], observation: [], prediction: [],
  }
  const add = (kind: EvidenceKind, id: string): void => { if (!dataSources[kind].includes(id)) dataSources[kind].push(id) }
  add(run.dataKind, run.id)
  for (const c of ledgers) {
    for (const v of [c.nominalVolumeUl, ...Object.values(c.soluteAmountsNmol), ...Object.values(c.cumulativeSoluteInputsNmol)]) add(v.kind, c.id)
    for (const t of c.transfers) {
      const lot = s.reagentLots.find(l => l.id === t.lotId)
      if (lot) add(lot.sourceKind, lot.id)
    }
  }
  for (const sample of samples) add(sample.sourceKind, sample.id)
  for (const raw of signals) add(raw.sourceKind, raw.id + '@' + raw.version)
  for (const cal of calibrations) add(cal.sourceKind, cal.id + '@' + cal.version)
  for (const event of events) add(event.sourceKind, event.id)
  const sampleLineage = samples.map(record => ({
    record, ledger: s.sampleLedgers.find(c => c.id === record.ledgerId) ?? null,
    inheritedProcessingStepIds: record.processingStepIds.filter(id => s.sampleProcessingSteps.find(p => p.id === id)?.sampleId !== record.id),
    qualification: validateSampleForAnalysis(record, s.sampleLedgers.find(c => c.id === record.ledgerId), s.sampleProcessingSteps),
  }))
  const issues: ValidationIssue[] = [
    ...(['draft', 'assembling', 'configuring', 'ready'].includes(run.phase) ? validateStart(run, s.groups, requiredGroupIds(s, run)) : []),
    ...sampleLineage.flatMap(p => p.qualification.issues),
    ...calculations.flatMap(c => [...c.record.capabilities.blockers, ...c.reportIssues]),
    ...s.operationHistory.filter(o => o.action.runId === runId).flatMap(o => o.result.issues),
  ]
  if (!calculations.length) {
    issues.push(...evaluateAnalysisCapabilities({ sample: samples.at(-1) ?? null, signal: null,
      peakId: null, calibration: calibrations.at(-1) ?? null, processingLedger: null, handedOff: false, currentSampleLedgerRevision: null }).blockers)
  }
  const distinct = [...new Map(issues.map(i => [i.ruleId + '|' + (i.targetId ?? ''), i])).values()]
  return {
    teachingProgress: { plan: getTeachingPlan(s, runId)?.plan ?? null,
      groups: run.groupIds.map(groupId => ({ groupId, steps: assessWorkflow(s, { runId, groupId }) })), analyses: assessAnalysis(s, runId) },
    schemaVersion: 1, exportedAt: new Date().toISOString(), identity: run, groups: s.groups.filter(g => g.runId === runId),
    operations: s.operationHistory.filter(o => o.action.runId === runId),
    cumulativeInputs: own.map(c => ({ containerId: c.id, groupId: c.groupId, transfers: c.transfers,
      solutesNmol: c.cumulativeSoluteInputsNmol, enzymesMu: c.cumulativeEnzymeInputsMu, currentReadouts: calculateLedgerReadouts(c) })),
    clock: s.clocks.find(c => c.runId === runId) ?? null, events, eventOperations: s.timelineOperations.filter(o => o.runId === runId),
    sampleLineage, processingSteps: s.sampleProcessingSteps.filter(p => samples.some(sample => sample.processingStepIds.includes(p.id))),
    handoffs: s.analysisHandoffs.filter(h => h.runId === runId), dataSources, signals, calibrations, calculations, issues: distinct,
    evidenceGaps: s.analysisEvidenceGaps.filter(g => g.runId === runId),
    deviations: [
      ...events.filter(e => ['skipped', 'missed'].includes(e.status) || (e.delayMs ?? 0) > 0).map(e => ({
        targetId: e.id, kind: e.status, plannedAtMs: e.dueAtMs, actualAtMs: e.actualExecutedAtMs, delayMs: e.delayMs,
        reason: e.skipReason ?? '实际执行晚于计划时点',
      })),
      ...samples.filter(p => p.collectedAtMs !== null && p.plannedAtMs !== null && p.collectedAtMs !== p.plannedAtMs).map(p => ({
        targetId: p.id, kind: 'sample_timing', plannedAtMs: p.plannedAtMs, actualAtMs: p.collectedAtMs,
        delayMs: p.collectedAtMs! - p.plannedAtMs!, reason: '取样使用程序实际时点，未回写为计划时点',
      })),
      ...samples.filter(p => (p.quenchDelayMs ?? 0) > 0).map(p => ({
        targetId: p.id, kind: 'quench_delay', plannedAtMs: p.collectedAtMs, actualAtMs: p.quenchStartedAtMs,
        delayMs: p.quenchDelayMs, reason: '取样不等于终止，保留实际终止延迟',
      })),
    ],
    limitations: [
      '这是实验记录摘要；名义配制、文献、教学、预测与观测数据按来源分别列出。',
      '教学母液和教师事件不代表论文配方或已确认可配制；流程计时不代表实测温度曲线。',
      '没有信号、已审核标曲或完整前处理依据时保留null和资格阻断，不生成浓度、实际产量、纯度、收率或动力学曲线。',
      '本地JSON可供记录和复核，不是数据来源真实性的认证，也不自动授予定量资格。',
    ],
  }
}
