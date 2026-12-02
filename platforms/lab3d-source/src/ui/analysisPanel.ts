import { stateLabel, valueReason, issueText } from './language.ts'
import { createOperationId } from '../lab/ids.ts'
import type { LabSnapshot, LabStore, RawChromatogramRecord, CalibrationRecord, ScientificValue, ValidationIssue } from '../lab/types.ts'
import type { SceneAdapter } from '../lab/sceneAdapter.ts'
import { createCalibrationPolicy } from '../lab/calibration.ts'
import { buildSignalSegments, latestCalibration, latestSignal, buildProcessingLedger,
  evaluateAnalysisCapabilities, validateAnalysisForReport } from '../lab/analysis.ts'

const escape = (v: unknown): string => String(v).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)
const labels = { observation: '学生实测数据', literature: '文献案例（非学生实测）', teaching_fixture: '教学示例数据',
  nominal: '名义配制参考', prediction: '预测参考数据' }
const number = (n: number | null | undefined): string => n === null || n === undefined ? '—' :
  new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 6 }).format(n)
function scientific(value: ScientificValue | undefined): string {
  return !value || value.value === null || value.status === 'stale' ? `—（${escape(value ? valueReason(value) : '尚未计算')}）`
    : `${number(value.value)} ${escape(value.unit)}`
}
type PlotPoint = { x: number; y: number }
function svgChart(paths: PlotPoint[][], dots: PlotPoint[], xLabel: string, yLabel: string, name: string): string {
  if (!dots.length) return '<p class="notice">— 暂无可绘制的原始数据点。</p>'
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity
  for (const p of [...dots, ...paths.flat()]) {
    xmin = Math.min(xmin,p.x); xmax = Math.max(xmax,p.x)
    ymin = Math.min(ymin,p.y); ymax = Math.max(ymax,p.y)
  }
  const xscale = Math.max(Math.abs(xmin),Math.abs(xmax)) || 1
  const yscale = Math.max(Math.abs(ymin),Math.abs(ymax)) || 1
  let xlo = xmin/xscale, xhi = xmax/xscale, ylo = ymin/yscale, yhi = ymax/yscale
  if (xlo === xhi) { xlo -= 0.5; xhi += 0.5 }
  if (ylo === yhi) { ylo -= 0.5; yhi += 0.5 }
  const x = (v: number) => 48 + (v/xscale - xlo)/(xhi - xlo) * 286
  const y = (v: number) => 140 - (v/yscale - ylo)/(yhi - ylo) * 112
  return `<svg viewBox="0 0 360 190" role="img" aria-label="${escape(name)}" style="width:100%;height:auto;background:white;border:1px solid #cbd5e1">
    <title>${escape(name)}</title><path d="M48 20V140H338" fill="none" stroke="#40566f"/>
    ${paths.filter(p => p.length > 1).map(path => `<polyline points="${path.map(p => x(p.x)+','+y(p.y)).join(' ')}" fill="none" stroke="#235b96" stroke-width="1.5"/>`).join('')}
    ${dots.map(p => `<circle cx="${x(p.x)}" cy="${y(p.y)}" r="2.5" fill="#194773"/>`).join('')}
    <g font-size="10" fill="#233c54"><text x="48" y="156">${number(xmin)}</text><text x="306" y="156">${number(xmax)}</text>
      <text x="3" y="139">${number(ymin)}</text><text x="3" y="30">${number(ymax)}</text>
      <text x="90" y="178">${escape(xLabel)}</text><text x="5" y="13">${escape(yLabel)}</text></g></svg>`
}
export function renderRawChromatogramSvg(raw: RawChromatogramRecord): string {
  const paths = buildSignalSegments(raw).map(segment => segment.map(p => ({ x: p.retentionTime, y: p.signal })))
  return svgChart(paths, paths.flat(), '保留时间 / ' + raw.timeUnit, '信号 / ' + raw.signalUnit, '原始色谱（缺测区间不连线）')
}
export function renderCalibrationSvg(cal: CalibrationRecord): string {
  const dots = cal.points.map(p => ({ x: p.concentrationMm, y: p.peakArea }))
  const line: PlotPoint[][] = []
  if (cal.validRangeMm && cal.slope !== null && cal.intercept !== null) {
    const points = cal.validRangeMm.map(x => ({ x, y: cal.slope! * x + cal.intercept! }))
    if (points.every(p => Number.isFinite(p.y))) line.push(points)
  }
  return svgChart(line, dots, '标准品浓度 / mM', '峰面积 / ' + (cal.peakAreaUnit ?? '—'), '标准曲线点与线性拟合（非样品色谱）')
}
export function mountAnalysisPanel(options: {
  host: HTMLElement; store: LabStore; sceneAdapter: SceneAdapter; onShowSample: (sampleId: string) => void
}): { setContext(runId: string, groupId?: string): void; dispose(): void } {
  const { host, store, sceneAdapter } = options
  const abort = new AbortController()
  host.setAttribute('aria-label', '公共分析台数据分析')
  let runId = ''
  let groupId = ''
  const contextKey = () => runId + '|' + groupId
  let signature = ''
  let messages: ValidationIssue[] = []
  const selections = new Map<string, { sampleId: string; signalId: string; peakId: string; calibrationId: string }>()
  const buffers = new Map<string, string>()
  let gapCategory = 'signal'
  let gapDescription = ''
  function state(): LabSnapshot { return structuredClone(store.getSnapshot()) as LabSnapshot }
  function selection() {
    let s = selections.get(contextKey())
    if (!s) { s = { sampleId: '', signalId: '', peakId: '', calibrationId: '' }; selections.set(contextKey(), s) }
    return s
  }
  function send(type: string, payload: unknown): boolean {
    const run = state().runs.find(r => r.id === runId)
    if (!run) return false
    const result = store.dispatch({ id: createOperationId('analysis-ui'), runId,
      type, payload, expectedRevision: run.revision })
    messages = result.issues
    signature = ''; render()
    return result.accepted
  }
  function localError(message: string): void {
    messages = [{ ruleId: 'analysis.ui_invalid_json', severity: 'block', message, suggestedActionId: 'analysis.import_signal' }]
    signature = ''; render()
  }
  function render(): void {
    const snapshot = state()
    const run = snapshot.runs.find(r => r.id === runId)
    if (!run) { host.replaceChildren(); return }
    const s = selection()
    const samples = snapshot.samples.filter(p => p.runId === runId && (!groupId || p.groupId === groupId) && p.collectedAtMs !== null && !['invalid','exhausted'].includes(p.status))
    if (!samples.some(p => p.id === s.sampleId)) s.sampleId = samples[0]?.id ?? ''
    const signalIds = [...new Set(snapshot.rawChromatograms.filter(r => r.runId === runId && samples.some(p => p.id === r.sampleId)).map(r => r.id))]
    if (!signalIds.includes(s.signalId)) s.signalId = signalIds[0] ?? ''
    const raw = latestSignal(snapshot, s.signalId)
    if (raw && !raw.peaks.some(p => p.id === s.peakId)) s.peakId = raw.peaks[0]?.id ?? ''
    const calIds = [...new Set(snapshot.calibrations.filter(c =>
      (c.sourceKind === 'teaching_fixture') === (run.dataKind === 'teaching_fixture')).map(c => c.id))]
    if (s.calibrationId && !calIds.includes(s.calibrationId)) s.calibrationId = ''
    const cal = latestCalibration(snapshot, s.calibrationId || null)
    const sample = snapshot.samples.find(p => p.id === raw?.sampleId) ?? null
    const ledger = snapshot.sampleLedgers.find(l => l.id === sample?.ledgerId)
    const peak = raw?.peaks.find(p => p.id === s.peakId)
    const processing = sample ? buildProcessingLedger(snapshot, sample.id, peak?.analyteId ?? '') : null
    const capabilities = evaluateAnalysisCapabilities({ sample, signal: raw, peakId: s.peakId || null, calibration: cal,
      processingLedger: processing, handedOff: snapshot.analysisHandoffs.some(h => h.sampleId === sample?.id),
      currentSampleLedgerRevision: ledger?.revision ?? null })
    const result = snapshot.analysisResults.filter(r => r.runId === runId && r.signalId === s.signalId &&
      r.peakId === s.peakId && r.calibrationId === (s.calibrationId || null)).at(-1)
    const visibleSamples = samples.map(({ processingClock: _clock, ...facts }) => facts)
    const key = JSON.stringify({ runId, selection: s, phase: run.phase, plan: run.planVersion,
      samples: visibleSamples, signal: snapshot.rawChromatograms, cal: snapshot.calibrations,
      results: snapshot.analysisResults, gaps: snapshot.analysisEvidenceGaps, handoffs: snapshot.analysisHandoffs, messages })
    if (signature === key) return
    signature = key
    const policy = cal?.policy ?? createCalibrationPolicy()
    const provenance = run.dataKind === 'teaching_fixture' ? 'teaching_fixture' : 'observation'
    const blankRaw = { schemaVersion: 1, id: 'raw-' + runId, sampleId: s.sampleId, methodId: '',
      sourceKind: provenance, sourceReference: '', timeUnit: 'min', signalUnit: 'mAU', peakAreaUnit: 'mAU*min',
      maxContinuousGap: null, segments: [], peaks: [] }
    if (!buffers.has(contextKey())) buffers.set(contextKey(), JSON.stringify(blankRaw, null, 2))
    host.innerHTML = `
      <h2>公共分析台 · 分析记录</h2>
      <p class="muted">请分别核对原始信号、标准曲线和浓度结果。定量前须确认方法、样品和前处理依据。</p>
      <button type="button" data-highlight-analysis>定位HPLC分析台</button>
      <section aria-label="原始信号">
        <h2>① 原始色谱与导入峰面积</h2>
        <label>原始数据记录<select data-analysis-signal><option value="">— 没有数据</option>${signalIds.map(id => `<option value="${escape(id)}" ${id === s.signalId ? 'selected' : ''}>${escape(id)} · v${latestSignal(snapshot,id)?.version}</option>`).join('')}</select></label>
        ${raw ? `<p><strong>${labels[raw.sourceKind]}</strong> · 方法 ${escape(raw.methodId)} · 样品 ${escape(raw.sampleId)} · v${raw.version}</p>
          <p class="muted">来源依据：${escape(raw.sourceReference)}</p>
          ${renderRawChromatogramSvg(raw)}
          <p class="muted">${raw.maxContinuousGap === null ? '未提供连续采样间隔依据，仅绘制原始点。' : '只连接同片段内且不超过所声明间隔的已知点；缺口保持断开。'}</p>
          <label>明确导入峰<select data-analysis-peak>${raw.peaks.map(p => `<option value="${escape(p.id)}" ${p.id === s.peakId ? 'selected' : ''}>${escape(p.id)} · ${escape(p.analyteId ?? '未指认分析物')} · 面积 ${number(p.peakArea)}</option>`).join('') || '<option>— 没有峰信息</option>'}</select></label>
          <p>所选峰面积：${number(peak?.peakArea)} ${escape(raw.peakAreaUnit)}</p>`
          : '<p class="notice">— 暂无原始信号，请导入对应样品的测定数据。</p>'}
        <details data-raw-form-details><summary>导入原始数据文件</summary>
          <label>关联的实际样品<select data-analysis-sample>${samples.map(p => `<option value="${escape(p.id)}" ${p.id === s.sampleId ? 'selected' : ''}>${escape(p.id)}</option>`).join('') || '<option>— 请先实际取样</option>'}</select></label>
          <p class="muted">请按模板填写样品、方法、来源、单位及信号和峰信息。缺失数据应保持未确定；连续采样间隔须有测定依据。</p>
          <button type="button" data-blank-raw>填写当前样品的数据模板</button>
          <form data-import-raw><label>原始数据文件内容<textarea name="document" data-raw-buffer rows="12" spellcheck="false" required>${escape(buffers.get(contextKey()))}</textarea></label>
          <button type="submit">核对并导入</button></form>
        </details>
      </section>
      <section aria-label="标准曲线">
        <h2>② 标准曲线（独立于样品信号）</h2>
        <label>标曲<select data-analysis-cal><option value="">— 未选择标曲</option>${calIds.map(id => {
          const c = latestCalibration(snapshot,id)!
          return `<option value="${escape(id)}" ${id === s.calibrationId ? 'selected' : ''}>${escape(id)} · v${c.version} · ${labels[c.sourceKind]}</option>`
        }).join('')}</select></label>
        ${cal ? `<p><strong>${labels[cal.sourceKind]}</strong> · ${cal.approvalStatus === 'draft' ? '待审核' : stateLabel(cal.approvalStatus)} · 版本 ${cal.version}</p>
          ${renderCalibrationSvg(cal)}
          <p>A=kC+b：k=${number(cal.slope)}，b=${number(cal.intercept)}，R²=${number(cal.rSquared)}</p>
          <p>适用范围：${cal.validRangeMm ? cal.validRangeMm.map(number).join('–') + ' mM' : '—'}</p>
          <p class="muted">来源：${escape(cal.sourceReference)}。该拟合线表示标准品的浓度与响应关系；审核通过后方可用于定量。</p>
          <button type="button" data-approve-cal data-version="${cal.version}" ${cal.approvalStatus === 'draft' ? '' : 'disabled'}>按选定标准审核标曲</button>`
          : '<p class="notice">— 暂无标准曲线。原始色谱仍可查看，浓度暂未确定。</p>'}
        <details data-cal-details><summary>填写标准曲线与审核要求</summary>
          <p class="notice">请明确本实验采用的标曲审核要求。修改标曲后，应重新审核并计算；以下阈值为教学设置。</p>
          <form data-save-cal>
            <input type="hidden" name="baseId" value="${escape(cal?.id ?? '')}"><input type="hidden" name="baseVersion" value="${cal?.version ?? ''}">
            <label>标曲编号<input name="id" required value="${escape(cal?.id ?? 'cal-' + runId)}"></label>
            <div class="grid"><label>分析物编号<input name="analyteId" required value="${escape(cal?.analyteId ?? '')}"></label>
            <label>方法编号<input name="methodId" required value="${escape(cal?.methodId ?? '')}"></label></div>
            <label>数据来源<select name="sourceKind">${(run.dataKind === 'teaching_fixture' ? ['teaching_fixture'] : ['observation','literature','nominal','prediction']).map(kind => `<option value="${kind}" ${kind === cal?.sourceKind ? 'selected' : ''}>${labels[kind as keyof typeof labels]}</option>`).join('')}</select></label>
            <label>来源依据<input name="sourceReference" required value="${escape(cal?.sourceReference ?? '')}"></label>
            <label>峰面积单位<select name="peakAreaUnit">${['mAU*min','AU*min','counts*min','mAU*s','AU*s','counts*s'].map(unit => `<option ${unit === cal?.peakAreaUnit ? 'selected' : ''}>${unit}</option>`).join('')}</select></label>
            <label>标准曲线数据（浓度与峰面积）<textarea name="points" rows="5" spellcheck="false" required>${escape(JSON.stringify(cal?.points ?? [], null, 2))}</textarea></label>
            <label>审核方案名称<input name="policyId" required value="${escape(policy.id)}"></label>
            <div class="grid">${[
              ['policyVersion','审核方案修订号',policy.version], ['minPoints','最少点数',policy.minPoints],
              ['minDistinctLevels','最少不同浓度水平',policy.minDistinctLevels], ['minRSquared','R²最低值',policy.minRSquared],
              ['minSlope','最小正斜率',policy.minSlope], ['minNormalizedXVariance','最小归一化浓度方差',policy.minNormalizedXVariance],
            ].map(([name,label,value]) => `<label>${label}<input name="${name}" type="number" step="any" value="${value}" required></label>`).join('')}</div>
            <button type="submit">拟合并保存，随后审核</button>
          </form>
        </details>
      </section>
      <section aria-label="浓度结果">
        <h2>③ 浓度结果与定量条件</h2>
        <p>信号显示：${capabilities.canShowSignal ? '可显示导入点' : '— 无原始点'}；峰面积：${capabilities.canShowPeakArea ? '已提供' : '— 缺失'}</p>
        <p>进样液定量：${capabilities.canQuantifyInjection ? '依据检查通过' : '条件未满足'}；原反应回算：${capabilities.canBackCalculateReaction ? '依据检查通过' : '条件未满足'}；收率/纯度：未计算</p>
        <button type="button" data-calculate-analysis ${raw && peak ? '' : 'disabled'}>计算/重新计算当前结果</button>
        ${result ? `<p><strong>${result.status === 'stale' ? '⚠ 待重新计算，暂不能引用' : '已保存基于当前依据的计算结果'}</strong> · ${labels[result.injectionResult.kind]}</p>
          <dl class="metrics"><dt>进样液浓度</dt><dd>${scientific(result.injectionResult)}</dd><dt>原反应浓度</dt><dd>${scientific(result.reactionResult)}</dd></dl>
          <p class="muted">原始信号 v${result.signalVersion}；标曲 v${result.calibrationVersion ?? '—'}；方案 v${result.planVersion}</p>
          <button type="button" data-check-report>核对进样液结果的报告引用条件</button>`
          : '<p class="notice">进样液浓度：—；原反应浓度：—。请先补齐计算依据。</p>'}
        <ul class="issues">${(result?.status === 'stale' ? result.capabilities.blockers : capabilities.blockers).map(i => `<li>
          ${i.severity === 'warning' ? '⚠' : '⛔'} ${escape(issueText(i))}
          <button type="button" data-fix="${escape(i.suggestedActionId ?? 'analysis.record_gap')}">补充 / 查看依据</button>
          <button type="button" data-gap-description="${escape(issueText(i))}">记录尚缺的课程资料</button>
        </li>`).join('')}</ul>
        <details><summary>历史计算与依据</summary><ul>${snapshot.analysisResults.filter(r => r.runId === runId).map(r =>
          `<li>${escape(r.id)} · ${stateLabel(r.status)} · ${stateLabel(r.dataChannel)} · 标曲v${r.calibrationVersion ?? '—'}
            ${r.priorValuesMm ? ' · 更新依据前的进样液结果：' + number(r.priorValuesMm.injection) + ' mM（历史记录）' : ''}</li>`).join('') || '<li>— 无历史计算</li>'}</ul></details>
      </section>
      <details data-gap-details><summary>记录待补充资料</summary><form data-gap-form>
        <label>资料类别<select name="category">${['signal','calibration','processing','method','yield'].map(k => `<option value="${k}" ${k === gapCategory ? 'selected' : ''}>${({signal:'原始信号',calibration:'标曲',processing:'前处理',method:'方法',yield:'收率依据'})[k]}</option>`).join('')}</select></label>
        <label>缺失资料与说明<textarea name="description" required rows="3">${escape(gapDescription)}</textarea></label><button type="submit">保存待补充资料说明</button></form>
        <ul>${snapshot.analysisEvidenceGaps.filter(g => g.runId === runId).map(g => `<li>${escape(g.description)} · ${stateLabel(g.sourceKind)} · ${g.status === 'open' ? '待补充' : '已核对'}</li>`).join('')}</ul>
      </details>
      ${run.dataKind === 'teaching_fixture' ? `<div class="notice"><strong>教学计算示例</strong><p>教学示例：A=1000C+50，峰面积1300对应1.25 mM。示例仅供计算练习，不属于学生实测数据。</p>
        <button type="button" data-teach-cal>保存教学标曲点</button><button type="button" data-teach-area ${s.sampleId ? '' : 'disabled'}>导入教学峰面积1300（仅峰面积）</button></div>`
        : '<p class="muted">教学计算示例请在“加样与稀释练习”或标明模拟试剂的步骤练习中使用。</p>'}
      <div role="status" aria-live="polite">${messages.map(i => `<p>${i.severity === 'block' ? '⛔' : '⚠'} ${escape(issueText(i))}</p>`).join('')}</div>
    `
  }
  function reveal(selector: string): void {
    const details = host.querySelector<HTMLDetailsElement>(selector)
    if (details) { details.open = true; details.scrollIntoView({ block: 'nearest' }); details.querySelector<HTMLElement>('textarea,input,select')?.focus() }
  }
  host.addEventListener('input', event => {
    if (event.target instanceof HTMLTextAreaElement && event.target.hasAttribute('data-raw-buffer')) buffers.set(contextKey(),event.target.value)
  }, { signal: abort.signal })
  host.addEventListener('change', event => {
    const input = event.target
    if (!(input instanceof HTMLSelectElement)) return
    const s = selection()
    if (input.hasAttribute('data-analysis-signal')) { s.signalId = input.value; s.peakId = '' }
    else if (input.hasAttribute('data-analysis-peak')) s.peakId = input.value
    else if (input.hasAttribute('data-analysis-cal')) s.calibrationId = input.value
    else if (input.hasAttribute('data-analysis-sample')) s.sampleId = input.value
    else return
    signature = ''; render()
  }, { signal: abort.signal })
  host.addEventListener('click', event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null
    if (!button || button.disabled) return
    const s = selection()
    const snapshot = state()
    if (button.hasAttribute('data-highlight-analysis')) sceneAdapter.highlightObject('HPLC_machine')
    if (button.hasAttribute('data-blank-raw')) {
      buffers.delete(contextKey()); signature = ''; render(); reveal('[data-raw-form-details]')
    }
    if (button.hasAttribute('data-approve-cal')) send('calibration.approve', { calibrationId: s.calibrationId, expectedVersion: Number(button.dataset.version) })
    if (button.hasAttribute('data-calculate-analysis')) send('analysis.calculate', { signalId: s.signalId, peakId: s.peakId, calibrationId: s.calibrationId || null })
    if (button.hasAttribute('data-check-report')) {
      const result = snapshot.analysisResults.filter(r => r.runId === runId && r.signalId === s.signalId &&
        r.peakId === s.peakId && r.calibrationId === (s.calibrationId || null)).at(-1)
      messages = result ? validateAnalysisForReport(snapshot,result) : [{ ruleId: 'report.result_missing', severity: 'block', message: '请先计算当前结果。' }]
      if (!messages.length) messages = [{ ruleId: 'report.injection_only', severity: 'info', message: '当前进样液结果可引用；这不自动授予原反应回算、收率或纯度资格。' }]
      signature = ''; render()
    }
    if (button.dataset.fix) {
      const action = button.dataset.fix
      if (action === 'analysis.review_processing') options.onShowSample(latestSignal(snapshot,s.signalId)?.sampleId ?? s.sampleId)
      else if (action === 'calibration.configure') reveal('[data-cal-details]')
      else if (action === 'analysis.import_signal') reveal('[data-raw-form-details]')
      else if (action === 'analysis.recalculate') host.querySelector<HTMLButtonElement>('[data-calculate-analysis]')?.focus()
      else reveal('[data-gap-details]')
    }
    if (button.dataset.gapDescription) {
      gapDescription = button.dataset.gapDescription
      gapCategory = gapDescription.includes('标曲') ? 'calibration' : gapDescription.includes('处理') ? 'processing' : gapDescription.includes('收率') ? 'yield' : 'signal'
      signature = ''; render(); reveal('[data-gap-details]')
    }
    if (button.hasAttribute('data-teach-cal')) {
      const id = 'teaching-cal-' + runId
      const old = latestCalibration(snapshot,id)
      if (send('calibration.save', { expectedVersion: old?.version ?? null, document: {
        id, analyteId: 'teaching-analyte', methodId: 'teaching-method', points: [0,0.5,1,1.5,2].map(c => ({ concentrationMm: c, peakArea: 1000*c+50 })),
        sourceKind: 'teaching_fixture', sourceReference: '显式教学算术测试 A=1000C+50，非论文条件',
        peakAreaUnit: 'mAU*min', concentrationUnit: 'mM', policy: createCalibrationPolicy(),
      } })) { s.calibrationId = id; signature = ''; render() }
    }
    if (button.hasAttribute('data-teach-area')) {
      const id = 'teaching-area-' + s.sampleId
      const old = latestSignal(snapshot,id)
      if (send('analysis.importSignal', { expectedVersion: old?.version ?? null, document: {
        schemaVersion: 1, id, sampleId: s.sampleId, methodId: 'teaching-method', sourceKind: 'teaching_fixture',
        sourceReference: '显式教学峰面积1300；没有原始色谱，不生成曲线',
        timeUnit: 'min', signalUnit: 'mAU', peakAreaUnit: 'mAU*min', maxContinuousGap: null, segments: [],
        peaks: [{ id: 'teaching-peak', analyteId: 'teaching-analyte', retentionTime: null,
          startTime: null, endTime: null, peakArea: 1300, integrationSource: 'manual_import', integrationEvidenceRef: '仅为给定算术测试值1300' }],
      } })) { s.signalId = id; s.peakId = 'teaching-peak'; signature = ''; render() }
    }
  }, { signal: abort.signal })
  host.addEventListener('submit', event => {
    event.preventDefault()
    const form = event.target
    if (!(form instanceof HTMLFormElement)) return
    const data = new FormData(form)
    const s = selection()
    try {
      if (form.hasAttribute('data-import-raw')) {
        const document: unknown = JSON.parse(String(data.get('document')))
        const id = document !== null && typeof document === 'object' && 'id' in document ? String(document.id) : ''
        const expected = latestSignal(state(),id)?.version ?? null
        if (send('analysis.importSignal',{ document, expectedVersion: expected })) { s.signalId = id; signature = ''; render() }
      }
      if (form.hasAttribute('data-save-cal')) {
        const id = String(data.get('id'))
        const document = { id, analyteId: String(data.get('analyteId')), methodId: String(data.get('methodId')),
          sourceKind: String(data.get('sourceKind')), sourceReference: String(data.get('sourceReference')),
          peakAreaUnit: String(data.get('peakAreaUnit')), concentrationUnit: 'mM', points: JSON.parse(String(data.get('points'))),
          policy: { id: String(data.get('policyId')), version: Number(data.get('policyVersion')),
            minPoints: Number(data.get('minPoints')), minDistinctLevels: Number(data.get('minDistinctLevels')),
            minRSquared: Number(data.get('minRSquared')), minSlope: Number(data.get('minSlope')),
            minNormalizedXVariance: Number(data.get('minNormalizedXVariance')) } }
        const expected = data.get('baseId') === id && data.get('baseVersion') !== '' ? Number(data.get('baseVersion')) : null
        if (send('calibration.save',{ document, expectedVersion: expected })) { s.calibrationId = id; signature = ''; render() }
      }
      if (form.hasAttribute('data-gap-form')) send('analysis.gap', { sampleId: s.sampleId || null,
        category: String(data.get('category')), description: String(data.get('description')) })
    } catch (error) { localError(error instanceof Error ? error.message : 'JSON结构无效。') }
  }, { signal: abort.signal })
  const unsubscribe = store.subscribe(render)
  return {
    setContext(nextRunId, nextGroupId = '') { if (runId !== nextRunId || groupId !== nextGroupId) { signature = ''; messages = [] }; runId = nextRunId; groupId = nextGroupId; render() },
    dispose() { abort.abort(); unsubscribe(); host.replaceChildren() },
  }
}
