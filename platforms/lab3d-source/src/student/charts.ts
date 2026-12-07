import { displaySampleId, feedCases } from './routes.ts'
import { niuStrain, peiChoice, peiSource, zhangChoice } from './exploration.ts'
import type { LabRoute, SampleResult } from './types.ts'

export function escapeHtml(value: unknown): string {
 return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]!)
}

export function resultTable(headings: string[], rows: Array<Array<string | number>>): string {
 const esc = escapeHtml
 return '<div class="results-table"><table><thead><tr>'+headings.map(title=>'<th scope="col">'+esc(title)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+esc(value)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}

export function simulatedReport(content: string): string {
 return '<section class="results-block"><h2>结果与文献对照</h2><p class="report-kicker">文献参照 · 教学演练</p><p class="report-origin">以下数值为文献报告、图读估算或明确标注的教学设置。本次未采集原始色谱或积分，不能将这些参考值记为本次实测。</p>'+content+'</section>'
}

export function analysisSource(route: LabRoute, evidence: string[] = []): string {
 const esc = escapeHtml
 return '<details class="report-source"><summary>数据依据</summary><p><a href="https://doi.org/'+esc(route.doi)+'" target="_blank" rel="noopener">'+esc(route.citation)+'</a></p>'+evidence.map(text=>'<p>'+esc(text)+'</p>').join('')+'</details>'
}

function numberLabel(value: number | null | undefined, unit: string): string {
 return value === null || value === undefined ? '待测' : value + unit
}

export function resultFigure(file: string, label: string, caption: string): string {
 const url = new URL(import.meta.env.BASE_URL + 'reference-figures/' + file, window.location.href).href
 return '<figure class="result-figure"><button type="button" data-result-image="'+escapeHtml(url)+'" aria-label="放大'+escapeHtml(label)+'"><img src="'+escapeHtml(url)+'" alt="'+escapeHtml(label)+'"></button><figcaption>'+escapeHtml(caption)+'</figcaption></figure>'
}

export function resultBars(title: string, rows: Array<{ label: string; value: number; display?: string }>, unit: string): string {
 if (!rows.length) return ''
 const max = Math.max(...rows.map(row => row.value), 1e-6)
 return '<figure class="result-bars"><figcaption>'+escapeHtml(title)+'</figcaption><ol>'+rows.map(row=>
  '<li><span>'+escapeHtml(row.label)+'</span><div><i style="width:'+100*row.value/max+'%"></i></div><strong>'+escapeHtml(row.display??row.value+' '+unit)+'</strong></li>').join('')+'</ol></figure>'
}

const zhangPeaks = () => resultFigure('r2-zhang-fig4-hplc.png','芦丁水解各时点色谱','Zhang 图 4 原图 · a 标准品，b 0 分钟，c 30 分钟，d 90 分钟。')
const niuPeaks = () => resultFigure('r3-niu-fig2-lcms.png','标准品与 BSCG 样品的 HPLC 和 LC-MS 信号','Niu 图 2 原图 · 上为色谱对照，下为负离子质谱。')
export function chemistryIdentityChart(mass: string, nmr: string, coupling: string, ion: string, solvent: string): string {
 return '<h3>结构证据</h3>'+resultTable(['项目','信号'],[['核磁 · 糖的异头氢','δ '+nmr+' ppm（'+solvent+'）'+(coupling?'，双峰，J = '+coupling+' Hz':'')],...(mass?[['高分辨质谱 · '+ion,'m/z '+mass]]:[])])+(mass?'<figure class="result-figure"><svg viewBox="0 0 440 112" role="img" aria-label="高分辨质谱特征信号"><path d="M45 14V80H410" fill="none" stroke="#536b62"/><path d="M232 80V30" stroke="#176d5a" stroke-width="2"/><text x="232" y="20" text-anchor="middle">m/z '+escapeHtml(mass)+'</text><text x="225" y="105" text-anchor="middle">质荷比</text></svg><figcaption>按报告峰位绘制。线高为示意。</figcaption></figure>':'')
}

export function renderResults(route: LabRoute, planId?: string): string {
 const rows = route.hplc.results
 const evidence = rows.flatMap(item => item.evidenceLabel ? [item.evidenceLabel] : [])
 if (route.id === 'R1') {
  const option = peiChoice(planId ?? 'dose-120')
  return option ? renderEnzymeBatch(route, [{ id: option.id, name: option.name, result: rows.at(-1) }], option.family) : simulatedReport('')
 }
 if (route.id === 'R2') {
  if(planId==='zhang-peaks')return simulatedReport(zhangPeaks()+'<p>标准品用于识别芦丁、异槲皮苷、槲皮素的峰。比较各时点，观察芦丁信号下降、异槲皮苷信号出现。</p>'+analysisSource(route))
  const study = zhangChoice(planId)
  if (study) {
   const scope = study.family === 'scope', wang = study.family === 'wang-enzyme'
   const label = scope ? '鼠李糖释放比例' : wang ? '异槲皮苷得率' : '相对酶活'
   const value = (study.exact ? '' : '约 ') + study.value + '%'
   const note = scope ? '比较三种底物时，使用同一读数指标。' : wang ? '两项百分数沿用该酶的原研究比较口径。' : '以显色底物测得酶活。'
   return simulatedReport(resultTable(['条件',label,...(wang?['槲皮素得率']:[])],[[study.name,value,...(wang?[(study.exact?'':'约 ')+study.extra+'%']:[])]])+resultBars(label,[{label:study.name,value:study.value,display:value}],'%')+'<p>'+note+'</p>'+analysisSource(route,wang?['Wang 2011 · 图 4。']:[]))
  }
  const values = rows.map(result => [displaySampleId(result.sample), numberLabel(result.productConcentrationMm, ' mM'), numberLabel(result.conversionPercent, '%')])
  if (planId === 'enzyme-blank') values.push(['无酶对照', '待测', '待测'])
  const content=resultTable(['样品','文献异槲皮苷浓度','浓度换算比例'],values)+resultBars('文献定量取样点',[{label:'60 分钟',value:18.25},{label:'240 分钟',value:19.87}],'mM')+zhangPeaks()+'<h3>计算与分析</h3><p>从 60 分钟到 240 分钟，异槲皮苷由 18.25 增至 19.87 mM，按初始芦丁 20 mM 换算，浓度换算比例由 91.25% 升至 99.35%。这一比值不是分离收率，也不是由本次HPLC峰面积算得。上图的 30 和 90 分钟色谱用于对照峰位。</p>'
  return simulatedReport(content + analysisSource(route, evidence))
 }
 if(planId==='niu-peaks')return simulatedReport(niuPeaks()+resultTable(['峰归属','负离子质荷比'],[['槲皮素','301.02'],['异槲皮苷','463.07'],['未知信号','单独记录']])+analysisSource(route))
 const strain = niuStrain(planId)
 if(strain)return simulatedReport(resultTable(['菌株','异槲皮苷','β-葡萄糖苷酶活'],[[strain.name,strain.value+' g/L',strain.extra?strain.extra+' U/mg':'—']])+resultBars('与亲本比较',[{label:'BS221G 对照',value:1.64},...(strain.id==='strain-BS221G'?[]:[{label:strain.name,value:strain.value}])],'g/L')+analysisSource(route,evidence))
 const choice = feedCases.find(item => item.id === planId) ?? feedCases.find(item => item.id === 'feed-8')!
 return simulatedReport(
  resultTable(['投料','异槲皮苷','剩余槲皮素','异槲皮苷摩尔占比'],[[choice.dose+' g/L',choice.concentration+' g/L',choice.residual+' g/L',choice.yield+'%']])+
  resultBars('文献标注48 h的检测参照',[{label:'异槲皮苷',value:choice.concentration},{label:'剩余槲皮素',value:choice.residual}],'g/L')+
  resultFigure('r3-niu-fig5-feed.png','五档槲皮素投料结果','Niu 图 5 原图 · BS400G 摇瓶，48 小时。')+analysisSource(route,evidence))
}

export function renderEnzymeBatch(route: LabRoute, groups: Array<{ id: string; name: string; result?: SampleResult }>, family: string): string {
 const control = family === 'control'
 const heading = control ? '终转化率' : '异槲皮苷浓度'
 const unit = control ? '%' : 'mM'
 const measured=groups.flatMap(group=>{
  const value = control ? group.result?.conversionPercent : group.result?.productConcentrationMm
  const estimated = peiChoice(group.id)?.exact === false
  return typeof value === 'number' ? [{ label: group.name, value, display: (estimated ? '约 ' : '') + value + ' ' + unit }] : []
 })
 const rows = groups.map(group => {
  const result = measured.find(item => item.label === group.name)
  return [group.name, result?.display ?? '待完成', ...(control ? [group.result ? String(peiChoice(group.id)?.extra ?? '—') : '—'] : [])]
 })
 const note=control?'起始 UDP-葡萄糖相同的两组可比较有无再生酶；UDP 方案同时改变了供体种类和用量。':family==='temperature'?'比较各档温度下的产物浓度。35°C 的产物量约为最高档的 88%。':family==='solvent'?'观察增加 DMSO 后产物量先升后降的趋势。':family==='substrate'?'观察加大槲皮素投料后，产物量是否持续增加。':'比较所选档位的产物浓度。'
 const mass='<h3>产物身份核对</h3>'+resultTable(['成分','负离子质荷比'],[['槲皮素','301.0353'],['异槲皮苷','463.0885']])
 return simulatedReport(resultTable(['组别',heading,...(control?['初速（mM/h）']:[])],rows)+resultBars(heading,measured,unit)+'<p>'+note+'</p>'+(measured.length?mass:'')+analysisSource(route,[peiSource(family)]))
}

export function renderExplorationComparison(route: LabRoute, groups: Array<{ id: string; name: string; complete: boolean }>): string {
 const labels=route.id==='R3'?(groups[0].id.startsWith('feed-')?['异槲皮苷 g/L','剩余槲皮素 g/L','摩尔占比']:['异槲皮苷 g/L','β-葡萄糖苷酶活 U/mg']):[groups[0].id.startsWith('scope-')?'鼠李糖释放比例':groups[0].id.startsWith('wang-')?'异槲皮苷得率':'相对酶活',...(groups[0].id.startsWith('wang-')?['槲皮素得率']:[])]
 const points: Array<{ label: string; value: number; display?: string }> = []
 const rows = groups.map(group => {
  if (!group.complete) return [group.name, '待完成', ...labels.slice(1).map(() => '—')]
  const feed = feedCases.find(item => item.id === group.id), strain = niuStrain(group.id), study = zhangChoice(group.id)
  if (feed) { points.push({ label: group.name, value: feed.concentration }); return [group.name, feed.concentration, feed.residual, feed.yield + '%'] }
  if (strain) { points.push({ label: group.name, value: strain.value }); return [group.name, strain.value, strain.extra ?? '—'] }
  if (!study) return [group.name, '—']
  const display = (study.exact ? '' : '约 ') + study.value + '%'
  points.push({ label: group.name, value: study.value, display })
  return [group.name, display, ...(study.extra !== undefined ? [(study.exact ? '' : '约 ') + study.extra + '%'] : [])]
 })
 const chart = resultBars(labels[0], points, route.id === 'R3' ? 'g/L' : '%')
 const feed = groups.every(group => group.id.startsWith('feed-'))
 return simulatedReport(resultTable(['所选组',...labels],rows)+chart+(feed?resultFigure('r3-niu-fig5-feed.png','BS400G 五档投料对比','Niu 图 5 原图 · BS400G 摇瓶，48 小时。'):'')+analysisSource(route))
}
