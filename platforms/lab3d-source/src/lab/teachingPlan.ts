import type { DeepReadonly, LabSnapshot, RunState, RouteMode, TeachingPlan, TimelineEvent, ValidationIssue } from './types.ts'

const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const ids = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length <= 2000 && v.every(x => typeof x === 'string' && !!x.trim()) && new Set(v).size === v.length

export function parseTeachingPlan(value: unknown): TeachingPlan | null {
  const allowedKeys = ['version', 'planVersion', 'status', 'requiredGroupIds', 'requiredEventIds',
    'samplingStrategy', 'timeOrigin', 'allowExtraSamples', 'scheduleSource', 'note']
  if (!record(value) || Object.keys(value).some(k => !allowedKeys.includes(k))) return null
  if (value.version !== 1 || !Number.isSafeInteger(value.planVersion) || (value.planVersion as number) < 1 ||
    !['draft', 'confirmed'].includes(String(value.status)) || !ids(value.requiredGroupIds) || !ids(value.requiredEventIds) ||
    !['serial', 'parallel', null].includes(value.samplingStrategy as string | null) ||
    !['reaction_start', 'culture_inoculation', 'fermenter_inoculation', null].includes(value.timeOrigin as string | null) ||
    typeof value.allowExtraSamples !== 'boolean' || !['teacher_config', 'literature_reference'].includes(String(value.scheduleSource)) ||
    typeof value.note !== 'string' || value.note.length > 4000) return null
  return structuredClone(value) as unknown as TeachingPlan
}

export function teachingOrigin(mode: RouteMode): NonNullable<TeachingPlan['timeOrigin']> {
  if (mode === 'R3_shake_flask') return 'culture_inoculation'
  if (mode === 'R3_fermenter') return 'fermenter_inoculation'
  return 'reaction_start'
}

export const teachingOriginLabel: Record<NonNullable<TeachingPlan['timeOrigin']>, string> = {
  reaction_start: '双酶反应或水解反应成功启动（不含装配时间）',
  culture_inoculation: '摇瓶培养成功启动；12 h投底物从本次培养起点计算',
  fermenter_inoculation: '发酵罐培养成功启动；24/48 h投料不包含先行种子培养时间',
}

export function acceptedRunHistory(s: DeepReadonly<LabSnapshot>, runId: string) {
  const own = s.operationHistory.filter(o => o.action.runId === runId && o.result.accepted)
  return own.slice(own.findLastIndex(o => o.action.type === 'run.reset') + 1)
}

export function getTeachingPlan(s: DeepReadonly<LabSnapshot>, runId: string): { plan: TeachingPlan; operationId: string } | null {
  const op = acceptedRunHistory(s, runId).findLast(o => o.action.type === 'timeline.plan')
  if (!op || !record(op.action.payload)) return null
  const plan = parseTeachingPlan(op.action.payload.teachingPlan)
  return plan ? { plan, operationId: op.action.id } : null
}

export function requiredGroupIds(s: DeepReadonly<LabSnapshot>, run: DeepReadonly<RunState>): readonly string[] {
  const p = getTeachingPlan(s, run.id)?.plan
  return p?.status === 'confirmed' ? p.requiredGroupIds : run.groupIds
}

export function requiredSampleEvents(s: DeepReadonly<LabSnapshot>, runId: string) {
  const p = getTeachingPlan(s, runId)?.plan
  return p ? s.timelineEvents.filter(e => e.runId === runId && e.type === 'sample' && p.requiredEventIds.includes(e.id)) : []
}

export function validateTeachingPlan(s: DeepReadonly<LabSnapshot>, run: DeepReadonly<RunState>,
  p: TeachingPlan, events: readonly DeepReadonly<TimelineEvent>[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const fail = (ruleId: string, message: string) =>
    issues.push({ ruleId, severity: 'block', message, suggestedActionId: 'timeline.open' })
  if (p.requiredGroupIds.some(id => !run.groupIds.includes(id))) fail('teaching.group_identity', '必需组别必须属于当前实验。')
  if (p.requiredEventIds.some(id => !events.some(e => e.id === id))) fail('teaching.event_identity', '必需任务必须对应当前计划中的具体事件。')
  if (p.status === 'draft') return issues
  if (!p.requiredGroupIds.length) fail('teaching.groups_missing', '请明确本次实验的必需组别。')
  if (!p.samplingStrategy) fail('teaching.strategy_missing', '请明确连续取样或平行管取样。')
  if (p.timeOrigin !== teachingOrigin(run.routeMode)) fail('teaching.time_origin', '请使用本模式的计时起点；摇瓶培养与发酵罐培养不能混用时间基准。')
  if (!p.note.trim()) fail('teaching.source_missing', '请注明教师配置或文献定位；未报告的用量不能补为已知。')
  const required = events.filter(e => p.requiredEventIds.includes(e.id))
  for (const groupId of p.requiredGroupIds) {
    const own = required.filter(e => s.containers.some(c => c.id === e.targetId && c.runId === run.id && c.groupId === groupId))
    if (!own.some(e => e.type === 'sample')) fail('teaching.samples_missing', '每个必需组别都需要明确取样时点、来源容器和样品体积。')
    if (run.routeMode.startsWith('R3_') && !own.some(e => e.type === 'feed' &&
      s.reagentLots.some(l => l.id === e.actionSpecification.lotId && l.solutes.some(v => v.substanceId === 'quercetin')))) {
      fail('teaching.substrate_feed_missing', '全细胞路线需要明确培养后的必需槲皮素投料事件；培养基加入不能代替底物投料。')
    }
    if (run.routeMode === 'R1_fed_batch' && !own.some(e => e.type === 'feed')) fail('teaching.feed_missing', '补料模式需要明确必需补料事件，不能以标准批次替代。')
  }
  for (const event of required.filter(e => e.type !== 'endpoint')) {
    if (!s.containers.some(c => c.id === event.targetId && c.runId === run.id && p.requiredGroupIds.includes(c.groupId))) {
      fail('teaching.required_target', '必需任务的来源必须属于本次必需组别。')
    }
  }
  for (const e of required.filter(e => e.type === 'sample')) {
    const parallel = s.parallelSources.some(v => v.containerId === e.targetId)
    if (parallel && required.filter(v => v.type === 'sample' && v.targetId === e.targetId).length > 1) fail('teaching.parallel_reused', '每个必需平行取样点必须使用独立登记的平行管。')
    const source = s.containers.find(c => c.id === e.targetId)
    if (parallel &&
      (['running', 'finished', 'aborted'].includes(run.phase) ? source?.targetVolumeUl : source?.nominalVolumeUl.value) !== e.actionSpecification.volumeUl) {
      fail('teaching.parallel_volume', '平行管取样必须对应独立来源的整管体积。')
    }
    if ((p.samplingStrategy === 'parallel') !== parallel) fail('teaching.sample_source', '取样策略与已登记源容器不一致；平行管必须先独立登记。')
    if (e.actionSpecification.samplingMode !== p.samplingStrategy) fail('teaching.sample_strategy', '每个必需取样点必须明确与方案一致的取样方式。')
  }
  return issues
}

export function validateTeachingPlanStart(s: DeepReadonly<LabSnapshot>, run: DeepReadonly<RunState>): ValidationIssue[] {
  if (!acceptedRunHistory(s, run.id).some(o => o.action.type === 'sop.enroll')) return []
  const current = getTeachingPlan(s, run.id)
  const fail = (ruleId: string, message: string): ValidationIssue[] => [{ ruleId, severity: 'block', message, suggestedActionId: 'timeline.open' }]
  if (!current || current.plan.status !== 'confirmed') return fail('teaching.plan_required', '请先确认本次实验的必需组别、取样时点和取样策略，再启动。')
  if (current.plan.planVersion !== run.planVersion || s.clocks.find(c => c.runId === run.id)?.planVersion !== run.planVersion) return fail('teaching.plan_stale', '实验方案已变更，请重新核对并确认操作计划。')
  return validateTeachingPlan(s, run, current.plan, s.timelineEvents.filter(e => e.runId === run.id))
}
