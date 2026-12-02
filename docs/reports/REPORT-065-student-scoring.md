# REPORT-065：学生实验百分制评分

## 对应任务
- TASK文件：[TASK-065](../tasks/TASK-065-student-scoring.md)。
- 状态：Completed（本地形成性评分工程验收；量规与正式成绩仍待教师复核）。
- 基线：main / 85b9b68；结果提交：pending；授权来源：human_direct（2026-10-26，含continue指令）。

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 评分唯一计算 | frontend/student/scoring.js | `practice-100-v1`；24项主线20/40分配、8项操作各5分、语义协议校验、分类/逐项汇总及Markdown投影 |
| 学生界面 | views/scoring.js、views/inquiry.js、views/workbench.js、app.js、styles.css | 侧栏总分、题旁得分、记录页44项明细与规则；简洁作答、保留本次作答继续、评价后刷新分数 |
| 记录与失效 | learning-state.js、quest-state.js、lab-state.js | 保存有界语义评分和继续确认；编辑清除旧评价；JSON/Markdown复用同一评分计算；快照独立重算 |
| AI评价服务 | scripts/serve_lab.py | 同义表达与原文审计提示、要点去重、矛盾核验、确定性semantic-v1分档；移除题干相似度捷径，支持2000字作答；失败仍返回待评 |
| 工程与测试 | scripts/dev.py、package.json、tests/test_scoring.mjs、test_scoring_browser.mjs、test_lab_server.py、test_quest_state.mjs、test_governance.py | 运行资产清点、单元/API/真实浏览器评分回归、ADR序号守卫；更新简短语义作答的旧断言 |
| 规范与状态 | docs/design/student-scoring.md、docs/adr/0013-formative-scoring.md、README/ARCHITECTURE/STATE/PROGRESS及任务报告索引 | 可读100分list、形成性成绩边界、工件归属、当前事实与验证证据 |

TASK-064既有操作台、共享文件和其他改动保留；本报告不把其改动计入TASK-065。

## 实际操作与观察
- 总分为选择20＋文字40＋操作40；12道选择与对应文字依据独立计分。每次实验只算一条路线，导入、导师聊天、阅读次数和重复动作不加分。
- AI只返回语义要点、学生原文片段和矛盾，服务端去重并计算0/25/50/75/100%档位，模型不能直接给总分。同义与合理简洁表达可满分；部分要点给部分分，实质矛盾限制得分并反馈。
- AI不可用、无法解析、证据守卫阻断、旧版无评分协议均显示待评分（`earned=null`），不伪装成0分。空白未提交、已评0分和待评分分别呈现。
- 学生可保留错误、部分分或待评继续，也可修改后重交；只使用当前有效提交，不累加。通行词只放行，不获得选择或文字分。
- 缓存按任务、答案、上下文和问题的指纹核验；相同ID相同提交幂等返回，不同提交返回409，不能复用旧分。任务19合法讨论不可算指标不被请求守卫误拦截，模型输出数值仍受输出守卫约束。
- 操作分只读有效`benchV53`状态，8项各5分；错误/未完成0分，纠正后可得分，重做和上游失效重算。三路线均可达40分，不从文字自述或旧日志赠送操作分。
- 重启既有`flavoglycolab-lan.service`使8766加载新评分协议及审查修复；health为active/configured/live。未改unit、模型、网络或私有配置。

## 验证
Browser plugin not available；使用已有Node 22.23.1、Playwright和缓存Chromium 153，不安装依赖。证据目录为`/tmp/flavoglycolab-task-065/`。

| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| `python3 scripts/dev.py check` | Python **84项：81通过、3项显式research跳过**；Node **137/137**。`check-post-review.log` |
| `npm test` | Node **137/137**，0失败；`npm-post-review.log` |
| `node tests/test_scoring_browser.mjs`，public 38821及实际8766 | 各 **21/21**：语义满分/部分分、错误选择0分、保留继续、纠正不叠加、故障待评、刷新、44项明细、JSON、390窄屏及三路线真实容器操作；无应用错误。最终8766见`live-browser.log` |
| `node tests/test_workbench_browser.mjs`，public 38821 | **1596/1596**：既有24项主线、三路线、分析/反思/记录和门禁回归；`full-browser.log`，受控评价 |
| `node tests/test_submission_browser.mjs`，public 38821 | **31/31**：评价取消/超时/刷新/陈旧回复、方案与分析回归；`submission.log` |
| `node tests/test_v53_bench_browser.mjs`，实际8766 | **76/76**：三路线完整器材流程、拖放/键盘、重做/刷新/导出及桌面/窄屏；`live-v53.log` |
| 8766真实模型API探针 | **3/3**：同义完整回答ratio=1、部分回答=.5、无关回答=0；`live-model.json`。任务19“产率不可计算”回答ratio=1，同ID不同答案=409；`live-post-review.json`。仅为工程冒烟，不是模型整体质量验收 |
| 基线SHA审计 | 357个基线文件至366个当前文件；28项已识别TASK-064/065原文件改动、9项授权新增，0删除、0预算外改动、0科学/私有路径改动；`audit-delivery.json` |
| `git diff --check` | 通过，无空白格式错误 |

测试分母按套件分别报告，不叠加为科学或教学验证。截图位于`browser/`、`live-browser/`和`live-v53/`等临时证据目录，未写入公开数据目录。

## 与任务合同的偏差、失败和修复
- 首轮public检查82项中77通过、3显式research跳过、2失败：REPORT尚未建档，及并行TASK-064新增ADR0012而旧守卫只列到0011；建档并登记0012/0013后通过。
- 首轮评分/主线Node检查命中旧“至少8字”断言；按语义评分合同改为非空作答，通行词仍只放行不计分。
- 浏览器首轮存在受控响应夹具括号和页面标题断言错误，修正测试夹具后通过；不是放宽业务断言。
- 首轮SHA审计漏列并行TASK-064已授权新增ADR0012，补入白名单后通过；无科学或私有文件变化。
- 独立审查发现任务19合法“产率不可计算”回答被请求守卫误拦截，以及同ID不同提交可复用缓存。两项新增测试均先红后绿；修复后44/44 API测试、84项public Python检查及真实8766探针通过。
- 没有新增依赖、修改科学准入或伪造教师签收。

## 数据、许可与审核门
- research_evaluation：未新增化学实验验证，评分不生成实验观测、产率或色谱。
- teaching_case_review：22/22仍为pending_teacher_review；分值、语义要点及模型表现待具名教师/专业复核。形成性练习分不是教师批准成绩。
- public_teaching_release：not_started；未提交、push或发布。本地浏览器记录可被使用者修改，不是防篡改成绩台账。

## 已发现但未改的问题
- 独立审查两项Minor保留：数值型`context_revision`在API响应中转成空字符串（当前前端另用本地快照防陈旧覆盖）；模型理由含单独CR时Markdown表格可能断行。二者不影响本次已验证主流程，后续协议/导出维护时处理。
- 未实现教师登录、人工改分签署、考试锁分、申诉、跨设备成绩托管和课堂并发验收；这些不属于本次本地形成性评分范围。未测试实体手机、Safari/Firefox，也未以少量真实模型探针宣称整体语义评分质量已验收。

## 遗留风险、仓库与CI
main工作树同时包含TASK-064和TASK-065已授权改动，HEAD仍为85b9b68，未提交/push，CI未运行。8766已加载当前服务代码；静态资源由同源服务直接提供。原始来源、科学内容、private和模型配置未修改。

## 建议的下一TASK
如需正式课程成绩，另行授权教师量规审定、账号权限、人工复核/改分、锁分与审计；不自动实施。
