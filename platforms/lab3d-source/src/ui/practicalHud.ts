import { liquidBinding } from '../scene/liquidDiagnostics.ts'
import { mountTimelinePanel } from './timelinePanel.ts'
import { operationVisuals } from '../interaction/operationVisuals.ts'
import { sampleDropActions } from '../interaction/dropPolicy.ts'
import { samplingVolumeModel, protocolVolumeReference } from './sampleVolumeControls.ts'
import { visualFill } from '../scene/visualFill.ts'
import { volumeControlModel, resolveVolumeInput, stepVolume } from '../interaction/volumeControl.ts'
import { renderVolumeInput } from './volumeInput.ts'
import { createOperationOrchestrator } from '../interaction/operationOrchestrator.ts'
import { getOperationPlan, operationBinding } from '../interaction/operationTemplates.ts'
import { liquidColorNotice, lotLiquidColor, mixedTeachingColor, defaultLiquidColor } from '../interaction/liquidPalette.ts'
import { frontChecklist } from '../teaching/frontChecklist.ts'
import { getPresentedControls, presentGuideControls } from '../interaction/controlPresentation.ts'
import { resolvePrimaryAction } from '../interaction/directActions.ts'
import { devicePresentationText, pipettePresentationText } from './language.ts'
import { createGuideController } from './guideController.ts'
import type {TeachingSceneAdapter} from '../scene/guidedScene.ts'
import { getGuideState } from '../teaching/steps.ts'
import { renderStepTimeline } from './stepTimeline.ts'
import { renderTaskCard } from './taskCard.ts'
import { createInSceneSession } from '../interaction/inSceneSession.ts'
import type { InSceneIntent } from '../interaction/inSceneTypes.ts'
import './practicalHud.css'
import { presentedReagentLots } from '../interaction/presentedReagents.ts'
import { deriveDeviceState } from '../scene/sceneViewState.ts'
import type { ActionEnvelope, LabSnapshot, LabStore, ReagentLot, RouteMode, SampleProcessingKind, ValidationIssue, WorkbenchContext } from '../lab/types.ts'
import type { SceneAdapter } from '../lab/sceneAdapter.ts'
import type { LocalPersistenceController } from '../lab/localPersistence.ts'
import { createOperationId } from '../lab/ids.ts'
import { getSopDefinition } from '../lab/sopDefinitions.ts'
import { getSopProgress, getSopDmsoChoice, hasGuidedSop, validateSopStart } from '../lab/sop.ts'
import { emptyProcessingParameters } from '../lab/sampleProtocols.ts'
import { nextDueEvent } from '../lab/timeline.ts'
import { isEditingPhase } from '../lab/guards.ts'
import { createAdditionPresets, primaryContainer, presetReason, studentReagentName } from '../interaction/presets.ts'
import { reactionObjectName, equipmentObjectName } from '../interaction/entityRegistry.ts'
import { groupNames, modeNames, operationEntries, notebookReadings, currentStepTools, currentSample } from './practicalHudModel.ts'
import { renderSampleReview, renderAnalysisReview, sampleName, escapeHtml as escape } from './practicalPanels.ts'
import { manualText } from './language.ts'
import { createAdvisorClient } from '../advisor/client.ts'
import { buildAdvisorContext } from '../advisor/context.ts'
import { createAdvisorTriggers } from '../advisor/triggers.ts'

type Panel = 'samples' | 'analysis' | 'timeline' | 'help' | 'intro' | 'reset' | 'scheme' | 'paused'
const titles: Record<Panel, string> = {
  samples: '样品与处理',
  analysis: 'HPLC分析台',
  timeline: '实验计时与任务',
  help: '操作提示',
  intro: '开始操作练习',
  reset: '重置当前实验',
  scheme: '选择本次文献方案',
  paused: '实验计时已暂停',
}
export function mountPracticalHud(options: {
  store: LabStore; sceneAdapter: SceneAdapter; reagentLots: ReagentLot[]
  viewport: HTMLElement; initialContext?: WorkbenchContext | null
  persistence: LocalPersistenceController
  onContextChange(context: WorkbenchContext): void
}): { dispose(): void } {
  const { store, sceneAdapter, persistence, viewport } = options
  const abort = new AbortController()
  const shell = document.createElement('div')
  shell.id = 'lab-shell'
  shell.dataset.toolsCollapsed = 'false'
  shell.innerHTML = '<header id="session-bar"><strong>实验台</strong><div data-route-slot></div><div class="choice-row" data-modes></div><div class="choice-row" data-groups></div><span data-step-status></span><span class="session-badge" data-data-kind></span><span data-save-state></span><button data-guide-mode aria-pressed="true">引导模式</button><button data-open="intro">新建练习</button><button data-open-notebook aria-controls="record-notebook" aria-expanded="true">实验记录</button></header>' +
    '<aside id="step-tools" aria-label="当前步骤器材"><h2 class="tool-heading">本步器材</h2><div data-current-tools></div><nav class="camera-tools" aria-label="查看器材"><button data-camera-reset title="返回当前操作" aria-label="返回当前操作">返回操作</button><button data-camera-overview title="本路线全景" aria-label="本路线全景">全景</button><button data-camera-inspect title="查看所选器材的原位近景" aria-label="查看所选器材的原位近景">器材近看</button><button data-camera-free title="自由查看" aria-label="自由查看">自由查看</button><button data-camera-zoom="in" title="放大细节" aria-label="放大细节">＋</button><button data-camera-zoom="out" title="缩小查看" aria-label="缩小查看">−</button></nav><small data-camera-notice></small><a href="http://10.70.160.64:87/#/66" target="_blank" rel="noopener noreferrer" data-literature-link>查看文献原理 ↗</a></aside>' +
    '<div data-viewport-slot></div><aside id="record-notebook" aria-label="实验记录" data-open="true"><header class="notebook-heading"><h2>实验记录本</h2><button data-close-notebook aria-label="收起实验记录本">收起 ›</button></header><section class="notebook-card" data-ledger-readings></section><section class="notebook-card" data-current-sample hidden></section><section class="notebook-card" data-log></section><details class="notebook-card notebook-auxiliary"><summary>步骤与完整记录</summary><nav data-guide-steps aria-label="实验步骤"></nav><section data-completed></section><div class="notebook-services"><button data-open="timeline">计划与计时（教师）</button><button data-open="samples">样品与处理</button><button data-open="analysis">分析资格</button><button data-open="help">操作提示</button><button data-save>保存记录</button><button data-export>导出实验摘要</button><button data-open="reset">重置当前实验</button></div><details class="station-catalog"><summary>全部器材与用途</summary><div data-scene-items></div></details></details></aside>' +
    '<footer id="action-dock"><section class="guide-task-card" data-guide-task aria-labelledby="guide-task-title"></section><div class="dock-review-status" hidden><span data-selected-object>请选择台面物品</span><span data-review-view>本路线全景</span></div><details class="dock-legacy-controls" data-legacy-controls hidden><summary>文字操作（自由复习）</summary><div data-dock-actions></div></details><div data-feedback-home><p data-feedback role="status" aria-live="polite"></p></div></footer>' +
    '<section id="advisor-launcher"><button data-open="help">操作提示<span data-help-notice></span></button></section>' +
    '<dialog id="practical-dialog" aria-labelledby="practical-dialog-title"><header><h2 id="practical-dialog-title"></h2><button data-close-dialog>返回实验台</button></header><div class="dialog-body" data-dialog-body></div></dialog>'
  document.body.append(shell)
  shell.querySelector('#step-tools')!.insertBefore(shell.querySelector('#advisor-launcher')!, shell.querySelector('[data-literature-link]'))
  const feedbackNode = shell.querySelector<HTMLElement>('[data-feedback]')!
  shell.querySelector('[data-viewport-slot]')!.replaceWith(viewport)
  const routes = document.getElementById('route-controls')
  if (routes) shell.querySelector('[data-route-slot]')!.replaceWith(routes)
  const labelLayer = document.createElement('div')
  labelLayer.className = 'bench-labels'
  labelLayer.setAttribute('aria-label', '台面物品')
  const noWebgl = !!document.getElementById('viewport-unavailable')
  labelLayer.dataset.fallback = String(noWebgl)
  const viewportControls = document.createElement('div')
  viewportControls.className = 'viewport-controls'
  viewportControls.innerHTML = '<button id="tools-toggle" aria-controls="step-tools" aria-expanded="true" aria-label="折叠实验工具">◀</button><p>轻点选择 · 拖拽操作 · 滚轮或双指缩放 · 自由查看可旋转</p><button type="button" data-liquid-closeup>液面近看</button><small>' +
    escape(liquidColorNotice) + '</small>'
  const volumeOverlay = document.createElement('aside')
  volumeOverlay.className = 'scene-volume-editor'
  volumeOverlay.hidden = true
  volumeOverlay.setAttribute('aria-label', '移液器量程设定')
  viewport.append(volumeOverlay)
  let volumeOverlayHtml = ''
  let volumeOverlayRequested = false
  const dragNotice = document.createElement('aside')
  dragNotice.className = 'drag-action-hint'
  dragNotice.hidden = true
  dragNotice.setAttribute('role', 'note')
  viewport.append(dragNotice)
  const tooltip = document.createElement('div')
  tooltip.className = 'object-tooltip'
  tooltip.setAttribute('role', 'tooltip')
  tooltip.hidden = true
  viewport.append(labelLayer, viewportControls, tooltip)
  function showHover(event: { entityId: string | null; label: string; clientX: number; clientY: number }): void {
    for (const label of labelLayer.querySelectorAll<HTMLElement>('[data-entity]')) label.classList.toggle('is-hovered', label.dataset.entity === event.entityId)
    tooltip.hidden = !event.entityId || !event.label
    if (tooltip.hidden) return
    const use = sceneAdapter.getSceneItems?.().find(i => i.id === event.entityId)?.use
    tooltip.textContent = event.label + (use ? ' · ' + use : '')
    if (event.entityId === 'pipette' || event.entityId === 'reaction' || event.entityId?.startsWith('reagent:')) tooltip.textContent += ' · ' + liquidColorNotice
    const rect = viewport.getBoundingClientRect()
    tooltip.style.left = Math.max(8, Math.min(rect.width - tooltip.offsetWidth - 8, event.clientX - rect.left + 16)) + 'px'
    tooltip.style.top = Math.max(45, Math.min(rect.height - 40, event.clientY - rect.top - 34)) + 'px'
  }
  const dialog = shell.querySelector<HTMLDialogElement>('#practical-dialog')!
  const notebook = shell.querySelector<HTMLElement>('#record-notebook')!
  const media = matchMedia('(max-width:900px)')
  let context: WorkbenchContext = options.initialContext ?? { runId: store.getSnapshot().runs[0]?.id ?? '', groupId: store.getSnapshot().groups[0]?.id ?? '' }
  const sampleVolumes = new Map<string, number | null>()
  const lastRuns = new Map<RouteMode, string>()
  const lastModes = new Map<string, RouteMode>()
  const lastGroups = new Map<string, string>()
  const selections = new Map<string, string>()
  const chosenSamples = new Map<string, string>()
  for (const run of store.getSnapshot().runs) lastRuns.set(run.routeMode, run.id)
  let lastFeedback = ''
  let guideEnabled = true
  let introMode: RouteMode | null = null
  let panel: Panel | null = null
  let disposed = false
  let mutating = false
  let doseHoldUntil = 0
  let releaseTimer = 0
  let requestSequence = 0
  const timelineHost = document.createElement('section')
  const timelinePanel = mountTimelinePanel({ host: timelineHost, store, sceneAdapter })
  let timelineContextKey = ''
  let doseSignature = ''
  let intents = new Map<number, ActionEnvelope>()
  let blockedIssues: ValidationIssue[] = []
  let hint = ''
  let hintMode = '规则提示'
  let hintRevision = -1
  let hintRunId = ''
  let pausePending = false
  let frame = 0
  const cache = new Map<string, string>()
  const downloadUrls = new Set<string>()
  const downloadTimers = new Set<number>()
  const triggers = createAdvisorTriggers()
  const advisor = createAdvisorClient({ proxyUrl: import.meta.env.VITE_ADVISOR_PROXY_URL, getCurrentRunRevision: runId => store.getSnapshot().runs.find(r => r.id === runId)?.revision ?? null })
  let hintAbort: AbortController | null = null
  const sceneSession = createInSceneSession({
    store,
    getContext: () => context,
    getSelectedEntity: () => selected(),
    getSelectedSampleId: () => chosenSamples.get(key()) ?? null,
    selectEntity,
    selectSample(id) {
      chosenSamples.set(key(), id)
      selections.set(key(), 'sample:' + id)
    },
    onOutcome(result) {
      blockedIssues = result.accepted ? [] : [{ ruleId: result.ruleIds[0] ?? 'interaction.blocked', severity: 'block', message: result.message }]
      feedback((result.accepted ? '✓ ' : '⚠ ') + result.message)
      if (!result.accepted) guideController.reject(result.message, result.ruleIds[0])
      sceneAdapter.sceneFeedback?.(result)
    },
    onChange: render,
  })
  const teachingScene = sceneAdapter as SceneAdapter & Partial<TeachingSceneAdapter>
  const guideController = createGuideController({
    shell, viewport, scene: teachingScene,
    continue() {
      if (automation.isBusy()) return
      const guide = currentGuide()
      const phase = store.getSnapshot().runs.find(r => r.id === context.runId)?.phase
      if (['assembling', 'configuring', 'ready'].includes(phase ?? '')) {
        if (guide.primaryAction?.enabled) executeGuideAction(guide.primaryAction.id)
      } else if (guide.goalEntityId) {
        selectEntity(guide.goalEntityId)
        sceneAdapter.focusEntity?.(guide.goalEntityId)
      }
    },
    locate() {
      if (automation.isBusy()) return
      const goal = currentGuide().goalEntityId
      if (goal) {
        selectEntity(goal)
        teachingScene.returnToStep?.()
      }
    },
    expandTools() {
      shell.dataset.toolsCollapsed = 'false'
      shell.querySelector<HTMLElement>('#step-tools')!.inert = false
      const toggle = shell.querySelector<HTMLButtonElement>('#tools-toggle')!
      toggle.textContent = '◀'
      toggle.setAttribute('aria-expanded', 'true')
      toggle.setAttribute('aria-label', '折叠实验工具')
    },
  })
  let renderQueued = false
  let rendering = false
  const demoBadge = document.createElement('aside')
  demoBadge.className = 'action-demo-badge'
  demoBadge.hidden = true
  demoBadge.textContent = '动作演示 · 不计入实验 · 已有计时照常'
  demoBadge.setAttribute('role', 'note')
  viewport.append(demoBadge)
  function automationContext() {
    const snapshot = store.getSnapshot()
    const view = sceneSession.getView()
    const guide = currentGuide()
    return { snapshot, view, guide }
  }
  const automation = createOperationOrchestrator({
    binding() {
      const { snapshot, view, guide } = automationContext()
      return operationBinding(snapshot, context, view, guide)
    },
    perform(action) {
      teachingScene.prepareOperation?.()
      if (action.kind === 'select') {
        selectEntity(action.entityId)
        return { accepted: true, message: '已选择当前器材', targetId: action.entityId, ruleIds: [] }
      }
      return performSceneIntent(action.intent)
    },
    sampleReady(sampleId) {
      const sample = sceneSession.getView().samples.find(s => s.id === sampleId)
      if (!sample || sample.quenchDurationMs === null) throw new Error('终止处理计时依据待确认，请手动核对样品。')
      return sample.quenchElapsedMs >= sample.quenchDurationMs
    },
    waitVisual: signal => teachingScene.waitForAction?.(signal) ?? Promise.resolve(),
    demo: (request, signal) => teachingScene.demonstrateAction?.(request, signal) ?? Promise.reject(new Error('场景尚未准备好，请稍后重试演示。')),
    cancelVisual() { teachingScene.cancelActionVisuals?.() },
    setVisualSpeed(speed) { teachingScene.setActionSpeed?.(speed) },
    onReject(message, ruleId) {
      guideController.reject(message, ruleId)
      feedback(message)
    },
    onChange() {
      if (!renderQueued) {
        renderQueued = true
        queueMicrotask(() => {
          renderQueued = false
          render()
        })
      }
    },
  })
  async function startAutomatic(demo = false) {
    teachingScene.prepareOperation?.()
    const { snapshot, view, guide } = automationContext()
    await automation.start(getOperationPlan(snapshot, context, view, guide), demo)
    // 动画结束不收回学生自己控制的镜头。
  }
  function currentVolumeModel(){
    const view = sceneSession.getView()
    const a = currentGuide().addition
    return volumeControlModel({value:view.pending?a?.pendingVolumeUl??view.volumeUl:a?.volumeUl??view.volumeUl,presets:a?.presets??view.volumeChoices??[],remaining:a?.plannedRemainingUl,suggested:a?.suggestedVolumeUl,pending:view.pending,enabled:view.enabled&&isEditingPhase(view.phase)})
  }
  function volumeMessage(input: HTMLInputElement | null, message: string, invalid: boolean) {
    if (input) {
      input.setAttribute('aria-invalid', String(invalid))
      const note = input.closest('[data-volume-editor]')?.querySelector('[data-volume-note]')
      if (note) note.textContent = message
    }
    feedback(message)
  }
  function submitVolume(text: string, input: HTMLInputElement | null = null) {
    if (automation.isBusy()) {
      volumeMessage(input, '请先停止辅助动作，再手动设置移液量。', true)
      return
    }
    const model = currentVolumeModel()
    const result = resolveVolumeInput(model, text)
    if (!result.accepted) {
      volumeMessage(input, result.message, true)
      return
    }
    const lot = currentGuide().addition?.lotId
    if (lot && selected() !== 'pipette' && selected() !== 'reagent:' + lot) selectEntity('reagent:' + lot)
    if (input) {
      input.value = String(result.value)
      input.setAttribute('aria-invalid', 'false')
    }
    const outcome = performSceneIntent({ kind: 'volume', value: result.value! })
    if (outcome.accepted) feedback(result.message)
  }
  function submitSampleVolume(text: string, input: HTMLInputElement | null = null) {
    if (automation.isBusy()) {
      volumeMessage(input, '请先停止辅助动作，再设置取样体积。', true)
      return
    }
    const result = resolveVolumeInput(samplingVolumeModel(store.getSnapshot(), context, sampleVolumes.get(key()) ?? null), text)
    if (!result.accepted) {
      volumeMessage(input, result.message, true)
      return
    }
    sampleVolumes.set(key(), result.value)
    if (input) {
      input.value = String(result.value)
      input.setAttribute('aria-invalid', 'false')
    }
    feedback(result.message)
    renderDialog()
  }
  function isSampleEditor(target: Element) {
    return target.closest('[data-volume-purpose]')?.getAttribute('data-volume-purpose') === 'sample'
  }
  function openVolumeEditor() {
    volumeOverlayRequested = true
    sceneAdapter.focusEntity?.('pipette')
    render()
    focusVolumeInput()
  }
  function focusVolumeInput() {
    const input = volumeOverlay.querySelector<HTMLInputElement>('[data-volume-input]') ?? shell.querySelector<HTMLInputElement>('[data-volume-input]')
    input?.focus({ preventScroll: true })
  }
  function performSceneIntent(intent: InSceneIntent) {
    teachingScene.prepareOperation?.()
    if (intent.kind === 'volume') {
      const checked = resolveVolumeInput(currentVolumeModel(), String(intent.value))
      if (!checked.accepted || checked.value !== intent.value) {
        const message = checked.accepted ? '请使用当前合法档位。' : checked.message
        guideController.reject(message)
        return { accepted: false, message, targetId: 'pipette', ruleIds: [] }
      }
    }
    if (intent.kind === 'page' && intent.value === 0) {
      openVolumeEditor()
      return { accepted: true, message: '请设置移液量。', targetId: 'pipette', ruleIds: [] }
    }
    return sceneSession.perform(intent)
  }
  function updateCameraStatus() {
    const cameraMode = teachingScene.cameraMode?.() ?? 'free'
    shell.querySelector<HTMLButtonElement>('[data-camera-free]')!.disabled = cameraMode === 'free'
    const reset = shell.querySelector<HTMLButtonElement>('[data-camera-reset]')!
    reset.title = '返回当前操作'
    reset.setAttribute('aria-label', reset.title)
    shell.querySelector('[data-camera-notice]')!.textContent = cameraMode === 'locked' ? '当前操作位：可滚轮缩放；拖动器材时镜头保持不动。' : '可自由查看；点击“返回操作”回到当前工作站。'
  }
  function state(): LabSnapshot { return structuredClone(store.getSnapshot()) as LabSnapshot }
  const key = () => context.runId + '|' + context.groupId
  const selected = () => selections.get(key()) ?? 'reaction'
  let taskScope = ''
  function put(selector: string, html: string): void {
    if (cache.get(selector) === html) return
    cache.set(selector, html)
    const host = shell.querySelector<HTMLElement>(selector)!
    const scope = selector === '[data-guide-task]' ? taskScope : key()
    const sameScope = host.dataset.foldScope === scope
    const folds = new Map(sameScope ? [...host.querySelectorAll<HTMLDetailsElement>('details[data-fold]')].map(d => [d.dataset.fold!, d.open] as const) : [])
    const active = document.activeElement instanceof HTMLElement && host.contains(document.activeElement) ? document.activeElement : null
    const summaryFold = active?.tagName === 'SUMMARY' ? active.parentElement?.dataset.fold : undefined
    const attrs = active ? ['data-entity', 'data-operation-mode', 'data-auto-run', 'data-auto-stop', 'data-action-demo', 'data-action-speed', 'data-dose', 'data-command', 'data-group', 'data-mode', 'data-select-sample', 'data-select-device', 'data-guide-action', 'data-guide-step', 'data-presented-control', 'data-guide-source', 'data-guide-volume', 'data-guide-discard', 'data-guide-locate', 'data-repair-entity'].find(name => active.hasAttribute(name)) : null
    const value = attrs ? active?.getAttribute(attrs) : null
    const inputDraft = active instanceof HTMLInputElement && active.hasAttribute('data-volume-input') ? { value: active.value, key: active.closest('[data-volume-key]')?.getAttribute('data-volume-key') } : null
    const x = host.scrollLeft
    const y = host.scrollTop
    host.innerHTML = html
    host.dataset.foldScope = scope
    for (const detail of host.querySelectorAll<HTMLDetailsElement>('details[data-fold]')) detail.open = folds.get(detail.dataset.fold!) ?? false
    host.scrollLeft = x
    host.scrollTop = y
    if (inputDraft && sameScope) {
      const input = host.querySelector<HTMLInputElement>('[data-volume-input]')
      if (input && input.closest('[data-volume-key]')?.getAttribute('data-volume-key') === inputDraft.key) {
        input.value = inputDraft.value
        input.focus({ preventScroll: true })
      }
    }
    if (summaryFold && sameScope) [...host.querySelectorAll<HTMLElement>('details[data-fold]>summary')].find(e => e.parentElement?.dataset.fold === summaryFold)?.focus({ preventScroll: true })
    if (attrs && value !== null) [...host.querySelectorAll<HTMLButtonElement>('button')].find(b => b.getAttribute(attrs) === value)?.focus({ preventScroll: true })
  }
  function feedback(message: string): void {
    lastFeedback = studentText(message)
    if (feedbackNode.textContent !== lastFeedback) feedbackNode.textContent = lastFeedback
  }
  function studentText(text: string): string {
    for (const lot of store.getSnapshot().reagentLots) text = text.split(lot.reagentId).join(studentReagentName(lot))
    return manualText(text).replace(/名义体积/g, '配制记录').replace(/教学水/g, '纯水')
  }
  function currentRun() { return store.getSnapshot().runs.find(r => r.id === context.runId)! }
  function send(type: string, payload: unknown): boolean {
    const run = currentRun()
    const result = store.dispatch({ id: createOperationId('student'), type, payload, runId: run.id, expectedRevision: run.revision })
    blockedIssues = result.issues.filter(i => i.severity === 'block')
    feedback(result.accepted ? '✓ 操作已记录' : presetReason(result.issues.find(i => i.severity === 'block')?.ruleId ?? ''))
    return result.accepted
  }
  let notebookPreference: boolean | null = null
  function syncNotebook(): void {
    const open = notebookPreference ?? !media.matches
    notebook.dataset.open = String(open)
    shell.dataset.notebookCollapsed = String(!open)
    const toggle = shell.querySelector<HTMLButtonElement>('[data-open-notebook]')!
    toggle.setAttribute('aria-expanded', String(open))
    toggle.textContent = open ? '实验记录 ✓' : '实验记录'
    notebook.inert = !open
    if (notebook.inert) notebook.setAttribute('aria-hidden', 'true')
    else notebook.removeAttribute('aria-hidden')
  }
  media.addEventListener('change', syncNotebook, { signal: abort.signal })
  syncNotebook()
  function selectEntity(entityId: string): void {
    if (entityId !== 'pipette') {
      volumeOverlayRequested = false
      volumeOverlay.hidden = true
    }
    const s = store.getSnapshot()
    if (entityId.startsWith('sample:')) {
      const sample = s.samples.find(v => v.id === entityId.slice(7) && v.runId === context.runId && v.groupId === context.groupId)
      if (!sample) return
      chosenSamples.set(key(), sample.id)
      selections.set(key(), entityId)
      sceneAdapter.highlightEntity?.(entityId)
      render()
      return
    }
    if (entityId !== 'pipette' && entityId !== 'tip-box' && !(sceneAdapter.getSceneItems?.().some(i => i.id === entityId) ?? ['reaction', 'equipment', 'sample-rack', 'hplc', 'pipette', 'prep-station'].includes(entityId)) &&
      !presentedReagentLots(s, context.runId).some(l => 'reagent:' + l.id === entityId)) return
    selections.set(key(), entityId)
    doseSignature = ''
    sceneAdapter.highlightEntity?.(entityId)
    render()
    const item = sceneAdapter.getSceneItems?.().find(i => i.id === entityId)
    if (item) feedback(item.use)
  }
  function activate(runId: string, groupId?: string): void {
    automation.stop()
    const s = store.getSnapshot()
    const run = s.runs.find(r => r.id === runId)
    if (!run) return
    lastGroups.set(context.runId, context.groupId)
    const group = s.groups.find(g => g.runId === run.id && g.id === (groupId ?? lastGroups.get(run.id))) ?? s.groups.find(g => g.runId === run.id)!
    context = { runId: run.id, groupId: group.id }
    lastRuns.set(run.routeMode, run.id)
    lastModes.set(run.routeMode.slice(0, 2), run.routeMode)
    hintAbort?.abort()
    requestSequence++
    hint = ''
    blockedIssues = []
    lastFeedback = ''
    doseSignature = ''
    sceneAdapter.showMode(run.routeMode)
    sceneAdapter.resetCamera(run.routeMode)
    options.onContextChange(context)
    render()
    sceneAdapter.highlightEntity?.(selected())
  }
  function activateMode(mode: RouteMode): void {
    const s = store.getSnapshot()
    const existing = s.runs.find(r => r.id === lastRuns.get(mode)) ?? s.runs.findLast(r => r.routeMode === mode)
    // 创建路线会同步通知订阅者；切换过程中不得渲染旧上下文。
    if (existing) {
      activate(existing.id)
      return
    }
    automation.stop()
    const wasMutating = mutating
    let created: string
    mutating = true
    try {
      created = store.createRun(mode).id
    } finally {
      mutating = wasMutating
    }
    activate(created)
  }
  function changeGroup(groupId: string): void {
    automation.stop()
    if (!store.getSnapshot().groups.some(g => g.id === groupId && g.runId === context.runId)) return
    context = { runId: context.runId, groupId }
    hintAbort?.abort()
    requestSequence++
    hint = ''
    lastFeedback = ''
    doseSignature = ''
    shell.querySelector('[data-help-notice]')!.textContent = ''
    options.onContextChange(context)
    render()
    sceneAdapter.highlightEntity?.(selected())
  }
  function startPractice(): void {
    automation.stop()
    const mode = introMode ?? currentRun().routeMode
    mutating = true
    const run = store.createRun(mode, 'teaching_fixture')
    const enroll = store.dispatch({ id: createOperationId('preset-sop'), type: 'sop.enroll', runId: run.id, expectedRevision: run.revision, payload: { version: 1 } })
    if (enroll.accepted) store.dispatch({ id: createOperationId('preset-begin'), type: 'run.transition', runId: run.id, expectedRevision: enroll.resultingRevision, payload: { nextPhase: 'assembling' } })
    if (enroll.accepted) store.dispatch({ id: createOperationId('in-scene-enroll'), type: 'interaction.enroll', runId: run.id, expectedRevision: store.getSnapshot().runs.find(r => r.id === run.id)!.revision, payload: { version: 1 } })
    mutating = false
    dialog.close()
    panel = null
    activate(run.id)
    feedback(enroll.accepted ? '请点击当前步骤指引的台面试剂。' : '当前练习暂未开启，请联系教师。')
  }
  function open(next: Panel): void {
    if (next === 'intro') introMode = currentRun().routeMode
    panel = next
    renderDialog()
    if (!dialog.open) dialog.showModal()
    render()
  }
  function button(command: string, label: string, enabled = true, reason = ''): string {
    return '<span class="dock-choice" title="' + escape(reason) + '"><button data-command="' + command + '" ' + (enabled ? '' : 'disabled') + ' aria-label="' + escape(label + (enabled ? '' : '，' + reason)) + '">' + escape(label) + '</button></span>'
  }
  function render(): void {
    if (disposed || mutating || rendering) return
    rendering = true
    try {
    automation.observe()
    const playback = automation.getSnapshot()
    const actionBusy = automation.isBusy()
    demoBadge.hidden = playback.status !== 'demo' || !actionBusy
    for (const canvas of viewport.querySelectorAll('canvas')) canvas.dataset.choreographyBusy = String(actionBusy)
    const s = state(), run = s.runs.find(r => r.id === context.runId), group = s.groups.find(g => g.id === context.groupId && g.runId === context.runId)
    if (!run || !group) return
    shell.dataset.guideMode = guideEnabled ? 'guided' : 'review'
    const modeToggle = shell.querySelector<HTMLButtonElement>('[data-guide-mode]')!
    modeToggle.setAttribute('aria-pressed', String(guideEnabled))
    modeToggle.textContent = guideEnabled ? '引导模式' : '自由复习'
    const sceneState = sceneSession.getView()
    const guideState = presentGuideControls(getGuideState(s, context, { selectedEntityId: selected(), volumeUl: sceneState.volumeUl }), sceneState)
    const volumeModel = currentVolumeModel()
    sceneState.volumeChoices = volumeModel.presets.map(p => ({ ...p, reason: p.reason ?? '' }))
    volumeOverlay.hidden=!volumeOverlayRequested||selected()!=='pipette'||!sceneState.enabled||!isEditingPhase(sceneState.phase)
    const overlayHtml = renderVolumeInput({ ...volumeModel, disabled: volumeModel.disabled || actionBusy }, 'scene', key() + '|' + guideState.addition?.lotId)
    if (overlayHtml !== volumeOverlayHtml && !(document.activeElement instanceof HTMLInputElement && volumeOverlay.contains(document.activeElement) && !actionBusy)) {
      volumeOverlay.innerHTML = overlayHtml
      volumeOverlayHtml = overlayHtml
    }
    put('[data-guide-steps]', renderStepTimeline(guideState))
    shell.dataset.interaction = sceneState.enabled ? 'immersive' : 'classic'
    shell.dataset.webgl = String(!noWebgl)
    for(const sampleView of sceneState.samples){const sample=s.samples.find(v=>v.id===sampleView.id),ledger=s.sampleLedgers.find(l=>l.id===sample?.ledgerId);sampleView.binding=liquidBinding(ledger);sampleView.label=sampleName(s,sampleView.id);sampleView.dropActions=sampleDropActions(s,context,sampleView.id);sampleView.fraction=visualFill(ledger,sample?.status==='collected'?'assembling':run.phase)}
    const c = primaryContainer(s, context), guided = hasGuidedSop(s, run.id), progress = getSopProgress(s, context)
    const editing = isEditingPhase(run.phase), lots = presentedReagentLots(s, run.id), selectedId = selected()
    const selectedSample = selectedId.startsWith('sample:') ? s.samples.find(v => v.id === selectedId.slice(7)) : null
    const displayedLedger = selectedSample ? s.sampleLedgers.find(l => l.id === selectedSample.ledgerId) : c
    const displayedVolume = displayedLedger?.nominalVolumeUl
    let volumeText = '液量待确定，不绘制精确液面'
    if (displayedVolume?.status === 'known' && displayedVolume.value !== null) {
      volumeText = displayedVolume.value === 0 ? '空管 · 0 μL' : displayedVolume.value + ' μL'
    }
    const sectionText = viewport.querySelector('canvas')?.dataset.liquidSection === 'true' ? '教学剖视（器材前部）' : '教学清晰模式'
    viewportControls.querySelector('small')!.textContent = sectionText + ' · ' + volumeText + ' · ' + liquidColorNotice
    const due = nextDueEvent(s, context.runId)
    const clock = s.clocks.find(c => c.runId === run.id)!
    let modeChoices: RouteMode[] = []
    if (run.routeMode.startsWith('R1_')) modeChoices = ['R1_standard', 'R1_fed_batch']
    else if (run.routeMode.startsWith('R3_')) modeChoices = ['R3_shake_flask', 'R3_fermenter']
    put('[data-modes]', modeChoices.map(m =>
      '<button data-mode="' + m + '" aria-pressed="' + (m === run.routeMode) + '">' + escape(modeNames[m as RouteMode].replace(/^R[13] /, '')) + '</button>').join(''))
    put('[data-groups]', s.groups.filter(g => g.runId === run.id).map(g => '<button data-group="' + escape(g.id) + '" aria-pressed="' + (g.id === group.id) + '">' + groupNames[g.kind] + '</button>').join(''))
    for (const route of shell.querySelectorAll<HTMLButtonElement>('#route-controls [data-route]')) route.setAttribute('aria-pressed', String(run.routeMode.startsWith(route.dataset.route ?? 'none')))
    shell.querySelector('[data-data-kind]')!.textContent = run.dataKind === 'teaching_fixture' ? '模拟操作' : '已有实验记录'
    shell.querySelector('[data-step-status]')!.textContent = '第 ' + (guideState.currentStepId ? Math.max(1, guideState.steps.findIndex(step => step.id === guideState.currentStepId) + 1) : guideState.steps.length) + ' / ' + guideState.steps.length + ' 步'
    const saveState = persistence.getStatus().state
    let saveText = '待保存'
    if (saveState === 'saved') saveText = '已保存'
    else if (saveState === 'unavailable') saveText = '保存待确认'
    shell.querySelector('[data-save-state]')!.textContent = saveText
    const completed = guideState.steps.filter(step => step.status === 'complete' || step.status === 'skipped')
    put('[data-completed]', '<h2>完成清单</h2>' + (completed.length ? '<ul>' + completed.map(step => '<li>' + escape(step.title) + (step.status === 'skipped' ? '（本对照无需操作）' : ' · 已完成') + '</li>').join('') + '</ul>' : '<p class="task-note">暂无已完成步骤</p>'))
    const oldActions = shell.querySelector<HTMLElement>('[data-dock-actions]')!
    const heading = shell.querySelector<HTMLElement>('.dock-review-status')!
    const taskCard = shell.querySelector<HTMLElement>('[data-guide-task]')!
    oldActions.hidden = guideEnabled
    oldActions.inert = guideEnabled
    heading.hidden = guideEnabled
    taskCard.hidden = !guideEnabled
    shell.querySelector<HTMLElement>('[data-legacy-controls]')!.hidden = guideEnabled
    const routeButtons = shell.querySelector<HTMLElement>('#route-controls')
    if (routeButtons) {
      routeButtons.hidden = false
      routeButtons.inert = false
    }
    const readings = notebookReadings(s, context)
    const metricHtml = (r: { label: string; text: string; reason: string }) => '<div class="notebook-reading"><dt>' + escape(r.label) + '</dt><dd>' + escape(r.text) + '</dd>' + (r.reason ? '<small>' + escape(studentText(r.reason)) + '</small>' : '') + '</div>'
    put('[data-ledger-readings]', '<h2>' + escape(groupNames[group.kind]) + ' · 配制记录</h2><dl class="notebook-metrics">' + readings.metrics.map(metricHtml).join('') + readings.concentrations.map(metricHtml).join('') + '</dl><p class="task-note">' + escape(readings.budgetNote) + '</p>' + (run.dataKind === 'teaching_fixture' ? '<p class="task-note">教学计划与示意数据，非学生实测结果。</p>' : ''))
    const processing = panel === 'samples' || ['processing', 'analysis'].includes(guideState.currentStepId ?? '') || selectedId.startsWith('sample:')
    const activeSample = currentSample(s, context, processing ? chosenSamples.get(key()) ?? null : null, processing)
    shell.querySelector<HTMLElement>('[data-current-sample]')!.hidden = !activeSample
    put('[data-current-sample]', activeSample ? '<h2>当前样品</h2><strong>' + escape(sampleName(s, activeSample.id)) + '</strong><p>来源：' + escape(groupNames[group.kind]) + '</p><button data-open="samples">查看终止与处理</button>' : '')
    const entries = operationEntries(s, context).slice(-24)
    put('[data-log]', '<h2>操作时间线</h2>' + (entries.length ? '<ol class="operation-log">' + entries.map(entry =>
      '<li><div class="operation-times"><time>' + escape(entry.wallTime) + '</time></div><span>' + escape(studentText(entry.text)) + '</span></li>').join('') + '</ol>' : '<p class="task-note">暂无操作记录</p>'))
    const bottles = lots.map(lot => ({ entityId: 'reagent:' + lot.id, label: studentReagentName(lot) + (lot.activities.length ? ' 酶液管' : ''), color: lotLiquidColor(lot), recommended: guideEnabled && guided && guideState.goalEntityId === 'reagent:' + lot.id, schematic: lot.sourceKind === 'teaching_fixture', presentation: lot.activities.length ? 'enzyme_tube' as const : 'bottle' as const }))
    sceneAdapter.syncPracticalObjects?.({ contextKey: key(), mode: run.routeMode, bottles,liquidColor:mixedTeachingColor((c?.transfers??[]).filter(t=>t.direction==='input').map(t=>({volumeUl:t.volumeUl,color:lotLiquidColor(s.reagentLots.find(l=>l.id===t.lotId))})),defaultLiquidColor(run.routeMode)),
      liquidFraction: visualFill(c,run.phase),liquidBinding:liquidBinding(c),
      deviceState: deriveDeviceState(s, context),inScene:{...sceneState,guidance:{enabled:guideEnabled&&guideState.enabled,targetId:guideState.goalEntityId,smallStepId:guideState.currentSmallStepId,recommendedLotIds:progress.recommendedLotIds,reducedMotion:matchMedia('(prefers-reduced-motion:reduce)').matches}} })
    let caption = ''
    if (sceneState.deviceStatus !== 'proposed' || selectedId === 'equipment' || guideState.goalEntityId === 'equipment') {
      caption = devicePresentationText(sceneState)
    } else if (selectedId === 'pipette' || guideState.goalEntityId === 'pipette') {
      caption = pipettePresentationText(sceneState)
    }
    guideController.sync(guideState, guideEnabled, caption)
    let activityText = ''
    if (actionBusy) {
      let prefix = '自动辅助：'
      if (playback.status === 'demo') prefix = '动作演示，不计入实验：'
      else if (playback.status === 'waiting') prefix = '等待样品处理：'
      activityText = prefix + playback.label
    }
    guideController.setActivity(activityText)
    updateCameraStatus()
    const presented = getPresentedControls(sceneState)
    const primaryIntent = guideState.primaryAction?.intent
    const frontDosing = !!guideState.addition?.enrolled && ['choose', 'volume', 'retrieve', 'aspirate', 'dispense'].includes(guideState.currentSmallStepId ?? '')
    const equivalentControls = presented.filter(control => !(frontDosing && (control.intent.kind === 'volume' || control.intent.kind === 'page' || control.intent.kind === 'command' && ['aspirate', 'dispense', 'discard'].includes(control.intent.command))) && (control.id === 'pipette-tip' || control.intent.kind === 'handling' || control.ownerId === selectedId || control.ownerId === guideState.goalEntityId) && !(primaryIntent?.kind === 'scene' && control.intent.kind === 'command' && control.intent.command === primaryIntent.intent.command))
    taskScope = key() + '|' + guideState.currentStepId
    put('[data-guide-task]', guideEnabled ? renderTaskCard(guideState, {
      automation: { state: playback, busy: actionBusy, blockedReason: getOperationPlan(s, context, sceneState, guideState).blockedReason },
      viewLabel: sceneAdapter.getCurrentView?.().label ?? '本路线全景',
      objectLabel: sceneAdapter.getSceneItems?.().find(i => i.id === guideState.goalEntityId)?.label ?? '本步器材',
      groupLabel: groupNames[group.kind],
      teachingPlan: run.dataKind === 'teaching_fixture',
      controls: equivalentControls,
      feedbackText: lastFeedback,
      frontPhase: ['assembling', 'configuring', 'ready'].includes(run.phase),
      tipAttached: sceneState.tipAttached,
      statusText: caption,
      checklist: frontChecklist(s, context),
    }) : '')
    if (actionBusy) {
      for (const button of taskCard.querySelectorAll<HTMLButtonElement | HTMLInputElement>('input,button:not([data-auto-stop]):not([data-action-speed]):not([data-operation-mode])')) button.disabled = true
    }
    const feedbackHost = shell.querySelector<HTMLElement>(guideEnabled ? '[data-feedback-slot]' : '[data-feedback-home]')!
    if (feedbackNode.parentElement !== feedbackHost) feedbackHost.append(feedbackNode)
    const legacyLabelItems = [
      { entityId: 'reaction', label: run.routeMode.startsWith('R3_') ? '反应容器' : '反应管' },
      { entityId: 'equipment', label: run.routeMode.startsWith('R3_') ? '培养设备' : '恒温设备' },
      { entityId: 'sample-rack', label: '样品架' },
      { entityId: 'hplc', label: 'HPLC分析台' },
      { entityId: 'pipette', label: '移液器' },
      { entityId: 'prep-station', label: '样品前处理台' },
      ...bottles,
    ]
    const sceneItems = sceneAdapter.getSceneItems?.()
    const labelItems = sceneItems ? [...sceneItems.map(i => ({ entityId: i.id, label: i.label })), ...bottles, ...sceneState.samples.map(v => ({ entityId: 'sample:' + v.id, label: v.label }))] : legacyLabelItems
    const currentView = sceneAdapter.getCurrentView?.()
    for (const node of shell.querySelectorAll('[data-current-view],[data-review-view]')) node.textContent = currentView?.label ?? '本路线全景'
    const tools = currentStepTools(s, context, guideState, sceneItems ?? legacyLabelItems.map(i => ({ id: i.entityId, label: i.label })))
    put('[data-current-tools]', tools.map(item => {
      let symbol = '◉'
      if (item.id.startsWith('reagent:')) symbol = '▰'
      else if (item.id === 'pipette') symbol = '⌁'
      return '<article class="current-tool" data-current="' + (item.id === guideState.goalEntityId) + '"><button type="button" data-entity="' + escape(item.id) + '" aria-pressed="' + (item.id === selectedId) + '"><span class="tool-symbol" aria-hidden="true">' + symbol + '</span><strong>' + escape(item.label) + '</strong><small>' + escape(item.status) + '</small></button><button type="button" class="tool-locate" data-repair-entity="' + escape(item.id) + '" aria-label="定位' + escape(item.label) + '">⌖ 定位</button></article>'
    }).join(''))
    put('[data-scene-items]', (sceneItems ?? []).map(i => '<button data-select-device="' + escape(i.id) + '" title="' + escape(i.use) + '">' + escape(i.label) + '</button>').join(''))
    for (const item of labelItems) {
      let label = [...labelLayer.querySelectorAll<HTMLButtonElement>('button')].find(b => b.dataset.entity === item.entityId)
      if (!label) {
        label = document.createElement('button')
        label.type = 'button'
        label.className = 'bench-label'
        label.dataset.entity = item.entityId
        labelLayer.append(label)
      }
      label.dataset.presentation = bottles.find(b => b.entityId === item.entityId)?.presentation ?? 'equipment'
      const use = sceneItems?.find(i => i.id === item.entityId)?.use ?? (item.entityId.startsWith('reagent:') ? '按本步计划移液' : '按任务指引操作')
      label.textContent = item.label
      label.title = use
      label.setAttribute('aria-label', '选择' + item.label + '，' + use)
      label.setAttribute('aria-pressed', String(item.entityId === selectedId))
      label.classList.toggle('recommended', bottles.some(b => b.entityId === item.entityId && b.recommended))
    }
    for (const label of [...labelLayer.querySelectorAll<HTMLButtonElement>('button')]) if (!labelItems.some(item => item.entityId === label.dataset.entity)) label.remove()
    let guide: string | null = null
    if (guideEnabled && editing && guided) {
      if (['buffer', 'medium'].includes(progress.current?.id ?? '')) guide = reactionObjectName(run.routeMode)
      else if (progress.current?.id === 'conditions') guide = equipmentObjectName(run.routeMode)
    }
    sceneAdapter.setGuidanceTarget?.(guide)
    let actions = ''
    const selectedLabel = labelItems.find(i => i.entityId === selectedId)?.label ?? '请选择台面物品'
    if (selectedId.startsWith('reagent:')) {
      const lotId = selectedId.slice(8)
      const signature = JSON.stringify([run.id, group.id, run.revision, lotId, lots.map(l => [l.id, l.availableVolumeUl])])
      if (signature !== doseSignature) {
        doseSignature = signature
        intents.clear()
        for (const preset of createAdditionPresets(s, context, lotId, createOperationId('preset-dose'))) {
          if (preset.action) intents.set(preset.volumeUl, preset.action)
        }
      }
      const presets = createAdditionPresets(s, context, lotId, 'display-only')
      actions = presets.map(p => '<span class="dock-choice" title="' + escape(p.reason) + '"><button data-dose="' + p.volumeUl + '" ' +
        (p.enabled && !sceneState.pending && performance.now() >= doseHoldUntil ? '' : 'disabled') +
        ' aria-label="' + (sceneState.enabled ? '吸取' : '加入') + p.volumeUl + '微升' + (p.enabled ? '' : '，' + escape(p.reason)) + '">' +
        (sceneState.enabled ? '吸取 ' : '加入 ') + p.volumeUl + ' μL</button></span>').join('')
      if (sceneState.enabled) {
        const enzyme = lots.find(l => l.id === lotId)?.activities.length
        if (enzyme) actions = button('retrieve-enzyme', '从冰盒取用酶液', !sceneState.retrievedLotIds.includes(lotId), '本组已经取用此批次酶液。') + actions
        actions += button('dispense', '向本组反应管排液', sceneState.pending, '请先选择量程并吸液。') + button('discard', '弃液', sceneState.pending, '移液器尚无待排液操作。')
      }
      if (due && due.actionSpecification.lotId === lotId && due.targetId === c?.id) actions += button('execute-due', '执行当前计划操作')
    } else if (selectedId === 'hplc') actions = button('analysis', '核对分析依据') + button('samples', '按编号查看样品')
    else if (selectedId === 'sample-rack') actions = button('samples', '查看样品与处理')
    else if (selectedId === 'pipette') actions = (sceneState.enabled ? sceneState.volumes.map(v => '<button data-scene-volume="' + v + '" aria-pressed="' + (v === sceneState.volumeUl) + '">' + v + ' μL</button>').join('') + button('aspirate', '吸液', !sceneState.pending, '请先排液或弃液。') + button('dispense', '向本组反应管排液', sceneState.pending, '请先吸液。') + button('discard', '弃液', sceneState.pending) : '') + button('current-reagent', '选择本步试剂', progress.recommendedLotIds.length > 0, '当前步骤无需移液。') + button('reaction', '查看反应容器')
    else if (selectedId === 'prep-station') actions = button('samples', '查看样品与处理')
    else if (selectedId === 'ice-box') actions = button('enzyme-select', '选择本步酶液', progress.recommendedLotIds.some(id => lots.find(l => l.id === id)?.activities.length), '当前步骤无需加入酶液。')
    else if (['quench', 'filter'].includes(selectedId)) actions = button('samples', '选择样品并记录处理')
    else if (selectedId === 'tip-box') actions = button('current-reagent', '进入本步移液', progress.recommendedLotIds.length > 0, '当前步骤无需移液。')
    else if (selectedId === 'inoculation') actions = button('inoculate', '记录本组接种', editing && group.kind === 'complete' && progress.current?.id === 'cells' && run.dataKind === 'teaching_fixture', group.kind === 'no_cells' ? '无细胞对照无需接种。' : '请先完成培养基与装液步骤。') + button('reaction', '查看培养容器')
    else if (selectedId === 'feed-system') actions = button('timeline', '查看补料计划')
    else if (['agitation', 'aeration'].includes(selectedId)) actions = button('equipment', '核对培养条件')
    else if (selectedId === 'equipment') {
      const canSet = editing && guided && progress.current?.id === 'conditions' && progress.remainingVolumeUl === 0 && c?.mixed === true && (!sceneState.enabled || sceneState.placed)
      const setupActions = sceneState.enabled && editing ? button('place-device', '放入当前设备', !sceneState.placed, '本组容器已放入。') + button('temperature-minus', '温度−') + button('temperature-plus', '温度+（' + sceneState.temperatureC + '°C）') + button('reference-settings', '选择文献设定') + (run.routeMode === 'R3_fermenter' ? button('ph-minus', 'pH−') + button('ph-plus', 'pH+（' + sceneState.ph + '）') + button('rpm-minus', '转速−') + button('rpm-plus', '转速+（' + sceneState.rpm + '）') : '') : ''
      let phaseButton: string
      if (run.phase === 'ready') {
        let startLabel = '启动设备'
        if (run.routeMode.startsWith('R1_')) startLabel = '启动恒温混匀仪'
        else if (run.routeMode === 'R3_shake_flask') startLabel = '启动摇床'
        phaseButton = button('start', startLabel, validateSopStart(s, run).length === 0, '请先完成各组的准备和启动审核。')
      } else if (run.phase === 'running') {
        phaseButton = button('clock-toggle', clock.status === 'paused' ? '继续运行' : '暂停运行')
      } else {
        phaseButton = button('conditions', '放入并设定 ' + getSopDefinition(run.routeMode).temperatureC + '°C', canSet, '请先完成本组加样、补液和混匀。')
      }
      actions = setupActions + phaseButton + button('reaction', '返回反应管')
    } else if (selectedId.startsWith('sample:')) {
      const sample = sceneState.samples.find(v => 'sample:' + v.id === selectedId)
      if (sample) {
        if (sample.status === 'collected') actions += button('scene-quench', '开始样品终止')
        if (sample.status === 'quenching') actions += button('scene-sample-speed', '处理计时120×') + button('scene-sample-pause', '暂停/继续处理') + button('scene-complete', '确认终止完成', sample.quenchDurationMs !== null && sample.quenchElapsedMs >= sample.quenchDurationMs, '处理时间尚未达到要求。')
        if (['quenched', 'processing'].includes(sample.status) && sample.nextStep) actions += button('scene-process', '记录下一步前处理')
        actions += button('scene-handoff', '交接至HPLC') + button('scene-inject', '进样分析') + button('samples', '查看样品记录')
      }
    } else {
      if (!guided || !c) actions = button('new-practice', '开始本路线练习')
      else if (run.phase === 'draft') actions = button('restart', '重新开始装配')
      else if (editing || run.phase === 'ready') {
        const allReady = validateSopStart(s, run).length === 0
        actions = button('mix', '混匀', editing && (c.nominalVolumeUl.value ?? 0) > 0, '请先加入试剂。') +
          button('equipment', '放入设备', editing, '当前阶段不允许修改反应条件。') +
          (progress.current?.id === 'cells' ? button('inoculate', '记录模拟接种', run.dataKind === 'teaching_fixture') : '') +
          (run.routeMode === 'R2_hydrolysis' && progress.current?.id === 'substrates' && getSopDmsoChoice(s, context) === null ? button('scheme', '选择文献方案') : '') +
          button('other-group', '切换实验组') +
          (run.phase === 'ready' ? button('start', run.routeMode.startsWith('R3_') ? '启动培养' : '启动反应', allReady, '请先完成当前步骤。') : button('review', '核对启动条件', allReady, '操作未完成：请先补齐当前步骤需要的试剂。'))
      } else if (run.phase === 'running') {
        actions = [10, 20, 100].map(v => button('sample-' + v, '取样 ' + v + ' μL', run.dataKind === 'teaching_fixture' && (c.nominalVolumeUl.value ?? 0) >= v, run.dataKind === 'teaching_fixture' ? '当前反应液不足。' : '预设样品管尚未由教师确认。')).join('') +
          button('clock-toggle', clock.status === 'paused' ? '继续计时' : '暂停计时') + button('samples', '查看样品') + button('finish', '记录结束')
      } else actions = button('samples', '查看样品') + button('analysis', '核对分析依据')
      if (due) actions += button('execute-due', '执行当前计划操作', due.type === 'endpoint' || due.targetId === c?.id, '请先定位待操作实验组。')
    }
    shell.querySelector('[data-selected-object]')!.textContent = selectedLabel + ' · ' + groupNames[group.kind]
    if (sceneState.enabled && ['equipment', 'pipette'].includes(selectedId)) actions = presented.filter(c => c.ownerId === selectedId).map(c => '<span title="' + escape(c.reason ?? c.label) + '"><button type="button" data-presented-control="' + escape(c.id) + '" ' + (c.enabled ? '' : 'disabled') + '>' + escape(c.label) + '</button></span>').join('')
    put('[data-dock-actions]', guideEnabled ? '' : actions + presented.filter(c => c.intent.kind === 'tip' || c.intent.kind === 'handling' || c.intent.kind === 'tool' || c.id.startsWith('model-volume-')).map(c => '<button type="button" data-presented-control="' + escape(c.id) + '" ' + (c.enabled ? '' : 'disabled ') + ' title="' + escape(c.reason ?? c.label) + '">' + escape(c.label) + '</button>').join('') + button('inspect-selected', '查看近景'))
    if (panel && dialog.open && !['help','intro','reset','paused','scheme'].includes(panel)) renderDialog()
    } finally {
      rendering = false
    }
  }
  function renderDialog(): void {
    if (!panel) return
    const s = state()
    const run = currentRun()
    const sampleId = chosenSamples.get(key()) ?? null
    shell.querySelector('#practical-dialog-title')!.textContent = titles[panel]
    if (panel === 'timeline') {
      const body = shell.querySelector<HTMLElement>('[data-dialog-body]')!
      if (timelineHost.parentElement !== body) {
        cache.delete('[data-dialog-body]')
        body.replaceChildren(timelineHost)
      }
      if (timelineContextKey !== key()) {
        timelineContextKey = key()
        timelinePanel.setContext(context.runId, context.groupId)
      }
      return
    }
    let html = ''
    if (panel === 'intro') {
      const choice = introMode ?? run.routeMode
      const routes: Array<{ mode: RouteMode; title: string; description: string }> = [
        { mode: choice.startsWith('R1_') ? choice : 'R1_standard', title: 'R1 双酶糖基化', description: '练习双酶协同配制与恒温反应。' },
        { mode: 'R2_hydrolysis', title: 'R2 芦丁水解', description: '练习水解、独立加热终止与前处理。' },
        { mode: choice.startsWith('R3_') ? choice : 'R3_shake_flask', title: 'R3 工程菌转化', description: '练习培养准备与后续转化顺序。' },
      ]
      html = '<p>选择本次练习路线，再进入操作台。选择卡片只作预选，已有实验记录会保留。</p><div class="guide-route-cards">' +
        routes.map(route => '<button type="button" data-guide-route="' + route.mode + '" aria-pressed="' + (choice === route.mode) + '"><strong>' + escape(route.title) + '</strong><span>' + escape(route.description) + '</span></button>').join('') +
        '</div><p>模拟试剂与移液用量为教学计划，不能作为实物配方或实测结果。</p><button data-command="begin-practice">进入模拟操作</button>'
    }
    if (panel === 'reset') html = '<p>当前实验将清空反应液并回到起点，计时归零。历史操作保留，已消耗试剂不退回库存，其他实验不受影响。</p><button data-command="confirm-reset">确认重置当前实验</button>'
    if (panel === 'scheme') html = '<p>原文两处记载不一致，请选择教师指定的方案。选用参数将保留在实验摘要中。</p><div class="choice-row"><button data-command="scheme-methods">方法与图注方案</button><button data-command="scheme-results">结果段方案</button></div>'
    if (panel === 'paused') html = '<p>检测到离开页面，实验已自动暂停。请核对任务后手动继续，离开期间不补算实验时间。</p>'
    if (panel === 'help') html = '<p class="hint-mode">' + hintMode + '</p><p data-advisor-hint>' + escape(hint || '点击“给我一句提示”，获取当前任务的操作建议。') + '</p><button data-request-hint>给我一句提示</button>'
    if (panel === 'samples') {
      const model = samplingVolumeModel(s, context, sampleVolumes.get(key()) ?? null)
      html = (run.phase === 'running' ? '<section class="review-card"><h3>按计划采集本组样品</h3>' +
        renderVolumeInput({ ...model, disabled: model.disabled || automation.isBusy() }, 'sample', key(), { label: '取样体积', purpose: 'sample' }) +
        '<button type="button" data-sample-collect ' + (model.disabled || model.value === null || automation.isBusy() ? 'disabled' : '') + '>确认取样</button><p>取样成功后才扣减源容器；取样不等于终止。</p></section>' : '') +
        renderSampleReview(s, context, sampleId) + protocolVolumeReference(s, context, sampleId)
    }
    if (panel === 'analysis') html = renderAnalysisReview(s, context)
    put('[data-dialog-body]', html)
  }
  async function requestHint(): Promise<void> {
    const sequence = ++requestSequence
    const runId = context.runId
    hintAbort?.abort()
    hintAbort = new AbortController()
    const ctx = buildAdvisorContext({ snapshot: store.getSnapshot(), runId, groupId: context.groupId, requestId: createOperationId('hint'), triggerType: 'user_help', recentActions: triggers.getRecentActions(runId), blockingIssues: blockedIssues })
    if (!triggers.userHelp(ctx, performance.now())) {
      hint = '请先尝试当前提示，再继续操作。'
      renderDialog()
      return
    }
    try {
      const reply = await advisor.requestHint(ctx, hintAbort.signal)
      if (disposed || sequence !== requestSequence || context.runId !== runId || currentRun().revision !== ctx.runRevision) return
      hint = studentText(reply.hintText)
      hintMode = reply.delivery?.mode === 'ai' ? 'AI提示' : '规则提示'
      hintRevision = ctx.runRevision
      hintRunId = runId
      if (panel === 'help') renderDialog()
    } catch {
      if (!disposed && sequence === requestSequence) {
        hint = '请按当前步骤选择试剂；如缺少资料，请联系教师。'
        hintMode = '规则提示'
        if (panel === 'help') renderDialog()
      }
    }
  }
  function command(id: string): void {
    const s = state()
    const run = currentRun()
    const c = primaryContainer(s, context)
    const p = getSopProgress(s, context)
    const live = sceneSession.getView()
    if (live.enabled) {
      const commands: Record<string, Extract<InSceneIntent, { kind: 'command' }>['command']> = {
        'retrieve-enzyme': 'retrieve', aspirate: 'aspirate', dispense: 'dispense', discard: 'discard',
        'place-device': 'place', 'reference-settings': 'reference', conditions: 'commit', mix: 'mix', review: 'audit', start: 'start',
        'clock-toggle': 'pause', inoculate: 'inoculate', 'scene-quench': 'quench', 'scene-sample-speed': 'sample_speed',
        'scene-sample-pause': 'sample_pause', 'scene-complete': 'complete_quench', 'scene-process': 'process',
        'scene-handoff': 'handoff', 'scene-inject': 'inject',
      }
      if (commands[id]) {
        const outcome = performSceneIntent({ kind: 'command', command: commands[id], sampleId: chosenSamples.get(key()) })
        if (id === 'inoculate' && outcome.accepted) sceneAdapter.focusEntity?.('inoculation')
        return
      }
      if (id === 'temperature-plus' || id === 'temperature-minus') {
        performSceneIntent({ kind: 'temperature', value: live.temperatureC + (id === 'temperature-plus' ? 1 : -1) })
        return
      }
      if (id === 'ph-plus' || id === 'ph-minus') {
        performSceneIntent({ kind: 'ph', value: (live.ph ?? 6.5) + (id === 'ph-plus' ? 0.1 : -0.1) })
        return
      }
      if (id === 'rpm-plus' || id === 'rpm-minus') {
        performSceneIntent({ kind: 'rpm', value: (live.rpm ?? 300) + (id === 'rpm-plus' ? 25 : -25) })
        return
      }
    }
    if (id === 'inspect-selected') {
      sceneAdapter.focusEntity?.(selected())
      render()
      return
    }
    if (id === 'enzyme-select') {
      const lotId = p.recommendedLotIds.find(id => s.reagentLots.find(l => l.id === id)?.activities.length)
      if (lotId) selectEntity('reagent:' + lotId)
      return
    }
    if (id === 'timeline') {
      open('timeline')
      return
    }
    if (id === 'current-reagent') {
      const lotId = p.recommendedLotIds[0]
      if (lotId) selectEntity('reagent:' + lotId)
      return
    }
    if (id === 'begin-practice') {
      startPractice()
      return
    }
    if (id === 'new-practice') {
      open('intro')
      return
    }
    if (id === 'restart') {
      send('run.transition', { nextPhase: 'assembling' })
      return
    }
    if (id === 'reaction' || id === 'equipment') {
      selectEntity(id)
      return
    }
    if (id === 'samples' || id === 'analysis' || id === 'scheme') {
      open(id)
      return
    }
    if (id === 'mix' && c) send('ledger.mix', { containerId: c.id })
    if (id === 'conditions') {
      const d = getSopDefinition(run.routeMode)
      send('sop.conditions', { groupId: context.groupId, temperatureC: d.temperatureC, ph: d.ph, equipmentPlaced: true, note: d.ph === null ? '模拟练习：摇瓶pH与转速未提供，待教师确认。' : '按本次练习参考条件确认设备设定，非传感器实测。' })
    }
    if (id === 'inoculate' && run.dataKind === 'teaching_fixture') send('sop.inoculation', { groupId: context.groupId, strainId: 'BS400G', reference: '模拟接种身份确认；细胞量与接种体积未测定。' })
    if (id === 'other-group') {
      const other = s.groups.find(g => g.runId === run.id && g.id !== context.groupId)
      if (other) changeGroup(other.id)
    }
    if (id === 'review' && validateSopStart(s, run).length === 0) {
      if (run.phase === 'assembling' && !send('run.transition', { nextPhase: 'configuring' })) return
      send('run.transition', { nextPhase: 'ready' })
    }
    if (id === 'start') send('run.transition', { nextPhase: 'running' })
    if (id === 'clock-toggle') {
      const clock = s.clocks.find(c => c.runId === run.id)!
      send('timeline.control', { command: clock.status === 'paused' ? 'resume' : 'pause', reason: '手动暂停实验计时' })
    }
    if (id === 'speed-1' || id === 'speed-120') send('timeline.control', { command: 'speed', speed: id === 'speed-1' ? 1 : 120 })
    if (id === 'jump') send('timeline.control', { command: 'jump' })
    if (id === 'finish') send('run.transition', { nextPhase: 'finished' })
    if (id.startsWith('sample-') && c) {
      if (send('sample.quickCollect', { sourceContainerId: c.id, volumeUl: Number(id.slice(7)) })) {
        open('samples')
        sceneAdapter.highlightEntity?.('sample-rack')
      }
    }
    if (id === 'scheme-methods' || id === 'scheme-results') {
      if (send('sop.dmso', { groupId: context.groupId, percent: id === 'scheme-methods' ? 5 : 0.5, basis: id === 'scheme-methods' ? '教师任务选择方法与图注方案；保留原文冲突。' : '教师任务选择结果段方案；保留原文冲突。' })) {
        dialog.close()
        panel = null
      }
    }
    if (id === 'confirm-reset') {
      const result = store.resetRun(run.id)
      feedback(result.accepted ? '当前实验已重置。' : '当前实验暂不能重置。')
      dialog.close()
      panel = null
      selectEntity('reaction')
    }
    const due = nextDueEvent(s, context.runId)
    if (id === 'locate-due' && due) {
      const target = s.containers.find(c => c.id === due.targetId && c.runId === run.id)
      if (target && target.groupId !== context.groupId) {
        context = { runId: run.id, groupId: target.groupId }
        options.onContextChange(context)
      }
      dialog.close()
      panel = null
      const lotId = typeof due.actionSpecification.lotId === 'string' ? due.actionSpecification.lotId : null
      selectEntity(lotId ? 'reagent:' + lotId : 'reaction')
      teachingScene.returnToStep?.()
    }
    if (id === 'execute-due' && due) {
      teachingScene.returnToStep?.()
      send('timeline.execute', { eventId: due.id, planVersion: run.planVersion })
    }
    if (id === 'skip-due' && due) send('timeline.skip', { eventId: due.id, reason: '学生选择跳过当前计划任务，已记录偏差。' })
    if (p.current?.id === 'conditions' && id === 'conditions') render()
  }
  function sampleAction(id: string, sampleId: string): void {
    const s = state()
    const sample = s.samples.find(v => v.id === sampleId && v.runId === context.runId && v.groupId === context.groupId)
    if (!sample) return
    if (id === 'heat') send('sample.startQuench', { sampleId, protocolId: 'r2_heat', methanolLotId: null, methanolVolumeUl: null })
    if (id === 'methanol') {
      const lot = s.reagentLots.find(l => l.solvents.some(v => v.solventId === 'methanol' && v.volumeFraction === 1) && (l.sourceKind === 'teaching_fixture') === (currentRun().dataKind === 'teaching_fixture'))
      send('sample.startQuench', { sampleId, protocolId: 'r1_standard_methanol', methanolLotId: lot?.id ?? null, methanolVolumeUl: 400 })
    }
    if (id === 'complete') send('sample.completeQuench', { sampleId })
    if (id === 'speed' || id === 'pause' || id === 'resume') send('sample.control', { sampleId, command: id === 'speed' ? 'speed' : id, speed: id === 'speed' ? 120 : undefined, reason: '手动暂停样品处理计时' })
    if (id === 'ready' || id === 'handoff') send('sample.' + id, { sampleId })
    if (id.startsWith('process-')) {
      const type = id.slice(8) as SampleProcessingKind
      if (!['extraction', 'freeze_dry', 'methanol_reconstitution', 'filter_0_45um', 'custom_processing'].includes(type)) return
      const parameters = emptyProcessingParameters()
      parameters.note = '流程练习：未提供的体积、回收与处理参数待确认。'
      if (type === 'filter_0_45um') parameters.poreSizeUm = 0.45
      if (type === 'methanol_reconstitution') parameters.solventId = 'methanol'
      send('sample.process', { sampleId, stepType: type, parameters })
    }
  }
  // 所有指引控件复用既有派发器/会话，不新增业务状态。
  function currentGuide() {
    const view = sceneSession.getView()
    return presentGuideControls(getGuideState(store.getSnapshot(), context, { selectedEntityId: selected(), volumeUl: view.volumeUl }), view)
  }
  function executeGuideAction(id: string): void {
    teachingScene.prepareOperation?.()
    const action = currentGuide().primaryAction
    if (!action || action.id !== id) {
      feedback('任务已更新，请按当前指引继续。')
      guideController.reject('任务已更新，请重新选择当前动作。')
      render()
      return
    }
    if (!action.enabled) {
      guideController.reject(action.disabledReason ?? '请先完成当前准备事项。')
      return
    }
    const intent = action.intent
    if (intent.kind === 'select') selectEntity(intent.entityId)
    else if (intent.kind === 'volume') performSceneIntent({ kind: 'volume', value: intent.volumeUl })
    else if (intent.kind === 'scene') {
      if (intent.intent.lotId) selectEntity('reagent:' + intent.intent.lotId)
      performSceneIntent({ ...intent.intent, contextKey: key() })
    } else if (intent.kind === 'group') changeGroup(intent.groupId)
    else command(intent.command)
  }
  shell.addEventListener('change', event => {
    const input = event.target
    if (input instanceof HTMLInputElement && input.hasAttribute('data-sample-time')) {
      try {
        localStorage.setItem('lab-sample-time:' + input.dataset.sampleTime, input.value)
      } catch {}
      return
    }
    if (input instanceof HTMLInputElement && input.hasAttribute('data-volume-input')) {
      if (isSampleEditor(input)) submitSampleVolume(input.value, input)
      else submitVolume(input.value, input)
    }
  }, { signal: abort.signal })
  shell.addEventListener('keydown', event => {
    const input = event.target
    if (!(input instanceof HTMLInputElement) || !input.hasAttribute('data-volume-input')) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (isSampleEditor(input)) submitSampleVolume(input.value, input)
      else submitVolume(input.value, input)
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const next = stepVolume(isSampleEditor(input) ? samplingVolumeModel(store.getSnapshot(), context, sampleVolumes.get(key()) ?? null) : currentVolumeModel(), event.key === 'ArrowUp' ? 1 : -1)
      if (next !== null) {
        if (isSampleEditor(input)) submitSampleVolume(String(next), input)
        else submitVolume(String(next), input)
      }
    }
  }, { signal: abort.signal })
  shell.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('button,a[data-literature-link]') : null
    if (!target || target instanceof HTMLButtonElement && target.disabled) return
    if (target.dataset.operationMode) {
      automation.setMode(target.dataset.operationMode === 'auto' ? 'auto' : 'manual')
      render()
      return
    }
    if (target.dataset.actionSpeed) {
      automation.setSpeed(target.dataset.actionSpeed === '2' ? 2 : 1)
      render()
      return
    }
    if (target.hasAttribute('data-auto-stop')) {
      automation.stop()
      render()
      return
    }
    if (target.hasAttribute('data-auto-run')) {
      void startAutomatic()
      return
    }
    if (target.hasAttribute('data-action-demo')) {
      void startAutomatic(true)
      return
    }
    const switches = target.matches('[data-mode],[data-group],[data-guide-mode],[data-guide-step],[data-guide-route],[data-camera-free],[data-camera-reset],[data-camera-overview],[data-camera-inspect]') || target.dataset.open === 'intro' || target.dataset.command === 'begin-practice' || target.dataset.command === 'confirm-reset'
    if (switches) automation.stop()
    if (automation.isBusy() && target.matches('[data-entity],[data-select-device],[data-guide-action],[data-guide-source],[data-guide-volume],[data-guide-discard],[data-guide-locate],[data-presented-control],[data-repair-entity],[data-scene-volume],[data-dose],[data-command],[data-sample-action],[data-select-sample],[data-record-gap],[data-sample-collect]')) {
      event.preventDefault()
      feedback('辅助动作进行中；如需手动操作，请先停止。')
      return
    }
    if (target.hasAttribute('data-sample-collect')) {
      const model = samplingVolumeModel(store.getSnapshot(), context, sampleVolumes.get(key()) ?? null)
      const result = resolveVolumeInput(model, String(model.value ?? ''))
      if (result.accepted) {
        performSceneIntent({ kind: 'command', command: 'sample', volumeUl: result.value! })
        sampleVolumes.delete(key())
        renderDialog()
      } else guideController.reject(result.message)
      return
    }
    if (target.dataset.volumeStep) {
      const sample = isSampleEditor(target)
      const model = sample ? samplingVolumeModel(store.getSnapshot(), context, sampleVolumes.get(key()) ?? null) : currentVolumeModel()
      const next = stepVolume(model, target.dataset.volumeStep === '1' ? 1 : -1)
      if (next !== null) {
        if (sample) submitSampleVolume(String(next))
        else submitVolume(String(next))
      }
      return
    }
    if (target.dataset.volumeSuggested) {
      submitVolume(target.dataset.volumeSuggested)
      return
    }
    if (target.dataset.repairEntity) {
      selectEntity(target.dataset.repairEntity)
      sceneAdapter.focusEntity?.(target.dataset.repairEntity)
      return
    }
    if (target.dataset.guideSource) {
      selectEntity('reagent:' + target.dataset.guideSource)
      return
    }
    if (target.dataset.guideVolume) {
      const fresh = currentGuide().addition
      const preset = fresh?.presets.find(p => p.volumeUl === Number(target.dataset.guideVolume))
      if (!preset?.enabled) {
        guideController.reject(preset?.reason ?? '请选择当前批次的可用量程。')
        return
      }
      if (fresh?.lotId) selectEntity('reagent:' + fresh.lotId)
      performSceneIntent({ kind: 'volume', value: preset.volumeUl })
      return
    }
    if (target.hasAttribute('data-guide-discard')) {
      performSceneIntent({ kind: 'command', command: 'discard' })
      return
    }
    if (target.dataset.presentedControl) {
      const control = getPresentedControls(sceneSession.getView()).find(c => c.id === target.dataset.presentedControl)
      if (!control) {
        guideController.reject('当前对象已变化，请重新选择本步操作。')
        return
      }
      if (!control.enabled) {
        guideController.reject(control.reason ?? '请先完成当前准备事项。')
        return
      }
      performSceneIntent({ ...control.intent, contextKey: key() })
      render()
      return
    }
    if (target.hasAttribute('data-guide-mode')) {
      guideEnabled = !guideEnabled
      render()
      return
    }
    if (target.dataset.guideRoute) {
      const route = target.dataset.guideRoute
      if (['R1_standard', 'R1_fed_batch', 'R2_hydrolysis', 'R3_shake_flask', 'R3_fermenter'].includes(route)) {
        introMode = route as RouteMode
        renderDialog()
      }
      return
    }
    if (target.dataset.guideAction) {
      executeGuideAction(target.dataset.guideAction)
      return
    }
    if (target.hasAttribute('data-guide-locate')) {
      const goal = currentGuide().goalEntityId
      if (goal) {
        selectEntity(goal)
        teachingScene.returnToStep?.()
      }
      return
    }
    if (target.dataset.guideStep) {
      const step = currentGuide().steps.find(step => step.id === target.dataset.guideStep)
      if (step && step.status !== 'locked') {
        selectEntity(step.goalEntityId)
        sceneAdapter.focusEntity?.(step.goalEntityId)
      }
      return
    }
    if (target.dataset.entity) selectEntity(target.dataset.entity)
    if (target.dataset.selectDevice) {
      selectEntity(target.dataset.selectDevice)
      render()
    }
    if (target.dataset.mode) activateMode(target.dataset.mode as RouteMode)
    if (target.dataset.group && store.getSnapshot().groups.some(g => g.id === target.dataset.group && g.runId === context.runId)) {
      changeGroup(target.dataset.group)
    }
    if (target.id === 'tools-toggle') {
      const collapsed = shell.dataset.toolsCollapsed !== 'true'
      shell.dataset.toolsCollapsed = String(collapsed)
      shell.querySelector<HTMLElement>('#step-tools')!.inert = collapsed
      target.setAttribute('aria-expanded', String(!collapsed))
      target.setAttribute('aria-label', collapsed ? '展开实验工具' : '折叠实验工具')
      target.textContent = collapsed ? '▶' : '◀'
    }
    if (target.hasAttribute('data-liquid-closeup')) {
      const snapshot = store.getSnapshot()
      const sample = selected().startsWith('sample:') ? snapshot.samples.find(s => s.id === selected().slice(7)) : null
      const ledger = sample ? snapshot.sampleLedgers.find(l => l.id === sample.ledgerId) : primaryContainer(snapshot, context)
      if (ledger) teachingScene.focusLiquid?.(ledger.id)
      return
    }
    if (target.dataset.cameraZoom) {
      teachingScene.zoomView?.(target.dataset.cameraZoom === 'in' ? 1 : -1)
      return
    }
    if (target.hasAttribute('data-camera-inspect')) {
      if (selected()) sceneAdapter.focusEntity?.(selected())
      render()
      return
    }
    if (target.hasAttribute('data-camera-overview')) {
      teachingScene.focusOverview?.()
      render()
      return
    }
    if (target.hasAttribute('data-camera-free')) {
      teachingScene.freeCameraView?.()
      render()
      return
    }
    if (target.hasAttribute('data-camera-reset')) {
      if (teachingScene.returnToStep) teachingScene.returnToStep()
      else sceneAdapter.resetCamera(currentRun().routeMode)
      render()
      return
    }
    if (target.hasAttribute('data-save')) feedback(persistence.saveNow(true) ? '记录已保存。' : '保存未完成，请下载实验摘要。')
    if (target.hasAttribute('data-export')) {
      const blob = new Blob([JSON.stringify(store.exportRunSummary(context.runId), null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = '实验摘要-' + currentRun().routeMode + '.json'
      downloadUrls.add(url)
      document.body.append(link)
      link.click()
      link.remove()
      const timer = window.setTimeout(() => {
        URL.revokeObjectURL(url)
        downloadUrls.delete(url)
        downloadTimers.delete(timer)
      }, 2000)
      downloadTimers.add(timer)
    }
    if (target.hasAttribute('data-literature-link') && !persistence.saveNow()) {
      event.preventDefault()
      feedback('请先保存当前记录，再打开文献。')
    }
    if (target.dataset.open) open(target.dataset.open as Panel)
    if (target.hasAttribute('data-close-dialog')) {
      dialog.close()
      panel = null
    }
    if (target.hasAttribute('data-open-notebook')) {
      notebookPreference = notebook.dataset.open !== 'true'
      syncNotebook()
      if (notebookPreference && media.matches) notebook.querySelector<HTMLButtonElement>('[data-close-notebook]')!.focus()
    }
    if (target.hasAttribute('data-close-notebook')) {
      shell.querySelector<HTMLButtonElement>('[data-open-notebook]')!.focus()
      notebookPreference = false
      syncNotebook()
    }
    if (target.dataset.sceneVolume) performSceneIntent({ kind: 'volume', value: Number(target.dataset.sceneVolume) })
    if (target.hasAttribute('data-dose')) {
      if (performance.now() < doseHoldUntil || (event instanceof MouseEvent && event.detail > 1)) return
      const volume = Number(target.dataset.dose)
      if (sceneSession.getView().enabled) {
        doseHoldUntil = performance.now() + 500
        performSceneIntent({ kind: 'volume', value: volume })
        performSceneIntent({ kind: 'command', command: 'aspirate', lotId: selected().startsWith('reagent:') ? selected().slice(8) : undefined })
        window.clearTimeout(releaseTimer)
        releaseTimer = window.setTimeout(() => {
          doseSignature = ''
          render()
        }, 520)
        return
      }
      const action = intents.get(volume)
      if (!action) return
      doseHoldUntil = performance.now() + 500
      intents.delete(volume)
      const result = store.dispatch(action)
      blockedIssues = result.issues.filter(i => i.severity === 'block')
      feedback(result.accepted ? '✓ 已加入 ' + volume + ' μL' : presetReason(result.issues.find(i => i.severity === 'block')?.ruleId ?? ''))
      window.clearTimeout(releaseTimer)
      render()
      releaseTimer = window.setTimeout(() => {
        doseSignature = ''
        render()
      }, 520)
    }
    if (target.dataset.command) command(target.dataset.command)
    if (target.dataset.selectSample) {
      chosenSamples.set(key(), target.dataset.selectSample)
      render()
      renderDialog()
    }
    if (target.dataset.sampleAction && target.dataset.sampleId) sampleAction(target.dataset.sampleAction, target.dataset.sampleId)
    if (target.hasAttribute('data-record-gap')) send('analysis.gap', { sampleId: null, category: 'calibration', description: '当前分析任务尚缺原始信号或已审核校准依据，等待教师补充资料。' })
    if (target.hasAttribute('data-request-hint')) void requestHint()
  }, { signal: abort.signal })
  window.addEventListener('lab:route', event => {
    const detail = (event as CustomEvent<{ route?: string; mode?: RouteMode }>).detail
    if (detail?.mode) activateMode(detail.mode)
    else if (detail?.route === 'R1') activateMode(lastModes.get('R1') ?? 'R1_standard')
    else if (detail?.route === 'R2') activateMode('R2_hydrolysis')
    else if (detail?.route === 'R3') activateMode(lastModes.get('R3') ?? 'R3_shake_flask')
  }, { signal: abort.signal })
  const unsubscribe=store.subscribe(()=>{
    if(hint&&hintRevision>=0&&(currentRun().id!==hintRunId||currentRun().revision!==hintRevision)){hint='';hintAbort?.abort();requestSequence++}
    render()
  })
  const unsubscribeActions = store.subscribeActions(observation => {
    if (observation.runId === context.runId) {
      if (!observation.accepted) {
        const issue = observation.issues.find(i => i.severity === 'block')
        guideController.reject(issue?.message ?? '当前操作条件尚未齐备。', issue?.ruleId)
      } else if (!observation.replayed) {
        guideController.dismiss()
        for (const receipt of operationVisuals(store.getSnapshot(), context, observation.actionId)) teachingScene.showOperationFeedback?.(receipt)
      }
    }
    const intent = triggers.observeAction(observation, performance.now(), blockedIssues)
    if (intent && intent.runId === context.runId) shell.querySelector('[data-help-notice]')!.textContent = ' · 可查看提示'
  })
  const unsubscribeSave = persistence.subscribe(() => {
    shell.querySelector('[data-save-state]')!.textContent = persistence.getStatus().state === 'saved' ? '已保存' : '保存待确认'
  })
  const describeEntity = (id: string): { name: string; use: string } => {
    const item = sceneAdapter.getSceneItems?.().find(i => i.id === id)
    if (item) return { name: item.label, use: item.use }
    if (id.startsWith('reagent:')) {
      const lot = store.getSnapshot().reagentLots.find(l => l.id === id.slice(8))
      if (lot) return { name: studentReagentName(lot) + (lot.activities.length ? ' 酶液管' : ''), use: '按本步计划移液；未轮到它时只作查看' }
    }
    if (id.startsWith('sample:')) return { name: sampleName(store.getSnapshot(), id.slice(7)), use: '按步骤终止、前处理并交接分析' }
    return { name: id, use: '' }
  }
  const unsubscribePicking = teachingScene.onViewClick ? teachingScene.onViewClick(id => {
    if (automation.isBusy()) return
    if (!id) {
      selections.set(key(), '')
      sceneAdapter.highlightEntity?.(null)
      render()
      return
    }
    // 直接操作：点击本身即执行该对象的上下文动作。
    const decision = resolvePrimaryAction({ snapshot: state(), context, view: sceneSession.getView(), guide: currentGuide(), entityId: id, describe: describeEntity })
    selectEntity(decision.selectFirst)
    if (decision.kind === 'chain') {
      void startAutomatic()
      return
    }
    if (decision.kind === 'execute') {
      performSceneIntent(decision.intent)
      return
    }
    if (decision.kind === 'info') feedback(decision.title + '：' + decision.body)
  }) : sceneAdapter.onPickEntity?.(selectEntity) ?? (() => {})
  const unsubscribeDragSelection = teachingScene.onDragSelection?.(selectEntity) ?? (() => {})
  const unsubscribeInScene = sceneAdapter.onSceneIntent?.(intent => performSceneIntent(intent)) ?? (() => {})
  const unsubscribeHover = sceneAdapter.onHoverEntity?.(showHover) ?? (() => {})
  function labelHover(event: Event): void {
    const label = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-entity]') : null
    if (!label) return
    const rect = label.getBoundingClientRect()
    sceneAdapter.hoverEntity?.(label.dataset.entity ?? null)
    showHover({ entityId: label.dataset.entity ?? null, label: label.textContent ?? '', clientX: rect.x + rect.width / 2, clientY: rect.y })
  }
  function clearHover(): void {
    sceneAdapter.hoverEntity?.(null)
    showHover({ entityId: null, label: '', clientX: 0, clientY: 0 })
  }
  labelLayer.addEventListener('pointerover', labelHover, { signal: abort.signal })
  labelLayer.addEventListener('pointerout', clearHover, { signal: abort.signal })
  labelLayer.addEventListener('focusin', labelHover, { signal: abort.signal })
  labelLayer.addEventListener('focusout', clearHover, { signal: abort.signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) automation.stop('离开页面，后续辅助动作已停止；计时沿用既有后台暂停策略。')
    if (document.hidden) pausePending = store.getSnapshot().clocks.some(c => ['running', 'waiting_action'].includes(c.status)) || store.getSnapshot().samples.some(s => s.processingClock.status === 'running')
    else if (pausePending) {
      pausePending = false
      open('paused')
    }
  }, { signal: abort.signal })
  dialog.addEventListener('close', () => {
    panel = null
    timelineHost.remove()
    cache.delete('[data-dialog-body]')
  }, { signal: abort.signal })
  viewport.addEventListener('lab:liquid-section', event => {
    const sectioned = (event as CustomEvent<{ sectioned: boolean }>).detail.sectioned
    const legend = viewportControls.querySelector('small')!
    legend.textContent = (legend.textContent ?? '').replace(/^教学(?:清晰模式|剖视（器材前部）)/, sectioned ? '教学剖视（器材前部）' : '教学清晰模式')
  }, { signal: abort.signal })
  viewport.addEventListener('lab:drag-preview', event => {
    const detail = (event as CustomEvent<{ active: boolean; message: string }>).detail
    dragNotice.hidden = !detail.active
    dragNotice.textContent = detail.message
  }, { signal: abort.signal })
  viewport.addEventListener('lab:presentation-notice', event => {
    feedback((event as CustomEvent<{ message: string }>).detail.message)
  }, { signal: abort.signal })
  viewport.addEventListener('lab:volume-editor', openVolumeEditor, { signal: abort.signal })
  viewport.addEventListener('lab:presentation-controls', render, { signal: abort.signal })
  viewport.addEventListener('lab:presentation-rejected', event => {
    const detail = (event as CustomEvent<unknown>).detail
    if (typeof detail === 'object' && detail !== null && 'message' in detail && typeof detail.message === 'string') guideController.reject(detail.message.slice(0, 500))
  }, { signal: abort.signal })
  let lastLabelFrame = 0
  function updateLabels(time = 0): void {
    if (disposed) return
    if (time - lastLabelFrame < 32) {
      frame = requestAnimationFrame(updateLabels)
      return
    }
    lastLabelFrame = time
    guideController.position()
    updateCameraStatus()
    if (!volumeOverlay.hidden) {
      const rect = viewport.getBoundingClientRect()
      const p = sceneAdapter.projectPracticalObjects?.().find(p => p.entityId === 'pipette' && p.visible)
      volumeOverlay.style.left = Math.max(10, Math.min(rect.width - 220, p ? p.x * rect.width + 30 : 12)) + 'px'
      volumeOverlay.style.top = Math.max(135, Math.min(rect.height - volumeOverlay.offsetHeight - 10, p ? p.y * rect.height - 100 : 150)) + 'px'
    }
    const currentView = sceneAdapter.getCurrentView?.()
    if (currentView) for (const node of shell.querySelectorAll('[data-current-view],[data-review-view]')) node.textContent = currentView.label
    if (!noWebgl) {
      const positions = sceneAdapter.projectPracticalObjects?.() ?? []
      const rect = viewport.getBoundingClientRect()
      const occupied: Array<{ x: number; y: number; w: number }> = []
      for (const label of labelLayer.querySelectorAll<HTMLButtonElement>('button')) {
        const point = positions.find(p => p.entityId === label.dataset.entity && p.visible)
        label.hidden = !point
        if (!point) continue
        const x = point.x * rect.width
        const y = point.y * rect.height
        const w = Math.max(48, label.offsetWidth)
        let top = y - 22
        for (let attempt = 0; attempt < 8 && occupied.some(p => Math.abs(p.x - x) < (p.w + w) / 2 + 3 && Math.abs(p.y - top) < 28); attempt++) top -= 28
        occupied.push({ x, y: top, w })
        label.style.left = Math.max(35, Math.min(rect.width - 35, x)) + 'px'
        label.style.top = Math.max(45, top) + 'px'
        label.dataset.pickX = String(x)
        label.dataset.pickY = String(y)
      }
    }
    frame = requestAnimationFrame(updateLabels)
  }
  activate(context.runId, context.groupId)
  frame = requestAnimationFrame(updateLabels)
  return {
    dispose() {
      if (disposed) return
      disposed = true
      timelinePanel.dispose()
      automation.dispose()
      demoBadge.remove()
      guideController.dispose()
      hintAbort?.abort()
      abort.abort()
      window.clearTimeout(releaseTimer)
      cancelAnimationFrame(frame)
      unsubscribe()
      unsubscribeActions()
      unsubscribeSave()
      unsubscribePicking()
      unsubscribeDragSelection()
      unsubscribeInScene()
      unsubscribeHover()
      sceneAdapter.hoverEntity?.(null)
      downloadTimers.forEach(timer => window.clearTimeout(timer))
      downloadUrls.forEach(url => URL.revokeObjectURL(url))
      downloadTimers.clear()
      downloadUrls.clear()
      sceneAdapter.setGuidanceTarget?.(null)
      sceneAdapter.highlightEntity?.(null)
      dragNotice.remove()
      volumeOverlay.remove()
      viewportControls.remove()
      labelLayer.remove()
      tooltip.remove()
      shell.remove()
    },
  }
}
