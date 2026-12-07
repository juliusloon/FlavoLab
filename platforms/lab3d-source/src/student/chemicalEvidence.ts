import { synthesisPlan } from './chemistry.ts'

/** 转录的峰表，非凭空编造的原始谱图。来源：Kajjout & Rolando 2011。 */
export function protectionEvidence(planId?: string, firstProtection = false) {
  const id = firstProtection && planId === 'position-7' ? 'position-3' : planId
  const plan = synthesisPlan(id)
  if (plan.position === '5-O') return { structure: 'protected-benzyl', name: plan.start, section: '§4.3.1', solvent: 'CDCl3',
    peaks: 'δ 4.96、5.01、5.12、5.25（各 s，2H）；芳香区 δ 7.21–7.45（m，20H）。',
    note: '四组苄基亚甲基信号与芳香氢积分支持苄基保护。具体位置须与结构参照和完整表征综合比较，不能仅凭这一段峰表确定。' }
  if (plan.position === '7-O') return { structure: 'protected-ketal-benzyl', name: plan.start, section: '§4.4.1', solvent: 'CDCl3',
    peaks: 'δ 4.98（s，2H）；芳香区 δ 7.41–7.48（m，10H）、7.60–7.65（m，5H）。',
    note: '本步新增苄基亚甲基信号。结合已分离起始物及完整表征，比较后续苄基保护产物。' }
  return { structure: 'protected-ketal', name: plan.start, section: '§4.2.1', solvent: 'DMSO-d6',
    peaks: 'δ 6.20（d，J = 1.9 Hz，1H）、6.47（d，J = 1.9 Hz，1H）、7.44–7.58（m，10H）。',
    note: '新增二苯基芳香氢信号支持保护基引入；保护位置须结合结构参照及完整表征判断。' }
}
