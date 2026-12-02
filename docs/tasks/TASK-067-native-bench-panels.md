# TASK-067：操作台原生三栏移植与步骤悬浮菜单

## 合同元数据
- 任务ID：TASK-067
- 状态：Completed
- 基线分支：main
- 基线提交：85b9b68；保留TASK-058—066等全部既有未提交改动。
- 授权来源：human_direct（所有者2026-10-27明确要求修复左栏/步骤重叠、调整阶段标题、删除两处冗余说明、将可视化原生移植并规范组件维护）。
- 人工负责人：项目所有者
- 执行者：Cano / Codex
- 修改预算（逐路径允许清单）：`frontend/student/{index.html,app.js,components.js,design-tokens.css,styles.css,bench-workspace.js,bench-workspace.css,README.md}`；`frontend/student/bench/{template.js,panels.js,bench.js,bench.css,integration.css,scene.js,motion.js}`；`tests/{test_v53_bench_browser.mjs,test_v53_bench_helpers.mjs,test_inquiry_browser.mjs,test_pages_browser.mjs,test_scoring_browser.mjs,test_submission_browser.mjs}`（后四者仅适配原生DOM/器材事件选择器及本次布局契约）；`scripts/dev.py`（仅资产清单）；`docs/design/interface-system.md`；本TASK、同号REPORT、`docs/{tasks,reports,adr}/README.md`、`docs/adr/0014-native-bench-panels.md`、`ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`。
- 关联ADR：0012的样式隔离实现由新ADR0014接替；状态/科学职责不变。
- 必要工程守卫补充：`tests/test_governance.py`仅将既有ADR连续编号上界从13更新至本任务新增的14，不放宽其它治理约束。

## 目标
将第2—4阶段可视化接入现有原生DOM及共享三栏视觉规范。左栏展开时隐藏步骤，收起时保留步骤条，hover/键盘焦点或触摸点击显示完整步骤菜单。阶段标题下用强调标签展示路线，移除阶段分数和主线核对页脚文案。桌面不因内嵌布局拉长整页，移动端自然排列，保留真实器材操作、主线作答、方案和原存档/评分。

## 背景与已核实事实
- 当前`bench/bench.js`通过Shadow DOM加载独立模板和两份CSS，另有嵌套workspace和slot；两套布局、蓝色配色、固定高度和覆盖规则并存。
- `#bench-steps`在左栏下独立渲染，展开时未隐藏，收起时仅隐藏文字且不能显示完整菜单。
- 当前工作树已有大量已授权改动，执行前记录全部tracked/untracked有效文件SHA和既有diff至`/tmp/flavoglycolab-task-067/`；不得回滚这些修改。

## 范围
### 允许项
- 操作台模板、控制器、CSS及宿主适配，统一使用共享token；清除已失效的独立页面样式及integration覆盖层。
- 器材事件限定在原生操作区域，学习/方案事件仍由现有app处理；保留一个操作台状态入口。
- 必要的浏览器契约、现有资产清单及维护文档更新。
### 禁止项
- 不修改data/、metadata/、来源字节/许可、科学规则、评分算法、学习结构、模型、后端接口、服务/网络配置；不提交或push。
### 涉及目录及文件职责
| 职责 | 文件 | 拟改动 |
| --- | --- | --- |
| 宿主三栏、标题及步骤菜单 | bench-workspace.*、components.js、app.js、index.html | 原生挂载、折叠联动、hover/focus/触摸、滚动与标题归属 |
| 器材视图与交互 | bench/template.js、bench.js、bench.css、scene.js、motion.js | 多行模板、限定器材事件、局部组件CSS、共享配色与动作生命周期 |
| 共享尺寸/视觉规范 | design-tokens.css、styles.css、interface-system.md | 三栏尺寸唯一来源及清楚的样式责任 |
| 验证及运行资产 | tests/中允许项、scripts/dev.py | 原生DOM回归和清理资产引用 |
| 闭环 | TASK/REPORT/ADR及索引、ARCHITECTURE/STATE/PROGRESS、前端README | 真实结果与开发约定 |

## 非目标
- 不重画整站、不变更课程/化学数据、不升级依赖、不部署新服务、不验收正式教学发布。

## 必须执行的操作
1. 保存既有工作树指纹、记录原页面几何和截图。
2. 将模板、样式及事件移植为原生组件；消除重复workspace、Shadow DOM和覆盖样式。
3. 实现步骤条与左栏互斥、悬浮/焦点/触摸菜单及指定文案调整。
4. 在桌面/矮屏/窄屏验证三栏、无溢出、完整三路线、作答/方案持久化、动画取消、弹窗和论文/导师入口。
5. 运行public工程检查、专项和完整浏览器回归，核对实际8766静态资产，记录失败与边界并更新当前事实。

## 验收标准
- [x] 展开左栏完全隐藏实验步骤；收起后的步骤条可hover/focus/点击显示完整可用菜单，菜单不重排三栏且不被裁切。
- [x] 配置标题在前、路线强调标签在下；指定两处冗余文案删除。
- [x] 器材可视化无Shadow DOM/iframe/slot/嵌套workspace（既有学习资料中的论文PDF容器保留），颜色与三栏尺寸来自共享token；桌面页面高度不被操作台撑长。
- [x] 三路线完整操作、加样核对/动画、方案、主线作答、原存档/导出与评分通过适当回归。
- [x] 预算外文件SHA不变；科学/教师/发布三个门不晋级。

## 验证
    python3 scripts/dev.py check
    FRONTEND_URL=http://127.0.0.1:8784/ npm run test:bench-browser
    FRONTEND_URL=http://127.0.0.1:8784/ npm run test:browser
    FRONTEND_URL=http://127.0.0.1:8784/ npm run test:pages-browser
    FRONTEND_URL=http://127.0.0.1:8784/ npm run test:submission-browser
    FRONTEND_URL=http://10.70.160.64:8766/ npm run test:bench-browser

## 停止条件
- 必须修改科学/评分真值或冻结数据、来源冲突、必须变更部署配置、同一根因连续三次修复失败。

## 报告要求
生成`docs/reports/REPORT-067-native-bench-panels.md`，如实记录验证分母、偏差和未测范围；更新STATE/PROGRESS及架构工件责任，不自动开始下一TASK。
