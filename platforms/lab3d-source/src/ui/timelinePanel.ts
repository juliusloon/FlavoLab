import { getTeachingPlan, teachingOrigin, teachingOriginLabel } from '../lab/teachingPlan.ts'
import { buildRecommendedPlan } from '../lab/planTemplate.ts'
import { stateLabel, manualText, issueText } from './language.ts'
import { createOperationId } from '../lab/ids.ts'
import type { LabSnapshot, LabStore, TimelineEvent, ValidationIssue, TeachingPlan } from '../lab/types.ts'
import type { SceneAdapter } from '../lab/sceneAdapter.ts'
import { previewAddition, previewWithdrawal } from '../lab/ledger.ts'
import { escapeHtml as escape } from './practicalPanels.ts'
import { routeFocusTarget, eventTypeLabels as labels } from '../advisor/context.ts'

export function formatVirtualTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`
}
export function mountTimelinePanel(options: {
  host: HTMLElement; store: LabStore; sceneAdapter: SceneAdapter
}): { setContext(runId: string, groupId: string): void; dispose(): void } {
  const { host, store, sceneAdapter } = options
  const abort = new AbortController()
  let runId = ''
  let groupId = ''
  let signature = ''
  let messages: ValidationIssue[] = []
  let planOpen = false
  let lastHighlight: string | null = null
  host.setAttribute('aria-label', '实验虚拟时间轴')
  host.classList.add('timeline-workflow')
  const style = document.createElement('style')
  style.textContent = `
    .timeline-workflow form {
      padding: 10px 0;
    }
    .timeline-workflow label {
      display: block;
      margin: 7px 0;
    }
    .timeline-workflow input:not([type=checkbox]):not([type=radio]),
    .timeline-workflow select,
    .timeline-workflow textarea {
      max-width: 100%;
      width: 100%;
      padding: 6px;
    }
    .timeline-workflow fieldset {
      margin: 8px 0;
      border: 1px solid #c9d9d1;
      border-radius: 8px;
    }
    .timeline-workflow button {
      margin: 4px;
      min-height: 36px;
    }
    .timeline-workflow textarea {
      min-height: 65px;
    }
    .timeline-nodes {
      list-style: none;
      padding: 0;
      margin: 8px 0;
    }
    .timeline-nodes li {
      padding: 8px;
      margin: 6px 0;
      border-left: 3px solid #7892ab;
      background: #edf3f8;
      overflow-wrap: anywhere;
    }
    .timeline-card {
      padding: 10px;
      margin: 10px 0;
      border: 2px solid #b47713;
      border-radius: 8px;
      background: #fff5df;
    }
    .timeline-time {
      font-size: 25px;
      font-variant-numeric: tabular-nums;
    }
    .timeline-scroll {
      max-height: 250px;
      overflow: auto;
    }
    #lab-workbench textarea {
      width: 100%;
      min-height: 60px;
      padding: 8px;
      font: inherit;
    }
    .plan-cards {
      border: 1px solid #b47713;
      border-radius: 8px;
      padding: 10px;
      margin: 8px 0;
      background: #fffdf6;
    }
    .plan-card-list {
      list-style: none;
      padding: 0;
      margin: 8px 0;
    }
    .plan-card-list li {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      padding: 6px;
      margin: 4px 0;
      background: #fff;
      border: 1px solid #e3d3ae;
      border-radius: 6px;
    }
    .plan-card-list input {
      width: 90px;
    }
    .plan-advanced {
      margin-top: 8px;
    }
  `
  document.head.appendChild(style)
  function snapshot(): LabSnapshot { return structuredClone(store.getSnapshot()) as LabSnapshot }
  function dispatch(type: string, payload: unknown): void {
    const run = snapshot().runs.find(r => r.id === runId)
    if (!run) return
    const result = store.dispatch({
      id: createOperationId('timeline-ui'), type, runId,
      expectedRevision: run.revision, payload,
    })
    messages = result.issues
    signature = ''
    render()
  }
  function makeEvent(type: TimelineEvent['type'], dueAtMs: number, targetId: string,
    spec: Record<string, unknown>, index: number, dependencies: string[] = []): TimelineEvent {
    const run = snapshot().runs.find(r => r.id === runId)!
    return {
      id: createOperationId(runId + ':teacher'), runId, type, dueAtMs, targetId,
      actionSpecification: { ...spec, planVersion: run.planVersion + 1, assignmentKind: 'teacher_task' },
      dependencies, sameTimeOrder: index, status: 'scheduled', sourceKind: 'teaching_fixture',
      actualExecutedAtMs: null, executionOperationId: null, delayMs: null, skipReason: null,
    }
  }
  function install(events: TimelineEvent[], pausePolicy: 'pause_on_due' | 'continuous', status: TeachingPlan['status'] = 'draft'): void {
    const run = snapshot().runs.find(r => r.id === runId)!
    const form = host.querySelector<HTMLFormElement>('[data-plan-metadata]')
    const data = form ? new FormData(form) : null
    const old = getTeachingPlan(snapshot(), runId)?.plan
    const strategy = data?.get('sampling') ?? old?.samplingStrategy ?? null
    const teachingPlan: TeachingPlan = {
      version: 1, planVersion: run.planVersion + 1, status,
      requiredGroupIds: data ? data.getAll('requiredGroup').map(String) : [...run.groupIds],
      requiredEventIds: events.filter(e => {
        const input = [...host.querySelectorAll<HTMLInputElement>('[data-required-event]')].find(i => i.dataset.requiredEvent === e.id)
        if (input) return input.checked
        if (old) return old.requiredEventIds.includes(e.id) || !snapshot().timelineEvents.some(v => v.id === e.id)
        return true
      }).map(e => e.id),
      samplingStrategy: strategy === 'serial' || strategy === 'parallel' ? strategy : null,
      timeOrigin: data?.has('originConfirmed') ? teachingOrigin(run.routeMode) : null,
      allowExtraSamples: data ? data.has('extra') : old?.allowExtraSamples ?? true,
      scheduleSource: 'teacher_config', note: String(data?.get('basis') ?? old?.note ?? ''),
    }
    const normalized = events.map(e => ({ ...e, actionSpecification: {
      ...e.actionSpecification, planVersion: run.planVersion + 1,
      ...(e.type === 'sample' && teachingPlan.samplingStrategy ? { samplingMode: teachingPlan.samplingStrategy } : {}),
    } }))
    dispatch('timeline.plan', { events: normalized, pausePolicy, teachingPlan })
  }
  function templateSchedule(): { events: TimelineEvent[]; teachingPlan: TeachingPlan; summary: string } | null {
    const built = buildRecommendedPlan(snapshot(), runId)
    if (!built) return null
    const firstTarget = built.events.find(e => e.type !== 'endpoint')?.targetId
    const summary = built.events.filter(e => e.targetId === firstTarget || e.type === 'endpoint')
      .map(e => Math.round(e.dueAtMs / 60000) + 'min ' + labels[e.type]).join(' → ')
    return { events: built.events, teachingPlan: built.teachingPlan, summary }
  }
  function confirmTemplate(): void {
    const template = templateSchedule()
    if (!template) return
    dispatch('timeline.plan', { events: template.events, pausePolicy: 'pause_on_due', teachingPlan: template.teachingPlan })
  }
  function render(): void {
    const state = snapshot()
    const run = state.runs.find(r => r.id === runId)
    const clock = state.clocks.find(c => c.runId === runId)
    if (!run || !clock) { host.replaceChildren(); return }
    const events = state.timelineEvents.filter(e => e.runId === runId)
      .sort((a, b) => a.dueAtMs - b.dueAtMs || a.sameTimeOrder - b.sameTimeOrder)
    const due = events.find(e => e.status === 'due' || e.status === 'in_progress')
    const nextSignature = JSON.stringify({
      runId, groupId, phase: run.phase, planVersion: run.planVersion, clockStatus: clock.status,
      speed: clock.speedMultiplier, reason: clock.pauseReason, policy: clock.pausePolicy, events,
      containers: state.containers.filter(c => c.runId === runId).map(c => [c.id, c.revision]),
      stock: state.reagentLots.map(l => [l.id, l.availableVolumeUl]), messages, planOpen,
    })
    if (nextSignature === signature) { updateTimes(); return }
    signature = nextSignature
    const lots = state.reagentLots.filter(l => (l.sourceKind === 'teaching_fixture') === (run.dataKind === 'teaching_fixture'))
    const containers = state.containers.filter(c => c.runId === runId)
    let previewText = ''
    let canExecute = true
    if (due && due.type !== 'endpoint') {
      const c = containers.find(c => c.id === due.targetId)
      const volume = due.actionSpecification.volumeUl
      const lot = lots.find(l => l.id === due.actionSpecification.lotId)
      if (c && typeof volume === 'number') {
        const preview = due.type === 'sample' ? previewWithdrawal(c, volume, state.ledgerPolicies[c.id])
          : lot ? previewAddition(c, lot, volume, state.ledgerPolicies[c.id]) : null
        canExecute = !!preview?.canCommit
        previewText = preview ? `<p>名义体积：${preview.before.nominalVolumeUl.value ?? '—'} → ${preview.after.nominalVolumeUl.value ?? '—'} μL</p>
          ${preview.issues.map(i => `<p>⚠ ${escape(issueText(i))}</p>`).join('')}` : '<p>⛔ 找不到计划试剂。</p>'
      } else {
        canExecute = false
        previewText = '<p>⛔ 目标容器或计划体积无效。</p>'
      }
    }
    const active = run.phase === 'running'
    const plan = getTeachingPlan(state, runId)?.plan
    const canPlan = ['draft', 'assembling', 'configuring', 'ready'].includes(run.phase)
    const editable = canPlan ? '' : 'disabled'
    const template = canPlan ? templateSchedule() : null
    const targetName = (id: string) => {
      if (id === runId) return '本实验终点'
      const c = containers.find(c => c.id === id)
      const group = state.groups.find(g => g.id === c?.groupId)
      if (!c || !group) return '待核对容器'
      const parallel = state.parallelSources.filter(p => p.groupId === group.id)
      const index = parallel.findIndex(p => p.containerId === id)
      return stateLabel(group.kind) + (index >= 0 ? ' · 平行管 ' + (index + 1) : ' · 反应容器')
    }
    host.innerHTML = `
      <h2>实验计时与操作计划</h2>
      <p><strong class="timeline-time" data-timeline-time>${formatVirtualTime(clock.virtualElapsedMs)}</strong>（分:秒） · <span data-clock-status>${stateLabel(clock.status)}</span></p>
      <p>暂停原因：${escape(manualText(clock.pauseReason ?? '无'))}</p>
      <p class="muted">计时起点：${escape(manualText(clock.timeOriginDefinition))}。离开页面后的计时方式：离开页面时暂停，返回后手动继续；离开期间不计时。</p>
      <p class="muted">方案修订 ${clock.planVersion} · ${clock.pausePolicy === 'pause_on_due' ? '到期暂停，完成操作后继续' : '连续计时并记录操作延迟'}</p>
      <form data-timeline-speed><label>时间倍率<input name="speed" type="number" min="0.001" max="1000000" step="any" value="${clock.speedMultiplier}" required></label>
        <button type="submit" ${active ? '' : 'disabled'}>设置倍率</button></form>
      <button type="button" data-control="pause" ${active && ['running','waiting_action'].includes(clock.status) ? '' : 'disabled'}>暂停时间轴</button>
      <button type="button" data-control="resume" ${active && clock.status === 'paused' ? '' : 'disabled'}>继续时间轴</button>
      <button type="button" data-control="jump" ${active && clock.status === 'running' ? '' : 'disabled'}>快进至下一计划时点</button>
      <button type="button" data-view-plan>查看计划</button>
      ${due ? `<div class="timeline-card" role="region" aria-label="到期待操作">
        <strong>⏳ 待操作：${escape(manualText(String(due.actionSpecification.label ?? labels[due.type])))}</strong>
        <p>计划 ${formatVirtualTime(due.dueAtMs)} · 顺序 ${due.sameTimeOrder} · 目标 ${escape(targetName(due.targetId))}</p>
        <p>当前延迟：<span data-delay-for="${escape(due.id)}">0</span></p>
        <p class="muted">${due.sourceKind === 'teaching_fixture' ? '自定义实验任务。' : stateLabel(due.sourceKind) + '计划事件。'}点击“开始操作”后，请按计划执行并确认；提示本身不计为完成。</p>
        ${previewText}
        <button type="button" data-begin="${escape(due.id)}" ${due.status === 'due' ? '' : 'disabled'}>开始操作</button>
        ${due.status === 'in_progress' ? `<button type="button" class="primary" data-execute="${escape(due.id)}" ${canExecute ? '' : 'disabled'}>
          ${due.type === 'endpoint' ? '确认记录终点并结束实验' : '确认完成本次计划操作'}</button>` : ''}
        <form data-skip="${escape(due.id)}"><label>跳过原因<textarea name="reason" required placeholder="填写具体原因，将保留跳过记录"></textarea></label>
          <button type="submit">跳过并记录</button></form>
      </div>` : '<p>当前无到期待执行的操作。</p>'}
      <div class="timeline-scroll"><ol class="timeline-nodes">
        ${events.map(e => `<li>
          <strong>${formatVirtualTime(e.dueAtMs)} · ${escape(manualText(String(e.actionSpecification.label ?? labels[e.type])))}</strong>
          <p>${stateLabel(e.status)} · 同时点顺序 ${e.sameTimeOrder} · ${e.sourceKind === 'teaching_fixture' ? '自定义实验任务' : stateLabel(e.sourceKind)}</p>
          <p class="muted">实际：${e.actualExecutedAtMs === null ? '—' : formatVirtualTime(e.actualExecutedAtMs)}
            · 延迟：${e.delayMs === null ? '—' : formatVirtualTime(e.delayMs)}
            ${e.skipReason ? ' · 原因：' + escape(manualText(e.skipReason)) : ''}</p>
        </li>`).join('') || '<li>暂无操作记录。各组配制完成并核对就绪后，可制定操作计划。</li>'}
      </ol></div>
      <div role="status" aria-live="polite">${messages.map(i => `<p>⛔ ${escape(issueText(i))}</p>`).join('')}</div>
      <details ${planOpen ? 'open' : ''} data-plan-details><summary>本次实验计划 · ${plan?.status==='confirmed'?'已确认':'草稿／待制定'}</summary>
        <p class="notice">以下为教学练习计划。时间和用量由教师设定，不能作为文献复现条件。</p>
        <p>推荐计划可一键确认；需要调整时展开下方高级区逐条修改。反应开始后不能覆盖计划。</p>
        <section class="plan-cards" aria-label="计划卡片">
          ${events.length?`<ol class="plan-card-list">${events.map(e=>`<li>
            <strong>${formatVirtualTime(e.dueAtMs)} · ${escape(manualText(String(e.actionSpecification.label??labels[e.type])))}</strong>
            ${canPlan?`<label>调整为第<input type="number" min="0" step="any" value="${Math.round(e.dueAtMs/60000)}" data-plan-minutes="${escape(e.id)}">分钟</label>
            <button type="button" data-plan-drop="${escape(e.id)}">删除</button>`:''}
          </li>`).join('')}</ol>`:'<p>尚未制定计划。</p>'}
          ${canPlan?`<p>${template?`<button type="button" class="primary" data-plan-template>${events.length?'重置为推荐计划并确认':'采用本路线推荐计划并确认'}</button>`:'<span class="muted">缺少推荐试剂，无法生成本路线推荐计划。</span>'}
          <button type="button" data-plan-add-sample ${containers.some(c=>c.groupId===groupId)?'':'disabled'}>添加取样时点</button></p>`:''}
          ${canPlan&&template&&!events.length?`<p class="muted">推荐安排（每个必需组别相同）：${escape(template.summary)}。均为教学设定，文献未报告。</p>`:''}
        </section>
        <details class="plan-advanced"><summary>高级：逐条自定义任务与核对项</summary>
        <form data-plan-metadata aria-label="本次实验计划">
          <fieldset ${editable}><legend>必需实验组</legend>${state.groups.filter(g=>g.runId===runId).map(g=>`<label><input type="checkbox" name="requiredGroup" value="${escape(g.id)}" ${!plan||plan.requiredGroupIds.includes(g.id)?'checked':''}>${g.kind==='complete'?'完整实验组':g.kind==='no_cells'?'无细胞对照':'无酶对照'}</label>`).join('')}</fieldset>
          <fieldset ${editable}><legend>取样策略</legend>
            <label><input type="radio" name="sampling" value="serial" ${plan?.samplingStrategy==='serial'?'checked':''}>同一容器连续取样</label>
            <label><input type="radio" name="sampling" value="parallel" ${plan?.samplingStrategy==='parallel'?'checked':''}>独立平行管取样（需先登记平行管）</label>
          </fieldset>
          <label><input ${editable} type="checkbox" name="originConfirmed" ${plan?.timeOrigin===teachingOrigin(run.routeMode)?'checked':''}>确认计时起点：${escape(teachingOriginLabel[teachingOrigin(run.routeMode)])}</label>
          <label><input ${editable} type="checkbox" name="extra" ${!plan||plan.allowExtraSamples?'checked':''}>允许开放练习额外取样（不替代必需样品）</label>
          <label>方案依据与待确认事项<textarea ${editable} name="basis" placeholder="填写教师配置依据；未报告参数保持待确认">${escape(plan?.note??'')}</textarea></label>
          <p>以下勾选项是本次必须成功执行的任务；跳过或错过会保留偏差，不计完成。</p>
          ${events.map(e=>`<label><input ${editable} type="checkbox" data-required-event="${escape(e.id)}" ${!plan||plan.requiredEventIds.includes(e.id)?'checked':''}>${formatVirtualTime(e.dueAtMs)} · ${escape(String(e.actionSpecification.label??labels[e.type]))}</label>`).join('')}
          <button ${editable} type="button" data-plan-save="draft">保存计划草稿</button>
          <button ${editable} type="button" data-plan-save="confirmed">确认本次必需任务</button>
        </form>
        <button type="button" data-preset ${canPlan && run.dataKind === 'teaching_fixture' ? '' : 'disabled'}>采用练习计划：60min补糖 / 90min补酶 / 110min取样 / 120min终点</button>
        <form data-plan-form>
          <label>实验任务名称<input name="label" value="60min补糖" required></label>
          <div class="grid">
          <label>操作类型<select name="type">${Object.entries(labels).map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
          <label>计划分钟<input name="minutes" type="number" min="0" step="any" value="60" required></label>
          <label>同时点顺序<input name="order" type="number" min="0" step="1" value="${events.length + 1}" required></label>
          <label>体积 μL（终点忽略）<input name="volume" type="number" min="0.001" step="any" value="5" required></label>
          </div>
          <label>目标容器<select name="target">${containers.map(c => `<option value="${escape(c.id)}" ${c.groupId === groupId ? 'selected' : ''}>${escape(targetName(c.id))}</option>`).join('')}</select></label>
          <label>计划试剂（取样/终点忽略）<select name="lot">${lots.map(l => `<option value="${escape(l.id)}">${escape(l.reagentId)}</option>`).join('')}</select></label>
          <label>前置操作<select name="dependency"><option value="">无</option>${events.map(e => `<option value="${escape(e.id)}">${escape(e.actionSpecification.label ?? e.id)}</option>`).join('')}</select></label>
          <label>到期策略<select name="policy"><option value="pause_on_due" ${clock.pausePolicy === 'pause_on_due' ? 'selected' : ''}>到期暂停</option><option value="continuous" ${clock.pausePolicy === 'continuous' ? 'selected' : ''}>连续计时，记录延迟</option></select></label>
          <label>最晚操作时点（分钟，可选；连续计时逾期记为错过）<input name="latest" type="number" min="0" step="any"></label>
          <button type="submit" ${canPlan ? '' : 'disabled'}>添加任务并保存草稿</button>
        </form>
        </details>
      </details>
      <details><summary>其他实验计时</summary><ul>${state.clocks.filter(c => c.runId !== runId).map(c =>
        `<li>${stateLabel(state.runs.find(r => r.id === c.runId)?.routeMode ?? '')} · <span data-other-clock="${escape(c.runId)}">${formatVirtualTime(c.virtualElapsedMs)} · ${stateLabel(c.status)}</span></li>`).join('')}</ul></details>
    `
    const highlight = due ? routeFocusTarget(run.routeMode) : null
    if (highlight !== lastHighlight) {
      sceneAdapter.highlightObject(highlight)
      lastHighlight = highlight
    }
    updateTimes()
  }
  function updateTimes(): void {
    const state = snapshot()
    const clock = state.clocks.find(c => c.runId === runId)
    const time = host.querySelector('[data-timeline-time]')
    if (time && clock) time.textContent = formatVirtualTime(clock.virtualElapsedMs)
    for (const span of host.querySelectorAll<HTMLElement>('[data-delay-for]')) {
      const event = state.timelineEvents.find(e => e.id === span.dataset.delayFor)
      if (event && clock) span.textContent = formatVirtualTime(Math.max(0, clock.virtualElapsedMs - event.dueAtMs))
    }
    for (const span of host.querySelectorAll<HTMLElement>('[data-other-clock]')) {
      const other = state.clocks.find(c => c.runId === span.dataset.otherClock)
      if (other) span.textContent = `${formatVirtualTime(other.virtualElapsedMs)} · ${stateLabel(other.status)}`
    }
  }
  host.addEventListener('click', event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null
    if (!button || button.disabled) return
    const run = snapshot().runs.find(r => r.id === runId)
    if (!run) return
    if (button.dataset.planSave) {
      install(snapshot().timelineEvents.filter(e => e.runId === runId),
        snapshot().clocks.find(c => c.runId === runId)!.pausePolicy,
        button.dataset.planSave === 'confirmed' ? 'confirmed' : 'draft')
      return
    }
    if (button.dataset.control) dispatch('timeline.control', { command: button.dataset.control })
    if (button.hasAttribute('data-view-plan')) {
      planOpen = true
      signature = ''
      render()
    }
    if (button.hasAttribute('data-plan-template')) {
      confirmTemplate()
      return
    }
    if (button.dataset.planDrop) {
      const current = snapshot()
      const clock = current.clocks.find(c => c.runId === runId)!
      const status = getTeachingPlan(current, runId)?.plan.status === 'confirmed' ? 'confirmed' : 'draft'
      install(current.timelineEvents.filter(e => e.runId === runId && e.id !== button.dataset.planDrop), clock.pausePolicy, status)
      return
    }
    if (button.hasAttribute('data-plan-add-sample')) {
      const current = snapshot()
      const clock = current.clocks.find(c => c.runId === runId)!
      const c = current.containers.find(c => c.runId === runId && c.groupId === groupId && !current.parallelSources.some(p => p.containerId === c.id))
      if (!c) return
      const existing = current.timelineEvents.filter(e => e.runId === runId)
      const minutes = Math.round(Math.max(0, ...existing.map(e => e.dueAtMs)) / 60000) + 30
      const added = makeEvent('sample', minutes * 60000, c.id, { label: minutes + 'min 取样 20µL（教学设定）', volumeUl: 20 }, existing.length + 1)
      const status = getTeachingPlan(current, runId)?.plan.status === 'confirmed' ? 'confirmed' : 'draft'
      install([...existing, added], clock.pausePolicy, status)
      return
    }
    if (button.dataset.begin) dispatch('timeline.begin', { eventId: button.dataset.begin, planVersion: run.planVersion })
    if (button.dataset.execute) {
      button.disabled = true
      dispatch('timeline.execute', { eventId: button.dataset.execute, planVersion: run.planVersion })
    }
    if (button.hasAttribute('data-preset')) {
      const c = snapshot().containers.find(c => c.runId === runId && c.groupId === groupId)
      if (!c) return
      const feed = makeEvent('feed', 60 * 60000, c.id, { label: '60min补糖（自定义实验任务）', lotId: 'teaching-sugar', volumeUl: 5 }, 1)
      const enzyme = makeEvent('enzyme_feed', 90 * 60000, c.id, { label: '90min补酶（自定义实验任务）', lotId: 'teaching-enzyme', volumeUl: 1 }, 1, [feed.id])
      const sample = makeEvent('sample', 110 * 60000, c.id, { label: '110min取样（自定义实验任务）', volumeUl: 5 }, 1, [enzyme.id])
      const endpoint = makeEvent('endpoint', 120 * 60000, runId, { label: '120min终点（自定义实验任务）' }, 1, [sample.id])
      install([feed, enzyme, sample, endpoint], 'pause_on_due')
    }
  }, { signal: abort.signal })
  host.addEventListener('submit', event => {
    event.preventDefault()
    const form = event.target
    if (!(form instanceof HTMLFormElement)) return
    const data = new FormData(form)
    if (form.hasAttribute('data-timeline-speed')) dispatch('timeline.control', { command: 'speed', speed: Number(data.get('speed')) })
    if (form.dataset.skip) dispatch('timeline.skip', { eventId: form.dataset.skip, reason: String(data.get('reason') ?? '') })
    if (form.hasAttribute('data-plan-form')) {
      const type = String(data.get('type')) as TimelineEvent['type']
      const spec: Record<string, unknown> = { label: String(data.get('label')) }
      if (type !== 'endpoint') spec.volumeUl = Number(data.get('volume'))
      if (type === 'feed' || type === 'enzyme_feed') spec.lotId = String(data.get('lot'))
      if (data.get('latest') !== '') spec.latestAtMs = Number(data.get('latest')) * 60000
      const dependency = String(data.get('dependency') ?? '')
      const added = makeEvent(type, Number(data.get('minutes')) * 60000,
        type === 'endpoint' ? runId : String(data.get('target')), spec, Number(data.get('order')),
        dependency ? [dependency] : [])
      install([...snapshot().timelineEvents.filter(e => e.runId === runId), added],
        data.get('policy') === 'continuous' ? 'continuous' : 'pause_on_due')
    }
  }, { signal: abort.signal })
  host.addEventListener('change', event => {
    const input = event.target instanceof Element ? event.target.closest<HTMLInputElement>('[data-plan-minutes]') : null
    if (!input?.dataset.planMinutes) return
    const minutes = Number(input.value)
    if (!Number.isFinite(minutes) || minutes < 0) return
    const current = snapshot()
    const clock = current.clocks.find(c => c.runId === runId)
    if (!clock) return
    const events = current.timelineEvents.filter(e => e.runId === runId).map(e => e.id === input.dataset.planMinutes ? { ...e, dueAtMs: minutes * 60000 } : e)
    const status = getTeachingPlan(current, runId)?.plan.status === 'confirmed' ? 'confirmed' : 'draft'
    install(events, clock.pausePolicy, status)
  }, { signal: abort.signal })
  host.addEventListener('toggle', event => {
    if (event.target instanceof HTMLDetailsElement && event.target.hasAttribute('data-plan-details')) planOpen = event.target.open
  }, { capture: true, signal: abort.signal })
  const unsubscribe = store.subscribe(render)
  return {
    setContext(nextRunId, nextGroupId) {
      if (nextRunId !== runId || nextGroupId !== groupId) {
        sceneAdapter.highlightObject(null)
        lastHighlight = null
        messages = []
        signature = ''
      }
      runId = nextRunId
      groupId = nextGroupId
      signature = ''
      lastHighlight = null
      render()
    },
    dispose() {
      abort.abort()
      unsubscribe()
      style.remove()
      host.replaceChildren()
      sceneAdapter.highlightObject(null)
    },
  }
}
