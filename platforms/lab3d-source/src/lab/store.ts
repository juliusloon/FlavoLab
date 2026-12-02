import {requiredGroupIds,validateTeachingPlanStart,getTeachingPlan} from './teachingPlan.ts'
import { isInteractionAction, validateInteractionAction, validateImmersiveAddition, validateImmersiveConditions } from './interactionProtocol.ts'
import type {
  ActionEnvelope, DeepReadonly, DispatchResult, LabActionObservation, ExperimentGroup,
  LabSnapshot, LabStore, ReagentLot, RouteMode, RunDataKind, RunState, ValidationIssue,
} from './types.ts'
import { createContainerLedger, previewAddition, commitAddition, markLedgerMixed,
  markReactionStarted, LedgerCommitError } from './ledger.ts'
import { createExperimentClock, createTimelineEngine } from './timeline.ts'
import { applyTimelineAction, isTimelineAction, installTimelineResult } from './timelineStore.ts'
import { isSampleAction, applySampleAction } from './sampleStore.ts'
import { isAnalysisAction, applyAnalysisAction } from './analysisStore.ts'
import { decodeLabAction as decode } from './actionCodec.ts'
import { restoreLabState } from './persistence.ts'
import { resetRunCandidate } from './reset.ts'
import { applySopAction, validateSopAddition, validateSopStart } from './sop.ts'
import { createRunSummary } from './summary.ts'
import { refreshAnalysisStaleness } from './analysis.ts'
import { isCellRoute, routeModes, validateStart, validateTransition } from './stateMachine.ts'


function isRoute(value: unknown): value is RouteMode {
  return typeof value === 'string' && routeModes.some(route => route === value)
}

function frozenCopy<T>(value: T): DeepReadonly<T> {
  const copy: T = structuredClone(value)
  const freeze = (item: unknown): void => {
    if (item !== null && typeof item === 'object') {
      for (const child of Object.values(item)) freeze(child)
      Object.freeze(item)
    }
  }
  freeze(copy)
  return copy as DeepReadonly<T>
}

// getRandomValues also works on HTTP development hosts where randomUUID
// may be unavailable; creating business state must not break the scene.
function createId(): string {
  if (typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID()
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('')
}

// Detached draft factory. Register through store.createRun or run.create.
// Schema v1: planVersion=1, revision=0, draft, no group references yet.
export function createRun(routeMode: RouteMode, dataKind: RunDataKind = 'nominal'): RunState {
  if (!isRoute(routeMode)) throw new TypeError('未知实验路线')
  return {
    id: `run-${createId()}`,
    routeMode,
    dataKind,
    phase: 'draft',
    planVersion: 1,
    revision: 0,
    createdAt: new Date().toISOString(),
    groupIds: [],
  }
}

function createGroups(run: RunState): ExperimentGroup[] {
  const kinds = ['complete', isCellRoute(run.routeMode) ? 'no_cells' : 'no_enzyme'] as const
  return kinds.map(kind => ({
    id: `${run.id}:${kind}`,
    runId: run.id,
    kind,
    preparation: {
      containerReady: false, substratePresent: false, conditionsConfigured: false,
      enzymePresent: false, cellsPresent: false,
    },
  }))
}

export function createLabStore(options: { reagentLots?: ReagentLot[]; initialState?: unknown } = {}): LabStore {
  // Schema v1 default is an empty store. Only dispatch commits business facts.
  const initialLots = structuredClone(options.reagentLots ?? [])
  if (new Set(initialLots.map(lot => lot.id)).size !== initialLots.length) throw new TypeError('试剂批次编号重复')
  let state: LabSnapshot = { schemaVersion: 1, runs: [], groups: [], containers: [],
    reagentLots: initialLots, ledgerPolicies: {}, clocks: [], timelineEvents: [], timelineOperations: [], samples: [], sampleLedgers: [], sampleProcessingSteps: [], parallelSources: [], analysisHandoffs: [], rawChromatograms: [], calibrations: [], analysisResults: [], analysisEvidenceGaps: [], operationHistory: [] }
  if (options.initialState !== undefined) {
    const restored = restoreLabState(options.initialState)
    if (!restored.accepted || !restored.snapshot) throw new TypeError(restored.issues.map(i => i.message).join('; '))
    state = restored.snapshot
  }
  const listeners = new Set<() => void>()
  const actionListeners = new Set<(event: DeepReadonly<LabActionObservation>) => void>()
  const beforeDispatch = new Set<() => void>()
  let flushingMonotonicTime = false
  const receipts = new Map<string, { fingerprint: string; result: DispatchResult }>()
  for (const operation of state.operationHistory) {
    const action = decode(operation.action)
    if (!action) throw new TypeError('恢复操作回执无效')
    receipts.set(action.id, { fingerprint: JSON.stringify(action), result: structuredClone(operation.result) })
  }
  const revisionOf = (runId: string): number =>
    state.runs.find(run => run.id === runId)?.revision ?? 0
  const reject = (runId: string, ruleId: string, message: string): DispatchResult => ({
    accepted: false,
    issues: [{
      ruleId, severity: 'block', message, targetId: runId,
      ...(ruleId === 'revision.conflict' ? { suggestedActionId: 'state.refresh' } : {}),
    }],
    resultingRevision: revisionOf(runId),
  })

  function performDispatch(envelope: ActionEnvelope): DispatchResult {
    const action = decode(envelope)
    if (!action) return reject(envelope?.runId, 'action.invalid', '操作类型、信封或 payload 无效。')
    const fingerprint = JSON.stringify(action)
    const previous = receipts.get(action.id)
    if (previous) {
      return previous.fingerprint === fingerprint
        ? structuredClone(previous.result)
        : reject(action.runId, 'action.id_conflict', '此操作编号已用于其他内容，请使用新的操作编号。')
    }
    const remember = (result: DispatchResult): DispatchResult => {
      receipts.set(action.id, { fingerprint, result: structuredClone(result) })
      return result
    }
    // Charge the elapsed interval at the OLD speed/status before controls or
    // event operations change it. This hook owns no date or DOM dependency.
    if (!flushingMonotonicTime) {
      flushingMonotonicTime = true
      try { for (const flush of [...beforeDispatch]) flush() }
      finally { flushingMonotonicTime = false }
    }
    const current = state.runs.find(run => run.id === action.runId)
    if (action.expectedRevision !== (current?.revision ?? 0)) {
      return remember(reject(action.runId, 'revision.conflict', '实验版本已变化，请刷新当前状态后用新的操作编号重试。'))
    }
    if (action.type === 'run.create' ? !!current : !current) {
      return remember(reject(action.runId, 'run.invalid_reference', current ? '实验编号已存在。' : '实验不存在。'))
    }

    // Work on a private candidate. A rejected command never commits any part.
    const candidate = structuredClone(state)
    let updated: RunState
    let issues: ValidationIssue[] = []
    if (action.type === 'run.create') {
      updated = { ...createRun(action.payload.routeMode, action.payload.dataKind), id: action.runId }
      const groups = createGroups(updated)
      updated.groupIds = groups.map(group => group.id)
      candidate.runs.push(updated)
      candidate.clocks.push(createExperimentClock(updated.id, updated.planVersion))
      candidate.groups.push(...groups)
      if (updated.dataKind === 'teaching_fixture') {
        for (const group of groups) {
          const container = createContainerLedger({
            id: `${group.id}:container`, runId: updated.id, groupId: group.id,
            capacityUl: 200, maxWorkingVolumeUl: 150, targetVolumeUl: 100, dmsoBudgetUl: 10,
          })
          candidate.containers.push(container)
          candidate.ledgerPolicies[container.id] = { minTransferUl: 1, maxTransferUl: 1000, dmsoBudgetUl: null }
        }
      }
    } else {
      const run = candidate.runs.find(item => item.id === action.runId)
      if (!run) return remember(reject(action.runId, 'run.invalid_reference', '实验不存在。'))
      updated = run
      if(isInteractionAction(action)){
        issues=validateInteractionAction(candidate,run,action)
      }else if (action.type === 'sop.enroll' || action.type === 'sop.dmso' || action.type === 'sop.conditions' || action.type === 'sop.inoculation') {
        issues=action.type==='sop.conditions'?validateImmersiveConditions(candidate,run,action.payload.groupId,action.payload.agitationRpm):[]
        if(!issues.length)issues = applySopAction(candidate, run, action)
      } else if (action.type === 'run.reset') {
        resetRunCandidate(candidate, run)
      } else if (action.type === 'run.transition') {
        issues = validateTransition(run, action.payload.nextPhase)
        if (issues.length === 0 && ['ready', 'running'].includes(action.payload.nextPhase)) {
          issues = [...validateStart(run,candidate.groups,requiredGroupIds(candidate,run)), ...validateSopStart(candidate, run)]
        }
        if (issues.length === 0 && ['ready', 'running'].includes(action.payload.nextPhase)) {
          const containers = candidate.containers.filter(c => c.runId === run.id)
          if (containers.length) {
            for (const groupId of requiredGroupIds(candidate,run)) {
              const c = containers.find(item => item.groupId === groupId)
              if (!c || !c.mixed || c.nominalVolumeUl.value === null ||
                  Math.abs(c.nominalVolumeUl.value - c.targetVolumeUl) > 1e-8) {
                issues.push({ ruleId: 'start.ledger_not_ready', severity: 'block', targetId: groupId,
                  message: '每组需要已混匀且达到目标体积的容器账本。', suggestedActionId: 'ledger.add' })
              }
            }
          }
        }
        if(action.payload.nextPhase==='running')issues.push(...validateTeachingPlanStart(candidate,run))
        const clock = candidate.clocks.find(c => c.runId === run.id)!
        const plannedEvents = candidate.timelineEvents.filter(e => e.runId === run.id)
        if (action.payload.nextPhase === 'running' && plannedEvents.length && clock.planVersion !== run.planVersion) {
          issues.push({ ruleId: 'timeline.plan_stale', severity: 'block', message: '装配方案已经变化，请先重新登记时间计划。' })
        }
        if (action.payload.nextPhase === 'finished' && plannedEvents.some(e => !['completed', 'skipped', 'missed'].includes(e.status))) {
          issues.push({ ruleId: 'timeline.endpoint_required', severity: 'block', message: '仍有未结束时间轴事件，请通过终点业务操作结束或明确中止。' })
        }
        if (issues.length === 0) {
          run.phase = action.payload.nextPhase
          if (run.phase === 'running') {
            clock.planVersion = run.planVersion
            const started = createTimelineEngine(clock, plannedEvents).resume()
            installTimelineResult(candidate, started)
          }
          if (run.phase === 'aborted' || run.phase === 'finished') {
            clock.status = 'finished'
            clock.pauseReason = run.phase === 'aborted' ? '实验已中止' : '实验已结束'
            for (const event of plannedEvents) {
              if (!['completed', 'skipped', 'missed'].includes(event.status)) {
                event.status = 'missed'; event.skipReason = '实验已结束或中止'
              }
            }
          }
          if (run.phase === 'running') {
            candidate.containers = candidate.containers.map(c =>
              c.runId === run.id ? markReactionStarted(c) : c)
          }
        }
      } else if (isAnalysisAction(action)) {
        issues = applyAnalysisAction(candidate, run, action)
      } else if (isSampleAction(action)) {
        const plan=getTeachingPlan(candidate,run.id)?.plan
        if(plan?.status==='confirmed'&&!plan.allowExtraSamples&&(action.type==='sample.quickCollect'||action.type==='sample.plan')){
          issues=[{ruleId:'teaching.extra_sample_locked',severity:'block',message:'本次计划不允许额外取样；请执行计划中对应样品的取样事件。'}]
        }else issues = applySampleAction(candidate, run, action)
      } else if (isTimelineAction(action)) {
        issues = applyTimelineAction(candidate, run, action)
      } else if (action.type.startsWith('ledger.')) {
        if (!['assembling', 'configuring'].includes(run.phase)) {
          return remember(reject(run.id, 'ledger.phase_locked', '请先进入装配阶段；运行中及终态不允许装配加液。'))
        }
        if (action.type === 'ledger.configure') {
          const p = action.payload
          if (!run.groupIds.includes(p.groupId)) return remember(reject(run.id, 'group.not_found', '组别不属于当前实验。'))
          if (candidate.containers.some(c => c.groupId === p.groupId)) {
            return remember(reject(run.id, 'ledger.already_configured', '容器已配置，不能通过重新配置清空账本。'))
          }
          if (!Number.isFinite(p.minTransferUl) || !Number.isFinite(p.maxTransferUl) ||
              p.minTransferUl <= 0 || p.maxTransferUl < p.minTransferUl) {
            return remember(reject(run.id, 'transfer.invalid_range', '请填写有效移液量程。'))
          }
          try {
            const container = createContainerLedger({ ...p, id: `${p.groupId}:container`, runId: run.id })
            candidate.containers.push(container)
            candidate.ledgerPolicies[container.id] = {
              minTransferUl: p.minTransferUl, maxTransferUl: p.maxTransferUl, dmsoBudgetUl: null,
            }
          } catch (error) {
            if (error instanceof LedgerCommitError) return remember({ accepted: false, issues: error.issues, resultingRevision: run.revision })
            throw error
          }
          run.planVersion++
        } else if (action.type === 'ledger.add' || action.type === 'ledger.mix') {
          const index = candidate.containers.findIndex(c => c.id === action.payload.containerId && c.runId === run.id)
          if (index < 0) return remember(reject(run.id, 'ledger.not_found', '容器不属于当前实验。'))
          const container = candidate.containers[index]
          if (action.type === 'ledger.mix') candidate.containers[index] = markLedgerMixed(container)
          else {
            const p = action.payload
            const lotIndex = candidate.reagentLots.findIndex(lot => lot.id === p.lotId)
            if (lotIndex < 0) return remember(reject(run.id, 'lot.not_found', '试剂批次不存在。'))
            const lot = candidate.reagentLots[lotIndex]
            if ((lot.sourceKind === 'teaching_fixture') !== (run.dataKind === 'teaching_fixture')) {
              return remember(reject(run.id, 'evidence.context_mismatch', '教学母液只能用于独立教学演示，不能混入实验配方。'))
            }
            if (container.revision !== p.expectedLedgerRevision || lot.availableVolumeUl !== p.expectedStockVolumeUl) {
              return remember(reject(run.id, 'ledger.preview_conflict', '账本或库存已变化，请重新预览。'))
            }
            const transferIssues=validateImmersiveAddition(candidate,run,p)
            if(transferIssues.length)return remember({accepted:false,issues:transferIssues,resultingRevision:run.revision})
            const sopIssues = validateSopAddition(candidate, run.id, container.id, lot.id, p.volumeUl)
            if (sopIssues.length) return remember({ accepted: false, issues: sopIssues, resultingRevision: run.revision })
            const preview = previewAddition(container, lot, p.volumeUl, candidate.ledgerPolicies[container.id])
            if (!preview.canCommit || !preview.lotAfter) {
              return remember({ accepted: false, issues: preview.issues, resultingRevision: run.revision })
            }
            candidate.containers[index] = commitAddition(container, preview)
            candidate.reagentLots[lotIndex] = preview.lotAfter
            issues = preview.issues
          }
        }
      } else if (action.type === 'group.prepare') {
        const group = candidate.groups.find(item =>
          item.id === action.payload.groupId && item.runId === run.id && run.groupIds.includes(item.id))
        if (run.phase !== 'assembling' && run.phase !== 'configuring') {
          return remember(reject(run.id, 'group.phase_locked', '只能在 assembling 或 configuring 阶段记录组别准备；ready 阶段请先返回 configuring。'))
        }
        if (!group) return remember(reject(run.id, 'group.not_found', '此组别不属于当前实验。'))
        group.preparation = { ...action.payload.preparation }
        run.planVersion += 1
      }
    }
    if (issues.some(issue => issue.severity === 'block')) {
      return remember({ accepted: false, issues, resultingRevision: revisionOf(action.runId) })
    }
    const updatedClock = candidate.clocks.find(c => c.runId === updated.id)!
    if (!candidate.timelineEvents.some(e => e.runId === updated.id)) updatedClock.planVersion = updated.planVersion
    else if (updatedClock.planVersion !== updated.planVersion) {
      updatedClock.status = 'paused'; updatedClock.pauseReason = '方案已修改，请重新登记时间计划'
    }
    refreshAnalysisStaleness(candidate)
    updated.revision += 1
    const result = remember({ accepted: true, issues, resultingRevision: updated.revision })
    candidate.operationHistory.push({ occurredAt: new Date().toISOString(), action: JSON.parse(JSON.stringify(action)) as ActionEnvelope, result: structuredClone(result),
      atVirtualMs: candidate.clocks.find(c => c.runId === action.runId)?.virtualElapsedMs ?? 0,
      planVersion: updated.planVersion })
    state = candidate
    // Capture this notification batch. Listener failures cannot undo a commit
    // or prevent other observers receiving it.
    for (const listener of [...listeners]) {
      try { listener() } catch (error) { console.error('Lab store subscriber failed', error) }
    }
    return result
  }

  function dispatch(envelope: ActionEnvelope): DispatchResult {
    const normalized = decode(envelope)
    const prior = normalized ? receipts.get(normalized.id) : undefined
    const replayed = !!prior && prior.fingerprint === JSON.stringify(normalized)
    const result = performDispatch(envelope)
    const observation: LabActionObservation = {
      actionId: typeof envelope?.id === 'string' ? envelope.id.slice(0, 120) : 'invalid',
      type: typeof envelope?.type === 'string' ? envelope.type.slice(0, 80) : 'invalid',
      runId: typeof envelope?.runId === 'string' ? envelope.runId : 'unknown',
      expectedRevision: Number.isSafeInteger(envelope?.expectedRevision) ? envelope.expectedRevision : -1,
      accepted: result.accepted, issues: structuredClone(result.issues),
      resultingRevision: result.resultingRevision, replayed,
    }
    // Optional observers cannot change this transaction or delay its completion.
    // Never pass payloads, mutable state, credentials or a dispatch handle here.
    for (const listener of [...actionListeners]) {
      try { listener(frozenCopy(observation)) } catch (error) { console.error('Lab action observer failed', error) }
    }
    return result
  }

  return {
    ...{ resetRun(runId: string): DispatchResult {
      return dispatch({ id: createId(), type: 'run.reset', runId, expectedRevision: revisionOf(runId), payload: {} })
    } },
    getSnapshot: () => frozenCopy(state),
    exportRunSummary: (runId) => createRunSummary(state, runId),
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    dispatch,
    subscribeActions(listener) {
      actionListeners.add(listener)
      return () => { actionListeners.delete(listener) }
    },
    subscribeBeforeDispatch(listener) {
      beforeDispatch.add(listener)
      return () => { beforeDispatch.delete(listener) }
    },
    advanceSampleProcessing(wallDeltaMs, sampleIds) {
      if (!Number.isFinite(wallDeltaMs) || wallDeltaMs < 0) {
        return [{ ruleId: 'sample.invalid_delta', severity: 'block', message: '样品处理单调时间差无效。' }]
      }
      const candidate = structuredClone(state)
      let changed = false
      for (const sample of candidate.samples) {
        if (sample.processingClock.status !== 'running' || (sampleIds && !sampleIds.includes(sample.id))) continue
        const elapsed = sample.processingClock.elapsedMs + wallDeltaMs * sample.processingClock.speedMultiplier
        if (!Number.isFinite(elapsed) || elapsed > Number.MAX_SAFE_INTEGER) {
          return [{ ruleId: 'sample.clock_overflow', severity: 'block', message: '样品处理计时超出安全范围。' }]
        }
        changed ||= elapsed !== sample.processingClock.elapsedMs
        sample.processingClock.elapsedMs = elapsed
        if (sample.quenchTimer?.durationMs !== null && sample.quenchTimer !== null &&
            elapsed - sample.quenchTimer.startedAtElapsedMs >= sample.quenchTimer.durationMs) {
          sample.quenchTimer.status = 'elapsed'
        }
      }
      if (changed) {
        state = candidate
        for (const listener of [...listeners]) {
          try { listener() } catch (error) { console.error('Lab store subscriber failed', error) }
        }
      }
      return []
    },
    advanceTimelines(wallDeltaMs, runIds) {
      if (!Number.isFinite(wallDeltaMs) || wallDeltaMs < 0) {
        return [{ ruleId: 'timeline.invalid_delta', severity: 'block', message: '单调时间差必须为有限非负数。' }]
      }
      const candidate = structuredClone(state)
      const issues: ValidationIssue[] = []
      let changed = false
      for (const clock of candidate.clocks) {
        const run = candidate.runs.find(r => r.id === clock.runId)
        if (run?.phase !== 'running' || clock.status !== 'running' || (runIds && !runIds.includes(run.id))) continue
        const engine = createTimelineEngine(clock, candidate.timelineEvents.filter(e => e.runId === run.id))
        const result = engine.advanceBy(wallDeltaMs)
        issues.push(...result.issues)
        if (result.accepted) {
          installTimelineResult(candidate, result)
          changed ||= JSON.stringify(result.clock) !== JSON.stringify(clock) || result.triggeredEventIds.length > 0
        }
      }
      if (issues.some(i => i.severity === 'block')) return issues
      if (changed) {
        state = candidate
        for (const listener of [...listeners]) {
          try { listener() } catch (error) { console.error('Lab store subscriber failed', error) }
        }
      }
      return issues
    },
    createRun(routeMode, dataKind = 'nominal') {
      const draft = createRun(routeMode, dataKind)
      const result = dispatch({
        id: createId(), type: 'run.create', runId: draft.id,
        expectedRevision: 0, payload: { routeMode, dataKind },
      })
      if (!result.accepted) throw new Error(result.issues.map(issue => issue.message).join('; '))
      const created = state.runs.find(run => run.id === draft.id)
      if (!created) throw new Error('实验创建失败')
      return structuredClone(created)
    },
  }
}
