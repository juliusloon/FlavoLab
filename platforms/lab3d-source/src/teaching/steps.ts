import { teachingRuleLevels } from './ruleLevels.ts'
import { assessWorkflow, assessAnalysis } from './assessment.ts'
export { assessStep, assessWorkflow, assessAnalysis } from './assessment.ts'
import { requiredGroupIds, validateTeachingPlanStart } from '../lab/teachingPlan.ts'
import { getAdditionGuide, type AdditionGuide } from './additionGuide.ts'
import type { DeepReadonly, LabAction, LabSnapshot, RouteMode, RunPhase, WorkbenchContext, StepAssessment, SampleAnalysisAssessment } from '../lab/types.ts'
import type { InSceneIntent } from '../interaction/inSceneTypes.ts'
import { getAvailableActions } from '../interaction/selection.ts'
import { manipulationState } from '../lab/interactionProtocol.ts'
import { getSopDmsoChoice, getSopProgress, hasGuidedSop, rolesForLot, validateSopStart } from '../lab/sop.ts'
import { getSopDefinition } from '../lab/sopDefinitions.ts'
import { nextDueEvent } from '../lab/timeline.ts'
import { isEditingPhase } from '../lab/guards.ts'
import { guideCopy, guideDisabledReason, additionInstruction } from '../ui/language.ts'

/** 仅做展示声明：不派发、不改账本、不置完成标志。 */
type BusinessActionType = LabAction['type']
export const GUIDE_ACTION_MAP = {
  choose: { actionId: 'reagent.choose', dispatchTypes: [] },
  volume: { actionId: 'reaction.add', dispatchTypes: [] },
  retrieve: { actionId: 'reaction.add', dispatchTypes: ['interaction.retrieve'] },
  aspirate: { actionId: 'reaction.add', dispatchTypes: ['interaction.aspirate'] },
  dispense: { actionId: 'reaction.add', dispatchTypes: ['ledger.add'] },
  mix: { actionId: 'reaction.mix', dispatchTypes: ['ledger.mix'] },
  place: { actionId: 'reaction.place', dispatchTypes: ['interaction.place'] },
  reference: { actionId: 'conditions.open', dispatchTypes: [] },
  commit: { actionId: 'conditions.open', dispatchTypes: ['sop.conditions'] },
  audit: { actionId: 'reaction.review', dispatchTypes: ['run.transition'] },
  start: { actionId: 'reaction.start', dispatchTypes: ['run.transition'] },
  inoculate: { actionId: 'reaction.place', dispatchTypes: ['sop.inoculation'] },
  scheme: { actionId: 'reaction.add', dispatchTypes: ['sop.dmso'] },
  samples: { actionId: 'samples.open', dispatchTypes: ['sample.quickCollect', 'sample.collect'] },
  process: { actionId: 'samples.open', dispatchTypes: ['sample.completeQuench', 'sample.process', 'sample.handoff'] },
  analysis: { actionId: 'hplc.injection', dispatchTypes: ['analysis.calculate', 'analysis.gap'] },
  event: { actionId: 'timeline.open', dispatchTypes: ['timeline.execute'] },
} as const satisfies Record<string, { actionId: string; dispatchTypes: readonly BusinessActionType[] }>

export type GuideIntent =
  | { kind: 'select'; entityId: string }
  | { kind: 'volume'; volumeUl: number }
  | { kind: 'scene'; intent: Extract<InSceneIntent, { kind: 'command' }> }
  | { kind: 'hud'; command: string }
  | { kind: 'group'; groupId: string }
export interface GuideAction {
  id: string
  actionId: string
  label: string
  goalEntityId: string
  enabled: boolean
  disabledReason?: string
  intent: GuideIntent
}
export interface GuideSmallStep {
  id: string
  goalEntityId: string
  actionId: string
  copy: string
  /** null 表示临时UI准备，绝不能据此计为完成。 */
  doneWhen: { dispatchTypes: readonly BusinessActionType[] } | null
}
export interface TeachingStep {
  ruleLevels?: typeof teachingRuleLevels
  id: string
  routeMode: RouteMode
  phase: RunPhase
  title: string
  smallSteps: GuideSmallStep[]
  doneWhen: {
    dispatchTypes: readonly BusinessActionType[]
    scope: 'group' | 'run'
    criterion?: 'sop_evidence' | 'accepted_start' | 'all_required_events' | 'all_required_samples' | 'all_required_reviews'
  }
}
export interface GuideStepState extends TeachingStep {
  assessment?: StepAssessment
  status: 'complete' | 'current' | 'locked' | 'skipped'
  receiptIds: string[]
  goalEntityId: string
}
export interface GuideState {
  analysisStates?: SampleAnalysisAssessment[]
  addition?: AdditionGuide
  context: WorkbenchContext | null
  enabled: boolean
  steps: GuideStepState[]
  currentStepId: string | null
  currentSmallStepId: string | null
  title: string
  instruction: string
  goalEntityId: string | null
  primaryAction: GuideAction | null
  missing: string[]
  /** 此处计数只统计已接受、已提交的实验步骤。 */
  completedCount: number
  preparationNote: string
}
export interface GuidePreparation {
  selectedEntityId?: string
  volumeUl?: number | null
}
/** 数据来自既有SOP（及其文献JSON），不引入额外配方。 */
export function getTeachingSteps(mode: RouteMode): TeachingStep[] {
  const small = (id: keyof typeof GUIDE_ACTION_MAP, goal: string): GuideSmallStep => ({
    id, goalEntityId: goal, actionId: GUIDE_ACTION_MAP[id].actionId, copy: guideCopy[id],
    doneWhen: GUIDE_ACTION_MAP[id].dispatchTypes.length ? { dispatchTypes: GUIDE_ACTION_MAP[id].dispatchTypes } : null,
  })
  let samplingTitle = '运行与取样'
  if (mode.startsWith('R3_')) samplingTitle = '培养、投料与取样'
  else if (mode === 'R1_fed_batch') samplingTitle = '运行、补料与取样'
  let processingTitle = '终止及样品处理'
  if (mode === 'R2_hydrolysis') processingTitle = '独立加热终止及前处理'
  else if (mode.startsWith('R3_')) processingTitle = '样品稳定化及处理'
  return [
    ...getSopDefinition(mode).steps.map(step => {
      let smallSteps: GuideSmallStep[]
      if (step.id === 'conditions') {
        smallSteps = [small('volume', 'pipette'), small('aspirate', 'reagents'), small('dispense', 'reaction'),
          small('mix', 'reaction'), small('place', 'equipment'), small('reference', 'equipment'), small('commit', 'equipment')]
      } else if (step.id === 'cells') {
        smallSteps = [small('inoculate', 'inoculation')]
      } else {
        smallSteps = [small('choose', 'reagents'), small('volume', 'pipette'),
          ...(step.id === 'enzymes' && mode.startsWith('R1_') ? [small('retrieve', 'ice-box')] : []),
          small('aspirate', 'reagents'), small('dispense', 'reaction')]
      }
      let dispatchTypes: BusinessActionType[] = ['ledger.add']
      if (step.id === 'conditions') dispatchTypes = ['sop.conditions']
      else if (step.id === 'cells') dispatchTypes = ['sop.inoculation']
      return {
        ruleLevels: teachingRuleLevels, id: step.id, routeMode: mode, phase: 'assembling' as const, title: step.title,
        smallSteps,
        doneWhen: { dispatchTypes, scope: 'group' as const },
      }
    }),
    {
      ruleLevels: teachingRuleLevels, id: 'start', routeMode: mode, phase: 'ready',
      title: mode.startsWith('R3_') ? '审核并启动培养' : '审核并启动反应',
      smallSteps: [small('audit', 'reaction'), small('start', 'equipment')],
      doneWhen: { dispatchTypes: ['run.transition'], scope: 'run' },
    },
    {
      ruleLevels: teachingRuleLevels, id: 'sampling', routeMode: mode, phase: 'running', title: samplingTitle,
      smallSteps: [small('event', 'reaction'), small('samples', 'sample-rack')],
      doneWhen: { dispatchTypes: ['timeline.execute'], scope: 'run', criterion: 'all_required_events' },
    },
    {
      ruleLevels: teachingRuleLevels, id: 'processing', routeMode: mode, phase: 'running', title: processingTitle,
      smallSteps: [small('process', 'sample-rack')],
      doneWhen: { dispatchTypes: ['sample.completeQuench', 'sample.process', 'sample.handoff'], scope: 'run', criterion: 'all_required_samples' },
    },
    {
      ruleLevels: teachingRuleLevels, id: 'analysis', routeMode: mode, phase: 'running', title: '查看检测结果（示意）',
      smallSteps: [small('analysis', 'hplc')],
      doneWhen: { dispatchTypes: ['analysis.calculate', 'analysis.gap'], scope: 'run', criterion: 'all_required_reviews' },
    },
  ] satisfies TeachingStep[]
}
export function getGuideState(snapshot: DeepReadonly<LabSnapshot>, context?: WorkbenchContext, preparation: GuidePreparation = {}): GuideState {
  const run = snapshot.runs.find(r => r.id === (context?.runId ?? snapshot.runs[0]?.id))
  const group = snapshot.groups.find(g => g.runId === run?.id && g.id === (context?.groupId ?? run?.groupIds[0]))
  const empty: GuideState = {
    context: null, enabled: false, steps: [], currentStepId: null, currentSmallStepId: null,
    title: guideCopy.begin, instruction: guideCopy.introduction, goalEntityId: 'reaction', primaryAction: null,
    missing: [], completedCount: 0, preparationNote: guideCopy.preparation,
  }
  if (!run || !group) return empty
  const ctx = { runId: run.id, groupId: group.id }
  const own = snapshot.operationHistory.filter(o => o.action.runId === run.id && o.result.accepted)
  const history = own.slice(own.findLastIndex(o => o.action.type === 'run.reset') + 1)
  const groupContainerIds = snapshot.containers.filter(c => c.runId === run.id && c.groupId === group.id).map(c => c.id)
  const containerIds = groupContainerIds.filter(id => !snapshot.parallelSources.some(p => p.containerId === id))
  const progress = getSopProgress(snapshot, ctx)
  const manipulation = manipulationState(snapshot, ctx)
  const addition = getAdditionGuide(snapshot, ctx, preparation.selectedEntityId ?? 'reaction', preparation.volumeUl ?? null)
  const container = snapshot.containers.find(c => containerIds.includes(c.id))
  const enrolled = hasGuidedSop(snapshot, run.id)
  const assessments = assessWorkflow(snapshot, ctx)
  const steps: GuideStepState[] = getTeachingSteps(run.routeMode).map(definition => {
    const assessment = assessments.find(a => a.stepId === definition.id)!
    let status: GuideStepState['status'] = 'locked'
    if (assessment.status === 'completed') status = 'complete'
    else if (assessment.status === 'skipped') status = 'skipped'
    return {
      ...definition, assessment, status,
      receiptIds: assessment.satisfiedEvidenceIds.filter(id => history.some(o => o.action.id === id)),
      goalEntityId: definition.smallSteps.at(-1)?.goalEntityId ?? 'reaction',
    }
  })
  const next = steps.find(step => step.status === 'locked')
  if (next) next.status = 'current'
  let result: GuideState = {
    ...empty, context: ctx, enabled: enrolled, steps,
    addition, analysisStates: assessAnalysis(snapshot, run.id),
    completedCount: steps.filter(s => s.status === 'complete').length, currentStepId: next?.id ?? null,
  }
  const action = (key: keyof typeof GUIDE_ACTION_MAP, goalEntityId: string, intent: GuideIntent, label: string = guideCopy[key], coarseId?: string): GuideAction => {
    const actionId = coarseId ?? GUIDE_ACTION_MAP[key].actionId
    let selectionEntityId = 'reaction'
    if (['samples', 'process'].includes(key)) selectionEntityId = 'sample-rack'
    else if (key === 'analysis') selectionEntityId = 'hplc'
    else if (['reference', 'commit'].includes(key)) selectionEntityId = 'equipment'
    else if (key === 'choose') selectionEntityId = goalEntityId
    const descriptor = getAvailableActions(snapshot, { ...ctx, entityId: selectionEntityId }).find(a => a.id === actionId)
    return {
      id: run.id + '|' + group.id + '|' + run.revision + '|' + key + ':' + goalEntityId,
      actionId, label, goalEntityId, intent,
      enabled: descriptor?.enabled === true,
      ...(!descriptor?.enabled ? { disabledReason: guideDisabledReason(descriptor?.disabledReason) } : {}),
    }
  }
  const set = (title: string, instruction: string, smallStep: string, binding: GuideAction): GuideState => {
    if (smallStep === 'aspirate' || smallStep === 'dispense') {
      binding.enabled = binding.enabled && (smallStep === 'aspirate' ? addition.canAspirate : addition.canDispense)
      if (!binding.enabled) binding.disabledReason = addition.missing[0] ?? '请先核对当前批次与量程。'
    }
    const volumeSteps = ['choose', 'volume', 'aspirate', 'dispense', 'retrieve'].includes(smallStep)
    let missing = next?.assessment?.missingReasons ?? []
    if (volumeSteps) missing = addition.missing
    else if (progress.missing.length) missing = progress.missing
    return {
      ...result, title,
      instruction: volumeSteps
        ? additionInstruction(smallStep, addition.reagentName, addition.pending ? addition.pendingVolumeUl : addition.volumeUl, addition.plannedRemainingUl)
        : instruction,
      currentSmallStepId: smallStep, goalEntityId: binding.goalEntityId, primaryAction: binding,
      missing,
    }
  }
  if (!enrolled || !container || !manipulation.enabled) {
    return {
      ...result, title: guideCopy.begin, instruction: guideCopy.introduction,
      primaryAction: { id: 'begin', actionId: 'assembly.begin', label: '开始本路线练习', goalEntityId: 'reaction', enabled: true, intent: { kind: 'hud', command: 'new-practice' } },
    }
  }
  if (!requiredGroupIds(snapshot, run).includes(group.id)) {
    return {
      ...result, title: '本组不列入本次必需组别', instruction: '原有材料和记录保留；请切换到必需实验组继续本次计划。',
      primaryAction: { id: 'required-group', actionId: 'reaction.place', label: '切换至必需实验组', enabled: true, goalEntityId: 'reaction', intent: { kind: 'group', groupId: requiredGroupIds(snapshot, run)[0] } },
    }
  }
  if (run.phase === 'draft') {
    return {
      ...result, title: '重新开始装配', instruction: '本次记录已重置，请重新准备各实验组。',
      primaryAction: { id: 'restart', actionId: 'assembly.begin', label: '开始装配', goalEntityId: 'reaction', enabled: true, intent: { kind: 'hud', command: 'restart' } },
    }
  }
  if (isEditingPhase(run.phase)) {
    if (manipulation.pending) return set(guideCopy.dispense, '将移液器移至当前组容器，或点击下方按钮排液。', 'dispense',
      action('dispense', 'reaction', manipulation.enabled ? { kind: 'scene', intent: { kind: 'command', command: 'dispense' } } : { kind: 'select', entityId: 'reaction' }))
    if (progress.current?.id === 'cells') return set(guideCopy.inoculate, '核对工程菌身份；不加细胞对照无需接种。', 'inoculate',
      action('inoculate', 'inoculation', { kind: 'hud', command: 'inoculate' }))
    if (run.routeMode === 'R2_hydrolysis' && progress.current?.id === 'substrates' && getSopDmsoChoice(snapshot, ctx) === null)
      return set('确认本次文献方案', '原文DMSO配比有两种记载，请按教师指定选择并保留依据。', 'scheme',
        action('scheme', 'reaction', { kind: 'hud', command: 'scheme' }, '选择文献方案'))
    const needsWater = progress.current?.id === 'conditions' && (progress.remainingVolumeUl ?? 0) > 1e-8
    if (progress.current && (progress.current.id !== 'conditions' || needsWater)) {
      const candidates = progress.recommendedLotIds.filter(id =>
        snapshot.reagentLots.some(l => l.id === id && (needsWater ? rolesForLot(l).includes('water') : true)))
      const selectedLot = preparation.selectedEntityId?.startsWith('reagent:') ? preparation.selectedEntityId.slice(8) : null
      const lotId = selectedLot && candidates.includes(selectedLot) ? selectedLot : candidates[0]
      const lot = snapshot.reagentLots.find(l => l.id === lotId)
      if (!lot) return { ...result, title: progress.current.title, instruction: '所需试剂或计划依据尚不完整，请查看当前步骤并联系教师。', missing: progress.missing }
      const entity = 'reagent:' + lot.id
      if (manipulation.enabled && run.routeMode.startsWith('R1_') && lot.activities.length && !manipulation.retrieved.includes(lot.id))
        return set(guideCopy.retrieve, '先从冰盒取出本步酶管，再使用移液器吸取。此步骤为教学操作要求。', 'retrieve',
          action('retrieve', entity, { kind: 'scene', intent: { kind: 'command', command: 'retrieve', lotId: lot.id } }))
      if (!manipulation.enabled) return set(progress.current.title, '此记录沿用原操作方式，请选择本步试剂并使用动作区加样。',
        'choose', action('choose', entity, { kind: 'select', entityId: entity }, '选择本步试剂'))
      if (preparation.selectedEntityId !== entity && preparation.selectedEntityId !== 'pipette')
        return set(progress.current.title, '先选中本步试剂；选中不会改变库存或容器。', 'choose',
          action('choose', entity, { kind: 'select', entityId: entity }, '选择本步试剂'))
      if (preparation.volumeUl === null || preparation.volumeUl === undefined)
        return set(guideCopy.volume, '在下方动作区选择本步可用量程；量程属于拟操作值，尚未加样。', 'volume',
          action('volume', 'pipette', { kind: 'select', entityId: 'pipette' }, '选择量程'))
      return set(guideCopy.aspirate, '量程已选，请吸取本步试剂；排液成功后才计入容器。', 'aspirate',
        action('aspirate', entity, { kind: 'scene', intent: { kind: 'command', command: 'aspirate', lotId: lot.id } }, '吸液 ' + preparation.volumeUl + ' μL'))
    }
    if (progress.current?.id === 'conditions') {
      if (!container.mixed) return set(guideCopy.mix, '加样完成后，记录本组混匀。', 'mix', action('mix', 'reaction', { kind: 'hud', command: 'mix' }))
      if (manipulation.enabled && !manipulation.placed) return set(guideCopy.place, '把本组容器放入对应设备，或使用下方等价按钮。', 'place',
        action('place', 'equipment', { kind: 'scene', intent: { kind: 'command', command: 'place' } }))
      return set(guideCopy.commit, '使用设备控件核对 ' + getSopDefinition(run.routeMode).temperatureC + '°C，确认后保存本组条件；设定值不是测量值。', 'commit',
        action('commit', 'equipment', { kind: 'hud', command: manipulation.enabled ? 'equipment' : 'conditions' }, manipulation.enabled ? '打开设备设定' : '确认本组条件'))
    }
    const other = snapshot.groups.find(g =>
      g.runId === run.id && requiredGroupIds(snapshot, run).includes(g.id) &&
      !getSopProgress(snapshot, { runId: run.id, groupId: g.id }).ready)
    if (other) {
      return {
        ...result, title: '准备另一实验组', instruction: guideCopy.otherGroup, currentSmallStepId: 'other-group',
        goalEntityId: 'reaction',
        primaryAction: { id: 'other-group', actionId: 'reaction.place', label: '切换至待准备组', enabled: true, goalEntityId: 'reaction', intent: { kind: 'group', groupId: other.id } },
      }
    }
    if (validateTeachingPlanStart(snapshot, run).length) {
      return set('确认取样与操作计划', '请明确必需组别、取样时点、取样策略与本路线计时起点。', 'event',
        action('event', 'reaction', { kind: 'hud', command: 'timeline' }, '制定并确认操作计划'))
    }
    const audit = action('audit', 'reaction', { kind: 'hud', command: 'review' }, '核对启动条件', run.phase === 'assembling' ? 'conditions.enter' : 'reaction.review')
    if (validateSopStart(snapshot, run).length) {
      audit.enabled = false
      audit.disabledReason = guideCopy.incomplete
    }
    return set(guideCopy.audit, '各组配制和条件记录齐备后，审核启动前提。', 'audit', audit)
  }
  if (run.phase === 'ready' && validateTeachingPlanStart(snapshot, run).length) {
    return set('确认取样与操作计划', '启动前须确认所有必需样品和到期任务；草稿计划不能启动。', 'event',
      action('event', 'reaction', { kind: 'hud', command: 'timeline' }, '制定并确认操作计划'))
  }
  if (run.phase === 'ready') return set(guideCopy.start, '审核已通过，请点击设备Start或下方启动按钮。', 'start',
    action('start', 'equipment', { kind: 'hud', command: 'start' }))
  const due = nextDueEvent(snapshot, run.id)
  if (run.phase === 'running' && due) {
    let kind = '补料'
    if (due.type === 'sample') kind = '取样'
    else if (due.type === 'endpoint') kind = '记录终点'
    return set(kind + '时间到了', '点击下面按钮完成' + kind + '；系统会自动记录实际操作时间，不用自己填表。', 'event',
      action('event', 'reaction', { kind: 'hud', command: due.targetId === run.id || containerIds.includes(due.targetId) ? 'execute-due' : 'locate-due' }, '立即' + kind))
  }
  const selectedSample = preparation.selectedEntityId?.startsWith('sample:')
    ? snapshot.samples.find(p => 'sample:' + p.id === preparation.selectedEntityId && p.runId === run.id &&
      p.groupId === group.id && p.collectedAtMs !== null)
    : null
  if (selectedSample && !['planned', 'invalid', 'exhausted'].includes(selectedSample.status) && selectedSample.location !== 'hplc') {
    return set('处理当前样品', '按提示完成终止（停止反应）和前处理，再把样品送去检测；主反应不受影响。', 'process',
      action('process', 'sample-rack', { kind: 'hud', command: 'samples' }))
  }
  if (next?.id === 'processing') return set(guideCopy.process, '打开样品卡，按编号逐个完成终止、前处理和交接。', 'process',
    action('process', 'sample-rack', { kind: 'hud', command: 'samples' }))
  if (next?.id === 'analysis') return set(guideCopy.analysis, '点击HPLC分析台：查看文献结果示意，填写每个样品的取样时间，并记录缺项。', 'analysis',
    action('analysis', 'hplc', { kind: 'hud', command: 'analysis' }))
  if (!next) return { ...result, title: '必需样品资格检查已记录', instruction: '已记录缺项、具备定量资格与得到结果分别列示。可保存记录并导出含证据缺口的摘要。', goalEntityId: 'hplc' }
  if (run.phase === 'aborted') return { ...result, title: '实验已中止', instruction: '保留已有记录，可查看样品和证据缺口。', goalEntityId: 'sample-rack' }
  if (run.phase === 'running') {
    const clock = snapshot.clocks.find(c => c.runId === run.id)
    if (clock?.status === 'paused') return set('反应计时已暂停', '点击下面按钮继续；到取样或补料时间会自动提醒。', 'event',
      action('event', 'reaction', { kind: 'hud', command: 'clock-toggle' }, '继续运行'))
    return set('反应正在运行中', '现在不需要等待；可直接跳到下一个取样或补料时点。', 'event',
      action('event', 'reaction', { kind: 'hud', command: 'jump' }, '跳过等待，到下一时点'))
  }
  return set('查看实验记录', '本路线的主要操作已完成；可在实验记录本查看并导出摘要。', 'event',
    action('event', 'reaction', { kind: 'hud', command: 'timeline' }, '查看计划（可选）'))
}

/** 只读建议；打开该动作绝不提交完成。 */
export function getNextRequiredAction(snapshot: DeepReadonly<LabSnapshot>, context: WorkbenchContext) {
  const run = snapshot.runs.find(r => r.id === context.runId)
  if (run && validateTeachingPlanStart(snapshot, run).length &&
    requiredGroupIds(snapshot, run).every(groupId => getSopProgress(snapshot, { runId: run.id, groupId }).ready)) {
    return { id: 'timeline.open', label: '制定并确认操作计划', enabled: true }
  }
  const action = getGuideState(snapshot, context).primaryAction
  return action
    ? { id: action.actionId, label: action.label, enabled: action.enabled, ...(action.disabledReason ? { disabledReason: action.disabledReason } : {}) }
    : null
}
