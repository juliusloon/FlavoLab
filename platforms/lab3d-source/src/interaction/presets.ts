import type { ActionEnvelope, ContainerLedger, DeepReadonly, LabSnapshot, ReagentLot, WorkbenchContext } from '../lab/types.ts'
import { previewAddition } from '../lab/ledger.ts'
import { selectableLots, validateSopAddition, rolesForLot } from '../lab/sop.ts'
import { isEditingPhase } from '../lab/guards.ts'

export interface PresetAddition { volumeUl: number; enabled: boolean; reason: string; action: ActionEnvelope | null }
export function primaryContainer(snapshot: DeepReadonly<LabSnapshot>, context: WorkbenchContext) {
  return snapshot.containers.find(c => c.runId === context.runId && c.groupId === context.groupId && !snapshot.parallelSources.some(p => p.containerId === c.id))
}
export function studentReagentName(lot: DeepReadonly<ReagentLot>): string {
  const names = { buffer: '缓冲液', quercetin: '槲皮素', sucrose: '蔗糖', udp: 'UDP', ugt: 'AtUGT78D2', sus: 'GmSUS',
    rutin: '芦丁', rhamnosidase: '鼠李糖苷酶', dmso: 'DMSO', water: '纯水', medium: '培养基' }
  const role = rolesForLot(lot)[0]
  return role ? names[role] : lot.solvents.some(s => s.solventId === 'methanol') ? '甲醇' :
    lot.reagentId.replace(/教学|模拟|教师任务|算术/g, '').replace(/（.*?）/g, '').trim() || '试剂'
}
export function presetReason(ruleId: string): string {
  if (ruleId.startsWith('sop.order') || ruleId === 'sop.control') return '请先完成当前步骤，并核对实验组。'
  if (ruleId === 'sop.dmso_choice') return '请先选择本次采用的文献方案。'
  if (ruleId.startsWith('sop.') && /exceeded/.test(ruleId)) return '该档位超过本步骤需要的用量。'
  if (/stock|inventory/.test(ruleId)) return '当前试剂不足，请联系教师补充。'
  if (/capacity|working|target_exceeded/.test(ruleId)) return '该档位超过当前容器的允许用量。'
  if (/dmso/.test(ruleId)) return '该档位不符合本组配方，请选择其他档位。'
  if (/out_of_range|invalid_range/.test(ruleId)) return '该档位不适用于当前移液器。'
  if (/unknown|unapproved|unquantifiable|physical_form/.test(ruleId)) return '试剂资料尚未确认，请联系教师核对。'
  if (/phase/.test(ruleId)) return '当前阶段不能直接加样，请按任务指引操作。'
  return '此档位暂不可用，请核对当前任务。'
}
export function createAdditionPresets(snapshot: DeepReadonly<LabSnapshot>, context: WorkbenchContext, lotId: string, intentId: string): PresetAddition[] {
  const run = snapshot.runs.find(r => r.id === context.runId)
  const container = primaryContainer(snapshot, context)
  const lot = selectableLots(snapshot, context.runId).find(l => l.id === lotId)
  const target = container?.targetVolumeUl ?? 100
  const volumes = target <= 200 ? [5, 10, 20, 50] : target <= 2000 ? [5, 10, 20, 50, 100, 200, 500] :
    target <= 20000 ? [10, 50, 100, 200, 500, 1000, 5000] : [10, 50, 1000, 10000, 50000, 100000, 500000]
  return volumes.map(volumeUl => {
    let reason = ''
    if (!run || !container || !lot) reason = '请先开启已确认方案的实验。'
    else if (!isEditingPhase(run.phase)) reason = '当前阶段不能直接加样，请按任务指引操作。'
    else {
      const issues = validateSopAddition(snapshot, run.id, container.id, lot.id, volumeUl)
      const preview = previewAddition(structuredClone(container) as ContainerLedger, structuredClone(lot) as ReagentLot, volumeUl, snapshot.ledgerPolicies[container.id])
      const issue = [...issues, ...preview.issues].find(i => i.severity === 'block')
      if (issue) reason = presetReason(issue.ruleId)
    }
    return { volumeUl, enabled: !reason, reason, action: !reason && run && container && lot ? {
      id: intentId + '-' + volumeUl, type: 'ledger.add', runId: run.id, expectedRevision: run.revision,
      payload: { containerId: container.id, lotId: lot.id, volumeUl, expectedLedgerRevision: container.revision, expectedStockVolumeUl: lot.availableVolumeUl },
    } : null }
  })
}
