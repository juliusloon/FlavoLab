# REPORT-110 现行实验记录本审阅版

对应 [TASK-110](../tasks/TASK-110-course-notebook-review.md)。2026-11-20，授权 human_direct，状态 Completed（审阅版范围）。结果提交 pending。

## 实际改动

- `portal/src/components/course/CourseNotebookDialog.vue` 加入五篇笔记、按实验编号保存的报告、按已有证据生成的题目、评分明细和离线教师评阅。
- `portal/src/services/courseNotebook.js` 提供题目条件、4 个可核验基础评分项、旧笔记兼容、版本化提交，以及浏览器 PDF 保存。AI 提示使用现有 `/api/tutor`，错误时显示本地自查提示。
- `portal/src/notebook/NotebookTabs.vue` 增加可见的标签短名，`PaperReader.vue` 和 `portal/legacy/student/paper-pdf-reader.js` 复用阅读器处理两篇化学文献的本机 PDF，原有课程文献继续走原接口。未新增公开 PDF 原件。
- `portal/src/pages/CoursePage.vue` 与 `portal/src/stores/dock.js` 从现行实验记录打开指定轮次的草稿，复用 3D 方案和续做路由。
- 使用源文件和入口哈希确认活动基线，构建后原子切换门户，备份 `temp/task-110/before`。8766 活动入口 SHA-256 为 `ae59686a28b4de9c76578397425fb6ad9b260b3323edb988208f6b92e248abd1`。

## 验证与范围

- 隔离生产构建通过。隔离页面首轮浏览器检查遭遇本地网络地址空间策略，模拟构建时使用专用浏览器参数后通过。8766 实际服务复测使用默认浏览器安全配置。
- 8766 隔离测试记录覆盖两轮同路线报告分开保存、刷新恢复、没有检测的草稿省略结果章节、有结构证据时显示对应题、过滤缺失值、评分明细、两篇化学 PDF 加载并刷新恢复、R3 原在线 PDF、AI 无响应的自查提示、提交包及教师评分评语导出和 390px 移动端。使用提供的两份 PDF 和模拟结果；未生成真实实验数据。
- 8766 实际 R3 3D 台启动，开关报告后同一 iframe 与地址保持，并保存实验草稿。未重跑完整反应。
- `npm test` 共 179 项，176 通过。3 项失败为已有的独立旧案例页、旧数据页及入口断言，与 TASK-109 基线一致。
- 基础评分只覆盖当前可自动核验项。教师导出的评阅结果按适用项目显示，尚未将 28 步全量映射为自动评分。教师评阅通过文件交接，当前浏览器保存评语，未启用在线教师权限和跨设备同步。站点退役与 8769 浏览器档案迁移未执行。
- `research_evaluation`、`teaching_case_review`、`public_teaching_release` 的状态未提升。
