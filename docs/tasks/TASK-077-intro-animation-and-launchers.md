# TASK-077：导入资源动画与悬浮入口对齐

## 合同元数据
- 任务ID：TASK-077；状态：Completed（2026-10-29；工程实测见同号REPORT）。
- 基线分支/提交：main / 85b9b68e9dcd15ce123b83877756930e6a299c4f；保留既有未提交改动，基线指纹在 `/tmp/flavoglycolab-task-077/baseline.sha256`。
- 授权来源：human_direct。所有者要求恢复三篇卡片各自主题色、使用真实空白报告第一页缩略图并让其进入笔记本，随后笔记本与新增AI导师介绍分别收缩到右下角的真实入口；纠正后续页面两入口未对齐。
- 人工负责人：项目所有者；执行者：Cano。无提交、推送或发布授权。
- 关联ADR：沿用0015和TASK-076；不改变报告或学习状态设计。

## 目标与背景
在三幕引导的第三幕展示现有R1绿、R2赭金、R3紫色；由空白报告首屏截图、笔记本、AI导师说明与两个真实入口组成连贯动画，进入实验的门禁、回看和减少动态效果继续可用。调查并修正所有相关页面的笔记本与导师按钮几何一致性及弹窗覆盖行为。

## 修改预算与职责
| 职责 | 路径 | 允许改动 |
| --- | --- | --- |
| 用户指定的原创界面截图 | `frontend/student/assets/intro/blank-report-first-page.png` | 从空白新实验的实际报告第一页截取，不含学生数据/第三方原件；新增持久文件前在ARCHITECTURE登记 |
| 原创截图的运行与精确导出守卫 | `scripts/dev.py`、`scripts/export_public_repository.py`、`tests/test_governance.py` | 将该单一原创截图按精确路径和SHA登记、核对；不扩大第三方或目录级许可例外 |
| 第三幕和底部入口 | `frontend/student/views/inquiry.js`、`frontend/student/app.js`、`frontend/student/styles.css`、`frontend/student/paper-notebook.css`、必要时`frontend/student/index.html`、`frontend/student/components.css` | 配色、报告与导师介绍、动画、原入口对齐；复用已有入口和状态，不另存实验进度 |
| 工程守卫 | `tests/test_intro_journey_browser.mjs`、`tests/test_navigation_chrome_browser.mjs`、`tests/test_notebook_modal_browser.mjs`及受影响现有浏览器测试 | 测试动画顺序/落点、禁用与完成、减少动态效果、跨阶段和模态几何、滚动及桌面/手机 |
| 说明和闭环 | `ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`、`docs/design/interface-system.md`、`frontend/student/README.md`、`docs/tasks/README.md`、`docs/reports/README.md`、本合同及同号报告 | 登记截图职责、事实和真实验证 |

## 禁止项与非目标
不修改报告内容及其学生数据、科学事实/来源、评分、原件、模型或部署；不引入外部图片/新运行依赖；不提交/push；三个审核门不晋级。

## 必须执行的操作
1. 读取原有配色、实验报告和悬浮入口实现，核对后续页面及弹窗的实际几何。
2. 截取空白新报告首屏为项目内小图，保留来源与生成方式记录。
3. 实现三篇主题色及报告→笔记本→真实笔记本图标、导师介绍→真实导师图标的顺序动画；保持原三幕体验、动画前入口锁定、动画完成后继续及减少动态效果。
4. 校正各阶段和弹窗中的入口对齐，验证不会互相遮挡或无法点击。
5. 按真实命令和分母编写REPORT、更新STATE/PROGRESS及索引，不自动启动下一TASK。

## 验收标准
- [x] 三篇卡片使用原R1/R2/R3主题色，保留现有科学内容与来源。
- [x] 展示的报告图为实际空白报告第一页截图，无学生数据；动画使其进入笔记本，笔记本收缩并落到右下真实按钮位置；AI导师介绍随后收缩到真实导师按钮。
- [x] 三幕未完成时入口仍锁定；动画完成后可继续并进入同一本报告；移动端可见/可操作，减少动态效果和中途切换不会卡住。
- [x] 各主要后续阶段、普通页及报告打开/关闭后两个按钮同一底边，间隔和右栏锚点一致，视口变化/滚动不造成漂移或遮挡。
- [x] 浏览器桌面、矮屏、手机及已有相关回归通过，记录截图、计数、失败与未测边界。
- [x] 原件、科学值、记录及研究/教师/发布三门不变。

## 停止条件与报告
如果必须更改科学事实、原始资料许可或审核状态，停止该部分并报告。无论完成与否生成 `docs/reports/REPORT-077-intro-animation-and-launchers.md`。
