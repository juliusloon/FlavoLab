import type { DeepReadonly, LabActionObservation, ValidationIssue } from '../lab/types.ts'
import type { AdvisorContext, AdvisorTriggerIntent, AdvisorTriggerPolicy, AdvisorValidationObservation } from './types.ts'
import { isEvidenceGapRule } from './context.ts'

export function createAdvisorTriggers(overrides: Partial<AdvisorTriggerPolicy> = {}) {
  let policy: AdvisorTriggerPolicy = {
    cooldownMs: 30000, repeatedFailureThreshold: 2, idleEnabled: false, idleMs: 120000, ...overrides,
  }
  const history = new Map<string, LabActionObservation[]>()
  const consecutive = new Map<string, Map<string, number>>()
  const lastActivity = new Map<string, number>()
  const emitted = new Map<string, number>()
  let previewSequence = 0
  function validate(p: AdvisorTriggerPolicy): void {
    if (!Number.isFinite(p.cooldownMs) || p.cooldownMs < 0 || !Number.isSafeInteger(p.repeatedFailureThreshold) ||
      p.repeatedFailureThreshold < 2 || !Number.isFinite(p.idleMs) || p.idleMs < 10000) {
      throw new TypeError('导师触发策略数值无效')
    }
  }
  validate(policy)
  function time(now: number): void {
    if (!Number.isFinite(now) || now < 0) throw new TypeError('导师触发器需要有限非负单调时间')
  }
  function admit(intent: AdvisorTriggerIntent, now: number): AdvisorTriggerIntent | null {
    time(now)
    const key = intent.runId + '|' + intent.problemKey
    const previous = emitted.get(key)
    if (previous !== undefined && now - previous < policy.cooldownMs) return null
    emitted.set(key, now)
    return intent
  }
  function observeAction(event: DeepReadonly<LabActionObservation>, now: number,
    evidenceRules: readonly ValidationIssue[] = []): AdvisorTriggerIntent | null {
    time(now)
    if (event.replayed) return null
    const run = event.runId
    const records = history.get(run) ?? []
    records.push(structuredClone(event) as LabActionObservation)
    history.set(run, records.slice(-12))
    if (!/^(scheduler-background-|sample-background-)/.test(event.actionId)) lastActivity.set(run, now)
    const blocks = event.issues.filter(i => i.severity === 'block')
    const previous = consecutive.get(run) ?? new Map<string, number>()
    const next = new Map<string, number>()
    if (!event.accepted) {
      for (const rule of blocks) {
        const key = rule.ruleId + '|' + (rule.targetId ?? '')
        next.set(key, (previous.get(key) ?? 0) + 1)
      }
    }
    consecutive.set(run, next)
    const repeated = blocks.find(r => (next.get(r.ruleId + '|' + (r.targetId ?? '')) ?? 0) >= policy.repeatedFailureThreshold)
    if (repeated) {
      const intent = admit({
        runId: run, triggerType: 'repeated_failure',
        problemKey: 'failure:' + repeated.ruleId + '|' + (repeated.targetId ?? ''),
        ruleIds: [repeated.ruleId], inviteOnly: false,
      }, now)
      if (intent) return intent
    }
    const quantitative = ['analysis.calculate', 'calibration.approve', 'sample.ready', 'sample.handoff', 'sample.process']
    if (quantitative.includes(event.type)) {
      const gaps = evidenceRules.filter(r => r.severity === 'block' && isEvidenceGapRule(r.ruleId))
        .sort((a, b) => Number(b.ruleId === 'calibration.missing') - Number(a.ruleId === 'calibration.missing'))
      if (gaps.length) {
        return admit({
          runId: run, triggerType: 'evidence_gap', problemKey: 'gap:' + gaps[0].ruleId,
          ruleIds: gaps.map(r => r.ruleId), inviteOnly: false,
        }, now)
      }
    }
    return null
  }
  return {
    observeAction,
    observeValidation(event: AdvisorValidationObservation, now: number): AdvisorTriggerIntent | null {
      if (!event.issues.some(i => i.severity === 'block')) {
        consecutive.delete(event.runId)
        lastActivity.set(event.runId, now)
        return null
      }
      return observeAction({
        actionId: 'preview-' + ++previewSequence, type: event.operationType, runId: event.runId,
        expectedRevision: 0, resultingRevision: 0, accepted: false, replayed: false, issues: event.issues,
      }, now)
    },
    userHelp(context: AdvisorContext, now: number): AdvisorTriggerIntent | null {
      const question = context.studentQuestion ?? ''
      const concept = (context.groupRole === 'no_enzyme' && /酶|对照/.test(question)) ||
        (context.groupRole === 'no_cells' && /细胞|对照/.test(question))
      lastActivity.set(context.runId, now)
      return admit({
        runId: context.runId, triggerType: concept ? 'concept_conflict' : 'user_help',
        problemKey: 'user:' + context.runRevision + '|' + context.groupRole + '|' + (question || context.currentTask),
        ruleIds: [], inviteOnly: false,
      }, now)
    },
    noteActivity(runId: string, now: number): void {
      time(now)
      lastActivity.set(runId, now)
    },
    pollIdle(runId: string, now: number): AdvisorTriggerIntent | null {
      time(now)
      if (!policy.idleEnabled) return null
      const previous = lastActivity.get(runId)
      if (previous === undefined) {
        lastActivity.set(runId, now)
        return null
      }
      if (now - previous < policy.idleMs) return null
      return admit({ runId, triggerType: 'idle', problemKey: 'idle-invitation', ruleIds: [], inviteOnly: true }, now)
    },
    getRecentActions(runId: string): LabActionObservation[] {
      return structuredClone(history.get(runId) ?? [])
    },
    configure(update: Partial<AdvisorTriggerPolicy>): void {
      const next = { ...policy, ...update }
      validate(next)
      policy = next
    },
    getPolicy(): AdvisorTriggerPolicy {
      return { ...policy }
    },
    resetConsecutive(runId: string): void {
      consecutive.delete(runId)
    },
  }
}
