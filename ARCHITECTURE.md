# FlavoLab 当前架构与工件责任表

本文件是当前职责与工件归属规范。当前已实现与计划内容必须分开；不存在的接口不被描述成已运行。

## 当前运行基线

Vue 门户源码归 `portal/src/`，共用资产与兼容跳转归 `portal/legacy/student/`，三维源码归 `platforms/lab3d-source/`。Python 提供本地前端和有限 API。线上由同源代理调用独立 FlavoRetro，实时导师由独立模型端点提供。详见 [现行运维](docs/operations/lan-site.md) 与 [协作入口](docs/operations/collaboration.md)。 浏览器存储键、既有报告和交接包的类型标识属于持久化协议，按原版本读取。

TASK-132 清理职责：Vue 的 `portal/src/lab/engine.js` 是当前编排入口，已退出入口链的旧 SPA、旧案例/数据/组件页面脚本与专属渲染器退役。四个旧 HTML 和 `course-entry.js` 只负责转入当前课程；`/lab/` 不是独立旧实现，不能作为默认双实现 parity 基线。仍在 Vue 中使用的 legacy 状态、评分、工作台、PDF 与样式保持原职责。三维当前入口为 `student/app.ts`，备用 `app.ts` 使用 `practicalHud`；旧表单 `ui/workbench.ts` 与六个专属面板退役，`literatureReference`、`timelinePanel`、`language` 及共享实验规则保留。历史 TASK 章节描述当时实现，不覆盖本节当前职责；实际验证见 REPORT-132。

## 历史基线
日期：2026-10-21（TASK-018/019/020更新）。TASK-001实现自包含历史证据池和标准库读取器，TASK-002建设命名与治理；TASK-003对照进展并建立独立公开代码快照。真实数据驱动的课程仿真、正式成绩认证、师生身份和公众教学发布未实现；TASK-012在既有LAN托管上重建六阶段交互工作台，并接入服务器端Qwen辅导。所有路径相对于本项目根目录，受限私有原件不进入公开Git。

TASK-004仅修订本地老师汇报的表达并验证显示，不新增业务模块或科学/教学审核事实。

2026-10-18：应所有者指令新增申报冲刺工作计划（docs/p10ns/261019/），仅登记与排程，不新增业务模块或科学/教学审核事实，不改变三个状态门。

2026-10-18 TASK-005：审计LJX独立范围并编制010文档准备、011本地演示两份Proposed合同；原可行性草案顺延006。只完成文档定约，前端/教学模块仍scaffold，三个状态门不变。

2026-10-18 TASK-006：所有者确认当前Ubuntu并human_direct授权实施；只读主机清点与唯一申报基线已验收。整机/当前可用/项目预算分开，技术目标未压测。该文档工件不新增active业务模块、真实D1/AI或教学服务，不改变三个状态门。

2026-10-18 TASK-007：按所有者明确命令删除本地pre-push钩子并恢复独立公开检出；公开更新继续沿用远端已有父链，导出排除本地汇报包与两份申报附件。候选合同顺延010/011，仍未实施。

## 模块与依赖拓扑
    data/raw (private, registered original bytes)
         |                  metadata/active.json (local-relative manifest)
         v                          |
    data/derived/v3 (candidate data) |
         |                          |
         +------> evidence catalog <+
                       |
           +-----------+-----------+
           |           |           |
     chemistry     experiment    teaching         [planned]
           |           |           |
           +-----------+-----------+
                       |
                  platform/API                    [planned]
                       |
           student process UI [active prototype] / teacher UI [planned]

当前student过程交互只读取原创非数值元数据，并通过scripts/serve_lab.py调用既有模型；不消费私有科学证据池。上图其余箭头指计划消费方向，不代表模块已通过科学/服务就绪验收。审批/许可守卫横切每个消费端。

## 模块责任表

| 所有者/模块 | 输入 | 输出 | 当前状态 | 约束 |
| --- | --- | --- | --- | --- |
| src/flavolab/evidence/ | 默认data/registries及公开来源，research显式读取data/derived/v3/records.json，metadata/active.json | 只读记录/来源登记、SHA核验与候选状态 | active local read-only | 不计算产率；拒绝工作区外路径 |
| src/flavolab/chemistry/ | 候选分子、结构与原始文献 | 结构身份、糖连接/反应方向/角色校验 | scaffold | 需来源证据与人工复核 |
| src/flavolab/experiment/ | 教师审定的条件与数值 | D1仿真状态、取样与结果反馈 | scaffold | 无经准入观测不得合成数值 |
| src/flavolab/teaching/ | 课程步骤、案例与人工教学决议 | 学习进程、评分依据、教学指导 | scaffold | 24步仍属规划 |
| src/flavolab/platform/ | 访问鉴权与审定内容 | 学生/教师服务与审计接口 | scaffold | 未实现公开服务 |
| portal/src/、portal/legacy/student/ | 公开结构、课程目录、学生方案、同源接口 | 课程、记录本、兼容跳转、三维实验宿主 | active | 学生端不读取私有研究池；区分文献、练习和真实观测 |
| platforms/lab3d-source/ | 本项目内模型、目录和操作规则 | 3D 场景、操作日志和 protocol 3 交接 | active | 三维资产从本项目内构建 |
| scripts/serve_lab.py | student资产、项目内私有模型配置、限定问题/上下文 | 资产服务、health与tutor同源API | active bounded service，TASK-012 | 固定上游/模型；服务端保密；无文件/命令/审批工具 |
| frontend/teacher/ | 权限控制后的审核界面 | 审核与教学监控 | scaffold | 教师身份真实性另行验证 |

## 三个状态门

| 状态门 | 当前值 | 晋级依据 |
| --- | --- | --- |
| research_evaluation | 历史候选，未在本项目确认化学泛化 | 实验证据与独立复核 |
| teaching_case_review | 22/22 pending_teacher_review，0批准 | 具名教师审定、文献/结构/条件/许可 |
| public_teaching_release | not_started | 专项发布TASK、授权、权限、安全与平台验收 |

三种状态不得通过一份工程测试合并为“Ready”。

## TASK-085 Vue 架构下的完整前端（历史里程碑）

`portal/` 是 Vue 3/Vite 入口的唯一源码；构建期插件把 `frontend/student/index.html` 的 `<body>` 用 `@vue/compiler-dom`（`whitespace: 'preserve'`）预编译为外壳渲染函数，`App.vue` 以 `<Teleport to="body">` 挂到根组件，挂载后动态导入 `@lab/app.js` 启动原有渲染与状态引擎。`frontend/student/` 仍是 UI 与交互引擎的唯一真源；`portal/dist/` 由 `scripts/serve_lab.py` 同源提供。`/lab/` 为同一应用的兼容镜像（同源同存储）。Vue 模板管线不逐字节保留空白（单空格化），渲染结果与原页面像素级一致，parity 由 `tests/test_task085_parity.mjs` 守护。独立 FlavoRetro 和 3D 服务仅通过链接跳转，运行数据不跨源自动同步。历史记录与源文件只读，取消导师审核门槛不等于将历史审核状态改为通过。


## TASK-086 组件化改造（历史里程碑）

`portal/src/lab/engine.js` 是冻结时点 `frontend/student/app.js` 的逐字副本，差异仅限 `TASK-086 SEAM` 标记块（外部视图派发与 returnControl 跳过）；`portal/src/lab/pageHost.js` 在引擎每次 render() 时重建对应 SFC。页面组件在 `portal/src/pages/`，功能子组件在 `portal/src/components/<feature>/`，规范见 TASK-086。已完成：pages/ 下全部 9 个页面（records/home/papers/notebook/intro/routeSelect/task/bench/stage/analysis）+ components/shell/ 外壳 5 组件；引擎副本 render 派发链退役（保留 locked/unknown 与 practice-100 残余）。组件化验收由 `tests/test_task086_components.mjs` 与 `tests/test_task085_parity.mjs` 双重守护；归一化规则（空白折叠、icon 尾空格、`<!---->`、selected 属性顺序）在两个测试中保持一致。

## TASK-089：学生端归入 portal（2026-11-16，历史路径迁移）

`portal/` 是学生端唯一运行源码目录：`portal/legacy/student/` 保存原学生端模块、外壳、样式与资产，Vue 页面与 `portal/src/lab/engine.js` 通过 `@lab` 复用；构建插件从该目录读取外壳。`scripts/serve_lab.py` 从同一目录提供数据、静态资产和 `/lab/` 历史对照；根路径使用 `portal/dist/`。TASK-088 后两者首页有意不同。`frontend/teacher/` 仍为未实现预留，不属于学生端运行依赖。原学生端文件按字节迁移；科学来源和审核状态不变。以下历史 TASK 叙述中的旧路径保留为历史记录，以本节为当前路径准则。

## TASK-090：Vue 重构（2026-11-16，历史里程碑）

活动外壳由 `portal/src/components/shell/LabShell.vue` 持有，不再从历史 HTML 构建；`portal/src/services/content.js` 读取并核对公开目录，`App.vue` 管理加载及失败呈现后启动过渡引擎。`portal/src/stores/workspace.js` 以浅层响应式引用持有活动工作区；`pageHost.js` 使用 Vue 同步渲染，首页、记录页及论文对照保留组件实例。`portal/src/stores/tutor.js` 与 `portal/src/stores/dock.js` 分别驱动 `TutorPanel.vue` 和 `WorkflowPanel.vue`/`QuestPanel.vue`；器材步骤轨暂以 `dock.benchHtml` 过渡。`portal/src/lab/engine.js` 保留路由、状态与请求等业务规则，以导出的具名函数经 props 供 Vue 组件调用；全局事件委托仅服务 `/lab/` 历史参照与已被 hydrate 覆盖的旧练习视图。器材工作台为独立生命周期模块。TASK-090 完整迁移已完成。`portal/legacy/student/` 继续是 `/lab/` 历史对照，原文件未修改。

## Artifact Registry（唯一归属）

| 类别/职责 | 唯一权威文件或目录 | Git | 状态 |
| --- | --- | --- | --- |
| 完整链路展示版PPT | docs/presentations/20261205/ | 本地材料，Git忽略 | TASK-143：26页介绍、实际渲染PDF、备注、图源与文献核对。用Mpro和异槲皮苷连到现行虚拟实验与自动化展陈构想。此目录不参与运行或发布。 |
| 新版项目介绍PPT与本地交付 | docs/presentations/20261203/ | 本地材料，Git忽略 | TASK-140：22页可编辑PPTX、实际渲染PDF、页面预览、生成/验证脚本和逐页来源。旧课件负责目录，申报书负责教学设计，当前实现按仓库核对；原架构PNG完整保留，文稿不作为科学或发布状态真值。 |
| 教学平台、三维实验室与 FlavoRetro 开发架构图 | [核心架构 SVG](docs/design/教学平台-三维实验室-FlavoRetro-核心开发架构.svg)、[PNG 预览](docs/design/教学平台-三维实验室-FlavoRetro-核心开发架构-预览.png)、[开发详图](docs/design/教学平台-三维实验室-FlavoRetro-开发架构.svg) | 本地图稿 | TASK-119 展示版只保留三系统核心模块和通信。TASK-118 详图记录工作台、独立 MCTS、资源与运行记录及课程交接。部署以 NGINX 配置和 TASK-117 为准。 |
| 课程共享界面与三维嵌入导航 | portal/src/components/shell/LabShell.vue、SiteControls.vue、portal/src/components/course/CourseProgress.vue、CourseLiterature.vue 与 CourseLiteratureDialog.vue、portal/src/course-shell.css；platforms/lab3d-source/src/student/courseBridge.ts | 本地源码 | 门户投影当前课程环节并复用设置及导师入口。限定 protocol 3 嵌入会话将地图和保存退出命令交回三维应用，三维会话与器材认识仍由原应用持有。文献弹窗与完整页共用三维课程目录。TASK-103 由宿主提供全视口画布和悬浮控件的位置，三维 hudLayout 与器材认识在该视口中为控件留出操作空间。 |
| 五文献逆合成教学入口 | portal/src/pages/CoursePage.vue 的 retro 视图、portal/src/services/retroCourse.js、scripts/serve_lab.py 根页 CSP | 本地源码 | 课程嵌入同源 `/retro/` 的 FlavoRetro 完整工作台，实验由 CoursePage 标准入口打开。计算、历史和文献说明归 FlavoRetro。TASK-098 由 Vue 引导动作衔接第二幕与 retro，再回第三幕路线总览，沿用原导入进度字段。 |
| 8766 站点入口与 FlavoRetro 同源反代 | ops/nginx/flc-proxy.conf | 部署配置 | TASK-117。NGINX 在 8766、80 和 8769 提供同源 `/retro/`，把请求转交独立 8877 HTTP 服务。边缘层适配页面、脚本和静态示例清单的 URL，实际部署与回滚见 `docs/operations/lan-site.md`。 |
| 只读区域器材认识 | platforms/lab3d-source/src/student/zoneInventory.ts；zoneExplorer.ts；zoneExplorer.css | 随现有源码，提交另授权 | 前者维护非数值说明与路线清单，后两者只绘制/拾取现有模型的外观副本；不拥有实验、配方、测量或完成状态 |
| 五路线全部缺陷修复章程、状态台账与审计基线 | docs/tasks/TASK-096-five-route-defect-repair.md；TASK-096-five-route-repair.register.json；docs/reports/task096-baseline/ | 本地归档；提交另授权 | 章程规定范围与验收，JSON 唯一记录关闭状态，原审计证据只读；55 项中9项关闭、其余持续执行，REPORT-096 记录真实进展 |
| 历史学习工具到当前课程的导航 | portal/src/components/shell/LegacyCourseBridge.vue；portal/legacy/student/current-course-bridge.js | 随现有源码，提交另授权 | 只提供说明和当前任务链接；Vue由pageHost/NotebookLayout挂载，旧HTML由course-entry转入课程；旧app/paper-notebook已退役，不写学习状态、不伪造旧三篇完成 |
| 关键词解释与SPA重扫 | portal/legacy/student/flavo-keyword-tips.js；portal/tests/keyword-tips.browser.mjs | 原有授权沿用，提交另授权 | 单一解释/图片源；自身DOM标记期间断开观察，合并外部更新，保持人工输入；A6由Vue延迟导入同一源码，保留旧URL兼容镜像与重复加载保护 |
| 学生端运行源码与兼容入口 | portal/（src/、legacy/student/；dist 为构建产物） | yes（构建产物除外） | 根路径使用 Vue，旧 /lab/ 跳转至当前课程；3D 同源托管，逆合成独立运行 |
| 路线图页面派生版及来源 | portal/legacy/student/assets/figures/route_map_v2.svg、同目录 README.md | 本地 | TASK-083：只移除审核门槛文案；原 v1 字节保留，派生指纹与来源记录在 README |
| V5.3操作台输入来源/指纹与待审许可 | portal/legacy/student/bench/provenance.json | 待公开再分发审查 | TASK-064；唯一登记附件SHA、原定位、派生方式及rights_verified=false，不修改附件原件 |
| 器材操作、场景、动画与方法面板 | portal/legacy/student/bench/（除provenance.json） | 本地融合，提交另授权 | TASK-064/067；原生DOM组件，template.js布局、panels.js器材视图、bench.js事件、scene.js/motion.js场景与动画、bench.css局部外观；state.js校验/重置run.benchV53，不产生真实观测 |
| 器材与现有六阶段的适配 | portal/legacy/student/bench-workspace.js、bench-workspace.css | 本地融合 | TASK-067/068/072/073；第2–4阶段原生三栏、共享尺寸与配色；同一组步骤按钮原位扩展、编号固定，点击仅定位；中栏场景/状态延至Logo底边，桌面右栏底边距两入口顶边16px；无第二套学习真值 |
| 5177 三维实验室来源与同源构建 | platforms/lab3d-source/、scripts/build_lab3d.py；platforms/lab3d-dist-reference/ 为发布参考 | 源码本地；第三方权利待核；dist 忽略 | TASK-093：Vue 操作区同源嵌入，三维记录独立，不自动改写门户进度；构建步骤见 docs/operations/collaboration.md |
| 软著材料、源码清单与排版核验 | docs/copyright/README.md、三份现行DOCX、source-manifest.json；validation/task-142/（源程序）、validation/task-136/（说明书及申请表） | 本地材料，Git忽略 | TASK-142源程序60页采用Word自动折行，逐段保留原始源码；源代码.docx是源程序.docx的同字节交付名。源码文件、行数、选择及哈希以source-manifest.json为准。说明书21页与申请表4页沿用原字节。原附件、文字稿及各阶段材料保留于既有archive/和updates-2026-12-03/；工程清点不代替权属确认。 |
| 长期项目目标 | PROJECT.md | yes | active |
| 实体/依赖责任 | ARCHITECTURE.md | yes | active |
| 最新可证状态 | STATE.md | yes | active |
| 阶段进度与阻断 | PROGRESS.md | yes | active |
| 计划路线 | ROADMAP.md | yes | planned only |
| Agent操作纪律 | AGENTS.md | yes | active |
| TASK/REPORT/ADR模板 | docs/{tasks,reports,adr}/TEMPLATE.md | yes | active |
| 本轮Web任务归并与历史映射 | docs/tasks/README.md | yes | TASK-054—056：10月24—25日17项原执行记录各归属一次；原合同/报告不改号、不删除；索引不复制实时状态 |
| 本轮简明成果报告 | docs/reports/REPORT-054-web-interface-consolidation.md、REPORT-055-web-reading-molecule-consolidation.md、REPORT-056-web-reliability-management-consolidation.md | yes | 管理汇总与验证出处；原执行授权/失败/测试仍由原报告保存，不作新的功能或教师验收 |
| 长期决定 | docs/adr/ | yes | active |
| 三篇实验与阅读解锁长期决定 | docs/adr/0016-three-paper-reading-journey.md | yes | TASK-078；三份独立执行记录汇总至一份报告，摘录核验与导师初审、旧档迁移及评分边界。 |
| 原始来源登记 | data/registries/source_registry.csv | yes | 123登记/122现存 |
| 候选案例准入 | data/registries/case_admission.csv | yes | 22未审 |
| 学术参考文献索引 | data/registries/publication_sources.csv | yes | 6参考，不等于全文审查 |
| 运行资源相对路径 | metadata/active.json | yes | active |
| 百分制分值/计算 | portal/legacy/student/scoring.js | yes | 历史练习按既有评分版本推导；TASK-078三篇流程返回待审且不计算旧单路线分数，非正式成绩台账 |
| 评分可读规范 | docs/design/student-scoring.md | yes | 分值清单、语义分档、待评与重试；不复制教师审定真值 |
| 24步导师评价preset | metadata/tutor_presets.json | yes | TASK-026 active；agent_checked_candidate，待教师审定；serve_lab.py加载并对账demo-content步id，fail-closed |
| 三篇指定文献PDF | data/raw/literature/；路径/SHA唯一登记在metadata/public_sources.json | yes，human_direct例外 | 原字节公开，rights_verified=false，不作为教师批准 |
| Vue 源码与构建输入 | 当前 Vue 的本地 Git 主线 | yes | 从本地基线检出；公开发布按独立验收 |
| 本机可选研究包 | data/private/research/；源文件和派生路径由 metadata/active.json 与 metadata/research_bundle.json 登记 | no | TASK-130，使用既有研究导入器 |
| 历史证据冷归档 | data/private/archives/temp-cold-20261121/；[现行索引](docs/operations/historical-archives.md) | 仅索引 | TASK-130，归档文件与文件级清单按原字节迁入 |
| 来源原件/外部模型 | data/raw/legacy/ | no | local restricted |
| 派生候选记录与SQLite | data/derived/v3/ | no | local candidate |
| 私有教师待审候选 | data/private/review_candidates/ | no | local pending |
| 证据读取API | src/flavolab/evidence/catalog.py | yes | active |
| 分子结构审核包 | docs/cases/isoquercitrin/ | yes | draft, not approved |
| 24步课程 | docs/curriculum/ | yes | scaffold |
| 背景研究（非状态/政策真值） | docs/research/ | yes | reference only |
| 老师阶段汇报（非状态真值） | docs/p10ns/261017/ | 本地研究Git已跟踪；公开导出排除 | 29页汇报、讲稿与第三方参考资源保留本地；不构成审核或发布 |
| 申报冲刺工作计划（非状态真值） | docs/p10ns/261019/申报阶段分工与执行方案_20261019-1026.md | yes | active（human_direct 2026-10-18）；16任务卡、13条交接矩阵、AI赋能§1.4；实施须另行TASK批准 |
| LJX范围审计（历史判断，非实时状态） | docs/reports/REPORT-005-ljx-independent-work-audit.md | yes | 15项范围与13条交接；不修改原方案或代签 |
| 校内沟通唯一记录 | docs/p10ns/261019/communication_log.md | 待许可核查后按内容决定；不公开个人信息/回执原件 | planned，历史文档准备候选；实际回复后续由责任人确认；F0—F4矩阵引用此处，不复制回复真值 |
| LJX申报技术分段 | docs/p10ns/261019/shenbaoshu_sections_LJX.md | 原创准备稿可纳入，提交/同步另授权 | planned，历史文档准备候选；沟通①/T-H2/实测后方可定稿 |
| 站会唯一记录 | docs/p10ns/261019/standup_log.md | 按实际内容与授权决定 | planned，历史文档准备候选；真实参会/交接不预填 |
| 申报实施基线、主机实况、技术目标与F0—F4条件汇总 | docs/policy/ilab-2026/readiness-evidence-2026.md | 原创非数值/脱敏汇总可登记；原凭据按许可决定 | active document，TASK-006；唯一维护活跃目标与替换凭据，引用沟通记录，不替代教师审定。Ubuntu已选，未部署，性能值null；TASK中的目标表只为事前快照 |
| 学生路线内容 | portal/legacy/student/content/demo-content.json | 原创非数值规划文本可纳入，提交/同步另授权 | TASK-012使用的唯一候选路线摘要与来源指纹；不作案例准入、观测或教学真值副本 |
| 文献参考分析引擎 | portal/legacy/student/analysis-engine.js | yes | TASK-026 active；确定性白名单计算（8项，输入仅限已登记DQ记录）与条件四态对照；不新造数值、不接受自由输入 |
| iLab政策 | docs/policy/ilab-2026/ | yes | scaffold |
| 学生/教师界面 | frontend/ | yes | student交互实验台LAN托管；teacher仍scaffold，无正式教学评分/发布 |
| 工作台工程守卫 | tests/test_workbench_state.mjs、tests/test_workbench_browser.mjs、tests/test_lab_server.py | yes | 流程/持久化/API/浏览器；旧test_frontend_scaffold.mjs转入当前测试，历史验收保留 |
| 工作台产品设计 | docs/design/workbench.md | yes | 六阶段交互、24步需求映射、实时AI职责与真实仿真后续依赖 |
| 页面/界面规范 | docs/design/interface-system.md | yes | TASK-037；页面矩阵、访问/续接、token、组件调用与验收唯一规范 |
| 实验首页 | portal/src/pages/HomePage.vue、components/home/HomeHero.vue | yes | 当前封面、新建/续接、结构查看与设置入口；TASK-132清理未用派生，保留既有props和回调。 |
| 开发阶段预览 | portal/src/lab/engine.js、portal/src/components/notebook/DevPreviewEntry.vue、portal/legacy/student/navigation.js；tests/test_developer_mode_browser.mjs | yes | 仅当前页面会话的内存副本，不写入实验存档；仅放行阶段导航，不伪造实验/来源审核。 |
| 页面路由/续接 | portal/legacy/student/navigation.js | yes | TASK-037；解析独立地址、调用既有门禁；last-page仅为界面偏好，不复制完成状态 |
| 共享界面组件 | portal/legacy/student/components.js、components.css、design-tokens.css | yes | TASK-037/039；单行页头、共享设置及二级开发入口、标题、按钮、字段、面板、状态、空状态、返回与分栏的唯一维护位置 |
| 总览与不可访问页面 | portal/src/pages/HomePage.vue、LockedPage.vue、UnknownPage.vue | yes | 已有内容/学习状态的只读投影；原views/pages.js退役。 |
| 旧组件地址兼容 | portal/legacy/student/components.html、course-entry.js | yes | 转往当前课程；旧components-page.js展示脚本退役。 |
| 页面导航与兼容桥接守卫 | tests/test_navigation.mjs、tests/test_pages_browser.mjs、tests/test_current_course_browser.mjs | yes | 路由与访问规则、现行页面前进/返回/刷新、旧笔记可读，以及旧独立地址转入 Vue 课程。 |
| 三幕导入与平台入口工程守卫 | tests/test_intro_journey_browser.mjs | yes | TASK-076；三幕叙事、入口门禁、报告进入笔记本动画、减少动态效果、旧地址与视口检查；不作为教学审定 |
| 导入用空白报告首屏缩略图 | portal/legacy/student/assets/intro/blank-report-first-page.png | yes | TASK-077；从全新空白报告界面截取的原创UI快照，不含学生记录或第三方原件；报告正文仍由experiment-notebook.js维护 |
| 左下站点控件与导航折叠 | portal/legacy/student/components.js、components.css及现有四HTML挂载点 | yes，TASK-045/046/061/072 | 展开时标题、更多及收起按钮；点击Logo确认返回总览。收起时Logo展开侧栏，隐藏历程和更多；原生dialog/焦点恢复；sidebarToggle/syncSidebarPanels仅维护展示，旧mountSiteHeader函数名兼容 |
| 导航组折叠偏好 | localStorage键flavoglycolab.sidebar.v1 | no | 单一collapsed布尔值，兼容读取旧quests/workflow双布尔偏好，存储失败可继续使用；不属于学习记录/解锁/导出真值，不依赖Paperico运行资产 |
| 原创装置示意 | portal/legacy/student/assets/lab-bench.png | yes | imagegen生成装置场景，非实验原件/数据 |
| 合成难点页文献原图及派生定位 | portal/legacy/student/assets/literature/，sources.json唯一登记原图定位/裁取与SHA | yes，TASK-044 human_direct限本页选图展示 | 三篇既有公开PDF各一图/分面；保留原作者/出版方权利，rights_verified=false、pending_teacher_review；demo-content.json仅为图文展示投影，不复制科学准入真值 |
| 论文笔记本呈现 | portal/src/components/shell/NotebookDialog.vue、portal/src/components/course/CourseNotebookDialog.vue、portal/legacy/student/paper-notebook.css | yes | 当前Vue对话框与旧笔记兼容呈现；paper-notebook.js原生渲染器退役，不维护第二份学习状态。 |
| 论文纯内容阅读 | portal/legacy/student/paper-pdf-reader.js、vendor/pdfjs/及provenance.json | yes，TASK-050；第三方Apache-2.0 | 固定5.4.624，本地worker/canvas/文本层、白底原页、懒渲染/尺寸/回收；同源三PDF原件只读，不改后端，不复制来源准入真值 |
| 三篇实验草稿及逐节摘录 | lab-state.js、notebook-state.js | 随现有本机存档和导出，不入Git | TASK-078；逐路线保存计划、器材动作、分析及导师初审；run为当前路线，journeyRuns保存其他路线；原始来源与观测不虚构。 |
| 文献摘录审查 | scripts/serve_lab.py的同源导师接口 | yes | TASK-078；使用已登记PDF核验摘录来源并由既有模型作章节相关性初审；缺少来源/文本提取工具/模型时拒绝解锁，不代表教师审定。 |
| 三篇实验流程守卫 | tests/test_three_paper_journey.mjs、tests/test_three_paper_journey_browser.mjs、tests/test_lab_server.py | yes | TASK-078；分别验证状态隔离、导师请求/引用失效与页面流程；工程测试不替代教学审核。 |
| 学生论文笔记 | lab-state.js的run.paperNotes | 随现有localStorage/快照/导出，不入Git | 三个source_id各最多8000字符，仅学生自述；旧记录迁移/校验，换路线保留、新实验清空，不作为通过/观测；ADR0009 |
| 浏览器练习记录 | localStorage键flavoglycolab.workbench.v1 | no | 当前源的用户方案/操作/AI对话；最多12快照；不是教师记录真值 |
| 共通学习与显式路线选择 | lab-state.js、learning-state.js、quest-state.js；[ADR0011](docs/adr/0011-common-learning-before-route-selection.md) | yes，TASK-059 | route初始null，caseFlowVersion=2标记格式；01—03共通，04及以后按路线；未确认改选保留共通记录/04草稿/首次独立历史，后续依赖失效；旧存档区分默认与显式选择 |
| 历史案例与路线任务兼容呈现 | portal/src/pages/TaskPage.vue、IntroPage.vue、portal/src/lab/engine.js；portal/legacy/student/views/inquiry.js、styles.css、paper-notebook.css | yes | 保留既有任务与状态兼容；内容复用demo-content.json，不另存科学或学习真值。当前课程入口归CoursePage，旧app/paper-notebook专属渲染器退役。 |
| 模型服务私有配置 | data/private/runtime/tutor.json | no | 0600；服务器端读取，不暴露给student或导出Git |
| TASK-012验收证据 | temp/task-012/ | no | 概念、截图、真实模型探针、测试、保护与部署检查；保留审计 |
| TASK-010验收证据 | temp/task-010/ | no | 概念/渲染图、比对表、浏览器/治理日志与保护SHA，仅本次工程证据 |
| LAN运行配置 | ops/systemd/flavolab-lan.service.in | yes | 模板唯一维护，安装至当前账户systemd/user；仅student，8766，重启/开机启动配置 |
| LAN安装器 | scripts/install_lan_service.py | yes | 幂等安装，仅管理本项目同名服务，校验资产/端口/单元 |
| LAN入口与运维 | docs/operations/lan-site.md | yes | 唯一活跃地址/启停/日志/回滚说明；LAN原型，不是公众教学发布 |
| TASK-011验收证据 | temp/task-011/ | no | HTTP/浏览器/重启/治理/保护SHA；不覆盖TASK-010历史证据 |
| 迁移只读审计 | migrations/ | yes | frozen provenance (see notes) |
| 历史核心文件快照 | reference/flavoretro-snapshot/ | mixed | reference only, never runtime |
| 自动测试 | tests/ | yes | active engineering |
| TASK-133 界面精修合同与事实 | docs/tasks/TASK-133-audited-ui-refinements.md；docs/reports/REPORT-133-audited-ui-refinements.md | yes | 沿用现有课程/记录本/导师职责，维护显式原文定位、课程位置与标题、原理信息归属和局部请求反馈；不新增持久化状态或科学真值。 |
| TASK-132 冗余清理合同与事实 | docs/tasks/TASK-132-audited-clutter-cleanup.md；docs/reports/REPORT-132-audited-clutter-cleanup.md | yes | 用户human_direct授权的代码/测试清理；报告记录最终范围、保留职责、实际验证和偏差，不作为科学或发布验收。 |
| 公开代码快照导出 | scripts/export_public_repository.py | yes | 从已提交树排除明确本地保留项并报告路径/原因；副本撤下未授权数值，不改本地原表 |
| 旧公开检出/过程暂存 | temp/public-repository/、temp/task-009/ | no | 旧检出非必需；归档bundle/原树与过程证据本地保留 |
| 原研究案例登记副本 | data/private/research-history-20261018/case_admission.csv | no | 原SHA保全，只读历史证据；当前tracked案例表为公开脱敏表示 |

公开导出的精确排除项由脚本中的`LOCAL_ONLY_PREFIXES`、`LOCAL_ONLY_FILES`维护：`docs/p10ns/261017/`及两份申报DOCX/PDF附件。该登记只收窄导出集合，不授予第三方许可；新增未知载荷仍由原守卫拒绝。本地推送钩子已依TASK-007删除，没有安装替代钩子。

TASK-009 的旧公开父链、研究分支和历史原表位置见对应历史报告。Vue 主线保留脱敏案例登记，受限文件由本地私有目录分开管理。

## 冻结/只读边界
- 23项迁移源参考文件与哈希以及122项登记来源原件，禁止为更名修改原始字节。
- 参考快照仅留作一次性历史证据；活动程序不能import或以绝对路径调用。
- 受限原件不得出现在部署和源代码发行物中。
- 未来模块的实施必须先建立数据门、接口合同与验收，不能因为建了占位目录就标active。

## 文档角色和依赖
    PROJECT stable goals
        +-- ROADMAP planned stages
        +-- ARCHITECTURE responsibilities / artifact registry
        +-- Approved TASK one-time scope
                     |
               EXECUTE/VERIFY
                     |
               matching REPORT (facts)
                     |
              STATE (current facts)
                     |
           PROGRESS (milestones only)

ADR保存跨任务长期选择与复审条件，不能替代执行授权或事实验收。

## TASK-008公开范围例外（2026-10-18）

所有者明确指令“三篇PDF也要公开”。`data/raw/literature/`中的三个已提交PDF按`metadata/public_sources.json`登记的精确路径及SHA（导出脚本的`PUBLIC_PDFS`兼容读取）公开；其余raw/derived/private仍不公开。这是human_direct范围决定，出版方rights_verified=false，不追认为教师审定或全数据授权，PDF不适用本项目原创代码/文档许可。原件不改，原案例表仍脱敏。

`metadata/public_sources.json`自TASK-013起是三篇PDF路径/SHA例外的唯一登记，`PUBLIC_PDFS`兼容读取该文件。该阶段原仓库推送与旧公开导出记录见历史 TASK；当前 Vue Git 入口见协作说明。

## TASK-010学生网站骨架（2026-10-19）

本次直接授权独立于历史完整演示提案。frontend/student以原生HTML/CSS/ES模块实现六个hash路由，运行不需要构建器、CDN、其他工作区或证据API。三个来源的原件SHA只作指纹，科学定位仍待逐项摘录；24步是设计目录，无实验控件/评分；AI仅脚本切换，未连模型。只服务student目录并绑定127.0.0.1。正式科学/教学服务、部署与发布仍为后续工作。

## TASK-011局域网托管（2026-10-19）

用户明确要求同LAN持续访问，新增systemd用户静态服务，只服务frontend/student并监听0.0.0.0:8766；使用当前账户已有Linger，enable至default.target并设置Restart=always。应用内容不改，不新增业务API/模型/成绩。当前回环预览保留；公众教学发布/容量/安全/平台验收仍为后续工作。

## TASK-012交互工作台与实时辅导（2026-10-19）

基于直接重建指令，student收敛为实验台/实验记录两入口。app.js负责编排与持久化，lab-state.js负责流程约束和上游失效，views/workbench.js负责六阶段及记录视图，ui.js只提供基础转义/图标/来源展示。JSON只保留案例/非数值路线/来源指纹，不重复原24步占位脚本。

唯一教学真值仍在原注册表；学生字段明确为自述/方案。过程播放时间不对应反应时间，样品标签没有观测，结果null。脚本服务和frontend的活动不把src/experiment或src/teaching的科学课程实现标为完成。

模型密钥仅项目内私有配置；浏览器请求同源API，后端组装受限上下文、调用固定Qwen并区分真实回复/证据守卫/失败。共享主机模型服务由所有者提供，本任务不修改模型或GPU部署。服务常驻模板/安装器仍由原TASK-011路径负责，唯一操作说明docs/operations/lan-site.md。

## TASK-013协作交付（2026-10-20）

默认运行拓扑为metadata/active.json(public)→真实案例/公开来源索引；frontend/student→scripts/dev.py→serve_lab.py。没有私有数据、模型配置或其它工作区依赖。research配置显式选择；不改变历史原件/科学状态，不将全量研究计数冒充已加载。

| 唯一职责 | 工件 | Git/边界 |
| --- | --- | --- |
| 跨平台启动、诊断、检查 | scripts/dev.py | yes；默认本机8767，标准库 |
| 默认public/可选research数据配置 | metadata/active.json | yes；替代旧默认v3依赖 |
| 三个公开PDF精确路径/SHA | metadata/public_sources.json | yes；PUBLIC_PDFS兼容读取，原件不变 |
| 四项v3派生包字节指纹 | metadata/research_bundle.json | yes；原件仍仅source_registry登记 |
| 离线研究包导出/预检/导入 | scripts/research_bundle.py | yes；117证据＋4派生，不含模型/private/密钥 |
| 协作操作与数据取得指引 | docs/operations/collaboration.md | yes；本地运行唯一入口，LAN另见lan-site.md |
| 现行数据规范 | docs/data-governance.md | yes；ADR0006长期决策 |
| QA依赖与可复现浏览器 | package.json、package-lock.json、tests/test_workbench_browser.mjs | yes；QA可选，不是运行依赖 |
| profile/导入边界测试 | tests/test_data_profiles.py、tests/test_research_bundle.py | yes；无私有数据可运行 |
| 研究包/验证过程 | temp/task-013/、temp/flavoglycolab-research-v3.tar.gz及SHA旁文件 | no；受限内部交接，不自动发送/上传 |

此前模块表evidence的输入data/derived/v3是可选research输入；默认public的cases/registry/三篇PDF核验是活动接口。原始122项仍完整保全；研究包只要求117现存证据，五项旧模型保留登记并明确可选，不删除原件。source_integrity按实际profile报告分母。三篇PDF与原案例表脱敏/待审状态不变。

## TASK-014技术准备与职责更新（2026-10-20）

所有者human_direct确认：校内推荐/流程、材料与签章、课程负责人与资质/软著等校内事务由两位指导老师负责。LJX负责技术材料、工程验收和内部交接；教师姓名/真实结论不得代填。

| 唯一工件 | 职责 | 边界 |
| --- | --- | --- |
| docs/p10ns/261019/shenbaoshu_sections_LJX.md | 申报6/7栏26字段技术准备稿、架构与AI口径 | TASK-014 active preparation；老师/同事/实测待补不冒充已确认 |
| docs/p10ns/261019/handoff_acceptance.md | 14项交接的接收、缺项、文件/接入映射 | 只登记接收和引用，不复制案例/文献真值 |
| docs/p10ns/261019/standup_log.md | 站会唯一记录及未开会模板 | 不代填参会或签收 |
| docs/operations/browser-acceptance.md | 品牌浏览器走查结果与复现 | 代理QA，非真人/Windows/移动实体机或课程验收 |
| tests/test_workbench_browser.mjs | 可复现品牌、截图、录像及流程守卫 | 不新增产品科学语义 |
| temp/task-014/ | 原表解析、版本/主机、品牌包及QA影像/验证 | 本地ignored，不提交包/原件/大录像 |

原Artifact Registry中的技术分段/站会planned状态由本节更新；communication_log保留历史规划但本TASK不编制校内问询或代办。旧候选文档准备合同仍是历史Proposed，不整份追认。

## TASK-015文献交接与候选内容（2026-10-20）

| 唯一工件 | 职责 | 边界 |
| --- | --- | --- |
| data/derived/extracted_from_literature/ | HYK署名摘录表、双语整理与15张原文配图 | 本地只读输入，全部不入Git；交接原表不另复制到docs |
| docs/p10ns/261019/handoff_acceptance.md | H01实际到件、指纹与缺项 | 仍为接收事实唯一表；不代签教师结论 |
| docs/p10ns/261019/data_gap_list.md | T-H2代理准备稿、最低字段/24步影响与降级 | 由HYK后续确认；非审定数据或完整课程真值 |
| frontend/student/content/demo-content.json | 三路线原创非数值摘要、来源定位和证据缺口 | 维持原职责，不消费本地derived、不公开其图文/数值 |
| temp/task-015/ | 输入SHA、PDF文本、逐项检查/冲突和QA证据 | ignored，本地机器核对，不是教师批准 |

来源可得性仅更新publication_sources.csv，不增记来源原件或改case_admission。学生样品继续没有观测；论文图像存在与原始测量/标准曲线可用分别登记。

## TASK-016新增SI原件与查证（2026-10-20）

| 唯一工件 | 职责 | 边界 |
| --- | --- | --- |
| data/raw/literature/supplementary/ | 所有者补交Niu2024 SI的原字节本地副本 | Git忽略，不属于三个PDF公开例外，不成为public运行依赖 |
| metadata/literature_supplements.json | SI子来源与三篇SI可得性、查证/限制唯一登记 | 仅元数据；source_registry的123项历史登记/研究包范围不改 |
| temp/task-016/ | 附件/官方字节、ZIP/XML/图像和查证/验证 | 本地ignored，机器核对不等于教师批准 |

接收状态继续只在handoff_acceptance维护；现行缺口引用data_gap_list。TASK-015的SI未到是历史事实，TASK-016记录后续收到与核对，不覆盖旧报告/证据。

## TASK-017代理交接与练习内容（2026-10-21）

| 唯一工件 | 职责 | 边界 |
| --- | --- | --- |
| docs/p10ns/261019/case_evidence_table.md | 五类身份、21候选逐项复核及路线字段交接 | ZYT范围的代理工作稿；不替代case_admission或教师审定 |
| docs/p10ns/261019/24step_table_3-6.md | 24步动作、拟议时间/量规与数据缺失降级的设计原稿 | LYW范围代理工作稿；教师未审，正式成绩未实现 |
| docs/p10ns/261019/shenbaoshu_sections_LYW.md | 24步配套的3-6(2)交互说明 | 仅准备稿，不代交后续申报栏目 |
| docs/p10ns/261019/b1_script_v1.md、b1_storyboard.md | B1介绍脚本与画面接入需求 | 代理v1，不代表成片/真人互审 |
| docs/p10ns/261019/b2_script_v1.md、b2_shotlist.md | B2操作脚本及镜头要求 | 代理v1，实际可拍与拟建分列 |
| frontend/student/content/demo-content.json | 分阶段学习任务和身份/路线证据提示的UI投影 | 不复制准入真值、原始数值或第三方图文 |
| temp/task-017/ | 本轮保护指纹、交接算术/内容核对与浏览器验证 | ignored，本地工程证据 |

H02—H05接收/接入继续由handoff_acceptance.md唯一维护。学习自述属于现有浏览器练习记录，不是教师成绩；助手宽度属于界面偏好，与实验状态分离。

TASK-017实现责任补充：learning-state.js独立管理学习草稿/核对/独立判断与失效，views/learning.js只渲染探究和学习记录；lab-state.js在既有流程和导出中调用，app.js编排事件。sidebar-resize.js仅管理指针/键盘分隔条与flavoglycolab.tutor-width.v1偏好，styles.css负责可用宽度响应式。scripts/dev.py将三个新增JS纳入运行资产检查；服务API和常驻进程未改。原生ES模块仍无需构建器或私有运行资料。

## TASK-018沉浸式探究工作空间（2026-10-21）

现有student模块内重构，不新增科学活动模块。`views/`负责分子/三案例场景及任务HUD投影，主线状态由独立状态辅助模块管理，`app.js`编排；`content/demo-content.json`继续唯一维护界面非数值路线/来源/学习内容。`assets/`允许本轮请求的公开分子表示及计算几何，附独立来源说明；`vendor/`只收可再分发的本地渲染库及原许可。两者不替代来源/案例准入登记，不访问私有材料。`temp/task-018/`独占本轮概念/验收/保护审计；最终文件归属与实测在REPORT-018闭环。


本轮最终职责：

| 工件 | 唯一职责与边界 |
| --- | --- |
| frontend/student/views/inquiry.js | 分子/三路线场景、主线HUD与单任务、六阶段论文对照；不存另一份完成状态 |
| frontend/student/quest-state.js | 从已有学习答案推导自查通过/短答提交、顺序解锁、可访问与进度 |
| frontend/student/views/inquiry-tools.js、inquiry-tools.css | 17证据分类、09四字段假设、20证据链，操作不产生观测/成绩 |
| frontend/student/molecule-viewer.js | 本地3Dmol生命周期、旋转/缩放/高亮、WebGL失败的二维降级 |
| frontend/student/assets/molecules/ | ChEBI:68352结构、RDKit计算几何与二维表示、来源SHA与CC BY 4.0署名说明；PubChem精确CID交叉核对，非实测/教师批准 |
| frontend/student/vendor/3dmol/ | 固定2.5.5离线渲染库及BSD-3-Clause/组件原许可证，不套用项目原创许可 |
| frontend/student/app.js、index.html、styles.css | 全局空间/事件/保存、浮动导师、输入法安全发送、设置及响应式；不再加载sidebar-resize.js |
| frontend/student/lab-state.js、learning-state.js | 既有流程/草稿；上下文修订号与AI请求事实跨路线保留，阻断旧回复及独立判断追认 |
| frontend/student/views/workbench.js、views/learning.js | 阶段2—6操作与记录、学习记录；旧阶段1/折叠表单渲染移除 |
| tests/test_quest_state.mjs、test_inquiry_browser.mjs | 主线状态与整页三路线/三视口、无观测和AI键盘/失败守卫；旧browser文件兼容转入 |

此前TASK-017固定侧栏调宽为历史实现，新浮窗不占布局列。三案例的18项分阶段内容继续只在demo-content.json.case_studies维护。分子来源说明与渲染资产属于新可视化职责，不修改123项历史source_registry或22条case_admission。最终本地验收与限制见REPORT-018；科学/教师/发布门未晋级。

## TASK-019教学矩阵与三路线结论（2026-10-21，历史代理假设）

在现有student模块内补充内容投影，不新增科学活动模块或运行时数据源。`demo-content.json`的24个`learning.steps`增加矩阵元数据，并新增`learning.teaching_matrix`与`learning.route_analysis`；两者均来自LYW/ZYT工作副本的原创非数值整理，不复制原始数值或第三方图文。`views/inquiry.js`只渲染任务矩阵条/角标与对照对话框的结论页，不改变任务判定、路线状态或保存逻辑；`styles.css`只负责其响应式布局。`tests/test_quest_state.mjs`守卫180分钟/100分、数据依赖集合与21条命中边界，`test_inquiry_browser.mjs`守卫三视口矩阵标识和结论页。`docs/p10ns/261019/three_route_analysis_LJX.md`为接入整理稿，明确非ZYT docx逐字转录；H02/H03唯一接收状态仍在handoff_acceptance.md。最终本地验收与限制见REPORT-019；教师量规、科学审定与公众发布门未晋级。该节的时间/分值/阶段切分来自代理工作副本，TASK-020已按实际文件校正。

## TASK-020实际交件校正（2026-10-21）

学生端仍只在现有student模块内调整内容投影，不新增科学模块或数据源。`demo-content.json`的24个学习任务按LYW实际“v5 界面简明版”重排为六界面×4步（4/4/4/4/4/4）；任务卡移除分钟/分值/成绩类型，改为实际界面序号与“待教师审定”角标。`learning.teaching_matrix`记录实际来源路径/SHA、阶段计数、数据依赖集合（沿用TASK-019代理设计，LYW实际稿未给该角标）与`proxy_rubric`；180分钟/100分只作`agent_proposal_not_teacher_approved`内部草案，不进入页面或成绩。`learning.route_analysis`新增4组ZYT docx文献报告值（R1补料、R1供体/酶组合、R2时间进程、R3 84 h补料），每行带条件、来源与“原文报告/非本次观测”边界；不新增学生样品值。`views/inquiry.js`、`views/inquiry-tools.js`、`learning-state.js`、`styles.css`只做任务映射、独立判断04/09、旧05/06独立记录只读保留与报告区块样式；`app.js`/`views/learning.js`仅为清除旧任务硬编码和标注旧编号做最小修复。`tests/test_quest_state.mjs`、`test_workbench_state.mjs`、`test_inquiry_browser.mjs`更新为实际阶段/报告值/工具ID守卫。三份实际原件留在Git忽略的`temp/261021-handout/`，不复制进公开前端；H02/H03接收状态仍在handoff_acceptance.md。最终本地验收见REPORT-020；教师、科学与公众发布门未晋级。

## TASK-027 LJX会后整合、两阶段状态、AI结果解析与逆合成评估（2026-10-23）

现有student模块内增量接入，不新增科学活动模块、模型或外部运行服务。新增字段与职责的唯一归属如下：`lab-state.js` 的 `run.stageMode`（guided参照练习/open开放探究，默认guided）与 `run.guidedDone`（参照完成标记）是两阶段流程状态唯一真值，旧存档缺失字段按guided默认值迁移、非法枚举拒绝加载（fail-closed），不另存第二份完成真值；`planBaseline`/`pendingPlanBefore` 仅作开放探究放弃/回滚的已确认方案快照，非学生记录真值；上下文修订继续复用既有 `contextRevision` 使陈旧AI回复按修订失效。`content/demo-content.json` 顶层 `feedback_rules` 是定性反馈规则唯一投影（13条、九字段以上齐全、无来源阈值0条、缺证据显式unknown、不造SHA），不复制到另一份运行配置；`metadata/tutor_presets.json` 的 `roles.result_analyst` 是结果解析角色唯一登记（review_status=agent_checked_candidate，启动校验fail-closed），`scripts/serve_lab.py` 的角色白名单与kind=analyze四分区协议（文献事实/学生自述/机制假设/尚不可判断）是唯一服务端出口，伪造来源/审核/"观测"400、双守卫不放宽。`docs/design/workbench.md` 新增「逆合成融合可行性评估」节是静态回溯示意与三路线分类（R1/R2酶促转化、R3工程菌途径）的唯一设计位置，动态算法本任务只评估不上线。`temp/task-027/` 独占本轮基线快照、保护清单（169文件sha256+size口径）、走查与L04对账证据；H02—H05及成员交付接收状态仍只在handoff_acceptance.md维护。最终验收见REPORT-027；教师、科学与公众发布门未晋级。

## TASK-035 逆合成来源接收

`metadata/retrosynthesis.json`唯一登记外部交接的本地目标/前体/论文角色合同；不是新反应数据池或第二份教学准入表。`scripts/retro_handoff.py`只读本地公开三篇原件与内容登记，校验包的身份/来源/角色/校验和；`serve_lab.py /api/retro-import/validate`是同源有界出口，固定本地加载兼容python -I。`frontend/student/retro-import.js`唯一编排接收/文件/来源卡与退回原始运行；`app.js`将校验记录附到当前草稿，`lab-state.js.run.retroImport`随现有保存/导出，不改变任何学习完成真值。`temp/task-035`仅本地实际交接包/校验与浏览器证据，Git忽略；不新增模型或另一仓库文件依赖。ADR0007解释长期边界。TASK-027的动态化受限评估保持历史事实；本次只接收计算来源，未将动态搜索或数值仿真部署到Lab。

## TASK-039 学生端聚焦模式（2026-10-24）

在既有student模块内收敛入口和布局，不新增运行文件、依赖或科学模块。`components.js`唯一同步挂载跨页共享设置和原生dialog/details二级开发入口，主导航仅总览/探究，记录独立右上；切换至逆合成弹窗前在捕获阶段关闭设置，保留原生回焦。`index.html`持有body级AI启动器，`app.js`继续管理浮窗事件和页面class，不另建状态。`design-tokens.css`维护16px外边距、1200px总览宽度和272—336px响应式左栏，`styles.css`维护24步外壳；`views/inquiry.js`只精简共享任务定位和D01展示，`views/workbench.js`只调整阶段提醒外壳。D02/D03内部函数、探究工具、原始内容、状态机、科学登记和服务端未改。`views/pages.js`只投影总览与不可访问页；案例/数据/组件页复用共享入口与流式外壳。规范和使用说明仍归既有interface-system.md与student/README.md；验收截图、独立Agent代码/视觉报告仅存`/tmp/flavoglycolab-task-039/`，不进入运行或公开数据。实际验证和边界见REPORT-039，三个状态门不晋级。

## TASK-052：分子身份切换与答题通行词（2026-10-25）

沿用现有职责：assets/molecules每个JSON唯一保存该显示结构的来源/定位/SHA、计算SDF、分组及待审状态，配套同名二维SVG；molecule-viewer.js维护固定身份白名单、生命周期及降级。任务02的按钮、合页及结构讲解归views/inquiry.js，app.js只编排切换，不另存第二份分子选择/学习真值。EMIQ结构仅为手工编码的Q3M代表，非整份产品或新实验数据。

learning-state.js唯一维护isAdminPass/validAnswer及提交标记，quest-state.js在原recorded/route答案中推导放行；app.js负责原生校验适配、导入/导师入口、拒绝陈旧AI回复和零评价请求，lab-state.js仅扩展已有文本长度检查。views/inquiry-tools.js允许通行词带入主线回答。沿用既有entry.eval.mode=admin_override与events，不增全局权限或进度真值；ADR0010定义长期边界。scripts/dev.py清点新增八项结构资产；工程守卫不替代三个审核门。


## TASK-053：提交一致性与分步分析（2026-10-25）

沿用原工件职责：app.js唯一持有在途评价的AbortController和不可变提交快照，编辑/上下文修订取消请求，陈旧/其他任务响应不重绘当前表单；learning-state.js恢复中断评价为degraded，quest-state.js从同一entry推导进度，evaluating暂停推进，确定性选项核对仍优先。无新增进度存储或教师结论。

analysis-engine.js在方法条件卡合并读取既有value/conditions，分离底物与供体、反应与终止条件；不补齐其他记录。views/workbench.js拥有四回合页签、折叠取样与加酶量展示，app.js只保存有界内存的未提交分析草稿/展示偏好，仍以run.analysis保存已提交事实。lab-state.js的plan新增三个可选分酶酶活性浓度字符串，旧记录迁移为空，随既有快照/导出流转；属于学生设计值，无文献默认值或真实观测。测试新增test_submission_browser.mjs，复用项目已有Playwright，不新增运行依赖。

## TASK-064：常驻器材操作台（2026-10-26）

`bench/provenance.json`唯一登记附件来源，不把附件中“已核实”的文字升级为本项目人审。派生引擎/场景/动画/方法说明保存在`bench/`，`bench-workspace.js`连接原框架，`app.js`负责挂载/清理、页签事件和保存；`lab-state.js.run.benchV53`是唯一器材存档，原learning仍是学习完成真值。旧阶段2–4表单型主场景由常驻SVG与器材右栏替代，原方案表单放入右栏；第1/5/6阶段沿用原职责。JSON/Markdown和旧快照覆盖器材过程，完成时仅建立演练的S01；上游修改重启已经运行的器材过程。三状态门不变；长期决定见ADR0012，验证见REPORT-064。

## TASK-065：学生实验百分制评分

scoring.js唯一维护24项主线与8项操作检查的20/40/40分配及派生汇总；views/scoring.js只渲染逐题/侧栏/记录页，不另存累计分。serve_lab.py沿用tutor_presets的语义要点，核验学生原文片段、去重、处理实质矛盾后给出semantic-v1分档，失败明确待评；不变更来源准入或模型配置。learning-state.js保存同一entry.eval中的有界分档与scoreAccepted继续确认，编辑清除；quest-state.js允许明确保留本次作答继续，得分不变。lab-state.js的JSON/Markdown导出复用评分计算；所有操作分只读TASK-064的run.benchV53。docs/design/student-scoring.md是可读规范，ADR0013解释形成性与正式成绩边界；teacher模块仍未启用。

## TASK-066：操作期侧栏与器材面板收敛

`components.js`仅维护当前会话的操作期折叠覆盖，进入第2–4部分默认收起、手动选择优先、离开恢复普通偏好，不写入学习记录；`index.html #bench-steps`与`app.js`在原侧栏下独立挂载步骤，`bench-workspace.css`统一消费共享`--fg-rail-width`。`bench/`不再提供局部仪器/文献/记录/导出/重做五入口，仪器说明归入器材操作，底层日志和总记录导出保留；`paper-notebook.js`复用既有路线与分析方法展示文献参照。第2/6部分不显示对照入口，第3/4部分保留；操作条使用共享绿色。验证见REPORT-066，三状态门不变。

## TASK-067：操作台原生三栏与步骤浮层

`bench-workspace.js`组织原生阶段视图与步骤popover；`bench/template.js`只渲染中/右栏模板，`bench/panels.js`用具名器材注册表渲染只读视图，`bench/bench.js`只处理当前器材DOM、动作和生命周期。器材按钮使用`data-bench-action`，宿主学习/方案继续使用原app事件；拖动命中限定当前操作台。`design-tokens.css`新增响应栏宽及工作区留白，普通任务与操作台共用；`bench-workspace.css`唯一管理布局/滚动，`bench.css`限定器材外观和动画。已删除Shadow DOM/slot、嵌套workspace及`integration.css`。ADR0014接替ADR0012的隔离技术，保留其存档/门禁/样品约束；教师/科学/发布门不变。

## TASK-068：大场景与右栏操作归属

`bench/template.js`将中栏收敛为标题、场景、状态，删除场景短行和放大入口；当前步骤/定位与继续按钮归入右栏。`bench-workspace.css`让中栏底边对齐左下Logo，右卡仍保留笔记本16px间距，`bench-inspector-body`是右栏唯一内容滚动容器。`bench.js`删除失效绑定并同步滚动所有者；仅在SVG场景抑制文本选区与原生拖动，不修改器材引擎、学习或评分语义。规范及验证见TASK/REPORT-068，三个审核门不变。

## TASK-070：报告首个页签（实施登记）

`paper-notebook.js/CSS`唯一维护笔记本dialog的五页容器及顺序（实验报告、论文对照、三篇论文）；`experiment-notebook.js/CSS`继续唯一渲染报告内容，`app.js`编排同一`run.notebook`的事件与入口，不在主页面复制表单。`tests/test_notebook_modal_browser.mjs`唯一维护图标→首个报告页→切页/关闭/重开与响应布局的专项守卫。状态、文献数值和评分职责不变，闭环见TASK/REPORT-070。

## TASK-069：实验笔记本、文献数据分析与最终实验报告（实施登记）

| 唯一工件 | 职责与边界 |
| --- | --- |
| `frontend/student/notebook-state.js` | `run.notebook`七节预习、结构化条件/探究字段、批注、文献分析写回、确认/终稿版本、内容指纹与本地人工终评；只保存学生计算输出与来源指针，不复制DQ测量表，不伪造教师身份 |
| `frontend/student/experiment-notebook.js`、`.css` | TASK-074：同一份笔记本的连续报告、条件表/探究留白、正文Markdown与正式打印；正文外实验设置、计划确认和终评；过程不显示分数 |
| `frontend/student/content/literature-analysis.json` | 三篇正文全部图/分面/表、Niu SI七项（含16个PCR命名分面）及关键方法/正文的唯一分析目录；以DQ/条件组ID引用数值，受限SI只给官方查看路径 |
| `frontend/student/views/literature-analysis.js` | 来源→鉴定→提取→计算→解释/比较的路线差异任务与报告写回；不把文献值当本次观测 |
| `frontend/student/analysis-engine.js`、`content/demo-content.json` | 后者`data_query.records`继续唯一保存活动文献数值/条件；前者按明确值角色和完整条件组核对、白名单计算，缺前提fail closed |
| `frontend/student/scoring.js`、`views/scoring.js` | `notebook-100-v1`的24目标66/12/22派生；05—10按human_direct删除机械记忆分并转至附近体系/探究/计算目标；旧`practice-100-v1`只作历史兼容 |
| `scripts/build_literature_analysis.py` | public图表目录、DQ引用、来源SHA、条件组和查看路径检查；公式另由Node专项核验；无私有SI也可检查public流程，不生成受限载荷 |
| `frontend/student/assets/literature/task-069/`、`assets/literature/sources.json` | 原页/裁图的预留归属；本轮没有新裁图，实际使用既有PDF原页，不新增路径/SHA例外或SI载荷 |
| `tests/test_notebook_state.mjs`、`test_literature_analysis.mjs`、`test_notebook_browser.mjs` | 报告生命周期、来源/计算负例、三路线完整流程与过程无分数的工程守卫 |
| `temp/task-069/`、`data/derived/task-069/` | 本地基线、原件核对、受限分析和QA证据；不成为public运行或测试依赖 |

`tests/fixtures/task-068-learning.json`只保存历史学习/导入字段，用于旧档和旧评分的测试；不由浏览器加载，不新增活动题库。`bench/{engine,panels,bench}.js`只在既有器材能力内核对计划用量与设备设置；`bench/teaching.js`投影检测方法，10 μL原句紧随糖检测，不归作黄酮进样量，运行计划仍由宿主持有。

`lab-state.js`继续拥有`run.plan`与旧档迁移，`benchV53`继续是实际动作真值；新报告确认版本不是第二份可变计划。`app.js`只编排保存、请求失效和导出。ADR0015记录报告生命周期与旧评分兼容；最终实测以REPORT-069为准，三个审核门不因此晋级。

## TASK-072：侧栏、原位步骤与底部入口

`components.js/CSS`唯一维护Logo的侧栏展开／确认返回、更多及新收起按钮。`bench-workspace.js/CSS`唯一维护同一组步骤在原位向右扩展及定位，完成标记不替换序号。`paper-notebook.css`与`styles.css`维护笔记本和导师并排；右卡与入口的相对位置已按TASK-073纠正。`tests/test_navigation_chrome_browser.mjs`维护三路线、键盘／触屏与资料页入口专项；现有报告／学习和器材状态职责不变。并行首页由TASK-071独立维护，验证与限制见REPORT-072。

## TASK-073：右卡与入口顶边留距

`styles.css`唯一维护普通右卡，`bench-workspace.css`唯一维护器材右卡：宽度>900px时面板底边距两个并排入口顶边16px；后者约束网格行最小高度，避免矮屏被步骤栏撑高。≤900px继续使用流式页面，≤550px的主应用页面为两组底部入口留出间距；`tests/test_navigation_chrome_browser.mjs`覆盖两类面板、三器材阶段、矮屏滚动与窄屏跨页入口。其它职责与审核状态不变。

## TASK-071：实验首页

`views/pages.js`投影首页及既有阶段准入；`homepage.css`只维护首页布局和隐藏首页悬浮入口；`app.js`复用既有新实验确认、续接与设置对话框，并在首页显示本机保存状态。`tests/test_homepage_browser.mjs`覆盖首次进入、确认／取消、恢复草稿和多视口；沿用本项目已有实验台示意图。未新增学习状态或科学数据。


## TASK-074：正式报告正文与探究留白

`experiment-notebook.js/CSS`唯一维护首个页签的连续报告结构、字号/字重、条件表与留白；`reportPrintView`复用同一文档投影，`reportMarkdown`只导出正文。`notebookMarkdown`继续服务完整记录审计，不取代正式报告出口。三处来源关联与既有自查放在正文外的实验设置，批注请求不再呈现，历史批注仍保存。

`notebook-state.js`新增可选空白`reportInfo`（name/studentId/date），维护旧档恢复与终稿快照；修改署名使终稿评价失效，不作废已确认实验计划。`lab-state.js`只在既有换路线分支保留署名；`app.js`编排保存、重复条件字段同步与两种正文导出。五页顺序、实际动作、评分及三个审核门不变。附件仅供只读排版参考，未引入公开资产或运行依赖；责任与实测见TASK/REPORT-074。


## TASK-075：报告正文与工具双栏

`experiment-notebook.js/CSS`复用文献页的`notebook-paper`左右比例：左栏仅呈现报告正文与填写区，右栏为目录、导出/打印、实验设置、计划确认、数据分析入口、终评和过程记录。两栏独立滚动；≤620px与PDF页一致改为上方60dvh阅读区、下方工具区。`app.js`用既有锚点事件定位/聚焦左栏章节，`paper-notebook.js`只在UI刷新时保留两栏滚动位置及具名展开项，不将这些偏好写入学习状态。`test_notebook_modal_browser.mjs`与`test_submission_browser.mjs`维护布局、定位、切页及异步评价守卫。正文、打印/Markdown、报告状态、科学来源及评分职责不变；实测见REPORT-075。

## TASK-076：三幕引导与实验平台入口

`views/inquiry.js`投影目标分子、合成难点及三篇既有研究卡；第三幕的报告纸和笔记本只是示意，不复制报告正文或数据。`styles.css`维护示意动画、入口锁定外观及左右面板入场；`app.js`编排动画结束、入口解锁和既有`exploration.step`，重看不降低已完成进度。`navigation.js`检查直达/续接并兼容旧第四幕地址，`views/pages.js`令首页第一阶段未完成时回到引导。`tests/test_intro_journey_browser.mjs`覆盖正常/减少动态效果、直达、旧档和视口；原笔记本、评分及三个审核门不变。结果见TASK/REPORT-076。

## TASK-077：报告与导师介绍动画、入口定位

`views/inquiry.js`以原R1/R2/R3主题色展示现有文献卡，并在第三幕投影报告与AI导师介绍。`assets/intro/blank-report-first-page.png`是新实验的空白报告首屏截图，非报告正文真值或学生存档；单一路径/SHA由`scripts/export_public_repository.py`精确守卫，`scripts/dev.py`核查运行资产。

`app.js`只在两个介绍图可见时编排报告入笔记本、笔记本及导师逐个飞向真实入口，收缩过程中禁用入口；完成时点击入口先进入原第一阶段。动画是临时视图状态，回看不清记录，减少动态效果保留静态预览并立即解锁。`styles.css`和`paper-notebook.css`使用共同的入口右侧、尺寸、间距及底边变量；`app.js`根据实际右栏及滚动/尺寸变化更新共享右边距。测试继续由`test_intro_journey_browser.mjs`和`test_navigation_chrome_browser.mjs`覆盖。科学内容、报告状态及三个审核门不变。

## TASK-078：三篇文献逐篇实验

`lab-state.js`将活动路线保存在`run`，其余路线保存在`run.journeyRuns`；每份独立含`notebook`、已确认计划、实际器材日志和分析，切换时共享署名/阅读笔记并递增上下文修订。`notebook-state.js`在同一路线报告中保存分节原文草稿、来源SHA、页码、逐字证据和模型提取片段；修改摘录撤销对应审查。三篇各有实际S01与本篇身份/数据分析后才开放比较；终稿执行快照冻结三篇，不产生样品测量。

`scripts/serve_lab.py`的`paper_review`仅对已登记且SHA一致的PDF使用`pdftotext`核验单页连续摘录，再调用既有模型判断章节相关性；换行/字形对齐后只保留可还原至学生摘录的原字符，格式无效且时间允许时最多重试一次。缺工具、模型、原件或有效回应均不通过；机器初审与教师审核独立。`paper-notebook.js/CSS`维持五页容器与文献左右栏，`app.js`投影每篇的阅读、审查、计划和分析；`experiment-notebook.js/CSS`只从同一状态投影骨架、解锁内容及比较/打印/Markdown。

`scoring.js`/`views/scoring.js`对新三篇流程返回待审、不套用旧单路线总分；旧报告与评分按历史语义读取。空白旧档可进入新流程；已有正文/操作的旧档保留并提供显式归档入口。导入缩略图重新取自全新报告，同一路径SHA由公开导出脚本精确维护。详见[ADR0016](docs/adr/0016-three-paper-reading-journey.md)和[REPORT-078](docs/reports/REPORT-078-three-paper-guided-reports.md)。

## TASK-080：预习、笔记本与设置呈现

`app.js/styles.css`投影预习步骤与示例；`experiment-notebook.js/CSS`负责报告目录卡与文献探索卡，过程记录仍由既有存档和记录页维护。`paper-notebook.js/CSS`负责三篇简介、笔记与六阶段对照的呈现和切换，`views/inquiry.js`仍是对照及分析内容唯一投影，原独立地址兼容。`components.js/CSS`管理跨页设置分组和原有开关；状态、来源和审核规则未改。`tests/test_guided_notebook_settings_browser.mjs`维护本次桌面/手机交互守卫。

## TASK-081：预习与论文对照简化

`app.js/styles.css`负责直接打开笔记本及默认展开的 Pei 示例；`paper-notebook.js/CSS`不再提供六阶段按钮，固定整体对照并保持两种视图标题/切换。`views/inquiry.js`共用原对照数据与结论分析，兼容 `#/papers` 阶段视图。状态、来源和科学规则不变。


## TASK-082：首页分子导览与外部入口（部分完成）

`views/pages.js`与`homepage.css`负责首页，`views/inquiry.js`复用既有合成难点来源图投影，`molecule-viewer.js`及`assets/molecules`仍是结构与查看生命周期唯一归属。首页3D地址为独立8768服务的显式外链，不是本仓库运行依赖或记录桥；FlavoRetro只在服务器本机运行，既有TASK-035限定交接合同不变。`tests/test_task082_homepage_browser.mjs`守卫新首页；三个状态门不变。


## TASK-093：三维操作区集成（部分完成）

`platforms/lab3d-source/` 保存指定 5177 的实现；`scripts/build_lab3d.py` 运行上游构建并在设计、结果页加入宿主导航，构建产物不进入 Git。`scripts/serve_lab.py` 仅允许该子应用同源嵌入；`portal/src/pages/BenchPage.vue` 在操作阶段展示三维设计页，R1/Pei → r2、R2/Zhang → r3、R3/Niu → r2-extension，并保留历史操作台入口。三维会话和门户学习进度不是同一份状态：未建立计划、操作、结果及解锁的同步，不能把三维动作写作旧流程动作。开发预览中的三维子应用仍使用其独立浏览器存储。首页五路线组件存在但当前未挂载。构建和服务见 `docs/operations/collaboration.md`，验证与风险见 REPORT-093。


## TASK-094：当前目标分子—路线任务—三维实验流程

现有首页保留，主入口 `/` → `#/experiments`。活动显示编号为 R1 化学糖基化、R2 化学水解、R3 双酶糖基化（工程菌拓展）、R4 单酶水解；旧论文与三维内部标识保留适配，不作全局重命名。长期决定见 `docs/adr/0017-continuous-route-journey.md`。

| 工件 | 唯一职责 |
| --- | --- |
| portal/src/pages/CoursePage.vue | 任务、准备、protocol 3 场景宿主、结果、比较、当前记录与按新编号索引的文献资料；场景按实验编号稳定挂载 |
| portal/src/services/courseJourney.js | 非数值路线与比较说明、新旧标识适配、本地实验/比较记录、计划与结果校验；不维护第二份化学数值 |
| platforms/lab3d-source/src/student/courseCatalog.ts 及既有依赖 | 可执行条件、数值来源与三维配方唯一真源；构建时生成供门户读取的目录 |
| platforms/lab3d-source/src/student/courseBridge.ts | 同源、同窗口、同实验编号的第 3 版通信；支持宿主重新请求 ready |
| flavoglycolab.course.host.v1.<runId> | 原三维宿主与门户共用的单次实验计划、进度摘要、结果及分析；浏览器本地 |
| flavoglycolab.journey.v2 | 比较任务、所关联实验编号、证据引用与结论；不复制数值 |
| tests/test_task094_journey.mjs、tests/test_task094_browser.mjs | 流程合同及隔离浏览器的实际三维步骤回归；不改学生记录或科学审定状态 |

历史内容目录和笔记仍由原模块负责，三篇论文的旧完成门不控制新流程。当前未接通通用逆向服务，不新增真实观测或跨设备保存。


## TASK-095：指定路线图与全屏实验

ADR-0018 规定当前显示与来源身份。原任务数值仍在三维目录，不由门户维护第二份。

| 工件 | 唯一职责 |
|---|---|
| portal/src/components/course/RouteMap.vue | 四主一拓展的非数值交互路线图；知识引导和任务页复用 |
| portal/src/components/course/RoutePrinciple.vue | 各路线结构变化、供体循环与判断问题；准备、实验、结果按需查看 |
| portal/src/pages/CoursePage.vue | 视口全屏宿主、浏览器全屏、保留同一实验的原理抽屉、跨路线证据分析 |
| platforms/lab3d-source/src/student/chemistry.ts、chemicalOperations.ts、courseCatalog.ts | scheme-2002 与 2011 归档操作分离；图示标准使用独立任务 ID；缺失操作量不填值 |
| platforms/lab3d-source/src/student/rackSeating.ts | 与既有微量管/15 mL 管模型对应的孔径、支撑及承托几何 |
| platforms/lab3d-source/src/student/immersiveScene.ts、chemicalStation.ts | 共同准备定位、通风橱板件避障、加热装置示意和可见样品标识 |
| tests/test_task095_sources.mjs、test_task095_browser.mjs、test_task095_batches.mjs、test_task095_motion.mjs | 来源及兼容合同、五标准与比较、多组持续性与正常动画专项 |
| docs/reports/REPORT-095-route-map-immersive-refinement.md | 实际完成范围、来源图 SHA、验证分母和 R1 未补齐清单 |

目录 course-4 与 course-3 兼容条件由三维导出；旧计划不被静默改写，旧 R1 数据不得自动作为新图示标准记录。原课件、数值来源与独立 5177 保持原有归属。

## TASK-096：实体运动与参考回答

`cameraSafety.ts`负责相机包络和分段路径；`objectMotion.ts`负责完整实体外形的退出、转运和装载。课程别名不得覆盖正在操作的物理位置。

`portal/legacy/student/reference-answers.js`是参考答案单一真源，Vue服务只重导出；参考不作为原文摘录、观测、评分或独立答题证明。`route-display.js`只映射旧三文献显示编号，不重写身份、存储键或数值。

结构化台账是关闭唯一主本；阶段构建、备份和证据在`temp/task-096/`。H2隔离原型不自动属于当前构建。

`consumables.ts`负责每会话的累计领用/废弃、明确更换记录和废弃盒内位置。计数不放在逐步骤重置的Physical.fields中；正常/演示/恢复共用同一资源状态。结果来源在三维charts和门户CoursePage常显，数值仍归原目录与来源记录所有。

`portal/legacy/student/notebook-state.js`继续是笔记本持久化与hydrate的唯一归属；保留可编辑参考字段的来源/编辑标记，不提升任务状态或评分。Vue和旧入口共用答案库的analysisReferenceValue，字段按证据编号区分；缺失和已存空字符串分别处理。


### TASK-096 A7：化学操作修订与独立制样

chemicalFeeds/chemicalFeedStation维护定性预分装物料；chemicalColumns维护同组分离/浓缩交接；deacetylation、hydrogenation与装置模块维护独立教学操作和互锁；wetCatalystWorkup/wetCatalystStation维护湿催化剂与产物流分离；pourClearance维护整器旋转扫掠，不将液体示意当体积测量。

chemicalAnalysisPreparation负责MS/NMR独立份、溶剂/装管收支和分析物料领取时点。operationRevisions是宿主/三维修订单一真源；course-5的R1修订2经计划/结果回传，旧R1可读但不自动计作新操作完成。workflow14保存旧状态审计，restoreCourseSession集中处理旧兼容标记，当前版本刷新不得重置光标。其他路线数值仍归原目录。

关键词解释保留后续CSP呈现/词典，继续断开观察后扫描、合并范围和单例保护，版本1.7-csp-observer-lifecycle。验证不改变许可或科学审定状态。


### A8撤回后的活动版本

按用户human_direct恢复A7，chemicalDoseDiagram与A8新增测试退出活动源码，保存在temp/task-096候选及回退备份。当前chemicalFeeds/chemicalFeedStation、course-5/workflow14/R1修订2按A7；A8历史报告不表示当前活动实现。浏览器记录不清空，不实施course-6降版转换。


### TASK-096 A9：只读器材认识与操作状态分离

zoneInventory只负责器材/试剂说明，不复制配方或条件数值。immersiveScene从实际登记模型、路线物料和工具解析展示源；zoneExplorer在同一画布的独立认识场景中复制外观，不复制含owner引用的userData，不移动原样品、派发Intent或保存第二份学习状态。外观副本共享几何/贴图，仅克隆并回收材质；关闭/重置/卸载释放自身控件与资源。原物理模型与安全取景仍归immersiveScene。TLC与完整冻干未实体化的交接在对应区明确说明。

区域请求复用既有待切换队列；当前动作完成后进入认识模式，检查自动演示先在动作边界暂停，返回/取消清理待切换。此模式不引入新schema、操作修订、来源或真实测量。长期选择见ADR-0019；temp/task-096/a9-lab、stage-a9、manifest/receipt与qa/a9-*仅为本次候选、冻结和验收证据，不成为第二份活动源码。
