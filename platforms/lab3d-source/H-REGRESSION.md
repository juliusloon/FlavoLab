# 第三批 H：交互行为增强与回归记录

工作目录：/home/lyw/isoquercitrin-lab。起始基线：5a367e0（开工时工作区干净，build 与337项测试通过）。
全部源码通过 ssh_read_file 检查、ssh_write_file 写回；每批写回后远程构建。

## 范围与实现

开工对照表见 H-IMPLEMENTATION-PLAN.md。只扩展表现与交互；步骤完成仍只认 accepted dispatch。

|项目|实现与参数|边界|
|---|---|---|
|H1|只读落点策略；候选试剂、移液器、反应容器与实际样品可拖；合法落点光圈/路径/短提示；非法落点240ms回弹并沿用三行提示|非法语义落点不调用 intent/dispatch；物理落点合法后，库存、计划等仍由原守卫审核|
|H2|原模型与邻近台面组合近景，450ms正面推近；不搬移模型；切步/失焦回步骤机位；非配制阶段点选同样保留台面上下文|台面安全片仅用于计算取景范围，不加入场景/拾取；原位控件复用同一描述与守卫|
|H3|取头200ms→水平对位300ms→对准260ms→停150ms→卡扣120ms→停150ms→提起250ms，总1430ms；更换先卸头150ms，总1580ms|reduced motion直接就位；装头本身不记账|
|H4|locked min=max(0.18,0.48d)，max=max(min+0.05,1.4d)；d为安全组合取景距离；工具栏放大/缩小/复位|只放宽缩放；rotate/pan仍锁、screenSpacePanning关闭；阻尼0.10、zoomSpeed0.6不变|
|H5|接受回执FIFO；有色枪头液柱、细液流、表面轻微凹陷/涟漪；复用既有F4液面上升与混色；每次约650ms入液反馈|无数量依据只显示流程反馈；不改体积、库存、浓度或完成状态|

d不小于组合包围盒对角线的1.6倍，因此0.48d下限至少为该对角线约0.77倍，同时保留0.18绝对下限。初始取景继续沿用F2占比封顶；用户主动放大允许裁切外围物件，不再强制全部边角始终入镜。

## 可拖对象与落点

- 当前SOP候选普通瓶→反应管/移液器/台面：只选择试剂，提示尚未加入，不能直接倾倒记账。
- R1未取用酶管→冰盒旁台面光圈：既有retrieve；不允许直接入管。R2不套用R1冷取用要求。
- 移液器→当前已选批次：既有吸液；→反应管：必须有有效pending才可排液；→枪头盒：配制阶段、无pending才可装头/换头。
- 可移动反应容器→对应设备：加样、混匀、放置守卫；R3摇瓶在接种步骤可触发既有接种确认。
- 实际样品→终止/前处理/过滤/HPLC工位：按编号、处理顺序及flowReady判断；原始R2样品不能直接交给HPLC。
- 非候选试剂只供点选查看；固定发酵罐不拖移，使用装配确认入口。
- 拖动期间不写camera.position或orbit.target，停止当前镜头飞行，禁止误旋转；新步骤取景最多在释放后发生。
- 物理落点判定与业务审核分层：语义不合法时零dispatch；合法意图仍可能因库存/版本等被原业务守卫拒绝，不做强制提交。

## 近景与控件

设备原有温度±、确认、Start/暂停与R3 pH/转速绑定保留；移液器枪体新增命中入口，打开既有F3数字量程编辑器，不新建另一套量程状态。
取景包含原模型、操作面板及邻近台面/容器；手动缩放后不因同一步骤刷新自动回拉。
R2 100°C/30min为既有固定终止协议，不伪装成可随意调节的温度；实际温度仍非传感器实测。

## H5 回执投影与未知量

|成功操作|反馈目标|数量依据|
|---|---|---|
|interaction.aspirate|当前批次与枪头|本次accepted volumeUl、B3试剂色|
|ledger.add|当前组反应容器|本次accepted volumeUl|
|ledger.mix / interaction.discard|既有混匀/弃液反馈|不新增物料|
|sample.quickCollect / sample.collect|collectionOperationId对应的实际样品|实际collectedVolumeUl|
|sample.startQuench|对应样品或加热工位|R1明确100+400μL时显示甲醇入液；R2热终止仅流程反馈|
|sample.process|operationId对应的处理步骤与样品|明确solventVolumeUl才显示定量入液；未知复溶量不补值|
|sop.inoculation|当前组培养容器|细胞量未知，仅流程提示|
|timeline.execute|当前组反应容器或实际样品|必须是同一executionOperationId；只使用完成事件的实际计划量|

反馈按操作编号去重；旧组/拒绝/不匹配编号不投影。连续吸排液不再覆盖上一轮队列。
手动操作中断移液器轨迹时，已接受的入液反馈仍进入FIFO；上下文切换则清除旧组动画。主动取消演示/清理只结束表现，不撤销事实。
D3演示调用相同液流原语，但不伪造accepted回执，不调用Store/perform/dispatch；孤立演示模型清理后恢复原模型。

## 文件

新增：
- src/interaction/dropPolicy.ts：纯落点及样品资格投影。
- src/interaction/operationVisuals.ts：成功业务操作到视觉回执的只读映射。
- src/scene/contextCloseup.ts：组合近景范围。
- src/scene/deliveryFeedback.ts：逐次液流/冲击FIFO。
- tests/H-interaction.test.mjs、tests/browser-H-interaction.mjs。
- H-IMPLEMENTATION-PLAN.md、本记录。

修改：
- src/interaction/inSceneLayer.ts、inSceneTypes.ts、sceneDragging.ts、dragGuidance.ts：候选、落点与模型控件。
- src/interaction/practicalScene.ts、sampleModels.ts、actionChoreography.ts：实时/样品/演示反馈接线。
- src/scene/guidedCamera.ts、guidedScene.ts、orbitPolicy.ts：安全飞行与径向缩放。
- src/scene/pipetteFeedback.ts、operationFeedback.ts：动作节奏与视觉回执。
- src/ui/practicalHud.ts、practicalHud.css：工具栏缩放与轻量拖动提示。
- tests/A3-camera.test.mjs：一条最小缩放断言迁移。

冻结与保留：
- src/lab/* 全部未改动（Store、账本、SOP、状态机、interactionProtocol、时间轴、样品、分析等均未修改）。
- src/teaching/*、src/config/*、src/advisor/*、package.json/lock未改动。
- E3布局/任务卡语义；A3旋转平移锁与前序输入分类；B3材质、液柱与弯月面；D3编排器/模板；F1–F4；C1–C5模型/材质工厂均保留。
- 54个冻结文件SHA-256核验一致；不新增依赖、外部资产、模型服务或密钥；不触碰8766或ljx仓库。

## 实际验证

- npm run build：通过。存在既有大包体积提示，无TS错误。
- npm test：351/351通过，零失败、零跳过；基线337项全部保留，新增H专项14项。
- H专项覆盖：候选与非法落点零提交、冷取用/版本/pending、样品处理链、组合取景不搬模型、缩放边界、装头阶段与时长、reduced motion、连续回执不丢不重、未知量不画液流、样品/甲醇身份、三线补料精确操作编号、手动中断保留成功反馈、切组清除旧动画。
- npm run test:browser：5个原有探针全部通过。
- 另外11个浏览器探针通过：FC-controls、D3-choreography、A3-camera、B3-liquid、E3-panel、p0-regression、p1-controls、p1-native-probe、batch1-front、batch1-drag、H-interaction。
- H新增探针使用真实Firefox原生指针事件、真实Three.js射线/OrbitControls及独立测试Store，验证候选选择、非法拖放零intent、吸液不扣库存、两次排液各有独立液流、相机在拖动中不动、组合近景、缩放保持与返回机位；页面Store保持一致。
- 其余探针覆盖R1文字双组流程、R2独立样品终止/前处理/交接/摘要、模式切换/暂停恢复、无假色谱、旧流程与门禁。
- 浏览器探针未出现未处理JS错误；服务器无法创建WebGL2，运行于降级页面及无渲染CPU场景夹具。未进行GPU材质、遮挡、帧率或动画观感验收。

旧断言变更（仅一条）：
- 旧：在locked最小距离，所有操作区边角必须仍完整可见。
- 新：最小距离允许细节裁切，但相机不在对象包围盒内且保留near间距；rotate/pan仍锁，wheel中断后的上下界仍有界。
- 原因：H4明确要求从0.96d放宽至可查看细节；默认/窄屏初始取景完整性、材质隔离、enroll/pending/排液/preview_stale门禁断言仍保留，未删除测试。

补充：旧dragFraming工具的独立兼容测试保留，但实际拖动链路已不调用该工具；生产拖动由新原生探针核验camera与target恒定。

## 人工点验（GPU观感尚待确认）

共用检查：装头/换头停顿清晰→工具栏与滚轮/双指可放大→返回本步机位→重复两次吸排液观察不同回执的液流与累计液面；启用减少动态效果时直接落位且账本一致。

|路线|操作与预期|
|---|---|
|R1|新建原位练习；拖当前缓冲液到反应管只选剂、液面不变；选本步合法量程；用枪吸液、再排液才扣库存/升液面；下一试剂重复；错误拖到HPLC回弹；按SOP完成双组后混匀、设备组合近景调参、确认启动|
|R2|按当前计划配制并核对已有DMSO方案入口；容器入水浴；运行后取样，样品拖至100°C终止工位，独立计时30虚拟分钟，主反应继续；按提取→冻干→复溶→过滤处理，再交接HPLC；缺复溶量或标曲继续保持证据缺口，不画假定量液体/色谱|
|R3摇瓶|按本步选择培养基与量程，连续加入观察液流与累计液面；确认接种身份时细胞量未知仅提示；摇瓶放入对应设备，组合近景调参，启动后机位切换不清空记录|
|R3发酵罐|固定罐不拖动；选择控制柜看组合近景与已有pH/转速控件；已设合法到期补料事件时操作对应泵，完成回执才产生入液反馈；无到期事件时不可强开；未知接种量不伪造液量|

仍需人工确认：三线真实模型的近景上下文、控件遮挡与可读性、磁吸手感、液流与枪头的对位、低液量表面可见性、透明材质和60fps表现。
本批不开展下一批工作。
