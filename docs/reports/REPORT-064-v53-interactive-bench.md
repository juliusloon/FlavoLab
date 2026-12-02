# REPORT-064：V5.3 操作台融入第 2–4 阶段

## 对应任务
- TASK：[TASK-064](../tasks/TASK-064-v53-interactive-bench.md)。
- 状态：Completed（操作台范围已验收；随后出现的TASK-065并行评分改动另行验收）。
- 基线：main / 85b9b68；结果提交：pending，未提交/push。
- 授权来源：human_direct，所有者要求融合指定附件操作台、左右栏，并保留现有框架。

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 附件派生的操作台 | frontend/student/bench/ | 三路线引擎、SVG、动画、方法说明及完整器材面板；ES模块与Shadow DOM隔离；来源清单、输入SHA、待审/许可状态只在provenance.json登记 |
| 框架适配 | frontend/student/bench-workspace.js、bench-workspace.css | 阶段2–4、左侧器材步骤、右侧器材/任务/方案页签与原生表单；本机状态和流程门禁衔接 |
| 编排与存档 | frontend/student/app.js、lab-state.js | 挂载/销毁、路线更改清理、刷新恢复、有界字段验证、上游变更重演、快照和两种导出 |
| 原框架显示 | frontend/student/styles.css、views/inquiry.js | 引入局部样式；05–16导航说明改为对应器材操作；不更改原题目、机器评价及教学准入合同 |
| 工程检查 | scripts/dev.py、package.json、tests/test_v53_bench*.mjs、test_inquiry_browser.mjs、test_pages_browser.mjs、test_case_route_browser.mjs、test_submission_browser.mjs | 清点自包含运行资产，新增三路线规则/存档和真实浏览器流程；更新已被替换的旧装配按钮断言 |
| 文档 | TASK/REPORT、ARCHITECTURE、STATE、PROGRESS、任务/报告索引、interface-system、student/README | 工件归属、当前事实及验证限制 |

## 实际操作与观察
- 原ZIP只读提取到/tmp/flavoglycolab-task-064/reference/，未执行附件里的bat或构建命令；附件命令不视作用户指令。
- 用户提供界面是视觉规范，复用SVG和器材面板，保留原站外层导航、主线、笔记本和AI导师。右侧另外接入现有学习与方案表单，切换时场景常驻。
- 操作台状态只存run.benchV53，旧存档缺省为空，不伪造历史操作；重做归档旧快照；换路线清理旧器材状态；上游更改保留历史日志并重启反应和下游。
- 器材过程与学习题独立通行。完成流程只接入实际演练的S01，未执行的计划对照/其他时点不生成完成记录。所有观测为空、定量结果为null。

## 验证
Browser plugin not available；使用已有Node22.23.1、Playwright与缓存Chromium153，不安装。使用public临时服务8785做完整流程，8766做实际静态资产和浏览器专项；未重启常驻服务。

| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| `PATH=已有Node22:$PATH python3 scripts/dev.py check` | Python79：76通过、3显式research跳过；Node126/126。126包含既有92和新增34；public-check.log |
| `node tests/test_v53_bench_browser.mjs`，FRONTEND_URL=8766 | **76/76**：三路线完整过程、200/400μL滑杆、先取液后排液、真实拖拽、键盘、取消/动画中断、重做快照、刷新与两种导出、右栏任务导航、1536/1280/390视口；live-bench/checks.json，无应用错误/CSP违规 |
| `node tests/test_workbench_browser.mjs`，public 8785 | **1596/1596**：24项主线、三路线、分析/反思/记录、开放探究警告及保留的门禁；full/results.json，受控评价不代表真实AI质量 |
| `node tests/test_pages_browser.mjs` | **725/725**，0应用错误；4条既有WebGL驱动警告；pages/results.json |
| `node tests/test_case_route_browser.mjs`，8766 | **298/298**，前四任务、论文笔记本与导师入口；case-route/results.json |
| `node tests/test_submission_browser.mjs`，8766 | **31/31**，评价取消/超时/刷新/陈旧回复、方案酶量及四回合分析；submission/results.json |
| 8766同源静态字节 | 16/16与检查时工作树一致；live-assets.json |
| 来源/保护 | 原附件dist的7/7输入SHA一致；识别并排除TASK-065并行责任后316/316预算外原tracked文件未变；audit-final.json |
| `git diff --check` | 通过，无空白格式错误 |

证据目录为`/tmp/flavoglycolab-task-064/`；没有把截图/ZIP/测试存档复制到运行或公开数据目录。测试分母分开报告，不能相加当作独立科学验证。所有数字对应日志生成时的版本；并行TASK-065的后续共享文件变化未在此追认为已通过。

## 与任务合同的偏差、失败和修复
- 附件没有独立许可声明；本次human_direct授权本地融合，不推断再分发许可，不push或发布。未晋级任何科学/教师状态。
- 初次浏览器发现SVG的两处style属性触发既有CSP；改为SVG展示属性，安全策略未改。
- 初次拖拽后立刻键盘选择被附件的点击抑制阻断；抑制现只作用于click，键盘可立即选择。
- 初次public检查因REPORT尚未建立触发任务配对守卫；最终闭环后重跑。
- 宿主默认Node18及Playwright默认浏览器revision不匹配，改用已装Node22与已缓存Chromium路径。测试夹具曾忘记切换学习阶段，旧断言寻找已替换的装配按钮/隐藏方案页签；更新为真实器材和页签路径。Shadow DOM中的反馈ID改为bench-feedback避免跨根定位歧义。
- 首次完整流程误连带私有导师配置的临时服务，被public断言阻断；改用独立无导师配置的本机测试服务，未改真实配置。

- 完整流程一度在开放探究“放弃修改”断言失败：夹具的addInitScript在子frame重复写入初始存档，触发跨标签保护；改为仅首次初始化后1596项全部通过。
- 动画中断夹具先前在宿主已缓存减少动画设置时修改系统媒体偏好，未真正启动持续动画；改为刷新后再演练，确认切任务不会提交未完成加样。
- 最终核对发现已授权并行TASK-065（评分）。它新增scoring模块并改动learning-state、quest-state、workbench、serve_lab及测试，也继续修改app/lab-state/styles等共享路径；未覆盖、回退或把评分改动归入本任务。最终混合工作树的评分验收由TASK-065负责。

## 视觉核对

参照为附件`界面预览/V5.3_右侧排版与加样进度.png`及`V5.3_滑杆设置定量.png`，不是新生成概念。已使用view_image检查参照和最终`final-desktop.png`、三路线及390窄屏截图；核对了操作台透视/器材位置、蓝灰配色、右栏信息顺序和字体、加样进度/滑杆、容器/时间/样品状态条，以及下一操作提示。参考源码的控件与核心图形保留，左侧外层、右侧学习/方案页签为用户要求的有意融合；无未解决的视觉阻断。

首屏文案对照：保留器材/加样文本，去掉附件独立品牌/路线选择，加入已有阶段名、页签和论文入口；没有增加实验成绩或产量。桌面原生1536×1000、1280×1000及390宽度检查通过。页面滚动访问下方步骤，长器材说明在右栏滚动，窄屏流式排列。

## 数据、许可与审核门
- research_evaluation：附件提供的操作/文献方法候选；没有新增化学验证，方法和数值未独立复核。
- teaching_case_review：22/22 pending_teacher_review，具名教师批准0；附件中的“已核实”是原作者说明，不作为本项目审核记录。
- public_teaching_release：not_started；未发布。附件rights_verified=false；不套用本项目原创许可。

## 已发现但未改的问题与风险
未测试实体手机、Safari/Firefox、真实导师质量、课堂并发及科学有效性。TASK-065仍在并行变更共享代码，本报告不代表其最终合并版本已经验收。R3装液量/接种量和部分前处理参数仍缺少依据；不补数值。现有方案记录与实际器材设置分别保存，差异不推断实验后果。

## 仓库与下一任务
main工作树包含本TASK与另行授权的TASK-065改动；未提交/push，CI未运行。未自动实施后续任务。
