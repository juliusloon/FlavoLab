# REPORT-116 文献问答笔记

对应 [TASK-116](../tasks/TASK-116-literature-question-notes.md)。2026-11-20，授权 human_direct，完成。结果提交 pending。

`portal/src/services/notebookGuides.js` 为五篇已上线论文各登记两道开放题、中文读法、英文关键词及原文定位。`CourseNotebookDialog.vue` 替换原选项与检测解读框为按题书写的自动保存笔记，沿用原阅读器。课前可作答。转入本轮报告时按题保存快照，支持更新该条引用，原论文报告引用和历史笔记仍可读取。`TeacherReport.vue` 将题目、学生原答和定位排版到文献部分，复用教师阅览打印。AI 调用沿用现有服务，按题携带上下文，服务失败时保留自查提示。

Vite 隔离构建通过。隔离和 8766 Edge 均验证五篇 PDF、10 个实际定位、独立回答框、刷新恢复、旧数据、同路线两轮引用隔离、教师阅览和导出 PDF、390px 宽度及 AI 响应失败。打印文字回检确认引用原答、来源与旧引用，未引用的题未进入报告。真实 3D 实验台开关记录本后同一 iframe 持续。`npm test` 为 176/179，通过数与 TASK-111 / TASK-113 基线一致，失败的三项为历史独立案例与数据页断言。评分规则、来源原件与科学审核未变。

部署入口 SHA-256 `6e5381f0b321b16950ba8138870583f65f856f030abc0b1305662e0f064bf99b`，备份 `temp/task-116/before`。
