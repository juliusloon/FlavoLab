import type { RouteMode } from '../lab/types.ts'

export type StationAction='reaction'|'equipment'|'samples'|'analysis'|'current-reagent'|'enzyme-select'|'inoculate'|'timeline'
export interface StationItem { id:string;label:string;use:string;action:StationAction;source:string }
export interface StationView { id:string;label:string;entityIds:string[] }
const commonSource='课程操作辅助器材；不作为文献指定品牌或测量依据'
export function getStationItems(mode:RouteMode):StationItem[]{
  const r1=mode.startsWith('R1_'),r2=mode==='R2_hydrolysis',fermenter=mode==='R3_fermenter'
  const paper=r1?'Pei 2019：Synergistic Catalysis / Fed-batch Conversions':r2?'Zhang 2015：Analysis of biotransformed products':'Niu 2024：Strain cultivation / Fed-batch fermentation'
  const items:StationItem[]=[
    {id:'reaction',label:r1?'微量反应管':r2?'水解反应管':fermenter?'发酵罐体':'锥形培养摇瓶',use:'配制当前组体系，运行后按计划取样。',action:'reaction',source:paper},
    {id:'equipment',label:r1?'恒温混匀仪':r2?'恒温水浴锅':fermenter?'发酵控制柜':'恒温摇床',use:r1?'混匀并核对35°C反应条件。':r2?'核对55°C水浴条件。':fermenter?'核对37°C、pH 7.0及培养条件。':'核对37°C培养条件；转速与装液量按教师提供的依据确认。',action:'equipment',source:paper},
    {id:'sample-rack',label:'样品架',use:'按样品编号查看取样、终止和处理记录。',action:'samples',source:commonSource},
    {id:'hplc',label:'HPLC分析台',use:'核对本路线方法与样品编号，检查原始信号和校准依据。',action:'analysis',source:paper},
  ]
  if(!fermenter)items.push(
    {id:'pipette',label:'移液器套装',use:'选择本步骤试剂，再使用经过校验的移液档位。',action:'current-reagent',source:commonSource},
    {id:'tip-box',label:'洁净枪头盒',use:'用于移液操作；更换枪头不代替成功加样记录。',action:'current-reagent',source:commonSource})
  if(r1||r2)items.push({id:'ice-box',label:'酶液冰盒',use:'当前批次酶液仅以盒内酶管呈现；点击酶管选择加样。',action:'enzyme-select',source:commonSource})
  if(mode==='R1_standard')items.push({id:'quench',label:'甲醇终止台',use:'仅100 μL标准样品适用400 μL甲醇规则；从样品记录执行。',action:'samples',source:'Pei 2019：Synergistic Catalysis'})
  if(r2)items.push(
    {id:'quench',label:'100°C样品终止块',use:'对选定样品独立计时30分钟，主反应继续运行。',action:'samples',source:paper},
    {id:'prep-station',label:'提取与冻干台',use:'保存提取、冻干、甲醇复溶记录；缺失参数继续保留为待确认。',action:'samples',source:paper},
    {id:'filter',label:'0.45 μm过滤组件',use:'在复溶之后记录过滤步骤，再按样品编号交接。',action:'samples',source:paper})
  if(!r1&&!r2)items.push({id:'inoculation',label:'无菌接种区',use:'核对BS400G接种身份；无细胞对照不接种。',action:'inoculate',source:'Niu 2024培养流程；超净台外形为教学操作示意'})
  if(fermenter)items.push(
    {id:'feed-system',label:'碳源与酸碱补料系统',use:'查看补料任务与依据；未提供观测和流量时不自动补料。',action:'timeline',source:paper},
    {id:'agitation',label:'搅拌电机与双层桨叶',use:'核对搅拌与溶氧控制依据；动画不是实测振速。',action:'equipment',source:paper},
    {id:'aeration',label:'无菌进气与排气冷凝',use:'核对通气条件与管路；不生成气量或溶氧读数。',action:'equipment',source:paper})
  return items
}
export function getStationViews(mode:RouteMode):StationView[]{
  const r1=mode.startsWith('R1_'),r2=mode==='R2_hydrolysis',fermenter=mode==='R3_fermenter'
  const result:StationView[]=[
    {id:'overview',label:'反应工作区全景',entityIds:fermenter?['reaction','equipment','feed-system']:['work-area','reaction','equipment']},
    {id:'preparation',label:fermenter?'加样与补料区':'试剂与移液区',entityIds:fermenter?['reagents','feed-system']:['reagents','ice-box','pipette','tip-box']},
    {id:'reaction',label:fermenter?'发酵罐近景':'反应容器近景',entityIds:['reaction']},
    {id:'equipment',label:r1?'混匀仪近景':r2?'水浴锅近景':fermenter?'控制柜近景':'摇床近景',entityIds:['equipment']},
  ]
  if(r1||r2)result.push({id:'enzymes',label:'酶液冰盒近景',entityIds:['ice-box']})
  if(!r1&&!r2)result.push({id:'inoculation',label:'无菌接种区',entityIds:['inoculation']})
  result.push({id:'samples',label:r2?'取样与加热终止':mode==='R1_standard'?'样品与甲醇终止':'样品架近景',entityIds:['sample-rack','quench']})
  if(r2)result.push({id:'processing',label:'冻干与过滤区',entityIds:['prep-station','filter']})
  if(fermenter)result.push({id:'drive',label:'搅拌与通气近景',entityIds:['agitation','aeration']})
  result.push({id:'analysis',label:'HPLC分析台',entityIds:['hplc']})
  return result
}
export function hplcPhaseLabels(mode:RouteMode):[string,string]{
  return mode.startsWith('R1_')?['A 甲醇','B 蒸馏水']:mode==='R2_hydrolysis'?['水相：0.1% TFA','有机相：乙腈']:['水相：0.5%硼酸','有机相：乙腈']
}

export interface StepStationRequest {smallStepId:string|null;targetId:string|null;recommendedLotIds:readonly string[];selectedEntityId?:string;routeMode?:RouteMode;stepId?:string|null;sampleStatus?:string;sampleNextStep?:string|null;sampleId?:string|null;dueEventType?:string|null}
export function getStepStationView(request:StepStationRequest):StationView{
 const target=request.targetId??'',sample=request.sampleId?'sample:'+request.sampleId:null
 if(target==='hplc'||request.smallStepId==='analysis'||request.stepId==='analysis')return{id:'analysis',label:'HPLC进样与核对位',entityIds:['hplc','injection-tray']}
 if(target==='quench'||(request.smallStepId==='process'||request.stepId==='processing')&&['collected','quenching'].includes(request.sampleStatus??''))return{id:request.routeMode==='R2_hydrolysis'?'quench-heat':'quench',label:request.routeMode==='R2_hydrolysis'?'独立加热终止位':'样品终止与稳定化位',entityIds:['quench',...(sample?[sample]:['sample-rack'])]}
 if(target==='filter'||(request.stepId==='processing'||request.smallStepId==='process')&&request.sampleNextStep==='filter_0_45um')return{id:'processing-filter',label:'过滤操作位',entityIds:['filter',...(sample?[sample]:[])]}
 if(target==='prep-station'||(request.stepId==='processing'||request.smallStepId==='process')&&request.sampleNextStep&&['extraction','freeze_dry','methanol_reconstitution'].includes(request.sampleNextStep))return{id:'processing',label:'提取与前处理位',entityIds:['prep-station',...(sample?[sample]:[])]}
 if(target==='quench'||request.smallStepId==='process'||request.stepId==='processing'){
  const r2=request.routeMode==='R2_hydrolysis'
  return{id:r2?'quench-heat':'quench',label:r2?'独立加热终止位':'样品终止与稳定化位',entityIds:['quench',...(sample?[sample]:['sample-rack'])]}
 }
 if(request.stepId==='sampling'||request.smallStepId==='samples'||request.smallStepId==='event'){
  if(request.dueEventType==='feed'||request.dueEventType==='enzyme_feed')return{id:'runtime-feed',label:'运行补料操作位',entityIds:request.routeMode==='R3_fermenter'?['reaction','feed-system']:['reaction','reagents','pipette']}
  return{id:'sampling',label:'反应容器与取样位',entityIds:['reaction','sample-rack','pipette']}
 }
 if(target==='inoculation')return{id:'inoculation',label:'无菌接种操作位',entityIds:['inoculation','reaction']}
 const device=['mix','place','commit','reference','audit','start','other-group'].includes(request.smallStepId??'')
 if(device)return{id:'step-equipment',label:'混匀与设备正面位',entityIds:['reaction','equipment']}
 const selected=request.selectedEntityId?.startsWith('reagent:')?request.selectedEntityId:null
 const lot=selected??(request.targetId?.startsWith('reagent:')?request.targetId:request.recommendedLotIds[0]?'reagent:'+request.recommendedLotIds[0]:null)
 const cold=request.smallStepId==='retrieve'||request.targetId==='ice-box'
 return{id:cold?'step-enzymes':'step-transfer',label:cold?'取酶正面操作位':'试剂与反应管正面操作位',entityIds:[...new Set([...(lot?[lot]:[]),'reaction','pipette','tip-box',...(cold?['ice-box']:[])])]}
}
