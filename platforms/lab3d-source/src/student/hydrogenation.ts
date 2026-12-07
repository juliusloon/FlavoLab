import type { Instruction, Physical } from './direct.ts'
import { step } from './instruction.ts'
/** 装置教学 SOP：HKUST Tong 实验室，Hydrogenation.pdf，pp.1–2。
 * 描述 Pd/C 气球操作，而非 Bouktaib 2002 的底物配方或 Pd(OH)2/C
 * 动力学。不推断压力、投料量、溶剂量或时间。
 * https://rtong.people.ust.hk/Hydrogenation.pdf */
export const hydrogenationInstructions: Instruction[] = [
  step('panel','a-map-deprotect','核对氢解分支与教学装置边界',undefined,'主图规定 H₂ / Pd(OH)₂/C；本装置补全通气、隔离和停机操作，原文未披露的反应时长、压力和投料量保持未知。糖乙酰基另行处理，不由氢解直接去除。'),
  step('drop','chem:flask','将本组反应瓶放稳于氢解搅拌位','chem:stir-seat'),
  step('tap','chem:h2:seal','装好双口气路适配器'),
  step('tap','chem:h2:inert','打开惰性气体支路，氢气支路保持关闭'),
  step('hold','chem:h2:purge','先建立反应瓶内的惰性环境',undefined,'气路抽换过程压缩示意，真空度与实际用时未披露。'),
  step('hold','chem:h2:catalyst','在惰性环境中加入预润湿催化剂浆料',undefined,'领取按实验方案准备的 Pd(OH)₂/C 湿浆。本资料未披露质量；本操作不生成虚构称量或催化剂配比。'),
  step('hold','chem:h2:stir','启动惰性环境中的反应液搅拌'),
  ...[1, 2, 3].map(i => step('hold','chem:h2:purge','搅拌下进行第 '+i+' 次惰性气体置换',undefined,'先让反应液搅拌，再示意排除液体与瓶内空气；不给未经核实的真空度与持续时间。')),
  step('tap','chem:h2:inert','关闭惰性气体供气，隔离两条供气支路'),
  step('tap','chem:h2:hydrogen','接入已隔离的氢气气球支路'),
  ...[1, 2, 3].map(i => step('hold','chem:h2:purge','进行第 '+i+' 次氢气置换',undefined,'不把气球装置替代成未经文献确认的高压反应釜。')),
  step('panel','a-map-h2-end','收到本步反应结束的交接记录',undefined,'氢解的实际终点由确认过的方法或分析记录给出；资料未披露时长，不设置 12 h 等替代数值。'),
  step('tap','chem:h2:hydrogen','关闭并隔离氢气气球'),
  step('tap','chem:h2:inert','打开惰性气体支路，开始氢解后置换'),
  step('hold','chem:h2:purge','完成反应后惰性气体置换，氢气支路保持隔离'),
  step('tap','chem:h2:inert','关闭惰性气体供气'),
  step('tap','chem:h2:stir','停止搅拌，准备后处理'),
  step('tap','chem:h2:seal','取下气路适配器，保留湿润催化剂'),
  step('drop','chem:flask','把本组反应瓶移回后处理支撑圈','chem:flask-rest'),
]
export function hydrogenationGuard(p: Physical, w: Instruction): string | null {
  if (w.source === 'a-map-h2-end' && (!p.fields['h2:hydrogen-on'] || !p.fields['h2:stirring'] || !p.processed['h2:hydrogen-purged'])) return '先完成气路置换并保持搅拌，才能接收反应终点交接。'
  if (!w.source.startsWith('chem:h2:')) return null
  const f = p.fields
  if (w.source === 'chem:h2:seal' && !w.text.includes('取下') && p.locations['chem:flask'] !== 'chem:stir-seat') return '先将反应瓶放稳于氢解搅拌位。'
  if (w.source !== 'chem:h2:seal' && (!f['h2:sealed'] || p.locations['chem:flask'] !== 'chem:stir-seat')) return '气路适配器尚未闭合，或反应瓶不在搅拌位。'
  if (w.source === 'chem:h2:hydrogen' && !w.text.startsWith('关闭') && (!f['h2:sealed'] || f['h2:inert-on'] || !p.processed['h2:wet-catalyst'] || !p.processed['h2:inert-purged'] || !f['h2:stirring'])) return '请先密闭气路、完成惰性置换并加入湿润催化剂，再隔离惰性气体支路。'
  if (w.source === 'chem:h2:inert' && !w.text.startsWith('关闭') && (f['h2:hydrogen-on'] || f['h2:hydrogen-connected'])) return '先关闭氢气支路，再切换惰性气体。'
  if (w.source === 'chem:h2:catalyst' && (!f['h2:inert-on'] || (f['h2:hydrogen-on'] || f['h2:hydrogen-connected']) || !p.processed['h2:prime-purged'])) return '催化剂浆料只在惰性气体环境、氢气支路关闭时加入。'
  if (w.source === 'chem:h2:seal' && w.text.includes('取下') && (f['h2:hydrogen-on'] || f['h2:inert-on'] || f['h2:stirring'] || !p.processed['h2:post-purged'])) return '先停气、完成反应后置换并停止搅拌，再拆卸适配器。'
  if (w.source === 'chem:h2:stir' && w.kind === 'hold' && (!f['h2:inert-on'] || (f['h2:hydrogen-on'] || f['h2:hydrogen-connected']) || !p.processed['h2:prime-purged'] || !p.processed['h2:wet-catalyst'])) return '先在惰性环境中加入湿润催化剂，再启动搅拌和液相置换。'
  if (w.source === 'chem:h2:purge' && (!f['h2:inert-on'] && !f['h2:hydrogen-on'] && !f['h2:hydrogen-connected'] || p.processed['h2:wet-catalyst'] && !p.processed['h2:reaction-ended'] && !f['h2:stirring'])) return '先确认供气支路；加入催化剂后的反应液应在搅拌下置换。'
  return null
}
export function commitHydrogenation(p: Physical, w: Instruction) {
  const f = p.fields, off = w.text.startsWith('关闭')
  if (w.source === 'chem:h2:seal') f['h2:sealed'] = w.text.includes('取下') ? 0 : 1
  if (w.source === 'chem:h2:inert') f['h2:inert-on'] = off ? 0 : 1
  if (w.source === 'chem:h2:hydrogen') {
    f['h2:hydrogen-connected'] = off ? 0 : 1
    f['h2:hydrogen-on'] = 0
  }
  if (w.source === 'chem:h2:catalyst') {
    p.processed['h2:wet-catalyst'] = ['Pd(OH)₂/C 预润湿浆料；质量未披露']
    f['h2:inert-cycles'] = 0
    delete p.processed['h2:inert-purged']
  }
  if (w.source === 'chem:h2:purge') {
    const gas = f['h2:hydrogen-connected'] ? 'hydrogen' : p.processed['h2:reaction-ended'] ? 'post' : p.processed['h2:wet-catalyst'] ? 'inert' : 'prime'
    const key = 'h2:' + gas + '-cycles'
    f[key] = (f[key] ?? 0) + 1
    if (gas === 'hydrogen') f['h2:hydrogen-on'] = 1
    if (f[key] >= (gas === 'prime' || gas === 'post' ? 1 : 3)) p.processed['h2:' + gas + '-purged'] = ['已完成教学置换动作；实际压力和用时未披露']
  }
  if (w.source === 'chem:h2:stir') f['h2:stirring'] = w.kind === 'hold' ? 1 : 0
  if (w.source === 'a-map-h2-end') p.processed['h2:reaction-ended'] = ['反应终点交接；实际时长未披露']
}
