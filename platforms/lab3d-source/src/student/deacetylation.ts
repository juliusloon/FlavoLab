import {addPreparedFeed} from './chemicalFeeds.ts'
import type {Instruction,Physical} from './direct.ts'
const step=(kind:Instruction['kind'],source:string,text:string,target?:string,detail=''):Instruction=>({kind,source,target,text,detail,focus:[source,...target?[target]:[]]})
/** Independent teaching SOP, Imamura, GlycoPODv2 (2021, revised 2022),
 * https://www.ncbi.nlm.nih.gov/books/NBK594058/ Methods 1a–h.
 * General sugar de-O-acetylation, not a recovered Bouktaib target-specific recipe.
 * The original 2002 glucuronide branch is not imported into the isoquercitrin branch.
 */
export const deacetylationInstructions:Instruction[]=[
 step('panel','a-deac-boundary','补充操作：先去糖上乙酰基，再进行骨架氢解',undefined,'本段为独立教学 SOP：甲醇中用预配甲醇钠去乙酰，经氢型树脂中和、过滤和浓缩。来源为 Imamura 的通用方法；不是 Bouktaib 2002 对本底物的完整复现。原文未给定的投料量与时长不补造。干燥器皿、氩气保护和本组分装物料由准备环节交接；甲醇钠仍须手动加入。'),
 ...addPreparedFeed('meoh'),
 step('drop','chem:flask','把本组糖基化中间体的甲醇体系放入冷却浴','chem:deac:cool-seat'),
 step('hold','chem:deac:cool','将冷却浴模型设为 0°C',undefined,'0°C 来自补充教学 SOP，是冷却浴设定；不伪造本次样品温度实测值。'),
 ...addPreparedFeed('naome'),
 step('drop','chem:flask','移出冷却浴，在室温搅拌位继续去乙酰','chem:stir-seat'),
 step('hold','chem:stir-start','启动去乙酰搅拌'),
 step('panel','a-deac-endpoint','接收本组去乙酰终点的检查交接',undefined,'通用 SOP 以 TLC 检查起始物消耗。当前没有本底物的原始色谱或 Rf；这里是明确的终点交接，不生成 TLC 斑点、不设虚构反应时长。'),
 step('tap','chem:stir-start','暂停搅拌，准备加入氢型树脂'),
 step('drop','chem:flask','把反应瓶放回支撑圈后加入树脂','chem:flask-rest'),
 ...addPreparedFeed('resin'),
 step('drop','chem:flask','将加入树脂的反应瓶放回搅拌位','chem:stir-seat'),
 step('hold','chem:stir-start','重新启动搅拌，进行树脂中和'),
 step('panel','a-deac-neutral','接收树脂中和至中性的检查交接',undefined,'继续搅拌至中性是通用 SOP 的终点要求；不把参考要求填写成本次实测 pH = 7。'),
 step('tap','chem:stir-start','停止中和搅拌，准备滤除树脂'),
 step('drop','chem:flask','将本组中和液拿到玻璃过滤装置上方','chem:deac:filter-seat'),
 {...step('hold','chem:flask','缓慢将中和液加入树脂过滤装置',undefined,'滤液保留，树脂截留于滤层。只示意流路，不推算回收率。'),motion:'resin-filter-pour',focus:['chem:flask','chem:filtration']},
 step('drop','chem:flask','将空反应瓶放回支撑圈','chem:flask-rest'),
 step('hold','chem:filtration','滤除树脂并合并甲醇洗液',undefined,'通用 SOP 采用棉塞或玻璃滤器。洗涤和合并在该过滤装置内示意，未披露洗液量；不使用含钯废物瓶接收树脂。'),
 step('panel','a-deac-evaporator','交接同组滤液与洗液到蒸发瓶',undefined,'装置之间的同号样品交接，不把滤渣当作产物；不新增实测体积或质量。'),
 step('hold','chem:rotavap','进行本组滤液的减压浓缩并停机',undefined,'蒸发瓶、冷凝器与接收瓶为流路示意。当前方法未提供本底物的压力、转速与实测回收量，不显示替代数值。'),
 step('panel','a-deac-ready','收集同组去乙酰中间体，交接下一步氢解',undefined,'保留糖苷键与本组编号。此处只衔接去乙酰后的同组材料，不引入苄基化或 TEMPO 氧化步骤；氢解用于后续骨架保护基去除。'),
]
export function deacetylationGuard(p:Physical,w:Instruction):string|null{
 if(p.processed['deac:ready'])return null
 const has=(key:string)=>!!p.processed['deac:'+key]
 if(w.source==='chem:deac:cool'&&p.locations['chem:flask']!=='chem:deac:cool-seat')return '先将本组反应瓶放入冷却浴。'
 if(w.motion==='reagent-pour'&&w.source==='chem:feed:naome'&&(!has('cold')||p.locations['chem:flask']!=='chem:deac:cool-seat'))return '甲醇钠应在补充 SOP 的冷却浴条件下加入。'
 if(w.source==='a-deac-endpoint'&&(!has('stirring')||!p.processed['feed:chem:feed:naome']))return '先完成甲醇钠加入并搅拌，再接收去乙酰终点检查。'
 if(w.motion==='reagent-pour'&&w.source==='chem:feed:resin'&&!has('endpoint'))return '先确认去乙酰终点，再加入氢型树脂。'
 if(w.source==='a-deac-neutral'&&(!p.processed['feed:chem:feed:resin']||!has('stirring')))return '先加入氢型树脂并保持搅拌，才能接收中和终点。'
 if(w.target==='chem:deac:filter-seat'&&(!has('neutral')||p.fields['deac:stirring']))return '先中和并停止搅拌，再转移到过滤装置。'
 if(w.motion==='resin-filter-pour'&&p.locations['chem:flask']!=='chem:deac:filter-seat')return '先将本组中和液拿到树脂过滤装置上方。'
 if(w.source==='chem:filtration'&&!has('poured'))return '先将本组中和液转入过滤装置。'
 if(w.source==='a-deac-evaporator'&&!has('filtered'))return '先滤除树脂，保留滤液与洗液。'
 if(w.source==='chem:rotavap'&&!has('evaporator-loaded'))return '先交接同组滤液与洗液到蒸发瓶。'
 if(w.source==='a-deac-ready'&&!has('concentrated'))return '先完成同组滤液的浓缩交接。'
 if(w.source==='a-map-deprotect'&&!has('ready'))return '糖上乙酰基的去除尚未完成，不能直接用氢解代替。'
 return null
}
export function commitDeacetylation(p:Physical,w:Instruction){
 if(p.processed['deac:ready'])return
 const tags:Record<string,string>={'a-deac-boundary':'prepared','chem:deac:cool':'cold','a-deac-endpoint':'endpoint','a-deac-neutral':'neutral','chem:filtration':'filtered','a-deac-evaporator':'evaporator-loaded','chem:rotavap':'concentrated','a-deac-ready':'ready'}
 const key=w.motion==='resin-filter-pour'?'poured':tags[w.source]
 if(key)p.processed['deac:'+key]=[w.text,'独立教学 SOP；非本底物的实测条件或回收量']
 if(w.source==='chem:stir-start'){p.fields['deac:stirring']=w.kind==='hold'?1:0;if(w.kind==='hold')p.processed['deac:stirring']=['已启动教学搅拌']}
}
