import { stateLabel, substanceLabel, valueReason, issueText, manualText } from './language.ts'
import { createOperationId } from '../lab/ids.ts'
import type { LabSnapshot, LabStore, SampleProcessingKind, ValidationIssue } from '../lab/types.ts'
import type { SceneAdapter } from '../lab/sceneAdapter.ts'
import { sampleProtocol, validateSampleForAnalysis, sampleActualTime } from '../lab/samples.ts'
import { emptyProcessingParameters } from '../lab/sampleProtocols.ts'
import { formatVirtualTime } from './timelinePanel.ts'

const escape = (v: unknown): string => String(v).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)
const steps: Record<SampleProcessingKind, string> = { extraction: '提取', freeze_dry: '冻干',
  methanol_reconstitution: '甲醇复溶', filter_0_45um: '0.45 μm过滤', custom_processing: '自定义前处理（参数待补充）' }
const parameterLabels: Record<string, string> = {
  solventId: '溶剂', solventVolumeUl: '溶剂体积 μL', recoveredVolumeUl: '回收体积 μL',
  recoveryFraction: '回收率', durationMs: '处理时长 ms', poreSizeUm: '滤膜孔径 μm', note: '备注',
}
const time = (n: number | null): string => n === null ? '—' : formatVirtualTime(n)
const number = (n: number | null): string => n === null ? '—（参数缺失）' : String(n)
export function mountSamplePanel(options: {
  host: HTMLElement; store: LabStore; sceneAdapter: SceneAdapter
}): { setContext(runId: string, groupId: string): void; selectSample(sampleId: string): void; dispose(): void } {
  const { host, store, sceneAdapter } = options
  const abort = new AbortController()
  const selected = new Map<string, string>()
  let runId = ''
  let groupId = ''
  let signature = ''
  let issues: ValidationIssue[] = []
  let notice = ''
  host.setAttribute('aria-label', '当前样品状态与分析交接')
  function snapshot(): LabSnapshot { return structuredClone(store.getSnapshot()) as LabSnapshot }
  function send(type: string, payload: unknown): void {
    const run = snapshot().runs.find(r => r.id === runId)
    if (!run) return
    const id = createOperationId('sample-ui')
    const result = store.dispatch({ id, runId, type, payload, expectedRevision: run.revision })
    issues = result.issues
    notice = result.accepted ? '✓ 样品记录已保存，请核对分析所需条件。' : ''
    if (result.accepted && (type === 'sample.plan' || type === 'sample.split')) selected.set(runId, `sample:${id}`)
    signature = ''; render()
    if (result.accepted && type === 'sample.handoff') sceneAdapter.highlightObject('HPLC_machine')
  }
  function render(): void {
    const state = snapshot()
    const run = state.runs.find(r => r.id === runId)
    if (!run) { host.replaceChildren(); return }
    const samples = state.samples.filter(s => s.runId === runId && s.groupId === groupId)
    if (!samples.some(s => s.id === selected.get(runId))) selected.set(runId, samples[0]?.id ?? '')
    const sample = samples.find(s => s.id === selected.get(runId))
    const containers = state.containers.filter(c => c.runId === runId && c.groupId === groupId)
    const lots = state.reagentLots.filter(l => (l.sourceKind === 'teaching_fixture') === (run.dataKind === 'teaching_fixture'))
    const ledger = state.sampleLedgers.find(l => l.id === sample?.ledgerId)
    const protocol = sample ? sampleProtocol(sample) : null
    const validation = sample ? validateSampleForAnalysis(sample, ledger, state.sampleProcessingSteps) : null
    const sampleSteps = sample?.processingStepIds.map(id => state.sampleProcessingSteps.find(p => p.id === id)).filter(p => !!p) ?? []
    const nextStep = protocol?.requiredSteps[sampleSteps.length]
    const nextSignature = JSON.stringify({
      runId, groupId, phase: run.phase, samples: samples.map(s => ({ ...s,
        processingClock: { ...s.processingClock, elapsedMs: 0 } })), sampleSteps,
      selected: selected.get(runId), containers: containers.map(c => [c.id, c.nominalVolumeUl.value]),
      lots: lots.map(l => [l.id, l.availableVolumeUl]), issues, notice, handoffs: state.analysisHandoffs,
    })
    if (signature === nextSignature) { updateTimes(); return }
    signature = nextSignature
    const editable = sample && sample.location !== 'hplc' && !['planned','invalid','exhausted'].includes(sample.status)
    const methanol = lots.filter(l => l.solvents.some(s => s.solventId === 'methanol' && s.volumeFraction === 1))
    host.innerHTML = `
      <h2>当前样品状态</h2>
      <p class="muted">请按样品编号操作。取样与终止分别记录，处理时点按样品实际经过时间计算。</p>
      <details><summary>计划取样（当前实验组）</summary>
        <form data-sample-plan>
          <label>源容器<select name="source" required>${containers.map(c =>
            `<option value="${escape(c.id)}">${state.parallelSources.some(p => p.containerId === c.id) ? '独立平行管' : '主容器连续取样'} · ${escape(c.id)} · ${number(c.nominalVolumeUl.value)} μL</option>`).join('')}</select></label>
          <div class="grid"><label>取样体积 μL<input name="volume" type="number" min="0.001" step="any" value="20" required></label>
          <label>样品容器容量 μL<input name="capacity" type="number" min="1" step="any" value="2000" required></label></div>
          <p class="muted">示例管容量为2000 μL；操作前请确认所用容器规格。</p>
          <label>计划时点 分钟（留空为临时取样）<input name="minutes" type="number" min="0" step="any"></label>
          <button type="submit" ${containers.length && !['finished','aborted'].includes(run.phase) ? '' : 'disabled'}>保存取样计划</button>
        </form>
      </details>
      <details><summary>配制独立平行反应管</summary>
        <p>平行管须在配制或条件设置阶段独立准备，随后按整管取样。</p>
        <form data-sample-parallel>
          <label>初始试剂批次<select name="lot">${lots.map(l => `<option value="${escape(l.id)}">${escape(l.reagentId)}</option>`).join('')}</select></label>
          <div class="grid"><label>平行管配制体积 μL<input name="volume" type="number" min="1" step="any" value="100" required></label>
          <label>管容量 μL<input name="capacity" type="number" min="1" step="any" value="2000" required></label></div>
          <button type="submit" ${['assembling','configuring'].includes(run.phase) && lots.length ? '' : 'disabled'}>保存平行管配制记录</button>
        </form>
      </details>
      <label>按样品编号选择<select data-sample-select>${samples.map(s =>
        `<option value="${escape(s.id)}" ${s.id === sample?.id ? 'selected' : ''}>${escape(s.id)} · ${stateLabel(s.status)}</option>`).join('') || '<option>尚无样品</option>'}</select></label>
      <button type="button" data-rack>定位样品位置</button>
      ${sample && protocol ? `
        <p><strong>${escape(sample.id)}</strong> · ${stateLabel(sample.status)} · ${stateLabel(sample.sourceKind)}</p>
        <dl class="metrics">
          <dt>实验组</dt><dd>${escape(sample.groupId)}</dd>
          <dt>取样方式</dt><dd>${sample.samplingMode === 'serial' ? '同一容器连续取样' : '独立平行管整管取样'}</dd>
          <dt>源容器</dt><dd>${escape(sample.sourceContainerId)}</dd>
          <dt>父样品</dt><dd>${escape(sample.parentSampleId ?? '无')}</dd>
          <dt>方案修订</dt><dd>计划 ${sample.plannedPlanVersion} / 实际 ${sample.collectedPlanVersion ?? '—'}</dd>
          <dt>原始取样体积</dt><dd>${number(sample.collectedVolumeUl)} μL</dd>
          <dt>当前样品体积</dt><dd>${number(sample.volumeUl.value)} μL ${sample.volumeUl.value === null ? escape(valueReason(sample.volumeUl)) : ''}</dd>
          <dt>名义体积稀释</dt><dd>${number(sample.nominalDilutionFactor.value)} 倍</dd>
          <dt>样品用量记录</dt><dd>${escape(sample.ledgerId)}</dd>
          <dt>交接位置</dt><dd>${stateLabel(sample.location)}</dd>
        </dl>
        ${sample.timelineEventId ? `<p class="muted">关联取样计划：${escape(sample.timelineEventId)}。请在相应操作卡中确认取样并记录来源。</p>` : ''}
        ${sample.status === 'planned' ? `<button type="button" data-collect="${escape(sample.id)}" ${run.phase === 'running' && !sample.timelineEventId ? '' : 'disabled'}>确认取样并更新源容器余量</button>` : ''}
        ${editable ? `
          <p>样品处理计时：${stateLabel(sample.processingClock.status)}</p>
          <p class="muted">暂停原因：${escape(manualText(sample.processingClock.pauseReason ?? '无'))}。样品独立计时。离开页面时统一暂停，返回后分别继续。</p>
          <button type="button" data-sample-clock="pause" ${sample.processingClock.status === 'running' ? '' : 'disabled'}>暂停样品时钟</button>
          <button type="button" data-sample-clock="resume" ${sample.processingClock.status === 'paused' ? '' : 'disabled'}>继续样品时钟</button>
          <form data-sample-speed><label>样品独立倍率<input name="speed" type="number" min="0.001" max="1000000" step="any" value="${sample.processingClock.speedMultiplier}" required></label><button type="submit">设置样品倍率</button></form>
        ` : ''}
        ${sample.status === 'collected' ? `
          <form data-sample-quench>
            <p>终止方案：<strong>${protocol.quenchProtocolId === 'r1_standard_methanol' ? 'R1标准100 μL反应液＋400 μL甲醇' : protocol.quenchProtocolId === 'r2_heat' ? 'R2样品独立加热：100°C、30 min' : '参数缺失，仅保存流程演练'}</strong></p>
            ${protocol.quenchProtocolId === 'r1_standard_methanol' ? `
              <label>甲醇批次<select name="lot"><option value="">批次缺失：仅记录演练</option>${methanol.map((l, i) =>
                `<option value="${escape(l.id)}" ${i === 0 ? 'selected' : ''}>${escape(l.reagentId)}</option>`).join('')}</select></label>
              <label>甲醇体积 μL<input name="methanol" type="number" step="any" min="0" value="400"></label>`
              : '<p class="muted">不从其他路线套用甲醇体积或稳定化参数。</p>'}
            <button type="submit">开始终止（取样不等于终止）</button>
          </form>
        ` : ''}
        ${sample.status === 'quenching' ? `
          <p>规定温度：${number(sample.quenchTimer?.prescribedTemperatureCelsius ?? null)} °C · 实测温度曲线：—</p>
          <p>处理进度：<span data-sample-quench-progress></span></p>
          <p class="notice">此处记录教学处理时长，未提供实测温度曲线。${sample.quenchTimer?.durationMs === null ? '终止时长未明确，暂不具备定量条件。' : ''}</p>
          <button type="button" data-complete-quench ${sample.quenchTimer?.durationMs === null || sample.quenchTimer?.status === 'elapsed' ? '' : 'disabled'}>记录终止流程完成</button>
        ` : ''}
        <h2>前处理步骤</h2>
        <ol>${sampleSteps.map(p => `<li>${steps[p.type]} · ${time(p.recordedAtMs)} · ${escape(p.id)}
          <p class="muted">${Object.entries(p.parameters).map(([key, value]) =>
            escape(parameterLabels[key] ?? key) + '：' + (value === null || value === '' ? '—（缺失）' : escape(key === 'solventId' && typeof value === 'string' ? substanceLabel(value) : value))).join('；')}</p></li>`).join('') || '<li>暂无前处理记录，请按本样品的实际流程填写。</li>'}</ol>
        ${editable && ['quenched','processing'].includes(sample.status) && nextStep ? `
          <form data-sample-process>
            <p>下一步：<strong>${steps[nextStep]}</strong>（缺失参数可稍后补充，定量前须完整核对）</p>
            ${nextStep === 'extraction' ? '<label>提取溶剂<input name="solventId"></label><label>溶剂加入体积 μL<input name="solventVolumeUl" type="number" min="0" step="any"></label><label>回收液体积 μL<input name="recoveredVolumeUl" type="number" min="0" step="any"></label><label>回收率 0–1<input name="recoveryFraction" type="number" min="0" max="1" step="any"></label>' : ''}
            ${nextStep === 'freeze_dry' ? '<label>冻干时长 分钟<input name="durationMinutes" type="number" min="0" step="any"></label>' : ''}
            ${nextStep === 'methanol_reconstitution' ? '<label>甲醇复溶体积 μL<input name="solventVolumeUl" type="number" min="0.001" step="any"></label>' : ''}
            ${nextStep === 'filter_0_45um' ? '<label>实际记录的滤膜孔径 μm<input name="poreSizeUm" type="number" min="0" step="any" placeholder="0.45"></label><label>实际记录的滤液回收体积 μL<input name="recoveredVolumeUl" type="number" min="0.001" step="any"></label>' : ''}
            <label>处理备注<input name="note"></label><button type="submit">保存${steps[nextStep]}记录</button>
          </form>
        ` : ''}
        ${editable && validation?.flowReady ? '<button type="button" data-sample-ready>确认样品处理完成并核对分析条件</button>' : ''}
        ${editable && !['quenching'].includes(sample.status) && sample.volumeUl.value !== null && sample.volumeUl.value > 0 ? `
          <form data-sample-split><label>子样品体积 μL<input name="volume" type="number" min="0.001" step="any" required></label><button type="submit">分样并创建新编号</button></form>` : ''}
        <h2>定量资格</h2><p><strong>${validation?.quantitativeEligible ? '当前样品条件核验通过' : '⛔ 定量条件尚未满足'}</strong></p>
        <ul class="issues">${sample.quantitativeBlockers.map(i => `<li>⛔ ${escape(issueText(i))}</li>`).join('') || '<li>当前未发现待补充的样品条件。</li>'}</ul>
        <button type="button" data-sample-handoff ${sample.status === 'ready_for_analysis' && sample.location !== 'hplc' ? '' : 'disabled'}>按样品编号交接HPLC</button>
      ` : '<p>暂无样品记录。请先制定取样计划，或使用时间计划中的取样操作。</p>'}
      <div role="status" aria-live="polite">${notice ? `<p>${escape(notice)}</p>` : ''}
        ${issues.map(i => `<p>${i.severity === 'block' ? '⛔' : '⚠'} ${escape(i.message)}（${escape(i.ruleId)}）</p>`).join('')}</div>
      <h2>HPLC待分析样品</h2>
      <p class="muted">交接时请核对样品编号与用量记录。色谱和浓度需经测定与分析后填写。</p>
      <ul>${state.analysisHandoffs.map(h => `<li>${escape(h.sampleId)} · ${h.quantitativeEligible ? '当前定量检查合格' : '流程记录完整度待核对'} · 色谱：— · 浓度：—</li>`).join('') || '<li>尚无交接样品。</li>'}</ul>
    `
    updateTimes()
  }
  function updateTimes(): void {
    const sample = snapshot().samples.find(s => s.id === selected.get(runId) && s.runId === runId)
    if (!sample) return
    const elapsed = host.querySelector('[data-sample-elapsed]')
    if (elapsed) elapsed.textContent = time(sample.processingClock.elapsedMs)
    const progress = host.querySelector('[data-sample-quench-progress]')
    if (progress && sample.quenchTimer) progress.textContent =
      sample.quenchTimer.durationMs === null ? '进行中' : Math.min(100, Math.round(100 * (sample.processingClock.elapsedMs - sample.quenchTimer.startedAtElapsedMs) / sample.quenchTimer.durationMs)) + '%' 
    host.dataset.sampleActualTime = String(sampleActualTime(sample))
  }
  host.addEventListener('change', event => {
    if (event.target instanceof HTMLSelectElement && event.target.hasAttribute('data-sample-select')) {
      selected.set(runId, event.target.value); signature = ''; render()
    }
  }, { signal: abort.signal })
  host.addEventListener('click', event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null
    if (!button || button.disabled) return
    const sampleId = selected.get(runId)
    if (button.hasAttribute('data-rack')) sceneAdapter.highlightObject('sample_rack')
    if (button.dataset.collect) { button.disabled = true; send('sample.collect', { sampleId: button.dataset.collect }) }
    if (button.hasAttribute('data-complete-quench')) send('sample.completeQuench', { sampleId })
    if (button.hasAttribute('data-sample-ready')) send('sample.ready', { sampleId })
    if (button.hasAttribute('data-sample-handoff')) { button.disabled = true; send('sample.handoff', { sampleId }) }
    if (button.dataset.sampleClock) send('sample.control', { sampleId, command: button.dataset.sampleClock })
  }, { signal: abort.signal })
  host.addEventListener('submit', event => {
    event.preventDefault()
    const form = event.target
    if (!(form instanceof HTMLFormElement)) return
    const data = new FormData(form)
    const numeric = (key: string): number | null => data.get(key) === null || data.get(key) === '' ? null : Number(data.get(key))
    const sampleId = selected.get(runId)
    if (form.hasAttribute('data-sample-plan')) {
      const sourceContainerId = String(data.get('source'))
      const parallel = snapshot().parallelSources.some(p => p.containerId === sourceContainerId)
      send('sample.plan', { sourceContainerId, samplingMode: parallel ? 'parallel' : 'serial',
        volumeUl: Number(data.get('volume')), capacityUl: Number(data.get('capacity')),
        plannedAtMs: numeric('minutes') === null ? null : Number(data.get('minutes')) * 60000 })
    }
    if (form.hasAttribute('data-sample-parallel')) send('sample.parallel', { groupId,
      lotId: String(data.get('lot')), volumeUl: Number(data.get('volume')), capacityUl: Number(data.get('capacity')) })
    if (form.hasAttribute('data-sample-speed')) send('sample.control', { sampleId, command: 'speed', speed: Number(data.get('speed')) })
    if (form.hasAttribute('data-sample-quench')) {
      const sample = snapshot().samples.find(s => s.id === sampleId)!
      send('sample.startQuench', { sampleId, protocolId: sampleProtocol(sample).quenchProtocolId,
        methanolLotId: data.get('lot') ? String(data.get('lot')) : null, methanolVolumeUl: numeric('methanol') })
    }
    if (form.hasAttribute('data-sample-process')) {
      const state = snapshot()
      const sample = state.samples.find(s => s.id === sampleId)!
      const stepType = sampleProtocol(sample).requiredSteps[sample.processingStepIds.length]
      const p = emptyProcessingParameters()
      p.solventId = data.get('solventId') ? String(data.get('solventId')) : null
      p.solventVolumeUl = numeric('solventVolumeUl'); p.recoveredVolumeUl = numeric('recoveredVolumeUl')
      p.recoveryFraction = numeric('recoveryFraction'); p.poreSizeUm = numeric('poreSizeUm')
      p.durationMs = numeric('durationMinutes') === null ? null : Number(data.get('durationMinutes')) * 60000
      p.note = String(data.get('note') ?? '')
      send('sample.process', { sampleId, stepType, parameters: p })
    }
    if (form.hasAttribute('data-sample-split')) send('sample.split', { sampleId, volumeUl: Number(data.get('volume')) })
  }, { signal: abort.signal })
  const unsubscribe = store.subscribe(render)
  return {
    setContext(nextRunId, nextGroupId) {
      if (runId !== nextRunId || groupId !== nextGroupId) { signature = ''; issues = []; notice = '' }
      runId = nextRunId; groupId = nextGroupId; render()
    },
    selectSample(sampleId) {
      if (snapshot().samples.some(s => s.id === sampleId && s.runId === runId)) {
        selected.set(runId, sampleId); signature = ''; render()
      }
    },
    dispose() { abort.abort(); unsubscribe(); host.replaceChildren() },
  }
}
