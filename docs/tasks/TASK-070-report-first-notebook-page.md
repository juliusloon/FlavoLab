# TASK-070：实验报告移入笔记本第一页

## 合同元数据
- 任务ID：TASK-070
- 状态：Completed（位置与入口调整完成；完整工程回归的既有失败见REPORT）
- 基线分支：main；基线提交：85b9b68e9dcd15ce123b83877756930e6a299c4f
- 授权来源：human_direct，2026-10-27用户明确要求“实验报告应该作为实验笔记本 icon 对应里面的新的一页，放在第一个”。
- 人工负责人：项目所有者；执行者：Cano
- 修改预算：下表逐路径清单；既有未提交成果保留，不提交/push。
- 关联ADR：0015（不变更报告状态设计）

## 目标与背景
TASK-069已建立同一份报告生命周期，但把表单放在主页面。按用户纠正，将完整报告放入现有笔记本图标打开的原生dialog，作为文献对照及三篇论文之前的第一个页签。已有报告、阅读笔记、操作和评价不迁移或重置。

## 范围与文件职责
| 职责 | 允许文件 | 拟改动 |
| --- | --- | --- |
| 笔记本容器 | frontend/student/paper-notebook.js、paper-notebook.css | 第一个报告页签、默认图标入口、切页、键盘与局部刷新 |
| 报告投影与编排 | frontend/student/app.js、experiment-notebook.js、experiment-notebook.css、index.html | 单一表单挂载、主页面入口、模态内输入/提交/批注与确认计划衔接 |
| 浏览器守卫 | tests/test_notebook_browser.mjs、test_submission_browser.mjs、test_case_route_browser.mjs、test_pages_browser.mjs；新增tests/test_notebook_modal_browser.mjs | 适配真实入口，验证顺序、草稿、源文阅读、终稿流程及桌面/窄屏 |
| 阻断缺陷与夹具 | frontend/student/scoring.js；tests/test_notebook_state.mjs | 首轮检查发现既有sampleTimes未定义会阻断报告渲染，限纠正为现有sampleTimeValues；终稿视图接入既有inquiryResponse字段与更新接口；确认时尊重现有instrument/research分支，并令execution只保存真实演练，能力说明保留在run.planCapabilityReason。补齐测试夹具所需的器材支持字段和真实文献计算，不修改状态合同。R2原文冲突保守计95分的既有规则保持，浏览器断言按该真实行为核验 |
| 说明与闭环 | ARCHITECTURE.md、STATE.md、PROGRESS.md、frontend/student/README.md、docs/design/interface-system.md、docs/tasks/README.md、docs/reports/README.md、本合同及同号REPORT | 职责登记、事前范围与真实验收事实 |

### 禁止项与非目标
不改科学内容、来源/SHA、原件、数据、评分规则、notebook-state、器材引擎、后端、服务/网络/模型配置；不发布、不提交/push。不新增框架或依赖，不自动开始下一TASK。三个审核门不晋级。

## 必须执行的操作
1. 保存当前文件指纹，登记新测试职责。
2. 新增首个实验报告页签；图标默认打开该页；文献页和阅读笔记保留。
3. 主页面只呈现对应引导；兼容原报告链接；确认计划回到操作台，终稿回同一页。
4. 验证模态内保存/切页/刷新、异步批注与评价、计划到操作台以及完整报告流程。
5. 写REPORT并更新STATE/PROGRESS与索引。

## 验收标准与验证
- [x] 图标打开同一dialog，五页顺序为报告、对照、Pei、Zhang、Niu；原生页签键盘可用。
- [x] 页面仅有一份报告表单；来源切页、关闭重开及刷新不丢报告和阅读笔记。
- [x] 预习确认、文献分析到终稿、批注/评价/人工终评及导出保留。
- [x] Playwright在1536/1280/390视口验证，无应用错误、横向溢出或不可达按钮；Browser plugin not available，使用仓库既有Playwright。
- [x] npm test、受影响模态/页面/提交套件、Python治理通过，369个预算外指纹不变；全量public有1条既有服务端失败，默认全流程有R3满分断言失败，如实记录于REPORT，未改规则或删除失败断言。

## 停止条件
发现必须改状态/科学/评分或受保护资产才能完成时，停止该越界操作并报告。来源冲突不推断解决。

## 报告要求
生成docs/reports/REPORT-070-report-first-notebook-page.md，记录真实结果、失败重试、未测边界与三个审核门；不自动启动下一任务。
