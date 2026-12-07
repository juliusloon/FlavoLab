import { operationRevisionFor } from './operationRevisions.ts'
import { acidCases, synthesisPlans } from './chemistry.ts'
import { niuStrains, peiChoices, peiFamilies, peiSource, zhangChoices, zhangFamilies } from './exploration.ts'
import { feedCases, routeById } from './routes.ts'
import type { RouteId } from './types.ts'

export const catalogVersion = 'course-5'
export const compatibleCatalogVersions = ['course-4', 'course-3']
export const routeIds = {
  'r1-a': 'chem-synthesis',
  'r1-b': 'chem-acid',
  r2: 'R1',
  'r2-extension': 'R3',
  r3: 'R2',
} as const satisfies Record<string, RouteId>
export type CourseRoute = keyof typeof routeIds
type Mode = 'standard' | 'explore'
type Precision = 'reported' | 'read-from-figure'
export type Reading = { metric: string; label: string; value: number; unit: string; source: string; precision: Precision; time?: number }
type Condition = { id: string; label: string; plan?: string; readings: Reading[] }
export type Task = { operationRevision?: number; id: string; route: CourseRoute; title: string; mode: Mode; common: string; methodId: string; samplingPlanId: string; groups: Condition[]; optional?: boolean }
export type Group = { conditionId: string; sampleId: string }
export type Plan = { operationRevision?: number; runId: string; routeId: CourseRoute; taskId: string; mode: Mode; catalogVersion: string; context?: { comparisonId: string; parentRunId?: string; inquiryId?: string }; goal?: { metric: string; minimum?: number }; groups: Group[]; representativeSampleId: string; samplingPlanId: string; methodId: string }
const reading = (metric: string, label: string, value: number, unit: string, source: string, precision: Precision = 'reported', time?: number): Reading => ({ metric, label, value, unit, source, precision, time })
const product = (value: number, unit: string, source: string, precision: Precision = 'reported', time?: number) => reading('product', '异槲皮苷', value, unit, source, precision, time)
const task = (route: CourseRoute, id: string, title: string, common: string, methodId: string, samplingPlanId: string, groups: Condition[], mode: Mode = 'explore', optional = false): Task => {
  const revision = operationRevisionFor(id)
  return { route, id, title, common, methodId, samplingPlanId, groups, mode, optional, ...(revision ? { operationRevision: revision } : {}) }
}
const synthesis = synthesisPlans.map((plan, index) => ({
  id: plan.id, plan: plan.id, label: ['甲 · 二氯二苯甲烷保护', '乙 · 溴化苄与碳酸钾保护', '丙 · 先缩酮反应，再苄基保护'][index],
  readings: [
    ...[[39], [60], [39, 65]][index].map((value, i) => reading('protection-' + i, '保护产物分离收率 ' + (i + 1), value, '%', 'Kajjout 与 Rolando 2011 · §4.2–4.4')),
    ...plan.yield.map((value, i) => reading('yield-' + i, ['糖基化分离收率', ...(index === 1 ? [] : ['骨架再保护分离收率']), '糖去乙酰分离收率', '骨架脱保护分离收率'][i], value, '%', 'Kajjout 与 Rolando 2011 · 表 1')),
    reading('nmrAnomeric', '糖的异头氢 δ', Number(plan.nmr), 'ppm', 'Kajjout 与 Rolando 2011 · 表 2'),
    reading('nmrCoupling', '异头氢偶合常数', Number(plan.coupling), 'Hz', 'Kajjout 与 Rolando 2011 · 实验部分'),
    reading('mass', '高分辨质谱 ' + plan.ion, Number(plan.mass), 'm/z', 'Kajjout 与 Rolando 2011 · 实验部分'),
  ],
}))
const acids = acidCases.map(c => ({ id: c.id, label: c.name, readings: [['isoquercitrin', '异槲皮苷得率', c.target], ['quercetin', '槲皮素得率', c.quercetin]].map(([id, label, value]) =>
  reading(id, label, Number.parseFloat(value.replace('约 ', '')), '%', 'Wang 2011 · 图 2', value.startsWith('约') ? 'read-from-figure' : 'reported', 1200)) }))
const donorIds = ['udp-glc-125-no-gmsus', 'udp-glc-125-with-gmsus', 'udp-025-with-gmsus']
const enzymeTasks = Object.entries(peiFamilies).map(([family, title]) => {
  const donor = family === 'control', dose = family === 'dose' || family === 'ugt'
  const groups = peiChoices.filter(c => c.family === family).map((c, index) => ({
    id: donor ? donorIds[index] : c.id, plan: c.id,
    label: donor ? ['1.25 mM UDP-葡萄糖，不加 GmSUS', '1.25 mM UDP-葡萄糖，加入 GmSUS', '0.25 mM UDP，加入蔗糖与 GmSUS'][index] : c.name,
    readings: family === 'synthase' ? [product(c.value, 'mg/L', peiSource(family), 'read-from-figure', 30)] : donor ? [reading('finalConversion', '终转化率', c.value, '%', peiSource(family)), reading('initialRate', '初速', c.extra!, 'mM/h', peiSource(family))] : [product(c.value, 'mM', peiSource(family), c.exact === false ? 'read-from-figure' : 'reported', dose ? 30 : undefined)]
  }))
  return task('r2', donor ? 'r2-donor' : 'r2-' + family, title,
    donor ? '各组均使用槲皮素与糖基转移酶 AtUGT78D2。按各组标签选择起始供体和再生酶。' :
      '底物为槲皮素。共同条件沿用对应实验系列。' + (family === 'dose' ? '固定 AtUGT78D2 为 70 mU/mL。' : family === 'ugt' ? '固定 GmSUS 为 120 mU/mL。' : ''),
    donor ? 'pei-table1-hplc' : 'pei-hplc', donor ? 'pei-table1-early-and-final' : dose ? 'pei-30min' : 'pei-series-endpoint', groups, 'explore', !donor && family !== 'dose')
})
const strains = niuStrains.map(c => ({ id: c.id, plan: c.id, label: c.name, readings: [product(c.value, 'g/L', c.id === 'strain-BSCG' ? 'Niu 2024 · 图 1' : 'Niu 2024 · 图 4')] }))
const feed = feedCases.map(c => ({ id: c.id, plan: c.id, label: c.dose + ' g/L 槲皮素', readings: [
  product(c.concentration, 'g/L', 'Niu 2024 · 图 5', 'reported', 2880),
  reading('residual', '剩余槲皮素', c.residual, 'g/L', 'Niu 2024 · 图 5', 'reported', 2880),
  reading('molarShare', '异槲皮苷摩尔占比', c.yield, '%', 'Niu 2024 · 图 5', 'reported', 2880),
]}))
const rutin = { id: 'rutin-time', label: '芦丁水解，55°C、pH 6.5', readings: [60, 240].flatMap((time, i) => [
  product([18.25, 19.87][i], 'mM', 'Zhang 2015 · 图 5 与正文', 'reported', time),
  reading('yield', '目标产物摩尔得率', [91.25, 99.35][i], '%', '按初始 20 mM 芦丁换算', 'reported', time),
])}
const r3Options = Object.entries(zhangFamilies).filter(([family]) => family !== 'wang-enzyme').map(([family, title]) => task(
  'r3', 'r3-' + family, title, family === 'scope' ? '三种底物各 5 mM，使用同一种 α-L-鼠李糖苷酶。' : '用 pNP-Rha 测酶活，检测对硝基苯酚。',
  family === 'scope' ? 'zhang-rhamnose' : 'zhang-405nm', 'zhang-series-endpoint',
  zhangChoices.filter(c => c.family === family).map(c => ({ id: c.id, plan: c.id, label: c.name,
    readings: [reading('activity', family === 'scope' ? '鼠李糖释放比例' : '相对酶活', c.value, '%', 'Zhang 2015 · ' + (family === 'scope' ? '表 1' : '图 2'), c.exact === false ? 'read-from-figure' : 'reported')] })), 'explore', true))
export const tasks: Task[] = [
  task('r1-a', 'r1-a-standard', '制备并鉴定异槲皮苷（2011 文献存档）', '从槲皮素开始，完成保护、糖基化和结构鉴定。', 'kajjout-structure', 'isolated-product', [synthesis[0]], 'standard'),
  task('r1-a', 'r1-a-map-standard', '按路线图制备并鉴定异槲皮素', '槲皮素 → 选择性保护（180°C、5 min）→ 糖基化 → 脱保护。操作量未披露处仅作过程示意。', 'bouktaib-structure', 'isolated-product', [
    { id: 'scheme-2002', plan: 'scheme-2002', label: '指定图示的异槲皮素制备分支', readings: [
      reading('glycosylationYield', '糖基化中间体分离收率', 54, '%', 'Bouktaib 2002 · 正文，化合物 6'),
      reading('deprotectionYield', '脱保护后分离收率', 86, '%', 'Bouktaib 2002 · 正文，异槲皮素 3；非全路线总收率'),
      reading('nmrAnomeric', '糖的异头氢 δ', 5.23, 'ppm', 'Bouktaib 2002 · 注 32'),
      reading('nmrCoupling', '异头氢偶合常数', 7.7, 'Hz', 'Bouktaib 2002 · 注 32'),
      reading('mass', 'ESI-MS [M+H]⁺', 465, 'm/z', 'Bouktaib 2002 · 注 32；非高分辨质谱')
    ]}
  ], 'standard'),
  task('r1-a', 'r1-a-compare', '保护策略与区域选择性', '从不同保护反应开始，分离并查看中间体鉴定记录，再预测和检验糖基连接位置。', 'kajjout-structure', 'isolated-product', synthesis),
  task('r1-b', 'r1-b-standard', '用两套方法检测水解产物', '芦丁在 2.5% 磷酸条件下水解。', 'wang-dual-hplc', 'wang-20h', acids.filter(c => c.id === 'p25'), 'standard'),
  task('r1-b', 'r1-b-acids', '为目标产物选择酸条件', '同一批芦丁，70°C、120 rpm、20 h。所有选定条件同时水浴，分别编号取样。', 'wang-dual-hplc', 'wang-20h', acids),
  task('r2', 'r2-standard', '完成一次双酶糖基化', '槲皮素、UDP、蔗糖和两种酶。35°C，30 min。', 'pei-hplc', 'pei-30min', enzymeTasks.find(t => t.id === 'r2-dose')!.groups.filter(c => c.id === 'dose-120'), 'standard'),
  ...enzymeTasks,
  task('r2', 'r2-fed', '16 h 分批加料演示', '独立 1 mL 配方，35°C、150 rpm，500 mM 蔗糖、8% DMSO。', 'pei-hplc', 'pei-fed16h', [
    { id: 'fed-16h', plan: 'fed-16h', label: '16 h 分批加料', readings: [product(3.83, 'g/L', 'Pei 图 3'), reading('conversion', '摩尔转化率', 94.3, '%', 'Pei 图 3')] }
  ], 'explore', true),
  task('r2-extension', 'r2-extension-standard', '摇瓶投料与检测', 'BS400G，加入 8 g/L 槲皮素。', 'niu-hplc', 'niu-48h', feed.filter(c => c.id === 'feed-8'), 'standard'),
  task('r2-extension', 'r2-extension-strains', '比较预配菌株', '用原研究的同系列样品比较异槲皮苷。', 'niu-hplc', 'niu-strain-endpoint', strains.filter(c => !['strain-BSCG', 'strain-BS400G'].includes(c.id))),
  task('r2-extension', 'r2-extension-strain-pair', '比较 BS306G 与 BS400G', '两株使用原研究的比较条件。', 'niu-hplc', 'niu-strain-endpoint', strains.filter(c => ['strain-BS306G', 'strain-BS400G'].includes(c.id))),
  task('r2-extension', 'r2-extension-feed', '为 BS400G 选择投料量', '固定预配 BS400G，比较终点产物和剩余底物。', 'niu-hplc', 'niu-48h', feed),
  task('r3', 'r3-standard', '芦丁水解与取样', '加入 α-L-鼠李糖苷酶，按时取样、终止和检测。', 'zhang-hplc', 'zhang-60-240', [rutin], 'standard'),
  task('r3', 'r3-time', '选择芦丁水解终点', '20 mM 芦丁，55°C、pH 6.5。比较 60 与 240 min。', 'zhang-hplc', 'zhang-60-240', [rutin]),
  ...r3Options,
]
export const courseRoutes = Object.keys(routeIds).map(id => {
  const route = routeById(routeIds[id as CourseRoute])
  return { id, label: ({ 'r1-a': 'R1 化学糖基化', 'r1-b': 'R2 化学水解', r2: 'R3 双酶糖基化', 'r2-extension': 'R3 拓展 · 工程菌全细胞转化', r3: 'R4 单酶水解' } as Record<string, string>)[id],
    citation: id === 'r1-a' ? 'Bouktaib 等 2002 · 指定路线图与原文' : route.citation, doi: id === 'r1-a' ? '10.1016/S0040-4039(02)01264-9' : route.doi, principle: route.principle,
    sourceId: ({ r2: 'Pei2019', 'r2-extension': 'Niu2024', r3: 'Zhang2015' } as Record<string, string>)[id] }
})
export function taskFor(id: string) { return tasks.find(t => t.id === id) }
export function conditionFor(task: Task, id: string) { return task.groups.find(c => c.id === id) }
export function nextTask(taskId: string, conditionId: string): string | undefined {
  if (taskId === 'r2-donor' && conditionId === donorIds[2]) return 'r2-dose'
  // 独立的温度数据绝不从其他系列继承酶用量。
  if (taskId === 'r2-extension-strain-pair' && conditionId === 'strain-BS400G') return 'r2-extension-feed'
}
export function validatePlan(input: unknown, runId: string): { plan: Plan; task: Task } {
  if (!input || typeof input !== 'object') throw Error('未收到本轮方案。')
  const plan = input as Plan, task = taskFor(plan.taskId)
  if (!task || plan.runId !== runId || ![catalogVersion, ...compatibleCatalogVersions].includes(plan.catalogVersion) || (plan.catalogVersion === 'course-3' && task.id === 'r1-a-map-standard') || plan.routeId !== task.route || plan.mode !== task.mode ||
     plan.methodId !== task.methodId || plan.samplingPlanId !== task.samplingPlanId) throw Error('这轮方案与实验台版本不一致。请返回设计页。')
  if (plan.catalogVersion === catalogVersion && task.operationRevision && plan.operationRevision !== task.operationRevision) throw Error('当前实验需要新版实体操作方案，请返回准备页另开本次实验；旧记录仍可查看。')
  if (!Array.isArray(plan.groups) || !plan.groups.length || plan.groups.length > task.groups.length ||
     plan.groups.some(g => !g || typeof g.sampleId !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(g.sampleId) || !conditionFor(task, g.conditionId)) ||
     new Set(plan.groups.map(g => g.sampleId)).size !== plan.groups.length ||
     new Set(plan.groups.map(g => g.conditionId)).size !== plan.groups.length ||
     !plan.groups.some(g => g.sampleId === plan.representativeSampleId)) throw Error('请返回设计页检查样品和代表管。')
  const goal = plan.goal && typeof plan.goal.metric === 'string' ?
    { metric: plan.goal.metric.slice(0, 40), minimum: Number.isFinite(plan.goal.minimum) ? plan.goal.minimum : undefined } : undefined
  return { task, plan: { runId, routeId: task.route, taskId: task.id, mode: task.mode, catalogVersion: plan.catalogVersion, goal, ...(plan.catalogVersion === catalogVersion && task.operationRevision ? { operationRevision: task.operationRevision } : {}),
    context: plan.context && ['glycosylation', 'hydrolysis', 'biocatalysis'].includes(plan.context.comparisonId) ? { comparisonId: plan.context.comparisonId, parentRunId: typeof plan.context.parentRunId === 'string' ? plan.context.parentRunId.slice(0, 80) : undefined, ...(typeof plan.context.inquiryId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(plan.context.inquiryId) ? { inquiryId: plan.context.inquiryId } : {}) } : undefined,
    methodId: task.methodId, samplingPlanId: task.samplingPlanId, groups: plan.groups.map(g => ({ conditionId: g.conditionId, sampleId: g.sampleId })), representativeSampleId: plan.representativeSampleId } }
}
