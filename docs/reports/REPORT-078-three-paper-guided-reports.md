# REPORT-078：三篇文献逐篇探索与实验报告

## 对应任务
- [TASK-078](../tasks/TASK-078-three-paper-guided-reports.md)；状态：Completed（工程实现与专项验收，科学/教学/发布门不变）。
- 基线：main / `85b9b68e9dcd15ce123b83877756930e6a299c4f`；授权：human_direct；结果提交pending，未提交、推送或发布。

## 改动文件与职责
| 文件 | 实际改动 |
| --- | --- |
| `frontend/student/experiment-notebook.js`、`experiment-notebook.css` | 一份总报告中的三篇原理、方案、结果骨架与自动展开；三篇完成后按来源显示文献数据、计算及局限的比较，复用打印/Markdown。 |
| `frontend/student/paper-notebook.js`、`paper-notebook.css`、`app.js` | 保留左侧PDF，右侧折叠论文简介，增加逐段任务、导师提问/审查、组别条件和文献分析；限制陈旧回复；原阅读笔记保留。 |
| `frontend/student/lab-state.js`、`notebook-state.js` | 三路线独立保存计划、动作、分析及带来源SHA/页码的审查；完成门、冻结三路线快照和旧档无损迁移；已确认方案编辑前保存有效快照。 |
| `frontend/student/scoring.js`、`views/scoring.js` | 三篇新流程不计算或导出旧单路线分数，显示评分规则待审；原有历史评分继续保留。 |
| `frontend/student/views/inquiry.js`、`styles.css`、`assets/intro/blank-report-first-page.png`、`scripts/export_public_repository.py` | 第一阶段介绍三篇，第三幕文字与空白报告截图同步；截图为全新报告界面，无学生记录或第三方原件，SHA `90d5b0724d817e0b94eb5d5aca7095be22802bee29746de84167deef9873288d`，单路径公开校验同步更新。 |
| `scripts/serve_lab.py` | 同源`paper_review`：复核已登记PDF的SHA及单页连续摘录，调用现有模型判断任务相关性；步骤仅保留学生摘录中的逐字片段，服务故障、不可核验及格式异常不解锁。 |
| `tests/test_three_paper_journey.mjs`、`tests/test_three_paper_journey_browser.mjs`、`tests/test_lab_server.py` | 新增状态、存档、来源/伪造、失败、结果边界和真实界面操作守卫。 |
| `tests/test_literature_analysis.mjs`、`test_notebook_modal_browser.mjs`、`test_notebook_browser.mjs`、`test_submission_browser.mjs`、`test_intro_journey_browser.mjs`、`test_navigation_chrome_browser.mjs`、`test_governance.py` | 对旧报告/评分专门构造历史状态，保留旧流程测试；导入测试改为检查新报告骨架，ADR编号守卫纳入0016。 |
| `ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`、`frontend/student/README.md`、`docs/adr/0016-three-paper-reading-journey.md`及索引、本合同和报告 | 登记当前职责、长期决定、依赖和验收事实。 |

## 实际操作与观察
1. 初次报告只预写目的，1.1—1.3、2.1—2.3及3.1—3.3为三篇骨架；介绍、对比和各文献页可按任意顺序打开。文献页提供提示并请求复制对应原文；方案通过后再选择组别，结果需先有实际取样。
2. 原理和方案审查绑定当前来源、SHA、页码和原文。模型给出的步骤必须是摘录中的连续片段，忽略换行/字形差异定位后还原学生摘录的原始字符；格式无效且耗时允许时最多再试一次，仍不合格则不解锁。系统的演练安排与文献原句分开标识。修改摘录使原审查失效，在途陈旧回复不写入新稿。
3. 三路线的确认计划、器材日志、样品和文献分析独立保存。三篇各自具备实际S01、结果段审查、身份鉴定证据和可核算结果/合规缺口说明后才开放比较；最终快照记录三路线且不创建真实观测。
4. R2默认计划采用原方法/图注的5% DMSO，并显示正文0.5%冲突；未填写时不由器材静默补值。R3未报告摇瓶装液体积/pH时保留unknown；不支持的组别标为研究设想，不当作已完成操作。
5. 已有正文的旧报告不静默覆盖，提供归档后开始新流程；无正文/操作的旧空白草稿保留署名和文献笔记后进入新流程。历史单路线评分保持旧版，新三篇评分规则待审。
6. 按TASK仅重启本项目既有`flavoglycolab-lan.service`，仍监听8766并使用原配置。重启后首次立即`curl`遇到服务启动瞬间连接失败，随后监听和`/api/health`恢复正常；无更改服务绑定或发布范围。

## 验证
浏览器环境：实际`http://127.0.0.1:8766/`；本会话未提供Browser插件，使用仓库现有Playwright和Chromium 1243。专项在1536×960与390×844覆盖三路线；受控模型回归和真实模型探针分别记录。

| 执行命令/检查 | 实际结果及分母 |
| --- | --- |
| `PATH=/home/ljx/.local/bin:$PATH npm test` | 174/174通过。 |
| `node --test tests/test_three_paper_journey.mjs` | 6/6通过，覆盖三路线隔离、刷新、错误来源、旧档、DMSO冲突和新评分边界。 |
| `python3 -m unittest ...test_paper_review...` | 3/3通过；实际登记PDF匹配、错误文献、虚构步骤、导师拒绝和故障，以及换行还原与有界重试。模型输出受控。 |
| `tests/test_three_paper_journey_browser.mjs`，实际8766 | 78/78通过，桌面1536×960与手机390×844分别走完三条路线的真实器材界面动作；覆盖导师阅读提示、过程中切换/恢复、导师失败和陈旧回复、三篇完成前的锁定、提交后修订、报告打印/导出，手机R3使用4 g/L组；模型审查响应受控，0应用错误。 |
| `tests/test_intro_journey_browser.mjs` | 105/105，四视口导入与旧档，0应用错误。 |
| `tests/test_navigation_chrome_browser.mjs` | 367/367，七视口/三路线，0应用错误；以显式历史报告状态回归。 |
| `tests/test_notebook_modal_browser.mjs`、`test_submission_browser.mjs` | 历史报告分别131/131、19/19，0应用错误。 |
| `test_notebook_browser.mjs` | 历史R1/R2各一次完整流程，共52/52；0应用错误。 |
| `python3 scripts/build_literature_analysis.py --check` | 三篇PDF及88项证据目录检查通过；62个图表叶项、41条DQ和7个条件组；未申请私有SI校验。 |
| `python3 -m unittest discover -s tests -p test_governance.py -v` | 9/9通过；初跑时ADR序列仍只列至0015，纳入0016后通过。 |
| `python3 scripts/dev.py check` | 92项：88通过、3项research显式跳过、1项既有百分数守卫失败；初跑还因未生成同号报告及ADR序列未更新而失败，补齐合同闭环与0016守卫后消除这两项新增失败。 |
| 实际8766资产及健康检查 | 12/12前端运行资产与工作区SHA一致；原服务重启后健康接口可用。首次立即请求遇启动间隙连接失败，重试成功。 |
| 实际导师探针 | 三篇分别做原理/方法/结果3个正例；无关原文和错误来源2个负例均未通过。实际8766另对R2方法段返回通过及2条可逐字回查的步骤。PDF文字层选区首次真实模型结果无法解析，系统未解锁；增加原文换行还原及有界重试后，同一选区实际复测通过并解锁报告。均为少量工程冒烟，不是模型质量或教师验收。 |

## 与任务合同的偏差
新流程依赖服务器`pdftotext`与可用导师模型完成审查；缺失时可阅读/保存，不能绕过审查。部分复制文本因跨页、PDF编码或模型不确定可能需要缩短重试。现有public全量检查的历史百分数守卫失败另见最终结果；不在本任务擅改。

## 数据、许可与审核门
- `research_evaluation`：沿用候选文献与既有计算，未新增真实化学实验或本次样品定量观测。
- `teaching_case_review`：原案例继续待教师审定；模型初审和本地操作不等于具名教师批准，新三篇评分量规待审。
- `public_teaching_release`：未发布；三篇已公开PDF仍按原登记路径/SHA和原许可边界处理，出版方权利核验状态不变。

## 已发现但未改的问题
既有`test_notebook_grading_allows_registered_literature_percentage_but_not_fabrication`与服务端百分数输出守卫存在历史冲突，见STATE及REPORT-076；本任务不改变旧评分模型。其他未测浏览器及不同模型的判定质量需进一步验证。

## 遗留风险、仓库与CI
当前main工作树包含大量任务开始前的未提交成果以及本任务改动；没有回滚他人成果。未提交、push或运行远端CI。截图及受控浏览器证据位于`/tmp/flavoglycolab-task-078/`，不作为运行依赖。原始PDF未改；新流程缺`pdftotext`或模型时审查阻断而非伪装成功。

## 建议的下一TASK
待教师独立审阅三篇案例、原文初审提示与三次实验评分量规；不自动启动后续任务。
