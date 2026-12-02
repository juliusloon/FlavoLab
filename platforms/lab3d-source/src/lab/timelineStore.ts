import {validateTeachingPlan,teachingOriginLabel} from './teachingPlan.ts'
import type { LabAction, LabSnapshot, RunState, TimelineOperation, TimelineAdvanceResult, ValidationIssue } from './types.ts'
import { createTimelineEngine, validateTimeline } from './timeline.ts'
import { previewAddition, commitAddition } from './ledger.ts'

import { planIntoCandidate, collectIntoCandidate, refreshSampleBlockers } from './sampleStore.ts'
import { planSample, SampleError } from './samples.ts'

export type TimelineAction = Extract<LabAction, { type: `timeline.${string}` }>
export function isTimelineAction(action: LabAction): action is TimelineAction {
  return action.type.startsWith('timeline.')
}
const failure = (ruleId: string, message: string): ValidationIssue[] => [{ ruleId, severity: 'block', message }]
export function installTimelineResult(state: LabSnapshot, result: TimelineAdvanceResult): void {
  const index = state.clocks.findIndex(c => c.runId === result.clock.runId)
  state.clocks[index] = result.clock
  state.timelineEvents = [...state.timelineEvents.filter(e => e.runId !== result.clock.runId), ...result.events]
}

export function applyTimelineAction(state: LabSnapshot, run: RunState, action: TimelineAction): ValidationIssue[] {
  const clock = state.clocks.find(c => c.runId === run.id)
  if (!clock) return failure('timeline.clock_missing', '实验时钟不存在。')
  if (action.type === 'timeline.plan') {
    const metadata=action.payload.teachingPlan
    if (!(metadata?['draft','assembling','configuring','ready'].includes(run.phase):run.phase==='ready') || clock.virtualElapsedMs !== 0) {
      return failure('timeline.plan_locked', '请完成装配并检查就绪后登记时间计划；已开始的计划不能覆盖。')
    }
    const planVersion = run.planVersion + 1
    if(metadata){
      if(metadata.planVersion!==planVersion)return failure('teaching.plan_version','请重新核对当前实验版本后保存计划。')
      const issues=validateTeachingPlan(state,run,metadata,action.payload.events)
      if(issues.length)return issues
    }
    const nextClock = { ...clock, planVersion, pausePolicy: action.payload.pausePolicy, status: 'idle' as const,
      pauseReason: metadata?.status==='draft'?'操作计划草稿，尚未确认':'实验尚未启动',
      ...(metadata?.timeOrigin?{timeOriginDefinition:teachingOriginLabel[metadata.timeOrigin]}:{}) }
    const events = structuredClone(action.payload.events)
    if (events.some(e => e.actionSpecification.planVersion !== planVersion)) {
      return failure('timeline.plan_version', '请按当前方案的下一版本重新生成事件计划。')
    }
    const validation = validateTimeline(nextClock, events)
    if (validation.length) return validation
    for (const event of events) {
      const target = state.containers.find(c => c.id === event.targetId && c.runId === run.id)
      if (event.type === 'endpoint' ? event.targetId !== run.id : !target) {
        return failure('timeline.target_invalid', '终点必须指向当前实验，物料事件必须指向当前实验的已登记容器。')
      }
      if (event.type === 'feed' || event.type === 'enzyme_feed') {
        const lot = state.reagentLots.find(l => l.id === event.actionSpecification.lotId)
        if (!lot || ((lot.sourceKind === 'teaching_fixture') !== (run.dataKind === 'teaching_fixture'))) {
          return failure('timeline.lot_invalid', '计划试剂不存在或与教学/实验上下文不匹配。')
        }
        if (event.type === 'enzyme_feed') {
          const group = state.groups.find(g => g.id === target?.groupId)
          if (group?.kind === 'no_enzyme' || !lot.activities.some(a => a.activityMuPerMl !== null && a.activityMuPerMl > 0)) {
            return failure('timeline.enzyme_invalid', '补酶必须使用具有活力定义的酶批次，且不能针对无酶对照。')
          }
        }
      }
    }
    run.planVersion = planVersion
    try {
      const sampleEvents = events.filter(e => e.type === 'sample')
      for (const old of state.samples.filter(s => s.runId === run.id && s.timelineEventId !== null && s.status === 'planned')) {
        if (!sampleEvents.some(e => e.id === old.timelineEventId)) {
          old.status = 'invalid'
          old.quantitativeBlockers.push({ ruleId: 'sample.plan_replaced', severity: 'block', message: '原取样事件已从计划中移除。' })
        }
      }
      for (const event of sampleEvents) {
        const source = state.containers.find(c => c.id === event.targetId && c.runId === run.id)!
        const samplingMode = state.parallelSources.some(s => s.containerId === source.id) ? 'parallel' as const : 'serial' as const
        if (event.actionSpecification.samplingMode !== undefined && event.actionSpecification.samplingMode !== samplingMode) {
          return failure('sample.source_role', '时间轴连续/平行取样角色必须与已登记源容器一致。')
        }
        const input = { sourceContainerId: source.id, samplingMode, volumeUl: event.actionSpecification.volumeUl as number,
          plannedAtMs: event.dueAtMs, capacityUl: typeof event.actionSpecification.sampleCapacityUl === 'number'
            ? event.actionSpecification.sampleCapacityUl : 2000 }
        const sampleId = `sample:${run.id}:timeline:${event.id}`
        const existing = state.samples.findIndex(s => s.id === sampleId)
        if (existing >= 0) {
          if (state.samples[existing].collectedAtMs !== null) return failure('sample.history_locked', '已经实际取样的记录不能重建。')
          state.samples[existing] = planSample(input, { id: sampleId, run, source, timelineEventId: event.id })
        } else planIntoCandidate(state, run, input, sampleId, event.id)
        event.actionSpecification.sampleId = sampleId
      }
      refreshSampleBlockers(state, run.id)
    } catch (error) {
      if (error instanceof SampleError) return error.issues
      throw error
    }
    state.clocks[state.clocks.findIndex(c => c.runId === run.id)] = nextClock
    state.timelineEvents = [...state.timelineEvents.filter(e => e.runId !== run.id), ...events]
    return []
  }
  if (run.phase !== 'running') return failure('timeline.run_not_running', '请先成功启动实验；时钟控制不会绕过实验启动前提。')
  if (clock.planVersion !== run.planVersion) return failure('timeline.plan_stale', '时间轴与当前方案版本不同，不能执行。')
  const events = state.timelineEvents.filter(e => e.runId === run.id)
  const receipts = state.timelineOperations.filter(o => o.runId === run.id)
  const engine = createTimelineEngine(clock, events, receipts)
  let result: TimelineAdvanceResult
  if (action.type === 'timeline.control') {
    const p = action.payload
    result = p.command === 'pause' ? engine.pause(p.reason)
      : p.command === 'resume' ? engine.resume()
      : p.command === 'jump' ? engine.jumpToNextEvent() : engine.setSpeed(p.speed ?? NaN)
  } else if (action.type === 'timeline.skip') result = engine.skipEvent(action.payload.eventId, action.payload.reason)
  else {
    if (action.payload.planVersion !== run.planVersion) return failure('timeline.plan_stale', '操作所依据的计划版本已过期，请刷新。')
    const begin = engine.beginEvent(action.payload.eventId)
    if (!begin.accepted) return begin.issues
    if (action.type === 'timeline.begin') result = begin
    else {
      const event = events.find(e => e.id === action.payload.eventId)!
      const op: TimelineOperation = {
        id: action.id, runId: run.id, type: event.type, targetId: event.targetId,
        planVersion: run.planVersion, executedAtMs: clock.virtualElapsedMs,
        lotId: typeof event.actionSpecification.lotId === 'string' ? event.actionSpecification.lotId : null,
        volumeUl: typeof event.actionSpecification.volumeUl === 'number' ? event.actionSpecification.volumeUl : null,
        accepted: true,
      }
      let ledgerIssues: ValidationIssue[] = []
      if (event.type !== 'endpoint') {
        const index = state.containers.findIndex(c => c.id === event.targetId && c.runId === run.id)
        if (index < 0) return failure('timeline.target_invalid', '目标容器不存在。')
        const c = state.containers[index]
        const policy = state.ledgerPolicies[c.id]
        if (event.type === 'sample') {
          try {
            const sampleId = String(event.actionSpecification.sampleId)
            collectIntoCandidate(state, run, sampleId, action.id, event.id)
            ledgerIssues = [{ ruleId: 'sample.collected', severity: 'info', targetId: sampleId,
              message: `已创建实际样品 ${sampleId}；取样不等于终止。` }]
          } catch (error) {
            if (error instanceof SampleError) return error.issues
            throw error
          }
        } else {
          const lotIndex = state.reagentLots.findIndex(l => l.id === op.lotId)
          if (lotIndex < 0) return failure('timeline.lot_invalid', '当前库存没有计划试剂。')
          const lot = state.reagentLots[lotIndex]
          if ((lot.sourceKind === 'teaching_fixture') !== (run.dataKind === 'teaching_fixture')) {
            return failure('timeline.context_mismatch', '试剂与当前实验数据上下文不匹配。')
          }
          if (event.type === 'enzyme_feed' && !lot.activities.some(a => a.activityMuPerMl !== null && a.activityMuPerMl > 0)) {
            return failure('timeline.enzyme_invalid', '批次不具备可量化酶活。')
          }
          const preview = previewAddition(c, lot, op.volumeUl!, policy)
          if (!preview.canCommit || !preview.lotAfter) return preview.issues
          state.containers[index] = commitAddition(c, preview)
          state.reagentLots[lotIndex] = preview.lotAfter
          ledgerIssues = preview.issues
        }
      }
      // Only this successfully computed candidate produces a receipt. Neither
      // the UI nor a completion-only action can inject successful operations.
      const completing = createTimelineEngine(clock, events, [...receipts, op])
      result = completing.completeEvent(event.id, op.id)
      if (!result.accepted) return result.issues
      state.timelineOperations.push(op)
      if (event.type === 'endpoint') run.phase = 'finished'
      result.issues.push(...ledgerIssues)
    }
  }
  if (result.accepted) installTimelineResult(state, result)
  return result.issues
}
