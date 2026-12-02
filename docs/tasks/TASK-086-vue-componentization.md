# TASK-086：前端 Vue 组件化与规范化工程改造（程序合同）

## 合同元数据
- 状态：Completed；授权来源：human_direct，2026-11-15（“直接开始对整个项目的vue组件化、规范化工程改造，我已批准”）。
- 基线：TASK-085 已验证的 Vue 外壳（`/` 完整承载，`/lab/` 兼容镜像，parity 47/47）。
- 执行者：Cano；预算：`portal/src/` 组件化实现、`frontend/student/` 冻结不动、parity 测试扩展、文档；不得改动原始来源字节。

## 目标与规范（约定优先）
- 把页面级 UI 从命令式 innerHTML 引擎逐步迁移为声明式 Vue SFC；状态与动作逻辑继续复用 `frontend/student/` 的状态模块（lab-state/learning-state/quest-state/scoring/analysis-engine）。
- 组件约定：`<script setup>` + defineProps；页面在 `portal/src/pages/`，功能子组件在 `portal/src/components/`；不引入 scoped style（全局 CSS 是唯一样式真源，保证视觉一致）；组件名 PascalCase；文件内不留与设计无关的注释。
- 引擎接缝：`frontend/student/app.js` 逐字复制为 `portal/src/lab/engine.js`，仅允许在明确标记的 `TASK-086 SEAM` 块内改动；`/lab/` 继续运行原字节。`portal/src/lab/pageHost.js` 负责把页面组件挂载进 `#main-content` 并按引擎 render() 重建（语义等同旧 innerHTML 重建）。
- 交互连续性：迁移页尽量保留 `data-action`/`id`，由引擎既有事件委托处理，Vue 只负责渲染；必须自管的交互（后续阶段）需在 parity 中逐项证明等价。
- 每页迁移的验收：同状态下与 `/lab/` 该页 DOM（空白归一化）相等、截图像素一致、关键交互冒烟、全部既有套件不劣化。

## 阶段计划（本合同内执行，按序推进）
1. Phase 1：接缝基础设施 + 首个页面（`#/records`，含 scoringView/learningRecords 子组件转写）——本 turn 交付。
2. Phase 2：`#/home`、`#/papers` 等只读/弱交互页。
3. Phase 3：引导（intro）、阶段工作台、任务视图、笔记本入口。
4. Phase 4：操作台（bench）、AI 导师、论文笔记本对话框等外壳组件，最终退役引擎副本中的对应分支。

## 停止条件
- 某页 parity 无法在不改行为的前提下达标 → 该页回退为引擎渲染，记录偏差，继续下一页。
- `frontend/student/` 出现任何非预期字节改动 → 立即恢复原样并报告。
- 每完成一页更新 REPORT-086 进度；程序全部完成或合同终止时更新 STATE/ARCHITECTURE。
