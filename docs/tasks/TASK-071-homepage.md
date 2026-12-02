# TASK-071：虚拟实验首页

## 合同元数据
- 任务ID：TASK-071
- 状态：Completed（首页及入口验证完成；既有服务端测试限制见报告）
- 基线分支：main；基线提交：85b9b68e9dcd15ce123b83877756930e6a299c4f；既有未提交工作保留。
- 授权来源：human_direct，2026-10-28，用户要求生成与实验界面风格一致的首页，介绍六模块、实验报告及特色；开始新实验优先，继续实验其次，设置等靠后；首页去除四角悬浮按钮。
- 人工负责人：项目所有者；执行者：Cano。
- 关联ADR：沿用现有导航与实验笔记本决定，不更改状态模型。

## 目标与范围

在现有总览地址实现完整首页，提供开始、继续、六阶段介绍、实验报告与平台特色、记录和设置入口。开始新实验复用既有明确确认，继续实验复用既有续接及门禁；隐藏首页悬浮入口，不影响其他页面。信息只描述当前原型已实现的内容和待审边界。

| 职责 | 允许修改文件 |
| --- | --- |
| 首页投影、布局和入口编排 | `frontend/student/views/pages.js`、`frontend/student/homepage.css`、`frontend/student/index.html`、`frontend/student/app.js` |
| 运行资产检查 | `scripts/dev.py` |
| 浏览器及导航检查 | `tests/test_homepage_browser.mjs`、`tests/test_pages_browser.mjs`、`tests/test_navigation.mjs`、`package.json` |
| 工件责任与闭环 | `ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`、`frontend/student/README.md`、`docs/design/interface-system.md`、`docs/design/current-experiment-user-journey.md`（仅注明快照已被本次首页调整更新）、`docs/tasks/README.md`、`docs/reports/README.md`、本合同和同号报告 |

允许为视觉验证在 `/tmp` 保存截图，沿用既有本地实验台图片及共享设计变量；概念图只作本地参考，不作为新的科学图像或运行依赖。

## 禁止项与非目标

不修改实验流程、科学内容、评分、持久化结构、数据和原件、服务/模型配置；不发布、不提交或推送；不引入外部依赖，不自动开展下一任务。三个科学／教学／发布门不晋级。

## 验收标准

- 首页明确展示平台特色、六阶段与贯穿的实验报告；“开始新实验”位于“继续实验”之前，设置和记录靠后。
- 新实验确认的取消、确认和历史保留可用；继续恢复原进度；首页可打开现有设置与记录。
- 首页无左下站点控件和右下笔记本／导师悬浮按钮，离开首页后仍可用；锁定阶段不能绕过门禁。
- 桌面、窄屏无横向溢出，键盘可访问，控制台无新增错误；复用页面及笔记本浏览器回归和现有状态检查。
- 验证完成后报告实际结果、既有失败和范围外指纹；STATE 保存当前事实，PROGRESS 仅记录里程碑。

## 停止条件

若必须更改科学真实性、评分、数据或实验过程语义才能完成，则停止越界操作并报告；不能将概念图内容当作科学事实。

## 报告要求

生成 `docs/reports/REPORT-071-homepage.md`，登记修改、结果、验证分母、未完成事项与三状态门；不自动启动下一 TASK。
