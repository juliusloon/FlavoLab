import { acceptedRunHistory, requiredGroupIds } from './teachingPlan.ts'
import rules from '../config/literature_rules.json' with { type: 'json' }
import type { DeepReadonly, LabAction, LabSnapshot, RunState, ReagentLot, ValidationIssue, WorkbenchContext } from './types.ts'
import { createContainerLedger } from './ledger.ts'
import { createSopTeachingLots, getSopDefinition, isSopLot, sopLotPrefix, type SopRole, type SopStep } from './sopDefinitions.ts'

export const SOP_INCOMPLETE = '操作未完成：请先补齐当前步骤需要的试剂'
const block = (ruleId: string, message: string, targetId?: string): ValidationIssue => ({ ruleId, severity: 'block', message, ...(targetId ? { targetId } : {}) })
// 加入量核对容差 1e-8，相对基准取 max(1, |b|)（b 为计划目标量）；与 calibration.ts 的系数容差（1e-10、基准 max(1, |a|, |b|)）语义不同，刻意不合并。
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(b))
export function hasGuidedSop(s: DeepReadonly<LabSnapshot>, runId: string): boolean {
  return s.operationHistory.some(o => o.result.accepted && o.action.runId === runId && o.action.type === 'sop.enroll')
}
function lastPayload(s: DeepReadonly<LabSnapshot>, context: WorkbenchContext, type: string): Readonly<Record<string, unknown>> | null {
  const op = acceptedRunHistory(s, context.runId).findLast(o => {
    const p = o.action.payload
    return o.action.type === type && typeof p === 'object' && p !== null && 'groupId' in p && p.groupId === context.groupId
  })
  return op ? op.action.payload as Readonly<Record<string, unknown>> : null
}
export function getSopDmsoChoice(s: DeepReadonly<LabSnapshot>, context: WorkbenchContext): number | null {
  const p = lastPayload(s, context, 'sop.dmso')
  return p?.percent === 5 || p?.percent === 0.5 ? p.percent : null
}
export function sopDmsoPercent(s: DeepReadonly<LabSnapshot>, context: WorkbenchContext): number | null {
  const run = s.runs.find(r => r.id === context.runId)
  if (run?.routeMode === 'R1_standard') return rules.R1_Pei2019.profiles.standard.dmso_percent
  if (run?.routeMode === 'R1_fed_batch') return rules.R1_Pei2019.profiles.fed_batch.initial_dmso_percent
  if (run?.routeMode === 'R2_hydrolysis') return getSopDmsoChoice(s, context)
  return null
}
export function rolesForLot(lot: DeepReadonly<ReagentLot>): SopRole[] {
  const roles: SopRole[] = []
  const substances: Record<string, SopRole> = { phosphate: 'buffer', sodium_phosphate: 'buffer', quercetin: 'quercetin', sucrose: 'sucrose', udp: 'udp', rutin: 'rutin', 'culture-medium': 'medium' }
  const enzymes: Record<string, SopRole> = { atugt78d2: 'ugt', gmsus: 'sus', 'alpha-l-rhamnosidase': 'rhamnosidase' }
  for (const x of lot.solutes) if (substances[x.substanceId.toLowerCase()]) roles.push(substances[x.substanceId.toLowerCase()])
  for (const x of lot.activities) if (enzymes[x.enzymeId.toLowerCase()]) roles.push(enzymes[x.enzymeId.toLowerCase()])
  if (!roles.length && lot.solvents.some(x => x.solventId === 'DMSO' && (x.volumeFraction ?? 0) > 0)) roles.push('dmso')
  if (!roles.length && lot.solutes.length === 0 && lot.activities.length === 0 && lot.solvents.length === 1 && lot.solvents[0].solventId === 'water' && lot.solvents[0].volumeFraction === 1) roles.push('water')
  return [...new Set(roles)]
}
export function selectableLots(s: DeepReadonly<LabSnapshot>, runId: string): DeepReadonly<ReagentLot>[] {
  const run = s.runs.find(r => r.id === runId)
  if (!run) return []
  const guided = hasGuidedSop(s, runId)
  return s.reagentLots.filter(l => (l.sourceKind === 'teaching_fixture') === (run.dataKind === 'teaching_fixture') &&
    (!isSopLot(l) || guided && l.id.startsWith(sopLotPrefix(run.routeMode))) &&
    (!guided || run.dataKind !== 'teaching_fixture' || isSopLot(l)))
}
export interface SopProgress {
  enabled: boolean; steps: Array<SopStep & { status: 'complete' | 'current' | 'locked' | 'skipped' }>
  current: SopStep | null; stepNumber: number; ready: boolean; missing: string[]
  recommendedLotIds: string[]; remainingVolumeUl: number | null
}
export function getSopProgress(s: DeepReadonly<LabSnapshot>, context: WorkbenchContext): SopProgress {
  const run = s.runs.find(r => r.id === context.runId)
  const group = s.groups.find(g => g.id === context.groupId && g.runId === context.runId)
  const enabled = hasGuidedSop(s, context.runId)
  const empty: SopProgress = { enabled, steps: [], current: null, stepNumber: 0, ready: false, missing: [], recommendedLotIds: [], remainingVolumeUl: null }
  if (!run || !group) return empty
  const definition = getSopDefinition(run.routeMode)
  const c = s.containers.find(c => c.groupId === group.id && c.runId === run.id && !s.parallelSources.some(p => p.containerId === c.id))
  const started = acceptedRunHistory(s, run.id).some(o => {
    const p = o.action.payload
    return o.action.type === 'run.transition' && typeof p === 'object' && p !== null && 'nextPhase' in p && p.nextPhase === 'running'
  })
  if (started) {
    const steps: SopProgress['steps'] = definition.steps.map(step => ({ ...step,
      status: step.id === 'enzymes' && group.kind === 'no_enzyme' || step.id === 'cells' && group.kind === 'no_cells' ? 'skipped' : 'complete' }))
    return { enabled, steps, current: null, stepNumber: definition.steps.length, ready: true, missing: [], recommendedLotIds: [], remainingVolumeUl: null }
  }
  const activeRoles = definition.requirements.filter(r => group.kind === 'complete' || !r.enzymeId)
  const missingByRole = new Map<SopRole, string>()
  for (const req of activeRoles) {
    if (req.role === 'medium') {
      if (!c || !(c.nominalVolumeUl.value !== null && close(c.nominalVolumeUl.value, c.targetVolumeUl)) ||
          !c.transfers.some(t => t.direction === 'input' && s.reagentLots.some(l => l.id === t.lotId && rolesForLot(l).includes('medium')))) {
        missingByRole.set(req.role, '培养基与碳源的来源记录')
      }
      continue
    }
    const values = req.enzymeId ? c?.enzymeActivitiesMu : c?.soluteAmountsNmol
    const actual = values?.[req.enzymeId ?? req.substanceId ?? '']
    const expected = c ? (req.targetActivityMuPerMl ?? req.targetConcentrationMm ?? 0) * c.targetVolumeUl / (req.enzymeId ? 1000 : 1) : null
    if (!actual || actual.status !== 'known' || actual.value === null || expected === null || !close(actual.value, expected)) missingByRole.set(req.role, req.label + '的计划加入量')
  }
  if (run.routeMode.startsWith('R1_') || run.routeMode === 'R2_hydrolysis') {
    const percent = sopDmsoPercent(s, context)
    const dmso = c?.solventVolumesUl.DMSO
    if (percent === null || !c || dmso?.status !== 'known' || dmso.value === null || !close(dmso.value, percent * c.targetVolumeUl / 100)) {
      missingByRole.set('dmso', run.routeMode === 'R2_hydrolysis' && percent === null ? 'DMSO配比及选用依据' : 'DMSO计划带入量')
    }
  }
  const conditions = lastPayload(s, context, 'sop.conditions')
  const inoculation = lastPayload(s, context, 'sop.inoculation')
  const enoughVolume = !!c && c.nominalVolumeUl.value !== null && close(c.nominalVolumeUl.value, c.targetVolumeUl)
  const complete = definition.steps.map(step => {
    if (step.id === 'cells') return group.kind === 'no_cells' || !!inoculation
    if (step.id === 'conditions') return enoughVolume && c?.mixed === true && !!conditions
    return !step.roles.some(role => missingByRole.has(role))
  })
  const waived = definition.steps.map(step => step.id === 'enzymes' && group.kind === 'no_enzyme' || step.id === 'cells' && group.kind === 'no_cells')
  const index = complete.findIndex((done, i) => !done && !waived[i])
  const current = index >= 0 ? definition.steps[index] : null
  let missing: string[] = []
  if (current?.id === 'conditions') {
    missing = [...(!enoughVolume ? ['补足到目标体积'] : []), ...(!c?.mixed ? ['完成混匀'] : []), ...(!conditions ? ['记录设备、温度与pH条件'] : [])]
  } else if (current?.id === 'cells') {
    missing = ['BS400G菌株及接种依据']
  } else if (current) {
    missing = current.roles.flatMap(role => missingByRole.has(role) ? [missingByRole.get(role)!] : [])
  }
  const recommendedLotIds = selectableLots(s, run.id).filter(l => current?.roles.some(role => rolesForLot(l).includes(role)) &&
    (current.id === 'conditions' || rolesForLot(l).some(role => missingByRole.has(role)))).map(l => l.id)
  const steps = definition.steps.map((step, i) => {
    let status: 'complete' | 'current' | 'locked' | 'skipped'
    if (waived[i]) status = 'skipped'
    else if (complete[i]) status = 'complete'
    else if (i === index) status = 'current'
    else status = 'locked'
    return { ...step, status }
  })
  return { enabled, steps,
    current, stepNumber: index < 0 ? definition.steps.length : index + 1, ready: index < 0, missing, recommendedLotIds,
    remainingVolumeUl: c?.nominalVolumeUl.value === null || !c ? null : c.targetVolumeUl - c.nominalVolumeUl.value }
}
export function validateSopAddition(s: DeepReadonly<LabSnapshot>, runId: string, containerId: string, lotId: string, volumeUl: number): ValidationIssue[] {
  if (!hasGuidedSop(s, runId)) return []
  const run = s.runs.find(r => r.id === runId)
  const c = s.containers.find(c => c.id === containerId && c.runId === runId)
  const lot = s.reagentLots.find(l => l.id === lotId)
  if (!run || !c || !lot) return [block('sop.source_missing', '请核对当前实验的容器与试剂。')]
  const context = { runId, groupId: c.groupId }
  const progress = getSopProgress(s, context)
  const roles = rolesForLot(lot)
  if (!selectableLots(s, runId).some(l => l.id === lot.id)) return [block('sop.lot_mismatch', '请使用当前路线的试剂，不得混用计算练习或其他路线的母液。')]
  if (!progress.current || !roles.length || roles.some(role => !progress.current!.roles.includes(role))) return [block('sop.order', '请先完成当前步骤：' + (progress.current?.title ?? '核对启动条件') + '。', c.groupId)]
  if (run.routeMode === 'R2_hydrolysis' && progress.current.id === 'substrates' && getSopDmsoChoice(s, context) === null) return [block('sop.dmso_choice', '请先确认采用5%或0.5% DMSO及选用依据。')]
  if (c.nominalVolumeUl.value !== null && c.nominalVolumeUl.value + volumeUl > c.targetVolumeUl + 1e-8) return [block('sop.target_exceeded', '本次加入将超过计划最终体积，请减少加入量。')]
  const definition = getSopDefinition(run.routeMode)
  const group = s.groups.find(g => g.id === c.groupId)
  for (const req of definition.requirements) {
    if (req.role === 'medium') continue
    const added = req.enzymeId ? lot.activities.find(x => x.enzymeId === req.enzymeId)?.activityMuPerMl : lot.solutes.find(x => x.substanceId === req.substanceId)?.concentrationMm
    const prior = (req.enzymeId ? c.enzymeActivitiesMu : c.soluteAmountsNmol)[req.enzymeId ?? req.substanceId ?? '']
    if (added !== undefined && prior && (prior.value === null || prior.status !== 'known')) return [block('sop.amount_unknown', req.label + '现有量缺少定量依据，请先核对记录，不能按零补加。')]
    const before = prior?.value ?? 0
    const target = (req.targetActivityMuPerMl ?? req.targetConcentrationMm ?? 0) * c.targetVolumeUl / (req.enzymeId ? 1000 : 1)
    if (req.enzymeId && group?.kind === 'no_enzyme' && added !== undefined) return [block('sop.control', '无酶对照不加酶；请切换至完整实验组操作。')]
    if (added !== undefined && added !== null && before + added * volumeUl / (req.enzymeId ? 1000 : 1) > target + 1e-8) return [block('sop.amount_exceeded', req.label + '将超过当前步骤的计划加入量，请重新计算体积。')]
  }
  const percent = sopDmsoPercent(s, context)
  const fraction = lot.solvents.find(x => x.solventId === 'DMSO')?.volumeFraction
  if (percent !== null && fraction !== null && fraction !== undefined && fraction > 0 && c.solventVolumesUl.DMSO?.value === null) return [block('sop.dmso_unknown', '现有DMSO量未知，请先核对记录，不能按零计算补加。')]
  if (percent !== null && fraction !== null && fraction !== undefined && (c.solventVolumesUl.DMSO?.value ?? 0) + fraction * volumeUl > percent * c.targetVolumeUl / 100 + 1e-8) return [block('sop.dmso_exceeded', '本次DMSO带入量将超过选定配方，请重新核对。')]
  return []
}
export function validateSopStart(s: DeepReadonly<LabSnapshot>, run: DeepReadonly<RunState>): ValidationIssue[] {
  if (!hasGuidedSop(s, run.id)) return []
  return requiredGroupIds(s, run).flatMap(groupId => {
    const progress = getSopProgress(s, { runId: run.id, groupId })
    return progress.ready ? [] : [block('sop.incomplete', SOP_INCOMPLETE + '；' + progress.missing.join('、') + '。', groupId)]
  })
}
export function suggestedSopVolume(s: DeepReadonly<LabSnapshot>, context: WorkbenchContext, lotId: string): number | null {
  const run = s.runs.find(r => r.id === context.runId)
  const c = s.containers.find(c => c.groupId === context.groupId && c.runId === context.runId)
  const lot = s.reagentLots.find(l => l.id === lotId)
  if (!run || !c || !lot) return null
  const progress = getSopProgress(s, context)
  const roles = rolesForLot(lot)
  if (!roles.some(r => progress.current?.roles.includes(r))) return null
  if (roles.includes('water') || roles.includes('medium')) return progress.remainingVolumeUl
  if (roles.includes('dmso')) {
    const percent = sopDmsoPercent(s, context)
    const fraction = lot.solvents.find(x => x.solventId === 'DMSO')?.volumeFraction
    return percent === null || !fraction || c.solventVolumesUl.DMSO?.value === null ? null : (percent * c.targetVolumeUl / 100 - (c.solventVolumesUl.DMSO?.value ?? 0)) / fraction
  }
  const req = getSopDefinition(run.routeMode).requirements.find(req => roles.includes(req.role))
  if (!req) return null
  const stock = req.enzymeId ? lot.activities.find(x => x.enzymeId === req.enzymeId)?.activityMuPerMl : lot.solutes.find(x => x.substanceId === req.substanceId)?.concentrationMm
  const entry = (req.enzymeId ? c.enzymeActivitiesMu : c.soluteAmountsNmol)[req.enzymeId ?? req.substanceId ?? '']
  if (entry && (entry.value === null || entry.status !== 'known')) return null
  const prior = entry?.value ?? 0
  if (!stock || !lot.approvedForQuantitativeUse) return null
  return ((req.targetActivityMuPerMl ?? req.targetConcentrationMm ?? 0) * c.targetVolumeUl / (req.enzymeId ? 1000 : 1) - prior) / stock * (req.enzymeId ? 1000 : 1)
}
export function applySopAction(s: LabSnapshot, run: RunState, action: Extract<LabAction, { type: 'sop.enroll' | 'sop.dmso' | 'sop.conditions' | 'sop.inoculation' }>): ValidationIssue[] {
  if (action.type === 'sop.enroll') {
    if (run.phase !== 'draft' || hasGuidedSop(s, run.id) || s.containers.some(c => c.runId === run.id && c.transfers.length)) return [block('sop.enrollment_locked', '请在尚未加样的新实验中开启步骤练习。')]
    if (run.dataKind === 'teaching_fixture') {
      for (const lot of createSopTeachingLots(run.routeMode)) if (!s.reagentLots.some(l => l.id === lot.id)) s.reagentLots.push(lot)
      const reference = getSopDefinition(run.routeMode).referenceVolumeUl
      const target = reference ?? 10000 // 明确标注的课堂练习体积，绝非文献数值
      for (const groupId of run.groupIds) {
        const old = s.containers.find(c => c.groupId === groupId && c.runId === run.id)
        const capacity = run.routeMode === 'R3_fermenter' ? 1300000 : target * 2
        const next = createContainerLedger({ id: old?.id ?? groupId + ':container', runId: run.id, groupId,
          capacityUl: capacity, maxWorkingVolumeUl: Math.min(capacity, target * 1.5), targetVolumeUl: target,
          dmsoBudgetUl: run.routeMode === 'R1_standard' ? target * 0.1 : null })
        next.revision = (old?.revision ?? 0) + 1
        if (old) s.containers[s.containers.indexOf(old)] = next
        else s.containers.push(next)
        s.ledgerPolicies[next.id] = { minTransferUl: 0.1, maxTransferUl: target, dmsoBudgetUl: null }
      }
    }
    run.planVersion++
    return []
  }
  if (!hasGuidedSop(s, run.id) || !['assembling', 'configuring'].includes(run.phase)) return [block('sop.phase', '请先开启步骤练习并进入配制阶段。')]
  const group = s.groups.find(g => g.id === action.payload.groupId && g.runId === run.id)
  if (!group) return [block('sop.group', '请选择当前实验组。')]
  const context = { runId: run.id, groupId: group.id }
  const progress = getSopProgress(s, context)
  if (action.type === 'sop.dmso') {
    if (run.routeMode !== 'R2_hydrolysis' || !['buffer', 'substrates'].includes(progress.current?.id ?? '')) return [block('sop.dmso_locked', '请在R2加入底物前确认DMSO配比。')]
    const c = s.containers.find(c => c.groupId === group.id && c.runId === run.id)
    if ((c?.solventVolumesUl.DMSO?.value ?? 0) > 0) return [block('sop.dmso_locked', '已加入DMSO，不能改写原有配方选择。')]
  }
  if (action.type === 'sop.inoculation') {
    if (!run.routeMode.startsWith('R3_') || group.kind !== 'complete' || progress.current?.id !== 'cells' || action.payload.strainId !== rules.R3_Niu2024.production_strain) return [block('sop.inoculation_invalid', '请在完整组接种步骤记录BS400G；无细胞对照无需接种。')]
    group.preparation.cellsPresent = true
  }
  if (action.type === 'sop.conditions') {
    const p = action.payload
    const definition = getSopDefinition(run.routeMode)
    const c = s.containers.find(c => c.groupId === group.id && c.runId === run.id)
    if (progress.current?.id !== 'conditions' || !c?.mixed || c.nominalVolumeUl.value === null || !close(c.nominalVolumeUl.value, c.targetVolumeUl)) return [block('sop.conditions_order', '请先补齐本组试剂、补足目标体积并完成混匀。')]
    if (!p.equipmentPlaced || p.temperatureC !== definition.temperatureC || definition.ph !== null && p.ph !== definition.ph) return [block('sop.conditions_mismatch', '本次文献步骤练习请按参考温度、pH设置，并确认容器已放入设备。')]
    if (definition.ph === null && (p.ph !== null || !p.note)) return [block('sop.missing_ph', '摇瓶pH未明确，请保持待确认并填写缺项说明。')]
    group.preparation = { containerReady: true, substratePresent: true, conditionsConfigured: true,
      enzymePresent: !run.routeMode.startsWith('R3_') && group.kind === 'complete', cellsPresent: run.routeMode.startsWith('R3_') && group.kind === 'complete' }
  }
  run.planVersion++
  return []
}
