import {selectedAcidCases} from './chemistry.ts'
import { routeById, archivedDmsoRoute } from './routes.ts'
import { expectedToolMatches, parseSessionVolume, toolForVolume, toolSpecs, volumeInputUnit } from './volume.ts'
import type { LabRoute, LabStep, RouteId, RouteSession, SettingField, ToolId, TransferStep } from './types.ts'

export function currentRoute(session: RouteSession): LabRoute {
  const route = routeById(session.routeId, session.routeId === 'chem-acid' ? selectedAcidCases(session)[0].id : session.planId)
  return session.legacyDmsoRecipe ? archivedDmsoRoute(route) : route
}

export function currentStep(session: RouteSession): LabStep {
  const route = currentRoute(session)
  return route.steps[Math.min(session.stepIndex, route.steps.length - 1)]
}

export function createRouteSession(routeId: RouteId): RouteSession {
  const route = routeById(routeId)
  const firstTransfer = route.steps.find((step): step is TransferStep => step.kind === 'transfer')
  return {
    workflowVersion: 14, chemicalRevision: 2, legacyChemicalOperations: false, routeId, started: false, complete: false, stepIndex: 0, volumeText: '', selectedTool: firstTransfer?.tool ?? 'P20',
    retrieved: false, tipAttached: false, opened: false, aspirated: false, cycleDispensed: false, repetition: 0,
    actionIndex: 0, settingText: {}, settingsConfirmed: false, timelineStarted: false, massText: '', weighed: false,
    hplcStage: 'settings', sampleCount: 0, needsReset: false, message: '阅读路线说明后，点击开始实验。', messageKind: 'info', log: [],
  }
}

function resetStep(session: RouteSession): void {
  const step = currentStep(session), hadResults = session.hplcStage === 'results'
  session.volumeText = ''
  session.selectedTool = step.kind === 'transfer' ? step.tool : session.selectedTool
  session.retrieved = false
  session.tipAttached = false
  session.opened = false
  session.aspirated = false
  session.cycleDispensed = false
  session.repetition = 0
  session.actionIndex = 0
  session.settingText = {}
  session.settingsConfirmed = false
  session.timelineStarted = false
  session.massText = ''
  session.weighed = false
  session.hplcStage = hadResults ? 'results' : 'settings'
  session.needsReset = false
}

function finishStep(session: RouteSession): void {
  const route = currentRoute(session)
  const step = currentStep(session)
  session.log.push({ text: `完成：${step.title}`, kind: 'action' })
  if (session.stepIndex < route.steps.length - 1) {
    session.stepIndex += 1
    resetStep(session)
    session.message = `进入第 ${session.stepIndex + 1} 步：${currentStep(session).title}`
    session.messageKind = 'success'
  }
}

export function startSession(session: RouteSession): void {
  const log = session.log
  Object.assign(session, createRouteSession(session.routeId), { started: true, log, planId: session.planId, caseIds: session.caseIds })
  session.message = `开始 ${currentRoute(session).shortName}。按提示完成第一个操作。`
  session.log.push({ text: `开始${currentRoute(session).shortName}`, kind: 'action' })
}

export function selectTool(session: RouteSession, tool: ToolId): void {
  if (currentStep(session).kind !== 'transfer' || session.needsReset) return
  if (session.aspirated || session.cycleDispensed) {
    session.message = '已经吸液或排液，请先完成当前移液；如需换枪，请重新配制本步。'
    session.messageKind = 'error'
    return
  }
  session.selectedTool = tool
  session.tipAttached = false
  session.opened = false
  session.message = `已选择${toolSpecs[tool].label}，量程 ${toolSpecs[tool].micro ? `${toolSpecs[tool].minUl}–${toolSpecs[tool].maxUl} μL` : `0–${toolSpecs[tool].maxUl / 1000} mL`}。`
  session.messageKind = 'info'
}

export function setVolume(session: RouteSession, text: string): void {
  session.volumeText = text
  if (session.needsReset) return
  const parsed = parseSessionVolume(text, session.selectedTool)
  session.message = parsed.error || `已输入 ${session.volumeText} ${volumeInputUnit(session.selectedTool)}（${parsed.value} μL）；吸液后仍需按文献目标核对。`
  session.messageKind = parsed.error ? 'error' : 'info'
}

export function primaryLabel(session: RouteSession): string {
  if (!session.started) return '开始实验'
  if (session.complete) return '查看实验报告'
  const step = currentStep(session)
  if (step.kind === 'transfer') {
    if (session.needsReset) return '清空并重新配制本步'
    if (session.cycleDispensed) {
      if (session.repetition >= step.repetitions) return toolSpecs[session.selectedTool].micro ? '退枪头并放回移液枪' : '放回刻度移液管'
      return toolSpecs[session.selectedTool].micro ? '退枪头，准备下一次' : '准备下一次移液'
    }
    if (step.cold && !session.retrieved) return '从冰盒取出酶管'
    if (toolSpecs[session.selectedTool].micro && !session.tipAttached) return '装洁净枪头'
    if (!session.opened) return step.source === 'reaction' ? '打开反应管盖' : '打开试剂盖'
    if (!session.aspirated) return '吸液'
    return `排液 · 第 ${session.repetition + 1}/${step.repetitions} 次`
  }
  if (step.kind === 'action') return step.actions[session.actionIndex] ?? '完成本步'
  if (step.kind === 'settings') return '核对并保存条件'
  if (step.kind === 'timeline') return step.mode === 'start' && !session.timelineStarted ? step.startLabel : step.timeLabel
  if (step.kind === 'mass') return session.weighed ? '将槲皮素投入摇瓶' : '称量并核对质量'
  if (step.kind === 'hplc') {
    if (session.hplcStage === 'settings') return '核对 HPLC 方法'
    if (session.hplcStage === 'inject') return '装入样品并进样'
    if (session.hplcStage === 'run') return '运行检测并读取结果'
    return '保存检测结果并继续'
  }
  return '完成路线并生成报告'
}
function fieldValid(field: SettingField, text: string | undefined): boolean {
  const value = Number(text)
  if (text === undefined || text.trim() === '' || !Number.isFinite(value)) return false
  if (field.expected !== undefined) return Math.abs(value - field.expected) <= 1e-8 * Math.max(1, Math.abs(field.expected))
  return value >= (field.min ?? Number.NEGATIVE_INFINITY) && value <= (field.max ?? Number.POSITIVE_INFINITY)
}

function confirmFields(session: RouteSession, fields: SettingField[]): boolean {
  const invalid = fields.find(field => !fieldValid(field, session.settingText[field.key]))
  if (invalid) {
    const target = invalid.expected !== undefined ? `${invalid.expected} ${invalid.unit}` : `${invalid.min}–${invalid.max} ${invalid.unit}`
    session.message = `${invalid.label}与当前方案不符。请核对：${target}。输入值已保留，可直接修改。`
    session.messageKind = 'error'
    return false
  }
  session.settingsConfirmed = true
  session.log.push({ text: `核对条件：${fields.map(field => `${field.label} ${session.settingText[field.key]} ${field.unit}`).join('；')}`, kind: 'action' })
  return true
}

function transferPrimary(session: RouteSession, step: TransferStep): void {
  if (session.needsReset) {
    resetStep(session)
    session.message = '已清空本步的偏差操作，请按文献计算值重新移液。'
    session.messageKind = 'info'
    return
  }
  if (session.cycleDispensed) {
    if (session.repetition >= step.repetitions) {
      if (step.sample) session.sampleCount += 1
      finishStep(session)
    } else {
      session.cycleDispensed = false
      session.tipAttached = false
      session.opened = false
      session.aspirated = false
      session.volumeText = ''
      session.message = `准备第 ${session.repetition + 1}/${step.repetitions} 次；更换枪头并重新输入相同体积。`
      session.messageKind = 'info'
    }
    return
  }
  if (step.cold && !session.retrieved) {
    session.retrieved = true
    session.message = '酶管已从冰盒取出；完成本步后仍需按指引处理。'
    session.log.push({ text: '从冰盒取用酶液', kind: 'action' })
    return
  }
  if (toolSpecs[session.selectedTool].micro && !session.tipAttached) {
    session.tipAttached = true
    session.message = '洁净枪头已安装。不同试剂之间必须更换枪头。'
    session.log.push({ text: `${toolSpecs[session.selectedTool].shortLabel} 装洁净枪头`, kind: 'action' })
    return
  }
  if (!session.opened) {
    session.opened = true
    session.message = '容器盖已打开，保持管口朝上，避免触碰污染。'
    return
  }
  if (!session.aspirated) {
    const parsed = parseSessionVolume(session.volumeText, session.selectedTool)
    if (parsed.error || parsed.value === null || parsed.value <= 0) {
      session.message = parsed.error || '吸液量必须大于 0 μL。'
      session.messageKind = 'error'
      return
    }
    session.aspirated = true
    session.message = `已吸取 ${parsed.value} μL；镜头固定，移动至目标容器后排液。`
    session.log.push({ text: `吸液 ${parsed.value} μL（${toolSpecs[session.selectedTool].shortLabel}）`, kind: 'action' })
    return
  }
  const parsed = parseSessionVolume(session.volumeText, session.selectedTool)
  if (parsed.error || parsed.value === null) {
    session.message = parsed.error
    session.messageKind = 'error'
    return
  }
  if (!expectedToolMatches(step, session.selectedTool) || Math.abs(parsed.value - step.expectedUl) > 1e-8 * Math.max(1, step.expectedUl)) {
    session.needsReset = true
    session.message = `本次为 ${parsed.value} μL / ${toolSpecs[session.selectedTool].shortLabel}，与文献方案 ${step.expectedUl} μL / ${step.tool} 不符。已保留偏差记录，需重新配制本步后才能继续。`
    session.messageKind = 'error'
    session.log.push({ text: `偏差：${step.title} 使用 ${parsed.value} μL / ${session.selectedTool}，未计为完成`, kind: 'warning' })
    return
  }
  session.repetition += 1
  session.cycleDispensed = true
  session.message = `第 ${session.repetition}/${step.repetitions} 次排液完成，体积 ${parsed.value} μL。`
  session.messageKind = 'success'
  session.log.push({ text: `${step.title}：排液 ${parsed.value} μL（${session.repetition}/${step.repetitions}）`, kind: 'action' })
}
export function performPrimary(session: RouteSession): void {
  if (!session.started) {
    startSession(session)
    return
  }
  if (session.complete) return
  const step = currentStep(session)
  session.messageKind = 'info'
  if (step.kind === 'transfer') {
    transferPrimary(session, step)
    return
  }
  if (step.kind === 'action') {
    const action = step.actions[session.actionIndex]
    if (!action) return
    session.log.push({ text: action, kind: 'action' })
    session.actionIndex += 1
    session.message = `已完成：${action}`
    session.messageKind = 'success'
    if (session.actionIndex >= step.actions.length) finishStep(session)
    return
  }
  if (step.kind === 'settings') {
    if (confirmFields(session, step.fields)) {
      session.message = '条件与文献方案一致。'
      session.messageKind = 'success'
      finishStep(session)
    }
    return
  }
  if (step.kind === 'timeline') {
    if (step.mode === 'start' && !session.timelineStarted) {
      session.timelineStarted = true
      session.message = '设备已启动。可跳过等待，下一取样或投料步骤不会自动执行。'
      session.log.push({ text: step.startLabel, kind: 'action' })
    } else {
      session.log.push({ text: step.timeLabel, kind: 'action' })
      finishStep(session)
    }
    return
  }
  if (step.kind === 'mass') {
    if (!session.weighed) {
      const value = Number(session.massText)
      if (session.massText.trim() === '' || !Number.isFinite(value) || Math.abs(value - step.expectedG) > 1e-8) {
        session.message = `称量值与方案不符。本步应为 ${step.expectedG} g；请调整称量。`
        session.messageKind = 'error'
        return
      }
      session.weighed = true
      session.message = `已称取 ${value} g 槲皮素，请投入摇瓶。`
      session.log.push({ text: `称取槲皮素 ${value} g`, kind: 'action' })
    } else {
      session.log.push({ text: '槲皮素固体已投入摇瓶', kind: 'action' })
      finishStep(session)
    }
    return
  }
  if (step.kind === 'hplc') {
    if (session.hplcStage === 'settings') {
      if (confirmFields(session, step.fields)) {
        session.hplcStage = 'inject'
        session.message = '方法核对完成，请装入处理后的样品并进样。'
        session.messageKind = 'success'
      }
    } else if (session.hplcStage === 'inject') {
      session.hplcStage = 'run'
      session.log.push({ text: '处理后的样品已放入自动进样器', kind: 'action' })
      session.message = '进样序列已准备，请手动运行检测。'
    } else if (session.hplcStage === 'run') {
      session.hplcStage = 'results'
      session.log.push({ text: 'HPLC 运行完成（虚拟）；结果已按样品编号保存。', kind: 'result' })
      session.message = '检测完成。结果已齐全，无需补录数据。'
      session.messageKind = 'success'
    } else {
      finishStep(session)
    }
    return
  }
  session.complete = true
  session.message = '本路线全部步骤已完成。'
  session.messageKind = 'success'
  session.log.push({ text: `${currentRoute(session).shortName} 全流程完成`, kind: 'result' })
}

export function assistRepetitions(session: RouteSession): void {
  const step = currentStep(session)
  if (step.kind !== 'transfer' || session.repetition < 1 || session.repetition >= step.repetitions || session.needsReset) return
  const remaining = step.repetitions - session.repetition
  session.repetition = step.repetitions
  session.cycleDispensed = true
  session.aspirated = false
  session.log.push({ text: `重复移液辅助：按已核对的 ${step.expectedUl} μL 完成其余 ${remaining} 次`, kind: 'action' })
  session.message = `已辅助完成其余 ${remaining} 次重复移液；请退枪头或放回器材结束本步。`
  session.messageKind = 'success'
}

export function resetRoute(routeId: RouteId): RouteSession {
  return createRouteSession(routeId)
}

export function recommendedTool(session: RouteSession): ToolId {
  const step = currentStep(session)
  return step.kind === 'transfer' ? step.tool : toolForVolume(1)
}
