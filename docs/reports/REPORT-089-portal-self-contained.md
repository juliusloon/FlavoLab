# REPORT-089：将学生端依赖迁入 portal

## 对应任务
- [TASK-089](../tasks/TASK-089-portal-self-contained.md)：Completed；human_direct，2026-11-16。
- 基线：codex/vue-integration，无 HEAD；结果提交 pending。

## 实际改动
- `frontend/student/` → `portal/legacy/student/`：整体移动 86 个文件，迁移后 SHA-256 与原文件逐项一致。原文及来源记录保留，`frontend/teacher/` 保留。
- `portal/vite.config.js`、Vue 代码：指向新目录；测试用 harness 改用项目相对 URL。Vue 仍复用原有状态、交互和样式，并非全部重写。
- `scripts/serve_lab.py`、开发检查、导出、交接和安装脚本，以及引用路径的 Node/Python 测试：更新学生端路径。旧 `/lab/` 的页面、资源及 API 继续同源提供；新旧首页按 TASK-088 有意不同。
- README、架构、状态和进度记录当前责任。迁移后重启原有 8769 内网及 8789 本机临时服务，以加载新的服务器路径。

## 验证
| 检查 | 结果 |
| --- | --- |
| 迁移前后 SHA-256 | 86/86 文件一致；原来源字节未改 |
| `cd portal && npm run build` | 成功，121 模块 |
| `npm test` | 177/177 通过 |
| TASK-085 与 TASK-086 全套 Playwright：`FRONTEND_URL=http://127.0.0.1:18889/ node tests/test_task085_parity.mjs` 及 `test_task086_{components,analysis,bench,intro,notebook,papers,routeselect,stage,task}.mjs` | 197/197 检查通过，页面错误 0；覆盖记录、论文、引导、路线、任务、阶段、器材、笔记本和分析等视图及旧版对照 |
| Playwright 首页与数据冒烟 | 1440×900、390×844：五路径、标题、无错误遮罩、开始实验确认/取消、数据 JSON 及两入口数据字节一致；console/pageerror 0；截图存 `/tmp/flavo-task089/` |
| `python3 scripts/build_literature_analysis.py --check` | 通过：3 PDF、88 证据条目、41 DQ 记录；未请求私有 SI |
| `python3 scripts/dev.py doctor` | public 检查通过：22 案例、3 来源；模型未配置 |
| `python3 -m unittest discover -s tests -p 'test_*.py'` | 99 项：94 通过、2 失败、3 项 research 显式跳过。失败为已有 Git 索引治理断言（仓库无 HEAD 且文件未跟踪）和文献百分数输出守卫；迁移期间报告未创建时还曾出现 TASK/REPORT 配对失败，补齐后复测已消除。 |
| 内网 `:8769`、本机 `:8789` | 服务重新加载后数据、根入口及 `/lab/` 检查通过；临时服务非开机自启 |

## 偏差与限制
首次启动验证端口 8789 已占用，使用 18889 独立服务；迁移后原有进程仍缓存旧路径，一度导致数据 404，已重启。Browser 插件未提供，使用已有 Playwright。自动检查不等于真实教学验收；未验证第三方服务、所有浏览器或真实实验。

## 数据、许可与审核门
research_evaluation 为历史候选，teaching_case_review 未新增审定，public_teaching_release 未开始；迁移不改变许可与科学事实。

## 仓库与风险
工作树原本全未跟踪，无 HEAD；未提交、未推送，CI 未运行。公开导出依赖提交树，当前无 HEAD，未执行完整导出；图片白名单路径已随迁移更新。建议后续在首次提交后核验公开导出，另行处理既有两项测试失败。
