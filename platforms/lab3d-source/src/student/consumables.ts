import type {Physical} from './direct.ts'

export type Consumables={tipsIssued:number;tipsDiscarded:number;cleanTray:number;wasteBin:number}
export const cleanTipCapacity=24,wasteTipCapacity=96,tipLength=.045,tipRadius=.0045
export function consumables(p:Physical):Consumables {
 return p.consumables??={
  tipsIssued:p.events.filter(e=>e.target==='tipbox'&&/^tool:P(20|200)$/.test(e.source)).length,
  tipsDiscarded:p.events.filter(e=>e.target==='waste'&&/^tool:P(20|200)$/.test(e.source)).length,
  cleanTray:0,wasteBin:0,
 }
}
export function cleanTipsUsed(c:Consumables){return c.tipsIssued-c.cleanTray*cleanTipCapacity}
export function wasteTipsStored(c:Consumables){return c.tipsDiscarded-c.wasteBin*wasteTipCapacity}
/** Fallen tips rest horizontally in the existing 140 x 100 x 130 mm hollow bin.
 * Same 45 mm shell as the fitted tip. Eight layers, 2 mm gaps; 4 mm floor.
 */
export function wasteTipSeat(index:number):[number,number,number]{
 if(!Number.isInteger(index)||index<0||index>=wasteTipCapacity)throw Error('废弃枪头盒位置超出容量，需先更换内盒。')
 return [index%2?.030:-.030,.0085+Math.floor(index/12)*.011,-.050+(Math.floor(index/2)%6)*.020]
}
