import type {Instruction,Physical} from './direct.ts'
const step=(kind:Instruction['kind'],source:string,text:string,target?:string,detail=''):Instruction=>({kind,source,target,text,detail,focus:[source,...target?[target]:[]]})
/** Qualitative separation teaching sequence. No solvent ratio, fraction retention,
 * mass, TLC spot or recovery is inferred from the 2002 reaction scheme. */
export function columnInstructions(final=false):Instruction[]{
 const source=final?'chem:pd:receiver':'chem:flask'
 return [
  step('panel','a-column-plan','核对本组上样液与编号收集管',undefined,'本段补充分离装置操作。上样液、预处理好的柱与本组洗脱液由准备环节交接，原文未披露的用量和洗脱组成保持未知。收集管 F01–F03 为教学编号；目标馏分由明确的分析交接标记，不凭溶液颜色确定。'),
  step('drop',source,'拿起本组上样液，对准分离柱上口',final?'chem:column-vial-pour-seat':'chem:column-pour-seat'),
  {...step('hold',source,'缓慢加入本组上样液',undefined,'上样液沿柱上口进入；观察流路，不由动画估算上样体积。'),motion:'column-pour',focus:[source,'chem:column-feed']},
  step('drop',source,'将上样后的空容器放回本组位置',final?'chem:pd:product-rest':'chem:flask-rest'),
  step('hold','chem:column-valve','调节活塞，按编号收集洗脱馏分',undefined,'目标馏分的编号是教学交接标记，不代表原论文给出了该馏分体积或保留时间。'),
  step('tap','chem:fraction:product','核对标记的本组目标馏分 F02',undefined,'F02 为本次演示编号。分离是否达到目标仍须分析证据；本次没有生成新的 TLC 或色谱。'),
  step('drop','chem:fraction:product','取出已标记的目标馏分，保持本组编号','chem:fraction-rest'),
  step('panel','a-column-evaporator','将本组目标馏分交接至蒸发瓶',undefined,'装置间同号样品交接，其他馏分独立保留，不把收集管编号解释成实际产率。'),
  step('hold','chem:rotavap','浓缩本组目标馏分并停机',undefined,'减压浓缩为装置示意；原文未披露的压力、转速、时长和干燥产物质量保持未知。'),
 ]
}
export function columnGuard(p:Physical,w:Instruction,stage:string):string|null{
 const has=(tag:string)=>!!p.processed['column:'+stage+':'+tag]
 if(w.source==='a-column-plan'&&stage==='chem-a-9'&&!p.processed['pd:collected'])return '先除去湿催化剂并收集同组产物滤液。'
 if(w.motion==='column-pour'&&(!has('planned')||!['chem:column-pour-seat','chem:column-vial-pour-seat'].includes(p.locations[w.source])))return '先核对本组柱与收集管，再对准柱上口上样。'
 if(w.source==='chem:column-valve'&&!has('poured'))return '先将本组上样液加入分离柱。'
 if(w.source==='chem:fraction:product'&&w.kind==='tap'&&!p.processed['chem:a:fractions:'+stage])return '先完成分管收集，再核对目标馏分。'
 if(w.source==='chem:fraction:product'&&w.kind==='drop'&&!has('selected'))return '先核对带有本组交接标记的目标馏分。'
 if(w.source==='a-column-evaporator'&&p.locations['chem:fraction:product']!=='chem:fraction-rest')return '先取出本组目标馏分，保持编号后再交接。'
 if(w.source==='chem:rotavap'&&has('planned')&&!has('evaporator-loaded'))return '先交接本组目标馏分到蒸发瓶。'
 if(['a-protected-evidence','a-map-isolate','a-map-purify','a-handoff:3'].includes(w.source)&&!has('ready'))return '先完成本组分离、目标馏分收集和浓缩，再记录中间体或产物。'
 return null
}
export function commitColumn(p:Physical,w:Instruction,stage:string){
 const key='column:'+stage+':'
 if(w.source==='a-column-plan'){p.processed[key+'planned']=['已核对本组上样液、预处理柱和教学编号收集管'];p.locations['chem:fraction:product']='chem:fraction-seat'}
 if(w.motion==='column-pour')p.processed[key+'poured']=['本组上样液已手动加入；体积未披露']
 if(w.source==='chem:fraction:product'&&w.kind==='tap')p.processed[key+'selected']=['F02 教学标记的目标馏分；非原文保留数据']
 if(w.source==='a-column-evaporator')p.processed[key+'evaporator-loaded']=['同组目标馏分已交接蒸发瓶']
 if(w.source==='chem:rotavap'&&p.processed[key+'evaporator-loaded'])p.processed[key+'ready']=['本组目标馏分浓缩交接完成；干燥质量未知']
}
