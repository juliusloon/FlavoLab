# REPORT-111 在线文献引导与教师阅览

对应 [TASK-111](../tasks/TASK-111-guided-notebook-teacher-view.md)。2026-11-20，授权 human_direct。审阅版已部署，R1 匿名全文权限待核实。结果提交 pending。

## 实际改动

- 两篇 PDF 原件按用户给定文件名保存于 `data/raw/literature/`，与 Pei、Zhang、Niu 原文同目录。附档 SHA-256 分别为 `6ca7cb330c20f24f4d19d5202a019c7e38b91bef4ef4d90d2f1da161ec76fe16` 和 `d12f7c93d9d076139b8724c28bac3ca310fd1344b5f464ac032a96b293fce574`，本机与服务器一致。
- `portal/src/assets/papers/` 的 R2 分发资产由核验原件原样复制，附出版方开放许可与 DOI 版本关系。R1 学生页显示原创阅读导读和出版方入口。全文接入预留现有同源 `/api/paper/Bouktaib2002`，服务器原件未加入匿名资源。
- `portal/src/components/course/CourseNotebookDialog.vue`、`portal/src/services/notebookGuides.js` 与 `portal/src/services/courseNotebook.js` 以实验前选择、页码定位和实验后证据引导替代原空白大框。保存分轮，旧笔记可展开阅读。按实际结果显示证据题，并允许引入本轮报告。
- `portal/src/notebook/PaperReader.vue` 与 `portal/legacy/student/paper-pdf-reader.js` 复用原阅读器，支持在线资源和页码跳转。
- `portal/src/components/course/TeacherReport.vue` 生成最后一页的教师阅览、分页打印，包括基础评分依据、正文、检测、比较、操作附录与评语栏。源与入口并发校验后发布，备份 `temp/task-111/before`，线上入口 SHA-256 `85ff76ab54188f69650bd4c2e071d01479c03426eab6cc116609f5271209bc76`。

## 验证与边界

- 隔离生产构建及 8766 Edge 在线复测通过。覆盖 R2 全文七页与页码跳转、R1 导读回退、R3 在线原文、实验前后显示、证据绑定、旧笔记、教师页顺序、姓名刷新恢复和 390 px 移动布局。用测试记录验证报告，无真实新增测量。
- 用本机提供的 R1 四页原件在隔离浏览器模拟授权响应，验证同一阅读器和页码跳转。此项未增加服务器公开读取权限。
- 教师阅览生成了可读 A4 预览，检查评分、检测解释和反馈栏，线上打印路径通过。真实 3D 台开关记录本保留同一 iframe 和草稿。
- `npm test` 176/179，三项已知旧案例页与数据页断言和 TASK-109 基线一致。教师账号、后台提交、科学数据或 8769 部署不在本轮内。未提升课程、研究或公开发布审核状态。
