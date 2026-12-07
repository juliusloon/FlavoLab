# REPORT-134：按截图标注调整首页、方案依据和三维操作卡

## 对应任务
- TASK文件：[TASK-134](../tasks/TASK-134-annotated-interface-layout.md)。
- 状态：Completed（原治理阻断于TASK-137解决；后续部署见REPORT-137）。
- 基线：`main`，`67a56a806f87082659617a3d0344c58e24d90355`；结果提交：pending。
- 授权来源：human_direct，用户本轮三张红色标注截图；其它页面内容只作参考。
- 执行者：Cano主会话；本轮没有新建模型工作组，不把TASK-133因Luna用量耗尽未返回的工作冒充新一轮独立评审。

## 后续验收闭合（TASK-137）
用户授权解决报告配对并部署后，已为进行中的TASK-136补记真实Partial阶段报告，未伪造DOCX完成。默认检查复验112项Python通过、3项按public跳过，177项门户单元通过，原剩余验收闭合。站点发布及线上复验单独见[REPORT-137](REPORT-137-governance-and-ui-deployment.md)；下文保留本轮当时失败及未部署的历史事实。

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 首页 | `portal/src/components/home/HomeHero.vue` | 减少上留白，标题末尾删除“实验”；身份选择移到卡头、复位移到画布右下。删除保存提示及可见重复标题；仅在首页隐藏标出的重复边界段和来源呈现，保留真实结构和身份解读。 |
| 实验准备 | `portal/src/components/course/GradeWorksheet.vue` | 增加组件内排版；引用、文献按钮、单选选项、输入及AI入口采用明确字号、间距、选中和键盘焦点状态。 |
| 三维操作卡 | `platforms/lab3d-source/src/student/style.css` | 统一路线、步骤、动作、辅助说明层级；操作按钮之间8px间距、至少44px高，跳转改为次按钮。保留卡片位置和内部滚动；桌面快捷提示单行。 |
| 执行合同与事实 | 本TASK/REPORT、`STATE.md`、`PROGRESS.md` | 只记录本轮界面事实、覆盖与限制。没有新增权威数据或模块，因此不另建工件/ADR，不修改ARCHITECTURE职责表。 |

## 实际操作与观察
起始字节与Git状态保存在`/tmp/flavolab-task134-fg3gd6sn/`。完整阅读三个修改文件，并核对`HomePage → HomeHero → selectIdentity/resetMoleculeView → mountMolecule`、`CoursePage → GradeWorksheet → saveGradeDraft/dock.notebookOpen/AiLearningGuide`及`mountStudentLab → render → instruction/operationPanel → dispatchPhysical/save`。没有使用rg、grep或脚本化源码符号搜索。

首页内部顶部留白从按11vh计算改为8px；1440×900下分子卡顶32px、卡片底约663px，学习路线底约735px。手机保留自然滚动。原分子ID、资产、糖连接事实和结构来源数据均未修改；隐藏的首页来源仍由原引擎持有，文献入口继续可用。

准备依据区的按钮原先缺少子组件样式。现在正文和按钮14px、输入16px，引用和动作至少44px高，选项整行可点，保留原引用切换和草稿保存函数。三维仅改样式，18/17/15px分别对应路线、步骤和当前动作，正文与辅助文案13/12px。主操作与跳转具有不同视觉权重，TLC专用面板仍保留纵向flex布局。

Browser插件未提供，使用既有Playwright；构建全部写入/tmp，由127.0.0.1:8795隔离提供。评分库位于该目录的`isolated-runtime/data/private/runtime/course-grading.sqlite3`；AI调用由浏览器模拟，不调用真实模型、不写真实评分库。

## 验证
| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| `python scripts/dev.py check` | 首次115项Python中仅TASK/REPORT配对失败：本TASK及并行TASK-135当时报告未齐；3项研究检查按public配置跳过。最终复验111通过、3项按public跳过、1项治理失败：并行TASK-136尚无REPORT；`public-check-final.log`。本轮没有修改此守卫或补写另一任务的报告。 |
| 根目录`npm test` | 177/177通过；`node-test.log`。 |
| 三维`npm test` | 545/545通过；`3d-test.log`。 |
| 三维`tsc --noEmit` | 通过；`3d-tsc.log`。 |
| 两个Vite外置构建 | 门户196模块、三维82模块；构建通过。三维保留既有大chunk提示；不更改阈值。日志`portal-build-final.log`、`lab-build-final.log`。 |
| `test_current_course_browser.mjs` | 1440和390两视口：首页/导入、三维载入和刷新续接、5个旧入口、5篇PDF同源可取通过。 |
| `test_pages_browser.mjs` | 1440/900/375三视口，各6类跨页、访问门及旧笔记场景通过。 |
| `test_ai_learning_guide_browser.mjs` | 1440/390两视口，等待/失败重开、显式重试、隐藏成功、上下文变化和重复请求保护通过；使用模拟响应。 |
| 本轮专项 | 1440×900、390×844均通过：各5种分子切换与复位；引用选中/取消、文本与单选刷新保存；正确R4文献笔记；AI模拟响应；正常R4拿取/确认/开盖/入液至吸液提示；记录/文献页签；保存返回与同run续接。另按正常R3流程点击P20，滚动输入10μL并确认进入drop。页面异常与HTTP错误均为0；`verify-ui.json`。 |
| 视觉覆盖 | 三个表面在1440×900、390×844、3200×2048、1582×1035/DPR2、900×900、768×844均已截图；目视核对1440/390、原生3164×2070主要界面及768宽三维卡，DOM检查其余视口的溢出和提示行数。10项对照台账见`fidelity-ledger.md`。 |
| 字节与差异 | 本轮源码只涉及上述3文件；起始1197路径核对，24项既有删除全部保持，82项受保护资产/登记字节未变；非本轮源码改动为0。并行TASK-135/136文档单独识别并保留，`integrity.json`；`git diff --check`通过（现有CRLF提示不作为失败）。 |

临时证据根目录：`/tmp/flavolab-task134-fg3gd6sn/`；临时文件不是长期科学证据登记。

## 与任务合同的偏差
修改3个界面源码，未使用8文件预算上限，也未增加镜像实现的测试。既有设计系统内小范围修正沿用真实图像/模型，无新概念图或生成资产。

专项脚本前两次错误地预期R4使用数字输入，并在确认体积后漏掉开盖动作而超时。随后读取真实状态：拿取P5 → 确认刻度1mL → 开盖 → 管尖入液 → 吸液。修正的是临时核验脚本，领域规则和断言目标没有改成宽松通过；数字输入由正常R3流程单独核验。失败原日志保留为`verify-ui.log`及`verify-ui-recheck.log`。

并行TASK-135/136的文档任务不属于本轮，保留其文件和事实条目；不计为本轮界面改动，也不擅自补写其报告。

## 数据、许可与审核门
- research_evaluation：历史候选状态保留；布局与工程通过不表示化学实验验证。
- teaching_case_review：历史审核事实不提升；没有新增教师/导师使用门槛。
- public_teaching_release：仍未通过专项发布验收；本轮未部署或发布。

## 已发现但未改的问题
手机3D卡仍使用原39dvh内部滚动设计，长内容需要滚动后操作；本轮验证可达性，不把全路线、全步骤或实体设备行为写成已全验。原有构建大chunk提示保留。

## 遗留风险、仓库与CI
本轮仅本地源码和事实文档，无暂存、提交、推送、线上服务重启或发布；未运行远程CI。起始TASK-132/133等未提交改动与删除保留。结构、科学目录、65/35评分、protocol3、存储键及动作/时间语义保持原实现。临时QA服务在收尾后停止，证据文件保留。

## 建议的下一TASK
本轮不自动启动其它TASK。
