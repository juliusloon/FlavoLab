import type { Instruction, Physical } from './direct.ts'
import { step } from './instruction.ts'
export const feedLots = [
  { id: 'quercetin', name: '槲皮素', kind: 'solid', steps: ['chem-a-protect'] },
  { id: 'ph2ccl2', name: '二氯二苯甲烷', kind: 'liquid', steps: ['chem-a-protect'] },
  { id: 'dmf', name: 'DMF', kind: 'liquid', steps: ['chem-a-setup'] },
  { id: 'donor', name: '四乙酰溴代葡萄糖', kind: 'solid', steps: ['chem-a-setup'] },
  { id: 'k2co3', name: '碳酸钾', kind: 'solid', steps: ['chem-a-setup'] },
  { id: 'meoh', name: '无水甲醇', kind: 'liquid', steps: ['chem-a-9'] },
  { id: 'naome', name: '预配甲醇钠／甲醇', kind: 'liquid', steps: ['chem-a-9'] },
  { id: 'protected', name: '本组干燥保护中间体', kind: 'solid', steps: ['chem-a-setup'] },
  { id: 'nmr-solid', name: '本组独立核磁固体份', kind: 'solid', steps: ['chem-a-nmr-solid'] },
  { id: 'resin', name: '氢型离子交换树脂', kind: 'solid', steps: ['chem-a-9'] },
] as const
export function addPreparedFeed(key: typeof feedLots[number]['id']): Instruction[] {
  const lot = feedLots.find(x => x.id === key)!, id = 'chem:feed:' + key
  return [step('drop', id, '拿起本组 ' + lot.name + ' 分装管，对准反应瓶', 'chem:feed:pour-seat', '本组预分装教学物料，具体质量或体积未披露；逐项手动转移，不虚构称量值。'),
    { ...step('hold', id, '手动加入本组 ' + lot.name, undefined, '观察物料进入本组反应瓶。流动示意不等于已知实际投料量或实验产率。'), motion: 'reagent-pour', focus: [id, 'chem:flask'] },
    step('drop', id, '将 ' + lot.name + ' 空分装管归位', 'chem:feed:rest:' + key)]
}
export function feedGuard(p: Physical, w: Instruction): string | null {
  if (w.source === 'chem:feed:protected' && !p.processed['chem:a:protected']) return '先分离并收集本组保护中间体。'
  if (w.motion === 'reagent-pour' && p.locations[w.source] !== 'chem:feed:pour-seat') return '先将本组分装管拿到反应瓶加样口上方。'
  if (w.motion === 'reagent-pour' && p.processed['feed:' + w.source]) return '本组分装物料已经加入，不能重复投料。'
  return null
}
export function commitFeed(p: Physical, w: Instruction) { if (w.motion === 'reagent-pour') p.processed['feed:' + w.source] = ['本组预分装物料已手动加入', '定性教学加样；用量未披露'] }
