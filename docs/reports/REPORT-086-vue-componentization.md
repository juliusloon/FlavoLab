# REPORT-086：前端 Vue 组件化与规范化工程改造

## 对应任务
- [TASK-086](../tasks/TASK-086-vue-componentization.md)；状态：**Completed**（2026-11-15）；授权：human_direct。
- 基线：TASK-085 的 Vue 外壳（parity 47/47）。本报告为最终进度报告，取代前序 In Progress 版本。

## 最终架构
- `frontend/student/` 字节冻结（`/lab/` 兼容镜像）；Vue 实现为唯一运行入口 `/`。
- `portal/src/lab/engine.js`：冻结时点 app.js 副本，保留事件委托、hash 路由、保存/校验、AI 请求与全部后置钩子（attachMolecule、startIntroAssembly、mountBenchWorkspace、bindAnalysisPanels 等）；render() 派发链已退役（仅保留 locked/unknown 与 practice-100 升级页两个残余分支），死函数 notebookEntry/notebookPlanSummary 已删除。
- `portal/src/lab/pageHost.js`：eager glob 按文件名约定注册 `pages/*Page.vue`（camelCase 键），每次 render() **同步**重建页面组件（语义等同旧 innerHTML 重建）；同步挂载保证引擎后置钩子在真实 DOM 上运行。
- 页面组件（9 个，全部通过 parity）：`pages/` 下 Records / Home / Papers / Notebook / Intro / RouteSelect / Task / Bench / Stage / Analysis；功能子组件 30+ 个在 `components/<feature>/`。
- 外壳组件（`components/shell/`）：SiteControls、TutorPanel、TutorLauncher、NotebookDialog、NotebookLauncher——由 App.vue 渲染，`labShellPlugin` 从编译外壳剥离对应节点，引擎继续填充与绑定（mountSiteHeader / mountPaperNotebook / toggleTutor）。
- 交互连续性：迁移页保留 data-action/id/name 交引擎委托；组件侧自挂载移植（bench/intro 的临时方案）已在同步挂载修复后撤除，引擎恢复完全所有权。

## 队列执行记录
- Phase 1（本代理）：接缝 + RecordsPage，6/6。
- Phase 2-3（9 子代理并行）：home 8/8（休眠转正）、papers 34/34、notebook 14/14、intro 13/13、routeSelect 19/19、task 21/21（harness；该键在当前流程不可达，如实记录）、bench 14/14、stage 24/24、analysis 16/16。
- 关键修正：pageHost 由异步动态 import 改为 eager 同步挂载（根因：引擎后置钩子在微任务前跑空），消除三处组件侧移植补丁。
- 退役：render() 死分支删除 + 死函数删除 + 导入清理（node --check + rg 验证）。
- 外壳组件化：5 个 shell 组件 + 编译外壳剥离 + 全 parity 复验。

## 验证（最终）
| 检查 | 结果 |
| --- | --- |
| parity 全套 11 个套件 | **216/216**（085: 47、086 components: 6、home 8、papers 34、notebook 14、intro 13、routeSelect 19、task 21、bench 14、stage 24、analysis 16），全部含 DOM 归一化 + 截图像素级比对 + 交互冒烟，页面错误 0。 |
| `npm test` | 177/177。 |
| `python3 -m unittest discover -s tests` | 99 项：2 项历史遗留失败（Git 索引治理、百分数守卫）、3 项显式 research 跳过。 |
| `/lab/` 回归：三篇文献浏览器套件 | 90/90（后台运行，结果同前）。 |
| `/lab/` 回归：提交导出套件 | 19/19。 |
| LAN 实服务 | `/` 与 `/lab/` 首页、Vue 组件页、外壳元素全部正常，控制台错误 0。 |

## 归一化规则（两测试共享，无语义差异）
空白折叠（`><`）、`class="icon "`/`class="identity-tile "` 尾空格、`<!---->` 与 `<!--v-if-->` 占位注释、`<option selected>` 属性顺序。

## 偏差与事实记录
- `task` 键为死代码（notebook-100 流程 activeTask 恒空、practice 流被升级页截获）；TaskPage 保留并经 harness parity（21 项），供未来流程启用。
- `renderWorkbench` 五阶段视图与 `routeConfirmation/explorationScene` 在当前主流程不可达（notebook-100 链被笔记本入口接管）；routeSelect/stage 页按旧链**实际渲染内容**转写（与 /lab/ 比对的硬门禁），死视图未转写。
- 已知次要差异（不修复，记录在案）：pageHost 重建会重置 #main-content 滚动（旧 innerHTML 置换保留滚动）；跨文档截图存在 ≤64px 且 Δ≤1 的 Chromium 抗锯齿抖动（analysis 套件以预算形式断言）。
- 侧栏操作台步骤导航在 Vue 入口经引擎 benchController 恢复后已可用（同步挂载修复的连带收益）。
- 一项 7 分钟陈旧构建锁在 swarm 期间由代理清除，无残留。

## 尚未解决（继承）
仓库未提交/推送；公众发布未验收；3D 平台未整体导入（外链）。Vue Router 未引入——引擎副本继续承担 hash 路由与动作分发，作为受 parity 守护的稳定内核。
