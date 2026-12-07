import type { LabRoute, SampleResult } from './types.ts'

type Choice = { id: string; name: string; family: string; value: number; extra?: number; exact?: boolean }
const choices = (family: string, rows: Array<[string, string, number, number?]>, exact = true): Choice[] => rows.map(([id, name, value, extra]) => ({ id, name, family, value, extra, exact }))

export const peiChoices=[
  ...choices('synthase', [['synthase-gmsus', 'GmSUS', 360], ['synthase-sus3', 'SUS3', 30], ['synthase-acsus', 'AcSUS', 30]], false),
  ...choices('dose', [['dose-12', '12 mU/mL', 0.056], ['dose-60', '60 mU/mL', 0.23], ['dose-120', '120 mU/mL', 0.45], ['dose-180', '180 mU/mL', 0.49], ['dose-240', '240 mU/mL', 0.53]]),
  ...choices('ugt', [['ugt-7', '7 mU/mL', 0.11], ['ugt-35', '35 mU/mL', 0.32], ['ugt-70', '70 mU/mL', 0.45], ['ugt-140', '140 mU/mL', 0.52], ['ugt-350', '350 mU/mL', 0.57]]),
  ...choices('control', [['control-off', 'UDP-葡萄糖 · 不加再生酶', 64.8, 4.1], ['control-on', 'UDP-葡萄糖 · 加再生酶', 98.4, 4.8], ['control-udp', 'UDP · 加再生酶', 96.8, 1.9]]),
  ...choices('temperature', [['temp-25', '25°C', 0.29], ['temp-30', '30°C', 0.55], ['temp-35', '35°C', 0.75], ['temp-40', '40°C', 0.85], ['temp-45', '45°C', 0.66]], false),
  ...choices('buffer', [['phosphate-7', '磷酸盐 pH 7.0', 0.47], ['phosphate-7.5', '磷酸盐 pH 7.5', 0.55], ['phosphate-8', '磷酸盐 pH 8.0', 0.45], ['tris-7', 'Tris-HCl pH 7.0', 0.31], ['tris-7.5', 'Tris-HCl pH 7.5', 0.51], ['tris-8', 'Tris-HCl pH 8.0', 0.51], ['tris-8.5', 'Tris-HCl pH 8.5', 0.38], ['tris-9', 'Tris-HCl pH 9.0', 0.35]], false),
  ...choices('solvent', [['dmso-1', '1% DMSO', 0.34], ['dmso-2', '2% DMSO', 0.45], ['dmso-3', '约 3% DMSO', 0.55], ['dmso-10', '10% DMSO', 0.64], ['dmso-15', '15% DMSO', 0.51], ['dmso-20', '20% DMSO', 0.33]], false),
  ...choices('substrate', [['quercetin-0.1', '0.1 mM', 0.06], ['quercetin-0.5', '0.5 mM', 0.34], ['quercetin-1', '1 mM', 0.63], ['quercetin-1.5', '1.5 mM', 0.64], ['quercetin-2', '2 mM', 0.46], ['quercetin-3', '3 mM', 0.26], ['quercetin-5', '5 mM', 0.19]], false),
]
export const peiFamilies: Record<string, string> = { synthase: '比较蔗糖合酶种类', dose: '比较再生酶用量', ugt: '比较糖基转移酶用量', control: '比较糖供体与再生酶', temperature: '比较温度', buffer: '比较缓冲液与 pH', solvent: '比较 DMSO 浓度', substrate: '比较槲皮素投料量' }
export const peiChoice = (id?: string) => peiChoices.find(choice => choice.id === id)
export const peiSource = (family: string) => {
  if (family === 'synthase') return 'Pei 2019 · 图 1b，按图读取约值'
  if (family === 'control') return 'Pei 2019 · 表 1'
  if (family === 'dose' || family === 'ugt') return 'Pei 2019 · 表 2'
  return 'Pei 2019 · 图 2，按坐标读取约值'
}

export const niuStrains=[
  ...choices('strain', [['strain-BSCG', 'BSCG 起始菌株', 0.37], ['strain-BS221G', 'BS221G 对照', 1.64], ['strain-BS300G', 'BS300G', 2.21, 179.4], ['strain-BS301G', 'BS301G', 1.96, 191.3], ['strain-BS302G', 'BS302G', 1.87, 211.2], ['strain-BS303G', 'BS303G', 2.45, 127.4], ['strain-BS304G', 'BS304G', 2.17, 146.3], ['strain-BS305G', 'BS305G', 2.55, 110.3], ['strain-BS306G', 'BS306G', 3.58, 31.4], ['strain-BS400G', 'BS400G', 5.83]]),
]
export const niuStrain = (id?: string) => niuStrains.find(choice => choice.id === id)

export const zhangChoices=[
  ...choices('scope', [['scope-rutin', '芦丁', 97.4], ['scope-hesperidin', '橙皮苷', 72.1], ['scope-naringin', '柚皮苷', 35.2]]),
  ...choices('zhang-ph', [['zhang-ph-5.5', 'pH 5.5', 90.5], ['zhang-ph-6', 'pH 6.0', 95.8], ['zhang-ph-6.5', 'pH 6.5', 97.8], ['zhang-ph-7', 'pH 7.0', 91.2]]),
  ...choices('zhang-ph', [[3, 3], [3.5, 7], [4, 19], [4.5, 35], [5, 65], [7.5, 63], [8, 41], [8.5, 18], [9, 7]].map(([ph, activity]) => ['zhang-ph-' + ph, 'pH ' + ph, activity]), false),
  ...choices('zhang-temp', [[20, 20], [25, 21], [30, 27], [35, 44], [40, 58], [45, 70], [50, 94], [55, 98], [60, 88], [65, 56], [70, 31], [75, 17], [80, 12]].map(([temperature, activity]) => ['zhang-temp-' + temperature, temperature + '°C', activity]), false),
  ...choices('wang-enzyme', [['wang-hesperidinase-12', '橙皮苷酶 · 12 h', 43.21, 58.10], ['wang-snailase-12', '蜗牛酶 · 12 h', 3.07, 96.39], ['wang-cellulase-36', '纤维素酶 T2440 · 36 h', 0, 30.89]]),
  ...choices('wang-enzyme',[
    ['wang-hesperidinase-24', '橙皮苷酶 · 24 h', 38, 74.5], ['wang-hesperidinase-36', '橙皮苷酶 · 36 h', 26, 73], ['wang-hesperidinase-48', '橙皮苷酶 · 48 h', 11, 43],
    ['wang-snailase-24', '蜗牛酶 · 24 h', 0, 50], ['wang-snailase-36', '蜗牛酶 · 36 h', 0, 26], ['wang-snailase-48', '蜗牛酶 · 48 h', 0, 25],
    ['wang-cellulase-12', '纤维素酶 T2440 · 12 h', 0, 21], ['wang-cellulase-24', '纤维素酶 T2440 · 24 h', 0, 24], ['wang-cellulase-48', '纤维素酶 T2440 · 48 h', 0, 26],
  ], false),
]
export const zhangFamilies: Record<string, string> = { scope: '比较不同底物', 'zhang-ph': '比较 pH 对酶活的影响', 'zhang-temp': '比较温度对酶活的影响', 'wang-enzyme': '比较三种粗酶' }
export const zhangChoice = (id?: string) => zhangChoices.find(choice => choice.id === id)
export const zhangStudyOptions = [
  { id: 'zhang-peaks', name: '标准品与 0、30、90 分钟色谱' },
  ...Object.keys(zhangFamilies).flatMap(family => zhangChoices.filter(c => c.family === family).sort((a, b) => Number(a.id.split('-').at(-1)) - Number(b.id.split('-').at(-1)))),
]

export function casePanels(route: LabRoute, plan: string): LabRoute | undefined {
  const choice = zhangChoice(plan)
  if (route.id !== 'R2' || (!choice && plan !== 'zhang-peaks')) return
  const scope = choice?.family === 'scope'
  const wang = choice?.family === 'wang-enzyme'
  const peaks = plan === 'zhang-peaks'
  let source = 'Zhang 2015 · 图 2'
  if (wang) source = 'Wang 2011 · 图 3–4'
  else if (peaks) source = 'Zhang 2015 · 图 4'
  else if (scope) source = 'Zhang 2015 · 表 1'
  let samples = '显色底物 pNP-Rha · ' + choice?.name
  if (peaks) samples = '芦丁反应样品 · 标准品、0、30、90 分钟'
  else if (scope) samples = '选择的底物：' + choice.name
  else if (wang) samples = '芦丁 · ' + choice.name
  let conditions = '保持显色底物不变，在所选温度或 pH 下读取相对酶活。'
  if (peaks) conditions = '用同一检测方法对照标准品与各时点样品。'
  else if (scope) conditions = '底物 5 mM、pH 6.5、5% DMSO、55°C、120 分钟。'
  else if (wang) conditions = '按所选酶和时点观察两种产物，保留图 3–4 的得率口径。'
  if (peaks) {
    const steps = route.steps.map(step => {
      let time: string | undefined
      if (step.id.endsWith('60')) time = '60'
      else if (step.id.endsWith('240')) time = '240'
      else if (step.id === 'r2-run') time = '60'
      const next = time === '60' ? '30' : '90'
      if (step.id === 'r2-conditions' && step.kind === 'settings') return { ...step, reference: 'Zhang 图 4：标准品与 0、30、90 分钟色谱。', fields: step.fields.map(field => field.key === 'duration' ? { ...field, expected: 90 } : field) }
      if (!time) return step
      const replace = (value: string) => value.replaceAll(time, next)
      const translated = { ...step, id: replace(step.id), title: replace(step.title), instruction: replace(step.instruction), reference: 'Zhang 2015 · 图 4，' + next + ' 分钟样品。' }
      if (step.kind === 'transfer') return { ...step, ...translated, formula: replace(step.formula) }
      if (step.kind === 'timeline') return { ...step, ...translated, timeLabel: replace(step.timeLabel) }
      return translated
    })
    return {
      ...route,
      shortName: 'R4 酶水解 · 峰判读',
      principle: samples + '。' + conditions,
      steps,
      hplc: { ...route.hplc, results: [0, 30, 90].map(time => ({ sample: 'R2-' + time + 'min', peaks: [], productConcentrationMm: null, conversionPercent: null, evidenceLabel: source })) },
    }
  }
  const stages = [
    ['prepare', '确认底物和分组', samples + '。' + conditions],
    ['run', '完成本组反应', conditions],
    ['review', '登记检测读数', scope ? '登记释放的鼠李糖比例。' : wang ? '登记异槲皮苷和槲皮素的比较结果。' : '登记显色反应的相对酶活。'],
  ]
  return {
    ...route,
    shortName: peaks ? 'R4 酶水解 · 峰判读' : 'R4 酶水解 · ' + (choice?.name ?? ''),
    principle: samples + '。' + conditions,
    steps: [...stages.map(([key, title, instruction]) => ({ id: 'study:' + key, kind: 'action' as const, title, instruction, reference: source, focus: ['terminal'], actions: [title] })), route.steps.at(-1)!],
    hplc: { ...route.hplc, results: [] },
  }
}

export function peiResult(choice: Choice): SampleResult {
  return {
    sample: 'R1-30min',
    peaks: [],
    ...(choice.family === 'synthase' ? { productConcentrationGL: choice.value / 1000 } : {}),
    productConcentrationMm: choice.family === 'control' || choice.family === 'synthase' ? null : choice.value,
    conversionPercent: choice.family === 'control' ? choice.value : null,
    evidenceLabel: peiSource(choice.family),
  }
}
