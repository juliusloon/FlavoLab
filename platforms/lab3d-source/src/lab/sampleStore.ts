import type {
  ActionEnvelope, LabAction, LabSnapshot, RunState, SampleAction, SamplePlanInput,
  SampleProcessingParameters, SampleProcessingKind, SampleRecord, ValidationIssue,
} from './types.ts'
import { planSample, collectSample, startQuench, completeQuench, recordProcessingStep, splitSample,
  validateSampleForAnalysis, sampleActualTime, SampleError } from './samples.ts'
import { createContainerLedger, previewAddition, commitAddition, markLedgerMixed, LedgerCommitError } from './ledger.ts'
import { isPlainRecord, contextMatches, isEditingPhase } from './guards.ts'

const numberOrNull = (v: unknown): v is number | null => v === null || typeof v === 'number'
const stringOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string'
export function decodeSampleAction(action: ActionEnvelope): (ActionEnvelope & SampleAction) | null {
  if (!isPlainRecord(action.payload)) return null
  const p = action.payload
  if (['collectedAtMs', 'quenchStartedAtMs', 'quenchCompletedAtMs', 'actualExecutedAtMs', 'atMs', 'processingElapsedMs']
    .some(key => Object.hasOwn(p, key))) return null
  const base = { id: action.id, runId: action.runId, expectedRevision: action.expectedRevision }
  if (action.type === 'sample.quickCollect' && typeof p.sourceContainerId === 'string' &&
      typeof p.volumeUl === 'number' && !Object.hasOwn(p, 'sampleId')) {
    return { ...base, type: 'sample.quickCollect', payload: { sourceContainerId: p.sourceContainerId, volumeUl: p.volumeUl } }
  }
  if (action.type === 'sample.plan' && typeof p.sourceContainerId === 'string' &&
    (p.samplingMode === 'serial' || p.samplingMode === 'parallel') && typeof p.volumeUl === 'number' &&
    typeof p.capacityUl === 'number' && numberOrNull(p.plannedAtMs)) {
    return { ...base, type: action.type, payload: { sourceContainerId: p.sourceContainerId,
      samplingMode: p.samplingMode, volumeUl: p.volumeUl, capacityUl: p.capacityUl, plannedAtMs: p.plannedAtMs } }
  }
  if (action.type === 'sample.parallel' && typeof p.groupId === 'string' && typeof p.lotId === 'string' &&
    typeof p.volumeUl === 'number' && typeof p.capacityUl === 'number') {
    return { ...base, type: action.type, payload: { groupId: p.groupId, lotId: p.lotId, volumeUl: p.volumeUl, capacityUl: p.capacityUl } }
  }
  if (typeof p.sampleId !== 'string') return null
  switch (action.type) {
    case 'sample.collect': case 'sample.completeQuench': case 'sample.ready':
      return { ...base, type: action.type, payload: { sampleId: p.sampleId } }
    case 'sample.handoff':
      return p.confirmReady === undefined || typeof p.confirmReady === 'boolean'
        ? { ...base, type: action.type, payload: { sampleId: p.sampleId, ...(p.confirmReady === undefined ? {} : { confirmReady: p.confirmReady }) } } : null
    case 'sample.startQuench':
      return ['r1_standard_methanol', 'r2_heat', 'unknown'].includes(String(p.protocolId)) &&
        stringOrNull(p.methanolLotId) && numberOrNull(p.methanolVolumeUl)
        ? { ...base, type: action.type, payload: { sampleId: p.sampleId,
          protocolId: p.protocolId as 'r1_standard_methanol' | 'r2_heat' | 'unknown',
          methanolLotId: p.methanolLotId, methanolVolumeUl: p.methanolVolumeUl } } : null
    case 'sample.split':
      return typeof p.volumeUl === 'number'
        ? { ...base, type: action.type, payload: { sampleId: p.sampleId, volumeUl: p.volumeUl } } : null
    case 'sample.control':
      return ['pause', 'resume', 'speed'].includes(String(p.command)) &&
        (p.speed === undefined || typeof p.speed === 'number') && (p.reason === undefined || typeof p.reason === 'string')
        ? { ...base, type: action.type, payload: { sampleId: p.sampleId, command: p.command as 'pause' | 'resume' | 'speed',
          speed: p.speed as number | undefined, reason: p.reason as string | undefined } } : null
    case 'sample.process': {
      const raw = p.parameters
      if (!['extraction', 'freeze_dry', 'methanol_reconstitution', 'filter_0_45um', 'custom_processing'].includes(String(p.stepType)) ||
        !isPlainRecord(raw) || !stringOrNull(raw.solventId) || typeof raw.note !== 'string') return null
      if (![raw.solventVolumeUl, raw.recoveredVolumeUl, raw.recoveryFraction, raw.durationMs, raw.poreSizeUm].every(numberOrNull)) return null
      const parameters: SampleProcessingParameters = {
        solventId: raw.solventId, solventVolumeUl: raw.solventVolumeUl as number | null,
        recoveredVolumeUl: raw.recoveredVolumeUl as number | null, recoveryFraction: raw.recoveryFraction as number | null,
        durationMs: raw.durationMs as number | null, poreSizeUm: raw.poreSizeUm as number | null, note: raw.note,
      }
      return { ...base, type: action.type, payload: { sampleId: p.sampleId,
        stepType: p.stepType as SampleProcessingKind, parameters } }
    }
    default: return null
  }
}
export function isSampleAction(action: LabAction): action is ActionEnvelope & SampleAction {
  return action.type.startsWith('sample.')
}
function requireCondition(condition: boolean, ruleId: string, message: string): void {
  if (!condition) throw new SampleError([{ ruleId, severity: 'block', message }])
}
export function refreshSampleBlockers(state: LabSnapshot, runId: string): void {
  for (const sample of state.samples.filter(s => s.runId === runId)) {
    const historical = sample.quantitativeBlockers.filter(i => i.ruleId === 'sample.plan_replaced')
    sample.quantitativeBlockers = [...validateSampleForAnalysis(sample,
      state.sampleLedgers.find(l => l.id === sample.ledgerId), state.sampleProcessingSteps).issues, ...historical]
  }
}
export function planIntoCandidate(state: LabSnapshot, run: RunState, input: SamplePlanInput, id: string,
  timelineEventId: string | null = null): SampleRecord {
  const source = state.containers.find(c => c.id === input.sourceContainerId && c.runId === run.id)
  requireCondition(!!source, 'sample.source_missing', '源容器不存在或不属于当前实验。')
  requireCondition(!state.samples.some(s => s.id === id), 'sample.id_exists', '样品编号已存在。')
  const parallel = state.parallelSources.some(s => s.containerId === input.sourceContainerId)
  requireCondition((input.samplingMode === 'parallel') === parallel, 'sample.source_role',
    '连续取样必须指向主容器；平行管必须先独立装配登记，不能更改标签冒充平行管。')
  const sample = planSample(input, { id, run, source: source!, timelineEventId })
  state.samples.push(sample)
  refreshSampleBlockers(state, run.id)
  return sample
}
export function collectIntoCandidate(state: LabSnapshot, run: RunState, sampleId: string,
  operationId: string, timelineEventId: string | null = null): SampleRecord {
  const index = state.samples.findIndex(s => s.id === sampleId && s.runId === run.id)
  requireCondition(index >= 0, 'sample.not_found', '样品不存在或不属于当前实验。')
  const sample = state.samples[index]
  requireCondition(run.phase === 'running', 'sample.run_not_running', '实际取样必须来自正在运行的反应。')
  requireCondition(sample.timelineEventId === timelineEventId, 'sample.timeline_operation_required', '时间轴计划样品必须通过对应时间轴操作原子取样。')
  const sourceIndex = state.containers.findIndex(c => c.id === sample.sourceContainerId && c.runId === run.id)
  requireCondition(sourceIndex >= 0, 'sample.source_missing', '源容器不存在。')
  if (sample.samplingMode === 'parallel') requireCondition(!state.samples.some(s =>
    s.id !== sample.id && s.sourceContainerId === sample.sourceContainerId && s.collectedAtMs !== null),
    'sample.parallel_already_used', '独立平行管已经整管取样，不能重复使用。')
  const clock = state.clocks.find(c => c.runId === run.id)!
  const result = collectSample(sample, state.containers[sourceIndex], {
    atVirtualMs: clock.virtualElapsedMs, planVersion: run.planVersion, operationId,
    speedMultiplier: clock.speedMultiplier, policy: state.ledgerPolicies[sample.sourceContainerId],
  })
  state.containers[sourceIndex] = result.source
  state.sampleLedgers.push(result.ledger)
  state.samples[index] = result.sample
  refreshSampleBlockers(state, run.id)
  return result.sample
}

export function applySampleAction(state: LabSnapshot, run: RunState, action: ActionEnvelope & SampleAction): ValidationIssue[] {
  try {
    if (action.type === 'sample.quickCollect') {
      requireCondition(run.dataKind === 'teaching_fixture', 'sample.preset_vial_unconfirmed', '预设样品管仅用于模拟操作；真实实验须先确认器材方案。')
      requireCondition(run.phase === 'running', 'sample.run_not_running', '请先启动反应，再进行取样。')
      const id = `sample:${action.id}`
      planIntoCandidate(state, run, { sourceContainerId: action.payload.sourceContainerId, samplingMode: 'serial', volumeUl: action.payload.volumeUl,
        plannedAtMs: null, capacityUl: Math.max(500, action.payload.volumeUl * 5) }, id)
      collectIntoCandidate(state, run, id, action.id)
    } else if (action.type === 'sample.plan') {
      requireCondition(!['finished', 'aborted'].includes(run.phase), 'sample.plan_locked', '已结束实验不能新建取样计划。')
      planIntoCandidate(state, run, action.payload, `sample:${action.id}`)
    } else if (action.type === 'sample.parallel') {
      requireCondition(isEditingPhase(run.phase), 'sample.parallel_phase', '平行管必须在装配/配置阶段独立准备，不能复制运行中的主容器余额。')
      const p = action.payload
      requireCondition(run.groupIds.includes(p.groupId), 'sample.group_mismatch', '组别不属于当前实验。')
      const lotIndex = state.reagentLots.findIndex(l => l.id === p.lotId)
      const lot = state.reagentLots[lotIndex]
      requireCondition(!!lot && contextMatches(lot.sourceKind, run),
        'sample.lot_mismatch', '独立平行管必须使用当前上下文的实际登记批次。')
      let container = createContainerLedger({ id: `parallel:${action.id}`, runId: run.id, groupId: p.groupId,
        capacityUl: p.capacityUl, maxWorkingVolumeUl: p.capacityUl, targetVolumeUl: p.volumeUl, dmsoBudgetUl: null })
      const policy = { minTransferUl: 1, maxTransferUl: 1000, dmsoBudgetUl: null }
      const preview = previewAddition(container, lot, p.volumeUl, policy)
      if (!preview.canCommit || !preview.lotAfter) return preview.issues
      container = markLedgerMixed(commitAddition(container, preview))
      state.containers.push(container)
      state.ledgerPolicies[container.id] = policy
      state.reagentLots[lotIndex] = preview.lotAfter
      state.parallelSources.push({ containerId: container.id, runId: run.id, groupId: p.groupId, preparationOperationId: action.id })
      run.planVersion++
    } else if (action.type === 'sample.collect') {
      collectIntoCandidate(state, run, action.payload.sampleId, action.id)
    } else {
      const index = state.samples.findIndex(s => s.id === action.payload.sampleId && s.runId === run.id)
      requireCondition(index >= 0, 'sample.not_found', '样品不属于当前实验。')
      let sample = state.samples[index]
      const ledgerIndex = state.sampleLedgers.findIndex(l => l.id === sample.ledgerId)
      requireCondition(ledgerIndex >= 0, 'sample.not_collected', '样品尚未实际取到，没有样品账本。')
      const ledger = state.sampleLedgers[ledgerIndex]
      if (action.type === 'sample.startQuench') {
        const lotIndex = state.reagentLots.findIndex(l => l.id === action.payload.methanolLotId)
        requireCondition(action.payload.methanolLotId === null || lotIndex >= 0, 'sample.lot_missing', '所选甲醇批次不存在。')
        const result = startQuench(sample, ledger, action.payload, state.reagentLots[lotIndex] ?? null)
        sample = result.sample
        state.sampleLedgers[ledgerIndex] = result.ledger
        if (result.lotAfter) state.reagentLots[lotIndex] = result.lotAfter
      } else if (action.type === 'sample.completeQuench') sample = completeQuench(sample)
      else if (action.type === 'sample.process') {
        const result = recordProcessingStep(sample, ledger, state.sampleProcessingSteps, {
          type: action.payload.stepType, parameters: action.payload.parameters, operationId: action.id,
        })
        sample = result.sample
        state.sampleLedgers[ledgerIndex] = result.ledger
        state.sampleProcessingSteps.push(result.step)
      } else if (action.type === 'sample.split') {
        const result = splitSample(sample, ledger, { childId: `sample:${action.id}`, volumeUl: action.payload.volumeUl, operationId: action.id })
        sample = result.parent
        state.sampleLedgers[ledgerIndex] = result.parentLedger
        state.samples.push(result.child)
        state.sampleLedgers.push(result.childLedger)
      } else if (action.type === 'sample.ready' || action.type === 'sample.handoff') {
        const validation = validateSampleForAnalysis(sample, ledger, state.sampleProcessingSteps)
        requireCondition(validation.flowReady, 'sample.flow_incomplete',
          sample.quenchCompletedAtMs === null ? '样品未完成灭活或终止处理，不能进样；请先完成终止与前处理。' : '规定前处理链未完成，不能交接进样。')
        requireCondition(sample.location !== 'hplc', 'sample.already_handed_off', '此样品编号已经交接，不能重复交接。')
        if (action.type === 'sample.ready') sample.status = 'ready_for_analysis'
        else {
          if (action.type === 'sample.handoff' && action.payload.confirmReady) sample.status = 'ready_for_analysis'
          requireCondition(sample.status === 'ready_for_analysis', 'sample.not_ready', '请先检查并标记流程分析就绪。')
          state.analysisHandoffs.push({
            id: `handoff:${action.id}`, runId: run.id, sampleId: sample.id, ledgerId: sample.ledgerId,
            handedOffAtMs: sampleActualTime(sample), stationId: 'HPLC_machine',
            quantitativeEligible: validation.quantitativeEligible, quantitativeBlockers: structuredClone(validation.issues),
            chromatogram: null, concentration: null,
          })
          sample.location = 'hplc'
          sample.processingClock.status = 'finished'
          sample.processingClock.pauseReason = '已按样品编号向HPLC交接'
        }
      } else if (action.type === 'sample.control') {
        requireCondition(!['planned', 'invalid', 'exhausted'].includes(sample.status) && sample.location !== 'hplc',
          'sample.clock_locked', '此样品不能继续处理计时。')
        const p = action.payload
        if (p.command === 'speed') {
          requireCondition(typeof p.speed === 'number' && Number.isFinite(p.speed) && p.speed > 0 && p.speed <= 1000000,
            'sample.clock_speed', '样品倍率必须为有限正数且不超过1000000。')
          sample.processingClock.speedMultiplier = p.speed!
        } else {
          sample.processingClock.status = p.command === 'pause' ? 'paused' : 'running'
          sample.processingClock.pauseReason = p.command === 'pause' ? p.reason ?? '手动暂停样品处理时钟' : null
        }
      }
      state.samples[index] = sample
    }
    refreshSampleBlockers(state, run.id)
    const blockers = state.samples.filter(s => s.runId === run.id && s.collectedAtMs !== null)
      .flatMap(s => s.quantitativeBlockers)
    return blockers.length ? [{ ruleId: 'sample.quantitative_blockers_saved', severity: 'warning',
      message: '流程记录已保存；存在明确的定量阻断项，不会生成浓度或色谱。' }] : []
  } catch (error) {
    if (error instanceof SampleError || error instanceof LedgerCommitError) return error.issues
    throw error
  }
}
