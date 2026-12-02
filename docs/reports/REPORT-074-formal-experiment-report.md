# REPORT-074：正式实验报告与探究留白

## 对应任务
- TASK：[TASK-074](../tasks/TASK-074-formal-experiment-report.md)。状态：Completed（报告页及集成完成；既有R3评分失败单列）。
- 基线：main，85b9b68e9dcd15ce123b83877756930e6a299c4f。
- 结果提交：pending，未提交、未push、未触发CI。
- 授权：human_direct，2026-10-29用户明确要求正式实验报告、标题字号/粗体、学生探究留白，删除所指出的管理文案。

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动 |
| --- | --- | --- |
| 报告投影 | frontend/student/experiment-notebook.js | 连续报告、条件表、署名留白、结果与讨论、集中参考文献；正文外设置/核对/评价；正式报告Markdown与复用正文的打印视图，完整记录导出仍保留 |
| 报告外观 | frontend/student/experiment-notebook.css | 单栏纸面宽度、分级字号/粗体、正文/留白、表格、移动适配与A4打印；不改文献页或全站外观 |
| 事件编排 | frontend/student/app.js | 保存署名，正文与设置中的同字段即时同步（含自拟组别），接入报告导出及打印；已有确认与终稿服务继续沿用 |
| 报告状态 | frontend/student/notebook-state.js | 可选空白reportInfo、旧档恢复、终稿快照；署名修改使终稿失效，保留执行计划 |
| 换路线 | frontend/student/lab-state.js | 仅增加一行，在既有换路线分支保留署名信息 |
| 状态和页面守卫 | tests/test_notebook_state.mjs、test_notebook_modal_browser.mjs | 旧档/署名/终稿失效、文本转义、导出分离；连续正文、字体层级、空白、五页切换/刷新、同步字段、正文打印与导出 |
| 流程回归 | tests/test_notebook_browser.mjs、test_submission_browser.mjs、test_pages_browser.mjs | 适配集中设置和非折叠正文；旧批注保存且不再提供请求入口，计划/提交/离线评阅及跨页回归；原R3满分断言保留 |
| 规范与闭环 | ARCHITECTURE.md、STATE.md、PROGRESS.md、frontend/student/README.md、docs/design/interface-system.md、docs/tasks/README.md、docs/reports/README.md及TASK/REPORT-074 | 当前职责与操作说明、验证结果、独立状态门 |

以本轮开始时的401文件SHA基线识别改动，避免把先前未提交的TASK-064—073成果算作本任务。384/384范围外文件字节一致；没有覆盖旧工作。

## 实际操作与参考核对

只读提取并查看附件《Expt 4 疏水作用色谱分离纯化alpha-淀粉酶.pdf》，3页。格式参考来源标识为task074-report-format-reference；附件SHA256：`67c9443d412cd8f873fae4a931211c01c57697d637462b48ff169bbf3cdd53e2`，结束时一致。原定位为本次用户附件；未复制附件、个人信息、测量数据、图表或品牌进仓库，也不建立运行时外部路径依赖。

| 参考与用户要求 | 实现证据 | 差异/理由 |
| --- | --- | --- |
| 实验题目、署名、实验目的、原理、方案、结果处理、讨论结论和参考文献 | 报告首个页签具备对应结构；基础说明与学生填写区域相间 | 标题与内容使用本项目主题，不挪用淀粉酶实验的科学内容 |
| 标题与正文主要通过字号/粗体区别 | 桌面标题28px、节标题21px、正文16px；手机23/20/16px；黑色标题、宋体风格正文 | 在线填写采用单栏以便编辑和手机阅读，未复制PDF的两栏布局或机构页脚 |
| 不出现“我的记录”、逐节来源标签、“证据计划”、批注请求 | 正文无上述文本、checkbox、fieldset或折叠章节；70项专项含DOM与视觉证据 | 必要的三处来源关联与既有预习自查移至正文外“实验设置”，仍需本人主动填写，未暗中赋分 |
| 部分内容留空供探究 | 目的/原理基础说明已给，路线依据、体系、假设、条件、计算、方法与结论保留输入留白 | 讨论栏目从开始即可草拟；提交仍要求原先实际操作与文献分析，不因填写模板跳过流程 |
| 真正可用的报告输出 | Markdown与打印保留当前署名、正文、表格、计算、参考文献及留白 | 完整记录JSON/Markdown与离线评阅包继续保存指纹、版本、批注、动作和评分，未删除历史事实 |

现有两条源文关联不足以保留第04项目标，因此集中设置保留路线比较、反应体系、反应条件三处引用关联。内部条件代码在正文以已有文献条件的中文选项显示，仍可通过“自拟条件”填写其它方案。没有自动填入学生条件、结果或结论。

## 验证

环境：实际本项目服务`http://127.0.0.1:8766/`；隔离浏览器上下文，默认public资产，无私有数据前置。Browser plugin not available，使用已有Playwright、Node 22.23.2及本机已安装Chromium 1243；未安装依赖。AI为受控回复，只核验工程交互。

浏览器命令共同前缀为：

```sh
FRONTEND_URL=http://127.0.0.1:8766/ \
CHROMIUM_EXECUTABLE=/home/ljx/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome \
QA_OUTPUT=/tmp/flavoglycolab-task-074/<suite> \
/home/ljx/.local/bin/node <script>
```

| 命令/检查 | 分母、真实结果及证据 |
| --- | --- |
| `PATH=/home/ljx/.local/bin:$PATH npm test` | 最终173/173通过，含新增署名/旧档/终稿/转义与导出测试；`/tmp/flavoglycolab-task-074/node-tests-final.log` |
| `tests/test_notebook_modal_browser.mjs` | 最终70/70，1536×960、1280×720、390×844；五页顺序、键盘、PDF、草稿/署名恢复、字段双向同步、排版、空白、导出、打印通过；0应用错误，截图及PDF见`modal-final/` |
| `tests/test_submission_browser.mjs` | 18/18，计划偏差守卫、旧批注保持/正文不发送批注请求、存储失败仍可导出/打印、异步终评防重/陈旧响应、人工草稿保持、离线包与旧记录升级通过；0页面错误；`submission/` |
| `QA_ROUTES=R1,R2 tests/test_notebook_browser.mjs` | 150/150，两路线×三视口从预习、实际器材、文献分析到终稿；R2既有冲突保守计95分；0应用错误；`r1-r2/` |
| 默认全路线`tests/test_notebook_browser.mjs` | R1/R2完成；R3在既有满分断言失败。未修改原断言或评分规则；不能据此称全路线满分验收通过 |
| `/tmp/flavoglycolab-task-074/r3-diagnostic.mjs`，`QA_ROUTES=R3` | 临时脚本仅把R3预期总分设为已知99以走完其余流程；三视口74/74通过。三次实际均99/100且terminated=false，与REPORT-070既有第16项少1分一致。该诊断不替代原套件通过 |
| `tests/test_pages_browser.mjs` | 572/572，0应用错误、0外站依赖；4条分子页面WebGL ReadPixels性能提示，非报告页异常；`pages/results.json` |
| `python3 -m unittest discover -s tests -p test_governance.py` | 9/9通过；TASK/REPORT配对、职责与现行治理守卫成立 |
| 页面基本健康 | 正确URL/标题、有真实内容、无错误覆盖、无应用错误、桌面/手机截图、填写→切页→重开→刷新→导出/打印交互均通过 |
| 实际服务文件SHA | experiment-notebook.js/CSS、app.js、notebook-state.js、lab-state.js共5/5与磁盘一致；未重启或修改服务 |
| 来源与范围 | 附件SHA一致，384/384范围外SHA不变；`integrity.json` |

截图与临时证据统一在`/tmp/flavoglycolab-task-074/`，不进入Git或运行依赖。`report-blank-1536.png`、`report-blank-390.png`展示未预填学生作答的最终界面；`modal-final/report-print.pdf`核验纯报告打印。

## 偏差、失败与修复

1. 系统默认Node为18，不满足已安装Playwright要求；切换已有Node 22。Playwright默认期待Chromium 1248而本机已有1243，显式选择已有浏览器后运行。未下载依赖。
2. 新增署名状态测试首次未填终稿五字段导致1/173失败，补足测试夹具后173/173通过；没有放宽产品门禁。
3. 视觉首检发现旧模态CSS覆盖纸面宽度，已限定报告选择器优先级，桌面恢复受限行宽、手机保持单栏。打印已查看页面图像与文本。
4. 实施发现换路线重新建立笔记本会清掉新增署名字段，编辑前将lab-state.js的一行必要衔接纳入合同并验证。不是对路线/评分规则的扩展。
5. R3的既有评分失败单列，未越界修复或通过删除断言掩盖。

## 数据、许可与审核门
- research_evaluation：历史候选/文献参照；未新增化学观测或独立实验验证。
- teaching_case_review：22/22待教师审定，0批准；模板与机器交互通过不等于教师审定。
- public_teaching_release：not_started；未发布、未变更授权或公开数据范围。

## 已发现但未改的问题、风险与CI
R3原生前处理的terminated标记与现行第16项计分问题仍在。正式教师身份、真实实验数据、完整模型质量、实体设备、其它浏览器与纸质打印机未验收。新增署名字段跟随本机实验记录与用户主动导出，无新网络提交入口。当前main保留先前及本轮未提交改动，未push/CI；未修改服务配置、数据或科学规则。

## 后续
本次报告页范围完成；未自动启动下一TASK。
