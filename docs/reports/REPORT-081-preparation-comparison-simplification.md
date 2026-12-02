# REPORT-081：精简预习入口与论文对照

## 对应任务
[TASK-081](../tasks/TASK-081-preparation-comparison-simplification.md)，Completed；human_direct，2026-11-10。基线 main / 85b9b68；已有未提交修改保留，未提交、推送或部署。

## 实际改动
- 预习页删除三篇文献卡及“比较三条路线”“查看实验报告”按钮，提供直接打开同一实验笔记本的入口。保留四步指导。
- Pei 2019 示例默认展开，按打开笔记本、进入论文、复制原文与请求导师审查、方法核对、选择可演练实验组和后续操作逐步说明。
- 笔记本对照删除六个阶段标签及两段指定说明；六标签虽改变部分阶段文字，但大量共用内容且阶段命名与实际流程不完全对应，选择移除，改为稳定的初始整体对照。原 `#/papers` 独立页的阶段内容和地址保留。
- 并排对照与结论反思的切换按钮放在同一标题右侧，两个视图均显示标题；窄屏换行。对照表、论文页入口和原结论分析内容保留。
- 相关改动位于 `app.js`、`styles.css`、`paper-notebook.js`、`paper-notebook.css`、`views/inquiry.js`；更新浏览器测试与当前职责说明。来源和学习状态未改。

## 验证
- 实际 `http://127.0.0.1:8766/`：Playwright/Chromium，1536×960、390×844，专项 54/54、0 应用错误；验证示例默认展开、直接打开报告、进入 Pei 原理任务、两个对照视图切换、标题按钮位置、笔记及设置。手机使用模拟视口；Browser 插件不可用。截图和检查记录 `/tmp/flavoglycolab-task-081/final/`。
- 三篇全流程 `test_three_paper_journey_browser.mjs` 78/78、0 应用错误；导师原文审查使用受控模拟。跨页 `test_pages_browser.mjs` 578/578、0 应用错误、0 外部请求、4 条 WebGL 性能警告。
- 根目录 `npm test` 175/175；治理检查 9/9；`git diff --check` 通过。
- 未测试真实移动设备、其他浏览器和真实模型审查质量。原研究设想和评分既有限制未改变。

## 数据与审核状态
未修改原始文献、科学数据、实验与审核门槛，未产生实际样品数据。research_evaluation 无新增独立实验验证；teaching_case_review 待教师审核；public_teaching_release 未验收。三个门均未晋级。
