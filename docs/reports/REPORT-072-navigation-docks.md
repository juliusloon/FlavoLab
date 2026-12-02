# REPORT-072：侧栏、器材步骤条与底部入口调整

## 对应任务
- [TASK-072](../tasks/TASK-072-navigation-docks.md)，状态：Completed；授权来源：human_direct。
- 基线分支与提交：main，85b9b68e9dcd15ce123b83877756930e6a299c4f；结果提交 pending，未提交或推送。
- 验证日期：2026-10-28（Asia/Shanghai）。工作区已有大量未提交成果；并行 TASK-071 正在修改首页，本任务未覆盖或回退其变更。

## 实际改动与职责

| 文件 | 本任务实际改动 |
| --- | --- |
| `frontend/student/components.js`、`components.css` | 同一侧栏状态驱动Logo、更多和新收起按钮；收起时Logo展开侧栏，展开时用原生对话框确认返回总览；独立资料页的Logo也提供确认；移除更多左侧分隔线。 |
| `frontend/student/bench-workspace.js`、`bench-workspace.css` | 保留同一组原位步骤按钮，白底向右动画展开、显示文字；原数字始终保留，完成状态以样式及无障碍标签表示；鼠标、键盘、触屏均可展开和定位，点击定位不执行步骤。 |
| `frontend/student/styles.css`、`paper-notebook.css` | 笔记本与导师同底边、前者在左；桌面普通右卡／器材右卡底边与导师对齐，内部保留底部空位避免盖住操作；≤900px流式布局。 |
| `tests/test_navigation_chrome_browser.mjs` | 实际页面中核对三路线、桌面和窄屏、步骤位置、动画、鼠标／键盘／触屏、Logo确认、笔记本和导师，以及三个独立资料页返回。 |
| `tests/test_notebook_browser.mjs`、`tests/test_pages_browser.mjs` | 将已由本任务用户要求取代的旧步骤popover与笔记本纵向间距断言改成原位展开、右卡底边对齐及继续按钮不遮挡；跨页返回总览路径加入Logo确认；完整报告操作和评分断言未删改。跨页测试文件同时存在TASK-071的首页调整，保留该部分。 |
| `ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`、`frontend/student/README.md`、`docs/design/interface-system.md`、任务／报告索引 | 更新工件责任、当前事实、里程碑及阅读入口。 |

## 验证与结果

Browser plugin not available；使用已安装的 Node 22.23.1、Playwright 1.64.1 和缓存 Chromium，访问本机现有服务 `http://127.0.0.1:8766/`。浏览器使用隔离上下文及受控AI响应，未读写用户浏览器记录，未重启服务或改变服务配置。

| 检查 | 实测结果及边界 |
| --- | --- |
| `tests/test_navigation_chrome_browser.mjs` | 117/117：R1 1536×900、R2 1280×720、R3 390×844，及案例／数据／组件三个独立页；实际检查原位宽度动画、步骤编号位置、完成后保留编号、桌面底边、移动触屏两次点击、状态不变、Logo展开／取消／确认、笔记本五页、打开笔记本时导师可用；0应用错误。截图与检查保存在 `/tmp/flavoglycolab-task-072/final-v6/`。 |
| `tests/test_notebook_modal_browser.mjs` | 49/49，1536×960、1280×720、390×844；原PDF、五页签、保存、焦点与刷新；0应用错误。 |
| `QA_ROUTES=R1,R2 node tests/test_notebook_browser.mjs` | 150/150，R1/R2各三种视口，从七节报告、器材操作、文献分析、提交、评价及导出；0应用错误。R3满分断言既有偏差保持，未声称R3完整评分测试通过。 |
| R3报告流程专项 | 1280×720原测试执行至终评时，既有“应为100分”断言失败。用仅将该断言改为观察的临时副本继续检查，25/25其他状态／交互通过、0应用错误，界面实际99/100；原测试和评分规则未改。 |
| `tests/test_submission_browser.mjs`、`tests/test_case_route_browser.mjs` | 提交17/17、路线31/31，均0应用错误。 |
| `tests/test_pages_browser.mjs` | 新增底部收起按钮起初与原主线按钮复用选择器造成strict-mode冲突，改为独立标识后解决；重跑进入导入页后，等待当前导入主内容并不存在的 `main h1` 超时，整套未完成。并行首页任务正在修改该跨页检查，未把此次运行称作通过。 |
| 实际服务资产／受保护文件 | 6/6本任务静态资产SHA与8766服务相同；以本次动线整理前的本地指纹比对，29/29受保护的来源、元数据、内容、器材引擎和状态／评分文件未变化。该比对不覆盖被Git忽略的全部本地私有文件。 |
| 本次相关Node单元测试 | 排除并行首页所改导航测试后，163/163通过，日志 `/tmp/flavoglycolab-task-072/node-scoped.log`。 |
| `npm test` | 最近一次171项中170通过、1失败：并行 TASK-071 的首页单测要求历史记录总览含“最终实验报告”，现行投影显示“结论与反思”；此前一次失败为旧总览的“实验阶段”断言。此项属于并行首页改造，本任务不修改首页或该断言；日志 `/tmp/flavoglycolab-task-072/node-after-homepage.log`。 |
| `test_governance.py` | 实施中8/9：TASK-071与本任务当时尚无同号报告，配对检查失败；本报告建立后再次运行仍为8/9，唯一失败是并行TASK-071尚无同号报告。 |

首次浏览器回归与并行首页变更重叠，`index.html` 已引用、但 `homepage.css` 尚未创建，产生404并使笔记本及流程两项检查的控制台健康断言失败。样式文件落地后按上表重跑，49/49、150/150均通过。首次专项的测试夹具还曾因未将确认后 `notebook.execution` 设为宿主实际使用的 `null` 而无法从存档恢复，修正夹具后重跑通过；未修改生产状态逻辑。

## 与合同的偏差及未解决问题

- 无范围外实现。并行首页 TASK-071 影响同一服务和全量测试，最终首页验收及其旧断言适配由该任务负责；本报告不声称该任务通过。
- 桌面右卡底部为悬浮按钮留白，继续按钮位于按钮上方；窄屏保持纵向流式，不声称手机右卡固定贴合视口底边。
- R3原生前处理完成状态导致第16项评分少1分，以及研究设想终稿提交门的既有阻断，均不属于本次交互调整，保持原样。

## 三状态门

- `research_evaluation`：历史候选与机器检查，未新增化学观测或独立科学验证。
- `teaching_case_review`：22/22案例仍待教师审定；本次人机操作检查不是教师批准。
- `public_teaching_release`：未启动；没有部署、公开发布或权限／许可验收。

## 仓库与后续

当前主分支有既有和并行未提交文件；未执行提交、推送、部署或CI。仅完成用户本次直接指定的界面动作，不自动启动下一TASK。
