import {consumables,cleanTipsUsed,wasteTipsStored,cleanTipCapacity,wasteTipCapacity,type Consumables} from './consumables.ts'
import {hydrogenationInstructions,hydrogenationGuard,commitHydrogenation} from './hydrogenation.ts'
import {wetCatalystInstructions,wetCatalystGuard,commitWetCatalyst} from './wetCatalystWorkup.ts'
import {addPreparedFeed,feedGuard,commitFeed} from './chemicalFeeds.ts'
import {nmrSolidInstructions,nmrMixInstructions,nmrLoadInstructions,chemicalAnalysisGuard,commitChemicalAnalysis} from './chemicalAnalysisPreparation.ts'
import {columnInstructions,columnGuard,commitColumn} from './chemicalColumns.ts'
import {deacetylationInstructions,deacetylationGuard,commitDeacetylation} from './deacetylation.ts'
import {chemicalOperation} from './chemicalOperations.ts'
import { displaySampleId } from './routes.ts'
import { acidAnalysis, acidCases, selectedAcidCases, sugarDonor, synthesisPath, synthesisPlan } from './chemistry.ts'
import { finishTlcMigration } from './workflowMigration.ts'
import { currentStep, currentRoute, performPrimary, startSession, selectTool } from './session.ts'
import { toolSpecs, parseSessionVolume, expectedToolMatches } from './volume.ts'
import type { RouteSession, SettingField, ToolId } from './types.ts'

export type Gesture = 'tap' | 'drop' | 'hold' | 'adjust' | 'panel'
export interface Intent { kind: Gesture; source: string; target?: string; delta?: number }
export interface Instruction { motion?:'wet-catalyst-pour'|'reagent-pour'|'resin-filter-pour'|'column-pour'; kind: Gesture; source: string; target?: string; text: string; detail: string; focus: string[] }
export interface Physical {
  consumables?:Consumables;
  version: 1; key: string; cursor: number; held: string | null; dock: string | null;
  caps: Record<string, boolean>; locations: Record<string, string>; volumes: Record<string, number>;
  processed: Record<string, string[]>; loaded: string[]; fields: Record<string, number>; fieldIndex: number;
  toolReady: boolean; adjusted: boolean; targetOpen: boolean; released: boolean; balanceTared: boolean;
  settings?: Record<string,number>; transfers?: Array<{step:string;source:string;target:string;volume:number}>; clock: number; busyUntil: number; pending: Instruction | null; events: Array<{ step: string; source: string; target?: string; kind: string; method?:'batch'|'inspect' }>;
}
type Session = RouteSession & { physical?: Physical }
const action = (kind: Gesture, source: string, text: string, target?: string, detail = ''): Instruction => ({
  kind, source, target, text, detail, focus: [source, ...(target ? [target] : [])],
})
export function physical(s: RouteSession): Physical {
  const session = s as Session
  if (!session.physical || session.physical.version !== 1) {
    const volumes: Record<string, number> = { reaction: 0, 'standard:isoquercitrin':500 }
    currentRoute(s).steps.slice(0, s.stepIndex).forEach(step => {
      if (step.kind === 'transfer' && step.target === 'reaction') volumes.reaction += step.expectedUl * step.repetitions
      if (step.kind === 'transfer' && step.source === 'reaction') volumes.reaction -= step.expectedUl * step.repetitions
    })
    session.physical = { version: 1, key: '', cursor: 0, held: null, dock: null, caps: {}, locations: {}, volumes,
      processed: {}, loaded: [], fields: {}, fieldIndex: 0, toolReady: false, adjusted: false, targetOpen: false,
      released: false, balanceTared: false, clock: 0, busyUntil: 0, pending: null, events: [] }
  }
  const p = session.physical
  const key = currentStep(s).id + ':' + (currentStep(s).kind === 'action' ? s.actionIndex : '')
  if (p.key !== key) {
    p.key = key; p.cursor = 0; p.fieldIndex = 0; p.fields = {}; p.dock = null
    const step=currentStep(s);p.toolReady=step.kind==='transfer'&&p.held==='tool:'+step.tool;p.adjusted=false;p.released=false
  }
  return p
}
export function reagentName(id:string):string {
  if(id.startsWith('reagent:acid-stock:'))return '10% '+acidName(id).replace(/^[\d.]+% /,'')+'预稀释液（配制 '+acidName(id)+'）'
  const names:Record<string,string>={'buffer':'磷酸缓冲液','quercetin':'槲皮素母液','rutin':'芦丁分散液','sucrose':'蔗糖母液','udp':'UDP母液','udp-glucose':'UDP-葡萄糖母液','ugt':'AtUGT78D2酶液','sus':'GmSUS酶液','water':'纯水','cd3od':'氘代甲醇 CD₃OD','methanol':'甲醇','dmso':'DMSO','dmso-half':'50% DMSO 教学工作液','rhamnosidase':'α-L-鼠李糖苷酶','medium':'培养基','cells':'BS400G种子液'}
  return id==='chem:nmr:prep'?'本组独立核磁制样瓶':id==='nmr:tube'?'本组独立核磁管':id==='chem:product'?'最终葡萄糖苷分析溶液':id==='vial:chem:product'?'葡萄糖苷送检瓶':id==='reaction'?'反应容器':id==='reagent:acid-rutin'?'芦丁储液':id.startsWith('chem:tube:')||id.startsWith('aliquot:chem:tube:')?acidName(id):id.startsWith('sample:')?displaySampleId(id):names[id.replace('reagent:','')]??id
}
function acidTube(id:string){return 'chem:tube:'+id}
function acidAliquot(id:string){return 'aliquot:'+id}
function acidName(id:string){return acidCases.find(row=>id.endsWith(':'+row.id))?.name??id}
export function sampleIds(s: RouteSession): string[] {
  if(s.analysisSamples?.length)return s.analysisSamples.map(sample=>sample.id)
  if(s.routeId==='chem-acid')return selectedAcidCases(s).map(row=>acidTube(row.id))
  return currentRoute(s).hplc.results.map((r) => 'sample:' + r.sample)
}
export function vialIds(s:RouteSession):string[] { return sampleIds(s).map(id=>'vial:'+id) }
export function acidSecondVialIds(s:RouteSession):string[] {
  return s.routeId==='chem-acid'?sampleIds(s).map(id=>'vial:quercetin:'+id):[]
}
export function transferTarget(s: RouteSession): string {
  const step = currentStep(s)
  if(step.kind==='transfer'&&step.target==='acid-representative')return sampleIds(s)[0]
  if (step.kind !== 'transfer' || step.target !== 'sample') return step.kind === 'transfer' ? step.target : 'reaction'
  const ids = sampleIds(s)
  const index = step.sample ? s.sampleCount : s.routeId === 'R1' ? (step.id==='r1-donor-final-quench'?1:0) : s.routeId === 'R3' ? (step.id.includes('48') ? 1 : step.id.includes('12') ? 0 : Math.floor(s.repetition / 2)) : s.repetition
  return ids[Math.min(ids.length - 1, index)]
}
function fieldList(s: RouteSession): SettingField[] {
  const step = currentStep(s)
  return step.kind === 'settings' || step.kind === 'hplc' ? step.fields : []
}
export function currentField(s: RouteSession): SettingField | undefined { return fieldList(s)[physical(s).fieldIndex] }
export function fieldValue(s: RouteSession): number { const f = currentField(s); return f ? physical(s).fields[f.key] ?? 0 : 0 }
function perSample(s: RouteSession, station: string, _verb: string): Instruction[] {
 return sampleIds(s).slice(0,s.sampleCount).flatMap(id => {
  const source=s.routeId==='chem-acid'?acidAliquot(id):id
  return station==='filter' ? [
  action('drop','filter:membrane:'+id,'连接本样品的洁净针式滤器','filter:slot'),
  action('tap','vial:'+id+':cap','打开 '+reagentName(id)+' 进样瓶'),
  action('drop','vial:'+id,'将进样瓶置于滤器出口下方','filter:receiver'),
  action('tap',source+':cap','打开 '+reagentName(id)+' 样品管'),
  action('panel','syringe-fill:'+source,'装入 '+reagentName(id)+' 待滤液',undefined,s.routeId==='chem-acid'?'按编号取 1 mL 上清（教学设置），保留原管中的其余样品。':'将样品装入洁净注射器，再装回活塞；每个样品使用独立注射器和滤器。'),
  action('hold','filter:start','缓慢推动活塞，将滤液收集至进样瓶',undefined,'滤液进入下方进样瓶；模型显示流向，不虚构滤膜回收率。'),
  action('tap','vial:'+id+':cap','盖紧 '+reagentName(id)+' 进样瓶'),
  ...(s.legacyFilterSampleId===id?[action('drop','filter:membrane:'+id,'弃置该样品用过的针式滤器','filter-waste'),action('drop','vial:'+id,'将进样瓶放回编号瓶位','vial-rack:vial:'+id)]:[action('drop','vial:'+id,'将进样瓶放回编号瓶位','vial-rack:vial:'+id),action('drop','filter:membrane:'+id,'从下方卸下并弃置本样品用过的针式滤器','filter-waste')]),
 ] : [
  action('tap',id+':cap','盖紧 '+id.slice(7)),
  action('drop',id,'将 '+displaySampleId(id)+' 压在涡旋杯垫上',station),
  action('hold',id,'按住管体使管底接触杯垫 · '+displaySampleId(id),undefined,'触压模式：保持按压才振动，松开立即停止；至少保持 0.3 s。实际混匀时长按本步教学设置。'),
  action('drop',id,'取回 '+displaySampleId(id),'rack')
 ]})
}
function actionPlan(s: RouteSession): Instruction[] {
  const i=s.actionIndex,samples=sampleIds(s).slice(0,s.sampleCount),id=currentStep(s).id
  const cases=selectedAcidCases(s),first=acidTube(cases[0].id)
  const chemical=synthesisPlan(s.planId)
  if(id==='niu-peak-run')return [
    action('panel','niu-samples','核对图 2 样品与标准品',undefined,'槲皮素标准、异槲皮苷标准、BSCG 样品为三支独立进样瓶。'),
    action('tap','hplc:lid','打开进样抽屉'),
    action('drop','niu:quercetin-standard','装入槲皮素标准品','hplc:tray'),
    action('drop','standard:isoquercitrin','装入异槲皮苷标准品','hplc:tray'),
    action('drop','vial:sample:BSCG','装入 BSCG 样品','hplc:tray'),
    action('tap','hplc:lid','关闭进样抽屉'),
    action('hold','hplc:start','启动 HPLC 检测'),
    action('tap','hplc:screen','保存色谱与质谱对照'),
  ]
  if(id==='study:run'&&s.planId?.startsWith('zhang-'))return [
    action('panel','uv-method','设置 405 nm 显色检测',undefined,'各组先按所选条件完成 pNP-Rha 水解。逐组测量时使用同配方、不含反应产物的空白。'),
    ...(s.analysisSamples?.length?s.analysisSamples:[{id:'sample:single',label:'本组样品'}]).flatMap((item,index)=>[
      action('panel','uv-condition:'+index,'准备 '+item.label+' 的比色皿与同配方空白'),
      action('tap','od600:lid','打开分光光度计样品仓'),
      action('drop','od:blank','放入本组同配方空白比色皿','od600:slot'),
      action('tap','od600:lid','关闭样品仓'),
      action('hold','od600:zero','用本组空白校正'),
      action('tap','od600:lid','打开样品仓，取出空白'),
      action('drop','od:blank','将空白比色皿放回底座','od:cuvette-rest'),
      action('panel','uv-sample','装入 '+item.label+' 的反应后样品',undefined,'使用本组独立比色皿；透光面沿光路方向。'),
      action('drop','od:cuvette','将 '+item.label+' 放入样品仓','od600:slot'),
      action('tap','od600:lid','关闭样品仓后测量'),
      action('hold','od600:start','测量 '+item.label+' 的相对酶活'),
      action('tap','od600:screen','保存 '+item.label+' 结果'),
      action('tap','od600:lid','打开样品仓，取出样品'),
      action('drop','od:cuvette','将本组比色皿放回样品底座','od:sample-rest'),
    ]),
  ]
  if(id==='fed-setup'||id.startsWith('fed-enzymes-'))return [action('panel',id,currentStep(s).title,undefined,currentStep(s).instruction)]
  if(id.startsWith('study:'))return [action('panel',id,currentStep(s).title,undefined,currentStep(s).instruction)]
  switch(id){
    case 'chem-a-protect':return s.planId==='scheme-2002'?[
      action('panel','a-protect-start','核对本组分装起始物与样品编号'),
      ...addPreparedFeed('quercetin'),...addPreparedFeed('ph2ccl2'),
      action('drop','chem:flask','将本组反应瓶放入加热装置承托位','chem:heat-seat'),
      action('adjust','chem:temperature','将高温装置设定为 180°C',undefined,'图示条件为 180°C、5 min；设定温度与样品模型温度分别显示。'),
      action('hold','chem:heat-start','启动升温，观察样品模型温度变化'),
      action('panel','a-protect-hold','按图推进 180°C、5 min 反应'),
      action('tap','chem:heat-start','关闭加热装置'),
      action('hold','chem:cool','停热后等待模型冷却至可操作温度',undefined,'冷却过程为教学时间压缩，未填写原文未披露的实际冷却时长。'),
      action('drop','chem:flask','确认冷却后将反应瓶移回支撑圈','chem:flask-rest'),
    ]:[ 
      action('panel','a-protect-start','配制本组保护反应',undefined,chemical.position==='5-O'?'槲皮素、溴化苄和碳酸钾加入 DMF，氩气保护下室温搅拌 16 h。':'槲皮素与二氯二苯甲烷混合，按原方案加热至 180°C，反应 10 min。'),
      action('panel','a-protect-end','完成反应并冷却至后处理温度',undefined,chemical.position==='5-O'?'用乙酸乙酯稀释，水洗，保留有机相，蒸去溶剂得到粗品。':'冷却后得到缩酮保护反应粗品，随后上柱分离。'),
    ]
    case 'chem-a-protect3':return [
      action('panel','a-protect3-start','加入溴化苄和碳酸钾',undefined,'已分离的缩酮保护槲皮素，溴化苄 1.1 当量、碳酸钾 1.5 当量，DMF 中室温反应 12 h。'),
      action('panel','a-protect3-isolate','分离并干燥本步保护产物',undefined,'按本路线分离并干燥，保留本组编号。下一步先查看本步鉴定记录，再加入糖供体。'),
      action('panel','a-protected3-evidence','查看本步保护产物的鉴定记录'),
    ]
    case 'chem-a-isolate':return s.planId==='scheme-2002'?[
      ...columnInstructions(),
      action('panel','a-protected-evidence','记录本组已分离保护物并查看结构参照'),
    ]:[ 
      action('panel','a-protect-column','将粗品加到层析柱',undefined,'上样后按原方案洗脱。'),
      action('hold','chem:column-valve','打开活塞，分管收集馏分',undefined,'洗脱液从柱下口流入收集管。'),
      action('panel','a-protect-dry',chemical.position==='5-O'?'浓缩并干燥保护产物':'重结晶、过滤并干燥',undefined,chemical.position==='7-O'?'先分离缩酮保护物；3 位苄基化作为下一独立反应。':'收集干燥的保护产物，供糖基化使用。'),
      ...(chemical.position==='3-O'?[
        action('tap','balance:lid','打开天平防风罩'),
        action('tap','balance:tare','按预存的空皿质量去皮'),
        action('drop','chem:crystal-dish','把装有干燥晶体的称量皿放到天平上','balance:pan'),
        action('tap','balance:lid','关闭防风罩，等待读数稳定'),
      ]:[]),
      action('panel','a-protect-weigh','记录保护产物的分离收率',undefined,chemical.position==='3-O'?'扣除称量皿质量，干燥固体净质量 1.62 g，约 3.47 mmol。投料 8.87 mmol，分离收率约 39%。':'记录该保护步骤的分离收率。'),
      action('panel','a-protected-evidence','查看分离产物的鉴定记录'),
    ]
    case 'chem-a-setup':return s.planId==='scheme-2002'?[
      action('panel','a-prediction','记录接糖位置预测',undefined,'保留本组已分离保护物，预测加糖位置；实际位置仍须检测证据。'),
      ...addPreparedFeed('protected'),...addPreparedFeed('dmf'),...addPreparedFeed('donor'),...addPreparedFeed('k2co3'),
      action('panel','a-materials','核对本组受体、糖供体、碳酸钾与 DMF 已分别加入'),
      action('drop','chem:flask','把本组反应瓶放到搅拌位','chem:stir-seat'),
    ]:[
      action('panel','a-prediction','记录接糖位置预测',undefined,'根据本组保护基分布作出预测。最后用核磁读数检验。'),
      action('panel','a-materials','加入受保护的槲皮素与糖供体',undefined,chemical.start+' ＋ '+sugarDonor+'。'),
      action('drop','chem:flask','把反应瓶放到搅拌台的支撑圈上','chem:stir-seat'),
    ]
    case 'chem-a-stir':return [action('hold','chem:stir-start','按住搅拌启动键')]
    case 'chem-a-wait':return [action('panel','chem-time',s.planId==='scheme-2002'?'继续至本步反应结束（不设未披露时长）':'跳过 '+chemical.hours+' 小时搅拌等待')]
    case 'chem-a-stop':return [action('tap','chem:stir-start','关闭搅拌'),action('drop','chem:flask','将反应瓶放回支架','chem:flask-rest')]
    case 'chem-a-nmr-solid':return nmrSolidInstructions
    case 'chem-a-nmr-mix':return nmrMixInstructions
    case 'chem-a-nmr':return s.planId==='scheme-2002'?nmrLoadInstructions:[
      action('tap','vial:chem:product:cap','盖紧待鉴定样品的送检瓶'),
      action('panel','a-ms-prepare',s.planId==='scheme-2002'?'取同批产物的另一份溶液作 ESI-MS 分析':'取同批产物的另一份溶液作高分辨质谱分析',undefined,s.planId==='scheme-2002'?'取同批独立编号分析溶液；原文报告 ESI-MS 465 [M+H]⁺，未标作高分辨质谱。':'各组分别取样、分别编号，质谱送检由面板表示。高分辨质谱用于核对分子组成，不能单独区分接糖位置。'),
      action('panel','a-nmr-prepare','分别配制本轮编号核磁管',undefined,'每组干燥产物分别取样、用对应氘代溶剂溶解；标准组用氘代甲醇，乙组用氘代 DMSO。各装入独立 5 mm 核磁管，液柱约 4 cm（教学设置），擦净管外壁、盖紧、保持编号。'),
      ...(s.nmrSamples?.length?s.nmrSamples:[{id:'nmr:tube',label:'本组样品'}]).map((item,index)=>
        action('drop',item.id,'将 '+item.label+' 放入自动进样器','nmr:slot:'+index)),
      action('hold','nmr:start','启动本轮核磁采集队列',undefined,'各核磁管依次进入磁体测量，保持样品独立。'),
    ]
    case 'chem-a-identify':return [
      ...(physical(s).processed['nmr:tube']?[action('tap','nmr:screen','打开本次核磁读数')]:[]),
      action('panel','a-identity','提交结构判断'),
    ]

    case 'chem-b-prepare':return [
      action('panel','acid-top-up','为代表管补液至方案刻度'),
      action('tap',first+':cap','盖紧 '+cases[0].name+' 代表管'),
      ...cases.slice(1).map(item=>action('panel','acid-prepare:'+item.id,'按方案配制并封好 '+item.name+' 样品')),
    ]
    case 'chem-b-load':return cases.map(item=>action('drop',acidTube(item.id),'将 '+item.name+' 样品放入对应水浴孔','chem:bath:'+item.id))
    case 'chem-b-start':return [action('panel','acid-bath-settings','确认 70°C、120 rpm、20 h'),action('hold','chem:bath-start','启动振荡水浴')]
    case 'chem-b-wait':return [action('panel','chem-time','跳过水浴等待',undefined,'到达 20 小时终点，停止振荡；样品留在原孔。')]
    case 'chem-b-sample':return [
      ...cases.map(item=>action('drop',acidTube(item.id),'取出 '+item.name+' 密封管并放回编号管位','chem:rack:'+item.id)),
      action('panel','acid-cool','确认各组样品已经冷却'),
    ]
    case 'chem-b-spin':{
      const order=[0,4,1,5,2,6,3,7]
      const slots=cases.map((item,index)=>({id:acidAliquot(acidTube(item.id)),slot:Math.floor(index/8)*8+order[index%8]}))
      const odd=cases.length%2===1
      const balanceSlot=Math.floor((cases.length-1)/8)*8+order[cases.length%8]
      return [
        action('panel','acid-aliquot','分别分装全部样品并按质量配平',undefined,'各管分装 1.2 mL。转子按相对孔位成对排放；奇数管时加等质量配平管。超过 8 管时同时使用第二台相同离心机。'),
        action('tap','centrifuge:lid','打开本轮离心机盖'),
        ...slots.map(item=>action('drop',item.id,'将 '+acidName(item.id)+' 放入配平孔','centrifuge:slot:'+item.slot)),
        ...(odd?[action('drop','acid-balance','把等质量配平管放到对侧孔','centrifuge:slot:'+balanceSlot)]:[]),
        action('tap','centrifuge:lid','关闭全部离心机盖'),
        action('hold','centrifuge:start','同时离心全部样品'),
        action('tap','centrifuge:lid','全部转子停稳后开盖'),
        ...slots.map((item,index)=>action('drop',item.id,'取回 '+acidName(item.id)+' 上清样品','rack:'+index)),
        ...(odd?[action('drop','acid-balance','取回配平管','rack:15')]:[]),
      ]
    }
    case 'chem-b-filter':return perSample(s,'filter','针式滤器')
  }
  if(s.planId==='scheme-2002'&&id==='chem-a-6')return [...columnInstructions(),action('panel','a-map-isolate','记录本组糖基化中间体与鉴定依据')]
  if(s.planId==='scheme-2002'&&id==='chem-a-9')return [
   ...deacetylationInstructions,
   ...hydrogenationInstructions,
   ...wetCatalystInstructions,
   ...columnInstructions(true),
   action('panel','a-map-purify','收集同组游离糖苷并准备鉴定'),
   action('panel','a-handoff:3','保存本组教学分析溶液',undefined,'保持原批次编号。500 μL 分析母液为教学设置；不是原文分离产物体积或质量。未披露的干燥产物质量保持未知。')
  ]
  const intermediate=synthesisPath(s.planId).find(item=>item.id===id)
  if(intermediate){
    const input='当前样品：'+intermediate.inputName+'。'
    const collect=action('panel','a-handoff:'+intermediate.output,'合并产物馏分并收集'+(id==='chem-a-9'?'待鉴定产物':'本步产物'),undefined,intermediate.outputName+'。'+intermediate.detail)
    if(id==='chem-a-6')return [
      action('panel','sep-load','将反应液与萃取溶剂加入分液漏斗',undefined,input+(chemical.position==='7-O'?'按原文采用二氯甲烷与水相，目标有机相在下层。':'按原文用乙酸乙酯稀释，以水洗涤，目标有机相在上层。')),
      action('tap','chem:sep-stopper','塞紧分液漏斗'),
      action('hold','chem:sep-mix','握住塞子轻摇，倒置间歇放气',undefined,'旋塞口朝向通风橱内，放气后关闭，再放回支架。'),
      action('panel','sep-settle','静置至两层分清'),
      action('tap','chem:sep-stopper','取下塞子后放液'),
      action('hold','chem:sep-valve','打开旋塞收下层，到界面处关闭'),
      action('hold','chem:sep-pour','从上口收集上层至另一接收瓶'),
      action('panel','sep-keep','保留本步有机相',undefined,chemical.position==='7-O'?'保留下层二氯甲烷相。':'保留上层乙酸乙酯相。'),
      action('panel','a-workup:layers','完成其余洗涤、干燥和浓缩',undefined,chemical.position==='7-O'?'保留二氯甲烷相，按原方案以 0.5% 氢氧化钠水溶液、水及 2% 盐酸水溶液依次洗涤，再浓缩收集本组粗品。':'保留乙酸乙酯相，完成水洗，以无水硫酸镁干燥，滤除干燥剂，再浓缩收集本组层析粗品。'),
      action('panel','a-workup:silica','把粗产物加到硅胶柱',undefined,'上样后按本路线洗脱。'),
      action('hold','chem:column-valve','打开活塞，收集编号馏分'),
      collect,
    ]
    if(id==='chem-a-7')return [action('panel','a-workup:benzyl','加入苄基保护试剂并完成反应',undefined,input+'按本路线加入溴化苄、碳酸钾和溶剂，完成酚羟基保护。'),action('panel','a-workup:benzyl-workup','分离本步保护产物',undefined,'反应液按本路线稀释、水洗，保留有机相，干燥、浓缩并分离；收集本组糖基化保护产物，随后进行糖去乙酰。'),collect]
    if(id==='chem-a-8')return [
      action('panel','a-workup:deacetyl','加入甲醇钠进行糖去乙酰',undefined,input+'甲醇与 THF 体系中按原方案去乙酰。'),
      action('panel','a-workup:neutralize','加入氢型离子交换树脂中和'),
      action('panel','a-workup:resin-filter','滤除树脂，保留滤液'),
      action('panel','a-workup:evaporate','室温减压除去溶剂'),
      collect,
    ]
    return [
      action('panel','a-workup:deprotect','按原方案进行氢解',undefined,input+'乙醇与 THF 体系中，按实验部分采用氢氧化钯和氢气条件。'),
      action('panel','a-workup:celite','用硅藻土过滤催化剂并以乙醇冲洗',undefined,'合并滤液及洗液，再除去溶剂。'),
      action('panel','a-workup:concentrate','合并滤液与洗液并减压除去溶剂',undefined,'收集除去催化剂后的同组滤液和洗液；浓缩后按本路线溶解上样，不能把催化剂滤饼作为产物。'),
      action('panel','a-workup:c18','将样品溶液加到 C18 柱',undefined,'使用反相固定相纯化待鉴定产物，收集本组产物馏分。'),
      action('hold','chem:column-valve','打开活塞，收集纯化馏分'),
      collect,
    ]
  }
  const method=acidAnalysis.find(item=>item.id===id)
  if(method)return [
    ...(method===acidAnalysis[1]?[action('panel','acid-change-vials','换上同批槲皮素分析瓶',undefined,'第一套结果已保存。将第一套进样瓶移出，再使用同号滤液的第二套进样瓶。')]:[]),
    action('panel','acid-lc-method:'+method.id,'确认'+method.title+'的方法',undefined,method.method+'。流速 1.0 mL/min，UV 360 nm。'),
    action('tap','hplc:lid','打开自动进样器'),
    ...method.standards.map(standard=>action('drop',standard,'装入 '+({'standard:rutin':'芦丁标准品','standard:quercetin':'槲皮素标准品','standard:isoquercitrin':'异槲皮苷标准品'}[standard]??'标准品'),'hplc:tray')),
    ...(method===acidAnalysis[0]?vialIds(s):acidSecondVialIds(s)).map(vial=>action('drop',vial,'装入 '+acidName(vial)+' 进样瓶','hplc:tray')),
    action('tap','hplc:lid','关闭自动进样器'),
    action('hold','hplc:start','启动 '+method.title),
    action('tap','hplc:screen','保存本方法结果'),
  ]
  if(id==='r2-blank-setup')return [action('panel','blank-background','登记无酶对照 · 结果待测')]
  if(id==='r2-preparation-review')return [action('panel','analysis-handoff','提取并冻干',undefined,currentStep(s).instruction)]
  if(id==='r3-prepare')return [action('panel','analysis-handoff','分别制备进样样品',undefined,currentStep(s).instruction)]
  const close=action('tap','reaction:cap','盖紧反应容器')
  const place=[action('tap','equipment:lid','打开设备盖'),action('drop','reaction','将反应容器放入设备孔位／夹具','equipment:slot'),action('tap','equipment:lid','关闭设备盖')]
  switch(id) {
    case 'r1-mix':return i===0?[close]:[action('drop','reaction','将反应管压在涡旋器杯垫上','vortex'),action('hold','reaction','按住反应管，使管底触压杯垫混匀',undefined,'触压模式：按住管体才振动，松开立即停止。保持至少 0.3 s；本步 5 s 为教学设置。前旋钮不承担压管操作。'),action('drop','reaction','将反应管放回管架','reaction-home')]
    case 'r1-place':return place
    case 'r2-prewarm':return i===0?[close,action('hold','reaction','长按反应管，轻柔颠倒混匀',undefined,'先盖紧管盖；按住管身至少0.3秒后松开，观看颠倒和液体流动，结束后放回支座。')]:i===1?place:[action('hold','equipment:start','预温至55°C；温度平衡后再加酶')]
    case 'r2-mix':return i===0?[close,action('hold','reaction','长按反应管，轻柔颠倒混匀',undefined,'盖紧容器后长按管身，松开后观看完整混匀动作。')]:place
    case 'r3-place':return i===0?[close]:place
    case 'r1-filter':return perSample(s,i===0?'vortex':'filter',i===0?'涡旋器':'过滤装置')
    case 'r2-dry':return i===0?[action('tap','dryer:lid','打开冻干机'),...samples.flatMap(id=>[action('tap',id+':cap','打开 '+displaySampleId(id)+' 冻干容器'),action('drop',id,'放入 '+displaySampleId(id),'dryer:slot')]),action('tap','dryer:lid','关闭冻干机')]:[action('hold','dryer:start','启动冻干示意',undefined,'未提供真实冻干时长或回收率。'),action('tap','dryer:lid','打开冻干机'),...samples.map(id=>action('drop',id,'取出干燥样品 '+displaySampleId(id),'rack'))]
    case 'r2-filter':return perSample(s,'filter','0.45 μm过滤装置')
    case 'r3-prepare':return i===0?perSample(s,'vortex','涡旋器'):i===1?[action('tap','centrifuge:lid','打开离心机'),...samples.map((id,index)=>action('drop',id,'将 '+displaySampleId(id)+' 放入对称转子孔位','centrifuge:slot:'+index*4)),action('tap','centrifuge:lid','关闭离心机盖'),action('panel','centrifuge:settings','应用12000 ×g / 5 min'),action('hold','centrifuge:start','启动离心；停止后才允许开盖'),action('tap','centrifuge:lid','转子停止后开盖'),...samples.map(id=>action('drop',id,'取回 '+displaySampleId(id),'rack'))]:perSample(s,'filter','0.22 μm过滤装置')
  }
  if(id.startsWith('r2-heat')) {
    const time=id.slice(7),sample='sample:R2-'+time+'min'
    return [
      ...[
        action('tap','reaction:cap','盖紧主反应容器'),
        
        action('drop','reaction','主反应放回55°C水浴继续反应','equipment:slot'),
        action('tap','equipment:lid','关闭水浴盖，独立处理取样管')
      ],
      action('tap','quench:lid','移开干式恒温器防护罩'),action('tap',sample+':cap','盖紧 '+displaySampleId(sample)),action('drop',sample,'放入 '+displaySampleId(sample),'quench:slot'),action('tap','quench:lid','盖好干式恒温器防护罩'),action('panel','quench:settings','应用100 °C / 30 min终止条件'),action('hold','quench:start','启动独立终止',undefined,'样品独立终止30 min；主反应继续，同步计入这段时间。'),action('tap','quench:lid','加热结束，移开防护罩'),action('drop',sample,'取出并冷却 '+displaySampleId(sample),'rack'),action('tap','quench:lid','放回干式恒温器防护罩')]
  }
  if(id==='r2-separate')return samples.flatMap(sample=>[action('tap',sample+':cap','盖紧 '+displaySampleId(sample)),action('drop',sample,'将 '+displaySampleId(sample)+' 放入分相器','separator:slot'),action('hold','separator:start','静置分层并转移目标相 · '+displaySampleId(sample)),action('drop',sample,'将目标相洁净管放回管架','rack')])
  if(id==='r2-tlc')return [action('panel','tlc:labels','核对标准品与样品编号'),action('panel','tlc:spot','完成分别点样示意'),action('panel','tlc:develop','开始展开示意'),action('panel','tlc:visualize','完成干燥与显色示意'),action('panel','tlc:compare','记录定性判断边界，继续 HPLC 准备')]
  if(id==='r1-lcms'||id==='r3-lcms')return [action('panel','lcms-review','核对标准品与质谱身份证据',undefined,'LC-MS由分析平台完成；核对样品编号、标准品与负离子质荷比，详细依据见实验记录。')]
  if(id==='r3-od12'||id==='r3-od48') {
    const sample=id==='r3-od12'?'sample:R3-12h':'sample:R3-48h'
    return [action('drop','od:blank','放入空白比色皿','od600:slot'),action('hold','od600:zero','空白校正'),action('drop','od:blank','取出空白比色皿','rack'),action('drop',sample,'将 '+displaySampleId(sample)+' 转移到比色皿','od:cuvette'),action('drop','od:cuvette','放入样品比色皿','od600:slot'),action('hold','od600:start','读取OD600'),action('drop','od:cuvette','读数后取出比色皿并归位','od:cuvette-rest'),action('tap','od600:screen','记录读数；无文献对应值时标为待测')]
  }
  return [action('tap','notebook','查看记录')]
}
export function instruction(s: RouteSession): Instruction {
  const p = physical(s), step = currentStep(s)
  if (!s.started) return action('tap','notebook','选择方案并开始实验',undefined,'左侧可切换实验。')
  if (s.complete) return action('tap','notebook','实验已完成 · 查看记录与示意结果',undefined,'按 N 阅读记录；按 0 查看全景。')
  if (p.busyUntil) {const label:Record<string,string>={'chem:sep-mix':'正在振摇并间歇放气','chem:sep-valve':'正在收集下层液','chem:sep-pour':'正在从上口收集上层液','chem:column-valve':'正在分管收集馏分'};return action('hold',p.pending?.source ?? 'equipment',label[p.pending?.source??'']??'设备运行中',undefined,'等待本次操作结束；不自动取样或替你完成下一动作。')}
  if (s.needsReset) return action('panel','recover-step','回到本步开始，重新操作',undefined,'使用左侧回退功能；所有容器、液量与耗材状态一起恢复，保留纠错记录。')
  if (step.kind === 'transfer') {
    const tool = 'tool:' + s.selectedTool, target = transferTarget(s)
    if (step.cold && !s.retrieved) return action('drop',step.source,'从冰盒取出 '+step.title.replace(/^加入\s*/,''),'enzyme-rest','取到冷源旁的操作管架。')
    if (!p.toolReady) return action('tap','tool:' + step.tool,'拿取 ' + toolSpecs[step.tool].label)
    const micro=toolSpecs[s.selectedTool].micro
    const volumeLabel=micro?step.expectedUl+' μL':step.expectedUl/1000+' mL'
    if (!p.adjusted) return micro
      ?action('adjust',tool+':dial','设定移液量 '+volumeLabel,undefined,'拖动调量旋钮或在旋钮上滚动鼠标滚轮。按住 Shift 可精调。')
      :action('panel','glass-volume','确认目标体积 '+volumeLabel,undefined,'保持管身竖直，读液面最低点对应的刻度。助吸器有独立的吸液键和排液键。')
    if (s.cycleDispensed) {
      if(micro&&!p.released&&wasteTipsStored(consumables(p))>=wasteTipCapacity){const w=action('panel','waste-replace','更换已满的废弃枪头内盒',undefined,'封存已使用的'+wasteTipCapacity+'支枪头，换入空内盒；记录更换，不把旧耗材当作消失或复用。');w.focus=['waste'];return w}
      if(!toolSpecs[s.selectedTool].micro&&(s.repetition<step.repetitions||canKeepGlassTool(s)))return action('drop',tool,'移回同一液源，继续下一次取液',step.source,'排液后抬起管尖，保持在手，移回液源。')
      if(!p.released)return action('drop',tool,toolSpecs[s.selectedTool].micro?'移至废弃盒并退下用过的枪头':'将移液管放回独立支架',toolSpecs[s.selectedTool].micro?'waste':'glass-tool-rack:'+s.selectedTool)
      if(s.repetition>=step.repetitions&&p.caps[step.source])return action('tap',step.source+':cap','盖好来源容器')
      if(s.repetition>=step.repetitions&&step.cold&&p.locations[step.source]!=='ice')return action('drop',step.source,'将酶管放回原来的冰盒孔位','ice')
      return action('panel','transfer-complete','完成本次移液')
    }
    if(micro&&!s.tipAttached&&cleanTipsUsed(consumables(p))>=cleanTipCapacity){const w=action('panel','tips-restock','更换已空的洁净枪头托盘',undefined,'本托盘24支已用完。领取一盘新的密封洁净枪头，旧托盘使用数继续保留。');w.focus=['tipbox'];return w}
    if (toolSpecs[s.selectedTool].micro && !s.tipAttached) return action('drop',tool,'将移液器移到枪头盒上方，松手装头','tipbox')
    if(step.source==='reaction'&&p.locations.reaction==='equipment:slot'&&!p.caps['equipment:lid'])return action('tap','equipment:lid','先打开设备盖，取出反应容器')
    if(step.source==='reaction'&&p.locations.reaction==='equipment:slot')return action('drop','reaction','将反应容器移至取样台','reaction-home')
    if(step.source==='reagent:rutin'&&!p.fields.rutinMixed)return action('hold',step.source,'轻柔摇匀芦丁分散液',undefined,'按投料当量使用分散液，不假定芦丁已完全溶解。')
    if (!p.caps[step.source]) return action('tap',step.source + ':cap','打开 '+reagentName(step.source)+' 的盖子')
    if (!s.aspirated && !s.cycleDispensed) {
      if (p.dock !== step.source) return action('drop',tool,'将'+(micro?'枪尖':'管尖')+'移至 '+reagentName(step.source)+' 液面',step.source,'从瓶口上方进入，管尖刚浸入液面。')
      return action('hold',tool+(micro?':plunger':':plunger-aspirate'),'吸取 '+volumeLabel+' '+(step.source==='reaction'?'反应液':reagentName(step.source)),undefined,micro?'先预压第一档，再浸入液面，缓慢释放吸液。':'按住吸液键，观察液柱上升，达到目标刻度后松开。')
    }
    if (!s.cycleDispensed) {
      if(target==='reaction'&&p.locations.reaction==='equipment:slot'&&!p.caps['equipment:lid'])return action('tap','equipment:lid','打开设备盖，准备加样')
      if(target==='reaction'&&p.locations.reaction==='equipment:slot')return action('drop','reaction','将反应容器移至加样台','reaction-home')
      if (!p.caps[target]) return action('tap',target + ':cap','打开目标容器盖')
      if (p.dock !== target) return action('drop',tool,'将工具移入 ' + (target.startsWith('sample:') ? displaySampleId(target) : '反应容器'),target)
      return action('hold',tool+(micro?':plunger':':plunger-dispense'),'向 '+reagentName(target)+' 加入 '+volumeLabel,undefined,micro?'沿管内壁排液，完成吹出后移出，再释放柱塞。':'管尖贴近接收容器内壁，轻按排液键，观察液柱下降。')
    }
    if (!p.released) return action('drop',tool,toolSpecs[s.selectedTool].micro ? '移至废弃盒并退下用过的枪头' : '将移液管放回专用支架',toolSpecs[s.selectedTool].micro ? 'waste' : 'glass-tool-rack')
    return action('tap',step.source + ':cap','盖好来源容器，完成本次移液')
  }
  if (step.kind === 'action') return actionPlan(s)[p.cursor] ?? action('tap','notebook','查看记录')
  if (step.kind === 'settings' || step.kind === 'hplc' && s.hplcStage === 'settings') {
    const panel=action('panel','settings',step.kind==='hplc'?'在面板核对 HPLC 方法':'在面板核对并应用反应条件',undefined,'文献值与教学补全分别标记；应用后仍需操作真实设备。')
    panel.focus=[step.kind==='hplc'?'hplc':'equipment'];return panel
  }
  if (step.kind === 'timeline') {
    if(p.caps.reaction)return action('tap','reaction:cap','盖紧反应容器后再继续培养')
    if(p.locations.reaction==='reaction-home'&&!p.caps['equipment:lid'])return action('tap','equipment:lid','打开设备门，准备重新装载')
    if(p.locations.reaction==='reaction-home')return action('drop','reaction','将反应容器重新装入设备','equipment:slot')
    if(p.caps['equipment:lid'])return action('tap','equipment:lid','关闭设备门，恢复反应／培养')
    return step.mode==='start'&&!s.timelineStarted?action('hold','equipment:start','按住设备启动键，启动反应'):action('panel','clock',step.timeLabel,undefined,'面板推进教学时间；仅推进时间，取样仍需手动完成。')
  }
  if (step.kind === 'mass') {
    if(p.locations.reaction==='equipment:slot'&&!p.caps['equipment:lid'])return action('tap','equipment:lid','打开摇床门，取出摇瓶')
    if(p.locations.reaction==='equipment:slot')return action('drop','reaction','将摇瓶移至投料位','reaction-home')
    if(!p.caps.reaction)return action('tap','reaction:cap','打开摇瓶盖')
    const phase=p.fields['mass:phase']??0
    if(phase===0)return !p.caps['balance:lid']?action('tap','balance:lid','打开天平防风罩'):action('drop','boat','把空称量舟放到称盘上','balance:pan')
    if(phase===1)return action('tap','balance:tare','称量舟在称盘上，按去皮键')
    if(phase===2)return !p.caps['solid:quercetin']?action('tap','solid:quercetin:cap','打开槲皮素固体瓶'):action('drop','spatula','用药匙取槲皮素固体','solid:quercetin')
    if(phase===3)return action('drop','spatula','把药匙中的固体加到已去皮的称量舟','boat')
    if(phase===4)return action('adjust','spatula','调整药匙加料量，达到 '+step.expectedG.toFixed(4)+' g',undefined,step.formula+'；读数为教学称量，不是文献实测值。')
    if(phase===5&&p.caps['solid:quercetin'])return action('tap','solid:quercetin:cap','盖紧固体试剂瓶')
    if(phase===5&&p.locations.spatula==='boat')return action('drop','spatula','移开药匙，放回专用支座','spatula-rest')
    if(phase===5)return p.caps['balance:lid']?action('tap','balance:lid','关闭防风罩，核对稳定净质量'):action('panel','mass-confirm','记录净质量 '+step.expectedG.toFixed(4)+' g',undefined,step.formula)
    return !p.caps['balance:lid']?action('tap','balance:lid','打开防风罩，取出称量舟'):action('drop','boat','将已称量槲皮素从称量舟转移至摇瓶','reaction')
  }
  if (step.kind === 'hplc') {
    if (s.hplcStage === 'inject') {
      const id=vialIds(s).find(id=>!p.loaded.includes(id)),needsStandard=!p.fields['hplc:standard']
      const needsQuercetin=s.routeId==='R3'&&!p.fields['hplc:quercetin']
      if((id||needsStandard||needsQuercetin)&&!p.caps['hplc:lid'])return action('tap','hplc:lid','打开自动进样器')
      if(needsStandard)return action('drop','standard:isoquercitrin','装入教师预配的异槲皮苷对照液','hplc:tray','来源：分析平台预先配制的身份对照液；500 μL为教学供液量。未给出校准浓度，不据此反算样品浓度。')
      if(needsQuercetin)return action('drop','niu:quercetin-standard','装入槲皮素标准品','hplc:tray')
      return id?action('drop',id,'按编号装入进样瓶 '+displaySampleId(id),'hplc:tray'):action('tap','hplc:lid','关闭自动进样器')
    }
    if (s.hplcStage === 'run') return action('hold','hplc:start','启动 HPLC 检测',undefined,'核对样品编号与检测方法，确认后开始检测。')
    return action('tap','hplc:screen','确认检测完成，保存结果')
  }
  return action('tap','notebook','记录并完成本路线')
}
export function adjust(s: RouteSession, source: string, delta: number): boolean {
  const p = physical(s), want = instruction(s)
  if (want.kind !== 'adjust' || want.source !== source || !Number.isFinite(delta)) return false
  const step = currentStep(s)
  if (step.kind === 'transfer') {
    const spec = toolSpecs[s.selectedTool], divisor = spec.micro ? 1 : 1000
    const value = Number(s.volumeText || 0) * divisor
    s.volumeText = String(Math.round(Math.max(spec.minUl,Math.min(spec.maxUl,value + delta)) * 1000) / 1000 / divisor)
  } else if (source === 'spatula') s.massText = Math.max(0, Math.min(2,Math.round((Number(s.massText || 0) + delta) * 10000)/10000)).toFixed(4)
  else {
    const f = currentField(s), key = f?.key ?? source
    p.fields[key] = Math.max(0, Math.min(key === 'ph' ? 14 : 20000, Math.round(((p.fields[key] ?? 0) + delta) * 1000)/1000))
  }
  s.message = '读数已更新；按下实体操作件确认。'; s.messageKind = 'info'
  return true
}
export function adjustmentScale(s: RouteSession, source: string): number {
  if (source === 'spatula') return .01
  if (source.includes('rcf')) return 1000
  const step = currentStep(s)
  if (step.kind === 'transfer') return toolSpecs[s.selectedTool].micro ? (s.selectedTool === 'P20' ? 1 : 10) : 100
  const f = currentField(s)
  return f?.key === 'flow' || f?.key === 'ph' ? .1 : f?.key === 'wavelength' ? 10 : 1
}
function fail(s: RouteSession, text: string): false { s.message = text; s.messageKind = 'error'; return false }
function canKeepGlassTool(s:RouteSession):boolean {
  const step=currentStep(s), next=currentRoute(s).steps[s.stepIndex+1]
  return step.kind==='transfer' && next?.kind==='transfer' && !toolSpecs[s.selectedTool].micro && next.tool===s.selectedTool && next.source===step.source
}
export function canRepeatProcedure(s:RouteSession):boolean {
  if(!s.started||s.complete||s.needsReset)return false
  const step=currentStep(s), p=physical(s)
  if(step.kind==='transfer'){
    const previous=currentRoute(s).steps[s.stepIndex-1]
    if(previous?.kind!=='transfer'||previous.source!==step.source)return false
    const sameTechnique=toolSpecs[previous.tool].micro===toolSpecs[step.tool].micro
    return sameTechnique&&(p.transfers??[]).filter(t=>t.step===previous.id).length>=previous.repetitions
  }
  if(step.kind==='hplc')return s.hplcStage==='inject'&&instruction(s).source.startsWith('vial:')&&p.loaded.length>0
  if(step.kind!=='action')return false
  if(s.routeId==='chem-acid'){
    const want=instruction(s)
    if(step.id==='chem-b-prepare')return want.source.startsWith('acid-prepare:')
  if(step.id==='chem-b-load'||step.id==='chem-b-sample')return p.cursor>0&&want.source!=='acid-cool'
    if(step.id==='chem-b-spin'){
      const previous=p.events.filter(event=>event.step===step.id)
      return want.kind==='drop'&&(want.target?.startsWith('centrifuge:slot:')&&previous.some(event=>event.target?.startsWith('centrifuge:slot:'))||
        want.target?.startsWith('rack:')&&previous.some(event=>event.target?.startsWith('rack:')))||false
    }
    if(step.id==='chem-b-filter')return p.events.some(e=>e.step===step.id&&e.target?.startsWith('vial-rack:'))
    if(step.id.startsWith('chem-b-lc'))return want.source.startsWith('vial:')&&p.loaded.some(id=>id.startsWith('vial:'))
  }
  if(step.id.startsWith('r2-heat'))return p.events.some(e=>e.step!==step.id&&e.source==='quench:start'&&e.kind==='hold')
  if(step.id==='r2-mix')return p.events.some(e=>e.step==='r2-prewarm'&&e.source==='reaction'&&e.kind==='hold')
  const mixing=step.id==='r1-filter'&&s.actionIndex===0
  if(mixing)return p.events.some(e=>e.step!==step.id&&e.kind==='hold'&&(e.source==='vortex:start'||e.source==='reaction'&&e.step==='r1-mix'))
  const filtering=step.id==='r2-filter'&&s.actionIndex===0||step.id==='r1-filter'&&s.actionIndex===1
  if(filtering){
    const completed=p.events.filter(e=>e.step===step.id&&e.target?.startsWith('vial-rack:')).length
    return completed>0&&completed<Math.min(s.sampleCount,sampleIds(s).length)
  }
  if(step.id==='r2-tlc')return false
  return false
}

function finishTransfer(s:RouteSession){
 const p=physical(s),step=currentStep(s),tool=s.selectedTool,volume=s.volumeText
 performPrimary(s);const next=currentStep(s)
 const keep=next.kind==='transfer'&&next.tool===tool&&(toolSpecs[tool].micro||step.kind==='transfer'&&next.source===step.source)
 p.toolReady=keep;p.held=keep?'tool:'+tool:null;p.released=false;p.dock=null;p.adjusted=false
 physical(s)
 if(keep&&next.kind==='transfer'&&step.kind==='transfer'&&next.expectedUl===step.expectedUl){s.volumeText=volume;p.adjusted=true}
}
function thermalGuard(s:RouteSession,want:Instruction):string|null {
 const p=physical(s)
 if(s.planId!=='scheme-2002'||currentStep(s).id!=='chem-a-protect')return null
 if(want.source==='chem:heat-start'&&want.kind==='hold'&&(!p.processed['feed:chem:feed:quercetin']||!p.processed['feed:chem:feed:ph2ccl2']))return '先分别加入本组槲皮素和保护试剂。'
 if(want.source==='chem:heat-start'&&want.kind==='hold'&&(p.locations['chem:flask']!=='chem:heat-seat'||p.fields['chem:temperature']!==180))return '请先装好反应瓶，并将温度设定为 180°C。'
 if(want.source==='chem:cool'&&(!p.processed['chem:heat:held']||!p.events.some(e=>e.step==='chem-a-protect'&&e.source==='chem:heat-start'&&e.kind==='tap')))return '先完成图示保温并关闭加热，再等待冷却。'
 if(want.source==='chem:flask'&&want.target==='chem:flask-rest'&&(!p.processed['chem:heat:cooled']||p.fields['chem:sample-temperature']!==25))return '反应瓶仍处于热状态，请先停热并完成冷却。'
 return null
}
function commitInstruction(s: RouteSession, want: Instruction): boolean {
  const p = physical(s), step = currentStep(s),resources=consumables(p)
  const thermalError=thermalGuard(s,want);if(thermalError)return fail(s,thermalError)
  if(s.planId==='scheme-2002'){const error=chemicalAnalysisGuard(p,want);if(error)return fail(s,error)}
  if(s.planId==='scheme-2002'&&step.id==='chem-a-9'&&want.source==='chem:flask'&&want.target==='chem:flask-rest'&&(p.fields['h2:hydrogen-on']||p.fields['h2:inert-on']||p.fields['h2:stirring']))return fail(s,'请先关闭供气并停止搅拌，再移动反应瓶。')
  const h2Error=hydrogenationGuard(p,want);if(h2Error)return fail(s,h2Error)
  const feedError=feedGuard(p,want);if(feedError)return fail(s,feedError)
  if(s.planId==='scheme-2002'&&currentStep(s).id==='chem-a-9'){const deacError=deacetylationGuard(p,want);if(deacError)return fail(s,deacError)}
  if(s.planId==='scheme-2002'&&['chem-a-isolate','chem-a-6','chem-a-9'].includes(step.id)){const error=columnGuard(p,want,step.id);if(error)return fail(s,error)}
  const pdError=wetCatalystGuard(p,want);if(s.planId==='scheme-2002'&&step.id==='chem-a-9'&&pdError)return fail(s,pdError)
  if(step.id==='chem-b-load'&&(!p.processed[want.source]?.includes('prepared')||p.caps[want.source]))return fail(s,acidName(want.source)+' 样品须完成配制并封管。')
  if(step.id==='chem-b-sample'&&want.kind==='drop'&&!p.processed[want.source]?.includes('heated'))return fail(s,acidName(want.source)+' 尚未完成水浴。')
  if(want.source.startsWith('acid-spin:')&&!p.processed[acidTube(want.source.slice(10))]?.includes('cooled'))return fail(s,'请先取出并冷却该样品。')
  if(step.id==='chem-b-filter'&&want.source.startsWith('syringe-fill:')&&!p.processed[want.source.slice(13).replace(/^aliquot:/,'')]?.includes('spun'))return fail(s,'该样品需先离心。')
  if(step.id.startsWith('chem-b-lc')&&want.kind==='drop'&&want.source.startsWith('vial:')&&(!p.processed[want.source]?.includes('chem-b-filter')||p.caps[want.source]))return fail(s,'请先过滤并封好 '+acidName(want.source)+' 的进样瓶。')
  if(want.source.startsWith('a-handoff:')){
    const item=synthesisPath(s.planId).find(row=>row.id===step.id)
    if(!item||!p.processed['chem:a:'+item.input])return fail(s,'请先制备并收集上一步的产物。')
  }
  if(want.source==='chem:crystal-dish'&&!p.processed['chem:a:solid'])return fail(s,'先重结晶、过滤并干燥，再称量保护产物。')
  if(want.source==='a-prediction'&&!['3-O','5-O','7-O','尚不能判断'].includes(s.settingText.prediction??''))
    return fail(s,'请选择一个可能的连接位置，或记录尚不能判断。')
  if(want.source==='a-materials'&&(!p.processed['chem:a:protected']||!p.processed['chem:a:identified']))return fail(s,'请先分离保护产物并查看中间体鉴定记录。')
  if(want.source==='sep-keep'&&s.settingText.phase!==(synthesisPlan(s.planId).position==='7-O'?'lower':'upper'))return fail(s,'请根据本步萃取溶剂判断有机相的位置，再选择保留哪一相。')
  if(want.source==='a-nmr-prepare'&&(!p.volumes['vial:chem:product']||p.caps['vial:chem:product']))return fail(s,'请先盖好送检样品瓶。')
  const chemical=synthesisPlan(s.planId)
  if(want.source==='a-identity'&&(
    p.volumes['vial:chem:product']!==100||p.caps['vial:chem:product']||
    s.settingText.position!==chemical.position||s.settingText.anomer!=='β'||chemical.mass&&s.settingText.ion!==chemical.mass
  ))return fail(s,'请核对送检样品、连接位置、构型与所选分子离子读数。')
  if(want.kind==='hold'&&p.locations[want.source]==='vortex')p.processed[want.source]=[...(p.processed[want.source]??[]),'vortex:mixed']
  p.events.push({step: step.id,source: want.source,target: want.target,kind: want.kind})
  p.events = p.events.slice(-1500)
  if(want.source==='tips-restock'||want.source==='waste-replace'){
    if(want.source==='tips-restock')resources.cleanTray++;else resources.wasteBin++
    s.log.push({kind:'action',text:want.source==='tips-restock'?'耗材交接：更换洁净枪头托盘；累计领用 '+resources.tipsIssued+' 支。':'耗材交接：封存废弃内盒并更换空盒；累计废弃 '+resources.tipsDiscarded+' 支。'})
    s.message=want.text+' · 已记录';s.messageKind='success';return true
  }
  if(want.target==='waste'&&/^tool:P(20|200)$/.test(want.source))resources.tipsDiscarded++
  if (!s.started) { startSession(s); physical(s); return true }
  if (s.complete) return true
  if (s.needsReset) {
    for(const item of p.transfers??[])if(item.step===step.id){p.volumes[item.source]=(p.volumes[item.source]??0)+item.volume;p.volumes[item.target]=(p.volumes[item.target]??0)-item.volume}
    p.transfers=(p.transfers??[]).filter(item=>item.step!==step.id)
    finishTransfer(s);return true
  }
  if (want.source.endsWith(':cap')) {
    const id = want.source.slice(0,-4)
    p.caps[id] = want.text.includes('打开') ? true : want.text.includes('盖') ? false : !p.caps[id]
  }
  if (want.source.endsWith(':lid')) p.caps[want.source] = /打开|开盖/.test(want.text)?true:/关闭|关门|复位/.test(want.text)?false:!p.caps[want.source]
  if (want.kind === 'drop') p.locations[want.source] = want.target!
  if (step.kind === 'transfer') {
    const target = transferTarget(s)
    if(want.source==='equipment:lid')return true
    if(want.kind==='hold'&&want.source==='reagent:rutin'){p.fields.rutinMixed=1;return true}
    if(want.kind==='panel'&&want.source==='transfer-complete'){finishTransfer(s);return true}
    if(s.cycleDispensed&&want.kind==='drop'&&want.target===step.source){finishTransfer(s);physical(s).dock=step.source;return true}
    if(step.cold&&s.cycleDispensed&&p.released&&want.target==='ice'){finishTransfer(s);return true}
    if (step.cold && !s.retrieved) { s.retrieved = true; return true }
    if (!p.toolReady) {
      selectTool(s, want.source.slice(5) as ToolId); p.toolReady = true; p.held = want.source;if(!s.volumeText)s.volumeText=String(toolSpecs[s.selectedTool].minUl/(toolSpecs[s.selectedTool].micro?1:1000));return true
    }
    if (want.source==='glass-volume') {s.volumeText=String(step.expectedUl/1000);p.adjusted=true;return true}
    if (!p.adjusted) { const parsed = parseSessionVolume(s.volumeText,s.selectedTool); if (parsed.error || !parsed.value) return fail(s,parsed.error || '请先调节体积。'); if(Math.abs(parsed.value-step.expectedUl)>1e-6)return fail(s,'当前 '+parsed.value+' μL，本步需要 '+step.expectedUl+' μL。可直接修改，无需重做。');p.adjusted = true; return true }
    if (want.target === 'tipbox') { resources.tipsIssued++;s.tipAttached = true;p.dock='tipbox';p.fields['tipsUsed']=(p.fields['tipsUsed']??0)+1;return true }
    if (want.source.endsWith(':cap')) {
      s.opened = !!p.caps[step.source]
      if (s.cycleDispensed && p.released && !step.cold) { finishTransfer(s) }
      return true
    }
    if(want.kind==='drop'&&want.source==='reaction'&&want.target==='reaction-home'){p.dock=null;return true}
    if (want.kind === 'drop' && !s.cycleDispensed) { p.dock = want.target!; return true }
    if (want.kind === 'hold') {
      const volume = parseSessionVolume(s.volumeText,s.selectedTool).value!
      if (!s.aspirated) {
        if ((p.volumes[step.source]??100000)<volume) return fail(s,reagentName(step.source)+'余量不足，不能吸取。')
        s.opened = true; performPrimary(s)
        if(s.aspirated)p.volumes[step.source]=(p.volumes[step.source]??(step.source==='reaction'?0:100000))-volume
      } else {
        performPrimary(s)
        if (s.cycleDispensed) {
          ;(p.transfers??=[]).push({step:step.id,source:step.source,target,volume})
          p.volumes[target] = (p.volumes[target] ?? 0) + volume
          // Source was debited during aspiration; never debit it twice.
          p.processed[target] = [...(p.processed[target] ?? []),step.id]
          if(step.id==='r2-enzyme')p.clock=0
          p.dock = null
        }
      }
      return true
    }
    if (s.cycleDispensed) { p.released = true; p.held = toolSpecs[s.selectedTool].micro?'tool:'+s.selectedTool:null; s.tipAttached = false;p.dock=toolSpecs[s.selectedTool].micro?'waste':null }
    return true
  }
  if (step.kind === 'action') {
    commitHydrogenation(p,want);commitFeed(p,want)
    if(s.planId==='scheme-2002')commitChemicalAnalysis(p,want)
    if(s.planId==='scheme-2002'&&['chem-a-isolate','chem-a-6','chem-a-9'].includes(step.id))commitColumn(p,want,step.id)
    if(s.planId==='scheme-2002'&&step.id==='chem-a-9'){commitWetCatalyst(p,want);commitDeacetylation(p,want)}
    if(want.source==='fed-setup'){p.volumes.reaction=1000;p.processed.reaction=['1 mL 分批加料起始体系']}
    if(want.source.startsWith('fed-enzymes-'))p.processed[want.source]=['补加两酶，按原方案名义活性']
    if(want.source==='uv-method')p.processed['uv:method']=['405 nm']
    if(want.source==='od600:zero')p.processed['uv:blank']=['已校正']
    if(want.source==='uv-sample')p.processed['od:cuvette']=['本组反应后样品']
    if(want.source==='od600:start')p.processed['uv:measured']=['相对酶活']
    if(want.source==='blank-background')p.processed['control:blank']=['无酶','待测']
    if(s.routeId==='chem-acid'){
      const cases=selectedAcidCases(s),first=acidTube(cases[0].id)
      const tag=(id:string,status:string)=>{(p.processed[id]??=[]).push(status)}
      if(want.source==='acid-prime'){
        p.volumes[first]=(p.volumes[first]??0)+Number.parseFloat(cases[0].name)/10*5000
        p.caps[first]=false
      }
      if(want.source==='acid-top-up')p.volumes[first]=5000
      if(step.id==='chem-b-prepare'&&want.source===first+':cap')tag(first,'prepared')
      if(want.source.startsWith('acid-prepare:')){
        const id=acidTube(want.source.slice(13))
        p.volumes[id]=5000;p.caps[id]=false;tag(id,'prepared')
      }
      if(want.source==='acid-bath-settings'){
        p.settings={...p.settings,'acid:temperature':70,'acid:rpm':120,'acid:duration':20}
      }
      if(step.id==='chem-b-wait'){p.clock=1200;sampleIds(s).forEach(id=>tag(id,'heated'))}
      if(want.source==='acid-cool'){sampleIds(s).forEach(id=>tag(id,'cooled'));s.sampleCount=sampleIds(s).length}
      const prepareAliquot=(id:string)=>{
        const position=sampleIds(s).indexOf(id)
        p.volumes[id]-=1200;p.volumes[acidAliquot(id)]=1200
        p.locations[acidAliquot(id)]='rack:'+position
      }
      if(want.source==='acid-aliquot'){
        sampleIds(s).forEach(prepareAliquot)
        p.volumes['acid-balance']=1200;p.locations['acid-balance']='rack:15'
        p.settings={...p.settings,'acid:centrifugeRpm':10000,'acid:centrifugeMin':10}
      }
      if(step.id==='chem-b-spin'&&want.source==='centrifuge:start')sampleIds(s).forEach(id=>tag(id,'spun'))
      if(want.source.startsWith('acid-spin:')){
        const id=acidTube(want.source.slice(10));prepareAliquot(id);tag(id,'spun')
      }
      if(want.source==='acid-change-vials'){
        p.loaded.forEach(id=>{delete p.locations[id]})
        p.loaded=[]
        for(const [index,firstVial] of vialIds(s).entries()){
          const secondVial=acidSecondVialIds(s)[index]
          const aliquot=(p.volumes[firstVial]??0)/2
          p.volumes[firstVial]-=aliquot
          p.volumes[secondVial]=aliquot
          p.caps[secondVial]=false
          tag(secondVial,'chem-b-filter')
        }
      }
      if(step.id.startsWith('chem-b-lc')&&want.source==='hplc:screen')
        (step.id===acidAnalysis[0].id?vialIds(s):acidSecondVialIds(s)).forEach(id=>tag(id,step.id))
    }
    if(want.source==='niu-samples'){
      p.volumes['niu:quercetin-standard']=500
      p.volumes['vial:sample:BSCG']=500
      p.processed['vial:sample:BSCG']=['已准备分析样品']
      s.sampleCount=1
    }
    if(want.source==='sep-load')p.processed['sep:loaded']=['本组反应液']
    if(want.source==='chem:sep-stopper'&&want.text.includes('取下'))p.processed['sep:unstoppered']=['已取下']
    if(want.source==='chem:sep-valve')p.processed['sep:lower']=['下层液已收集']
    if(want.source==='chem:sep-pour')p.processed['sep:upper']=['上层液已收集']
    if(want.source==='sep-keep')p.processed['sep:retained']=[chemical.position==='7-O'?'下层二氯甲烷相':'上层乙酸乙酯相']
    if(want.source==='chem:heat-start'&&want.kind==='hold')p.fields['chem:sample-temperature']=180
    if(want.source==='a-protect-hold')p.processed['chem:heat:held']=['图示 180°C、5 min；教学时间压缩']
    if(want.source==='chem:cool'){p.fields['chem:sample-temperature']=25;p.processed['chem:heat:cooled']=['教学模型已冷却；原文冷却时长未披露']}
    if(want.source==='a-protect-end'&&s.planId==='scheme-2002')p.processed['chem:heat:cooled']=['已关闭加热并确认冷却']
    if(want.source==='a-map-isolate')p.processed['chem:a:6']=['本组已分离糖基化中间体']
    if(want.source==='a-protect-start')p.processed['chem:a:crude']=['槲皮素','保护反应']
    if(want.source==='a-protect-column')p.processed['chem:a:column']=['保护反应粗品','已上样']
    if(want.source==='chem:column-valve')p.processed['chem:a:fractions:'+step.id]=['已收集编号馏分']
    if(want.source.startsWith('a-workup:'))p.processed[want.source]=[want.text,...chemicalOperation(s.planId,want.source)]
    if(want.source==='a-protect-dry')p.processed['chem:a:solid']=[chemical.position==='7-O'?synthesisPlan('position-3').start:chemical.start,'干燥固体']
    if(want.source==='a-protect-weigh')p.processed['chem:a:protected']=[chemical.position==='7-O'?synthesisPlan('position-3').start:chemical.start,'已称量']
    if(want.source==='a-protect3-isolate')p.processed['chem:a:protected']=[chemical.start,'已分离干燥']
    if(want.source==='a-protected-evidence'&&s.planId==='scheme-2002')p.processed['chem:a:protected']=[chemical.start,'本组已分离保护物']
    if(want.source==='a-protected-evidence'||want.source==='a-protected3-evidence'){
      const name=want.source==='a-protected-evidence'&&chemical.position==='7-O'?synthesisPlan('position-3').start:chemical.start
      p.processed['chem:a:identified']=[name,s.planId==='scheme-2002'?'已查看路线图中的中间体结构参照':'已查看中间体核磁峰表与结构参照']
      s.log.push({kind:'result',text:'中间体记录：'+name+(s.planId==='scheme-2002'?'；已观察图示结构参照，未生成实测谱图。':'；核磁峰表与结构参照已记录。')})
    }
    if(want.source==='a-prediction'){
      p.processed['chem:a:prediction']=[s.settingText.prediction]
      s.log.push({kind:'action',text:'接糖位置预测：'+s.settingText.prediction})
    }
    if(want.source==='a-materials')p.processed['chem:a:2']=[chemical.start,sugarDonor]
    if(step.id==='chem-a-wait'&&typeof chemical.hours==='number')p.clock=chemical.hours*60
    if(want.source.startsWith('acid-lc-method:'))s.log.push({kind:'action',text:want.text+' · '+want.detail})
    if(want.source==='a-ms-prepare')p.processed['ms:batch']=[s.planId==='scheme-2002'?'同批产物独立取样，ESI-MS 文献参照':'同批产物独立取样，高分辨质谱已分析']
    if(want.source==='a-nmr-prepare')p.processed['nmr:tube']=['待鉴定的槲皮素葡萄糖苷','同批核磁管']
    if(want.source==='nmr:start')p.processed['nmr:tube']?.push('核磁采集完成')
    if(want.source.startsWith('a-handoff:')){
      const item=synthesisPath(s.planId).find(row=>row.id===step.id)!
      p.processed['chem:a:'+item.output]=[item.inputName,item.outputName,'已收集']
      s.log.push({kind:'action',text:item.inputName+' → '+item.outputName+'（已收集）'})
      if(item.output==='9'||s.planId==='scheme-2002'&&item.output==='3'){p.processed['chem:product']=[item.outputName,...(s.planId==='scheme-2002'?['500 μL 教学分析母液；非文献分离产物体积或质量']:[])];p.volumes['chem:product']=500}
    }
    if(want.source==='a-identity'){p.processed['vial:chem:product']=[chemical.position,'β',chemical.mass].filter(Boolean);s.log.push({kind:'result',text:'结构判读通过：'+chemical.product})}
    if(want.source.startsWith('chem:')||want.source==='chem-handoff'||want.source==='chem-time'){
      s.log.push({kind:'action',text:want.text+(want.source==='chem-handoff'?'（教学交接）':'')})
    }
    if(want.source.startsWith('syringe-fill:')){
      const id=want.source.slice(13),available=p.volumes[id]??0
      const amount=s.routeId==='chem-acid'?Math.min(1000,available):available
      p.volumes.syringe=amount;p.volumes[id]=available-amount
      p.locations[id]=s.routeId==='chem-acid'?'rack:'+sampleIds(s).indexOf(id.replace(/^aliquot:/,'')):'rack'
      p.fields.filterSample=sampleIds(s).indexOf(id.replace(/^aliquot:/,''))
    }
    if(want.source==='filter:start'){
      const id=sampleIds(s)[p.fields.filterSample??0],vial='vial:'+id;p.volumes[vial]=p.volumes.syringe??0;p.volumes.syringe=0;p.processed[vial]=[...(p.processed[vial]??[]),step.id]
    }
    if(want.source==='analysis-handoff'){
      for(const id of sampleIds(s).slice(0,s.sampleCount)){
        p.processed[id]=[...(p.processed[id]??[]),'analysis-handoff']
        if(s.routeId==='R2')p.volumes[id]=0
        else {const vial='vial:'+id;p.volumes[vial]=p.volumes[id]??0;p.volumes[id]=0;p.locations[vial]='vial-rack:'+vial;p.processed[vial]=['analysis-handoff']}
      }
      performPrimary(s);return true
    }
    if(want.kind==='panel'&&want.source==='quench:settings'){p.fields['quench:temperature']=100;p.fields['quench:duration']=30}
    if(want.kind==='panel'&&want.source==='centrifuge:settings'){p.fields['centrifuge:rcf']=12000;p.fields['centrifuge:duration']=5}
    if (want.kind === 'hold') {
      for (const id of sampleIds(s)) if (p.locations[id]?.startsWith(want.source.split(':')[0])) {
        p.processed[id] = [...(p.processed[id] ?? []),step.id + ':' + s.actionIndex]
        if (want.source === 'dryer:start') p.volumes[id] = 0
        if(want.source==='filter:start'){const vial='vial:'+id;p.volumes[vial]=p.volumes[id]??0;p.volumes[id]=0;p.caps[vial]=true;p.processed[vial]=[...(p.processed[vial]??[]),step.id]}
      }
    }
    if(want.source==='quench:start'&&s.routeId==='R2')p.clock+=30
    if (want.target === 'hplc:tray' && !p.loaded.includes(want.source)) p.loaded.push(want.source)
    p.cursor++
    if (p.cursor >= actionPlan(s).length) {performPrimary(s);if(step.id==='r2-tlc')finishTlcMigration(s,p)}
    return true
  }
  if (step.kind === 'settings' || step.kind === 'hplc' && s.hplcStage === 'settings') {
    if(want.kind==='panel') {
      for(const f of fieldList(s)){
        const raw=s.settingText[f.key]??String(f.expected??0),value=Number(raw)
        if(!raw.trim()||!Number.isFinite(value)||f.expected!==undefined&&Math.abs(value-f.expected)>1e-6)return fail(s,f.label+'与本步条件不符；输入已保留，请修改。')
        s.settingText[f.key]=raw;p.fields[f.key]=value;(p.settings??={})[(step.kind==='hplc'?'hplc:':'equipment:')+f.key]=value
      }
      performPrimary(s);p.fieldIndex=0;return true
    }
    const f = currentField(s)!
    s.settingText[f.key] = String(p.fields[f.key] ?? 0); (p.settings??={})[(step.kind==='hplc'?'hplc:':'equipment:')+f.key]=p.fields[f.key]??0;p.fieldIndex++
    if (p.fieldIndex >= fieldList(s).length) { performPrimary(s); p.fieldIndex = 0 }
    return true
  }
  if (step.kind === 'mass') {
    if(want.source==='boat'&&want.target==='balance:pan')p.fields['mass:phase']=1
    if(want.source==='balance:tare'){p.balanceTared=true;s.massText='0.0000';p.fields['mass:phase']=2}
    if(want.source==='spatula'&&want.target==='solid:quercetin')p.fields['mass:phase']=3
    if(want.source==='spatula'&&want.target==='boat')p.fields['mass:phase']=4
    if(want.source==='spatula'&&want.kind==='adjust')p.fields['mass:phase']=5
    if(want.source==='mass-confirm'){
      if(Math.abs(Number(s.massText)-step.expectedG)>1e-6)return fail(s,'净质量与本组目标不符，请重新称量。')
      p.fields['mass:phase']=6;p.processed['mass:quercetin']=[String(step.expectedG)+' g','教学称量净质量',step.formula]
    }
    if(want.source==='boat'&&want.target==='reaction'){s.weighed=true;p.processed.reaction=[...(p.processed.reaction??[]),'已加入 '+step.expectedG+' g 槲皮素'];performPrimary(s)}
    return true
  }
  if (step.kind === 'hplc' && s.hplcStage === 'inject') {
    if (want.kind === 'drop') {
      if(want.source==='standard:isoquercitrin')p.fields['hplc:standard']=1
      else if(want.source==='niu:quercetin-standard')p.fields['hplc:quercetin']=1
      else if (!p.loaded.includes(want.source)) p.loaded.push(want.source)
    }
    else if(!p.caps['hplc:lid']&&p.fields['hplc:standard']&&p.loaded.length===vialIds(s).length) {p.caps['hplc:lid']=false;performPrimary(s)}
    return true
  }
  if(step.kind==='timeline'&&want.source!=='clock'&&want.source!=='equipment:start')return true
  if(step.id.startsWith('fed-wait-')&&want.source==='clock'){p.clock=Number(step.id.slice(9));performPrimary(s);return true}
  if (step.kind === 'timeline' && want.source === 'clock') p.clock=step.id==='r2-wait240'?240:step.id==='r2-wait90'?90:step.id==='r2-run'?(s.planId==='zhang-peaks'?30:60):step.id==='r3-culture'?720:step.id==='r3-convert'?2880:step.id==='r1-run'&&!s.planId?.startsWith('control-')?30:0
  performPrimary(s)
  return true
}
/** Optional teaching handoff, only before a transfer has started.
 * It commits each labelled aliquot once and records that no manual operation occurred.
 */
export function canTeachingTransfer(s:RouteSession):boolean {
 const step=currentStep(s),p=physical(s)
 return step.kind==='transfer' && s.started && !s.complete && !s.needsReset &&
   !p.busyUntil && !s.aspirated && !s.cycleDispensed && s.repetition===0 &&
   !(p.transfers??[]).some(item=>item.step===step.id)
}
export function teachingTransfer(s:RouteSession):boolean {
 if(!canTeachingTransfer(s)) return false
 const step=currentStep(s),p=physical(s)
 if(step.kind!=='transfer')return false
 const volume=step.expectedUl,total=volume*step.repetitions
 if(step.source==='reaction' && (p.volumes.reaction??0)<total)
   return fail(s,'反应容器余量不足，不能执行教学交接。')
 for(let i=0;i<step.repetitions;i++){
   s.repetition=i
   const target=transferTarget(s)
   p.volumes[step.source]=(p.volumes[step.source]??100000)-volume
   p.volumes[target]=(p.volumes[target]??0)+volume
   ;(p.transfers??=[]).push({step:step.id,source:step.source,target,volume})
   p.processed[target]=[...(p.processed[target]??[]),step.id+':teaching']
   p.caps[target]=false
   p.events.push({step:step.id,source:step.source,target,kind:'teaching-handoff'})
 }
 p.caps[step.source]=false
 if(step.id==='r2-enzyme')p.clock=0
 s.repetition=step.repetitions;s.cycleDispensed=true
 s.log.push({kind:'action',text:'教学交接（未手动移液）：'+step.title+'，'+step.repetitions+' 次，每次 '+volume+' μL。'})
 performPrimary(s)
 p.held=null;p.toolReady=false;p.dock=null;p.adjusted=false;p.released=false
 s.message='已按方案完成教学交接；样品和加样记录已保存，未计为手动操作。'
 s.messageKind='success'
 physical(s)
 return true
}

export function canBatch(s:RouteSession):boolean {
 const step=currentStep(s),p=physical(s)
 return step.kind==='transfer'&&s.started&&!s.complete&&!s.needsReset&&!p.busyUntil&&(!s.cycleDispensed||!toolSpecs[s.selectedTool].micro&&s.repetition<step.repetitions)&&s.repetition>0&&s.repetition<step.repetitions
}
function simulateBatch(s:RouteSession,label:string,continues:(draft:RouteSession)=>boolean):boolean {
 const draft=structuredClone(s),initialEvents=new Set(physical(draft).events),initialLog=draft.log.length
 let count=0
 while(continues(draft)&&count<250){
  const want=instruction(draft),step=currentStep(draft)
  if(want.kind==='adjust'&&step.kind==='transfer'){
   const current=Number(draft.volumeText||0)*(toolSpecs[draft.selectedTool].micro?1:1000)
   if(!adjust(draft,want.source,step.expectedUl-current))return fail(s,'当前读数无法批量应用。')
  }
  if(!dispatchPhysical(draft,{kind:want.kind==='adjust'?'tap':want.kind,source:want.source,target:want.target},1000))return fail(s,draft.message)
  tickPhysical(draft,10000)
  if(draft.needsReset||draft.messageKind==='error')return fail(s,draft.message)
  count++
 }
 if(!count||continues(draft))return fail(s,'当前操作未能批量完成，请按提示检查器材和样品。')
 for(const event of physical(draft).events)if(!initialEvents.has(event))event.method='batch'
 for(const item of draft.log.slice(initialLog))item.text='批量模拟 · '+item.text
 draft.log.push({kind:'action',text:'批量模拟 · '+label})
 draft.message='已处理其余重复，继续当前提示。';draft.messageKind='success'
 Object.assign(s,draft)
 return true
}
function runBatch(s:RouteSession,one=false):boolean {
 if(!canBatch(s))return false
 const step=currentStep(s)
 if(step.kind!=='transfer')return false
 const initial=s.repetition
 return simulateBatch(s,step.title,draft=>currentStep(draft).id===step.id&&(!one||draft.repetition===initial||draft.cycleDispensed))
}
export function skipRepeatedProcedure(s:RouteSession):boolean {
 if(canBatch(s))return runBatch(s)
 if(physical(s).busyUntil||!canRepeatProcedure(s))return false
 const step=currentStep(s),index=s.actionIndex,initialWant=instruction(s)
 return simulateBatch(s,step.title,draft=>{
  if(currentStep(draft).id!==step.id)return false
  if(step.id==='chem-b-spin'){
    const want=instruction(draft)
    return want.kind==='drop'&&(initialWant.target?.startsWith('centrifuge:slot:')?want.target?.startsWith('centrifuge:slot:'):want.target?.startsWith('rack:'))===true
  }
  if(step.kind==='hplc'||step.id.startsWith('chem-b-lc'))return instruction(draft).source.startsWith('vial:')
  if(step.id==='chem-b-sample'&&instruction(draft).source==='acid-cool')return false
  return step.kind!=='action'||draft.actionIndex===index
 })
}
export function dispatchPhysical(s: RouteSession, intent: Intent, now = Date.now()): boolean {
  if(intent.kind==='panel' && intent.source==='teaching-transfer')return teachingTransfer(s)
  const p = physical(s)
  if(intent.kind==='panel'&&(intent.source==='batch'||intent.source==='batch-one'))return runBatch(s,intent.source==='batch-one')
  if (p.busyUntil) return fail(s,'设备正在运行，请稍候。')
  const want = instruction(s)
  if (intent.kind === 'adjust') return adjust(s,intent.source,intent.delta ?? 0)
  const match = intent.source === want.source && (want.kind === 'adjust' ? intent.kind === 'tap' : intent.kind === want.kind) && intent.target === want.target
  if (!match) return fail(s,'此操作未改变实验。当前应：' + want.text)
  if (want.kind === 'adjust') {
    const step = currentStep(s)
    const f = currentField(s)
    const expected = step.kind === 'transfer' ? undefined : want.source === 'spatula'&&step.kind==='mass' ? step.expectedG : f?.expected ?? (want.source === 'chem:temperature' ? 180 : want.source === 'quench:temperature' ? 100 : want.source === 'quench:duration' ? 30 : want.source === 'centrifuge:rcf' ? 12000 : 5)
    const value = want.source === 'spatula' ? Number(s.massText) : f ? p.fields[f.key] ?? 0 : p.fields[want.source] ?? 0
    if (expected !== undefined && Math.abs(value - expected) > 1e-6) return fail(s,'当前读数 ' + value + '，请按本步要求调至 ' + expected + '。')
  }
  const thermalError=thermalGuard(s,want);if(thermalError)return fail(s,thermalError)
  if(s.planId==='scheme-2002'){const error=chemicalAnalysisGuard(p,want);if(error)return fail(s,error)}
  const h2Error=hydrogenationGuard(p,want);if(h2Error)return fail(s,h2Error)
  const feedError=feedGuard(p,want);if(feedError)return fail(s,feedError)
  if(s.planId==='scheme-2002'&&currentStep(s).id==='chem-a-9'){const deacError=deacetylationGuard(p,want);if(deacError)return fail(s,deacError)}
  if(s.planId==='scheme-2002'&&['chem-a-isolate','chem-a-6','chem-a-9'].includes(currentStep(s).id)){const error=columnGuard(p,want,currentStep(s).id);if(error)return fail(s,error)}
  if(s.planId==='scheme-2002'&&currentStep(s).id==='chem-a-9'){const error=wetCatalystGuard(p,want);if(error)return fail(s,error)}
  if (want.kind === 'hold' && !want.source.includes('plunger') && want.source !== 'reaction' && p.locations[want.source]!=='vortex') {
    p.busyUntil = now + 2500; p.pending = want; s.message = want.text + ' · 模拟运行中'; s.messageKind = 'info'; return true
  }
  const accepted = commitInstruction(s,want)
  if (accepted) { s.message = want.text + ' · 已完成'; s.messageKind = 'success' }
  return accepted
}
export function tickPhysical(s: RouteSession, now = Date.now()): boolean {
  const p = physical(s)
  if (!p.busyUntil || now < p.busyUntil || !p.pending) return false
  const pending = p.pending; p.busyUntil = 0; p.pending = null
  const accepted=commitInstruction(s,pending);if(accepted){s.message = pending.text + ' · 已完成（教学时间压缩）'; s.messageKind = 'success'}
  return true
}
export function validTransfer(s: RouteSession): boolean {
  const step = currentStep(s)
  return step.kind === 'transfer' && expectedToolMatches(step,s.selectedTool)
}
