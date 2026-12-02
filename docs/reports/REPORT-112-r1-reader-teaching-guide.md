# REPORT-112 R1 在线阅读器与教学导读

对应 [TASK-112](../tasks/TASK-112-r1-reader-teaching-guide.md)，2026-11-20，授权 human_direct。技术验证和部署完成，结果提交 pending。

`portal/src/assets/papers/R1-teaching-guide.html` 与对应 PDF 为项目原创两页导读，标注「仅供教学使用」并引用出版方定位。`portal/src/services/notebookGuides.js` 登记导读页和原文页的对应关系。`portal/src/components/course/CourseNotebookDialog.vue` 在同源 R1 原文接口返回 401、403 或 404 时切到导读，通过既有 `PaperReader` 跳转。

R1 四页全文依然仅归档，未进入公开构建。R1 PDF 服务端原文接口保持 404。用户确认未获授权，导读水印用于标识自编材料。阅读笔记另提供改版方案，现行表单本次未改。

隔离构建及 8766 浏览器实测通过。实测 R1 两页导读和来回跳页，R2、R3 在线原文。使用浏览器私有模拟响应验证 R1 四页授权路径和原文跳页。检查导读两页渲染和文字提取。线上首轮的测试等待器触发 CSP 限制，改用页面定位后通过，线上安全配置未变。上线入口 `f0723ec1b8e821581687cfae4d1fde2d593a5fde5c9126e0870c75b5309b925a`，备份 `temp/task-112/before`。科研、课程、发布审核状态未提升。
