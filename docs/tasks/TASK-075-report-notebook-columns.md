# TASK-075：报告正文与工具双栏

## 合同元数据
- 任务ID：TASK-075；状态：Completed。
- 基线：main，85b9b68e9dcd15ce123b83877756930e6a299c4f；保留此前所有未提交成果。
- 授权来源：human_direct，2026-10-29，用户明确要求报告页与PDF文献页一样：报告在左栏，目录、导出按钮、实验设置等非报告内容在右栏。
- 人工负责人：项目所有者；执行者：Cano；关联ADR：0015，报告状态合同不变。

## 目标与背景
TASK-074已实现正式实验报告及学生留白，但工具位于正文上下。沿用笔记本PDF页的栏宽比例和响应式分栏，使左栏专注正文，右栏集中目录及全部非报告操作，两栏独立滚动。窄屏沿用文献页的上方阅读区、下方工具区。

## 修改预算与职责
| 职责 | 允许文件 | 拟改动 |
| --- | --- | --- |
| 报告双栏呈现 | frontend/student/experiment-notebook.js、experiment-notebook.css | 左正文、右目录/导出/设置/确认/评价/过程记录，移动数据分析入口，沿用原打印与Markdown正文 |
| 笔记本容器 | frontend/student/paper-notebook.js、paper-notebook.css | 复用文献页分栏规则，保留报告两栏滚动位置及模态生命周期；不改变三篇PDF阅读内容 |
| 目录定位 | frontend/student/app.js | 复用既有锚点事件，定位并聚焦左栏章节，保留填写/保存/确认通路 |
| 既有工程守卫 | tests/test_notebook_modal_browser.mjs、test_submission_browser.mjs、test_notebook_browser.mjs | 验证栏位归属、与PDF栏宽一致、两栏独立滚动/切页保持、目录键盘导航、窄屏、导出打印及异步评价；完整流程首次运行发现旧last()定位因左右DOM顺序改变落到隐藏的自拟条件输入，编辑前补入该测试的一行可见字段定位适配 |
| 规范与闭环 | ARCHITECTURE.md、STATE.md、PROGRESS.md、frontend/student/README.md、docs/design/interface-system.md、docs/tasks/README.md、docs/reports/README.md、本TASK及同号REPORT | 现行职责、双栏操作与真实验收事实 |

## 禁区与非目标
不改报告科学内容、状态结构、评分、器材、来源/原件/数据、后端、模型或服务配置；不新增依赖、不提交/push、不发布。原有正文、留白和学生记录不重置，三审核门不晋级。不自动启动后续TASK。

## 必须执行的操作
1. 保存工作树SHA基线，核对PDF页真实布局。
2. 调整报告页DOM归属和CSS，补回目录，保证输入、设置和提交继续沿用原数据。
3. 维护两栏阅读位置；核验目录跳转、原文切换、保存、正式打印/导出及评价刷新。
4. 更新TASK/REPORT、STATE/PROGRESS与职责说明。

## 验收标准与验证
- [x] 桌面报告与PDF页使用相同左右栏比例；左栏无目录、设置、导出、进度/评价或动作按钮。
- [x] 目录在右栏，可通过鼠标/键盘定位左栏各节；仅滚动正文不带动工具，滚动工具不带动正文。
- [x] 切换五页/关闭重开/界面刷新保留两栏当前位置；填写内容刷新后恢复。
- [x] 1536×960、1280×720、较窄双栏与390×844视口内容可达、无横向溢出；窄屏上下排列符合文献页策略。
- [x] 既有模态、提交浏览器套件和npm test、Python治理通过；复用现有完整流程做一次R1确认到终稿回归，不重测无关科学能力。
- [x] 打印/导出仅包含原报告正文，非报告工具不混入；范围外SHA与实际服务资产核对。

Browser plugin not available；继续按已读取的frontend-testing-debugging技能使用现有Playwright、已安装Node22/Chromium和8766服务，隔离浏览器，受控AI只核验工程交互。临时截图/脚本放`/tmp/flavoglycolab-task-075/`。

## 停止条件
必须改变科学/评分/学生数据合同、原件、后台或任务外模块时停止越界操作并报告；不靠修改这些规则使界面测试通过。

## 报告要求
生成docs/reports/REPORT-075-report-notebook-columns.md，记录真实差异、验收分母、失败/偏差、未测边界及三个状态门；不自动启动下一TASK。
