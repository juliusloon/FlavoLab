# REPORT-067：操作台原生三栏移植与步骤悬浮菜单

## 对应任务
- TASK文件：[TASK-067](../tasks/TASK-067-native-bench-panels.md)
- 状态：Completed（本次界面范围；既有测试偏差另列）
- 基线提交与分支：main，85b9b68；TASK-058—066等已有未提交改动保全。
- 结果提交：pending；未提交、未push、未触发CI。
- 授权来源：human_direct，2026-10-27。

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 宿主阶段与布局 | frontend/student/bench-workspace.js、bench-workspace.css | 原生三栏、标题下路线强调标签、删除阶段分数与主线核对页脚、步骤悬浮菜单；桌面中/右栏各自处理溢出，窄屏流式 |
| 宿主接入与侧栏联动 | frontend/student/app.js、components.js、index.html | 原生器材挂载、步骤事件单一绑定、左栏/步骤互斥；导师/笔记本右边跟随器材卡；显式加载局部CSS |
| 原生可读模板 | frontend/student/bench/template.js | 将单行内嵌页面改为多行中/右栏模板；删除独立workspace、Shadow DOM/slot，TLC使用现有原生dialog语义 |
| 器材视图 | frontend/student/bench/panels.js（新增） | 从控制器提取只读器材视图，具名注册表用于增删器材说明/控件；原方法与参数文本保留 |
| 器材事件与命中 | frontend/student/bench/bench.js | 绑定既有DOM；器材按钮改用data-bench-action；拖动命中限定当前操作台；移除失效保存提示、未使用局部函数，复用共享转义 |
| 局部外观与场景 | frontend/student/bench/bench.css、scene.js | 用共享token重建局部控件/弹窗/动画样式；场景墙面和柜体统一配色；摇瓶标注不再遮挡设备点击 |
| 共享尺寸与资产 | frontend/student/design-tokens.css、styles.css、scripts/dev.py | 普通任务和器材栏共用响应栏宽，明确工作区留白；新增panels.js资产守卫；删除frontend/student/bench/integration.css及其引用 |
| 浏览器守卫 | tests/test_v53_bench_browser.mjs、test_v53_bench_helpers.mjs、test_scoring_browser.mjs、test_governance.py | 原生DOM/器材事件选择器，新增三栏、菜单、8组窗口尺寸、矮屏继续按钮可达、摇床命中及TLC弹窗回归；ADR编号守卫同步到14 |
| 开发规范与闭环 | frontend/student/README.md、docs/design/interface-system.md、ARCHITECTURE.md、docs/adr/0014-native-bench-panels.md、各索引、TASK/REPORT、STATE、PROGRESS | 唯一修改入口、布局/视图/事件边界及实际验证；ADR0014只接替ADR0012的样式隔离技术 |

## 实际操作与观察
- 以已有合法阶段存档复现指定8766页面：1536×900时原整页高1163px，左栏展开后步骤仍可见。原始截图和370项工作区文件指纹、既有diff保存在`/tmp/flavoglycolab-task-067/`。
- 操作台现在是本站原生中/右栏组件。无器材iframe、Shadow DOM、slot和嵌套workspace；学习资料原有论文PDF容器保留。模板、器材视图、事件、布局与局部外观各有明确文件归属。
- 展开左栏隐藏步骤；收起显示序号步骤条。hover、键盘聚焦/方向键或触屏点击显示完整菜单，支持Home/End/Esc、设备定位、外部关闭。popover使用顶层，不被左栏滚动裁切，也不重排主/右栏。
- 配置标题下用strong强调的绿色标签显示“R2 · 芦丁选择性水解”；三路线同一规则。删除“第 n / 6 部分”及“n / 4 项主线已核对 · 操作与思考分别记录”。
- 同一1536×900页面现整页高900px。普通任务与器材栏共用360px/宽屏400px响应宽度、24px顶留白和笔记本上方16px底边。长右栏内容在卡内滚动；600px高窗口中栏可局部滚动到继续按钮；≤900px中/右栏堆叠，≤760px自然页面滚动。
- 保留按钮/拖动、加样量核对、移液器取液与排液、动画、设备/前处理/检测、24步作答、方案/持久化/快照/导出/形成性评分的原状态入口。未改变engine/state/teaching、学习或评分规则。

## 验证
环境：已安装Node22.23.1、Chromium153.0.8010.12、仓库Playwright；Browser plugin not available，采用Playwright，无安装/升级依赖。命令前设置现有Node22 PATH和CHROMIUM_EXECUTABLE。public浏览器流程用临时127.0.0.1:8785服务，仅在该进程将AI配置指向不存在的QA路径，生产配置未变。

| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| `python3 scripts/dev.py check` | Python84：81通过、3个显式research跳过；Node137：135通过、2个既有文案断言失败；汇总返回非零，未声称全绿。详见public-check-final.log |
| `FRONTEND_URL=http://127.0.0.1:8785/ npm run test:bench-browser` | 中间版本389/389通过；后增加600px矮屏和继续按钮可达测试，最终以LAN427项结果为准，不叠加计数 |
| `FRONTEND_URL=http://10.70.160.64:8766/ npm run test:bench-browser` | 最终427/427；三路线完整操作、器材命中/拖动/键盘、动画离开取消、主线与方案、刷新/导出、侧栏/步骤互斥和浮层菜单；无应用错误/覆盖层 |
| `FRONTEND_URL=http://127.0.0.1:8785/ npm run test:browser` | 最终1596/1596，完整三路线、24步、分析/反思、记录/导出、门禁和受控AI反馈；workflow-final/results.json |
| `FRONTEND_URL=http://127.0.0.1:8785/ npm run test:case-route-browser` | 298/298，errors=[] |
| `FRONTEND_URL=http://127.0.0.1:8785/ npm run test:submission-browser` | 最终31/31，errors=[]，submission-final.log |
| `FRONTEND_URL=http://10.70.160.64:8766/ node tests/test_scoring_browser.mjs` | 最终21/21，errors=[]，scoring-final.log |
| `npm run test:pages-browser` | 原套件在首页既有AI图标textContent空白断言失败，前15项通过，无应用错误。未改原套件或AI启动器 |
| 临时跨页诊断 | 只在/tmp内将上述单一断言改为trim后继续，前143项通过，随后既有数据页无main h1与旧identity断言不符；不是通过的原套件，未修改数据页/仓库测试 |
| 浏览器几何/截图 | 1680×1000、1536×900、1280×720、1280×600、1024×768、820×900、760×900、390×844；测试两种侧栏、菜单/焦点/触屏、放大恢复、底边16px、局部滚动和无横向溢出。截图在bench-lan-final/ |
| 实际8766静态资产 | 12/12路径字节及SHA与本地一致，JS/CSS MIME正常；lan-assets.json。仅既有静态服务即时读取，未重启或更改unit/网络 |
| 收尾治理 | `PYTHONPATH=src python3 -m unittest discover -s tests -p test_governance.py -v`：9/9通过；`git diff --check`通过 |
| 预算与来源保护 | 345/345项其余基线文件SHA保持；25项既有路径变化（含删除integration.css）＋4项新增均在授权范围；318/318个本次维护文档本地链接有效，预算外变更0。原科学数据、engine/state/teaching、评分和来源登记不变 |

验证分母不合并：不同套件和重复执行有重叠。

## 与任务合同的偏差
- 增加panels.js及共享浏览器helper到允许清单，理由是按用户要求分离器材视图/事件，以及让既有真实操作驱动适配原生DOM。没有改动学习/评分/化学规则。
- 初次本机验证发现shell默认Python别名不存在、Node18/Playwright默认浏览器路径不匹配，改用已安装python3、Node22和Chromium153；未安装依赖。
- 工程检查首次因REPORT尚未建档报TASK/REPORT配对失败；新增ADR0014后，旧治理测试硬编码的连续编号上界13也需同步到14，已补入任务预算并更新该一处守卫。最终Python全部符合预期，汇总剩余为下面的既有Node失败。
- 移植后第一次专项保留了旧“展开栏仍显示步骤”的断言，按用户新行为改为栏/步骤互斥。新增原生DOM守卫最初错误包含了既有论文PDF容器，改为只禁止器材iframe/slot/独立workspace。
- 完整流程首次连接带私有AI配置的临时8784进程，触发public期望未配置的测试前提失败；换到进程内禁用AI配置的public QA服务，不改变生产配置。
- 完整流程发现R3摇瓶文字标注覆盖摇床点击，新增标注pointer-events规则及真实点击回归，最终完整流程通过。
- 额外检查600px高窗口发现中栏继续按钮可能进入底部浮层留白，改为矮屏中栏局部滚动并增加可达性断言，最终427项通过。

## 数据、许可与审核门
- research_evaluation：历史候选和工程验证；不新增独立化学实验确认。
- teaching_case_review：22/22待审，人工批准0；原附件方法仍为待审来源输入。
- public_teaching_release：not_started，public_release=false；代码和LAN调整不等于正式教学发布。
- 未改data/、metadata/、来源字节和bench/provenance.json，不推断出版/附件再分发授权；未提交或push。

## 已发现但未改的问题
- 已由REPORT-066记录的两项Node测试偏差：test_case_page的报告值说明、test_data_query的空态/计数，与当前既有文案不符。
- 原pages套件要求AI图标textContent为空字符串，实际含HTML格式空白；临时诊断继续到数据页后还暴露旧main h1期望与现有数据页不符。案例/数据页实现及这些旧断言保持原样，没有改写相关文案或图标标记。

## 遗留风险、仓库与CI
- main/85b9b68工作树包含用户此前已有改动；未重置、未提交/push、未触发CI。
- 浏览器为单一Chromium引擎及模拟视口/触屏；未验收实体设备、Safari/Firefox、真实AI质量、课堂并发或教学效果。
- 截图/日志/临时诊断位于/tmp，不作为科学来源或提交文件。两个QA临时服务收尾停止，实际8766服务保持运行。

## 建议的下一TASK
仅建议另行对齐既有页面测试与现有产品文案；本任务不自动执行。
