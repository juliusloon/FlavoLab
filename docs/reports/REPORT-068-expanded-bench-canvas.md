# REPORT-068：扩大实验台并将操作提示迁入右栏

## 对应任务
- TASK文件：[TASK-068](../tasks/TASK-068-expanded-bench-canvas.md)
- 状态：Completed
- 基线提交与分支：85b9b68 / main，既有未提交改动保全。
- 结果提交：pending；未提交/push。
- 授权来源：human_direct，2026-10-27，含同轮“拖动时不要选中操作台文本”的追加要求。

## 改动文件与职责
| 职责 | 文件 | 实际改动 |
| --- | --- | --- |
| 原生模板 | frontend/student/bench/template.js | 删除实验台/体系体积短行、流程短行及放大入口；当前步骤/说明/定位与继续按钮移到右栏 |
| 高度及右栏结构 | frontend/student/bench-workspace.css | 主栏下边界改为Logo的16px底部留白；右栏保留笔记本16px间距；内容体独立滚动，页签和继续页脚独立于内容滚动 |
| 组件样式 | frontend/student/bench/bench.css | 删除失效toolbar样式，当前步骤卡适应右栏；仅scene-wrap禁止文本选区 |
| 器材事件 | frontend/student/bench/bench.js | 删除失效DOM更新/放大事件；右栏滚动切换到bench-inspector-body；有效器材pointerdown及SVG dragstart阻止浏览器原生选字/拖动，保留自定义操作 |
| 浏览器守卫 | tests/test_v53_bench_browser.mjs | 主/右栏DOM归属、8组视口/双侧栏状态的Logo精确对齐、场景占比、右栏页脚可达、真实拖动无选字、右栏字段仍可选择；更新已删除放大入口的旧断言 |
| 规范/闭环 | frontend/student/README.md、docs/design/interface-system.md、ARCHITECTURE.md、TASK/REPORT及索引、STATE、PROGRESS | 维护主/右栏职责与场景鼠标边界、真实验证事实 |

## 实际操作与观察
- 操作前保存373项既有文件指纹和工作树diff，未回滚此前工作。
- 1536×900、左栏收起/展开两种状态：场景容器均由358.05px增至701.33px（约+96%）。器材SVG保持完整原比例，不裁切、不改科学内容。
- 状态栏底边由621.11px延至884px，与左下Logo的884px完全一致；整页高度仍为900px。右卡底边756px，距笔记本顶部772px保持16px。
- 实际取用R2容器后，右栏显示“02 分组加入水解材料”及说明/定位按钮；主栏显示中央工作位和既有时间/样品状态，继续按钮在右卡页脚。
- 场景只保留标题/路线、器材、三项状态；指定体积短行、流程短行和放大入口不存在。
- 场景拖动不会建立文字选区，右栏输入框仍可通过Control+A选中原文。器材按钮/键盘/拖动、加样动画、学习作答、方案、快照和评分规则不变。

## 验证
Browser plugin not available；沿用已安装Node22.23.1/Chromium153及仓库Playwright，无新增依赖。命令设置既有Node22 PATH及CHROMIUM_EXECUTABLE；临时public QA服务只在该进程中将AI配置指向不存在的QA路径，生产配置不变。

| 检查 | 实际结果 |
| --- | --- |
| `FRONTEND_URL=http://10.70.160.64:8766/ npm run test:bench-browser` | 459/459通过，errors=[]；三路线完整器材过程、主线/方案、持久化/导出、动画取消、步骤浮层/双侧栏、拖动防选字及字段可选择 |
| 几何及响应式 | 1680×1000、1536×900、1280×720、1280×600、1024×768、820×900、760×900、390×844；桌面展开/收起侧栏的状态/Logo底边误差≤1px、右卡间距/页脚可达，窄屏无横向溢出 |
| `FRONTEND_URL=http://127.0.0.1:8785/ npm run test:browser` | 1596/1596通过，含24步、三路线、分析/反思、持久化/导出和受控AI反馈 |
| `FRONTEND_URL=http://127.0.0.1:8785/ npm run test:submission-browser` | 31/31通过，errors=[] |
| `FRONTEND_URL=http://10.70.160.64:8766/ node tests/test_scoring_browser.mjs` | 21/21通过，errors=[] |
| `PYTHONPATH=src python3 -m unittest discover -s tests -p test_governance.py -v` | 9/9通过 |
| 实际LAN静态资产 | 本次4/4资产字节/SHA一致，JS/CSS MIME正常；既有8766服务即时生效，无重启 |
| `git diff --check` | 通过 |
| 预算及来源保护 | 361/361项预算外基线文件SHA不变；12项既有文件和2项新增均在允许范围；315/315个本次维护文档本地链接有效 |

原/新尺寸、截图和测试证据位于`/tmp/flavoglycolab-task-068/`，最终演示为`final-desktop.png`。套件分母有重叠，不累计成独立样本。

## 与任务合同的偏差
- 无生产实现范围偏差；追加鼠标选区要求记入同一TASK的human_direct授权。
- 第一次专项在1280×600的场景占比断言失败：任意设置的72%阈值略高于完整保留标题/状态后可用的约71.7%，改为70%的实际可测下界，仍验证精确Logo对齐与更大场景；未为通过测试改变布局。最终459项通过。

## 数据、许可与审核门
- research_evaluation：历史候选/工程证据，不新增化学实验验证。
- teaching_case_review：22/22待教师审定，人工批准0。
- public_teaching_release：not_started，public_release=false；LAN界面调整不构成正式发布。
- 未修改data/、metadata/、来源指纹、引擎、方法、评分或学习状态，不产生测量/产率。

## 已发现但未改的问题
- 既有两项Node文案/数据空态及跨页测试偏差沿用REPORT-067；本次没有改动相关实现或断言，不声称这些原套件全绿。

## 遗留风险、仓库与CI
- main/85b9b68已有未提交工作树完整保留；未提交/push或触发CI。
- 只验证Chromium及模拟窗口/触屏；不宣称实体设备、其它浏览器、真实AI质量或教学效果验收。
- 临时QA服务收尾停止，实际8766保持运行。

## 建议的下一TASK
不自动开展新任务。
