import type { ActionEnvelope, DeepReadonly, InteractionAction, LabAction, LabSnapshot, LedgerAddition, RunState, ValidationIssue, WorkbenchContext } from './types.ts'
import { getSopProgress, hasGuidedSop, validateSopAddition } from './sop.ts'
import { previewAddition } from './ledger.ts'
import { isPlainRecord, isEditingPhase } from './guards.ts'

const id = (p: unknown): p is string => typeof p === 'string' && p.trim().length > 0 && p.length <= 500
const block = (ruleId: string, message: string): ValidationIssue[] => [{ ruleId, severity: 'block', message }]
export const isInteractionAction = (a: LabAction): a is ActionEnvelope & InteractionAction => a.type.startsWith('interaction.')

export function decodeInteractionAction(a: ActionEnvelope): ActionEnvelope & InteractionAction | null {
  const p = a.payload
  if (!isPlainRecord(p)) return null
  const base = { id: a.id, runId: a.runId, expectedRevision: a.expectedRevision }
  if (a.type === 'interaction.enroll' && p.version === 1) return { ...base, type: a.type, payload: { version: 1 } }
  if (a.type === 'interaction.retrieve' && id(p.groupId) && id(p.lotId)) return { ...base, type: a.type, payload: { groupId: p.groupId, lotId: p.lotId } }
  if (a.type === 'interaction.discard' && id(p.groupId)) return { ...base, type: a.type, payload: { groupId: p.groupId } }
  if (a.type === 'interaction.place' && id(p.groupId) && id(p.deviceId)) return { ...base, type: a.type, payload: { groupId: p.groupId, deviceId: p.deviceId } }
  if (a.type === 'interaction.aspirate' && id(p.containerId) && id(p.lotId) &&
      typeof p.volumeUl === 'number' && Number.isFinite(p.volumeUl) && p.volumeUl > 0 &&
      Number.isSafeInteger(p.expectedLedgerRevision) &&
      (p.expectedStockVolumeUl === null || typeof p.expectedStockVolumeUl === 'number' && Number.isFinite(p.expectedStockVolumeUl))) {
    return { ...base, type: a.type, payload: { containerId: p.containerId, lotId: p.lotId, volumeUl: p.volumeUl, expectedLedgerRevision: p.expectedLedgerRevision as number, expectedStockVolumeUl: p.expectedStockVolumeUl } }
  }
  return null
}
export function manipulationState(s: DeepReadonly<LabSnapshot>, ctx: WorkbenchContext) {
  const own = s.operationHistory.filter(o => o.action.runId === ctx.runId && o.result.accepted)
  const enabled = own.some(o => o.action.type === 'interaction.enroll')
  const recent = own.slice(own.findLastIndex(o => o.action.type === 'run.reset') + 1)
  const retrieved: string[] = []
  let pending: (LedgerAddition & { operationId: string; planVersion: number }) | null = null
  let placed = false
  for (const op of recent) {
    const p = op.action.payload
    if (!isPlainRecord(p)) continue
    if (op.action.type === 'interaction.retrieve' && p.groupId === ctx.groupId && id(p.lotId) && !retrieved.includes(p.lotId)) retrieved.push(p.lotId)
    if (op.action.type === 'interaction.place' && p.groupId === ctx.groupId) placed = true
    if (op.action.type === 'interaction.discard' && p.groupId === ctx.groupId) pending = null
    if (op.action.type === 'interaction.aspirate') {
      const decoded = decodeInteractionAction(op.action)
      if (decoded?.type === 'interaction.aspirate' && s.containers.some(c => c.id === decoded.payload.containerId && c.runId === ctx.runId && c.groupId === ctx.groupId)) pending = { ...decoded.payload, operationId: op.action.id, planVersion: op.planVersion }
    }
    if (op.action.type === 'ledger.add' && pending && p.aspirationOperationId === pending.operationId) pending = null
  }
  return { enabled, retrieved, pending, placed }
}
export function validateInteractionAction(s: LabSnapshot, run: RunState, a: ActionEnvelope & InteractionAction): ValidationIssue[] {
  if (a.type === 'interaction.enroll') {
    if (run.dataKind !== 'teaching_fixture' || !hasGuidedSop(s, run.id) || !['draft', 'assembling'].includes(run.phase) || s.containers.some(c => c.runId === run.id && c.transfers.length)) return block('interaction.enrollment', '请在尚未加样的独立步骤练习中开启原位操作。')
    if (s.operationHistory.some(o => o.action.runId === run.id && o.action.type === a.type)) return block('interaction.enrolled', '本实验已开启原位操作。')
    return []
  }
  if (!isEditingPhase(run.phase)) return block('interaction.phase', '请在配制阶段完成取用、吸液和设备装配。')
  const container = a.type === 'interaction.aspirate' ? s.containers.find(c => c.id === a.payload.containerId && c.runId === run.id) : null
  const groupId = a.type === 'interaction.aspirate' ? container?.groupId : a.payload.groupId
  if (!groupId || !s.groups.some(g => g.id === groupId && g.runId === run.id)) return block('interaction.group', '操作对象不属于当前实验组。')
  const ctx = { runId: run.id, groupId }
  const state = manipulationState(s, ctx)
  if (!state.enabled) return block('interaction.not_enabled', '请新建原位操作练习。')
  if (a.type === 'interaction.retrieve') {
    const lot = s.reagentLots.find(l => l.id === a.payload.lotId)
    if (!lot?.activities.length || getSopProgress(s, ctx).current?.id !== 'enzymes' || !getSopProgress(s, ctx).recommendedLotIds.includes(lot.id)) return block('interaction.enzyme_order', '请先完成缓冲液和底物步骤；无酶对照无需取酶。')
    if (state.retrieved.includes(lot.id)) return block('interaction.retrieved', '本组已取用此批次酶液，请用移液器吸取。')
    return []
  }
  if (a.type === 'interaction.discard') return state.pending ? [] : block('interaction.empty', '移液器尚无待排液操作。')
  if (a.type === 'interaction.place') {
    let expected: string
    if (run.routeMode.startsWith('R1_')) expected = 'R1_incubator'
    else if (run.routeMode === 'R2_hydrolysis') expected = 'R2_water_bath'
    else if (run.routeMode === 'R3_shake_flask') expected = 'R3_shaker'
    else expected = 'R3_fermenter_control_cabinet'
    const c = s.containers.find(c => c.runId === run.id && c.groupId === groupId)
    const p = getSopProgress(s, ctx)
    if (a.payload.deviceId !== expected || p.current?.id !== 'conditions' || !c?.mixed || (c.nominalVolumeUl.value === null || Math.abs(c.nominalVolumeUl.value - c.targetVolumeUl) > 1e-8 * Math.max(1, c.targetVolumeUl))) return block('interaction.placement', '请先完成本组加样、补液与混匀，再放入对应设备。')
    if (state.placed) return block('interaction.placed', '当前组容器已放入设备。')
    return []
  }
  if (!container) return block('interaction.container', '请核对吸液目标容器。')
  if (state.pending) return block('interaction.loaded', '请先完成排液或弃液，不能重复吸液。')
  const p = a.payload
  const lot = s.reagentLots.find(l => l.id === p.lotId)
  if (!lot || container.revision !== p.expectedLedgerRevision || lot.availableVolumeUl !== p.expectedStockVolumeUl) return block('interaction.preview_stale', '账本或库存已变化，请重新选择当前批次。')
  if (run.routeMode.startsWith('R1_') && lot.activities.length && !state.retrieved.includes(lot.id)) return block('interaction.cold_handling', '请先从冰盒取用此批次酶液，再用移液器吸取；这是教学取用步骤，不是温度测量。')
  const issues = validateSopAddition(s, run.id, container.id, lot.id, p.volumeUl)
  if (issues.length) return issues
  return previewAddition(container, lot, p.volumeUl, s.ledgerPolicies[container.id]).issues
}
export function validateImmersiveAddition(s: LabSnapshot, run: RunState, p: LedgerAddition): ValidationIssue[] {
  const c = s.containers.find(c => c.id === p.containerId && c.runId === run.id)
  if (!c) return []
  const state = manipulationState(s, { runId: run.id, groupId: c.groupId })
  if (!state.enabled) return []
  const pending = state.pending
  if (!pending || p.aspirationOperationId !== pending.operationId) return block('interaction.aspiration_required', '请先选择量程并吸液，再移至本组反应容器排液。')
  if (pending.planVersion !== run.planVersion || pending.containerId !== p.containerId || pending.lotId !== p.lotId || pending.volumeUl !== p.volumeUl || pending.expectedLedgerRevision !== p.expectedLedgerRevision || pending.expectedStockVolumeUl !== p.expectedStockVolumeUl) return block('interaction.transfer_changed', '本次吸液依据已变化，请弃液并重新吸取。')
  return []
}

export function validateImmersiveConditions(s: LabSnapshot, run: RunState, groupId: string, rpm: number | null | undefined): ValidationIssue[] {
  const state = manipulationState(s, { runId: run.id, groupId })
  if (!state.enabled) return []
  if (!state.placed) return block('interaction.not_placed', '请先将本组反应容器放入对应设备，再确认条件。')
  if (run.routeMode === 'R3_fermenter' && (rpm === undefined || rpm === null || !Number.isFinite(rpm) || rpm < 600 || rpm > 900)) return block('interaction.rpm', '请核对发酵罐搅拌设定，文献操作范围为600–900 rpm；设定不等于实测转速。')
  return []
}
