# REPORT-076：三幕实验导入与笔记本解锁

## 对应任务
- TASK：[TASK-076](../tasks/TASK-076-three-act-introduction.md)；状态：Completed（工程验收）。
- 基线：main / 85b9b68e9dcd15ce123b83877756930e6a299c4f；原有未提交改动保留。
- 结果提交：pending；授权来源：human_direct。未提交、推送或发布。

## 改动文件与职责
| 文件 | 实际改动及用途 |
| --- | --- |
| `frontend/student/views/inquiry.js` | 前两幕按分子与制备难点重新引导；第三幕显示三篇既有研究卡、空白报告示意与实验流程；无输入或需作答门。 |
| `frontend/student/styles.css` | 实验导入独立布局、报告纸进入笔记本的动画、锁定样式与平台左右面板入场；支持窄屏与减少动态效果。 |
| `frontend/student/app.js` | 按动画状态启用第三幕笔记本和进入按钮；进入后复用第一阶段和同一本报告；禁止提前打开浮动入口；回看保留进度。 |
| `frontend/student/navigation.js`、`frontend/student/views/pages.js` | 直达阶段/报告和首页入口遵守导入完成状态；旧第四幕URL按进度恢复，不删除旧数据。 |
| `tests/test_intro_journey_browser.mjs`、`tests/test_navigation.mjs` | 新增三视口真实动画、减少动态效果、路径门禁、重看/旧档和草稿测试，以及状态机访问断言。 |
| `tests/test_homepage_browser.mjs`、`test_notebook_modal_browser.mjs`、`test_notebook_browser.mjs`、`test_pages_browser.mjs`、`test_navigation_chrome_browser.mjs` | 将现有浏览器回归改为先完成三幕再进入第一阶段；保留首页、报告、跨页和侧栏原有检查。 |
| `ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`、`docs/design/interface-system.md`、`frontend/student/README.md`、任务/报告索引及本合同/报告 | 职责、合同和实际结果记录；`docs/design/current-experiment-user-journey.md`仅更新快照提示，保留原有批注素材正文。 |

## 实际操作与观察
1. 第一幕继续展示原有分子和结构工具，右侧解释目标；第二幕继续展示原有文献配图和来源，右侧提出制备问题。
2. 第三幕的三张卡直接投影现有作者、路线和机制示意；空白报告为CSS示意，不挂载报告输入。报告纸动画约2.8秒，结束时开放图示笔记本和“进入虚拟实验平台”；图示笔记本同时进入平台并打开原有报告，普通按钮先进入平台。动画取消或减少动态效果时仍可继续。
3. 三幕中实验侧栏隐藏，右下笔记本及导师禁用；完成后首阶段左右面板入场。原`run.exploration.step=4`继续作为完成状态，动画过程为临时展示状态；重看不会降低完成进度。
4. `#/intro/4`是旧地址兼容入口，按完成情况转到当前阶段或已到达的导入幕；未完成时`#/stage/1`、`#/notebook`和任务地址显示锁定页。报告、论文阅读笔记和路线选择不因重看而清空。
5. 实际8766服务读取同一工作树静态资产，无需重启服务；未改服务、网络、模型或后端。

## 验证
| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| `FRONTEND_URL=http://127.0.0.1:8766/ ... node tests/test_intro_journey_browser.mjs` | 81/81；1536×960、1280×720、390×844，含真实动画前/后、减少动态效果及中途切换、直达门禁、旧URL、重看、手机点击笔记本与草稿；无相关控制台/页面错误。截图与清单位于`/tmp/flavoglycolab-task-076/live-final/`。 |
| `... node tests/test_pages_browser.mjs` | 临时public服务8786，578/578、0应用错误、0外部请求；4条WebGL性能警告。 |
| `... node tests/test_navigation_chrome_browser.mjs` | 临时public服务8786，289/289；三路线、桌面/矮屏/窄屏、侧栏、入口与器材几何，0应用错误。 |
| `... node tests/test_notebook_modal_browser.mjs` | 131/131；四视口报告、五页签、PDF、草稿、打印与导出。 |
| `... node tests/test_homepage_browser.mjs` | 46/46；三视口新建、取消、续接与草稿保留。 |
| `... node tests/test_submission_browser.mjs` | 19/19；已有评价、草稿与历史记录流程。 |
| `QA_ROUTES=R1 QA_WIDTHS='[[1280,720]]' ... node tests/test_notebook_browser.mjs` | 26/26；一条路线完整报告与器材流程，模型回复为受控测试响应。 |
| `npm test` | Node工程测试174/174。 |
| `python3 scripts/dev.py check` | public Python共89项：85通过、3项显式research跳过、1项既有服务端文献百分数输出守卫失败；未声称全量通过。该命令因Python失败未继续Node，Node另行`npm test`通过。 |
| `python3 -m unittest tests.test_governance` | 闭环后9/9通过。 |
| 8766静态资产SHA对照 | `app.js`、`styles.css`、`views/inquiry.js`、`navigation.js`、`views/pages.js`与工作树5/5一致。 |
| 预算外SHA | 执行前376个预算外tracked/untracked文件字节核对，0变化；快照在`/tmp/flavoglycolab-task-076/baseline.sha256`。 |

浏览器插件本会话未提供，按前端测试技能使用仓库已有Playwright及Chromium；系统Node 18不能运行当前Playwright，改用本机已有Node 22，未安装依赖。桌面截图可见第三幕动画前/后和入场后面板，手机截图可见纵向卡片及入口。

## 与任务合同的偏差、失败与重试
- 首次侧栏几何回归发现引导右卡与入口间距多8px；已调整并重跑，侧栏专项289/289。
- 首次治理检查发生在同号报告创建之前，因合同/报告尚未成对而失败；补齐报告后治理复测9/9通过。
- public全量检查还复现已在REPORT-070登记的服务端文献百分数输出守卫失败；本任务不修改后端或评分以掩盖该问题。R3既有满分断言限制见REPORT-074，本任务没有将其声明为通过。

## 数据、许可与审核门
- `research_evaluation`：历史候选与工程通过，不代表独立化学实验验证；真实观测仍为空。
- `teaching_case_review`：22/22案例仍待教师审定，无具名批准。
- `public_teaching_release`：not_started；无新的公开许可或发布。
- 未修改来源原件、原始哈希、许可、科学数值或报告状态；三篇卡片只投影现有内容。

## 遗留风险、仓库与CI
浏览器验证为Chromium与模拟视口，未测Safari/Firefox、课堂并发、真实模型质量或教学效果。外部出版方权利状态和三个审核门不因本次UI测试变化。工作树已有多项未提交成果，本次未提交/push，未运行远端CI。

## 建议的下一TASK
由所有者决定后续动线或服务端文献百分数守卫的处理；不自动实施。
