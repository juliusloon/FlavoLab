import { preparationGuide } from './preparationGuide.ts'
import { renderSopControls, renderSopVolumeHint } from './sopControls.ts'
import { getSopProgress, hasGuidedSop, selectableLots, suggestedSopVolume, validateSopAddition, validateSopStart, SOP_INCOMPLETE } from '../lab/sop.ts'
import { renderLiteratureReference } from './literatureReference.ts'
import { stateLabel, substanceLabel, valueReason, issueText } from './language.ts'
import { createOperationId } from '../lab/ids.ts'
import type {
  ActionEnvelope, AdditionPreview, LabSnapshot, LabStore, ReagentLot, RouteMode,
  RunDataKind, ScientificValue, ValidationIssue, WorkbenchContext,
} from '../lab/types.ts'
import type { SceneAdapter } from '../lab/sceneAdapter.ts'
import type { AdvisorReadOnlyStore } from '../advisor/types.ts'
import { mountSessionPanel } from './sessionPanel.ts'
import type { LocalPersistenceController } from '../lab/localPersistence.ts'
import { mountAdvisorPanel } from './advisorPanel.ts'
import { mountAnalysisPanel } from './analysisPanel.ts'
import { mountSamplePanel } from './samplePanel.ts'
import { mountTimelinePanel } from './timelinePanel.ts'
import { calculateLedgerReadouts, previewAddition } from '../lab/ledger.ts'

const modes: Record<RouteMode, string> = {
  R1_standard: 'R1 标准', R1_fed_batch: 'R1 补料',
  R2_hydrolysis: 'R2 水解', R3_shake_flask: 'R3 摇瓶', R3_fermenter: 'R3 发酵罐',
}
const groupLabels = { complete: '完整实验组', no_enzyme: '无酶对照', no_cells: '无细胞对照' }
const escape = (text: unknown): string => String(text).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)
function display(v: ScientificValue): string {
  if (v.value === null) return `—（${escape(valueReason(v))}）`
  return `${new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 4 }).format(v.value)} ${escape(v.unit)}`
}
function scalar(n: number | null): string { return n === null ? '—（库存未知）' : `${n} μL` }
export type WorkbenchSection = 'assembly' | 'timeline' | 'samples' | 'analysis' | 'records' | 'advisor'
type Selection = { groupId: string; lotId: string; volume: string }

export function mountWorkbench(options: {
  store: LabStore
  sceneAdapter: SceneAdapter
  reagentLots: ReagentLot[]
  initialContext?: WorkbenchContext | null
  onContextChange?: (context: WorkbenchContext) => void
  persistence?: LocalPersistenceController
  host?: HTMLElement
  navigationHost?: HTMLElement
  advisorHost?: HTMLElement
  onOpenSection?: (section: WorkbenchSection) => void
 }): {
  getContext(): WorkbenchContext
  activateMode(mode: RouteMode): void
  setDataKind(kind: RunDataKind): void
  createNewRun(): void
  startGuidedPractice(): void
  startArithmeticPractice(): void
  selectGroup(groupId: string): void
  selectReagent(lotId: string): void
  openSection(section: WorkbenchSection, focusSelector?: string): void
  dispose(): void
} {
  const { store, sceneAdapter } = options
  // Caller-provided catalogue is selection metadata only; Store owns live stock.
  // Live selectable lots come from the single Store; new course lots remain visible.
  const abort = new AbortController()
  const style = document.createElement('style')
  style.textContent = `
    #lab-workbench { position:fixed; z-index:12; right:16px; top:16px; bottom:16px;
      width:min(420px,calc(100vw - 32px)); box-sizing:border-box; overflow:auto;
      padding:18px; border:1px solid #cbd5e1; border-radius:14px; background:rgba(255,255,255,.98);
      color:#172b41; box-shadow:0 8px 28px #18304822; font:14px/1.55 system-ui,sans-serif; }
    #lab-workbench * { box-sizing:border-box; }
    #lab-workbench #literature-reference { padding:12px; margin:12px 0; background:#eef6fa; border:1px solid #b7cfde; border-radius:9px; }
    #lab-workbench #literature-reference h2 { margin-top:0; }
    #lab-workbench #literature-reference a { color:#215b99; overflow-wrap:anywhere; }
    #lab-workbench h1 { font-size:20px; margin:0 0 8px; }
    #lab-workbench h2 { font-size:16px; margin:16px 0 8px; }
    #lab-workbench p { margin:7px 0; overflow-wrap:anywhere; }
    #lab-workbench label { display:block; margin:8px 0; }
    #lab-workbench select,#lab-workbench input:not([type=checkbox]) {
      display:block; width:100%; min-height:42px; padding:8px; margin-top:4px;
      background:white; color:#172b41; border:1px solid #8fa2b7; border-radius:6px; font:inherit; }
    #lab-workbench button { min-height:42px; padding:8px 12px; margin:4px 4px 4px 0;
      border:1px solid #7791ad; border-radius:7px; background:#edf4fa; color:#173a60; font:inherit; cursor:pointer; }
    #lab-workbench button.primary { background:#215b99; color:white; }
    #lab-workbench button:disabled { opacity:.55; cursor:default; }
    #lab-workbench :focus-visible { outline:3px solid #e28b14; outline-offset:2px; }
    #lab-workbench .notice { padding:10px; background:#fff5d6; border:1px solid #bd8509; border-radius:8px; }
    #lab-workbench .muted { color:#465d74; font-size:12px; }
    #lab-workbench .metrics { margin:8px 0; display:grid; grid-template-columns:minmax(100px,1fr) minmax(0,1.8fr); gap:6px 10px; }
    #lab-workbench dt,#lab-workbench dd { margin:0; overflow-wrap:anywhere; }
    #lab-workbench dt { color:#465d74; } #lab-workbench dd { font-variant-numeric:tabular-nums; }
    #lab-workbench .grid { display:grid; grid-template-columns:1fr 1fr; gap:0 10px; }
    #lab-workbench table { width:100%; border-collapse:collapse; table-layout:fixed; font-size:12px; }
    #lab-workbench th,#lab-workbench td { text-align:left; vertical-align:top; padding:6px 3px; border-bottom:1px solid #dbe3eb; overflow-wrap:anywhere; }
    #lab-workbench .issues { padding:8px 8px 8px 26px; background:#fff5e7; border:1px solid #b77927; border-radius:7px; }
    #lab-workbench .check { display:flex; align-items:center; gap:8px; }
    #lab-workbench input[type=checkbox] { width:20px; height:20px; }
    @media(max-width:740px) {
      #lab-workbench { top:auto; bottom:0; right:0; width:100%; max-height:68dvh; border-radius:14px 14px 0 0; padding:12px 16px; }
      #route-controls { top:8px; left:8px; max-width:calc(100vw - 16px); padding:6px; gap:4px; }
      #route-controls button { padding:6px 10px; }
    }
    @media(max-width:360px) { #lab-workbench .grid { grid-template-columns:1fr; } }
  `
  if (options.host) style.textContent += `
    #lab-shell #lab-workbench { position:static; inset:auto; width:auto; max-height:none; padding:0;
      border:0; border-radius:0; box-shadow:none; overflow:visible; background:transparent; }
  `
  document.head.appendChild(style)
  const panel = document.createElement('aside')
  panel.id = 'lab-workbench'
  panel.setAttribute('aria-label', '实验装配工作台')
  ;(options.host ?? document.body).appendChild(panel)
  let openPage: WorkbenchSection = 'assembly'
  const timelineHost = document.createElement('section')
  const timelinePanel = mountTimelinePanel({ host: timelineHost, store, sceneAdapter })
  const sampleHost = document.createElement('section')
  const samplePanel = mountSamplePanel({ host: sampleHost, store, sceneAdapter })
  const analysisHost = document.createElement('section')
  const analysisPanel = mountAnalysisPanel({ host: analysisHost, store, sceneAdapter, onShowSample(sampleId) {
    const sample = snapshot().samples.find(s => s.id === sampleId && s.runId === activeId)
    if (sample) { currentSelection(snapshot()).groupId = sample.groupId; render() }
    samplePanel.selectSample(sampleId)
    openSection('samples')
    sampleHost.scrollIntoView({ block: 'start' })
  } })
  const advisorHost = options.advisorHost ?? document.createElement('section')
  const advisorStore: AdvisorReadOnlyStore = Object.freeze({
    getSnapshot: () => store.getSnapshot(),
    subscribe: (listener) => store.subscribe(listener),
    subscribeActions: (listener) => store.subscribeActions(listener),
  })
  const advisorPanel = mountAdvisorPanel({
    host: advisorHost, store: advisorStore,
    proxyUrl: import.meta.env.VITE_ADVISOR_PROXY_URL,
    highlightObject: (name) => sceneAdapter.highlightObject(name),
    onNavigate(actionId) {
      const selectors: Record<string, string> = {
        'workbench.prepare': '#wb-preparation',
        'workbench.addition': '#wb-volume',
        'timeline.review': '[aria-label="实验虚拟时间轴"]',
        'samples.review': '[aria-label="当前样品状态与分析交接"]',
        'analysis.calibration': '[data-cal-details]',
        'analysis.signal': '[data-raw-form-details]',
        'analysis.evidence_gap': '[data-gap-details]',
        'analysis.recalculate': '[data-calculate-analysis]',
      }
      openSection(actionId.startsWith('workbench.') ? 'assembly' : actionId.startsWith('timeline.') ? 'timeline' : actionId.startsWith('samples.') ? 'samples' : 'analysis')
      const selector = selectors[actionId]
      const target = selector ? panel.querySelector<HTMLElement>(selector) : null
      if (!target) return
      const details = target instanceof HTMLDetailsElement ? target : target.closest('details')
      if (details) details.open = true
      target.scrollIntoView({ block: 'nearest' })
      const focus = target.matches('input,select,textarea,button') ? target :
        target.querySelector<HTMLElement>('input,select,textarea,button,summary')
      focus?.focus()
    },
  })
  const sessionHost = document.createElement('section')
  const sessionPanel = mountSessionPanel({ host: sessionHost, store, persistence: options.persistence,
    getContext: () => ({ runId: activeId, groupId: currentSelection(snapshot()).groupId }) })
  const lastContexts = new Map<string, string>()
  let lastBusinessSignature = ''
  let activeId = ''
  let mode: RouteMode = 'R1_standard'
  let kind: RunDataKind = 'nominal'
  let lastR1: RouteMode = 'R1_standard'
  let lastR3: RouteMode = 'R3_shake_flask'
  let pending: { action: ActionEnvelope; preview: AdditionPreview } | null = null
  let messages: ValidationIssue[] = []
  let notice = ''
  let disposed = false
  const selections = new Map<string, Selection>()
  function snapshot(): LabSnapshot { return structuredClone(store.getSnapshot()) as LabSnapshot }
  function currentSelection(state: LabSnapshot): Selection {
    let selection = selections.get(activeId)
    if (!selection) {
      selection = { groupId: options.initialContext?.runId === activeId ? options.initialContext.groupId : state.groups.find(g => g.runId === activeId)?.id ?? '', lotId: '', volume: '10' }
      selections.set(activeId, selection)
    }
    return selection
  }
  function command(type: string, payload: unknown): ActionEnvelope {
    const run = snapshot().runs.find(r => r.id === activeId)
    return { id: createOperationId('ui'), runId: activeId, type, payload, expectedRevision: run?.revision ?? 0 }
  }
  function dispatch(type: string, payload: unknown): void {
    pending = null
    const result = store.dispatch(command(type, payload))
    messages = result.issues
    notice = result.accepted ? '✓ 操作记录已保存。' : ''
    render()
  }
  function activate(nextMode: RouteMode, nextKind = kind, explicitRunId?: string): void {
    mode = nextMode
    kind = nextKind
    if (mode.startsWith('R1_')) lastR1 = mode
    if (mode.startsWith('R3_')) lastR3 = mode
    pending = null; messages = []; notice = ''
    const contextKey = mode + '|' + kind
    const candidates = snapshot().runs.filter(r => r.routeMode === mode && r.dataKind === kind)
    const existing = candidates.find(r => r.id === (explicitRunId ?? lastContexts.get(contextKey))) ?? candidates.at(-1)
    activeId = existing?.id ?? store.createRun(mode, kind).id
    lastContexts.set(contextKey, activeId)
    sceneAdapter.showMode(mode)
    sceneAdapter.resetCamera(mode)
    const route = mode.startsWith('R1_') ? 'R1' : mode.startsWith('R3_') ? 'R3' : 'R2'
    for (const button of document.querySelectorAll<HTMLButtonElement>('#route-controls button[data-route]')) {
      button.setAttribute('aria-pressed', String(button.dataset.route === route))
    }
    render()
  }
  function modeTarget(): string {
    return mode.startsWith('R1_') ? 'R1_standard_tube' : mode === 'R2_hydrolysis'
      ? 'R2_10ml_tube' : mode === 'R3_shake_flask' ? 'R3_flask' : 'R3_fermenter_group'
  }
  function metric(label: string, v: ScientificValue): string {
    return `<dt>${escape(label)}</dt><dd>${display(v)}</dd>`
  }
  function render(): void {
    if (disposed) return
    const state = snapshot()
    const run = state.runs.find(r => r.id === activeId)
    if (!run) return
    const selection = currentSelection(state)
    const group = state.groups.find(g => g.id === selection.groupId)
    const ledger = state.containers.find(c => c.groupId === selection.groupId)
    const lots = selectableLots(state, activeId)
    const guided = hasGuidedSop(state, activeId)
    const guide = preparationGuide(mode)
    const sopStartIssues = validateSopStart(state, run)
    if (!lots.some(lot => lot.id === selection.lotId)) selection.lotId = lots[0]?.id ?? ''
    if (pending && (pending.action.runId !== activeId || pending.action.expectedRevision !== run.revision)) pending = null
    lastBusinessSignature = JSON.stringify([activeId, run.revision, state.reagentLots.map(l => [l.id, l.availableVolumeUl])])
    const editable = run.phase === 'assembling' || run.phase === 'configuring'
    const focusId = document.activeElement instanceof HTMLElement && panel.contains(document.activeElement)
      ? document.activeElement.id : ''
    const reads = ledger ? calculateLedgerReadouts(ledger) : null
    const phases = run.phase === 'draft' ? [['assembling', '开始装配']]
      : run.phase === 'assembling' ? [['configuring', '设置实验条件']]
      : run.phase === 'configuring' ? [['ready', '核对启动条件']]
      : run.phase === 'ready' ? [['configuring', '返回条件设置'], ['running', '启动实验']]
      : run.phase === 'running' ? [['finished', '记录结束']] : []
    const rows = pending ? [
      ['总体积', pending.preview.before.nominalVolumeUl, pending.preview.after.nominalVolumeUl],
      ['DMSO 当前', pending.preview.before.dmsoPercent, pending.preview.after.dmsoPercent],
      ['DMSO / 目标', pending.preview.before.dmsoPercentAtTarget, pending.preview.after.dmsoPercentAtTarget],
      ...Object.keys(pending.preview.after.soluteConcentrationsMm).map(id => [
        id, pending?.preview.before.soluteConcentrationsMm[id], pending?.preview.after.soluteConcentrationsMm[id],
      ]),
    ] as Array<[string, ScientificValue | undefined, ScientificValue | undefined]> : []
    const navigationMarkup = `
      <label>路线模式<select id="wb-mode">${Object.entries(modes).map(([id, label]) =>
        `<option value="${id}" ${id === mode ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      <label>已有实验记录<select id="wb-run">${state.runs.filter(r => r.routeMode === mode && r.dataKind === kind).map(r =>
        `<option value="${escape(r.id)}" ${r.id === activeId ? 'selected' : ''}>${escape(r.id)} · ${stateLabel(r.phase)}</option>`).join('')}</select></label>
      <button type="button" id="wb-new-run">新建本模式实验草案</button>
      <label>实验组<select id="wb-group">${state.groups.filter(g => g.runId === activeId).map(g =>
        `<option value="${escape(g.id)}" ${g.id === selection.groupId ? 'selected' : ''}>${groupLabels[g.kind]}</option>`).join('')}</select></label>
      <button type="button" id="wb-demo">${kind === 'teaching_fixture' ? '返回实验草稿' : '加样与稀释练习'}</button>
      <span id="wb-run-id" class="session-run-id">实验编号：${escape(run.id)}</span>
    `
    if (options.navigationHost) options.navigationHost.innerHTML = navigationMarkup
    panel.innerHTML = `
${options.navigationHost ? '' : navigationMarkup}
      ${options.host ? '' : renderLiteratureReference(mode)}
      <section id="${options.host ? 'wb-assembly' : 'record-notebook'}" aria-label="当前组实验记录本" data-workbench-section="assembly">
      <h2>当前组配制与条件</h2>
      <p>阶段：<strong id="wb-phase">${stateLabel(run.phase)}</strong> · 记录修订 ${run.revision} · 方案修订 ${run.planVersion}</p>
      <p class="muted">${kind === 'teaching_fixture' ? '教学演练：示例数据用于计算与流程练习。' : '实验草案：先填写反应体积与器材，再按已确认的母液参数配制。'}</p>
      <div>${phases.map(([phase, label]) => `<button data-phase="${phase}" ${['ready', 'running'].includes(phase) && sopStartIssues.length ? `disabled title="${SOP_INCOMPLETE}"` : ''}>${label}</button>`).join('')}
      ${!['finished', 'aborted'].includes(run.phase) ? '<button data-phase="aborted">中止实验</button>' : ''}
      <button id="wb-camera">相机复位</button></div>
      ${renderSopControls(state, { runId: activeId, groupId: selection.groupId })}
      <h2>当前组用量记录</h2>
      ${ledger && reads ? `
        <p class="muted">计划配成 ${ledger.targetVolumeUl} μL · 本次装液上限 ${ledger.maxWorkingVolumeUl} μL · 容器标称容量 ${ledger.capacityUl} μL</p>
        ${guided && kind === 'teaching_fixture' ? '<p class="muted">练习器材限制为课堂示例；文献未报告的器材容量或工作上限，不作为真实设备依据。</p>' : ''}
        <dl class="metrics" id="wb-ledger">
          ${metric('名义总体积', reads.nominalVolumeUl)}
          ${Object.entries(reads.soluteConcentrationsMm).map(([id, v]) => metric(substanceLabel(id) + ' 名义浓度', v)).join('') || '<dt>名义浓度</dt><dd>—（尚无可计算浓度的溶质记录）</dd>'}
          ${Object.entries(reads.enzymeActivityConcentrationsMuPerMl).map(([id, v]) => metric(substanceLabel(id) + ' 终活力', v)).join('')}
          ${metric('DMSO 总量', reads.dmsoVolumeUl)}
          ${metric('DMSO 当前', reads.dmsoPercent)}
          ${metric('目标体积下的DMSO比例', reads.dmsoPercentAtTarget)}
          ${metric('DMSO最终允许量', reads.dmsoBudgetUl)}
          ${metric('DMSO可用余量', reads.dmsoBudgetRemainingUl)}
        </dl>
        <p class="muted">组成依据：${stateLabel(ledger.compositionStatus)} · ${ledger.mixed ? '已记录混匀' : '未记录混匀'} · 累计加样 ${ledger.cumulativeInputs.length} 次</p>
        <button id="wb-mix" ${editable ? '' : 'disabled'}>记录混匀</button>
      ` : `
        <h2>${escape(guide.title)}</h2><p>${escape(guide.intro)}</p>
        <form id="wb-config"><div class="grid">
          ${guide.fields.map(field => `<label>${escape(field.label)}<input name="${field.id}" type="number" step="any" min="0" ${field.required ? 'required' : ''} value="${field.value ?? ''}" placeholder="${escape(field.placeholder)}"><small class="muted">${escape(field.help)}</small></label>`).join('')}
        </div><p class="muted">计算方法：母液浓度 × 加入体积 = 计划终浓度 × 最终反应液体积。酶活计算须同时核对mU与mU/mL。</p>
        ${guide.notes.map(note => `<p class="muted">${escape(note)}</p>`).join('')}
        <button type="submit" ${editable ? '' : 'disabled'}>确认本组体积与器材</button></form>
      `}
      <h2>选择与加样</h2>
      <form id="wb-add">
        <label>试剂（确认加入后记录用量）<select id="wb-lot" ${lots.length ? '' : 'disabled'}>
          ${lots.map(lot => `<option value="${escape(lot.id)}" ${lot.id === selection.lotId ? 'selected' : ''}>${escape(lot.reagentId)}</option>`).join('') || '<option>暂无已确认参数的可用母液</option>'}
        </select></label>
        <p class="muted" id="wb-stock">库存：${scalar(lots.find(lot => lot.id === selection.lotId)?.availableVolumeUl ?? null)}</p>
        ${renderSopVolumeHint(state, { runId: activeId, groupId: selection.groupId }, selection.lotId)}
        <label>加入体积 μL<input id="wb-volume" type="number" step="any" min="0" required value="${escape(selection.volume)}"></label>
        <button class="primary" type="submit" id="wb-preview" ${ledger && lots.length ? '' : 'disabled'}>预览加入</button>
        <button class="primary" type="button" id="wb-confirm" ${pending?.preview.canCommit && editable ? '' : 'disabled'}>确认加入</button>
      </form>
      ${kind === 'teaching_fixture' && !guided ? '<p class="muted">加样与稀释练习：将示例槲皮素母液10 μL与水90 μL配成100 μL，练习预览、确认和稀释计算。示例母液为12.5 mM、DMSO载体；预期名义浓度1.25 mM、DMSO 10%。这不是完整双酶配方，也不是测定结果。</p>' : ''}
      ${pending ? `<h2>本次加样预览</h2><table id="wb-diff"><thead><tr><th>指标</th><th>加入前</th><th>拟加入后</th></tr></thead><tbody>${rows.map(([label, before, after]) =>
        `<tr><td>${escape(label)}</td><td>${before ? display(before) : '—（此前尚无该溶质记录）'}</td><td>${after ? display(after) : '—'}</td></tr>`).join('')}</tbody></table>` : ''}
      <div id="wb-feedback" aria-live="polite" aria-atomic="true">
        ${notice ? `<p role="status">${escape(notice)}</p>` : ''}
        ${messages.length ? `<ul class="issues" role="alert">${messages.map(i => `<li>${i.severity === 'block' ? '⛔' : '⚠'} ${escape(issueText(i))}</li>`).join('')}</ul>
        <button id="wb-fix-volume">调整体积</button><button id="wb-repreview">重新预览</button>
        ${run.phase === 'draft' ? '<button data-phase="assembling">开始配制</button>' : ''}` : ''}
      </div>
      ${group ? `<details><summary>填写配制与条件记录（当前组）</summary><p class="muted">请核对当前实验组的实际配制和条件后逐项确认。</p><form id="wb-preparation">
        ${Object.entries({ containerReady: '容器就绪', substratePresent: '底物已加入', conditionsConfigured: '实验条件已配置', enzymePresent: '酶已加入', cellsPresent: '细胞已加入' }).map(([id, label]) =>
          `<label class="check"><input type="checkbox" name="${id}" ${group.preparation[id as keyof typeof group.preparation] ? 'checked' : ''}>${label}</label>`).join('')}
        <button type="submit" ${editable ? '' : 'disabled'}>保存配制与条件记录</button>
      </form></details>` : ''}
      </section>
    `
    panel.appendChild(timelineHost)
    timelinePanel.setContext(activeId, selection.groupId)
    panel.appendChild(sampleHost)
    samplePanel.setContext(activeId, selection.groupId)
    panel.appendChild(analysisHost)
    analysisPanel.setContext(activeId, selection.groupId)
    if (!options.advisorHost) panel.appendChild(advisorHost)
    advisorPanel.setContext(activeId, selection.groupId)
    panel.appendChild(sessionHost)
    sessionPanel.setContext(activeId)
    timelineHost.dataset.workbenchSection = 'timeline'
    sampleHost.dataset.workbenchSection = 'samples'
    analysisHost.dataset.workbenchSection = 'analysis'
    sessionHost.dataset.workbenchSection = 'records'
    advisorHost.dataset.workbenchSection = 'advisor'
    if (options.host) for (const section of panel.querySelectorAll<HTMLElement>('[data-workbench-section]')) {
      section.hidden = section.dataset.workbenchSection !== openPage
    }
    options.onContextChange?.({ runId: activeId, groupId: selection.groupId })
    if (focusId) panel.querySelector<HTMLElement>(`#${focusId}`)?.focus()
  }
  function preview(): void {
    const state = snapshot()
    const run = state.runs.find(r => r.id === activeId)
    const selection = currentSelection(state)
    const ledger = state.containers.find(c => c.groupId === selection.groupId)
    const reagent = state.reagentLots.find(lot => lot.id === selection.lotId)
    if (!run || !ledger || !reagent) return
    const result = previewAddition(ledger, reagent, Number(selection.volume), state.ledgerPolicies[ledger.id])
    const sopIssues = validateSopAddition(state, run.id, ledger.id, reagent.id, Number(selection.volume))
    result.issues.push(...sopIssues)
    if (sopIssues.some(i => i.severity === 'block')) result.canCommit = false
    if (!['assembling', 'configuring'].includes(run.phase)) {
      result.canCommit = false
      result.issues.push({ ruleId: 'ledger.phase_locked', severity: 'block', message: '请在配制或条件设置阶段加样；反应开始后按时间计划操作。' })
    }
    pending = { preview: result, action: command('ledger.add', {
      containerId: ledger.id, lotId: reagent.id, volumeUl: Number(selection.volume),
      expectedLedgerRevision: ledger.revision, expectedStockVolumeUl: reagent.availableVolumeUl,
    }) }
    advisorPanel.observeValidation({ runId: activeId, operationType: 'ledger.preview', issues: result.issues })
    messages = result.issues
    notice = result.canCommit ? '预计用量已核对。点击“确认加入”后更新配制记录。' : ''
    render()
  }
  panel.addEventListener('input', event => {
    if (event.target instanceof Node && (timelineHost.contains(event.target) || sampleHost.contains(event.target) || analysisHost.contains(event.target) || advisorHost.contains(event.target) || sessionHost.contains(event.target))) return
    const target = event.target
    if (target instanceof HTMLInputElement && target.id === 'wb-volume') {
      currentSelection(snapshot()).volume = target.value
      pending = null
      const confirm = panel.querySelector<HTMLButtonElement>('#wb-confirm')
      if (confirm) confirm.disabled = true
      panel.querySelector('#wb-diff')?.remove()
      panel.querySelector('#wb-feedback')?.replaceChildren()
    }
  }, { signal: abort.signal })
  const onChange = (event: Event): void => {
    if (event.target instanceof Node && (timelineHost.contains(event.target) || sampleHost.contains(event.target) || analysisHost.contains(event.target) || advisorHost.contains(event.target))) return
    const target = event.target
    if (!(target instanceof HTMLSelectElement)) return
    if (target.id === 'wb-run') { activate(mode, kind, target.value); return }
    if (target.id === 'wb-mode') activate(target.value as RouteMode)
    else {
      const selection = currentSelection(snapshot())
      if (target.id === 'wb-group') selection.groupId = target.value
      if (target.id === 'wb-lot') selection.lotId = target.value
      pending = null; messages = []; notice = ''
      sceneAdapter.highlightObject(modeTarget())
      render()
    }
  }
  panel.addEventListener('change', onChange, { signal: abort.signal })
  options.navigationHost?.addEventListener('change', onChange, { signal: abort.signal })

  panel.addEventListener('submit', event => {
    if (event.target instanceof Node && (timelineHost.contains(event.target) || sampleHost.contains(event.target) || analysisHost.contains(event.target) || advisorHost.contains(event.target))) return
    event.preventDefault()
    const form = event.target
    if (!(form instanceof HTMLFormElement)) return
    if (form.id === 'wb-add') preview()
    if (form.id === 'wb-sop-dmso') { const data = new FormData(form); dispatch('sop.dmso', { groupId: currentSelection(snapshot()).groupId, percent: Number(data.get('percent')), basis: String(data.get('basis') ?? '') }) }
    if (form.id === 'wb-sop-inoculation') { const data = new FormData(form); dispatch('sop.inoculation', { groupId: currentSelection(snapshot()).groupId, strainId: String(data.get('strainId') ?? ''), reference: String(data.get('reference') ?? '') }) }
    if (form.id === 'wb-sop-conditions') { const data = new FormData(form); dispatch('sop.conditions', { groupId: currentSelection(snapshot()).groupId, temperatureC: Number(data.get('temperatureC')), ph: data.has('ph') && data.get('ph') !== '' ? Number(data.get('ph')) : null, equipmentPlaced: data.has('equipmentPlaced'), note: String(data.get('note') ?? '') }) }
    if (form.id === 'wb-config') {
      const data = new FormData(form)
      const number = (key: string): number => Number(data.get(key))
      dispatch('ledger.configure', {
        groupId: currentSelection(snapshot()).groupId, capacityUl: number('capacityUl'),
        maxWorkingVolumeUl: number('maxWorkingVolumeUl'), targetVolumeUl: number('targetVolumeUl'),
        dmsoBudgetUl: data.get('dmsoBudgetUl') === '' ? null : number('dmsoBudgetUl'),
        minTransferUl: number('minTransferUl'), maxTransferUl: number('maxTransferUl'),
      })
    }
    if (form.id === 'wb-preparation') {
      const data = new FormData(form)
      dispatch('group.prepare', { groupId: currentSelection(snapshot()).groupId, preparation: {
        containerReady: data.has('containerReady'), substratePresent: data.has('substratePresent'),
        conditionsConfigured: data.has('conditionsConfigured'), enzymePresent: data.has('enzymePresent'),
        cellsPresent: data.has('cellsPresent'),
      } })
    }
  }, { signal: abort.signal })
  const onClick = (event: Event): void => {
    if (event.target instanceof Node && (timelineHost.contains(event.target) || sampleHost.contains(event.target) || analysisHost.contains(event.target) || advisorHost.contains(event.target))) return
    const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null
    if (!target || target.disabled) return
    if (target.dataset.phase) {
      const run = snapshot().runs.find(r => r.id === activeId)
      if (target.dataset.phase === 'assembling' && run?.dataKind === 'nominal' && !hasGuidedSop(snapshot(), activeId)) dispatch('sop.enroll', { version: 1 })
      dispatch('run.transition', { nextPhase: target.dataset.phase })
    }
    if (target.id === 'wb-sop-next') {
      const state = snapshot(), context = { runId: activeId, groupId: currentSelection(state).groupId }
      const p = getSopProgress(state, context), lotId = p.recommendedLotIds[0]
      if (lotId) { currentSelection(state).lotId = lotId; pending = null; render() }
      const focus = p.current?.id === 'cells' ? '#wb-sop-inoculation' : p.current?.id === 'conditions' && (p.remainingVolumeUl ?? 1) <= 0 ? '#wb-sop-conditions' : p.current?.id === 'substrates' && mode === 'R2_hydrolysis' ? '#wb-sop-dmso' : '#wb-volume'
      const element = panel.querySelector<HTMLElement>(focus)
      element?.scrollIntoView({ block: 'nearest' })
      ;(element?.matches('input,button') ? element : element?.querySelector<HTMLElement>('input,button'))?.focus()
    }
    if (target.id === 'wb-use-sop-volume') {
      const volume = suggestedSopVolume(snapshot(), { runId: activeId, groupId: currentSelection(snapshot()).groupId }, currentSelection(snapshot()).lotId)
      const input = panel.querySelector<HTMLInputElement>('#wb-volume')
      if (input && volume !== null && Number.isFinite(volume) && volume > 0) { input.value = String(volume); input.dispatchEvent(new Event('input', { bubbles: true })); input.focus() }
    }
    if (target.id === 'wb-new-run') {
      const next = store.createRun(mode, kind)
      activate(mode, kind, next.id)
    }
    if (target.id === 'wb-demo') activate(mode, kind === 'nominal' ? 'teaching_fixture' : 'nominal')
    if (target.id === 'wb-camera') sceneAdapter.resetCamera(mode)
    if (target.id === 'wb-mix') {
      const ledger = snapshot().containers.find(c => c.groupId === currentSelection(snapshot()).groupId)
      if (ledger) dispatch('ledger.mix', { containerId: ledger.id })
    }
    if (target.id === 'wb-confirm' && pending?.preview.canCommit) {
      const action = pending.action
      pending = null // consume the intent BEFORE dispatch; a second click cannot repeat it
      target.disabled = true
      const result = store.dispatch(action)
      messages = result.issues
      notice = result.accepted ? '✓ 本次加样已完成，配制记录与母液余量已更新。' : ''
      render()
    }
    if (target.id === 'wb-fix-volume') panel.querySelector<HTMLInputElement>('#wb-volume')?.focus()
    if (target.id === 'wb-repreview') preview()
  }
  panel.addEventListener('click', onClick, { signal: abort.signal })
  options.navigationHost?.addEventListener('click', onClick, { signal: abort.signal })

  window.addEventListener('lab:route', event => {
    const detail = (event as CustomEvent<{ route: string; mode?: RouteMode }>).detail
    if (detail?.mode && Object.hasOwn(modes, detail.mode)) activate(detail.mode)
    else if (detail?.route === 'R1') activate(lastR1)
    else if (detail?.route === 'R2') activate('R2_hydrolysis')
    else if (detail?.route === 'R3') activate(lastR3)
  }, { signal: abort.signal })
  const unsubscribe = store.subscribe(() => {
    const state = snapshot()
    const run = state.runs.find(r => r.id === activeId)
    const key = JSON.stringify([activeId, run?.revision, state.reagentLots.map(l => [l.id, l.availableVolumeUl])])
    if (key !== lastBusinessSignature) render()
  })
  function openSection(section: WorkbenchSection, focusSelector?: string): void {
    openPage = section
    for (const host of panel.querySelectorAll<HTMLElement>('[data-workbench-section]')) {
      host.hidden = options.host ? host.dataset.workbenchSection !== section : false
    }
    options.onOpenSection?.(section)
    const target = focusSelector ? (section === 'advisor' ? advisorHost : panel).querySelector<HTMLElement>(focusSelector) : null
    if (target) {
      const details = target instanceof HTMLDetailsElement ? target : target.closest('details')
      if (details) details.open = true
      target.scrollIntoView({ block: 'nearest' }); target.focus()
    }
  }
  const restoredRun = snapshot().runs.find(r => r.id === options.initialContext?.runId) ?? snapshot().runs.at(-1)
  if (restoredRun) activate(restoredRun.routeMode, restoredRun.dataKind, restoredRun.id)
  else activate('R1_standard', 'nominal')
  return {
    activateMode: (nextMode) => activate(nextMode),
    setDataKind: (nextKind) => activate(mode, nextKind),
    createNewRun: () => activate(mode, kind, store.createRun(mode, kind).id),
    startGuidedPractice() {
      const next = store.createRun(mode, 'teaching_fixture')
      activate(mode, 'teaching_fixture', next.id)
      dispatch('sop.enroll', { version: 1 })
      if (hasGuidedSop(snapshot(), next.id)) dispatch('run.transition', { nextPhase: 'assembling' })
    },
    startArithmeticPractice() {
      const existing = snapshot().runs.findLast(r => r.routeMode === mode && r.dataKind === 'teaching_fixture' && !hasGuidedSop(snapshot(), r.id))
      activate(mode, 'teaching_fixture', existing?.id ?? store.createRun(mode, 'teaching_fixture').id)
    },
    selectGroup(groupId) {
      if (!snapshot().groups.some(g => g.id === groupId && g.runId === activeId)) return
      currentSelection(snapshot()).groupId = groupId
      pending = null; messages = []; notice = ''; render()
    },
    selectReagent(lotId) {
      const run = snapshot().runs.find(r => r.id === activeId)
      if (!snapshot().reagentLots.some(l => l.id === lotId && (l.sourceKind === 'teaching_fixture') === (run?.dataKind === 'teaching_fixture'))) return
      currentSelection(snapshot()).lotId = lotId; pending = null; render()
    },
    openSection,
    getContext: () => ({ runId: activeId, groupId: currentSelection(snapshot()).groupId }),
    dispose() {
      if (disposed) return
      disposed = true
      abort.abort()
      unsubscribe()
      sessionPanel.dispose()
      advisorPanel.dispose()
      analysisPanel.dispose()
      samplePanel.dispose()
      timelinePanel.dispose()
      panel.remove()
      style.remove()
      sceneAdapter.highlightObject(null)
    },
  }
}
