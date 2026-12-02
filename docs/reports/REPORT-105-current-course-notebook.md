# REPORT-105 现行课程实验记录本

## 对应任务

- [TASK-105](../tasks/TASK-105-current-course-notebook.md)，Completed，授权来源 human_direct。
- 基线为活动门户源文件及构建清单，部署目标后来由所有者从 8769 切换至 8766。结果提交 pending。

## 改动文件与职责

| 文件 | 实际改动 |
| --- | --- |
| `portal/src/components/course/CourseNotebookDialog.vue` | 复用原记录本版式，显示现行方案、样品、操作日志、检测来源、比较结论和文献页。 |
| `portal/src/services/courseNotebook.js` | 关联任务、实验和比较记录，读写当前笔记，读取并导出历史存档。 |
| `portal/src/notebook/NotebookTabs.vue`、`PaperReader.vue` | 供现行记录本复用标签导航和内嵌 PDF 阅读器。 |
| `portal/src/pages/CoursePage.vue`、`IntroPage.vue`、`portal/src/App.vue`、`portal/src/stores/dock.js` | 挂载现行记录本，处理开关、旧路由和档案下载。 |
| `portal/src/components/course/CourseLiterature.vue`、`portal/src/components/intro/IntroRail.vue`、`portal/src/components/shell/SettingsDialog.vue`、`portal/src/lab/engine.js`、`pageHost.js` | 收拢学生入口，避免返回旧三篇实验流程。 |
| `portal/legacy/student/index.html`、`case.html`、`data.html`、`components.html`、`course-entry.js` | 兼容地址引导至现行任务、当前记录本或文献页。 |
| `portal/dist/` | 更新门户构建，运行备份保存在 `temp/task-105/before` 和 `temp/task-105/before-legacy-entries`。 |

## 验证

| 检查 | 结果 |
| --- | --- |
| 隔离 Vite 生产构建 | 通过。 |
| 8766 桌面比较 | 隔离测试记录显示两条路线、操作日志、已选证据、结论和来源。通过阅读 PDF、刷新恢复、报告导出及打印内容检查。 |
| 8766 手机和 3D | 390 × 820 视口检查记录本、方案及目录。实际 3D 台打开和关闭记录本后，原 iframe 和试验地址保持。 |
| 8766 旧链接 | 7 个历史 hash、`/lab/` 和 6 个旧 HTML 地址均转至现行界面。 |
| 8766 历史存档 | 同源测试旧笔记可只读查看，旧档导出逐字节一致，写入新笔记后原存档保持。 |

## 偏差与遗留问题

- 8769 与 8766 属于不同浏览器来源，本任务未从原端口迁移个人浏览器存档。上述存档验证使用同源隔离样本。
- 部分旧回归断言要求独立案例和数据页仍渲染旧界面，与已生效的兼容跳转冲突。本次通过在线导航检查验证现行行为。
- 跨路线分析检查使用测试数据，3D 验收范围为启动及记录本开关，未执行完整实验路线。

## 数据、许可与审核门

本次未更改 research_evaluation、teaching_case_review 或 public_teaching_release 的认定。验收证据为工程检查。
