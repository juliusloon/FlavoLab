import {seedReportReferences, REFERENCE_LABEL} from './reference-answers.js';
import {escapeHTML as e} from './ui.js';
import {scoreRun} from './scoring.js';
import {SECTION_IDS, FINAL_FIELDS} from './notebook-state.js';
import {journeyRoute as journeySession, journeyRouteComplete as journeyDone} from './journey-state.js';
const sourceIds = ['Pei2019', 'Zhang2015', 'Niu2024'];
export const SECTION_TITLES = ['实验目的与内容', '1 实验原理', '2.1 实验路线', '2.2 仪器、材料与反应体系', '2.3 实验设计', '2.4 反应条件与用量', '2.5 实验步骤与检测方法'];
const REPORT_TITLE = '异槲皮苷的酶法合成与生物制造';
const PURPOSE = '理解黄酮糖苷制备中的反应方向、催化体系与产物鉴定方法；比较酶促糖基化、选择性水解和工程菌转化三种路线，完成实验设计、器材操作及数据分析。';
const PRINCIPLE = '异槲皮苷的制备可通过酶促糖基化、选择性水解和工程菌转化等路线开展。不同路线在底物、催化体系和供体供给方式上存在差异，实验中结合分子结构与产物检测结果进行比较。';
const RESULT_NOTE = '本实验的定量分析采用文献报告数据；器材操作记录与文献数据分别说明。尚无本次样品的实测数据。';
const blank = '________________';
const input = (label, path, value, help = '') => `<label class="field"><span>${e(label)}</span><input data-nb="${path}" value="${e(value??'')}" maxlength="2000">${help?`<small>${e(help)}</small>`:''}</label>`;
function check(label, path, value, id) { return `<label class="check-line"><input type="checkbox" data-nb="${path}" value="${id}" ${value?.includes(id)?'checked':''}>${e(label)}</label>`;}
function select(label, path, value, options) { return `<label class="field"><span>${e(label)}</span><select data-nb="${path}"><option value="">请选择</option>${options.map(([id,name])=>`<option value="${id}" ${value===id?'selected':''}>${e(name)}</option>`).join('')}</select></label>`;}
const sourceTitle = s => s.source_path.split('/').at(-1).replace(/\.pdf$/i, '');
const referenceText = (s, i) => `[${i+1}] ${s.label.replace(' · ','. ')}. ${sourceTitle(s)}. DOI: ${s.doi}.`;
function citations(n, id, c) {
 return n.sections[id].sourceIds.map(s => c.sources.findIndex(x => x.source_id === s)).filter(i => i >= 0).map(i => `[${i+1}]`).join('');
}
function conditionFields(route) {
 return [
  ['volume', '反应体积', 'mL'], ['concentration', route === 'R3' ? '槲皮素投料浓度' : '底物浓度', route === 'R3' ? 'g/L' : 'mmol/L'],
  ['temperature', '反应温度', '°C'], ['ph', 'pH', ''], ['duration', '反应或培养时间', 'min'],
  ['ugtActivity', 'UGT 活性浓度', 'mU/mL'], ['susActivity', 'GmSUS 活性浓度', 'mU/mL'], ['enzymeActivity', '水解酶活性浓度', 'mU/mL'],
  ['scale', '实验规模', ''], ['feedSchedule', '补料方案', ''], ['buffer', '缓冲体系', ''], ['dmso', 'DMSO 体积分数', '% v/v'], ['strain', '菌株', '']
 ].filter(([key]) => route === 'R1' ? !['enzymeActivity', 'strain'].includes(key) : route === 'R2' ? !['ugtActivity', 'susActivity', 'strain'].includes(key) : !['ugtActivity', 'susActivity', 'enzymeActivity', 'buffer', 'dmso'].includes(key));
}

function conditionOptions(route, c, key, value = '') {
 if(!['scale', 'feedSchedule', 'buffer'].includes(key)) return null;
 const scaleNames = {standard_100uL: '标准反应体系', fed_batch_1mL: '补料反应体系', rutin_10mL: '芦丁转化体系', shake_flask: '摇瓶', fed_batch_glucose: '葡萄糖补料发酵', fed_batch_glucose_fructose: '葡萄糖与果糖补料发酵'};
 const options = new Map();
 for(const record of c.data_query.records.filter(r => r.route === route)) {
  const v = record.condition_group?.[key];
  if(!v || options.has(v)) continue;
  options.set(v, key === 'scale' ? scaleNames[v] || v : key === 'buffer' && v === 'phosphate_50mM' ? '50 mmol/L 磷酸盐缓冲液' : v === 'none' ? '不补料' : record.title + '中的补料方案');
 }
 if(value && !options.has(value)) options.set(value, value);
 return [...options];
}
const CONTROL_OPTIONS = [['negative', '阴性对照'], ['blank', '空白对照'], ['both', '阴性与空白对照']];
const STRUCTURE_OPTIONS = [['add-3-o-glucose', '引入葡萄糖基'], ['remove-terminal-rhamnose', '去除末端鼠李糖基'], ['other', '其他变化']];
const SITE_OPTIONS = [['3-o-beta', '3-O-β-D-葡萄糖苷'], ['4-o', '4′-O葡萄糖苷'], ['unknown', '尚不能确定']];

// 同一份文档在屏幕上渲染可编辑填空，打印时输出纯文本。
function reportDocument(run, c, {print = false} = {}) {
 if(!print) seedReportReferences(run.notebook, run.route);
 const n = run.notebook, p = n.plan, info = n.reportInfo || {};
 const line = (label, path, value, {type = 'text', placeholder = '', max = 2000} = {}) => print ? `<span class="report-filled-line">${e(value||blank)}</span>`:`<input aria-label="${e(label)}" data-nb="${path}" type="${type}" value="${e(value??'')}" maxlength="${max}" placeholder="${e(placeholder)}">`;
 const answer = (label, path, value, prompt = '') => print ? `<div class="report-answer-text ${value?'':'is-blank'}">${e(value||'')}</div>`:`<label class="report-answer"><small>${e(REFERENCE_LABEL)}</small><span class="report-sr-only">${e(label)}</span><textarea data-nb="${path}" rows="3" maxlength="${path.startsWith('plan.')?2000:path.startsWith('calculation.')?1000:8000}" placeholder="${e(prompt)}">${e(value||'')}</textarea></label>`;
 const choice = (label, path, value, options) => print ? `<span>${e(options.find(([id])=>id===value)?.[1]||value||blank)}</span>`:`<select aria-label="${e(label)}" data-nb="${path}"><option value="">请选择</option>${options.map(([id,name])=>`<option value="${e(id)}" ${value===id?'selected':''}>${e(name)}</option>`).join('')}</select>`;
 const section = (id, index, body) => `<section class="nb-section" id="nb-${id}"><${index<2?'h2':'h3'}>${SECTION_TITLES[index]}</${index<2?'h2':'h3'}>${body}</section>`;
 const routeName = c.routes.find(r => r.id === run.route)?.name;
 return `<div class="nb-report-paper">
 <header class="report-title"><div class="report-running-head"><span>黄酮糖苷虚拟仿真实验</span><span>实验报告</span></div><h1>${REPORT_TITLE}</h1><div class="report-author">${[['name','姓名'],['studentId','学号'],['date','实验日期']].map(([key,label])=>`<label><span>${label}</span>${line(label,`reportInfo.${key}`,info[key],{max:120})}</label>`).join('')}</div></header>
 ${section('purpose',0,`<p>${PURPOSE}</p>${answer('实验目的与内容','sections.purpose',n.sections.purpose.text,'补充本实验拟解决的具体问题与目标。')}`)}
 ${section('principle',1,`<p>${PRINCIPLE}</p><p class="report-inline-fields"><label>主要结构变化：${choice('主要结构变化','checks.structureChange',n.checks.structureChange,STRUCTURE_OPTIONS)}</label><label>目标糖苷连接：${choice('目标糖苷连接','checks.structureSite',n.checks.structureSite,SITE_OPTIONS)}</label></p>${answer('实验原理','sections.principle',n.sections.principle.text,'说明底物、产物、催化组分与糖供体之间的关系。')}`)}
 <h2 class="report-major-heading" id="nb-scheme">2 实验方案</h2>
 ${section('comparison',2,`<p>围绕目标产物，比较三种制备路线的反应方向、原料要求与实施条件。本实验选择：<strong>${e(routeName||blank)}</strong>。</p>${answer('路线选择依据','sections.comparison',n.sections.comparison.text,'阐述路线选择的理由，并比较另外两种路线的适用条件。')}`)}
 ${section('reactionSystem',3,`<p>本实验所用仪器、材料及反应体系如下。${citations(n,'reactionSystem',c)}</p>${answer('仪器、材料与反应体系','sections.reactionSystem',n.sections.reactionSystem.text,'仪器：\n材料与试剂：\n反应体系及各组分的作用：')}<p class="report-inline-fields"><label>实验组：${line('实验组编号','plan.conditionGroupId',p.conditionGroupId)}</label></p>`)}
 ${section('questions',4,`<p>${e(c.notebook.route_inquiry[run.route]?.question||'比较所选路线中的关键变量，提出可由实验检验的问题与假设。')}</p>${answer('实验问题与假设','sections.questions',n.sections.questions.text,'提出假设，说明预期变化及其理由。')}<table class="report-table"><caption>表 1　实验设计</caption><tbody>${[['groupId','比较组'],['variable','自变量'],['metric','响应指标与单位'],['criterion','判断依据']].map(([key,label])=>`<tr><th scope="row">${label}</th><td>${line(label,`inquiry.${key}`,n.inquiry[key])}</td></tr>`).join('')}</tbody></table>`)}
 ${section('conditions',5,`<p>反应条件与组分用量见表 2，投料量根据底物浓度与反应体积计算。${citations(n,'conditions',c)}</p><table class="report-table"><caption>表 2　反应条件与用量</caption><thead><tr><th scope="col">项目</th><th scope="col">数值或说明</th></tr></thead><tbody>${conditionFields(run.route).map(([key,label,unit])=>`<tr><th scope="row">${e(label)}${unit?` / ${e(unit)}`:''}</th><td>${conditionOptions(run.route,c,key,p[key])?choice(label,`plan.${key}`,p[key],conditionOptions(run.route,c,key,p[key])):line(label,`plan.${key}`,p[key])}</td></tr>`).join('')}</tbody></table>${answer('条件选择依据','sections.conditions',n.sections.conditions.text,'说明条件的选择依据；未报告的条件注明未知，不以零代替。')}<p class="report-inline-fields"><label>投料量计算：${choice('投料量计算','calculation.mode',n.calculation.mode,[['amount','按浓度与体积计算'],['uncomputable','条件不足，无法计算']])}</label><label>结果：${line('投料量计算结果','calculation.value',n.calculation.value)}</label><label>单位：${line('计算单位','calculation.unit',n.calculation.unit)}</label></p>${answer('计算过程','calculation.gap',n.calculation.gap,'写出公式、代入数值和单位；无法计算时说明缺失条件。')}`)}
 ${section('procedure',6,`<p>实验包括体系配制、反应或培养、取样与前处理、产物检测四个环节。</p>${answer('实验步骤与检测方法','sections.procedure',n.sections.procedure.text,'1.\n2.\n3.')}<p class="report-inline-fields"><label>取样时点 / min：${line('取样时点','plan.samples',p.samples,{placeholder:'以逗号分隔'})}</label><label>对照设置：${choice('对照设置','plan.control',p.control,CONTROL_OPTIONS)}</label></p>${answer('对照设置与实施要点','plan.hypothesis',p.hypothesis,'说明对照组的作用及需要保持一致的操作条件。')}`)}
 <section class="report-results" id="nb-results"><h2>3 实验结果与处理分析</h2><p>${RESULT_NOTE}</p>${n.analysis.entries.length?n.analysis.entries.map((x,i)=>`<section class="report-result"><h3>3.${i+1} ${e(x.sourceId?c.sources.find(s=>s.source_id===x.sourceId)?.label||'数据分析':'数据分析')}</h3><p class="report-student-text">${e(x.extraction)}</p>${x.calculationReceipt?`<p class="report-equation">${e(calculationText(x.calculationReceipt))}</p>`:''}<p class="report-student-text">${e(x.interpretation)}</p></section>`).join(''):`<div class="report-results-blank">${print?'':'数据与图表：'}<div class="report-answer-text is-blank"></div>${print?'':'计算与分析：'}<div class="report-answer-text is-blank"></div></div>`}</section>
 <section class="report-discussion" id="nb-final"><h2>4 讨论与结论</h2><h3>4.1 实验结果与初始假设</h3>${answer('实验结果与初始假设','inquiryResponse.text',n.inquiryResponse,'根据分析结果回应最初的问题，判断假设是否得到支持。')}${FINAL_FIELDS.map((key,i)=>`<h3>4.${i+2} ${['三种制备路线的比较','机制解释与误差分析','实验改进','实验结论','实验心得'][i]}</h3>${answer(['三种路线比较','机制与误差分析','实验改进','实验结论','实验心得'][i],`final.${key}`,n.final[key],[ '在相同指标口径下比较三种路线的特点与适用范围。','讨论结果的可能原因、误差来源及现有数据的局限。','提出可检验的改进方案，写明变量、对照与评价指标。','概括主要结论，说明结论成立的条件与范围。','总结本次实验中的认识、问题与后续思考。'][i])}`).join('')}</section>
 <section class="report-references" id="nb-references"><h2>参考文献</h2><ol>${c.sources.map((s,i)=>`<li>${e(referenceText(s,i))}</li>`).join('')}</ol></section>
 </div>`;
}
function calculationText(r){return `公式：${r.expression}\n代入：${r.substituted}\n结果：${r.result===null?'无法计算':r.result+' '+r.unit}。${r.note||''}`;}
function preparationSettings(run, c) {
 const n = run.notebook, k = n.checks;
 return `<details class="nb-settings" id="nb-settings"><summary>实验设置</summary><div class="nb-settings-body"><h2>实验路线</h2><div class="actions">${c.routes.map(r=>`<button class="button secondary" data-choose-route="${r.id}" aria-pressed="${run.route===r.id}">${e(r.name)}</button>`).join('')}</div><div class="nb-grid">${['comparison','reactionSystem','conditions'].map((id,i)=>`<fieldset><legend>${['路线比较参照文献','反应体系参照文献','反应条件参照文献'][i]}</legend>${c.sources.map((s,j)=>check(`[${j+1}] ${s.label}`,`sources.${id}`,n.sections[id].sourceIds,s.source_id)).join('')}</fieldset>`).join('')}</div><div class="nb-grid">${input('方法、图表定位及原文差异','plan.sourceLocator',n.plan.sourceLocator)}${input('原单位与换算依据','plan.originalUnits',n.plan.originalUnits)}</div><label class="field"><span>参照实验组</span><select data-nb="plan.conditionGroupId"><option value="">选择文献实验组，或在正文填写自拟组别</option>${c.notebook.condition_groups.filter(g=>g.route===run.route).map(g=>`<option value="${e(g.id)}" ${n.plan.conditionGroupId===g.id?'selected':''}>${e(g.label)}</option>`).join('')}</select></label><p>条件表可选择文献中的实验规模、补料方案与缓冲体系；未知数值填写 unknown。${run.route==='R3'?'时间统一填写 min；48 h = 2880 min，需保留原文时间起点。':''}</p>
 <details><summary>自拟条件</summary><div class="nb-grid">${[['scale','实验规模'],['feedSchedule','补料方案'],['buffer','缓冲体系']].map(([key,label])=>input(label,`plan.${key}`,n.plan[key])).join('')}</div></details><h2>预习自查</h2><div class="nb-grid"><fieldset><legend>实验目标</legend><label class="check-line"><input type="checkbox" data-nb="checks.purposeProduct" value="isoquercitrin" ${k.purposeProduct==='isoquercitrin'?'checked':''}>已核对异槲皮苷目标结构</label>${check('已说明产物鉴定方法','checks.purposeEvidence',k.purposeEvidence,'identity')}${check('已说明制备过程与条件','checks.purposeEvidence',k.purposeEvidence,'process')}</fieldset><fieldset><legend>已比较的路线与文献</legend>${c.routes.map(r=>check(r.name,'checks.comparisonRoutes',k.comparisonRoutes,r.id)).join('')}${c.sources.map((s,i)=>check(`[${i+1}] ${s.label}`,'checks.comparisonSources',k.comparisonSources,s.source_id)).join('')}</fieldset><fieldset><legend>操作前核对</legend>${[['route','反应体系'],['conditions','反应条件'],['controls','对照与取样']].map(([key,label])=>check(label,'checks.reviewChecklist',k.reviewChecklist,key)).join('')}${select('核对结果','checks.reviewOutcome',k.reviewOutcome,[['confirmed','核对一致'],['corrected','已修订']])}</fieldset></div><p>以上选项由本人核对后填写，不代替实验报告正文。</p></div></details>`;
}
function reportReview(run) {
 const n = run.notebook, score = scoreRun(run);
 if(!n.finalSubmission) return '';
 return `<div class="nb-review"><p class="nb-final-status">${score.status==='graded'?`最终总分：${score.earned} / 100`:'待评分：智能评价或人工终评尚未完成'}</p><div class="actions"><button class="button secondary" data-action="nb-grade">请求终稿智能评价 / 重试</button><button class="text-button" data-action="nb-grade-cancel">取消智能评价</button><button class="text-button" data-action="nb-review-export">导出离线评阅包</button></div><details id="nb-manual-review"><summary>录入人工终评（本地记录）</summary><p>录入人身份未经认证；此处仅保存本地自述评分记录，不代表正式成绩。</p><form id="nb-manual"><label class="field"><span>录入人自述</span><input name="reviewer" required maxlength="200"></label><div class="nb-grid">${['21','22','23'].map(id=>`<label class="field"><span>${{'21':'三路线比较','22':'机制与局限','23':'改进设计'}[id]} / 4</span><input name="${id}" type="number" min="0" max="4" step="0.25" required></label>`).join('')}</div><fieldset><legend>综合报告</legend><div class="nb-grid">${[['conclusion','综合结论',6],['format','规范',2],['reflection','反思',1],['engineering','工程视野',1]].map(([key,label,max])=>`<label class="field"><span>${label} / ${max}</span><input name="24-${key}" type="number" min="0" max="${max}" step="0.25" required></label>`).join('')}</div></fieldset><label class="field"><span>逐项评价依据</span><textarea name="rationale" required maxlength="4000"></textarea></label><button class="button secondary" type="submit">关联当前终稿并保存终评</button></form></details></div>`;
}
function receiptText(receipt) {
 if(!receipt) return '';
 return `公式：${receipt.expression}；代入：${receipt.substituted}；结果：${receipt.result===null?'不可计算':receipt.result+' '+receipt.unit}。${receipt.note}\n来源：${receipt.source_id} · ${receipt.locator} · SHA ${receipt.source_sha256}。文献派生计算，非本次观测。`;
}
function reportTools() { return `<div class="nb-toc-header"><h2>报告目录</h2><div class="nb-toc-tools"><button class="text-button" data-action="nb-export-report">导出报告</button><button class="text-button" data-action="nb-print">打印 / 另存 PDF</button></div></div>`;}
function reportContents() {
 const entries = [['purpose', SECTION_TITLES[0]], ['principle', SECTION_TITLES[1]], ['scheme', '2 实验方案'], ...SECTION_IDS.slice(2).map((id, i) => [id, SECTION_TITLES[i+2], true]), ['results', '3 实验结果与处理分析'], ['final', '4 讨论与结论'], ['references', '参考文献']];
 return `<nav class="nb-report-toc" aria-label="实验报告目录">${reportTools()}${entries.map(([id,title,child])=>`<a href="#nb-${id}" data-nb-anchor="${id}"${child?' class="nb-report-toc-child"':''}>${e(title)}</a>`).join('')}</nav>`;
}
const GUIDED_PROCEDURES = {
 R1: ['核对槲皮素、供体再生组分与双酶，配制反应体系。', '按确认计划进行恒温反应，完成取样与终止。', '交接样品并核对文献中的产物鉴定方法。'],
 R2: ['核对芦丁、缓冲体系与鼠李糖苷酶，配制反应体系。', '按确认计划进行水解，取样并完成终止及前处理。', '交接样品并核对文献中的产物鉴定方法。'],
 R3: ['核对培养基与工程菌，先进行培养。', '按确认计划加入外源槲皮素并进行转化。', '取样、交接，并核对文献中的产物鉴定方法。']
};
function guidedReportDocument(run, c, {print = false} = {}) {
 const info = run.notebook.reportInfo, complete = c.routes.every(r => journeyDone(run, r.id, c));
 const field = (key, label) => print ? `<span>${e(info[key]||blank)}</span>`:`<input aria-label="${label}" data-nb="reportInfo.${key}" value="${e(info[key]||'')}" maxlength="120">`;
 const planValue = (value, unit = '') => !value || value === 'unknown' ? '未给出' : `${value}${unit?` ${unit}`:''}`;
 const audit = (session, key, source) => {
  const entry = session?.notebook?.reading?.[key];
  if(!entry) return '';
  const current = entry.review, valid = !!current && current.sourceId === source.source_id && current.sourceSha256 === source.source_sha256 && entry.draft.includes(current.evidence) && (current.steps || []).every(step => entry.draft.includes(step));
  const history = (entry.reviewHistory || []).length;
  if(!valid && !history) return '';
  if(!valid) return `<p class="report-source-note">可选 AI 摘录核对：当前摘录与已保存核对记录不同；${history?`另有 ${history} 条历史记录已保留。`:''}请对照原文自行判断。</p>`;
  return `<details class="report-source-note"><summary>可选 AI 摘录核对记录 · PDF 第 ${e(current.pages.join('、'))} 页</summary><p>来源：${e(current.sourceId)} · SHA-256 ${e(current.sourceSha256)}。AI 整理内容仅供参考，请对照 PDF 原文；此处不是本次实验观测。</p><blockquote>${e(current.evidence)}</blockquote>${current.steps?.length?`<ol>${current.steps.map(step=>`<li>${e(step)}</li>`).join('')}</ol>`:''}${history?`<p>${history} 条较早记录保存在存档中。</p>`:''}</details>`;
 };
 const block = (r, index, section) => {
  const session = journeySession(run, r.id), n = session?.notebook;
  const source = c.sources.find(s => s.source_id === r.source_id);
  const group = c.notebook.condition_groups.find(x => x.id === n?.plan?.conditionGroupId);
  const record = c.data_query.records.find(x => x.id === group?.recordId);
  let body = '';
  if(section === 'principle') body = `<p>${e(r.evidence.direction)} ${e(r.evidence.catalyst)} ${e(r.evidence.donor)}</p><p class="report-source-note">来源定位：${e(source.source_locator)}；以上为登记的路线摘要，请回到论文核对。</p>`;
  if(section === 'scheme') body = `${record?`<p>${e(record.value)}</p><p class="report-source-note">条件来源：${e(record.location)}；${e(record.boundary||'')}</p>`:'<p>尚未选择文献实验组；可在原文定位处核对条件并填写方案。</p>'}${n?.plan?`<p>已保存计划：${e(n.plan.conditionGroupId||'自拟实验组')}；反应体积 ${e(planValue(n.plan.volume,'mL'))}，${r.id==='R3'?'槲皮素投料浓度':'底物浓度'} ${e(planValue(n.plan.concentration,r.id==='R3'?'g/L':'mmol/L'))}，温度 ${e(planValue(n.plan.temperature,'°C'))}，pH ${e(planValue(n.plan.ph))}，时长 ${e(planValue(n.plan.duration,'min'))}。</p>`:''}<p>本实验的器材演练安排：</p><ol>${GUIDED_PROCEDURES[r.id].map(step=>`<li>${e(step)}</li>`).join('')}</ol>`;
  if(section === 'results') body = session?.operation==='sampled'?`${n.analysis.entries.filter(x=>x.sourceId===r.source_id).map(x=>`<p>${e(x.extraction)}</p>${x.calculationReceipt?`<p>${e(calculationText(x.calculationReceipt))}</p>`:''}<p>${e(x.interpretation)}</p>`).join('')||'<p>取样已完成；文献数据分析尚未写入。</p>'}<p class="report-source-note">以上为文献证据或文献派生计算；器材演练没有生成本次样品的实测数据。</p>`:'<p>完成器材演练并取样后，可写入文献数据与分析。当前没有本次样品的实测数据。</p>';
  const key = section === 'principle' ? 'principle' : section === 'scheme' ? 'scheme' : 'results';
  return `<section class="guided-report-block"><h3>${section==='principle'?'1':section==='scheme'?'2':'3'}.${index+1} ${e(source.label)} · ${e(r.name)}</h3>${body}${audit(session,key,source)}</section>`;
 };
 const conclusion = `三项研究分别采用${c.routes.map(r=>r.name).join('、')}制备异槲皮苷。各路线的底物、催化体系与条件不同；比较时应分别核对实验组、测量口径和证据局限。文献报告值不代表本次演练样品的实测结果。`;
 const comparison = complete ? c.routes.map(r => {const entries = journeySession(run, r.id).notebook.analysis.entries.filter(x => x.sourceId === r.source_id), item = entries.find(x => x.calculationReceipt) || entries.at(-1); return `<tr><th scope="row">${e(r.name)}<br><small>${e(item?.evidenceId||'未选择证据')}</small></th><td>${e(item?.extraction||'尚无可比较的文献记录')}${item?.calculationReceipt?`<p>${e(calculationText(item.calculationReceipt))}</p>`:''}</td><td>${e(item?.interpretation||'请补充适用范围与证据局限')}</td></tr>`;}).join(''):'';
 return `<div class="nb-report-paper"><header class="report-title"><div class="report-running-head"><span>黄酮糖苷虚拟仿真实验</span><span>实验报告</span></div><h1>${REPORT_TITLE}</h1><div class="report-author">${[['name','姓名'],['studentId','学号'],['date','实验日期']].map(([key,label])=>`<label><span>${label}</span>${field(key,label)}</label>`).join('')}</div></header>
 <section class="nb-section" id="nb-purpose"><h2>实验目的与内容</h2><p>${PURPOSE}</p></section>
 ${[['principle','实验原理'],['scheme','实验方案'],['results','实验结果与处理分析']].map(([key,title],i)=>`<section id="nb-${key}"><h2>${i+1} ${title}</h2>${c.routes.map((r,j)=>block(r,j,key)).join('')}</section>`).join('')}
 <section id="nb-final"><h2>4 三篇实验比较与结论</h2>${complete?`<p class="report-source-note">以下比较依据当前已登记内容整理，请核对原文证据与适用范围。</p><p>${e(conclusion)}</p><table class="report-table guided-comparison-table"><caption>文献结果比较（非本次样品测量）</caption><thead><tr><th scope="col">路线与证据</th><th scope="col">文献数据及计算</th><th scope="col">适用范围与局限</th></tr></thead><tbody>${comparison}</tbody></table>`:`<p>完成三篇的操作与文献数据分析后，可在此比较结果与证据边界。</p>`}</section>
 <section id="nb-references"><h2>参考文献</h2><ol>${c.sources.map((s,i)=>`<li>${e(referenceText(s,i))}</li>`).join('')}</ol></section></div>`;
}
function guidedNotebookView(run, c) {
 const complete = c.routes.filter(r => journeyDone(run, r.id, c)).length;
 return `<article class="experiment-notebook notebook-paper"><div class="nb-report-reader" data-nb-scroll="report" role="region" aria-label="实验报告正文" tabindex="0">${guidedReportDocument(run,c)}</div><aside class="notebook-writing nb-report-sidebar" data-nb-scroll="tools" aria-label="实验报告工具"><nav class="nb-report-toc" aria-label="实验报告目录">${reportTools()}${[['purpose','实验目的与内容'],['principle','1 实验原理'],['scheme','2 实验方案'],['results','3 实验结果与处理分析'],['final','4 三篇实验比较与结论'],['references','参考文献']].map(([id,label])=>`<a href="#nb-${id}" data-nb-anchor="${id}">${label}</a>`).join('')}</nav><div class="guided-progress"><span class="eyebrow">文献探索</span><h2>三篇文献，三次实验</h2><p>先比较三条路线，再选择任意一篇。每篇依次阅读原理、核对方案、操作并分析结果。</p><button class="button secondary" data-notebook="compare">查看三篇横向对比</button><p class="guided-progress-count">已完成 ${complete} / 3 篇</p>${c.routes.map(r=>{const s=journeySession(run,r.id),status=journeyDone(run,r.id,c)?'已完成':run.route===r.id?'进行中':s?'已保存':'待开始';return `<div class="guided-route-row"><div><strong>${e(c.sources.find(x=>x.source_id===r.source_id).label)}</strong><span>${e(r.name)} · ${status}</span></div><button class="text-button" data-notebook="${e(r.source_id)}">${s?'继续阅读':'开始阅读'} →</button></div>`;}).join('')}</div>${complete===3?`<div class="nb-confirm"><h2>报告已具备比较条件</h2><p>请核对三篇的证据和适用范围，再提交报告。</p>${run.notebook.finalSubmission?'<p>报告已保存；评分信息可在后续查看。</p>':'<button class="button primary" data-action="nb-submit">提交实验报告</button>'}</div>`:''}</aside></article>`;
}
export function notebookView(run, c, {final = false} = {}) {
 if(run.journeyVersion === 1 && run.notebook.guidedReading) return guidedNotebookView(run, c);
 const n = run.notebook;
 return `<article class="experiment-notebook notebook-paper"><div class="nb-report-reader" data-nb-scroll="report" role="region" aria-label="实验报告正文" tabindex="0">${reportDocument(run,c)}</div><aside class="notebook-writing nb-report-sidebar" data-nb-scroll="tools" aria-label="实验报告工具">${reportContents()}${run.journeyVersion!==1?'<div class="guided-progress"><h2>开始三篇文献实验</h2><p>当前是以前的报告。可以先保留它，再开始逐篇阅读与操作的新流程。</p><button class="button secondary" data-action="nb-upgrade">保留旧报告并开始</button></div>':''}<div class="nb-document-tools"><button class="text-button" data-action="nb-resources">查阅文献</button></div>${preparationSettings(run,c)}<div class="nb-report-actions"><div class="nb-confirm"><h2>实验进度</h2><label class="field"><span>已确认条件的修改说明</span><input id="nb-deviation" maxlength="2000" placeholder="修改已确认的条件前，先填写原因"></label><div class="actions">${run.operation==='sampled'?'<button class="text-button" data-stage="4">填写数据分析 →</button>':''}<button class="button ${final?'secondary':'primary'}" data-action="nb-confirm">确认计划，进入操作台 →</button>${final?'<button class="button primary" data-action="nb-submit">提交实验报告</button>':''}</div><p role="status" id="nb-status"></p></div>${reportReview(run)}</div></aside></article>`;
}
export function reportPrintView(run, c) {
 return run.journeyVersion === 1 && run.notebook.guidedReading ? guidedReportDocument(run, c, {print: true}) : reportDocument(run, c, {print: true});
}
export function reportMarkdown(run, c) {
 if(run.journeyVersion === 1 && run.notebook.guidedReading) {
  const complete = c.routes.every(r => journeyDone(run, r.id, c));
  const row = (r, i, key) => {
   const session = journeySession(run, r.id), source = c.sources.find(x => x.source_id === r.source_id), n = session?.notebook;
   if(key === 'principle') return `### ${i+1} ${r.name}\n\n${r.evidence.direction} ${r.evidence.catalyst} ${r.evidence.donor}\n\n来源：${source.source_id} · ${source.source_locator} · SHA ${source.source_sha256}。请回到原文核对。`;
   if(key === 'scheme') {
    const group = c.notebook.condition_groups.find(x => x.id === n?.plan?.conditionGroupId), record = c.data_query.records.find(x => x.id === group?.recordId);
    return `### ${i+1} ${r.name}\n\n${record?.value||'尚未选择文献实验组；可在原文定位处核对条件并填写方案。'}\n\n条件来源：${record?.location||source.source_locator}；${record?.boundary||''}\n\n实验计划：${JSON.stringify(n?.plan||{},null,2)}\n\n本实验的器材演练安排：\n${GUIDED_PROCEDURES[r.id].map((step,i)=>`${i+1}. ${step}`).join('\n')}`;
   }
   if(session?.operation !== 'sampled') return `### ${i+1} ${r.name}\n\n尚未完成器材演练和取样；当前没有本次样品的实测数据。`;
   return `### ${i+1} ${r.name}\n\n${n.analysis.entries.filter(x=>x.sourceId===r.source_id).map(x=>`${x.extraction}\n\n${x.calculationReceipt?calculationText(x.calculationReceipt)+'\n\n':''}${x.interpretation}`).join('\n\n')||'取样已完成；文献数据分析尚未写入。'}\n\n以上为文献证据或文献派生计算；器材演练没有生成本次样品的实测数据。`;
  };
  const readingAudit = Object.fromEntries(['R1', 'R2', 'R3'].map(id => {
   const session = journeySession(run, id);
   return [id, Object.fromEntries(Object.entries(session?.notebook?.reading || {}).map(([key, value]) => [key, {draft: value.draft, review: value.review, reviewHistory: value.reviewHistory || []}]))];
  }));
  const sections = [['principle', '实验原理'], ['scheme', '实验方案'], ['results', '实验结果与处理分析']].map(([key, title], index) => `## ${index+1} ${title}\n\n${c.routes.map((r,i)=>row(r,i,key)).join('\n\n')}`).join('\n\n');
  const conclusion = complete ? c.routes.map(r => {const entries = journeySession(run, r.id).notebook.analysis.entries.filter(x => x.sourceId === r.source_id), item = entries.find(x => x.calculationReceipt) || entries.at(-1); return `### ${r.name} · ${item?.evidenceId||'未选择证据'}\n\n${item?.extraction||'尚无文献记录'}\n\n${item?.calculationReceipt?calculationText(item.calculationReceipt)+'\n\n':''}${item?.interpretation||'请补充证据适用范围与局限。'}`;}).join('\n\n'):'完成三篇操作与数据分析后可整理比较结论。';
  return `# ${REPORT_TITLE}\n\n姓名：${run.notebook.reportInfo.name||blank}　学号：${run.notebook.reportInfo.studentId||blank}　日期：${run.notebook.reportInfo.date||blank}\n\n## 实验目的与内容\n\n${PURPOSE}\n\n${sections}\n\n## 4 三篇实验比较与结论\n\n${complete?'三项研究分别采用酶促糖基化、选择性水解和工程菌转化制备异槲皮苷。比较时应核对实验组、测量口径和证据局限；文献结果不代表本次样品实测。\n\n'+conclusion:'完成三篇操作与数据分析后可整理比较结论。'}\n\n## 可选 AI 摘录核对审计\n\n以下记录保留可选 AI 辅助工具的原始摘录、来源指纹和历史记录；AI 整理仅供参考，不是实验观测。\n\n${JSON.stringify(readingAudit,null,2)}\n\n## 参考文献\n\n${c.sources.map(referenceText).join('\n\n')}\n`;
 }
 const n = run.notebook, info = n.reportInfo || {}, p = n.plan, filled = value => String(value || blank);
 const table = rows => `| 项目 | 数值或说明 |\n| --- | --- |\n${rows.map(([label,value])=>`| ${label} | ${filled(value).replaceAll('|','\\|').replaceAll('\n','<br>')} |`).join('\n')}`;
 return `# ${REPORT_TITLE}\n\n实验报告\n\n姓名：${filled(info.name)}　学号：${filled(info.studentId)}　实验日期：${filled(info.date)}\n\n## ${SECTION_TITLES[0]}\n\n${PURPOSE}\n\n${filled(n.sections.purpose.text)}\n\n## ${SECTION_TITLES[1]}\n\n${PRINCIPLE}\n\n主要结构变化：${filled(STRUCTURE_OPTIONS.find(([id])=>id===n.checks.structureChange)?.[1])}；目标糖苷连接：${filled(SITE_OPTIONS.find(([id])=>id===n.checks.structureSite)?.[1])}\n\n${filled(n.sections.principle.text)}\n\n## 2 实验方案\n\n${SECTION_IDS.slice(2).map((id,i)=>`### ${SECTION_TITLES[i+2]}\n\n${id==='comparison'?`所选路线：${filled(c.routes.find(r=>r.id===run.route)?.name)}\n\n`:''}${filled(n.sections[id].text)}${['reactionSystem','conditions'].includes(id)?citations(n,id,c):''}${id==='reactionSystem'?`\n\n实验组：${filled(p.conditionGroupId)}`:''}${id==='questions'?`\n\n${c.notebook.route_inquiry[run.route]?.question||''}\n\n${table([['比较组',n.inquiry.groupId],['自变量',n.inquiry.variable],['响应指标与单位',n.inquiry.metric],['判断依据',n.inquiry.criterion]])}`:''}${id==='conditions'?`\n\n表 2　反应条件与用量\n\n${table(conditionFields(run.route).map(([key,label,unit])=>[label+(unit?' / '+unit:''),conditionOptions(run.route,c,key,p[key])?.find(([value])=>value===p[key])?.[1]||p[key]]))}\n\n投料量计算：${n.calculation.mode==='uncomputable'?'条件不足，无法计算':filled(n.calculation.value)+' '+filled(n.calculation.unit)}\n\n${filled(n.calculation.gap)}`:''}${id==='procedure'?`\n\n取样时点 / min：${filled(p.samples)}；对照：${filled(CONTROL_OPTIONS.find(([key])=>key===p.control)?.[1])}\n\n${filled(p.hypothesis)}`:''}`).join('\n\n')}\n\n## 3 实验结果与处理分析\n\n${RESULT_NOTE}\n\n${n.analysis.entries.map((x,i)=>`### 3.${i+1} 数据分析\n\n${x.extraction}\n\n${x.calculationReceipt?calculationText(x.calculationReceipt)+'\n\n':''}${x.interpretation}`).join('\n\n')||blank}\n\n## 4 讨论与结论\n\n### 4.1 实验结果与初始假设\n\n${filled(n.inquiryResponse)}\n\n${FINAL_FIELDS.map((key,i)=>`### 4.${i+2} ${['三种制备路线的比较','机制解释与误差分析','实验改进','实验结论','实验心得'][i]}\n\n${filled(n.final[key])}`).join('\n\n')}\n\n## 参考文献\n\n${c.sources.map(referenceText).join('\n\n')}\n`;
}
export function notebookMarkdown(run, c) {
 const n = run.notebook;
 if(run.journeyVersion === 1 && n.guidedReading) {
  return `# 异槲皮苷综合实验报告\n\n${['R1','R2','R3'].map(id=>{const session=journeySession(run,id);if(!session)return `## ${id} · 尚未开始`;
   const reading=session.notebook.reading;
   const auditSummary=Object.entries(reading).map(([key,value])=>`${key}：${value.review?`可选 AI 核对记录 · ${value.review.sourceId} · PDF ${value.review.pages.join('、')} · SHA ${value.review.sourceSha256}；teacherApproved=${value.review.teacherApproved===true}`:'无 AI 核对记录'}${value.reviewHistory?.length?`；保留历史 ${value.reviewHistory.length} 条`:''}`).join('\n\n');
   const auditData=Object.fromEntries(Object.entries(reading).map(([key,value])=>[key,{draft:value.draft,review:value.review,reviewHistory:value.reviewHistory||[]}]));
   return `## ${id} · ${journeyDone(run,id)?'已完成':'进行中'}\n\n### 可选 AI 摘录核对记录\n\n${auditSummary}\n\n摘录与来源指纹及历史核对记录：\n\n${JSON.stringify(auditData,null,2)}\n\n### 确认计划\n\n${JSON.stringify(session.plan,null,2)}\n\n### 实际器材演练\n\n${(session.benchV53?.logs||[]).map(x=>`- ${x.at} ${x.action}：${x.detail}`).join('\n')||'尚未执行'}\n\n### 文献分析（非本次观测）\n\n${session.notebook.analysis.entries.map(x=>`- ${x.evidenceId}：${x.extraction}\n\n${receiptText(x.calculationReceipt)}\n${x.interpretation}`).join('\n\n')||'尚未写入'}`;
  }).join('\n\n')}\n\n## 综合结论与版本\n\n${n.final.conclusion||'待三篇实验完成'}\n\n${n.finalSubmission?.fingerprint||'未提交'}\n\n本次样品 observations=[]，quantitative_result=null；teacher_approved=false。\n`;
 }
 return `# 异槲皮苷综合实验报告\n\n路线：${run.route||'未选'}；确认版本：${n.confirmedVersion?.id||'未确认'}；终稿：${n.finalSubmission?.id||'未提交'}\n\n${c?.notebook?.sections?c.notebook.sections.map(s=>`## ${s.title}\n\n${n.sections[s.id].text}\n\n来源：${n.sections[s.id].sourceIds.join('、')}`).join('\n\n'):SECTION_IDS.map((id,i)=>`## ${SECTION_TITLES[i]}\n\n${n.sections[id].text}\n\n来源：${n.sections[id].sourceIds.join('、')}`).join('\n\n')}\n\n## 结构化条件、问题与计算\n\n${JSON.stringify({plan:n.plan,inquiry:n.inquiry,calculation:n.calculation,checks:n.checks},null,2)}\n\n## 文献数据分析（非本次观测）\n\n${n.analysis.entries.map(x=>`### ${x.evidenceId}\n\n提取：${x.extraction}\n\n计算：${x.calculationId||'无'}\n\n${receiptText(x.calculationReceipt)}\n\n解释：${x.interpretation}`).join('\n\n')}\n\n## 回应初始问题\n\n${n.inquiryResponse}\n\n## 讨论与结论\n\n${FINAL_FIELDS.map((key,i)=>`### ${['三路线比较','机制与局限','改进设计','结论','反思'][i]}\n\n${n.final[key]}`).join('\n\n')}\n\n## 偏差与批注\n\n${n.deviations.map(x=>`${x.field}: ${x.from} → ${x.to}；${x.reason}`).join('\n\n')}\n\n${Object.values(n.annotations).map(x=>`${x.sectionId} [${x.mode} / revision ${x.revision}]：${x.text}`).join('\n\n')}\n\n## 版本与人工终评\n\n${n.versions.map(v=>`${v.id} ${v.kind} ${v.fingerprint}`).join('\n\n')}\n\n${n.manualReviews.map(r=>`${r.active?'当前':'历史'} ${r.reportFingerprint}；录入人自述：${r.reviewer}；依据：${r.rationale}；身份未经认证，teacherApproved=false`).join('\n\n')}\n\n`;
}
