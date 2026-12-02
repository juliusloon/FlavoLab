import * as THREE from 'three'
import type {DeepReadonly,ReagentLot,RouteMode} from '../lab/types.ts'
import {rolesForLot} from '../lab/sop.ts'
export const liquidPalette=Object.freeze({
 rutin:'#c09b4c',buffer:'#4b9cb3',water:'#93bfcd',quercetin:'#bf8d38',sucrose:'#78afab',udp:'#9b84bd',
 ugt:'#589f8e',sus:'#589f8e',rhamnosidase:'#589f8e',methanol:'#8cb8c8',dmso:'#8aa8bc',medium:'#c4a35a',unknown:'#7f969f',
})
export const liquidColorNotice='教学示意配色，非实测浓度与颜色'
export function lotLiquidColor(lot:DeepReadonly<ReagentLot>|undefined):string{
 if(!lot)return liquidPalette.unknown
 const role=rolesForLot(lot)[0]
 if(role&&role in liquidPalette)return liquidPalette[role]
 return lot.solvents.some(s=>s.solventId==='methanol')?liquidPalette.methanol:liquidPalette.unknown
}
export function tipFillFraction(volumeUl:number|undefined,scaleUl:number|undefined):number|null{
 if(volumeUl===undefined||scaleUl===undefined||!Number.isFinite(volumeUl)||!Number.isFinite(scaleUl)||volumeUl<0||scaleUl<=0)return null
 return Math.max(0,Math.min(1,volumeUl/scaleUl))
}
/** Weighted teaching swatch from cumulative input records, never chemical color prediction. */
export function mixedTeachingColor(inputs:readonly {color:string;volumeUl:number}[],fallback:string=liquidPalette.buffer):string{
 const valid=inputs.filter(i=>Number.isFinite(i.volumeUl)&&i.volumeUl>0)
 const total=valid.reduce((s,i)=>s+i.volumeUl,0)
 if(!total)return fallback
 const color=new THREE.Color(0,0,0)
 for(const input of valid)color.add(new THREE.Color(input.color).multiplyScalar(input.volumeUl/total))
 // Keep a contrasting teaching swatch, never an optical/chemical mixing prediction.
 const hsl={h:0,s:0,l:0};color.getHSL(hsl)
 color.setHSL(hsl.h,Math.max(.6,hsl.s),Math.min(.45,hsl.l))
 return '#'+color.getHexString()
}

export interface LiquidTransferVisual {lotId:string;color:string;volumeUl:number;scaleUl:number}

export const defaultLiquidColor=(mode:RouteMode)=>mode.startsWith('R3_')?liquidPalette.medium:liquidPalette.buffer
