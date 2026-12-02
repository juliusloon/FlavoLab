# REPORT-073：右侧面板底边与底部入口顶边留距

## 对应任务

- [TASK-073](../tasks/TASK-073-panel-above-launchers.md)，状态：Completed；授权来源：human_direct，2026-10-28。
- 基线：main，85b9b68e9dcd15ce123b83877756930e6a299c4f；工作区既有未提交工作保留，结果提交 pending。

## 实际改动与职责

| 文件 | 实际改动 |
| --- | --- |
| `frontend/student/styles.css` | 桌面普通导入／任务右卡底边改为两个并排入口顶边上方16px；恢复普通卡片底部内边距，调整任务02的高度约束；窄屏为左下控制栏与右下入口预留空间，品牌文字按需省略。 |
| `frontend/student/bench-workspace.css` | 第2—4阶段右卡底边同样在两个入口顶边上方16px，继续按钮留在卡内；约束操作台网格行，防止矮屏侧栏撑高页面。中栏场景与Logo底边保留原位置。 |
| `tests/test_navigation_chrome_browser.mjs` | 将两类右卡几何断言改为测量两个入口顶边与面板底边的16px间距，扩展至第2／3／4阶段及矮窗口，核对滚动、窄屏跨页按钮间距与操作。 |
| `tests/test_notebook_browser.mjs` | 将器材页旧的底边对齐断言改为两个入口顶部上方16px，保留原完整操作和评分验证。 |
| `ARCHITECTURE.md`、`STATE.md`、`PROGRESS.md`、`frontend/student/README.md`、`docs/design/interface-system.md`、任务／报告索引 | 更新当前组件职责、现状、里程碑与可追溯入口。 |

## 实测与验证

Browser plugin not available，使用既有 Node 22.23.1、Playwright 1.64.1 和缓存 Chromium，在 `http://127.0.0.1:8766/` 使用隔离浏览器及受控模型响应；无服务重启、无新依赖或用户浏览器记录修改。

| 检查 | 实测结果 |
| --- | --- |
| `tests/test_navigation_chrome_browser.mjs` | 282/282，0应用错误；R1 1536×900及1024×600、R2 1280×720及901×500、R3 390×844／375×812／320×700；另测375及320px的记录、论文对照和未知地址。桌面逐一核对两个导入页及第2／3／4器材阶段与两个入口的16px间距；矮屏面板滚动、窄屏底部入口间距、鼠标／键盘／触屏、笔记本及导师入口均通过。截图和日志：`/tmp/flavoglycolab-task-073/chrome-final2/`。 |
| `tests/test_notebook_modal_browser.mjs` | 49/49，三个视口的笔记本页签、PDF、焦点和刷新，0应用错误；窄屏修正后重跑。 |
| `QA_ROUTES=R1,R2 node tests/test_notebook_browser.mjs` | 完整回归150/150，两路线各三个视口；最终窄屏调整后390px再跑48/48。均覆盖预习、器材、分析、报告与受控评价流程，0应用错误。原R3评分满分断言的既有偏差未改。 |
| `tests/test_submission_browser.mjs` | 17/17，0应用错误。 |
| `tests/test_pages_browser.mjs` | 572/572，0应用错误、0外部请求；4条Chromium WebGL ReadPixels性能警告，日志和截图 `/tmp/flavoglycolab-task-073/pages-final2/`。 |
| `npm test` | 171/171，日志 `/tmp/flavoglycolab-task-073-node.log`。 |
| `test_governance.py` | 8/9；唯一失败为并行TASK-071尚未生成同号报告，TASK-073的合同／报告已配对。 |
| 实际服务与保护 | 两个CSS资产2/2与8766服务SHA一致；范围外377/377文件与本任务事前快照一致。并行TASK-071的既知工作路径从该比对中排除，私有忽略文件未包含。`git diff --check`通过。 |

首次扩展至901×500时，右卡被左侧步骤栏撑高32px，导致与入口相交；确认原因是操作台网格行的自动最小高度后，加入`minmax(0, 1fr)`并重新测得右卡底边420px、两个入口顶边436px。跨页回归随后发现375px下笔记本与左下“更多”按钮重叠，首次只修复学习页后，未知地址等页面仍重叠；最终将窄屏留距应用于具有笔记本入口的主应用各页面，品牌名称在必要时截断。随后282项专项及572项跨页回归通过。

## 偏差、失败与限制

无任务范围外实现。宽度≤900px时操作台采用既有纵向流式布局，右卡不作为桌面固定右栏；手机验证了无横向溢出和入口可达。旧版任务02不在当前活动报告流程中，CSS对其高度规则已同步，但未以当前新实验声称逐题页实测。并行TASK-071的首页改造仍在同一工作区进行，未经其独立报告不得将其工程状态归因于本任务。

## 三状态门与仓库状态

- `research_evaluation`：未新增真实观测或科学实验验证。
- `teaching_case_review`：案例仍待教师审定，本次几何和工程测试不是教师批准。
- `public_teaching_release`：未启动；未部署、推送或发布。
- 工作区包含既有及并行未提交改动；未提交、未推送、未运行CI，未自动启动后续TASK。
