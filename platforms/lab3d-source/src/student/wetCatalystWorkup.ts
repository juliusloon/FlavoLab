import type { Instruction, Physical } from './direct.ts'
import { step } from './instruction.ts'
/** HKUST Tong Hydrogenation SOP，Workup 2–5。装置/流路演示：
 * 此处不报告溶剂身份、用量、回收率与分离质量。 */
export const wetCatalystInstructions: Instruction[] = [
  step('tap','chem:pd:bed','检查预润湿硅藻土滤层和独立接收瓶',undefined,'本组滤层已预润湿。下方接收瓶保留含产物的滤液；含钯固体始终保持湿润。'),
  step('drop','chem:flask','手持本组反应瓶，对准过滤漏斗上方','chem:pd:pour-seat'),
  {...step('hold','chem:flask','缓慢倾倒反应混合物，观察滤液进入接收瓶',undefined,'演示固液流向，不把动画液面换算成回收率或实测体积。'),motion:'wet-catalyst-pour',focus:['chem:flask','chem:pd:funnel']},
  step('drop','chem:flask','将空反应瓶放回后处理支撑圈','chem:flask-rest'),
  step('drop','chem:pd:rinse','拿起本组洗液洗瓶，对准湿滤层','chem:pd:rinse-seat'),
  step('hold','chem:pd:rinse','用本组洗液冲洗湿滤饼，洗液并入产物滤液',undefined,'通用 SOP 使用与反应相同的适当溶剂。该文献分支未披露名称与体积，本段只示意已按方案准备的本组洗液，不提供可照搬的配方。'),
  step('drop','chem:pd:rinse','放回本组洗液洗瓶','chem:pd:rinse-rest'),
  step('drop','chem:pd:funnel','将湿滤层组件与产物接收瓶分离，移到含钯废物瓶上方','chem:pd:waste-seat'),
  step('drop','chem:pd:water','将去离子水洗瓶移到专用废物收集区','chem:pd:water-seat'),
  step('hold','chem:pd:water','向分离后的湿滤层加水，保持滤饼湿润',undefined,'加水在产物接收瓶分离后进行；不把这部分冲洗水混入产物滤液。'),
  step('hold','chem:pd:flush','将湿催化剂和滤助剂冲入专用含水废物瓶',undefined,'含钯固体与硅藻土单独收集；不得按普通滤膜或枪头废物处理。'),
  step('drop','chem:pd:water','放回去离子水洗瓶','chem:pd:water-rest'),
  step('drop','chem:pd:funnel','将冲洗后的过滤组件放回清理支架','chem:pd:filter-rest'),
  step('drop','chem:pd:waste-lid','盖好含钯废物瓶，保留含水状态','chem:pd:waste-close'),
  step('drop','chem:pd:receiver','收集同组产物滤液，移到后续纯化交接位','chem:pd:product-rest'),
]
export function wetCatalystGuard(p: Physical, w: Instruction): string | null {
  const tag = (key: string) => !!p.processed['pd:' + key]
  const location = p.locations['chem:pd:funnel']
  if (w.source === 'chem:pd:bed' && (!p.processed['h2:post-purged'] || p.fields['h2:sealed'] || p.fields['h2:hydrogen-on'] || p.fields['h2:inert-on'] || p.fields['h2:stirring'])) return '先完成停气、惰性置换并取下气路适配器，再准备过滤。'
  if (w.target === 'chem:pd:pour-seat' && !tag('bed-ready')) return '先确认湿润滤层与产物接收瓶。'
  if (w.motion === 'wet-catalyst-pour' && (!tag('bed-ready') || p.locations['chem:flask'] !== 'chem:pd:pour-seat' || !p.processed['h2:reaction-ended'])) return '先将本组已结束反应的样品对准湿润滤层。'
  if (w.source === 'chem:pd:rinse' && w.kind === 'hold' && (!tag('filtered') || location === 'chem:pd:waste-seat' || p.locations[w.source] !== 'chem:pd:rinse-seat')) return '先过滤反应液，保持产物接收瓶与滤层相接，再对准洗瓶合并洗液。'
  if (w.target === 'chem:pd:waste-seat' && !tag('rinsed')) return '先用本组洗液冲洗湿滤饼，收集产物洗液。'
  if ((w.source === 'chem:pd:water' || w.source === 'chem:pd:flush') && w.kind === 'hold' && (location !== 'chem:pd:waste-seat' || p.locations['chem:pd:water'] !== 'chem:pd:water-seat')) return '先将滤层与产物接收瓶分离，移到专用含钯废物瓶上方，并对准水洗瓶。'
  if (w.source === 'chem:pd:flush' && !tag('water-wet')) return '先向分离后的滤层加水，再处理湿催化剂。'
  if (w.target === 'chem:pd:filter-rest' && !tag('disposed')) return '先完成湿催化剂和滤助剂的专用收集。'
  if (w.target === 'chem:pd:waste-close' && (!tag('disposed') || location !== 'chem:pd:filter-rest')) return '先完成含钯固体收集并移开过滤组件，再盖好废物瓶。'
  if (w.source === 'chem:pd:receiver' && (!tag('rinsed') || !tag('waste-closed') || location !== 'chem:pd:filter-rest')) return '先分离过滤组件并处理湿催化剂，再交接产物滤液。'
  if (w.source === 'a-map-purify' && !tag('collected')) return '先收集同组产物滤液，再交接后续纯化。'
  return null
}
export function commitWetCatalyst(p: Physical, w: Instruction) {
  const tags: Record<string, string> = { 'chem:pd:bed': 'bed-ready', 'chem:pd:rinse': 'rinsed', 'chem:pd:water': 'water-wet', 'chem:pd:flush': 'disposed', 'chem:pd:waste-lid': 'waste-closed', 'chem:pd:receiver': 'collected' }
  const key = w.motion === 'wet-catalyst-pour' ? 'filtered' : w.kind !== 'drop' || w.source === 'chem:pd:receiver' || w.target === 'chem:pd:waste-close' ? tags[w.source] : undefined
  if (key && !p.processed['pd:' + key]) p.processed['pd:' + key] = [w.text, '定性流路示意；未产生实测质量、体积或回收率']
}
