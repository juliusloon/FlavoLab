import {acidRoute} from './chemistry.ts'
import { casePanels, niuStrain, peiChoice, peiChoices, peiResult, peiSource } from './exploration.ts'
import { chemistryRoutes, synthesisRoute } from './chemistry.ts'
import type { LabRoute, LabStep, SettingField, TransferStep } from './types.ts'

const transfer = (step: Omit<TransferStep, 'kind'>): TransferStep => ({ kind: 'transfer', ...step })
const exact = (key: string, label: string, unit: string, expected: number, teaching = false): SettingField => ({ key, label, unit, expected, teaching })

// Quantified endpoints are available without raw chromatogram or calibration data.
const r1Results = [{sample:'R1-30min',peaks:[],productConcentrationMm:0.45,conversionPercent:36,evidenceLabel:'Pei 2019 Table 2：标准体系（AtUGT78D2/GmSUS = 70/120 mU/mL，30 min）报告 0.45 mM；36% 由 0.45 ÷ 1.25 计算，非分离收率。残余槲皮素 0.80 mM 按 1∶1 化学计量推算，原文未直接报告。'}]
const r2Results = [
 {sample:'R2-0min',peaks:[],productConcentrationMm:null,conversionPercent:null,evidenceLabel:'起始样品用于定性对照；无定量读数。'},
 {sample:'R2-60min',peaks:[],productConcentrationMm:18.25,conversionPercent:91.25,evidenceLabel:'Zhang 2015 正文：20 mM芦丁，60 min。91.25%由18.25/20计算，非分离收率。残余芦丁 1.75 mM 按 1∶1 化学计量推算。'},
 {sample:'R2-240min',peaks:[],productConcentrationMm:19.87,conversionPercent:99.35,evidenceLabel:'Zhang 2015 正文：20 mM芦丁，240 min。99.35%由19.87/20计算，非分离收率。残余芦丁 0.13 mM 按 1∶1 化学计量推算。'},
]
const r3Results = [
 {sample:'R3-12h',peaks:[],productConcentrationMm:null,conversionPercent:null,evidenceLabel:'投底物前的培养对照；产物按反应起点定义视为 0（定义值，非实测），不虚构同条件OD或产物定量。'},
 {sample:'R3-48h',peaks:[],productConcentrationMm:21.55,conversionPercent:null,yieldPercent:85,productConcentrationGL:10.01,residualSubstrateGL:1.19,evidenceLabel:'Niu 2024 Fig.5：BS400G，8 g/L投料，48 h；10.01 g/L和yield 85%沿用原文口径，21.55 mM为质量浓度换算。残余槲皮素 1.19 g/L 为 Fig.5 同图报告值。'},
]

export const labRoutes: LabRoute[] = [
  {
    id: 'R1', name: '双酶耦合糖基化', shortName: 'R3 双酶糖基化', subtitle: 'AtUGT78D2 + GmSUS · UDP-葡萄糖循环再生',
    principle: '以槲皮素为受体，AtUGT78D2 催化糖基化，GmSUS 再生 UDP-葡萄糖。按文献 100 μL 标准体系完成配制、反应、终止和 HPLC 检测。',
    citation: 'Pei 等，2019，Synergistic Catalysis of Glycosyltransferase and Sucrose Synthase to Produce Isoquercitrin',
    doi: '10.1007/s10600-019-02712-9', reactionVolumeUl: 100,
    steps: [
      transfer({ id: 'r1-buffer', title: '加入磷酸缓冲液', instruction: '选择 P20，输入计算体积，完成装枪头、开盖、吸液和排液。', focus: ['reagent:buffer', 'tool:P20', 'reaction'], reference: '文献：终浓度 50 mM；母液 500 mM；终体积 100 μL。', source: 'reagent:buffer', target: 'reaction', expectedUl: 10, repetitions: 1, tool: 'P20', formula: 'V = 50 mM × 100 μL ÷ 500 mM = 10 μL' }),
      transfer({ id: 'r1-quercetin', title: '加入槲皮素母液', instruction: '槲皮素母液同时带入 10% DMSO，不要另加 DMSO。', focus: ['reagent:quercetin', 'tool:P20', 'reaction'], reference: '文献：槲皮素 1.25 mM，DMSO 10%；母液 12.5 mM。', source: 'reagent:quercetin', target: 'reaction', expectedUl: 10, repetitions: 1, tool: 'P20', formula: 'V = 1.25 × 100 ÷ 12.5 = 10 μL' }),
      transfer({ id: 'r1-sucrose', title: '加入蔗糖', instruction: '20 μL 位于 P20 上限，也可用 P200；本步推荐 P20。', focus: ['reagent:sucrose', 'tool:P20', 'reaction'], reference: '文献：蔗糖终浓度 200 mM；教学母液 1000 mM。', source: 'reagent:sucrose', target: 'reaction', expectedUl: 20, repetitions: 1, tool: 'P20', formula: 'V = 200 × 100 ÷ 1000 = 20 μL' }),
      transfer({ id: 'r1-udp', title: '加入 UDP', instruction: '更换新枪头，避免与上一种试剂交叉污染。', focus: ['reagent:udp', 'tool:P20', 'reaction'], reference: '文献：UDP 0.25 mM；教学母液 5 mM。', source: 'reagent:udp', target: 'reaction', expectedUl: 5, repetitions: 1, tool: 'P20', formula: 'V = 0.25 × 100 ÷ 5 = 5 μL' }),
      transfer({ id: 'r1-ugt', title: '加入 AtUGT78D2', instruction: '酶液先置于冰盒。取酶后再装枪头、开盖和吸液。', focus: ['ice', 'reagent:ugt', 'tool:P20', 'reaction'], reference: '文献：AtUGT78D2 70 mU/mL；教学母液 1400 mU/mL。', source: 'reagent:ugt', target: 'reaction', expectedUl: 5, repetitions: 1, tool: 'P20', formula: 'V = 70 × 100 ÷ 1400 = 5 μL', cold: true }),
      transfer({ id: 'r1-sus', title: '加入 GmSUS', instruction: '从冰盒取第二种酶，使用新的洁净枪头。', focus: ['ice', 'reagent:sus', 'tool:P20', 'reaction'], reference: '文献：GmSUS 120 mU/mL；教学母液 2400 mU/mL。', source: 'reagent:sus', target: 'reaction', expectedUl: 5, repetitions: 1, tool: 'P20', formula: 'V = 120 × 100 ÷ 2400 = 5 μL', cold: true }),
      transfer({ id: 'r1-water', title: '补水至 100 μL', instruction: '改用 P200，补足反应总体积。', focus: ['reagent:water', 'tool:P200', 'reaction'], reference: '按文献 100 μL 终体积补足。', source: 'reagent:water', target: 'reaction', expectedUl: 45, repetitions: 1, tool: 'P200', formula: 'V水 = 100 − 10 − 10 − 20 − 5 − 5 − 5 = 45 μL' }),
      { id: 'r1-mix', kind: 'action', title: '轻柔混匀', instruction: '盖紧反应管，涡旋混匀；不要剧烈起泡。', focus: ['reaction'], reference: '教学操作顺序；文献给出体系条件，未规定逐管加样顺序。', actions: ['盖紧反应管', '涡旋混匀 5 s'] },
      { id: 'r1-place', kind: 'action', title: '放入恒温混匀仪', instruction: '可拖动反应管到仪器，也可使用按钮完成放置。', focus: ['reaction', 'equipment'], reference: '文献标准反应使用恒温条件。', actions: ['将反应管放入恒温混匀仪'] },
      { id: 'r1-conditions', kind: 'settings', title: '核对反应条件', instruction: '输入文献条件。数值可编辑，核对不符时不会进入下一步。', focus: ['equipment'], reference: '文献：35°C、pH 7.5、30 min。', fields: [exact('temperature', '温度', '°C', 35), exact('ph', '缓冲液 pH', '', 7.5), exact('duration', '反应时间', 'min', 30)] },
      { id: 'r1-run', kind: 'timeline', mode: 'start', title: '启动并等待反应', instruction: '点击 Start。虚拟实验可跳过真实等待，但不会自动完成取样。', focus: ['equipment', 'reaction'], reference: '文献标准反应 30 min。', startLabel: 'Start · 启动反应', timeLabel: '跳至 30 min 终点' },
      transfer({ id: 'r1-sample', title: '取全部反应液', instruction: '用 P200 取 100 μL 至独立样品管；主反应管随之结束。', focus: ['reaction', 'tool:P200', 'sample'], reference: '文献：取 100 μL 反应液进行终止。', source: 'reaction', target: 'sample', expectedUl: 100, repetitions: 1, tool: 'P200', formula: '取样 100 μL', sample: true }),
      transfer({ id: 'r1-quench', title: '甲醇终止反应', instruction: 'P200 每次 200 μL，共两次。每批样品独立终止。', focus: ['reagent:methanol', 'tool:P200', 'sample'], reference: '文献：100 μL 反应液加入 400 μL 甲醇。', source: 'reagent:methanol', target: 'sample', expectedUl: 200, repetitions: 2, tool: 'P200', formula: '200 μL × 2 = 400 μL' }),
      { id: 'r1-filter', kind: 'action', title: '制备进样样品', instruction: '混匀并过滤到进样瓶，过滤条件为教学示意。', focus: ['sample', 'hplc'], reference: '文献未报告过滤细节。', teaching: '教学补全：涡旋 20 s，0.22 μm 过滤。', actions: ['涡旋混匀 20 s', '用 0.22 μm 滤膜过滤至进样瓶'] },
      { id: 'r1-hplc', kind: 'hplc', title: 'HPLC 检测', instruction: '核对方法参数，手动进样并运行；系统展示有出处的文献结果。', focus: ['sample', 'hplc'], reference: '文献：C18 250×4.6 mm，甲醇/水 55:45，0.8 mL/min，368 nm，15 min。', teaching: '教学补全：柱温 30°C、进样 10 μL；不生成原始色谱或标曲。', fields: [exact('columnTemperature', '柱温', '°C', 30, true), exact('flow', '流速', 'mL/min', 0.8), exact('wavelength', '检测波长', 'nm', 368), exact('injection', '进样量', 'μL', 10, true)] },
      { id: 'r1-lcms', kind: 'action', title: 'LC-MS身份确认', instruction: '标准品与样品进行简化负离子LC-MS核对。', focus: ['sample', 'lcms'], reference: '文献使用LC/MS辅助确认；展示质荷比证据，不宣称完整结构鉴定。', actions: ['完成标准品与样品LC-MS身份核对'] },
      { id: 'r1-report', kind: 'report', title: '完成实验记录', instruction: '查看本路线投料、条件、样品和检测结果，完成实验。', focus: ['hplc'], reference: '报告中的文献值与教学示意数据分别标注。' },
    ],
    hplc: { instrument: 'Agilent 1200', column: 'C18，250 × 4.6 mm，5 μm', mobilePhase: '甲醇/水 = 55/45（v/v），等度', gradient: '等度 15 min', calibration: '未提供原始积分与校准文件；本次展示对应条件的文献结果，不生成虚构标曲。', results: r1Results },
  },
  {
    id: 'R2', name: '芦丁选择性水解', shortName: 'R4 单酶水解', subtitle: '重组 α-L-鼠李糖苷酶 · 脱鼠李糖',
    principle: '利用 B. breve 来源重组 α-L-鼠李糖苷酶选择性水解芦丁，经独立加热终止、前处理和 HPLC 检测异槲皮苷。',
    citation: 'Zhang 等，2015，Biotransformation of rutin to isoquercitrin using recombinant α-L-rhamnosidase',
    doi: '10.1007/s10529-015-1792-6', reactionVolumeUl: 10000,
    steps: [
      transfer({ id: 'r2-buffer', title: '加入磷酸钠缓冲液', instruction: '本步 1 mL，选用 5 mL 刻度移液管；无需微量枪头。', focus: ['reagent:buffer', 'tool:P5', 'reaction'], reference: '文献：50 mM，10 mL 体系；教学母液 500 mM。', source: 'reagent:buffer', target: 'reaction', expectedUl: 1000, repetitions: 1, tool: 'P5', formula: 'V = 50 × 10000 ÷ 500 = 1000 μL = 1 mL' }),
      transfer({ id: 'r2-rutin', title: '加入芦丁分散液', instruction: '轻柔重悬后按投料当量加入芦丁分散液；不假定底物全部溶解。', focus: ['reagent:rutin', 'tool:P5', 'reaction'], reference: '文献最终芦丁20 mM；教学分散液按200 mM投料当量计算，非溶解度声明。', source: 'reagent:rutin', target: 'reaction', expectedUl: 1000, repetitions: 1, tool: 'P5', formula: 'V = 20 × 10000 ÷ 200 = 1000 μL = 1 mL' }),
      transfer({ id: 'r2-dmso', title: '加入 DMSO', instruction: '本课程采用方法与图 5 的 5% 配方，保留原文另有 0.5% 记载的说明。', focus: ['reagent:dmso', 'tool:P5', 'reaction'], reference: '文献方法与 Fig.5：DMSO 5%；正文另有 0.5% 冲突。', source: 'reagent:dmso', target: 'reaction', expectedUl: 500, repetitions: 1, tool: 'P5', formula: 'V = 5% × 10000 = 500 μL = 0.5 mL' }),
      transfer({ id: 'r2-water', title: '补水至 10 mL', instruction: '7.3 mL 超过 5 mL，选用 10 mL 刻度移液管。', focus: ['reagent:water', 'tool:P10', 'reaction'], reference: '按文献 10 mL 终体积补足。', source: 'reagent:water', target: 'reaction', expectedUl: 7300, repetitions: 1, tool: 'P10', formula: 'V水 = 10000 − 1000 − 1000 − 500 − 200 = 7300 μL = 7.3 mL' }),
      { id: 'r2-conditions', kind: 'settings', title: '核对水解条件', instruction: '核对温度、pH 与总反应时间。', focus: ['equipment'], reference: '文献：55°C、pH 6.5；正文报告60和240 min终点。', fields: [exact('temperature', '温度', '°C', 55), exact('ph', '缓冲液 pH', '', 6.5), exact('duration', '总反应时间', 'min', 240)] },
      {id:'r2-prewarm',kind:'action',title:'预温基础反应体系',instruction:'将未加酶的基础体系混匀并放入55°C水浴，达到设定温度后再加酶启动。',focus:['reaction','equipment'],reference:'文献反应温度55°C；预温为维持该条件的教学操作，不虚构固定预温时长。',teaching:'动画压缩温度平衡等待；实际操作需确认样品温度。',actions:['混匀未加酶基础体系','装入水浴','确认体系达到55°C']},
      transfer({ id: 'r2-enzyme', title: '加入 α-L-鼠李糖苷酶', instruction: '200 μL 使用 P200 上限，不使用刻度移液管代替微量加样。', focus: ['reagent:rhamnosidase', 'tool:P200', 'reaction'], reference: '文献：1200 mU/mL；酶液 200 μL；教学母液 60000 mU/mL。', source: 'reagent:rhamnosidase', target: 'reaction', expectedUl: 200, repetitions: 1, tool: 'P200', cold: true, formula: 'V = 1200 × 10000 ÷ 60000 = 200 μL' }),
      { id: 'r2-mix', kind: 'action', title: '混匀并放入水浴', instruction: '盖紧容器，轻柔混匀，再置于水浴中。', focus: ['reaction', 'equipment'], reference: '文献实际转化采用水浴条件。', actions: ['盖紧并轻柔混匀', '将反应容器放入水浴'] },
      transfer({ id: 'r2-sample0', title: '取0 min对照', instruction: '加入酶液并混匀后立即取起始样品，独立终止；它不是未加酶空白。', focus: ['reaction','tool:P200','sample'], reference: 'Fig.4包含0 min对照；取样体积为教学设定。', teaching: '教学取样量100 μL。', source: 'reaction', target: 'sample', expectedUl: 100, repetitions: 1, tool: 'P200', formula: 'R4-0min：100 μL', sample: true }),
      { id: 'r2-heat0', kind: 'action', title: '终止0 min对照', instruction: '起始样品立即独立终止；终止处理与主反应分开计时。', focus: ['sample','quench'], reference: '文献：100°C加热30 min终止。', actions: ['0 min样品独立终止'] },
      { id: 'r2-run', kind: 'timeline', mode: 'start', title: '继续水解至60 min', instruction: '确认水浴运行，教学时间推进至60 min；零时刻按加入酶液定义。', focus: ['equipment', 'reaction'], reference: '取样时点为本课程教学安排。', startLabel: 'Start · 启动水解', timeLabel: '跳至 60 min' },
      transfer({ id: 'r2-sample60', title: '取 60 min 样品', instruction: '更换枪头，取到独立的 R4-60min 样品管。', focus: ['reaction', 'tool:P200', 'sample'], reference: '教学取样量 100 μL。', source: 'reaction', target: 'sample', expectedUl: 100, repetitions: 1, tool: 'P200', formula: 'R4-60min：100 μL', sample: true }),
      { id: 'r2-heat60', kind: 'action', title: '立即终止60 min样品', instruction: '取样后立即终止，保留60 min真实时间点。', focus: ['sample','quench'], reference: '文献：100°C、30 min；60 min正文值18.25 mM。', actions: ['60 min样品独立终止'] },
      { id: 'r2-wait240', kind: 'timeline', mode: 'wait', title: '继续反应至 240 min', instruction: '跳至最后一个取样时点。', focus: ['equipment', 'reaction'], reference: '正文延伸终点：240 min、19.87 mM。', startLabel: '', timeLabel: '跳至 240 min' },
      transfer({ id: 'r2-sample240', title: '取 240 min 样品', instruction: '取终点样品，三份样品保持独立编号。', focus: ['reaction', 'tool:P200', 'sample'], reference: '教学取样量 100 μL。', source: 'reaction', target: 'sample', expectedUl: 100, repetitions: 1, tool: 'P200', formula: 'R4-240min：100 μL', sample: true }),
      { id: 'r2-heat240', kind: 'action', title: '立即终止240 min样品', instruction: '终点样品立即独立终止并冷却。', focus: ['sample','quench'], reference: '文献：100°C、30 min。', actions: ['240 min样品独立终止'] },
      {id:'r2-preparation-review',kind:'action',title:'提取并冻干各份样品',instruction:'分别从终止后的样品中提取产物，再将各自的提取液冻干。下一步用甲醇复溶各份干燥样品。',focus:['sample'],reference:'文献处理链包含提取、冻干与甲醇复溶；现有资料未核实萃取溶剂和回收体积。',teaching:'依样品编号模拟前处理。',actions:['得到三份独立的干燥样品']},
      transfer({ id: 'r2-reconstitute', title: '甲醇复溶', instruction: '每份加入100 μL甲醇以复溶干燥样品；其余两份可辅助重复。', focus: ['reagent:methanol', 'tool:P200', 'sample'], reference: '文献规定甲醇复溶，未报告体积。', teaching: '教学补全：每份 100 μL。', source: 'reagent:methanol', target: 'sample', expectedUl: 100, repetitions: 3, tool: 'P200', formula: '100 μL × 3 份' }),
      { id: 'r2-tlc', kind: 'action', title: 'TLC初步定性对照', instruction: '核对编号，以按钮示意分别点样、展开、干燥显色和比较；HPLC分析份保留用于随后过滤。', focus: ['sample'], reference: '文献使用硅胶TLC，乙酸乙酯/甲醇/水30:5:4；显色110°C 5 min。', actions: ['完成标准品与样品TLC对照'] },
      { id: 'r2-filter', kind: 'action', title: '过滤至进样瓶', instruction: '分别过滤，不能混成一份样品。', focus: ['sample', 'hplc'], reference: '文献：0.45 μm 过滤。', actions: ['用 0.45 μm 滤膜过滤三份样品并按编号放架'] },
      { id: 'r2-hplc', kind: 'hplc', title: 'HPLC 时间过程检测', instruction: '核对参数后依次装载并演练进样；结果页显示所选组、对应时点的文献参照，不代表本次实际采集的色谱或浓度。', focus: ['sample', 'hplc'], reference: '文献：XTerra C18，30°C，0.5 mL/min，350 nm，10 μL；0.1% TFA/乙腈梯度。', teaching: '不补造原始积分或未报道时间点。', fields: [exact('columnTemperature', '柱温', '°C', 30), exact('flow', '流速', 'mL/min', 0.5), exact('wavelength', '检测波长', 'nm', 350), exact('injection', '进样量', 'μL', 10)] },
      { id: 'r2-report', kind: 'report', title: '完成实验记录', instruction: '比较起始定性对照与60、240 min文献终点，记录时间延长的作用。', focus: ['hplc'], reference: '保留原文 DMSO 配比冲突说明。' },
    ],
    hplc: { instrument: 'Agilent HPLC', column: 'XTerra C18，250 × 4.6 mm，5 μm', mobilePhase: 'A：0.1% TFA 水溶液（pH 2.5）；B：乙腈', gradient: '0–20 min：B 20%→40%；20–30 min：B 40%', calibration: '未提供原始积分与校准文件；本次展示对应条件的文献结果，不生成虚构标曲。', results: r2Results },
  },
  {
    id: 'R3', name: '工程菌全细胞转化', shortName: 'R3 拓展·工程菌', subtitle: 'Bacillus subtilis BS400G · 摇瓶培养',
    principle: '培养 BS400G 工程菌，12 h 后加入槲皮素，由全细胞完成糖基化。摇瓶装液量、转速及检测细节采用明确标注的教学示意参数。',
    citation: 'Niu 等，2024，Combinatorial metabolic engineering of Bacillus subtilis enables the efficient biosynthesis of isoquercitrin',
    doi: '10.1186/s12934-024-02390-5', reactionVolumeUl: 50000,
    steps: [
      transfer({ id: 'r3-medium', title: '加入培养基', instruction: '10 mL移液管加入40 mL，首次手动后可辅助重复；再用5 mL移液管补足45 mL。', focus: ['reagent:medium', 'tool:P10', 'reaction'], reference: '文献培养基：胰蛋白胨 6、酵母粉 12、硫酸铵 6、K2HPO4·3H2O 12.5、KH2PO4 2.5、MgSO4·7H2O 1、葡萄糖 60 g/L。', teaching: '教学补全：50 mL 摇瓶装液量。', source: 'reagent:medium', target: 'reaction', expectedUl: 10000, repetitions: 4, tool: 'P10', formula: '10 mL × 4 + 5 mL = 45 mL；接种后总体积50 mL' }),
      transfer({ id: 'r3-medium-topup', title: '补足培养基至45 mL', instruction: '换用5 mL刻度移液管加入5 mL培养基。', focus: ['reagent:medium','tool:P5','reaction'], reference: '教学最终体系：45 mL培养基＋5 mL种子液＝50 mL。', teaching: '教学装液量50 mL。', source: 'reagent:medium', target: 'reaction', expectedUl: 5000, repetitions: 1, tool: 'P5', formula: '40 mL + 5 mL = 45 mL' }),
      transfer({ id: 'r3-inoculum', title: '接种 BS400G', instruction: '换用 5 mL 移液管，接种 5 mL 种子液；核对菌株不是裸 B. subtilis 168。', focus: ['reagent:cells', 'tool:P5', 'reaction'], reference: '文献生产菌株：BS400G。', teaching: '教学补全：10% 接种量，即 5 mL。', source: 'reagent:cells', target: 'reaction', expectedUl: 5000, repetitions: 1, tool: 'P5', formula: '50 mL × 10% = 5 mL' }),
      { id: 'r3-place', kind: 'action', title: '装载摇瓶', instruction: '盖好透气盖，固定到摇床。', focus: ['reaction', 'equipment'], reference: '文献采用 37°C 摇瓶培养。', actions: ['确认透气盖安装正确', '将摇瓶固定到摇床'] },
      { id: 'r3-conditions', kind: 'settings', title: '设置培养条件', instruction: '温度为文献值；转速是教学设定，不倒用发酵罐参数。', focus: ['equipment'], reference: '文献：37°C；培养 12 h 后投槲皮素。', teaching: '教学补全：180 rpm、50 mL 装液量。', fields: [exact('temperature', '培养温度', '°C', 37), exact('rpm', '摇床转速', 'rpm', 180, true), exact('duration', '预培养时间', 'h', 12)] },
      { id: 'r3-culture', kind: 'timeline', mode: 'start', title: '启动预培养', instruction: '启动培养并跳至 12 h；先取培养空白样，再投底物。', focus: ['equipment', 'reaction'], reference: '文献：培养 12 h 后加入槲皮素。', startLabel: 'Start · 启动培养', timeLabel: '跳至 12 h' },
      transfer({ id: 'r3-sample12', title: '取 12 h 培养样品', instruction: '用5 mL刻度移液管 取 1 mL，编号 拓展-12h；此样品在投底物前取得。', focus: ['reaction', 'tool:P5', 'sample'], reference: '教学取样安排。', source: 'reaction', target: 'sample', expectedUl: 1000, repetitions: 1, tool: 'P5', formula: '拓展-12h：1 mL', sample: true }),
      { id: 'r3-feed', kind: 'mass', title: '加入定量槲皮素', instruction: '选用文献测试过的 8 g/L 投料水平，按取样后49 mL计算投料值；点击加入，观看固体进入摇瓶。', focus: ['reaction'], reference: '文献测试 6、8、10、12 g/L；本课程选择 8 g/L。', teaching: '教学选择：8 g/L；固体投料，不虚构母液体积。', expectedG: 0.392, formula: '取样后49 mL：m = 8 g/L × 0.049 L = 0.3920 g' },
      { id: 'r3-convert', kind: 'timeline', mode: 'wait', title: '继续全细胞转化', instruction: '投料后恢复关门培养；按原文“48 h”结果标签交接。当前主时钟为教学流程安排，原文标签的培养/投料计时起点未明确，不据此声称转化了 36 h 或 48 h。', focus: ['equipment', 'reaction'], reference: 'Niu Fig.5采用48 h摇瓶投料比较。', startLabel: '', timeLabel: '推进至48 h终点' },
      transfer({ id: 'r3-sample48', title: '取48 h终点样品', instruction: '使用洁净刻度移液管，取 1 mL 到 拓展-48h 样品管。', focus: ['reaction', 'tool:P5', 'sample'], reference: '教学取样安排。', source: 'reaction', target: 'sample', expectedUl: 1000, repetitions: 1, tool: 'P5', formula: 'R3-48h：1 mL', sample: true }),

      {id:'r3-prepare',kind:'action',title:'制备进样样品',instruction:'将处理后的两份液体分别装入同号进样瓶。生长测定另用未处理培养液。',focus:['sample'],reference:'Niu产物HPLC方法与胞内UDP-Glc提取是不同方法；产物前处理细节未完整报告。',teaching:'以面板交接分析样品，不编造甲醇比例、离心条件或OD读数。',actions:['装入两份同号进样瓶']},
      { id: 'r3-hplc', kind: 'hplc', title: 'HPLC 检测', instruction: '核对参数，分别检测12 h对照与48 h终点样品。', focus: ['sample', 'hplc'], reference: '文献：Agilent 1260，Zorbax SB-C18，30°C，1 mL/min，254 nm；0.5% 硼酸水溶液/乙腈。', teaching: '教学设置：进样 10 μL；柱长选 250 mm，原文存在 240/250 mm 冲突。产物梯度保持未披露，不生成标曲。', fields: [exact('columnTemperature', '柱温', '°C', 30), exact('flow', '流速', 'mL/min', 1), exact('wavelength', '检测波长', 'nm', 254), exact('injection', '进样量', 'μL', 10, true)] },
      { id: 'r3-lcms', kind: 'action', title: 'LC-MS身份确认', instruction: '标准品与终点样品进行负离子LC-MS核对，记录未知信号。', focus: ['sample','lcms'], reference: 'Niu 图 2 作为标准品峰位参照；本组结果以选择的菌株或投料条件为准。', actions: ['完成标准品与样品LC-MS身份核对并记录未知信号'] },
      { id: 'r3-report', kind: 'report', title: '完成实验记录', instruction: '比较投底物前后的示意信号，完成全细胞路线。', focus: ['hplc'], reference: '文献未报告的内容均标为教学示意。' },
    ],
    hplc: { instrument: 'Agilent 1260', column: 'Zorbax SB-C18，250 × 4.6 mm，5 μm（柱长为教学选择）', mobilePhase: 'A：乙腈；B：0.5% 硼酸水溶液（按 Niu 原文命名）', gradient: '产物 HPLC 梯度未完整披露；按分析平台已确认的方法交接，不生成虚构梯度。', calibration: '未提供原始积分与校准文件；本次展示对应条件的文献结果，不生成虚构标曲。', results: r3Results },
  },
]

export const benchRoutes = [...chemistryRoutes, ...labRoutes]

export function routeById(id: string, planId?: string): LabRoute {
  const route = benchRoutes.find(item => item.id === id) ?? labRoutes[0]
  if(route.id==='chem-acid')return acidRoute(route,planId)
  return planId?(route.id==='R1'?enzymeRoute(route,planId):route.id==='R3'?cellRoute(route,planId):route.id==='R2'?(planId==='enzyme-blank'?blankRoute(route):studyRoute(route,planId)):route.id==='chem-synthesis'?synthesisRoute(route,planId):route):route
}

export const enzymeOptions=peiChoices.map(({id,name})=>({id,name}))
const studyVariants=new Map<string,LabRoute>()
function studyRoute(base:LabRoute,id:string):LabRoute{
  const saved=studyVariants.get(id)
  if(saved)return saved
  const variant=casePanels(base,id)
  if(variant)studyVariants.set(id,variant)
  return variant??base
}

const enzymeVariants=new Map<string,LabRoute>()
function enzymeRoute(base:LabRoute,id:string):LabRoute {
  if(id==='fed-16h'){
    const cached=enzymeVariants.get(id);if(cached)return cached
    const steps:LabStep[]=[
      {id:'fed-setup',kind:'action',title:'准备分批加料反应',instruction:'按 1 mL 起始配方准备，后续在同一反应管中加料。',reference:'Pei 2019 实验部分，35°C、150 rpm、8% DMSO、500 mM 蔗糖。',focus:['reaction','equipment'],actions:['准备 1 mL 分批加料体系']},
      {id:'fed-conditions',kind:'settings',title:'设置恒温混匀仪',instruction:'设 35°C、150 rpm。',reference:'Pei 2019 分批加料实验。',focus:['equipment'],fields:[exact('temperature','温度','°C',35),exact('rpm','转速','rpm',150)]},
    ]
    for(const time of [30,120,180,240,360,480,720,960]){
      steps.push({id:'fed-wait-'+time,kind:'timeline',mode:time===30?'start':'wait',title:'推进至 '+time/60+' h',instruction:'盖好反应管，继续恒温反应。',reference:'Pei 图 3 的加料时序。',focus:['reaction','equipment'],startLabel:'启动反应',timeLabel:'推进至 '+time/60+' h'})
      if([30,120,180,360,480,720].includes(time))steps.push(transfer({
        id:'fed-feed-'+time,title:'补加槲皮素',instruction:'从 300 mM 槲皮素 DMSO 母液补加至原方案的名义投料当量。',reference:'按 1 mL 起始体系折算，每次补加相当于 1.25 mM 槲皮素；所需体积约 4.17 μL。',focus:['reaction','reagent:quercetin','tool:P20'],source:'reagent:quercetin',target:'reaction',expectedUl:4.17,repetitions:1,tool:'P20',formula:'1.25 mM × 1000 μL ÷ 300 mM ≈ 4.17 μL（名义投料当量）'}))
      if([240,480].includes(time))steps.push({id:'fed-enzymes-'+time,kind:'action',title:'补加两种酶',instruction:'本时点按原方案补加 AtUGT78D2 与 GmSUS。',reference:'补加名义活性 70/120 mU/mL。',focus:['reaction'],actions:['加入预配的 AtUGT78D2 和 GmSUS 加料份']})
    }
    steps.push(...base.steps.filter(step=>['r1-sample','r1-quench','r1-filter','r1-hplc','r1-lcms','r1-report'].includes(step.id)).map(step=>
      step.id==='r1-sample'?{...step,title:'取 16 h 终点样品',instruction:'从同一反应管取 100 μL 终点样品，保留剩余反应液。'}:step))
    const variant={...base,steps,reactionVolumeUl:1000,hplc:{...base.hplc,results:[{sample:'分批加料-16h',peaks:[],productConcentrationMm:null,conversionPercent:94.3,productConcentrationGL:3.83}]}}
    enzymeVariants.set(id,variant);return variant
  }
  const choice=peiChoice(id)
  if(!choice||id==='dose-120')return base
  const cached=enzymeVariants.get(id)
  if(cached)return cached
  const family=choice.family,control=family==='control',withoutEnzyme=id==='control-off'
  const amount=Number(id.split('-').at(-1))
  const dose=family==='dose'?amount:120
  const quercetin=family==='substrate'?amount:1.25
  const dmso=family==='solvent'?amount:10
  const separateSolvent=family==='solvent'
  const temperature=family==='temperature'?amount:35
  const ph=family==='buffer'?amount:7.5
  const source=peiSource(family)
  const ugt=family==='ugt'?amount:70
  const susVolume=family==='dose'&&dose>=60?dose/24:5
  const steps=base.steps.flatMap<LabStep>(step=>{
    if(family==='dose'&&step.kind==='transfer'&&step.id==='r1-water')return [{...step,expectedUl:50-susVolume,formula:'补水体积 = 100 − 50 − '+susVolume+' = '+(50-susVolume)+' μL'}]
    if(family==='dose'&&dose>=60&&step.kind==='transfer'&&step.id==='r1-sus')return [{...step,expectedUl:susVolume,reference:'本组 GmSUS '+dose+' mU/mL；共同使用 2400 mU/mL 教学母液。',formula:dose+' × 100 ÷ 2400 = '+susVolume+' μL'}]
    if(step.kind==='transfer'&&step.id==='r1-buffer'&&id.startsWith('tris-'))return [{...step,title:'加入 Tris-HCl 缓冲液',reference:'所选条件：Tris-HCl，pH '+ph+'。'}]
    if(step.kind==='transfer'&&step.id==='r1-quercetin'&&(separateSolvent||family==='substrate')){
      const stock='预配教学母液 '+(quercetin*10).toFixed(2)+' mM；体系终浓度 '+quercetin+' mM。'
      const substrate={...step,reference:source+'。'+stock,instruction:separateSolvent?'使用该档的预配底物，随后单独加入本组所需的 DMSO。':'按所选档位使用预配母液。',formula:quercetin+' × 100 ÷ '+(quercetin*10)+' = 10 μL'}
      const working=dmso<2,stockId=working?'reagent:dmso-half':'reagent:dmso',addition=working?dmso*2:dmso
      return separateSolvent?[substrate,{...step,id:'r1-dmso-variation',source:stockId,title:working?'加入 50% DMSO 教学工作液':'加入 DMSO',instruction:working?'本组使用已预配50% DMSO工作液，以2 μL加入量提供1 μL DMSO，避免P20在量程以下移液；补水扣除工作液带入的水。':'手动加入本组 DMSO。',focus:[stockId,'tool:P20','reaction'],reference:source+'。DMSO 终浓度 '+dmso+'%。'+(working?'工作液50%是独立教学配制，不是原文母液。':''),formula:working?'50% × 2 μL = 1 μL DMSO；终体积100 μL，DMSO仍为1%。':dmso+'% × 100 μL = '+dmso+' μL',expectedUl:addition}]:[substrate]
    }
    if(step.kind==='transfer'&&step.id==='r1-water'&&separateSolvent){const addition=dmso<2?dmso*2:dmso;return [{...step,expectedUl:45-addition,formula:'45 μL − '+addition+' μL '+(dmso<2?'DMSO工作液':'DMSO')+' = '+(45-addition)+' μL（工作液带入的水一并计入）'}]}
    if(step.kind==='transfer'&&step.id==='r1-ugt'&&family==='ugt')return [{...step,reference:source+'。终浓度 '+ugt+' mU/mL；教学母液 '+ugt*20+' mU/mL。',formula:ugt+' × 100 ÷ '+ugt*20+' = 5 μL'}]
    if(step.kind==='settings'&&step.id==='r1-conditions'&&!control&&(family==='temperature'||family==='buffer'))return [{...step,reference:source+'。核对本组条件；其他参数按教学设置。',fields:step.fields.map(field=>({...field,teaching:family==='temperature'?field.key!=='temperature':field.key!=='ph',expected:field.key==='temperature'?temperature:field.key==='ph'?ph:field.expected}))}]
    if(withoutEnzyme&&step.id==='r1-sus')return []
    if(family==='synthase'&&step.kind==='transfer'&&step.id==='r1-sus'){
      return [{...step,title:'加入 '+choice.name,reference:'Pei 图 1b，AtUGT78D2 与 '+choice.name+' 配对。',instruction:'使用本组标签指定的蔗糖合酶。',formula:'同体积酶液，按本系列预配活性加入。'}]
    }
    if(step.kind==='transfer'&&step.id==='r1-sus'){
      return [{...step,reference:control?'对照方案加入 GmSUS；供体与不加酶组一致。':'文献选定 GmSUS '+dose+' mU/mL；教师配制 '+dose*20+' mU/mL 母液。',formula:dose+' × 100 ÷ '+dose*20+' = 5 μL'}]
    }
    if(control&&id!=='control-udp'&&step.kind==='transfer'&&step.id==='r1-udp'){
      return [{...step,title:'加入 UDP-葡萄糖',source:'reagent:udp-glucose',focus:['reagent:udp-glucose','tool:P20','reaction'],reference:'Table 1 对照使用相同初始 UDP-葡萄糖 1.25 mM；教学配制母液 25 mM。',formula:'1.25 × 100 ÷ 25 = 5 μL'}]
    }
    if(withoutEnzyme&&step.kind==='transfer'&&step.id==='r1-water')return [{...step,expectedUl:50,formula:'V水 = 100 − 10 − 10 − 20 − 5 − 5 = 50 μL'}]
    if(control&&step.id==='r1-conditions'&&step.kind==='settings')return [{...step,reference:'同批对照。界面显示温度与 pH 的教学设置，原文终转化率按对照终点读出。',fields:step.fields.filter(field=>field.key!=='duration').map(field=>({...field,teaching:true}))}]
    if(control&&step.kind==='timeline'&&step.id==='r1-run')return [{...step,reference:'本轮读取初速和终转化率。早期阶段采用教学时序，不设具体分钟数。',timeLabel:'推进至早期取样点'}]
    if(control&&step.kind==='transfer'&&step.id==='r1-sample')return [{
      ...step,id:'r1-donor-early-sample',title:'取早期样品',expectedUl:20,tool:'P20',formula:'早期样品 20 μL（教学设置）',
      instruction:'从反应管取一小份到早期样品管，保留其余反应液。',reference:'取样量为教学设置。初速来自本组的早期变化。'
    },{
      ...step,id:'r1-donor-early-quench',title:'终止早期样品反应',source:'reagent:methanol',tool:'P200',focus:['reagent:methanol','tool:P200','sample'],sample:false,
      expectedUl:80,formula:'20 μL × 4 = 80 μL',instruction:'向早期样品管加甲醇；反应管中的其余样品继续反应。',reference:'按同路线 1∶4 体积比设置教学终止。'
    },{
      id:'r1-donor-final',kind:'timeline',mode:'wait',title:'继续反应至终点',focus:['equipment','reaction'],
      instruction:'盖紧并放回恒温混匀仪，继续反应。',reference:'采用对照实验终点，不将其写成 30 min。',startLabel:'',timeLabel:'推进至对照实验终点'
    },{
      ...step,id:'r1-donor-final-sample',title:'取终点样品',expectedUl:80,formula:'100 μL − 20 μL = 80 μL（教学设置）',
      instruction:'将剩余反应液移入独立的终点样品管。',reference:'取样量为教学设置。'
    }]
    if(control&&step.kind==='transfer'&&step.id==='r1-quench')return [{
      ...step,id:'r1-donor-final-quench',title:'终止终点样品反应',expectedUl:160,formula:'80 μL × 4 = 320 μL，分两次加入',
      instruction:'向终点样品管分两次加甲醇。',reference:'按同路线 1∶4 体积比设置教学终止。'
    }]
    return [step]
  })
  const result=peiResult(choice)
  const readings=control?[
    {...result,sample:'供体对照-早期',conversionPercent:null,evidenceLabel:'早期样品用于说明初速的测定阶段。'},
    {...result,sample:'供体对照-终点'},
  ]:[result]
  const variant={...base,steps,hplc:{...base.hplc,results:readings}}
  enzymeVariants.set(id,variant)
  return variant
}

let blankVariant:LabRoute|undefined
function blankRoute(base:LabRoute):LabRoute {
  return blankVariant??={...base,steps:[
    {id:'r2-blank-setup',kind:'action',title:'登记无酶对照',instruction:'建立与反应组同条件的无酶管，记录用于背景检查。',focus:['rack'],reference:'文献未提供本方案无酶组的定量读数。',actions:['已登记无酶背景对照']},
    ...base.steps,
  ]}
}

export const feedCases = [
  {id:'feed-4',dose:4,concentration:5.83,residual:.11,yield:97},
  {id:'feed-6',dose:6,concentration:8.24,residual:.52,yield:91},
  {id:'feed-8',dose:8,concentration:10.01,residual:1.19,yield:85},
  {id:'feed-10',dose:10,concentration:10.60,residual:2.76,yield:72},
  {id:'feed-12',dose:12,concentration:10.66,residual:4.65,yield:60},
]

const cellVariants=new Map<string,LabRoute>()
function cellRoute(base:LabRoute,id:string):LabRoute {
  const strain=niuStrain(id),choice=feedCases.find(item=>item.id===(strain?'feed-4':id))
  if(id==='niu-peaks')return niuPeaks(base)
  if(!choice||choice.dose===8)return base
  const cached=cellVariants.get(id)
  if(cached)return cached
  const expectedG=choice.dose*.049
  const steps=base.steps.map(step=>{
    if(strain&&step.id==='r3-inoculum')return {...step,title:'接种 '+strain.name,reference:'预配种子液：'+strain.name+'。',instruction:'按样品标签核对本组菌株。'}
    return step.kind==='mass'?{
    ...step,expectedG,instruction:'按取样后 49 mL 核对投料质量，再加入槲皮素。',
    reference:'Niu 2024 Fig.5 · 槲皮素投料 '+choice.dose+' g/L。',
    teaching:'教学体积 49 mL；以固体质量计。',
    formula:'取样后 49 mL：'+choice.dose+' g/L × 0.049 L = '+expectedG.toFixed(4)+' g',
  }:step})
  const results=base.hplc.results.map(result=>result.sample==='R3-48h'?{
    sample:result.sample,peaks:[],productConcentrationMm:null,conversionPercent:null,
    productConcentrationGL:strain?.value??choice.concentration,yieldPercent:strain?undefined:choice.yield,residualSubstrateGL:strain?undefined:choice.residual,
    evidenceLabel:strain?'Niu 2024 · 图 4 菌株比较（原始 BSCG 值见图 1B）':'Niu 2024 · 图 5，BS400G 投料比较。',
  }:result)
  const variant={...base,steps,principle:strain?'本组使用预配 '+strain.name+' 种子液，对比异槲皮苷产量。':base.principle,hplc:{...base.hplc,results}}
  cellVariants.set(id,variant)
  return variant
}

function niuPeaks(base:LabRoute):LabRoute{
  const existing=cellVariants.get('niu-peaks')
  if(existing)return existing
  const route:LabRoute={...base,shortName:'R3 拓展 · 峰判读',principle:'比较原研究中的 BSCG 样品与槲皮素、异槲皮苷标准品。',steps:[
    {id:'niu-peak-run',kind:'action',title:'装入标准品与 BSCG 样品',instruction:'依次装载槲皮素标准、异槲皮苷标准和 BSCG 样品，运行检测。',reference:'Niu 2024 · 图 2。',focus:['hplc','terminal'],actions:['完成图 2 样品的定性检测']},
    base.steps.at(-1)!,
  ],hplc:{...base.hplc,results:[{sample:'BSCG',peaks:[],productConcentrationMm:null,conversionPercent:null}]}}
  cellVariants.set('niu-peaks',route)
  return route
}

/** Legacy sample identifiers are kept in saved sessions and device mounts. */
export function displaySampleId(id:string):string {
  return id.replace(/^(?:vial:)?sample:/,'').replace(/(^|:)R([123])-/g,(_,prefix,route)=>prefix+({'1':'R3-','2':'R4-','3':'拓展-'}[route as '1'|'2'|'3']))
}

const archivedDmsoVariants=new WeakMap<LabRoute,LabRoute>()
export function archivedDmsoRoute(route:LabRoute):LabRoute{
 const cached=archivedDmsoVariants.get(route);if(cached)return cached
 const archived={...route,steps:route.steps.map(step=>step.kind==='transfer'&&step.id==='r1-dmso-variation'?{...step,source:'reagent:dmso',expectedUl:1,title:'旧版DMSO加入记录（仅留档）',reference:'旧记录采用1 μL纯DMSO。P20量程不适用；新实验使用50%教学工作液，不用此记录证明移液正确。',formula:'旧版：1 μL纯DMSO；不是新版工作液。'}:step.kind==='transfer'&&step.id==='r1-water'?{...step,expectedUl:44,formula:'旧版补水44 μL；保留原始配方口径。'}:step)}
 archivedDmsoVariants.set(route,archived);return archived
}
