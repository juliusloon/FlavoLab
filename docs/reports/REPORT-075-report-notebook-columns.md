# REPORT-075：报告正文与工具双栏

## 对应任务
- TASK：[TASK-075](../tasks/TASK-075-report-notebook-columns.md)；状态：Completed。
- 基线分支/提交：main，85b9b68e9dcd15ce123b83877756930e6a299c4f；结果提交：pending。
- 授权：human_direct，2026-10-29用户要求“报告在左栏，目录、导出按钮、实验设置等非报告内容在右栏”，与PDF文献页一致。

## 改动文件与职责
| 职责 | 文件 | 实际差异 |
| --- | --- | --- |
| 报告DOM与目录 | frontend/student/experiment-notebook.js | 正文放入左阅读区，11项目录与导出/打印、设置、进度/确认、分析入口、终评、过程记录放入右栏；目录目标补充章节ID，人工终评增加具名展开项 |
| 双栏外观 | frontend/student/experiment-notebook.css | 复用PDF页notebook-paper栏宽，左右独立滚动；限制右栏表单宽度；≤620px采用60dvh阅读区加下方工具区 |
| 页面投影刷新 | frontend/student/paper-notebook.js | UI刷新前后保存/恢复两栏scrollTop；沿用已有具名details和人工草稿恢复，无新增学习状态 |
| 目录事件 | frontend/student/app.js | 点击/键盘目录聚焦并滚动左栏目标，防止改变主应用URL |
| 模态与异步守卫 | tests/test_notebook_modal_browser.mjs、test_submission_browser.mjs | 四视口归属/同PDF比例、双栏滚动、目录点击/键盘、切页/重开保持、窄屏与异步终评展开/草稿/位置保持 |
| 完整流程守卫 | tests/test_notebook_browser.mjs | 一行定位适配：填写可见字段，避免DOM顺序改变后last()落到折叠的自拟条件输入 |
| 文档闭环 | ARCHITECTURE.md、STATE.md、PROGRESS.md、frontend/student/README.md、docs/design/interface-system.md、docs/tasks/README.md、docs/reports/README.md、TASK/REPORT-075 | 当前布局职责、操作说明与验收证据 |

paper-notebook.css直接复用而未修改。未更改正文科学说明、学生字段、状态结构、评分、器材或导出内容。基于本轮403文件SHA基线核对，不把前序未提交成果计入本任务。

## 实际操作与观察
报告页采用与三篇PDF页相同的网格类；1536px视口实测左右宽约840.41/579.58px，900px视口约423.78/360.22px，浏览器守卫逐一核验与PDF页误差≤1px。左栏只包含报告正文和可填写内容；原“填写数据分析”动作也已移至右侧进度区。

右侧11项目录覆盖目的、原理、实验方案及五个子节、结果分析、讨论结论和参考文献。点击或Enter定位正文并转移焦点，不改变URL；左右滚动互不带动，切换文献/报告、关闭重开及异步终评刷新均保留位置。窄屏沿用PDF页策略，上方阅读区可独立滚动，下方目录和工具可通过模态外层滚动访问。

人工终评具名details使已有刷新保留机制可继续保持其展开状态；同一终稿的人工草稿不因智能评价返回而丢失。没有新增评分或报告真值。

## 验证
环境为实际`http://127.0.0.1:8766/`、默认public、隔离浏览器上下文；Browser plugin not available，沿用已安装Node22和Chromium1243的Playwright。模型响应受控，只用于工程回归。

浏览器共用环境：

```sh
FRONTEND_URL=http://127.0.0.1:8766/ \
CHROMIUM_EXECUTABLE=/home/ljx/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome \
QA_OUTPUT=/tmp/flavoglycolab-task-075/<suite> \
/home/ljx/.local/bin/node <script>
```

| 执行命令/检查 | 分母、结果及证据 |
| --- | --- |
| `tests/test_notebook_modal_browser.mjs` | 最终131/131，0应用错误；1536×960、1280×720、900×800、390×844，五页、双栏、PDF比例、独立滚动、目录点击/键盘、切页/重开、保存、导出、打印及无横向溢出；`modal-final/checks.json` |
| `tests/test_submission_browser.mjs` | 最终19/19，0页面错误；偏差确认、历史批注、存储失败导出、终评防重/陈旧响应、人工草稿及两栏位置保持、离线包与旧档升级；`submission-final/checks.json` |
| `QA_ROUTES=R1 QA_WIDTHS='[[1536,960]]' tests/test_notebook_browser.mjs` | 26/26，0应用错误；实际填写→确认计划→器材动作→文献分析→终稿→终评→修订失效；`r1-flow/checks.json` |
| `PATH=/home/ljx/.local/bin:$PATH npm test` | 最终173/173通过；`node-tests-final.log` |
| `python3 -m unittest discover -s tests -p test_governance.py` | 9/9通过，TASK/REPORT配对与现行治理守卫成立 |
| 页面身份、非空、错误覆盖及可操作性 | 正确URL/标题、正文实际呈现、无框架错误覆盖、点击/输入/切页均通过；桌面与手机截图已查看 |
| 实际服务资产 | experiment-notebook.js/CSS、paper-notebook.js/CSS及app.js共5/5服务SHA与磁盘相同，服务未重启或重新配置 |
| 范围保护 | 388/388预算外文件SHA不变；`integrity.json`，未改原始PDF、来源、数据、科学内容或评分 |

本地证据在`/tmp/flavoglycolab-task-075/`，不进入Git；`first-1536.png`与`first-390.png`展示空白报告双栏/窄屏，`modal-final/report-*.png`展示实际交互，`modal-final/report-print.pdf`保留纯报告打印。

## 与合同的偏差及失败
首次完整流程停在旧测试的last()定位：布局由“设置在前、正文在后”改成“正文在前、设置在后”，末个同名输入变成折叠的自拟条件。编辑前将该测试的可见字段定位适配纳入合同，修复后26/26通过。未改产品字段、评分或断言预期。其余无范围偏差。

## 数据、许可与审核门
- research_evaluation：历史候选/工程证据，未新增化学实验验证或观测。
- teaching_case_review：22/22待教师审定，0批准；布局通过不构成课程验收。
- public_teaching_release：not_started；未发布或扩大来源公开授权。

## 已知问题、风险与仓库/CI
TASK-074已记录的R3原生前处理/计分问题未涉及，本次不重新声称所有路线评分通过。未重测R2/R3完整器材流程、真实模型质量、实体设备或其它浏览器。旧数据与全部先前未提交工作保留；main未提交、未push、未触发CI。没有私有数据或外部工作区运行依赖。

## 后续
本TASK完成，未自动启动下一TASK。
