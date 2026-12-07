import type { LabStep } from './types.ts'
const purposes: Record<string, string> = {
  'buffer': '建立稳定的pH环境，使酶在对应条件下工作。',
  'quercetin': '加入槲皮素，作为糖基化反应底物。',
  'rutin': '加入芦丁，通过选择性脱鼠李糖生成异槲皮苷。',
  'sucrose': '提供葡萄糖供体，支持UDP-葡萄糖循环再生。',
  'udp': '加入UDP，供双酶体系循环利用。',
  'ugt': '加入糖基转移酶，催化槲皮素糖基化。',
  'sus': '加入蔗糖合酶，支持糖供体再生。',
  'water': '补足体系体积，使最终浓度符合配方。',
  'dmso': '加入助溶剂，帮助底物分散；按本路线配比核对。',
  'enzyme': '最后加入鼠李糖苷酶，以加酶并混匀定义反应起点。',
  'medium': '加入培养基，为工程菌提供营养。',
  'medium-topup': '补足培养基体积，为后续接种留出体积。',
  'inoculum': '接入BS400G种子液，由工程菌完成全细胞转化。',
  'feed': '投入槲皮素，为工程菌提供糖基化底物。',
  'quench': '加入甲醇终止反应，保留取样时刻的组成。',
  'reconstitute': '以甲醇复溶干燥样品，便于后续分析。',
  'mix': '使反应组分分布均匀，准备恒温反应。',
  'place': '将容器稳定装入设备，使其接受设定的培养或反应条件。',
}
export function purpose(step: LabStep): string {
  const key = step.id.slice(3)
  if (purposes[key]) return purposes[key]
  if (key.startsWith('sample')) return '取出该时间点的独立样品，保留编号，比较反应进程。'
  if (key.startsWith('heat')) return '独立终止已取出的样品，防止其继续反应；主反应另行计时。'
  if (key.includes('filter')) return '将样品转入独立进样瓶，避免样品混淆和颗粒进入分析系统。'
  if (key === 'prepare' || key.includes('preparation')) return '核对样品前处理与分析交接，不将未报道参数写成文献方法。'
  if (key === 'hplc') return '核对色谱方法，比较对应条件的文献定量结果。'
  if (key === 'lcms') return '结合标准品与质荷比证据，支持目标产物身份判断。'
  if (key === 'tlc') return '比较标准品与样品斑点，观察底物和产物的差异。'
  if (step.kind === 'timeline') return '按文献条件推进培养或反应时间，到点后仍需独立取样。'
  if (step.kind === 'settings') return '核对本路线条件，避免把不同规模和方法的参数混用。'
  return '整理操作记录，将本次路线与对应文献结果对照。'
}
