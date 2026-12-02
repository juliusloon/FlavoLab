export type TransferTool='micropipette'|'graduated_pipette'|'teaching_dispenser'
export type PipetteModel='P20'|'P200'|'pipette_5ml'|'pipette_10ml'|'dispenser'
export function toolForVolume(volumeUl:number|null):TransferTool {
 return volumeUl!==null&&volumeUl>10000?'teaching_dispenser':volumeUl!==null&&volumeUl>200?'graduated_pipette':'micropipette'
}
export function pipetteModelForVolume(volumeUl:number|null):PipetteModel {
 if(volumeUl===null||volumeUl<=20)return 'P20'
 if(volumeUl<=200)return 'P200'
 if(volumeUl<=5000)return 'pipette_5ml'
 if(volumeUl<=10000)return 'pipette_10ml'
 return 'dispenser'
}
export function pipetteModelLabel(model:PipetteModel):string{
 return model==='P20'?'微量移液器 P20（0–20 μL）':model==='P200'?'微量移液器 P200（20–200 μL）':model==='pipette_5ml'?'刻度移液管 5 mL（免枪头）':model==='pipette_10ml'?'刻度移液管 10 mL（免枪头）':'定量加液教学模式（按计划记量，非微量移液器能力）'
}
export function transferToolLabel(tool:TransferTool):string{
 return tool==='micropipette'?'微量移液器 P20／P200（≤200 μL）':tool==='graduated_pipette'?'刻度移液管 5／10 mL（免枪头）':'定量加液教学模式（按计划记量，非微量移液器能力）'
}
export interface TransferPreparation {
 tool:TransferTool;tipAttached:boolean;tipSourceLotId:string|null;openEntityIds:readonly string[]
}
export function aspirationPreparationReason(p:TransferPreparation,lotId:string,volumeUl:number):string|null {
 if(p.tool!==toolForVolume(volumeUl))return '当前工具不适合本次体积；'+volumeUl+' μL 请使用'+pipetteModelLabel(pipetteModelForVolume(volumeUl))+'。'
 if(p.tool==='micropipette'){
  if(!p.tipAttached)return '请先装洁净枪头，再吸取试剂。'
  if(p.tipSourceLotId!==null&&p.tipSourceLotId!==lotId)return '枪头已接触另一试剂，请先更换洁净枪头。'
 }
 if(!p.openEntityIds.includes('reagent:'+lotId))return '请先打开当前试剂盖，再靠近瓶口吸液。'
 return null
}
