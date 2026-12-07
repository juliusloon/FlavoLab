import type { LabRoute, LabStep, RouteId, RouteSession } from './types.ts'

export const defaultAcidIds = ['s025', 's05', 's1', 'p25', 'h1']
export const acidCases = [
  { id: 's025', name: '0.25% 硫酸', target: '0.64%', quercetin: '2.31%' },
  { id: 's05', name: '0.5% 硫酸', target: '1.25%', quercetin: '2.15%' },
  { id: 's1', name: '1% 硫酸', target: '1.10%', quercetin: '2.57%' },
  { id: 'p25', name: '2.5% 磷酸', target: '9.60%', quercetin: '11.13%' },
  { id: 'h1', name: '1% 盐酸', target: '0.69%', quercetin: '约 100%' },
  { id: 'p01', name: '0.1% 磷酸', target: '约 1.0%', quercetin: '约 2.6%' },
  { id: 'p05', name: '0.5% 磷酸', target: '约 1.3%', quercetin: '约 3.0%' },
  { id: 'p1', name: '1% 磷酸', target: '约 1.9%', quercetin: '约 4.3%' },
  { id: 'p5', name: '5% 磷酸', target: '约 4.1%', quercetin: '约 8.8%' },
  { id: 's25', name: '2.5% 硫酸', target: '约 0.8%', quercetin: '约 2.1%' },
  { id: 's5', name: '5% 硫酸', target: '约 0.7%', quercetin: '约 0%' },
  { id: 'h01', name: '0.1% 盐酸', target: '约 0.9%', quercetin: '约 0%' },
  { id: 'h05', name: '0.5% 盐酸', target: '约 1.8%', quercetin: '约 0%' },
  { id: 'h25', name: '2.5% 盐酸', target: '约 1.1%', quercetin: '约 1%' },
  { id: 'h5', name: '5% 盐酸', target: '约 0.1%', quercetin: '约 6%' },
]
export function selectedAcidCases(session: RouteSession) {
  const selected = (session.caseIds ?? defaultAcidIds).flatMap(id => acidCases.filter(item => item.id === id))
  return selected.length ? selected.slice(0, 15) : acidCases.slice(0, 5)
}

export const acidAnalysis = [
  { id: 'chem-b-lc-glycosides', title: '分析芦丁与异槲皮苷', method: 'C18 · 乙腈 / 0.02% 磷酸水溶液', standards: ['standard:rutin', 'standard:isoquercitrin'] },
  { id: 'chem-b-lc-quercetin', title: '分析槲皮素', method: 'C18 · 乙腈 / pH 4 乙酸铵缓冲液', standards: ['standard:quercetin'] },
]
export const synthesisPlans = [
  { id: 'position-3', position: '3-O', start: '邻二酚以二苯基亚甲基缩酮保护的槲皮素', product: '异槲皮苷（槲皮素 3-O-β-D-葡萄糖苷）', figure: '路线图 2', hours: 6, total: 33, nmr: '5.23', solvent: '氘代甲醇', coupling: '7.7', mass: '487.0848', ion: '[M+Na]⁺', yield: [56, 94, 86, 72] },
  { id: 'position-5', position: '5-O', start: '3、7、3′、4′ 位羟基以苄基保护的槲皮素', product: '槲皮素 5-O-β-D-葡萄糖苷', figure: '路线图 3', hours: 6, total: 49, nmr: '4.78', solvent: '氘代 DMSO', coupling: '6.7', mass: '465.1036', ion: '[M+H]⁺', yield: [74, 82, 82] },
  { id: 'position-7', position: '7-O', start: '邻二酚带缩酮保护且 3 位带苄基保护的槲皮素', product: '槲皮素 7-O-β-D-葡萄糖苷', figure: '路线图 4', hours: 24, total: 39, nmr: '4.98', solvent: '氘代 DMSO', coupling: '6.7', mass: '465.1040', ion: '[M+H]⁺', yield: [69, 85, 85, 78] },
]
// 负责人选定的路线图使用 Bouktaib 2002 分支。不得重新标注
// 存档的 2011 数据，也不得替换其 10 分钟保护方案。
export const mapSynthesisPlan = { id: 'scheme-2002', position: '3-O', start: '本组已分离的缩酮保护槲皮素', product: '异槲皮素（槲皮素 3-O-β-D-葡萄糖苷）', figure: 'Scheme 1 与正文、注 32', hours: undefined, total: undefined, nmr: '5.23', solvent: '氘代甲醇', coupling: '7.7', mass: '465', ion: '[M+H]⁺', yield: [54, 86] }
export const synthesisPlan = (id?: string) => id === 'scheme-2002' ? mapSynthesisPlan : synthesisPlans.find(row => row.id === id) ?? synthesisPlans[0]
export const sugarDonor = '2、3、4、6 位乙酰保护的 α-D-溴代葡萄糖'
export function synthesisPath(id?: string) {
  const plan = synthesisPlan(id), pos = plan.position
  if (id === 'scheme-2002') return [
    { id: 'chem-a-6', input: '5', output: '6', inputName: plan.start, outputName: '糖基化保护中间体', title: '分离糖基化中间体', detail: '保留本组编号，查阅中间体的结构证据。' },
    { id: 'chem-a-9', input: '6', output: '3', inputName: '糖基化保护中间体', outputName: '待鉴定的游离糖苷', title: '脱保护并分离目标糖苷', detail: '按原文的异槲皮素分支观察脱保护与产物分离，不进入 TEMPO 氧化支线。' }
  ]
  const acetyl = (pos === '5-O' ? '骨架 3、7、3′、4′ 位带苄基保护，' : pos === '7-O' ? '邻二酚带缩酮保护、3 位带苄基保护，' : '邻二酚带缩酮保护，') + '糖上带乙酰保护的槲皮素葡萄糖苷'
  let benzyl: string
  if (pos === '3-O') benzyl = '5、7 位'
  else if (pos === '7-O') benzyl = '3、5 位'
  else benzyl = '3、7、3′、4′ 位'
  const protectedGlycoside = (pos === '5-O' ? '' : '邻二酚带缩酮保护、') + benzyl + '以苄基保护的槲皮素葡萄糖苷'
  const sequence = [{ id: 'chem-a-6', input: '2', output: '6', inputName: plan.start, outputName: acetyl, title: '分离糖基化产物', detail: '分管收集糖基化产物。接糖位置留待核磁鉴定。' }]
  if (pos !== '5-O') sequence.push({ id: 'chem-a-7', input: '6', output: '7', inputName: acetyl, outputName: protectedGlycoside + '（糖上仍带乙酰保护）', title: '保护骨架的酚羟基', detail: '苄基保护后分离样品，糖上的乙酰基保留。' })
  sequence.push({ id: 'chem-a-8', input: pos === '5-O' ? '6' : '7', output: '8', inputName: sequence.at(-1)!.outputName, outputName: protectedGlycoside + '（糖上已去乙酰保护）', title: '去掉糖上的乙酰基', detail: '中和并过滤，收集脱乙酰后的糖苷。' })
  sequence.push({ id: 'chem-a-9', input: '8', output: '9', inputName: sequence.at(-1)!.outputName, outputName: '待鉴定的槲皮素葡萄糖苷', title: '脱去骨架保护基并纯化', detail: '滤去催化剂，用 C18 纯化并收集待鉴定产物。' })
  return sequence
}
export function synthesisResults(id?: string) { return synthesisPath(id).map((item, index) => [item.outputName, synthesisPlan(id).yield[index] + '%']) }

export const isChemistry = (id: RouteId): boolean => id === 'chem-synthesis' || id === 'chem-acid'
const stage = (id: string, title: string, instruction: string, reference: string, focus: string[]): LabStep => ({ id, kind: 'action', title, instruction, reference, focus, actions: [title] })
const report = (id: string): LabStep => ({ id, kind: 'report', title: '完成实验记录', instruction: '核对操作记录，查看本次虚拟实验结果。', reference: '结果按论文报告口径展示。', focus: ['chem:hood'] })
const noHplc = { instrument: '', column: '', mobilePhase: '', gradient: '', calibration: '', results: [] }
export const chemistryRoutes: LabRoute[] = [
  {
    id: 'chem-synthesis', name: '选择性糖基化', shortName: 'R1 化学糖基化', subtitle: '化学合成',
    principle: '从槲皮素开始。依次完成保护、糖基化、脱保护和纯化，再用核磁鉴定产物。',
    citation: 'Kajjout 与 Rolando 2011 · Scheme 2 / Table 1', doi: '10.1016/j.tet.2011.03.110', reactionVolumeUl: 0, hplc: noHplc,
    steps: [
      stage('chem-a-protect', '启动羟基保护反应', '从未保护的槲皮素开始，按本路线加入保护试剂。', 'Kajjout 与 Rolando 2011 · §4.2–4.4。', ['chem:hood']),
      stage('chem-a-isolate', '分离并称量保护产物', '从保护反应粗品中分离受保护的槲皮素，再称量干燥产物。', 'Kajjout 与 Rolando 2011 · §4.2–4.4。', ['chem:hood']),
      stage('chem-a-setup', '加入糖供体并装好反应瓶', '核对受保护的槲皮素与糖供体。', '加入保护产物、糖供体和碳酸钾；按本路线维持惰性环境。', ['chem:flask', 'chem:stir-seat']),
      stage('chem-a-stir', '启动搅拌', '按住搅拌台启动件。', '按本路线规定条件搅拌。', ['chem:stir-start', 'chem:flask']),
      stage('chem-a-wait', '推进反应时间', '跳过搅拌等待。', '文献的糖基化反应为 6 小时。', ['chem:stir-start', 'chem:flask']),
      stage('chem-a-stop', '停止搅拌并归位', '先停止搅拌，再将反应瓶放回支架。', '确认装置停止后移动玻璃器皿。', ['chem:flask', 'chem:flask-rest']),
      ...synthesisPath().map(item => stage(item.id, item.title, item.detail, 'Kajjout 与 Rolando 2011 · Scheme 2。', ['chem:hood'])),
      { id: 'chem-a-sample', kind: 'transfer', title: '取纯化产物送检', instruction: '从刚制得的待鉴定糖苷分析溶液中取样。', source: 'chem:product', target: 'vial:chem:product', tool: 'P200', expectedUl: 100, repetitions: 1, sample: true, formula: '送检用量 100 μL（教学设置）', reference: 'NMR 与高分辨质谱证据来自论文实验部分。', focus: ['chem:product', 'vial:chem:product'] },
      stage('chem-a-nmr', '装载核磁样品并采集', '领取同一批样品的核磁分析管，放入核磁自动进样器。', 'Kajjout 与 Rolando 2011 · 表 2。', ['nmr']),
      stage('chem-a-identify', '判读最终产物', '打开核磁读数，对照糖的连接位置与特征信号。', '用异头氢偶合与分子离子证据辅助判读。', ['nmr']),
      report('chem-a-report'),
    ],
  },
  {
    id: 'chem-acid', name: '芦丁酸水解', shortName: 'R2 化学水解', subtitle: '酸条件比较',
    principle: '对比不同酸条件下芦丁水解的异槲皮苷和槲皮素得率。每组样品从配制到结果都用同一编号。',
    citation: 'Wang 等 2011 · Fig. 2 和正文', doi: '10.5897/AJB10.2077', reactionVolumeUl: 0, hplc: noHplc,
    steps: [
      { id: 'chem-b-rutin', kind: 'transfer', title: '向代表管加入芦丁', instruction: '用 5 mL 刻度移液管和助吸器转移芦丁储液。', source: 'reagent:acid-rutin', target: 'acid-representative', expectedUl: 1000, repetitions: 1, tool: 'P5', formula: '加入 1 mL、1 mg/mL 的芦丁甲醇储液；补至 5 mL 后为 0.2 mg/mL', reference: 'Wang 2011，p.1462：100 mg 芦丁配成 100 mL 甲醇储液，4°C 保存。', focus: ['tool:P5', 'reagent:acid-rutin', 'chem:rack'] },
      { id: 'chem-b-prime', kind: 'transfer', title: '手动加入本组预稀释酸液', instruction: '核对酸液标签并量取本组所需体积，加入已含芦丁储液的代表管。', source: 'reagent:acid-stock:s025', target: 'acid-representative', expectedUl: 125, repetitions: 1, tool: 'P200', formula: '10% 预稀释酸液：0.25 ÷ 10 × 5 mL = 0.125 mL', reference: 'Wang 2011，p.1462：10% 酸液配制各酸条件，终体积 5 mL。此处仅量取已预稀释酸液。', focus: ['tool:P200', 'reagent:acid-stock:s025', 'chem:rack'] },
      stage('chem-b-prepare', '补液并封管', '确认代表管补液后盖紧。其他组可按方案准备。', '各组终体积 5 mL。', ['chem:rack']),
      stage('chem-b-load', '将各组装入振荡水浴', '放入密封管，按编号插入对应管位。', '各组采用同一温度、振荡转速和时间。', ['chem:bath']),
      stage('chem-b-start', '启动振荡水浴', '核对条件，再按住启动键。', '70°C、120 rpm、20 h。', ['chem:bath']),
      stage('chem-b-wait', '推进水浴时间', '推进至反应结束，停止振荡。', '等待结束后取出各管，冷却在水浴外完成。', ['chem:bath']),
      stage('chem-b-sample', '取管并冷却', '将密封管取出并放回编号管位，再确认冷却。', '冷却后才能开盖并准备前处理。', ['chem:bath', 'chem:rack']),
      stage('chem-b-spin', '配平并离心', '把全部样品装入对称转子孔位，奇数管时加等质量配平管，同时离心。', '离心后取上清过滤。', ['centrifuge', 'rack']),
      stage('chem-b-filter', '取上清并过滤', '为各组分别装上干净滤器，把滤液收到对应进样瓶。', '原文过滤孔径 0.45 μm。代表性取上清量为教学设置。', ['filter', 'vial-rack']),
      ...acidAnalysis.map(item => stage(item.id, item.title, '核对分析方法和编号，装瓶并启动检测。', 'Wang 2011 · HPLC-UV。', ['hplc', 'terminal'])),
      report('chem-b-report'),
    ],
  },
]

const synthesisVariants = new Map<string, LabRoute>()
export function synthesisRoute(base: LabRoute, id: string): LabRoute {
  const plan = synthesisPlan(id)
  if (id === 'scheme-2002') {
    const cached = synthesisVariants.get(id)
    if (cached) return cached
    const ref = 'Bouktaib 等 2002 · Scheme 1、正文与注 32；指定路线图。'
    const route: LabRoute = { ...base, citation: 'Bouktaib 等 2002 · Scheme 1 与异槲皮素分支', doi: '10.1016/S0040-4039(02)01264-9', principle: '按指定路线图从槲皮素经保护、糖基化与脱保护获得异槲皮素。未披露的操作量不以其他论文补值。', steps: [
      stage('chem-a-protect', '保护反应与高温装置', '按图中条件进行保护反应；装置为操作示意。', ref, ['chem:heater', 'chem:heat-start']),
      stage('chem-a-isolate', '分离保护产物并查看结构', '保留本组编号，查看所分离中间体的结构。', ref, ['chem:flask']),
      stage('chem-a-setup', '加入糖供体与碳酸钾', '按图示在 DMF 中进行糖基化。', ref, ['chem:flask', 'chem:stir-seat']),
      stage('chem-a-stir', '启动糖基化搅拌', '将反应瓶放稳后启动搅拌。', ref, ['chem:flask', 'chem:stir-start']),
      stage('chem-a-wait', '完成糖基化反应', '本图未标注糖基化时长，不设置虚构的计时读数。', ref, ['chem:flask']),
      stage('chem-a-stop', '停止搅拌并归位', '停止设备后移动反应瓶。', ref, ['chem:flask', 'chem:flask-rest']),
      ...synthesisPath(id).map(item => stage(item.id, item.title, item.detail, ref, ['chem:flask'])),
      { ...base.steps.find(step => step.id === 'chem-a-sample')!, reference: '分析溶液取样 100 μL 为教学设置；ESI-MS 与 NMR 参照来自原文注 32。' },
      stage('chem-a-nmr-solid', '分别准备质谱份与核磁固体份', '保留同组编号，独立分装并手动加入核磁固体份。', ref, ['chem:nmr:prep']),
      { id: 'chem-a-nmr-solvent', kind: 'transfer', title: '加入核磁用氘代甲醇', instruction: '用微量移液器分三次加入 CD₃OD。', source: 'reagent:cd3od', target: 'chem:nmr:prep', tool: 'P200', expectedUl: 200, repetitions: 3, formula: '200 μL × 3 = 600 μL（教学制样设置）', reference: 'Bouktaib 2002 注 32：CD₃OD；制样体积参照 Oxford / Bruker 指南，非原文投料。', focus: ['reagent:cd3od', 'chem:nmr:prep'] },
      stage('chem-a-nmr-mix', '溶解并混匀核磁样品', '盖好独立制样瓶，触压混匀后放回原位。', ref, ['chem:nmr:prep', 'vortex']),
      { id: 'chem-a-nmr-fill', kind: 'transfer', title: '将核磁样品装入独立核磁管', instruction: '从独立制样瓶向本组 5 mm 核磁管分三次转移。', source: 'chem:nmr:prep', target: 'nmr:tube', tool: 'P200', expectedUl: 200, repetitions: 3, formula: '200 μL × 3 = 600 μL；5 mm 管液柱约 4–5 cm（教学设置）', reference: 'https://nmr.chem.ox.ac.uk/faqs；仪器制样指南，非原文样品量。', focus: ['chem:nmr:prep', 'nmr:tube'] },
      stage('chem-a-nmr', '制备核磁管并提交检测', '盖紧、清洁并核对同组编号，提交核磁采集。', ref, ['nmr']),
      stage('chem-a-identify', '用核磁与 ESI-MS 判断产物', '核对连接位置、糖苷键构型与分子离子。', ref, ['nmr']),
      report('chem-a-report')
    ] }
    synthesisVariants.set(id, route)
    return route
  }
  if (plan.position === '3-O') return base
  const cached = synthesisVariants.get(id)
  if (cached) return cached
  const path = synthesisPath(id)
  const steps = base.steps.flatMap((step): LabStep[] => {
    if (/^chem-a-[6789]$/.test(step.id)) {
      const handoff = path.find(item => item.id === step.id)
      return handoff ? [stage(step.id, handoff.title, handoff.detail, 'Kajjout 与 Rolando 2011 · ' + plan.figure + '。', ['chem:hood'])] : []
    }
    if (plan.position === '7-O' && step.id === 'chem-a-isolate') return [step, stage('chem-a-protect3', '保护另一处游离羟基', '以刚分离的缩酮保护槲皮素继续苄基化，分离后再加入糖供体。', 'Kajjout 与 Rolando 2011 · §4.4.1，65%。', ['chem:hood'])]
    if (step.id === 'chem-a-setup') return [{ ...step, instruction: '核对 ' + plan.start + ' 与糖供体。' }]
    if (step.id === 'chem-a-wait') return [{ ...step, reference: '按 ' + plan.figure + ' 对应的 ' + plan.hours + ' 小时条件推进。' }]
    return [step]
  })
  const route = { ...base, principle: '从槲皮素开始，按本组保护方案完成反应、分离和鉴定，再进行糖基化与脱保护。', steps }
  synthesisVariants.set(id, route)
  return route
}

const acidVariants = new Map<string, LabRoute>()
export function acidRoute(base: LabRoute, id?: string): LabRoute {
  const item = acidCases.find(c => c.id === id) ?? acidCases[0]
  const cached = acidVariants.get(item.id)
  if (cached) return cached
  const volume = Number.parseFloat(item.name) / 10 * 5000, tool = volume <= 200 ? 'P200' : 'P5'
  const source = 'reagent:acid-stock:' + item.id
  const route: LabRoute = { ...base, steps: base.steps.map(step => step.id === 'chem-b-prime' && step.kind === 'transfer' ? { ...step, source, tool, expectedUl: volume, title: '量取 ' + item.name + ' 所需的 10% 预稀释酸液', formula: Number.parseFloat(item.name) + ' ÷ 10 × 5 mL = ' + volume / 1000 + ' mL', focus: ['tool:' + tool, source, 'chem:rack'] } : step) }
  acidVariants.set(item.id, route)
  return route
}
