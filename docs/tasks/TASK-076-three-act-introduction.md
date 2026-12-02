# TASK-076：三幕实验导入与笔记本解锁

## 合同元数据
- 任务ID：TASK-076；状态：Completed（2026-10-29；工程结果见同号REPORT）。
- 基线分支/提交：main / 85b9b68e9dcd15ce123b83877756930e6a299c4f；保留所有既有未提交改动，执行前指纹保存在 `/tmp/flavoglycolab-task-076/baseline.sha256`。
- 授权来源：human_direct。用户要求导入三页依次介绍分子、合成难点、三篇文献与空白报告；报告进入笔记本的动画完成后解锁入口，再进入含左右面板的实验平台。
- 人工负责人：项目所有者；执行者：Cano。无提交、推送或发布授权。
- 关联ADR：沿用0015；不改变报告状态/科学边界。

## 目标与背景
当前活动笔记本流程的第三、四幕将报告开放得过早，并在导入期间显示实验历程。调整为无填写要求的三幕引导，之后才进入第一阶段；保留同一份报告、三篇论文和已有学习记录，不将展示或动画当作科学验证。

## 范围与文件职责
| 职责 | 修改预算 | 拟改动 |
| --- | --- | --- |
| 导入与平台过渡 | `frontend/student/views/inquiry.js`、`app.js`、`styles.css`、`index.html` | 三幕说明、三个既有文献卡、空白报告与笔记本动画；导入隐藏实验侧栏并锁定底部入口，进入平台时显示左右面板 |
| URL、解锁与旧档 | `frontend/student/navigation.js`、`frontend/student/views/pages.js`，必要时 `lab-state.js`、`paper-notebook.js` | 首页、直达和续接遵守引导，兼容已完成和旧的 `/intro/4` 地址；不添加重复学习真值或改写原记录 |
| 工程测试 | `tests/test_navigation.mjs`，受影响的 `tests/test_*browser.mjs`，新增 `tests/test_intro_journey_browser.mjs` | 验证顺序、动画/减少动态效果、锁定与解锁、刷新和旧档、桌面及窄屏；只更新确因新交互失效的断言 |
| 说明和闭环 | `ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`、`docs/design/interface-system.md`、`docs/design/current-experiment-user-journey.md`（仅更新快照提示）、`frontend/student/README.md`、`docs/tasks/README.md`、`docs/reports/README.md`、本合同、同号报告 | 登记唯一职责和真实验证结果，保留原用户动线快照正文 |

## 禁止项与非目标
不改科学数据/文献原件、来源登记、许可、评分、报告正文及数据状态、操作台引擎、模型或部署配置；不添加运行依赖、不生成实验观测、不推断教师审定或发布；不回滚已有工作。

## 必须执行的操作
1. 核查已有导入、地址和报告入口；记录既有工作树指纹。
2. 调整三幕与入口顺序；实验计划幕呈现文献卡和空白报告，报告动画进入笔记本后才能进入平台；支持减少动态效果。
3. 防止直接地址和恢复绕开导入；保留旧地址、旧完成状态和报告草稿兼容。
4. 使用已有Playwright检验桌面、手机及交互和无障碍状态；运行适合改动的工程回归；如Browser插件不可用如实记录。
5. 写同号REPORT，更新STATE、PROGRESS和索引，不自动启动下个任务。

## 验收标准
- [x] 三幕依次说明分子、合成难点、实验计划；无需输入/回答，第三幕有三张文献卡和无可编辑字段的空白报告。
- [x] 未完成前实验历程不出现，底部导师与笔记本禁用；动画结束前笔记本不可进入，完成后可进入平台并使用同一本笔记本。
- [x] 左右实验面板在进入平台后出现；三幕对应的提示各自明确其目的；减少动态效果仍可完成。
- [x] 刷新、返回、续接及旧 `/intro/4` 地址可用，不能凭直达地址绕过未完成导入；现有报告/文献笔记不丢失。
- [x] 实测桌面/窄屏无横向溢出、无相关应用错误；记录测试命令、分母与未测项。
- [x] research_evaluation、teaching_case_review、public_teaching_release各自保持原状态。

## 停止条件与报告
涉及新科学事实、原件/许可或状态门的变更时停止相关操作并报告。无论完成与否，生成 `docs/reports/REPORT-076-three-act-introduction.md` 并如实记录偏差、失败及限制。
