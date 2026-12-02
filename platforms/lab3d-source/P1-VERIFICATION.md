# P1-G / P1-H 验证记录

范围：仅 /home/lyw/isoquercitrin-lab。P0 基线 4d7e457。未修改 ljx 或 8766，未新增依赖、框架、模型服务或密钥。

## 提交与修改文件
P1-G：10c0716，真实轻点/控件/拖拽分类，安全近景与空白全景。
- src/interaction/scenePicking.ts、sceneDragging.ts：5px 阈值、延后拖拽、触屏旋转、拖拽完成释放。
- src/interaction/practicalScene.ts、presentationPort.ts：分离点击定位与拖拽选择通知；HMR 共享弱几何注册表。
- src/scene/guidedScene.ts：同一安全飞行函数、平滑全景。
- src/ui/practicalHud.ts：点击先选择后聚焦，拖拽只选择。
- tests/p1-interaction.test.mjs、browser-p1-native-probe.mjs：新增。

P1-H：本文件所在后续独立提交。
- 新增 src/interaction/controlPresentation.ts：模型、任务卡、自由复习文字按钮的同源描述和主动作映射。
- 新增 src/interaction/controlReadiness.ts：复用既有校验函数预判；需要可变参数的校验仅作用于立即丢弃的私有克隆，不创建第二套 Store。
- 修改 src/interaction/inSceneTypes.ts、inSceneSession.ts：可用性投影；待排液量同源；成功排液后清空临时量程；运行态显示已提交条件。
- 修改 src/interaction/inSceneLayer.ts、sceneControls.ts、practicalScene.ts、presentationPort.ts：选中设备才出现控件/滑杆；隐藏不影响文字清单；取景包含操作面板；禁用滑杆吞掉控件点击并提示原因。
- 修改 src/ui/language.ts、practicalHud.ts、taskCard.ts、practicalHud.css：复用文案层，统一拟设定/已设定/运行中与非实测标识，文字入口不依赖 WebGL，禁用原因可读，主动作去重。
- 新增 tests/p1-controls.test.mjs、browser-p1-controls.mjs。
- 修改 tests/guided-presentation.test.mjs。

## 冻结文件（逐项未改动）
- src/lab/actionCodec.ts：未改动
- src/lab/analysis.md：未改动
- src/lab/analysis.ts：未改动
- src/lab/analysisStore.ts：未改动
- src/lab/calibration.ts：未改动
- src/lab/ids.ts：未改动
- src/lab/integration.md：未改动
- src/lab/interactionProtocol.ts：未改动
- src/lab/ledger.md：未改动
- src/lab/ledger.ts：未改动
- src/lab/localPersistence.ts：未改动
- src/lab/persistence.ts：未改动
- src/lab/persistenceSchema.ts：未改动
- src/lab/reagents.ts：未改动
- src/lab/reset.ts：未改动
- src/lab/sampleProtocols.ts：未改动
- src/lab/sampleStore.ts：未改动
- src/lab/samples.md：未改动
- src/lab/samples.ts：未改动
- src/lab/sceneAdapter.ts：未改动
- src/lab/sop.ts：未改动
- src/lab/sopDefinitions.ts：未改动
- src/lab/stateMachine.ts：未改动
- src/lab/store.ts：未改动
- src/lab/summary.ts：未改动
- src/lab/timeline.md：未改动
- src/lab/timeline.ts：未改动
- src/lab/timelineScheduler.ts：未改动
- src/lab/timelineStore.ts：未改动
- src/lab/types.ts：未改动

所有冻结文件与 src/advisor、package.json、package-lock.json 已按任务开始时 SHA-256 校验；git diff 对冻结目录为空。

## 实际验证
- npm run build：通过（tsc + Vite）；保留既有大包提示，不是构建失败。
- npm test：270/270 通过；基线 262，G 增加 2，H 增加 6，无删除。
- browser-p1-native-probe：真实鼠标轻点飞行、控件不聚焦、拖拽不聚焦、空白全景、触屏拖动旋转，主 Store 未改变，0 脚本错误。
- browser-in-scene-probe：既有原生 Raycaster 按钮、连续吸排拖拽、滑杆拟设定、上下文取消通过，0 脚本错误。
- browser-p0-regression：文字吸排/弃液原子性、引导单动作区、自由复习恢复、390px 窄屏通过，0 脚本错误。
- browser-p1-controls：R1 完整组与无酶对照纯文字全流程，51 次任务主动作，两组均 100 μL，审核后进入 running；选择文献设定未改事实；拟设定/已设定/运行中可见，无虚构分析记录，0 脚本错误。
- 新增单测覆盖：未 enroll 历史记录、pending 一致性、拒绝重复吸液、过期排液原子拒绝、弃液不扣库存、双组文字流程、发酵罐 pH/rpm 提交守卫、隐藏面板文字等价、禁用原因、三态与非实测标识。
- 所有完成判定继续读取 accepted dispatch；动画和本地草案没有完成凭据。

## 旧断言调整
仅 tests/guided-presentation.test.mjs：
旧：未选设备时发酵罐 pH/rpm 滑杆 visible=true。
新：未选时 false；选设备后 true；切走后模型按钮 false，但文字描述保留且合法文字操作可执行。
理由：落实 P1-H“按选择显示、文字入口独立”。
保留并增加：过期上下文/禁用控件不得通知 intent listener；不弱化 enroll、pending、排液、preview_stale 守卫测试。其余原断言未删除。

## 终验状态与人工点验
1. 轻点/按钮/拖拽/空白分类：原生指针逻辑通过；真实 GPU 构图待人工确认。
2. 任意旋转缩放平移、小对象距离下限与手动接管：数学/控制器测试通过，触屏旋转探针通过；模型遮挡与穿模观感待确认。
3. 模型/文字描述与可用状态一致：单测及文字路径通过；真实模型面板遮挡待确认。
4. 三态、非实测：单测与浏览器文字通过；模型屏幕像素可读性待确认。
5. 未 enroll 不开放新吸排、已 enroll 无手势可文字操作：通过。
6. P0 七类回归：已有单测和 DOM/原生探针通过；清晰度、光圈、液面、混匀、设备震动的 GPU 观感未验收。
7. 构建与 270 测试通过；上述浏览器探针无脚本错误。远程 Firefox 无 WebGL2，不声称完成 GPU 浏览器验收。

人工顺序：
- 新建练习，选试剂 → 选量程 → 吸液（库存不减、显示待排液）→ 排液（仅成功后扣库存、液面上升，量程待重选）。
- 混匀 → 放入设备 → 点设备（出现面板，近景包含面板）→ 温度/文献值/确认（三态一致）→ 准备对照 → 审核 → 启动（设备示意运行）。
- 点击温度按钮不飞行；拖动器材不飞行；轻点器材飞行；手动旋转/缩放中不自动拉回；空白轻点缓回全景。
- R3 发酵罐选中显示滑杆，切走隐藏；用文字 pH/转速按钮作同等调整，缺条件与非法范围不能提交。
- 自由复习/引导切换、路线/组别切换保持记录；右侧无重复主按钮。
- 开启系统减少动态效果，检查定位极短/瞬时和静态光圈。

## 边界与后续
既有业务守卫不允许覆盖已确认的本组条件；界面据实提示重新开始练习，未放宽规则。
运行过程教学现象、8766 完整项目并入、AI 导师接入仅列为后续独立任务，本轮未实现。
P1 完成后停止，等待确认。
