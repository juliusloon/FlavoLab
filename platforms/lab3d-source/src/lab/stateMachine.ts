import type { ExperimentGroup, RouteMode, RunPhase, RunState, ValidationIssue } from './types.ts'

export const routeModes: readonly RouteMode[] = [
  'R1_standard', 'R1_fed_batch', 'R2_hydrolysis', 'R3_shake_flask', 'R3_fermenter',
]
export const runPhases: readonly RunPhase[] = [
  'draft', 'assembling', 'configuring', 'ready', 'running', 'finished', 'aborted',
]

const transitions: Record<RunPhase, readonly RunPhase[]> = {
  draft: ['assembling', 'aborted'],
  assembling: ['configuring', 'aborted'],
  configuring: ['ready', 'aborted'],
  ready: ['configuring', 'running', 'aborted'],
  running: ['finished', 'aborted'],
  finished: [],
  aborted: [],
}

export function validateTransition(run: RunState, nextPhase: RunPhase): ValidationIssue[] {
  const allowed = transitions[run.phase]
  if (allowed?.includes(nextPhase)) return []
  return [{
    ruleId: 'phase.invalid_transition',
    severity: 'block',
    targetId: run.id,
    message: `不能从 ${run.phase} 跳转到 ${nextPhase}；允许的下一阶段：${allowed?.join(', ') || '无（终态）'}。`,
  }]
}

export function isCellRoute(route: RouteMode): boolean {
  return route === 'R3_shake_flask' || route === 'R3_fermenter'
}

// Checked on both entering ready and starting; controls intentionally omit
// the active biological component and must not accidentally contain it.
export function validateStart(run: RunState, groups: readonly ExperimentGroup[], requiredIds:readonly string[]=run.groupIds): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const block = (ruleId: string, message: string, targetId = run.id): void => {
    issues.push({ ruleId, severity: 'block', message, targetId, suggestedActionId: 'group.prepare' })
  }
  const selected = groups.filter(group => group.runId === run.id && requiredIds.includes(group.id))
  if (selected.length !== requiredIds.length || selected.length === 0 || new Set(requiredIds).size!==requiredIds.length || requiredIds.some(id=>!run.groupIds.includes(id))) {
    block('start.groups_missing', '必需实验组必须非空、无重复并属于当前实验。')
  }
  const control = isCellRoute(run.routeMode) ? 'no_cells' : 'no_enzyme'
  for (const kind of (run.groupIds.every(id=>requiredIds.includes(id))?['complete',control]:[]) as Array<'complete'|'no_cells'|'no_enzyme'>) {
    if (!selected.some(group => group.kind === kind)) {
      block('start.group_kind_missing', `缺少 ${kind} 组。`)
    }
  }
  for (const group of selected) {
    const p = group.preparation
    if (!p.containerReady) block('start.container_missing', '尚未记录容器就绪。', group.id)
    if (!p.substratePresent) block('start.substrate_missing', '尚未记录底物加入。', group.id)
    if (!p.conditionsConfigured) block('start.conditions_missing', '尚未记录实验条件配置。', group.id)
    if (group.kind !== 'complete' && group.kind !== control) {
      block('start.control_incompatible', '对照类型与路线不匹配。', group.id)
    }
    const activePresent = isCellRoute(run.routeMode) ? p.cellsPresent : p.enzymePresent
    if (group.kind === 'complete' && !activePresent) {
      block('start.active_component_missing', isCellRoute(run.routeMode)
        ? '完整组必须记录细胞加入。' : '完整组必须记录酶加入。', group.id)
    }
    if (group.kind === 'no_enzyme' && p.enzymePresent) {
      block('start.control_contains_enzyme', '无酶对照不能含酶。', group.id)
    }
    if (group.kind === 'no_cells' && p.cellsPresent) {
      block('start.control_contains_cells', '无细胞对照不能含细胞。', group.id)
    }
  }
  return issues
}
