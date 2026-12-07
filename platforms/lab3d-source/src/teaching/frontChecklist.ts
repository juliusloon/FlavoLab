import type { DeepReadonly, LabSnapshot, WorkbenchContext } from '../lab/types.ts'
import { getSopDefinition } from '../lab/sopDefinitions.ts'
import { getSopProgress, rolesForLot, selectableLots } from '../lab/sop.ts'
import { primaryContainer, studentReagentName } from '../interaction/presets.ts'
export interface FrontChecklistItem {
  entityId: string
  label: string
  plannedUl: number | null
  addedUl: number
  done: boolean
  current: boolean
  source: string
}
/** 以SOP满足度与已接受回执为准，绝不把动画或选中状态当作完成。 */
export function frontChecklist(s: DeepReadonly<LabSnapshot>, ctx: WorkbenchContext): FrontChecklistItem[] {
  const run = s.runs.find(r => r.id === ctx.runId)
  const c = primaryContainer(s, ctx)
  const progress = getSopProgress(s, ctx)
  if (!run || !run.routeMode.startsWith('R1_') || !c || !progress.current ||
    !['assembling', 'configuring'].includes(run.phase)) return []
  const definition = getSopDefinition(run.routeMode)
  const lots = selectableLots(s, run.id)
  const history = s.operationHistory.filter(o => o.action.runId === run.id && o.result.accepted)
  const reset = history.findLastIndex(o => o.action.type === 'run.reset')
  return definition.requirements.filter(r => progress.current!.roles.includes(r.role)).map(req => {
    const candidates = lots.filter(l => rolesForLot(l).includes(req.role))
    const lot = candidates[0]
    const expected = (req.targetActivityMuPerMl ?? req.targetConcentrationMm ?? 0) * c.targetVolumeUl / (req.enzymeId ? 1000 : 1)
    const actual = (req.enzymeId ? c.enzymeActivitiesMu : c.soluteAmountsNmol)[req.enzymeId ?? req.substanceId ?? '']
    const stock = req.enzymeId
      ? lot?.activities.find(a => a.enzymeId === req.enzymeId)?.activityMuPerMl
      : lot?.solutes.find(a => a.substanceId === req.substanceId)?.concentrationMm
    const inputs = c.transfers.filter(t => t.direction === 'input' && candidates.some(l => l.id === t.lotId))
    const proof = history.slice(reset + 1).some(o => {
      const p = o.action.payload
      return o.action.type === 'ledger.add' && typeof p === 'object' && p !== null &&
        'containerId' in p && p.containerId === c.id && 'lotId' in p && candidates.some(l => l.id === p.lotId)
    })
    const done = proof && actual?.status === 'known' && actual.value !== null &&
      Math.abs(actual.value - expected) < 1e-8 * Math.max(1, expected)
    return {
      entityId: lot ? 'reagent:' + lot.id : 'reaction',
      label: lot ? studentReagentName(lot) : req.label,
      plannedUl: candidates.length === 1 && stock !== undefined && stock !== null && stock > 0
        ? expected / (stock / (req.enzymeId ? 1000 : 1)) : null,
      addedUl: inputs.reduce((sum, t) => sum + t.volumeUl, 0),
      done,
      current: !done && !!lot && progress.recommendedLotIds[0] === lot.id,
      source: run.dataKind === 'teaching_fixture' ? '教学计划值' : '计划依据待核验',
    }
  })
}
export function prerequisiteTarget(message: string, fallback: string | null): string {
  if (/冰盒|取酶|酶管/.test(message)) return 'ice-box'
  if (/温度|pH|设备|放入|条件/.test(message)) return 'equipment'
  if (/量程|吸液|排液/.test(message)) return 'pipette'
  if (/混匀|体积|审核/.test(message)) return 'reaction'
  return fallback ?? 'reaction'
}
