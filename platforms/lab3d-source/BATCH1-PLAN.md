# 第一批改动与冻结清单
基线 7c3b84a，初始工作区干净，270 项测试通过。
实施 D → A → B → C → E，每项构建、测试、小步提交。
- D：main.ts、scene/renderQuality.ts、teachingHighlight.ts、labModels.ts、commonAssets.ts、ui/practicalHud.css；提高渲染清晰度、保留阴影、限制光圈、去教学粗框与前段悬浮大按钮（inSceneLayer.ts）。后半段原有面板保留。
- A：interaction/sceneDragging.ts、dropMagnet.ts、inSceneLayer.ts、inSceneTypes.ts、inSceneSession.ts、controlPresentation.ts、presentationPort.ts，scene/pipetteFeedback.ts（新增）、operationFeedback.ts，ui/practicalHud.ts；枪上小控件、仅表现装头、拖动跟随、磁吸、回执动画。
- B：interaction/practicalScene.ts、scene/operationFeedback.ts；复用取酶、放置、混匀、设备运行反馈，补齐不重复实现。
- C：teaching/frontChecklist.ts（新增）、ui/taskCard.ts、stepTimeline.ts、guideController.ts、practicalHud.ts；子清单、定位前置、R1 前段自动探针与测试。
- E：复用 ui/language.ts；同源文案和前段按钮去重。
- tests：新增第一批计算/表现/前段门禁测试及浏览器探针；仅按明确视觉要求调整相关断言，保留全部门禁。
- 文档：R1-FRONT-SOP.md、BATCH1-PLAN.md、BATCH1-VERIFICATION.md。
- src/lab/* 下全部 30 个已跟踪文件均不改动（含 Store、账本、SOP、状态机、原位协议、样品、分析、时钟、适配器与文档）；以任务开始 SHA-256 和 git diff 核验。
- src/advisor/*、package.json、package-lock.json、文献规则、ljx 仓库、8766 均不改动。不新增依赖。
- 取样、终止、前处理、HPLC交接及分析资格是第二批；现有代码和面板行为保留，不新建后半段入口。
- 若必须改冻结守卫，停在该处单独报告。
