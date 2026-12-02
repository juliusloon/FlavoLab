import type {RouteSession} from './types.ts'
import {addPreparedFeed} from './chemicalFeeds.ts'
import type {Instruction,Physical} from './direct.ts'
const step=(kind:Instruction['kind'],source:string,text:string,target?:string,detail=''):Instruction=>({kind,source,target,text,detail,focus:[source,...target?[target]:[]]})
export const nmrSolidInstructions:Instruction[]=[
 step('tap','vial:chem:product:cap','盖好独立分装的质谱送检瓶'),
 step('panel','a-ms-prepare','提交本组已分装的 100 μL 质谱送检份',undefined,'这是上一阶段已手动分装的同组分析溶液，ESI-MS 采集交接分析平台；不再次生成一份未操作的溶液。'),
 step('panel','a-nmr-aliquot','领取本组独立核磁固体份、空管和氘代甲醇',undefined,'从同组纯化产物独立分配核磁固体份，质量未披露；与质谱分析溶液分开。干燥器皿、已开口空核磁管由准备环节交接。CD₃OD 储液 1 mL、核磁制样 600 μL 为教学设置，不是原文投料量。'),
 step('tap','chem:nmr:prep:cap','打开本组独立核磁制样瓶'),
 ...addPreparedFeed('nmr-solid'),
]
export const nmrMixInstructions:Instruction[]=[
 step('tap','chem:nmr:prep:cap','盖好本组核磁制样瓶'),
 step('drop','chem:nmr:prep','将核磁制样瓶放到涡旋触压杯','vortex'),
 step('hold','chem:nmr:prep','按住制样瓶，混匀氘代甲醇与独立固体份'),
 step('drop','chem:nmr:prep','将混匀后的制样瓶放回本组支座','chem:nmr:prep-rest'),
]
export const nmrLoadInstructions:Instruction[]=[
 step('tap','nmr:tube:cap','盖好本组已装液的核磁管'),
 step('hold','nmr:wipe','用洁净擦拭材料清洁核磁管外壁'),
 step('panel','a-nmr-prepare','核对本组核磁管编号、CD₃OD 与装液量',undefined,'本组独立制备 600 μL 样品，5 mm 核磁管内液柱约 4–5 cm；这是参照仪器制样指南的教学设置。原文注 32 的 CD₃OD 与谱学参照另行标注，不将该体积当作原文记录。'),
 step('drop','nmr:tube','将同组核磁管提交自动进样队列','nmr:slot:0'),
 step('hold','nmr:start','提交本组核磁采集任务',undefined,'平台完成仪器定位和采集；返回原文谱学参照，不生成本次实测谱。'),
]
export function chemicalAnalysisGuard(p:Physical,w:Instruction):string|null{
 if(w.source==='a-nmr-aliquot'&&!p.processed['column:chem-a-9:ready'])return '先完成本组目标产物的纯化与收集，再独立分配核磁样品。'
 if(w.source==='a-nmr-prepare'&&((p.volumes['nmr:tube']??0)!==600||!p.processed['nmr:wiped']||p.caps['nmr:tube']))return '先完成 600 μL 装管、盖好核磁管并清洁外壁，再核对送检。'
 if(w.source==='nmr:start'&&(!p.processed['nmr:tube']||p.caps['nmr:tube']))return '先完成本组核磁制样并盖好管盖。'
 return null
}
export function commitChemicalAnalysis(p:Physical,w:Instruction){
 if(w.source==='a-nmr-aliquot'){
  p.volumes['reagent:cd3od']=1000;p.volumes['chem:nmr:prep']=0;p.volumes['nmr:tube']=0
  p.caps['chem:nmr:prep']=false;p.caps['reagent:cd3od']=false;p.caps['nmr:tube']=true;p.locations['nmr:tube']='nmr:prep-rest'
  p.processed['nmr:independent-aliquot']=['同组纯化产物独立固体份；质量未知','CD₃OD 1 mL 储液和 600 μL 制样体积为教学设置','来源：Bouktaib 2002 注 32（溶剂）；Oxford NMR sample preparation / Bruker AVANCE guide（5 mm 管体积与清洁要求）']
 }
 if(w.source==='nmr:wipe')p.processed['nmr:wiped']=['已清洁本组核磁管外壁']
}

/** Analysis stock and its empty MS vial are issued only after the same group's
 * final purification; the course view must not create them inside wet workup. */
export function chemicalAnalysisAvailable(s:RouteSession):boolean {
 return s.planId!=='scheme-2002'||!!(s as RouteSession&{physical?:Physical}).physical?.processed['column:chem-a-9:ready']
}
