# TASK-073：右侧面板底边与底部入口顶边留距

## 合同元数据
- 任务ID：TASK-073；状态：Completed。
- 基线：main，85b9b68e9dcd15ce123b83877756930e6a299c4f；保留当前全部未提交与并行工作。
- 授权来源：human_direct，2026-10-28，用户明确纠正“所有的右侧面板底边都应该和导师按钮（以及实验笔记本按钮）的顶边对齐，留有合适边距”。
- 人工负责人：项目所有者；执行者：Cano。
- 修改预算：下列逐路径清单。沿用TASK-072左右并排的两个入口和所有交互。

## 目标与范围

桌面右侧普通任务／导入面板与第2—4阶段器材面板底边均位于导师和实验笔记本按钮的顶边上方，使用现有16px间距；两按钮仍同一行，面板内容及继续按钮不被遮挡，长面板独立滚动。中栏实验场景、侧栏及按钮位置保持原样；窄屏沿用纵向流式布局并确保操作可达。

| 职责 | 允许修改文件 |
| --- | --- |
| 普通右卡布局 | `frontend/student/styles.css` |
| 器材右卡布局 | `frontend/student/bench-workspace.css` |
| 对齐回归 | `tests/test_navigation_chrome_browser.mjs`、`tests/test_notebook_browser.mjs`；必要时补充相同职责的浏览器测试 |
| 规范与闭环 | `ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`、`frontend/student/README.md`、`docs/design/interface-system.md`、`docs/tasks/README.md`、`docs/reports/README.md`、本合同和同号报告 |

## 禁止项与非目标

不改变学习记录、笔记本、科学／评分状态、器材引擎、服务与数据、不新增依赖；不推送、部署或发布，不自动启动后续任务。不得把历史工程通过等同科学、教师或公开发布验收。

## 验收标准

- 宽度>900px时，导入页和三路线器材页中两个按钮顶部一致，右面板底边距离两个按钮顶边均为16px（允许1px误差），与页面长短无关。
- 矮屏与长内容右栏可滚动，继续按钮及输入可达；场景及Logo底边位置不回退；两个按钮仍可打开笔记本及导师。
- 窄屏纵向流式、无横向溢出；320／375／390px时左下控制栏不被并排右下入口覆盖，更多与收起可点击；复用浏览器检查覆盖桌面、矮屏、手机及三路线，并记录每项的分母、失败与已知限制。
- TASK／REPORT配对并更新STATE、PROGRESS及组件规范；独立记录research_evaluation、teaching_case_review和public_teaching_release门。

## 验证与停止条件

Browser plugin not available；使用已安装Playwright和Chromium、现有8766服务及隔离浏览器，受控AI回复只测试工程交互。截图和临时验证文件放 `/tmp`。发现必须变更用户数据、科学内容、后台或并行任务才能完成时停止越界并报告。

## 报告要求

生成 `docs/reports/REPORT-073-panel-above-launchers.md`，记录改动、实际验证、失败与范围外限制；未启动下一任务。
