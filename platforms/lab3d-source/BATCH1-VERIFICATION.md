# 第一批完成与验证记录

范围：/home/lyw/isoquercitrin-lab，基线 7c3b84a。只做启动反应前的交互、画面与 R1 引导。没有实施第二批。

## 先行文档
- R1-FRONT-SOP.md：R1 前段操作、intent/dispatch、前置和拒绝原因。
- BATCH1-PLAN.md：改动/冻结清单。两份在编码前提交 05f4774。

## 提交
- 1399a08 D：阴影、玻璃分辨率、像素比下限、色彩/轮廓光、近景优先、去前段浮动大块/粗框。
- 13232f4 A：枪身调档与装头，成功回执驱动活塞/枪头内容物，拖动平移跟随。
- d8ba5d7 B：成功取酶后的平滑取出，设备减少动态效果；复用已有混匀/放置/运行反馈。
- 989db05 C：R1 子清单、前置定位、三行提示继续入口、启动前状态探针。
- 3e41fcb E：量程文案、重复控件去除、切批次清空量程。
- 561ced0 A 回归：枪头与枪身控件归入相同拖动/反馈层，小容器磁吸范围 24–42px；验证相机平移不改朝向。
- 3932bd7 C 收尾：前置修复限制在启动前；反应管/酶管同样支持拖动平移跟随，启动后样品手势保持原样；装头前后快照核对。

## D/A/B/C/E 结果与边界
D：PCFSoftShadowMap 改 PCFShadowMap；像素比>=1、透射分辨率1、动态降级不关阴影；台面/背景/地板拉开明度；光圈 depthTest=true、最大半径0.22m、弱呼吸/减少动态静态；讲解结束清理原有类，去常驻粗描边；前段不再绘制空中大 popup，设备小控件保留。桌面/窄屏布局有视口最小高度。
A：枪上量程±从既有 presets 可用档位循环，同一 volume intent；任务卡可纯文字兜底。枪头安装/更换为本地草案，不写 Store/账本；未装头显示“请先装枪头再吸液”，不新设业务门禁。枪头从盒位置吸附至枪尖，与枪体同层拖动；accepted aspirate/add/discard 回执驱动活塞与枪头液体。失败不伪造液体/凭据，重复回执不重播。磁吸仅候选，仍过既有守卫；非法落点原有平滑回弹与三行提示保留。
B：酶管 retrieved 成功事实驱动400ms取出过渡；混匀波纹/轻摇、容器入设备卡槽、静止外壳/托盘运行和转子均复用既有实现；减少动态时关闭设备振动。位置、动画、反馈节点各自独立。
C：子清单显示当前步骤各试剂、计划μL、已加μL、当前项与勾选。计划值明确标教学计划，未知保留—。勾选同时要求现有量满足与本组成功回执，不读取动画完成。任务随成功提交指向下一试剂；还差什么可定位，错误继续按钮复用当前主动作与守卫。既有启动审核保留，对照不要求加酶。探针在 running 即停止。
E：尚未选择量程 / 当前量程 X μL / 已吸 X μL，待排液；切批次清空旧临时档位；主吸排按钮与 chips 存在时，折叠等价区不再重复这些入口。状态/剂量仍用既有 language 与 additionGuide，同源派生。

## 新增/修改位置
新增：
- src/scene/pipetteFeedback.ts
- src/teaching/frontChecklist.ts
- tests/batch1-front.test.mjs
- tests/browser-batch1-front.mjs
- tests/browser-batch1-drag.mjs
- 三份本批文档

修改：
- src/main.ts
- src/scene/commonAssets.ts、renderQuality.ts、teachingHighlight.ts、labModels.ts、instrumentMotion.ts、operationFeedback.ts
- src/interaction/controlPresentation.ts、dropMagnet.ts、inSceneLayer.ts、inSceneSession.ts、inSceneTypes.ts、practicalScene.ts、sceneDragging.ts
- src/ui/guideController.ts、language.ts、practicalHud.css、practicalHud.ts、stepTimeline.ts、taskCard.ts
- tests/p1-controls.test.mjs（仅文案断言）

src/lab/ 全部30文件未改动：actionCodec.ts、analysis.md、analysis.ts、analysisStore.ts、calibration.ts、ids.ts、integration.md、interactionProtocol.ts、ledger.md、ledger.ts、localPersistence.ts、persistence.ts、persistenceSchema.ts、reagents.ts、reset.ts、sampleProtocols.ts、sampleStore.ts、samples.md、samples.ts、sceneAdapter.ts、sop.ts、sopDefinitions.ts、stateMachine.ts、store.ts、summary.ts、timeline.md、timeline.ts、timelineScheduler.ts、timelineStore.ts、types.ts。
src/advisor/*、src/config/*、package.json、package-lock.json 未改动；ljx 与8766未触碰。任务开始的 SHA-256 校验全部通过，对冻结路径 git diff 为空。
没有新增依赖、脚本、框架、AI或密钥；未创建第二套 Store。

## 实际测试
- npm run build：通过（tsc + Vite）。保留原有大包告警。
- npm test：277/277通过；基线270，新增7项，没有删除任何门禁断言。
- browser-batch1-front：真实 Firefox DOM/指针路径，装头前后完整业务快照相等；R1完整组与无酶对照均100μL；51次任务主动作，从配制、取酶、补液、混匀、入设备、条件确认至审核/启动。每步打印 phase/volume/enabled/pending/placed/retrieved。运行成功即停止，未执行取样/分析。0脚本错误。
- browser-batch1-drag：真实原生指针下拖动相机与 target 同步平移、朝向不变，点击/控件/拖拽区分、空白全景、触摸旋转、主业务快照不变。0脚本错误。
- browser-p0-regression：文字吸排、弃液原子性、单动作区、自由复习恢复、390px窄屏无横向溢出（场景高468px）。0脚本错误。
- browser-in-scene-probe：原生射线按钮、连续吸排拖拽、滑杆、上下文切换取消通过。0脚本错误。
- browser-p1-native-probe：点击近景、控件/拖拽不聚焦、空白全景、触摸旋转通过。0脚本错误。
- 新增单测：装头/调档不记账、无新增枪头业务门禁但enroll/pending不放宽、反馈回执去重/上下文隔离、光圈深度/半径/材质保留、子清单回执资格、语义前置定位、批次切换清档。
- 唯一既有断言调整：tests/p1-controls.test.mjs 待排液文案正则“待排液 10 μL” → “已吸 10 μL，待排液”，落实本批统一口径；同一测试的重复吸液、旧依据排液拒绝、弃液不扣库存断言全部保留。

## 阻断点与修复
- 编译过程中两个跨文件新增字段曾先后写入造成短暂类型错误（reducedMotion、continue）；补齐类型后构建和全量测试均通过，未使用 ts-ignore。
- 原位枪头/控件最初挂在基础节点，会与拖动节点分离；复查后移入feedback层，跟随同一position节点。
- 走查探针最初对Promise直接序列化，没有输出状态；已改为等待后序列化，最终每步状态完整。
- 没有必须修改冻结业务守卫的阻断点。

## 人工浏览器点验与未验证项
远程 Firefox 无可用 WebGL2，自动验证使用真实DOM/原生指针与CPU射线/几何计算，不能据此声称GPU画面验收通过。驱动初始化失败为该环境限制。
建议在5173逐项点验：
1. 装头 → 枪上量程± → 选母液 → 吸液 → 拖动跟随/磁吸管口 → 排液 → 液面上升；错误落点回弹且不扣库存。
2. 双酶先取出再吸排，完整组与无酶组前置正确；子清单逐项变勾，补足100μL。
3. 混匀 → 入恒温设备 → 设定/确认 → 另一组 → 审核 → 启动；外壳静止、托盘轻动，非实测标识清晰。
4. 枪头与枪上小控件随枪移动，枪头内液体/活塞反馈正确；手动旋转缩放不会自动拉回。
5. 阴影、玻璃分辨率、近景文字、颜色/轮廓、光圈遮挡、无外围粗绿框与浮动大块；GPU控制台不再出现旧阴影类型警告。
6. 减少动态、窄屏、工具栏折叠、任务卡展开时视口比例可用。
以上视觉效果与帧率需人工确认，未宣称60fps、真实传感器温度/浓度或实际产量。

第二批待办：启动后的取样计划、终止、前处理、HPLC交接、分析资格；本批没有新增或展开这些流程。现有相关入口与业务保持原样。
