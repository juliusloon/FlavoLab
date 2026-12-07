import type {
  DeepReadonly, ExperimentClock, LabSnapshot, TimelineEvent, TimelineOperation, TimelineEngine,
  TimelineAdvanceResult, ValidationIssue,
} from './types.ts'

const terminal = (event: TimelineEvent): boolean => ['completed', 'skipped', 'missed'].includes(event.status)
const order = (a: TimelineEvent, b: TimelineEvent): number =>
  a.dueAtMs - b.dueAtMs || a.sameTimeOrder - b.sameTimeOrder || a.id.localeCompare(b.id)
const finiteNonnegative = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function createExperimentClock(runId: string, planVersion = 1): ExperimentClock {
  return { runId, virtualElapsedMs: 0, speedMultiplier: 120, status: 'idle',
    pausePolicy: 'pause_on_due', timeOriginDefinition: '从实验成功启动开始的虚拟经过时间',
    planVersion, pauseReason: '实验尚未启动', backgroundPolicy: 'pause_when_hidden' }
}

// Store 边界严格规范化序列化计划：新计划不得带入预先完成的事件或调用方自带的操作回执。
export function parseTimelineEvents(input: unknown, runId: string): TimelineEvent[] | null {
  if (!Array.isArray(input)) return null
  const events: TimelineEvent[] = []
  for (const raw of input) {
    if (!object(raw) || typeof raw.id !== 'string' || !raw.id.trim() || raw.runId !== runId ||
        !['feed', 'enzyme_feed', 'sample', 'endpoint'].includes(String(raw.type)) ||
        !finiteNonnegative(raw.dueAtMs) || typeof raw.targetId !== 'string' || !raw.targetId.trim() ||
        !object(raw.actionSpecification) || !Array.isArray(raw.dependencies) ||
        !raw.dependencies.every(d => typeof d === 'string') ||
        !Number.isSafeInteger(raw.sameTimeOrder) || (raw.sameTimeOrder as number) < 0 ||
        !['nominal', 'observation', 'literature', 'prediction', 'teaching_fixture'].includes(String(raw.sourceKind))) return null
    events.push({
      id: raw.id, runId, type: raw.type as TimelineEvent['type'], dueAtMs: raw.dueAtMs,
      targetId: raw.targetId, actionSpecification: structuredClone(raw.actionSpecification),
      dependencies: [...raw.dependencies] as string[], sameTimeOrder: raw.sameTimeOrder as number,
      sourceKind: raw.sourceKind as TimelineEvent['sourceKind'], status: 'scheduled',
      actualExecutedAtMs: null, executionOperationId: null, delayMs: null, skipReason: null,
    })
  }
  return events
}

// 同刻并列只按方案顺序取首个，不引入 order 的 id 兜底键；filter 已产生新数组，排序不改快照。
export function nextDueEvent(snapshot: DeepReadonly<LabSnapshot>, runId: string): DeepReadonly<TimelineEvent> | undefined {
  return snapshot.timelineEvents
    .filter(e => e.runId === runId && ['due', 'in_progress'].includes(e.status))
    .sort((a, b) => a.dueAtMs - b.dueAtMs || a.sameTimeOrder - b.sameTimeOrder)[0]
}

export function validateTimeline(clock: ExperimentClock, events: readonly TimelineEvent[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const fail = (message: string): void => { issues.push({ ruleId: 'timeline.invalid_plan', severity: 'block', message }) }
  if (!finiteNonnegative(clock.virtualElapsedMs) || !Number.isFinite(clock.speedMultiplier) || clock.speedMultiplier <= 0 ||
      !Number.isSafeInteger(clock.planVersion) || clock.planVersion < 1 ||
      !['idle', 'running', 'waiting_action', 'paused', 'finished'].includes(clock.status) ||
      !['pause_on_due', 'continuous'].includes(clock.pausePolicy)) fail('时钟数值、状态或策略无效。')
  const sorted = [...events].sort(order)
  const ids = new Set<string>()
  const times = new Set<string>()
  for (const event of sorted) {
    if (!event.id || ids.has(event.id) || event.runId !== clock.runId ||
        !finiteNonnegative(event.dueAtMs) || event.dueAtMs > Number.MAX_SAFE_INTEGER || !Number.isSafeInteger(event.sameTimeOrder) || event.sameTimeOrder < 0) {
      fail('事件编号重复、实验不匹配或时间/顺序无效。')
    }
    const key = `${event.dueAtMs}:${event.sameTimeOrder}`
    if (times.has(key)) fail('同一时点的事件必须明确且唯一地指定 sameTimeOrder。')
    times.add(key)
    ids.add(event.id)
    const spec = event.actionSpecification
    if (spec.planVersion !== clock.planVersion) fail('事件计划版本与时钟不一致。')
    if (event.type !== 'endpoint' && (!finiteNonnegative(spec.volumeUl) || spec.volumeUl <= 0)) fail('物料事件必须指定有限正体积。')
    if (['feed', 'enzyme_feed'].includes(event.type) && (typeof spec.lotId !== 'string' || !spec.lotId)) fail('补料和补酶必须指定试剂批次。')
    if (spec.latestAtMs !== undefined && (!finiteNonnegative(spec.latestAtMs) || spec.latestAtMs < event.dueAtMs)) fail('最晚操作时点不能早于计划时点。')
    for (const dependencyId of event.dependencies) {
      const dependency = events.find(e => e.id === dependencyId)
      if (!dependency || order(dependency, event) >= 0) fail('依赖必须存在并严格排在当前事件之前（禁止循环或倒序依赖）。')
    }
  }
  const endpoints = sorted.filter(e => e.type === 'endpoint')
  if (endpoints.length > 1 || (endpoints.length === 1 && sorted.at(-1)?.id !== endpoints[0].id)) fail('终点事件必须唯一且排在计划最后。')
  return issues
}

// 不读 DOM、日期、定时器或隐藏全局注册表；成功操作回执只能来自调用方事务层，页面不得自行伪造。
export function createTimelineEngine(initialClock: ExperimentClock, initialEvents: readonly TimelineEvent[],
  successfulOperations: readonly TimelineOperation[] = []): TimelineEngine {
  let clock = structuredClone(initialClock)
  let events = structuredClone([...initialEvents]).sort(order)
  const operations = structuredClone([...successfulOperations])
  const validation = validateTimeline(clock, events)
  if (validation.length) throw new TypeError(validation.map(i => i.message).join('; '))
  function result(issues: ValidationIssue[] = [], triggeredEventIds: string[] = []): TimelineAdvanceResult {
    return structuredClone({ clock, events, accepted: !issues.some(i => i.severity === 'block'), issues, triggeredEventIds })
  }
  function reject(ruleId: string, message: string): TimelineAdvanceResult {
    return result([{ ruleId, severity: 'block', message }])
  }
  function reconcile(): void {
    if (events.some(e => e.type === 'endpoint' && e.status === 'completed')) {
      clock.status = 'finished'
      clock.pauseReason = '终点业务操作已完成'
    } else if (clock.status !== 'paused' && clock.status !== 'idle' && clock.status !== 'finished') {
      const pending = events.some(e => e.status === 'due' || e.status === 'in_progress')
      clock.status = pending && clock.pausePolicy === 'pause_on_due' ? 'waiting_action' : 'running'
      clock.pauseReason = clock.status === 'waiting_action' ? '等待到期业务操作' : null
    }
  }
  function eligible(eventId: string): TimelineAdvanceResult | null {
    const event = events.find(e => e.id === eventId)
    if (!event || !['due', 'in_progress'].includes(event.status)) return reject('timeline.not_due', '事件尚未到期或已结束。')
    const first = events.find(e => !terminal(e) && e.dueAtMs <= clock.virtualElapsedMs)
    if (first?.id !== event.id) return reject('timeline.order_blocked', '请先处理排在前面的到期事件；同一时点严格按方案顺序执行。')
    if (event.dependencies.some(id => events.find(e => e.id === id)?.status !== 'completed')) {
      return reject('timeline.dependency_blocked', '依赖事件尚未成功完成；跳过依赖不会冒充成功。')
    }
    return null
  }
  function advanceTo(candidate: number): TimelineAdvanceResult {
    const oldTime = clock.virtualElapsedMs
    // 正常跨越边界为 oldTime < dueAtMs <= candidate；同时纳入恢复的零时刻及旧边界上的已排程节点。
    const crossing = events.filter(e => e.status === 'scheduled' &&
      ((oldTime < e.dueAtMs && e.dueAtMs <= candidate) || e.dueAtMs <= oldTime))
    let nextTime = candidate
    if (clock.pausePolicy === 'pause_on_due') {
      const pending = events.find(e => e.status === 'due' || e.status === 'in_progress')
      if (pending) nextTime = oldTime
      else if (crossing.length) nextTime = Math.max(oldTime, crossing[0].dueAtMs)
    }
    clock.virtualElapsedMs = nextTime
    const triggered: string[] = []
    for (const event of crossing) {
      if (event.dueAtMs <= nextTime) {
        event.status = 'due'
        triggered.push(event.id)
      }
    }
    if (clock.pausePolicy === 'continuous') {
      for (const event of events) {
        const deadline = event.actionSpecification.latestAtMs
        if (['due', 'in_progress'].includes(event.status) && typeof deadline === 'number' && nextTime > deadline) {
          event.status = 'missed'
          event.skipReason = '超过方案明确指定的最晚操作时点'
        }
      }
    }
    reconcile()
    return result([], triggered)
  }
  const engine: TimelineEngine = {
    getSnapshot: () => structuredClone({ clock, events }),
    advanceBy(wallDeltaMs) {
      if (!finiteNonnegative(wallDeltaMs)) return reject('timeline.invalid_delta', '现实时间差必须为有限非负数。')
      if (clock.status !== 'running') return result()
      const candidate = clock.virtualElapsedMs + wallDeltaMs * clock.speedMultiplier
      if (!Number.isFinite(candidate) || candidate > Number.MAX_SAFE_INTEGER) return reject('timeline.time_overflow', '时间推进超出安全范围。')
      return advanceTo(candidate)
    },
    beginEvent(eventId) {
      const failure = eligible(eventId)
      if (failure) return failure
      const event = events.find(e => e.id === eventId)!
      event.status = 'in_progress'
      return result()
    },
    completeEvent(eventId, operationId) {
      const event = events.find(e => e.id === eventId)
      if (event?.status === 'completed' && event.executionOperationId === operationId) return result()
      const failure = eligible(eventId)
      if (failure) return failure
      const op = operations.find(o => o.id === operationId)
      if (!op || op.accepted !== true) return reject('timeline.operation_missing', '必须关联已成功提交的业务操作，查看或确认提示不能完成事件。')
      if (events.some(e => e.executionOperationId === operationId)) return reject('timeline.operation_reused', '同一操作不能重复匹配多个事件。')
      if (!event || op.runId !== clock.runId || op.runId !== event.runId ||
          op.type !== event.type || op.targetId !== event.targetId ||
          op.planVersion !== clock.planVersion || event.actionSpecification.planVersion !== clock.planVersion) {
        return reject('timeline.operation_mismatch', '操作类型、目标、实验或当前计划版本不匹配。')
      }
      if (!finiteNonnegative(op.executedAtMs) || op.executedAtMs < event.dueAtMs ||
          op.executedAtMs > clock.virtualElapsedMs ||
          (event.actionSpecification.lotId !== undefined && op.lotId !== event.actionSpecification.lotId) ||
          (event.actionSpecification.volumeUl !== undefined && op.volumeUl !== event.actionSpecification.volumeUl)) {
        return reject('timeline.operation_spec_mismatch', '业务操作的实际时点、试剂或体积不符合事件计划。')
      }
      event.status = 'completed'
      event.actualExecutedAtMs = op.executedAtMs
      event.executionOperationId = operationId
      event.delayMs = op.executedAtMs - event.dueAtMs
      reconcile()
      return result()
    },
    skipEvent(eventId, reason) {
      const event = events.find(e => e.id === eventId)
      if (!event || !['due', 'in_progress'].includes(event.status)) return reject('timeline.not_due', '只能跳过已到期且未结束的事件。')
      if (!reason.trim()) return reject('timeline.skip_reason_required', '跳过必须填写具体原因。')
      const first = events.find(e => !terminal(e) && e.dueAtMs <= clock.virtualElapsedMs)
      if (first?.id !== eventId) return reject('timeline.order_blocked', '请按方案顺序处理或跳过事件。')
      event.status = 'skipped'
      event.skipReason = reason.trim()
      reconcile()
      return result()
    },
    pause(reason = '用户手动暂停') {
      if (clock.status === 'finished' || clock.status === 'idle') return result()
      clock.status = 'paused'
      clock.pauseReason = reason
      return result()
    },
    resume() {
      if (clock.status === 'finished') return reject('timeline.finished', '终点已完成，不能重新启动时钟。')
      clock.status = 'running'
      clock.pauseReason = null
      return engine.advanceBy(0)
    },
    setSpeed(multiplier) {
      if (!Number.isFinite(multiplier) || multiplier <= 0 || multiplier > 1000000) return reject('timeline.invalid_speed', '倍率必须为 0–1000000 范围内的有限正数。')
      clock.speedMultiplier = multiplier
      return result()
    },
    jumpToNextEvent() {
      if (clock.status !== 'running') return reject('timeline.not_running', '请先继续时钟或处理当前待操作事件。')
      const next = events.find(e => e.status === 'scheduled')
      if (!next) return reject('timeline.no_next_event', '没有尚未到期的事件。')
      return advanceTo(Math.max(clock.virtualElapsedMs, next.dueAtMs))
    },
  }
  return engine
}
