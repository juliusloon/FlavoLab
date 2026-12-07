import type { DeepReadonly, LabSnapshot, WorkbenchContext, SampleRecord } from '../lab/types.ts'
import { primaryContainer } from '../interaction/presets.ts'
import { volumeControlModel } from '../interaction/volumeControl.ts'
import { sampleProtocol } from '../lab/samples.ts'
import { renderVolumeInput } from './volumeInput.ts'
export function samplingVolumeModel(s: DeepReadonly<LabSnapshot>, ctx: WorkbenchContext, value: number | null) {
  const run = s.runs.find(r => r.id === ctx.runId)
  const c = primaryContainer(s, ctx)
  const known = c?.nominalVolumeUl.status === 'known' ? c.nominalVolumeUl.value : null
  const enabled = run?.phase === 'running' && run.dataKind === 'teaching_fixture' && known !== null
  const model = volumeControlModel({
    value,
    presets: [10, 20, 100].map(volumeUl => ({ volumeUl, enabled: enabled && volumeUl <= known!, reason: '当前反应液不足，或取样量尚未确认。' })),
    remaining: known, enabled, pending: false,
  })
  if (!enabled) model.reason = run?.phase !== 'running' ? '请先启动反应，再按计划取样。' : '当前取样量或来源待教师确认。'
  return model
}
export function protocolVolumeReference(s: DeepReadonly<LabSnapshot>, ctx: WorkbenchContext, sampleId: string | null) {
  const sample = s.samples.find(v => v.id === sampleId && v.runId === ctx.runId && v.groupId === ctx.groupId) ??
    s.samples.findLast(v => v.runId === ctx.runId && v.groupId === ctx.groupId)
  if (!sample) return ''
  const protocol = sampleProtocol(structuredClone(sample) as SampleRecord)
  if (sample.status === 'collected' && protocol.methanolVolumeUl !== null) {
    const model = volumeControlModel({ value: protocol.methanolVolumeUl, presets: [], pending: false, enabled: false })
    model.reason = '仅标准100 μL样品采用固定400 μL甲醇协议；不能套用于其他体积。'
    return renderVolumeInput(model, 'protocol', sample.id, { label: '协议甲醇量', purpose: 'reference' })
  }
  const next = protocol.requiredSteps[sample.processingStepIds.length]
  if (next === 'methanol_reconstitution') {
    const model = volumeControlModel({ value: null, presets: [], pending: false, enabled: false })
    model.reason = '复溶体积与回收依据待确认；可保存流程演练，定量资格保持受限。'
    return renderVolumeInput(model, 'protocol', sample.id, { label: '甲醇复溶体积', purpose: 'reference' })
  }
  return ''
}
