# REPORT-079：开发模式

## 对应任务
- [TASK-079](../tasks/TASK-079-developer-mode.md)：Partial；human_direct，2026-11-10。
- 基线 main / 85b9b68；结果提交 pending，未 push。

## 实际改动
- `frontend/student/components.js`、`components.css`：实验工作区设置添加开关，明确仅开放阶段预览及不保存。
- `frontend/student/app.js`：开启后复制当前实验至内存、开放阶段导航及器材阶段继续按钮；预览无路线时选用R1，关闭恢复原状态与续接位置。预览禁止提交、打印及导出实验记录；刷新退出预览。切换时中止在途请求。未改变来源或科学数据。
- `frontend/student/navigation.js`、`views/pages.js`、`views/workbench.js`：在显式开发预览参数下开放有效阶段地址、首页链接和侧栏，默认正常规则不变。
- `tests/test_navigation.mjs`、`tests/test_developer_mode_browser.mjs`：正常/开发导航和桌面/手机隔离专项；ARCHITECTURE、STATE、PROGRESS、索引、README和合同记录职责及部分状态。

## 验证
| 检查 | 结果 |
| --- | --- |
| `npm test` | 175/175通过，包括导航正负例。 |
| `CHROMIUM_EXECUTABLE=/home/ljx/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell node tests/test_developer_mode_browser.mjs` | 本机127.0.0.1:8799，1536×960、390×844，27/27检查通过、0页面/控制台错误；包括直接阶段、继续、真实记录不变、关闭/刷新复原和视口溢出。 |
| `FRONTEND_URL=http://127.0.0.1:8799/ CHROMIUM_EXECUTABLE=... node tests/test_homepage_browser.mjs` | 未完成：在旧的`[data-nb="sections.purpose"]`输入定位超时；当前三篇流程报告不再提供该旧输入。此前首页、设置、新实验和引导部分已执行，不计为整套通过。 |

Browser插件不可用，使用项目现有Playwright与本机已安装Chromium；首次默认执行因浏览器1248未安装失败，改用本地1243后通过，未下载安装。

## 偏差与未完成
用户要求全部步骤阈值自动通过；本次只开放阶段浏览和器材阶段继续，不覆盖文献摘录审核、计划必填及校验、器材内部动作、分析、最终报告提交等门槛。开发预览不保存，因此不适用于需要持久保存跨步骤开发测试的场景；跨标签并发、在途请求切换和真实导师模型未专项验证。完整实现需设计带明确开发覆盖标记的流程与临时数据模型，避免把绕过写成真实完成、来源审查或观测。本次不将Partial记为全部验收通过。

## 数据、许可与审核门
research_evaluation、teaching_case_review、public_teaching_release均未晋级；无原件、授权、科学数据或模型权重更改。原工作区存在大量既有未提交改动，予以保留；CI未运行。
