export type LabZone = 'prep' | 'reaction' | 'analysis'
export type ZoneEntry = { id: string; title: string; kind: 'instrument' | 'reagent' | 'supplies'; purpose: string; use: string; tip: string; source?: string; used?: boolean }
export const zoneNames: Record<LabZone, string> = { prep: '配液区', reaction: '反应区', analysis: '分析区' }
const item = (id: string, title: string, purpose: string, use: string, tip: string, source = id): ZoneEntry => ({ id, title, kind: 'instrument', purpose, use, tip, source, used: true })
/** 仅为展示元数据。配方、用量与完成状态仍由既有工作流管理。 */
export function zoneInventory(route: string, stocks: Array<{ id: string; label: string }>, tools: string[] = []): Record<LabZone, ZoneEntry[]> {
 const prep: ZoneEntry[] = [
  ...['P20', 'P200', 'P5', 'P10'].map(t=>({ ...item('tool:'+t,t==='P5'||t==='P10'?t+' 刻度移液管与助吸器':t+' 微量移液器', '按所选量程移取液体。', '先取液，再移到正确容器排液。', '核对量程、单位和目标体积；介绍模型不执行加样。'),used:tools.includes(t)})),
  { ...item('tipbox', '洁净枪头盒', '存放洁净的一次性枪头。', '微量移液器装配合适枪头后使用。', '洁净枪头与废弃枪头分开。'), kind: 'supplies' },
  { ...item('waste', '废弃枪头盒', '收集已使用的枪头。', '更换枪头时按当前操作提示退下。', '不能将用过的枪头放回洁净盒。'), kind: 'supplies' },
  item('rack', '样品管架', '承托并区分样品管。', '核对容器规格、孔位与样品编号。', '样品管架不承担离心或恒温反应。'),
 ]
 if(route==='R1')prep.push(item('ice', '酶液冰盒', '为酶液提供取用前的冷却暂存位置。', '领取本组所需酶液，按任务顺序加入。', '冰盒暂存不等于已经完成反应。'))
 if(route==='R3')for(const e of [item('balance', '电子天平', '称量固体物料。', '放置称量舟、去皮后按教学任务称量。', '没有质量依据时不生成实测质量。'),item('boat', '称量舟', '盛接待称量固体。', '保持洁净，称量后转移到指定容器。', '不能把称量舟本身的质量当作样品质量。'),item('spatula', '药匙', '取用和转移少量固体。', '与称量舟、天平配合操作。', '核对试剂身份，避免交叉污染。')])prep.push(e)
 if(route==='R3')prep.push({ ...item('solid:quercetin', '槲皮素固体试剂瓶', '提供本路线称量使用的固体底物。', '与天平、称量舟和药匙配合核对称量。', '固体质量以实际任务记录为准。'), kind: 'reagent' })
 for(const stock of stocks)prep.push({id:stock.id,title:stock.label,kind:'reagent',source:stock.id,used:true,purpose:/酶|UGT|SUS/.test(stock.label)?'本路线催化体系中的酶液或相关组分。':/缓冲|buffer/i.test(stock.label)?'用于建立本路线的反应介质条件。':/槲皮|芦丁/.test(stock.label)?'本路线的底物、标准或阶段性物料。':'本路线所需的试剂或溶剂。',use:'按对应反应阶段领取；具体用量与加入次序以当前任务为准。',tip:'此处只认识物料。未披露用量保持未知，不代表已经加入本组样品。'})
 const reaction:ZoneEntry[]=[item('reaction', '反应容器', '盛装本组反应体系。', '保持样品编号与所选实验组一致。', '模型用于认识外形，不表示当前样品容量。')]
 if(route==='chem-synthesis')reaction.push(
  item('chem:heater', '高温保护装置示意', '为保护反应提供受控加热的教学装置。', '按本段任务核对温度、装载与反应顺序。', '高温保护、糖基化与氢解是不同反应段。'),
  item('chem:stir-seat', '磁力搅拌承托台', '承托反应瓶并配合搅拌。', '核对本段反应瓶与搅拌启动件。', '设置或启动并不证明反应已完成。'),
  item('h2-manifold', '氢解供气组件示意', '介绍供气组件与反应瓶、搅拌的连接关系。', '在实际氢解步骤核对连接、置换及隔离状态。', '仅为教学装置；不代表通用操作许可或具体压力。', '@hydrogenation-teaching-manifold'))
 else reaction.push(item(route==='chem-acid'?'chem:bath':'equipment',route==='R3'?'恒温摇床':route==='chem-acid'?'恒温水浴与振荡装置':'恒温反应设备', '控制本路线的反应环境。', '容器就位后核对适用的温度、时间及搅拌或振荡条件。', '培养、诱导、转化和取样时钟不能混用。'))
 if(route!=='chem-synthesis')reaction.push(item('vortex', '涡旋混匀器', '使管内液体混合。', '在需要混匀的步骤按住样品管触压。', '混匀操作不代替恒温反应。'))
 if(route==='R2')reaction.push(item('quench', '热终止设备', '按所选方法对取样份进行热终止。', '核对样品编号，再按本段要求处理。', '反应温度与终止温度分别记录。'))
 const analysis:ZoneEntry[]=[
  item('centrifuge', '离心机', '分离样品中的悬浮物。', '核对管数、质量配平及对称装载。', '转子停稳后才开盖；孔位相对不等于质量已配平。'),
  item('filter', '注射器过滤装置', '去除进样液中的颗粒。', '连接本样品洁净滤器，收集到对应进样瓶。', '膜孔径、材料及样品相容性以所选方法为准。'),
  { ...item('filter:consumables', '洁净针式滤器', '供样品前处理使用的独立耗材。', '按样品编号领取并装配。', '与已使用的滤器分开。'), kind: 'supplies' },
  { ...item('filter-waste', '用过滤器回收盒', '收集用过的过滤耗材。', '完成过滤后按任务要求弃置耗材。', '含钯湿废物不能混入普通耗材盒。'), kind: 'supplies' },
  item('hplc', 'HPLC 与自动进样器', '分离样品组分并提供色谱分析依据。', '核对样品、方法和标准品。', '定量需有校准及稀释依据；保留时间不能独立确认构型。'),
  item('vial-rack', '进样瓶编号架', '暂存并区分分析样品。', '按编号交接到相应检测位置。', '试剂原液和进样液不能混用。'),
  { ...item('standard:isoquercitrin', '异槲皮苷标准品', '为目标产物分析提供参照。', '与所选检测方法配套使用。', '标准品参照不等于本次生成了产物。'), kind: 'reagent' },
  item('terminal', '检测数据工作站', '查看方法、来源和分析信息。', '关联本组编号及对应证据。', '文献参照、教学设置与本次实测分别标注。'),
 ]
 if(route==='chem-synthesis'){
  reaction.push(item('deac-bath', '脱乙酰冷却浴', '为相应脱保护阶段提供冷却承托。', '在该阶段核对冷却状态与反应瓶位置。', '此处只展示装置，不启动冷却。', '@deacetylation-cooling-bath'))
  reaction[0]=item('chem:flask', '圆底反应瓶', '盛装本组化学反应体系。', '保护、糖基化及脱保护按阶段交接。', '不能把所有试剂在第一段一次加入。')
  analysis.push(item('nmr', '核磁共振仪', '提供化学环境、连接及构型的相应结构证据。', '使用独立制备、编号匹配的核磁样品。', '中间体与终产物信号不能混成一张本次实测谱。'),item('nmr:tube', '核磁管', '盛装独立核磁分析份。', '核对溶剂、洁净外壁及样品身份。', '核磁样品与质谱分析份分别准备。'),item('lcms', '质谱分析装置', '结合离子模式核对分子离子等信息。', '按对应步骤交接独立分析份。', '单凭一个 m/z 不能确定3-O连接位置或β构型。'),item('chem:workup', '过滤与旋转蒸发装置', '介绍过滤收集和溶剂移除的不同用途。', '按所处阶段处理同组物料，核对馏分或产物流。', '装置介绍不意味着已完成纯化或得到实测产量。'))
  analysis.push(item('chem:separation', '分液漏斗', '按物料分层进行液液分离。', '对应本段分液、接收及放气过程。', '上层、下层不能仅凭外观猜测；按所选方法识别。'),item('column', '层析柱与馏分收集', '分离并分别收集阶段性物料。', '按本段上样与馏分交接操作。', '教学标记馏分不等于已由本次实测确认纯度。', '@flash-chromatography-column'),item('chem:crystal-dish', '结晶与干燥皿', '承接该阶段的分离产物。', '保持阶段产物与本组编号一致。', '器皿外形不表示已经获得实测产量。'),item('pd-filter', '湿钯过滤装置', '分离氢解催化剂并保持对应湿废物独立。', '与反应瓶、接收瓶和废物容器分别交接。', '不能把含钯湿废物混入普通枪头盒。', '@wet-catalyst-filtration'))
  for(const e of analysis)if(['hplc', 'centrifuge', 'standard:isoquercitrin'].includes(e.id))e.used=false
  const order = ['nmr', 'nmr:tube', 'lcms', 'chem:workup', 'chem:separation', 'column', 'pd-filter', 'chem:crystal-dish']
  analysis.sort((a, b) => (order.indexOf(a.id) < 0 ? 99 : order.indexOf(a.id)) - (order.indexOf(b.id) < 0 ? 99 : order.indexOf(b.id)))
 }
 if(route==='R2')analysis.push(item('dryer', '冻干机', '介绍冻结样品中溶剂的升华去除。', '与所选文献的干燥、复溶及过滤流程对应。', '现行方法交接不等于本次已完成实体冻干操作。'))
 if(route==='R1'||route==='R3')analysis.push(item('lcms', 'LC-MS 分析装置', '结合色谱与质谱信息核对分析证据。', '对应所选路线的方法及样品份。', '不能把文献图谱当作本次实测图谱。'))
 if(route==='chem-acid')for(const [id,title] of [['standard:rutin', '芦丁标准品'],['standard:quercetin', '槲皮素标准品']])analysis.push({ ...item(id,title, '为底物与进一步水解产物提供分析参照。', '核对对应检测方法及样品编号。', '参照峰不能代替校准和完整结构证据。'), kind: 'reagent' })
 if(route==='R3')analysis.push({ ...item('niu:quercetin-standard', '槲皮素标准品', '为残余底物分析提供参照。', '与目标产物标准分别核对。', '底物峰和产物峰不能互相替代。'), kind: 'reagent' })
 if(route==='R3')analysis.push(item('od600', 'OD600 测量装置', '用于培养过程中的浊度观察。', '配合空白与样品比色皿核对培养状态。', 'OD600不是异槲皮苷产量。'))
 analysis.push(item('sample-vial', '独立进样瓶', '盛装本组经相应前处理的分析份。', '核对瓶号与检测方法，避免与核磁管混用。', '此处展示空器皿外形，不代表已经生成分析样品。', '@first-vial'))
 const unique = (items: ZoneEntry[]) => [...new Map(items.map(e => [e.id, e])).values()].sort((a, b) => Number(b.used) - Number(a.used))
 return { prep: unique(prep), reaction: unique(reaction), analysis: unique(analysis) }
}
