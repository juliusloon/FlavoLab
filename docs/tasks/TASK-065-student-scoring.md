# TASK-065：学生实验百分制评分

## 合同元数据
- 任务ID：TASK-065；状态：Completed。
- 基线分支/提交：main / 85b9b68；保留启动时TASK-064操作台未提交改动。
- 授权来源：human_direct（2026-10-26），所有者要求设计100分制、选择与操作正确得分错误零分、AI按大意判断填空并区分部分分，列出规范并落实虚拟实验；随后指示continue。
- 人工负责人：项目所有者；执行者：Cano。
- 修改预算：frontend/student/{scoring.js,views/scoring.js,views/inquiry.js,views/workbench.js,app.js,lab-state.js,learning-state.js,quest-state.js,styles.css,README.md}；scripts/{serve_lab.py,dev.py}；tests/{test_scoring.mjs,test_scoring_browser.mjs,test_lab_server.py,test_quest_state.mjs,test_governance.py}；package.json；docs/design/student-scoring.md；docs/adr/{0013-formative-scoring.md,README.md}；ARCHITECTURE.md、STATE.md、PROGRESS.md、docs/tasks/README.md、docs/reports/README.md、本TASK和REPORT。
- 临时验证/快照：/tmp/flavoglycolab-task-065/；不新增依赖。
- 关联ADR：ADR0013记录形成性评分策略；沿用ADR0010的通行词非正式评分边界。

## 目标
把100分形成性评分接入现有24项主线及三路线操作台，明示分值、语义评价、部分分、待评分、保存/导出及重做规则。工程实施授权不等于教师量规审定；三个审核门不晋级。

## 背景与范围
当前12项选择题、24项文字依据/简答、三路线操作台已有独立状态。选择20分、文字40分、操作40分；导入练习和重复点击不额外加分。scoring.js唯一维护活动分值与计算，文档是可读规范，UI及导出由同一计算派生。服务端既有preset继续唯一维护语义要点。保留所有既有改动；不修改TASK-064引擎/科学数值、原件、私有配置、教师审定或来源登记。

## 必须执行
1. 保存基线，登记分值规范和工件归属。
2. 复用AI评价，明确同义表达满分、要点不足部分分、矛盾需反馈；AI不可用待评分，不伪造分数；重复要点不累加。
3. 接入每题、总览/明细和JSON/Markdown导出。现有步骤完成与成绩分别计算；通行词不计分。
4. 操作按已通过流程规则的状态计分，错误不加分，纠正后可得分，三路线最高均40分。新实验/重做/上游变化按现有失效边界重算，不堆叠。
5. 运行public工程、评分单元/API/浏览器回归；确认后按既有运维入口重启本项目8766服务以加载评分协议，不改配置或其他服务。
6. 完成REPORT及STATE/PROGRESS更新。

## 验收标准
- [x] 选择20＋文字40＋操作40＝100，分项无重复、三路线同上限。
- [x] 正误、语义满分/部分分、失败待评、重复提交、陈旧响应、通行词、刷新、导出、失效可验证。
- [x] 桌面与窄屏评分入口/明细可用，无新增应用错误；现有流程通过回归。
- [x] 原件/科学来源/审核状态无修改；当前仅本地形成性评分，未冒充正式教师成绩。

## 验证
python3 scripts/dev.py check；npm test；node tests/test_scoring_browser.mjs；既有相关浏览器检查。Browser plugin not available，使用已有Playwright/Chromium。实测分母写REPORT，不提前声称通过。

## 停止条件
发现本次未识别的并发覆盖、原始来源SHA变化、需要额外依赖/修改科学准入、需要正式教师签收时停止相应动作并报告；保留可继续的工程工作。

## 报告要求
生成docs/reports/REPORT-065-student-scoring.md，写真实结果、失败、限制、Git状态；更新STATE/PROGRESS，不自动启动后续TASK。
