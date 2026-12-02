# REPORT-093：5177 三维实验室与软著材料

## 对应任务

[TASK-093](../tasks/TASK-093-current-5177-integration.md)，Partial；授权来源 human_direct；基线无 HEAD，结果未提交、未推送。

## 实际改动

- 只读核对 `lyw@10.70.160.64:/home/lyw/flavo5177-course-20261114`：本地既有副本（排除 node_modules 和 dist）660/660 文件 SHA-256 与远端一致；开始时含 dist 的 707 个文件中 705 个一致，另两个为本地注入导航的 HTML。`platforms/lab3d-dist-reference/` 64/64 文件与远程正式发布目录一致。未改远端；不复制指向远端的 node_modules 符号链接。
- `scripts/build_lab3d.py` 调用上游 TypeScript/Vite 构建，在生成的设计/结果 HTML 加门户链接；上游 660 个非构建文件重新核验仍与服务器一致。`scripts/serve_lab.py` 对 3D 资源允许同源嵌入，其他资源的 frame 策略保持原样。
- `portal/src/pages/BenchPage.vue` 的操作阶段默认显示 3D 设计页，映射门户 R1/Pei→5177 r2、R2/Zhang→r3、R3/Niu→r2-extension；保留历史二维操作入口并提示两个记录空间不自动同步、开发预览也会保存三维记录。`portal/src/lab/engine.js`、`pageHost.js` 控制历史步骤轨显示；`portal/src/components/home/SearchPaths.vue` 路线链接改为 5177 设计页。现有首页期间被并行修改而不挂载该组件，本任务未覆盖该改动。
- `tests/test_task093_lab3d.mjs` 验证五条设计页、主流程三维嵌入、动作与历史台切换；`tests/test_task088_home.mjs` 更新预期链接，但整个旧首页用例在当前首页失败。
- `docs/copyright/` 三份 DOCX 均更新：申请表更正清单行数、三维功能及待确认的权属字段；说明书更正首页、3D 步骤和三张截图；源程序按 159 文件、11437 内容行重新选取前后各 35 个逻辑页。`source-manifest.json` 与 README 说明范围和缺口。`docs/operations/collaboration.md` 补充可复现构建。
- 受控重启本仓库用户级 `10.70.160.64:8769` 和 `127.0.0.1:8789` 服务以加载 CSP 更新；没有变更 5177 服务。

## 验证

| 检查 | 结果 |
| --- | --- |
| 服务器源码与发布参考 SHA-256 | 源码 660/660，发布参考 64/64 一致；构建产物由本地构建并添加返回导航 |
| `npm --prefix platforms/lab3d-source test` | 500/500 通过 |
| `npm test`（门户工程检查） | 179/179 通过 |
| `python scripts/build_lab3d.py`、`npm --prefix portal run build` | 两项通过；3D 产生大于 500 kB 的 chunk 提示 |
| `FRONTEND_URL=http://10.70.160.64:8769/ node tests/test_task093_lab3d.mjs` | 五条设计页路线正确；开发预览中 R1→r2，开始实验后 3D canvas 和移液枪按钮响应，历史台切换通过；浏览器 pageerror/console error 为 0 |
| 390×844 移动视口 | 直接打开 r2 设计页，路由和标题正确，无水平溢出和 pageerror；未覆盖完整 3D 操作 |
| `python -m unittest discover -s tests -p 'test_lab_server.py'` | 51/52；既有 `test_notebook_grading_allows_registered_literature_percentage_but_not_fabrication` 中 91.25% 文献值被 output_guard 拒绝，此问题已在原 STATE 的历史失败中登记 |
| `tests/test_task088_home.mjs` | 失败于首页五卡断言：工作期间 `HomePage.vue` 被并行修改为不挂载五卡；未覆盖该变化 |
| DOCX/清单检查 | 三个 DOCX 可由 python-docx 打开；清单行数复算一致；说明书 3/3 更新截图字节一致；源程序 68 个显式分页符、两节起始页码 1 和 198。未用 Word/WPS 实际渲染检查折行与页数 |

浏览器插件在本会话不可用，使用项目已有 Playwright；桌面截图 `docs/copyright/screenshots/14-3d-workbench.png`，移动准备页截图 `/tmp/flavoglycolab-task093-mobile.png`。

## 偏差和未解决事项

1. 尚未完成三维与门户的数据级融合：三维实验计划、动作、结果不会写回门户笔记本或推进旧阶段，三维操作不能满足旧操作台解锁要求。现有保留的历史台可继续旧流程；不能把模拟结果标成真实样品观测。
2. 首页五卡当前未显示；保留工作期间的并行首页改动，未声称已在当前首页验证五条入口。
3. 三维源码、模型、素材的开发和权利归属待权利人确认；三维仓库未计入软著源程序清单，申请表行数仅针对清单，不是整个集成软件的已核定总量。申请表身份、开发方式、发表状态和完成日期仍需权利人确认。用户明确要求复制不构成权利归属确认。
4. 仅测试开发预览下的主流程嵌入及一项三维动作，未完成全部三维路线、操作、结果页与真实学生笔记本的端到端验收；无 Word/WPS 排版验收。

## 数据、许可与审核门

research_evaluation：工程测试与演练不构成独立化学验证。teaching_case_review：保留原来源状态，不伪造审核；教师审核不作为使用流程门槛。public_teaching_release：not_started，许可、数据再分发、权限、安全与平台验收仍需单独完成。

## 仓库与 CI

无 HEAD，整个工作树为未跟踪状态；无提交、推送及远程 CI。`dist/`、`node_modules/` 为本地构建或依赖，不纳入 Git；实际权利、上游资源及数据发布范围需单独确认。未运行完整 Python 套件或旧版全量浏览器回归。
