# REPORT-132：已审定冗余代码与测试清理

## 对应任务

- TASK文件：`docs/tasks/TASK-132-audited-clutter-cleanup.md`
- 状态：Completed（2026-12-03，本地源码与工程验证）。
- 基线提交与分支：`main`，`67a56a806f87082659617a3d0344c58e24d90355`。
- 结果提交：pending。
- 授权来源：human_direct，2026-12-02 用户要求新 Luna xhigh 分组实施已裁决清理、独立复核并由主会话处理残留。

## 改动文件与职责

| 目录与文件 | 实际改动 |
| --- | --- |
| `portal/legacy/student/` | 删除 `app.js`、`paper-notebook.js`、`views/pages.js`、`views/literature-analysis.js`、`case-page.js/.css`、`data-page.js/.css`、`data-query.js`、`components-page.js`、`sidebar-resize.js`，共 11 文件。四个兼容 HTML、`course-entry.js` 和 Vue 仍用的共享资源继续提供。README 说明现行入口。 |
| `portal/src/pages/HomePage.vue`、`portal/src/lab/engine.js` | 删除首页未用导入和派生，保留 props 及实际回调。编排引擎移除未用导入并纠正过时注释。 |
| `scripts/dev.py`、`scripts/serve_lab.py`、`platforms/lab3d-source/public/course.js` | 启动资产清单改为现行入口。删除孤立 `ngram_jaccard` 和无控件发出的 `metric` change 分支。 |
| `platforms/lab3d-source/src/` | 删除 `counter.ts`、`style.css`、`scene/dragFraming.ts` 及 `ui/workbench.ts`、`advisorPanel.ts`、`analysisPanel.ts`、`samplePanel.ts`、`sessionPanel.ts`、`sopControls.ts`、`preparationGuide.ts`，共 10 文件。备用 HUD 的 `practicalPanels.ts` 复用共享信号分段规则，保留极端有限数值的绘图校验。`workbench.md` 与 `language.md` 记录现行与历史职责。 |
| `platforms/lab3d-source/tests/` | `A3-camera.test.mjs` 只删除空操作桩断言。旧准备表单的 UI 断言随表单退役。共享场景、分析及文献检查迁入实际调用处，涉及 `analysis.test.mjs`、`sop-scene.test.mjs`、`literature-reference.test.mjs`。 |
| 五组历史浏览器脚本与 `browserEvidence.mjs` | published v4/v5/v6、published v7/v8、hold v7/v8、controls v7/v8、presentation v7/v8 各保留一个实现。六个旧入口只传版本输出名。默认在系统临时目录新建目录，`--output-root` 接受尚不存在的路径。原断言、操作顺序和只读夹具路径保留。 |
| 门户默认和专项工程守卫 | `test_case_page.mjs`、`test_data_query.mjs`、`test_navigation.mjs`、`test_three_paper_journey.mjs`、`test_task083_server.py`、`test_lab_server.py` 同步退役范围，保留来源、状态与HTTP断言。旧 `test_data_page_browser.mjs` 退役。`package.json` 中 `test:data-browser` 保留为现行课程浏览器检查的入口。现行课程和页面专项分别核验兼容跳转、会话续接，以及旧笔记在真实页面恢复。 |
| 九个历史门户对照脚本和 `tests/legacy-parity-baseline.mjs` | TASK-085 对照与 TASK-086 的 analysis、bench、components、intro、notebook、papers、routeselect、stage 要求显式 `LEGACY_URL`。先由浏览器核验基线，再写入测试会话和进行交互。默认输出使用独立临时目录，保留显式 `QA_OUTPUT`。原种子、交互、对照断言及独立 task harness 保留。 |
| `ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`、TASK与本报告 | 修正当前责任、记录实施和验证事实。 |

## 实际操作与观察

全新 GPT-6-Luna xhigh 会话分别完成门户、3D 源码、重复脚本和历史基线改动。独立会话沿 Vue 页面宿主、Python 资产路由、当前 3D 入口及备用 HUD 复核。主会话确认 `/lab/` 原来就跳转到 Vue，旧独立页面断言早已失去实际入口。主会话修正漏掉的导航、三篇流程和 HTTP 资产守卫，将现行跨页检查连接到真实视图，补回独立复核指出的 SOP 未知 pH 和物质标签断言，并把历史基线身份核验前移到交互之前。

## 验证

| 命令或检查 | 实际结果 |
| --- | --- |
| `python scripts/dev.py check` | Python 112/112 通过，3 项按 public 配置跳过。根 Node 177/177 通过。首轮暂缺 REPORT，后续发现退役资产与 renderer 引用，修正后复验。 |
| 3D `npm test`、`tsc --noEmit` | 545/545 通过，类型检查通过。复核后迁入的来源和标签断言另以 `literature-reference.test.mjs` 6/6 复验。首次混合测试尚依赖旧表单，迁移后消除两项失败。 |
| 两个隔离 Vite 生产构建 | 门户 195 模块，3D 82 模块。3D 输出保留既有体积提示。目录与补充数据在基线副本中重新导出，和当前跟踪文件字节一致。 |
| Playwright `npm run test:browser` | Browser 插件未提供，使用项目现有 Playwright。桌面 1440 与手机 390 通过。实际进入嵌入 3D、刷新恢复同一实验编号、验证五个旧地址和至少五个同源 PDF。独立暂存服务和截图见 `/tmp/flavolab-task132-browser*`。 |
| Playwright `npm run test:pages-browser` | 1440、900、375 三个视口均通过。覆盖直接地址门禁、前进/后退和刷新、未知地址、文献与记录路由、在当前笔记本阅读旧笔记。截图和结果见 `/tmp/flavolab-task132-pages-final/`。 |
| 静态 3D 准备页 | 浏览器打开暂存准备页并切换路线，两次均保留可点击入口，页面错误 0。 |
| 历史基线身份、脚本语法与输出 | 九个脚本分别对缺省、当前根地址、`/lab/` 跳转做 27/27 拒绝验证。合并的 11 个脚本和输出 helper 通过语法检查。输出探针确认版本名、默认目录隔离及拒绝复用既有根目录。 |
| 扩展守卫与基线复核 | 现行操作修订与三篇历史记录领域检查 12/12。TASK-094/095 的 16 项扩展检查有 4 项失败，与清理前提交的隔离副本相同。真实 `test_task086_task.mjs` 在清理前后均于 `task17-fresh DOM parity (seeded)` 失败。 |
| 保护范围与差异 | 对比起始 1190 个跟踪路径的工作区字节指纹。本轮变动 67 个原跟踪文件，其中删除 22 个，另有 4 个新增文件。当前变动清单见 `/tmp/flavolab-task132-final-diff-files.json`。原始材料、来源、科学目录和冻结文件保持原字节。原有两项根 TASK-096 删除继续保留。最终 `git diff --check` 通过。 |

## 与任务合同的偏差

历史门户对照的独立旧服务在本机不可用。五组历史 3D 浏览器检查的旧服务及所需夹具缺失。两类检查均保留可运行入口，实际历史行为未复验。现行课程的浏览器验收使用本轮暂存构建。

## 数据、许可与审核门

`research_evaluation` 继续为历史候选。`teaching_case_review` 沿用来源登记中的 22 项待审、0 项批准，教师审核按 TASK-083 不作为使用流程门槛。`public_teaching_release` 继续为 `not_started`。结果仅记录工程验证。

## 已发现但未改的问题

现行任务合同之外的四项历史结果与几何夹具失败及真实 task harness DOM 差异可在清理前基线复现。报告保留失败结果和原断言。LAN 部署入口、其他兼容脚本和执行时序不同的浏览器用例继续保留。

## 遗留风险、仓库与CI

结果保存在 `main` 工作区。未提交、推送、运行远端 CI 或部署。暂存浏览器验证不覆盖独立 FlavoRetro 或真实导师服务。

## 建议的下一TASK

无自动后续任务。
