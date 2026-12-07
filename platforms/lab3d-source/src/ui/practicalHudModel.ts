import type { DeepReadonly, LabSnapshot, WorkbenchContext } from '../lab/types.ts'
import { calculateLedgerReadouts } from '../lab/ledger.ts'
import { sopDmsoPercent } from '../lab/sop.ts'
import { isEditingPhase } from '../lab/guards.ts'
import { primaryContainer } from '../interaction/presets.ts'
import type { ContainerLedger, ScientificValue } from '../lab/types.ts'
import type { GuideState } from '../teaching/steps.ts'
import { stateLabel, substanceLabel, valueReason } from './language.ts'

export const groupNames = { complete: '完整实验组', no_enzyme: '无酶对照', no_cells: '无细胞对照' }
export const modeNames = {
  R1_standard: 'R1 标准反应', R1_fed_batch: 'R1 补料反应', R2_hydrolysis: 'R2 芦丁水解',
  R3_shake_flask: 'R3 摇瓶培养', R3_fermenter: 'R3 发酵罐培养',
}
export function virtualTime(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}
export function currentTask(snapshot: DeepReadonly<LabSnapshot>, context: WorkbenchContext): string {
  const run = snapshot.runs.find(r => r.id === context.runId)
  if (!run) return '选择实验路线'
  // 按事件数组的存储顺序取首个到期/进行中事件，并非按时间排序后的最早事件。
  const due = snapshot.timelineEvents.find(e => e.runId === run.id && ['due', 'in_progress'].includes(e.status))
  if (due) return ({ feed: '完成计划补料', enzyme_feed: '完成计划补酶', sample: '采集计划样品', endpoint: '确认实验终点' })[due.type]
  if (run.phase === 'draft') return '核对方案并开始装配'
  const group = snapshot.groups.find(g => g.id === context.groupId && g.runId === run.id)
  const ledger = snapshot.containers.find(c => c.groupId === context.groupId && c.runId === run.id && !snapshot.parallelSources.some(p => p.containerId === c.id))
  if (isEditingPhase(run.phase)) {
    if (!ledger) return '填写反应体积与器材'
    if (ledger.nominalVolumeUl.value === 0) return '选择试剂并按方案加样'
    if (!ledger.mixed) return '核对加样并混匀'
    if (!group?.preparation.conditionsConfigured) return '核对并记录反应条件'
    return run.phase === 'assembling' ? '进入条件设置' : '检查启动条件'
  }
  return ({ ready: '启动实验', running: '观察反应与计划取样', finished: '核对样品与分析依据', aborted: '整理实验记录' } as Record<string, string>)[run.phase] ?? '核对当前实验'
}
export interface OperationEntry { id: string; text: string; wallTime: string; virtualTime: string }
export function operationEntries(snapshot: DeepReadonly<LabSnapshot>, context: WorkbenchContext): OperationEntry[] {
  const containerIds = new Set([...snapshot.containers, ...snapshot.sampleLedgers].filter(c => c.runId === context.runId && c.groupId === context.groupId).map(c => c.id))
  const samples = new Set(snapshot.samples.filter(s => s.runId === context.runId && s.groupId === context.groupId).map(s => s.id))
  const group = snapshot.groups.find(g => g.id === context.groupId && g.runId === context.runId)
  const label = group ? groupNames[group.kind] : '当前组'
  return snapshot.operationHistory.filter(o => o.result.accepted && o.action.runId === context.runId).flatMap(o => {
    const p = typeof o.action.payload === 'object' && o.action.payload !== null ? o.action.payload as Record<string, unknown> : {}
    if (typeof p.groupId === 'string' && p.groupId !== context.groupId) return []
    if (typeof p.containerId === 'string' && !containerIds.has(p.containerId)) return []
    if (typeof p.sourceContainerId === 'string' && !containerIds.has(p.sourceContainerId)) return []
    if (typeof p.sampleId === 'string' && !samples.has(p.sampleId)) return []
    if (typeof p.eventId === 'string') {
      const event = snapshot.timelineEvents.find(e => e.id === p.eventId)
      if (event && event.targetId !== context.runId && !containerIds.has(event.targetId) && !samples.has(event.targetId)) return []
    }
    const lot = snapshot.reagentLots.find(l => l.id === p.lotId)
    const labels: Record<string, string> = {
      'interaction.enroll': '开启原位操作练习',
      'interaction.retrieve': label + '从冰盒取用酶液',
      'interaction.aspirate': label + '准备吸液，等待排液',
      'interaction.discard': label + '取消待排液',
      'interaction.place': label + '放入对应设备',
      'analysis.gap': '记录分析依据缺项',
      'sop.enroll': '开始文献步骤练习', 'sop.conditions': '确认设备设定与反应条件', 'sop.inoculation': '记录工程菌接种依据', 'sop.dmso': '确认DMSO配方选择',
      'run.create': '建立实验记录', 'run.reset': '重置当前实验', 'ledger.configure': '确认本组反应体积与器材',
      'ledger.mix': label + '完成混匀', 'group.prepare': label + '确认配制与反应条件',
      'sample.plan': '记录取样计划', 'sample.collect': label + '完成取样',
      'sample.startQuench': '开始样品终止处理', 'sample.completeQuench': '完成样品终止处理',
      'sample.process': '记录样品前处理', 'sample.split': '完成分样',
      'timeline.execute': '完成计划操作', 'timeline.begin': '开始计划操作',
      'timeline.skip': '记录计划偏差', 'timeline.plan': '确认实验时间安排',
      'analysis.importSignal': '导入样品信号', 'analysis.calculate': '核对并计算样品结果',
    }
    let text = labels[o.action.type]
    if (o.action.type === 'timeline.plan') {
      text = p.teachingPlan && typeof p.teachingPlan === 'object' && 'status' in p.teachingPlan && p.teachingPlan.status === 'confirmed' ?
        '确认本次实验时间安排' : '保存操作计划草稿'
    }
    if (o.action.type === 'sample.quickCollect') text = label + '取样 ' + (typeof p.volumeUl === 'number' ? p.volumeUl + ' μL' : '（体积待确定）')
    if (o.action.type === 'interaction.aspirate') text = label + '准备吸取 ' + p.volumeUl + ' μL（待排液）'
    if (o.action.type === 'sop.conditions') text = label + '记录设备设定 ' + p.temperatureC + '°C' + (p.ph === null ? '，pH待确认' : '，pH ' + p.ph)
    if (o.action.type === 'sop.dmso') text = label + '采用DMSO配比 ' + p.percent + '%（已记录选用依据）'
    if (o.action.type === 'ledger.add') text = '向' + label + '加入 ' + (typeof p.volumeUl === 'number' ? p.volumeUl + ' μL ' : '') + (lot?.reagentId ?? '试剂')
    if (o.action.type === 'run.transition') text = '实验阶段：' + stateLabel(String(p.nextPhase))
    if (o.action.type === 'timeline.control') text = ({ pause: '暂停实验计时', resume: '继续实验计时', speed: '调整实验计时倍率', jump: '推进至下一计划时点' } as Record<string, string>)[String(p.command)]
    if (!text) {
      if (o.action.type.startsWith('sample.')) text = '更新样品处理记录'
      else if (o.action.type.startsWith('analysis.')) text = '更新分析记录'
      else text = '保存实验操作'
    }
    const wallTime = o.occurredAt && Number.isFinite(Date.parse(o.occurredAt)) ?
      new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Shanghai' }).format(new Date(o.occurredAt)) : '时间未记录'
    return [{ id: o.action.id, text, wallTime, virtualTime: virtualTime(o.atVirtualMs) }]
  })
}

export interface NotebookReading { label: string; text: string; reason: string }
const numberText = (n: number) => new Intl.NumberFormat('zh-CN', { maximumSignificantDigits: 6 }).format(n)
/** 仅控制展示精度；数值与记账仍由既有账本负责。 */
export function reading(label: string, value: DeepReadonly<ScientificValue> | undefined): NotebookReading {
  let text = '待确定'
  let reason = '尚无相应配制记录'
  if (value?.status === 'known' && value.value !== null && Number.isFinite(value.value)) {
    text = numberText(value.value) + ' ' + value.unit
    reason = ''
  } else if (value) {
    reason = valueReason({ reasonCodes: [...value.reasonCodes] })
  }
  return { label, text, reason }
}
export function notebookReadings(snapshot: DeepReadonly<LabSnapshot>, context: WorkbenchContext) {
  const c = primaryContainer(snapshot, context)
  const run = snapshot.runs.find(r => r.id === context.runId)
  if (!c || !run) return { metrics: [reading('总体积', undefined)], concentrations: [] as NotebookReading[], reactionStarted: false, budgetNote: '配方预算待确定' }
  const values = calculateLedgerReadouts(structuredClone(c) as ContainerLedger)
  const history = snapshot.operationHistory.filter(o => o.result.accepted && o.action.runId === run.id)
  const recent = history.slice(history.findLastIndex(o => o.action.type === 'run.reset') + 1)
  const reactionStarted = c.compositionStatus === 'reaction_unknown' || run.phase === 'running' || run.phase === 'finished' ||
    recent.some(o => o.action.type === 'run.transition' && typeof o.action.payload === 'object' && o.action.payload !== null &&
      'nextPhase' in o.action.payload && o.action.payload.nextPhase === 'running')
  const percent = sopDmsoPercent(snapshot, context)
  const budget = c.dmsoBudgetUl ?? (percent === null ? null : c.targetVolumeUl * percent / 100)
  const budgetReading: NotebookReading = {
    label: '配方DMSO预算', text: budget === null ? '待确定' : numberText(budget) + ' μL',
    reason: budget === null ? '本次配方尚未确认DMSO用量依据' : '',
  }
  const analyte = run.routeMode === 'R2_hydrolysis' ? 'rutin' : 'quercetin'
  const ids = [...new Set([analyte, ...Object.keys(values.soluteConcentrationsMm)])]
  let concentrations: NotebookReading[]
  if (reactionStarted) {
    concentrations = [{ label: '反应后实际浓度', text: '待确定', reason: '需取样分析；配制浓度不能代表实时底物或产物浓度' }]
  } else if (ids.length) {
    concentrations = ids.map(id => reading(substanceLabel(id) + ' · 名义配制浓度', values.soluteConcentrationsMm[id]))
  } else {
    concentrations = [reading('名义配制浓度', undefined)]
  }
  return {
    metrics: [reading('总体积', values.nominalVolumeUl), { label: '目标配制体积', text: numberText(c.targetVolumeUl) + ' μL', reason: '' },
      reading('DMSO当前比例', values.dmsoPercent), budgetReading, reading('DMSO已带入', values.dmsoVolumeUl)],
    concentrations, reactionStarted,
    budgetNote: run.routeMode === 'R1_fed_batch' ? '初始配方参考；后续补料预算须按计划核对，不作为全程耐受上限。' : '按所选配方核对最终用量，不作为普遍耐受上限。',
  }
}
export function currentSample(snapshot: DeepReadonly<LabSnapshot>, context: WorkbenchContext, preferredId: string | null, processing: boolean) {
  const samples = snapshot.samples.filter(s => s.runId === context.runId && s.groupId === context.groupId && s.collectedAtMs !== null)
  return samples.find(s => s.id === preferredId) ?? (processing ? samples.at(-1) : undefined) ?? null
}
export interface CurrentTool { id: string; label: string; status: string }
/** 既有当前步骤的视图，不构成独立SOP或完成判定。 */
export function currentStepTools(snapshot: DeepReadonly<LabSnapshot>, context: WorkbenchContext, guide: GuideState,
  sceneItems: readonly { id: string; label: string }[]): CurrentTool[] {
  const ids = new Set<string>()
  const labels = new Map<string, string>()
  const a = guide.addition
  const dosing = !!a && ['choose', 'volume', 'retrieve', 'aspirate', 'dispense'].includes(guide.currentSmallStepId ?? '')
  if (guide.goalEntityId) ids.add(guide.goalEntityId)
  if (dosing) {
    for (const lot of a.candidates) {
      ids.add('reagent:' + lot.id)
      labels.set('reagent:' + lot.id, lot.label)
    }
    if (a.pending && a.lotId) {
      ids.add('reagent:' + a.lotId)
      labels.set('reagent:' + a.lotId, a.reagentName)
    }
    ids.add('pipette')
    ids.add('tip-box')
    ids.add('reaction')
    if (a.candidates.some(l => snapshot.reagentLots.find(r => r.id === l.id)?.activities.length)) ids.add('ice-box')
  } else if (guide.currentStepId === 'conditions' || guide.currentStepId === 'start') {
    ids.add('reaction')
    ids.add('equipment')
  } else if (guide.currentStepId === 'sampling') {
    ids.add('reaction')
    ids.add('equipment')
    ids.add('sample-rack')
  } else if (guide.currentStepId === 'processing') {
    for (const id of ['sample-rack', 'quench', 'prep-station', 'filter']) ids.add(id)
  } else if (guide.currentStepId === 'analysis') {
    ids.add('sample-rack')
    ids.add('hplc')
  }
  const c = primaryContainer(snapshot, context)
  return [...ids].flatMap(id => {
    const scene = sceneItems.find(i => i.id === id)
    const label = labels.get(id) ?? scene?.label
    if (!label) return []
    const added = id.startsWith('reagent:') ?
      c?.transfers.filter(t => t.direction === 'input' && t.lotId === id.slice(8)).reduce((sum, t) => sum + t.volumeUl, 0) : undefined
    let status: string
    if (added === undefined) {
      status = id === guide.goalEntityId ? '当前对象' : '本步器材'
    } else if (added > 0) {
      status = '已加 ' + numberText(added) + ' μL'
    } else {
      status = '待取用'
    }
    return [{ id, label, status }]
  })
}
export function taskSentence(guide: GuideState, groupLabel: string): { instruction: string; success: string } {
  const a = guide.addition
  const volume = a?.pending ? a.pendingVolumeUl : a?.volumeUl
  const dose = volume === null || volume === undefined ? '所选体积' : numberText(volume) + ' μL'
  if (a?.enrolled) {
    if (guide.currentSmallStepId === 'aspirate') {
      return { instruction: '吸取' + dose + a.reagentName + '，准备加入' + groupLabel + '反应管', success: '吸液成功后显示待排液，容器体积尚不增加。' }
    }
    if (guide.currentSmallStepId === 'dispense') {
      return { instruction: '将' + dose + a.reagentName + '排入' + groupLabel + '反应管', success: '成功后已加入量与库存同步更新，液面上升。' }
    }
    if (guide.currentSmallStepId === 'volume') {
      return { instruction: '为' + a.reagentName + '选择本次移液量，再吸取到移液器', success: '量程仅作操作准备；排液成功后才计入反应管。' }
    }
    if (guide.currentSmallStepId === 'choose') {
      return { instruction: '选择本步' + a.reagentName + '，准备向' + groupLabel + '加样', success: '选中后器材高亮，库存与容器保持原量。' }
    }
  }
  const success: Record<string, string> = {
    mix: '成功后记录已混匀，进入设备装载。',
    place: '成功后记录本组容器已放入设备。',
    commit: '成功后显示已设定；设定值不代表传感器实测。',
    start: '审核通过后启动本实验计时，保留各组独立记录。',
    samples: '取样成功后显示样品编号、来源组与实际取样时点。',
    process: '按当前样品逐项记录终止与前处理，不代替其他计划样品。',
    analysis: '分别核对信号、标曲与前处理；记录缺项不代表分析合格。',
  }
  return { instruction: guide.instruction, success: success[guide.currentSmallStepId ?? ''] ?? '操作被接受后更新实验记录；查看与定位不计为完成。' }
}
