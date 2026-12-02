# REPORT-085：完整移植现有前端至 Vue 架构

## 对应任务
- [TASK-085](../tasks/TASK-085-vue-full-port.md)；状态：Completed；授权：human_direct，2026-11-15。
- 基线：TASK-083/084 独立工作树；本仓库尚无提交，本次未提交或推送。

## 实际改动
- `portal/` 由 TASK-083 的临时门户页改为完整承载现有 FlavoGlycoLab 学生端：
  - `vite.config.js` 新增构建期插件：直接读取 `frontend/student/index.html` 的 `<body>`，用 `@vue/compiler-dom`（`whitespace: 'preserve'`）预编译为渲染函数（`virtual:lab-shell`）。外壳标记以旧入口文件为唯一真源，杜绝手工抄写的漂移。
  - `src/App.vue` 通过 `<Teleport to="body">` 将外壳渲染为 `<body>` 直接子级，`body>...` 选择器（如 `body>.tutor-launcher`、打印样式）与模块级 `querySelector` 全部按原样工作；`onMounted` 后动态导入 `@lab/app.js` 启动原渲染与交互引擎。
  - `src/main.js` 按旧 `index.html` 的 link 顺序引入全部 9 张样式表；`index.html` 保留原 meta/title。
  - 移除 TASK-083 的临时门户页与 `style.css`。该页中的 FlavoRetro/3D 外链在实验总览页本已存在（FlavoRetro 按主机名限定本机入口、3D 指向 `10.70.160.64:5177`），比较与探究由原有论文对照与文献流程承担。
- `frontend/student/`、`scripts/serve_lab.py` 零改动：根路径原已可服务构建产物、`/content`、`/api`、旧静态页（`case.html` 等）与 `/assets` 回退。
- 新增测试：`tests/test_task085_server.py`（3 项）、`tests/test_task085_parity.mjs`（47 项）。
- `/lab/` 保留为同源兼容入口，与 `/` 共享 localStorage；既有测试与旧链接继续可用。

## 架构事实（重要）
- Vue 模板管线会把纯空白文本节点规范为单空格并丢弃边缘空白（compiler-core 设计如此，3.5.45 源码 `condenseWhitespace` 确认），无法逐字节保留空白。HTML 默认折叠空白，因此**渲染结果与原页面像素级一致**；本验收以“空白归一化 DOM 相等 + 截图像素一致”为准，字节级空白差异（无视觉意义）如实记录。
- 渲染与状态引擎仍是 `frontend/student/` 的既有模块（app.js 及依赖图），由 Vue 外壳在挂载后启动；这不是逐组件重写，而是“外壳 + 原引擎”的完整承载。若未来要逐页改为声明式 SFC，应在保持同一验收（本报告 parity 测试）的前提下分任务进行。

## 验证
| 检查 | 实际结果 |
| --- | --- |
| `npm --prefix portal run build` | 通过；vendor（3Dmol/pdfjs）与分子资产经 `import.meta.url` 正确打包。 |
| `FRONTEND_URL=http://127.0.0.1:8789/ node tests/test_task085_parity.mjs` | 47/47：`#/home`、`#/records`、`#/papers?stage=0` × 1536/390 视口下，标题、#main-content、侧栏、站点控件、body class 与旧入口一致（空白归一化）；records/papers 截图像素级一致（缓冲逐字节相等），home 截图隐藏 WebGL 画布后亦一致；新实验确认框、笔记本对话框、AI 导师面板冒烟通过；页面错误 0。 |
| `python3 -m unittest discover -s tests -p 'test_task085_server.py' -v` | 3/3：`/` 提供 Vue 应用、`/content`、`/api/health`、`case.html`、分子 SVG 在根路径可用；`/lab/` 回归入口正常。 |
| `npm test` | 177/177 通过（引擎与状态模块未改动）。 |
| `python3 -m unittest discover -s tests -v` | 99 项：94 通过、3 失败、3 显式 research 跳过。失败为 `test_restricted_data_not_in_git`（仓库尚无 Git 索引的既有问题）、`test_notebook_grading_...`（既有百分数守卫，REPORT-083 已记录）、`test_task_report_pair_ids_and_slugs`（本任务先建 TASK 后写 REPORT，本报告落盘后复测通过，见下）。 |
| `FRONTEND_URL=http://127.0.0.1:8789/lab/ node tests/test_three_paper_journey_browser.mjs` | 90/90，回归通过。 |
| `FRONTEND_URL=http://127.0.0.1:8789/lab/ npm run test:submission-browser` | 19/19，回归通过。 |
| LAN 实服务（`http://10.70.160.64:8769`） | 重建产物被实服务直接采用（静态按请求读取，无需重启）；`/` 与 `/lab/` 首页、6 个阶段入口、三维结构来源均正常，控制台错误 0。 |

复测：`python3 -m unittest tests.test_governance -v` 在本报告与 TASK-085 落盘后，原先因 REPORT-085 缺失造成的 `test_task_report_pair_ids_and_slugs` 失败消除；该模块 9 项中仅剩 `test_restricted_data_not_in_git`（仓库尚无 Git 索引的既有问题）。

## 偏差与说明
- 首版实现把外壳直接写成 SFC 模板，发现 SFC 管线无法保证空白字节一致（见“架构事实”），遂改为构建期从 `index.html` 直接编译。旧入口文件与本报告验收测试共同防止未来漂移。
- 新入口 `/` 与旧入口 `/lab/` 同源同存储：任一入口的操作记录另一入口可见；这是同源托管的自然结果，不是跨站同步。
- 3D 平台仍通过外链访问，未整体导入；FlavoRetro 仍为独立本机服务；两者状态与本仓库互不自动传递（与 TASK-083/084 一致）。

## 尚未解决
- 仓库仍未提交/推送；公众发布与第三方权利确认未进行。
- 旧版笔记本评分断言（R3 期望 100 实际 99）与百分数守卫失败为历史遗留，见 REPORT-083。
