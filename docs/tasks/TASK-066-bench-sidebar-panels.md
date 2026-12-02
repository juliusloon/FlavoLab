# TASK-066：操作期侧栏与器材面板收敛

## 合同元数据
- 任务ID：TASK-066
- 状态：Completed
- 基线分支：main
- 基线提交：85b9b68（工作区含TASK-064/065等既有未提交改动，必须保留）
- 授权来源：human_direct（所有者2026-10-26对8766任务05提出的明确修改指令）
- 人工负责人：项目所有者
- 执行者：Kimi Code CLI
- 修改预算（逐路径允许清单）：`frontend/student/{index.html,app.js,components.js,bench-workspace.js,bench-workspace.css,paper-notebook.js,views/inquiry.js}`；`frontend/student/bench/{template.js,bench.js,bench.css}`；`tests/{test_v53_bench_browser.mjs,test_inquiry_browser.mjs,test_submission_browser.mjs}`（后两者仅更新默认折叠与论文入口的既有夹具/断言）；必要时的现有界面说明、任务/报告索引；`docs/tasks/TASK-066-bench-sidebar-panels.md`、`docs/reports/REPORT-066-bench-sidebar-panels.md`、`ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`
- 关联ADR：ADR0012；不新增长期科学或教学决定

## 目标
修复操作台折叠后中间区域不重排及宽度不统一；操作期原侧栏默认收起，实验步骤成为其下方独立面板；删除五个局部工具入口并把仪器/文献说明归入既有器材与论文面板；第2/6部分不显示论文对照入口；操作条使用既有绿色规范。只改变界面呈现和会话内折叠偏好，不改变学习、操作、评分真值或三个审核门。

## 背景与已核实事实
- `bench-workspace.css`固定240/210/190px网格，覆盖共享`--fg-rail-width`，是折叠不释放宽度的直接原因。
- 步骤当前追加到`#workflow`，随原面板一起隐藏。
- 原五个入口在Shadow DOM；HPLC完成区还有局部导出入口。总实验记录、底层日志、快照和评分继续需要`run.benchV53.logs`，不得删除。
- 科学内容仅复用`BENCH_ENGINE`、`LAB_TEACHING`和现有论文内容，不新增实验事实。

## 范围
### 允许项
- 上述前端布局、会话内界面偏好、入口与文案归属、颜色及对应浏览器测试和项目闭环文档。
### 禁止项
- 不修改`data/`、科学来源、模型、评分规则、学习状态结构、总记录导出、部署/网络配置；不提交或push；不重置既有工作区。
### 涉及目录及文件职责
| 目录职责 | 文件 | 当前状态与拟改动 |
| --- | --- | --- |
| 共享侧栏与操作台适配 | components.js、app.js、index.html、bench-workspace.* | 独立步骤挂载、操作期默认折叠、共享宽度变量 |
| 器材与论文内容呈现 | bench/*、paper-notebook.js、views/inquiry.js | 删除局部入口、归并说明、指定阶段隐藏对照、绿色操作条 |
| 工程守卫 | tests/test_v53_bench_browser.mjs | 先写失败验收，再验证新行为及旧流程 |
| 当前事实与报告 | ARCHITECTURE/STATE/PROGRESS、TASK/REPORT及索引 | 只登记实际完成与真实验证 |

## 非目标
- 不重设计全站、不改变论文笔记本/独立论文页、不删除底层操作日志或重做状态函数、不验收教学或科学内容。

## 必须执行的操作
1. 新增操作期浏览器断言并运行，确认因功能尚未实现而失败。
2. 以共享宽度变量修复网格，拆分步骤面板并实现操作期会话级默认折叠。
3. 删除五个局部入口及HPLC局部导出，将仪器总说明放入器材面板、文献方法放入对应论文笔记本。
4. 仅在第2/6部分移除论文对照入口，操作条改绿色。
5. 完成单元、专项、相邻浏览器和实际8766验证，记录分母与限制并闭环文档。

## 验收标准
- [x] `/task/05`原侧栏默认收起，独立步骤仍可用；手动展开不被操作刷新撤销，离开操作期恢复原偏好。
- [x] 展开宽度使用共享规则；收起首列56px且中间区域变宽；390px无横向溢出。
- [x] 五个局部入口和HPLC局部导出不存在；说明归入指定面板；第2/6部分无对照入口。
- [x] progress与下一步提示条为绿色，原生进度语义及现有交互保留。
- [x] 本任务及相关完整浏览器/Python验证通过，实际8766无新增应用错误；既有三项无关测试偏差单列，科学、教学、公开门不晋级。

## 验证
    npm test
    npm run test:bench-browser
    npm run test:pages-browser
    npm run test:case-route-browser
    FRONTEND_URL=http://10.70.160.64:8766/ npm run test:bench-browser

## 停止条件
- 来源或许可冲突、必须修改冻结/私有数据、必须改变学习或评分真值、同一根因连续三次修复失败、范围外部署需求。

## 报告要求
生成`docs/reports/REPORT-066-bench-sidebar-panels.md`，记录真实差异、验证分母、失败与未解决问题，更新STATE/PROGRESS，不自动开始下一任务。
