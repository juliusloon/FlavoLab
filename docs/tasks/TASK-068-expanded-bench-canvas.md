# TASK-068：扩大实验台并将操作提示迁入右栏

## 合同元数据
- 任务ID：TASK-068
- 状态：Completed
- 基线分支/提交：main / 85b9b68；保留此前全部未提交改动。
- 授权来源：human_direct（所有者2026-10-27要求实验台放大、删除体系体积/流程说明及放大入口、当前步骤与继续按钮移至右panel、状态栏底部对齐左下Logo底部）。
- 人工负责人：项目所有者
- 执行者：Cano / Codex
- 修改预算：`frontend/student/bench/{template.js,bench.js,bench.css}`、`frontend/student/bench-workspace.css`、`tests/test_v53_bench_browser.mjs`、`frontend/student/README.md`、`docs/design/interface-system.md`、`docs/tasks/TASK-068-expanded-bench-canvas.md`、`docs/reports/REPORT-068-expanded-bench-canvas.md`、`docs/{tasks,reports}/README.md`、`ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`。
- 关联ADR：沿用ADR0014，不新增科学/状态决定。
- 同轮追加授权：所有者明确要求拖动操作台时不选中场景文本；仅限制场景内鼠标选区和浏览器原生拖动，保留右栏字段正常选择/复制，增加真实拖动验收。

## 目标
主panel只保留阶段标题/路线、尽可能大的完整器材场景与当前容器/时间/样品状态栏。移除实验台标签、体积短行、反应流程短行及放大入口；当前步骤标题/说明/定位器材和阶段继续按钮归入右panel。桌面状态栏底边与左下Logo底边对齐，保留右栏原有笔记本16px间距和可用操作。

## 背景与已核实事实
- 当前中栏仍有scene-top、scene-route-flow、next-action和继续页脚，占用场景高度；其底部按右栏统一预留144px。
- 左下Logo为fixed，底边距视口16px；右卡需保留论文笔记本上方的独立底部留白。
- 器材更新仍读取待删除的scene-title/scene-route-flow；右栏滚动当前挂在inspector，迁入步骤/页脚时须同步滚动所有者。

## 范围
### 允许项
- 上述模板/CSS/控件绑定与浏览器契约及职责文档；保留三路线、主线作答和方案事件。
### 禁止项
- 不改变data/、metadata/、引擎、方法、评分、学习存档、模型或部署配置；不提交/push；不回滚既有改动。
### 涉及目录及文件职责
| 职责 | 文件 | 本次改动 |
| --- | --- | --- |
| 主/右栏结构 | bench/template.js | 删除指定短行/入口、步骤与阶段按钮归右栏 |
| 器材呈现 | bench/bench.js、bench.css | 删除失效绑定/样式，适配右栏滚动及提示布局 |
| 高度及响应式 | bench-workspace.css | 中栏延至Logo底部，右栏独立边界/内容滚动/页脚 |
| 验收 | test_v53_bench_browser.mjs | DOM归属、精确几何、三路线、移动端与操作持续可达 |
| 闭环 | TASK/REPORT/索引、架构/规范/状态/进度、前端README | 仅登记实际结果 |

## 非目标
- 不重画或裁切器材SVG、不改课程内容或实验规则、不改全站其它页面。

## 必须执行的操作
1. 保全现有工作区，记录修改前场景尺寸。
2. 修改原生模板、控件及布局，确保无失效DOM引用。
3. 用实际8766验证Logo对齐、场景扩大、右栏动作及八组窗口尺寸；复验三路线完整操作和宿主流程。
4. 核对预算外文件SHA，完成REPORT与STATE/PROGRESS。

## 验收标准
- [x] 主panel无指定短行和放大入口，仅标题/场景/状态；步骤与继续按钮在右panel。
- [x] 桌面展开/收起左栏时状态栏底边与Logo底边误差≤1px，场景较基线增大，整页不被撑长。
- [x] 定位、加样/动画、器材/学习/方案切换与继续可用；长右栏内容可滚动且继续按钮可达；窄屏无横向溢出。
- [x] 相关专项/完整流程通过，预算外文件不变，三个审核门不晋级。

## 验证
    FRONTEND_URL=http://10.70.160.64:8766/ npm run test:bench-browser
    FRONTEND_URL=http://127.0.0.1:8785/ npm run test:browser
    FRONTEND_URL=http://127.0.0.1:8785/ npm run test:submission-browser
    PYTHONPATH=src python3 -m unittest discover -s tests -p test_governance.py -v

## 停止条件
- 需修改科学/评分真值、冻结数据或部署配置；同一根因连续三次修复失败。

## 报告要求
生成同号REPORT，写明实际几何、验证分母/失败/限制；更新STATE/PROGRESS，不自动启动下一TASK。
