# 第三批H实施对照（基线5a367e0）
build与337项测试通过，工作区干净，无额外AGENTS。
|行为缺口|现状|改法|路线/守卫|
|---|---|---|---|
|H1候选瓶不可拖|inSceneLayer.bindings仅枪/管/酶/样品；sceneDragging只吸附枪|只读dropPolicy生成候选与合法落点；普通瓶拖向枪/管只选剂；酶出冰盒走retrieve；枪吸排/装头、管入设备、样品按处理链走既有intent|三线；lab冻结，非法物理落点不调用emit/dispatch，合法动作仍受原守卫|
|H1拖动镜头跟随|sceneDragging调用dragFraming.advance|移除拖动时跟随；drag-start只交出镜头，步骤改变可在释放后重取景|A3锁定保留；H明确替代旧边缘跟随断言|
|H2组合近景|guidedScene.focusEntity仍返回整组机位，非引导可能单对象|目标+邻近台面安全片/近邻容器，450ms，无模型搬移；失焦/新步骤恢复机位|保留F2初始封顶和F3编辑器；不修改业务|
|H3装头太快|pipetteFeedback.attach约790ms|lift200/move300/align260/停150/snap120/停150/return250，共1430ms；更换先卸下150，共1580ms|reduced直接落位，D3等待既有busy|
|H4锁定zoom过窄|orbitPolicy min=.96d|改为max(.18,.48d)，约原最小安全包围盒对角线.77倍；max=1.4d；工具栏按钮|只放zoom，rotate/pan仍锁，手动zoom不自动回拉|
|H5逐次入液|单queued会覆盖；仅四类回执；滴落时间短|视觉FIFO保留每条回执，统一液流/回弹；取样/已知甲醇/补料按实际操作映射；未知只流程脉冲|三线；不生成量/曲线；演示仍无dispatch|

复用E3面板、F1固定气泡/F2初始机位/F3数字框/F4只读体积、C几何/材质/质量控制。
冻结src/lab、teaching/advisor/config、package/lock、C模型工厂、vesselGeometry、F视觉填充/量程模型、D3模板/编排器。
D3动作库仅适配新视觉目标（若需要），保留无Store/perform入口与零回执演示。
固定发酵罐不拖移；未知复溶/接种数量不伪造液体；R2热终止仍原独立计时。
全部写回远程后build，小步提交，最终全量与浏览器回归；无WebGL2时不宣称GPU验收。
