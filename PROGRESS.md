## 2026-12-07 · TASK-144 GitHub同步

已将当前项目树及既有TASK-132—143记录同步到公开仓库 `juliusloon/FlavoLab`。以非强制合并保留双方历史，GitHub `main` 与本地主线一致；科学、教学和公众发布门不变。未运行产品测试或核验CI，详见[REPORT-144](docs/reports/REPORT-144-github-sync.md)。

## 2026-12-05 · TASK-143 完整链路展示版

以Mpro与异槲皮苷文献为案例，完成26页新版介绍和实际渲染PDF。前段增加靶点、候选与证据判断，后段增加自动化与检测反馈展陈。旧版原字节保留。见[REPORT-143](docs/reports/REPORT-143-target-to-synthesis-presentation.md)。

## 2026-12-05 · TASK-142 源程序DOCX自动折行修复

完成原文保留的60页源程序及同字节“源代码.docx”交付文件。2639段逐字符匹配、60页实际渲染、每页50—53行、变量完整显示及4种错误变异拦截通过；产品源码、说明书、申请表及归档不变。见[REPORT-142](docs/reports/REPORT-142-copyright-source-native-wrap.md)。

## 2026-12-04 · TASK-141 软著源码去AI化与重导出

只读审计364/364闭合后获human_direct授权执行。Tier1修复生成器/校验器（run级分页、90列词元折行、每页≥50非空行且≤62显示行、末页真实结尾、校验期望值取自人工批准表而非自产manifest、stamp_pages幂等守卫）；Tier2/3由17区干净代理组执行行为保持去AI化，独立怀疑者17/17 pass、0违规；跨区共享叶子（I-17/I-19、G-20/G-21、M-14 instruction.ts、N F28、I-18）由编排者亲做。编排者亲验并修复3个lab3d测试回归（同步11处调用点，断言字节不变）、sop.ts TS2322、P区缩进误匹配、.vue模板核验假阴性。闭包扩至370文件/45,311行，重建快照zip→build→便携LO渲染→validate（passed）→申请表，02表/03:67/README同步。说明书刻意保留Dec-3字节与21页PDF。冻结/承重/红线与100个.vue模板字节级零改动，范围溢出0，三门不变，未commit/push。另批清单见报告。见[REPORT-141](docs/reports/REPORT-141-copyright-source-deai.md)。

## 2026-12-03 · TASK-140 项目介绍PPT更新

完成22页新版介绍PPT、PDF和页面预览；五文献及课程现状核对，全部页面实际渲染、361段文字匹配通过。本地材料保留，未发布。见[REPORT-140](docs/reports/REPORT-140-project-introduction-ppt.md)。

## 2026-12-03 · TASK-139 首页垂直居中

完成主体整体居中并发布；仅运行四视口与发布字节简要验证，未扩大范围。见[REPORT-139](docs/reports/REPORT-139-home-vertical-center.md)。

## 2026-12-03 · TASK-138 首页视觉重心

完成首页比例、对齐和自适应画布调整并发布。按用户要求收尾，未扩大范围；见[REPORT-138](docs/reports/REPORT-138-home-visual-balance.md)。

## 2026-12-03 · TASK-136 三份软著DOCX与排版核验

完成21页说明书、60页源程序和4页申请表；实际渲染核对85页名称/页码、源程序逐页至少50行、普通说明正文至少30行及17张当前截图。原件和先前阶段报告保留，见[REPORT-136](docs/reports/REPORT-136-copyright-docx-refresh.md)。

## 2026-12-03 · TASK-137 全仓检查与网页更新

补齐真实阶段报告后默认检查通过；现行门户与三维已发布到8766/80/8769，学校域名和校园网桌面/手机复验通过。旧资产和回滚副本保留，真实学生数据未用于QA写入。见[REPORT-137](docs/reports/REPORT-137-governance-and-ui-deployment.md)。

## 2026-12-03 · TASK-134 按截图精修布局

完成首页、方案依据和3D操作卡三处标注调整。桌面与手机专项通过，分子切换/复位、草稿保存、文献入口、台内操作及续接均可用。已由TASK-137部署；验证与边界见[REPORT-134](docs/reports/REPORT-134-annotated-interface-layout.md)。

## 2026-12-03 · TASK-135 软著材料Markdown更新

完成三附件逐项核对及四份Markdown：更新总览、说明书、源程序说明和申请表。当前主仓源码快照364文件/36,834行，附完整清单和可执行复算方法；正文以现行课程与已实现架构为准。见[REPORT-135](docs/reports/REPORT-135-copyright-markdown-refresh.md)。

## 2026-12-03 · TASK-133 审计后精修与复验

完成四类门户精修和新增 AI 异步行为回归。独立质疑发现的失败重开重复请求已由主会话修复、复验关闭；两个条件 3D 候选保留空实施结果。当前源码、暂存构建及隔离浏览器验证见 [REPORT-133](docs/reports/REPORT-133-audited-ui-refinements.md)，现已由TASK-137部署。

## 2026-12-03 · TASK-132 冗余清理与复核

完成退役代码清理、五组浏览器脚本合并和独立复核。当前课程、3D 会话续接、旧入口和跨页笔记通过暂存浏览器验证。历史对照的运行条件记录在 [REPORT-132](docs/reports/REPORT-132-audited-clutter-cleanup.md)。

## 2026-12-02 · TASK-131 FlavoLab 更名

完成平台品牌、软件包和引用更新，工作区迁至 `/home/ljx/FlavoLab`。线上课程及同源集成已复测，更名前的浏览器实验记录可续接。见 [REPORT-131](docs/reports/REPORT-131-flavolab-rename.md)。

## 2026-12-02 · TASK-130 Vue 工作区闭合与旧副本退役

完成现行 Git 基线、公开及研究回归、研究包和冷归档本地化。四个旧目录已移除，8768 已退役，现行站点复测可用。见 [REPORT-130](docs/reports/REPORT-130-vue-workspace-consolidation.md)。

## 2026-11-21 · TASK-129 两个主探究与课程总评

完成两组主探究提交、百分制显示、课程总评和独立浏览器教师评阅。见 [REPORT-129](docs/reports/REPORT-129-course-portfolio.md)。

## 2026-11-21 · TASK-128 结果页评分显示

完成桌面与手机评分显示，以及 3D 到结果的完结验证。见 [REPORT-128](docs/reports/REPORT-128-visible-result-grade.md)。

## 2026-11-21 · TASK-127 65 分基础与 35 分评阅

已发布 65 分基础成绩、35 分文字评阅和教师确认。见 [REPORT-127](docs/reports/REPORT-127-course-score-100.md)。

## 2026-11-21 · TASK-126 AI 引导学习

8766 上线统一问答辅导，完成浏览器和线上模型验证。见 [REPORT-126](docs/reports/REPORT-126-ai-learning-guide.md)。

## 2026-11-21 · TASK-125 实验流程评分

8766 发布流程评分，完成四路线量规和教学界面回归验证。见 [REPORT-125](docs/reports/REPORT-125-workflow-course-grading.md)。

## 2026-11-21 · TASK-123 课程评分与 AI 复核

8766 上线后台基础评分首版并完成真实模型验证。见 [REPORT-123](docs/reports/REPORT-123-course-grading.md)。

## 2026-11-20 · TASK-122 AI 导师来源校验

8766 导师来源校验问题已修复并完成浏览器验收。见 [REPORT-122](docs/reports/REPORT-122-tutor-origin-port.md)。

## 2026-11-20 · TASK-119 核心架构展示图

完成只含主要模块与连线的三栏 SVG 与 PNG。见 [REPORT-119](docs/reports/REPORT-119-core-development-diagram.md)。

## 2026-11-20 · TASK-118 三系统开发架构图

完成原风格 SVG 和 PNG 预览，核对 8766 同源入口与五文献候选读取。见 [REPORT-118](docs/reports/REPORT-118-flavoretro-development-diagram.md)。

## 2026-11-20 · TASK-116 文献问答笔记

8766 已上线五篇文献问答、独立保存及教师阅览。见 [REPORT-116](docs/reports/REPORT-116-literature-question-notes.md)。

## 2026-11-20 · TASK-117 完整 FlavoRetro 工作台经 8766 接入

同源导航和教学图修复已上线。完成公网 HTTP 探测、课程内实时搜索、历史回放和五条虚拟实验入口验收。见 [REPORT-117](docs/reports/REPORT-117-full-flavoretro-8766.md)。

## 2026-11-20 · TASK-114 R1 全文在线阅读

8766 已上线 R1 全文及原文页码跳转。见 [REPORT-114](docs/reports/REPORT-114-r1-fulltext.md)。

## 2026-11-20 · TASK-112 R1 在线阅读器与教学导读

8766 已上线 R1 教学导读及页码跳转。见 [REPORT-112](docs/reports/REPORT-112-r1-reader-teaching-guide.md)。

## 2026-11-20 · TASK-111 在线文献引导与教师阅览

8766 已上线供审阅，完成线上报告、文献、评阅和 3D 台衔接检查。见 [REPORT-111](docs/reports/REPORT-111-guided-notebook-teacher-view.md)。

## 2026-11-20 · TASK-110 现行实验记录本审阅版

8766 已上线供审阅，完成线上报告、文献、评阅和 3D 台衔接检查。见 [REPORT-110](docs/reports/REPORT-110-course-notebook-review.md)。

## 2026-11-20 · TASK-105 现行课程实验记录本

8766 线上完成现行记录本接入、旧入口兼容和同源档案导出验证。见 [REPORT-105](docs/reports/REPORT-105-current-course-notebook.md)。

> TASK-096（2026-11-18）：用户要求撤回A8，8769已按备份恢复A7；加样弹窗撤下。源/运行与A7冻结清单逐项匹配，A8证据和旧哈希保留，实验记录不清空；9/55严格关闭、整体继续。

## 2026-11-19 · TASK-103 3D 实验台全视口上线

画布四边、悬浮控件、区域查看、实际操作与存档续接均通过在线验收。 见 [REPORT-103](docs/reports/REPORT-103-full-viewport-3d-bench.md)。

## 2026-11-19 · TASK-104 封面内容及工具栏调整

8769 直接显示两组说明，隐藏首页学习进展及底部工具，左右边界与引导第一幕对齐。线上七视口、12 种侧栏状态和五种分子切换通过。见 [REPORT-104](docs/reports/REPORT-104-cover-inline-content.md)。

## 2026-11-19 · TASK-102 封面仅保留边距调整

8769 按用户指令恢复原封面内容和折叠方式，保留与引导第一幕对齐的左右边距。见 [REPORT-102](docs/reports/REPORT-102-cover-insets-only.md)。

## 2026-11-19 · TASK-101 封面内容直显

8769 直接显示研究背景和分子解读及来源。封面边距与引导第一幕对齐，七视口实测通过。见 [REPORT-101](docs/reports/REPORT-101-cover-content-and-insets.md)。

## 2026-11-19 · TASK-100 共享课程与 3D 外壳

8769 完成共享外壳与嵌入式 3D 地图导航。桌面和手机实测通过，五条标准路线可启动。 见 [REPORT-100](docs/reports/REPORT-100-unified-course-shell.md)。

## 2026-11-19 · TASK-099 封面布局

8769 双栏封面及单栏适配上线，槲皮素三维加载恢复。线上六视口、封面交互与门户单元测试通过。见 [REPORT-099](docs/reports/REPORT-099-cover-layout.md)。

## 2026-11-19 · TASK-098 合成难点、逆合成和实验路线的连续引导

从“开始学习”依次进入分子结构、合成难点、自研 FlavoRetro 和基于五篇文献的虚拟实验路线。8769 双视口实测和导航单测通过。见 [REPORT-098](docs/reports/REPORT-098-retrosynthesis-in-learning-journey.md)。

## 2026-11-19 · TASK-097 逆合成教学接入

8769 的首页和实验任务页已加入逆合成演练。真实 MCTS 的五篇候选经 8877 原工作台进入当前课程标准实验。两个视口覆盖五个交接，桌面核验五套三维台启动。见 [REPORT-097](docs/reports/REPORT-097-flavoretro-course-entry.md)。

> TASK-096 A8（2026-11-18）：8769化学加样改为按物料区分的交互示意，10项物料、65次示意交互。R1/R2主线189/63宏动作通过；3D553、桥4通过；线上恢复/视口/键盘10项、两比较和旧R1中断恢复通过。用量仍未知，旧修订保留，总体9/55严格关闭、持续执行。详见REPORT-096。

> TASK-088（2026-11-15，完成）：lyw 3D 实验室同源原生托管 /lab3d/；FlavoRetro 服务运行并链接；主页按教学方案创新重设计（五路径搜索/比较工作区），088 验收 21/21。

## 2026-11-16 · TASK-094
保留首页，完成四条主路线与工程菌拓展的任务—准备—三维—结果—比较衔接；逆向设计预留。新流程 11/11、历史状态 129/129、三维 500/500、完整浏览器 16/16；23 项原任务数值与来源相同。浏览器本地保存与导出，未声明全部模型/机理验收。见 REPORT-094、ADR-0017。


> TASK-086（2026-11-15，完成）：前端全面组件化——9 个页面 + 外壳组件全部迁移并通过 216 项 parity；引擎副本退役为路由/动作内核。

> TASK-087（2026-11-15）：软著登记材料三份（申请表/说明书/源程序）已生成于 docs/copyright/，占位字段待用户补齐。

> TASK-086（2026-11-15）：Vue 组件化改造启动——引擎接缝 + 首个页面（#/records）迁移为 SFC 并通过双 parity 门禁；后续页面队列见 REPORT-086。

> TASK-085（2026-11-15）：现有前端整体移植至 Vue 架构并由 `/` 提供，parity 47/47、截图像素一致；/lab/ 保留为兼容入口。3D 整体导入仍未完成。

> TASK-084（2026-11-15）：8769 内网入口已启动并完成本机 HTTP/浏览器检查；外部设备可达性未测。

> TASK-083（2026-11-15）：Vue 门户、外链与无导师审核门槛已实现；旧实验区全面 Vue 迁移和 3D 整体导入未完成。验证及失败见同号报告。

# FlavoLab 里程碑与阻断

- 2026-11-13：[TASK-082](docs/tasks/TASK-082-platform-integration-homepage.md)部分完成分子首页、3D外部入口及FlavoRetro本机运行；台体/记录集成与受限服务的安全访问仍未完成，见[REPORT-082](docs/reports/REPORT-082-platform-integration-homepage.md)。

- 2026-11-10：[TASK-081](docs/tasks/TASK-081-preparation-comparison-simplification.md)完成预习笔记本直接入口、展开的 Pei 示例与论文对照精简；验证见[REPORT-081](docs/reports/REPORT-081-preparation-comparison-simplification.md)。

- 2026-11-10：[TASK-080](docs/tasks/TASK-080-guided-notebook-settings.md)完成预习动线引导、笔记本对照与报告卡片、论文解读及设置分组；验证与限制见[REPORT-080](docs/reports/REPORT-080-guided-notebook-settings.md)。

- TASK-079 部分完成：开发阶段预览与恢复通过专项验证；文献/计划/操作/报告门槛未全部覆盖，详情见 REPORT-079。

截至2026-10-29。当前事实以[STATE](STATE.md)为准；此处只记录阶段成果和阻断。工程完成不等于科学、课程或公众发布完成。

2026-10-29：[TASK-078](docs/tasks/TASK-078-three-paper-guided-reports.md)完成三篇独立实验的阅读解锁、计划/器材/分析存档和最终比较，保留历史报告；实际8766桌面/手机三路线流程及导师正负例实测见[REPORT-078](docs/reports/REPORT-078-three-paper-guided-reports.md)。新评分量规和三个审核门仍待独立审定。

2026-10-29：[TASK-077](docs/tasks/TASK-077-intro-animation-and-launchers.md)恢复三路线主题色，完成真实空白报告缩略图入笔记本、笔记本与AI导师落入右下入口的动画，并统一入口定位；实测与限制见[REPORT-077](docs/reports/REPORT-077-intro-animation-and-launchers.md)。

2026-10-29：[TASK-076](docs/tasks/TASK-076-three-act-introduction.md)完成分子、合成难点、实验计划三幕及报告入笔记本动画，进入实验后再显示历程/面板；旧地址与记录兼容，验证和已知public检查限制见[REPORT-076](docs/reports/REPORT-076-three-act-introduction.md)。

2026-10-29：[TASK-075](docs/tasks/TASK-075-report-notebook-columns.md)完成报告左栏、目录与工具右栏，沿用PDF页比例和窄屏布局；目录定位、双栏滚动保持、填写/提交及打印导出实测见[REPORT-075](docs/reports/REPORT-075-report-notebook-columns.md)。未提交/push，三个审核门不变。

2026-10-29：[TASK-074](docs/tasks/TASK-074-formal-experiment-report.md)完成首个页签的正式报告排版、探究留白及正文打印/导出，五页与存档/提交继续可用。桌面/手机验收及既有R3计分限制见[REPORT-074](docs/reports/REPORT-074-formal-experiment-report.md)；未提交/push，三个审核门不变。

2026-10-28：[TASK-071](docs/tasks/TASK-071-homepage.md)完成首页、六阶段介绍、开始／续接和设置记录入口；保留确认及状态门，首页与跨页验证见[REPORT-071](docs/reports/REPORT-071-homepage.md)。

2026-10-28：[TASK-073](docs/tasks/TASK-073-panel-above-launchers.md)按用户纠正将两类桌面右卡置于并排入口顶边上方16px，修复矮窗口撑高及窄屏底部入口重叠；实际8766交互282/282、跨页572/572、笔记本49/49、R1/R2流程150/150及Node171/171，见[REPORT-073](docs/reports/REPORT-073-panel-above-launchers.md)。

2026-10-28：[TASK-072](docs/tasks/TASK-072-navigation-docks.md)完成Logo确认／折叠、步骤条原位展开及笔记本与导师并排；桌面、手机和真实操作回归见[REPORT-072](docs/reports/REPORT-072-navigation-docks.md)。并行首页任务的全量检查限制另列；未提交/push。

## 实验笔记本里程碑

2026-10-27：[TASK-070](docs/tasks/TASK-070-report-first-notebook-page.md)将实验报告改为笔记本图标面板中的第一个页签，保留四个文献页面与同一报告状态；桌面/手机入口与保存接线已验证。全量检查中的既有后端守卫失败、R3少计1分及实测分母均见[REPORT-070](docs/reports/REPORT-070-report-first-notebook-page.md)，未提交/push，未启动下一任务。

2026-10-27：[TASK-069](docs/tasks/TASK-069-experiment-notebook-literature-analysis.md)已完成贯穿预习、计划、实际演练、文献分析与终稿的同一份实验笔记本；全部旧题审计与差异化探究、62叶级图表/88目录条目、66/12/22最终评价已接入。public及实际8766验收见[REPORT-069](docs/reports/REPORT-069-experiment-notebook-literature-analysis.md)，前序成果保留，未提交/push。原文冲突、教师审定和公众发布仍是独立边界；不自动开始下一TASK。

## 近两天：三项Web改进

| 管理任务 | 里程碑成果 | 状态与证据 |
| --- | --- | --- |
| 054 页面与交互统一 | 可恢复的子页面、共享组件与文案、侧栏/三栏布局、导师入口统一 | 工程成果已归并（文档验收）；[REPORT-054](docs/reports/REPORT-054-web-interface-consolidation.md) |
| 055 文献阅读与分子学习 | 三论文图文、速览与任务合页、笔记本/PDF、五分子与通行入口 | 工程成果已归并（文档验收）；[REPORT-055](docs/reports/REPORT-055-web-reading-molecule-consolidation.md) |
| 056 流程稳定性与验收 | 异步评价/草稿一致性、分步分析/条件/操作反馈，管理入口归并 | 工程成果已归并（文档验收）；[REPORT-056](docs/reports/REPORT-056-web-reliability-management-consolidation.md) |

覆盖2026-10-24—25的17项执行记录，完整编号映射与原件见[任务索引](docs/tasks/README.md#原任务对应表)。原报告保留历史验证和失败，里程碑不再逐项堆叠重复验收数字。

2026-10-25交付：三项Web改进及管理归并已随227523e同步public/main；工作树/干净检出与326文件公开核验通过，CI及同步事实见[REPORT-057](docs/reports/REPORT-057-web-improvements-git-sync.md)。

## 本次页面调整

2026-10-27：[TASK-068](docs/tasks/TASK-068-expanded-bench-canvas.md)完成大场景/Logo底边对齐、操作提示和继续按钮归右栏、删除指定短行/放大入口，并修复场景拖动选字。实际8766专项459/459、完整public流程1596/1596、提交/评分和治理通过，未提交/push；见[REPORT-068](docs/reports/REPORT-068-expanded-bench-canvas.md)。

2026-10-27：[TASK-067](docs/tasks/TASK-067-native-bench-panels.md)完成原生三栏移植、共享配色/尺寸和模块职责、左栏/步骤互斥与hover/键盘/触屏菜单，移除指定冗余文案和内嵌页面覆盖样式。实际8766专项427/427、完整public流程1596/1596、提交/评分回归通过；既有测试偏差另列，未提交/push。见[REPORT-067](docs/reports/REPORT-067-native-bench-panels.md)。

2026-10-26：[TASK-066](docs/tasks/TASK-066-bench-sidebar-panels.md)完成操作期共享侧栏宽度与默认收起、独立实验步骤、五个局部入口删减及仪器/文献说明归并，第2/6部分对照入口移除、操作条统一绿色；操作台专项与实际8766各181/181、完整流程1596/1596通过，未提交/push。另有三项既有测试偏差，详见[REPORT-066](docs/reports/REPORT-066-bench-sidebar-panels.md)。

2026-10-26：[TASK-065](docs/tasks/TASK-065-student-scoring.md)完成20/40/40百分制形成性评分、AI语义分档、三路线操作计分、明细与导出；工程、浏览器及真实模型三类答案探针通过，8766已加载评分协议。量规和成绩仍待教师复核，未提交/push。见[REPORT-065](docs/reports/REPORT-065-student-scoring.md)。

2026-10-26：[TASK-064](docs/tasks/TASK-064-v53-interactive-bench.md)完成附件V5.3操作台与第2–4阶段融合，三路线、左右栏、24项主线和存档/导出衔接通过工程检查；仍为待教师审定的流程演练，无真实观测，未提交/push。见[REPORT-064](docs/reports/REPORT-064-v53-interactive-bench.md)。

2026-10-26：[TASK-063](docs/tasks/TASK-063-bottom-card-notebook-tutor-entry.md)按所有者澄清将内容高度问答卡改为底边衔接笔记本入口，同时补齐论文modal上方的可点击AI导师图标；保留062排版/删减，见[REPORT-063](docs/reports/REPORT-063-bottom-card-notebook-tutor-entry.md)。

2026-10-26：[TASK-062](docs/tasks/TASK-062-content-height-floating-tutor.md)完成内容高度问答卡、移除导入快捷入口、导师覆盖浮层及论文阅读排版/删减。8766专项和跨页、临时public完整流程验证通过；未重启常驻服务或提交/push，三个审核门不晋级。见[REPORT-062](docs/reports/REPORT-062-content-height-floating-tutor.md)。

2026-10-25：[TASK-061](docs/tasks/TASK-061-panel-height-sidebar-sync.md)完成主线/历程联动折叠、纯图标更多及双栏纵向对齐；桌面右卡与论文笔记本保持16px，窄屏维持流式。public工程、完整实验/跨页/四任务专项及折叠几何实测通过，8766静态字节一致，未重启服务或提交/push；见[REPORT-061](docs/reports/REPORT-061-panel-height-sidebar-sync.md)。

2026-10-25：[TASK-060](docs/tasks/TASK-060-task04-content-layout.md)完成任务04重复文案删减，短说明/路线选择置于主面板论文卡片上方，右侧只保留问题与作答；实际LAN专项244项通过，未操作服务或提交/push，见[REPORT-060](docs/reports/REPORT-060-task04-content-layout.md)。

2026-10-25：[TASK-059](docs/tasks/TASK-059-case-route-flow.md)完成案例与路线四任务及总结页调整；首次路线选择移至04，01—03成为共通学习，初选R2/R3不再重走流程。public工程、完整实验/跨页/专项及异步浏览器验收通过，8766恢复既有托管并加载新评价目标，未提交/push；实测与旧记录边界见[REPORT-059](docs/reports/REPORT-059-case-route-flow.md)。

2026-10-25：[TASK-058](docs/tasks/TASK-058-route-tasks-single-page.md)按所有者要求完成任务03/04各自合页及答题提示删减；public工程、完整浏览器流程、合页专项与异步回归通过，常驻8766两项资产已读取新版本，未重启或提交/push；实测与限制见[REPORT-058](docs/reports/REPORT-058-route-tasks-single-page.md)。

## 更早里程碑

| 阶段 | 已完成的工程/文档成果 | 证据入口 |
| --- | --- | --- |
| 资料基础与治理 | 自包含证据读取、来源保护、命名与治理、公开代码与数据范围 | [REPORT-001](docs/reports/REPORT-001-standalone-data-foundation.md)、[002](docs/reports/REPORT-002-governance-and-rename.md)、[003](docs/reports/REPORT-003-progress-public-repository.md)、[008](docs/reports/REPORT-008-pdf-public-sync.md)、[009](docs/reports/REPORT-009-normal-git-push.md) |
| 汇报与申报技术准备 | 老师汇报、LJX范围/实施基线、6/7栏底稿与交接准备 | [REPORT-004](docs/reports/REPORT-004-presentation-language.md)、[005](docs/reports/REPORT-005-ljx-independent-work-audit.md)、[006](docs/reports/REPORT-006-feasibility-gate.md)、[014](docs/reports/REPORT-014-ljx-technical-preparation.md) |
| 可协作实验台 | 网站/LAN、交互工作台、可选AI、public默认运行与离线research交接 | [REPORT-010](docs/reports/REPORT-010-website-scaffold.md)、[011](docs/reports/REPORT-011-lan-deployment.md)、[012](docs/reports/REPORT-012-interactive-workbench.md)、[013](docs/reports/REPORT-013-collaboration-ready.md) |
| 证据与教学过程接入 | 文献/SI/交接、六阶段24项主线、案例/数据查询、导师评价与结果解析 | [REPORT-015—027历史索引](docs/reports/README.md#更早报告)；只是候选内容/过程交互，未完成课程验收 |
| 10月23日体验与工程修复 | 可点提示、论文对照、单幕导入、PDF可用性、Git原字节/MIME守卫、逆合成来源接收 | [REPORT-028—035历史索引](docs/reports/README.md#更早报告)；035为计算来源交接，036未执行 |

## 当前阻断与后续条件

| 事项 | 状态 | 解除条件/责任 |
| --- | --- | --- |
| 科学身份、条件与许可 | 待专业审核；22/22案例未审 | 所有者组织具名专业/教师及持权方审定；[待决事项](docs/decisions-needed.md) |
| 定量仿真与结果 | 缺可准入的原始测量链，真实观测为空 | 核验标准曲线、原始测量、条件与使用权限，再另立实施TASK；[数据缺口](docs/p10ns/261019/data_gap_list.md) |
| 正式课程、量规与评分 | 过程交互已实现，教师验收未完成 | 教师审定课程/量规，按[验收标准](docs/acceptance-criteria.md)独立验收 |
| 权限与公众发布 | 师生账号/正式权限未实现，public_teaching_release=not_started | 单独授权发布TASK，完成许可、权限、安全与平台验收；通行入口按ADR0010复审 |

下一步只列条件，不自动执行。交接与校内节点仍由[执行方案](docs/p10ns/261019/申报阶段分工与执行方案_20261019-1026.md)和[交接唯一记录](docs/p10ns/261019/handoff_acceptance.md)维护。


## 2026-11-16：TASK-089 学生端目录归并

学生端运行源码、原有外壳及资产迁入 `portal/`，服务和测试迁移至新路径，`/lab/` 保留历史对照。验证与已知限制见 [REPORT-089](docs/reports/REPORT-089-portal-self-contained.md)。科学与公开发布状态未改变。


## 2026-11-16：TASK-090 Vue 完整迁移进行中

完成活动外壳与数据加载入口的 Vue 改造；主引擎、页面挂载、交互和领域状态仍待迁移。实际验证见 [REPORT-090](docs/reports/REPORT-090-native-vue-architecture.md)。


## 2026-11-16：TASK-090 学生端完整 Vue 迁移完成

外壳、页面、导师、侧边栏、笔记本、报告、对照、文献任务、首页与站点外壳全部声明式 Vue 化；引擎保留业务规则。验证见 [REPORT-090](docs/reports/REPORT-090-native-vue-architecture.md)。


## 2026-11-16：TASK-091 三维实验室与 5177 仓库同步

`platforms/lab3d-source` 与 lyw 服务器实现仓库逐字节一致（保留平台返回链接），发布目录镜像核对通过，`/lab3d/` 与嵌入模式验证可用。见 [REPORT-091](docs/reports/REPORT-091-lab3d-5177-sync.md)。


## 2026-11-16：TASK-092 软著登记材料更新

三份附件按当前软件状态更新：源程序 158 文件/11398 行/238 页取前后各 30 页，说明书 12 张截图重拍，申请表日期与全称统一；修复记录页路线名 null 缺陷。见 [REPORT-092](docs/reports/REPORT-092-copyright-package-update.md)。


## 2026-11-16：TASK-093 三维操作区接入与软著草稿更新（部分完成）

指定服务器源码与发布目录已核对，Vue 操作区默认接入三维实验室，局域网服务已更新；三维记录与门户笔记本仍未同步，软著权属与提交排版待确认。首页在本次期间被并行调整，旧首页测试未通过。详见 [REPORT-093](docs/reports/REPORT-093-current-5177-integration.md)。


## 2026-11-16 · TASK-095 部分完成

按指定路线图精简首页与三幕引导、统一四主一拓展和两个主比较，实验台占满视口并可进入浏览器全屏。新增图示 R1 来源版本，保留 2011 历史操作；共同准备镜头、烧瓶标签、微量管/大管管架和正常动画批量加样已检查。五标准、三个多组探究、两个主比较与 R4 时间分析通过浏览器回归；单元为 16/16、500/500、129/129。旧目录 23 项条件与数值保持不变。R1 完整 SOP 与氢解实体动画仍未补齐，不作为已完成发布。见 REPORT-095。


## 2026-11-17 · TASK-096 修复章程与台账建档

按用户“这些 bug 全部修复”的目标建立 54 项任务和逐项关闭标准，覆盖原审计 35 个问题编号、五路线操作缺口、专项检查和答案预填。基线为五标准流程及 21 个关键步骤/161 动作检查，含配平归位失败与正常入口 R1 异常；原证据独立归档。当前完成章程，业务修复 0 项；未改业务源码、构建、部署或其他服务。见 TASK-096、REPORT-096。

## 2026-11-17：TASK-096第一批已更新，持续执行

8769已接入第一批修复。五标准77定义节点（72操作和5报告交接）、548次正常界面操作走到结果；三维516/516、门户179/179，核磁刷新恢复通过。4/54关闭，整体未完成。H2教学装置与热异常联锁仍在隔离验证；其余操作和多组/比较/视口矩阵继续。见[REPORT-096](docs/reports/REPORT-096-five-route-defect-repair.md)及唯一修复台账。


## 2026-11-17：TASK-096 A/A2已更新，持续执行

8769已更新A与A2：五标准548次正常界面操作走到结果；最新三维523/523，门户179/179，核磁刷新恢复及DMSO旧记录恢复通过。最新高温联锁、通风橱可达性和P20量程已更新并上线复测。4/54关闭，整体未完成。R1其余核心操作、H2装置和其余路线/矩阵继续；H2仍在隔离验证。见[REPORT-096](docs/reports/REPORT-096-five-route-defect-repair.md)及唯一修复台账。


## 2026-11-17：TASK-096 A/A2/A3已更新，持续执行

8769已更新三批修复。三维最新526/526；五标准第一批548次正常界面操作走到结果，双酶另复走129次。核磁、DMSO旧记录、更换耗材及刷新恢复通过；五路线结果明确文献参照，原结果对象不变。5/54关闭，整体未完成。R1其余核心操作、H2装置及其余路线/矩阵继续，H2仍隔离验证。见[REPORT-096](docs/reports/REPORT-096-five-route-defect-repair.md)与唯一修复台账。


## TASK-096 A4增量

三篇阅读笔记的示例/编辑/清空/刷新通过；报告与分析草稿的编辑标记随状态恢复，避免清空后补回。门户179/179，参考作答状态6/6。A4已更新并上线复测；仍为5/54关闭。三项多组探究与工程菌五档称量普通鼠标专项继续验收。

## TASK-096 五档称量验收

F42五档70次正常动作通过，6/54关闭。三项多组探究新发现盖子落点/共同动画镜头阻断，A5隔离修复与复测继续。

## 2026-11-18 TASK-096 A5候选

瓶盖/镜头/过滤倒液专项56操作通过；探究复测定位关键词插件自触发重扫，F55新增计入分母，6/55关闭。DOM6项通过，全程矩阵继续，尚未更新网站。

## 2026-11-18 TASK-096 A5已更新

五标准548、三探究230、56专项、526单元、6项关键词DOM与线上复核通过；开发检查生命周期3项通过。F54/F55关闭，8/55。其余继续，H2与A6衔接候选未更新。

## 2026-11-18 TASK-096 A6已更新

Vue与/lab旧工具转入当前五路线/两比较：74入口×空白/人工笔记两种存档通过，桌面/手机4模态项和线上R3全视口入口通过；179门户、7关键词DOM、三篇旧阅读笔记预填编辑清空刷新通过。F48关闭，9/55；其余继续。


2026-11-18 TASK-096 A7：按human_direct交化学法可演示主线，8769已更新；五标准717操作及线上R1恢复/两比较通过，3D544/544；55项严格台账仍9关闭，其他边界保留。备份before-phase-a7-20261118-180713.tgz，详见REPORT-096。


## 2026-11-19 TASK-096 A9已更新

配液/反应/分析区支持路线相关只读器材认识、模型/标签点击、简短说明和返回。五路线147条分路线清单的既有模型全部可达；18区域/视口、8交互恢复和547单元通过，线上已复核。TLC/完整冻干仍资料交接并常显说明。A7配方、course-5/workflow14/R1修订2与根门户不变；9/55、In Progress。见REPORT-096和published-phase-a9.json。
