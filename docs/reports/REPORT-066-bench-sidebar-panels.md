# REPORT-066：操作期侧栏与器材面板收敛

## 对应任务
- TASK文件：docs/tasks/TASK-066-bench-sidebar-panels.md
- 状态：Completed（本任务范围；既有三项无关测试偏差保留并单列）
- 基线提交与分支：85b9b68 / main（含既有未提交TASK-064/065等改动）
- 结果提交：pending；本任务不提交、不push
- 授权来源：human_direct，2026-10-26

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 共享侧栏与操作台 | frontend/student/index.html、app.js、components.js、bench-workspace.js、bench-workspace.css | 独立步骤挂载、操作期默认折叠、共享宽度变量、删除操作台对照入口 |
| 器材面板 | frontend/student/bench/template.js、bench.js、bench.css | 删除五个局部入口与HPLC局部导出，仪器说明归入器材操作，操作条改绿色 |
| 论文与指定阶段 | frontend/student/paper-notebook.js、views/inquiry.js | 文献参照归入论文笔记本，第2/6部分移除对照入口 |
| 工程守卫 | tests/test_v53_bench_browser.mjs、test_inquiry_browser.mjs、test_submission_browser.mjs | 覆盖新行为并保留三路线完整流程；后两者仅更新默认折叠与论文入口的既有夹具/断言 |
| 闭环文档 | TASK/REPORT-066、ARCHITECTURE、STATE、PROGRESS及索引 | 登记实际改动和验证 |

## 实际操作与观察
- 复现并定位固定240/210/190px网格覆盖共享折叠变量；改为`--fg-rail-width`后，桌面收起首列56px且中间区域变宽。
- 原侧栏进入第2–4部分默认收起；手动选择在当前操作期保持不变，离开恢复普通偏好。步骤在原侧栏下方独立呈现，紧凑态保留序号、完整ARIA名称和器材定位。
- 五个局部按钮及HPLC局部导出删除；`run.benchV53.logs`、总记录导出和评分读取未删除。仪器总说明在器材面板，原文献方法复用引擎/教学来源进入三篇论文页。
- 第2/6部分对照入口移除，第3/4部分保留；论文笔记本和独立论文页保留。progress、加样区、滑杆和下一步条改用既有绿色。
- 开发中一次加载失败来自已删除`#log-count`仍被更新；删除失效更新后恢复。测试过程中修正了窄屏几何断言、重载后的默认折叠夹具和三篇论文选择器；未删除失败断言。
- 独立审查发现390px默认收起时`.left-dock width:100%`与外边距叠加造成16px溢出；新增默认收起溢出断言并复现失败后移除该固定宽度，最终181项通过。其余审查未发现Critical/Important/Minor问题。

## 验证
| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| 修改前`test:bench-browser` | 按预期失败：`bench sidebar starts collapsed`；证明默认折叠尚未实现 |
| `CHROMIUM_EXECUTABLE=… FRONTEND_URL=http://127.0.0.1:8766/ npm run test:bench-browser` | 181/181通过；三路线、桌面/390px、独立步骤、颜色、入口和说明归并 |
| 同一专项`FRONTEND_URL=http://10.70.160.64:8766/` | 181/181通过，无应用错误 |
| `npm run test:case-route-browser`（8766） | 298/298通过，errors=[] |
| `npm run test:browser`（不含private的临时public 8785） | 1596/1596通过；完整24步、三路线、分析/反思/记录及门禁，使用受控评价 |
| `npm run test:submission-browser`（临时public 8785） | 31/31通过 |
| `node tests/test_scoring_browser.mjs`（8766） | 21/21通过 |
| `npm test` | 135/137通过；既有案例页文案、数据查询空态两项失败，非本任务文件/行为 |
| `python -m unittest discover -s tests -p 'test_*.py'` | 84项：81通过、3个显式research跳过；首次缺REPORT导致的治理失败已在建档后消除 |
| `npm run test:pages-browser`（临时public 8785） | 首页既有AI launcher空白文本/尺寸断言失败；本任务未改launcher |
| `python scripts/dev.py check` | public摘要ok=true；汇总仍因上述两项Node既有失败返回非零 |

## 与任务合同的偏差
全量Node与跨页既有失败另行登记，不顺手修改科学文案、数据查询或AI图标。为使旧完整流程适配本次明确的新默认折叠和入口删减，额外更新了`test_inquiry_browser.mjs`与`test_submission_browser.mjs`的夹具/断言，并补入合同预算；未改变生产科学或学习语义。

## 数据、许可与审核门
- research_evaluation：不变；未新增或改写科学证据。
- teaching_case_review：不变；界面调整不是教师审定。
- public_teaching_release：not_started；仅既有LAN原型静态资产变化，不是公开发布。

## 已发现但未改的问题
- `test_case_page.mjs`的报告值边界文案断言与现有`case-page.js`不一致。
- `test_data_query.mjs`的空态/计数断言与现有`data-page.js`不一致。
- `test_pages_browser.mjs`对AI launcher要求`textContent()===''`且48×48；首页现有按钮含格式空白，失败发生在任何本次流程之前。

## 遗留风险、仓库与CI
工作于main既有未提交工作树，不重置他人改动；未提交、未push、未运行CI、未重启8766服务。真实观测、教师审核和公开发布边界不变。

## 建议的下一TASK
另行核对并修复上述三项既有测试/实现偏差；不在本任务自动实施。
