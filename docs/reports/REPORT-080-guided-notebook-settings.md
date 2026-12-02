# REPORT-080：预习引导、笔记本与设置优化

## 对应任务
- [TASK-080](../tasks/TASK-080-guided-notebook-settings.md)，Completed；human_direct，2026-11-10。
- 基线 main / 85b9b68；保留已有未提交工作，结果提交 pending，未 push/部署。

## 实际改动
- `app.js` / `styles.css`：预习阶段四步清单、Pei 2019 具体操作示例，说明审查、条件核对、可演练组和后续三篇流程；继续调用既有入口和门槛。
- `experiment-notebook.js` / `.css`：报告正文与工具之间去竖线；目录、文献探索独立卡片；导出与打印位于目录卡顶部；移除过程记录展示，既有数据保存在实验记录与存档中。旧版报告同样将导出/打印置于目录内。
- `paper-notebook.js` / `.css`、`views/inquiry.js`：对照并入原独立论文对照的六阶段切换、原有并排内容和结论分析，保留旧地址；卡片化矩阵。三篇简介解读默认收起，展开后分为简介、阅读重点、研究结果和方法卡，笔记独立卡并继续保存；调整解释语气，数值仍标为原文结果。Zhang DMSO 两种表述、Niu 柱长两种表述保留。历史原始审计和来源登记不改。
- `components.js` / `.css`：设置分组为显示与体验、开发与预览、更多工具、资料与审定状态；减少动态效果与开发模式使用一致开关，论文对照入口迁入笔记本，原 `#/papers` 地址兼容。
- 专项浏览器测试 `tests/test_guided_notebook_settings_browser.mjs`；调整 `test_navigation.mjs`、`test_pages_browser.mjs`、`test_three_paper_journey_browser.mjs`、`test_submission_browser.mjs` 的现行布局/流程断言，保留历史批注存储验证。`STATE`、`PROGRESS`、职责登记及任务索引同步。

## 验证
- 实际 `http://127.0.0.1:8766/`，Playwright / Chromium；本会话 Browser 插件不可用。1536×960、390×844：TASK-080 专项 55/55，0 应用错误；涵盖四步、示例、目录卡、六阶段对照、分析、三篇折叠与笔记持久化、设置开关和无横向溢出。截图 `/tmp/flavoglycolab-task-080/specific-final/`。
- 三篇完整流程 `test_three_paper_journey_browser.mjs` 78/78，桌面与手机，包括三篇的实际器材动作、结果分析、保存、终稿和导出；导师审查接口使用受控模拟，不能代表真实模型审查质量。该项运行于方法卡补充之前，补充后专项再次通过。
- 历史报告及多视口 `test_notebook_modal_browser.mjs` 131/131；提交/旧批注 `test_submission_browser.mjs` 19/19；开发模式 `test_developer_mode_browser.mjs` 27/27；跨页 `test_pages_browser.mjs` 578/578，0 应用错误、0 外部请求、4 条 WebGL 性能警告。相应截图/结果保存在 `/tmp/flavoglycolab-task-080/`。
- 仓库根目录 `npm test` 175/175。最初误在 `frontend/student` 执行 `npm test` 报缺少脚本，已在根目录重跑通过。初次跨页测试停在其旧七节报告断言，已调整为现行三篇报告并全量通过；初次三篇测试因默认折叠后标题不可见而失败，改用检查 DOM 标题和折叠状态，之后完整通过。
- 开发期间提前运行治理测试 8/9，原因是当时本报告尚未建立；完成配对后复测 9/9。

## 偏差与边界
没有更改来源原件、数据、实验/评分门槛、学习或报告存储结构。历史批注与操作数据仍在保存记录中，本次不在报告侧栏呈现。浏览器只覆盖 Chromium，移动端为模拟视口，未完成真实移动设备、其他浏览器或真实 AI 模型质量验证；开发模式仍按 TASK-079 部分实现。未重启服务，既有本机服务用于检查，不代表部署或公众验收。

research_evaluation：仅工程检查，未新增独立化学实验验证；teaching_case_review：案例待教师审核；public_teaching_release：未启动独立发布验收。三门均未晋级。
