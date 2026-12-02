# REPORT-083：Vue 平台整合与教学内容更新

## 对应任务
- [TASK-083](../tasks/TASK-083-vue-platform-integration.md)；授权：human_direct，2026-11-15。
- 基线：原仓库 main / `85b9b68e9dcd15ce123b83877756930e6a299c4f` 及当时未提交工作树；本仓库独立 Git 初始化，未提交或推送。
- 状态：Partial。入口与审核门槛调整已验证；原实验区尚未全面迁为 Vue，独立 3D 尚未导入，故不宣称完整重构。

## 改动与边界
- `portal/`：Vue 3/Vite 入口、附件案例的五条候选路径、结构展示、比较预设、按组合保存的本机判断与证据草稿、标准及探究入口。3D 链接只预选路线，探究任务、方案及结果需在 3D 平台另行处理。旧实验区与新版的路线编号对照显示在页面。
- `scripts/serve_lab.py`：同一服务的根路径托管门户，`/lab/` 为旧学生端及其相对 API；原有直接资源链接兼容。首次运行需构建门户。
- `frontend/student/`：旧 24 步练习和三篇文献流程均不再由 AI 评价通过与否阻挡进度；本地选择题自查仍保留。按所有者指令移除用户界面里的导师或教师审核提示，并取消相应审核作为继续流程的条件；文献来源、数据性质、没有本次观测的边界与历史审计字段保留。案例路线图保存 v1 原件，并在来源说明中登记 v2 展示派生版与 SHA。
- `AGENTS.md`、`PROJECT.md`、`ARCHITECTURE.md`、`STATE.md` 与本合同/报告：记录本仓库范围、来源和当前边界。
- 原学生端仍由原有 JavaScript 模块实现；并非全部页面已迁移为 Vue。3D 与 FlavoRetro 为独立服务，不包括其源码导入或跨源数据同步。

## 附件来源

- `source_id=owner-retro-course-design-20261115`；原文件为用户提供的“逆向分子设计平台教学流程与异槲皮素案例设计方案.docx”，定位：教学流程、五条路径、实验比较和路线内探究设计；SHA-256 `8e239e959fec365443d1358750e3facece5530cb27d84b5a610535651cc36217`。质量状态为所有者提供的设计方案，教学流程文字为本次派生，非新增实验观测。附件原字节未修改或复制到仓库；第三方材料权利与历史审核状态不因本次开发改变。

## 平台与数据
- 5177 是用户指定 3D 目录的发布版本：三个 HTML 与实际服务目录 SHA-256 一致，五个 route 预选均通过；R1-A 入口和 WebGL 画面经过一次 Playwright Chromium/SwiftShader 检查。未测试所有设备或完整任务；只读检查未发现该平台的导师审核门槛。
- FlavoRetro 8877 原服务此前因 OOM 失败；按原服务操作日志规则重新启动后，本机 HTTP 200。仍只绑定 loopback；其他终端须配置自己的可达地址，不直接对 LAN 开放其研究 API。
- 用户提供的账户凭据未写入新仓库。未复制私人研究数据或模型权重；三篇 PDF 按原例外与原 SHA 保留，出版方权利状态未改变。
- 不将文献值、候选路线、用户方案或演练动作冒充样品测量。用户取消导师/教师审核门槛不代表历史人工审核已发生，也不改变公众发布许可与部署条件。

## 实际操作偏差
一次子任务误将三个文件写到原工作区。立即中止后，使用本仓库任务开始前的副本逐字节恢复原工作区的 `frontend/student/app.js`、`lab-state.js`、`notebook-state.js`，并将修改转移到本仓库；原有未提交内容未做 Git 重置。恢复操作更新了这三个原文件的修改时间。FlavoRetro 操作日志中一次无效的 `--help` 探测留下未配对的 command_start；未修改其模型或来源。

## 验证
| 检查 | 实际结果 |
| --- | --- |
| `npm --prefix portal run build` | 通过，Vue 生产构建成功。 |
| `npm test` | 177/177 通过。 |
| `python3 -m unittest discover -s tests -p 'test_task083_server.py' -v` | 4/4 通过：门户、旧实验资源与同源 API、PDF、路径边界。 |
| `python3 -m unittest discover -s tests -v` | 96 项：91 通过、2 失败、3 项按显式 research 配置跳过。治理测试要求三篇 PDF 已进入 Git 索引，但新仓库尚未暂存或提交；`test_notebook_grading_allows_registered_literature_percentage_but_not_fabrication` 的既有百分数守卫仍将文献值拦截为 output_guard（历史 REPORT-078/082 已记同类失败）。 |
| `node tests/test_quest_state.mjs` | 31/31；已记录答案在 AI 评价中及失败后不被评价门槛阻断，旧档恢复与本地自查受测。 |
| `node --test tests/test_three_paper_journey.mjs` | 与报告/导出及首页 3D 专项合计 10/10 通过；实际测试脚本和断言记录在 `tests/`。 |
| `FRONTEND_URL=http://127.0.0.1:8789/lab/ node tests/test_three_paper_journey_browser.mjs` | 90/90；1536px 与 390px、模型不可用、三篇方案/实际器材演练/分析/提交/刷新恢复，浏览器错误为空。测试服务随后停止。 |
| `FRONTEND_URL=http://127.0.0.1:8789/lab/ npm run test:submission-browser` | 19/19 通过。 |
| `test:notebook-browser` | 未通过：旧 R3 断言要求 100 分，实际 99；隔离结果 R1 100、R2 95、R3 99。未改评分规则，R2 差异原因尚未查明。 |
| Playwright Chromium | 1440px 与 390px 门户无横向溢出，5 路线、结构、比较、草稿隔离与刷新恢复、未知目标空态通过；JavaScript 错误 0。Browser 插件未提供，故用现有 Playwright。 |
| 5177 设计入口 | 五个 route ID 均预选到正确路线与标准任务；另以 Chromium/SwiftShader 加载 R1-A 3D 台体并确认 WebGL2。未覆盖全部设备、探究任务或硬件 GPU。 |
| `python3 scripts/dev.py doctor` | public 配置通过，3/3 已登记公开 PDF 可用；AI 配置缺失。 |

首次对 28 项既有 Node 静态检查运行时有 3 项失败：两项仍期望旧审核文案，一项暴露旧首页未声明 `status`；更新要求和修正首页后复跑 28/28 通过。门户首次构建因静态图片路径被 Vite 当成本地导入而失败，改为运行时引用原站资产后重建通过。

## 后续变更

- TASK-085（2026-11-15）：本报告中的临时门户页被完整移植取代——`/` 现由 Vue 架构承载整个学生端（外观与交互一致），`/lab/` 为兼容镜像。外链与无审核门槛事实不变，见 [REPORT-085](REPORT-085-vue-full-port.md)。

## 尚未解决
- 保留的实验模块尚非 Vue 组件，3D 平台尚未整体导入；平台之间无共享登录、计划、存档或结果同步。
- 仅做本地/局域网原型测试，未进行公众发布、第三方权利确认或全硬件浏览器验收。
