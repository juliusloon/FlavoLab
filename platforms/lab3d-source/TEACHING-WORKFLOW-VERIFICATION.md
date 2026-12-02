# 本阶段：R1/R2/R3 教学流程与证据评估

基线：1e92144。项目：/home/lyw/isoquercitrin-lab。
先调用ssh_server_info确认lyw及项目根；随后读取优先模块、远程规范说明、现有UI和测试。远程未发现适用的AGENTS.md；遵循现有严格TypeScript配置、单Store/原子事务约定。
所有新增和修改文件通过ssh_write_file写回，每批写回后在远程构建。未修改:87、:8766或ljx仓库。

## 1. 流程矩阵

SOP原有装配子步骤ID保留，完整教学步骤由getTeachingSteps声明。R1/R2各8步，R3两个模式各7步。

|序号|R1 标准/补料|R2 水解|R3 摇瓶/发酵罐|
|---|---|---|---|
|1|buffer：缓冲液|buffer：缓冲液|medium：培养基及装液量|
|2|substrates：槲皮素、蔗糖、UDP等供体再生组分|substrates：芦丁与已声明溶剂方案|cells：菌株与接种|
|3|enzymes：AtUGT78D2与GmSUS|enzymes：鼠李糖苷酶|conditions：装载培养设备与条件设定|
|4|conditions：补足、混匀、装载、设定|conditions：补足、混匀、水浴设置|start：审核并成功启动|
|5|start：审核并成功启动|start：审核并成功启动|sampling：培养、必需投料/补料和取样|
|6|sampling：运行、必需取样及补料|sampling：按计划取得全部必需样品|processing：样品稳定化和处理|
|7|processing：独立终止及样品处理|processing：独立热终止及前处理|analysis：分析资格与实验记录|
|8|analysis：分析资格与实验记录|analysis：分析资格与实验记录|—|

|模式|对照豁免|独立时间基准与子流程|
|---|---|---|
|R1_standard|no_enzyme跳过双酶|反应成功启动；100μL标准样品才可用100+400μL终止规则|
|R1_fed_batch|no_enzyme不要求补酶|补料反应成功启动；必须明确补料，不能作为标准批次直接结束；补料样品终止参数不借用标准体系|
|R2_hydrolysis|no_enzyme跳过鼠李糖苷酶|水解反应成功启动；每个样品独立100°C/30min教学计时，主反应继续|
|R3_shake_flask|no_cells跳过接种|本次摇瓶培养起点；文献培养12h后投底物；摇瓶pH/装液量/转速缺失项保持未知|
|R3_fermenter|no_cells跳过接种|发酵罐培养起点；不把先行种子培养12h加到罐培养24/48h投料时点；使用独立设备条件|

## 2. 唯一事实与计划

没有新增第二个Store、账本、样品库或时钟。
TeachingPlan(version=1)作为原timeline.plan的可选payload元数据，保存在既有成功operationHistory中；当前timelineEvents、SampleRecord、timelineOperations仍是执行事实。
LabSnapshot根结构和持久化schemaVersion不变。旧payload无元数据时默认“未确认”，不自动补造计划。

计划明确：
- 草稿/已确认、计划版本；
- 必需组别及具体必需事件编号；
- 连续取样/独立平行管取样；
- 对应模式的时间起点；
- 是否允许额外取样；
- 教师配置/文献参考来源标记与说明。

草稿可在装配前后保存，允许尚缺策略、时间起点或必需任务；确认时必须补齐。每个必需组至少有明确时间点、来源、体积和策略的取样事件。
R1补料模式必须包含必需补料；R3每个必需组必须声明槲皮素投料，培养基加入不替代底物投料。
页面新建任务明确标记为教师配置；不会把JSON文献时间点自动生成成可执行学生事件。具体用量/批次/同点顺序仍需明确，未知参数不补数。

课程SOP实验启动检查增加计划确认及版本校验。原底层无SOP算术/低层事务接口保留原职责，未伪装成已完成教学流程。
按计划的必需组别审核；未选为必需的组仍保留身份、库存与记录。未提供明确计划时沿用原默认完整组+对照组要求。
完整组仍受酶/细胞等原守卫约束；合法对照显示skipped，不制造加酶或接种回执。

平行管需要独立登记、整管体积吻合且一个来源不能替代多个必需时点。整管取走后源体积为零是正常结果；恢复时使用原计划体积及实际成功取样关联校验，不把空源管误判为坏记录。

## 3. 评估入口与完成语义

新增纯计算入口：
- assessStep(snapshot,context,stepId)
- assessWorkflow(snapshot,context)
- assessAnalysis(snapshot,runId)
- getNextRequiredAction(snapshot,context)

StepAssessment返回locked/available/active/completed/blocked/skipped、必需/满足的证据编号和缺项理由。
步骤声明标明all_required_events、all_required_samples、all_required_reviews等判据；查看、选择、拟设量程、动画不提供完成证据。

运行/取样按整个计划的所有必需组、事件和样品统计：
- 事件必须有同一run、target、type、操作编号的成功业务凭据。
- 必需样品必须对应原事件的sampleId、来源、实际时点及collectionOperationId。
- 额外quickCollect即使时间接近，也不替代计划样品。
- 跳过/错过只记录偏差，不计成功。
- 3个必需样品只取1个，采样与处理均不会全绿。
- 对已取到的早期样品可单独处理，不要求主反应或其他样品先结束。
- 分样追溯父子身份；分出的处理分支不会覆盖计划根样品。

分析结果独立列出：
- not_reviewed：尚未检查；
- evidence_gap_recorded：已记录缺项；
- qualified：具备进样液定量资格；
- result_available：已有成功计算结果；
- stale：依赖变化，待重新计算。

analysis步骤完成仅表示每个必需样品都已有资格检查/缺项记录，不表示分析合格、得到实测浓度、完成全部前处理或取得收率。
进样液定量与原反应回算分别评估，R2缺提取/回收/复溶依据时不默认100%回收。
旧计算依赖版本变化后不计为当前检查完成；现有校准、信号、处理账本版本机制不改写。
摘要新增teachingProgress，包含计划、每组步骤评估及样品分析状态；缺少定量依据仍可导出记录与证据缺口。

历史记录不会凭UI升级为新协议：已运行且缺少确认计划的记录仍保留，但不据零散样品判定必需计划完成；不能补写历史时点或靠刷新补造任务。

## 4. 文献核对

本轮实际核对了本地“三篇文献”TXT原文与literature_extraction_table.md，非仅按摘录表抄录。
原文SHA-256均与远程已有source记录一致：
- Pei：f5f171b768907ab9503bef67b0d21909f29a95f0ebb932b5f9eb8d28eaf67dc6
- Zhang：bd287d05b726137bf7c8497f3054aa74a06f98cc1cd80146c329b2b2dbf18a0d
- Niu：dcaf05f58ef3dc6179add74a9d59b93dd7adbc3639f19c462834913d17d6d3f1
- 摘录表：ab905c67a028e7222e532dbd1980d2f8e520a84e630ef39779a2891159f3b3a7

本轮未做PDF页面视觉复核，JSON新增workflow_verification明确记录这一点。既有文献数值不重新编造，新增的是核对范围、差异解释和缺项清单。

|已核实字段|原文定位/解释|
|---|---|
|R1标准100μL、35°C/30min；50mM磷酸pH7.5；1.25mM槲皮素、200mM蔗糖、0.25mM UDP、10%DMSO；70/120mU/mL双酶；400μL甲醇|Pei Experimental/Synergistic Catalysis，p.456；35°C操作温度与40°C优化峰值区分|
|R1补料初始1mL、8%DMSO、500mM蔗糖、35°C/150rpm；30min/2/3/6/8/12h补底物，4/8h补酶|Pei Fed-batch Conversions与Fig.3；300mM DMSO母液为报告参数，不等于项目已配制批次|
|R2 55°C/pH6.5、50mM磷酸钠、20mM芦丁、1.2U/mL=1200mU/mL；Fig.5 10mL|Zhang p.1259方法、p.1262 Fig.5；酶活定义基于pNP-Rha，不跨酶混用|
|R2 100°C/30min；提取→冻干→甲醇复溶→0.45μm过滤|Zhang p.1259；教学计时不证明实测温度或终止有效性|
|R3摇瓶37°C、培养12h后投槲皮素；6/8/10/12g/L为生物合成测试水平|Niu p.4 Strain cultivation；4g/L降解考察不混为本分支默认投料量|
|R3罐体1.3L、初始装液0.7L，种子30mL LB/12h、10%接种；37°C/pH7、1.5vvm、DO>30%、600–900rpm；罐培养24/48h投10–15g/L|Niu p.4 Fed-batch fermentation；范围不擅自拆成每次确切值；碳源依据观测调速而非固定补糖时刻|

与摘录表的关键处理：
- 摘录表为R2选5%；原文结果段实际写0.5%，方法/图注写5%。保持冲突，必须声明所选方案；5%不写成普遍DMSO耐受上限。
- R1补料8%为初始配比，不推定为全程最大DMSO上限。
- R3先行种子培养12h与摇瓶本次培养12h区分；摇瓶不自动套用罐pH7。
- 胞内UDP-Glc的冷乙腈/甲醇处理不移用到异槲皮苷全细胞样品。

## 5. 规则分级与剩余科学缺口

ruleLevels区分硬约束、所选协议、课程操作顺序、未报告参数、教师配置及模拟母液。
容量/库存/身份/原子事务仍由原业务模块执行。文献温度与配方只是选用协议条件；逐管移液顺序和冷取酶要求注明为课程安排。

仍保持缺失：
- R1补料逐次实际体积、补酶母液活力/体积、8h同点顺序及补料样品终止协议。
- R2 DMSO冲突、芦丁母液/甲醇带入量、实际取样量、提取/回收/复溶体积与回收率。
- R3摇瓶装液量/pH/转速、确切投料物态/载体与体积、细胞量、碳源观测/流量、异槲皮苷样品稳定化及前处理。
- R3 HPLC柱长240/250mm冲突、异槲皮苷进样量/梯度；三条路线都没有本项目可直接执行的真实原始信号与已审核标曲。
这些缺项可以记录和导出，但不能让稳定化、定量或最终报告资格自动变为合格。当前教师计划不是文献逐次移液配方。

## 6. 文件清单

新增：
- src/lab/teachingPlan.ts：版本化计划解析、必需组/样品投影、确认与启动校验。
- src/teaching/assessment.ts：逐步/全流程/分析状态纯评估。
- src/teaching/ruleLevels.ts：规则来源分级。
- tests/teaching-workflow.test.mjs：22项专项。
- tests/teachingFlowFixture.mjs：旧测试显式确认教师计划的共用夹具。
- tests/browser-teaching-workflow.mjs：实际页面三样品/一完成/刷新验证。
- 本记录。

修改：
- src/lab/types.ts、actionCodec.ts、timelineStore.ts：扩展原timeline.plan元数据，支持草稿。
- src/lab/store.ts、sop.ts、stateMachine.ts：必需组审核、启动计划门禁、封闭计划额外取样限制；原事务和生物组别守卫保留。
- src/lab/persistence.ts、summary.ts：恢复校验及摘要评估投影。
- src/lab/sopDefinitions.ts：仅澄清步骤标题，不改配方数值。
- src/config/literature_rules.json：追加本轮原文核对及缺项说明。
- src/teaching/steps.ts：接入评估、8/8/7声明、下一必需动作、早期样品独立处理入口。
- src/interaction/selection.ts、controlReadiness.ts、inSceneSession.ts、operationTemplates.ts：同源计划可用性；自动辅助不代定取样计划。
- src/ui/practicalHud.ts、timelinePanel.ts：将原计划面板实际接入现有HUD辅助入口；保持同一服务/Store；关闭时移出DOM，切回时复用，清理订阅；修复折叠与面板缓存；计划目标显示学生可读的组别/容器名称，原始操作编号仅留在记录与摘要。
- src/ui/language.ts、taskCard.ts：区分缺项、资格、结果和待复算。
- 6个旧单测文件、browserHarness及3个旧浏览器脚本：补齐新启动前提和计划样品身份。

保持未改：
main.ts、app.ts、Three.js模型/场景/相机、ledger.ts、timeline.ts引擎、samples.ts/sampleProtocols.ts、analysis.ts/calibration.ts、interactionProtocol.ts、依赖与构建脚本。
本阶段允许在原lab层扩展计划守卫，未另建业务事实系统。

## 7. 验证与旧断言迁移

- npm run build通过；仅保留既有Vite大包提示。
- npm test：373/373通过，零失败/跳过；原351项保留，新增22项。
- 新专项含五模式完整组+适用对照、计划3取1、额外取样不替代、封闭计划原子拒绝、R3缺/跳投料、草稿/时基、可选组、完整组缺酶、分开的分析资格/结果/stale、逐样缺项、独立平行来源及刷新、篡改计划拒绝、逐试剂成功凭据。
- npm run test:browser的5个原探针通过。
- 另外12个探针通过：p1-controls、batch1-front、teaching-workflow、FC-controls、D3-choreography、E3-panel、H-interaction、A3-camera、B3-liquid、p0-regression、p1-native-probe、batch1-drag。
- 新页面探针实际填写草稿/确认计划，按原时间轴取1份20μL样品：源100→80μL、必需3/完成1、采样不全绿；保存刷新后仍是1，时钟暂停，未生成色谱；来回打开计划/帮助不会错显示旧面板。
- 原R2页面路径验证独立热终止、四项处理、HPLC编号交接、缺标曲/信号及摘要下载。
- 服务器Firefox无法创建WebGL2；验证覆盖真实DOM、原生输入和CPU射线/几何夹具，未宣称GPU材质、动画观感或帧率通过。

旧断言迁移：
1. SOP五模式“启动后仍无事件”→“显式提交计划前无自动事件，计划确认后启动”；新启动前提要求计划，仍不自动生成文献事件/信号。
2. 教学步骤“任意一次取样完成采样阶段”→“额外取样不完成必需计划，打开面板不完成步骤”。
3. “两组准备完直接audit”→“先确认计划，再audit/start”；自动辅助遇到计划缺项需手动确认。
4. 原samples[0]/总样品数1断言→按collectedAtMs与实际样品编号识别；计划记录与实际样品同时保留，未删除计划样品。
5. R3泵测试补培养基→显式槲皮素投料（体积、泵匹配、库存及700100μL断言保留）；终点测试先执行必需取样，再执行终点。
6. 浏览器夹具通过实际表单明确教师时点与体积，不直接向页面Store注入操作；仍校验关闭后无残留表单、无假分析与门禁。

## 8. 后续人工点验

1. 每个模式新建练习，完成必需组装配；对照不要求加酶/接种。
2. 打开实验计时，保存缺策略的草稿，检查Start不可用；填必需组、策略、起点和各样品任务后确认。
3. 配置3个必需时点，仅执行1个，检查步骤6(R3步骤5)不全绿；处理该样品，其他计划仍保留。
4. R3明确投料事件，跳过后查看偏差和未完成状态；不以播放泵动画计完成。
5. 连续/平行取样分开核对，平行来源不能复用；刷新不重取、不补离线时间。
6. 逐样登记分析缺项，核对“已记录缺项”与“已有计算结果”不同；无真实信号/标曲不出现假0或假浓度。
7. 导出摘要，核对teachingProgress、样品谱系、来源、缺项及偏差。真实3D观感继续由本地浏览器验收。
