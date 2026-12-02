import { createOperationId } from './ids.ts'
import type { LabStore, ValidationIssue } from './types.ts'

// Inject monotonic now(); application owns timers and document visibility.
export function createTimelineScheduler(store: LabStore, now: () => number) {
  const baselines = new Map<string, number>()
  const sampleBaselines = new Map<string, number>()
  let hidden = false
  let disposed = false
  let insideTick = false
  function synchronize(): void {
    const current = store.getSnapshot()
    for (const clock of current.clocks) {
      if (clock.status === 'running' && current.runs.some(r => r.id === clock.runId && r.phase === 'running') && !hidden) {
        if (!baselines.has(clock.runId)) baselines.set(clock.runId, now())
      } else baselines.delete(clock.runId)
    }
  }
  function synchronizeSamples(): void {
    for (const sample of store.getSnapshot().samples) {
      if (sample.processingClock.status === 'running' && !hidden) {
        if (!sampleBaselines.has(sample.id)) sampleBaselines.set(sample.id, now())
      } else sampleBaselines.delete(sample.id)
    }
  }
  function pauseForBackground(): void {
    for (const clock of store.getSnapshot().clocks) {
      if (!['running', 'waiting_action'].includes(clock.status)) continue
      const run = store.getSnapshot().runs.find(r => r.id === clock.runId)
      if (run?.phase !== 'running') continue
      store.dispatch({
        id: createOperationId('scheduler-background-'+run.id), type: 'timeline.control',
        runId: run.id, expectedRevision: run.revision,
        payload: { command: 'pause', reason: '页面进入后台已暂停；返回后请手动继续，后台时间不补算' },
      })
    }
  }
  function pauseSamplesForBackground(): void {
    for (const sample of store.getSnapshot().samples) {
      if (sample.processingClock.status !== 'running') continue
      const run = store.getSnapshot().runs.find(r => r.id === sample.runId)!
      store.dispatch({
        id: createOperationId('sample-background-'+sample.id), type: 'sample.control',
        runId: run.id, expectedRevision: run.revision,
        payload: { sampleId: sample.id, command: 'pause', reason: '后台已暂停样品独立时钟；返回后手动继续' },
      })
    }
  }
  function tick(): ValidationIssue[] {
    if (disposed || insideTick) return []
    insideTick = true
    try {
      if (hidden) { pauseForBackground(); pauseSamplesForBackground(); return [] }
      const time = now()
      if (!Number.isFinite(time)) return [{ ruleId: 'timeline.monotonic_clock_invalid', severity: 'block', message: '单调时钟无效。' }]
      const issues: ValidationIssue[] = []
      for (const [runId, previous] of [...baselines]) {
        const delta = time - previous
        if (delta < 0) {
          issues.push({ ruleId: 'timeline.monotonic_clock_reversed', severity: 'block', message: '单调时钟倒退，本次未推进。' })
          continue
        }
        baselines.set(runId, time)
        issues.push(...store.advanceTimelines(delta, [runId]))
      }
      for (const [sampleId, previous] of [...sampleBaselines]) {
        const delta = time - previous
        if (delta < 0) {
          issues.push({ ruleId: 'sample.monotonic_clock_reversed', severity: 'block', message: '样品单调时钟倒退，本次未推进。' })
          continue
        }
        sampleBaselines.set(sampleId, time)
        issues.push(...store.advanceSampleProcessing(delta, [sampleId]))
      }
      return issues
    } finally { insideTick = false }
  }
  const synchronizeAll = (): void => { synchronize(); synchronizeSamples() }
  const unsubscribe = store.subscribe(synchronizeAll)
  // Before speed/pause/operation changes, flush the last sub-tick interval.
  // Updating the wall baseline before emitting avoids reentrant double charging.
  const unsubscribeBeforeDispatch = store.subscribeBeforeDispatch(() => { tick() })
  synchronizeAll()
  return {
    tick,
    setBackgroundHidden(value: boolean): void {
      if (disposed || hidden === value) return
      if (value) tick()
      hidden = value
      baselines.clear(); sampleBaselines.clear()
      if (hidden) tick()
      else synchronizeAll()
    },
    dispose(): void { disposed = true; unsubscribe(); unsubscribeBeforeDispatch(); baselines.clear(); sampleBaselines.clear() },
  }
}
