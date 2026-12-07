import type { DeepReadonly, LabSnapshot, RawChromatogramRecord, SampleRecord, WorkbenchContext } from '../lab/types.ts'
import { sampleProtocol, validateSampleForAnalysis } from '../lab/samples.ts'
import { buildSignalSegments } from '../lab/analysis.ts'
import { stateLabel, issueText } from './language.ts'

export const escapeHtml = (value: unknown): string => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)
export function sampleName(snapshot: DeepReadonly<LabSnapshot>, id: string): string {
  return '样品 ' + String(snapshot.samples.findIndex(s => s.id === id) + 1).padStart(2, '0')
}
export function renderSampleReview(snapshot: DeepReadonly<LabSnapshot>, context: WorkbenchContext, sampleId: string | null): string {
  const state = structuredClone(snapshot) as LabSnapshot
  const samples = state.samples.filter(s => s.runId === context.runId && s.groupId === context.groupId && s.collectedAtMs !== null)
  const sample = samples.find(s => s.id === sampleId) ?? samples.at(-1)
  let html = '<h2>样品与处理</h2>' + (samples.length ? '<div class="choice-row">' + samples.map(s =>
    '<button data-select-sample="' + escapeHtml(s.id) + '" aria-pressed="' + (s.id === sample?.id) + '">' + sampleName(state, s.id) + '</button>').join('') + '</div>' : '<p>本组尚未取样。请点击反应管，选择取样档位。</p>')
  if (!sample) return html
  const protocol = sampleProtocol(sample)
  const ledger = state.sampleLedgers.find(l => l.id === sample.ledgerId)
  const qualification = validateSampleForAnalysis(sample, ledger, state.sampleProcessingSteps)
  const action = (id: string, label: string, enabled = true) => '<button data-sample-action="' + id + '" data-sample-id="' + escapeHtml(sample.id) + '" ' + (enabled ? '' : 'disabled') + '>' + label + '</button>'
  html += '<article class="review-card"><h3>' + sampleName(state, sample.id) + '</h3><p>状态：' + stateLabel(sample.status) + '</p>' +
    (sample.parentSampleId ? '<p>分样来源：' + sampleName(state, sample.parentSampleId) + '</p>' : '<p>来源：当前组反应管</p>') +
    (sample.quenchStartedAtMs === null ? '<p>取样后尚未终止。</p>' : '<p>已记录独立终止处理。</p>')
  if (sample.status === 'collected') {
    if (protocol.quenchProtocolId === 'r2_heat') html += action('heat', '开始加热终止（100°C）')
    else if (protocol.quenchProtocolId === 'r1_standard_methanol') html += action('methanol', '按标准步骤加入甲醇终止')
    else html += '<p>此取样方案的终止依据尚未提供，请联系教师补充。</p>'
  }
  if (sample.status === 'quenching') {
    const ready = sample.quenchTimer?.durationMs !== null && !!sample.quenchTimer &&
      sample.processingClock.elapsedMs - sample.quenchTimer.startedAtElapsedMs >= sample.quenchTimer.durationMs
    html += '<p>样品处理独立计时，主反应继续运行。计时完成不代表已测得温度曲线。</p>' +
      action('speed', '处理计时 120×') + action(sample.processingClock.status === 'paused' ? 'resume' : 'pause', sample.processingClock.status === 'paused' ? '继续处理计时' : '暂停处理计时') +
      action('complete', ready ? '确认终止完成' : '等待处理时间达到要求', ready)
  }
  const records = sample.processingStepIds.map(id => state.sampleProcessingSteps.find(p => p.id === id)).filter(Boolean)
  const next = protocol.requiredSteps[records.length]
  const steps: Record<string, string> = { extraction: '提取', freeze_dry: '冻干', methanol_reconstitution: '甲醇复溶', filter_0_45um: '0.45 μm过滤', custom_processing: '前处理' }
  if (records.length) html += '<ol>' + records.map(p => '<li>' + steps[p!.type] + '：已记录</li>').join('') + '</ol>'
  if (sample.quenchCompletedAtMs !== null && next) html += action('process-' + next, '记录' + steps[next] + '步骤') + '<p>未提供的回收、体积与处理参数保持待确认；保存流程不代表定量依据完整。</p>'
  if (qualification.flowReady && sample.location !== 'hplc') html += action(sample.status === 'ready_for_analysis' ? 'handoff' : 'ready', sample.status === 'ready_for_analysis' ? '按编号交接至HPLC' : '核对样品流程')
  if (sample.location === 'hplc') html += '<p>已按样品编号交接至HPLC；分析信号需另行提供。</p>'
  if (!qualification.quantitativeEligible) html += '<details><summary>查看尚待补充的实验依据</summary><ul>' + qualification.issues.map(i => '<li>' + escapeHtml(issueText(i)) + '</li>').join('') + '</ul></details>'
  return html + '</article>'
}
function signalSvg(snapshot: DeepReadonly<LabSnapshot>, sample: DeepReadonly<SampleRecord>): string {
  const raw = snapshot.rawChromatograms.filter(r => r.sampleId === sample.id).at(-1)
  if (!raw) return '<p>尚无原始信号，等待仪器数据。</p>'
  const segments = buildSignalSegments(structuredClone(raw) as RawChromatogramRecord)
  const points = segments.flat()
  if (!points.length) return '<p>已导入记录不含可显示的信号点。</p>'
  const minX = Math.min(...points.map(p => p.retentionTime))
  const maxX = Math.max(...points.map(p => p.retentionTime))
  const minY = Math.min(...points.map(p => p.signal))
  const maxY = Math.max(...points.map(p => p.signal))
  const xScale = Math.max(Math.abs(minX), Math.abs(maxX), 1)
  const yScale = Math.max(Math.abs(minY), Math.abs(maxY), 1)
  let xlo = minX / xScale
  let xhi = maxX / xScale
  let ylo = minY / yScale
  let yhi = maxY / yScale
  if (xlo === xhi) {
    xlo -= 0.5
    xhi += 0.5
  }
  if (ylo === yhi) {
    ylo -= 0.5
    yhi += 0.5
  }
  const x = (value: number) => 30 + (value / xScale - xlo) / (xhi - xlo) * 440
  const y = (value: number) => 170 - (value / yScale - ylo) / (yhi - ylo) * 140
  const lines: string[] = []
  for (const segment of segments) {
    if (segment.length > 1) {
      const path = segment.map(point => x(point.retentionTime) + ',' + y(point.signal)).join(' ')
      lines.push('<polyline fill="none" stroke="#357b70" stroke-width="1.5" points="' + path + '"/>')
    }
  }
  let sourceKindLabel = '参考资料'
  if (raw.sourceKind === 'teaching_fixture') sourceKindLabel = '模拟数据'
  else if (raw.sourceKind === 'observation') sourceKindLabel = '实测记录'
  return '<figure><figcaption>已导入原始信号 · ' + sourceKindLabel +
    '</figcaption><svg viewBox="0 0 500 200" role="img" aria-label="当前样品已导入的原始色谱"><path d="M30 20V170H470" fill="none" stroke="#aebeba"/>' + lines.join('') +
    '<text x="260" y="194" text-anchor="middle" font-size="11">保留时间（' + escapeHtml(raw.timeUnit) + '）</text></svg></figure>'
}
// 文献结果示意：img 先留空，填入图件路径即显示；图件已就位 public/reference-figures/。
function referenceFor(routeMode: string): { img: string | null; caption: string; points: string[] } {
  if (routeMode === 'R2_hydrolysis') return {
    img: null, // 待补图：/reference-figures/r2-zhang-fig4-hplc.png（Zhang 2015 Fig.4）
    caption: '文献结果示意 · 芦丁水解路线（Zhang 2015）',
    points: ['此处将展示原文进程 HPLC 图：随反应进行芦丁峰下降、异槲皮苷峰增强。', '原文报告 60min 约 91%、240min 约 99%（摩尔转化，不是纯度）。'],
  }
  if (routeMode.startsWith('R3_')) return {
    img: null, // 待补图：/reference-figures/r3-niu-fig6-fermentation.png（Niu 2024 Fig.6）
    caption: '文献结果示意 · 全细胞转化路线（Niu 2024）',
    points: ['此处将展示 84h 补料发酵进程图。', '原文 84h：仅葡萄糖 25.7 g/L；葡萄糖＋果糖 35.6 g/L（yield 77.2%）。'],
  }
  return {
    img: null, // 待补图：/reference-figures/r1-pei-fig3-fed-batch.png（Pei 2019 Fig.3）
    caption: '文献结果示意 · 双酶糖基化路线（Pei 2019）',
    points: ['此处将展示双酶补料进程曲线。', '原文补料体系 16h 终点：3830 mg/L，摩尔转化 94.3%（不是纯度）。'],
  }
}
export function renderAnalysisReview(snapshot: DeepReadonly<LabSnapshot>, context: WorkbenchContext): string {
  const run = snapshot.runs.find(r => r.id === context.runId)
  const reference = referenceFor(run?.routeMode ?? 'R1_standard')
  const samples = snapshot.samples.filter(s => s.runId === context.runId && s.groupId === context.groupId && s.location === 'hplc')
  const head = '<h2>HPLC分析台 · 检测结果（文献示意）</h2><p>本环节不模拟真实仪器；结果以文献资料作示意，不代表本次实验的实测值。</p>' +
    '<figure class="reference-figure" style="border:1px dashed #7892ab;border-radius:8px;padding:14px;background:#f4f8fb">' +
    (reference.img ? '<img src="' + reference.img + '" style="max-width:100%;height:auto" alt="' + escapeHtml(reference.caption) + '">'
      : '<p style="margin:0;color:#567">文献结果图位置（待补充）</p>') +
    '<figcaption><strong>' + escapeHtml(reference.caption) + '</strong>（仅作教学示意，非本次实测）</figcaption></figure>' +
    '<ul>' + reference.points.map(p => '<li>' + escapeHtml(p) + '</li>').join('') + '</ul>'
  if (!samples.length) return head + '<p>当前组尚无已交接样品。请先在反应管取样、完成终止与前处理，再按编号交接至HPLC。</p><button data-record-gap>记录当前分析依据缺项</button>'
  return head + '<p>请按任务计划，为每个样品填写你记录的取样时间（分钟）。</p>' + samples.map(sample => {
    const raw = snapshot.rawChromatograms.filter(r => r.sampleId === sample.id).at(-1)
    const calibration = raw ? snapshot.calibrations.find(c => c.methodId === raw.methodId && c.approvalStatus === 'approved') : null
    const result = snapshot.analysisResults.filter(r => r.sampleId === sample.id).at(-1)
    let noted = ''
    try { noted = localStorage.getItem('lab-sample-time:' + sample.id) ?? '' } catch { noted = '' }
    return '<article class="review-card"><h3>' + sampleName(snapshot, sample.id) + '</h3>' +
      '<label>我记录的取样时间（分钟）<input type="number" min="0" step="any" data-sample-time="' + escapeHtml(sample.id) + '" value="' + escapeHtml(noted) + '"></label>' +
      '<p class="muted">' + (raw ? '已有导入的原始信号记录。' : '尚无原始信号，等待仪器数据。') +
      (calibration ? '已登记校准依据，请进一步核对分析物与适用范围。' : '尚缺已审核的校准依据。') + '</p>' +
      '<details><summary>定量依据核对（教学保留）</summary>' + signalSvg(snapshot, sample) +
      '<p>' + (result?.status === 'stale' ? '已有结果待重新计算，不能直接用于报告。' : '计算与资格详见实验摘要。') + '</p></details></article>'
  }).join('') + '<button data-record-gap>记录当前分析依据缺项</button>'
}
