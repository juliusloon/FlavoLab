# TASK-132：已审定冗余代码与测试清理

## 合同元数据
- 任务ID：TASK-132
- 状态：Completed（2026-12-03，本地源码与工程验证）
- 基线分支与提交：`main`，`67a56a806f87082659617a3d0344c58e24d90355`
- 授权来源：human_direct，2026-12-02 用户要求使用新的 Luna xhigh 分组移除上一轮识别的冗余，检查结果，并由主会话解决残留问题。
- 人工负责人：项目所有者；执行者：Cano 与全新 GPT-6-Luna xhigh 工作/复核会话。
- 修改预算：下列已审定清理文件及其直接调用、工程守卫和当前责任登记；不扩展产品能力。
- 关联ADR：沿用既有科学来源、浏览器持久化和三维交接决定，不新增科学政策。

## 目标与已核实事实
上一轮只读调查盘点1190个跟踪路径，完整阅读627个维护代码/测试文件，并由独立新会话质疑、主会话裁决。调查记录在本地 `/tmp/flavolab-cleanup-survey-2026-12-02.json`；本合同在仓库中固定实施边界，不把临时报告作为运行依赖。

移除已确认退出实际入口的代码、自证空桩断言和重复浏览器实现，保持当前课程、旧档读取、来源核验与兼容入口。工程验证不提升科学、教师审定或公开发布状态。

## 范围与文件职责
| 目录/职责 | 允许文件及操作 |
| --- | --- |
| 旧门户专属实现 | 删除 `portal/legacy/student/` 中 `app.js`、`paper-notebook.js`、`views/pages.js`、`views/literature-analysis.js`、`case-page.js/.css`、`data-page.js/.css`、`data-query.js`、`components-page.js`、`sidebar-resize.js`；处理 `portal/src/lab/engine.js` 中这些退役渲染器的残余导入/回退。 |
| 当前首页 | 仅清理 `portal/src/pages/HomePage.vue` 未用导入/派生/回调；保留完整 props 与 HomeHero 数据。 |
| 启动与后端 | `scripts/dev.py` 的必要资产清单同步；`scripts/serve_lab.py` 仅删除无调用的 `ngram_jaccard`。相关工程守卫按真实职责调整。 |
| 3D 示例/空桩 | 删除 `platforms/lab3d-source/src/counter.ts`、`src/style.css`、`src/scene/dragFraming.ts`；`tests/A3-camera.test.mjs` 仅删该空桩导入及自证测试块。 |
| 旧3D表单 | 删除 `src/ui/workbench.ts` 及 `advisorPanel.ts`、`analysisPanel.ts`、`samplePanel.ts`、`sessionPanel.ts`、`sopControls.ts`、`preparationGuide.ts`。将有效的绘图断言迁到备用 HUD 的 `practicalPanels.ts`，复用既有信号分段规则。保留来源校验、未知值和标签断言。 |
| 静态课程 | `platforms/lab3d-source/public/course.js` 仅删除无控件的 `name==='metric'` change 分支。 |
| 重复浏览器实现 | 五组分别为 `browser-v4/v5/v6-published.mjs`、`browser-v7/v8-published.mjs`、`browser-hold-v7/v8.mjs`、`browser-controls-v7/v8.mjs`、`browser-presentation-v7/v8.mjs`；每组保留一个实现并保留输出命名空间/旧命令兼容，不增加通用测试框架。 |
| 门户测试职责 | 调整直接依赖退役文件的案例、数据、导航、三篇流程和 HTTP 守卫。退役 `test_data_page_browser.mjs` 的旧查询 UI 检查，将兼容跳转和笔记保留迁入 `test_current_course_browser.mjs` 并同步 `test:data-browser`。`test_pages_browser.mjs` 使用现行页面核验导航和旧笔记。九个原默认 `/lab/` 的对照脚本改为显式独立基线验证。保留真实 `test_task086_task.mjs` harness。 |
| 当前治理 | 本 TASK、对应 REPORT、ARCHITECTURE 当前责任/Artifact Registry、STATE/PROGRESS；必要的现行运行与3D旧表单说明。历史 TASK/REPORT 原记录不重写。 |

## 禁区与非目标
- 不修改原始 PDF、科学数值、来源登记、metadata、data、reference、私有研究包、模型或历史截图/视频/报告。
- 保留四个旧 HTML、course-entry.js、共享 bench/state/scoring/answers/PDF/CSS、literatureReference/timelinePanel/language/practicalHud。
- 保留 localStorage 键、旧档、HomePage 完整 defineProps、metric 默认/序列化/结果逻辑。
- 不删除 LAN 部署支持、兼容测试包装链，不合并差异有价值的 N1/N2/N3 和 task090 测试。
- 不修改现行服务、端口或部署产物；暂存构建/浏览器输出写入独立临时目录。不提交/推送/发布。
- 起始已有根 `TASK-096-five-route-defect-repair.md` 与 `.register.json` 两项删除，原样保留。
- 延续用户检查约束：禁止 rg/grep/git grep 与脚本符号搜索，完整读文件并追踪真实入口。

## 必须操作与验收
1. 新会话按门户、3D代码、重复浏览器脚本分工，避免同文件并写；另起新会话复核最终差异。
2. 根会话同步 doctor、后端、静态分支和门户测试职责，亲自处理验证暴露的残留。
3. Python 默认 public 检查、根 Node 工程测试、三维测试/类型检查与暂存生产构建通过；浏览器检查使用隔离服务/输出并核对当前课程与兼容跳转。实际不能运行项如实登记，不能用线上旧构建代替本轮验收。
4. 保持有意义的来源、状态和交互断言；不为可逆删改新增只复述实现的测试。
5. 对比基线指纹，验证科学/冻结/原始资产未改；Git 差异符合上述职责。

## 停止条件
发现待删文件仍有未迁移的当前产品调用、来源字节变化、旧档兼容回归或范围外责任时，停止对应删除，先修正/缩小范围并报告；不擅自推断化学或授权事实。

## 报告要求
使用 REPORT 模板记录实际文件与验证分母、独立质疑及主会话修复、失败/偏差和未解决项；更新 STATE 与 PROGRESS。三个状态门沿用原登记，不自动启动下一任务。
