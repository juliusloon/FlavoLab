import type { Physical } from './direct.ts'

export type Consumables = { tipsIssued: number; tipsDiscarded: number; cleanTray: number; wasteBin: number }
export const cleanTipCapacity = 24, wasteTipCapacity = 96, tipLength = 0.045, tipRadius = 0.0045
export function consumables(p: Physical): Consumables {
  return p.consumables ??= {
    tipsIssued: p.events.filter(e => e.target === 'tipbox' && /^tool:P(20|200)$/.test(e.source)).length,
    tipsDiscarded: p.events.filter(e => e.target === 'waste' && /^tool:P(20|200)$/.test(e.source)).length,
    cleanTray: 0, wasteBin: 0,
  }
}
export function cleanTipsUsed(c: Consumables) { return c.tipsIssued - c.cleanTray * cleanTipCapacity }
export function wasteTipsStored(c: Consumables) { return c.tipsDiscarded - c.wasteBin * wasteTipCapacity }
/** 掉落的枪头水平静置在现有的 140 x 100 x 130 mm 空心盒中。
 * 与装配枪头相同的 45 mm 外壳。八层，2 mm 间隙；4 mm 底板。
 */
export function wasteTipSeat(index: number): [number, number, number] {
  if (!Number.isInteger(index) || index < 0 || index >= wasteTipCapacity) throw Error('废弃枪头盒位置超出容量，需先更换内盒。')
  return [index % 2 ? 0.030 : -0.030, 0.0085 + Math.floor(index / 12) * 0.011, -0.050 + (Math.floor(index / 2) % 6) * 0.020]
}
