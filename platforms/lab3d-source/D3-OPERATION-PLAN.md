# 第三批 D：路线/动作/自动边界对照
基线a6dbe66，302项测试通过，工作区干净。项目仅 /home/lyw/isoquercitrin-lab。
|小步类型|路线|自动/人工|既有通道|
|---|---|---|---|
|选剂/档位/装头/取酶/吸排|R1/R2/R3|可自动完成一次合法投料；重复点击继续下一次/下一试剂|selectEntity、volume、tip、retrieve、aspirate、dispense|
|混匀|全部|可自动|mix|
|放置/参考条件/确认|全部|可自动，沿用文献拟设定与非实测口径|place、reference、commit|
|审核/启动|全部|可自动，另一实验组不齐即停，不自动换组|audit、start|
|接种|R3|仅教学身份记录，细胞量保持未知|inoculate|
|方案二选一|R2|必须人工；不自动选5%/0.5%|原scheme入口|
|取样|全部|无明确已确认计划不决定体积/时间；有合法到期事件可用原event|原样品面板/计划event|
|标准100μL样品终止|R1_standard|已确认100+400协议可自动；其他R1体积/补料样品缺项转人工|quench→实际计时条件→complete_quench→handoff|
|样品热终止|R2|可启动，必须等待原处理时钟满30min，视觉2×不改变生物计时|quench→wait→complete_quench|
|按序前处理/交接|R2及有已确认协议样品|教学演练可调用现有process保留未知参数/定量阻断；实测参数缺失不自动补|process→handoff|
|稳定化/未知前处理|R3|参数缺失，需人工/教师，不套R1/R2|原样品入口|
|色谱/浓度/定量|全部|不自动生成或代分析，提示核对真实数据/资格|原分析入口|
|动作演示|全部|只播放隔离的示意模型，共用B3轨迹，不调用perform/select/dispatch，不生成receipt|纯表现动作库|

新增 interaction/operationOrchestrator.ts（无DOM顺序/取消/失败状态）、operationTemplates.ts（只读计划）、actionChoreography.ts（共用视觉等待与演示副本），ui/choreographyControls.ts。
修改 presentationPort/practicalScene/inSceneLayer、pipetteFeedback/operationFeedback、guidedScene、practicalHud/taskCard/guideController/CSS、sceneDragging；按需完善已有设备入位表现。只扩展表现端口，不添加业务intent。
src/lab/*、src/teaching/*、src/advisor/*、src/config/*、vesselGeometry、package文件全部冻结；不加依赖、后端、AI、外部模型，不触碰ljx/8766。
队列仅UI内存；默认手动；自动每动作等待accepted与视觉结束后继续；失败即停；停止不回滚；上下文/计划/步骤外部变化取消；自己的成功推进不误判为外部切换。
演示使用隔离几何副本和B3原语，常驻“不计入实验”角标；真实实验余额/样品/完成回执不变。运行中的既有时钟服务照常工作，不以演示或动画加速/替代计时。
1×/2×仅影响补间和短停顿；等待样品处理使用已有时钟，不能跳过。无WebGL时纯视觉可快速归位，业务时钟等待不快进。
先框架/模板，再动作库/演示，再面板/三路线回归；每次写回build、最终全量测试及冻结核验。
