# REPORT-077：导入资源动画与悬浮入口对齐

## 对应任务
- [TASK-077](../tasks/TASK-077-intro-animation-and-launchers.md)；状态：Completed（工程验收）。
- 基线：main / 85b9b68e9dcd15ce123b83877756930e6a299c4f；保留先前未提交工作。
- 授权：human_direct；结果提交pending，未提交、推送或发布。

## 改动文件与职责
| 文件 | 实际改动 |
| --- | --- |
| `frontend/student/assets/intro/blank-report-first-page.png` | 从新实验的实际空白报告第一页首屏截取，尺寸840×1109，展示时缩小；无姓名、学号、学生输入或论文原件。SHA-256：`6b3ff0bcc47c688c731a3e3d091b94dadd4a80e59c57e9b630523700c2d0eb11`。 |
| `frontend/student/views/inquiry.js`、`styles.css` | 三篇卡片恢复原绿/赭金/紫色，加入空白报告与AI导师介绍以及飞入入口的视觉样式。 |
| `frontend/student/app.js`、`paper-notebook.css` | 顺序编排报告收入笔记本、笔记本与导师飞向真实按钮；统一两个入口的尺寸、间距、底边和右侧定位，监听面板尺寸及滚动。 |
| `scripts/dev.py`、`scripts/export_public_repository.py`、`tests/test_governance.py` | 缩略图作为必需运行资产，并按单一路径与SHA进行精确公开导出守卫；未扩大第三方图片目录范围。 |
| `tests/test_intro_journey_browser.mjs`、`tests/test_navigation_chrome_browser.mjs` | 实测动画顺序/落点、颜色、静态降动态模式、离开/重看和手机触发；验证六阶段、滚动、缩放和报告弹窗对齐。 |
| `ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`、`docs/design/interface-system.md`、`frontend/student/README.md`、任务/报告索引及同号合同/报告 | 工件职责及执行事实。 |

## 实际操作与观察
1. 原路线色来自已有`case-card`：R1 `#247f6c`、R2 `#ad743e`、R3 `#777baa`；文字和路线示意沿用原内容。
2. 以全新浏览器状态打开现有实验笔记本报告页，临时扩展对话框高度以截取首屏，不输入任何学生信息；图片只是静态UI视觉，正文真值继续由`experiment-notebook.js`渲染。
3. 三幕第三页显示报告卡与AI导师卡：截图先进入书本，书本随后收缩飞向真实的笔记本按钮，导师图示再飞向真实导师按钮。两者完成后可通过对应按钮进入第一阶段并打开原功能，也可点“进入虚拟实验平台”。动画未完成时入口锁定。
4. 普通动态效果下，等待两个图示进入可见区域后播放，避免手机用户滚动前错过。减少动态效果或中途开启该选项时，保留静态报告/导师预览并直接解锁；切页中断时清理飞行动画，不修改学习记录。
5. 两个入口共用`--notebook-right`及相同尺寸、间距与底边参数；观测右栏大小、滚动及窗口变化更新定位。报告dialog内仍可点击导师。

## 验证
| 命令/检查 | 实际结果 |
| --- | --- |
| `FRONTEND_URL=http://127.0.0.1:8766/ ... node tests/test_intro_journey_browser.mjs` | 105/105；1536×960、1280×720、390×844、320×700，正常/减少动态效果、移动端等待可见、动画方向及真实入口落点、切页清理、旧档与输入保留，0应用错误。截图在`/tmp/flavoglycolab-task-077/intro-final/`。 |
| `FRONTEND_URL=http://127.0.0.1:8766/ ... node tests/test_navigation_chrome_browser.mjs` | 367/367；三路线与七组视口、后两阶段及滚动/改尺寸、报告打开/关闭、两按钮同底边/16px间隔和右栏边缘对齐，0应用错误。 |
| `... node tests/test_pages_browser.mjs` | 578/578，0应用错误、0外部请求；4条WebGL性能警告。 |
| `... node tests/test_notebook_modal_browser.mjs` | 131/131，四视口报告、五页签与原文阅读。 |
| `... node tests/test_homepage_browser.mjs` | 46/46，三视口开始/续接及草稿。 |
| `... node tests/test_submission_browser.mjs` | 19/19，既有报告提交及草稿流程。 |
| `npm test` | Node工程测试174/174。 |
| `python3 -m unittest tests.test_governance` | 9/9通过，含截图精确路径及字节变动拒绝检查。 |
| `python3 scripts/dev.py check` | Python共89项：85通过、3项显式research跳过、1项既有服务端文献百分数守卫失败；该命令因Python失败未继续Node，Node另行`npm test`通过。 |
| 8766静态资产SHA及预算外指纹 | 5/5相关静态资产与工作树一致；执行前389个预算外tracked/untracked文件字节核对，0变化。 |

本环境未提供Browser插件，使用仓库已有Playwright和Chromium。浏览器截图使用全新独立上下文；用户已有浏览器localStorage未读取或修改。初始对第一阶段及报告弹窗的六组几何抽查没有复现用户报告的错位；实现上原先存在导师内联`right`与笔记本CSS变量两条定位路径，本次合并并扩展至后续阶段、窗口与滚动实测，不把抽查推断为全部环境已验证。

## 偏差、失败与重试
- 第一次截取报告时通过`addStyleTag`扩高dialog被现有CSP拒绝；改为仅在隔离测试页调整元素高度后截取，未改站点CSP。
- 扩展后续阶段几何测试的首次运行中，测试的注入脚本在无localStorage的临时文档抛错；限定注入到顶层可用存储后重跑通过367/367。
- 此前已登记的服务端文献百分数守卫失败及R3满分断言问题不属于本次范围，未修改评分或科学规则。

## 数据、许可与审核门
- `research_evaluation`仍为历史候选与工程证据，不等于化学实验验证；真实观测为空。
- `teaching_case_review`仍为22/22待教师审定，0批准。
- `public_teaching_release`仍为not_started；不因工程验收晋级。截图源于本项目原创空白UI，不含学生数据或第三方原件；第三方来源及许可不变。

## 风险、仓库与CI
仅验证Chromium模拟视口，未验收Safari/Firefox、真实移动设备、课堂并发、模型质量或教学效果。截图为现行报告首屏的静态快照，若报告排版后续变化应重新截取并更新精确SHA。工作树既有大量未提交成果，本轮未提交/push，未运行远端CI。

## 建议的下一TASK
由所有者决定其他动线或既有服务端守卫问题的优先级；不自动实施。
