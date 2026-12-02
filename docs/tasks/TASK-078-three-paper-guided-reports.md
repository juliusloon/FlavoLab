# TASK-078：三篇文献逐篇探索与实验报告

## 合同元数据
- 任务ID：TASK-078；状态：Completed（工程验收，科学/教师/发布门另立）。
- 基线：main，85b9b68e9dcd15ce123b83877756930e6a299c4f；保留全部既有未提交成果。
- 授权来源：human_direct，2026-10-29，用户要求总报告保留双栏及骨架，三篇文献各走一遍预习、计划、实际操作和分析，文献页通过导师引导与原文审查逐步解锁报告，完成三篇后比较和总结。
- 人工负责人：项目所有者；执行者：Cano；关联ADR：0015、0016；本任务不改变科学、教师审定与发布门。

## 目标与背景
当前笔记本有五个页签，但报告要求学生逐节填写，切换路线会清除操作，且现行只要求完整操作一条路线。此次使用已登记的三篇文献和现有操作/分析能力，建立来源明确、逐篇保存的三次实验过程。用户末尾提到“四篇”与其余多处“三篇”不一致，按目前实际登记和反复明确的三篇实施。

## 修改预算与职责
| 职责 | 允许文件 | 拟改动 |
| --- | --- | --- |
| 报告及阅读工作区 | frontend/student/experiment-notebook.js、experiment-notebook.css、paper-notebook.js、paper-notebook.css、views/inquiry.js、styles.css | 总报告骨架、三篇条目及解锁状态；各文献右栏保留可折叠介绍，增加分段阅读、摘录、导师指导与当前实验入口；三篇介绍及对照入口。 |
| 导入预览 | frontend/student/assets/intro/blank-report-first-page.png、scripts/export_public_repository.py | 从当前全新空白报告重新截取原创预览并更新同一路径精确SHA，避免第三幕继续展示旧报告；不改变任何第三方图文。 |
| 生命周期、编排及存档 | frontend/student/lab-state.js、notebook-state.js、app.js、navigation.js、views/literature-analysis.js、views/pages.js | 三路线的独立草稿、计划、操作、分析和显式切换；保留旧档；导师请求绑定原文、来源及修订；三次完成后允许比较与终稿。 |
| 评分边界 | frontend/student/scoring.js、views/scoring.js、tests/test_literature_analysis.mjs | 新三篇流程不套用旧单路线分数；明确待量规审核，旧版评分与历史测试保持原语义。 |
| 导师核对 | scripts/serve_lab.py、现有内容配置 | 复用既有导师服务；只接受登记PDF可核验的学生摘录，分节判断，失败/超时/无法校验明确保留草稿，不生成真实观测或未有依据的结果。 |
| 验证 | tests/test_notebook_state.mjs、tests/test_notebook_modal_browser.mjs、tests/test_notebook_browser.mjs、tests/test_submission_browser.mjs、tests/test_intro_journey_browser.mjs、tests/test_navigation_chrome_browser.mjs、tests/test_lab_server.py、tests/test_governance.py、tests/test_three_paper_journey.mjs、tests/test_three_paper_journey_browser.mjs | 旧档、三路线切换及恢复、阅读摘录正负例、导师请求失效、导出和桌面/窄屏交互；旧报告守卫显式构造历史状态，ADR序列守卫纳入0016。 |
| 闭环 | ARCHITECTURE.md、STATE.md、PROGRESS.md、frontend/student/README.md、docs/adr/0016-three-paper-reading-journey.md、docs/adr/README.md、docs/tasks/README.md、docs/reports/README.md、本合同及同号REPORT | 登记长期流程决定、唯一工件职责及真实结果。 |

## 禁区与非目标
不修改原始PDF或其SHA、许可登记、私有数据与模型配置；不创建或声称真实观测、预测产率或教师审定；不将文献结果当作本次观测；不声称AI初审等于人审。不提交、推送、部署或自动启动下一任务。旧文献笔记及历史实验保持可读取，不静默重写历史评价。

## 必须执行的操作
1. 在创建新运行或测试工件前登记唯一职责；确认当前三篇来源、路线、导师和操作台边界。
2. 实现报告骨架及文献页分节引导，通过原文核查与导师的有效判断后解锁对应来源的报告内容；保留非AI可执行的失败提示。
3. 在现有状态上保存三条路线各自的计划、实际操作及分析，支持刷新和有意切换，不将未执行计划当作完成；按照实际操作和证据要求锁定综合结论。
4. 验证源码、原件、导师正负例、保存与恢复、三次流程和桌面/手机页面；确认后仅重启现有本项目8766服务以加载导师接口，不更改绑定、权限或公开发布范围；记录未能验证的内容与实际分母。
5. 更新同号报告和状态，明示三状态门与未完成部分。

## 验收标准与验证
- [x] 初次只有预写目的、章节骨架、阅读提示；提供三篇介绍、横向比较和任意首篇选择。
- [x] 三篇文献页分别有原理、方案和结果的阅读任务；原文摘录与有效导师审查结果同源绑定，解锁内容回填总报告，失败不解锁。
- [x] 三条路线按各自状态走预习、计划、实际器材界面演练和文献分析，切换、刷新、恢复及导出不丢记录；未全部完成时不可假称完成或开放最终结论。
- [x] 三篇完成后可比较已登记的文献结果与边界并形成候选结论；未有本组测量时不伪造测量。
- [x] `npm test`、现有相关浏览器/服务端测试及专项正负例实际运行；既有失败和三状态门见同号REPORT。

## 停止条件
来源SHA冲突、文献不能核验或结果缺证据时仅停止相关解锁/数值并提示；不推断事实。服务不可用不伪装为导师通过。若所需机制会破坏旧档或超出现有来源、权限和器材能力，保留已有成果并如实报告未完成项。

## 报告要求
生成 `docs/reports/REPORT-078-three-paper-guided-reports.md`，逐项记录实际改动、正负例与三路线/视口覆盖、失败及偏差，更新STATE/PROGRESS，不自动启动下一TASK。
