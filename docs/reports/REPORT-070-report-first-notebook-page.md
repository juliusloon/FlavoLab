# REPORT-070：实验报告移入笔记本第一页

## 对应任务
- TASK文件：[TASK-070](../tasks/TASK-070-report-first-notebook-page.md)
- 状态：Completed（本次入口与页面位置调整完成；既有评分/服务端失败单列，不声称全工程通过）
- 基线提交与分支：main，85b9b68e9dcd15ce123b83877756930e6a299c4f；保留TASK-058—069未提交成果。
- 结果提交：pending，未提交/push，未触发CI。
- 授权来源：2026-10-27 human_direct，用户要求报告作为实验笔记本图标对应面板中的新第一页。

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 笔记本容器 | frontend/student/paper-notebook.js、paper-notebook.css、index.html | 五页顺序为实验报告、论文对照、Pei、Zhang、Niu；图标默认首个报告页；原PDF/阅读笔记保留；刷新保存展开、搜索、滚动及当前指纹的人工录入草稿 |
| 表单与编排 | frontend/student/app.js、experiment-notebook.js、experiment-notebook.css | 报告只在dialog挂载；主页面为入口；兼容原链接；输入/批注/提交委托至实际表单根；确认回操作台或研究分支，文献分析回同一终稿；反馈跟随模态层；接入已有初始问题回应字段及导出 |
| 阻断缺陷 | frontend/student/scoring.js | 将不存在的sampleTimes调用纠正为已有sampleTimeValues，评分规则/分值不改 |
| 工程测试 | tests/test_notebook_modal_browser.mjs、test_notebook_browser.mjs、test_submission_browser.mjs、test_case_route_browser.mjs、test_pages_browser.mjs、test_notebook_state.mjs | 新图标/页签专项；现有流程适配模态；夹具补齐现行器材支持字段、已验证文献计算与初始问题回应；不放宽来源/状态断言 |
| 规范与闭环 | ARCHITECTURE.md、STATE.md、PROGRESS.md、frontend/student/README.md、docs/design/interface-system.md、任务/报告索引及同号TASK/REPORT | 修正入口归属，登记实际结果 |

## 实际操作与观察
报告仍投影唯一run.notebook；未复制状态或迁移存档。论文页、阅读笔记与报告切换互相保留，图标关闭重开默认报告第一页。确认只生成计划；实际操作、分析、终稿、评价和导出沿原流程。主页面和dialog没有重复报告表单。

首轮Node检查为163/171：七项失败来自未跟进现行合同的测试夹具（未提供器材范围字段、未验证计算或缺问题回应），另一个是已有评分函数名未定义。补齐夹具并纠正该调用后171/171通过。终稿视图漏接的既有inquiryResponse字段已接入；其状态接口与规则未修改。

提交专项发现确认接口把能力说明写入execution，而该字段读取时只接受真实演练快照。宿主确认后将execution留空，能力说明仍存run.planCapability/Reason；终稿提交才写入实际动作。新增完整流程中的“确认后刷新”验证，无补造动作。确认后的页面尊重现有instrument/research分支，不再强制写成操作阶段；状态模块和器材引擎未改。

## 验证
Browser plugin not available；使用仓库既有Playwright 1.64.1、Node22.23.1与既有Chromium，无新增依赖。临时public服务127.0.0.1:8786，现有LAN原型127.0.0.1:8766；视口1536×960、1280×720、390×844。AI使用受控响应。

| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| npm test | 171/171通过；日志/tmp/flavoglycolab-task-070/node-final.log |
| node tests/test_notebook_modal_browser.mjs | 临时public与实际8766各49/49通过；页签顺序、键盘、原PDF、草稿/来源勾选/批注与阅读笔记、关闭/重开/刷新、兼容入口、无重复表单和横向溢出；零应用错误 |
| node tests/test_pages_browser.mjs | public 622/622通过，零应用错误/外部请求；4条Chromium WebGL ReadPixels性能警告 |
| node tests/test_case_route_browser.mjs | 31/31通过，三视口、差异问题与草稿切换，零应用错误 |
| node tests/test_submission_browser.mjs | 17/17通过，偏差、陈旧批注/取消、存储失败导出/打印、终稿防重/过期回复、离线包、同指纹人工终评草稿保全和笔记本内同URL旧档升级 |
| python scripts/build_literature_analysis.py --check | 3来源、88目录、62叶条目、41 DQ/102值角色/7条件组不变；来源核对通过 |
| QA_ROUTES=R1,R2 node tests/test_notebook_browser.mjs | 两路线×三视口150/150通过；确认后刷新、实际器材、分析到同一报告、最终智能/人工分、导出及修订失效；R1=100、R2按现行原文冲突规则=95 |
| 默认完整流程及R3界面诊断 | 默认脚本在1536的R3最终总分100断言失败（实际99）；原断言保留。临时诊断副本仅将R3期望设为99，三视口74项走通余下提交/导出/修订；只证明界面流程，不能写成评分全过，见下文 |
| python scripts/dev.py check --profile public | 89项：85通过、3显式research跳过、1条既有服务端文献百分数校验失败；第二次运行已无任务/报告配对失败。日志public-final.log |
| 实际8766静态资产 | 7/7 SHA与当前本地一致；未重启服务 |
| 保护指纹与治理 | 369/369预算外文件SHA不变，仅新增合同/报告/模态测试3个允许文件；治理9/9通过，修改文件语法/差异空白检查通过 |

截图与检查JSON位于/tmp/flavoglycolab-task-070/，不入Git；测试不依赖这些输出。主页面没有错误覆盖层/空白，实际8766图标→报告第一页→原文阅读→返回续写→关闭重开及刷新路径均已实测。桌面和手机首屏截图为modal-live/report-1536.png、report-390.png。

## 与任务合同的偏差与失败重试
范围内必要接线修复已事前补记合同。初轮页面脚本误用默认8767（其他应用），改为显式8786后通过。新增模态脚本首次直达未解锁第三幕及来源按钮选择器命中隐藏比较页，改为从第一幕推进并限定报告根后通过。原浏览器脚本把所有路线都断言100分，R2现行原文冲突保守规则实际95分；仅修正期望并增加冲突状态断言，不给缺失对齐前提送分。

## 数据、许可与审核门
- research_evaluation：只完成工程验证，不新增真实实验观测或科学有效性认定。
- teaching_case_review：22/22案例仍待教师审定；本地人工录入未认证。
- public_teaching_release：未启动；原件、再分发许可、后端/网络/服务和模型配置不改，无发布。

## 已发现但未改的问题
R3现行评分第16项要求terminated标志，而该路线实际完成离心前处理只建立processed；受控全流程得99分，满分断言仍失败。本次不修改既有评分规则或补造终止动作。R2原文冲突所致95分与此独立。

public检查中既有test_notebook_grading_allows_registered_literature_percentage_but_not_fabrication失败：文献91.25%示例预期model、实际output_guard。服务端及文献数据文件相对070基线未改；本任务不放宽科学输出守卫。第二次全量结果为89项中的唯一失败，见验证表。

## 遗留风险、仓库与CI
Chromium模拟视口，不等于实体设备/Safari/Firefox、真实模型质量或课堂并发验收。合法记录沿现行hydrate读取；此前已损坏/不合合同的本地存档仍保持原有保全报错，不静默改写。未提交/push，未改常驻服务；不自动实施下一TASK。

## 建议的下一TASK
无自动启动项。
