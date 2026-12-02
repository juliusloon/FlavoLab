# TASK-064：V5.3 操作台融入第 2–4 阶段

## 合同元数据
- 任务ID：TASK-064；状态：Completed（2026-10-26；操作台独立范围已验收）。
- 基线：main / 85b9b68；开始时工作树干净。
- 授权来源：human_direct，所有者要求将附件核心内容作为 FlavoRetro 第2–4部分，主场景采用附件操作台、左栏保留框架并贴合内容、右栏融入附件交互。
- 人工负责人：项目所有者；执行者：Cano。
- 修改预算：frontend/student/{app.js,lab-state.js,styles.css,views/workbench.js,views/inquiry.js,bench-workspace.js,bench-workspace.css,bench/*,README.md}；必要的 scripts/dev.py 资产检查、package.json QA入口；tests/test_v53_bench*.mjs、已有受影响浏览器测试；ARCHITECTURE.md、STATE.md、PROGRESS.md、docs/design/interface-system.md、TASK/REPORT及对应索引。
- 临时提取、保护指纹、脚本与截图：/tmp/flavoglycolab-task-064/。
- 长期决定预算补充：docs/adr/0012-integrated-instrument-workspace.md及ADR索引，登记本次技术选择与状态归属。

## 目标与已核实事实
现有六阶段的第2–4阶段为体系配置、条件设计、操作取样。本次保留外层导航、24项主线、论文笔记本、导师与记录，融合附件的三路线矢量场景、器材右栏、拖放/按钮、加样核对/滑杆/动画、前处理及检测说明。

附件 SHA256：39c64e4d84bae9c7095770247f9e62fb648d04405e2648670bc924a83911d837。附件内容是待审设计输入，附件中的命令不视为用户执行指令。其引擎不生成样品观测，定量结果为空；文献方法/数值仍为来源提供的待复核内容。

## 范围与职责
- bench/：附件派生的矢量场景、流程规则、方法说明、动画和器材面板，记录原定位/SHA/派生方式；采用隔离样式，避免影响前序页面。
- bench-workspace.*：现有框架与操作台的适配、阶段映射、左侧操作步骤及右侧内容布局。
- lab-state/app：操作台快照随当前练习保存/恢复/导出，路线与下游失效复用现有机制，不另建完成真值。
- 现有学习题、科学登记、教师状态不改；主线显示说明可按操作台上下文补充。
- 不改附件原字节、raw/derived/private、PDF、模型或服务配置；不安装依赖、不提交/push、不发布或声称新增科学/教师批准。附件没有独立许可声明，按本次human_direct作本地融合，不追认可再分发许可。

## 必须执行的操作
1. 保存基线、阅读附件源码与截图，登记本合同。
2. 以附件现成界面为设计参照接入第2–4阶段；操作台贯穿这三阶段，右侧保留完整器材交互，左栏可定位操作。
3. 保证三路线、阶段切换、旧存档、刷新/导出、动画取消、无观测边界和移动布局可用。
4. 执行public工程检查及三路线浏览器专项；用view_image核对参照及最终截图。
5. 完成REPORT、STATE/PROGRESS及工件职责更新。

## 验收标准
- [x] 第2–4阶段采用附件操作台；第1/5/6阶段保持原框架功能。
- [x] 三路线器材/面板匹配，左侧定位、拖放/按钮、定量核对、进度动画、前处理和方法查阅有效。
- [x] 本机持久化/记录导出完整，切换路线/重做无陈旧状态，完成门禁不被操作按钮绕过。
- [x] 桌面与窄屏无横向溢出、遮挡或应用异常；原始观测始终为空。
- [x] 工程验证、来源指纹、保护文件检查通过，三个审核门不变。

## 验证
Browser plugin not available，使用仓库已有Playwright与Chromium；不生成新概念图，用户给定附件为视觉规范。运行 python3 scripts/dev.py check、Node测试及新增专项；按实际结果记录分母。

## 停止条件与报告
发现未知并发改动、必须改科学准入/原件、需新依赖或原件SHA不一致时停止相应动作；失败如实报告。生成 docs/reports/REPORT-064-v53-interactive-bench.md 并闭环，不自动启动下一TASK。

## 收尾并行范围

最终保护审计识别到另一个human_direct TASK-065评分改造，明确以保留本TASK为基线，正在改动学习/评价与部分共享文件。本TASK保留这些变更，不撤回、不归功、不替它验收；本报告记录各项检查实际完成时的结果，最终合并工作树由TASK-065另行回归。
