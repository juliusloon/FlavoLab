import { getSopDefinition } from '../lab/sopDefinitions.ts'
import type { DeepReadonly, LabSnapshot, WorkbenchContext } from '../lab/types.ts'
import { getSopProgress, selectableLots, rolesForLot, sopDmsoPercent } from '../lab/sop.ts'
import { manipulationState } from '../lab/interactionProtocol.ts'
import { createAdditionPresets, primaryContainer, studentReagentName } from '../interaction/presets.ts'

export function currentAdditionLot(s: DeepReadonly<LabSnapshot>, ctx: WorkbenchContext, entityId: string) {
  const lots = selectableLots(s, ctx.runId)
  if (entityId.startsWith('reagent:')) return lots.find(l => l.id === entityId.slice(8)) ?? null
  const recommended = getSopProgress(s, ctx).recommendedLotIds
  return lots.find(l => l.id === recommended[0]) ?? null
}
export interface AdditionGuide {
  plannedRemainingUl: number | null
  suggestedVolumeUl: number | null
  addedFromLotUl: number | null
  sourceLabel: string
  doseReason: string
  enrolled: boolean
  lotId: string | null
  reagentName: string
  candidates: Array<{ id: string; label: string }>
  volumeUl: number | null
  presets: Array<{ volumeUl: number; enabled: boolean; reason: string }>
  pending: boolean
  pendingVolumeUl: number | null
  canAspirate: boolean
  canDispense: boolean
  canDiscard: boolean
  missing: string[]
  containerVolumeUl: number | null
  targetVolumeUl: number | null
}
/** 只读预览投影，绝不提交任何返回的预设动作。 */
export function getAdditionGuide(s: DeepReadonly<LabSnapshot>, ctx: WorkbenchContext, entityId: string, volumeUl: number | null): AdditionGuide {
  const run = s.runs.find(r => r.id === ctx.runId)
  const transfer = manipulationState(s, ctx)
  const container = primaryContainer(s, ctx)
  const recommended = getSopProgress(s, ctx).recommendedLotIds
  const lots = selectableLots(s, ctx.runId)
  const selectedLot = currentAdditionLot(s, ctx, entityId)
  let lot = lots.find(l => l.id === recommended[0]) ?? selectedLot
  if (transfer.pending) lot = lots.find(l => l.id === transfer.pending!.lotId) ?? null
  else if (recommended.includes(selectedLot?.id ?? '')) lot = selectedLot
  if (!transfer.pending && selectedLot?.id !== lot?.id) volumeUl = null
  const presets = lot
    ? createAdditionPresets(s, ctx, lot.id, 'guide-preview').map(({ volumeUl, enabled, reason }) => ({ volumeUl, enabled, reason }))
    : []
  const missing: string[] = []
  const editing = !!run && ['assembling', 'configuring'].includes(run.phase)
  if (!transfer.enabled) missing.push('请开始／新建原位操作练习，已有记录保留。')
  if (!container) missing.push('当前组尚未准备反应容器。')
  if (!lot) missing.push('请先选择当前步骤的试剂。')
  const selected = presets.find(p => p.volumeUl === volumeUl)
  const cold = run?.routeMode.startsWith('R1_') && !!lot?.activities.length && !transfer.retrieved.includes(lot.id)
  if (!transfer.pending && volumeUl === null) missing.push('请选择本批次的移液量程。')
  if (!transfer.pending && volumeUl !== null && !selected?.enabled) {
    missing.push(selected?.reason ?? '请重新选择当前批次的可用量程。')
  }
  if (cold) missing.push('请先从冰盒取用本步酶液。')
  const p = transfer.pending
  const stock = p ? s.reagentLots.find(l => l.id === p.lotId) : null
  const fresh = !!p && !!container && container.id === p.containerId &&
    container.revision === p.expectedLedgerRevision && stock?.availableVolumeUl === p.expectedStockVolumeUl &&
    run?.planVersion === p.planVersion
  if (p && !fresh) missing.push('账本已更新，请先弃液，再重新选择当前批次和量程。')
  const values: number[] = []
  const known = (v: { readonly value: number | null; readonly status: string } | undefined) => {
    if (!v) return 0
    return v.status === 'known' ? v.value : null
  }
  if (run && container && lot) {
    for (const requirement of getSopDefinition(run.routeMode).requirements) {
      const stock = requirement.enzymeId
        ? lot.activities.find(v => v.enzymeId === requirement.enzymeId)?.activityMuPerMl
        : lot.solutes.find(v => v.substanceId === requirement.substanceId)?.concentrationMm
      const prior = known((requirement.enzymeId ? container.enzymeActivitiesMu : container.soluteAmountsNmol)[requirement.enzymeId ?? requirement.substanceId ?? ''])
      const concentration = requirement.targetActivityMuPerMl ?? requirement.targetConcentrationMm
      if (stock !== undefined && stock !== null && stock > 0 && prior !== null && concentration !== undefined) {
        values.push(Math.max(0, (concentration * container.targetVolumeUl / (requirement.enzymeId ? 1000 : 1) - prior) /
          (stock / (requirement.enzymeId ? 1000 : 1))))
      }
    }
    const role = rolesForLot(lot)[0]
    if ((role === 'water' || role === 'medium') && container.nominalVolumeUl.value !== null) {
      values.push(Math.max(0, container.targetVolumeUl - container.nominalVolumeUl.value))
    }
    if (role === 'dmso') {
      const percent = sopDmsoPercent(s, ctx)
      const fraction = lot.solvents.find(v => v.solventId === 'DMSO')?.volumeFraction
      const prior = known(container.solventVolumesUl.DMSO)
      if (percent !== null && fraction !== undefined && fraction !== null && fraction > 0 && prior !== null) {
        values.push(Math.max(0, (percent * container.targetVolumeUl / 100 - prior) / fraction))
      }
    }
  }
  const consistent = values.length > 0 && values.every(v => Number.isFinite(v) && Math.abs(v - values[0]) <= 1e-8 * Math.max(1, v))
  const plannedRemainingUl = consistent ? values[0] : null
  const suggestedVolumeUl = plannedRemainingUl === null
    ? null
    : presets.filter(p => p.enabled && p.volumeUl <= plannedRemainingUl + 1e-8).at(-1)?.volumeUl ?? null
  const addedFromLotUl = container && lot
    ? container.transfers.filter(t => t.direction === 'input' && t.lotId === lot.id).reduce((sum, t) => sum + t.volumeUl, 0)
    : null
  return {
    plannedRemainingUl, suggestedVolumeUl, addedFromLotUl,
    sourceLabel: run?.dataKind === 'teaching_fixture' ? '教学计划值' : '计划依据待核验',
    doseReason: plannedRemainingUl === null ? '母液参数或计划依据不足，用量保持未知。' : '按当前方案与批次参数计算，不是实测值。',
    enrolled: transfer.enabled, lotId: lot?.id ?? null, reagentName: lot ? studentReagentName(lot) : '试剂待选择',
    candidates: lots.filter(l => recommended.includes(l.id)).map(l => ({ id: l.id, label: studentReagentName(l) })),
    volumeUl, presets: presets.map(p => ({ ...p, enabled: p.enabled && transfer.enabled && !transfer.pending && editing })),
    pending: !!p, pendingVolumeUl: p?.volumeUl ?? null,
    canAspirate: transfer.enabled && editing && !p && !!lot && !!container && !!selected?.enabled && !cold,
    canDispense: transfer.enabled && editing && fresh, canDiscard: transfer.enabled && editing && !!p, missing,
    containerVolumeUl: container?.nominalVolumeUl.value ?? null, targetVolumeUl: container?.targetVolumeUl ?? null,
  }
}
