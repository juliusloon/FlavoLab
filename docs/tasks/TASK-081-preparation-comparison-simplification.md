# TASK-081：精简预习入口与论文对照

## 合同元数据
- 状态：Completed；基线 main / 85b9b68，保留已有未提交修改。
- 授权：human_direct，2026-11-10；用户要求移除预习路线卡及两个入口，直接引导打开实验笔记本，展开并细化 Pei 示例，优化论文对照。
- 人工负责人：项目所有者；执行者：Cano。
- 修改预算：frontend/student/app.js、styles.css、paper-notebook.js、paper-notebook.css、views/inquiry.js；tests/test_guided_notebook_settings_browser.mjs、tests/test_three_paper_journey_browser.mjs及必要相关回归；STATE.md、PROGRESS.md、ARCHITECTURE.md、frontend/student/README.md、docs/tasks/README.md、docs/reports/README.md和本合同、同号报告。

## 范围与验收
1. 删除预习页三篇文献卡及“比较三条路线/查看实验报告”按钮，提供打开同一实验笔记本的直接入口；保留四步指导。
2. Pei 操作示例默认展开，准确说明从笔记本页签到原文、核对、实验组及操作台的过程，符合实际功能和审查门槛。
3. 笔记本对照移除六个阶段按钮及指定两段引导；保留整体对照和结论分析，两个切换按钮与标题置于同一行右侧，手机空间不足时合理换行。
4. 保留原 `#/papers` 分阶段兼容页面与原始数据；不改变学习状态、来源、评分及三个审核门。桌面/手机实际浏览器验证交互和布局并运行相关回归，报告真实结果。

## 禁区和停止条件
不修改原件、私有数据、科学事实、学习与审查门槛；不提交推送或部署。无法在不虚构证据前提下满足内容时停止相关部分并报告。
